# 비디오 텍스트 변환기

첨단 음성 인식 기술을 사용하여 비디오 파일을 텍스트로 변환하는 현대적인 데스크톱 애플리케이션입니다.

> **Read in English**: [README.md](README.md)

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey)
![Node](https://img.shields.io/badge/node-%3E%3D16.0.0-green)

## ✨ 주요 기능

- **🎥 비디오 처리**: FFmpeg를 사용하여 다양한 비디오 형식에서 오디오 추출
- **🗣️ 음성 인식**: Whisper AI를 사용하여 음성을 텍스트로 변환
- **⚡ 오디오 속도 조절**: 인식 정확도 향상을 위한 오디오 재생 속도 조절 (0.5x ~ 2.0x)
- **📝 다양한 출력 형식**: 일반 텍스트(.txt)와 자막 파일(.srt) 생성
- **🔄 청크 처리**: 자동 청킹으로 대용량 파일을 효율적으로 처리
- **🌍 다국어 UI**: 한국어와 영어 인터페이스 간 전환
- **🔒 프라이버시 우선**: 모든 처리가 사용자 기기에서 로컬로 수행
- **⚡ 하드웨어 가속**: Metal(macOS) 및 CUDA(사용 가능 시) 활용

## 🛠️ 기술 스택

- **프론트엔드**: Electron + React + Tailwind CSS
- **백엔드**: Node.js
- **빌드 시스템**: Vite
- **음성 인식**: OpenAI Whisper / Whisper.cpp
- **비디오 처리**: FFmpeg
- **국제화**: react-i18next

## 📋 사전 요구사항

설치하기 전에 시스템에 다음 소프트웨어가 설치되어 있는지 확인하세요:

- **Node.js** 16.0.0 이상
- **FFmpeg** - 비디오/오디오 처리용
- **Whisper** - 다음 중 하나를 선택:
  - OpenAI Whisper (Python 패키지)
  - Whisper.cpp (C++ 구현, 더 나은 성능을 위해 권장)

### FFmpeg 설치

**macOS (Homebrew 사용):**
```bash
brew install ffmpeg
```

**Windows (Chocolatey 사용):**
```bash
choco install ffmpeg
```

**Ubuntu/Debian:**
```bash
sudo apt update
sudo apt install ffmpeg
```

### Whisper 설치

**옵션 1: OpenAI Whisper (Python)**
```bash
pip install openai-whisper
```

**옵션 2: Whisper.cpp (권장)**
```bash
git clone https://github.com/ggerganov/whisper.cpp
cd whisper.cpp
make
# 모델 다운로드
bash ./models/download-ggml-model.sh base.en
```

## 🚀 설치 방법

1. **저장소 클론**
   ```bash
   git clone <repository-url>
   cd transcribe
   ```

2. **의존성 설치**
   ```bash
   npm install
   ```

3. **개발 모드 실행**
   ```bash
   npm run dev
   ```

4. **프로덕션 빌드**
   ```bash
   npm run build
   ```

## 📖 사용 방법

1. **애플리케이션 실행**
   ```bash
   npm start
   ```

2. **언어 선택** 우상단의 언어 선택기에서 언어(한국어/영어)를 선택하세요

3. **비디오 파일 선택** 애플리케이션 창에 비디오 파일을 드래그 앤 드롭하거나 클릭하여 파일을 찾아보세요

4. **설정 구성** (선택사항):
   - 음성 인식 언어
   - Whisper 모델 (base, small, medium, large)
   - 오디오 속도 조절 (정확도 향상을 위해 0.5x ~ 2.0x)
   - 출력 품질 설정
   - 출력 디렉토리

5. **"변환 시작" 클릭** 후 처리 완료까지 대기

6. **결과 확인** 출력 패널에서 결과를 확인하고 생성된 파일에 액세스

## 📁 프로젝트 구조

```
transcribe/
├── src/
│   ├── main/              # Electron 메인 프로세스
│   │   ├── index.js       # 메인 진입점
│   │   └── dependency-checker.js
│   ├── renderer/          # React 프론트엔드
│   │   ├── components/    # React 컴포넌트
│   │   ├── App.jsx        # 메인 앱 컴포넌트
│   │   └── index.html
│   ├── preload/           # Electron 프리로드 스크립트
│   │   └── index.js
│   ├── services/          # 핵심 서비스
│   │   ├── ffmpeg-service.js
│   │   ├── whisper-service.js
│   │   └── chunk-service.js
│   └── i18n/              # 국제화
│       ├── index.js
│       └── locales/
├── assets/                # 정적 자산
├── package.json
├── vite.config.js
└── README.md
```

## 🔧 구성 설정

애플리케이션은 설치된 의존성을 자동으로 감지하고 최적 설정을 구성합니다. 다음을 사용자 정의할 수 있습니다:

- **Whisper 모델**: 사용 가능한 모델 중 선택 (base, small, medium, large, large-v2, large-v3)
- **언어**: 음성 인식 언어 설정
- **오디오 속도**: 인식 정확도 향상을 위한 오디오 속도 조절 (0.5x ~ 2.0x)
- **품질**: 처리 품질 대 속도 조정
- **출력 형식**: TXT, SRT 또는 둘 다 선택
- **청킹**: 대용량 파일의 청크 크기 구성

## 🔒 프라이버시 및 보안

이 애플리케이션은 사용자의 프라이버시를 최우선으로 합니다:

- **로컬 처리**: 모든 비디오 및 오디오 처리가 완전히 사용자 기기에서 수행됩니다
- **클라우드 업로드 없음**: 파일이 컴퓨터를 벗어나지 않습니다
- **데이터 수집 없음**: 사용 데이터나 텔레메트리를 수집하지 않습니다
- **안전한 파일 처리**: 임시 파일이 자동으로 정리됩니다

## 🌐 지원 형식

### 입력 비디오 형식
- MP4, AVI, MOV, MKV, WMV, FLV, WEBM
- FFmpeg에서 지원하는 모든 형식

### 출력 형식
- **TXT**: 일반 텍스트 전사
- **SRT**: 타임스탬프가 포함된 SubRip 자막 형식

### 언어
- Whisper에서 지원하는 99개 이상의 언어
- 자동 감지 가능
- 영어, 스페인어, 프랑스어, 독일어, 이탈리아어, 포르투갈어, 네덜란드어, 러시아어, 아랍어, 중국어, 일본어, 한국어에 최적화

## ⚡ 성능 팁

1. **Whisper.cpp 사용** Python Whisper보다 더 나은 성능을 위해
2. **하드웨어 가속 활성화** 사용 가능 시 (macOS의 Metal, Windows/Linux의 CUDA)
3. **오디오 속도 조절** 정확도 향상을 위해:
   - 빠른 말이나 어려운 오디오에는 0.5x 사용
   - 일반적인 말에는 1.0x 사용
   - 느린 말에만 더 높은 속도 사용
4. **적절한 모델 크기 선택**:
   - `base`: 가장 빠름, 실시간에 적합
   - `small`: 속도와 정확도의 좋은 균형
   - `medium`: 더 나은 정확도, 적당한 속도
   - `large`: 최고 정확도, 느린 처리
5. **대용량 파일의 경우**: 자동 청킹이 메모리 사용량을 최적화

## 🤝 기여하기

기여를 환영합니다! Pull Request를 자유롭게 제출해 주세요.

1. 저장소 포크
2. 기능 브랜치 생성 (`git checkout -b feature/AmazingFeature`)
3. 변경사항 커밋 (`git commit -m 'Add some AmazingFeature'`)
4. 브랜치에 푸시 (`git push origin feature/AmazingFeature`)
5. Pull Request 열기

## 🐛 문제 해결

### 일반적인 문제

**"FFmpeg을 찾을 수 없습니다"**
- FFmpeg가 설치되어 있고 PATH에서 사용 가능한지 확인하세요
- 시스템의 패키지 매니저를 사용하여 FFmpeg를 재설치해 보세요

**"Whisper를 찾을 수 없습니다"**
- OpenAI Whisper 또는 Whisper.cpp 중 하나를 설치하세요
- Whisper.cpp의 경우 바이너리가 컴파일되고 모델이 다운로드되었는지 확인하세요

**"메모리 부족" 오류**
- 더 작은 Whisper 모델(base 또는 small) 사용을 시도하세요
- 대용량 파일에 대해 청크 처리를 활성화하세요
- RAM을 확보하기 위해 다른 애플리케이션을 닫으세요

**처리 속도가 느림**
- Python Whisper 대신 Whisper.cpp를 사용하세요
- 사용 가능한 경우 하드웨어 가속을 활성화하세요
- 더 빠른 처리를 위해 더 작은 모델을 사용하세요

## 📄 라이선스

이 프로젝트는 MIT 라이선스에 따라 라이선스가 부여됩니다. 자세한 내용은 [LICENSE](LICENSE) 파일을 참조하세요.

## 🙏 감사의 말

- [OpenAI Whisper](https://github.com/openai/whisper) - 자동 음성 인식
- [Whisper.cpp](https://github.com/ggerganov/whisper.cpp) - 고성능 추론
- [FFmpeg](https://ffmpeg.org/) - 비디오 및 오디오 처리
- [Electron](https://www.electronjs.org/) - 크로스 플랫폼 데스크톱 앱
- [React](https://reactjs.org/) - UI 프레임워크
- [Tailwind CSS](https://tailwindcss.com/) - 스타일링

## 📈 최근 개선사항

### 🔤 한글 문자 지원 강화 (최신 업데이트)

애플리케이션 전체에서 한글 문자 처리를 대폭 개선했습니다:

#### **🔍 근본 원인 분석**
- **문제점**: Whisper 엔진이 한글 텍스트를 올바르게 인식했지만, 최종 SRT/TXT 파일에서 한글이 깨져서 표시됨
- **원인**: Whisper 출력(BOM 없는 UTF-8)과 앱의 파일 저장 과정(BOM 있는 UTF-8) 간의 인코딩 불일치
- **해결책**: 레거시 호환성을 포함한 포괄적인 인코딩 파이프라인 개선

#### **✅ 주요 수정사항**

1. **실제 CP949 지원**: `iconv-lite`를 사용한 실제 CP949 인코딩 구현 (기존에는 경고만 표시)
2. **BOM 중복 방지**: 파일 재처리 시 여러 BOM 추가를 방지하는 스마트 감지 기능
3. **명시적 UTF-8 인코딩**: 모든 파일 읽기에서 UTF-8 인코딩을 명시적으로 지정하여 플랫폼 의존성 제거
4. **향상된 인코딩 감지**: 자동 인코딩 감지 및 안전한 텍스트 변환을 위한 새로운 유틸리티 함수
5. **개선된 오류 처리**: 인코딩 실패에 대한 더 나은 폴백 메커니즘

#### **🔧 기술적 세부사항**

- **수정된 파일**: 
  - `src/utils/encoding-utils.js` - 핵심 인코딩 로직 개선
  - `src/services/engines/WhisperCliEngine.js` - 명시적 UTF-8 파일 읽기
  - `src/services/engines/WhisperPythonEngine.js` - 명시적 UTF-8 파일 읽기
- **새 의존성**: 강력한 다중 인코딩 지원을 위한 `iconv-lite` 추가
- **하위 호환성**: 모든 변경사항이 새로운 기능을 추가하면서 기존 기능을 유지

#### **📊 검증 결과**

- ✅ UTF-8 BOM 인코딩: 56바이트 (BOM 감지 포함)
- ✅ UTF-8 인코딩: 53바이트 (BOM 없음)
- ✅ CP949 인코딩: 37바이트 (레거시 호환성)
- ✅ BOM 중복 방지: 재인코딩 시 동일한 파일 크기
- ✅ 다중 형식 지원: 적절한 CRLF 줄 끝을 가진 SRT 파일

이 업데이트를 통해 현대적인 UTF-8 표준을 유지하면서 모든 플랫폼과 레거시 애플리케이션에서 한글 텍스트가 올바르게 표시됩니다.

---

**오픈소스 커뮤니티를 위해 ❤️로 만들어졌습니다**