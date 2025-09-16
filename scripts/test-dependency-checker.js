#!/usr/bin/env node

/**
 * 의존성 체커 실제 테스트 스크립트
 * 
 * FFmpeg와 Whisper(Python/CLI/whisper.cpp) 설치 상태를 확인합니다.
 */

const DependencyChecker = require('../src/main/dependency-checker');

class DependencyCheckerTester {
  constructor() {
    this.dependencyChecker = new DependencyChecker();
  }

  /**
   * 메인 테스트 실행
   */
  async runTests() {
    console.log('🔍 의존성 체커 실제 테스트 시작\n');

    try {
      // 1. FFmpeg 확인
      console.log('⚙️  FFmpeg 의존성 체크...');
      await this.testFFmpeg();

      // 2. Whisper 확인
      console.log('\n🎤 Whisper 의존성 체크...');
      await this.testWhisper();

      // 3. 전체 의존성 확인
      console.log('\n📋 전체 의존성 상태 요약...');
      await this.testAllDependencies();

      console.log('\n🎉 의존성 체커 테스트 완료!');

    } catch (error) {
      console.error('❌ 테스트 실행 중 오류:', error.message);
      process.exit(1);
    }
  }

  /**
   * FFmpeg 테스트
   */
  async testFFmpeg() {
    try {
      await this.dependencyChecker.checkFFmpeg();
      const result = this.dependencyChecker.getCheckResult();
      
      if (result.ffmpeg?.status === 'available') {
        console.log('✅ FFmpeg 설치 확인됨');
        console.log(`   버전: ${result.ffmpeg.version}`);
        console.log(`   경로: ${result.ffmpeg.path}`);
      } else {
        console.log('❌ FFmpeg를 찾을 수 없음');
        console.log(`   오류: ${result.ffmpeg?.error || '알 수 없는 오류'}`);
      }
    } catch (error) {
      console.log('❌ FFmpeg 체크 실패:', error.message);
    }
  }

  /**
   * Whisper 테스트
   */
  async testWhisper() {
    try {
      await this.dependencyChecker.checkWhisper();
      const result = this.dependencyChecker.getCheckResult();
      
      if (result.whisper?.status === 'available') {
        console.log('✅ Whisper 설치 확인됨');
        console.log(`   타입: ${result.whisper.type || 'unknown'}`);
        console.log(`   버전: ${result.whisper.version}`);
        console.log(`   경로: ${result.whisper.path}`);
      } else {
        console.log('❌ Whisper를 찾을 수 없음');
        console.log(`   오류: ${result.whisper?.error || '알 수 없는 오류'}`);
      }
    } catch (error) {
      console.log('❌ Whisper 체크 실패:', error.message);
    }
  }

  /**
   * 전체 의존성 테스트
   */
  async testAllDependencies() {
    try {
      const result = await this.dependencyChecker.checkAll();
      
      console.log('📊 전체 의존성 상태:');
      console.log(`   성공 여부: ${result.success ? '✅' : '❌'}`);
      console.log(`   FFmpeg: ${result.checks.ffmpeg ? '✅' : '❌'}`);
      console.log(`   Whisper: ${result.checks.whisper ? '✅' : '❌'}`);
      
      if (result.recommendations && result.recommendations.length > 0) {
        console.log('\n📝 권장사항:');
        result.recommendations.forEach((recommendation, index) => {
          console.log(`   ${index + 1}. ${recommendation}`);
        });
      }

      if (!result.success) {
        console.log('\n⚠️  일부 의존성이 설치되지 않았습니다.');
        console.log('   설정 패널에서 설치 가이드를 확인하세요.');
      }

    } catch (error) {
      console.log('❌ 전체 의존성 체크 실패:', error.message);
    }
  }
}

// 직접 실행시 테스트 시작
if (require.main === module) {
  const tester = new DependencyCheckerTester();
  tester.runTests().catch(console.error);
}

module.exports = DependencyCheckerTester;
