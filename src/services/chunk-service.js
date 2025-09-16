const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');

/**
 * 긴 오디오 파일을 청크 단위로 분할하여 처리하는 서비스
 * 
 * 주요 기능:
 * - 긴 오디오 파일을 10분 단위로 자동 분할
 * - 각 청크를 순차적으로 Whisper로 처리
 * - 타임스탬프를 올바르게 계산하여 결과 병합
 * - 실패한 청크에 대한 재시도 메커니즘
 * - 메모리 효율적인 처리
 */
class ChunkService {
  constructor(ffmpegService, whisperService) {
    this.ffmpegService = ffmpegService;
    this.whisperService = whisperService;
    this.currentSession = null;
    this.isProcessing = false;
    this.progressCallback = null;
    this.abortController = null;
    
    // 청크 설정 (GitHub issue #2755 분석: 15-20분 이후 hallucination 발생 패턴)
    this.config = {
      chunkDurationSeconds: 120, // 2분 = 120초 (hallucination loop 방지를 위해 더 단축)
      overlapSeconds: 3,         // 청크 간 3초 겹침 (문맥 손실 방지 강화)
      maxRetries: 3,             // 실패한 청크 최대 재시도 횟수
      tempDirectory: 'chunks'    // 임시 청크 저장 디렉토리
    };
  }

  /**
   * 긴 오디오 파일을 청크로 분할하여 전체 음성 인식 수행
   * @param {string} audioPath - 입력 오디오 파일 경로
   * @param {Object} options - 인식 옵션
   * @param {Function} onProgress - 진행률 콜백 함수
   * @returns {Promise<Object>} 통합된 인식 결과
   */
  async processLongAudio(audioPath, options = {}, onProgress = null) {
    this._validateInputs(audioPath);
    
    if (this.isProcessing) {
      throw new Error('다른 청크 처리 작업이 진행 중입니다.');
    }

    this.isProcessing = true;
    this.progressCallback = onProgress;
    this.abortController = new AbortController();
    
    // 고유한 세션 ID 생성
    this.currentSession = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    try {
      // 1단계: 오디오 정보 확인
      const audioInfo = await this.ffmpegService.getVideoInfo(audioPath);
      const totalDuration = audioInfo.duration;
      
      this._reportProgress(5, 'analyzing', `오디오 분석 완료: ${this._formatDuration(totalDuration)}`);
      
      // 2단계: 청크 분할 필요성 판단
      if (totalDuration <= this.config.chunkDurationSeconds) {
        this._reportProgress(10, 'single_file', '단일 파일로 처리 가능, 직접 처리합니다.');
        return await this._processSingleFile(audioPath, options);
      }
      
      // 3단계: 청크 분할 계획 수립
      const chunks = this._planChunks(totalDuration);
      this._reportProgress(15, 'planning', `${chunks.length}개 청크로 분할 예정`);
      
      // 4단계: 임시 디렉토리 준비
      const tempDir = await this._prepareTempDirectory(audioPath);
      
      // 5단계: 청크 분할 실행
      const chunkFiles = await this._splitIntoChunks(audioPath, chunks, tempDir);
      this._reportProgress(40, 'chunks_created', `${chunkFiles.length}개 청크 생성 완료`);
      
      // 6단계: 각 청크 순차 처리
      const chunkResults = await this._processChunksSequentially(chunkFiles, chunks, options);
      this._reportProgress(85, 'transcription_done', '모든 청크 음성 인식 완료');
      
      // 7단계: 결과 병합
      const mergedResult = await this._mergeChunkResults(chunkResults, totalDuration);
      this._reportProgress(95, 'merging', '결과 병합 완료');
      
      // 8단계: 정리
      await this._cleanupTempFiles(tempDir);
      this._reportProgress(100, 'completed', `총 ${chunks.length}개 청크 처리 완료`);
      
      return mergedResult;

    } catch (error) {
      // 오류 발생시 정리
      await this._cleanupOnError();
      throw new Error(`청크 처리 실패: ${error.message}`);
    } finally {
      this._resetState();
    }
  }

  /**
   * 청크 분할 계획 수립
   * @param {number} totalDuration - 전체 오디오 길이 (초)
   * @returns {Array} 청크 정보 배열
   */
  _planChunks(totalDuration) {
    const chunks = [];
    const chunkDuration = this.config.chunkDurationSeconds;
    const overlap = this.config.overlapSeconds;
    
    let currentStart = 0;
    let chunkIndex = 0;
    
    while (currentStart < totalDuration) {
      const chunkEnd = Math.min(currentStart + chunkDuration, totalDuration);
      const actualDuration = chunkEnd - currentStart;
      
      chunks.push({
        index: chunkIndex,
        startTime: currentStart,
        endTime: chunkEnd,
        duration: actualDuration,
        // 타임스탬프 오프셋: 오버랩을 제거한 후 실제 컨텐츠의 원본 오디오 내 시작 위치
        timestampOffset: chunkIndex === 0 ? 0 : currentStart + overlap
      });
      
      chunkIndex++;
      // 다음 청크는 겹침을 고려하여 시작
      const nextStart = chunkEnd - overlap;
      
      // 무한 루프 방지: 진행이 없으면 중단
      if (nextStart <= currentStart) {
        currentStart = chunkEnd;
      } else {
        currentStart = nextStart;
      }
      
      // 마지막 청크에 도달하면 중단
      if (currentStart >= totalDuration) {
        break;
      }
    }
    
    return chunks;
  }

  /**
   * 오디오 파일을 청크로 분할
   * @param {string} audioPath - 원본 오디오 파일 경로
   * @param {Array} chunks - 청크 계획
   * @param {string} tempDir - 임시 디렉토리
   * @returns {Promise<Array>} 생성된 청크 파일 경로들
   */
  async _splitIntoChunks(audioPath, chunks, tempDir) {
    const chunkFiles = [];
    
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const chunkFileName = `chunk_${chunk.index.toString().padStart(3, '0')}.wav`;
      const chunkPath = path.join(tempDir, chunkFileName);
      
      try {
        await this.ffmpegService.extractAudio(audioPath, chunkPath, {
          format: 'wav',
          sampleRate: 16000,
          channels: 1,
          startTime: chunk.startTime,
          duration: chunk.duration
        });
        
        chunkFiles.push({
          path: chunkPath,
          index: chunk.index,
          timestampOffset: chunk.timestampOffset,
          duration: chunk.duration
        });
        
        // 진행률 업데이트
        const progress = 20 + (i + 1) / chunks.length * 20; // 20-40% 구간
        this._reportProgress(progress, 'splitting', `청크 ${i + 1}/${chunks.length} 생성 완료`);
        
      } catch (error) {
        throw new Error(`청크 ${chunk.index} 분할 실패: ${error.message}`);
      }
    }
    
    return chunkFiles;
  }

  /**
   * 각 청크를 순차적으로 처리
   * @param {Array} chunkFiles - 청크 파일 정보
   * @param {Array} chunks - 원본 청크 계획
   * @param {Object} options - Whisper 옵션
   * @returns {Promise<Array>} 처리 결과 배열
   */
  async _processChunksSequentially(chunkFiles, chunks, options) {
    const results = [];
    const totalChunks = chunkFiles.length;
    
    for (let i = 0; i < chunkFiles.length; i++) {
      const chunkFile = chunkFiles[i];
      let retryCount = 0;
      let chunkResult = null;
      
      // 재시도 로직
      while (retryCount < this.config.maxRetries && !chunkResult) {
        try {
          this._reportProgress(
            40 + (i * 45) / totalChunks, 
            'transcribing', 
            `청크 ${i + 1}/${totalChunks} 음성 인식 중... ${retryCount > 0 ? `(재시도 ${retryCount})` : ''}`
          );
          
          // Whisper로 청크 처리
          chunkResult = await this.whisperService.transcribeAudio(chunkFile.path, options, (progress) => {
            // 청크별 진행률을 전체 진행률로 변환
            const chunkProgress = 40 + (i + progress.progress / 100) * 45 / totalChunks;
            this._reportProgress(chunkProgress, 'transcribing', progress.message);
          });
          
          // 타임스탬프 오프셋 적용 (오버랩 제거 포함)
          if (chunkResult.segments) {
            const overlapToRemove = chunkFile.index === 0 ? 0 : this.config.overlapSeconds;
            chunkResult.segments = this._adjustTimestamps(
              chunkResult.segments, 
              chunkFile.timestampOffset,
              overlapToRemove
            );
          }
          
          results.push({
            index: chunkFile.index,
            result: chunkResult,
            timestampOffset: chunkFile.timestampOffset,
            success: true
          });
          
        } catch (error) {
          retryCount++;
          console.warn(`청크 ${chunkFile.index} 처리 실패 (시도 ${retryCount}): ${error.message}`);
          
          if (retryCount >= this.config.maxRetries) {
            // 최대 재시도 횟수 초과시 빈 결과로 추가
            results.push({
              index: chunkFile.index,
              result: null,
              error: error.message,
              success: false
            });
          }
        }
      }
    }
    
    return results;
  }

  /**
   * 청크 결과들을 하나로 병합
   * @param {Array} chunkResults - 청크 처리 결과들
   * @param {number} totalDuration - 전체 오디오 길이
   * @returns {Object} 병합된 최종 결과
   */
  async _mergeChunkResults(chunkResults, totalDuration) {
    const mergedText = [];
    const mergedSegments = [];
    let successfulChunks = 0;
    const totalChunks = chunkResults.length;
    
    // 성공한 청크들만 병합
    for (const chunkResult of chunkResults) {
      if (chunkResult.success && chunkResult.result) {
        if (chunkResult.result.text) {
          mergedText.push(chunkResult.result.text.trim());
        }
        
        if (chunkResult.result.segments) {
          mergedSegments.push(...chunkResult.result.segments);
        }
        
        successfulChunks++;
      } else {
        console.warn(`청크 ${chunkResult.index} 실패: ${chunkResult.error}`);
      }
    }
    
    // 세그먼트를 타임스탬프 순으로 정렬
    mergedSegments.sort((a, b) => a.start - b.start);
    
    // 타임스탬프 연속성 검증 (개발/디버깅용)
    this._validateTimestamps(mergedSegments);
    
    // 최종 결과 구성
    return {
      success: true,
      text: mergedText.join(' '),
      segments: mergedSegments,
      duration: totalDuration,
      chunksTotal: totalChunks,
      chunksSuccessful: successfulChunks,
      chunksFailed: totalChunks - successfulChunks,
      processingMethod: 'chunked'
    };
  }

  /**
   * 세그먼트의 타임스탬프에 오프셋 적용 (오버랩 제거 포함)
   * @param {Array} segments - 원본 세그먼트들
   * @param {number} offset - 적용할 오프셋 (초)
   * @param {number} overlapToRemove - 제거할 오버랩 시간 (초)
   * @returns {Array} 조정된 세그먼트들
   */
  _adjustTimestamps(segments, offset, overlapToRemove = 0) {
    return segments
      .filter(segment => segment.start >= overlapToRemove) // 오버랩 부분 세그먼트 제거
      .map(segment => ({
        ...segment,
        start: segment.start - overlapToRemove + offset,
        end: segment.end - overlapToRemove + offset
      }));
  }

  /**
   * 타임스탬프 연속성 검증 (개발/디버깅용)
   * @param {Array} segments - 검증할 세그먼트들
   */
  _validateTimestamps(segments) {
    if (segments.length === 0) return;
    
    const issues = [];
    
    for (let i = 0; i < segments.length - 1; i++) {
      const current = segments[i];
      const next = segments[i + 1];
      
      // 세그먼트 시작시간이 종료시간보다 늦은 경우
      if (current.start > current.end) {
        issues.push(`세그먼트 ${i}: 시작시간(${current.start}) > 종료시간(${current.end})`);
      }
      
      // 큰 간격 감지 (2초 이상)
      const gap = next.start - current.end;
      if (gap > 2.0) {
        issues.push(`세그먼트 ${i}-${i+1} 사이 큰 간격: ${gap.toFixed(2)}초`);
      }
      
      // 겹침 감지
      if (next.start < current.end) {
        const overlap = current.end - next.start;
        issues.push(`세그먼트 ${i}-${i+1} 겹침: ${overlap.toFixed(2)}초`);
      }
    }
    
    if (issues.length > 0) {
      console.warn('타임스탬프 검증 이슈 발견:', issues);
    } else {
      console.log(`타임스탬프 검증 통과: ${segments.length}개 세그먼트`);
    }
  }

  /**
   * 단일 파일 처리 (청크 분할이 불필요한 경우)
   * @param {string} audioPath - 오디오 파일 경로
   * @param {Object} options - 처리 옵션
   * @returns {Promise<Object>} 처리 결과
   */
  async _processSingleFile(audioPath, options) {
    const result = await this.whisperService.transcribeAudio(audioPath, options, (progress) => {
      // 10~95% 구간을 음성 인식에 할당
      const adjustedProgress = 10 + (progress.progress * 85) / 100;
      this._reportProgress(adjustedProgress, 'transcribing', progress.message);
    });
    
    return {
      ...result,
      processingMethod: 'single_file'
    };
  }

  /**
   * 임시 디렉토리 준비
   * @param {string} audioPath - 기준 오디오 파일 경로
   * @returns {Promise<string>} 생성된 임시 디렉토리 경로
   */
  async _prepareTempDirectory(audioPath) {
    const baseDir = path.dirname(audioPath);
    const tempDir = path.join(baseDir, this.config.tempDirectory, this.currentSession);
    
    try {
      await fs.mkdir(tempDir, { recursive: true });
      return tempDir;
    } catch (error) {
      throw new Error(`임시 디렉토리 생성 실패: ${error.message}`);
    }
  }

  /**
   * 임시 파일들 정리
   * @param {string} tempDir - 정리할 임시 디렉토리
   */
  async _cleanupTempFiles(tempDir) {
    try {
      if (fsSync.existsSync(tempDir)) {
        // 1단계: 디렉토리 내 모든 파일 삭제
        const files = await fs.readdir(tempDir);
        for (const file of files) {
          const filePath = path.join(tempDir, file);
          try {
            const stat = await fs.lstat(filePath);
            if (stat.isDirectory()) {
              // 하위 디렉토리는 재귀적으로 삭제
              await fs.rm(filePath, { recursive: true, force: true });
            } else {
              // 파일 삭제
              await fs.unlink(filePath);
            }
          } catch (fileError) {
            console.warn(`파일 삭제 실패 ${file}: ${fileError.message}`);
          }
        }
        
        // 2단계: 빈 디렉토리 삭제
        await fs.rmdir(tempDir);
        console.log(`[ChunkService] 임시 디렉토리 정리 완료: ${tempDir}`);
      }
    } catch (error) {
      console.warn(`임시 파일 정리 실패: ${error.message}`);
      // 강제 삭제 시도
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
        console.log(`[ChunkService] 강제 정리 완료: ${tempDir}`);
      } catch (forceError) {
        console.warn(`강제 정리도 실패: ${forceError.message}`);
      }
    }
  }

  /**
   * 오류 발생시 정리 작업
   */
  async _cleanupOnError() {
    if (this.currentSession) {
      // 세션별 임시 파일들 정리
      try {
        const tempPaths = [
          path.join(process.cwd(), this.config.tempDirectory, this.currentSession)
        ];
        
        for (const tempPath of tempPaths) {
          if (fsSync.existsSync(tempPath)) {
            await fs.rmdir(tempPath, { recursive: true });
          }
        }
      } catch (error) {
        console.warn(`오류 시 정리 실패: ${error.message}`);
      }
    }
  }

  /**
   * 진행률 보고
   * @param {number} progress - 진행률 (0-100)
   * @param {string} stage - 현재 단계
   * @param {string} message - 상태 메시지
   */
  _reportProgress(progress, stage, message) {
    if (this.progressCallback) {
      this.progressCallback({
        progress: Math.min(Math.max(progress, 0), 100),
        stage,
        message
      });
    }
  }

  /**
   * 상태 초기화
   */
  _resetState() {
    this.isProcessing = false;
    this.currentSession = null;
    this.progressCallback = null;
    this.abortController = null;
  }

  /**
   * 입력 검증
   * @param {string} audioPath - 검증할 오디오 파일 경로
   */
  _validateInputs(audioPath) {
    if (!audioPath || typeof audioPath !== 'string') {
      throw new Error('올바른 오디오 파일 경로가 필요합니다.');
    }
    
    if (!fsSync.existsSync(audioPath)) {
      throw new Error(`오디오 파일을 찾을 수 없습니다: ${audioPath}`);
    }
  }

  /**
   * 시간을 읽기 쉬운 형식으로 변환
   * @param {number} seconds - 초 단위 시간
   * @returns {string} 형식화된 시간 문자열
   */
  _formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}시간 ${minutes}분 ${secs}초`;
    } else if (minutes > 0) {
      return `${minutes}분 ${secs}초`;
    } else {
      return `${secs}초`;
    }
  }

  /**
   * 처리 취소
   */
  async cancelProcessing() {
    if (this.abortController) {
      this.abortController.abort();
    }
    
    if (this.isProcessing) {
      await this._cleanupOnError();
      this._resetState();
    }
  }
}

module.exports = ChunkService;
