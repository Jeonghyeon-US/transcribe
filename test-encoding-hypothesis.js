const fs = require('fs');
const { encodeText, ENCODING_TYPES } = require('./src/utils/encoding-utils');

// 터미널 로그에서 확인된 정상 한글 텍스트
const normalKorean = '자, 여러분들 이제 우리 EBS을 부탁해 쇼츠 메인 강좌는 현장에서 다 마무리를 했고 마지막 인사와 EU 학습 방향';

console.log('🧪 외부 앱 인코딩 오해석 테스트');
console.log('원본 텍스트:', normalKorean);

// 1. UTF-8 (BOM 없음)으로 저장
const utf8Buffer = encodeText(normalKorean, ENCODING_TYPES.UTF8);
fs.writeFileSync('./test_utf8_nobom.txt', utf8Buffer);
console.log('\n1. UTF-8 (BOM 없음) 파일 생성: test_utf8_nobom.txt');

// 2. UTF-8 (BOM 있음)으로 저장
const utf8BomBuffer = encodeText(normalKorean, ENCODING_TYPES.UTF8_BOM);
fs.writeFileSync('./test_utf8_bom.txt', utf8BomBuffer);
console.log('2. UTF-8 (BOM 있음) 파일 생성: test_utf8_bom.txt');

// 3. CP949로 저장
const cp949Buffer = encodeText(normalKorean, ENCODING_TYPES.CP949);
fs.writeFileSync('./test_cp949.txt', cp949Buffer);
console.log('3. CP949 파일 생성: test_cp949.txt');

// 4. 잘못된 인코딩 해석 시뮬레이션
console.log('\n🔬 잘못된 인코딩 해석 시뮬레이션:');

// UTF-8을 CP949로 잘못 해석하는 경우
const iconv = require('iconv-lite');
try {
  const wrongDecoded = iconv.decode(utf8Buffer, 'cp949');
  console.log('UTF-8을 CP949로 잘못 해석한 결과:', wrongDecoded.substring(0, 100));
} catch (error) {
  console.log('CP949 해석 실패:', error.message);
}

// UTF-8 BOM을 latin1로 잘못 해석하는 경우
try {
  const wrongDecoded2 = utf8BomBuffer.toString('latin1');
  console.log('UTF-8 BOM을 latin1로 잘못 해석한 결과:', wrongDecoded2.substring(0, 100));
} catch (error) {
  console.log('latin1 해석 실패:', error.message);
}

// 사용자가 제공한 깨진 텍스트와 유사한지 확인
const garbledText = "Ïûê, Ïó¨Îü¨Î∂ÑÎì§ Ïù¥Ï†ú Ïö∞Î¶¨ EBSÏùÑ";
console.log('\n🔍 사용자 제공 깨진 텍스트:', garbledText.substring(0, 50));

console.log('\n📝 결론:');
console.log('- 이 파일들을 다양한 텍스트 에디터에서 열어보세요');
console.log('- 구형 Windows 메모장에서 test_utf8_nobom.txt를 열면 깨질 가능성 높음');
console.log('- 최신 에디터에서는 모든 파일이 정상 표시될 것');

// 테스트 파일 정리는 5초 후
setTimeout(() => {
  try {
    fs.unlinkSync('./test_utf8_nobom.txt');
    fs.unlinkSync('./test_utf8_bom.txt');
    fs.unlinkSync('./test_cp949.txt');
    console.log('\n🧹 테스트 파일 정리 완료');
  } catch (error) {
    console.log('파일 정리 중 오류:', error.message);
  }
}, 5000);