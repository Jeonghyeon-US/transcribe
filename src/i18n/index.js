import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// 번역 파일 import
import ko from './locales/ko.json';
import en from './locales/en.json';

// 사용 가능한 언어 설정
export const AVAILABLE_LANGUAGES = {
  ko: { name: '한국어', flag: '🇰🇷' },
  en: { name: 'English', flag: '🇺🇸' }
};

// i18next 초기화
i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // 디버그 모드 (개발 환경에서만)
    debug: process.env.NODE_ENV === 'development',
    
    // 기본 언어
    fallbackLng: 'ko',
    
    // 사용 가능한 언어
    supportedLngs: Object.keys(AVAILABLE_LANGUAGES),
    
    // 언어 감지 설정
    detection: {
      // 감지 순서: localStorage → navigator language → fallback
      order: ['localStorage', 'navigator'],
      // localStorage에 저장할 키
      caches: ['localStorage'],
      // 언어 감지 후 localStorage에 저장
      checkWhitelist: true
    },
    
    // 번역 리소스
    resources: {
      ko: { translation: ko },
      en: { translation: en }
    },
    
    // 보간 설정
    interpolation: {
      // React는 기본적으로 XSS를 방지하므로 escapeValue를 false로 설정
      escapeValue: false
    },
    
    // 네임스페이스 설정 (기본값 사용)
    defaultNS: 'translation',
    ns: ['translation'],
    
    // 키가 없을 때 키 자체를 반환
    returnEmptyString: false,
    
    // 중첩된 키 분리자
    keySeparator: '.',
    
    // React 설정
    react: {
      // Suspense 사용 여부
      useSuspense: false,
      // Trans 컴포넌트에서 기본 요소
      defaultTransParent: 'div'
    }
  });

export default i18n;
