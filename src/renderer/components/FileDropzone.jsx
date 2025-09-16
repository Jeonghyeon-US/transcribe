import React, { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * 파일 드래그 앤 드롭 컴포넌트
 * 비디오 파일 선택을 위한 드롭존과 파일 브라우저 기능 제공
 */
function FileDropzone({ onFileSelect, selectedFile, disabled = false, acceptedFormats = [] }) {
  const { t } = useTranslation();
  const [isDragOver, setIsDragOver] = useState(false);
  const [dragCounter, setDragCounter] = useState(0);
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragIn = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter(prev => prev + 1);
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragOver(true);
    }
  };

  const handleDragOut = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter(prev => prev - 1);
    if (dragCounter - 1 === 0) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    setDragCounter(0);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      handleFileSelection(file);
      e.dataTransfer.clearData();
    }
  };

  const handleFileSelection = (file) => {
    console.log('=== 파일 검증 시작 ===');
    console.log('파일 정보:', file);
    console.log('acceptedFormats:', acceptedFormats);
    console.log('acceptedFormats 길이:', acceptedFormats.length);
    
    // 파일 형식 검증
    if (acceptedFormats.length > 0) {
      console.log('파일 형식 검증 수행');
      const fileExtension = file.name.split('.').pop().toLowerCase();
      console.log('파일 확장자:', fileExtension);
      console.log('허용된 형식:', acceptedFormats);
      
      if (!acceptedFormats.includes(fileExtension)) {
        console.log('파일 형식 검증 실패');
        alert(t('fileDropzone.errors.unsupportedFormat', { formats: acceptedFormats.join(', ') }));
        return;
      }
      console.log('파일 형식 검증 통과');
    } else {
      console.log('파일 형식 검증 생략 (acceptedFormats가 비어있음)');
    }

    // 파일 크기 검증 (2GB 제한)
    const maxSize = 2 * 1024 * 1024 * 1024; // 2GB
    console.log('파일 크기:', file.size, '바이트 (', Math.round(file.size / 1024 / 1024), 'MB)');
    console.log('최대 허용 크기:', maxSize, '바이트');
    
    if (file.size > maxSize) {
      console.log('파일 크기 검증 실패');
      alert(t('fileDropzone.errors.fileTooLarge'));
      return;
    }
    console.log('파일 크기 검증 통과');

    const fileData = {
      path: file.path || file.name, // 브라우저에서는 path가 없을 수 있음
      name: file.name,
      size: file.size,
      type: file.type || 'video'
    };
    
    console.log('onFileSelect 호출 준비:', fileData);
    onFileSelect(fileData);
    console.log('=== 파일 검증 완료 ===');
  };

  const handleBrowseClick = async () => {
    console.log('=== 파일 선택 시작 ===');
    console.log('Electron API 사용 가능:', !!window.electronAPI);
    console.log('Video API 사용 가능:', !!window.electronAPI?.video);
    console.log('SelectFile API 사용 가능:', !!window.electronAPI?.video?.selectFile);
    
    try {
      // Electron 환경이 아닌 경우 파일 입력 사용
      if (!window.electronAPI) {
        console.log('브라우저 환경: 파일 입력 다이얼로그 사용');
        fileInputRef.current?.click();
        return;
      }

      console.log('Electron 환경: IPC를 통한 파일 선택 시도');
      const result = await window.electronAPI.video.selectFile();
      console.log('파일 선택 결과:', result);
      
      if (result.success && !result.canceled) {
        console.log('파일 선택 성공, 파일 정보 조회 시도');
        
        // 파일 정보 가져오기 (preload API 사용)
        const statsResult = await window.electronAPI.video.getFileStats(result.filePath);
        console.log('파일 정보 조회 결과:', statsResult);
        
        if (statsResult.success) {
          const fileInfo = {
            path: result.filePath,
            name: result.filePath.split('/').pop(),
            size: statsResult.stats.size,
            type: 'video'
          };
          console.log('파일 정보 처리 완료:', fileInfo);
          handleFileSelection(fileInfo);
        } else {
          console.error('파일 정보 조회 실패:', statsResult.error);
          alert(t('fileDropzone.errors.cannotReadFile'));
        }
      } else {
        console.log('파일 선택 취소 또는 실패:', result);
      }
    } catch (error) {
      console.error('파일 선택 중 오류 발생:', error);
      console.error('오류 스택:', error.stack);
      alert(t('fileDropzone.errors.fileSelectionError'));
    }
    
    console.log('=== 파일 선택 종료 ===');
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="w-full">
      <div
        className={`
          relative border-2 border-dashed rounded-lg p-8 text-center transition-all duration-300
          ${selectedFile 
            ? 'border-green-500 bg-green-50' 
            : isDragOver 
              ? 'border-blue-500 bg-blue-50 scale-105' 
              : 'border-gray-300 bg-gray-50 hover:border-gray-400 hover:bg-gray-100'
          }
        `}
        onDragEnter={handleDragIn}
        onDragLeave={handleDragOut}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        {/* 드래그 오버레이 */}
        {isDragOver && (
          <div className="absolute inset-0 bg-blue-500 bg-opacity-10 rounded-lg flex items-center justify-center">
            <div className="text-blue-600 font-semibold text-lg">
              {t('fileDropzone.dragHere')}
            </div>
          </div>
        )}

        {selectedFile ? (
          // 선택된 파일 표시
          <div className="space-y-4">
            {/* 체크 아이콘 */}
            <div className="mb-4">
              <svg
                className="mx-auto h-16 w-16 text-green-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 48 48"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
                <circle
                  cx="24"
                  cy="24"
                  r="16"
                  stroke="currentColor"
                  strokeWidth={2}
                  fill="none"
                />
              </svg>
            </div>

            {/* 파일 정보 */}
            <div className="space-y-2">
              <p className="text-lg font-semibold text-green-700">
                {t('fileDropzone.fileSelected')}
              </p>
              <div className="bg-white rounded-lg p-4 border border-green-200">
                <p className="font-medium text-gray-900 mb-2">{selectedFile.name}</p>
                <div className="text-sm text-gray-600 space-y-1">
                  <p>{t('fileDropzone.size')}: {formatFileSize(selectedFile.size)}</p>
                  <p>{t('fileDropzone.format')}: {selectedFile.name.split('.').pop().toUpperCase()}</p>
                </div>
              </div>
            </div>

            {/* 다른 파일 선택 버튼 */}
            <button
              onClick={handleBrowseClick}
              className="inline-flex items-center px-4 py-2 border border-green-600 text-sm font-medium rounded-md text-green-600 bg-white hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 transition-colors"
            >
              {t('fileDropzone.selectDifferentFile')}
            </button>
          </div>
        ) : (
          // 기본 파일 선택 UI
          <div>
            {/* 파일 아이콘 */}
            <div className="mb-4">
              <svg
                className="mx-auto h-16 w-16 text-gray-400"
                stroke="currentColor"
                fill="none"
                viewBox="0 0 48 48"
              >
                <path
                  d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* 텍스트 안내 */}
            <div className="space-y-2">
              <p className="text-lg font-medium text-gray-900">
                {t('fileDropzone.title')}
              </p>
              <button
                onClick={handleBrowseClick}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
              >
                {t('fileDropzone.browseButton')}
              </button>
            </div>

            {/* 지원 형식 안내 */}
            <div className="mt-4 text-sm text-gray-500">
              <p>{t('fileDropzone.supportedFormats')}: {acceptedFormats.length > 0 ? acceptedFormats.join(', ') : 'MP4, AVI, MOV, MKV, WEBM 등'}</p>
              <p className="mt-1">{t('fileDropzone.maxFileSize')}</p>
            </div>
          </div>
        )}
      </div>

      {/* 숨겨진 파일 입력 */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept={acceptedFormats.length > 0 ? acceptedFormats.map(f => `.${f}`).join(',') : 'video/*'}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFileSelection(e.target.files[0]);
          }
        }}
      />
    </div>
  );
}

export default FileDropzone;
