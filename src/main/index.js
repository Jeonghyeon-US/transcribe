const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const DependencyChecker = require('./dependency-checker');
const FFmpegService = require('../services/ffmpeg-service');
const WhisperService = require('../services/whisper-service');
const isDev = !app.isPackaged;

// Keep a global reference of the window object
let mainWindow;

// 서비스 인스턴스들
const dependencyChecker = new DependencyChecker();
const ffmpegService = new FFmpegService();
const whisperService = new WhisperService();

/**
 * 메인 윈도우 생성
 */
function createMainWindow() {
  // 브라우저 창 생성
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false, // 보안상 false
      contextIsolation: true, // 보안 강화
      enableRemoteModule: false,
      preload: path.join(__dirname, '../preload/index.js'),
    },
    show: false, // 로딩 후 표시
    icon: path.join(__dirname, '../../assets/icon.png'), // 아이콘 설정 (추후 추가)
  });

  // 개발 모드에서는 Vite 서버 주소 로드
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    // 개발자 도구 열기
    mainWindow.webContents.openDevTools();
    
    // renderer process의 console 로그를 main process 터미널에 출력
    mainWindow.webContents.on('console-message', (event, level, message) => {
      console.log(`[RENDERER ${level}] ${message}`);
    });
  } else {
    // 프로덕션에서는 빌드된 파일 로드
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  // 윈도우가 준비되면 표시
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // 윈도우가 닫히면 참조 제거
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 외부 링크는 기본 브라우저에서 열기
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    require('electron').shell.openExternal(url);
    return { action: 'deny' };
  });
}

/**
 * IPC 핸들러 설정
 */
function setupIpcHandlers() {
  // 앱 정보 가져오기
  ipcMain.handle('app:getVersion', () => {
    return app.getVersion();
  });

  // 윈도우 제어
  ipcMain.handle('window:minimize', () => {
    if (mainWindow) {
      mainWindow.minimize();
    }
  });

  ipcMain.handle('window:maximize', () => {
    if (mainWindow) {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
    }
  });

  ipcMain.handle('window:close', () => {
    if (mainWindow) {
      mainWindow.close();
    }
  });

  // 의존성 체크
  ipcMain.handle('dependencies:check', async () => {
    try {
      const result = await dependencyChecker.checkAllDependencies();
      return result;
    } catch (error) {
      console.error('의존성 체크 실패:', error);
      return {
        success: false,
        error: error.message,
        checks: {},
        recommendations: []
      };
    }
  });

  // 전체 의존성 체크 (FFmpeg + Whisper)
  ipcMain.handle('dependencies:check-all', async () => {
    try {
      await dependencyChecker.checkFFmpeg();
      const whisperResult = await dependencyChecker.checkWhisper();
      
      // WhisperService에 감지된 경로 설정
      if (whisperResult.success && dependencyChecker.checks.whisper.status === 'available') {
        whisperService.setWhisperPath(dependencyChecker.checks.whisper.path);
      }
      
      return {
        success: true,
        checks: dependencyChecker.checks,
        ffmpeg: dependencyChecker.checks.ffmpeg.status === 'available',
        whisper: dependencyChecker.checks.whisper.status === 'available'
      };
    } catch (error) {
      console.error('전체 의존성 체크 실패:', error);
      return {
        success: false,
        ffmpeg: false,
        whisper: false,
        error: error.message
      };
    }
  });

  // ======================================
  // FFmpeg 관련 IPC 핸들러들
  // ======================================

  /**
   * 비디오 파일 선택 다이얼로그
   */
  ipcMain.handle('video:select-file', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: '비디오 파일 선택',
        filters: [
          {
            name: '비디오 파일',
            extensions: ffmpegService.getSupportedFormats()
          },
          {
            name: '모든 파일',
            extensions: ['*']
          }
        ],
        properties: ['openFile']
      });

      if (result.canceled) {
        return { success: false, canceled: true };
      }

      return {
        success: true,
        filePath: result.filePaths[0]
      };
    } catch (error) {
      console.error('파일 선택 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 출력 디렉토리 선택 다이얼로그
   */
  ipcMain.handle('video:select-output-directory', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: '출력 디렉토리 선택',
        properties: ['openDirectory']
      });

      if (result.canceled) {
        return { success: false, canceled: true };
      }

      return {
        success: true,
        directoryPath: result.filePaths[0]
      };
    } catch (error) {
      console.error('디렉토리 선택 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 비디오 파일 정보 조회
   */
  ipcMain.handle('video:get-info', async (event, videoPath) => {
    try {
      const info = await ffmpegService.getVideoInfo(videoPath);
      return {
        success: true,
        info
      };
    } catch (error) {
      console.error('비디오 정보 조회 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * FFmpeg 오디오 추출
   */
  ipcMain.handle('ffmpeg:extract-audio', async (event, { videoPath, options = {} }) => {
    try {
      // 임시 출력 파일 경로 생성
      const inputName = path.basename(videoPath, path.extname(videoPath));
      const outputPath = path.join(
        path.dirname(videoPath), 
        `${inputName}_extracted_audio.wav`
      );

      console.log('FFmpeg 오디오 추출 시작:', { videoPath, outputPath });

      const result = await ffmpegService.extractAudio(
        videoPath, 
        outputPath,
        options,
        (progress) => {
          console.log('FFmpeg 진행률:', progress);
          event.sender.send('ffmpeg:extraction-progress', progress);
        }
      );

      console.log('FFmpeg 오디오 추출 완료:', result);
      return result;
    } catch (error) {
      console.error('FFmpeg 오디오 추출 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * FFmpeg 추출 취소
   */
  ipcMain.handle('ffmpeg:cancel-extraction', async () => {
    try {
      await ffmpegService.cancelExtraction();
      return { success: true };
    } catch (error) {
      console.error('FFmpeg 추출 취소 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 오디오 추출 시작 (기존 호환성 유지)
   */
  ipcMain.handle('audio:extract', async (event, { videoPath, outputPath, options = {} }) => {
    try {
      // 진행률 콜백 설정
      const progressCallback = (progress) => {
        event.sender.send('audio:extraction-progress', progress);
      };

      const result = await ffmpegService.extractAudio(
        videoPath,
        outputPath,
        options,
        progressCallback
      );

      return {
        success: true,
        result
      };
    } catch (error) {
      console.error('오디오 추출 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 오디오 추출 취소
   */
  ipcMain.handle('audio:cancel-extraction', async () => {
    try {
      ffmpegService.cancelExtraction();
      return { success: true };
    } catch (error) {
      console.error('추출 취소 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 지원되는 비디오 형식 목록 조회
   */
  ipcMain.handle('video:get-supported-formats', async () => {
    try {
      return {
        success: true,
        formats: ffmpegService.getSupportedFormats()
      };
    } catch (error) {
      console.error('지원 형식 조회 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 파일 정보 조회
   */
  ipcMain.handle('video:get-file-stats', async (event, filePath) => {
    try {
      const fs = require('fs').promises;
      const stats = await fs.stat(filePath);
      return {
        success: true,
        stats: {
          size: stats.size,
          isFile: stats.isFile(),
          isDirectory: stats.isDirectory(),
          mtime: stats.mtime.toISOString(),
          ctime: stats.ctime.toISOString()
        }
      };
    } catch (error) {
      console.error('파일 정보 조회 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  // ======================================
  // Whisper 관련 IPC 핸들러들
  // ======================================

  /**
   * Whisper 설치 상태 검증
   */
  ipcMain.handle('whisper:validate-installation', async () => {
    try {
      const result = await whisperService.validateInstallation();
      return {
        success: true,
        ...result
      };
    } catch (error) {
      console.error('Whisper 설치 검증 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 사용 가능한 Whisper 모델 조회
   */
  ipcMain.handle('whisper:get-available-models', async () => {
    try {
      const models = await whisperService.getAvailableModels();
      return {
        success: true,
        models
      };
    } catch (error) {
      console.error('모델 조회 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 지원되는 언어 목록 조회
   */
  ipcMain.handle('whisper:get-supported-languages', async () => {
    try {
      return {
        success: true,
        languages: whisperService.getSupportedLanguages()
      };
    } catch (error) {
      console.error('언어 조회 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 지원되는 출력 형식 목록 조회
   */
  ipcMain.handle('whisper:get-supported-formats', async () => {
    try {
      return {
        success: true,
        formats: whisperService.getSupportedFormats()
      };
    } catch (error) {
      console.error('출력 형식 조회 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 음성 인식 시작
   */
  ipcMain.handle('whisper:transcribe-audio', async (event, { audioPath, options = {} }) => {
    try {
      // 진행률 콜백 설정
      const progressCallback = (progress) => {
        event.sender.send('whisper:transcription-progress', progress);
      };

      console.log('Whisper 음성 인식 시작:', { audioPath, options });

      const result = await whisperService.transcribeAudio(
        audioPath,
        options,
        progressCallback
      );

      console.log('Whisper 음성 인식 완료:', result);
      return {
        success: true,
        result
      };
    } catch (error) {
      console.error('음성 인식 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 음성 인식 취소
   */
  ipcMain.handle('whisper:cancel-transcription', async () => {
    try {
      whisperService.cancelTranscription();
      return { success: true };
    } catch (error) {
      console.error('인식 취소 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 출력 파일 저장 위치 선택
   */
  ipcMain.handle('whisper:select-output-file', async (event, { defaultName = 'transcription', format = 'srt' }) => {
    try {
      const result = await dialog.showSaveDialog(mainWindow, {
        title: '결과 파일 저장',
        defaultPath: `${defaultName}.${format}`,
        filters: [
          {
            name: '자막 파일',
            extensions: ['srt']
          },
          {
            name: '텍스트 파일',
            extensions: ['txt']
          },
          {
            name: 'VTT 파일',
            extensions: ['vtt']
          },
          {
            name: 'JSON 파일',
            extensions: ['json']
          },
          {
            name: '모든 파일',
            extensions: ['*']
          }
        ]
      });

      if (result.canceled) {
        return { success: false, canceled: true };
      }

      return {
        success: true,
        filePath: result.filePath
      };
    } catch (error) {
      console.error('파일 저장 위치 선택 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * 변환 결과 저장
   */
  // 자동변환 결과 저장 (IPC)
  ipcMain.handle('whisper:save-transcription', async (event, { text, filePath, format, segments = [], settings = {} }) => {
    try {
      const fs = require('fs').promises;
      const path = require('path');
      const { prepareFileContent, logEncodingInfo } = require('../utils/encoding-utils');
      let content;

      console.log('=== 파일 저장 시작 ===');
      console.log('받은 텍스트 길이:', text?.length || 0);
      console.log('받은 텍스트 타입:', typeof text);
      console.log('받은 텍스트 미리보기 (첫 100자):', text?.substring(0, 100) || '없음');
      console.log('파일 경로:', filePath);
      console.log('형식:', format);
      console.log('segments 개수:', segments?.length || 0);
      console.log('settings:', settings);
      console.log('segments 첫 3개:', segments?.slice(0, 3) || []);
      
      // 입력 텍스트의 인코딩 상태 확인
      if (text) {
        const textBuffer = Buffer.from(text, 'utf8');
        console.log('🔍 입력 텍스트 인코딩 정보:');
        console.log('  - 원본 길이:', text.length);
        console.log('  - UTF-8 버퍼 크기:', textBuffer.length);
        console.log('  - 역변환 테스트:', textBuffer.toString('utf8') === text);
        console.log('  - 첫 10바이트 hex:', textBuffer.subarray(0, 10).toString('hex'));
      }

      switch (format.toLowerCase()) {
        case 'txt':
          content = text;
          break;
        
        case 'srt':
          if (segments && segments.length > 0) {
            // segments가 있으면 그대로 사용
            content = segments.map((segment, index) => {
              const start = formatTime(segment.start);
              const end = formatTime(segment.end);
              return `${index + 1}\n${start} --> ${end}\n${segment.text}\n`;
            }).join('\n');
          } else {
            // segments가 없으면 전체 텍스트를 하나의 segment로 처리
            console.log('⚠️ segments가 없어서 전체 텍스트로 SRT 생성');
            content = `1\n00:00:00,000 --> 00:00:10,000\n${text}\n`;
          }
          break;
        
        case 'json':
          content = JSON.stringify({
            text,
            segments,
            language: segments[0]?.language || 'unknown',
            duration: segments[segments.length - 1]?.end || 0
          }, null, 2);
          break;
        
        default:
          throw new Error(`지원하지 않는 형식: ${format}`);
      }

      console.log('🔍 생성된 content 인코딩 정보:');
      console.log('  - content 길이:', content?.length || 0);
      console.log('  - content 타입:', typeof content);
      console.log('  - content 미리보기 (첫 100자):', content?.substring(0, 100) || '없음');
      
      if (content) {
        const contentBuffer = Buffer.from(content, 'utf8');
        console.log('  - UTF-8 버퍼 크기:', contentBuffer.length);
        console.log('  - 역변환 테스트:', contentBuffer.toString('utf8') === content);
        console.log('  - 첫 20바이트 hex:', contentBuffer.subarray(0, 20).toString('hex'));
      }
      
      // 인코딩 옵션 준비
      const encodingOptions = {
        macRomanCompatible: settings.macRomanCompatible || false,
        forceBom: settings.forceBom || false
      };
      
      // 사용자 설정에 따른 인코딩 선택
      const targetEncoding = settings.encoding || (encodingOptions.macRomanCompatible ? 'utf8-force-bom' : 'utf8-bom');
      
      console.log('🎯 인코딩 설정:');
      console.log('  - 대상 인코딩:', targetEncoding);
      console.log('  - macRoman 호환:', encodingOptions.macRomanCompatible);
      console.log('  - BOM 강제:', encodingOptions.forceBom);
      
      // 플랫폼별 최적화된 인코딩으로 파일 준비
      const fileBuffer = prepareFileContent(content, format, targetEncoding, encodingOptions);
      
      // 디버깅 정보 로깅
      logEncodingInfo(fileBuffer, path.basename(filePath));
      
      console.log('🔍 파일 저장 직전 버퍼 정보:');
      console.log('  - 버퍼 크기:', fileBuffer.length);
      console.log('  - 첫 20바이트 hex:', fileBuffer.subarray(0, 20).toString('hex'));
      console.log('  - BOM 확인:', fileBuffer.subarray(0, 3).toString('hex') === 'efbbbf');
      
      // 버퍼로 파일 저장 (인코딩과 개행 처리 완료된 상태)
      await fs.writeFile(filePath, fileBuffer);
      
      // 저장 후 파일 읽기 테스트
      console.log('🔍 저장 후 파일 검증:');
      const savedBuffer = await fs.readFile(filePath);
      console.log('  - 저장된 파일 크기:', savedBuffer.length);
      console.log('  - 첫 20바이트 hex:', savedBuffer.subarray(0, 20).toString('hex'));
      console.log('  - BOM 확인:', savedBuffer.subarray(0, 3).toString('hex') === 'efbbbf');
      const savedText = savedBuffer.toString('utf8');
      console.log('  - 저장된 내용 미리보기:', savedText.substring(0, 100));
      
      console.log('파일 저장 완료');
      console.log('=== 파일 저장 종료 ===');
      
      return { success: true };
    } catch (error) {
      console.error('변환 결과 저장 오류:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  // Whisper 경로 설정 관련 핸들러들
  ipcMain.handle('whisper:set-custom-path', async (event, { customPath }) => {
    try {
      const result = await dependencyChecker.setCustomWhisperPath(customPath);
      
      // WhisperService에도 경로 설정
      if (result.success) {
        whisperService.setWhisperPath(customPath);
      }
      
      return result;
    } catch (error) {
      return {
        success: false,
        message: error.message
      };
    }
  });

  ipcMain.handle('whisper:get-info', async () => {
    try {
      return {
        success: true,
        ...whisperService.getWhisperInfo()
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  });

  ipcMain.handle('whisper:retry-auto-detection', async () => {
    try {
      const result = await dependencyChecker.checkWhisper();
      
      // WhisperService에 감지된 경로 설정
      if (result.success && dependencyChecker.checks.whisper.status === 'available') {
        whisperService.setWhisperPath(dependencyChecker.checks.whisper.path);
      }
      
      return {
        success: result.success && dependencyChecker.checks.whisper.status === 'available',
        message: result.success ? '자동 감지 완료' : '자동 감지 실패',
        path: dependencyChecker.checks.whisper.path,
        version: dependencyChecker.checks.whisper.version,
        type: dependencyChecker.checks.whisper.type
      };
    } catch (error) {
      return {
        success: false,
        message: error.message
      };
    }
  });

  ipcMain.handle('whisper:get-detected-paths', async () => {
    try {
      const detectedPaths = await dependencyChecker.getDetectedWhisperPaths();
      return {
        success: true,
        detectedPaths
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
        detectedPaths: []
      };
    }
  });

  // 엔진 관련 IPC 핸들러들
  ipcMain.handle('whisper:get-available-engines', async () => {
    try {
      const availableEngines = await whisperService.getAvailableEngines();
      return {
        success: true,
        engines: availableEngines
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
        engines: []
      };
    }
  });

  ipcMain.handle('whisper:set-selected-engine', async (event, { engineType }) => {
    try {
      await whisperService.setSelectedEngine(engineType);
      return {
        success: true,
        message: `엔진이 ${engineType}으로 설정되었습니다.`
      };
    } catch (error) {
      return {
        success: false,
        message: error.message
      };
    }
  });

  ipcMain.handle('whisper:install-engine', async (event, { engineType }) => {
    try {
      const result = await whisperService.installEngine(engineType);
      return result;
    } catch (error) {
      return {
        success: false,
        message: error.message
      };
    }
  });

  ipcMain.handle('whisper:get-installation-guide', async (event, { engineType }) => {
    try {
      const guide = await whisperService.getInstallationGuide(engineType);
      return {
        success: true,
        guide
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
        guide: null
      };
    }
  });

  // 시간 형식 변환 함수 (SRT용)
  function formatTime(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
  }
}

// 앱이 준비되면 윈도우 생성
app.whenReady().then(() => {
  createMainWindow();
  setupIpcHandlers();

  // macOS에서 독 아이콘 클릭 시 윈도우 재생성
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

// 모든 윈도우가 닫히면 앱 종료 (macOS 제외)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 보안 설정
app.on('web-contents-created', (event, contents) => {
  // 새 윈도우 생성 방지
  contents.on('new-window', (navigationEvent) => {
    navigationEvent.preventDefault();
  });

  // 탐색 제한
  contents.on('will-navigate', (navigationEvent, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
    
    if (parsedUrl.origin !== 'http://localhost:5173' && parsedUrl.origin !== 'file://') {
      navigationEvent.preventDefault();
    }
  });
});

// 개발 모드에서 핫 리로드
if (isDev) {
  try {
    require('electron-reload')(__dirname, {
      electron: path.join(__dirname, '../../node_modules/.bin/electron'),
      hardResetMethod: 'exit'
    });
  } catch (e) {
    console.log('electron-reload not found');
  }
}
