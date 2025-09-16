#!/usr/bin/env node

/**
 * whisper.cpp 엔진 직접 테스트
 * 실제 파라미터 호환성 확인
 */

const { spawn } = require('child_process');
const path = require('path');

async function testWhisperCpp() {
  console.log('🔍 whisper.cpp 직접 테스트 시작...\n');
  
  const whisperPath = '/Users/jeonghyeon/whisper.cpp/build/bin/whisper-cli';
  const modelPath = '/Users/jeonghyeon/whisper.cpp/models/ggml-large-v3-turbo.bin';
  
  // 간단한 명령어로 먼저 테스트
  const basicArgs = [
    '-m', modelPath,
    '-l', 'ko',
    '-t', '4',
    '-pp',
    '--help'
  ];
  
  console.log(`🚀 기본 명령어 테스트: ${whisperPath} ${basicArgs.join(' ')}`);
  
  return new Promise((resolve, reject) => {
    const process = spawn(whisperPath, basicArgs);
    let output = '';
    let errorOutput = '';
    
    process.stdout.on('data', (data) => {
      output += data.toString();
    });
    
    process.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });
    
    process.on('close', (code) => {
      console.log(`\n✅ 프로세스 종료 코드: ${code}`);
      console.log('📤 출력:');
      console.log(output);
      if (errorOutput) {
        console.log('📤 에러 출력:');
        console.log(errorOutput);
      }
      
      // 우리가 사용하는 파라미터들 확인
      console.log('\n🔍 파라미터 호환성 분석:');
      const supportedParams = errorOutput + output;
      
      const paramsToCheck = [
        { param: '-bs', name: 'beam-size', supported: supportedParams.includes('--beam-size') },
        { param: '-tp', name: 'temperature', supported: supportedParams.includes('--temperature') },
        { param: '-et', name: 'entropy-thold', supported: supportedParams.includes('--entropy-thold') },
        { param: '-lpt', name: 'logprob-thold', supported: supportedParams.includes('--logprob-thold') },
        { param: '-nth', name: 'no-speech-thold', supported: supportedParams.includes('--no-speech-thold') },
        { param: '-sns', name: 'suppress-nst', supported: supportedParams.includes('--suppress-nst') },
        { param: '--suppress-regex', name: 'suppress-regex', supported: supportedParams.includes('--suppress-regex') },
        { param: '-owts', name: 'output-words', supported: supportedParams.includes('--output-words') },
        { param: '--vad', name: 'VAD', supported: supportedParams.includes('--vad') }
      ];
      
      paramsToCheck.forEach(param => {
        const status = param.supported ? '✅' : '❌';
        console.log(`  ${status} ${param.param} (${param.name}): ${param.supported ? '지원됨' : '지원되지 않음'}`);
      });
      
      resolve({ output, errorOutput, code });
    });
    
    process.on('error', (error) => {
      console.error(`❌ 프로세스 실행 오류: ${error.message}`);
      reject(error);
    });
  });
}

// 실행
testWhisperCpp().catch(console.error);