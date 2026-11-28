'use client';

import React from 'react';
import { StudentData } from '@/types/student';
import { Check, PlusCircle } from 'lucide-react';
import { findPresetByName } from '@/data/students';
import {
  ATTACK_BADGE_STYLE,
  DEFENSE_BADGE_STYLE,
  SCHOOL_KO,
  formatSkillValue,
  formatEquipmentSummary,
  getStudentTalent,
  hasAnyTalent,
} from '@/lib/labels';

interface StudentCardProps {
  student: StudentData;
  onClick: () => void;
  selectionMode?: boolean;
  isSelected?: boolean;
  isUnowned?: boolean;
}

export default function StudentCard({
  student,
  onClick,
  selectionMode = false,
  isSelected = false,
  isUnowned = false,
}: StudentCardProps) {
  const preset = findPresetByName(student.name) || findPresetByName(student.id);
  const attackStyle = ATTACK_BADGE_STYLE[student.attackType] || {
    bg: 'bg-slate-600',
    text: 'text-white',
    border: 'border-slate-700',
    solid: '#475569',
    label: '기타',
  };
  const defenseStyle = DEFENSE_BADGE_STYLE[student.defenseType] || {
    bg: 'bg-slate-600',
    text: 'text-white',
    border: 'border-slate-700',
    label: '기타',
  };

  const artSrc = preset?.collectionUrl || student.thumbnailUrl || 'https://schaledb.com/images/student/icon/10059.webp';
  const schoolIcon = preset?.schoolIconUrl;
  const weaponImg = preset?.weaponImgUrl;

  const isMMMM =
    !isUnowned &&
    student.skills.ex === 5 &&
    student.skills.basic === 10 &&
    student.skills.enhanced === 10 &&
    student.skills.sub === 10;

  return (
    <div
      onClick={onClick}
      className={`group relative rounded-2xl backdrop-blur-md transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden ${
        isUnowned
          ? 'bg-[#F4F7FB]/90 border border-dashed border-[#BDCEE0] opacity-85 hover:opacity-100 hover:border-[#128AFA] hover:-translate-y-0.5'
          : selectionMode && isSelected
          ? 'bg-white/95 ring-3 ring-[#FF5A79] border-2 border-[#FF5A79] shadow-lg shadow-rose-500/20 -translate-y-0.5'
          : 'bg-white/95 border border-[#D5E4F2] shadow-[0_6px_20px_-6px_rgba(24,59,96,0.14)] hover:shadow-[0_14px_28px_-6px_rgba(18,138,250,0.26)] hover:border-[#49C6FF] hover:-translate-y-1'
      }`}
    >
      {/* 상단 사선 액센트 바 */}
      <div
        className="h-1.5 w-full"
        style={{
          background: isUnowned
            ? 'linear-gradient(90deg, #94A3B8 0%, #CBD5E1 100%)'
            : student.role === 'Striker'
            ? 'linear-gradient(90deg, #EB4B4B 0%, #FF8566 55%, #3AC8FF 100%)'
            : 'linear-gradient(90deg, #0095FF 0%, #3AC8FF 60%, #7CE0FF 100%)',
        }}
      />

      {/* 선택 모드 체크박스 (보유 학생에만 표시) */}
      {selectionMode && !isUnowned && (
        <div
          className={`absolute top-3.5 left-3 z-30 w-6 h-6 rounded-lg flex items-center justify-center border-2 transition shadow-md ${
            isSelected
              ? 'bg-[#FF4D6D] border-white text-white'
              : 'bg-white/90 border-[#94AFC9] text-transparent group-hover:border-[#FF4D6D]'
          }`}
        >
          <Check className="w-4 h-4 stroke-[3.5]" />
        </div>
      )}

      {/* 상단 비주얼 배너: 공식 반신 일러스트 + 학원 엠블럼 워터마크 */}
      <div
        className={`relative h-32 overflow-hidden ba-card-art-clip ${
          isUnowned
            ? 'bg-gradient-to-br from-[#E2E8F0] via-[#EDF2F7] to-[#DCE4EE]'
            : 'bg-gradient-to-br from-[#E7F3FE] via-[#F4F9FF] to-[#D9ECFF]'
        }`}
      >
        {/* 사선 장식 스트라이프 */}
        <div className="absolute inset-0 ba-stripes opacity-45 pointer-events-none" />

        {/* 학원 공식 엠블럼 워터마크 */}
        {schoolIcon && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={schoolIcon}
            alt=""
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
            className="absolute -right-3 -bottom-3 w-28 h-28 object-contain opacity-[0.13] invert pointer-events-none select-none group-hover:scale-110 transition-transform duration-300"
          />
        )}

        {/* 공식 콜렉션 반신 일러스트 */}
        <div className="absolute left-2 bottom-0 w-28 h-[124px] flex items-end justify-center pointer-events-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={artSrc}
            alt={student.name}
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              if (student.thumbnailUrl && target.src !== student.thumbnailUrl) {
                target.src = student.thumbnailUrl;
              } else {
                target.src = 'https://schaledb.com/images/student/icon/10059.webp';
              }
            }}
            className={`w-full h-full object-cover object-top rounded-t-xl drop-shadow-[0_4px_10px_rgba(18,52,86,0.22)] group-hover:scale-105 transition-all duration-300 ${
              isUnowned ? 'grayscale opacity-50 group-hover:opacity-80' : ''
            }`}
            loading="lazy"
          />
        </div>

        {/* 우측 상단 메타 정보 (레벨 · 인연 하트 · 학원명) */}
        <div className="absolute right-3 top-2.5 flex flex-col items-end gap-1.5 z-10">
          {isUnowned ? (
            <span className="transform -skew-x-10 px-2.5 py-0.5 rounded bg-[#475569] text-white text-xs font-extrabold shadow-sm border border-white/80">
              <span className="inline-block skew-x-10">미보유</span>
            </span>
          ) : (
            <div className="flex items-center gap-1.5">
              {/* 인게임 분홍 하트 인연 뱃지 */}
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#FF6EA9] text-white text-[11px] font-black shadow-sm border border-white">
                ♥ {student.bond}
              </span>
              {/* 인게임 스타일 사선 레벨 뱃지 */}
              <span className="transform -skew-x-10 px-2.5 py-0.5 rounded bg-[#1E3148] text-white text-xs font-ba-display italic font-black shadow-sm border border-white/80">
                <span className="inline-block skew-x-10">Lv.{student.level}</span>
              </span>
            </div>
          )}

          <span className="text-[11px] font-bold text-[#3D5875] bg-white/80 backdrop-blur px-2 py-0.5 rounded-md border border-[#CEE0F0]">
            {SCHOOL_KO[student.school] || '기타'}
          </span>

          {/* 인게임 공격 / 방어 배지 */}
          <div className="flex items-center gap-1 mt-0.5">
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-sm shadow-xs ${attackStyle.bg} ${attackStyle.text}`}
            >
              {attackStyle.label}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-sm shadow-xs ${defenseStyle.bg} ${defenseStyle.text}`}
            >
              {defenseStyle.label}
            </span>
          </div>
        </div>
      </div>

      {/* 인게임 좌측 하단 명찰 오마주 네이비 플레이트 */}
      <div className="px-3.5 -mt-3 relative z-20">
        <div
          className={`transform -skew-x-8 text-white px-3 py-1.5 rounded-md shadow-md border border-white/80 flex items-center justify-between gap-2 ${
            isUnowned
              ? 'bg-gradient-to-r from-[#475569] to-[#64748B]'
              : 'bg-gradient-to-r from-[#1B2D42] via-[#243B56] to-[#2C4766]'
          }`}
        >
          <div className="skew-x-8 min-w-0 flex-1">
            <h3 className="font-extrabold text-[15px] tracking-tight truncate text-white leading-tight">
              {student.name}
            </h3>
            {(student.originalName || preset?.enName) && (
              <span className="block text-[10px] text-white/65 font-medium truncate leading-tight">
                {student.originalName || preset?.enName}
              </span>
            )}
          </div>
          <span
            className={`px-2 py-0.5 text-[10px] font-ba-display italic font-black tracking-wider rounded-xs flex-shrink-0 ${
              student.role === 'Striker' ? 'bg-[#E54545] text-white' : 'bg-[#0095FF] text-white'
            }`}
          >
            {student.role === 'Striker' ? 'STRIKER' : 'SPECIAL'}
          </span>
        </div>
      </div>

      {/* 본문 영역 */}
      {isUnowned ? (
        <div className="p-3.5 pt-3 flex-1 flex flex-col justify-between gap-2">
          <p className="text-[11px] text-[#64748B] leading-relaxed">
            아직 명부에 등록되지 않은 학생입니다. 스캐너로 촬영하거나 클릭해 수동 등록할 수 있습니다.
          </p>
          <div className="w-full py-2 rounded-xl bg-white group-hover:bg-[#128AFA] text-[#128AFA] group-hover:text-white border border-[#BDD6EE] group-hover:border-[#128AFA] text-xs font-extrabold flex items-center justify-center gap-1.5 transition">
            <PlusCircle className="w-3.5 h-3.5" />
            <span>보유 학생으로 등록</span>
          </div>
        </div>
      ) : (
        <div className="p-3.5 pt-2.5 space-y-2.5 flex-1 flex flex-col justify-between">
        {/* 성급 & 전용무기 실물 미니 슬롯 */}
        <div className="flex items-center justify-between bg-[#F3F8FD] border border-[#DCEAF7] rounded-xl px-2.5 py-1.5 min-h-[38px]">
          {student.weaponStar > 0 ? (
            <div className="flex items-center gap-1.5">
              <span
                className={`transform -skew-x-8 px-1.5 py-0.5 rounded text-[11px] font-black border ${
                  student.weaponStar >= 4
                    ? 'bg-gradient-to-r from-[#4BCEFF] to-[#818CF8] text-white border-white shadow-xs'
                    : 'bg-[#DFF4FF] text-[#0877BD] border-[#8AD6FF]'
                }`}
              >
                <span className="inline-block skew-x-8">전{student.weaponStar}</span>
              </span>
              <div className="flex items-center text-[#28B8FF] text-xs tracking-tighter drop-shadow-[0_1px_1px_rgba(14,116,180,0.35)]">
                {Array.from({ length: student.weaponStar }).map((_, i) => (
                  <span key={i}>★</span>
                ))}
              </div>
              {student.weaponLevel > 0 && (
                <span className="text-[11px] font-ba-display italic font-extrabold text-[#4B6582]">
                  Lv.{student.weaponLevel}
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-[#8B6508] bg-[#FFF4CC] border border-[#F7D774] px-1.5 py-0.5 rounded">
                {student.star}성
              </span>
              <div className="flex items-center text-[#FFB800] text-xs tracking-tighter">
                {Array.from({ length: student.star }).map((_, i) => (
                  <span key={i}>★</span>
                ))}
              </div>
            </div>
          )}

          {/* 공식 고유무기 총기 이미지 (개방된 경우 선명하게, 미개방은 은은한 실루엣) */}
          {weaponImg && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={weaponImg}
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
              className={`h-6 w-16 object-contain transition ${
                student.weaponStar > 0 ? 'opacity-95 drop-shadow-xs' : 'opacity-20 grayscale'
              }`}
              loading="lazy"
            />
          )}
        </div>

        {/* 인게임 기울어진 4칸 스킬 카드 */}
        <div>
          <div className="flex items-center justify-between mb-1 px-0.5">
            <span className="text-[10px] font-extrabold text-[#536F8E] uppercase tracking-wider">SKILL GROWTH</span>
            {isMMMM && (
              <span className="ba-max-pill text-[10px] px-2 py-0.2 rounded-full">PERFECT · MMMM</span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {[
              { label: 'EX', val: formatSkillValue(student.skills.ex, true), isMax: student.skills.ex === 5 },
              { label: '기본', val: formatSkillValue(student.skills.basic, false), isMax: student.skills.basic === 10 },
              {
                label: '강화',
                val: formatSkillValue(student.skills.enhanced, false),
                isMax: student.skills.enhanced === 10,
              },
              { label: '서브', val: formatSkillValue(student.skills.sub, false), isMax: student.skills.sub === 10 },
            ].map((sk, idx) => (
              <div
                key={idx}
                className={`transform -skew-x-6 py-1 rounded-md border transition ${
                  sk.isMax
                    ? 'bg-gradient-to-b from-[#FFFDF2] to-[#FFF2BD] border-[#F4C63D] shadow-[0_2px_0_#E6B82E]'
                    : 'bg-white border-[#D6E4F0] shadow-[0_2px_0_#E2ECF5]'
                }`}
              >
                <div className="skew-x-6">
                  <div className="text-[9px] font-bold text-[#6A839E] leading-none mb-0.5">{sk.label}</div>
                  {sk.isMax ? (
                    <div className="text-[11px] font-ba-display italic font-black text-[#C97A00]">MAX</div>
                  ) : (
                    <div className="text-xs font-ba-display font-extrabold text-[#1E3148]">Lv.{sk.val}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 하단: 능력개방 + 장비/애용품 */}
        <div className="space-y-1.5 pt-1 border-t border-[#E6EFF8]">
          {hasAnyTalent(student) && (
            <div className="flex items-center justify-between text-[10px] bg-[#EBF7F4] border border-[#BCE5DC] rounded-lg px-2.5 py-1">
              <span className="text-[#0F766E] font-extrabold">능력개방</span>
              <div className="flex items-center gap-2 font-mono">
                {[
                  { label: '체', val: getStudentTalent(student).hp },
                  { label: '공', val: getStudentTalent(student).atk },
                  { label: '치', val: getStudentTalent(student).heal },
                ].map((tl, i) => (
                  <span
                    key={i}
                    className={
                      tl.val >= 25
                        ? 'text-[#B45309] font-black'
                        : tl.val > 0
                        ? 'text-[#0284C7] font-extrabold'
                        : 'text-[#94A3B8]'
                    }
                  >
                    <span className="font-sans text-[9px] text-[#64748B] mr-0.5">{tl.label}</span>
                    {tl.val > 0 ? tl.val : '-'}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="text-[#6B829E] font-bold">장비</span>
              <span
                className={
                  student.equipment.every((e) => e === 0)
                    ? 'text-[#94A3B8] font-medium'
                    : 'text-[#1E3148] font-ba-display font-extrabold'
                }
              >
                {formatEquipmentSummary(student.equipment)}
              </span>
            </div>
            {student.favoriteItemTier > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#FFEBF4] text-[#D63384] border border-[#FBCFE8] text-[10px] font-extrabold">
                애용품 T{student.favoriteItemTier}
              </span>
            )}
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
