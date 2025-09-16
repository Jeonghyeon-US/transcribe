const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const WhisperEngineManager = require('./engines/WhisperEngineManager');
const FFmpegService = require('./ffmpeg-service');

/**
 * Whisper 기반 음성 인식 서비스
 * 
 * 주요 기능:
 * - 다중 Whisper 엔진 지원 (whisper.cpp, Whisper CLI, Python Whisper, Lightning Whisper MLX)
 * - 사용자 선택 기반 엔진 관리
 * - 다국어 지원 (한국어 우선)
 * - 다양한 출력 형식 (TXT, SRT, VTT, JSON)
 * - 진행률 추적 및 취소 기능
 * - 모델 자동 감지 및 관리
 * - 긴 파일 자동 청크 처리 (30분 이상 파일)
 */
class WhisperService {
  constructor() {
    this.currentProcess = null;
    this.isProcessing = false;
    this.progressCallback = null;
    this.abortController = null;
    this.engineManager = new WhisperEngineManager();
    this.ffmpegService = new FFmpegService();
    this.initialized = false;
    
    // 청크 처리 임계값 (초)
    this.chunkThreshold = 1800; // 30분 = 1800초
    
    // 지원되는 언어 코드 (주요 언어만)
    this.supportedLanguages = {
      'ko': '한국어',
      'en': '영어',
      'ja': '일본어',
      'zh': '중국어',
      'es': '스페인어',
      'fr': '프랑스어',
      'de': '독일어',
      'ru': '러시아어',
      'it': '이탈리아어',
      'pt': '포르투갈어'
    };

    // 지원되는 모델 크기 (엔진별로 다를 수 있음)
    this.supportedModels = [
      'tiny', 'tiny.en',
      'base', 'base.en', 
      'small', 'small.en',
      'medium', 'medium.en',
      'large-v1', 'large-v2', 'large-v3', 'large-v3-turbo', 'large',
      // Lightning Whisper MLX 추가 모델
      'distil-small.en', 'distil-medium.en', 'distil-large-v2', 'distil-large-v3'
    ];

    // 초기화 시작 (비동기)
    this.initializeEngines().catch(err => {
      console.error('Whisper 엔진 초기화 실패:', err);
      this.initialized = true;
    });
  }

  /**
   * Whisper 엔진들 초기화
   */
  async initializeEngines() {
    if (this.initialized) return;

    try {
      console.log('🔍 모든 Whisper 엔진 감지 시작...');
      
      // 모든 엔진 감지
      await this.engineManager.detectAllEngines();
      
      // 사용 가능한 엔진 확인
      const installedEngines = this.engineManager.getInstalledEngineTypes();
      const allEngines = this.engineManager.getAvailableEngines();
      
      if (installedEngines.length > 0) {
        console.log(`✅ ${installedEngines.length}개 엔진 발견:`, installedEngines);
        
        // 기본 엔진 선택 (우선순위: MLX > whisper.cpp > CLI > Python)
        let defaultEngine = null;
        for (const engineType of ['mlx', 'cpp', 'cli', 'python-whisper']) {
          if (installedEngines.includes(engineType)) {
            defaultEngine = engineType;
            break;
          }
        }
        
        if (defaultEngine) {
          this.engineManager.selectEngine(defaultEngine);
          console.log(`🎯 기본 엔진 선택: ${defaultEngine}`);
        }
      } else {
        console.warn('⚠️ 사용 가능한 Whisper 엔진이 없습니다');
      }
      
      this.initialized = true;
      console.log('✅ Whisper 엔진 초기화 완료');
      
    } catch (error) {
      console.error('Whisper 엔진 초기화 실패:', error);
      this.initialized = true;
    }
  }

  /**
   * 사용 가능한 엔진들 반환
   */
  getAvailableEngines() {
    return this.engineManager.getAvailableEngines();
  }

  /**
   * 선택된 엔진 설정
   */
  setSelectedEngine(engineType) {
    return this.engineManager.selectEngine(engineType);
  }

  /**
   * 현재 선택된 엔진 정보 반환
   */
  getSelectedEngine() {
    return this.engineManager.getSelectedEngine();
  }

  /**
   * 엔진 설치
   */
  async installEngine(engineType) {
    return this.engineManager.installEngine(engineType);
  }

  /**
   * 엔진별 설치 가이드 반환
   */
  getInstallationGuide(engineType) {
    return this.engineManager.getInstallationGuide(engineType);
  }

  /**
   * Whisper 경로를 외부에서 설정 (DependencyChecker에서 호출)
   * @deprecated 새로운 엔진 매니저 사용
   * @param {string} whisperPath - 감지된 Whisper 경로
   */
  setWhisperPath(whisperPath) {
    if (!whisperPath) return;
    
    console.warn('setWhisperPath는 deprecated입니다. 새로운 엔진 매니저를 사용하세요.');
    this.initialized = true;
    
    // 엔진 재감지 트리거
    this.initializeEngines().catch(console.error);
  }

  /**
   * 오디오 파일 음성 인식
   * @param {string} audioPath - 입력 오디오 파일 경로
   * @param {Object} options - 인식 옵션
   * @param {Function} onProgress - 진행률 콜백 함수
   * @returns {Promise<Object>} 인식 결과
   */
  async transcribeAudio(audioPath, options = {}, onProgress = null) {
    // 입력 검증
    this._validateAudioPath(audioPath);
    
    if (this.isProcessing) {
      throw new Error('다른 음성 인식 작업이 진행 중입니다.');
    }

    this.isProcessing = true;
    this.progressCallback = onProgress;
    this.abortController = new AbortController();

    try {
      // 엔진 매니저 초기화 확인
      if (!this.initialized) {
        await this.initializeEngines();
      }
      
      // 선택된 엔진 확인
      const selectedEngine = this.engineManager.getSelectedEngine();
      if (!selectedEngine) {
        throw new Error('사용 가능한 Whisper 엔진이 없습니다. 설치 가이드를 확인해주세요.');
      }
      
      // 기본 옵션 설정
      const transcriptionOptions = this._buildOptions(options);
      
      // 출력 디렉토리 준비
      const outputDir = this._prepareOutputDirectory(audioPath, transcriptionOptions);
      transcriptionOptions.outputDir = outputDir;
      
      // 진행률 초기화
      if (this.progressCallback) {
        this.progressCallback({
          progress: 0,
          stage: 'starting',
          message: `음성 인식을 시작합니다... (${selectedEngine.engineType})`
        });
      }
      
      // 엔진 매니저를 통한 음성 인식 실행
      const result = await this.engineManager.transcribe(audioPath, transcriptionOptions, this.progressCallback);
      
      return {
        success: true,
        inputPath: audioPath,
        outputPath: result.outputFiles || [],
        text: result.text || '',
        segments: result.segments || [],
        language: result.language || transcriptionOptions.language,
        duration: result.duration || 0,
        format: transcriptionOptions.format,
        model: result.model || transcriptionOptions.model,
        engine: result.engine || selectedEngine.description
      };

    } catch (error) {
      // 실패시 임시 파일 정리
      await this._cleanupOnError(audioPath);
      throw error;
    } finally {
      this._resetState();
    }
  }

  /**
   * 사용 가능한 Whisper 모델 조회
   * @returns {Promise<Array>} 설치된 모델 목록
   */
  async getAvailableModels() {
    try {
      // 엔진 매니저 초기화 확인
      if (!this.initialized) {
        await this.initializeEngines();
      }

      const selectedEngine = this.engineManager.getSelectedEngine();
      if (!selectedEngine) {
        return this.supportedModels; // 기본 모델 목록 반환
      }

      // 선택된 엔진의 지원 모델 목록 반환
      const engine = this.engineManager.engines[selectedEngine.engineType];
      if (engine && engine.getSupportedModels) {
        return engine.getSupportedModels();
      }

      return this.supportedModels;
    } catch (error) {
      console.warn('모델 조회 실패:', error.message);
      return this.supportedModels; // 실패시 기본 모델 목록 반환
    }
  }

  /**
   * 지원되는 언어 목록 조회
   * @returns {Object} 언어 코드와 이름 매핑
   */
  getSupportedLanguages() {
    return this.supportedLanguages;
  }

  /**
   * 지원되는 출력 형식 목록
   * @returns {Array<string>} 지원 형식 목록
   */
  getSupportedFormats() {
    return ['txt', 'srt', 'vtt', 'json', 'tsv'];
  }

  /**
   * Whisper 설치 상태 검증
   * @returns {Promise<Object>} 검증 결과
   */
  async validateInstallation() {
    try {
      // 엔진 매니저 초기화 확인
      if (!this.initialized) {
        await this.initializeEngines();
      }

      const availableEngines = this.engineManager.getAvailableEngines();
      const selectedEngine = this.engineManager.getSelectedEngine();

      return {
        installed: availableEngines.length > 0,
        engines: availableEngines,
        selectedEngine: selectedEngine,
        totalEngines: Object.keys(this.engineManager.engines).length,
        engineDetails: availableEngines.map(engine => ({
          type: engine.engineType,
          description: engine.description,
          version: engine.version,
          features: engine.features || []
        }))
      };
    } catch (error) {
      return {
        installed: false,
        error: `설치 검증 실패: ${error.message}`,
        engines: [],
        selectedEngine: null
      };
    }
  }

  /**
   * 현재 진행 중인 인식 작업 취소
   */
  cancelTranscription() {
    if (this.isProcessing) {
      // 엔진 매니저를 통한 작업 취소
      this.engineManager.cancelCurrentProcess();
      this.abortController?.abort();
      this._resetState();
    }
  }

  /**
   * 사용자 정의 Whisper 경로 설정
   * @deprecated 새로운 엔진 매니저 사용
   * @param {string} customPath - 사용자가 지정한 Whisper 실행 파일 경로
   * @returns {Promise<Object>} 설정 결과
   */
  async setCustomWhisperPath(customPath) {
    console.warn('setCustomWhisperPath는 deprecated입니다. 새로운 엔진 선택 기능을 사용하세요.');
    return {
      success: false,
      message: '이 기능은 새로운 엔진 선택 기능으로 대체되었습니다.'
    };
  }

  /**
   * 현재 Whisper 설정 정보 조회
   * @returns {Object} 현재 설정 정보
   */
  getWhisperInfo() {
    const availableEngines = this.engineManager.getAvailableEngines();
    const selectedEngine = this.engineManager.getSelectedEngine();
    
    return {
      initialized: this.initialized,
      engines: availableEngines,
      selectedEngine: selectedEngine,
      supportedModels: this.supportedModels,
      totalEngines: Object.keys(this.engineManager.engines).length
    };
  }

  /**
   * Whisper 자동 감지 재시도
   * @returns {Promise<Object>} 감지 결과
   */
  async retryAutoDetection() {
    // 현재 설정 초기화
    this.initialized = false;

    try {
      await this.initializeEngines();
      
      const availableEngines = this.engineManager.getAvailableEngines();
      
      return {
        success: this.initialized,
        message: availableEngines.length > 0 
          ? `${availableEngines.length}개 엔진이 감지되었습니다.`
          : 'Whisper 자동 감지 실패. 수동으로 엔진을 설치해주세요.',
        whisperInfo: this.getWhisperInfo()
      };
    } catch (error) {
      return {
        success: false,
        message: `자동 감지 중 오류 발생: ${error.message}`,
        whisperInfo: this.getWhisperInfo()
      };
    }
  }

  /**
   * 상태 초기화
   * @private
   */
  _resetState() {
    this.isProcessing = false;
    this.progressCallback = null;
    this.abortController = null;
    this.currentProcess = null;
  }

  /**
   * 오디오 파일 경로 검증
   * @private
   */
  _validateAudioPath(audioPath) {
    if (!audioPath || typeof audioPath !== 'string') {
      throw new Error('유효하지 않은 오디오 파일 경로입니다.');
    }

    // 지원되는 오디오 형식 검증 (파일 존재 검증보다 먼저)
    const supportedAudioFormats = ['wav', 'mp3', 'aac', 'flac', 'm4a', 'ogg'];
    const ext = path.extname(audioPath).toLowerCase().slice(1);
    if (!supportedAudioFormats.includes(ext)) {
      throw new Error(`지원되지 않는 오디오 형식입니다: .${ext}`);
    }

    if (!fsSync.existsSync(audioPath)) {
      throw new Error(`오디오 파일을 찾을 수 없습니다: ${audioPath}`);
    }
  }

  /**
   * 인식 옵션 구성
   * @private
   */
  _buildOptions(options) {
    // outputFormats을 format으로 변환 (배열 지원)
    let format = options.format || options.outputFormats || 'srt';
    
    // 배열이면 첫 번째 값을 기본으로 하되, 모든 형식을 유지
    if (Array.isArray(format)) {
      // 여러 형식을 지원하기 위해 배열 그대로 유지
      format = format.length > 0 ? format : ['srt'];
    } else {
      // 단일 문자열이면 배열로 변환
      format = [format];
    }
    
    return {
      language: options.language || 'ko', // 한국어 기본
      model: options.model || 'base',
      format: format,
      verbose: options.verbose !== false,
      task: options.task || 'transcribe', // transcribe or translate
      temperature: options.temperature || 0,
      beamSize: options.beamSize || 5,
      patience: options.patience || 1.0,
      lengthPenalty: options.lengthPenalty || 1.0,
      suppressTokens: options.suppressTokens || '-1',
      initialPrompt: options.initialPrompt || '',
      condition: options.condition || '',
      fp16: options.fp16 !== false,
      outputDir: options.outputDir || null,
      
      // Advanced hallucination suppression (PR #1838)
      wordTimestamps: options.wordTimestamps !== false, // Enable by default for better results
      hallucinationSilenceThreshold: options.hallucinationSilenceThreshold || null, // Skip silence before hallucinations
      clipTimestamps: options.clipTimestamps || null // VAD-like functionality
    };
  }

  /**
   * 출력 디렉토리 준비
   * @private
   */
  _prepareOutputDirectory(audioPath, options) {
    if (options.outputDir) {
      return options.outputDir;
    }
    return path.dirname(audioPath);
  }

  /**
   * 오류 발생시 임시 파일 정리
   * @private
   */
  async _cleanupOnError(audioPath) {
    try {
      const outputDir = path.dirname(audioPath);
      const baseName = path.basename(audioPath, path.extname(audioPath));
      
      // 생성되었을 수 있는 임시 출력 파일들 삭제
      const possibleFiles = [
        path.join(outputDir, `${baseName}.txt`),
        path.join(outputDir, `${baseName}.srt`),
        path.join(outputDir, `${baseName}.vtt`),
        path.join(outputDir, `${baseName}.json`)
      ];
      
      for (const file of possibleFiles) {
        if (fsSync.existsSync(file)) {
          await fs.unlink(file);
        }
      }
    } catch (error) {
      // 정리 실패는 무시
      console.warn('임시 파일 정리 실패:', error.message);
    }
  }
}

module.exports = WhisperService;
