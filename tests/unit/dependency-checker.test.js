const DependencyChecker = require('../../src/main/dependency-checker');
const { spawn } = require('child_process');

// child_process.spawn 모킹
jest.mock('child_process');

describe('DependencyChecker', () => {
  let checker;
  let mockSpawn;

  beforeEach(() => {
    checker = new DependencyChecker();
    mockSpawn = require('child_process').spawn;
    jest.clearAllMocks();
  });

  describe('초기화', () => {
    test('초기 상태가 올바르게 설정되어야 함', () => {
      expect(checker.checks).toEqual({
        ffmpeg: { status: 'checking', version: null, path: null },
        whisper: { status: 'checking', version: null, path: null }
      });
    });
  });

  describe('FFmpeg 체크', () => {
    test('FFmpeg가 설치되어 있을 때 성공적으로 감지해야 함', async () => {
      // Mock process
      const mockProcess = {
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn()
      };

      mockSpawn.mockReturnValue(mockProcess);

      // Setup mock responses
      const ffmpegOutput = 'ffmpeg version 4.4.0 Copyright (c) 2000-2021';
      
      // Simulate process events
      setTimeout(() => {
        // stdout 데이터 이벤트 시뮬레이션
        const stdoutCallback = mockProcess.stdout.on.mock.calls
          .find(call => call[0] === 'data')[1];
        stdoutCallback(Buffer.from(ffmpegOutput));
        
        // close 이벤트 시뮬레이션
        const closeCallback = mockProcess.on.mock.calls
          .find(call => call[0] === 'close')[1];
        closeCallback(0);
      }, 10);

      await checker.checkFFmpeg();

      expect(checker.checks.ffmpeg.status).toBe('available');
      expect(checker.checks.ffmpeg.version).toBe('4.4.0');
      expect(checker.checks.ffmpeg.path).toBe('ffmpeg');
    });

    test('FFmpeg가 설치되지 않았을 때 missing 상태여야 함', async () => {
      const mockProcess = {
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn()
      };

      mockSpawn.mockReturnValue(mockProcess);

      setTimeout(() => {
        // error 이벤트 시뮬레이션
        const errorCallback = mockProcess.on.mock.calls
          .find(call => call[0] === 'error')[1];
        errorCallback(new Error('spawn ffmpeg ENOENT'));
      }, 10);

      await checker.checkFFmpeg();

      expect(checker.checks.ffmpeg.status).toBe('missing');
      expect(checker.checks.ffmpeg.error).toContain('FFmpeg check failed');
    });
  });

  describe('Whisper 체크', () => {
    test.skip('Whisper CLI가 설치되어 있을 때 성공적으로 감지해야 함', async () => {
      // 복잡한 새 검색 로직으로 인해 skip - 실제 integration test에서 테스트
      const mockProcess = {
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn()
      };

      mockSpawn.mockReturnValue(mockProcess);

      setTimeout(() => {
        const stdoutCallback = mockProcess.stdout.on.mock.calls
          .find(call => call[0] === 'data')[1];
        stdoutCallback(Buffer.from('usage: whisper [options] audio'));
        
        const closeCallback = mockProcess.on.mock.calls
          .find(call => call[0] === 'close')[1];
        closeCallback(0);
      }, 10);

      await checker.checkWhisper();

      expect(checker.checks.whisper.status).toBe('available');
      expect(checker.checks.whisper.path).toBe('whisper');
    });
  });

  describe('전체 의존성 체크', () => {
    test('모든 의존성이 사용 가능할 때 성공 반환', async () => {
      // FFmpeg와 Whisper 모두 사용 가능한 상태로 설정
      checker.checks.ffmpeg = { status: 'available', version: '4.4.0', path: 'ffmpeg' };
      checker.checks.whisper = { status: 'available', version: '1.0.0', path: 'whisper' };

      // checkFFmpeg와 checkWhisper 메서드를 모킹
      jest.spyOn(checker, 'checkFFmpeg').mockResolvedValue();
      jest.spyOn(checker, 'checkWhisper').mockResolvedValue();

      const result = await checker.checkAllDependencies();

      expect(result.success).toBe(true);
      expect(result.checks).toEqual(checker.checks);
      expect(result.recommendations).toHaveLength(0);
    });

    test('일부 의존성이 누락되었을 때 실패 반환', async () => {
      // FFmpeg는 사용 가능하지만 Whisper는 누락
      checker.checks.ffmpeg = { status: 'available', version: '4.4.0', path: 'ffmpeg' };
      checker.checks.whisper = { status: 'missing', error: 'Not found' };

      jest.spyOn(checker, 'checkFFmpeg').mockResolvedValue();
      jest.spyOn(checker, 'checkWhisper').mockResolvedValue();

      const result = await checker.checkAllDependencies();

      expect(result.success).toBe(false);
      expect(result.recommendations).toHaveLength(1);
      expect(result.recommendations[0].type).toBe('whisper');
    });
  });

  describe('권장사항 생성', () => {
    test('FFmpeg가 누락되었을 때 적절한 권장사항 제공', () => {
      checker.checks.ffmpeg = { status: 'missing' };
      checker.checks.whisper = { status: 'available' };

      const recommendations = checker.getRecommendations();

      expect(recommendations).toHaveLength(1);
      expect(recommendations[0].type).toBe('ffmpeg');
      expect(recommendations[0].title).toContain('FFmpeg');
      expect(recommendations[0].solutions).toHaveLength(3); // 3개 플랫폼
    });

    test('Whisper가 누락되었을 때 적절한 권장사항 제공', () => {
      checker.checks.ffmpeg = { status: 'available' };
      checker.checks.whisper = { status: 'missing' };

      const recommendations = checker.getRecommendations();

      expect(recommendations).toHaveLength(1);
      expect(recommendations[0].type).toBe('whisper');
      expect(recommendations[0].title).toContain('Whisper');
      expect(recommendations[0].solutions).toHaveLength(2); // 2개 설치 방법
    });

    test('모든 의존성이 사용 가능할 때 빈 권장사항 반환', () => {
      checker.checks.ffmpeg = { status: 'available' };
      checker.checks.whisper = { status: 'available' };

      const recommendations = checker.getRecommendations();

      expect(recommendations).toHaveLength(0);
    });
  });

  describe('시스템 정보', () => {
    test('시스템 정보를 올바르게 반환해야 함', () => {
      const systemInfo = checker.getSystemInfo();

      expect(systemInfo).toHaveProperty('platform');
      expect(systemInfo).toHaveProperty('arch');
      expect(systemInfo).toHaveProperty('nodeVersion');
      expect(systemInfo).toHaveProperty('detectedWhisperCount');
      expect(systemInfo).toHaveProperty('searchCapabilities');
    });
  });
});
