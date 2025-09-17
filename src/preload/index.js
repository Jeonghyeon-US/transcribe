const { contextBridge, ipcRenderer } = require('electron');

/**
 * 렌더러 프로세스에서 사용할 안전한 API 노출
 */
contextBridge.exposeInMainWorld('electronAPI', {
  // 앱 정보
  app: {
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
  },

  // 윈도우 제어
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
  },

  // 의존성 체크
  dependencies: {
    check: () => ipcRenderer.invoke('dependencies:check'),
    checkAll: () => ipcRenderer.invoke('dependencies:check-all'),
    install: (dependency) => ipcRenderer.invoke('dependencies:install', dependency),
  },

  // 비디오 파일 처리
  video: {
    selectFile: () => ipcRenderer.invoke('video:select-file'),
    selectOutputDirectory: () => ipcRenderer.invoke('video:select-output-directory'),
    getInfo: (videoPath) => ipcRenderer.invoke('video:get-info', videoPath),
    getSupportedFormats: () => ipcRenderer.invoke('video:get-supported-formats'),
    getFileStats: (filePath) => ipcRenderer.invoke('video:get-file-stats', filePath),
  },

  // FFmpeg 서비스
  ffmpeg: {
    extractAudio: (videoPath, options) => 
      ipcRenderer.invoke('ffmpeg:extract-audio', { videoPath, options }),
    cancelExtraction: () => ipcRenderer.invoke('ffmpeg:cancel-extraction'),
  },

  // 음성 인식 (Whisper)
  whisper: {
    validateInstallation: () => ipcRenderer.invoke('whisper:validate-installation'),
    getAvailableModels: () => ipcRenderer.invoke('whisper:get-available-models'),
    getSupportedLanguages: () => ipcRenderer.invoke('whisper:get-supported-languages'),
    getSupportedFormats: () => ipcRenderer.invoke('whisper:get-supported-formats'),
    transcribeAudio: (audioPath, options) => 
      ipcRenderer.invoke('whisper:transcribe-audio', { audioPath, options }),
    cancelTranscription: () => ipcRenderer.invoke('whisper:cancel-transcription'),
    selectOutputFile: (defaultName, format) => 
      ipcRenderer.invoke('whisper:select-output-file', { defaultName, format }),
    saveTranscription: (text, filePath, format, segments, settings) =>
      ipcRenderer.invoke('whisper:save-transcription', { text, filePath, format, segments, settings }),
    // 새로운 경로 설정 API들
    setCustomPath: (customPath) => ipcRenderer.invoke('whisper:set-custom-path', { customPath }),
    getInfo: () => ipcRenderer.invoke('whisper:get-info'),
    retryAutoDetection: () => ipcRenderer.invoke('whisper:retry-auto-detection'),
    getDetectedPaths: () => ipcRenderer.invoke('whisper:get-detected-paths'),
    // 엔진 선택 및 관리 API들
    getAvailableEngines: () => ipcRenderer.invoke('whisper:get-available-engines'),
    setSelectedEngine: (engineType) => ipcRenderer.invoke('whisper:set-selected-engine', { engineType }),
    installEngine: (engineType) => ipcRenderer.invoke('whisper:install-engine', { engineType }),
    getInstallationGuide: (engineType) => ipcRenderer.invoke('whisper:get-installation-guide', { engineType }),
  },

  // 이벤트 리스너
  on: (channel, callback) => {
    const validChannels = [
      'audio:extraction-progress',
      'ffmpeg:extraction-progress',
      'whisper:transcription-progress',
      'processing:complete',
      'processing:error',
      'dependencies:status'
    ];
    
    if (validChannels.includes(channel)) {
      ipcRenderer.on(channel, callback);
    }
  },

  // 이벤트 리스너 제거
  removeListener: (channel, callback) => {
    ipcRenderer.removeListener(channel, callback);
  }
});

// 보안을 위한 Node.js API 접근 차단
window.eval = global.eval = () => {
  throw new Error('eval() is disabled for security reasons.');
};
