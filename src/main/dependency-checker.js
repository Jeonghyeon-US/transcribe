const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const os = require('os');

/**
 * 시스템 의존성 체크 클래스
 * FFmpeg와 Whisper의 설치 상태를 확인하고 권장사항을 제공
 * 개선된 whisper 감지 기능 포함
 */
class DependencyChecker {
  constructor() {
    this.checks = {
      ffmpeg: { status: 'checking', version: null, path: null },
      whisper: { status: 'checking', version: null, path: null }
    };
    this.isChecking = false; // 중복 호출 방지
    this.detectedWhisperPaths = []; // 발견된 모든 whisper 경로들
    this.platform = os.platform();
  }

  /**
   * 모든 의존성 확인 (중복 호출 방지)
   * @returns {Promise<Object>} 체크 결과
   */
  async checkAllDependencies() {
    if (this.isChecking) {
      console.log('의존성 체크가 이미 진행 중입니다...');
      return {
        success: false,
        error: 'Already checking dependencies',
        checks: this.checks,
        recommendations: []
      };
    }
    
    this.isChecking = true;
    
    try {
      console.log('의존성 체크 시작...');
      
      // 순차적으로 의존성 체크 실행 (병렬 실행으로 인한 문제 방지)
      await this.checkFFmpeg();
      await this.checkWhisper();
      
      const isAllOk = this.allDependenciesOk();
      console.log(`의존성 체크 완료: ${isAllOk ? '성공' : '실패'}`);
      
      return {
        success: isAllOk,
        checks: this.checks,
        recommendations: this.getRecommendations(),
        detectedWhisperPaths: this.getDetectedWhisperPaths()
      };
    } catch (error) {
      console.error('의존성 체크 중 오류 발생:', error);
      return {
        success: false,
        error: error.message,
        checks: this.checks,
        recommendations: this.getRecommendations()
      };
    } finally {
      this.isChecking = false;
    }
  }

  /**
   * FFmpeg 설치 상태 확인
   * @returns {Promise<void>}
   */
  async checkFFmpeg() {
    return new Promise((resolve) => {
      console.log('FFmpeg 확인 중...');
      
      const ffmpegProcess = spawn('ffmpeg', ['-version']);
      let output = '';

      ffmpegProcess.stdout.on('data', (data) => {
        output += data.toString();
      });

      ffmpegProcess.on('close', (code) => {
        if (code === 0 && output.includes('ffmpeg version')) {
          const versionMatch = output.match(/ffmpeg version (\S+)/);
          const version = versionMatch ? versionMatch[1] : 'unknown';
          
          this.checks.ffmpeg = {
            status: 'available',
            path: 'ffmpeg',
            version: version
          };
          console.log(`FFmpeg 발견: ${version}`);
          resolve({
            success: true,
            status: 'available',
            path: 'ffmpeg',
            version: version
          });
        } else {
          this.checks.ffmpeg = {
            status: 'missing',
            error: 'FFmpeg not found. Please install FFmpeg.'
          };
          console.log('FFmpeg을 찾을 수 없음');
          resolve({
            success: false,
            status: 'missing',
            error: 'FFmpeg not found'
          });
        }
      });

      ffmpegProcess.on('error', (error) => {
        this.checks.ffmpeg = {
          status: 'missing',
          error: `FFmpeg check failed: ${error.message}`
        };
        console.log('FFmpeg 확인 실패:', error.message);
        resolve({
          success: false,
          status: 'missing',
          error: error.message
        });
      });

      // 5초 타임아웃
      setTimeout(() => {
        ffmpegProcess.kill();
        if (this.checks.ffmpeg.status === 'checking') {
          this.checks.ffmpeg = {
            status: 'missing',
            error: 'FFmpeg check timed out'
          };
          console.log('FFmpeg 확인 타임아웃');
          resolve({
            success: false,
            status: 'missing',
            error: 'Check timed out'
          });
        }
      }, 5000);
    });
  }

  /**
   * Whisper 설치 상태 확인 (개선된 감지 시스템)
   * @returns {Promise<void>}
   */
  async checkWhisper() {
    console.log('Whisper 확인 중...');
    
    try {
      // 1단계: which 명령어를 사용한 PATH 검색
      const pathResults = await this.findWhisperInPath();
      
      // 2단계: 일반적인 설치 경로 검색
      const commonPathResults = await this.findWhisperInCommonPaths();
      
      // 3단계: 시스템 전체 검색 (선택적)
      const systemResults = await this.findWhisperInSystem();
      
      // 모든 결과 통합
      this.detectedWhisperPaths = [
        ...pathResults,
        ...commonPathResults,
        ...systemResults
      ].filter((path, index, self) => 
        // 중복 제거
        self.findIndex(p => p.path === path.path) === index
      );
      
      if (this.detectedWhisperPaths.length > 0) {
        // 가장 적합한 whisper 선택
        const bestWhisper = this.selectBestWhisper(this.detectedWhisperPaths);
        
        this.checks.whisper = {
          status: 'available',
          path: bestWhisper.path,
          version: bestWhisper.version,
          type: bestWhisper.type,
          alternatives: this.detectedWhisperPaths.filter(w => w.path !== bestWhisper.path)
        };
        
        console.log(`Whisper 발견: ${bestWhisper.path} (${bestWhisper.type})`);
        if (this.detectedWhisperPaths.length > 1) {
          console.log(`추가 경로 ${this.detectedWhisperPaths.length - 1}개 발견됨`);
        }
      } else {
        // 모든 방법 실패
        this.checks.whisper = {
          status: 'missing',
          error: 'Whisper not found. Please install whisper.cpp or pip install openai-whisper',
          searchedPaths: await this.getSearchedPaths()
        };
        console.log('Whisper를 찾을 수 없음');
      }
      
      return {
        success: this.checks.whisper.status === 'available',
        status: this.checks.whisper.status,
        path: this.checks.whisper.path,
        version: this.checks.whisper.version,
        type: this.checks.whisper.type
      };
      
    } catch (error) {
      console.error('Whisper 확인 중 오류:', error);
      this.checks.whisper = {
        status: 'error',
        error: error.message,
        searchedPaths: await this.getSearchedPaths()
      };
      
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * PATH 환경변수에서 whisper 검색
   * @returns {Promise<Array>}
   */
  async findWhisperInPath() {
    console.log('PATH에서 whisper 검색 중...');
    const results = [];
    
    // which 명령어로 whisper 관련 실행 파일 검색
    const whisperCommands = [
      'whisper',
      'whisper-cli', 
      'whisper.exe',
      'whisper-cli.exe'
    ];
    
    for (const cmd of whisperCommands) {
      try {
        const foundPath = await this.executeWhich(cmd);
        if (foundPath) {
          const whisperInfo = await this.analyzeWhisperBinary(foundPath, cmd);
          if (whisperInfo) {
            results.push(whisperInfo);
          }
        }
      } catch (error) {
        // 해당 명령어를 찾을 수 없음 - 계속 진행
        continue;
      }
    }
    
    return results;
  }

  /**
   * which 명령어 실행
   * @param {string} command 
   * @returns {Promise<string|null>}
   */
  async executeWhich(command) {
    return new Promise((resolve) => {
      const whichCmd = this.platform === 'win32' ? 'where' : 'which';
      const whichProcess = spawn(whichCmd, [command]);
      
      let output = '';
      
      whichProcess.stdout.on('data', (data) => {
        output += data.toString().trim();
      });
      
      whichProcess.on('close', (code) => {
        if (code === 0 && output) {
          // 첫 번째 줄만 사용 (여러 경로가 나올 수 있음)
          const firstPath = output.split('\n')[0].trim();
          resolve(firstPath);
        } else {
          resolve(null);
        }
      });
      
      whichProcess.on('error', () => {
        resolve(null);
      });
      
      // 타임아웃
      setTimeout(() => {
        whichProcess.kill();
        resolve(null);
      }, 3000);
    });
  }

  /**
   * 일반적인 설치 경로에서 whisper 검색
   * @returns {Promise<Array>}
   */
  async findWhisperInCommonPaths() {
    console.log('일반적인 설치 경로에서 whisper 검색 중...');
    const results = [];
    
    // 플랫폼별 일반적인 whisper 설치 경로
    const commonPaths = this.getCommonWhisperPaths();
    
    for (const searchPath of commonPaths) {
      try {
        const expandedPath = this.expandPath(searchPath);
        const exists = await this.pathExists(expandedPath);
        
        if (exists) {
          const whisperInfo = await this.analyzeWhisperBinary(expandedPath);
          if (whisperInfo) {
            results.push(whisperInfo);
          }
        }
      } catch (error) {
        // 경로 검사 실패 - 계속 진행
        continue;
      }
    }
    
    return results;
  }

  /**
   * 플랫폼별 일반적인 whisper 설치 경로 반환
   * @returns {Array<string>}
   */
  getCommonWhisperPaths() {
    const homeDir = os.homedir();
    const arch = os.arch();
    
    if (this.platform === 'darwin') { // macOS
      const brewPath = arch === 'arm64' ? '/opt/homebrew/bin' : '/usr/local/bin';
      return [
        `${brewPath}/whisper-cli`,
        `${brewPath}/whisper`,
        '/opt/local/bin/whisper-cli', // MacPorts
        '/opt/local/bin/whisper',
        `${homeDir}/whisper.cpp/build/bin/whisper-cli`,
        `${homeDir}/whisper.cpp/whisper-cli`,
        `${homeDir}/.local/bin/whisper`,
        '/Applications/whisper.app/Contents/MacOS/whisper',
        // Conda environments
        `${homeDir}/miniconda3/bin/whisper`,
        `${homeDir}/anaconda3/bin/whisper`,
        `${homeDir}/miniforge3/bin/whisper`, // Apple Silicon Conda
        '/opt/anaconda3/bin/whisper',
        '/opt/miniconda3/bin/whisper'
      ];
    } else if (this.platform === 'linux') {
      return [
        '/usr/local/bin/whisper-cli',
        '/usr/local/bin/whisper',
        '/usr/bin/whisper',
        `${homeDir}/whisper.cpp/build/bin/whisper-cli`,
        `${homeDir}/whisper.cpp/whisper-cli`,
        `${homeDir}/.local/bin/whisper`,
        '/snap/bin/whisper',
        '/var/lib/flatpak/exports/bin/whisper', // Flatpak
        // Conda environments
        `${homeDir}/miniconda3/bin/whisper`,
        `${homeDir}/anaconda3/bin/whisper`,
        '/opt/anaconda3/bin/whisper',
        '/opt/miniconda3/bin/whisper'
      ];
    } else if (this.platform === 'win32') { // Windows
      return [
        'C:\\Program Files\\whisper\\whisper.exe',
        'C:\\Program Files\\whisper\\whisper-cli.exe',
        'C:\\whisper\\whisper.exe',
        'C:\\whisper\\whisper-cli.exe',
        `${homeDir}\\whisper.cpp\\build\\bin\\whisper-cli.exe`,
        `${homeDir}\\AppData\\Local\\Programs\\whisper\\whisper.exe`,
        // Python installations
        `${homeDir}\\AppData\\Local\\Programs\\Python\\Python*\\Scripts\\whisper.exe`,
        'C:\\Python*\\Scripts\\whisper.exe'
      ];
    }
    
    return [];
  }

  /**
   * 시스템 전체에서 whisper 검색 (제한적)
   * @returns {Promise<Array>}
   */
  async findWhisperInSystem() {
    console.log('시스템 검색 (빠른 검색)...');
    const results = [];
    
    // 시스템 전체 검색은 너무 느릴 수 있으므로 주요 디렉토리만 검색
    const searchDirs = this.getSystemSearchDirs();
    
    for (const dir of searchDirs) {
      try {
        const foundPaths = await this.searchWhisperInDirectory(dir);
        for (const foundPath of foundPaths) {
          const whisperInfo = await this.analyzeWhisperBinary(foundPath);
          if (whisperInfo) {
            results.push(whisperInfo);
          }
        }
      } catch (error) {
        // 디렉토리 검색 실패 - 계속 진행
        continue;
      }
    }
    
    return results.slice(0, 5); // 최대 5개로 제한
  }

  /**
   * 시스템 검색 대상 디렉토리 반환
   * @returns {Array<string>}
   */
  getSystemSearchDirs() {
    if (this.platform === 'darwin') {
      return [
        '/Applications',
        '/usr/local',
        '/opt',
        path.join(os.homedir(), 'Applications')
      ];
    } else if (this.platform === 'linux') {
      return [
        '/usr/local',
        '/opt',
        '/usr',
        path.join(os.homedir(), '.local')
      ];
    } else if (this.platform === 'win32') {
      return [
        'C:\\Program Files',
        'C:\\Program Files (x86)',
        path.join(os.homedir(), 'AppData\\Local\\Programs')
      ];
    }
    
    return [];
  }

  /**
   * 특정 디렉토리에서 whisper 검색
   * @param {string} directory 
   * @returns {Promise<Array<string>>}
   */
  async searchWhisperInDirectory(directory) {
    const results = [];
    
    try {
      const exists = await this.pathExists(directory);
      if (!exists) return results;
      
      // 재귀적으로 검색하되 깊이 제한
      const foundPaths = await this.findExecutablesRecursive(directory, ['whisper', 'whisper-cli'], 3);
      results.push(...foundPaths);
      
    } catch (error) {
      // 검색 실패 - 빈 배열 반환
    }
    
    return results;
  }

  /**
   * 재귀적으로 실행 파일 검색 (깊이 제한)
   * @param {string} dir 
   * @param {Array<string>} targetNames 
   * @param {number} maxDepth 
   * @returns {Promise<Array<string>>}
   */
  async findExecutablesRecursive(dir, targetNames, maxDepth = 3) {
    if (maxDepth <= 0) return [];
    
    const results = [];
    
    try {
      const items = await fs.readdir(dir);
      
      for (const item of items) {
        const fullPath = path.join(dir, item);
        
        try {
          const stat = await fs.stat(fullPath);
          
          if (stat.isFile()) {
            // 파일명 확인
            for (const targetName of targetNames) {
              if (item === targetName || item === `${targetName}.exe`) {
                // 실행 가능한지 확인
                if (await this.isExecutable(fullPath)) {
                  results.push(fullPath);
                }
              }
            }
          } else if (stat.isDirectory() && !item.startsWith('.')) {
            // 디렉토리 재귀 검색 (숨김 디렉토리 제외)
            const subResults = await this.findExecutablesRecursive(fullPath, targetNames, maxDepth - 1);
            results.push(...subResults);
          }
        } catch (error) {
          // 개별 항목 처리 실패 - 계속 진행
          continue;
        }
      }
    } catch (error) {
      // 디렉토리 읽기 실패
    }
    
    return results;
  }

  /**
   * 파일이 실행 가능한지 확인
   * @param {string} filePath 
   * @returns {Promise<boolean>}
   */
  async isExecutable(filePath) {
    try {
      const stat = await fs.stat(filePath);
      
      if (this.platform === 'win32') {
        // Windows: .exe 확장자 또는 PATH에 있으면 실행 가능
        return filePath.endsWith('.exe') || stat.isFile();
      } else {
        // Unix-like: 실행 권한 확인
        return stat.isFile() && (stat.mode & parseInt('111', 8)) !== 0;
      }
    } catch (error) {
      return false;
    }
  }

  /**
   * whisper 바이너리 분석
   * @param {string} binaryPath 
   * @param {string} commandName 
   * @returns {Promise<Object|null>}
   */
  async analyzeWhisperBinary(binaryPath, commandName = null) {
    try {
      // 실행 가능한지 확인
      if (!(await this.isExecutable(binaryPath))) {
        return null;
      }
      
      // whisper 타입 및 버전 감지
      const analysis = await this.detectWhisperType(binaryPath);
      
      if (analysis) {
        return {
          path: binaryPath,
          type: analysis.type,
          version: analysis.version,
          command: commandName || path.basename(binaryPath),
          priority: this.calculateWhisperPriority(analysis.type, binaryPath)
        };
      }
    } catch (error) {
      console.log(`Whisper 분석 실패: ${binaryPath} - ${error.message}`);
    }
    
    return null;
  }

  /**
   * whisper 타입 감지 (cpp, python 등)
   * @param {string} binaryPath 
   * @returns {Promise<Object|null>}
   */
  async detectWhisperType(binaryPath) {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        resolve(null);
      }, 5000);

      // --help 옵션으로 타입 감지
      const testProcess = spawn(binaryPath, ['--help']);
      let output = '';
      let errorOutput = '';

      testProcess.stdout.on('data', (data) => {
        output += data.toString();
      });

      testProcess.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      testProcess.on('close', (code) => {
        clearTimeout(timeout);
        
        const allOutput = output + errorOutput;
        
        // whisper.cpp 감지
        if (allOutput.includes('whisper.cpp') || 
            allOutput.includes('ggml') ||
            allOutput.includes('--model') && allOutput.includes('.bin')) {
          resolve({
            type: 'cpp',
            version: this.extractVersionFromOutput(allOutput, 'cpp')
          });
        }
        // Python whisper 감지
        else if (allOutput.includes('openai-whisper') ||
                 allOutput.includes('usage: whisper') ||
                 allOutput.includes('--model tiny') && !allOutput.includes('.bin')) {
          resolve({
            type: 'python',
            version: this.extractVersionFromOutput(allOutput, 'python')
          });
        }
        // 일반적인 whisper CLI
        else if (code === 0 && (allOutput.includes('usage:') || allOutput.includes('options:'))) {
          resolve({
            type: 'cli',
            version: this.extractVersionFromOutput(allOutput, 'cli')
          });
        }
        else {
          resolve(null);
        }
      });

      testProcess.on('error', () => {
        clearTimeout(timeout);
        resolve(null);
      });
    });
  }

  /**
   * 출력에서 버전 정보 추출
   * @param {string} output 
   * @param {string} type 
   * @returns {string}
   */
  extractVersionFromOutput(output, type) {
    // 버전 패턴 매칭
    const patterns = [
      /version\s+(\d+\.\d+\.\d+)/i,
      /v(\d+\.\d+\.\d+)/i,
      /(\d+\.\d+\.\d+)/,
      /whisper\.cpp\s+(\S+)/i
    ];
    
    for (const pattern of patterns) {
      const match = output.match(pattern);
      if (match) {
        return match[1];
      }
    }
    
    return 'unknown';
  }

  /**
   * whisper 우선순위 계산
   * @param {string} type 
   * @param {string} path 
   * @returns {number}
   */
  calculateWhisperPriority(type, path) {
    let priority = 0;
    
    // 타입별 우선순위
    if (type === 'cpp') priority += 30; // whisper.cpp 우선
    else if (type === 'python') priority += 20;
    else priority += 10;
    
    // 경로별 우선순위 (동적으로 결정)
    const arch = os.arch();
    const preferredBrewPath = arch === 'arm64' ? '/opt/homebrew' : '/usr/local';
    
    if (path.includes(preferredBrewPath)) priority += 15; // 선호하는 Homebrew 경로
    else if (path.includes('/opt/homebrew') || path.includes('/usr/local')) priority += 10; // 다른 Homebrew 경로
    else if (path.includes('/opt/local')) priority += 8; // MacPorts
    else if (path.includes('conda') || path.includes('anaconda') || path.includes('miniforge')) priority += 8;
    else if (path.includes(os.homedir())) priority += 5; // 사용자 디렉토리
    
    return priority;
  }

  /**
   * 가장 적합한 whisper 선택
   * @param {Array} whisperPaths 
   * @returns {Object}
   */
  selectBestWhisper(whisperPaths) {
    if (whisperPaths.length === 0) return null;
    if (whisperPaths.length === 1) return whisperPaths[0];
    
    // 우선순위로 정렬
    whisperPaths.sort((a, b) => b.priority - a.priority);
    
    return whisperPaths[0];
  }

  /**
   * 경로 확장 (~ 등)
   * @param {string} inputPath 
   * @returns {string}
   */
  expandPath(inputPath) {
    if (inputPath.startsWith('~/')) {
      return path.join(os.homedir(), inputPath.slice(2));
    }
    return inputPath;
  }

  /**
   * 경로 존재 확인
   * @param {string} filePath 
   * @returns {Promise<boolean>}
   */
  async pathExists(filePath) {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 사용자가 수동으로 whisper 경로 설정
   * @param {string} userProvidedPath 
   * @returns {Promise<Object>}
   */
  async setCustomWhisperPath(userProvidedPath) {
    try {
      const expandedPath = this.expandPath(userProvidedPath);
      const exists = await this.pathExists(expandedPath);
      
      if (!exists) {
        return {
          success: false,
          error: `경로를 찾을 수 없습니다: ${expandedPath}`
        };
      }
      
      const whisperInfo = await this.analyzeWhisperBinary(expandedPath);
      
      if (!whisperInfo) {
        return {
          success: false,
          error: `유효한 whisper 실행 파일이 아닙니다: ${expandedPath}`
        };
      }
      
      // 성공적으로 검증됨
      this.checks.whisper = {
        status: 'available',
        path: whisperInfo.path,
        version: whisperInfo.version,
        type: whisperInfo.type,
        source: 'user-provided'
      };
      
      return {
        success: true,
        whisperInfo: whisperInfo
      };
      
    } catch (error) {
      return {
        success: false,
        error: `경로 검증 중 오류: ${error.message}`
      };
    }
  }

  /**
   * 발견된 모든 whisper 경로 반환 (사용자 선택용)
   * @returns {Array}
   */
  getDetectedWhisperPaths() {
    return this.detectedWhisperPaths.map(w => ({
      path: w.path,
      type: w.type,
      version: w.version,
      priority: w.priority,
      recommended: w.priority >= 30
    }));
  }

  /**
   * 검색된 경로들 반환 (디버깅용)
   * @returns {Promise<Array>}
   */
  async getSearchedPaths() {
    const pathDirs = process.env.PATH ? process.env.PATH.split(path.delimiter) : [];
    const commonPaths = this.getCommonWhisperPaths();
    const systemDirs = this.getSystemSearchDirs();
    
    return {
      pathDirs,
      commonPaths,
      systemDirs,
      platform: this.platform
    };
  }

  /**
   * 모든 의존성이 사용 가능한지 확인
   * @returns {boolean}
   */
  allDependenciesOk() {
    return Object.values(this.checks).every(check => check.status === 'available');
  }

  /**
   * 설치 권장사항 생성 (개선된 버전)
   * @returns {Array<Object>}
   */
  getRecommendations() {
    const recommendations = [];

    if (this.checks.ffmpeg.status === 'missing') {
      recommendations.push({
        type: 'ffmpeg',
        title: 'FFmpeg 설치 필요',
        description: 'FFmpeg는 동영상에서 음성을 추출하는 데 필요합니다.',
        priority: 'high',
        solutions: [
          {
            platform: 'macOS',
            command: 'brew install ffmpeg',
            description: 'Homebrew를 사용하여 설치'
          },
          {
            platform: 'Ubuntu/Debian',
            command: 'sudo apt update && sudo apt install ffmpeg',
            description: 'APT 패키지 매니저를 사용하여 설치'
          },
          {
            platform: 'Windows',
            command: 'choco install ffmpeg',
            description: 'Chocolatey를 사용하여 설치'
          }
        ],
        downloadUrl: 'https://ffmpeg.org/download.html'
      });
    }

    if (this.checks.whisper.status === 'missing') {
      const recommendation = {
        type: 'whisper',
        title: 'Whisper 설치 필요',
        description: 'Whisper는 음성을 텍스트로 변환하는 AI 모델입니다.',
        priority: 'high',
        solutions: [
          {
            platform: 'All',
            command: 'pip install openai-whisper',
            description: 'Python pip를 사용하여 설치 (권장)'
          },
          {
            platform: 'whisper.cpp',
            command: 'git clone https://github.com/ggerganov/whisper.cpp && cd whisper.cpp && make',
            description: 'whisper.cpp 컴파일 설치 (고성능)'
          }
        ],
        downloadUrl: 'https://github.com/openai/whisper'
      };

      // 검색된 경로 정보 추가
      if (this.checks.whisper.searchedPaths) {
        recommendation.searchInfo = {
          searchedPaths: this.checks.whisper.searchedPaths,
          suggestion: '위 경로들을 확인했지만 whisper를 찾을 수 없었습니다. 수동으로 경로를 설정하거나 새로 설치해주세요.'
        };
      }

      recommendations.push(recommendation);
    } else if (this.checks.whisper.status === 'available' && this.detectedWhisperPaths.length > 1) {
      // 여러 whisper가 발견된 경우
      recommendations.push({
        type: 'whisper-alternatives',
        title: '여러 Whisper 설치 발견',
        description: `${this.detectedWhisperPaths.length}개의 whisper 설치를 발견했습니다. 현재 ${this.checks.whisper.path}를 사용 중입니다.`,
        priority: 'info',
        alternatives: this.getDetectedWhisperPaths(),
        suggestion: '다른 whisper를 사용하려면 설정에서 변경할 수 있습니다.'
      });
    }

    return recommendations;
  }

  /**
   * 시스템 정보 조회
   * @returns {Object}
   */
  getSystemInfo() {
    return {
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
      detectedWhisperCount: this.detectedWhisperPaths.length,
      searchCapabilities: {
        whichCommand: this.platform === 'win32' ? 'where' : 'which',
        pathSearch: true,
        commonPathSearch: true,
        systemSearch: true
      }
    };
  }
}

module.exports = DependencyChecker;
