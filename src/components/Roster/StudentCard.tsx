'use client';

import React from 'react';
import { StudentData } from '@/types/student';
import { Star, Shield, Swords, Sparkles, Check } from 'lucide-react';

interface StudentCardProps {
  student: StudentData;
  onClick: () => void;
  selectionMode?: boolean;
  isSelected?: boolean;
}

export default function StudentCard({ student, onClick, selectionMode = false, isSelected = false }: StudentCardProps) {
  // 공격 속성별 스타일
  const attackStyle = {
    Explosive: { bg: 'bg-rose-500/15', text: 'text-rose-400', border: 'border-rose-500/30', label: '폭발' },
    Piercing: { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30', label: '관통' },
    Mystic: { bg: 'bg-blue-500/15', text: 'text-blue-400', border: 'border-blue-500/30', label: '신비' },
    Sonic: { bg: 'bg-purple-500/15', text: 'text-purple-400', border: 'border-purple-500/30', label: '진동' },
  }[student.attackType] || { bg: 'bg-slate-700', text: 'text-slate-300', border: 'border-slate-600', label: '기타' };

  // 스킬 레벨 표시 (최대치 M 표기)
  const formatSkill = (val: number, isEx: boolean) => {
    if (isEx && val === 5) return 'M';
    if (!isEx && val === 10) return 'M';
    return val.toString();
  };

  const isMMMM = student.skills.ex === 5 && 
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
            {/* 전용무기 성급 뱃지 (파란색 전무 별) */}
            {student.weaponStar > 0 ? (
              <div className="absolute -bottom-1.5 -right-1 px-1.5 py-0.2 rounded-md bg-sky-950 text-cyan-300 border border-cyan-400 text-[10px] font-black tracking-tight shadow">
                전{student.weaponStar}
              </div>
            ) : (
              <div className="absolute -bottom-1.5 -right-1 px-1.5 py-0.2 rounded-md bg-amber-950 text-amber-300 border border-amber-500 text-[10px] font-bold shadow">
                {student.star}★
              </div>
            )}
          </div>

          {/* 학생 기본정보 */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <h3 className="font-bold text-slate-100 text-sm truncate group-hover:text-cyan-300 transition-colors">
                {student.name}
              </h3>
              <span className="text-xs font-mono font-bold text-cyan-400 bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-800/50">
                Lv.{student.level}
              </span>
            </div>

            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded font-bold border ${attackStyle.bg} ${attackStyle.text} ${attackStyle.border}`}
              >
                {attackStyle.label}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-slate-800 text-slate-400 border border-slate-700">
                {student.role}
              </span>
              {student.bond > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-pink-950/40 text-pink-300 border border-pink-800/40">
                  ♥ {student.bond}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 중단: 스킬 레벨 요약 (MMMM 등) */}
        <div className="mt-3.5 bg-slate-950/70 rounded-xl p-2.5 border border-slate-800/80">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-cyan-400" />
              스킬
            </span>
            {isMMMM && (
              <span className="text-[10px] font-black text-amber-400 tracking-wider bg-amber-950/80 px-1.5 py-0.2 rounded border border-amber-600/50 animate-pulse">
                PERFECT MMMM
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1 text-center font-mono font-bold text-xs">
            <div className={`py-1 rounded ${student.skills.ex === 5 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'}`}>
              <span className="block text-[9px] text-slate-500 font-normal">EX</span>
              {formatSkill(student.skills.ex, true)}
            </div>
            <div className={`py-1 rounded ${student.skills.basic === 10 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'}`}>
              <span className="block text-[9px] text-slate-500 font-normal">기본</span>
              {formatSkill(student.skills.basic, false)}
            </div>
            <div className={`py-1 rounded ${student.skills.enhanced === 10 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'}`}>
              <span className="block text-[9px] text-slate-500 font-normal">강화</span>
              {formatSkill(student.skills.enhanced, false)}
            </div>
            <div className={`py-1 rounded ${student.skills.sub === 10 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'}`}>
              <span className="block text-[9px] text-slate-500 font-normal">서브</span>
              {formatSkill(student.skills.sub, false)}
            </div>
          </div>
        </div>
      </div>

      {/* 하단: 장비 티어 및 애용품 */}
      <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-1 font-mono">
          <span className="text-[11px] text-slate-500">장비:</span>
          <span className="text-slate-200 font-semibold">
            T{student.equipment[0]} · T{student.equipment[1]} · T{student.equipment[2]}
          </span>
        </div>

        {student.favoriteItemTier > 0 && (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-950/60 text-indigo-300 border border-indigo-700/50 font-bold">
            애용품 T{student.favoriteItemTier}
          </span>
        )}
      </div>
    </div>
  );
}
