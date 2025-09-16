#!/usr/bin/env node

/**
 * FFmpeg 서비스 실제 테스트 스크립트
 * 
 * 실제 비디오 파일로 FFmpeg 서비스의 모든 기능을 테스트합니다.
 * 테스트용 비디오 파일을 생성하고 오디오 추출을 수행합니다.
 */

const path = require('path');
const fs = require('fs').promises;
const { spawn } = require('child_process');
const FFmpegService = require('../src/services/ffmpeg-service');

class FFmpegServiceTester {
  constructor() {
    this.ffmpegService = new FFmpegService();
    this.testDir = path.join(__dirname, '../temp/ffmpeg-test');
    this.testVideoPath = path.join(this.testDir, 'test-video.mp4');
    this.testAudioPath = path.join(this.testDir, 'extracted-audio.wav');
  }

  /**
   * 메인 테스트 실행
   */
  async runTests() {
    console.log('🎬 FFmpeg 서비스 실제 테스트 시작\n');

    try {
      // 테스트 디렉토리 준비
      await this.setupTestDirectory();

      // 1. 테스트 비디오 파일 생성
      console.log('📹 테스트 비디오 파일 생성 중...');
      await this.createTestVideo();
      console.log('✅ 테스트 비디오 파일 생성 완료\n');

      // 2. 비디오 정보 조회 테스트
      console.log('📊 비디오 정보 조회 테스트...');
      await this.testVideoInfo();
      console.log('✅ 비디오 정보 조회 성공\n');

      // 3. 오디오 추출 테스트
      console.log('🎵 오디오 추출 테스트...');
      await this.testAudioExtraction();
      console.log('✅ 오디오 추출 성공\n');

      // 4. 다양한 옵션으로 추출 테스트
      console.log('⚙️  다양한 옵션으로 추출 테스트...');
      await this.testDifferentOptions();
      console.log('✅ 옵션 테스트 성공\n');

      // 5. 취소 기능 테스트
      console.log('🛑 취소 기능 테스트...');
      await this.testCancellation();
      console.log('✅ 취소 기능 테스트 성공\n');

      console.log('🎉 모든 FFmpeg 서비스 테스트 성공!');

      // 테스트 파일 정리
      await this.cleanup();

    } catch (error) {
      console.error('❌ 테스트 실패:', error.message);
      console.error('상세 오류:', error);
      await this.cleanup();
      process.exit(1);
    }
  }

  /**
   * 테스트 디렉토리 설정
   */
  async setupTestDirectory() {
    try {
      await fs.mkdir(this.testDir, { recursive: true });
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
    }
  }

  /**
   * 테스트용 비디오 파일 생성
   */
  async createTestVideo() {
    return new Promise((resolve, reject) => {
      // FFmpeg로 5초짜리 테스트 비디오 생성 (색상 바와 음향 포함)
      const ffmpegArgs = [
        '-f', 'lavfi',
        '-i', 'testsrc2=duration=5:size=320x240:rate=30',
        '-f', 'lavfi',
        '-i', 'sine=frequency=1000:duration=5',
        '-c:v', 'libx264',
        '-c:a', 'aac',
        '-t', '5',
        '-y', // 기존 파일 덮어쓰기
        this.testVideoPath
      ];

      const ffmpeg = spawn('ffmpeg', ffmpegArgs);

      ffmpeg.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`테스트 비디오 생성 실패 (코드: ${code})`));
        }
      });

      ffmpeg.on('error', (error) => {
        reject(new Error(`FFmpeg 실행 실패: ${error.message}`));
      });
    });
  }

  /**
   * 비디오 정보 조회 테스트
   */
  async testVideoInfo() {
    const info = await this.ffmpegService.getVideoInfo(this.testVideoPath);
    
    console.log('  📋 비디오 정보:');
    console.log(`     - 지속시간: ${info.duration}초`);
    console.log(`     - 크기: ${(info.size / 1024).toFixed(1)} KB`);
    console.log(`     - 형식: ${info.format}`);
    console.log(`     - 비디오 코덱: ${info.videoCodec}`);
    console.log(`     - 오디오 코덱: ${info.audioCodec}`);
    console.log(`     - 샘플레이트: ${info.sampleRate} Hz`);
    console.log(`     - 채널수: ${info.channels}`);

    // 기본 검증
    if (info.duration < 4 || info.duration > 6) {
      throw new Error('예상과 다른 비디오 지속시간');
    }
    if (!info.hasVideo || !info.hasAudio) {
      throw new Error('비디오 또는 오디오 스트림이 없음');
    }
  }

  /**
   * 오디오 추출 테스트
   */
  async testAudioExtraction() {
    let lastProgress = 0;
    
    const progressCallback = (progress) => {
      if (progress.progress > lastProgress + 10) { // 10% 단위로 출력
        console.log(`     진행률: ${progress.progress}%`);
        lastProgress = progress.progress;
      }
    };

    const result = await this.ffmpegService.extractAudio(
      this.testVideoPath,
      this.testAudioPath,
      { format: 'wav', sampleRate: 16000, channels: 1 },
      progressCallback
    );

    console.log(`  📄 추출 결과:`);
    console.log(`     - 입력: ${result.inputPath}`);
    console.log(`     - 출력: ${result.outputPath}`);
    console.log(`     - 지속시간: ${result.duration}초`);
    console.log(`     - 크기: ${(result.size / 1024).toFixed(1)} KB`);
    console.log(`     - 형식: ${result.format}`);

    // 출력 파일 검증
    const stats = await fs.stat(this.testAudioPath);
    if (!stats.isFile() || stats.size === 0) {
      throw new Error('오디오 파일이 올바르게 생성되지 않음');
    }
  }

  /**
   * 다양한 옵션으로 추출 테스트
   */
  async testDifferentOptions() {
    const testCases = [
      {
        name: 'MP3 고품질',
        file: 'test-high-quality.mp3',
        options: { format: 'mp3', quality: 'high', sampleRate: 44100, channels: 2 }
      },
      {
        name: 'WAV 모노',
        file: 'test-mono.wav', 
        options: { format: 'wav', sampleRate: 22050, channels: 1 }
      }
    ];

    for (const testCase of testCases) {
      console.log(`  🎧 ${testCase.name} 테스트...`);
      const outputPath = path.join(this.testDir, testCase.file);
      
      const result = await this.ffmpegService.extractAudio(
        this.testVideoPath,
        outputPath,
        testCase.options
      );

      console.log(`     - 크기: ${(result.size / 1024).toFixed(1)} KB`);
      
      // 파일 존재 확인
      const stats = await fs.stat(outputPath);
      if (!stats.isFile() || stats.size === 0) {
        throw new Error(`${testCase.name} 파일 생성 실패`);
      }
    }
  }

  /**
   * 취소 기능 테스트
   */
  async testCancellation() {
    const longVideoPath = path.join(this.testDir, 'long-test-video.mp4');
    
    // 긴 비디오 생성 (30초)
    console.log('  📹 긴 테스트 비디오 생성 중...');
    await this.createLongTestVideo(longVideoPath);

    // 추출 시작하고 즉시 취소
    const extractPromise = this.ffmpegService.extractAudio(
      longVideoPath,
      path.join(this.testDir, 'cancelled-audio.wav'),
      { format: 'wav' }
    );

    // 500ms 후 취소
    setTimeout(() => {
      console.log('  🛑 추출 취소 중...');
      this.ffmpegService.cancelExtraction();
    }, 500);

    try {
      await extractPromise;
      throw new Error('취소되었어야 하는데 성공함');
    } catch (error) {
      if (error.message.includes('취소') || error.message.includes('SIGTERM')) {
        console.log('  ✅ 정상적으로 취소됨');
      } else {
        throw error;
      }
    }
  }

  /**
   * 긴 테스트 비디오 생성
   */
  async createLongTestVideo(outputPath) {
    return new Promise((resolve, reject) => {
      const ffmpegArgs = [
        '-f', 'lavfi',
        '-i', 'testsrc2=duration=30:size=320x240:rate=30',
        '-f', 'lavfi', 
        '-i', 'sine=frequency=1000:duration=30',
        '-c:v', 'libx264',
        '-c:a', 'aac',
        '-t', '30',
        '-y',
        outputPath
      ];

      const ffmpeg = spawn('ffmpeg', ffmpegArgs);

      ffmpeg.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`긴 테스트 비디오 생성 실패 (코드: ${code})`));
        }
      });

      ffmpeg.on('error', (error) => {
        reject(new Error(`FFmpeg 실행 실패: ${error.message}`));
      });
    });
  }

  /**
   * 테스트 파일 정리
   */
  async cleanup() {
    try {
      console.log('🧹 테스트 파일 정리 중...');
      await fs.rm(this.testDir, { recursive: true, force: true });
      console.log('✅ 정리 완료');
    } catch (error) {
      console.warn('⚠️  정리 중 오류:', error.message);
    }
  }
}

// 메인 실행
if (require.main === module) {
  const tester = new FFmpegServiceTester();
  tester.runTests().catch(console.error);
}

module.exports = FFmpegServiceTester;
