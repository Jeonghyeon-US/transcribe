const FFmpegService = require('./src/services/ffmpeg-service.js');
const WhisperService = require('./src/services/whisper-service.js');
const path = require('path');

async function testFromDifferentTimepoint() {
  console.log('🚀 다른 시점에서 E2E 테스트 (1분 후 30초)');
  
  const ffmpeg = new FFmpegService();
  const whisper = new WhisperService();
  
  // 테스트용 비디오 파일 경로 (실제 파일로 교체하세요)
  const videoPath = path.join(__dirname, 'assets', 'test-video.mp4');
  const audioPath = path.join(__dirname, 'test-output', 'lecture_1min_30s.wav');
  
  try {
    // 1분 후부터 30초 추출
    console.log('🎬 1단계: 1분 후부터 30초 오디오 추출');
    const extractResult = await ffmpeg.extractAudio(videoPath, audioPath, {
      format: 'wav',
      sampleRate: 16000,
      channels: 1,
      startTime: 60,  // 1분 후부터
      duration: 30    // 30초간
    }, (progress) => {
      console.log(`📊 FFmpeg: ${progress.progress}%`);
    });
    
    console.log('✅ 1단계 완료:', extractResult.outputPath);
    
    // 2단계: whisper.cpp로 음성 인식
    console.log('🎤 2단계: whisper.cpp 음성 인식');
    const transcribeResult = await whisper.transcribeAudio(audioPath, {
      model: 'base',  // tiny보다 정확한 모델 사용
      language: 'ko',
      format: ['txt', 'srt']
    }, (progress) => {
      console.log(`📊 Whisper: ${progress.progress}% - ${progress.message}`);
    });
    
    console.log('✅ 2단계 완료!');
    console.log('🎉 1분 후 시점 E2E 워크플로우 성공!');
    console.log('');
    console.log('📋 결과 요약:');
    console.log('  입력:', videoPath, '(1:00-1:30)');
    console.log('  오디오:', extractResult.outputPath);
    console.log('  엔진:', transcribeResult.engine);
    console.log('  출력 파일:', transcribeResult.outputFiles);
    console.log('');
    console.log('📝 인식된 텍스트:');
    console.log(transcribeResult.text || '(텍스트 없음)');
    
  } catch (error) {
    console.error('❌ E2E 테스트 실패:', error.message);
  }
}

testFromDifferentTimepoint();
