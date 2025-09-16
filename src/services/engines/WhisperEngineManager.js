const WhisperCppEngine = require('./WhisperCppEngine');
const WhisperCliEngine = require('./WhisperCliEngine');
const WhisperPythonEngine = require('./WhisperPythonEngine');
const WhisperMLXEngine = require('./WhisperMLXEngine');

/**
 * Whisper 엔진 통합 관리자
 * 모든 Whisper 엔진의 감지, 선택, 실행을 통합 관리
 */
class WhisperEngineManager {
  constructor() {
    this.engines = {
      'whisper.cpp': new WhisperCppEngine(),
      'python-whisper': new WhisperPythonEngine(),
      'openai-whisper': new WhisperCliEngine(),
      'mlx': new WhisperMLXEngine()
    };
    
    this.selectedEngine = null;
    this.engineStates = {};
    this.initialized = false;
  }

  /**
   * 모든 엔진의 설치 상태를 확인
   * @returns {Promise<Object>} 엔진별 상태 정보
   */
  async detectAllEngines() {
    console.log('🔍 모든 Whisper 엔진 감지 시작...');
    
    const detectionResults = {};
    
    for (const [engineType, engine] of Object.entries(this.engines)) {
      try {
        console.log(`🔎 ${engineType} 엔진 감지 중...`);
        const result = await engine.detect();
        detectionResults[engineType] = result;
        this.engineStates[engineType] = result;
        
        if (result.available) {
          console.log(`✅ ${engineType} 엔진 사용 가능: ${result.version || 'unknown'}`);
        } else {
          console.log(`❌ ${engineType} 엔진 사용 불가: ${result.error || 'Not found'}`);
        }
      } catch (error) {
        console.error(`❌ ${engineType} 엔진 감지 실패:`, error.message);
        detectionResults[engineType] = {
          available: false,
          error: error.message,
          installationGuide: engine.getInstallationGuide()
        };
        this.engineStates[engineType] = detectionResults[engineType];
      }
    }
    
    this.initialized = true;
    return detectionResults;
  }

  /**
   * 사용 가능한 엔진 목록 반환 (UI용 상세 정보 포함)
   * @returns {Array} 엔진 정보 객체 배열
   */
  getAvailableEngines() {
    const engineDefinitions = {
      'whisper.cpp': {
        name: 'Whisper.cpp',
        description: 'C++ 구현체 - 빠른 속도'
      },
      'whisper-cli': {
        name: 'Python Whisper CLI',
        description: 'OpenAI 공식 CLI'
      },
      'python-whisper': {
        name: 'Python Whisper API',
        description: 'Python 라이브러리'
      },
      'mlx': {
        name: 'Lightning Whisper MLX',
        description: 'Apple Silicon 최적화'
      }
    };

    return Object.entries(this.engineStates).map(([engineType, state]) => ({
      type: engineType,
      name: engineDefinitions[engineType]?.name || engineType,
      description: engineDefinitions[engineType]?.description || '',
      isInstalled: state.available,
      available: state.available,
      path: state.path || null,
      version: state.version || 'unknown',
      error: state.error || null
    }));
  }

  /**
   * 설치된 엔진만 반환 (내부 로직용)
   * @returns {Array} 사용 가능한 엔진 타입 배열
   */
  getInstalledEngineTypes() {
    return Object.entries(this.engineStates)
      .filter(([_, state]) => state.available)
      .map(([engineType, _]) => engineType);
  }

  /**
   * 특정 엔진 선택
   * @param {string} engineType - 선택할 엔진 타입
   * @returns {boolean} 선택 성공 여부
   */
  selectEngine(engineType) {
    if (!this.engineStates[engineType]?.available) {
      throw new Error(`엔진 '${engineType}'은 사용할 수 없습니다.`);
    }
    
    this.selectedEngine = engineType;
    console.log(`🎯 선택된 엔진: ${engineType}`);
    return true;
  }

  /**
   * 자동으로 최적 엔진 선택 (사용자가 선택하지 않은 경우)
   * 우선순위: MLX > cpp > cli > python
   */
  autoSelectEngine() {
    const priority = ['mlx', 'cpp', 'cli', 'python'];
    const installedEngines = this.getInstalledEngineTypes();
    
    for (const engineType of priority) {
      if (installedEngines.includes(engineType)) {
        this.selectEngine(engineType);
        console.log(`🤖 자동 선택된 엔진: ${engineType}`);
        return engineType;
      }
    }
    
    throw new Error('사용 가능한 Whisper 엔진이 없습니다.');
  }

  /**
   * 현재 선택된 엔진 정보 반환
   * @returns {Object|null} 선택된 엔진 정보
   */
  getSelectedEngine() {
    if (!this.selectedEngine) {
      return null;
    }

    const engineState = this.engineStates[this.selectedEngine];
    if (!engineState || !engineState.available) {
      return null;
    }

    return {
      engineType: this.selectedEngine,
      ...engineState
    };
  }

  /**
   * 현재 선택된 엔진으로 음성 인식 실행
   * @param {string} audioPath - 오디오 파일 경로
   * @param {Object} options - 인식 옵션
   * @param {Function} onProgress - 진행률 콜백
   * @returns {Promise<Object>} 인식 결과
   */
  async transcribe(audioPath, options = {}, onProgress = null) {
    if (!this.selectedEngine) {
      this.autoSelectEngine();
    }
    
    const engine = this.engines[this.selectedEngine];
    if (!engine) {
      throw new Error(`선택된 엔진 '${this.selectedEngine}'을 찾을 수 없습니다.`);
    }
    
    console.log(`🎤 ${this.selectedEngine} 엔진으로 음성 인식 시작`);
    
    return await engine.transcribe(audioPath, options, onProgress);
  }

  /**
   * 엔진별 설치 가이드 정보 반환
   * @returns {Object} 엔진별 설치 가이드
   */
  getInstallationGuides() {
    const guides = {};
    
    for (const [engineType, engine] of Object.entries(this.engines)) {
      guides[engineType] = engine.getInstallationGuide();
    }
    
    return guides;
  }

  /**
   * 특정 엔진의 설치 가이드 정보 반환
   * @param {string} engineType - 엔진 타입
   * @returns {Object} 설치 가이드
   */
  getInstallationGuide(engineType) {
    const engine = this.engines[engineType];
    if (!engine) {
      throw new Error(`알 수 없는 엔진 타입: ${engineType}`);
    }
    
    return engine.getInstallationGuide();
  }

  /**
   * 특정 엔진의 설치 실행
   * @param {string} engineType - 설치할 엔진 타입
   * @returns {Promise<Object>} 설치 결과
   */
  async installEngine(engineType) {
    const engine = this.engines[engineType];
    if (!engine) {
      throw new Error(`알 수 없는 엔진 타입: ${engineType}`);
    }
    
    console.log(`📦 ${engineType} 엔진 설치 시작...`);
    
    if (typeof engine.install === 'function') {
      return await engine.install();
    } else {
      throw new Error(`${engineType} 엔진은 자동 설치를 지원하지 않습니다. 수동 설치 가이드를 참조하세요.`);
    }
  }

  /**
   * 현재 관리자 상태 정보 반환
   * @returns {Object} 상태 정보
   */
  getStatus() {
    return {
      initialized: this.initialized,
      selectedEngine: this.selectedEngine,
      engineStates: this.engineStates,
      availableEngines: this.getAvailableEngines()
    };
  }

  /**
   * 특정 엔진의 지원 모델 목록 반환
   * @param {string} engineType - 엔진 타입 (선택사항, 기본값은 현재 선택된 엔진)
   * @returns {Array} 지원 모델 목록
   */
  getSupportedModels(engineType = null) {
    const targetEngine = engineType || this.selectedEngine;
    if (!targetEngine) {
      throw new Error('엔진이 선택되지 않았습니다.');
    }
    
    const engine = this.engines[targetEngine];
    if (!engine) {
      throw new Error(`알 수 없는 엔진 타입: ${targetEngine}`);
    }
    
    return engine.getSupportedModels();
  }

  /**
   * 현재 선택된 엔진 타입 반환
   * @returns {string|null} 선택된 엔진 타입 또는 null
   */
  getSelectedEngineType() {
    return this.selectedEngine;
  }

  /**
   * 현재 실행 중인 프로세스 취소
   */
  cancelCurrentProcess() {
    if (!this.selectedEngine) {
      console.log('🛑 취소할 활성 엔진이 없습니다.');
      return;
    }

    const engine = this.engines[this.selectedEngine];
    if (!engine) {
      console.log('🛑 선택된 엔진을 찾을 수 없습니다.');
      return;
    }

    if (typeof engine.cancelCurrentProcess === 'function') {
      console.log(`🛑 ${this.selectedEngine} 엔진 프로세스 취소 중...`);
      engine.cancelCurrentProcess();
    } else {
      console.log(`🛑 ${this.selectedEngine} 엔진은 프로세스 취소를 지원하지 않습니다.`);
    }
  }

  /**
   * 모든 엔진 정리 (프로세스 종료 시)
   */
  cleanup() {
    for (const engine of Object.values(this.engines)) {
      if (typeof engine.cleanup === 'function') {
        engine.cleanup();
      }
    }
    
    this.selectedEngine = null;
    this.engineStates = {};
    this.initialized = false;
  }
}

module.exports = WhisperEngineManager;
