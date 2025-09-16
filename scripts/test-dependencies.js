const DependencyChecker = require('../src/main/dependency-checker');

async function testDependencyChecker() {
  console.log('🔍 의존성 체크 테스트 시작...\n');
  
  const checker = new DependencyChecker();
  
  try {
    const result = await checker.checkAllDependencies();
    
    console.log('📊 체크 결과:');
    console.log(`전체 상태: ${result.success ? '✅ 성공' : '❌ 실패'}\n`);
    
    console.log('🔧 개별 체크 결과:');
    for (const [name, check] of Object.entries(result.checks)) {
      const status = check.status === 'available' ? '✅' : '❌';
      const version = check.version ? `(${check.version})` : '';
      const path = check.path ? `[${check.path}]` : '';
      
      console.log(`  ${status} ${name}: ${check.status} ${version} ${path}`);
      if (check.error) {
        console.log(`    오류: ${check.error}`);
      }
    }
    
    if (result.recommendations.length > 0) {
      console.log('\n💡 설치 권장사항:');
      result.recommendations.forEach((rec, index) => {
        console.log(`\n${index + 1}. ${rec.title}`);
        console.log(`   ${rec.description}`);
        rec.solutions.forEach(solution => {
          console.log(`   ${solution.platform}: ${solution.command}`);
        });
      });
    }
    
    console.log('\n🖥️  시스템 정보:');
    const systemInfo = checker.getSystemInfo();
    console.log(`  플랫폼: ${systemInfo.platform}`);
    console.log(`  아키텍처: ${systemInfo.arch}`);
    console.log(`  Node.js: ${systemInfo.nodeVersion}`);
    
  } catch (error) {
    console.error('❌ 의존성 체크 중 오류 발생:', error);
  }
}

// 스크립트가 직접 실행되었을 때만 테스트 실행
if (require.main === module) {
  testDependencyChecker();
}

module.exports = testDependencyChecker;
