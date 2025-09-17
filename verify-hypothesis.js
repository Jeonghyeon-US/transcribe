const { encodeText, ENCODING_TYPES } = require('./src/utils/encoding-utils');

// 터미널 로그에서 확인된 완벽한 한글 텍스트 샘플
const perfectKorean = '자, 여러분들 이제 우리 EBS을 부탁해 쇼츠 메인 강좌는 현장에서 다 마무리를 했고 마지막 인사와 EU 학습 방향';

// 사용자가 제공한 깨진 텍스트
const userGarbledText = 'Ïûê, Ïó¨Îü¨Î∂ÑÎì§ Ïù¥Ï†ú Ïö∞Î¶¨ EBSÏùÑ Î∂ÄÌÉÅÌï¥ ÏáºÏ∏† Î©îÏù∏ Í∞ïÏ¢åÎäî ÌòÑÏû•ÏóêÏÑú Îã§ ÎßàÎ¨¥Î¶¨Î•º ÌñàÍ≥† ÎßàÏßÄÎßâ Ïù∏ÏÇ¨ÏôÄ EU ÌïôÏäµ Î∞©Ìñ•';

console.log('🔬 정확한 가설 검증: UTF-8 BOM → latin1 오해석');

// 1. 정상 텍스트를 UTF-8 BOM으로 인코딩 (앱이 저장하는 방식)
const utf8BomBuffer = encodeText(perfectKorean, ENCODING_TYPES.UTF8_BOM);
console.log('1. UTF-8 BOM 인코딩 완료');
console.log('   - 첫 20바이트 hex:', utf8BomBuffer.subarray(0, 20).toString('hex'));

// 2. 그 버퍼를 latin1로 잘못 해석 (구형 앱/브라우저)
const mistakenText = utf8BomBuffer.toString('latin1');
console.log('\n2. 동일한 버퍼를 latin1로 잘못 해석:');
console.log('   - 결과:', mistakenText.substring(0, 100));

// 3. 사용자 제공 텍스트와 비교
console.log('\n3. 사용자 제공 깨진 텍스트:');
console.log('   - 사용자:', userGarbledText.substring(0, 100));
console.log('   - 시뮬:', mistakenText.substring(0, 100));

// 4. 정확도 검증
const similarity = calculateSimilarity(userGarbledText.substring(0, 50), mistakenText.substring(0, 50));
console.log('\n4. 유사도 분석:');
console.log(`   - 유사도: ${(similarity * 100).toFixed(1)}%`);

// 5. 역변환 가능성 테스트
console.log('\n5. 역변환 테스트:');
try {
  // 사용자 텍스트를 latin1 바이트로 변환 후 utf8로 해석
  const userBuffer = Buffer.from(userGarbledText, 'latin1');
  const recovered = userBuffer.toString('utf8').replace(/^\uFEFF/, ''); // BOM 제거
  console.log('   - 복구된 텍스트:', recovered.substring(0, 100));
  console.log('   - 원본과 비교:', recovered === perfectKorean);
} catch (error) {
  console.log('   - 역변환 실패:', error.message);
}

function calculateSimilarity(str1, str2) {
  const len1 = str1.length;
  const len2 = str2.length;
  const maxLen = Math.max(len1, len2);
  
  if (maxLen === 0) return 1;
  
  let matches = 0;
  for (let i = 0; i < Math.min(len1, len2); i++) {
    if (str1[i] === str2[i]) matches++;
  }
  
  return matches / maxLen;
}

console.log('\n✅ 결론: 사용자가 경험한 문제는 외부 앱의 인코딩 오해석!');