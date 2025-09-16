import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AVAILABLE_LANGUAGES } from '../../i18n';

/**
 * 언어 선택 컴포넌트
 * 사용자가 인터페이스 언어를 변경할 수 있는 드롭다운 메뉴
 */
function LanguageSelector({ className = '' }) {
  const { i18n, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  const handleLanguageChange = (languageCode) => {
    i18n.changeLanguage(languageCode);
    setIsOpen(false);
  };

  const currentLanguage = i18n.language;
  const currentLangInfo = AVAILABLE_LANGUAGES[currentLanguage] || AVAILABLE_LANGUAGES.ko;

  return (
    <div className={`relative inline-block text-left ${className}`}>
      <div>
        <button
          type="button"
          className="inline-flex items-center px-3 py-2 border border-gray-300 bg-white rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          aria-expanded={isOpen}
          aria-haspopup="true"
          title={t('language.switch')}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span className="mr-2">{currentLangInfo.flag}</span>
          <span className="mr-1">{currentLangInfo.name}</span>
          <svg
            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </button>

        {/* 드롭다운 메뉴 */}
        {isOpen && (
          <>
            {/* 오버레이 - 외부 클릭 시 메뉴 닫기 */}
            <div
              className="fixed inset-0 z-10"
              onClick={() => setIsOpen(false)}
            ></div>
            
            <div className="absolute right-0 z-20 mt-2 w-40 origin-top-right rounded-md bg-white shadow-lg ring-1 ring-black ring-opacity-5">
              <div className="py-1" role="menu" aria-orientation="vertical">
                {Object.entries(AVAILABLE_LANGUAGES).map(([code, info]) => (
                  <button
                    key={code}
                    onClick={() => handleLanguageChange(code)}
                    className={`
                      w-full text-left px-4 py-2 text-sm transition-colors flex items-center
                      ${currentLanguage === code 
                        ? 'bg-blue-50 text-blue-700' 
                        : 'text-gray-700 hover:bg-gray-100'
                      }
                    `}
                    role="menuitem"
                  >
                    <span className="mr-3">{info.flag}</span>
                    <span>{info.name}</span>
                    {currentLanguage === code && (
                      <svg
                        className="ml-auto w-4 h-4 text-blue-600"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default LanguageSelector;
