#!/usr/bin/env node

/**
 * 실제 긴 동영상 파일 청크 처리 테스트
 * 
 * 목적:
 * - 실제 사용자 제공 동영상으로 청크 처리 시스템 검증
 * - 30분 이상 긴 영상의 전체 워크플로우 테스트
 * - 타임스탬프 정확성 및 처리 성능 측정
 */

const path = require('path');
const fs = require('fs').promises;
const WhisperService = require('./src/services/whisper-service');
const FFmpegService = require('./src/services/ffmpeg-service');

class RealLongVideoTest {
  constructor() {
    this.whisperService = new WhisperService();
    this.ffmpegService = new FFmpegService();
    this.testResults = [];
    this.startTime = null;
    this.endTime = null;
  }

  /**
   * 실제 긴 동영상 테스트 실행
   */
  async runRealVideoTest() {
    console.log('='.repeat(70));
    console.log('🎬 실제 긴 동영상 청크 처리 테스트 시작');
    console.log('='.repeat(70));

    this.startTime = Date.now();

    try {
      // 1. 실제 비디오 파일 정보 확인
      await this.analyzeVideoFile();

      // 2. 오디오 추출
      await this.extractAudioFromVideo();

      // 3. 청크 처리 실행
      await this.performChunkProcessing();

      // 4. 결과 검증
      await this.validateResults();

      // 5. 성능 분석
      this.analyzePerformance();

      // 6. 최종 결과 출력
      this.printFinalResults();

    } catch (error) {
      console.error('❌ 실제 동영상 테스트 실패:', error);
      process.exit(1);
    }
  }

  /**
   * 실제 비디오 파일 정보 분석
   */
  async analyzeVideoFile() {
    console.log('\n📹 1. 실제 비디오 파일 분석');
    
    // 테스트용 비디오 파일 경로 (실제 파일로 교체하세요)
    const videoPath = path.join(__dirname, 'assets', 'test-video.mp4');
    
    try {
      await fs.access(videoPath);
      console.log('  ✅ 비디오 파일 발견:', videoPath);
      
      // FFmpeg로 비디오 정보 조회
      const videoInfo = await this.ffmpegService.getVideoInfo(videoPath);
      console.log('  📊 비디오 정보:');
      console.log(`    - 재생 시간: ${Math.floor(videoInfo.duration / 60)}분 ${Math.floor(videoInfo.duration % 60)}초`);
      console.log(`    - 파일 크기: ${Math.round(videoInfo.size / 1024 / 1024)}MB`);
      console.log(`    - 비디오 코덱: ${videoInfo.videoCodec}`);
      console.log(`    - 오디오 코덱: ${videoInfo.audioCodec}`);
      console.log(`    - 샘플레이트: ${videoInfo.sampleRate}Hz`);
      console.log(`    - 채널: ${videoInfo.channels}ch`);

      this.videoPath = videoPath;
      this.videoInfo = videoInfo;

      // 청크 처리 필요성 확인
      const isLongVideo = videoInfo.duration > 1800; // 30분
      console.log(`  🔍 청크 처리 필요: ${isLongVideo ? '예' : '아니오'} (${isLongVideo ? '30분 초과' : '30분 이하'})`);

      this.testResults.push({
        test: '비디오 파일 분석',
        status: 'PASS',
        duration: videoInfo.duration,
        fileSize: videoInfo.size,
        needsChunking: isLongVideo,
        details: `${Math.floor(videoInfo.duration / 60)}분 동영상 분석 완료`
      });

    } catch (error) {
      console.log('  ❌ 비디오 파일 분석 실패:', error.message);
      throw error;
    }
  }

  /**
   * 오디오 추출
   */
  async extractAudioFromVideo() {
    console.log('\n🎵 2. 오디오 추출');
    
    const outputDir = path.join(__dirname, 'test-outputs', 'real-long-video');
    await fs.mkdir(outputDir, { recursive: true });
    
    const audioPath = path.join(outputDir, 'extracted-audio.wav');
    
    console.log('  - FFmpeg로 오디오 추출 중...');
    const extractStartTime = Date.now();
    
    try {
      const result = await this.ffmpegService.extractAudio(
        this.videoPath,
        audioPath,
        {
          audioCodec: 'pcm_s16le',
          sampleRate: 16000,
          channels: 1
        },
        (progress) => {
          if (progress.progress) {
            process.stdout.write(`\r    진행률: ${progress.progress}%`);
          }
        }
      );

      const extractEndTime = Date.now();
      const extractTime = (extractEndTime - extractStartTime) / 1000;
      
      console.log(`\n  ✅ 오디오 추출 완료 (${extractTime.toFixed(1)}초)`);
      console.log(`  📄 추출된 오디오:`, result);

      this.audioPath = audioPath;
      
      this.testResults.push({
        test: '오디오 추출',
        status: 'PASS',
        extractionTime: extractTime,
        audioPath: audioPath,
        details: `FFmpeg 오디오 추출 ${extractTime.toFixed(1)}초 소요`
      });

    } catch (error) {
      console.log('\n  ❌ 오디오 추출 실패:', error.message);
      throw error;
    }
  }

  /**
   * 청크 처리 실행
   */
  async performChunkProcessing() {
    console.log('\n🔄 3. 청크 처리 실행');
    
    const outputDir = path.join(__dirname, 'test-outputs', 'real-long-video');
    
    console.log('  - WhisperService 청크 처리 시작...');
    const processingStartTime = Date.now();
    
    let progressUpdates = [];
    let lastChunk = 0;
    let totalChunks = 0;
    
    try {
      const result = await this.whisperService.transcribeAudioWithChunkSupport(
        this.audioPath,
        {
          outputDir: outputDir,
          model: 'large-v3',
          language: 'ko',
          outputFormats: ['txt', 'srt']
        },
        (progress) => {
          progressUpdates.push(progress);
          
          // 청크 정보 업데이트
          if (progress.currentChunk && progress.totalChunks) {
            if (progress.currentChunk !== lastChunk) {
              console.log(`\n    청크 ${progress.currentChunk}/${progress.totalChunks} 처리 중...`);
              lastChunk = progress.currentChunk;
              totalChunks = progress.totalChunks;
            }
          }
          
          // 진행률 업데이트 (같은 줄에)
          process.stdout.write(`\r    진행률: ${progress.progress}% - ${progress.message}`);
        }
      );

      const processingEndTime = Date.now();
      const processingTime = (processingEndTime - processingStartTime) / 1000;
      
      console.log(`\n  ✅ 청크 처리 완료 (${processingTime.toFixed(1)}초)`);
      console.log(`  📊 처리 결과:`);
      console.log(`    - 총 청크 수: ${result.chunksProcessed}개`);
      console.log(`    - 총 세그먼트: ${result.segments.length}개`);
      console.log(`    - 전체 재생시간: ${Math.floor(result.duration / 60)}분 ${Math.floor(result.duration % 60)}초`);
      console.log(`    - 출력 파일: ${result.outputPath.length}개`);

      this.chunkResult = result;
      
      this.testResults.push({
        test: '청크 처리',
        status: 'PASS',
        processingTime: processingTime,
        chunksProcessed: result.chunksProcessed,
        segmentCount: result.segments.length,
        progressUpdates: progressUpdates.length,
        details: `${result.chunksProcessed}개 청크 처리, ${processingTime.toFixed(1)}초 소요`
      });

    } catch (error) {
      console.log('\n  ❌ 청크 처리 실패:', error.message);
      
      this.testResults.push({
        test: '청크 처리',
        status: 'FAIL',
        error: error.message,
        details: '청크 처리 중 오류 발생'
      });
      
      throw error;
    }
  }

  /**
   * 결과 검증
   */
  async validateResults() {
    console.log('\n🔍 4. 결과 검증');
    
    const result = this.chunkResult;
    let issues = [];

    // 4.1 출력 파일 존재 확인
    console.log('  - 출력 파일 존재 확인...');
    for (const filePath of result.outputPath) {
      try {
        await fs.access(filePath);
        const stats = await fs.stat(filePath);
        console.log(`    ✅ ${path.basename(filePath)} (${stats.size} bytes)`);
      } catch (error) {
        issues.push(`출력 파일 없음: ${filePath}`);
      }
    }

    // 4.2 타임스탬프 연속성 검증
    console.log('  - 타임스탬프 연속성 검증...');
    const segments = result.segments;
    let maxTimestamp = 0;
    let timestampGaps = [];

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      
      // 타임스탬프 순서 확인
      if (segment.start < maxTimestamp) {
        issues.push(`타임스탬프 역순: 세그먼트 ${i} (${segment.start} < ${maxTimestamp})`);
      }
      
      // 큰 간격 확인 (10초 이상)
      if (i > 0 && segment.start - maxTimestamp > 10) {
        timestampGaps.push({
          index: i,
          gap: segment.start - maxTimestamp,
          text: segment.text
        });
      }
      
      maxTimestamp = Math.max(maxTimestamp, segment.end);
    }

    console.log(`    - 총 세그먼트: ${segments.length}개`);
    console.log(`    - 마지막 타임스탬프: ${Math.floor(maxTimestamp / 60)}분 ${Math.floor(maxTimestamp % 60)}초`);
    console.log(`    - 타임스탬프 간격 이슈: ${timestampGaps.length}개`);

    // 4.3 텍스트 내용 검증
    console.log('  - 텍스트 내용 검증...');
    const totalText = segments.map(s => s.text).join(' ');
    const textLength = totalText.length;
    const wordCount = totalText.split(/\s+/).length;
    
    console.log(`    - 전체 텍스트 길이: ${textLength}자`);
    console.log(`    - 단어 수: ${wordCount}개`);
    console.log(`    - 평균 세그먼트 길이: ${Math.round(textLength / segments.length)}자`);

    // 결과 기록
    if (issues.length === 0) {
      console.log('  ✅ 모든 검증 통과');
      
      this.testResults.push({
        test: '결과 검증',
        status: 'PASS',
        segmentCount: segments.length,
        textLength: textLength,
        wordCount: wordCount,
        timestampGaps: timestampGaps.length,
        details: '모든 검증 항목 통과'
      });
    } else {
      console.log(`  ⚠️  검증 이슈 ${issues.length}개 발견:`);
      issues.slice(0, 5).forEach((issue, idx) => {
        console.log(`    ${idx + 1}. ${issue}`);
      });
      
      this.testResults.push({
        test: '결과 검증',
        status: 'PARTIAL',
        issueCount: issues.length,
        details: `${issues.length}개 검증 이슈 발견`
      });
    }
  }

  /**
   * 성능 분석
   */
  analyzePerformance() {
    console.log('\n⚡ 5. 성능 분석');
    
    this.endTime = Date.now();
    const totalTime = (this.endTime - this.startTime) / 1000;
    
    const videoDuration = this.videoInfo.duration;
    const processingRatio = totalTime / videoDuration;
    
    console.log(`  📊 전체 성능 지표:`);
    console.log(`    - 비디오 길이: ${Math.floor(videoDuration / 60)}분 ${Math.floor(videoDuration % 60)}초`);
    console.log(`    - 총 처리 시간: ${Math.floor(totalTime / 60)}분 ${Math.floor(totalTime % 60)}초`);
    console.log(`    - 처리 속도 비율: ${processingRatio.toFixed(2)}x (${processingRatio < 1 ? '실시간보다 빠름' : '실시간보다 느림'})`);
    
    // 단계별 시간 분석
    const extractTime = this.testResults.find(r => r.test === '오디오 추출')?.extractionTime || 0;
    const chunkTime = this.testResults.find(r => r.test === '청크 처리')?.processingTime || 0;
    
    console.log(`  📈 단계별 시간 분석:`);
    console.log(`    - 오디오 추출: ${extractTime.toFixed(1)}초 (${Math.round(extractTime / totalTime * 100)}%)`);
    console.log(`    - 청크 처리: ${chunkTime.toFixed(1)}초 (${Math.round(chunkTime / totalTime * 100)}%)`);
    console.log(`    - 기타 작업: ${(totalTime - extractTime - chunkTime).toFixed(1)}초 (${Math.round((totalTime - extractTime - chunkTime) / totalTime * 100)}%)`);
    
    this.testResults.push({
      test: '성능 분석',
      status: 'INFO',
      totalTime: totalTime,
      processingRatio: processingRatio,
      extractionTime: extractTime,
      chunkProcessingTime: chunkTime,
      details: `${processingRatio.toFixed(2)}x 처리 속도, 총 ${Math.floor(totalTime / 60)}분 소요`
    });
  }

  /**
   * 최종 결과 출력
   */
  printFinalResults() {
    console.log('\n' + '='.repeat(70));
    console.log('📋 실제 긴 동영상 청크 처리 테스트 결과');
    console.log('='.repeat(70));

    let passCount = 0;
    let failCount = 0;
    let partialCount = 0;

    this.testResults.forEach((result, index) => {
      let status = '';
      switch (result.status) {
        case 'PASS':
          status = '✅';
          passCount++;
          break;
        case 'FAIL':
          status = '❌';
          failCount++;
          break;
        case 'PARTIAL':
          status = '⚠️';
          partialCount++;
          break;
        case 'INFO':
          status = '📊';
          break;
      }
      
      console.log(`${index + 1}. ${status} ${result.test}: ${result.status}`);
      console.log(`   ${result.details}`);
    });

    console.log('\n🎯 전체 결과 요약:');
    console.log(`   통과: ${passCount}개`);
    console.log(`   부분 성공: ${partialCount}개`);
    console.log(`   실패: ${failCount}개`);
    
    const successRate = Math.round((passCount / (passCount + failCount + partialCount)) * 100);
    console.log(`   성공률: ${successRate}%`);

    if (failCount === 0) {
      console.log('\n🎉 실제 긴 동영상 청크 처리 테스트 성공!');
      console.log('💪 시스템이 실제 환경에서 정상 작동함을 확인했습니다.');
    } else {
      console.log('\n⚠️ 일부 테스트 실패. 코드 검토가 필요합니다.');
    }

    // 성과 요약
    if (this.chunkResult) {
      console.log('\n🏆 최종 성과:');
      console.log(`   🎬 처리 완료: ${Math.floor(this.videoInfo.duration / 60)}분 실제 동영상`);
      console.log(`   🧩 청크 분할: ${this.chunkResult.chunksProcessed}개 청크`);
      console.log(`   📝 텍스트 추출: ${this.chunkResult.segments.length}개 세그먼트`);
      console.log(`   📄 출력 파일: ${this.chunkResult.outputPath.length}개 파일`);
    }
  }
}

// 테스트 실행
if (require.main === module) {
  const test = new RealLongVideoTest();
  test.runRealVideoTest().catch(console.error);
}

module.exports = RealLongVideoTest;
