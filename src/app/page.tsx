'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import LiveScreenCapture from '@/components/Scanner/LiveScreenCapture';
import RosterView from '@/components/Roster/RosterView';
import { StudentData } from '@/types/student';
import { repairStudentList, findPresetByName, mergeDynamicPresets, StudentPreset } from '@/data/students';
import { indexDynamicPresets } from '@/lib/search';
import { sound } from '@/lib/sound';
import { SCHOOL_KO } from '@/lib/labels';
import { decodeRosterSyncCode } from '@/lib/syncCode';
import { Key, HelpCircle, Info, CheckCircle2, Volume2, Sparkles, Link2, Shuffle } from 'lucide-react';
import confetti from 'canvas-confetti';

const STORAGE_KEY = 'ba_roster_students_v1';
const API_KEY_STORAGE = 'ba_gemini_api_key';

export default function Home() {
  const [students, setStudents] = useState<StudentData[]>([]);
  const [featuredSelection, setFeaturedSelection] = useState<{
    id: string;
    mode: 'random' | 'scanned';
  } | null>(null);
  const [dbVersion, setDbVersion] = useState<number>(0);
  const [userApiKey, setUserApiKey] = useState<string>('');
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [incomingSyncStudents, setIncomingSyncStudents] = useState<StudentData[] | null>(null);
  const [toastInfo, setToastInfo] = useState<{
    name: string;
    collectionUrl?: string;
    thumbnailUrl?: string;
    voiceText?: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const repaired = repairStudentList(parsed);
          setStudents(repaired);
          if (repaired.length > 0) {
            const pick = repaired[Math.floor(Math.random() * repaired.length)];
            setFeaturedSelection({ id: pick.id, mode: 'random' });
          }
          localStorage.setItem(STORAGE_KEY, JSON.stringify(repaired));
        }
      }
      const savedKey = localStorage.getItem(API_KEY_STORAGE);
      if (savedKey) {
        setUserApiKey(savedKey);
      }
    } catch (e) {
      console.error('로컬스토리지 로드 실패:', e);
    }

    // 무서버 동기화 해시(#sync=...) 자동 감지
    const checkHashSync = async () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash;
      if (hash && hash.startsWith('#sync=')) {
        try {
          const decoded = await decodeRosterSyncCode(hash);
          if (decoded.length > 0) {
            setIncomingSyncStudents(decoded);
          }
        } catch (err) {
          console.error('동기화 링크 해석 실패:', err);
          alert('유효하지 않거나 손상된 동기화 링크입니다.');
        } finally {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      }
    };

    checkHashSync();
    window.addEventListener('hashchange', checkHashSync);

    // 신규 캐릭터 출시 시 정적 빌드 이전이라도 백그라운드에서 SchaleDB 델타를 자동 감지·반영
    fetch('/api/student-db-delta')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { added?: StudentPreset[] } | null) => {
        if (data?.added && data.added.length > 0) {
          const mergedCount = mergeDynamicPresets(data.added);
          indexDynamicPresets(data.added);
          if (mergedCount > 0) {
            setDbVersion((v) => v + 1);
            setStudents((prev) => {
              if (prev.length === 0) return prev;
              const repaired = repairStudentList(prev);
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(repaired));
              } catch {
                // ignore
              }
              return repaired;
            });
          }
        }
      })
      .catch(() => {
        // 네트워크 오프라인 등의 경우 정적 DB 그대로 사용
      });

    return () => window.removeEventListener('hashchange', checkHashSync);
  }, []);

  const saveStudents = (newStudents: StudentData[]) => {
    setStudents(newStudents);
    setFeaturedSelection((prev) => {
      if (newStudents.length === 0) return null;
      if (prev && newStudents.some((s) => s.id === prev.id)) return prev;
      const pick = newStudents[Math.floor(Math.random() * newStudents.length)];
      return { id: pick.id, mode: 'random' };
    });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newStudents));
    } catch (e) {
      console.error('로컬스토리지 저장 실패:', e);
    }
  };

  const shuffleFeaturedStudent = () => {
    if (students.length === 0) return;
    const pool =
      students.length > 1 && featuredSelection
        ? students.filter((s) => s.id !== featuredSelection.id)
        : students;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      setFeaturedSelection({ id: pick.id, mode: 'random' });
    }
  };

  // 상단 히어로 배너 대표 학생: 평소에는 보유 학생 중 랜덤 당번, 스캔 시에는 방금 스캔된 학생(최근 스캔 기록)으로 전환
  const featuredInfo = useMemo(() => {
    if (students.length > 0) {
      const target =
        (featuredSelection ? students.find((s) => s.id === featuredSelection.id) : undefined) ||
        students[0];
      const mode = featuredSelection?.id === target.id ? featuredSelection.mode : 'random';
      const p = findPresetByName(target.name) || findPresetByName(target.id);
      if (p) {
        return {
          name: p.name,
          enName: p.enName,
          schoolKo: SCHOOL_KO[p.school] || '키보토스',
          lobbyUrl: p.lobbyUrl || '/ba/hero_default.webp',
          portraitUrl: p.portraitUrl || p.collectionUrl || '/ba/arona_stand.webp',
          schoolIconUrl: p.schoolIconUrl,
          voiceUrl: p.voiceUrl,
          remoteVoiceUrl: p.remoteVoiceUrl,
          voiceText: p.voiceText,
          badge:
            mode === 'scanned'
              ? `최근 스캔 기록 · Lv.${target.level}`
              : `샬레 당번 · Lv.${target.level}`,
        };
      }
    }
    const defaultMika = findPresetByName('미카');
    return {
      name: defaultMika?.name || '미카',
      enName: defaultMika?.enName || 'Mika',
      schoolKo: '트리니티 종합학원',
      lobbyUrl: '/ba/hero_default.webp',
      portraitUrl: '/ba/arona_stand.webp',
      schoolIconUrl: '/ba/schools/Trinity.png',
      voiceUrl: defaultMika?.voiceUrl,
      remoteVoiceUrl: defaultMika?.remoteVoiceUrl,
      voiceText: defaultMika?.voiceText || '선생님, 오늘도 샬레 업무 준비 완료야☆',
      badge: 'S.C.H.A.L.E. SECRETARY',
    };
  }, [students, featuredSelection]);

  const handleStudentDetected = (detected: StudentData) => {
    const preset = findPresetByName(detected.name) || findPresetByName(detected.id);
    const resolvedId = preset?.id || detected.id;

    setStudents((prev) => {
      const index = prev.findIndex(
        (s) => s.id === resolvedId || s.id === detected.id || s.name.toLowerCase() === detected.name.toLowerCase()
      );
      let updatedList: StudentData[];
      if (index >= 0) {
        const updatedItem = { ...prev[index], ...detected, id: resolvedId, updatedAt: new Date().toISOString() };
        const rest = prev.filter((_, idx) => idx !== index);
        updatedList = [updatedItem, ...rest];
      } else {
        updatedList = [{ ...detected, id: resolvedId }, ...prev];
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
      } catch (e) {
        console.error(e);
      }
      return updatedList;
    });

    // 스캔으로 학생이 추가/갱신될 때는 상단 배너를 즉시 '최근 스캔 기록'으로 변경
    setFeaturedSelection({ id: resolvedId, mode: 'scanned' });

    sound.playCharacterVoice(preset?.voiceUrl, preset?.remoteVoiceUrl);

    setToastInfo({
      name: detected.name,
      collectionUrl: preset?.collectionUrl,
      thumbnailUrl: detected.thumbnailUrl || preset?.thumbnailUrl,
      voiceText: preset?.voiceText,
    });
    confetti({
      particleCount: 35,
      spread: 65,
      colors: ['#128AFA', '#3AC8FF', '#FFE033', '#FF6EA9'],
      origin: { y: 0.82 },
    });
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastInfo(null);
    }, 5200);
  };

  const handleUpdateStudent = (updated: StudentData) => {
    const next = students.map((s) => (s.id === updated.id ? updated : s));
    saveStudents(next);
  };

  const handleDeleteStudent = (id: string) => {
    const next = students.filter((s) => s.id !== id);
    saveStudents(next);
  };

  const handleAddStudent = (student: StudentData) => {
    saveStudents([student, ...students]);
  };

  const handleBulkLoad = (loaded: StudentData[]) => {
    saveStudents(loaded);
  };

  const handleSaveApiKey = (key: string) => {
    setUserApiKey(key);
    localStorage.setItem(API_KEY_STORAGE, key);
    setIsApiKeyModalOpen(false);
  };

  return (
    <div className="min-h-screen ba-kivotos-bg text-[#1E2D40] flex flex-col relative overflow-x-hidden">
      {/* 배경 상단 키보토스 메모리얼 스카이 글로우 */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[420px] overflow-hidden z-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={featuredInfo.lobbyUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.target as HTMLImageElement).src = '/ba/hero_default.webp';
          }}
          className="w-full h-full object-cover opacity-[0.16] blur-md scale-105 transition-all duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-white/40 via-[#EAF2F9]/80 to-[#EAF2F9]" />
      </div>

      {/* 인게임 상단 바 감성 S.C.H.A.L.E. 네비게이션 */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-xl border-b border-white shadow-[0_4px_20px_rgba(24,59,96,0.06)]">
        <div className="h-1 w-full bg-gradient-to-r from-[#128AFA] via-[#3AC8FF] to-[#8CE3FF]" />
        <div className="max-w-7xl mx-auto px-4 h-15 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* 샬레 헤일로 서클 심볼 */}
            <div className="relative w-10 h-10 rounded-full bg-[#243B56] flex items-center justify-center shadow-md border-2 border-white">
              <svg viewBox="0 0 36 36" className="w-6 h-6 text-[#3AC8FF]" fill="none">
                <circle cx="18" cy="18" r="11" stroke="currentColor" strokeWidth="2.5" />
                <path d="M18 3V33M3 18H33" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                <circle cx="18" cy="18" r="3" fill="#FFE033" />
              </svg>
            </div>
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-extrabold text-lg sm:text-xl tracking-tight text-[#1E2D40]">학생 기록부</h1>
              <span className="hidden sm:inline text-[#9BB5CE] font-light text-lg">/</span>
              <span className="hidden sm:inline font-ba-display italic font-black text-xs tracking-wider text-[#128AFA]">
                S.C.H.A.L.E. ARCHIVE DESK
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsGuideOpen(true)}
              className="ba-skew-sub px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-[#128AFA]" />
                <span className="hidden sm:inline">사용 가이드</span>
              </span>
            </button>

            <button
              onClick={() => setIsApiKeyModalOpen(true)}
              className={`relative px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                userApiKey ? 'ba-skew-btn' : 'ba-skew-sub border-[#8BD8FF]!'
              }`}
              title="기본으로 무료 공용 AI가 작동합니다. 트래픽 초과 시 개인 무료 키를 입력할 수 있습니다."
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <Key className={`w-3.5 h-3.5 ${userApiKey ? 'text-[#16283D]' : 'text-[#128AFA]'}`} />
                <span>{userApiKey ? '개인 키 사용 중' : '공용 AI (키 설정)'}</span>
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 컨테이너 */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 py-6 flex-1 space-y-7 w-full">
        {/* 아티스틱 샬레 쇼케이스 배너 (공식 메모리얼 & 스탠딩 일러스트 결합) */}
        <section className="relative rounded-3xl overflow-hidden border-2 border-white shadow-[0_16px_40px_-12px_rgba(18,68,120,0.18)] bg-gradient-to-r from-[#1B2F47] via-[#244060] to-[#2E5782] text-white min-h-[176px] flex items-center">
          {/* 우측 와이드 공식 메모리얼 일러스트 */}
          <div className="absolute inset-y-0 right-0 w-full md:w-[62%] overflow-hidden pointer-events-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={featuredInfo.lobbyUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/ba/hero_default.webp';
              }}
              className="w-full h-full object-cover object-center opacity-55 scale-102 transition-all duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#1B2F47] via-[#244060]/85 to-transparent" />
          </div>

          {/* 우측 학원 공식 엠블럼 워터마크 & 전신 스탠딩 아트워크 */}
          {featuredInfo.schoolIconUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={featuredInfo.schoolIconUrl}
              alt=""
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
              className="hidden sm:block absolute right-52 -bottom-6 w-40 h-40 object-contain opacity-15 pointer-events-none"
            />
          )}

          <div className="hidden sm:flex absolute right-4 bottom-0 h-[196px] w-48 items-end justify-center pointer-events-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={featuredInfo.portraitUrl}
              alt={featuredInfo.name}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/ba/arona_stand.webp';
              }}
              className="h-[190px] w-auto object-contain object-bottom drop-shadow-[0_8px_18px_rgba(0,0,0,0.4)]"
            />
          </div>

          {/* 좌측 타이틀 & 당번 학생 대사 */}
          <div className="relative z-10 p-6 sm:px-8 sm:py-6 max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="transform -skew-x-10 px-2.5 py-0.5 rounded bg-[#3AC8FF] text-[#122438] text-[11px] font-ba-display italic font-black">
                <span className="inline-block skew-x-10">{featuredInfo.badge}</span>
              </span>
              <span className="text-xs font-bold text-[#9BD8FF]">
                {featuredInfo.schoolKo} · {featuredInfo.name} ({featuredInfo.enName})
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-snug">
              샬레 학생 육성 관측 시스템
              <span className="ml-2 text-sm font-ba-display italic font-extrabold text-[#FFE033]">
                KIVOTOS ROSTER OS
              </span>
            </h2>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <p className="text-xs text-white/90 bg-white/12 backdrop-blur-md border border-white/20 rounded-xl px-3.5 py-2 leading-relaxed max-w-lg">
                &ldquo;{featuredInfo.voiceText}&rdquo;
              </p>
              {featuredInfo.voiceUrl && (
                <button
                  onClick={() => sound.playCharacterVoice(featuredInfo.voiceUrl, featuredInfo.remoteVoiceUrl, true)}
                  className="p-2 rounded-full bg-[#3AC8FF]/25 hover:bg-[#3AC8FF]/45 border border-[#7CE0FF]/50 text-white transition cursor-pointer"
                  title="당번 학생 보이스 재생"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
              {students.length > 1 && (
                <button
                  onClick={shuffleFeaturedStudent}
                  className="p-2 rounded-full bg-white/15 hover:bg-white/30 border border-white/30 text-white transition cursor-pointer"
                  title="다른 보유 학생 랜덤 표시"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 상단: 실시간 화면 캡처 및 자동 감지 단말 */}
        <section>
          <LiveScreenCapture
            onStudentDetected={handleStudentDetected}
            userApiKey={userApiKey}
            onRequireApiKey={() => setIsApiKeyModalOpen(true)}
          />
        </section>

        {/* 하단: 학생 육성 현황판 */}
        <section>
          <div className="flex items-center justify-between mb-3.5 px-1">
            <div className="flex items-center gap-2.5">
              <div className="w-1.5 h-6 rounded-full bg-[#128AFA]" />
              <h2 className="text-lg sm:text-xl font-black text-[#1E2D40] tracking-tight">학생 육성 명부</h2>
              <span className="transform -skew-x-10 px-2.5 py-0.5 rounded bg-[#1E3148] text-white text-xs font-ba-display italic font-extrabold">
                <span className="inline-block skew-x-10">{students.length} STUDENTS</span>
              </span>
            </div>
          </div>

          <RosterView
            dbVersion={dbVersion}
            students={students}
            onUpdateStudent={handleUpdateStudent}
            onDeleteStudent={handleDeleteStudent}
            onAddStudent={handleAddStudent}
            onBulkLoad={handleBulkLoad}
          />
        </section>
      </main>

      {/* 모모톡(MomoTalk) 스타일 스캔 완료 토스트 알림 */}
      {toastInfo && (
        <div className="fixed bottom-6 right-6 z-50 w-[340px] sm:w-[370px] rounded-2xl overflow-hidden bg-white border-2 border-white shadow-[0_18px_40px_rgba(20,45,76,0.28)] animate-in slide-in-from-bottom duration-200">
          {/* 모모톡 시그니처 코랄 핑크 헤더 바 */}
          <div className="bg-gradient-to-r from-[#FF6EA9] to-[#FF8BB8] px-3.5 py-1.5 flex items-center justify-between text-white">
            <span className="text-[11px] font-ba-display italic font-black tracking-wide flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              MomoTalk · ROSTER UPDATED
            </span>
            <CheckCircle2 className="w-4 h-4 text-white" />
          </div>
          <div className="p-3.5 flex items-start gap-3 bg-[#F8FBFF]">
            {(toastInfo.collectionUrl || toastInfo.thumbnailUrl) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={toastInfo.collectionUrl || toastInfo.thumbnailUrl}
                alt={toastInfo.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const t = e.target as HTMLImageElement;
                  if (toastInfo.thumbnailUrl && t.src !== toastInfo.thumbnailUrl) {
                    t.src = toastInfo.thumbnailUrl;
                  }
                }}
                className="w-13 h-13 rounded-xl object-cover object-top border-2 border-[#FF8BB8]/50 flex-shrink-0 bg-white shadow-xs"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold text-[#1E2D40]">
                [{toastInfo.name}] 육성 기록이 갱신되었습니다!
              </div>
              {toastInfo.voiceText && (
                <div className="mt-1.5 relative bg-white border border-[#DCEAF7] rounded-xl px-2.5 py-1.5 text-[11px] text-[#334E68] leading-relaxed shadow-2xs">
                  &ldquo;{toastInfo.voiceText}&rdquo;
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 사용 가이드 모달 */}
      {isGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#112031]/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border-2 border-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl">
            <div className="ba-navy-bar px-5 py-3.5 flex items-center gap-2">
              <Info className="w-4 h-4 text-[#3AC8FF]" />
              <h3 className="text-sm font-extrabold text-white">샬레 관측 단말 사용 가이드</h3>
            </div>
            <div className="p-5 space-y-4 text-xs text-[#334E68]">
              <ol className="list-decimal pl-4 space-y-2 leading-relaxed font-medium">
                <li>
                  <strong>블루아카이브(PC 클라이언트 / 앱플레이어)</strong>에서 <strong>학생 &gt; 상세 정보 화면</strong>으로 진입합니다. (한국어·영어 설정 모두 자동 한글 변환 지원!)
                </li>
                <li>
                  <strong>별도 API 키 발급 없이 바로 시작</strong>할 수 있습니다! (서버 공용 AI가 기본 연결되어 있습니다)
                </li>
                <li>
                  <strong>[화면 공유 시작]</strong>을 눌러 게임 창을 연결한 뒤, 인게임 우측의 <strong>`&gt;` 화살표</strong>를 넘기면 학생의 획득 대사와 함께 육성 정보가 자동 기록됩니다!
                </li>
                <li>
                  모바일에서는 <strong>[사진 업로드]</strong>로 스크린샷 여러 장을 한 번에 등록할 수 있으며, 공용 무료 한도 초과 시에만 선택적으로 개인 무료 키를 입력하시면 됩니다.
                </li>
              </ol>
              <button
                onClick={() => setIsGuideOpen(false)}
                className="w-full py-2.5 rounded-xl bg-[#128AFA] hover:bg-[#0E77DB] text-white font-extrabold transition cursor-pointer shadow-md"
              >
                확인했습니다
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gemini API 키 입력 모달 (선택 사항) */}
      {isApiKeyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#112031]/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border-2 border-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl">
            <div className="ba-navy-bar px-5 py-3.5 flex items-center gap-2">
              <Key className="w-4 h-4 text-[#FFE033]" />
              <h3 className="text-sm font-extrabold text-white">AI 스캔 모드 및 개인 키 설정 (선택)</h3>
            </div>
            <div className="p-5 space-y-4 text-xs text-[#334E68]">
              <div className="p-3 rounded-xl bg-[#EEF7FF] border border-[#BEE1FF] text-[#184E77] leading-relaxed font-medium">
                현재 <strong>무료 공용 AI 서버</strong>가 기본 활성화되어 있어, 입력칸을 비워두셔도 누구나 바로 스캔할 수 있습니다!
              </div>
              <p className="leading-relaxed text-[#486581]">
                접속자가 몰려 공용 한도가 일시 소진되었거나 일일 한도(450회) 이상 대량 스캔이 필요하신 경우에만, Google AI Studio(aistudio.google.com)에서 무료 발급받은 개인 API 키를 등록해주세요. (브라우저 로컬에만 저장됩니다)
              </p>
              <input
                type="password"
                placeholder="비워두면 공용 AI 모드 사용 (개인 키: AIzaSy... 또는 AQ....)"
                defaultValue={userApiKey}
                id="apiKeyInput"
                className="w-full bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl px-3.5 py-2.5 text-[#1E2D40] font-mono focus:outline-none focus:border-[#128AFA]"
              />
              <div className="flex flex-wrap gap-2 justify-between items-center pt-1">
                {userApiKey ? (
                  <button
                    onClick={() => handleSaveApiKey('')}
                    className="text-[11px] font-bold text-[#E11D48] hover:underline cursor-pointer"
                  >
                    개인 키 지우기 (공용 모드로 전환)
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    onClick={() => setIsApiKeyModalOpen(false)}
                    className="ba-skew-sub px-4 py-2 rounded-lg font-extrabold cursor-pointer"
                  >
                    <span className="ba-unskew inline-block">닫기</span>
                  </button>
                  <button
                    onClick={() => {
                      const val = (document.getElementById('apiKeyInput') as HTMLInputElement)?.value;
                      handleSaveApiKey((val || '').trim());
                    }}
                    className="ba-skew-btn px-5 py-2 rounded-lg font-extrabold cursor-pointer"
                  >
                    <span className="ba-unskew inline-block">저장하기</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* #sync=... 공유 링크 진입 시 확인 모달 */}
      {incomingSyncStudents && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#112031]/65 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border-2 border-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl">
            <div className="ba-navy-bar px-5 py-3.5 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#3AC8FF]" />
              <h3 className="text-sm font-extrabold text-white">타 기기 동기화 데이터 감지</h3>
            </div>
            <div className="p-5 space-y-4 text-xs text-[#334E68]">
              <p className="leading-relaxed font-medium">
                공유 링크에서 <strong>총 {incomingSyncStudents.length}명</strong>의 학생 육성 데이터를 확인했습니다. 현재 기기 명부에 어떻게 반영할까요?
              </p>
              <div className="flex flex-wrap gap-2 justify-end pt-1">
                <button
                  onClick={() => setIncomingSyncStudents(null)}
                  className="ba-skew-sub px-3.5 py-2 rounded-lg font-extrabold cursor-pointer"
                >
                  <span className="ba-unskew inline-block">취소</span>
                </button>
                <button
                  onClick={() => {
                    saveStudents(incomingSyncStudents);
                    setIncomingSyncStudents(null);
                  }}
                  className="ba-skew-sub px-3.5 py-2 rounded-lg font-extrabold border-[#FDA4AF]! text-[#E11D48]! cursor-pointer"
                >
                  <span className="ba-unskew inline-block">전체 덮어쓰기</span>
                </button>
                <button
                  onClick={() => {
                    const map = new Map<string, StudentData>();
                    for (const s of students) map.set(s.id, s);
                    for (const inc of incomingSyncStudents) map.set(inc.id, inc);
                    saveStudents(Array.from(map.values()));
                    setIncomingSyncStudents(null);
                  }}
                  className="ba-skew-btn px-4 py-2 rounded-lg font-extrabold cursor-pointer"
                >
                  <span className="ba-unskew inline-block">기존 명부와 병합 (추천)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 푸터 */}
      <footer className="relative z-10 border-t border-[#D5E4F2] bg-white/60 backdrop-blur py-6 text-center text-xs text-[#627D98] mt-8">
        <p className="font-bold text-[#334E68]">S.C.H.A.L.E. Tactical Roster Archive · Fan-made Utility</p>
        <p className="text-[11px] text-[#829AB1] mt-1">
          Blue Archive의 모든 게임 에셋, 캐릭터 일러스트 및 음성 저작권은 NEXON Games &amp; Yostar에 귀속됩니다.
        </p>
      </footer>
    </div>
  );
}
