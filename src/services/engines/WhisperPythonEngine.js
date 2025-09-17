const BaseWhisperEngine = require('./BaseWhisperEngine');
const path = require('path');
const fs = require('fs');

/**
 * Python Whisper 엔진 구현
 * Python 모듈을 통한 Whisper 실행
 */
class WhisperPythonEngine extends BaseWhisperEngine {
  constructor() {
    super('python');
    this.supportedModels = [
      'tiny', 'tiny.en', 'base', 'base.en', 'small', 'small.en',
      'medium', 'medium.en', 'large-v1', 'large-v2', 'large-v3', 'large-v3-turbo', 'large'
    ];
  }

  /**
   * Python Whisper 감지 및 상태 확인
   * @returns {Promise<Object>} 감지 결과
   */
  async detect() {
    try {
      // Python이 설치되어 있는지 확인
      const pythonResult = await this._runCommand('python', ['--version']);
      if (!pythonResult.success) {
        // python3 시도
        const python3Result = await this._runCommand('python3', ['--version']);
        if (!python3Result.success) {
          return {
            available: false,
            engineType: 'python',
            error: 'Python이 설치되지 않았습니다',
            installationGuide: this.getInstallationGuide()
          };
        }
        this.path = 'python3';
      } else {
        this.path = 'python';
      }

      // Whisper 모듈이 설치되어 있는지 확인
      const whisperCheck = await this._runCommand(this.path, ['-m', 'whisper', '--help']);
      
      if (whisperCheck.success || whisperCheck.stderr.includes('usage') || whisperCheck.stdout.includes('usage')) {
        this.isAvailable = true;
        
        // 버전 정보 추출 시도
        try {
          const versionResult = await this._runCommand(this.path, ['-c', 'import whisper; print(whisper.__version__)']);
          this.version = versionResult.stdout.trim() || 'unknown';
        } catch (e) {
          this.version = 'unknown';
        }
        
        console.log(`✅ Python Whisper 발견: ${this.path} -m whisper (${this.version})`);
        
        return {
          available: true,
          engineType: 'python',
          path: this.path,
          version: this.version,
          description: 'Python Whisper - Python 모듈 기반',
          features: ['자동 모델 다운로드', 'API 스타일 접근', '커스터마이징 가능']
        };
      }
    } catch (error) {
      // Python 또는 Whisper 모듈이 없음
    }

    return {
      available: false,
      engineType: 'python',
      error: 'Python Whisper 모듈을 찾을 수 없습니다',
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
      throw new Error('Python Whisper가 설치되지 않았습니다.');
    }

    const outputDir = options.outputDir || path.dirname(audioPath);
    const formats = Array.isArray(options.format) ? options.format : [options.format || 'txt'];
    
    const args = [
      '-m', 'whisper',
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

    // 디바이스 설정
    if (options.device) {
      args.push('--device', options.device);
    }

    console.log(`🚀 Python Whisper 실행: ${this.path} ${args.join(' ')}`);

    return new Promise((resolve, reject) => {
      const { spawn } = require('child_process');
      
      this.currentProcess = spawn(this.path, args);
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
            engine: 'Python Whisper',
            model: options.model || 'base',
            text,
            segments,
            outputFiles,
            rawOutput: output
          });
        } else {
          reject(new Error(`Python Whisper 실행 실패 (코드 ${code}): ${errorOutput}`));
        }
      });

      this.currentProcess.on('error', (error) => {
        this.currentProcess = null;
        reject(new Error(`Python Whisper 실행 오류: ${error.message}`));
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
      engineType: 'python',
      title: 'Python Whisper 설치 가이드',
      description: 'Python 모듈을 통한 Whisper 실행',
      requirements: [
        'Python 3.8 이상',
        'pip 패키지 관리자',
        'ffmpeg (오디오 처리용)',
        'PyTorch (자동 설치됨)'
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
        '자동 모델 다운로드',
        'Python API 접근 가능',
        '커스터마이징 및 확장 가능',
        '다양한 디바이스 지원 (CPU, GPU)'
      ],
      verification: 'python -m whisper --help 명령어로 설치 확인',
      troubleshooting: {
        'module_not_found': 'pip install openai-whisper 재실행',
        'pytorch_error': 'PyTorch 별도 설치 필요할 수 있음',
        'ffmpeg_error': 'ffmpeg 별도 설치 필요',
        'gpu_error': 'CUDA 또는 MPS 지원 확인'
      }
    };
  }

  /**
   * 자동 설치 실행
   * @returns {Promise<Object>} 설치 결과
   */
  async install() {
    console.log('📦 Python Whisper 자동 설치 시작...');
    
    try {
      // pip를 통한 설치 시도
      const pipCommand = this.path === 'python3' ? 'pip3' : 'pip';
      const result = await this._runCommand(pipCommand, ['install', 'openai-whisper'], { timeout: 120000 });
      
      if (result.success) {
        // 설치 후 재감지
        const detectResult = await this.detect();
        
        if (detectResult.available) {
          return {
            success: true,
            message: 'Python Whisper가 성공적으로 설치되었습니다.',
            version: this.version
          };
        } else {
          throw new Error('설치 후 Python Whisper를 찾을 수 없습니다.');
        }
      } else {
        throw new Error(`pip 설치 실패: ${result.stderr}`);
      }
    } catch (error) {
      console.error('Python Whisper 자동 설치 실패:', error.message);
      
      return {
        success: false,
        error: error.message,
        suggestions: [
          'pip install openai-whisper 명령어로 수동 설치',
          'Python과 pip가 올바르게 설치되어 있는지 확인',
          'conda install -c conda-forge openai-whisper 시도',
          '가상환경 활성화 후 설치 시도'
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
        const progress = Math.min(parseInt(progressMatch[1]), 90);
        onProgress({
          progress: 30 + (progress * 0.6),
          stage: 'processing',
          message: 'Python Whisper로 음성 인식 중...'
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
}

module.exports = WhisperPythonEngine;
