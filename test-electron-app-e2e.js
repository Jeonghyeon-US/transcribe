#!/usr/bin/env node

/**
 * 실제 Electron 앱 E2E 테스트
 * 
 * 실제 앱이 실행된 상태에서 전체 워크플로우를 테스트합니다.
 * 단, 파일 선택은 수동으로 진행하고 나머지는 자동으로 검증합니다.
 */

const path = require('path');
const fs = require('fs').promises;
const { spawn } = require('child_process');

class ElectronAppE2ETest {
  constructor() {
    this.testResults = [];
    // 테스트용 비디오 파일 경로 (실제 파일로 교체하세요)
    this.testVideoPath = path.join(__dirname, 'assets', 'test-video.mp4');
  }

  /**
   * 테스트 실행
   */
  async runTests() {
    console.log('='.repeat(70));
    console.log('🚀 실제 Electron 앱 E2E 테스트');
    console.log('='.repeat(70));

    try {
      // 1. 앱 실행 상태 확인
      await this.checkAppStatus();

      // 2. 테스트 파일 존재 확인
      await this.checkTestFile();

      // 3. 의존성 확인
      await this.checkDependencies();

      // 4. 백엔드 서비스 직접 테스트
      await this.testBackendServices();

      // 5. 수동 테스트 가이드 제공
      this.provideManualTestGuide();

      // 6. 결과 출력
      this.printTestResults();

    } catch (error) {
      console.error('❌ 테스트 실패:', error);
      process.exit(1);
    }
  }

  /**
   * 앱 실행 상태 확인
   */
  async checkAppStatus() {
    console.log('\n🔍 1. 앱 실행 상태 확인');

    try {
      // Vite 서버 확인
      const viteResponse = await this.checkPort(5173);
      if (viteResponse) {
        console.log('  ✅ Vite 개발 서버 실행 중 (포트 5173)');
        this.testResults.push({
          test: 'Vite 서버',
          status: 'PASS',
          details: '포트 5173에서 정상 실행'
        });
      } else {
        throw new Error('Vite 서버가 실행되지 않음');
      }

      // Electron 프로세스 확인
      const electronRunning = await this.checkElectronProcess();
      if (electronRunning) {
        console.log('  ✅ Electron 앱 프로세스 실행 중');
        this.testResults.push({
          test: 'Electron 프로세스',
          status: 'PASS',
          details: 'Electron 앱이 정상 실행 중'
        });
      } else {
        console.log('  ⚠️  Electron 프로세스 확인 불가 (정상일 수 있음)');
        this.testResults.push({
          test: 'Electron 프로세스',
          status: 'WARNING',
          details: '프로세스 확인 불가'
        });
      }

    } catch (error) {
      console.log(`  ❌ 앱 상태 확인 실패: ${error.message}`);
      this.testResults.push({
        test: '앱 실행 상태',
        status: 'FAIL',
        error: error.message
      });
    }
  }

  /**
   * 포트 확인
   */
  async checkPort(port) {
    return new Promise((resolve) => {
      const net = require('net');
      const server = net.createServer();
      
      server.listen(port, () => {
        server.once('close', () => {
          resolve(false); // 포트가 사용 가능하면 false (앱이 실행 안됨)
        });
        server.close();
      });
      
      server.on('error', () => {
        resolve(true); // 포트가 사용 중이면 true (앱이 실행 중)
      });
    });
  }

  /**
   * Electron 프로세스 확인
   */
  async checkElectronProcess() {
    return new Promise((resolve) => {
      const { exec } = require('child_process');
      exec('ps aux | grep electron', (error, stdout) => {
        if (error) {
          resolve(false);
        } else {
          const hasElectron = stdout.includes('electron .');
          resolve(hasElectron);
        }
      });
    });
  }

  /**
   * 테스트 파일 존재 확인
   */
  async checkTestFile() {
    console.log('\n📁 2. 테스트 파일 확인');

    try {
      const stat = await fs.stat(this.testVideoPath);
      const sizeInMB = Math.round(stat.size / (1024 * 1024));
      
      console.log(`  ✅ 테스트 파일 존재: ${this.testVideoPath}`);
      console.log(`  📊 파일 크기: ${sizeInMB}MB`);
      
      this.testResults.push({
        test: '테스트 파일',
        status: 'PASS',
        fileSize: `${sizeInMB}MB`,
        details: '긴 비디오 파일 준비 완료'
      });

    } catch (error) {
      console.log(`  ❌ 테스트 파일 없음: ${this.testVideoPath}`);
      console.log('  💡 대안: 다른 비디오 파일을 사용하거나 생성하세요');
      
      this.testResults.push({
        test: '테스트 파일',
        status: 'FAIL',
        error: '테스트 파일 없음',
        details: '수동으로 다른 파일 사용 필요'
      });
    }
  }

  /**
   * 의존성 확인
   */
  async checkDependencies() {
    console.log('\n⚙️  3. 의존성 확인');

    try {
      const DependencyChecker = require('../src/main/dependency-checker');
      const checker = new DependencyChecker();

      // FFmpeg 확인
      const ffmpegStatus = await checker.checkFFmpeg();
      console.log(`  FFmpeg: ${ffmpegStatus.available ? '✅' : '❌'} ${ffmpegStatus.version || ffmpegStatus.message}`);

      // Whisper 확인
      const whisperStatus = await checker.checkWhisper();
      console.log(`  Whisper: ${whisperStatus.available ? '✅' : '❌'} ${whisperStatus.engines.join(', ') || whisperStatus.message}`);

      if (ffmpegStatus.available && whisperStatus.available) {
        this.testResults.push({
          test: '의존성 확인',
          status: 'PASS',
          ffmpeg: ffmpegStatus.version,
          whisper: whisperStatus.engines.join(', '),
          details: '모든 의존성 준비 완료'
        });
      } else {
        this.testResults.push({
          test: '의존성 확인',
          status: 'FAIL',
          details: '일부 의존성 누락'
        });
      }

    } catch (error) {
      console.log(`  ❌ 의존성 확인 실패: ${error.message}`);
      this.testResults.push({
        test: '의존성 확인',
        status: 'FAIL',
        error: error.message
      });
    }
  }

  /**
   * 백엔드 서비스 직접 테스트
   */
  async testBackendServices() {
    console.log('\n🔧 4. 백엔드 서비스 테스트');

    try {
      const FFmpegService = require('../src/services/ffmpeg-service');
      const WhisperService = require('../src/services/whisper-service');

      const ffmpegService = new FFmpegService();
      const whisperService = new WhisperService();

      // FFmpeg 서비스 테스트
      console.log('  🎬 FFmpeg 서비스 테스트...');
      const ffmpegAvailable = await ffmpegService.checkFFmpeg();
      console.log(`    FFmpeg 사용 가능: ${ffmpegAvailable ? '✅' : '❌'}`);

      // Whisper 서비스 테스트
      console.log('  🎤 Whisper 서비스 테스트...');
      const whisperType = await whisperService.detectWhisperType();
      console.log(`    감지된 Whisper: ${whisperType || '없음'}`);

      if (ffmpegAvailable && whisperType) {
        this.testResults.push({
          test: '백엔드 서비스',
          status: 'PASS',
          whisperType: whisperType,
          details: '모든 서비스 정상 작동'
        });
      } else {
        this.testResults.push({
          test: '백엔드 서비스',
          status: 'FAIL',
          details: '일부 서비스 사용 불가'
        });
      }

    } catch (error) {
      console.log(`  ❌ 백엔드 서비스 테스트 실패: ${error.message}`);
      this.testResults.push({
        test: '백엔드 서비스',
        status: 'FAIL',
        error: error.message
      });
    }
  }

  /**
   * 수동 테스트 가이드 제공
   */
  provideManualTestGuide() {
    console.log('\n👆 5. 수동 테스트 가이드');
    console.log('');
    console.log('실제 Electron 앱 창에서 다음 단계를 수행하세요:');
    console.log('');
    console.log('📋 UI 테스트 체크리스트:');
    console.log('  1. ✅ 앱 창이 정상적으로 열려있는지 확인');
    console.log('  2. ✅ FFmpeg와 Whisper 상태가 초록색인지 확인');
    console.log('  3. ✅ "파일 찾아보기" 버튼 클릭하여 파일 선택 테스트');
    console.log('  4. ✅ 설정 버튼을 눌러 설정 패널이 열리는지 확인');
    console.log('  5. ✅ 설정에서 모델을 "large-v3"으로 변경');
    console.log('  6. ✅ 출력 형식을 "SRT"로 변경');
    console.log('  7. ✅ 실제 비디오 파일을 선택하고 "변환 시작" 클릭');
    console.log('  8. ✅ 진행률 표시가 정상적으로 업데이트되는지 확인');
    console.log('  9. ✅ 변환 완료 후 결과가 표시되는지 확인');
    console.log('  10. ✅ 결과를 파일로 저장할 수 있는지 확인');
    console.log('');
    console.log('🎯 예상 결과:');
    console.log('  - UI가 반응형으로 작동');
    console.log('  - 의존성 상태가 정확히 표시');
    console.log('  - 파일 선택 대화상자가 열림');
    console.log('  - 설정 변경이 즉시 반영');
    console.log('  - 변환 진행률이 실시간 업데이트');
    console.log('  - 최종 결과가 UI에 표시');
    console.log('  - 파일 저장 기능 정상 작동');
    console.log('');
    console.log('⚠️  문제 발생 시:');
    console.log('  - 콘솔(F12)에서 오류 메시지 확인');
    console.log('  - 터미널에서 백엔드 로그 확인');
    console.log('  - 파일 권한 및 경로 확인');

    this.testResults.push({
      test: '수동 테스트 가이드',
      status: 'INFO',
      details: '10단계 체크리스트 제공'
    });
  }

  /**
   * 테스트 결과 출력
   */
  printTestResults() {
    console.log('\n' + '='.repeat(70));
    console.log('📋 실제 Electron 앱 E2E 테스트 결과');
    console.log('='.repeat(70));

    let passCount = 0;
    let failCount = 0;
    let warningCount = 0;
    let infoCount = 0;

    this.testResults.forEach((result, index) => {
      let status = '';
      switch (result.status) {
        case 'PASS': status = '✅'; passCount++; break;
        case 'FAIL': status = '❌'; failCount++; break;
        case 'WARNING': status = '⚠️ '; warningCount++; break;
        case 'INFO': status = '📋'; infoCount++; break;
      }
      
      console.log(`${index + 1}. ${status} ${result.test}: ${result.status}`);
      
      if (result.details) {
        console.log(`   ${result.details}`);
      }
      
      if (result.error) {
        console.log(`   오류: ${result.error}`);
      }

      if (result.ffmpeg) {
        console.log(`   FFmpeg: ${result.ffmpeg}`);
      }

      if (result.whisper) {
        console.log(`   Whisper: ${result.whisper}`);
      }

      if (result.whisperType) {
        console.log(`   Whisper 타입: ${result.whisperType}`);
      }

      if (result.fileSize) {
        console.log(`   파일 크기: ${result.fileSize}`);
      }
    });

    console.log('\n🎯 전체 결과 요약:');
    console.log(`   통과: ${passCount}개`);
    console.log(`   실패: ${failCount}개`);
    console.log(`   경고: ${warningCount}개`);
    console.log(`   정보: ${infoCount}개`);

    const successRate = Math.round(passCount / (passCount + failCount) * 100);
    console.log(`   성공률: ${successRate}%`);

    if (failCount === 0) {
      console.log('\n🎉 앱이 정상적으로 실행되고 있습니다!');
      console.log('👆 위의 수동 테스트 가이드를 따라 전체 워크플로우를 테스트하세요.');
    } else if (passCount > failCount) {
      console.log('\n⚠️  일부 문제가 있지만 기본 기능은 작동합니다.');
      console.log('🔧 실패한 항목들을 확인하고 수정하세요.');
    } else {
      console.log('\n❌ 심각한 문제가 있습니다.');
      console.log('🚨 앱을 다시 시작하거나 의존성을 확인하세요.');
    }

    console.log('\n💡 참고:');
    console.log('   - 이 테스트는 백엔드 기능만 자동 검증합니다');
    console.log('   - UI 기능은 실제 앱 창에서 수동으로 확인하세요');
    console.log('   - 전체 E2E 테스트를 위해서는 위 가이드를 따르세요');
  }
}

// 테스트 실행
if (require.main === module) {
  const test = new ElectronAppE2ETest();
  test.runTests().catch(console.error);
}

module.exports = ElectronAppE2ETest;
