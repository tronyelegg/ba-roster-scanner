'use client';

import React, { useState } from 'react';
import { StudentData } from '@/types/student';
import { X, Trash2, Check, Sparkles, Volume2 } from 'lucide-react';
import { findPresetByName } from '@/data/students';
import { sound } from '@/lib/sound';
import { SCHOOL_KO, ROLE_KO, ATTACK_BADGE_STYLE, DEFENSE_BADGE_STYLE } from '@/lib/labels';
import { getStudentNicknames } from '@/lib/search';

interface StudentEditModalProps {
  student: StudentData;
  isOpen: boolean;
  isNewRegistration?: boolean;
  onClose: () => void;
  onSave: (updated: StudentData) => void;
  onDelete: (id: string) => void;
}

export default function StudentEditModal({
  student,
  isOpen,
  isNewRegistration = false,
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
  const atkStyle = ATTACK_BADGE_STYLE[formData.attackType];
  const defStyle = DEFENSE_BADGE_STYLE[formData.defenseType];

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#112031]/65 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bg-[#F3F8FD] border-2 border-white w-full max-w-4xl rounded-3xl shadow-[0_24px_60px_rgba(14,35,60,0.45)] overflow-hidden flex flex-col md:flex-row max-h-[92vh]">
        {/* 좌측 쇼케이스: 인게임 학생 상세창 전신 스탠딩 & 메모리얼 배경 */}
        <div className="relative md:w-[42%] min-h-[220px] md:min-h-full bg-gradient-to-b from-[#CFE9FF] via-[#E8F4FF] to-[#D4EAFF] overflow-hidden flex flex-col justify-between p-5 select-none border-b md:border-b-0 md:border-r border-[#D2E3F3]">
          {/* 은은한 메모리얼 로비 아트워크 배경 */}
          {preset?.lobbyUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preset.lobbyUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
              className="absolute inset-0 w-full h-full object-cover opacity-22 blur-[2px] scale-105 pointer-events-none"
            />
          )}
          <div className="absolute inset-0 ba-stripes opacity-40 pointer-events-none" />

          {/* 학원 공식 엠블럼 워터마크 */}
          {preset?.schoolIconUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preset.schoolIconUrl}
              alt=""
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
              className="absolute right-3 top-3 w-24 h-24 object-contain opacity-15 invert pointer-events-none"
            />
          )}

          {/* 상단 학원 & 속성 뱃지 */}
          <div className="relative z-10 flex items-center justify-between">
            <span className="px-2.5 py-1 rounded-full bg-white/85 backdrop-blur text-[#1E3148] text-xs font-extrabold border border-white shadow-xs">
              {SCHOOL_KO[formData.school] || '키보토스'} · {ROLE_KO[formData.role]}
            </span>
            {preset?.voiceUrl && (
              <button
                type="button"
                onClick={() => sound.playCharacterVoice(preset.voiceUrl, preset.remoteVoiceUrl, true)}
                className="px-2.5 py-1 rounded-full bg-[#128AFA] hover:bg-[#0B77E0] text-white text-xs font-bold flex items-center gap-1 shadow-sm transition cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                보이스 재생
              </button>
            )}
          </div>

          {/* 중앙 공식 투명 전신 스탠딩 일러스트 */}
          <div className="relative z-10 flex-1 flex items-center justify-center my-1 max-h-[260px] md:max-h-[360px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preset?.portraitUrl || preset?.collectionUrl || formData.thumbnailUrl}
              alt={formData.name}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                if (preset?.collectionUrl && target.src !== preset.collectionUrl) {
                  target.src = preset.collectionUrl;
                } else {
                  target.src = formData.thumbnailUrl || 'https://schaledb.com/images/student/icon/10059.webp';
                }
              }}
              className="max-h-full w-auto object-contain drop-shadow-[0_12px_20px_rgba(20,55,90,0.28)]"
            />
          </div>

          {/* 하단 인게임 스타일 네임플레이트 & 획득 대사 말풍선 */}
          <div className="relative z-10 space-y-2">
            {preset?.weaponImgUrl && formData.weaponStar > 0 && (
              <div className="bg-white/85 backdrop-blur rounded-xl px-3 py-1.5 border border-white flex items-center justify-between shadow-xs">
                <span className="text-[11px] font-extrabold text-[#0877BD]">
                  고유무기 ★{formData.weaponStar}
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preset.weaponImgUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-7 w-24 object-contain"
                />
              </div>
            )}

            <div className="transform -skew-x-6 bg-[#1E3148] text-white px-3.5 py-2 rounded-lg shadow-md border border-white/80">
              <div className="skew-x-6 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#FF6EA9] text-white text-xs font-black flex-shrink-0">
                      ♥ {formData.bond}
                    </span>
                    <span className="text-lg font-extrabold tracking-tight truncate">{formData.name}</span>
                  </div>
                  {(preset?.enName || formData.originalName) && (
                    <div className="text-[11px] text-[#9BD8FF] font-medium mt-0.5 truncate">
                      {preset?.enName || formData.originalName}
                      {getStudentNicknames(formData.id).length > 0 && (
                        <span className="text-white/60 ml-1.5">
                          · {getStudentNicknames(formData.id).slice(0, 4).join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-xs ${atkStyle.bg} text-white`}>
                    {atkStyle.label}
                  </span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-xs ${defStyle.bg} text-white`}>
                    {defStyle.label}
                  </span>
                </div>
              </div>
            </div>

            {preset?.voiceText && (
              <div className="bg-white/90 backdrop-blur rounded-xl p-2.5 border border-white text-[11px] text-[#334E68] leading-relaxed shadow-xs">
                &ldquo;{preset.voiceText}&rdquo;
              </div>
            )}
          </div>
        </div>

        {/* 우측 편집 패널: 인게임 '기본 정보' 화이트/네이비 탭 스타일 */}
        <div className="md:w-[58%] flex flex-col max-h-[92vh] bg-[#F5F9FD]">
          {/* 모달 상단 탭 헤더 */}
          <div className="ba-navy-bar px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold tracking-tight text-white">
                {isNewRegistration ? '미보유 학생 → 보유 명부 등록' : '학생 육성 기록 보정'}
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded bg-[#3AC8FF]/20 text-[#7CE0FF] font-ba-display italic font-bold">
                {isNewRegistration ? 'NEW ENTRY' : 'BASIC INFO'}
              </span>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 폼 본문 */}
          <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-sm flex-1">
            {/* 레벨 및 인연 랭크 */}
            <div className="grid grid-cols-2 gap-3 bg-white p-3.5 rounded-2xl border border-[#DCEAF7] shadow-2xs">
              <div>
                <label className="block text-xs font-extrabold text-[#486581] mb-1">학생 레벨</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    max="90"
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: Number(e.target.value) })}
                    className="w-full bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl px-3 py-1.5 text-[#1E3148] font-ba-display font-black focus:outline-none focus:border-[#128AFA]"
                  />
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, level: 90 })}
                    className="px-2.5 py-1.5 text-xs rounded-xl bg-[#FFE359] text-[#243342] font-ba-display italic font-black hover:brightness-105 cursor-pointer"
                  >
                    MAX
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#486581] mb-1">인연 랭크 (♥)</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={formData.bond}
                  onChange={(e) => setFormData({ ...formData, bond: Number(e.target.value) })}
                  className="w-full bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl px-3 py-1.5 text-[#D63384] font-ba-display font-black focus:outline-none focus:border-[#FF6EA9]"
                />
              </div>
            </div>

            {/* 성급 및 전용무기 */}
            <div className="bg-white p-3.5 rounded-2xl border border-[#DCEAF7] shadow-2xs">
              <label className="block text-xs font-extrabold text-[#486581] mb-2">신비 해방 / 고유무기</label>
              <div className="grid grid-cols-5 gap-1.5 text-xs font-extrabold text-center">
                {[1, 2, 3, 4, 5].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleWeaponPreset(st, 0)}
                    className={`py-1.5 rounded-lg border transition cursor-pointer ${
                      formData.weaponStar === 0 && formData.star === st
                        ? 'bg-[#FFF3BF] text-[#9C6500] border-[#F59F00] shadow-2xs'
                        : 'bg-[#F5F9FD] border-[#DCEAF7] text-[#627D98] hover:bg-[#EBF4FC]'
                    }`}
                  >
                    {st}★
                  </button>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 text-xs font-extrabold text-center">
                {[1, 2, 3, 4].map((wSt) => (
                  <button
                    key={wSt}
                    type="button"
                    onClick={() => handleWeaponPreset(5, wSt)}
                    className={`py-2 rounded-lg border transition flex items-center justify-center gap-1 cursor-pointer ${
                      formData.weaponStar === wSt
                        ? wSt === 4
                          ? 'bg-gradient-to-r from-[#1DA4FF] to-[#6366F1] text-white border-[#128AFA] shadow-sm'
                          : 'bg-[#DFF4FF] text-[#0568A6] border-[#3AC8FF] shadow-2xs'
                        : 'bg-[#F5F9FD] border-[#DCEAF7] text-[#627D98] hover:bg-[#EBF4FC]'
                    }`}
                  >
                    {wSt >= 3 && <Sparkles className="w-3 h-3" />}
                    전무 {wSt}성
                  </button>
                ))}
              </div>
            </div>

            {/* 스킬 레벨 설정 */}
            <div className="bg-white p-3.5 rounded-2xl border border-[#DCEAF7] shadow-2xs">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-extrabold text-[#486581]">스킬 성장</label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSkillPreset(5, 10, 10, 10)}
                    className="ba-max-pill text-[10px] px-2.5 py-0.5 rounded-md cursor-pointer"
                  >
                    MMMM
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSkillPreset(5, 7, 7, 7)}
                    className="text-[10px] px-2 py-0.5 rounded-md bg-[#EBF4FC] text-[#1E3148] hover:bg-[#DCEBFA] font-bold cursor-pointer"
                  >
                    M777
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSkillPreset(3, 7, 7, 7)}
                    className="text-[10px] px-2 py-0.5 rounded-md bg-[#EBF4FC] text-[#486581] hover:bg-[#DCEBFA] font-bold cursor-pointer"
                  >
                    3777
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[
                  { key: 'ex' as const, label: 'EX (1~5)', max: 5 },
                  { key: 'basic' as const, label: '기본 (1~10)', max: 10 },
                  { key: 'enhanced' as const, label: '강화 (1~10)', max: 10 },
                  { key: 'sub' as const, label: '서브 (1~10)', max: 10 },
                ].map((sk) => (
                  <div key={sk.key}>
                    <span className="block text-[10px] font-bold text-[#627D98] text-center mb-1">{sk.label}</span>
                    <input
                      type="number"
                      min="1"
                      max={sk.max}
                      value={formData.skills[sk.key]}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          skills: {
                            ...formData.skills,
                            [sk.key]: Math.max(1, Math.min(sk.max, Number(e.target.value))),
                          },
                        })
                      }
                      className="w-full bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl py-1.5 text-center font-ba-display font-black text-[#1E3148] focus:outline-none focus:border-[#128AFA]"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 능력 개방 */}
            <div className="bg-white p-3.5 rounded-2xl border border-[#DCEAF7] shadow-2xs">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-extrabold text-[#486581]">능력 개방 (0 ~ 25)</label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, talent: { hp: 25, atk: 25, heal: 25 } })}
                    className="text-[10px] px-2 py-0.5 rounded-md bg-[#D1FAE5] text-[#065F46] font-extrabold cursor-pointer"
                  >
                    25/25/25
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, talent: { hp: 25, atk: 25, heal: 0 } })}
                    className="text-[10px] px-2 py-0.5 rounded-md bg-[#EBF4FC] text-[#1E3148] font-bold cursor-pointer"
                  >
                    25/25/0
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, talent: { hp: 0, atk: 0, heal: 0 } })}
                    className="text-[10px] px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#64748B] font-bold cursor-pointer"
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
                      className="bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl px-2.5 py-1.5 flex items-center justify-between"
                    >
                      <span className="text-[11px] font-bold text-[#486581]">{item.label}</span>
                      <div className="flex items-center gap-0.5">
                        <span className="text-[10px] text-[#829AB1] font-mono">Lv.</span>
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
                          className="w-9 bg-transparent font-ba-display font-black text-[#0F766E] text-right focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 장비 & 애용품 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3.5 rounded-2xl border border-[#DCEAF7] shadow-2xs">
              <div>
                <label className="block text-xs font-extrabold text-[#486581] mb-1.5">장비 티어 (미장착 0)</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1 bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl px-2 py-1.5"
                    >
                      <span className="text-[11px] text-[#829AB1] font-bold">T</span>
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
                        className="w-full bg-transparent font-ba-display font-black text-[#1E3148] text-center focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#486581] mb-1.5">애용품</label>
                <div className="grid grid-cols-3 gap-1.5 text-xs font-extrabold text-center">
                  {[0, 1, 2].map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setFormData({ ...formData, favoriteItemTier: tier })}
                      className={`py-2 rounded-xl border transition cursor-pointer ${
                        formData.favoriteItemTier === tier
                          ? 'bg-[#FFEBF4] text-[#D63384] border-[#F472B6]'
                          : 'bg-[#F2F7FC] border-[#CBDCEB] text-[#627D98] hover:bg-[#EBF4FC]'
                      }`}
                    >
                      {tier === 0 ? '없음' : `T${tier}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 하단 액션 버튼 */}
            <div className="pt-2 flex items-center justify-between gap-3">
              {!isNewRegistration ? (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`'${formData.name}' 학생을 명부에서 삭제하시겠습니까?`)) {
                      onDelete(formData.id);
                      onClose();
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-extrabold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  삭제
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="ba-skew-sub px-4 py-2 rounded-lg text-xs font-extrabold cursor-pointer"
                >
                  <span className="ba-unskew inline-block">취소</span>
                </button>
                <button
                  type="submit"
                  className="ba-skew-btn px-5 py-2 rounded-lg text-xs font-extrabold cursor-pointer"
                >
                  <span className="ba-unskew inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4 stroke-[3]" />
                    {isNewRegistration ? '보유 학생으로 등록' : '저장하기'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
