import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * 설정 패널 컴포넌트
 * 음성 인식 언어, 출력 형식, 품질 등의 설정을 관리
 */
function SettingsPanel({ settings, _dependencyStatus, modelError: propModelError, onSettingsChange, _onClose }) {
  const { t } = useTranslation();
  const [languages, setLanguages] = useState({});
  const [outputFormats, setOutputFormats] = useState([]);
  const [supportedVideoFormats] = useState([]);
  const [whisperModels, setWhisperModels] = useState([]);
  const [availableEngines, setAvailableEngines] = useState([]);
  const [selectedEngine, setSelectedEngine] = useState('');
  const [engineStates] = useState({});
  const [installationGuides, setInstallationGuides] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [modelError] = useState(null);
  const [showModelDownloadGuide, setShowModelDownloadGuide] = useState(false);
  
  // prop으로 받은 modelError가 있으면 사용, 없으면 로컬 상태 사용
  const displayModelError = propModelError || modelError;

  // 기본 설정값
  const defaultSettings = {
    language: 'ko',
    model: 'base',
    outputFormat: 'srt',
    audioQuality: 'medium',
    audioSampleRate: 16000,
    audioChannels: 1,
    whisperTemperature: 0,
    whisperBeamSize: 5,
    outputDirectory: '',
    enableSpeedAdjustment: false,  // 속도 조절 활성화 여부
    speedAdjustmentFactor: 0.5,    // 속도 배율 (0.5 = 0.5배속)
    macRomanCompatible: false,     // MacRoman 호환성 (BOM 강제 추가)
    forceBom: false,               // BOM 강제 추가
    encoding: 'utf8-bom',          // 기본 인코딩
    ...settings
  };

  const [currentSettings, setCurrentSettings] = useState(defaultSettings);

  // 초기 데이터 로드
  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setIsLoading(true);
    try {
      // 병렬로 모든 데이터 로드
      const [
        , // validation - 사용하지 않음
        modelsResult,
        languagesResult,
        formatsResult,
        engineInfo,
        availableEnginesResult
      ] = await Promise.all([
        window.electronAPI.whisper.validateInstallation(),
        window.electronAPI.whisper.getAvailableModels(),
        window.electronAPI.whisper.getSupportedLanguages(),
        window.electronAPI.whisper.getSupportedFormats(),
        window.electronAPI.whisper.getInfo(),
        window.electronAPI.whisper.getAvailableEngines()
      ]);

      console.log('🔍 엔진 데이터 디버깅:', {
        availableEnginesResult,
        engineInfo,
        engines: availableEnginesResult?.engines,
        success: availableEnginesResult?.success
      });

      if (languagesResult.success) {
        setLanguages(languagesResult.languages);
      }

      if (formatsResult.success) {
        setOutputFormats(formatsResult.formats);
      }

      if (modelsResult.success) {
        setWhisperModels(modelsResult.models);
      } else {
        // Whisper가 설치되지 않은 경우 기본 모델 목록
        setWhisperModels(['tiny', 'base', 'small', 'medium', 'large-v3']);
      }

      // 엔진 정보 설정
      if (availableEnginesResult && availableEnginesResult.success) {
        console.log('🚀 엔진 설정:', availableEnginesResult.engines);
        setAvailableEngines(availableEnginesResult.engines || []);
        setSelectedEngine(availableEnginesResult.selectedEngine || '');
        
        // 모든 엔진의 설치 가이드 로드
        const engines = ['whisper.cpp', 'openai-whisper', 'python-whisper', 'mlx'];
        const guidePromises = engines.map(async (engineType) => {
          try {
            const guideResult = await window.electronAPI.whisper.getInstallationGuide(engineType);
            return { [engineType]: guideResult.success ? guideResult.guide : null };
          } catch {
            return { [engineType]: null };
          }
        });
        
        const guidesArray = await Promise.all(guidePromises);
        const guidesMap = guidesArray.reduce((acc, guide) => ({ ...acc, ...guide }), {});
        setInstallationGuides(guidesMap);
      }

    } catch (error) {
      console.error('설정 데이터 로드 오류:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSettingChange = (key, value) => {
    const newSettings = {
      ...currentSettings,
      [key]: value
    };
    setCurrentSettings(newSettings);
    onSettingsChange?.(newSettings);
  };

  const handleOutputDirectorySelect = async () => {
    try {
      const result = await window.electronAPI.video.selectOutputDirectory();
      if (result.success && !result.canceled) {
        handleSettingChange('outputDirectory', result.directoryPath);
      }
    } catch (error) {
      console.error('출력 디렉토리 선택 오류:', error);
      alert(t('settings.outputDirectoryError'));
    }
  };

  const resetToDefaults = () => {
    setCurrentSettings(defaultSettings);
    onSettingsChange?.(defaultSettings);
  };

  // 엔진 선택 핸들러
  const handleEngineSelect = async (event) => {
    const engineType = event.target.value;
    
    // 빈 값 선택 시 처리
    if (!engineType) {
      setSelectedEngine('');
      return;
    }
    
    // 선택된 엔진 정보 찾기
    const selectedEngineInfo = availableEngines.find(e => e.type === engineType);
    
    // 미설치 엔진 선택 시 다운로드 확인
    if (selectedEngineInfo && !selectedEngineInfo.isInstalled) {
      const confirmInstall = window.confirm(
        t('settings.engineNotInstalledConfirm', { engineName: selectedEngineInfo.name })
      );
      
      if (confirmInstall) {
        // 설치 진행
        await handleEngineInstall(engineType);
        return;
      } else {
        // 설치 거부 시 선택 취소
        event.target.value = selectedEngine; // 이전 선택값으로 되돌림
        return;
      }
    }
    
    try {
      const result = await window.electronAPI.whisper.setSelectedEngine(engineType);
      if (result.success) {
        setSelectedEngine(engineType);
        // 선택된 엔진의 모델 목록으로 업데이트
        const modelsResult = await window.electronAPI.whisper.getAvailableModels();
        if (modelsResult.success) {
          setWhisperModels(modelsResult.models);
        }
      }
    } catch (error) {
      console.error('엔진 선택 오류:', error);
      alert(t('settings.engineSelectError'));
    }
  };

  // 엔진 설치 핸들러
  const handleEngineInstall = async (engineType) => {
    try {
      const result = await window.electronAPI.whisper.installEngine(engineType);
      if (result.success) {
        alert(t('settings.engineInstallSuccess', { engineType }));
        // 설치 후 엔진 정보 다시 로드
        await loadInitialData();
      } else {
        alert(t('settings.engineInstallFailed', { engineType, error: result.error || t('settings.unknownError') }));
      }
    } catch (error) {
      console.error('엔진 설치 오류:', error);
      alert(t('settings.engineInstallError'));
    }
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-lg">
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-4 bg-gray-200 rounded w-full"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      {/* 헤더 */}
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-lg font-semibold text-gray-900">{t('settings.title')}</h3>
        <button
          onClick={resetToDefaults}
          className="text-sm text-blue-600 hover:text-blue-800 font-medium"
        >
          {t('settings.resetToDefaults')}
        </button>
      </div>

      <div className="space-y-6">
        {/* Whisper 엔진 선택 */}
        <div className="border-b border-gray-200 pb-6">
          <h4 className="text-md font-medium text-gray-900 mb-4">{t('settings.whisperEngine')}</h4>
          
          <div className="space-y-4">
            {/* 엔진 선택 드롭다운 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.selectEngine')}
              </label>
              <select
                value={selectedEngine}
                onChange={handleEngineSelect}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">{t('settings.pleaseSelectEngine')}</option>
                {availableEngines.map((engine) => (
                  <option key={engine.type} value={engine.type}>
                    {engine.name} {engine.isInstalled ? t('settings.installed') : t('settings.notInstalled')}
                  </option>
                ))}
              </select>
            </div>

            {/* 선택된 엔진 상태 표시 */}
            {selectedEngine && (
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
                <h5 className="text-sm font-medium text-gray-900 mb-2">{t('settings.engineStatus')}</h5>
                {(() => {
                  const engine = availableEngines.find(e => e.type === selectedEngine);
                  const state = engineStates[selectedEngine];
                  
                  if (!engine) return null;
                  
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center">
                        <span className={`inline-block w-3 h-3 rounded-full mr-2 ${
                          engine.isInstalled ? 'bg-green-500' : 'bg-red-500'
                        }`}></span>
                        <span className="text-sm text-gray-700">
                          {engine.isInstalled ? '설치됨' : '미설치'}
                        </span>
                      </div>
                      
                      {engine.version && (
                        <p className="text-sm text-gray-600">버전: {engine.version}</p>
                      )}
                      
                      {engine.path && (
                        <p className="text-sm text-gray-600">경로: {engine.path}</p>
                      )}
                      
                      {!engine.isInstalled && (
                        <div className="mt-3">
                          <button
                            onClick={() => handleEngineInstall(selectedEngine)}
                            disabled={state?.isInstalling}
                            className={`px-4 py-2 text-sm font-medium rounded-md ${
                              state?.isInstalling
                                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                : 'bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                          >
                            {state?.isInstalling ? '설치 중...' : '설치하기'}
                          </button>
                          
                          {state?.error && (
                            <p className="mt-2 text-sm text-red-600">{state.error}</p>
                          )}
                        </div>
                      )}
                      
                      {installationGuides[selectedEngine] && (
                        <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded">
                          <h6 className="text-sm font-medium text-blue-800 mb-1">설치 안내</h6>
                          <div className="text-sm text-blue-700">
                            {(() => {
                              const guide = installationGuides[selectedEngine];
                              
                              // 가이드가 객체가 아니거나 null인 경우 처리
                              if (!guide || typeof guide !== 'object') {
                                return <div className="text-gray-500">설치 가이드를 불러올 수 없습니다.</div>;
                              }
                              
                              return (
                                <div className="space-y-3">
                                  {guide.title && typeof guide.title === 'string' && (
                                    <div>
                                      <strong>{guide.title}</strong>
                                    </div>
                                  )}
                                  
                                  {guide.description && typeof guide.description === 'string' && (
                                    <div>{guide.description}</div>
                                  )}
                                  
                                  {guide.requirements && Array.isArray(guide.requirements) && (
                                    <div>
                                      <strong>요구사항:</strong>
                                      <ul className="list-disc list-inside ml-2 mt-1">
                                        {guide.requirements.map((req, idx) => (
                                          <li key={idx}>{typeof req === 'string' ? req : JSON.stringify(req)}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  
                                  {guide.installation && typeof guide.installation === 'object' && (
                                    <div>
                                      <strong>설치 방법:</strong>
                                      {Object.entries(guide.installation).map(([platform, commands]) => (
                                        <div key={platform} className="mt-2">
                                          <strong className="capitalize">{platform}:</strong>
                                          <div className="bg-gray-100 p-2 rounded mt-1 font-mono text-xs">
                                            {Array.isArray(commands) 
                                              ? commands.join('\n') 
                                              : typeof commands === 'string' 
                                                ? commands 
                                                : JSON.stringify(commands)
                                            }
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  
                                  {guide.verification && typeof guide.verification === 'string' && (
                                    <div>
                                      <strong>설치 확인:</strong>
                                      <div className="bg-gray-100 p-2 rounded mt-1 font-mono text-xs">
                                        {guide.verification}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>

        {/* 음성 인식 설정 */}
        <div className="border-b border-gray-200 pb-6">
          <h4 className="text-md font-medium text-gray-900 mb-4">{t('settings.speechRecognitionSettings')}</h4>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 언어 선택 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.language.title')}
              </label>
              <select
                value={currentSettings.language}
                onChange={(e) => handleSettingChange('language', e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                {Object.entries(languages).map(([code, name]) => (
                  <option key={code} value={code}>
                    {t(`settings.language.${code}`, name)}
                  </option>
                ))}
              </select>
            </div>

            {/* 모델 선택 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.model.title')}
              </label>
              <select
                value={currentSettings.model}
                onChange={(e) => handleSettingChange('model', e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                {whisperModels.map((model) => (
                  <option key={model} value={model}>{model}</option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">
                큰 모델일수록 정확하지만 느려집니다
              </p>
              
              {/* 모델 에러 표시 */}
              {displayModelError && (
                <div className="mt-2 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                  <div className="flex items-start">
                    <div className="flex-shrink-0">
                      <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="ml-3 flex-1">
                      <h4 className="text-sm font-medium text-yellow-800">모델 파일 문제</h4>
                      <p className="text-sm text-yellow-700 mt-1 whitespace-pre-line">{displayModelError}</p>
                      <button
                        onClick={() => setShowModelDownloadGuide(!showModelDownloadGuide)}
                        className="mt-2 text-sm text-yellow-800 underline hover:text-yellow-900"
                      >
                        {showModelDownloadGuide ? '안내 숨기기' : '다운로드 방법 보기'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
              
              {/* 모델 다운로드 안내 */}
              {showModelDownloadGuide && (
                <div className="mt-2 p-4 bg-blue-50 border border-blue-200 rounded-md">
                  <h4 className="text-sm font-medium text-blue-800 mb-2">모델 다운로드 방법</h4>
                  <div className="text-sm text-blue-700 space-y-2">
                    <div>
                      <strong>Whisper CLI 사용 시:</strong>
                      <p>자동으로 모델이 다운로드됩니다. 인터넷 연결을 확인해주세요.</p>
                    </div>
                    <div>
                      <strong>whisper.cpp 사용 시:</strong>
                      <ol className="list-decimal list-inside ml-4 space-y-1">
                        <li>프로젝트 루트에 'models' 폴더를 생성</li>
                        <li>Hugging Face에서 모델 파일 다운로드:</li>
                        <ul className="list-disc list-inside ml-4 text-xs">
                          <li>ggml-base.bin (기본 권장)</li>
                          <li>ggml-small.bin (더 정확)</li>
                          <li>ggml-medium.bin (매우 정확)</li>
                        </ul>
                        <li>다운로드한 파일을 models 폴더에 배치</li>
                      </ol>
                    </div>
                    <p className="text-xs">
                      <strong>참고:</strong> 현재 설정된 Whisper 타입을 확인하려면 위의 Whisper 감지 정보를 참조하세요.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* 출력 형식 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.output.title')}
              </label>
              <select
                value={currentSettings.outputFormat}
                onChange={(e) => handleSettingChange('outputFormat', e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                {outputFormats.map((format) => (
                  <option key={format} value={format}>
                    {format.toUpperCase()}
                    {format === 'srt' && ` (${t('settings.output.formats.srt')})`}
                    {format === 'txt' && ` (${t('settings.output.formats.txt')})`}
                    {format === 'vtt' && ` (${t('settings.output.formats.vtt')})`}
                    {format === 'json' && ` (${t('settings.output.formats.json')})`}
                  </option>
                ))}
              </select>
            </div>

            {/* 인코딩 및 호환성 설정 */}
            <div className="space-y-4 p-4 bg-gray-50 rounded-lg">
              <h4 className="text-sm font-semibold text-gray-700">
                {t('settings.encoding.title', '인코딩 및 호환성')}
              </h4>
              
              {/* 인코딩 선택 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('settings.encoding.type', '문자 인코딩')}
                </label>
                <select
                  value={currentSettings.encoding}
                  onChange={(e) => handleSettingChange('encoding', e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="utf8-bom">UTF-8 (BOM 포함) - 권장</option>
                  <option value="utf8">UTF-8 (BOM 없음)</option>
                  <option value="cp949">CP949 (한국어 윈도우)</option>
                  <option value="utf8-force-bom">UTF-8 (BOM 강제) - macOS 호환</option>
                </select>
                <p className="text-xs text-gray-600 mt-1">
                  {t('settings.encoding.description', 'BOM 포함 UTF-8이 대부분의 앱에서 가장 안전합니다.')}
                </p>
              </div>

              {/* MacRoman 호환성 */}
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="macRomanCompatible"
                  checked={currentSettings.macRomanCompatible}
                  onChange={(e) => handleSettingChange('macRomanCompatible', e.target.checked)}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label htmlFor="macRomanCompatible" className="ml-2 text-sm text-gray-700">
                  {t('settings.encoding.macRomanFix', 'macOS 텍스트 깨짐 방지')}
                </label>
              </div>
              
              {currentSettings.macRomanCompatible && (
                <div className="ml-6 p-3 bg-blue-50 rounded-md text-sm text-blue-800">
                  <p className="font-medium">💡 macOS 호환성 모드 활성화됨</p>
                  <p className="text-xs mt-1">
                    TextEdit, 미리보기 등 일부 macOS 앱에서 한글이 깨져 보이는 문제를 방지합니다.
                  </p>
                </div>
              )}

              {/* BOM 강제 추가 */}
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="forceBom"
                  checked={currentSettings.forceBom}
                  onChange={(e) => handleSettingChange('forceBom', e.target.checked)}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label htmlFor="forceBom" className="ml-2 text-sm text-gray-700">
                  {t('settings.encoding.forceBom', 'BOM 항상 추가 (Windows 호환)')}
                </label>
              </div>
            </div>

            {/* Whisper 온도 설정 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.creativity')} ({t('settings.temperature')}: {currentSettings.whisperTemperature})
              </label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={currentSettings.whisperTemperature}
                onChange={(e) => handleSettingChange('whisperTemperature', parseFloat(e.target.value))}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>{t('settings.accurate')}</span>
                <span>{t('settings.creative')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 오디오 설정 */}
        <div className="border-b border-gray-200 pb-6">
          <h4 className="text-md font-medium text-gray-900 mb-4">{t('settings.audio.title')}</h4>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 오디오 품질 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.audio.quality.title')}
              </label>
              <select
                value={currentSettings.audioQuality}
                onChange={(e) => handleSettingChange('audioQuality', e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="low">{t('settings.audio.quality.low')} (128k)</option>
                <option value="medium">{t('settings.audio.quality.medium')} (192k)</option>
                <option value="high">{t('settings.audio.quality.high')} (320k)</option>
              </select>
            </div>

            {/* 샘플레이트 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.audio.sampleRate.title')}
              </label>
              <select
                value={currentSettings.audioSampleRate}
                onChange={(e) => handleSettingChange('audioSampleRate', parseInt(e.target.value))}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                <option value={16000}>16 kHz ({t('settings.recommended')})</option>
                <option value={22050}>22 kHz</option>
                <option value={44100}>44 kHz</option>
                <option value={48000}>48 kHz</option>
              </select>
            </div>

            {/* 채널 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.audio.channels.title')}
              </label>
              <select
                value={currentSettings.audioChannels}
                onChange={(e) => handleSettingChange('audioChannels', parseInt(e.target.value))}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                <option value={1}>{t('common.mono')} ({t('settings.recommended')})</option>
                <option value={2}>{t('common.stereo')}</option>
              </select>
            </div>
          </div>

          {/* 속도 조절 설정 */}
          <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
            <div className="flex items-center justify-between mb-3">
              <label className="block text-sm font-medium text-gray-700">
                {t('settings.audio.speedAdjustment.title')}
              </label>
              <input
                type="checkbox"
                checked={currentSettings.enableSpeedAdjustment}
                onChange={(e) => handleSettingChange('enableSpeedAdjustment', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
            </div>
            
            {currentSettings.enableSpeedAdjustment && (
              <>
                <p className="text-xs text-gray-600 mb-3">
                  {t('settings.audio.speedAdjustment.description')}
                </p>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('settings.audio.speedAdjustment.factor')}: {currentSettings.speedAdjustmentFactor}x
                  </label>
                  <input
                    type="range"
                    min="0.25"
                    max="2.0"
                    step="0.25"
                    value={currentSettings.speedAdjustmentFactor}
                    onChange={(e) => handleSettingChange('speedAdjustmentFactor', parseFloat(e.target.value))}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>0.25x ({t('settings.audio.speedAdjustment.verySlow')})</span>
                    <span>0.5x ({t('settings.audio.speedAdjustment.recommended')})</span>
                    <span>1.0x ({t('settings.audio.speedAdjustment.normal')})</span>
                    <span>2.0x ({t('settings.audio.speedAdjustment.fast')})</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 파일 설정 */}
        <div>
          <h4 className="text-md font-medium text-gray-900 mb-4">{t('settings.fileSettings')}</h4>
          
          {/* 출력 디렉토리 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              {t('settings.outputDirectory')}
            </label>
            <div className="flex space-x-2">
              <input
                type="text"
                value={currentSettings.outputDirectory}
                readOnly
                placeholder={t('settings.defaultLocation')}
                className="flex-1 p-2 border border-gray-300 rounded-md bg-gray-50"
              />
              <button
                onClick={handleOutputDirectorySelect}
                className="px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                {t('settings.browse')}
              </button>
            </div>
          </div>

          {/* 지원 비디오 형식 안내 */}
          <div className="mt-4 p-3 bg-gray-50 rounded-md">
            <h5 className="text-sm font-medium text-gray-700 mb-2">{t('settings.supportedFormats')}</h5>
            <p className="text-sm text-gray-600">
              {supportedVideoFormats.join(', ').toUpperCase()}
            </p>
          </div>
        </div>
      </div>

      {/* 하단 정보 */}
      <div className="mt-6 pt-6 border-t border-gray-200">
        <div className="flex items-center text-sm text-gray-500">
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {t('app.settingsNote')}
        </div>
      </div>
    </div>
  );
}

export default SettingsPanel;
