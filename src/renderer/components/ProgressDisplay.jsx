import React from 'react';
import { useTranslation } from 'react-i18next';

/**
 * 진행률 표시 컴포넌트
 * FFmpeg 오디오 추출과 Whisper 음성 인식의 진행률을 단계별로 표시
 */
function ProgressDisplay({ 
  currentStep = 'waiting', 
  progress = 0, 
  message = '', 
  onCancel
}) {
  const { t } = useTranslation();
  
  const steps = [
    t('progress.steps.preparing'),
    t('progress.steps.extracting'),
    t('progress.steps.transcribing'),
    t('progress.steps.completed')
  ];
  
  const stepMapping = {
    'waiting': 0,
    'preparing': 0,
    'extracting': 1,
    'transcribing': 2,
    'completed': 3,
    'error': -1
  };

  const currentStepIndex = stepMapping[currentStep] || 0;

  const getStepStatus = (index) => {
    if (currentStep === 'error') {
      return index <= currentStepIndex ? 'error' : 'pending';
    }
    if (index < currentStepIndex) {
      return 'completed';
    } else if (index === currentStepIndex) {
      return 'current';
    } else {
      return 'pending';
    }
  };

  const getStepIcon = (status) => {
    switch (status) {
      case 'completed':
        return (
          <svg className="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
        );
      case 'current':
        return (
          <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        );
      case 'error':
        return (
          <svg className="w-5 h-5 text-red-600" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        );
      default:
        return (
          <div className="w-5 h-5 bg-gray-300 rounded-full"></div>
        );
    }
  };

  const getStepStyle = (status) => {
    switch (status) {
      case 'completed':
        return 'bg-green-50 border-green-200 text-green-800';
      case 'current':
        return 'bg-blue-50 border-blue-200 text-blue-800';
      case 'error':
        return 'bg-red-50 border-red-200 text-red-800';
      default:
        return 'bg-gray-50 border-gray-200 text-gray-500';
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      {/* 헤더 */}
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-lg font-semibold text-gray-900">
          {t('progress.title')}
        </h3>
        {onCancel && currentStep !== 'completed' && currentStep !== 'error' && currentStep !== 'waiting' && (
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 transition-colors"
          >
            {t('buttons.cancel')}
          </button>
        )}
      </div>

      {/* 단계별 진행 표시 */}
      <div className="space-y-4 mb-6">
        {steps.map((stepName, index) => {
          const status = getStepStatus(index);
          return (
            <div
              key={index}
              className={`flex items-center p-4 border rounded-lg transition-all duration-300 ${getStepStyle(status)}`}
            >
              <div className="flex-shrink-0 mr-4">
                {getStepIcon(status)}
              </div>
              <div className="flex-grow">
                <div className="font-medium">{stepName}</div>
                {status === 'current' && message && (
                  <div className="text-sm opacity-75 mt-1">{message}</div>
                )}
              </div>
              <div className="flex-shrink-0 ml-4">
                {status === 'completed' && (
                  <span className="text-sm font-medium text-green-600">{t('progress.status.completed')}</span>
                )}
                {status === 'current' && (
                  <span className="text-sm font-medium text-blue-600">{progress}%</span>
                )}
                {status === 'error' && (
                  <span className="text-sm font-medium text-red-600">{t('progress.status.error')}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 전체 진행률 바 */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm text-gray-600">
          <span>{t('progress.overall')}</span>
          <span>{Math.round((currentStepIndex / (steps.length - 1)) * 100)}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-3">
          <div
            className={`h-3 rounded-full transition-all duration-500 ${
              currentStep === 'error' 
                ? 'bg-red-500' 
                : currentStep === 'completed'
                  ? 'bg-green-500'
                  : 'bg-blue-500'
            }`}
            style={{
              width: `${Math.max(0, Math.min(100, (currentStepIndex / (steps.length - 1)) * 100))}%`
            }}
          ></div>
        </div>
      </div>

      {/* 현재 단계 세부 진행률 */}
      {currentStep !== 'waiting' && currentStep !== 'completed' && currentStep !== 'error' && progress > 0 && (
        <div className="mt-4 space-y-2">
          <div className="flex justify-between text-sm text-gray-600">
            <span>{t('progress.current')}</span>
            <span>{progress}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
            ></div>
          </div>
        </div>
      )}

      {/* 메시지 영역 */}
      {message && (
        <div className="mt-4 p-3 bg-gray-50 rounded-md">
          <p className="text-sm text-gray-700">{message}</p>
        </div>
      )}

      {/* 오류 상태 */}
      {currentStep === 'error' && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-md">
          <div className="flex items-center">
            <svg className="w-5 h-5 text-red-600 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <p className="text-sm font-medium text-red-800">
              {t('progress.error')}
            </p>
          </div>
          {message && (
            <p className="text-sm text-red-700 mt-2">{message}</p>
          )}
        </div>
      )}

      {/* 완료 상태 */}
      {currentStep === 'completed' && (
        <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-md">
          <div className="flex items-center">
            <svg className="w-5 h-5 text-green-600 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
            </svg>
            <p className="text-sm font-medium text-green-800">
              {t('progress.success')}
            </p>
          </div>
          {message && (
            <p className="text-sm text-green-700 mt-2">{message}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default ProgressDisplay;
