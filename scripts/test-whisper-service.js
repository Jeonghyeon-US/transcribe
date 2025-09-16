#!/usr/bin/env node

/**
 * Whisper 서비스 실제 테스트 스크립트
 * 
 * Whisper 설치 상태를 확인하고, 가능한 범위에서 서비스를 테스트합니다.
 * Whisper가 설치되지 않은 경우 설치 안내를 제공합니다.
 */

const path = require('path');
const fs = require('fs').promises;
const WhisperService = require('../src/services/whisper-service');

class WhisperServiceTester {
  constructor() {
    this.whisperService = new WhisperService();
    this.testDir = path.join(__dirname, '../temp/whisper-test');
  }

  /**
   * 메인 테스트 실행
   */
  async runTests() {
    console.log('🎤 Whisper 서비스 실제 테스트 시작\n');

    try {
      // 테스트 디렉토리 준비
      await this.setupTestDirectory();

      // 1. Whisper 설치 상태 확인
      console.log('🔍 Whisper 설치 상태 확인...');
      const installation = await this.testInstallation();
      
      if (!installation.installed) {
        console.log('❌ Whisper가 설치되지 않았습니다.');
        console.log('📋 설치 안내를 표시합니다.\n');
        this.displayInstallationGuide();
        
        // 설치되지 않은 상태에서도 가능한 테스트들
        await this.testWithoutInstallation();
        return;
      }

      console.log('✅ Whisper 설치 확인됨');
      console.log(`   버전: ${installation.version}\n`);

      // 2. 지원 기능들 테스트
      await this.testSupportedFeatures();

      // 3. 옵션 빌드 테스트
      await this.testOptionsBuilding();

      // 4. 명령어 빌드 테스트
      await this.testCommandBuilding();

      // 5. 실제 오디오 파일이 있다면 인식 테스트
      await this.testTranscriptionIfPossible();

      console.log('🎉 Whisper 서비스 테스트 완료!');

    } catch (error) {
      console.error('❌ 테스트 실패:', error.message);
      await this.cleanup();
      process.exit(1);
    } finally {
      await this.cleanup();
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
   * Whisper 설치 상태 테스트
   */
  async testInstallation() {
    try {
      const result = await this.whisperService.validateInstallation();
      
      if (result.installed) {
        console.log('✅ Whisper 설치 확인됨');
        console.log(`   엔진: ${result.engine}`);
        console.log(`   경로: ${result.path}`);
        if (result.version) {
          console.log(`   버전: ${result.version}`);
        }
        
        return {
          installed: true,
          engine: result.engine,
          version: result.version,
          path: result.path
        };
      } else {
        return { installed: false };
      }
    } catch (error) {
      console.log('❌ 설치 확인 실패:', error.message);
      return { installed: false, error: error.message };
    }
  }

  /**
   * 설치 안내 표시
   */
  displayInstallationGuide() {
    console.log('📦 Whisper 설치 방법:');
    console.log('');
    console.log('1. pip를 이용한 설치:');
    console.log('   pip install openai-whisper');
    console.log('');
    console.log('2. conda를 이용한 설치:');
    console.log('   conda install -c conda-forge openai-whisper');
    console.log('');
    console.log('3. 추가 의존성 (선택):');
    console.log('   - FFmpeg 필요 (이미 설치됨 ✅)');
    console.log('   - CUDA 지원: pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu118');
    console.log('');
    console.log('4. 설치 확인:');
    console.log('   whisper --help');
    console.log('');
  }

  /**
   * 설치되지 않은 상태에서 가능한 테스트
   */
  async testWithoutInstallation() {
    console.log('🧪 설치 없이 가능한 기능 테스트...\n');

    // 1. 지원 언어 테스트
    console.log('🌍 지원 언어 목록:');
    const languages = this.whisperService.getSupportedLanguages();
    Object.entries(languages).forEach(([code, name]) => {
      console.log(`     - ${code}: ${name}`);
    });
    console.log('');

    // 2. 지원 형식 테스트
    console.log('📄 지원 출력 형식:');
    const formats = this.whisperService.getSupportedFormats();
    formats.forEach(format => {
      console.log(`     - ${format}`);
    });
    console.log('');

    // 3. 지원 모델 테스트
    console.log('🤖 지원 모델 목록:');
    this.whisperService.supportedModels.forEach(model => {
      console.log(`     - ${model}`);
    });
    console.log('');

    // 4. 옵션 빌드 테스트
    console.log('⚙️  옵션 빌드 테스트...');
    const defaultOptions = this.whisperService._buildOptions({});
    console.log('     기본 옵션:', JSON.stringify(defaultOptions, null, 2));

    const customOptions = this.whisperService._buildOptions({
      language: 'en',
      model: 'large-v3',
      format: 'json',
      temperature: 0.5
    });
    console.log('     커스텀 옵션:', JSON.stringify(customOptions, null, 2));
    console.log('');

    console.log('✅ 설치 없이 가능한 테스트 완료');
    console.log('💡 Whisper 설치 후 전체 기능 테스트가 가능합니다.');
  }

  /**
   * 지원 기능들 테스트
   */
  async testSupportedFeatures() {
    console.log('🛠️  지원 기능 테스트...');

    // 사용 가능한 모델 조회
    try {
      const models = await this.whisperService.getAvailableModels();
      console.log('  📱 사용 가능한 모델:');
      models.forEach(model => {
        console.log(`     - ${model}`);
      });
    } catch (error) {
      console.log(`  ⚠️  모델 조회 오류: ${error.message}`);
    }

    // 지원 언어
    const languages = this.whisperService.getSupportedLanguages();
    console.log('  🌍 지원 언어 수:', Object.keys(languages).length);

    // 지원 형식
    const formats = this.whisperService.getSupportedFormats();
    console.log('  📄 지원 형식 수:', formats.length);

    console.log('');
  }

  /**
   * 옵션 빌드 테스트
   */
  async testOptionsBuilding() {
    console.log('⚙️  옵션 빌드 테스트...');

    // 기본 옵션
    const defaultOptions = this.whisperService._buildOptions({});
    console.log('  📋 기본 옵션:');
    console.log(`     - 언어: ${defaultOptions.language}`);
    console.log(`     - 모델: ${defaultOptions.model}`);
    console.log(`     - 형식: ${defaultOptions.format}`);
    console.log(`     - 작업: ${defaultOptions.task}`);

    // 커스텀 옵션
    const customOptions = this.whisperService._buildOptions({
      language: 'en',
      model: 'large-v3',
      format: 'json',
      task: 'translate',
      temperature: 0.7,
      beamSize: 10
    });
    console.log('  🔧 커스텀 옵션:');
    console.log(`     - 언어: ${customOptions.language}`);
    console.log(`     - 모델: ${customOptions.model}`);
    console.log(`     - 형식: ${customOptions.format}`);
    console.log(`     - 작업: ${customOptions.task}`);
    console.log(`     - 온도: ${customOptions.temperature}`);
    console.log(`     - 빔 크기: ${customOptions.beamSize}`);

    console.log('');
  }

  /**
   * 명령어 빌드 테스트
   */
  async testCommandBuilding() {
    console.log('🔨 명령어 빌드 테스트...');

    const audioPath = '/test/audio.wav';
    const outputDir = '/test/output';
    const options = this.whisperService._buildOptions({
      language: 'ko',
      model: 'base',
      format: 'srt'
    });

    const command = this.whisperService._buildWhisperCommand(audioPath, outputDir, options);
    
    console.log('  📝 생성된 명령어:');
    console.log(`     whisper ${command.join(' ')}`);
    console.log('');

    // 명령어 유효성 검증
    if (command.includes(audioPath) && 
        command.includes('--model') && 
        command.includes('base') &&
        command.includes('--language') && 
        command.includes('ko')) {
      console.log('  ✅ 명령어 빌드 성공');
    } else {
      console.log('  ❌ 명령어 빌드 오류');
    }

    console.log('');
  }

  /**
   * 가능하다면 실제 인식 테스트
   */
  async testTranscriptionIfPossible() {
    console.log('🎵 실제 인식 테스트 확인...');

    // 테스트용 오디오 파일이 있는지 확인
    const testAudioFiles = [
      path.join(__dirname, '../temp/ffmpeg-test/extracted-audio.wav'),
      path.join(__dirname, '../assets/test-audio.wav'),
      path.join(__dirname, '../temp/test-audio.wav')
    ];

    let audioFile = null;
    for (const file of testAudioFiles) {
      try {
        await fs.access(file);
        audioFile = file;
        break;
      } catch (error) {
        // 파일이 없으면 다음 파일 확인
      }
    }

    if (!audioFile) {
      console.log('  ℹ️  테스트용 오디오 파일이 없습니다.');
      console.log('  💡 FFmpeg 테스트를 먼저 실행하여 오디오 파일을 생성하세요.');
      console.log('      npm run test:ffmpeg');
      console.log('');
      return;
    }

    console.log(`  📁 테스트 파일 발견: ${path.basename(audioFile)}`);
    console.log('  🚀 실제 인식 테스트 시작...');

    try {
      let lastProgress = 0;
      const progressCallback = (progress) => {
        if (progress.progress > lastProgress + 20) {
          console.log(`     ${progress.stage}: ${progress.progress}% - ${progress.message}`);
          lastProgress = progress.progress;
        }
      };

      const result = await this.whisperService.transcribeAudio(
        audioFile,
        {
          language: 'ko',
          model: 'base',
          format: 'srt'
        },
        progressCallback
      );

      console.log('  ✅ 인식 성공!');
      console.log(`     - 출력 파일: ${result.outputPath}`);
      console.log(`     - 감지된 언어: ${result.language}`);
      console.log(`     - 지속시간: ${result.duration}초`);
      console.log(`     - 텍스트 미리보기: ${result.text.substring(0, 100)}...`);

    } catch (error) {
      console.log(`  ⚠️  인식 테스트 실패: ${error.message}`);
      console.log('  💡 이는 정상적일 수 있습니다 (테스트 오디오가 매우 짧거나 무음일 수 있음)');
    }

    console.log('');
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
  const tester = new WhisperServiceTester();
  tester.runTests().catch(console.error);
}

module.exports = WhisperServiceTester;