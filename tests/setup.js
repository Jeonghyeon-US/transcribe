// Jest 테스트 설정
global.console = {
  ...console,
  // 콘솔 로그 제한
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

// Electron API 모킹
global.window = global.window || {};
global.window.electronAPI = {
  app: {
    getVersion: jest.fn().mockResolvedValue('0.1.0'),
  },
  window: {
    minimize: jest.fn(),
    maximize: jest.fn(),
    close: jest.fn(),
  },
  dependencies: {
    check: jest.fn().mockResolvedValue({
      success: true,
      message: 'All dependencies are available',
    }),
  },
  file: {
    selectVideo: jest.fn(),
    processVideo: jest.fn(),
  },
  on: jest.fn(),
  removeListener: jest.fn(),
};
