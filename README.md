# Video to Text Converter

A modern desktop application that converts video files to text using advanced speech recognition technology.

> **한국어로 보기**: [README.ko.md](README.ko.md)

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey)
![Node](https://img.shields.io/badge/node-%3E%3D16.0.0-green)

## ✨ Features

- **🎥 Video Processing**: Extract audio from various video formats using FFmpeg
- **🗣️ Speech Recognition**: Convert speech to text using Whisper AI
- **⚡ Audio Speed Control**: Adjust audio playback speed (0.5x to 2.0x) for better recognition accuracy
- **📝 Multiple Outputs**: Generate both plain text (.txt) and subtitle files (.srt)
- **🔄 Chunked Processing**: Handle large files efficiently with automatic chunking
- **🌍 Multi-language UI**: Switch between English and Korean interface
- **🔒 Privacy First**: All processing happens locally on your device
- **⚡ Hardware Acceleration**: Utilizes Metal (macOS) and CUDA (when available)

## 🛠️ Tech Stack

- **Frontend**: Electron + React + Tailwind CSS
- **Backend**: Node.js
- **Build System**: Vite
- **Speech Recognition**: OpenAI Whisper / Whisper.cpp
- **Video Processing**: FFmpeg
- **Internationalization**: react-i18next

## 📋 Prerequisites

Before installing, make sure you have the following installed on your system:

- **Node.js** 16.0.0 or higher
- **FFmpeg** - For video/audio processing
- **Whisper** - Choose one of the following:
  - OpenAI Whisper (Python package)
  - Whisper.cpp (C++ implementation, recommended for better performance)

### Installing FFmpeg

**macOS (using Homebrew):**
```bash
brew install ffmpeg
```

**Windows (using Chocolatey):**
```bash
choco install ffmpeg
```

**Ubuntu/Debian:**
```bash
sudo apt update
sudo apt install ffmpeg
```

### Installing Whisper

**Option 1: OpenAI Whisper (Python)**
```bash
pip install openai-whisper
```

**Option 2: Whisper.cpp (Recommended)**
```bash
git clone https://github.com/ggerganov/whisper.cpp
cd whisper.cpp
make
# Download models
bash ./models/download-ggml-model.sh base.en
```

## 🚀 Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd transcribe
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Run in development mode**
   ```bash
   npm run dev
   ```

4. **Build for production**
   ```bash
   npm run build
   ```

## 📖 Usage

1. **Launch the application**
   ```bash
   npm start
   ```

2. **Select your language** (English/Korean) from the top-right language selector

3. **Drag and drop** a video file onto the application window, or click to browse files

4. **Configure settings** (optional):
   - Speech recognition language
   - Whisper model (base, small, medium, large)
   - Audio speed adjustment (0.5x to 2.0x for better accuracy)
   - Output quality settings
   - Output directory

5. **Click "Start Conversion"** and wait for the process to complete

6. **View results** in the output panel and access generated files

## 📁 Project Structure

```
transcribe/
├── src/
│   ├── main/              # Electron main process
│   │   ├── index.js       # Main entry point
│   │   └── dependency-checker.js
│   ├── renderer/          # React frontend
│   │   ├── components/    # React components
│   │   ├── App.jsx        # Main app component
│   │   └── index.html
│   ├── preload/           # Electron preload scripts
│   │   └── index.js
│   ├── services/          # Core services
│   │   ├── ffmpeg-service.js
│   │   ├── whisper-service.js
│   │   └── chunk-service.js
│   └── i18n/              # Internationalization
│       ├── index.js
│       └── locales/
├── assets/                # Static assets
├── package.json
├── vite.config.js
└── README.md
```

## 🔧 Configuration

The application automatically detects installed dependencies and configures optimal settings. You can customize:

- **Whisper Model**: Choose from available models (base, small, medium, large, large-v2, large-v3)
- **Language**: Set the speech recognition language
- **Audio Speed**: Adjust audio speed (0.5x to 2.0x) for improved recognition accuracy
- **Quality**: Adjust processing quality vs. speed
- **Output Format**: Select TXT, SRT, or both
- **Chunking**: Configure chunk size for large files

## 🔒 Privacy & Security

This application prioritizes your privacy:

- **Local Processing**: All video and audio processing happens entirely on your device
- **No Cloud Uploads**: Your files never leave your computer
- **No Data Collection**: We don't collect any usage data or telemetry
- **Secure File Handling**: Temporary files are cleaned up automatically

## 🌐 Supported Formats

### Input Video Formats
- MP4, AVI, MOV, MKV, WMV, FLV, WEBM
- Any format supported by FFmpeg

### Output Formats
- **TXT**: Plain text transcription
- **SRT**: SubRip subtitle format with timestamps

### Languages
- 99+ languages supported by Whisper
- Auto-detection available
- Optimized for English, Spanish, French, German, Italian, Portuguese, Dutch, Russian, Arabic, Chinese, Japanese, Korean

## ⚡ Performance Tips

1. **Use Whisper.cpp** for better performance than Python Whisper
2. **Enable hardware acceleration** when available (Metal on macOS, CUDA on Windows/Linux)
3. **Adjust audio speed** for better accuracy:
   - Use 0.5x for fast speech or difficult audio
   - Use 1.0x for normal speech
   - Use higher speeds only for slow speech
4. **Choose appropriate model size**:
   - `base`: Fastest, good for real-time
   - `small`: Good balance of speed and accuracy
   - `medium`: Better accuracy, moderate speed
   - `large`: Best accuracy, slower processing
5. **For large files**: Automatic chunking optimizes memory usage

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 🐛 Troubleshooting

### Common Issues

**"FFmpeg not found"**
- Ensure FFmpeg is installed and available in your PATH
- Try reinstalling FFmpeg using your system's package manager

**"Whisper not found"**
- Install either OpenAI Whisper or Whisper.cpp
- For Whisper.cpp, make sure the binary is compiled and models are downloaded

**"Out of memory" errors**
- Try using a smaller Whisper model (base or small)
- Enable chunked processing for large files
- Close other applications to free up RAM

**Slow processing**
- Use Whisper.cpp instead of Python Whisper
- Enable hardware acceleration if available
- Use a smaller model for faster processing

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [OpenAI Whisper](https://github.com/openai/whisper) - Automatic speech recognition
- [Whisper.cpp](https://github.com/ggerganov/whisper.cpp) - High-performance inference
- [FFmpeg](https://ffmpeg.org/) - Video and audio processing
- [Electron](https://www.electronjs.org/) - Cross-platform desktop apps
- [React](https://reactjs.org/) - UI framework
- [Tailwind CSS](https://tailwindcss.com/) - Styling

## 📈 Recent Improvements

### 🔤 Enhanced Korean Character Support (Latest Update)

We've significantly improved Korean character handling throughout the application:

#### **🔍 Root Cause Analysis**
- **Issue**: While Whisper engines correctly recognized Korean text, the final SRT/TXT files showed garbled Korean characters
- **Cause**: Encoding inconsistencies between Whisper output (UTF-8 without BOM) and app's file saving process (UTF-8 with BOM)
- **Solution**: Comprehensive encoding pipeline overhaul with legacy compatibility

#### **✅ Key Fixes Implemented**

1. **Real CP949 Support**: Added actual CP949 encoding using `iconv-lite` (previously only showed warnings)
2. **BOM Duplicate Prevention**: Smart detection prevents multiple BOM additions when re-processing files
3. **Explicit UTF-8 Encoding**: All file reads now explicitly specify UTF-8 encoding to eliminate platform dependencies
4. **Enhanced Encoding Detection**: New utility functions for automatic encoding detection and safe text conversion
5. **Improved Error Handling**: Better fallback mechanisms for encoding failures

#### **🔧 Technical Details**

- **Files Modified**: 
  - `src/utils/encoding-utils.js` - Core encoding logic improvements
  - `src/services/engines/WhisperCliEngine.js` - Explicit UTF-8 file reading
  - `src/services/engines/WhisperPythonEngine.js` - Explicit UTF-8 file reading
- **New Dependencies**: Added `iconv-lite` for robust multi-encoding support
- **Backward Compatibility**: All changes maintain existing functionality while adding new capabilities

#### **📊 Validation Results**

- ✅ UTF-8 BOM encoding: 56 bytes (with BOM detection)
- ✅ UTF-8 encoding: 53 bytes (without BOM)
- ✅ CP949 encoding: 37 bytes (legacy compatibility)
- ✅ BOM duplicate prevention: Same file size on re-encoding
- ✅ Multi-format support: SRT files with proper CRLF line endings

This update ensures Korean text displays correctly across all platforms and legacy applications while maintaining modern UTF-8 standards.

---

**Made with ❤️ for the open source community**
