const FFmpegService = require('./src/services/ffmpeg-service.js');
const WhisperService = require('./src/services/whisper-service.js');
const path = require('path');

async function testFixedE2E() {
  console.log('🚀 수정된 whisper-service.js로 E2E 테스트');
  
  const ffmpeg = new FFmpegService();
  const whisper = new WhisperService();
  
  // 테스트용 비디오 파일 경로 (실제 파일로 교체하세요)
  const videoPath = path.join(__dirname, 'assets', 'test-video.mp4');
  const audioPath = path.join(__dirname, 'test-output', 'fixed_test.wav');
  
  try {
    // 1단계: 오디오 추출 (15분 후부터 30초)
    console.log('🎬 1단계: 15분 후부터 30초 오디오 추출');
    await ffmpeg.extractAudio(videoPath, audioPath, {
      format: 'wav',
      sampleRate: 16000,
      channels: 1,
      startTime: 900,  // 15분 후부터
      duration: 30     // 30초간
    }, (progress) => {
      console.log(`📊 FFmpeg: ${progress.progress}%`);
    });
    
    console.log('✅ 1단계 완료');
    
    // 2단계: whisper.js 서비스로 음성 인식
    console.log('🎤 2단계: whisper-service.js로 음성 인식');
    const transcribeResult = await whisper.transcribeAudio(audioPath, {
      model: 'base',  // 이제 실제 large-v3 모델을 사용함
      language: 'ko',
      format: ['txt', 'srt']
    }, (progress) => {
      console.log(`📊 Whisper: ${progress.progress}% - ${progress.message}`);
    });
    
    console.log('✅ 2단계 완료!');
    console.log('📝 인식된 텍스트:', transcribeResult.text || '(텍스트 없음)');
    console.log('📁 출력 파일:', transcribeResult.outputFiles);
    
    // 출력 파일 내용 확인
    if (transcribeResult.outputFiles && transcribeResult.outputFiles.txt) {
      const fs = require('fs');
      const txtContent = fs.readFileSync(transcribeResult.outputFiles.txt, 'utf8');
      console.log('📖 TXT 파일 내용:');
      console.log(txtContent);
    }
    
  } catch (error) {
    console.error('❌ 테스트 실패:', error.message);
    console.error('스택:', error.stack);
  }
}

testFixedE2E();
