const BaseWhisperEngine = require('./BaseWhisperEngine');
const path = require('path');
const fs = require('fs');

/**
 * Whisper.cpp 엔진 구현
 * C++ 기반의 빠른 Whisper 구현체
 */
class WhisperCppEngine extends BaseWhisperEngine {
  constructor() {
    super('cpp');
    this.modelPaths = this._getDefaultModelPaths();
    this.supportedModels = [
      'tiny', 'tiny.en', 'base', 'base.en', 'small', 'small.en',
      'medium', 'medium.en', 'large-v1', 'large-v2', 'large-v3', 'large-v3-turbo', 'large'
    ];
  }

  /**
   * whisper.cpp 감지 및 상태 확인
   * @returns {Promise<Object>} 감지 결과
   */
  async detect() {
    const candidatePaths = this._getWhisperCppPaths();

    for (const whisperPath of candidatePaths) {
      try {
        const result = await this._runCommand(whisperPath, ['--help']);
        
        if (result.success || result.stderr.includes('usage') || result.stdout.includes('usage')) {
          const helpText = result.stdout + result.stderr;
          
          // whisper.cpp의 특징적인 옵션들로 구분
          if (helpText.includes('-m FNAME') || helpText.includes('--model FNAME') || 
              helpText.includes('-f FNAME') || helpText.includes('whisper.cpp') ||
              helpText.includes('--language LANG') || helpText.includes('-t N, --threads N')) {
            
            this.path = whisperPath;
            this.isAvailable = true;
            
            // 버전 정보 추출 시도
            try {
              const versionResult = await this._runCommand(whisperPath, ['--version']);
              this.version = this._parseVersion(versionResult.stdout || versionResult.stderr) || 'unknown';
            } catch (e) {
              this.version = 'unknown';
            }
            
            console.log(`✅ whisper.cpp 발견: ${whisperPath} (${this.version})`);
            
            return {
              available: true,
              engineType: 'whisper.cpp',
              path: this.path,
              version: this.version,
              description: 'whisper.cpp - 고성능 C++ 구현체',
              features: ['빠른 처리 속도', '낮은 메모리 사용량', '로컬 모델 파일 필요']
            };
          } else {
            // Python Whisper로 판단됨
            console.log(`🔍 ${whisperPath} 명령어가 Python Whisper로 판단됨 (cpp 엔진에서 제외)`);
          }
        }
      } catch (error) {
        continue; // 다음 경로 시도
      }
    }

    return {
      available: false,
      engineType: 'whisper.cpp',
      error: 'whisper.cpp 실행 파일을 찾을 수 없습니다',
      installationGuide: this.getInstallationGuide()
    };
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
      throw new Error('whisper.cpp가 설치되지 않았습니다.');
    }

    // 모델 파일 확인 및 경로 가져오기
    const modelPath = await this._getModelPath(options.model || 'base');
    
    const outputDir = options.outputDir || path.dirname(audioPath);
    // 내보내기 옵션을 위해 항상 TXT와 SRT 모두 생성
    const formats = ['txt', 'srt'];
    // 사용자가 추가 형식을 요청한 경우 추가
    if (options.format && !formats.includes(options.format)) {
      formats.push(options.format);
    }
    
    const args = [
      '-m', modelPath,
      '-f', audioPath,
      '-l', options.language || 'ko',
      '-t', (options.threads || 4).toString(),
      '-pp', // 진행률 출력 활성화
      // 반복 방지 옵션들 (GitHub issue #2755, OpenAI PR #1903 기반 최적화)
      '-tp', '0.0', // temperature = 0.0 (deterministic, reduces hallucination)
      '-bs', '8', // beam_size = 8 (max available, critical for preventing hallucination loops)
      '-et', '2.40', // entropy threshold for decoder fail
      '-lpt', '-1.00', // log probability threshold for decoder fail
      '-nth', '0.60', // no speech threshold (proper silence detection)
      '-sns', // suppress non-speech tokens
      '--suppress-regex', '.*(.)\\1{10,}.*' // 10번 이상 반복되는 문자 패턴 억제
    ];

    // Word timestamps support (for better accuracy)
    if (options.wordTimestamps !== false) {
      args.push('-owts'); // output script for generating karaoke video (includes word timestamps)
    }

    // Voice Activity Detection (VAD) for hallucination suppression
    if (options.hallucinationSilenceThreshold && options.hallucinationSilenceThreshold > 0) {
      args.push('--vad'); // enable VAD
      args.push('-vsd', (options.hallucinationSilenceThreshold * 1000).toString()); // min silence duration in ms
      args.push('-vt', '0.5'); // VAD threshold
      args.push('-vp', '30'); // VAD speech padding
    }

    // 출력 형식 설정
    const outputFiles = [];
    for (const fmt of formats) {
      switch (fmt) {
        case 'txt':
          args.push('-otxt');
          outputFiles.push(`${audioPath}.txt`);
          break;
        case 'srt':
          args.push('-osrt');
          outputFiles.push(`${audioPath}.srt`);
          break;
        case 'vtt':
          args.push('-ovtt');
          outputFiles.push(`${audioPath}.vtt`);
          break;
        case 'json':
          args.push('-oj');
          outputFiles.push(`${audioPath}.json`);
          break;
      }
    }

    console.log(`🚀 whisper.cpp 실행: ${this.path} ${args.join(' ')}`);

    return new Promise((resolve, reject) => {
      const { spawn } = require('child_process');
      
      this.currentProcess = spawn(this.path, args);
      let output = '';
      let errorOutput = '';
      let lastProgressTime = Date.now();

      // 초기 진행률 표시
      if (onProgress) {
        onProgress({
          progress: 5,
          stage: 'starting',
          message: 'whisper.cpp 시작 중...'
        });
      }

      // 진행률이 없을 때를 위한 주기적 업데이트
      const progressInterval = setInterval(() => {
        if (Date.now() - lastProgressTime > 15000) { // 15초마다
          if (onProgress) {
            onProgress({
              progress: Math.min(85, 20 + Math.random() * 30),
              stage: 'processing',
              message: 'whisper.cpp 처리 중... (대용량 파일로 시간이 소요됩니다)'
            });
          }
          lastProgressTime = Date.now();
        }
      }, 15000);

      this.currentProcess.stdout.on('data', (data) => {
        const outputData = data.toString();
        console.log('🔍 whisper.cpp stdout:', outputData);
        output += outputData;
        
        // 진행률 파싱
        if (onProgress) {
          this._parseProgress(outputData, onProgress);
        }
      });

      this.currentProcess.stderr.on('data', (data) => {
        const errorData = data.toString();
        console.log('🔍 whisper.cpp stderr:', errorData);
        errorOutput += errorData;
        
        // stderr에도 진행률 정보가 있을 수 있음
        if (onProgress) {
          this._parseProgress(errorData, onProgress);
        }
      });

      this.currentProcess.on('close', (code) => {
        clearInterval(progressInterval); // interval 정리
        this.currentProcess = null;
        
        if (onProgress) {
          onProgress({
            progress: 100,
            stage: 'completed',
            message: '음성 인식 완료!'
          });
        }
        
        if (code === 0) {
          // 출력 파일 확인
          const actualOutputFiles = this._findOutputFiles(outputDir, path.basename(audioPath, path.extname(audioPath)), formats);
          
          let text = '';
          let segments = [];
          
          if (actualOutputFiles.length > 0) {
            try {
              const txtFile = actualOutputFiles.find(f => f.endsWith('.txt'));
              if (txtFile && fs.existsSync(txtFile)) {
                // UTF-8 BOM 제거 및 안전한 읽기
                const buffer = fs.readFileSync(txtFile);
                text = buffer.toString('utf8').replace(/^\uFEFF/, '').trim();
                console.log('🔍 TXT 파일 읽기 성공:', txtFile);
                console.log('🔍 TXT 내용 미리보기:', text.substring(0, 100));
              }
              
              const srtFile = actualOutputFiles.find(f => f.endsWith('.srt'));
              if (srtFile && fs.existsSync(srtFile)) {
                // UTF-8 BOM 제거 및 안전한 읽기
                const buffer = fs.readFileSync(srtFile);
                const srtContent = buffer.toString('utf8').replace(/^\uFEFF/, '');
                console.log('🔍 SRT 파일 읽기 성공:', srtFile);
                console.log('🔍 SRT 내용 미리보기:', srtContent.substring(0, 200));
                segments = this._parseSRTToSegments(srtContent);
                console.log('🔍 파싱된 segments 수:', segments.length);
                if (segments.length > 0) {
                  console.log('🔍 첫 번째 segment:', segments[0]);
                }
              }
            } catch (readError) {
              console.warn('출력 파일 읽기 실패:', readError.message);
            }
          }

          resolve({
            success: true,
            engine: 'whisper.cpp',
            model: options.model || 'base',
            text,
            segments,
            outputFiles: actualOutputFiles,
            rawOutput: output
          });
        } else {
          reject(new Error(`whisper.cpp 실행 실패 (코드 ${code}): ${errorOutput}`));
        }
      });

      this.currentProcess.on('error', (error) => {
        this.currentProcess = null;
        reject(new Error(`whisper.cpp 실행 오류: ${error.message}`));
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
      engineType: 'whisper.cpp',
      title: 'whisper.cpp 설치 가이드',
      description: 'C++ 기반의 고성능 Whisper 구현체',
      requirements: [
        'macOS의 경우 Homebrew 권장',
        'Linux의 경우 빌드 도구 필요 (gcc, cmake)',
        'Windows의 경우 Visual Studio 또는 MinGW'
      ],
      installation: {
        macos: [
          'brew install whisper-cpp',
          '또는 소스 컴파일:',
          'git clone https://github.com/ggerganov/whisper.cpp.git',
          'cd whisper.cpp',
          'make',
          './models/download-ggml-model.sh base' // 모델 다운로드
        ],
        linux: [
          'git clone https://github.com/ggerganov/whisper.cpp.git',
          'cd whisper.cpp',
          'make',
          './models/download-ggml-model.sh base'
        ],
        windows: [
          'git clone https://github.com/ggerganov/whisper.cpp.git',
          'cd whisper.cpp',
          'mkdir build && cd build',
          'cmake ..',
          'cmake --build . --config Release',
          '모델 파일을 models 폴더에 다운로드'
        ]
      },
      modelDownload: {
        description: '모델 파일이 별도로 필요합니다',
        commands: [
          './models/download-ggml-model.sh tiny',
          './models/download-ggml-model.sh base',
          './models/download-ggml-model.sh small'
        ],
        manualDownload: 'https://huggingface.co/ggerganov/whisper.cpp에서 수동 다운로드 가능'
      },
      verification: 'whisper-cli --help 명령어로 설치 확인'
    };
  }

  /**
   * 기본 모델 경로 목록 생성
   * @returns {Array<string>} 모델 경로 후보 목록
   * @private
   */
  _getDefaultModelPaths() {
    const homeDir = process.env.HOME || '';
    
    return [
      path.join(process.cwd(), 'models'),
      path.join(homeDir, '.cache', 'whisper'),
      path.join(homeDir, 'whisper.cpp', 'models'),
      ...this._getSystemModelPaths()
    ];
  }

  /**
   * 모델 파일 경로 가져오기
   * @param {string} modelName - 모델 이름
   * @returns {Promise<string>} 모델 파일 경로
   * @private
   */
  async _getModelPath(modelName) {
    const modelFileName = `ggml-${modelName}.bin`;
    
    for (const basePath of this.modelPaths) {
      const fullPath = path.join(basePath, modelFileName);
      if (this._fileExists(fullPath)) {
        console.log(`📁 모델 파일 발견: ${fullPath}`);
        return fullPath;
      }
    }

    // 모델을 찾지 못한 경우
    throw new Error(`모델 파일을 찾을 수 없습니다: ${modelFileName}\n\n다음 위치에 모델 파일을 배치하세요:\n${this.modelPaths.join('\n')}\n\n모델 다운로드 방법:\n./models/download-ggml-model.sh ${modelName}`);
  }

  /**
   * 진행률 파싱
   * @param {string} output - 출력 문자열
   * @param {Function} onProgress - 진행률 콜백
   * @private
   */
  _parseProgress(output, onProgress) {
    if (!onProgress) return;

    // whisper.cpp의 다양한 진행률 패턴들
    
    // 모델 로딩 단계
    if (output.includes('loading model') || output.includes('system_info')) {
      onProgress({
        progress: 15,
        stage: 'loading',
        message: '모델 로딩 중...'
      });
      return;
    }

    // VAD (Voice Activity Detection) 처리
    if (output.includes('VAD') || output.includes('voice activity')) {
      onProgress({
        progress: 25,
        stage: 'analyzing',
        message: '음성 구간 분석 중...'
      });
      return;
    }

    // whisper.cpp 진행률 패턴: "progress: XX%" 또는 단순히 "XX%"
    const progressMatch = output.match(/progress:\s*(\d+(?:\.\d+)?)\s*%|(\d+(?:\.\d+)?)\s*%/i);
    if (progressMatch) {
      const percent = parseFloat(progressMatch[1] || progressMatch[2]);
      onProgress({
        progress: Math.max(30, Math.min(95, percent)),
        stage: 'transcribing',
        message: `음성 인식 중... ${percent.toFixed(1)}%`
      });
      return;
    }

    // 세그먼트 처리 패턴
    const segmentMatch = output.match(/\[(\d{2}):(\d{2}):(\d{2})\.(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})\.(\d{3})\]|segment\s*(\d+)/i);
    if (segmentMatch) {
      const segmentNum = segmentMatch[8];
      if (segmentNum) {
        const progress = Math.min(90, 30 + (parseInt(segmentNum) * 2));
        onProgress({
          progress,
          stage: 'transcribing',
          message: `음성 인식 중... 세그먼트 ${segmentNum}`
        });
      } else {
        const currentTime = parseInt(segmentMatch[1]) * 3600 + parseInt(segmentMatch[2]) * 60 + parseInt(segmentMatch[3]);
        onProgress({
          progress: Math.min(90, 30 + (currentTime / 100) * 50),
          stage: 'transcribing',
          message: `음성 인식 중... (${segmentMatch[1]}:${segmentMatch[2]}:${segmentMatch[3]})`
        });
      }
      return;
    }

    // 처리 시작 신호
    if (output.includes('processing') || output.includes('whisper_full') || output.includes('main: processing')) {
      onProgress({
        progress: 30,
        stage: 'processing',
        message: 'whisper.cpp로 음성 인식 시작...'
      });
      return;
    }

    // 완료 신호
    if (output.includes('done') || output.includes('finished') || output.includes('completed') || output.includes('output file')) {
      onProgress({
        progress: 95,
        stage: 'finalizing',
        message: '결과 파일 생성 중...'
      });
      return;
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
      const patterns = [
        path.join(outputDir, `${baseName}.wav.${format}`), // whisper.cpp 기본 형식
        path.join(outputDir, `${baseName}.${format}`)
      ];
      
      for (const filePath of patterns) {
        if (this._fileExists(filePath)) {
          foundFiles.push(filePath);
          break;
        }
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
    // 인코딩 문제 방지를 위한 추가 처리
    const cleanContent = srtContent
      .replace(/^\uFEFF/, '') // UTF-8 BOM 제거
      .replace(/\r\n/g, '\n') // Windows 줄바꿈 통일
      .replace(/\r/g, '\n'); // Mac 줄바꿈 통일
    
    const blocks = cleanContent.trim().split('\n\n');
    console.log('🔍 SRT 블록 개수:', blocks.length);
    
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const lines = block.trim().split('\n');
      if (lines.length >= 3) {
        const timeMatch = lines[1].match(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/);
        if (timeMatch) {
          const segmentText = lines.slice(2).join(' ').trim();
          const segment = {
            start: this._timeToSeconds(timeMatch[1]),
            end: this._timeToSeconds(timeMatch[2]),
            text: segmentText
          };
          
          // 디버깅 로그 (첫 5개와 마지막 5개만)
          if (i < 5 || i >= blocks.length - 5) {
            console.log(`🔍 Segment ${i + 1}:`, {
              time: `${timeMatch[1]} --> ${timeMatch[2]}`,
              text: segmentText.substring(0, 50) + (segmentText.length > 50 ? '...' : '')
            });
          }
          
          segments.push(segment);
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
   * whisper.cpp 실행 파일 후보 경로들 생성
   * @returns {Array<string>} 경로 목록
   * @private
   */
  _getWhisperCppPaths() {
    const os = require('os');
    const homeDir = os.homedir();
    const paths = [];

    // 공통 패키지 매니저 경로들
    const packageManagerPaths = this._getPackageManagerPaths();
    paths.push(...packageManagerPaths);

    // 사용자 홈 디렉토리 하위 경로들
    const homeSubPaths = [
      'whisper.cpp/build/bin/whisper-cli',
      'whisper.cpp/build/bin/whisper',  // whisper.cpp는 때로 whisper라는 이름도 사용
      '.local/bin/whisper-cli',
      '.local/bin/whisper',
      'bin/whisper-cli',
      'bin/whisper'
    ];
    
    for (const subPath of homeSubPaths) {
      paths.push(path.join(homeDir, subPath));
    }

    // PATH에서 찾기 (whisper-cli가 우선, 없으면 whisper도 확인)
    paths.push('whisper-cli');
    paths.push('whisper');

    return paths;
  }

  /**
   * 패키지 매니저별 설치 경로들 반환
   * @returns {Array<string>} 패키지 매니저 경로 목록
   * @private
   */
  _getPackageManagerPaths() {
    const os = require('os');
    const platform = os.platform();
    const arch = os.arch();
    const paths = [];

    if (platform === 'darwin') { // macOS
      // Homebrew paths (Apple Silicon vs Intel)
      if (arch === 'arm64') {
        paths.push('/opt/homebrew/bin/whisper-cli');
      } else {
        paths.push('/usr/local/bin/whisper-cli');
      }
      
      // MacPorts
      paths.push('/opt/local/bin/whisper-cli');
      
    } else if (platform === 'linux') {
      // 리눅스 표준 경로들
      paths.push(
        '/usr/local/bin/whisper-cli',
        '/usr/bin/whisper-cli',
        '/opt/whisper.cpp/bin/whisper-cli'
      );
      
      // Snap
      paths.push('/snap/bin/whisper-cli');
      
      // Flatpak
      paths.push('/var/lib/flatpak/exports/bin/whisper-cli');
      
    } else if (platform === 'win32') {
      // Windows 경로들
      const programFiles = process.env.PROGRAMFILES || 'C:\\Program Files';
      const programFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
      
      paths.push(
        path.join(programFiles, 'whisper.cpp', 'bin', 'whisper-cli.exe'),
        path.join(programFilesX86, 'whisper.cpp', 'bin', 'whisper-cli.exe')
      );
    }

    return paths;
  }

  /**
   * 시스템별 모델 경로들 반환
   * @returns {Array<string>} 시스템 모델 경로 목록
   * @private
   */
  _getSystemModelPaths() {
    const os = require('os');
    const platform = os.platform();
    const arch = os.arch();
    const paths = [];

    if (platform === 'darwin') { // macOS
      if (arch === 'arm64') {
        paths.push('/opt/homebrew/share/whisper');
      } else {
        paths.push('/usr/local/share/whisper');
      }
      paths.push('/opt/local/share/whisper'); // MacPorts
      
    } else if (platform === 'linux') {
      paths.push(
        '/usr/local/share/whisper',
        '/usr/share/whisper',
        '/opt/whisper/models'
      );
      
    } else if (platform === 'win32') {
      const programData = process.env.PROGRAMDATA || 'C:\\ProgramData';
      paths.push(path.join(programData, 'whisper', 'models'));
    }

    return paths;
  }

  /**
   * 현재 실행 중인 프로세스 취소
   */
  cancelCurrentProcess() {
    if (this.currentProcess) {
      console.log('🛑 whisper.cpp 프로세스 취소 중...');
      this.currentProcess.kill('SIGTERM');
      this.currentProcess = null;
    }
  }
}

module.exports = WhisperCppEngine;
