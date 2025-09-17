const BaseWhisperEngine = require('./BaseWhisperEngine');
const path = require('path');
const fs = require('fs');

/**
 * Whisper CLI 엔진 구현
 * OpenAI의 공식 Python Whisper CLI 도구 (pip install openai-whisper)
 */
class WhisperCliEngine extends BaseWhisperEngine {
  constructor() {
    super('cli');
    this.supportedModels = [
      'tiny', 'tiny.en', 'base', 'base.en', 'small', 'small.en',
      'medium', 'medium.en', 'large-v1', 'large-v2', 'large-v3', 'large-v3-turbo', 'large'
    ];
  }

  /**
   * Whisper CLI 감지 및 상태 확인 (Python 기반 whisper 명령어)
   * @returns {Promise<Object>} 감지 결과
   */
  async detect() {
    try {
      // 여러 경로에서 Python Whisper CLI 탐색
      const possiblePaths = this._getWhisperCliPaths();

      for (const whisperPath of possiblePaths) {
        try {
          const result = await this._runCommand(whisperPath, ['--help']);
          
          if (result.success || result.stderr.includes('usage') || result.stdout.includes('usage')) {
            const helpText = result.stdout + result.stderr;
            
            // Python Whisper의 특징적인 옵션들로 구분 (whisper.cpp와 구별)
            if (helpText.includes('--model_dir') || helpText.includes('--output_dir') || 
                helpText.includes('openai-whisper') || helpText.includes('--device DEVICE') ||
                helpText.includes('--fp16 FP16') || helpText.includes('--temperature TEMPERATURE')) {
              
              this.path = whisperPath;
              this.isAvailable = true;
              
              // 버전 정보 추출 시도
              try {
                const versionResult = await this._runCommand(whisperPath, ['--version']);
                const versionMatch = (versionResult.stdout || versionResult.stderr).match(/(\d+\.\d+\.\d+)/);
                this.version = versionMatch ? versionMatch[1] : 'unknown';
              } catch (e) {
                this.version = 'unknown';
              }
              
              console.log(`✅ Whisper CLI 발견: ${whisperPath} (${this.version})`);
              
              return {
                available: true,
                engineType: 'openai-whisper',
                path: this.path,
                version: this.version,
                description: 'OpenAI Whisper CLI - 공식 Python 명령줄 도구',
                features: ['자동 모델 다운로드', '다양한 출력 형식', '공식 지원']
              };
            } else {
              // whisper.cpp로 판단됨
              console.log(`🔍 ${whisperPath} 명령어가 whisper.cpp로 판단됨 (CLI 엔진에서 제외)`);
            }
          }
        } catch (innerError) {
          // 이 경로에서 whisper 명령어를 찾을 수 없음
          continue;
        }
      }

      return {
        available: false,
        engineType: 'openai-whisper',
        error: 'Whisper CLI를 찾을 수 없습니다',
        installationGuide: this.getInstallationGuide()
      };
    } catch (error) {
      return {
        available: false,
        engineType: 'openai-whisper',
        error: 'Whisper CLI 감지 중 오류 발생: ' + error.message,
        installationGuide: this.getInstallationGuide()
      };
    }
  }

  /**
   * 음성 인식 실행
   * @param {string} audioPath - 오디오 파일 경로
   * @param {Object} options - 인식 옵션
   * @param {Function} onProgress - 진행률 콜백
   * @returns {Promise<Object>} 인식 결과
   */
  async transcribe(audioPath, options = {}, onProgress = null) {
    if (!this.isAvailable) {
      throw new Error('Whisper CLI가 설치되지 않았습니다.');
    }

    const outputDir = options.outputDir || path.dirname(audioPath);
    const formats = Array.isArray(options.format) ? options.format : [options.format || 'txt'];
    
    const args = [
      audioPath,
      '--model', options.model || 'base',
      '--language', options.language || 'ko',
      '--output_dir', outputDir,
      // GitHub issue #2755, OpenAI PR #1903 기반 hallucination 방지 최적화
      '--temperature', options.temperature?.toString() || '0.0',
      '--beam_size', options.beam_size?.toString() || '8',
      '--compression_ratio_threshold', options.compression_ratio_threshold?.toString() || '2.4',
      '--logprob_threshold', options.logprob_threshold?.toString() || '-1.0',
      '--no_speech_threshold', options.no_speech_threshold?.toString() || '0.6'
    ];

    // Advanced hallucination suppression (PR #1838)
    if (options.wordTimestamps !== false) {
      args.push('--word_timestamps', 'True');
      
      // Skip silence before hallucinations (requires word timestamps)
      if (options.hallucinationSilenceThreshold && options.hallucinationSilenceThreshold > 0) {
        args.push('--hallucination_silence_threshold', options.hallucinationSilenceThreshold.toString());
      }
      
      // VAD-like clip timestamps (requires word timestamps)
      if (options.clipTimestamps) {
        args.push('--clip_timestamps', options.clipTimestamps);
      }
    }

    // 출력 형식 설정
    for (const format of formats) {
      args.push('--output_format', format);
    }

    // 추가 옵션들 (기본값이 이미 설정된 것들은 제외)
    if (options.best_of !== undefined) {
      args.push('--best_of', options.best_of.toString());
    }

    if (options.patience !== undefined) {
      args.push('--patience', options.patience.toString());
    }

    if (options.length_penalty !== undefined) {
      args.push('--length_penalty', options.length_penalty.toString());
    }

    if (options.suppress_tokens) {
      args.push('--suppress_tokens', options.suppress_tokens);
    }

    if (options.initial_prompt) {
      args.push('--initial_prompt', options.initial_prompt);
    }

    if (options.condition_on_previous_text === false) {
      args.push('--condition_on_previous_text', 'False');
    }

    if (options.fp16 === false) {
      args.push('--fp16', 'False');
    }

    console.log(`🚀 Whisper CLI 실행: whisper ${args.join(' ')}`);

    return new Promise((resolve, reject) => {
      const { spawn } = require('child_process');
      
      this.currentProcess = spawn('whisper', args);
      let output = '';
      let errorOutput = '';

      this.currentProcess.stdout.on('data', (data) => {
        output += data.toString();
        
        // 진행률 파싱
        if (onProgress) {
          this._parseProgress(data.toString(), onProgress);
        }
      });

      this.currentProcess.stderr.on('data', (data) => {
        errorOutput += data.toString();
        
        // stderr에도 진행률 정보가 있을 수 있음
        if (onProgress) {
          this._parseProgress(data.toString(), onProgress);
        }
      });

      this.currentProcess.on('close', (code) => {
        this.currentProcess = null;
        
        if (code === 0) {
          // 출력 파일 확인
          const baseName = path.basename(audioPath, path.extname(audioPath));
          const outputFiles = this._findOutputFiles(outputDir, baseName, formats);
          
          let text = '';
          let segments = [];
          
          if (outputFiles.length > 0) {
            try {
              const txtFile = outputFiles.find(f => f.endsWith('.txt'));
              if (txtFile && fs.existsSync(txtFile)) {
                text = fs.readFileSync(txtFile, { encoding: 'utf8' }).trim();
              }
              
              const srtFile = outputFiles.find(f => f.endsWith('.srt'));
              if (srtFile && fs.existsSync(srtFile)) {
                const srtContent = fs.readFileSync(srtFile, { encoding: 'utf8' });
                segments = this._parseSRTToSegments(srtContent);
              }

              const jsonFile = outputFiles.find(f => f.endsWith('.json'));
              if (jsonFile && fs.existsSync(jsonFile)) {
                try {
                  const jsonContent = JSON.parse(fs.readFileSync(jsonFile, { encoding: 'utf8' }));
                  if (jsonContent.segments) {
                    segments = jsonContent.segments;
                  }
                } catch (jsonError) {
                  console.warn('JSON 파일 파싱 실패:', jsonError.message);
                }
              }
            } catch (readError) {
              console.warn('출력 파일 읽기 실패:', readError.message);
            }
          }

          resolve({
            success: true,
            engine: 'Whisper CLI',
            model: options.model || 'base',
            text,
            segments,
            outputFiles,
            rawOutput: output
          });
        } else {
          reject(new Error(`Whisper CLI 실행 실패 (코드 ${code}): ${errorOutput}`));
        }
      });

      this.currentProcess.on('error', (error) => {
        this.currentProcess = null;
        reject(new Error(`Whisper CLI 실행 오류: ${error.message}`));
      });
    });
  }

  /**
   * 지원하는 모델 목록 반환
   * @returns {Array<string>} 모델 목록
   */
  getSupportedModels() {
    return this.supportedModels;
  }

  /**
   * 설치 가이드 정보 반환
   * @returns {Object} 설치 가이드
   */
  getInstallationGuide() {
    return {
      engineType: 'cli',
      title: 'Whisper CLI 설치 가이드',
      description: 'OpenAI의 공식 Whisper 명령줄 도구',
      requirements: [
        'Python 3.8 이상',
        'pip 패키지 관리자',
        'ffmpeg (오디오 처리용)'
      ],
      installation: {
        pip: [
          'pip install openai-whisper',
          '또는 최신 버전:',
          'pip install git+https://github.com/openai/whisper.git'
        ],
        conda: [
          'conda install -c conda-forge openai-whisper'
        ],
        upgrade: [
          'pip install --upgrade openai-whisper'
        ]
      },
      features: [
        '자동 모델 다운로드 (첫 실행 시)',
        '다양한 출력 형식 지원 (txt, srt, vtt, json, tsv)',
        '고급 옵션 지원 (temperature, beam_size 등)',
        '공식 OpenAI 지원'
      ],
      verification: 'whisper --help 명령어로 설치 확인',
      troubleshooting: {
        'permission_error': 'sudo pip install 또는 --user 옵션 사용',
        'ffmpeg_error': 'ffmpeg 별도 설치 필요',
        'pytorch_error': 'PyTorch 호환성 확인 필요'
      }
    };
  }

  /**
   * 자동 설치 실행
   * @returns {Promise<Object>} 설치 결과
   */
  async install() {
    console.log('📦 Whisper CLI 자동 설치 시작...');
    
    try {
      // pip를 통한 설치 시도
      const result = await this._runCommand('pip', ['install', 'openai-whisper'], { timeout: 120000 });
      
      if (result.success) {
        // 설치 후 재감지
        const detectResult = await this.detect();
        
        if (detectResult.available) {
          return {
            success: true,
            message: 'Whisper CLI가 성공적으로 설치되었습니다.',
            version: this.version
          };
        } else {
          throw new Error('설치 후 Whisper CLI를 찾을 수 없습니다.');
        }
      } else {
        throw new Error(`pip 설치 실패: ${result.stderr}`);
      }
    } catch (error) {
      console.error('Whisper CLI 자동 설치 실패:', error.message);
      
      return {
        success: false,
        error: error.message,
        suggestions: [
          'pip install openai-whisper 명령어로 수동 설치',
          'Python과 pip가 올바르게 설치되어 있는지 확인',
          'conda install -c conda-forge openai-whisper 시도',
          '관리자 권한으로 실행하거나 --user 옵션 사용'
        ]
      };
    }
  }

  /**
   * 진행률 파싱
   * @param {string} output - 출력 문자열
   * @param {Function} onProgress - 진행률 콜백
   * @private
   */
  _parseProgress(output, onProgress) {
    if (output.includes('Downloading')) {
      onProgress({
        progress: 5,
        stage: 'downloading',
        message: '모델 다운로드 중...'
      });
    } else if (output.includes('Loading model')) {
      onProgress({
        progress: 15,
        stage: 'loading',
        message: '모델 로딩 중...'
      });
    } else if (output.includes('Detecting language')) {
      onProgress({
        progress: 25,
        stage: 'detecting',
        message: '언어 감지 중...'
      });
    } else if (output.includes('%|')) {
      // 진행률 바에서 백분율 추출
      const progressMatch = output.match(/(\d+)%\|/);
      if (progressMatch) {
        const progress = Math.min(parseInt(progressMatch[1]), 90); // 최대 90%까지
        onProgress({
          progress: 30 + (progress * 0.6), // 30-90% 범위로 매핑
          stage: 'processing',
          message: 'Whisper CLI로 음성 인식 중...'
        });
      }
    } else if (output.includes('Writing')) {
      onProgress({
        progress: 95,
        stage: 'writing',
        message: '결과 파일 작성 중...'
      });
    }
  }

  /**
   * 출력 파일 찾기
   * @param {string} outputDir - 출력 디렉토리
   * @param {string} baseName - 기본 파일명
   * @param {Array<string>} formats - 형식 목록
   * @returns {Array<string>} 찾은 파일 경로 목록
   * @private
   */
  _findOutputFiles(outputDir, baseName, formats) {
    const foundFiles = [];
    
    for (const format of formats) {
      const filePath = path.join(outputDir, `${baseName}.${format}`);
      if (this._fileExists(filePath)) {
        foundFiles.push(filePath);
      }
    }
    
    return foundFiles;
  }

  /**
   * SRT 파일을 segments로 변환
   * @param {string} srtContent - SRT 파일 내용
   * @returns {Array<Object>} 세그먼트 배열
   * @private
   */
  _parseSRTToSegments(srtContent) {
    const segments = [];
    const blocks = srtContent.trim().split('\n\n');
    
    for (const block of blocks) {
      const lines = block.trim().split('\n');
      if (lines.length >= 3) {
        const timeMatch = lines[1].match(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/);
        if (timeMatch) {
          segments.push({
            start: this._timeToSeconds(timeMatch[1]),
            end: this._timeToSeconds(timeMatch[2]),
            text: lines.slice(2).join(' ')
          });
        }
      }
    }
    
    return segments;
  }

  /**
   * 시간 문자열을 초로 변환
   * @param {string} timeStr - 시간 문자열 (HH:MM:SS,mmm)
   * @returns {number} 초 단위 시간
   * @private
   */
  _timeToSeconds(timeStr) {
    const [time, ms] = timeStr.split(',');
    const [hours, minutes, seconds] = time.split(':').map(Number);
    return hours * 3600 + minutes * 60 + seconds + Number(ms) / 1000;
  }

  /**
   * Whisper CLI 후보 경로들 생성
   * @returns {Array<string>} 경로 목록
   * @private
   */
  _getWhisperCliPaths() {
    const os = require('os');
    const platform = os.platform();
    const homeDir = os.homedir();
    const cwd = process.cwd();
    const paths = [];

    // 글로벌 설치 경로들
    paths.push('whisper');

    // Python 가상환경 경로들
    const venvPaths = this._getVirtualEnvPaths(cwd, homeDir);
    paths.push(...venvPaths);

    // 시스템별 경로들
    const systemPaths = this._getSystemPythonPaths(platform, homeDir);
    paths.push(...systemPaths);

    return paths;
  }

  /**
   * 가상환경 경로들 생성
   * @param {string} cwd - 현재 작업 디렉토리
   * @param {string} homeDir - 홈 디렉토리
   * @returns {Array<string>} 가상환경 경로 목록
   * @private
   */
  _getVirtualEnvPaths(cwd, homeDir) {
    const os = require('os');
    const platform = os.platform();
    const paths = [];
    const binDir = platform === 'win32' ? 'Scripts' : 'bin';
    const executable = platform === 'win32' ? 'whisper.exe' : 'whisper';

    // 프로젝트 내 가상환경들
    const venvNames = ['.venv', 'venv', '.env', 'env'];
    for (const venvName of venvNames) {
      paths.push(path.join(cwd, venvName, binDir, executable));
    }

    // 홈 디렉토리 가상환경들
    if (platform !== 'win32') {
      paths.push(
        path.join(homeDir, '.local', 'bin', executable),
        path.join(homeDir, '.pyenv', 'shims', executable)
      );
    } else {
      // Windows Python 경로들
      const appData = process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');
      const localAppData = process.env.LOCALAPPDATA || path.join(homeDir, 'AppData', 'Local');
      
      paths.push(
        path.join(appData, 'Python', 'Scripts', executable),
        path.join(localAppData, 'Programs', 'Python', 'Scripts', executable)
      );
    }

    // Conda 환경들
    const condaPaths = this._getCondaPaths(homeDir, platform);
    paths.push(...condaPaths);

    return paths;
  }

  /**
   * 시스템 Python 경로들 생성
   * @param {string} platform - 플랫폼
   * @param {string} _homeDir - 홈 디렉토리 (사용안함)
   * @returns {Array<string>} 시스템 Python 경로 목록
   * @private
   */
  _getSystemPythonPaths(platform, _homeDir) {
    const paths = [];
    const executable = platform === 'win32' ? 'whisper.exe' : 'whisper';

    if (platform === 'darwin') { // macOS
      const arch = require('os').arch();
      if (arch === 'arm64') {
        paths.push(path.join('/opt/homebrew/bin', executable));
      } else {
        paths.push(path.join('/usr/local/bin', executable));
      }
      paths.push(path.join('/opt/local/bin', executable)); // MacPorts
      
    } else if (platform === 'linux') {
      paths.push(
        path.join('/usr/local/bin', executable),
        path.join('/usr/bin', executable)
      );
      
    } else if (platform === 'win32') {
      // Windows 시스템 Python 경로들
      const programFiles = process.env.PROGRAMFILES || 'C:\\Program Files';
      const programFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
      
      // Python.org 설치
      for (let version = 12; version >= 8; version--) {
        paths.push(
          path.join(programFiles, `Python3${version}`, 'Scripts', executable),
          path.join(programFilesX86, `Python3${version}`, 'Scripts', executable)
        );
      }
    }

    return paths;
  }

  /**
   * Conda 환경 경로들 생성
   * @param {string} homeDir - 홈 디렉토리
   * @param {string} platform - 플랫폼
   * @returns {Array<string>} Conda 경로 목록
   * @private
   */
  _getCondaPaths(homeDir, platform) {
    const paths = [];
    const binDir = platform === 'win32' ? 'Scripts' : 'bin';
    const executable = platform === 'win32' ? 'whisper.exe' : 'whisper';

    // Miniconda/Anaconda 기본 경로들
    const condaBasePaths = [];
    
    if (platform === 'win32') {
      const userProfile = process.env.USERPROFILE || homeDir;
      condaBasePaths.push(
        path.join(userProfile, 'miniconda3'),
        path.join(userProfile, 'anaconda3'),
        'C:\\ProgramData\\miniconda3',
        'C:\\ProgramData\\anaconda3'
      );
    } else {
      condaBasePaths.push(
        path.join(homeDir, 'miniconda3'),
        path.join(homeDir, 'anaconda3'),
        path.join(homeDir, 'miniforge3'),
        '/opt/miniconda3',
        '/opt/anaconda3'
      );
    }

    for (const basePath of condaBasePaths) {
      paths.push(path.join(basePath, binDir, executable));
    }

    return paths;
  }
}

module.exports = WhisperCliEngine;
