'use client';

import React, { useState, useMemo } from 'react';
import { StudentData } from '@/types/student';
import { findPresetByName } from '@/data/students';
import { getStudentTalent } from '@/lib/labels';
import {
  ExternalLink,
  Download,
  Copy,
  Check,
  X,
  Globe,
  FileUp,
  Sparkles,
} from 'lucide-react';

interface RosterJustinModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownedStudents: StudentData[];
  filteredOwnedStudents: StudentData[];
}

export default function RosterJustinModal({
  isOpen,
  onClose,
  ownedStudents,
  filteredOwnedStudents,
}: RosterJustinModalProps) {
  const [exportScope, setExportScope] = useState<'all' | 'filtered'>('all');
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const [downloaded, setDownloaded] = useState<boolean>(false);

  const targetStudents = exportScope === 'filtered' ? filteredOwnedStudents : ownedStudents;

  const { payloadJson, exportedCount } = useMemo(() => {
    const characters = [];
    const characterOrder: string[] = [];
    const seenSchaleIds = new Set<string>();

    for (const s of targetStudents) {
      const preset = findPresetByName(s.id) || findPresetByName(s.name);
      if (!preset?.schaleId) continue;
      const cid = String(preset.schaleId);
      if (seenSchaleIds.has(cid)) continue;
      seenSchaleIds.add(cid);

      const ue = Math.max(0, Math.min(4, s.weaponStar || 0));
      const star = ue > 0 ? 5 : Math.max(1, Math.min(5, s.star || 3));
      const ueMaxByTier = [0, 30, 40, 50, 60][ue] ?? 0;
      const ueLevel = ue > 0 ? Math.max(1, Math.min(ueMaxByTier, s.weaponLevel || ueMaxByTier)) : 0;
      const tl = getStudentTalent(s);

      const investment = {
        level: Math.max(1, Math.min(90, s.level || 1)),
        bond: Math.max(1, Math.min(100, s.bond || 1)),
        star,
        ue,
        ue_level: ueLevel,
        ex: Math.max(1, Math.min(5, s.skills.ex || 1)),
        basic: Math.max(1, Math.min(10, s.skills.basic || 1)),
        passive: star >= 2 ? Math.max(1, Math.min(10, s.skills.enhanced || 1)) : 0,
        sub: star >= 3 ? Math.max(1, Math.min(10, s.skills.sub || 1)) : 0,
        gear1: Math.max(0, Math.min(10, s.equipment[0] || 0)),
        gear2: Math.max(0, Math.min(10, s.equipment[1] || 0)),
        gear3: Math.max(0, Math.min(10, s.equipment[2] || 0)),
        bond_gear: Math.max(0, Math.min(2, s.favoriteItemTier || 0)),
        book_hp: ue > 0 ? Math.max(0, Math.min(25, tl.hp)) : 0,
        book_atk: ue > 0 ? Math.max(0, Math.min(25, tl.atk)) : 0,
        book_heal: ue > 0 ? Math.max(0, Math.min(25, tl.heal)) : 0,
      };

      characters.push({
        id: cid,
        name: preset.enName,
        current: investment,
        target: { ...investment },
        eleph: {
          owned: 0,
          unlocked: true,
          cost: 1,
          purchasable: 20,
          farm_nodes: 0,
          node_refresh: false,
          use_eligma: false,
          use_shop: false,
        },
        enabled: true,
      });
      characterOrder.push(cid);
    }

    const payload = {
      exportVersion: 2,
      characters,
      character_order: characterOrder,
      disabled_characters: [],
      owned_materials: {},
      groups: {},
      language: 'Kr',
    };

    return {
      payloadJson: JSON.stringify(payload, null, 2),
      exportedCount: characters.length,
    };
  }, [targetStudents]);

  if (!isOpen) return null;

  const handleDownloadJson = () => {
    if (exportedCount === 0) {
      alert('내보낼 보유 학생 데이터가 없습니다. 먼저 학생을 스캔하거나 등록해주세요.');
      return;
    }
    const blob = new Blob([payloadJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Justin163_플래너연동_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  const handleCopyJson = async () => {
    if (exportedCount === 0) {
      alert('복사할 보유 학생 데이터가 없습니다.');
      return;
    }
    try {
      await navigator.clipboard.writeText(payloadJson);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2500);
    } catch {
      alert('클립보드 복사에 실패했습니다. [JSON 파일 다운로드] 버튼을 이용해주세요.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#112031]/65 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white border-2 border-white w-full max-w-xl max-h-[92vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col">
        {/* 상단 헤더 */}
        <div className="ba-navy-bar px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#C4B5FD]" />
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              Justin163 재화 · 육성 플래너 연동 가이드
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-[#334E68]">
          {/* 내보낼 범위 선택 & 액션 버튼 */}
          <div className="p-4 rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-[#4C1D95] text-xs">
                STEP 1. 플래너 호환 데이터 내보내기 ({exportedCount}명)
              </span>
              {filteredOwnedStudents.length !== ownedStudents.length && (
                <div className="inline-flex bg-white p-0.5 rounded-lg border border-[#DDD6FE] text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setExportScope('all')}
                    className={`px-2 py-1 rounded-md transition cursor-pointer ${
                      exportScope === 'all' ? 'bg-[#7C3AED] text-white' : 'text-[#6D28D9]'
                    }`}
                  >
                    보유 전체 ({ownedStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportScope('filtered')}
                    className={`px-2 py-1 rounded-md transition cursor-pointer ${
                      exportScope === 'filtered' ? 'bg-[#7C3AED] text-white' : 'text-[#6D28D9]'
                    }`}
                  >
                    현재 필터 ({filteredOwnedStudents.length})
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="ba-skew-btn px-4 py-2.5 rounded-xl font-black text-xs cursor-pointer"
              >
                <span className="ba-unskew inline-flex items-center justify-center gap-1.5 w-full">
                  {downloaded ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                  <span>{downloaded ? 'JSON 다운로드 완료!' : '1. JSON 파일 다운로드'}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyJson}
                className="ba-skew-sub px-4 py-2.5 rounded-xl font-extrabold text-xs border-[#C4B5FD]! text-[#5B21B6]! cursor-pointer"
              >
                <span className="ba-unskew inline-flex items-center justify-center gap-1.5 w-full">
                  {copiedJson ? (
                    <Check className="w-4 h-4 text-[#059669]" />
                  ) : (
                    <Copy className="w-4 h-4 text-[#7C3AED]" />
                  )}
                  <span>{copiedJson ? 'JSON 텍스트 복사됨!' : 'JSON 문자열 복사 (보조)'}</span>
                </span>
              </button>
            </div>
          </div>

          {/* STEP 2. 사이트 이동 */}
          <div className="p-4 rounded-2xl bg-[#EEF7FF] border border-[#BEE1FF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-extrabold text-[#1E2D40] text-xs">
                STEP 2. Justin163 플래너 사이트 접속
              </div>
              <p className="text-[11px] text-[#486581]">
                블루아카이브 글로벌 대표 육성 재화·크레딧·오파츠 계산기입니다.
              </p>
            </div>
            <a
              href="https://justin163.com/planner/"
              target="_blank"
              rel="noopener noreferrer"
              className="ba-skew-sub px-4 py-2 rounded-xl font-extrabold text-xs border-[#3AC8FF]! text-[#0B77E0]! inline-flex items-center justify-center flex-shrink-0"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5 text-[#128AFA]" />
                <span>justin163.com/planner 열기</span>
              </span>
            </a>
          </div>

          {/* STEP 3. 언어 변경 및 JSON 업로드 상세 방법 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#DCE9F6] space-y-2">
              <div className="flex items-center gap-1.5 font-extrabold text-[#1E2D40]">
                <Globe className="w-4 h-4 text-[#128AFA]" />
                <span>한국어(언어) 변경 방법</span>
              </div>
              <ol className="list-decimal pl-4 space-y-1.5 text-[11px] leading-relaxed text-[#334E68] font-medium">
                <li>
                  다운로드한 JSON 파일에 <strong>한국어 설정(<code>&quot;language&quot;: &quot;Kr&quot;</code>)이 이미 포함</strong>되어 있어 파일을 업로드하면 자동으로 한국어로 바뀝니다.
                </li>
                <li>
                  먼저 수동으로 바꾸시려면 사이트 상단 메뉴 우측의 <strong><code>Settings (⚙)</code></strong> 또는 상단 언어 드롭다운(<code>English</code>)을 클릭합니다.
                </li>
                <li>
                  <strong><code>Language</code></strong> 항목에서 <strong><code>한국어 (Kr)</code></strong>를 선택하면 모든 학생명·메뉴가 한글로 전환됩니다.
                </li>
              </ol>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#DCE9F6] space-y-2">
              <div className="flex items-center gap-1.5 font-extrabold text-[#1E2D40]">
                <FileUp className="w-4 h-4 text-[#7C3AED]" />
                <span>JSON 파일 업로드(불러오기) 방법</span>
              </div>
              <ol className="list-decimal pl-4 space-y-1.5 text-[11px] leading-relaxed text-[#334E68] font-medium">
                <li>
                  사이트 상단 바의 <strong><code>Export / Import</code></strong> (한국어: <strong><code>내보내기 / 가져오기</code></strong> 또는 <strong><code>데이터 관리</code></strong>) 버튼을 누릅니다.
                </li>
                <li>
                  창 하단의 <strong><code>Import</code> (파일 선택 / <code>Choose File</code>)</strong> 버튼을 눌러 방금 받은 <code>Justin163_플래너연동_....json</code> 파일을 업로드합니다.
                </li>
                <li>
                  <em>(또는 텍스트 입력칸에 복사한 JSON을 붙여넣고 <code>Import</code> 클릭)</em> 즉시 모든 보유 학생의 레벨·성급·전무·스킬·장비·애용품·능력개방이 반영됩니다!
                </li>
              </ol>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E] leading-relaxed font-medium">
            ⚠️ <strong>주의:</strong> Justin163에서 JSON을 Import 하면 기존에 사이트에 저장되어 있던 학생 목록 위에 덮어씌워집니다. 기존 플래너 데이터가 있다면 먼저 Justin163에서 <code>Export</code>로 백업해 두시는 것을 권장합니다.
          </div>
        </div>
      </div>
    </div>
  );
}
