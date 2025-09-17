/**
 * Whisper 엔진 기본 인터페이스
 * 모든 Whisper 엔진이 구현해야 하는 기본 메서드들
 */
class BaseWhisperEngine {
  constructor(engineType) {
    this.engineType = engineType;
    this.isAvailable = false;
    this.version = null;
    this.path = null;
    this.currentProcess = null;
  }

  /**
   * 엔진 감지 및 설치 상태 확인
   * @returns {Promise<Object>} 감지 결과
   */
  async detect() {
    throw new Error('detect() 메서드는 하위 클래스에서 구현되어야 합니다.');
  }

  /**
   * 음성 인식 실행
   * @param {string} audioPath - 오디오 파일 경로
   * @param {Object} _options - 인식 옵션 (하위 클래스에서 구현)
   * @param {Function} _onProgress - 진행률 콜백 (하위 클래스에서 구현)
   * @returns {Promise<Object>} 인식 결과
   */
  async transcribe(audioPath, _options = {}, _onProgress = null) {
    throw new Error('transcribe() 메서드는 하위 클래스에서 구현되어야 합니다.');
  }

  /**
   * 지원하는 모델 목록 반환
   * @returns {Array<string>} 모델 목록
   */
  getSupportedModels() {
    throw new Error('getSupportedModels() 메서드는 하위 클래스에서 구현되어야 합니다.');
  }

  /**
   * 설치 가이드 정보 반환
   * @returns {Object} 설치 가이드
   */
  getInstallationGuide() {
    throw new Error('getInstallationGuide() 메서드는 하위 클래스에서 구현되어야 합니다.');
  }

  /**
   * 자동 설치 실행 (지원하는 엔진만)
   * @returns {Promise<Object>} 설치 결과
   */
  async install() {
    throw new Error(`${this.engineType} 엔진은 자동 설치를 지원하지 않습니다.`);
  }

  /**
   * 엔진 상태 정보 반환
   * @returns {Object} 상태 정보
   */
  getStatus() {
    return {
      engineType: this.engineType,
      isAvailable: this.isAvailable,
      version: this.version,
      path: this.path,
      isProcessing: this.currentProcess !== null
    };
  }

  /**
   * 현재 실행 중인 프로세스 취소
   */
  cancel() {
    if (this.currentProcess) {
      this.currentProcess.kill();
      this.currentProcess = null;
      console.log(`${this.engineType} 엔진 프로세스가 취소되었습니다.`);
    }
  }

  /**
   * 리소스 정리
   */
  cleanup() {
    this.cancel();
  }

  /**
   * 명령어 실행 헬퍼 메서드
   * @param {string} command - 실행할 명령어
   * @param {Array<string>} args - 인수 배열
   * @param {Object} options - 실행 옵션
   * @returns {Promise<Object>} 실행 결과
   */
  async _runCommand(command, args = [], options = {}) {
    const { spawn } = require('child_process');
    const { timeout = 5000, ...spawnOptions } = options;
    
    console.log(`🔧 명령어 실행: ${command} ${args.join(' ')} (타임아웃: ${timeout}ms)`);
    
    return new Promise((resolve, reject) => {
      const process = spawn(command, args, spawnOptions);
      let stdout = '';
      let stderr = '';
      let timeoutHandle = null;

      process.stdout.on('data', (data) => {
        const chunk = data.toString();
        stdout += chunk;
        console.log(`📤 stdout: ${chunk.trim()}`);
      });

      process.stderr.on('data', (data) => {
        const chunk = data.toString();
        stderr += chunk;
        console.log(`📤 stderr: ${chunk.trim()}`);
      });

      process.on('close', (code) => {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }
        console.log(`✅ 명령어 완료: ${command} (코드: ${code})`);
        resolve({
          code,
          stdout,
          stderr,
          success: code === 0,
          error: code !== 0 ? `Process exited with code ${code}` : null
        });
      });

      process.on('error', (error) => {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }
        console.error(`❌ 명령어 에러: ${command} - ${error.message}`);
        reject(error);
      });

      // 타임아웃 설정 (기본 5초, options에서 변경 가능)
      timeoutHandle = setTimeout(() => {
        console.log(`⏰ 타임아웃 발생: ${command} (${timeout}ms)`);
        process.kill('SIGTERM');
        setTimeout(() => {
          if (!process.killed) {
            process.kill('SIGKILL');
          }
        }, 5000);
        reject(new Error('명령어 실행 타임아웃'));
      }, timeout);
    });
  }

  /**
   * 파일 존재 여부 확인 헬퍼
   * @param {string} filePath - 확인할 파일 경로
   * @returns {boolean} 존재 여부
   */
  _fileExists(filePath) {
    const fs = require('fs');
    try {
      return fs.existsSync(filePath);
    } catch (error) {
      return false;
    }
  }

  /**
   * 버전 문자열 파싱 헬퍼
   * @param {string} versionString - 버전 문자열
   * @returns {string|null} 파싱된 버전
   */
  _parseVersion(versionString) {
    const versionMatch = versionString.match(/(\d+\.\d+\.\d+)/);
    return versionMatch ? versionMatch[1] : null;
  }
}

module.exports = BaseWhisperEngine;
