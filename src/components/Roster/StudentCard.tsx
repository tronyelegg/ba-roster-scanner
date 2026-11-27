'use client';

import React from 'react';
import { StudentData } from '@/types/student';
import { Sparkles, Check } from 'lucide-react';
import {
  ATTACK_BADGE_STYLE,
  DEFENSE_BADGE_STYLE,
  ROLE_KO,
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
}

export default function StudentCard({
  student,
  onClick,
  selectionMode = false,
  isSelected = false,
}: StudentCardProps) {
  const attackStyle = ATTACK_BADGE_STYLE[student.attackType] || {
    bg: 'bg-slate-700',
    text: 'text-slate-300',
    border: 'border-slate-600',
    label: '기타',
  };
  const defenseStyle = DEFENSE_BADGE_STYLE[student.defenseType] || {
    bg: 'bg-slate-800',
    text: 'text-slate-300',
    border: 'border-slate-700',
    label: '기타',
  };

  const isMMMM =
    student.skills.ex === 5 &&
    student.skills.basic === 10 &&
    student.skills.enhanced === 10 &&
    student.skills.sub === 10;

  return (
    <div
      onClick={onClick}
      className={`group relative bg-slate-900/90 hover:bg-slate-850 border rounded-2xl p-4 transition-all duration-200 cursor-pointer shadow-lg flex flex-col justify-between overflow-hidden ${
        selectionMode && isSelected
          ? 'border-rose-500 ring-2 ring-rose-500/40 bg-rose-950/20'
          : 'border-slate-800 hover:border-cyan-500/50 hover:shadow-cyan-500/10'
      }`}
    >
      {/* 선택 모드 체크박스 */}
      {selectionMode && (
        <div
          className={`absolute top-2.5 left-2.5 z-20 w-5 h-5 rounded-md flex items-center justify-center border transition ${
            isSelected
              ? 'bg-rose-500 border-rose-400 text-white shadow'
              : 'bg-slate-950/90 border-slate-500 text-transparent hover:border-rose-400'
          }`}
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        </div>
      )}

      {/* 상단: 썸네일, 이름, 속성, 레벨 */}
      <div>
        <div className="flex items-start gap-3">
          {/* 초상화 & 성급 */}
          <div className="relative">
            <div className="w-16 h-16 rounded-xl bg-slate-950 border-2 border-slate-700 group-hover:border-cyan-400/80 overflow-hidden flex-shrink-0 transition-colors shadow-inner">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={student.thumbnailUrl || 'https://schaledb.com/images/student/icon/10058.webp'}
                alt={student.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://schaledb.com/images/student/icon/10058.webp';
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                loading="lazy"
              />
            </div>
            {/* 전용무기 / 기본 성급 뱃지 */}
            {student.weaponStar >= 4 ? (
              <div className="absolute -bottom-1.5 -right-1 px-1.5 py-0.5 rounded-md bg-indigo-950 text-indigo-200 border border-indigo-400 text-[10px] font-black tracking-tight shadow">
                전4
              </div>
            ) : student.weaponStar > 0 ? (
              <div className="absolute -bottom-1.5 -right-1 px-1.5 py-0.5 rounded-md bg-sky-950 text-cyan-300 border border-cyan-400 text-[10px] font-black tracking-tight shadow">
                전{student.weaponStar}
              </div>
            ) : (
              <div className="absolute -bottom-1.5 -right-1 px-1.5 py-0.5 rounded-md bg-amber-950 text-amber-300 border border-amber-500 text-[10px] font-bold shadow">
                {student.star}★
              </div>
            )}
          </div>

          {/* 우측 텍스트 메타 */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <h3 className="font-bold text-white text-base truncate group-hover:text-cyan-300 transition-colors">
                {student.name}
              </h3>
              <span className="text-xs font-mono font-bold text-cyan-400 bg-cyan-950/80 px-2 py-0.5 rounded-md border border-cyan-800/60 flex-shrink-0">
                Lv.{student.level}
              </span>
            </div>

            <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
              <span>{SCHOOL_KO[student.school] || '기타'}</span>
              <span className="text-slate-600">·</span>
              <span className={student.role === 'Striker' ? 'text-rose-300/90 font-semibold' : 'text-sky-300/90 font-semibold'}>
                {ROLE_KO[student.role]}
              </span>
            </div>

            {/* 공격/방어 속성 & 인연 배지 */}
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${attackStyle.bg} ${attackStyle.text} ${attackStyle.border}`}
              >
                {attackStyle.label}
              </span>
              <span
                className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${defenseStyle.bg} ${defenseStyle.text} ${defenseStyle.border}`}
              >
                {defenseStyle.label}
              </span>
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-pink-950/40 text-pink-300 border border-pink-800/40">
                ♥ {student.bond}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 중앙: 스킬 레벨 박스 */}
      <div className="mt-4 pt-3 border-t border-slate-800/80">
        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
          <span className="flex items-center gap-1 font-medium">
            <Sparkles className="w-3 h-3 text-cyan-400" />
            스킬
          </span>
          {isMMMM && (
            <span className="text-[10px] font-black text-amber-300 bg-amber-500/10 px-1.5 rounded border border-amber-500/30">
              퍼펙트 (MMMM)
            </span>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          {[
            { label: 'EX', val: formatSkillValue(student.skills.ex, true), isMax: student.skills.ex === 5 },
            { label: '기본', val: formatSkillValue(student.skills.basic, false), isMax: student.skills.basic === 10 },
            { label: '강화', val: formatSkillValue(student.skills.enhanced, false), isMax: student.skills.enhanced === 10 },
            { label: '서브', val: formatSkillValue(student.skills.sub, false), isMax: student.skills.sub === 10 },
          ].map((sk, idx) => (
            <div
              key={idx}
              className={`py-1 rounded-lg border ${
                sk.isMax
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-300 font-black'
                  : 'bg-slate-950/60 border-slate-800 text-slate-200 font-semibold'
              }`}
            >
              <div className="text-[9px] text-slate-500 leading-none mb-0.5">{sk.label}</div>
              <div className="text-xs font-mono">{sk.val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 하단: 능력개방 · 장비 티어 · 애용품 */}
      <div className="mt-3 space-y-1.5">
        {hasAnyTalent(student) && (
          <div className="flex items-center justify-between text-[10px] bg-slate-950/70 border border-emerald-800/40 rounded-lg px-2 py-1">
            <span className="text-emerald-400 font-bold">능력개방</span>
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
                      ? 'text-amber-300 font-black'
                      : tl.val > 0
                      ? 'text-cyan-300 font-bold'
                      : 'text-slate-600'
                  }
                >
                  <span className="font-sans text-[9px] text-slate-400 mr-0.5">{tl.label}</span>
                  {tl.val > 0 ? tl.val : '-'}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
          <div className="flex items-center gap-1">
            <span className="text-slate-500 font-sans">장비:</span>
            <span
              className={
                student.equipment.every((e) => e === 0) ? 'text-slate-500 font-sans' : 'text-slate-300 font-semibold'
              }
            >
              {formatEquipmentSummary(student.equipment)}
            </span>
          </div>
          {student.favoriteItemTier > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-950/70 text-indigo-300 border border-indigo-700/50 text-[10px] font-sans font-semibold">
              애용품 T{student.favoriteItemTier}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
