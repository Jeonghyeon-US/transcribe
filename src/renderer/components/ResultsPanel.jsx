import { useState } from 'react';

/**
 * 결과 패널 컴포넌트
 * 변환 결과 텍스트 표시, 편집, 내보내기 기능 제공
 */
function ResultsPanel({ result, settings, onSave, onExport, onClose }) {
  // 🔍 디버깅: 전달받은 result 데이터 확인
  console.log('🔍 [ResultsPanel] 전달받은 result:', result);
  console.log('🔍 [ResultsPanel] result.text 타입:', typeof result?.text);
  console.log('🔍 [ResultsPanel] result.text 길이:', result?.text?.length);
  console.log('🔍 [ResultsPanel] result.text 첫 100자:', result?.text?.substring(0, 100));
  
  const [editableText, setEditableText] = useState(result?.text || '');
  
  // 🔍 디버깅: editableText state 확인
  console.log('🔍 [ResultsPanel] editableText 초기값:', editableText.substring(0, 100));
  const [isEditing, setIsEditing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');

  if (!result) {
    return null;
  }

  const handleSave = () => {
    onSave?.(editableText);
    setIsEditing(false);
  };

  const handleExport = async (format) => {
    try {
      const defaultName = result.inputPath 
        ? result.inputPath.split('/').pop().split('.')[0] 
        : 'transcription';
      
      const saveResult = await window.electronAPI.whisper.selectOutputFile(defaultName, format);
      
      if (saveResult.success && !saveResult.canceled) {
        onExport?.(editableText, saveResult.filePath, format, settings);
      }
    } catch (error) {
      console.error('내보내기 오류:', error);
      alert('내보내기 중 오류가 발생했습니다.');
    }
  };

  const handleSearch = () => {
    if (!searchTerm) return;
    
    const textArea = document.getElementById('result-text');
    const text = textArea.value;
    const index = text.toLowerCase().indexOf(searchTerm.toLowerCase());
    
    if (index !== -1) {
      textArea.focus();
      textArea.setSelectionRange(index, index + searchTerm.length);
    } else {
      alert('검색어를 찾을 수 없습니다.');
    }
  };

  const handleReplace = () => {
    if (!searchTerm || !replaceTerm) return;
    
    const newText = editableText.replace(
      new RegExp(searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'),
      replaceTerm
    );
    setEditableText(newText);
  };

  const handleReplaceAll = () => {
    if (!searchTerm || !replaceTerm) return;
    
    const newText = editableText.replace(
      new RegExp(searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'),
      replaceTerm
    );
    setEditableText(newText);
  };

  const formatDuration = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    } else {
      return `${minutes}:${secs.toString().padStart(2, '0')}`;
    }
  };

  const getWordCount = (text) => {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  const getCharacterCount = (text) => {
    return text.length;
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] mx-4 flex flex-col">
        {/* 헤더 */}
        <div className="flex justify-between items-center p-6 border-b border-gray-200">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">변환 결과</h3>
            <p className="text-sm text-gray-500 mt-1">
              언어: {result.language} | 모델: {result.model} | 형식: {result.format.toUpperCase()}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 본문 */}
        <div className="flex-1 overflow-hidden flex">
          {/* 메인 텍스트 영역 */}
          <div className="flex-1 flex flex-col">
            {/* 툴바 */}
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <div className="flex flex-wrap items-center gap-4">
                {/* 편집 토글 */}
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className={`px-3 py-1 text-sm font-medium rounded-md ${
                    isEditing 
                      ? 'bg-blue-600 text-white' 
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  {isEditing ? '편집 중' : '편집하기'}
                </button>

                {/* 저장 버튼 */}
                {isEditing && (
                  <button
                    onClick={handleSave}
                    className="px-3 py-1 text-sm font-medium text-green-600 bg-green-50 border border-green-200 rounded-md hover:bg-green-100"
                  >
                    저장
                  </button>
                )}

                {/* 내보내기 버튼들 */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleExport('txt')}
                    className="px-3 py-1 text-sm font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                  >
                    TXT 저장
                  </button>
                  <button
                    onClick={() => handleExport('srt')}
                    className="px-3 py-1 text-sm font-medium text-purple-600 bg-purple-50 border border-purple-200 rounded-md hover:bg-purple-100"
                  >
                    SRT 저장
                  </button>
                  <button
                    onClick={() => handleExport('json')}
                    className="px-3 py-1 text-sm font-medium text-gray-600 bg-gray-50 border border-gray-200 rounded-md hover:bg-gray-100"
                  >
                    JSON 저장
                  </button>
                </div>

                {/* 검색/바꾸기 */}
                <div className="flex items-center gap-2 ml-auto">
                  <input
                    type="text"
                    placeholder="검색..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="px-2 py-1 text-sm border border-gray-300 rounded-md w-32"
                  />
                  <button
                    onClick={handleSearch}
                    className="px-2 py-1 text-sm text-gray-600 hover:text-gray-800"
                  >
                    찾기
                  </button>
                </div>
              </div>

              {/* 바꾸기 입력 (검색어가 있을 때만 표시) */}
              {searchTerm && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="text"
                    placeholder="바꿀 내용..."
                    value={replaceTerm}
                    onChange={(e) => setReplaceTerm(e.target.value)}
                    className="px-2 py-1 text-sm border border-gray-300 rounded-md w-32"
                  />
                  <button
                    onClick={handleReplace}
                    className="px-2 py-1 text-sm text-blue-600 hover:text-blue-800"
                  >
                    바꾸기
                  </button>
                  <button
                    onClick={handleReplaceAll}
                    className="px-2 py-1 text-sm text-red-600 hover:text-red-800"
                  >
                    모두 바꾸기
                  </button>
                </div>
              )}
            </div>

            {/* 텍스트 영역 */}
            <div className="flex-1 p-6 overflow-auto">
              <textarea
                id="result-text"
                value={editableText}
                onChange={(e) => setEditableText(e.target.value)}
                readOnly={!isEditing}
                className={`w-full h-full resize-none border-none outline-none text-sm leading-relaxed ${
                  isEditing 
                    ? 'bg-white' 
                    : 'bg-gray-50 cursor-default'
                }`}
                style={{ minHeight: '400px' }}
              />
            </div>

            {/* 하단 정보 바 */}
            <div className="p-4 border-t border-gray-200 bg-gray-50">
              <div className="flex justify-between items-center text-sm text-gray-600">
                <div className="flex gap-6">
                  <span>단어 수: {getWordCount(editableText)}</span>
                  <span>문자 수: {getCharacterCount(editableText)}</span>
                  {result.duration && (
                    <span>지속시간: {formatDuration(result.duration)}</span>
                  )}
                </div>
                <div>
                  {result.outputPath && (
                    <span className="text-xs">
                      원본 파일: {result.outputPath.split('/').pop()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 사이드바 - 세그먼트 정보 (SRT 형식일 때) */}
          {result.segments && result.segments.length > 0 && (
            <div className="w-80 border-l border-gray-200 bg-gray-50">
              <div className="p-4 border-b border-gray-200">
                <h4 className="font-medium text-gray-900">타임스탬프</h4>
                <p className="text-sm text-gray-500 mt-1">
                  {result.segments.length}개 세그먼트
                </p>
              </div>
              <div className="overflow-auto" style={{ maxHeight: 'calc(100vh - 300px)' }}>
                {result.segments.map((segment, index) => (
                  <div
                    key={index}
                    className="p-3 border-b border-gray-200 hover:bg-white cursor-pointer"
                    onClick={() => {
                      const textArea = document.getElementById('result-text');
                      const text = textArea.value;
                      const segmentIndex = text.indexOf(segment.text);
                      if (segmentIndex !== -1) {
                        textArea.focus();
                        textArea.setSelectionRange(segmentIndex, segmentIndex + segment.text.length);
                      }
                    }}
                  >
                    <div className="text-xs text-gray-500 mb-1">
                      {formatDuration(segment.start)} → {formatDuration(segment.end)}
                    </div>
                    <div className="text-sm text-gray-800 line-clamp-3">
                      {segment.text}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ResultsPanel;
