/**
 * 파일 인코딩 처리 유틸리티
 * Windows 호환성과 플레이어 호환성을 위한 인코딩 처리
 */

/**
 * UTF-8 BOM 바이트 배열
 */
const UTF8_BOM = Buffer.from([0xEF, 0xBB, 0xBF]);

/**
 * 지원되는 인코딩 타입
 */
const ENCODING_TYPES = {
  UTF8_BOM: 'utf8-bom',
  UTF8: 'utf8',
  CP949: 'cp949'
};

/**
 * 텍스트를 지정된 인코딩으로 인코딩
 * @param {string} text - 인코딩할 텍스트
 * @param {string} encoding - 인코딩 타입 ('utf8-bom', 'utf8', 'cp949')
 * @returns {Buffer} - 인코딩된 버퍼
 */
function encodeText(text, encoding = ENCODING_TYPES.UTF8_BOM) {
  if (!text) {
    return Buffer.alloc(0);
  }

  switch (encoding.toLowerCase()) {
    case ENCODING_TYPES.UTF8_BOM:
      return Buffer.concat([UTF8_BOM, Buffer.from(text, 'utf8')]);
    
    case ENCODING_TYPES.UTF8:
      return Buffer.from(text, 'utf8');
    
    case ENCODING_TYPES.CP949:
      // CP949 인코딩은 필요 시 iconv-lite로 구현 가능
      // 현재는 UTF-8로 fallback
      console.warn('CP949 인코딩은 아직 지원되지 않습니다. UTF-8로 저장합니다.');
      return Buffer.from(text, 'utf8');
    
    default:
      console.warn(`알 수 없는 인코딩: ${encoding}. UTF-8 BOM으로 저장합니다.`);
      return Buffer.concat([UTF8_BOM, Buffer.from(text, 'utf8')]);
  }
}

/**
 * SRT 형식에 적합한 개행 문자로 정규화
 * @param {string} content - 정규화할 SRT 내용
 * @returns {string} - CRLF로 정규화된 내용
 */
function normalizeSrtLineBreaks(content) {
  if (!content) return '';
  
  // 모든 \r?\n을 \r\n으로 변환 (Windows/플레이어 호환성)
  return content.replace(/\r?\n/g, '\r\n');
}

/**
 * 파일 형식에 따른 최적의 인코딩과 개행 처리
 * @param {string} content - 파일 내용
 * @param {string} format - 파일 형식 ('txt', 'srt', 'json')
 * @returns {Buffer} - 처리된 버퍼
 */
function prepareFileContent(content, format) {
  if (!content) {
    return Buffer.alloc(0);
  }

  let processedContent = content;

  // SRT 파일의 경우 CRLF 개행으로 정규화
  if (format.toLowerCase() === 'srt') {
    processedContent = normalizeSrtLineBreaks(content);
  }

  // 모든 형식에 UTF-8 BOM 적용 (Windows 호환성)
  return encodeText(processedContent, ENCODING_TYPES.UTF8_BOM);
}

/**
 * 버퍼가 UTF-8 BOM을 포함하는지 확인
 * @param {Buffer} buffer - 확인할 버퍼
 * @returns {boolean} - BOM 포함 여부
 */
function hasUtf8Bom(buffer) {
  if (!buffer || buffer.length < 3) {
    return false;
  }
  
  return buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF;
}

/**
 * 디버깅을 위한 인코딩 정보 로깅
 * @param {Buffer} buffer - 분석할 버퍼
 * @param {string} filename - 파일명 (로깅용)
 */
function logEncodingInfo(buffer, filename = '') {
  const hasBom = hasUtf8Bom(buffer);
  const size = buffer.length;
  const preview = buffer.toString('utf8', hasBom ? 3 : 0, Math.min(100, buffer.length));
  
  console.log(`📝 [인코딩] ${filename}`);
  console.log(`   - 크기: ${size} bytes`);
  console.log(`   - UTF-8 BOM: ${hasBom ? '있음' : '없음'}`);
  console.log(`   - 미리보기: ${preview}`);
}

module.exports = {
  ENCODING_TYPES,
  encodeText,
  normalizeSrtLineBreaks,
  prepareFileContent,
  hasUtf8Bom,
  logEncodingInfo
};