const WhisperService = require('../../src/services/whisper-service');
const path = require('path');

describe('WhisperService', () => {
  let whisperService;

  beforeEach(() => {
    whisperService = new WhisperService();
  });

  afterEach(() => {
    if (whisperService.isProcessing) {
      whisperService.cancelTranscription();
    }
  });

  describe('초기화', () => {
    test('WhisperService 인스턴스가 올바르게 생성되어야 함', () => {
      expect(whisperService).toBeInstanceOf(WhisperService);
      expect(whisperService.engineManager).toBeDefined();
      expect(whisperService.supportedLanguages).toBeDefined();
      expect(whisperService.supportedModels).toBeDefined();
    });

    test('기본 설정이 올바르게 초기화되어야 함', () => {
      expect(whisperService.isProcessing).toBe(false);
      expect(whisperService.chunkThreshold).toBe(1800);
      expect(whisperService.supportedLanguages).toHaveProperty('ko');
      expect(whisperService.supportedLanguages).toHaveProperty('en');
    });
  });

  describe('엔진 관리', () => {
    test('getAvailableEngines 메서드가 존재해야 함', () => {
      expect(typeof whisperService.getAvailableEngines).toBe('function');
    });

    test('setSelectedEngine 메서드가 존재해야 함', () => {
      expect(typeof whisperService.setSelectedEngine).toBe('function');
    });

    test('getSelectedEngine 메서드가 존재해야 함', () => {
      expect(typeof whisperService.getSelectedEngine).toBe('function');
    });

    test('installEngine 메서드가 존재해야 함', () => {
      expect(typeof whisperService.installEngine).toBe('function');
    });
  });

  describe('설정 정보', () => {
    test('지원되는 언어 목록을 반환해야 함', () => {
      const languages = whisperService.getSupportedLanguages();
      expect(languages).toHaveProperty('ko', '한국어');
      expect(languages).toHaveProperty('en', '영어');
      expect(Object.keys(languages).length).toBeGreaterThan(0);
    });

    test('지원되는 형식 목록을 반환해야 함', () => {
      const formats = whisperService.getSupportedFormats();
      expect(Array.isArray(formats)).toBe(true);
      expect(formats).toContain('txt');
      expect(formats).toContain('srt');
      expect(formats).toContain('vtt');
      expect(formats).toContain('json');
    });

    test('지원되는 모델 목록을 반환해야 함', async () => {
      const models = await whisperService.getAvailableModels();
      expect(Array.isArray(models)).toBe(true);
      expect(models).toContain('base');
      expect(models).toContain('small');
    });
  });

  describe('유효성 검증', () => {
    test('유효하지 않은 오디오 경로에 대해 오류를 던져야 함', () => {
      expect(() => {
        whisperService._validateAudioPath('');
      }).toThrow('유효하지 않은 오디오 파일 경로입니다');

      expect(() => {
        whisperService._validateAudioPath('/path/file.xyz');
      }).toThrow('지원되지 않는 오디오 형식입니다');

      expect(() => {
        whisperService._validateAudioPath('/nonexistent/file.mp3');
      }).toThrow('오디오 파일을 찾을 수 없습니다');
    });
  });

  describe('옵션 구성', () => {
    test('기본 옵션이 올바르게 구성되어야 함', () => {
      const options = whisperService._buildOptions({});
      expect(options.language).toBe('ko');
      expect(options.model).toBe('base');
      expect(options.format).toEqual(['srt']);
      expect(options.task).toBe('transcribe');
    });

    test('사용자 옵션이 올바르게 적용되어야 함', () => {
      const userOptions = {
        language: 'en',
        model: 'large',
        format: ['txt', 'json'],
        task: 'translate'
      };
      const options = whisperService._buildOptions(userOptions);
      expect(options.language).toBe('en');
      expect(options.model).toBe('large');
      expect(options.format).toEqual(['txt', 'json']);
      expect(options.task).toBe('translate');
    });

    test('단일 형식이 배열로 변환되어야 함', () => {
      const options = whisperService._buildOptions({ format: 'txt' });
      expect(options.format).toEqual(['txt']);
    });
  });

  describe('상태 관리', () => {
    test('상태 초기화가 올바르게 작동해야 함', () => {
      whisperService.isProcessing = true;
      whisperService.progressCallback = jest.fn();
      whisperService.abortController = new AbortController();

      whisperService._resetState();

      expect(whisperService.isProcessing).toBe(false);
      expect(whisperService.progressCallback).toBeNull();
      expect(whisperService.abortController).toBeNull();
    });
  });

  describe('Whisper 정보', () => {
    test('getWhisperInfo가 올바른 구조를 반환해야 함', () => {
      const info = whisperService.getWhisperInfo();
      expect(info).toHaveProperty('initialized');
      expect(info).toHaveProperty('engines');
      expect(info).toHaveProperty('selectedEngine');
      expect(info).toHaveProperty('supportedModels');
      expect(info).toHaveProperty('totalEngines');
    });
  });

  describe('설치 검증', () => {
    test('validateInstallation이 Promise를 반환해야 함', () => {
      const result = whisperService.validateInstallation();
      expect(result).toBeInstanceOf(Promise);
    });
  });

  describe('Deprecated 메서드', () => {
    test('setWhisperPath가 deprecated 경고를 출력해야 함', () => {
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      whisperService.setWhisperPath('/some/path');
      expect(consoleSpy).toHaveBeenCalledWith(
        'setWhisperPath는 deprecated입니다. 새로운 엔진 매니저를 사용하세요.'
      );
      consoleSpy.mockRestore();
    });

    test('setCustomWhisperPath가 deprecated 메시지를 반환해야 함', async () => {
      const result = await whisperService.setCustomWhisperPath('/some/path');
      expect(result.success).toBe(false);
      expect(result.message).toContain('새로운 엔진 선택 기능으로 대체');
    });
  });
});
