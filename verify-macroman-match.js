/**
 * MacRoman 인코딩 오해석 정확도 검증
 */

const iconv = require('iconv-lite');

// 사용자가 제공한 깨진 텍스트
const userMojibake = "Ïûê, Ïó¨Îü¨Î∂ÑÎì§ Ïù¥Ï†ú Ïö∞Î¶¨ EBSÏùÑ";

// 원본 한국어 텍스트
const original = "자, 여러분들 이제 우리 EBS을 부탁해 쇼츠";

console.log("🔬 MacRoman 인코딩 오해석 정확도 검증\n");

// 1. UTF-8 BOM 있는 경우 MacRoman으로 해석
const utf8WithBom = Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(original, 'utf8')]);
const macRomanResult = iconv.decode(utf8WithBom, 'macroman');

console.log("📤 원본 텍스트:");
console.log(`"${original}"`);
console.log("\n📥 사용자 제공 깨진 텍스트:");
console.log(`"${userMojibake}"`);
console.log("\n🔄 UTF-8 BOM → MacRoman 해석 결과:");
console.log(`"${macRomanResult}"`);

// 2. 정확도 비교
function calculateSimilarity(str1, str2) {
    // 길이가 다르면 짧은 것을 기준으로
    const minLen = Math.min(str1.length, str2.length);
    let matches = 0;
    
    for (let i = 0; i < minLen; i++) {
        if (str1[i] === str2[i]) {
            matches++;
        }
    }
    
    return (matches / Math.max(str1.length, str2.length)) * 100;
}

const similarity = calculateSimilarity(userMojibake, macRomanResult);
console.log(`\n📊 유사도: ${similarity.toFixed(1)}%`);

// 3. 문자별 비교
console.log("\n🔍 문자별 상세 비교:");
const maxLen = Math.max(userMojibake.length, macRomanResult.length);
for (let i = 0; i < maxLen; i++) {
    const userChar = userMojibake[i] || '(없음)';
    const resultChar = macRomanResult[i] || '(없음)';
    const match = userChar === resultChar ? '✅' : '❌';
    
    console.log(`${i.toString().padStart(2)}: "${userChar}" vs "${resultChar}" ${match}`);
}

// 4. BOM 없는 UTF-8도 테스트
console.log("\n🔬 BOM 없는 UTF-8 → MacRoman 해석:");
const utf8NoBom = Buffer.from(original, 'utf8');
const macRomanNoBomResult = iconv.decode(utf8NoBom, 'macroman');
console.log(`"${macRomanNoBomResult}"`);

const similarityNoBom = calculateSimilarity(userMojibake, macRomanNoBomResult);
console.log(`📊 유사도 (BOM 없음): ${similarityNoBom.toFixed(1)}%`);

// 5. 다른 부분만 하이라이트
console.log("\n🎯 차이점 분석:");
if (similarity > 80) {
    console.log("✅ 매우 높은 유사도! MacRoman 오해석이 원인일 가능성 높음");
} else if (similarity > 50) {
    console.log("⚠️  어느 정도 유사. 추가 조사 필요");
} else {
    console.log("❌ 유사도 낮음. 다른 원인 조사 필요");
}

// 6. 복구 테스트
console.log("\n🔧 복구 시도:");
try {
    // MacRoman으로 인코딩한 후 UTF-8로 다시 디코딩 시도
    const macRomanEncoded = iconv.encode(userMojibake, 'macroman');
    const recovered = iconv.decode(macRomanEncoded, 'utf8');
    console.log(`복구된 텍스트: "${recovered}"`);
    
    const recoverySuccess = calculateSimilarity(original, recovered);
    console.log(`복구 성공률: ${recoverySuccess.toFixed(1)}%`);
} catch (error) {
    console.log(`복구 실패: ${error.message}`);
}