/**
 * MacRoman 호환성 솔루션 테스트
 */

const { prepareFileContent, ENCODING_TYPES } = require('./src/utils/encoding-utils');

const testText = "자, 여러분들 이제 우리 EBS을 부탁해 쇼츠";

console.log("🧪 MacRoman 호환성 솔루션 테스트\n");

// 테스트 1: 기본 UTF-8 BOM
console.log("1️⃣ 기본 UTF-8 BOM:");
const defaultBuffer = prepareFileContent(testText, 'txt');
console.log(`   크기: ${defaultBuffer.length} bytes`);
console.log(`   BOM: ${defaultBuffer.subarray(0, 3).toString('hex') === 'efbbbf' ? '있음' : '없음'}`);
console.log(`   첫 20바이트: ${defaultBuffer.subarray(0, 20).toString('hex')}`);

// 테스트 2: MacRoman 호환 모드 (forceBom)
console.log("\n2️⃣ MacRoman 호환 모드:");
const macCompatBuffer = prepareFileContent(testText, 'txt', ENCODING_TYPES.UTF8_FORCE_BOM, { macRomanCompatible: true });
console.log(`   크기: ${macCompatBuffer.length} bytes`);
console.log(`   BOM: ${macCompatBuffer.subarray(0, 3).toString('hex') === 'efbbbf' ? '있음' : '없음'}`);
console.log(`   첫 20바이트: ${macCompatBuffer.subarray(0, 20).toString('hex')}`);

// 테스트 3: BOM 없는 UTF-8 (문제가 되는 경우)
console.log("\n3️⃣ BOM 없는 UTF-8 (문제 원인):");
const noBomBuffer = prepareFileContent(testText, 'txt', ENCODING_TYPES.UTF8);
console.log(`   크기: ${noBomBuffer.length} bytes`);
console.log(`   BOM: ${noBomBuffer.subarray(0, 3).toString('hex') === 'efbbbf' ? '있음' : '없음'}`);
console.log(`   첫 20바이트: ${noBomBuffer.subarray(0, 20).toString('hex')}`);

// 테스트 4: MacRoman 해석 시뮬레이션
console.log("\n4️⃣ MacRoman 오해석 시뮬레이션:");
const iconv = require('iconv-lite');
const macRomanMisread = iconv.decode(noBomBuffer, 'macroman');
console.log(`   원본: "${testText}"`);
console.log(`   오해석: "${macRomanMisread}"`);
console.log(`   매칭: ${macRomanMisread === "Ïûê, Ïó¨Îü¨Î∂ÑÎì§ Ïù¥Ï†ú Ïö∞Î¶¨ EBSÏùÑ" ? "✅ 완벽 매칭!" : "❌ 불일치"}`);

// 테스트 5: 솔루션 검증 - BOM 있는 파일은 MacRoman에서 어떻게 보이는지
console.log("\n5️⃣ 솔루션 검증 - BOM 포함 UTF-8을 MacRoman으로 해석:");
const bomMisread = iconv.decode(defaultBuffer, 'macroman');
console.log(`   BOM 포함 오해석: "${bomMisread}"`);
console.log(`   결과: ${bomMisread.startsWith('ÔªøÏ') ? '⚠️ 여전히 깨짐 (예상됨)' : '✅ 문제 해결'}`);

console.log("\n🎯 결론:");
console.log("- 문제 원인: BOM 없는 UTF-8 파일을 MacRoman으로 해석");
console.log("- 해결책: UTF-8 BOM 강제 추가로 명확한 인코딩 표시");
console.log("- 사용자 조치: macOS 앱의 인코딩 설정을 UTF-8로 변경 필요");
console.log("- 앱 옵션: 'MacRoman 호환성' 체크박스로 BOM 강제 추가");