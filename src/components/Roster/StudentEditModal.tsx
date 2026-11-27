'use client';

import React, { useState } from 'react';
import { StudentData } from '@/types/student';
import { X, Trash2, Check, Sparkles, Volume2 } from 'lucide-react';
import { findPresetByName } from '@/data/students';
import { sound } from '@/lib/sound';

interface StudentEditModalProps {
  student: StudentData;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: StudentData) => void;
  onDelete: (id: string) => void;
}

export default function StudentEditModal({
  student,
  isOpen,
  onClose,
  onSave,
  onDelete,
}: StudentEditModalProps) {
  const [formData, setFormData] = useState<StudentData>({
    ...student,
    talent: student.talent ?? { hp: 0, atk: 0, heal: 0 },
  });

  if (!isOpen) return null;

  const preset = findPresetByName(formData.name) || findPresetByName(formData.id);

  const handleSkillPreset = (ex: number, basic: number, enhanced: number, sub: number) => {
    setFormData((prev) => ({
      ...prev,
      skills: { ex, basic, enhanced, sub },
    }));
  };

  const handleWeaponPreset = (star: number, weaponStar: number) => {
    setFormData((prev) => ({
      ...prev,
      star,
      weaponStar,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...formData,
      updatedAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* 모달 헤더 */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={formData.thumbnailUrl || 'https://schaledb.com/images/student/icon/10058.webp'}
              alt={formData.name}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.target as HTMLImageElement).src = 'https://schaledb.com/images/student/icon/10058.webp';
              }}
              className="w-10 h-10 rounded-lg object-cover border border-slate-700"
            />
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                {formData.name}
                <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-normal">
                  상태 수정
                </span>
                {preset?.voiceUrl && (
                  <button
                    type="button"
                    onClick={() => sound.playCharacterVoice(preset.voiceUrl, preset.remoteVoiceUrl, true)}
                    className="px-2 py-0.5 rounded-md bg-cyan-950/70 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/60 text-[11px] font-semibold flex items-center gap-1 transition"
                    title={preset.voiceText || '획득 대사 듣기'}
                  >
                    <Volume2 className="w-3 h-3" />
                    대사 듣기
                  </button>
                )}
              </h2>
              <span className="text-xs text-slate-400 line-clamp-1">
                {preset?.voiceText ? `“${preset.voiceText}”` : '인식된 육성 정보를 수동으로 보정합니다.'}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 모달 폼 본문 */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-5 text-sm text-slate-300">
          {/* 레벨 & 인연 랭크 */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">학생 레벨</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={formData.level}
                  onChange={(e) => setFormData({ ...formData, level: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono font-bold focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, level: 90 })}
                  className="px-2.5 py-2 text-xs bg-slate-800 hover:bg-slate-700 text-cyan-400 font-bold rounded-lg"
                >
                  Max
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">인연 랭크 (♥)</label>
              <input
                type="number"
                min="1"
                max="100"
                value={formData.bond}
                onChange={(e) => setFormData({ ...formData, bond: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono font-bold focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {/* 성급 및 전용무기 */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5">기본 성급 / 전용무기</label>
            <div className="grid grid-cols-5 gap-1.5 text-xs font-bold text-center">
              {[1, 2, 3, 4, 5].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleWeaponPreset(st, 0)}
                  className={`py-1.5 rounded-lg border transition ${
                    formData.weaponStar === 0 && formData.star === st
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  {st}성
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5 text-xs font-bold text-center">
              {[1, 2, 3, 4].map((wSt) => (
                <button
                  key={wSt}
                  type="button"
                  onClick={() => handleWeaponPreset(5, wSt)}
                  className={`py-2 rounded-lg border transition flex items-center justify-center gap-1 ${
                    formData.weaponStar === wSt
                      ? wSt === 4
                        ? 'bg-indigo-500/30 text-indigo-200 border-indigo-400 shadow-[0_0_10px_#818cf840]'
                        : 'bg-sky-500/25 text-cyan-200 border-cyan-400'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  {wSt >= 3 && <Sparkles className="w-3 h-3" />}
                  전무 {wSt}성
                </button>
              ))}
            </div>
          </div>

          {/* 스킬 레벨 설정 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-400">스킬 레벨</label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSkillPreset(5, 10, 10, 10)}
                  className="text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold hover:bg-amber-500/30 transition"
                >
                  MMMM
                </button>
                <button
                  type="button"
                  onClick={() => handleSkillPreset(5, 7, 7, 7)}
                  className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 font-bold transition"
                >
                  M777
                </button>
                <button
                  type="button"
                  onClick={() => handleSkillPreset(3, 7, 7, 7)}
                  className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 font-bold transition"
                >
                  3777
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div>
                <span className="block text-[11px] text-slate-500 text-center mb-1">EX (1~5)</span>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={formData.skills.ex}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      skills: { ...formData.skills, ex: Number(e.target.value) },
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg py-1.5 text-center font-bold text-white font-mono"
                />
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 text-center mb-1">기본 (1~10)</span>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={formData.skills.basic}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      skills: { ...formData.skills, basic: Number(e.target.value) },
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg py-1.5 text-center font-bold text-white font-mono"
                />
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 text-center mb-1">강화 (1~10)</span>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={formData.skills.enhanced}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      skills: { ...formData.skills, enhanced: Number(e.target.value) },
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg py-1.5 text-center font-bold text-white font-mono"
                />
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 text-center mb-1">서브 (1~10)</span>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={formData.skills.sub}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      skills: { ...formData.skills, sub: Number(e.target.value) },
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg py-1.5 text-center font-bold text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* 장비 티어 설정 */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">
              장비 티어 (1번 / 2번 / 3번 슬롯 · 미장착은 0)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5">
                  <span className="text-xs text-slate-500 font-mono">T</span>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={formData.equipment[idx]}
                    onChange={(e) => {
                      const newEq = [...formData.equipment] as [number, number, number];
                      newEq[idx] = Math.max(0, Math.min(10, Number(e.target.value)));
                      setFormData({ ...formData, equipment: newEq });
                    }}
                    className="w-full bg-transparent font-mono font-bold text-white text-center focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 능력 개방 (최대체력 / 공격력 / 치유력) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-400">능력 개방 (체력 / 공격 / 치유 · 0~25)</label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, talent: { hp: 25, atk: 25, heal: 25 } })}
                  className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold hover:bg-emerald-500/30"
                >
                  25/25/25
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, talent: { hp: 25, atk: 25, heal: 0 } })}
                  className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 font-bold"
                >
                  25/25/0
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, talent: { hp: 0, atk: 0, heal: 0 } })}
                  className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 hover:bg-slate-700 font-bold"
                >
                  초기화
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'hp' as const, label: '최대체력' },
                { key: 'atk' as const, label: '공격력' },
                { key: 'heal' as const, label: '치유력' },
              ].map((item) => {
                const curTalent = formData.talent ?? { hp: 0, atk: 0, heal: 0 };
                return (
                  <div
                    key={item.key}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 flex items-center justify-between"
                  >
                    <span className="text-[11px] text-slate-400">{item.label}</span>
                    <div className="flex items-center gap-0.5">
                      <span className="text-[10px] text-slate-500 font-mono">Lv.</span>
                      <input
                        type="number"
                        min="0"
                        max="25"
                        value={curTalent[item.key]}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(25, Number(e.target.value)));
                          setFormData({
                            ...formData,
                            talent: { ...curTalent, [item.key]: val },
                          });
                        }}
                        className="w-10 bg-transparent font-mono font-bold text-emerald-300 text-right focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 애용품 티어 */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">애용품</label>
            <div className="grid grid-cols-3 gap-2 text-xs font-bold text-center">
              {[0, 1, 2].map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setFormData({ ...formData, favoriteItemTier: tier })}
                  className={`py-2 rounded-lg border transition ${
                    formData.favoriteItemTier === tier
                      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  {tier === 0 ? '없음' : `티어 ${tier}`}
                </button>
              ))}
            </div>
          </div>

          {/* 하단 액션 버튼 */}
          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (confirm(`'${formData.name}' 학생을 도감에서 삭제하시겠습니까?`)) {
                  onDelete(formData.id);
                  onClose();
                }
              }}
              className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-4 h-4" />
              삭제
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                취소
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-cyan-500/20 transition"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                저장하기
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
