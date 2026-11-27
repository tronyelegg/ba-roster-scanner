'use client';

import React, { useState, useEffect, useRef } from 'react';
import LiveScreenCapture from '@/components/Scanner/LiveScreenCapture';
import RosterView from '@/components/Roster/RosterView';
import { StudentData } from '@/types/student';
import { repairStudentList, findPresetByName } from '@/data/students';
import { sound } from '@/lib/sound';
import { Key, HelpCircle, Info, CheckCircle2, Volume2 } from 'lucide-react';
import confetti from 'canvas-confetti';

const STORAGE_KEY = 'ba_roster_students_v1';
const API_KEY_STORAGE = 'ba_gemini_api_key';

export default function Home() {
  const [students, setStudents] = useState<StudentData[]>([]);
  const [userApiKey, setUserApiKey] = useState<string>('');
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [toastInfo, setToastInfo] = useState<{
    name: string;
    thumbnailUrl?: string;
    voiceText?: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 로컬 스토리지 불러오기 (기존 잘못된 ID 매칭 및 구 도메인 썸네일 자동 복구)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const repaired = repairStudentList(parsed);
          setStudents(repaired);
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
  }, []);

  // 로컬 스토리지 자동 저장
  const saveStudents = (newStudents: StudentData[]) => {
    setStudents(newStudents);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newStudents));
    } catch (e) {
      console.error('로컬스토리지 저장 실패:', e);
    }
  };

  // 학생 인식 시 추가 or 업데이트
  const handleStudentDetected = (detected: StudentData) => {
    setStudents((prev) => {
      // 기존에 동일한 ID나 이름이 있는지 확인
      const index = prev.findIndex(
        (s) => s.id === detected.id || s.name.toLowerCase() === detected.name.toLowerCase()
      );
      let updatedList: StudentData[];
      if (index >= 0) {
        // 기존 학생 정보 덮어씌우기 (업데이트)
        updatedList = [...prev];
        updatedList[index] = { ...prev[index], ...detected, updatedAt: new Date().toISOString() };
      } else {
        // 신규 학생 추가
        updatedList = [detected, ...prev];
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
      } catch (e) {
        console.error(e);
      }
      return updatedList;
    });

    // 캐릭터 획득 보이스 재생 (자체 내장 MP3 우선 -> SchaleDB 원격 폴백 -> 효과음 폴백)
    const preset = findPresetByName(detected.name) || findPresetByName(detected.id);
    sound.playCharacterVoice(preset?.voiceUrl, preset?.remoteVoiceUrl);

    // 토스트(획득 대사 자막 포함) 및 컨페티 효과
    setToastInfo({
      name: detected.name,
      thumbnailUrl: detected.thumbnailUrl || preset?.thumbnailUrl,
      voiceText: preset?.voiceText,
    });
    confetti({
      particleCount: 30,
      spread: 60,
      origin: { y: 0.8 },
    });
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastInfo(null);
    }, 5000);
  };

  // 학생 수동 수정
  const handleUpdateStudent = (updated: StudentData) => {
    const next = students.map((s) => (s.id === updated.id ? updated : s));
    saveStudents(next);
  };

  // 학생 삭제
  const handleDeleteStudent = (id: string) => {
    const next = students.filter((s) => s.id !== id);
    saveStudents(next);
  };

  // 학생 신규 등록
  const handleAddStudent = (student: StudentData) => {
    saveStudents([student, ...students]);
  };

  // 전체 교체 (가져오기)
  const handleBulkLoad = (loaded: StudentData[]) => {
    saveStudents(loaded);
  };

  const handleSaveApiKey = (key: string) => {
    setUserApiKey(key);
    localStorage.setItem(API_KEY_STORAGE, key);
    setIsApiKeyModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950">
      {/* 글로벌 네비게이션 헤더 */}
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 font-black text-slate-950 text-base">
              BA
            </div>
            <div>
              <h1 className="font-extrabold text-base tracking-tight text-white flex items-center gap-2">
                블루아카이브 육성 스캐너
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                  v1.0
                </span>
              </h1>
              <p className="text-[11px] text-slate-400">
                인게임 화면 자동 인식 & 육성 대시보드
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsGuideOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5 border border-slate-800 transition"
            >
              <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">사용 방법</span>
            </button>

            <button
              onClick={() => setIsApiKeyModalOpen(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition ${
                userApiKey
                  ? 'bg-emerald-950/40 text-emerald-300 border-emerald-700/60'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
              }`}
            >
              <Key className="w-3.5 h-3.5 text-cyan-400" />
              <span>{userApiKey ? 'Vision AI 연결됨' : 'AI 키 설정'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 컨테이너 */}
      <main className="max-w-7xl mx-auto px-4 py-6 flex-1 space-y-6 w-full">
        {/* 상단: 실시간 화면 캡처 및 자동 감지 섹션 */}
        <section>
          <LiveScreenCapture
            onStudentDetected={handleStudentDetected}
            userApiKey={userApiKey}
            onRequireApiKey={() => setIsApiKeyModalOpen(true)}
          />
        </section>

        {/* 하단: 육성 대시보드 및 도감 섹션 */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              학생 육성 현황판
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-normal font-mono">
                {students.length}명 보유
              </span>
            </h2>
          </div>

          <RosterView
            students={students}
            onUpdateStudent={handleUpdateStudent}
            onDeleteStudent={handleDeleteStudent}
            onAddStudent={handleAddStudent}
            onBulkLoad={handleBulkLoad}
          />
        </section>
      </main>

      {/* 토스트 알림 (캐릭터 초상화 + 획득 대사 자막 표시) */}
      {toastInfo && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm bg-slate-900/95 backdrop-blur-md border border-cyan-500/50 text-white px-4 py-3.5 rounded-2xl shadow-2xl flex items-start gap-3 animate-in slide-in-from-bottom duration-200">
          {toastInfo.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={toastInfo.thumbnailUrl}
              alt={toastInfo.name}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-cyan-400/60 flex-shrink-0"
            />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <span className="text-xs font-bold text-cyan-300 truncate">
                [{toastInfo.name}] 육성 상태 저장 완료!
              </span>
            </div>
            {toastInfo.voiceText && (
              <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed italic flex items-start gap-1">
                <Volume2 className="w-3.5 h-3.5 text-cyan-400/80 flex-shrink-0 mt-0.5" />
                <span>&ldquo;{toastInfo.voiceText}&rdquo;</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* 사용 가이드 모달 */}
      {isGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4 text-xs text-slate-300">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Info className="w-5 h-5 text-cyan-400" />
              자동 화면 감지 사용 가이드
            </h3>
            <ol className="list-decimal pl-4 space-y-2 text-slate-300 leading-relaxed">
              <li>
                모니터 한쪽에 <strong>앱플레이어(LD플레이어/블루스택 등)</strong>로 블루아카이브를 실행합니다.
              </li>
              <li>
                인게임에서 <strong>학생 &gt; 상세 정보 화면</strong>(스킬, 장비, 레벨이 다 보이는 화면)으로 진입합니다.
              </li>
              <li>
                웹 상단의 <strong>[화면 공유 시작]</strong> 버튼을 누르고 게임 창을 선택합니다.
              </li>
              <li>
                게임 내에서 <strong>`&gt;` (다음 학생 버튼)</strong>을 1초 간격으로 넘깁니다.
              </li>
              <li>
                프로그램이 <strong>화면 넘김과 정지를 자동으로 감지</strong>하여 찰칵 소리와 함께 학생 정보를 등록합니다!
              </li>
            </ol>
            <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-800/40 text-cyan-300">
              💡 <strong>팁</strong>: 기본적으로 데모 모드로도 체험할 수 있으며, Gemini API 키를 등록하면 실제 스크린샷 텍스트와 성급/스킬을 99% 이상 정밀하게 인식합니다.
            </div>
            <button
              onClick={() => setIsGuideOpen(false)}
              className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold transition"
            >
              확인했습니다
            </button>
          </div>
        </div>
      )}

      {/* Gemini API 키 입력 모달 */}
      {isApiKeyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4 text-xs text-slate-300">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Key className="w-5 h-5 text-cyan-400" />
              Google Gemini Vision API 키 설정
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Google AI Studio(aistudio.google.com)에서 발급받은 무료 Gemini API 키를 입력하시면,
              인게임 화면을 초정밀 분석하여 레벨, 스킬(EX/기/강/서), 장비 티어를 완벽하게 파싱합니다.
              (키는 서버에 저장되지 않고 본인 브라우저에만 보관됩니다)
            </p>
            <input
              type="password"
              placeholder="AIzaSy..."
              defaultValue={userApiKey}
              id="apiKeyInput"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white font-mono focus:outline-none focus:border-cyan-500"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setIsApiKeyModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-semibold transition"
              >
                닫기
              </button>
              <button
                onClick={() => {
                  const val = (document.getElementById('apiKeyInput') as HTMLInputElement)?.value;
                  handleSaveApiKey(val || '');
                }}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold transition shadow-lg shadow-cyan-500/20"
              >
                저장하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 푸터 */}
      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
        <p>Blue Archive Roster Scanner · 화면 공유(Screen Capture API) & Vision AI 기반</p>
        <p className="text-[11px] text-slate-600 mt-1">
          블루아카이브 에셋 및 상표권은 NEXON Games 및 Yostar에 귀속됩니다.
        </p>
      </footer>
    </div>
  );
}
