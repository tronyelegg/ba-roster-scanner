'use client';

import React, { useState, useMemo } from 'react';
import { StudentData, AttackType, Role } from '@/types/student';
import StudentCard from './StudentCard';
import StudentEditModal from './StudentEditModal';
import { 
  Search, 
  Filter, 
  ArrowUpDown, 
  Download, 
  Upload, 
  Trash2, 
  Sparkles, 
  LayoutGrid, 
  Table, 
  Plus,
  Flame,
  Zap,
  Eye,
  Radio
} from 'lucide-react';
import { STUDENT_PRESETS, createDefaultStudentData } from '@/data/students';

interface RosterViewProps {
  students: StudentData[];
  onUpdateStudent: (student: StudentData) => void;
  onDeleteStudent: (id: string) => void;
  onAddStudent: (student: StudentData) => void;
  onBulkLoad: (students: StudentData[]) => void;
}

export default function RosterView({
  students,
  onUpdateStudent,
  onDeleteStudent,
  onAddStudent,
  onBulkLoad,
}: RosterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAttackType, setSelectedAttackType] = useState<AttackType | 'ALL'>('ALL');
  const [selectedRole, setSelectedRole] = useState<Role | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<'level' | 'weapon' | 'name' | 'recent'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // 모달 상태
  const [editingStudent, setEditingStudent] = useState<StudentData | null>(null);

  // 통계 계산
  const stats = useMemo(() => {
    const total = students.length;
    const weapon3Count = students.filter((s) => s.weaponStar >= 3).length;
    const mmmmCount = students.filter(
      (s) => s.skills.ex === 5 && s.skills.basic === 10 && s.skills.enhanced === 10 && s.skills.sub === 10
    ).length;
    const avgLevel = total > 0 ? Math.round(students.reduce((acc, s) => acc + s.level, 0) / total) : 0;
    return { total, weapon3Count, mmmmCount, avgLevel };
  }, [students]);

  // 필터 및 정렬
  const filteredStudents = useMemo(() => {
    return students
      .filter((s) => {
        const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesAttack = selectedAttackType === 'ALL' || s.attackType === selectedAttackType;
        const matchesRole = selectedRole === 'ALL' || s.role === selectedRole;
        return matchesSearch && matchesAttack && matchesRole;
      })
      .sort((a, b) => {
        if (sortBy === 'level') return b.level - a.level;
        if (sortBy === 'weapon') return b.weaponStar - a.weaponStar || b.weaponLevel - a.weaponLevel;
        if (sortBy === 'name') return a.name.localeCompare(b.name, 'ko');
        if (sortBy === 'recent') {
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        }
        return 0;
      });
  }, [students, searchQuery, selectedAttackType, selectedRole, sortBy]);

  // JSON 내보내기
  const exportData = () => {
    const jsonStr = JSON.stringify(students, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blue_archive_roster_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // JSON 가져오기
  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          onBulkLoad(parsed);
          alert(`${parsed.length}명의 학생 데이터를 성공적으로 불러왔습니다!`);
        }
      } catch {
        alert('올바른 JSON 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
  };

  // 샘플 프리셋 채우기 (빠른 테스트용)
  const loadSamplePreset = () => {
    const samples = STUDENT_PRESETS.slice(0, 8).map(createDefaultStudentData);
    onBulkLoad(samples);
  };

  return (
    <div className="space-y-6">
      {/* 상단 통계 카드 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 backdrop-blur">
          <span className="text-xs text-slate-400 font-semibold block">등록 학생</span>
          <span className="text-2xl font-black text-cyan-400 font-mono mt-1 block">
            {stats.total}
            <span className="text-xs text-slate-500 font-normal ml-1">명</span>
          </span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 backdrop-blur">
          <span className="text-xs text-slate-400 font-semibold block">전용무기 3성</span>
          <span className="text-2xl font-black text-sky-300 font-mono mt-1 block">
            {stats.weapon3Count}
            <span className="text-xs text-slate-500 font-normal ml-1">명</span>
          </span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 backdrop-blur">
          <span className="text-xs text-slate-400 font-semibold block">MMMM 완성</span>
          <span className="text-2xl font-black text-amber-400 font-mono mt-1 block">
            {stats.mmmmCount}
            <span className="text-xs text-slate-500 font-normal ml-1">명</span>
          </span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 backdrop-blur">
          <span className="text-xs text-slate-400 font-semibold block">평균 레벨</span>
          <span className="text-2xl font-black text-emerald-400 font-mono mt-1 block">
            Lv.{stats.avgLevel}
          </span>
        </div>
      </div>

      {/* 필터 및 검색 바 */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          {/* 검색창 */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="학생 이름 검색 (예: 미카, 히나, 드아코...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* 우측 뷰 모드 및 데이터 백업 버튼들 */}
          <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
            <button
              onClick={loadSamplePreset}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition"
              title="테스트용 기본 학생 데이터 불러오기"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              샘플 로드
            </button>

            <button
              onClick={exportData}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition"
              title="JSON 백업 다운로드"
            >
              <Download className="w-3.5 h-3.5" />
              백업
            </button>

            <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5" />
              복원
              <input type="file" accept=".json" onChange={handleImport} className="hidden" />
            </label>

            <div className="h-6 w-px bg-slate-800 mx-1 hidden sm:block" />

            <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg ${
                  viewMode === 'grid' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
                title="카드 그리드 뷰"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg ${
                  viewMode === 'table' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
                title="총력전 요약 테이블 뷰"
              >
                <Table className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 하단 속성 및 정렬 필터 버튼 행 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
          {/* 공격 속성 탭 */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-1">
            <span className="text-xs text-slate-500 mr-1 flex items-center gap-1 font-semibold">
              <Filter className="w-3 h-3" />
              속성:
            </span>
            {[
              { id: 'ALL', label: '전체', color: 'bg-slate-800 text-slate-300' },
              { id: 'Explosive', label: '폭발', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
              { id: 'Piercing', label: '관통', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
              { id: 'Mystic', label: '신비', color: 'bg-blue-500/20 text-blue-300 border-blue-500/40' },
              { id: 'Sonic', label: '진동', color: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSelectedAttackType(tab.id as AttackType | 'ALL')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                  selectedAttackType === tab.id
                    ? `${tab.color} border-current ring-1 ring-cyan-400/40`
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* 정렬 드롭다운 */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <ArrowUpDown className="w-3 h-3" />
              정렬:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'level' | 'weapon' | 'name' | 'recent')}
              className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-lg px-2.5 py-1 focus:outline-none focus:border-cyan-500"
            >
              <option value="recent">최근 인식 순</option>
              <option value="level">레벨 높은 순</option>
              <option value="weapon">전용무기 높은 순</option>
              <option value="name">이름 가나다순</option>
            </select>
          </div>
        </div>
      </div>

      {/* 학생 목록 표시 영역 */}
      {filteredStudents.length === 0 ? (
        <div className="text-center py-16 bg-slate-900/40 border border-dashed border-slate-800 rounded-2xl">
          <Sparkles className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 text-sm font-semibold">등록된 학생이 없거나 검색 결과가 없습니다.</p>
          <p className="text-slate-500 text-xs mt-1">
            위의 실시간 화면 공유를 켜고 블루아카이브 학생 화면을 넘겨보세요!
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredStudents.map((student) => (
            <StudentCard
              key={student.id}
              student={student}
              onClick={() => setEditingStudent(student)}
            />
          ))}
        </div>
      ) : (
        /* 총력전 엑셀형 요약 테이블 뷰 */
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-x-auto shadow-xl">
          <table className="w-full text-left text-xs text-slate-300 border-collapse">
            <thead>
              <tr className="bg-slate-950/80 border-b border-slate-800 text-slate-400 uppercase font-semibold">
                <th className="py-3 px-4">학생</th>
                <th className="py-3 px-3">속성</th>
                <th className="py-3 px-3">레벨</th>
                <th className="py-3 px-3">성급 / 전무</th>
                <th className="py-3 px-3">스킬 (EX / 기 / 강 / 서)</th>
                <th className="py-3 px-3">장비</th>
                <th className="py-3 px-3">애용품</th>
                <th className="py-3 px-3 text-right">인연</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {filteredStudents.map((student) => (
                <tr
                  key={student.id}
                  onClick={() => setEditingStudent(student)}
                  className="hover:bg-slate-800/40 cursor-pointer transition"
                >
                  <td className="py-2.5 px-4 font-sans font-bold text-white flex items-center gap-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={student.thumbnailUrl || 'https://schale.gg/images/student/icon/10058.webp'}
                      alt={student.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://schale.gg/images/student/icon/10058.webp';
                      }}
                      className="w-8 h-8 rounded-lg object-cover border border-slate-700"
                    />
                    {student.name}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="text-[11px] font-sans font-bold">{student.attackType}</span>
                  </td>
                  <td className="py-2.5 px-3 font-bold text-cyan-400">Lv.{student.level}</td>
                  <td className="py-2.5 px-3">
                    {student.weaponStar > 0 ? (
                      <span className="text-cyan-300 font-bold">전{student.weaponStar}</span>
                    ) : (
                      <span className="text-amber-400">{student.star}★</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-bold">
                    <span className="text-amber-300">
                      {student.skills.ex === 5 ? 'M' : student.skills.ex}
                    </span>
                    <span className="text-slate-500"> / </span>
                    {student.skills.basic === 10 ? 'M' : student.skills.basic}
                    <span className="text-slate-500"> / </span>
                    {student.skills.enhanced === 10 ? 'M' : student.skills.enhanced}
                    <span className="text-slate-500"> / </span>
                    {student.skills.sub === 10 ? 'M' : student.skills.sub}
                  </td>
                  <td className="py-2.5 px-3">
                    T{student.equipment[0]} · T{student.equipment[1]} · T{student.equipment[2]}
                  </td>
                  <td className="py-2.5 px-3">
                    {student.favoriteItemTier > 0 ? `T${student.favoriteItemTier}` : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-pink-300 font-bold">♥ {student.bond}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 상세 편집 모달 */}
      {editingStudent && (
        <StudentEditModal
          student={editingStudent}
          isOpen={!!editingStudent}
          onClose={() => setEditingStudent(null)}
          onSave={onUpdateStudent}
          onDelete={onDeleteStudent}
        />
      )}
    </div>
  );
}
