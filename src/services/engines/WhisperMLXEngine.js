const BaseWhisperEngine = require('./BaseWhisperEngine');
const path = require('path');
const fs = require('fs');
const os = require('os');

/**
 * Lightning Whisper MLX 엔진 구현
 * Apple Silicon 최적화된 고속 Whisper 구현체 (10x faster than Whisper CPP)
 */
class WhisperMLXEngine extends BaseWhisperEngine {
  constructor() {
    super('mlx');
    this.supportedModels = [
      'tiny', 'small', 'distil-small.en', 'base', 'medium', 'distil-medium.en',
      'large', 'large-v2', 'distil-large-v2', 'large-v3', 'large-v3-turbo', 'distil-large-v3'
    ];
    this.supportedQuantizations = [null, '4bit', '8bit'];
    this.isAppleSilicon = this._checkAppleSilicon();
  }

  /**
   * MLX Whisper 감지 및 상태 확인
   * @returns {Promise<Object>} 감지 결과
   */
  async detect() {
    // Apple Silicon 체크
    if (!this.isAppleSilicon) {
      return {
        available: false,
        engineType: 'mlx',
        error: 'MLX Whisper는 Apple Silicon Mac에서만 지원됩니다',
        installationGuide: this.getInstallationGuide()
      };
    }

    try {
      // Python이 설치되어 있는지 확인
      console.log('🐍 Python 환경 확인 중...');
      const pythonResult = await this._runCommand('python', ['--version']);
      let pythonCmd = 'python';
      
      if (!pythonResult.success) {
        console.log('🐍 python3으로 재시도...');
        const python3Result = await this._runCommand('python3', ['--version']);
        if (!python3Result.success) {
          return {
            available: false,
            engineType: 'mlx',
            error: 'Python이 설치되지 않았습니다',
            installationGuide: this.getInstallationGuide()
          };
        }
        pythonCmd = 'python3';
      }
      
      console.log(`🐍 Python 명령어: ${pythonCmd}`);

      // lightning-whisper-mlx 모듈이 설치되어 있는지 확인
      console.log('⚡ Lightning Whisper MLX 모듈 확인 중...');
      const mlxCheck = await this._runCommand(pythonCmd, ['-c', 'import lightning_whisper_mlx; print("available")'], 15000);
      
      if (mlxCheck.success && mlxCheck.stdout.includes('available')) {
        this.path = pythonCmd;
        this.isAvailable = true;
        
        // 버전 정보 추출 시도
        try {
          const versionResult = await this._runCommand(pythonCmd, ['-c', 'import lightning_whisper_mlx; print(lightning_whisper_mlx.__version__)'], 10000);
          this.version = versionResult.stdout.trim() || 'unknown';
        } catch (e) {
          this.version = 'unknown';
        }
        
        console.log(`✅ Lightning Whisper MLX 발견: ${pythonCmd} lightning_whisper_mlx (${this.version})`);
        
        return {
          available: true,
          engineType: 'mlx',
          path: this.path,
          version: this.version,
          description: 'Lightning Whisper MLX - 10x faster than Whisper CPP',
          features: ['Apple Silicon 최적화', '10배 빠른 처리 속도', '배치 디코딩', 'Distilled 모델', 'Quantization 지원']
        };
      }

      // lightning_whisper_mlx CLI 명령어는 존재하지 않음 (Python API 전용)
      
    } catch (error) {
      // Lightning Whisper MLX가 설치되지 않음
    }

    return {
      available: false,
      engineType: 'mlx',
      error: 'Lightning Whisper MLX가 설치되지 않았습니다',
      installationGuide: this.getInstallationGuide()
    };
  }

  /**
   * 음성 인식 실행
   * @param {string} audioPath - 오디오 파일 경로
   * @param {Object} options - 인식 옵션
   * @param {Function} onProgress - 진행률 콜백
   * @returns {Promise<Object>} 인식 결과
   */
  async transcribe(audioPath, options = {}, onProgress = null) {
    if (!this.isAvailable) {
      throw new Error('Lightning Whisper MLX가 설치되지 않았습니다.');
    }

    const outputDir = options.outputDir || path.dirname(audioPath);
    
    // Lightning Whisper MLX는 Python API만 지원
    return this._transcribeWithPython(audioPath, options, onProgress);
  }

  /**
   * Python API로 Lightning Whisper MLX 실행
   * @param {string} audioPath - 오디오 파일 경로
   * @param {Object} options - 인식 옵션
   * @param {Function} onProgress - 진행률 콜백
   * @returns {Promise<Object>} 인식 결과
   * @private
   */
  async _transcribeWithPython(audioPath, options, onProgress) {
    const outputDir = options.outputDir || path.dirname(audioPath);
    const model = options.model || 'distil-small.en';
    const batchSize = options.batch_size || 12;
    const quant = options.quantization || null;
    
    // Python 스크립트 생성
    const pythonScript = this._generatePythonScript(audioPath, model, batchSize, quant, options);
    const scriptPath = path.join(outputDir, 'lightning_whisper_mlx_script.py');
    
    try {
      fs.writeFileSync(scriptPath, pythonScript);
      
      console.log(`🚀 Lightning Whisper MLX Python 실행: ${this.path} ${scriptPath}`);

      return new Promise((resolve, reject) => {
        const { spawn } = require('child_process');
        
        this.currentProcess = spawn(this.path, [scriptPath]);
        let output = '';
        let errorOutput = '';

        this.currentProcess.stdout.on('data', (data) => {
          output += data.toString();
          
          // 진행률 파싱
          if (onProgress) {
            this._parseProgress(data.toString(), onProgress);
          }
        });

        this.currentProcess.stderr.on('data', (data) => {
          errorOutput += data.toString();
        });

        this.currentProcess.on('close', (code) => {
          this.currentProcess = null;
          
          // 임시 스크립트 파일 삭제
          try {
            fs.unlinkSync(scriptPath);
          } catch (e) {
            // 파일 삭제 실패 무시
          }
          
          if (code === 0) {
            try {
              // 출력에서 JSON 결과 파싱
              const resultMatch = output.match(/LIGHTNING_RESULT_START(.*?)LIGHTNING_RESULT_END/s);
              if (resultMatch) {
                const result = JSON.parse(resultMatch[1]);
                
                resolve({
                  success: true,
                  engine: 'Lightning Whisper MLX',
                  model: model,
                  text: result.text || '',
                  segments: result.segments || [],
                  language: result.language || options.language,
                  outputFiles: [],
                  rawOutput: output
                });
              } else {
                throw new Error('Lightning Whisper MLX 결과를 파싱할 수 없습니다');
              }
            } catch (parseError) {
              reject(new Error(`Lightning Whisper MLX 결과 파싱 실패: ${parseError.message}`));
            }
          } else {
            reject(new Error(`Lightning Whisper MLX Python 실행 실패 (코드 ${code}): ${errorOutput}`));
          }
        });

        this.currentProcess.on('error', (error) => {
          this.currentProcess = null;
          
          // 임시 스크립트 파일 삭제
          try {
            fs.unlinkSync(scriptPath);
          } catch (e) {
            // 파일 삭제 실패 무시
          }
          
          reject(new Error(`Lightning Whisper MLX Python 실행 오류: ${error.message}`));
        });
      });
    } catch (error) {
      throw new Error(`Python 스크립트 생성 실패: ${error.message}`);
    }
  }

  /**
   * 지원하는 모델 목록 반환
   * @returns {Array<string>} 모델 목록
   */
  getSupportedModels() {
    return this.supportedModels;
  }

  /**
   * 설치 가이드 정보 반환
   * @returns {Object} 설치 가이드
   */
  getInstallationGuide() {
    return {
      engineType: 'mlx',
      title: 'Lightning Whisper MLX 설치 가이드',
      description: 'Apple Silicon 최적화된 초고속 Whisper 구현체 (10x faster than Whisper CPP)',
      requirements: [
        'Apple Silicon Mac (M1, M2, M3 등)',
        'Python 3.8 이상',
        'pip 패키지 관리자'
      ],
      installation: {
        pip: [
          'pip install lightning-whisper-mlx'
        ],
        upgrade: [
          'pip install --upgrade lightning-whisper-mlx'
        ]
      },
      features: [
        'Apple Silicon 최적화',
        '10배 빠른 처리 속도 (vs Whisper CPP)',
        '4배 빠른 처리 속도 (vs 기존 MLX Whisper)',
        '배치 디코딩으로 높은 처리량',
        'Distilled 모델 지원 (빠른 디코딩)',
        'Quantization 지원 (4bit, 8bit)',
        '메모리 효율성'
      ],
      supportedModels: this.supportedModels,
      supportedQuantizations: this.supportedQuantizations,
      performance: {
        'batch_size': '기본값 12, 높을수록 처리량 증가 (메모리 고려)',
        'distilled_models': 'distil-small.en, distil-medium.en, distil-large-v2/v3',
        'quantization': '4bit/8bit로 메모리 사용량 감소'
      },
      verification: 'python -c "import lightning_whisper_mlx"',
      troubleshooting: {
        'apple_silicon_only': 'Apple Silicon Mac에서만 지원됩니다',
        'python_version': 'Python 3.8 이상 필요',
        'memory_error': '충분한 통합 메모리 필요 (모델 크기에 따라)',
        'batch_size_adjustment': '메모리 부족 시 batch_size 감소'
      }
    };
  }

  /**
   * 자동 설치 실행
   * @returns {Promise<Object>} 설치 결과
   */
  async install() {
    console.log('📦 MLX Whisper 자동 설치 시작...');
    
    if (!this.isAppleSilicon) {
      return {
        success: false,
        error: 'MLX Whisper는 Apple Silicon Mac에서만 지원됩니다',
        suggestions: ['Apple Silicon Mac (M1, M2, M3 등)에서만 설치 가능']
      };
    }
    
    try {
      // pip를 통한 설치 시도
      const pipCommand = this.path === 'python3' ? 'pip3' : 'pip';
      
      console.log(`📦 MLX 프레임워크 설치 중... (pip: ${pipCommand})`);
      
      // 1단계: MLX 프레임워크 설치
      const mlxResult = await this._runCommand(pipCommand, ['install', 'mlx'], { timeout: 300000 }); // 5분
      
      if (!mlxResult.success) {
        throw new Error(`MLX 프레임워크 설치 실패: ${mlxResult.stderr || mlxResult.error}`);
      }
      
      console.log('✅ MLX 프레임워크 설치 완료');
      console.log('📦 Lightning Whisper MLX 설치 중...');
      
      // 2단계: Lightning Whisper MLX 설치
      const whisperResult = await this._runCommand(pipCommand, ['install', 'lightning-whisper-mlx'], { timeout: 300000 }); // 5분
      
      if (whisperResult.success) {
        console.log('✅ Lightning Whisper MLX 설치 완료');
        
        // 설치 후 재감지
        const detectResult = await this.detect();
        
        if (detectResult.available) {
          return {
            success: true,
            message: 'Lightning Whisper MLX가 성공적으로 설치되었습니다.',
            version: this.version,
            performance: 'Apple Silicon 최적화로 10배 빠른 처리 속도 제공'
          };
        } else {
          throw new Error('설치 후 Lightning Whisper MLX를 찾을 수 없습니다.');
        }
      } else {
        throw new Error(`Lightning Whisper MLX 설치 실패: ${whisperResult.stderr || whisperResult.error}`);
      }
    } catch (error) {
      console.error('Lightning Whisper MLX 자동 설치 실패:', error.message);
      
      return {
        success: false,
        error: error.message,
        suggestions: [
          'pip install lightning-whisper-mlx 명령어로 수동 설치',
          'Python과 pip가 올바르게 설치되어 있는지 확인',
          'Apple Silicon Mac에서 실행 중인지 확인',
          '충분한 디스크 공간 및 통합 메모리 확보'
        ]
      };
    }
  }

  /**
   * Apple Silicon 여부 확인
   * @returns {boolean} Apple Silicon 여부
   * @private
   */
  _checkAppleSilicon() {
    const platform = os.platform();
    const arch = os.arch();
    
    if (platform === 'darwin' && arch === 'arm64') {
      return true;
    }
    
    // x86 Mac에서 Rosetta를 통해 실행 중일 수도 있음
    if (platform === 'darwin' && arch === 'x64') {
      try {
        const { execSync } = require('child_process');
        const result = execSync('sysctl -n machdep.cpu.brand_string', { encoding: 'utf8' });
        return result.includes('Apple');
      } catch (error) {
        return false;
      }
    }
    
    return false;
  }

  /**
   * Python 스크립트 생성
   * @param {string} audioPath - 오디오 파일 경로
   * @param {string} model - 모델 이름
   * @param {number} batchSize - 배치 크기
   * @param {string|null} quant - 양자화 설정
   * @param {Object} options - 옵션
   * @returns {string} Python 스크립트
   * @private
   */
  _generatePythonScript(audioPath, model, batchSize, quant, options) {
    return `#!/usr/bin/env python3
from lightning_whisper_mlx import LightningWhisperMLX
import json
import sys

try:
    # Lightning Whisper MLX 초기화
    whisper = LightningWhisperMLX(
        model="${model}",
        batch_size=${batchSize},
        quant=${quant ? `"${quant}"` : 'None'}
    )
    
    print("Lightning Whisper MLX 모델 로딩 완료")
    
    # 음성 인식 실행 (GitHub issue #2755, OpenAI PR #1903 기반 hallucination 방지 최적화)
    transcribe_kwargs = {
        "audio_path": "${audioPath}",
        "language": "${options.language || 'ko'}",
        "temperature": 0.0,  # deterministic output, reduces hallucination
        "beam_size": 8,      # max beam size for preventing hallucination loops (GitHub #2755)
        "no_speech_threshold": 0.6,  # proper silence detection
        "logprob_threshold": -1.0,   # log probability threshold for decoder fail
        "compression_ratio_threshold": 2.4  # entropy threshold for decoder fail
    }
    
    # Advanced hallucination suppression (PR #1838) - requires word timestamps
    if ${options.wordTimestamps !== false ? 'True' : 'False'}:
        transcribe_kwargs["word_timestamps"] = True
        ${options.hallucinationSilenceThreshold && options.hallucinationSilenceThreshold > 0 ? 
          `transcribe_kwargs["hallucination_silence_threshold"] = ${options.hallucinationSilenceThreshold}` : 
          '# hallucination_silence_threshold not specified'}
        ${options.clipTimestamps ? 
          `transcribe_kwargs["clip_timestamps"] = "${options.clipTimestamps}"` : 
          '# clip_timestamps not specified'}
    
    result = whisper.transcribe(**transcribe_kwargs)
    
    # 결과를 JSON 형태로 출력
    print("LIGHTNING_RESULT_START")
    print(json.dumps({
        "text": result.get("text", ""),
        "segments": result.get("segments", []),
        "language": result.get("language", "${options.language || ''}")
    }, ensure_ascii=False))
    print("LIGHTNING_RESULT_END")
    
except Exception as e:
    print(f"Lightning Whisper MLX 오류: {e}", file=sys.stderr)
    sys.exit(1)
`;
  }

  /**
   * 진행률 파싱
   * @param {string} output - 출력 문자열
   * @param {Function} onProgress - 진행률 콜백
   * @private
   */
  _parseProgress(output, onProgress) {
    if (output.includes('Lightning Whisper MLX 모델 로딩')) {
      onProgress({
        progress: 20,
        stage: 'loading',
        message: 'Lightning Whisper MLX 모델 로딩 중...'
      });
    } else if (output.includes('Loading model')) {
      onProgress({
        progress: 30,
        stage: 'loading',
        message: 'Apple Silicon 최적화 모델 로딩 중...'
      });
    } else if (output.includes('Detecting language')) {
      onProgress({
        progress: 40,
        stage: 'detecting',
        message: '언어 감지 중...'
      });
    } else if (output.includes('Transcribing')) {
      onProgress({
        progress: 60,
        stage: 'processing',
        message: 'Lightning Whisper MLX로 초고속 음성 인식 중...'
      });
    } else if (output.includes('LIGHTNING_RESULT_START')) {
      onProgress({
        progress: 95,
        stage: 'finalizing',
        message: '결과 처리 중...'
      });
    }
  }

  /**
   * 파일 존재 확인
   * @param {string} filePath - 파일 경로
   * @returns {boolean} 파일 존재 여부
   * @private
   */
  _fileExists(filePath) {
    try {
      return fs.existsSync(filePath);
    } catch (error) {
      return false;
    }
  }

  /**
   * 현재 실행 중인 프로세스 취소
   */
  cancelCurrentProcess() {
    if (this.currentProcess) {
      console.log('🛑 MLX Whisper 프로세스 취소 중...');
      this.currentProcess.kill('SIGTERM');
      this.currentProcess = null;
    }
  }
}

module.exports = WhisperMLXEngine;
