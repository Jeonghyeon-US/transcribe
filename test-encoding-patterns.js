const { encodeText, ENCODING_TYPES } = require('./src/utils/encoding-utils');

// 터미널에서 확인된 완벽한 한글
const perfectKorean = '자, 여러분들 이제 우리 EBS을 부탁해 쇼츠';

// 사용자 제공 깨진 텍스트 (첫 부분만)
const userGarbled = 'Ïûê, Ïó¨Îü¨Î∂ÑÎì§ Ïù¥Ï†ú Ïö∞Î¶¨ EBSÏùÑ';

console.log('🔬 다양한 인코딩 오해석 패턴 테스트');

// UTF-8 BOM 버퍼 생성
const utf8BomBuffer = encodeText(perfectKorean, ENCODING_TYPES.UTF8_BOM);

console.log('\n📊 다양한 잘못된 해석 테스트:');

const interpretations = [
  { name: 'latin1', encoding: 'latin1' },
  { name: 'ascii', encoding: 'ascii' },
  { name: 'binary', encoding: 'binary' },
  { name: 'base64', encoding: 'base64' },
  { name: 'hex', encoding: 'hex' }
];

interpretations.forEach(({ name, encoding }) => {
  try {
    if (encoding === 'base64' || encoding === 'hex') {
      // base64, hex는 toString으로만 처리
      const result = utf8BomBuffer.toString(encoding);
      console.log(`${name.padEnd(8)}: ${result.substring(0, 50)}`);
    } else {
      const result = utf8BomBuffer.toString(encoding);
      console.log(`${name.padEnd(8)}: ${result.substring(0, 50)}`);
    }
  } catch (error) {
    console.log(`${name.padEnd(8)}: 오류 - ${error.message}`);
  }
});

// MacRoman, Windows-1252 등 다른 인코딩도 테스트
console.log('\n🌍 다른 문자 인코딩으로 해석:');
const iconv = require('iconv-lite');

const encodings = ['macroman', 'win1252', 'iso-8859-1', 'iso-8859-15'];

encodings.forEach(encoding => {
  try {
    if (iconv.encodingExists(encoding)) {
      const result = iconv.decode(utf8BomBuffer, encoding);
      console.log(`${encoding.padEnd(12)}: ${result.substring(0, 50)}`);
      
      // 사용자 텍스트와 유사한지 확인
      if (result.substring(0, 10).includes('Ï')) {
        console.log(`  ⭐ ${encoding}이 사용자 패턴과 유사할 수 있음!`);
      }
    }
  } catch (error) {
    console.log(`${encoding.padEnd(12)}: 오류 - ${error.message}`);
  }
});

console.log('\n사용자 제공:', userGarbled);
console.log('원본 텍스트:', perfectKorean);

// UTF-8 없이 (BOM 없는) UTF-8 테스트
console.log('\n🔬 BOM 없는 UTF-8 테스트:');
const utf8NoBomBuffer = encodeText(perfectKorean, ENCODING_TYPES.UTF8);

encodings.forEach(encoding => {
  try {
    if (iconv.encodingExists(encoding)) {
      const result = iconv.decode(utf8NoBomBuffer, encoding);
      console.log(`${encoding.padEnd(12)}: ${result.substring(0, 50)}`);
    }
  } catch (error) {
    console.log(`${encoding.padEnd(12)}: 오류`);
  }
});