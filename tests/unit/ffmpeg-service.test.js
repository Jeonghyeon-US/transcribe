const FFmpegService = require('../../src/services/ffmpeg-service');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// Mock child_process for testing
jest.mock('child_process');
jest.mock('fs');

describe('FFmpegService', () => {
  let ffmpegService;
  let mockSpawn;

  beforeEach(() => {
    ffmpegService = new FFmpegService();
    mockSpawn = require('child_process').spawn;
    jest.clearAllMocks();
  });

  describe('Constructor', () => {
    test('should initialize with default state', () => {
      expect(ffmpegService.isProcessing).toBe(false);
      expect(ffmpegService.currentProcess).toBeNull();
      expect(ffmpegService.progressCallback).toBeNull();
    });
  });

  describe('getSupportedFormats', () => {
    test('should return array of supported video formats', () => {
      const formats = ffmpegService.getSupportedFormats();
      
      expect(Array.isArray(formats)).toBe(true);
      expect(formats).toContain('mp4');
      expect(formats).toContain('avi');
      expect(formats).toContain('mov');
      expect(formats.length).toBeGreaterThan(0);
    });
  });

  describe('Path Validation', () => {
    test('should throw error for invalid video path', () => {
      expect(() => {
        ffmpegService._validateInputPath('');
      }).toThrow('유효하지 않은 비디오 파일 경로입니다.');

      expect(() => {
        ffmpegService._validateInputPath(null);
      }).toThrow('유효하지 않은 비디오 파일 경로입니다.');
    });

    test('should throw error for non-existent file', () => {
      // Mock fs.existsSync to return false
      const fsSync = require('fs');
      fsSync.existsSync = jest.fn().mockReturnValue(false);

      expect(() => {
        ffmpegService._validateInputPath('/nonexistent/video.mp4');
      }).toThrow('비디오 파일을 찾을 수 없습니다');
    });

    test('should throw error for unsupported format', () => {
      const fsSync = require('fs');
      fsSync.existsSync = jest.fn().mockReturnValue(true);

      expect(() => {
        ffmpegService._validateInputPath('/path/video.xyz');
      }).toThrow('지원되지 않는 파일 형식입니다');
    });

    test('should throw error for unsafe output path', () => {
      expect(() => {
        ffmpegService._validateOutputPath('../../../etc/passwd');
      }).toThrow('안전하지 않은 출력 경로입니다');
    });

    test('should accept valid paths', () => {
      const fsSync = require('fs');
      fsSync.existsSync = jest.fn().mockReturnValue(true);

      expect(() => {
        ffmpegService._validateInputPath('/valid/path/video.mp4');
      }).not.toThrow();

      expect(() => {
        ffmpegService._validateOutputPath('/safe/output/audio.wav');
      }).not.toThrow();
    });
  });

  describe('Audio Codec Selection', () => {
    test('should return correct codec for different formats', () => {
      expect(ffmpegService._getAudioCodec('wav')).toBe('pcm_s16le');
      expect(ffmpegService._getAudioCodec('mp3')).toBe('libmp3lame');
      expect(ffmpegService._getAudioCodec('aac')).toBe('aac');
      expect(ffmpegService._getAudioCodec('unknown')).toBe('pcm_s16le'); // default
    });
  });

  describe('Bitrate Selection', () => {
    test('should return correct bitrate for quality levels', () => {
      expect(ffmpegService._getBitrate('low')).toBe('128k');
      expect(ffmpegService._getBitrate('medium')).toBe('192k');
      expect(ffmpegService._getBitrate('high')).toBe('320k');
      expect(ffmpegService._getBitrate('unknown')).toBe('192k'); // default
    });
  });

  describe('FFmpeg Command Building', () => {
    test('should build correct command with default options', () => {
      const args = ffmpegService._buildExtractCommand(
        '/input/video.mp4',
        '/output/audio.wav',
        {}
      );

      expect(args).toContain('-i');
      expect(args).toContain('/input/video.mp4');
      expect(args).toContain('-vn');
      expect(args).toContain('-acodec');
      expect(args).toContain('pcm_s16le');
      expect(args).toContain('-ar');
      expect(args).toContain('16000');
      expect(args).toContain('-ac');
      expect(args).toContain('1');
      expect(args).toContain('/output/audio.wav');
    });

    test('should build correct command with custom options', () => {
      const args = ffmpegService._buildExtractCommand(
        '/input/video.mp4',
        '/output/audio.mp3',
        {
          format: 'mp3',
          sampleRate: 44100,
          channels: 2,
          quality: 'high'
        }
      );

      expect(args).toContain('-acodec');
      expect(args).toContain('libmp3lame');
      expect(args).toContain('-ar');
      expect(args).toContain('44100');
      expect(args).toContain('-ac');
      expect(args).toContain('2');
      expect(args).toContain('-b:a');
      expect(args).toContain('320k');
    });
  });

  describe('Progress Parsing', () => {
    test('should parse progress correctly', () => {
      const mockCallback = jest.fn();
      ffmpegService.progressCallback = mockCallback;

      const progressData = 'frame=100\nout_time_ms=5000000\nspeed=1.0x\n';
      ffmpegService._parseProgress(progressData, 10); // 10 seconds total

      expect(mockCallback).toHaveBeenCalledWith({
        progress: 50, // 5 seconds of 10 = 50%
        currentTime: 5,
        totalDuration: 10
      });
    });

    test('should not exceed 100% progress', () => {
      const mockCallback = jest.fn();
      ffmpegService.progressCallback = mockCallback;

      const progressData = 'out_time_ms=15000000\n'; // 15 seconds
      ffmpegService._parseProgress(progressData, 10); // 10 seconds total

      expect(mockCallback).toHaveBeenCalledWith({
        progress: 100,
        currentTime: 15,
        totalDuration: 10
      });
    });
  });

  describe('getVideoInfo', () => {
    test('should parse ffprobe output correctly', async () => {
      const mockProcess = {
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockProcess);

      const videoInfoPromise = ffmpegService.getVideoInfo('/test/video.mp4');

      // Mock successful ffprobe output
      const mockOutput = JSON.stringify({
        format: {
          duration: '120.5',
          size: '1048576',
          format_name: 'mov,mp4,m4a,3gp,3g2,mj2'
        },
        streams: [
          {
            codec_type: 'video',
            codec_name: 'h264'
          },
          {
            codec_type: 'audio',
            codec_name: 'aac',
            sample_rate: '44100',
            channels: 2
          }
        ]
      });

      // Trigger stdout data
      const stdoutCallback = mockProcess.stdout.on.mock.calls.find(
        call => call[0] === 'data'
      )[1];
      stdoutCallback(Buffer.from(mockOutput));

      // Trigger successful close
      const closeCallback = mockProcess.on.mock.calls.find(
        call => call[0] === 'close'
      )[1];
      closeCallback(0);

      const result = await videoInfoPromise;

      expect(result).toEqual({
        duration: 120.5,
        size: 1048576,
        format: 'mov,mp4,m4a,3gp,3g2,mj2',
        hasVideo: true,
        hasAudio: true,
        videoCodec: 'h264',
        audioCodec: 'aac',
        sampleRate: '44100',
        channels: 2
      });
    });

    test('should handle ffprobe errors', async () => {
      const mockProcess = {
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockProcess);

      const videoInfoPromise = ffmpegService.getVideoInfo('/test/invalid.mp4');

      // Trigger error output
      const stderrCallback = mockProcess.stderr.on.mock.calls.find(
        call => call[0] === 'data'
      )[1];
      stderrCallback(Buffer.from('Invalid file format'));

      // Trigger error close
      const closeCallback = mockProcess.on.mock.calls.find(
        call => call[0] === 'close'
      )[1];
      closeCallback(1);

      await expect(videoInfoPromise).rejects.toThrow('비디오 정보 조회 실패');
    });
  });

  describe('cancelExtraction', () => {
    test('should cancel running process', () => {
      const mockProcess = {
        kill: jest.fn()
      };
      const mockAbortController = {
        abort: jest.fn()
      };

      ffmpegService.currentProcess = mockProcess;
      ffmpegService.isProcessing = true;
      ffmpegService.abortController = mockAbortController;

      ffmpegService.cancelExtraction();

      expect(mockProcess.kill).toHaveBeenCalledWith('SIGTERM');
      expect(mockAbortController.abort).toHaveBeenCalled();
      expect(ffmpegService.isProcessing).toBe(false);
      expect(ffmpegService.currentProcess).toBeNull();
    });

    test('should handle no running process gracefully', () => {
      expect(() => {
        ffmpegService.cancelExtraction();
      }).not.toThrow();
    });
  });

  describe('State Management', () => {
    test('should reset state correctly', () => {
      ffmpegService.currentProcess = { mock: 'process' };
      ffmpegService.isProcessing = true;
      ffmpegService.progressCallback = jest.fn();
      ffmpegService.abortController = { mock: 'controller' };

      ffmpegService._resetState();

      expect(ffmpegService.currentProcess).toBeNull();
      expect(ffmpegService.isProcessing).toBe(false);
      expect(ffmpegService.progressCallback).toBeNull();
      expect(ffmpegService.abortController).toBeNull();
    });
  });
});
