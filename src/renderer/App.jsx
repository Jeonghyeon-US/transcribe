import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import '../i18n'; // i18n 초기화
import FileDropzone from './components/FileDropzone';
import SettingsPanel from './components/SettingsPanel';
import ProgressDisplay from './components/ProgressDisplay';
import ResultsPanel from './components/ResultsPanel';
import LanguageSelector from './components/LanguageSelector';

function App() {
  const { t } = useTranslation();
  
  // 상태 관리
  const [selectedFile, setSelectedFile] = useState(null);
  const [settings, setSettings] = useState({
    language: 'auto',
    model: 'large-v3', // 실제 사용 가능한 모델로 변경
    outputFormat: 'txt',
    enableTimestamps: false,
    audioQuality: 'high'
  });
  const [progress, setProgress] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [dependencyStatus, setDependencyStatus] = useState({
    ffmpeg: { installed: false, checking: true },
    whisper: { installed: false, checking: true }
  });
  const [supportedFormats, setSupportedFormats] = useState([]);
  const [modelError, setModelError] = useState(null);

  // 컴포넌트 마운트 시 의존성 확인 및 지원 형식 로드
  useEffect(() => {
    checkDependencies();
    loadSupportedFormats();
  }, []);

  const loadSupportedFormats = async () => {
    try {
      if (window.electronAPI?.video?.getSupportedFormats) {
        const result = await window.electronAPI.video.getSupportedFormats();
        if (result.success) {
          setSupportedFormats(result.formats);
        }
      } else {
        // 브라우저 환경에서는 기본 형식 사용
        setSupportedFormats(['mp4', 'avi', 'mov', 'mkv', 'webm', 'wav', 'mp3']);
      }
    } catch (error) {
      console.error('지원 형식 로드 실패:', error);
      setSupportedFormats(['mp4', 'avi', 'mov', 'mkv', 'webm']);
    }
  };

  const checkDependencies = async () => {
    console.log('=== 의존성 체크 시작 ===');
    try {
      // Electron 환경인지 확인
      if (!window.electronAPI) {
        console.log('브라우저 환경: 의존성 체크 생략');
        setDependencyStatus({
          ffmpeg: { installed: true, checking: false },
          whisper: { installed: true, checking: false }
        });
        return;
      }

      console.log('Electron API 사용 가능, 의존성 체크 수행');
      const status = await window.electronAPI.dependencies.checkAll();
      console.log('의존성 체크 결과:', status);
      
      const newStatus = {
        ffmpeg: { installed: status.ffmpeg, checking: false },
        whisper: { installed: status.whisper, checking: false }
      };
      
      console.log('새로운 의존성 상태:', newStatus);
      setDependencyStatus(newStatus);
    } catch (error) {
      console.error('의존성 확인 오류:', error);
      setDependencyStatus({
        ffmpeg: { installed: false, checking: false },
        whisper: { installed: false, checking: false }
      });
    }
    console.log('=== 의존성 체크 완료 ===');
  };

  const handleFileSelect = (file) => {
    console.log('=== App.jsx - 파일 선택 처리 ===');
    console.log('받은 파일 정보:', file);
    console.log('이전 선택된 파일:', selectedFile);
    
    setSelectedFile(file);
    setResult(null); // 새 파일 선택 시 이전 결과 초기화
    
    console.log('selectedFile 상태 업데이트 완료');
    console.log('=== App.jsx - 파일 선택 처리 완료 ===');
  };

  const handleSettingsChange = (newSettings) => {
    setSettings(newSettings);
  };

  const handleStartConversion = async () => {
    console.log('=== 변환 시작 ===');
    console.log('선택된 파일:', selectedFile);
    console.log('현재 설정:', settings);
    console.log('의존성 상태:', dependencyStatus);
    console.log('Electron API 사용 가능:', !!window.electronAPI);
    
    if (!selectedFile) {
      console.log('파일이 선택되지 않음');
      alert('변환할 파일을 선택해주세요.');
      return;
    }

    // Electron 환경이 아닌 경우 브라우저 경고
    if (!window.electronAPI) {
      console.log('브라우저 환경에서 변환 시도 - 실패 예상');
      alert('이 기능은 Electron 앱에서만 사용할 수 있습니다.');
      return;
    }

    // 의존성 재확인
    if (!dependencyStatus.ffmpeg.installed || !dependencyStatus.whisper.installed) {
      console.log('의존성 누락:', dependencyStatus);
      alert('FFmpeg와 Whisper가 설치되어 있지 않습니다. 설정에서 설치 가이드를 확인해주세요.');
      return;
    }

    console.log('변환 준비 완료, 처리 시작');
    setIsProcessing(true);
    setProgress({ stage: 'preparing', progress: 0 });

    // 이벤트 리스너 설정
    const handleExtractionProgress = (event, progressData) => {
      setProgress({ 
        stage: 'extracting', 
        progress: progressData.progress,
        timeRemaining: progressData.timeRemaining,
        currentTime: progressData.currentTime,
        totalTime: progressData.totalTime
      });
    };

    const handleTranscriptionProgress = (event, progressData) => {
      setProgress({ 
        stage: 'transcribing', 
        progress: progressData.progress,
        timeRemaining: progressData.timeRemaining
      });
    };

    // 이벤트 리스너 등록
    window.electronAPI.on('ffmpeg:extraction-progress', handleExtractionProgress);
    window.electronAPI.on('whisper:transcription-progress', handleTranscriptionProgress);

    try {
      // 1단계: 오디오 추출 (속도 조절 포함)
      const extractionMessage = settings.enableSpeedAdjustment 
        ? `오디오 추출 및 속도 조절 (${settings.speedAdjustmentFactor}x)`
        : '오디오 추출';
      
      setProgress({ stage: 'extracting', progress: 0, message: extractionMessage });
      
      const audioExtractionResult = await window.electronAPI.ffmpeg.extractAudio(
        selectedFile.path,
        {
          quality: settings.audioQuality,
          enableSpeedAdjustment: settings.enableSpeedAdjustment,
          speedAdjustmentFactor: settings.speedAdjustmentFactor
        }
      );

      if (!audioExtractionResult.success) {
        throw new Error(`오디오 추출 실패: ${audioExtractionResult.error}`);
      }

      // 2단계: 음성 인식 (콜백 없이)
      setProgress({ stage: 'transcribing', progress: 0 });

      const transcriptionOptions = {
        language: settings.language === 'auto' ? undefined : settings.language,
        model: settings.model,
        format: settings.outputFormat,
        timestamps: settings.enableTimestamps
      };

      const transcriptionResult = await window.electronAPI.whisper.transcribeAudio(
        audioExtractionResult.outputPath,
        transcriptionOptions
      );

      if (!transcriptionResult.success) {
        throw new Error(`음성 인식 실패: ${transcriptionResult.error}`);
      }

      // 🔍 디버깅: transcriptionResult 확인
      console.log('🔍 [App] transcriptionResult:', transcriptionResult);
      console.log('🔍 [App] transcriptionResult.text 타입:', typeof transcriptionResult.text);
      console.log('🔍 [App] transcriptionResult.text 길이:', transcriptionResult.text?.length);
      console.log('🔍 [App] transcriptionResult.text 첫 100자:', transcriptionResult.text?.substring(0, 100));

      // 결과 설정
      const finalResult = {
        ...transcriptionResult,
        inputPath: selectedFile.path,
        language: settings.language,
        model: settings.model,
        format: settings.outputFormat
      };
      
      // 🔍 디버깅: 최종 result 확인
      console.log('🔍 [App] 최종 result:', finalResult);
      console.log('🔍 [App] 최종 result.text 첫 100자:', finalResult.text?.substring(0, 100));
      
      setResult(finalResult);

      setProgress({ stage: 'completed', progress: 100 });

    } catch (error) {
      console.error('변환 오류:', error);
      
      // 모델 관련 에러인지 확인
      if (error.message.includes('모델 파일을 찾을 수 없습니다') || 
          error.message.includes('model') || 
          error.message.includes('다운로드')) {
        // 모델 에러 저장
        setModelError(error.message);
        // 모델 에러는 SettingsPanel에서 처리하도록 알림
        alert(`모델 관련 문제가 발생했습니다.\n\n${error.message}\n\n설정 패널에서 모델을 확인해주세요.`);
        setShowSettings(true);
      } else {
        // 다른 에러는 모델 에러 초기화
        setModelError(null);
        alert(`변환 중 오류가 발생했습니다: ${error.message}`);
      }
      
      setProgress({ stage: 'error', progress: 0, error: error.message });
    } finally {
      // 이벤트 리스너 정리
      window.electronAPI.removeListener('ffmpeg:extraction-progress', handleExtractionProgress);
      window.electronAPI.removeListener('whisper:transcription-progress', handleTranscriptionProgress);
      setIsProcessing(false);
    }
  };

  const handleCancelConversion = async () => {
    try {
      // FFmpeg 및 Whisper 작업 취소
      await Promise.all([
        window.electronAPI.ffmpeg.cancelExtraction(),
        window.electronAPI.whisper.cancelTranscription()
      ]);
    } catch (error) {
      console.error('취소 오류:', error);
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  const handleSaveResult = (editedText) => {
    if (result) {
      setResult({
        ...result,
        text: editedText
      });
    }
  };

  const handleExportResult = async (text, filePath, format, exportSettings = {}) => {
    try {
      // 🔍 디버깅: 저장할 텍스트 확인
      console.log('🔍 [App.handleExportResult] 저장할 텍스트 타입:', typeof text);
      console.log('🔍 [App.handleExportResult] 저장할 텍스트 길이:', text?.length);
      console.log('🔍 [App.handleExportResult] 저장할 텍스트 첫 100자:', text?.substring(0, 100));
      console.log('🔍 [App.handleExportResult] 파일경로:', filePath);
      console.log('🔍 [App.handleExportResult] 형식:', format);
      console.log('🔍 [App.handleExportResult] segments 개수:', result?.segments?.length);
      console.log('🔍 [App.handleExportResult] 인코딩 설정:', exportSettings);
      
      // 현재 설정과 export 설정을 병합
      const mergedSettings = { ...settings, ...exportSettings };
      
      // 실제 파일 저장 로직은 메인 프로세스에서 처리
      const saveResult = await window.electronAPI.whisper.saveTranscription(
        text,
        filePath,
        format,
        result.segments || [],
        mergedSettings
      );

      if (saveResult.success) {
        alert('파일이 성공적으로 저장되었습니다.');
      } else {
        throw new Error(saveResult.error);
      }
    } catch (error) {
      console.error('내보내기 오류:', error);
      alert(`내보내기 중 오류가 발생했습니다: ${error.message}`);
    }
  };

  const canStartConversion = selectedFile && 
    dependencyStatus.ffmpeg.installed && 
    dependencyStatus.whisper.installed && 
    !isProcessing;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {t('app.title')}
                </h1>
                <p className="text-sm text-gray-600 mt-1">
                  {t('app.subtitle')}
                </p>
              </div>
              {/* 의존성 상태 표시 */}
              <div className="ml-6 flex items-center space-x-4">
                <div className="flex items-center">
                  <div className={`w-2 h-2 rounded-full mr-2 ${
                    dependencyStatus.ffmpeg.checking 
                      ? 'bg-yellow-400' 
                      : dependencyStatus.ffmpeg.installed 
                        ? 'bg-green-400' 
                        : 'bg-red-400'
                  }`} />
                  <span className="text-sm text-gray-600">{t('dependencies.ffmpeg')}</span>
                </div>
                <div className="flex items-center">
                  <div className={`w-2 h-2 rounded-full mr-2 ${
                    dependencyStatus.whisper.checking 
                      ? 'bg-yellow-400' 
                      : dependencyStatus.whisper.installed 
                        ? 'bg-green-400' 
                        : 'bg-red-400'
                  }`} />
                  <span className="text-sm text-gray-600">{t('dependencies.whisper')}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              {/* 언어 선택기 */}
              <LanguageSelector />
              
              <button
                onClick={() => setShowSettings(true)}
                className="p-2 text-gray-400 hover:text-gray-600"
                title={t('buttons.showSettings')}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* 좌측: 파일 선택 */}
          <div className="lg:col-span-2 space-y-6">
            <FileDropzone
              onFileSelect={handleFileSelect}
              selectedFile={selectedFile}
              disabled={isProcessing}
              acceptedFormats={supportedFormats}
            />

            {/* 변환 시작 버튼 */}
            <div className="flex justify-center">
              {!isProcessing ? (
                <button
                  onClick={handleStartConversion}
                  disabled={!canStartConversion}
                  className={`px-8 py-3 rounded-lg font-medium text-white transition-colors ${
                    canStartConversion
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : 'bg-gray-400 cursor-not-allowed'
                  }`}
                >
                  {t('buttons.startConversion')}
                </button>
              ) : (
                <button
                  onClick={handleCancelConversion}
                  className="px-8 py-3 rounded-lg font-medium text-white bg-red-600 hover:bg-red-700 transition-colors"
                >
                  변환 취소
                </button>
              )}
            </div>

            {/* 진행률 표시 */}
            {progress && (
              <ProgressDisplay
                currentStep={progress.stage}
                progress={progress.progress || 0}
                message={progress.message || ''}
                onCancel={handleCancelConversion}
              />
            )}

            {/* 결과 미리보기 */}
            {result && !isProcessing && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold text-gray-900">변환 완료</h3>
                  <button
                    onClick={() => setResult({ ...result, showPanel: true })}
                    className="px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                  >
                    전체 결과 보기
                  </button>
                </div>
                <div className="bg-gray-50 rounded-md p-4 max-h-32 overflow-hidden">
                  <p className="text-sm text-gray-700 line-clamp-4">
                    {result.text}
                  </p>
                </div>
                <div className="mt-3 text-sm text-gray-500">
                  언어: {result.language} | 모델: {result.model} | 형식: {result.format.toUpperCase()}
                </div>
              </div>
            )}
          </div>

          {/* 우측: 설정 요약 */}
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">{t('app.currentSettings')}</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">{t('app.language')}:</span>
                  <span className="font-medium">{settings.language === 'auto' ? t('settings.language.auto') : settings.language}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">{t('app.model')}:</span>
                  <span className="font-medium">{settings.model}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">{t('app.outputFormat')}:</span>
                  <span className="font-medium">{settings.outputFormat.toUpperCase()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">{t('app.timestamps')}:</span>
                  <span className="font-medium">{settings.enableTimestamps ? t('app.enabled') : t('app.disabled')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">{t('app.audioQuality')}:</span>
                  <span className="font-medium">{settings.audioQuality}</span>
                </div>
              </div>
              <button
                onClick={() => setShowSettings(true)}
                className="w-full mt-4 px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
              >
                {t('buttons.showSettings')}
              </button>
            </div>

            {/* 도움말 */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">{t('app.help')}</h3>
              <div className="space-y-3 text-sm text-gray-600">
                <p>{t('app.helpSteps.step1')}</p>
                <p>{t('app.helpSteps.step2')}</p>
                <p>{t('app.helpSteps.step3')}</p>
                <p>{t('app.helpSteps.step4')}</p>
              </div>
              
              <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                <p className="text-xs text-yellow-700">
                  <strong>{t('common.info')}:</strong> {t('app.helpNote')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* 모달들 */}
      {showSettings && (
        <SettingsPanel
          settings={settings}
          dependencyStatus={dependencyStatus}
          modelError={modelError}
          onSettingsChange={handleSettingsChange}
          onClose={() => {
            setShowSettings(false);
            setModelError(null); // 설정 패널 닫을 때 모델 에러 초기화
          }}
        />
      )}

      {result?.showPanel && (
        <ResultsPanel
          result={result}
          settings={settings}
          onSave={handleSaveResult}
          onExport={handleExportResult}
          onClose={() => setResult({ ...result, showPanel: false })}
        />
      )}
    </div>
  );
}

export default App;
