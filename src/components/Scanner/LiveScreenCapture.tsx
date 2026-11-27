'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Camera, Play, Square, Activity, Sparkles, Settings2, ImagePlus, RotateCcw, Volume2, Volume1, VolumeX } from 'lucide-react';
import { ScanStatus, StudentData } from '@/types/student';
import { sound, SoundMode } from '@/lib/sound';

const ANALYZE_TIMEOUT_MS = 12000; // 12초 이상 응답이 없으면 자동 초기화
const UPLOAD_TIMEOUT_MS = 15000;

interface LiveScreenCaptureProps {
  onStudentDetected: (student: StudentData, rawImage: string) => void;
  userApiKey?: string;
  onRequireApiKey?: () => void;
}

export default function LiveScreenCapture({ onStudentDetected, userApiKey, onRequireApiKey }: LiveScreenCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('블루아카이브 화면 공유를 시작해주세요.');
  
  // 파라미터 제어
  const [diffThreshold, setDiffThreshold] = useState<number>(10); // 움직임 감지 임계값 (0~100)
  const [stabilizeDelay, setStabilizeDelay] = useState<number>(350); // 정지 유지 시간 (ms)
  const [currentDiff, setCurrentDiff] = useState<number>(0);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [recentCapture, setRecentCapture] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [analyzingElapsedSec, setAnalyzingElapsedSec] = useState<number>(0);
  const [soundMode, setSoundMode] = useState<SoundMode>('voice');
  const [soundVolume, setSoundVolume] = useState<number>(75);

  useEffect(() => {
    setSoundMode(sound.getMode());
    setSoundVolume(Math.round(sound.getVolume() * 100));
  }, []);

  const cycleSoundMode = () => {
    const next: SoundMode = soundMode === 'voice' ? 'sfx' : soundMode === 'sfx' ? 'mute' : 'voice';
    sound.setMode(next);
    setSoundMode(next);
  };

  // 내부 상태 추적용 Ref (클로저 스테일 현상 및 타이머 꼬임 방지)
  const streamRef = useRef<MediaStream | null>(null);
  const statusRef = useRef<ScanStatus>('idle');
  const isProcessingRef = useRef<boolean>(false);
  const diffThresholdRef = useRef<number>(diffThreshold);
  const stabilizeDelayRef = useRef<number>(stabilizeDelay);
  const prevFrameDataRef = useRef<Uint8ClampedArray | null>(null);
  const lastCapturedFrameDataRef = useRef<Uint8ClampedArray | null>(null);
  const stableStartTimeRef = useRef<number | null>(null);
  const hadMovementRef = useRef<boolean>(false);
  const isLoopRunningRef = useRef<boolean>(false);
  const activeAbortControllerRef = useRef<AbortController | null>(null);
  const captureGenerationRef = useRef<number>(0);

  useEffect(() => {
    diffThresholdRef.current = diffThreshold;
  }, [diffThreshold]);

  useEffect(() => {
    stabilizeDelayRef.current = stabilizeDelay;
  }, [stabilizeDelay]);

  const updateStatus = useCallback((nextStatus: ScanStatus, nextMessage: string) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
    setStatusMessage(nextMessage);
    if (nextStatus !== 'analyzing') {
      setAnalyzingElapsedSec(0);
    }
  }, []);

  const setProcessingState = useCallback((nextVal: boolean) => {
    isProcessingRef.current = nextVal;
    setIsProcessing(nextVal);
    setAnalyzingElapsedSec(0);
  }, []);

  // 분석 중 경과 시간 표시 (타임아웃 카운트다운 인지용)
  useEffect(() => {
    if (!isProcessing || status !== 'analyzing') {
      return;
    }
    const startedAt = Date.now();
    const timer = setInterval(() => {
      setAnalyzingElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [isProcessing, status]);

  // 분석/감지 파이프라인 강제 초기화 (타임아웃, 수동 리셋, 공유 중지 시 공용)
  const resetPipelineState = useCallback(
    (nextStatus?: ScanStatus, nextMessage?: string) => {
      captureGenerationRef.current += 1;
      if (activeAbortControllerRef.current) {
        activeAbortControllerRef.current.abort();
        activeAbortControllerRef.current = null;
      }
      setProcessingState(false);
      hadMovementRef.current = false;
      stableStartTimeRef.current = null;
      lastCapturedFrameDataRef.current = null;

      if (nextStatus && nextMessage) {
        updateStatus(nextStatus, nextMessage);
      }
    },
    [setProcessingState, updateStatus]
  );

  // 화면 공유 중지
  const stopCapture = useCallback(() => {
    resetPipelineState();
    const activeStream = streamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    isLoopRunningRef.current = false;
    prevFrameDataRef.current = null;
    updateStatus('idle', '화면 감지가 중지되었습니다.');
  }, [resetPipelineState, updateStatus]);

  // 1. 화면 공유 스트림 시작
  const startCapture = async () => {
    try {
      // 이전 세션의 잔여 요청/상태를 완전히 정리한 후 새 공유 시작
      resetPipelineState();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      prevFrameDataRef.current = null;

      const mediaStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'window',
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });

      streamRef.current = mediaStream;
      setStream(mediaStream);
      updateStatus('streaming', '화면 연결 완료! 학생 상세화면에서 [>] 버튼을 넘겨보세요.');

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }

      // 사용자가 브라우저 UI에서 '공유 중지'를 눌렀을 때 처리
      mediaStream.getVideoTracks()[0].onended = () => {
        stopCapture();
      };
    } catch (err: unknown) {
      console.error('화면 공유 실패:', err);
      resetPipelineState('error', '화면 공유가 취소되었거나 권한이 없습니다.');
    }
  };

  // 언마운트 시 진행 중인 요청 및 스트림 정리
  useEffect(() => {
    return () => {
      captureGenerationRef.current += 1;
      if (activeAbortControllerRef.current) {
        activeAbortControllerRef.current.abort();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // 2. 프레임 차이(Delta) 계산 함수 (160x90 초경량 샘플 캔버스 기반)
  const calculateFrameDelta = (
    currentData: Uint8ClampedArray,
    prevData: Uint8ClampedArray
  ): number => {
    let diffSum = 0;
    const len = currentData.length;
    // 4바이트(RGBA) 중 RGB만 계산, 성능을 위해 4픽셀마다 샘플링
    for (let i = 0; i < len; i += 16) {
      const r = Math.abs(currentData[i] - prevData[i]);
      const g = Math.abs(currentData[i + 1] - prevData[i + 1]);
      const b = Math.abs(currentData[i + 2] - prevData[i + 2]);
      diffSum += (r + g + b) / 3;
    }
    const sampleCount = len / 16;
    return diffSum / sampleCount; // 0 ~ 255 스케일
  };

  // 3. 고해상도 캡처 및 서버 전송 실행 (타임아웃 및 자동 초기화 지원)
  const triggerCapture = useCallback(
    async (capturedSampleFrame?: Uint8ClampedArray) => {
      if (!videoRef.current || !fullCanvasRef.current || isProcessingRef.current) return;

      if (!userApiKey) {
        updateStatus('error', 'Gemini API 키가 필요합니다! 상단의 [AI 키 설정]을 눌러 키를 입력해주세요.');
        if (onRequireApiKey) {
          onRequireApiKey();
        }
        return;
      }

      const video = videoRef.current;
      const canvas = fullCanvasRef.current;

      // 비전 AI 최적화: 가로 1280px 기준으로 리사이징하여 전송 용량을 80% 줄이고 속도를 대폭 향상
      const origWidth = video.videoWidth || 1280;
      const origHeight = video.videoHeight || 720;
      const targetWidth = Math.min(origWidth, 1280);
      const scale = targetWidth / origWidth;
      const targetHeight = Math.round(origHeight * scale);

      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
      const base64Image = canvas.toDataURL('image/jpeg', 0.78);

      const generation = ++captureGenerationRef.current;
      if (activeAbortControllerRef.current) {
        activeAbortControllerRef.current.abort();
      }
      const controller = new AbortController();
      activeAbortControllerRef.current = controller;

      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, ANALYZE_TIMEOUT_MS);

      setRecentCapture(base64Image);
      setProcessingState(true);
      updateStatus('analyzing', '정지 감지! 학생 데이터 분석 중...');
      sound.playTick();

      let shouldReturnToStreamingSoon = false;

      try {
        const res = await fetch('/api/analyze-frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            image: base64Image,
            userApiKey: userApiKey || undefined,
          }),
        });

        if (captureGenerationRef.current !== generation) return;

        const rawText = await res.text();
        let data: {
          success?: boolean;
          ignored?: boolean;
          needApiKey?: boolean;
          error?: string;
          detectedStudent?: StudentData;
        } = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          data = { success: false, error: `서버 응답 형식 오류 (${res.status})` };
        }

        if (captureGenerationRef.current !== generation) return;

        if (data.success && data.detectedStudent) {
          if (capturedSampleFrame) {
            lastCapturedFrameDataRef.current = new Uint8ClampedArray(capturedSampleFrame);
          }
          updateStatus('success', `[${data.detectedStudent.name}] 인식 완료!`);
          onStudentDetected(data.detectedStudent, base64Image);
          shouldReturnToStreamingSoon = true;
        } else if (data.ignored) {
          if (capturedSampleFrame) {
            lastCapturedFrameDataRef.current = new Uint8ClampedArray(capturedSampleFrame);
          }
          updateStatus('streaming', '상세 정보 화면이 아니어서 건너뛰었습니다.');
          shouldReturnToStreamingSoon = true;
        } else {
          // 실패 시 동일 화면 중복 방지 캐시를 비워 재시도(수동 찰칵/화면 재진입) 가능하게 함
          lastCapturedFrameDataRef.current = null;
          hadMovementRef.current = false;
          stableStartTimeRef.current = null;
          updateStatus(
            'error',
            `인식 실패: ${data.error || '학생 정보를 읽을 수 없습니다.'} — [수동 찰칵]으로 다시 찍거나 화면을 넘겨주세요.`
          );
          if (data.needApiKey && onRequireApiKey) {
            onRequireApiKey();
          }
        }
      } catch (err: unknown) {
        if (captureGenerationRef.current !== generation) return;

        lastCapturedFrameDataRef.current = null;
        hadMovementRef.current = false;
        stableStartTimeRef.current = null;

        if (timedOut) {
          updateStatus(
            'streaming',
            '응답 시간 초과(12초)로 분석이 초기화되었습니다. [수동 찰칵]을 누르거나 화면을 넘겨주세요.'
          );
        } else if (err instanceof Error && err.name === 'AbortError') {
          // 사용자가 직접 초기화 또는 공유 중지를 눌렀으므로 조용히 종료
          return;
        } else {
          console.error('분석 요청 에러:', err);
          updateStatus(
            'error',
            '서버 요청 중 오류가 발생했습니다. [수동 찰칵]으로 다시 찍거나 화면을 넘겨주세요.'
          );
        }
      } finally {
        clearTimeout(timeoutId);
        if (activeAbortControllerRef.current === controller) {
          activeAbortControllerRef.current = null;
        }
        if (captureGenerationRef.current === generation) {
          setProcessingState(false);
          if (shouldReturnToStreamingSoon) {
            setTimeout(() => {
              if (
                captureGenerationRef.current === generation &&
                streamRef.current?.active &&
                !isProcessingRef.current &&
                statusRef.current !== 'moving' &&
                statusRef.current !== 'stabilizing'
              ) {
                updateStatus('streaming', '대기 중: 다음 학생 화면으로 넘겨주세요.');
              }
            }, 450);
          }
        }
      }
    },
    [onStudentDetected, userApiKey, onRequireApiKey, setProcessingState, updateStatus]
  );

  // 이미지 파일을 가로 최대 1280px JPEG Base64로 리사이징
  const resizeImageFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const targetWidth = Math.min(img.width, 1280);
          const scale = targetWidth / img.width;
          const targetHeight = Math.round(img.height * scale);
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context error'));
            return;
          }
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = reject;
        img.src = e.target?.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  // 모바일/PC 스크린샷 다중 파일 업로드 분석
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (!userApiKey) {
      updateStatus('error', 'Gemini API 키가 필요합니다! 상단의 [AI 키 설정]을 눌러 키를 입력해주세요.');
      if (onRequireApiKey) onRequireApiKey();
      e.target.value = '';
      return;
    }

    const fileList = Array.from(files);
    const generation = ++captureGenerationRef.current;
    setProcessingState(true);
    updateStatus('analyzing', `스크린샷 분석 중... (0 / ${fileList.length})`);

    let successCount = 0;
    let skippedCount = 0;

    try {
      for (let i = 0; i < fileList.length; i++) {
        if (captureGenerationRef.current !== generation) break;

        const file = fileList[i];
        updateStatus('analyzing', `스크린샷 분석 중... (${i + 1} / ${fileList.length})`);

        const controller = new AbortController();
        activeAbortControllerRef.current = controller;
        const timeoutId = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);

        try {
          const base64Image = await resizeImageFile(file);
          setRecentCapture(base64Image);

          const res = await fetch('/api/analyze-frame', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              image: base64Image,
              userApiKey: userApiKey || undefined,
            }),
          });

          const data = await res.json();
          if (data.success && data.detectedStudent) {
            successCount++;
            sound.playTick();
            onStudentDetected(data.detectedStudent, base64Image);
          } else if (data.ignored) {
            skippedCount++;
          } else if (data.needApiKey && onRequireApiKey) {
            onRequireApiKey();
            break;
          }
        } catch (err) {
          console.error('이미지 업로드 분석 실패:', err);
        } finally {
          clearTimeout(timeoutId);
          if (activeAbortControllerRef.current === controller) {
            activeAbortControllerRef.current = null;
          }
        }
      }
    } finally {
      e.target.value = '';
      if (captureGenerationRef.current === generation) {
        setProcessingState(false);
        if (successCount > 0) {
          if (sound.getMode() === 'sfx') {
            sound.playSuccess();
          }
          updateStatus(
            'success',
            `업로드 분석 완료! 총 ${fileList.length}장 중 ${successCount}명 등록 완료` +
              (skippedCount > 0 ? ` (${skippedCount}장 건너뜀)` : '')
          );
        } else {
          updateStatus('error', '학생 상세 정보 화면을 찾지 못했습니다. 스크린샷을 확인해주세요.');
        }
      }
    }
  };

  // 4. 실시간 프레임 감지 루프 (스트림 변경 시에만 생성하여 안정화 타이머 유지)
  useEffect(() => {
    if (!stream || !videoRef.current) return;

    isLoopRunningRef.current = true;
    const sampleCanvas = sampleCanvasRef.current;
    if (!sampleCanvas) return;
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sampleCtx) return;

    const intervalId = setInterval(() => {
      if (!isLoopRunningRef.current || !videoRef.current || isProcessingRef.current) return;
      const video = videoRef.current;
      if (video.readyState < 2) return; // HAVE_CURRENT_DATA 이상

      // 160x90 크기로 다운샘플링하여 캔버스에 그리기
      sampleCanvas.width = 160;
      sampleCanvas.height = 90;
      sampleCtx.drawImage(video, 0, 0, 160, 90);

      const frameData = sampleCtx.getImageData(0, 0, 160, 90).data;

      if (!prevFrameDataRef.current) {
        prevFrameDataRef.current = new Uint8ClampedArray(frameData);
        return;
      }

      // 프레임 차이 계산
      const diff = calculateFrameDelta(frameData, prevFrameDataRef.current);
      setCurrentDiff(Math.round(diff * 10) / 10);
      prevFrameDataRef.current = new Uint8ClampedArray(frameData);

      const now = performance.now();

      // 화면이 움직이는 중 (스크롤 or 넘김 애니메이션)
      if (diff > diffThresholdRef.current) {
        hadMovementRef.current = true;
        stableStartTimeRef.current = null;
        if (statusRef.current !== 'analyzing' && statusRef.current !== 'moving') {
          updateStatus('moving', '화면 넘김 감지 중...');
        }
      } else {
        // 화면이 정지 상태임
        if (hadMovementRef.current) {
          // 화면이 움직였다가 방금 멈춘 경우
          if (!stableStartTimeRef.current) {
            stableStartTimeRef.current = now;
            updateStatus('stabilizing', '화면 멈춤 감지! 안정화 중...');
          } else {
            const elapsed = now - stableStartTimeRef.current;
            if (elapsed >= stabilizeDelayRef.current) {
              // 안정화 시간 경과 -> 중복 검사 후 캡처 트리거
              hadMovementRef.current = false;
              stableStartTimeRef.current = null;

              // 직전 캡처했던 프레임과의 차이 확인 (완전 동일한 화면 중복 방지)
              let duplicateDiff = 999;
              if (lastCapturedFrameDataRef.current) {
                duplicateDiff = calculateFrameDelta(frameData, lastCapturedFrameDataRef.current);
              }

              // 중복이 아니면 캡처 실행 (5 이상의 차이가 있어야 새 화면)
              if (duplicateDiff > 5) {
                triggerCapture(frameData);
              } else {
                updateStatus('streaming', '이미 인식된 동일한 화면입니다. 다음으로 넘겨주세요.');
              }
            }
          }
        }
      }
    }, 120); // 약 8fps로 감지 모니터링 (가볍고 빠름)

    return () => {
      clearInterval(intervalId);
      isLoopRunningRef.current = false;
    };
  }, [stream, triggerCapture, updateStatus]);

  return (
    <div className="ba-panel rounded-3xl overflow-hidden relative">
      {/* 인게임 '능력치 / 관측 단말' 네이비 상단 헤더 바 */}
      <div className="ba-navy-bar px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#3AC8FF]/20 text-[#59D4FF] border border-[#3AC8FF]/40 flex items-center justify-center">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              실시간 관측 스캐너
              <span className="transform -skew-x-10 px-2 py-0.5 rounded bg-[#FFE033] text-[#1A2B3C] text-[10px] font-ba-display italic font-black">
                <span className="inline-block skew-x-10">AUTO SCAN</span>
              </span>
            </h2>
            <p className="text-[11px] text-[#B8D4EE]">
              게임 화면을 연결한 뒤 상세창에서 화살표(&gt;)를 넘기면 자동으로 기록·음성 재생됩니다.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button
            onClick={cycleSoundMode}
            className={`ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
              soundMode === 'voice'
                ? 'border-[#3AC8FF]! text-[#0B77E0]!'
                : soundMode === 'sfx'
                ? 'text-[#B45309]!'
                : 'text-[#64748B]!'
            }`}
            title="클릭하여 전환: 캐릭터 획득 보이스 ➜ 기본 효과음 ➜ 음소거"
          >
            <span className="ba-unskew inline-flex items-center gap-1.5">
              {soundMode === 'voice' ? (
                <Volume2 className="w-3.5 h-3.5 text-[#128AFA]" />
              ) : soundMode === 'sfx' ? (
                <Volume1 className="w-3.5 h-3.5 text-[#D97706]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#64748B]" />
              )}
              <span>{soundMode === 'voice' ? '획득 보이스' : soundMode === 'sfx' ? '효과음만' : '음소거'}</span>
            </span>
          </button>

          <button
            onClick={() => setShowSettings(!showSettings)}
            className="ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
            title="감도 및 볼륨 설정"
          >
            <span className="ba-unskew inline-flex items-center gap-1">
              <Settings2 className="w-3.5 h-3.5 text-[#486581]" />
              <span className="hidden sm:inline">설정</span>
            </span>
          </button>

          <label
            className={`ba-skew-sub px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer border-[#6EE7B7]! text-[#047857]! ${
              isProcessing ? 'opacity-50 pointer-events-none' : ''
            }`}
            title="모바일/PC 갤러리에서 여러 장의 스크린샷을 선택하여 일괄 분석"
          >
            <span className="ba-unskew inline-flex items-center gap-1.5">
              <ImagePlus className="w-3.5 h-3.5 text-[#059669]" />
              <span>사진 업로드</span>
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileUpload}
              disabled={isProcessing}
              className="hidden"
            />
          </label>

          {!stream ? (
            <button
              onClick={startCapture}
              className="relative ba-skew-btn px-4 py-1.5 rounded-lg text-xs font-black cursor-pointer"
            >
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#FFE033] border border-white" />
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5 fill-current" />
                화면 공유 시작
              </span>
            </button>
          ) : (
            <button
              onClick={stopCapture}
              className="transform -skew-x-10 px-4 py-1.5 rounded-lg bg-[#FF4D6D] hover:bg-[#E63958] text-white border border-white font-extrabold text-xs shadow-sm transition cursor-pointer"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <Square className="w-3.5 h-3.5 fill-current" />
                공유 중지
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="p-5">
        {/* 설정 서브패널 */}
        {showSettings && (
          <div className="mb-4 p-4 rounded-2xl bg-[#F2F7FC] border border-[#D4E4F4] text-xs text-[#334E68] grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="flex justify-between mb-1 font-bold">
                <span>움직임 감지 임계값</span>
                <span className="font-mono text-[#128AFA] font-black">{diffThreshold}</span>
              </div>
              <input
                type="range"
                min="3"
                max="30"
                value={diffThreshold}
                onChange={(e) => setDiffThreshold(Number(e.target.value))}
                className="w-full accent-[#128AFA] cursor-pointer"
              />
              <p className="text-[11px] text-[#627D98] mt-1">
                값이 낮을수록 작은 화면 변화에도 반응합니다.
              </p>
            </div>

            <div>
              <div className="flex justify-between mb-1 font-bold">
                <span>정지 안정화 대기 시간</span>
                <span className="font-mono text-[#128AFA] font-black">{stabilizeDelay}ms</span>
              </div>
              <input
                type="range"
                min="300"
                max="1500"
                step="50"
                value={stabilizeDelay}
                onChange={(e) => setStabilizeDelay(Number(e.target.value))}
                className="w-full accent-[#128AFA] cursor-pointer"
              />
              <p className="text-[11px] text-[#627D98] mt-1">
                화면 전환 후 멈춰 있어야 캡처를 수행합니다.
              </p>
            </div>

            <div>
              <div className="flex justify-between mb-1 font-bold">
                <span>보이스 / 효과음 볼륨</span>
                <span className="font-mono text-[#128AFA] font-black">{soundVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={soundVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSoundVolume(v);
                  sound.setVolume(v / 100);
                }}
                className="w-full accent-[#128AFA] cursor-pointer"
              />
              <p className="text-[11px] text-[#627D98] mt-1">
                스캔 완료 시 재생되는 학생 획득 대사 음량을 조절합니다.
              </p>
            </div>
          </div>
        )}

        {/* 메인 뷰: 전술 관측 뷰파인더 및 상태 리포트 */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* 비디오 뷰파인더 */}
          <div className="md:col-span-7 bg-[#152334] rounded-2xl overflow-hidden aspect-video border-2 border-[#C7DCF0] relative flex items-center justify-center group shadow-inner">
            {/* 뷰파인더 코너 HUD 장식 */}
            <div className="pointer-events-none absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[#3AC8FF]/70 z-10" />
            <div className="pointer-events-none absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[#3AC8FF]/70 z-10" />
            <div className="pointer-events-none absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[#3AC8FF]/70 z-10" />
            <div className="pointer-events-none absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[#3AC8FF]/70 z-10" />

            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-contain ${!stream ? 'hidden' : 'block'}`}
            />
            {!stream && (
              <div className="relative text-center p-6 text-[#B8D4EE] flex flex-col items-center gap-2.5 z-10">
                <div className="w-13 h-13 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-[#56D0FF]">
                  <Camera className="w-7 h-7 stroke-[1.75]" />
                </div>
                <p className="text-sm font-bold text-white">관측할 블루아카이브 화면을 연결해주세요</p>
                <p className="text-xs text-[#9AB8D6]">PC는 실시간 화면 공유, 모바일은 스크린샷 일괄 업로드를 지원합니다.</p>
                <div className="flex items-center gap-2.5 mt-1.5 flex-wrap justify-center">
                  <button
                    onClick={startCapture}
                    className="ba-skew-btn px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
                  >
                    <span className="ba-unskew inline-block">게임 창 연결 (PC)</span>
                  </button>
                  <label className="ba-skew-sub px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer">
                    <span className="ba-unskew inline-flex items-center gap-1">
                      <ImagePlus className="w-3.5 h-3.5 text-[#059669]" />
                      스크린샷 여러 장 선택
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFileUpload}
                      disabled={isProcessing}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* 수동 캡처 / 강제 초기화 버튼 (오버레이) */}
            {stream && (
              <div className="absolute bottom-3.5 right-4 flex items-center gap-2 z-20">
                {isProcessing && (
                  <button
                    onClick={() =>
                      resetPipelineState(
                        'streaming',
                        '분석을 수동 초기화했습니다. [수동 찰칵]을 누르거나 화면을 넘겨주세요.'
                      )
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#FF4D6D] hover:bg-[#E63958] text-white text-xs font-extrabold border border-white flex items-center gap-1.5 shadow-md transition cursor-pointer"
                    title="응답이 지연될 때 분석 상태를 즉시 초기화합니다"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    초기화
                  </button>
                )}
                <button
                  onClick={() => triggerCapture()}
                  disabled={isProcessing}
                  className={`ba-skew-btn px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                    isProcessing ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                >
                  <span className="ba-unskew inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" />
                    수동 찰칵
                  </span>
                </button>
              </div>
            )}

            {/* 스캔 라인 애니메이션 */}
            {stream && (status === 'moving' || status === 'stabilizing' || status === 'analyzing') && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div className="w-full h-1 bg-[#3AC8FF] shadow-[0_0_18px_#3AC8FF] animate-pulse absolute top-1/2 -translate-y-1/2 opacity-85" />
              </div>
            )}
          </div>

          {/* 우측 상태 모니터 & 최근 캡처 프리뷰 */}
          <div className="md:col-span-5 flex flex-col gap-3 justify-between">
            {/* 상태 리포트 카드 */}
            <div className="p-4 rounded-2xl bg-white border border-[#D4E4F4] shadow-2xs flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-extrabold text-[#486581] flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#128AFA]" />
                    S.C.H.A.L.E. 관측 상태
                  </span>
                  <span
                    className={`transform -skew-x-10 text-[11px] px-2.5 py-0.5 rounded font-ba-display italic font-black uppercase tracking-wider ${
                      status === 'streaming'
                        ? 'bg-[#E1F3FF] text-[#0877BD] border border-[#8AD6FF]'
                        : status === 'moving'
                        ? 'bg-[#FFF3BF] text-[#B45309] border border-[#FCD34D] animate-pulse'
                        : status === 'stabilizing'
                        ? 'bg-[#EDE9FE] text-[#6D28D9] border border-[#C4B5FD]'
                        : status === 'analyzing'
                        ? 'bg-[#128AFA] text-white border border-[#128AFA] animate-bounce'
                        : status === 'success'
                        ? 'bg-[#D1FAE5] text-[#047857] border border-[#6EE7B7]'
                        : status === 'error'
                        ? 'bg-[#FFE4E8] text-[#E11D48] border border-[#FDA4AF]'
                        : 'bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1]'
                    }`}
                  >
                    <span className="inline-block skew-x-10">{status}</span>
                  </span>
                </div>

                <div className="text-sm font-bold text-[#1E2D40] min-h-[44px] flex items-center bg-[#F5F9FD] border border-[#E3EEF8] rounded-xl px-3 py-2">
                  <span className="break-words leading-snug">
                    {status === 'analyzing' && analyzingElapsedSec > 0
                      ? `${statusMessage} (${analyzingElapsedSec}초 / 최대 ${Math.round(ANALYZE_TIMEOUT_MS / 1000)}초)`
                      : statusMessage}
                  </span>
                </div>
              </div>

              {/* 실시간 움직임 게이지 바 */}
              <div className="mt-3 pt-2">
                <div className="flex justify-between text-[11px] text-[#627D98] mb-1 font-mono font-bold">
                  <span className="font-sans">화면 변화 감지율 (Delta)</span>
                  <span className={currentDiff > diffThreshold ? 'text-[#D97706] font-black' : 'text-[#128AFA]'}>
                    {currentDiff} / {diffThreshold}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#E6EFF8] overflow-hidden p-0.5">
                  <div
                    className={`h-full rounded-full transition-all duration-100 ${
                      currentDiff > diffThreshold
                        ? 'bg-gradient-to-r from-[#FBBF24] to-[#F59E0B]'
                        : 'bg-gradient-to-r from-[#3AC8FF] to-[#128AFA]'
                    }`}
                    style={{ width: `${Math.min(100, (currentDiff / (diffThreshold * 2.5)) * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 최근 인식 프레임 썸네일 */}
            <div className="p-3 rounded-2xl bg-white border border-[#D4E4F4] flex items-center gap-3 shadow-2xs">
              <div className="w-18 h-11 rounded-lg bg-[#EBF3FA] border border-[#CBDCEB] overflow-hidden flex-shrink-0 flex items-center justify-center">
                {recentCapture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={recentCapture} alt="최근 캡처" className="w-full h-full object-cover" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#94AFC9]" />
                )}
              </div>
              <div className="text-xs flex-1 min-w-0">
                <span className="text-[#1E2D40] block font-extrabold">최근 관측 스냅샷</span>
                <span className="text-[11px] text-[#627D98] truncate block">
                  {recentCapture ? '샬레 AI 분석 파이프라인 전송 완료' : '아직 촬영된 인게임 프레임이 없습니다.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 숨겨진 캔버스 (차이 계산 및 고해상도 캡처용) */}
      <canvas ref={sampleCanvasRef} className="hidden" />
      <canvas ref={fullCanvasRef} className="hidden" />
    </div>
  );
}
