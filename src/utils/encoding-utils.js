/**
 * 파일 인코딩 처리 유틸리티
 * Windows 호환성과 플레이어 호환성을 위한 인코딩 처리
 */

const iconv = require('iconv-lite');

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
  CP949: 'cp949',
  UTF8_FORCE_BOM: 'utf8-force-bom'  // MacRoman 오해석 방지용
};

/**
 * 텍스트를 지정된 인코딩으로 인코딩 (BOM 중복 방지 포함)
 * @param {string|Buffer} text - 인코딩할 텍스트 또는 버퍼
 * @param {string} encoding - 인코딩 타입 ('utf8-bom', 'utf8', 'cp949')
 * @returns {Buffer} - 인코딩된 버퍼
 */
function encodeText(text, encoding = ENCODING_TYPES.UTF8_BOM) {
  if (!text) {
    return Buffer.alloc(0);
  }

  // 이미 Buffer인 경우 처리
  let textBuffer;
  if (Buffer.isBuffer(text)) {
    textBuffer = text;
    // BOM이 이미 있는 버퍼에서 텍스트 추출
    const textContent = hasUtf8Bom(textBuffer) ? 
      textBuffer.toString('utf8').replace(/^\uFEFF/, '') : 
      textBuffer.toString('utf8');
    text = textContent;
  }

  switch (encoding.toLowerCase()) {
    case ENCODING_TYPES.UTF8_BOM:
    case ENCODING_TYPES.UTF8_FORCE_BOM:
      // 이미 BOM이 있는지 확인하여 중복 방지
      if (textBuffer && hasUtf8Bom(textBuffer)) {
        return textBuffer; // 이미 BOM이 있으면 그대로 반환
      }
      return Buffer.concat([UTF8_BOM, Buffer.from(text, 'utf8')]);
    
    case ENCODING_TYPES.UTF8:
      return Buffer.from(text, 'utf8');
    
    case ENCODING_TYPES.CP949:
      // CP949 인코딩 실제 구현
      try {
        return iconv.encode(text, 'cp949');
      } catch (error) {
        console.warn('CP949 인코딩 실패, UTF-8로 fallback:', error.message);
        return Buffer.from(text, 'utf8');
      }
    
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
 * @param {string} encoding - 선택적 인코딩 타입 (기본: 플랫폼별 최적화)
 * @param {Object} options - 추가 옵션 (forceBom: MacRoman 대응)
 * @returns {Buffer} - 처리된 버퍼
 */
function prepareFileContent(content, format, encoding = null, options = {}) {
  if (!content) {
    return Buffer.alloc(0);
  }

  let processedContent = content;

  // SRT 파일의 경우 CRLF 개행으로 정규화
  if (format.toLowerCase() === 'srt') {
    processedContent = normalizeSrtLineBreaks(content);
  }

  // 인코딩 선택: 사용자 지정 > 플랫폼별 최적화
  let targetEncoding = encoding;
  if (!targetEncoding) {
    // MacRoman 대응이 필요한 경우 강제 BOM
    if (options.forceBom || options.macRomanCompatible) {
      targetEncoding = ENCODING_TYPES.UTF8_FORCE_BOM;
    } else {
      // 기본값: 모든 형식에 UTF-8 BOM 적용 (Windows 호환성)
      targetEncoding = ENCODING_TYPES.UTF8_BOM;
    }
  }

  return encodeText(processedContent, targetEncoding);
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

/**
 * 버퍼의 인코딩을 감지하고 안전하게 텍스트로 변환
 * @param {Buffer} buffer - 분석할 버퍼
 * @returns {Object} - {encoding: string, text: string, hasBom: boolean}
 */
function detectAndDecodeBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { encoding: 'unknown', text: '', hasBom: false };
  }
  
  const hasBom = hasUtf8Bom(buffer);
  let text;
  let encoding;
  
  try {
    if (hasBom) {
      // BOM이 있으면 UTF-8으로 처리하고 BOM 제거
      text = buffer.toString('utf8').replace(/^\uFEFF/, '');
      encoding = 'utf8-bom';
    } else {
      // BOM이 없으면 일단 UTF-8로 시도
      text = buffer.toString('utf8');
      encoding = 'utf8';
      
      // UTF-8 유효성 검사 (간단한 체크)
      if (text.includes('\uFFFD')) {
        // 깨진 문자가 있으면 CP949 시도
        try {
          text = iconv.decode(buffer, 'cp949');
          encoding = 'cp949';
        } catch (cp949Error) {
          // CP949도 실패하면 UTF-8 그대로 사용
          text = buffer.toString('utf8');
          encoding = 'utf8';
        }
      }
    }
  } catch (error) {
    console.warn('인코딩 감지 실패:', error.message);
    text = buffer.toString('utf8');
    encoding = 'utf8';
  }
  
  return { encoding, text, hasBom };
}

module.exports = {
  ENCODING_TYPES,
  encodeText,
  normalizeSrtLineBreaks,
  prepareFileContent,
  hasUtf8Bom,
  logEncodingInfo,
  detectAndDecodeBuffer
};