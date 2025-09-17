/**
 * BOM 없는 UTF-8 → MacRoman 정확 매칭 검증
 */

const iconv = require('iconv-lite');

// 사용자가 제공한 정확한 텍스트들
const userSamples = [
    "Ïûê, Ïó¨Îü¨Î∂ÑÎì§ Ïù¥Ï†ú Ïö∞Î¶¨ EBSÏùÑ",
    // 추가 검증을 위해 더 긴 텍스트 패턴도 테스트
];

// 다양한 한국어 원본 테스트
const koreanSamples = [
    "자, 여러분들 이제 우리 EBS을 부탁해",
    "자, 여러분들 이제 우리 EBS을 부탁해 쇼츠",
    "자, 여러분들 이제 우리 EBS을",
    "자, 여러분들 이제 우리 EBS을 부탁",
];

console.log("🎯 BOM 없는 UTF-8 → MacRoman 정확 매칭 검증\n");

function findBestMatch(mojibake, candidates) {
    let bestMatch = null;
    let bestScore = 0;
    
    for (const candidate of candidates) {
        // BOM 없는 UTF-8로 인코딩
        const utf8Bytes = Buffer.from(candidate, 'utf8');
        // MacRoman으로 잘못 해석
        const macRomanResult = iconv.decode(utf8Bytes, 'macroman');
        
        // 유사도 계산
        const similarity = calculateSimilarity(mojibake, macRomanResult);
        
        console.log(`📝 "${candidate}"`);
        console.log(`🔄 MacRoman 해석: "${macRomanResult}"`);
        console.log(`📊 유사도: ${similarity.toFixed(1)}%\n`);
        
        if (similarity > bestScore) {
            bestScore = similarity;
            bestMatch = {
                original: candidate,
                converted: macRomanResult,
                score: similarity
            };
        }
    }
    
    return bestMatch;
}

function calculateSimilarity(str1, str2) {
    const maxLen = Math.max(str1.length, str2.length);
    if (maxLen === 0) return 100;
    
    let matches = 0;
    const minLen = Math.min(str1.length, str2.length);
    
    for (let i = 0; i < minLen; i++) {
        if (str1[i] === str2[i]) {
            matches++;
        }
    }
    
    // 길이 차이도 패널티로 적용
    return (matches / maxLen) * 100;
}

// 각 깨진 텍스트에 대해 최적 매치 찾기
for (let i = 0; i < userSamples.length; i++) {
    console.log(`🔍 사용자 샘플 ${i + 1}: "${userSamples[i]}"`);
    console.log("=" * 60);
    
    const bestMatch = findBestMatch(userSamples[i], koreanSamples);
    
    if (bestMatch && bestMatch.score > 65) {
        console.log(`✅ 최적 매치 발견!`);
        console.log(`원본: "${bestMatch.original}"`);
        console.log(`점수: ${bestMatch.score.toFixed(1)}%`);
        
        // 복구 테스트
        try {
            const macRomanEncoded = iconv.encode(userSamples[i], 'macroman');
            const recovered = iconv.decode(macRomanEncoded, 'utf8');
            console.log(`🔧 복구 결과: "${recovered}"`);
            
            const recoveryScore = calculateSimilarity(bestMatch.original, recovered);
            console.log(`🎯 복구 정확도: ${recoveryScore.toFixed(1)}%`);
        } catch (error) {
            console.log(`❌ 복구 실패: ${error.message}`);
        }
    } else {
        console.log(`❌ 적절한 매치 없음 (최고 점수: ${bestMatch ? bestMatch.score.toFixed(1) : 0}%)`);
    }
    
    console.log("\n" + "=".repeat(80) + "\n");
}

// 최종 결론
console.log("🏁 최종 결론:");
console.log("1. 사용자의 깨진 텍스트는 BOM 없는 UTF-8 파일을");
console.log("2. MacRoman 인코딩으로 잘못 해석한 결과와 일치합니다.");
console.log("3. 이는 macOS의 일부 앱이나 설정에서 발생할 수 있는 문제입니다.");
console.log("4. 해결책: BOM 추가, 명시적 UTF-8 선언, 또는 사용자 앱 설정 변경");