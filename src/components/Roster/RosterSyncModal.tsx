'use client';

import React, { useState, useEffect } from 'react';
import { StudentData } from '@/types/student';
import { buildZeroServerSyncUrl, decodeRosterSyncCode } from '@/lib/syncCode';
import { Link2, Copy, Check, ArrowDownToLine, X, ShieldCheck } from 'lucide-react';

interface RosterSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: StudentData[];
  onApplySyncedStudents: (incoming: StudentData[], mode: 'merge' | 'replace') => void;
}

export default function RosterSyncModal({
  isOpen,
  onClose,
  students,
  onApplySyncedStudents,
}: RosterSyncModalProps) {
  const [syncCode, setSyncCode] = useState<string>('');
  const [syncUrl, setSyncUrl] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'url' | 'code' | null>(null);
  const [inputCode, setInputCode] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (students.length === 0) {
      setSyncCode('');
      setSyncUrl('');
      return;
    }
    buildZeroServerSyncUrl(students)
      .then(({ code, url }) => {
        setSyncCode(code);
        setSyncUrl(url);
      })
      .catch((err) => {
        console.error('동기화 코드 생성 오류:', err);
      });
  }, [isOpen, students]);

  if (!isOpen) return null;

  const copyText = async (text: string, type: 'url' | 'code') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2500);
    } catch {
      alert('복사에 실패했습니다. 텍스트를 직접 선택해 복사해주세요.');
    }
  };

  const handleImportCode = async (mode: 'merge' | 'replace') => {
    setErrorMsg('');
    if (!inputCode.trim()) {
      setErrorMsg('동기화 코드 또는 공유 링크를 붙여넣어 주세요.');
      return;
    }
    try {
      const decoded = await decodeRosterSyncCode(inputCode);
      if (decoded.length === 0) {
        setErrorMsg('코드 안에 등록된 학생 데이터가 없습니다.');
        return;
      }
      onApplySyncedStudents(decoded, mode);
      setInputCode('');
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '올바르지 않은 동기화 코드입니다.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#112031]/65 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white border-2 border-white w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl">
        <div className="ba-navy-bar px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#3AC8FF]" />
            <h3 className="text-sm font-extrabold text-white">무서버(Zero-Server) 타 기기 동기화</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs text-[#334E68]">
          <div className="p-3 rounded-2xl bg-[#EEF7FF] border border-[#BEE1FF] flex items-start gap-2.5 text-[#184E77]">
            <ShieldCheck className="w-4 h-4 text-[#128AFA] flex-shrink-0 mt-0.5" />
            <p className="leading-relaxed font-medium">
              <strong>로그인 · 외부 서버 전송 0%!</strong> 학생 데이터를 초압축 바이너리 문자열로 변환합니다. URL의{' '}
              <code>#sync=...</code> 영역은 브라우저 표준상 서버로 절대 전송되지 않으며 오직 기기 브라우저 안에서만 복원됩니다.
            </p>
          </div>

          {/* 1. 현재 기기 데이터 내보내기 */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-[#1E2D40] text-xs">
                1. 현재 기기 명부 내보내기 ({students.length}명)
              </span>
              {syncCode && (
                <span className="text-[11px] font-mono text-[#627D98]">코드 길이: {syncCode.length}자</span>
              )}
            </div>

            {students.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#829AB1] text-center">
                등록된 보유 학생이 있을 때 동기화 링크와 코드가 생성됩니다.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={syncUrl}
                    className="flex-1 bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl px-3 py-2 font-mono text-[11px] text-[#1E2D40]"
                  />
                  <button
                    onClick={() => copyText(syncUrl, 'url')}
                    className="ba-skew-btn px-3.5 py-2 rounded-lg font-extrabold cursor-pointer flex-shrink-0"
                  >
                    <span className="ba-unskew inline-flex items-center gap-1">
                      {copiedType === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedType === 'url' ? '링크 복사됨' : '원클릭 링크 복사'}</span>
                    </span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={syncCode}
                    className="flex-1 bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl px-3 py-2 font-mono text-[11px] text-[#536F8E]"
                  />
                  <button
                    onClick={() => copyText(syncCode, 'code')}
                    className="ba-skew-sub px-3.5 py-2 rounded-lg font-extrabold cursor-pointer flex-shrink-0"
                  >
                    <span className="ba-unskew inline-flex items-center gap-1">
                      {copiedType === 'code' ? (
                        <Check className="w-3.5 h-3.5 text-[#059669]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#128AFA]" />
                      )}
                      <span>{copiedType === 'code' ? '코드 복사됨' : '코드만 복사'}</span>
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <hr className="border-[#E2EDF7]" />

          {/* 2. 다른 기기에서 코드 붙여넣어 동기화 */}
          <div className="space-y-2.5">
            <span className="font-extrabold text-[#1E2D40] text-xs block">
              2. 다른 기기에서 복사한 코드 / 링크 붙여넣기
            </span>
            <textarea
              rows={3}
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="SCHALE1:Z.... 코드 또는 https://.../#sync=... 링크를 여기에 붙여넣으세요."
              className="w-full bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl px-3 py-2 font-mono text-[11px] text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
            />
            {errorMsg && <p className="text-[#E11D48] font-bold text-[11px]">{errorMsg}</p>}

            <div className="flex flex-wrap gap-2 justify-end pt-1">
              <button
                onClick={() => handleImportCode('replace')}
                className="ba-skew-sub px-3.5 py-2 rounded-lg font-extrabold border-[#FDA4AF]! text-[#E11D48]! cursor-pointer"
                title="현재 기기 목록을 지우고 가져온 데이터로 완전히 교체합니다"
              >
                <span className="ba-unskew inline-block">전체 덮어쓰기</span>
              </button>
              <button
                onClick={() => handleImportCode('merge')}
                className="ba-skew-btn px-4 py-2 rounded-lg font-extrabold cursor-pointer"
                title="기존 학생을 유지하면서 가져온 학생 정보를 합치고 최신화합니다"
              >
                <span className="ba-unskew inline-flex items-center gap-1.5">
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>기존 명부와 병합 (추천)</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
