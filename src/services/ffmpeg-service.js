const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');

/**
 * FFmpeg 기반 오디오 추출 서비스
 * 
 * 주요 기능:
 * - 다양한 비디오 형식에서 오디오 추출
 * - 진행률 추적 및 취소 기능
 * - 안전한 파일 경로 처리
 * - 상세한 오류 처리 및 복구
 */
class FFmpegService {
  constructor() {
    this.currentProcess = null;
    this.isProcessing = false;
    this.progressCallback = null;
    this.abortController = null;
  }

  /**
   * 비디오 파일에서 오디오 추출
   * @param {string} videoPath - 입력 비디오 파일 경로
   * @param {string} outputPath - 출력 오디오 파일 경로  
   * @param {Object} options - 추출 옵션
   * @param {Function} onProgress - 진행률 콜백 함수
   * @returns {Promise<Object>} 추출 결과
   */
  async extractAudio(videoPath, outputPath, options = {}, onProgress = null) {
    // 입력 검증
    this._validatePaths(videoPath, outputPath);
    
    if (this.isProcessing) {
      throw new Error('다른 오디오 추출 작업이 진행 중입니다.');
    }

    this.isProcessing = true;
    this.progressCallback = onProgress;
    this.abortController = new AbortController();

    try {
      // 비디오 정보 먼저 얻기
      const videoInfo = await this.getVideoInfo(videoPath);
      
      // 출력 디렉토리 생성
      await this._ensureOutputDirectory(outputPath);

      // FFmpeg 명령어 구성
      const ffmpegArgs = this._buildExtractCommand(videoPath, outputPath, options);
      
      // FFmpeg 실행
      const result = await this._runFFmpegCommand(ffmpegArgs, videoInfo.duration);
      
      // 출력 파일 검증
      await this._validateOutputFile(outputPath);

      return {
        success: true,
        inputPath: videoPath,
        outputPath: outputPath,
        duration: videoInfo.duration,
        size: await this._getFileSize(outputPath),
        format: options.format || 'wav'
      };

    } catch (error) {
      // 실패시 부분 파일 정리
      await this._cleanupOnError(outputPath);
      throw error;
    } finally {
      this._resetState();
    }
  }

  /**
   * 비디오 파일 정보 조회
   * @param {string} videoPath - 비디오 파일 경로
   * @returns {Promise<Object>} 비디오 정보
   */
  async getVideoInfo(videoPath) {
    this._validateInputPath(videoPath);

    return new Promise((resolve, reject) => {
      const ffprobeArgs = [
        '-v', 'quiet',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        videoPath
      ];

      const ffprobe = spawn('ffprobe', ffprobeArgs);
      let output = '';
      let errorOutput = '';

      ffprobe.stdout.on('data', (data) => {
        output += data.toString();
      });

      ffprobe.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      ffprobe.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`비디오 정보 조회 실패: ${errorOutput}`));
          return;
        }

        try {
          const info = JSON.parse(output);
          const videoStream = info.streams.find(s => s.codec_type === 'video');
          const audioStream = info.streams.find(s => s.codec_type === 'audio');

          resolve({
            duration: parseFloat(info.format.duration),
            size: parseInt(info.format.size),
            format: info.format.format_name,
            hasVideo: !!videoStream,
            hasAudio: !!audioStream,
            videoCodec: videoStream?.codec_name,
            audioCodec: audioStream?.codec_name,
            sampleRate: audioStream?.sample_rate,
            channels: audioStream?.channels
          });
        } catch (parseError) {
          reject(new Error(`비디오 정보 파싱 실패: ${parseError.message}`));
        }
      });

      ffprobe.on('error', (error) => {
        reject(new Error(`FFprobe 실행 실패: ${error.message}`));
      });
    });
  }

  /**
   * 비디오 재생 시간 조회
   * @param {string} videoPath - 비디오 파일 경로
   * @returns {Promise<number>} 재생 시간 (초)
   */
  async getVideoDuration(videoPath) {
    const info = await this.getVideoInfo(videoPath);
    return info.duration;
  }

  /**
   * 오디오 파일에서 특정 구간 추출
   * @param {string} audioPath - 입력 오디오 파일 경로
   * @param {string} outputPath - 출력 오디오 파일 경로
   * @param {Object} options - 추출 옵션
   * @param {number} options.startTime - 시작 시간 (초)
   * @param {number} options.duration - 추출할 길이 (초)
   * @returns {Promise<Object>} 추출 결과
   */
  async extractAudioSegment(audioPath, outputPath, options = {}) {
    const { startTime = 0, duration } = options;
    
    // extractAudio 메서드를 재사용하여 세그먼트 추출
    return await this.extractAudio(audioPath, outputPath, {
      startTime: startTime,
      duration: duration,
      format: 'wav',
      sampleRate: 16000,
      channels: 1
    });
  }

  /**
   * 오디오 속도 조절 (피치 유지)
   * @param {string} inputPath - 입력 오디오 파일 경로
   * @param {string} outputPath - 출력 오디오 파일 경로
   * @param {number} speedFactor - 속도 배율 (0.5 = 0.5배속, 2.0 = 2배속)
   * @param {Object} options - 추가 옵션
   * @param {Function} onProgress - 진행률 콜백 함수
   * @returns {Promise<Object>} 변환 결과
   */
  async adjustAudioSpeed(inputPath, outputPath, speedFactor = 0.5, options = {}, onProgress = null) {
    // 입력 검증
    this._validatePaths(inputPath, outputPath);
    
    if (speedFactor <= 0 || speedFactor > 100) {
      throw new Error('속도 배율은 0보다 크고 100 이하여야 합니다.');
    }

    if (this.isProcessing) {
      throw new Error('다른 오디오 처리 작업이 진행 중입니다.');
    }

    this.isProcessing = true;
    this.progressCallback = onProgress;
    this.abortController = new AbortController();

    try {
      // 오디오 정보 확인
      const audioInfo = await this.getVideoInfo(inputPath);
      
      // 출력 디렉토리 생성
      await this._ensureOutputDirectory(outputPath);

      // 속도 조절과 함께 오디오 변환
      const result = await this.extractAudio(inputPath, outputPath, {
        ...options,
        speedAdjustment: speedFactor,
        format: options.format || 'wav',
        sampleRate: options.sampleRate || 16000,
        channels: options.channels || 1
      }, onProgress);

      return {
        ...result,
        speedFactor: speedFactor,
        originalDuration: audioInfo.duration,
        newDuration: audioInfo.duration / speedFactor
      };

    } catch (error) {
      // 실패시 부분 파일 정리
      await this._cleanupOnError(outputPath);
      throw new Error(`오디오 속도 조절 실패: ${error.message}`);
    } finally {
      this._resetState();
    }
  }

  /**
   * 현재 진행 중인 추출 작업 취소
   */
  cancelExtraction() {
    if (this.currentProcess && this.isProcessing) {
      this.currentProcess.kill('SIGTERM');
      this.abortController?.abort();
      this._resetState();
    }
  }

  /**
   * 지원되는 비디오/오디오 형식 목록
   * @returns {Array<string>} 지원 형식 목록
   */
  getSupportedFormats() {
    return [
      // 비디오 형식
      'mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm', 
      'm4v', '3gp', 'mpg', 'mpeg', 'ts', 'mts', 'mxf',
      // 오디오 형식 (청크 처리용)
      'wav', 'mp3', 'aac', 'm4a', 'flac', 'ogg'
    ];
  }

  /**
   * 입력 경로 검증
   * @private
   */
  _validatePaths(videoPath, outputPath) {
    this._validateInputPath(videoPath);
    this._validateOutputPath(outputPath);
  }

  /**
   * 입력 파일 경로 검증
   * @private
   */
  _validateInputPath(videoPath) {
    if (!videoPath || typeof videoPath !== 'string') {
      throw new Error('유효하지 않은 비디오 파일 경로입니다.');
    }

    if (!fsSync.existsSync(videoPath)) {
      throw new Error(`비디오 파일을 찾을 수 없습니다: ${videoPath}`);
    }

    // 파일 확장자 검증  
    const ext = path.extname(videoPath).toLowerCase().slice(1);
    if (!this.getSupportedFormats().includes(ext)) {
      throw new Error(`지원되지 않는 파일 형식입니다: .${ext}`);
    }
  }

  /**
   * 출력 파일 경로 검증
   * @private
   */
  _validateOutputPath(outputPath) {
    if (!outputPath || typeof outputPath !== 'string') {
      throw new Error('유효하지 않은 출력 파일 경로입니다.');
    }

    // 경로 순회 공격 방지
    const normalizedPath = path.normalize(outputPath);
    if (normalizedPath.includes('..')) {
      throw new Error('안전하지 않은 출력 경로입니다.');
    }
  }

  /**
   * 출력 디렉토리 생성
   * @private
   */
  async _ensureOutputDirectory(outputPath) {
    const outputDir = path.dirname(outputPath);
    try {
      await fs.mkdir(outputDir, { recursive: true });
    } catch (error) {
      throw new Error(`출력 디렉토리 생성 실패: ${error.message}`);
    }
  }

  /**
   * FFmpeg 추출 명령어 구성
   * @private
   */
  _buildExtractCommand(videoPath, outputPath, options) {
    const {
      format = 'wav',
      sampleRate = 16000,
      channels = 1,
      quality = 'medium',
      duration = null,  // 추출할 길이 (초)
      startTime = 0,    // 시작 시간 (초)
      speedAdjustment = null,  // 속도 조절 (예: 0.5, 1.0, 2.0)
      enableSpeedAdjustment = false,  // 속도 조절 활성화 여부
      speedAdjustmentFactor = 1.0     // 속도 배율
    } = options;

    const args = [
      '-i', videoPath
    ];

    // 시작 시간 설정
    if (startTime > 0) {
      args.push('-ss', startTime.toString());
    }

    // 길이 제한
    if (duration) {
      args.push('-t', duration.toString());
    }

    args.push('-vn'); // 비디오 스트림 제외

    // 오디오 필터 설정 (속도 조절 포함)
    const audioFilters = [];
    
    // 속도 조절 필터 추가 (atempo 사용)
    const finalSpeedAdjustment = speedAdjustment || (enableSpeedAdjustment ? speedAdjustmentFactor : null);
    
    if (finalSpeedAdjustment && finalSpeedAdjustment !== 1.0) {
      // atempo 필터는 0.5-2.0 범위 제한이 있음
      // 범위를 벗어나면 체인으로 연결
      const atempoFilters = this._buildAtempoChain(finalSpeedAdjustment);
      audioFilters.push(...atempoFilters);
    }

    // 오디오 필터가 있으면 적용
    if (audioFilters.length > 0) {
      args.push('-filter:a', audioFilters.join(','));
    }

    args.push(
      '-acodec', this._getAudioCodec(format),
      '-ar', sampleRate.toString(),
      '-ac', channels.toString()
    );

    // 품질 설정
    if (format === 'mp3') {
      const bitrate = this._getBitrate(quality);
      args.push('-b:a', bitrate);
    }

    // 진행률 정보를 위한 옵션
    args.push('-progress', 'pipe:1');
    
    // 출력 파일 (기존 파일 덮어쓰기)
    args.push('-y', outputPath);

    return args;
  }

  /**
   * 오디오 코덱 결정
   * @private
   */
  _getAudioCodec(format) {
    const codecs = {
      'wav': 'pcm_s16le',
      'mp3': 'libmp3lame',
      'aac': 'aac',
      'm4a': 'aac',
      'flac': 'flac'
    };
    return codecs[format] || 'pcm_s16le';
  }

  /**
   * 품질에 따른 비트레이트 결정
   * @private
   */
  _getBitrate(quality) {
    const bitrates = {
      'low': '128k',
      'medium': '192k',
      'high': '320k'
    };
    return bitrates[quality] || '192k';
  }

  /**
   * FFmpeg 명령어 실행
   * @private
   */
  _runFFmpegCommand(args, totalDuration) {
    return new Promise((resolve, reject) => {
      this.currentProcess = spawn('ffmpeg', args);
      let progressData = '';

      this.currentProcess.stdout.on('data', (data) => {
        progressData += data.toString();
        this._parseProgress(progressData, totalDuration);
      });

      this.currentProcess.stderr.on('data', (data) => {
        // FFmpeg는 로그를 stderr로 출력
        const message = data.toString();
        if (message.includes('Error') || message.includes('Invalid')) {
          reject(new Error(`FFmpeg 오류: ${message}`));
        }
      });

      this.currentProcess.on('close', (code) => {
        if (code === 0) {
          resolve({ success: true });
        } else if (code === null) {
          reject(new Error('작업이 취소되었습니다.'));
        } else {
          reject(new Error(`FFmpeg가 오류 코드 ${code}로 종료되었습니다.`));
        }
      });

      this.currentProcess.on('error', (error) => {
        reject(new Error(`FFmpeg 실행 실패: ${error.message}`));
      });

      // 취소 시그널 처리
      this.abortController.signal.addEventListener('abort', () => {
        this.currentProcess?.kill('SIGTERM');
      });
    });
  }

  /**
   * FFmpeg 진행률 파싱
   * @private
   */
  _parseProgress(progressData, totalDuration) {
    if (!this.progressCallback || !totalDuration) return;

    const lines = progressData.split('\n');
    const progressLine = lines.find(line => line.startsWith('out_time_ms='));
    
    if (progressLine) {
      const timeMs = parseInt(progressLine.split('=')[1]);
      const currentTime = timeMs / 1000000; // 마이크로초를 초로 변환
      const progress = Math.min((currentTime / totalDuration) * 100, 100);
      
      this.progressCallback({
        progress: Math.round(progress),
        currentTime,
        totalDuration
      });
    }
  }

  /**
   * 출력 파일 검증
   * @private
   */
  async _validateOutputFile(outputPath) {
    try {
      const stats = await fs.stat(outputPath);
      if (!stats.isFile() || stats.size === 0) {
        throw new Error('출력 파일이 올바르게 생성되지 않았습니다.');
      }
    } catch (error) {
      throw new Error(`출력 파일 검증 실패: ${error.message}`);
    }
  }

  /**
   * 파일 크기 조회
   * @private
   */
  async _getFileSize(filePath) {
    try {
      const stats = await fs.stat(filePath);
      return stats.size;
    } catch (error) {
      return 0;
    }
  }

  /**
   * atempo 필터 체인 구성 (0.5-2.0 범위 제한 처리)
   * @private
   */
  _buildAtempoChain(speedFactor) {
    // atempo는 0.5-2.0 범위만 지원
    // 범위를 벗어나면 여러 단계로 나누어 적용
    
    if (speedFactor >= 0.5 && speedFactor <= 2.0) {
      return [`atempo=${speedFactor}`];
    }
    
    const atempoFilters = [];
    let remainingFactor = speedFactor;
    
    while (remainingFactor !== 1.0) {
      if (remainingFactor < 0.5) {
        // 0.5보다 작으면 0.5를 적용하고 계속
        atempoFilters.push('atempo=0.5');
        remainingFactor = remainingFactor / 0.5;
      } else if (remainingFactor > 2.0) {
        // 2.0보다 크면 2.0을 적용하고 계속
        atempoFilters.push('atempo=2.0');
        remainingFactor = remainingFactor / 2.0;
      } else {
        // 0.5-2.0 범위 내에 있으면 그대로 적용
        atempoFilters.push(`atempo=${remainingFactor}`);
        break;
      }
      
      // 무한 루프 방지
      if (atempoFilters.length > 10) {
        throw new Error('속도 조절 범위가 너무 극단적입니다. 0.25-4.0 범위 내에서 설정해주세요.');
      }
    }
    
    return atempoFilters;
  }

  /**
   * 오류 시 정리 작업
   * @private
   */
  async _cleanupOnError(outputPath) {
    try {
      await fs.unlink(outputPath);
    } catch (error) {
      // 정리 실패는 무시 (파일이 없을 수 있음)
    }
  }

  /**
   * 상태 초기화
   * @private
   */
  _resetState() {
    this.currentProcess = null;
    this.isProcessing = false;
    this.progressCallback = null;
    this.abortController = null;
  }
}

module.exports = FFmpegService;
