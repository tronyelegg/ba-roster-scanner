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
  CheckSquare,
  FileCode2,
  FileSpreadsheet,
  Check,
  X,
} from 'lucide-react';
import { getSamplePresets, createDefaultStudentData, repairStudentList } from '@/data/students';
import {
  ROLE_KO,
  ATTACK_KO,
  DEFENSE_KO,
  SCHOOL_KO,
  ATTACK_BADGE_STYLE,
  DEFENSE_BADGE_STYLE,
  formatSkillValue,
  formatSkillSummary,
  formatGradeText,
  formatEquipmentSummary,
  getStudentTalent,
  hasAnyTalent,
  formatTalentSummary,
} from '@/lib/labels';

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
  onBulkLoad,
}: RosterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAttackType, setSelectedAttackType] = useState<AttackType | 'ALL'>('ALL');
  const [selectedRole, setSelectedRole] = useState<Role | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<'level' | 'weapon' | 'name' | 'bond' | 'recent'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // 모달 및 선택 모드 상태
  const [editingStudent, setEditingStudent] = useState<StudentData | null>(null);
  const [selectionMode, setSelectionMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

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

  // 필터 및 정렬 (한글명·영문명·학원명 검색 모두 지원)
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        const schoolKo = SCHOOL_KO[s.school] || '';
        const matchesSearch =
          !q ||
          s.name.toLowerCase().includes(q) ||
          (s.originalName && s.originalName.toLowerCase().includes(q)) ||
          schoolKo.includes(q);
        const matchesAttack = selectedAttackType === 'ALL' || s.attackType === selectedAttackType;
        const matchesRole = selectedRole === 'ALL' || s.role === selectedRole;
        return matchesSearch && matchesAttack && matchesRole;
      })
      .sort((a, b) => {
        if (sortBy === 'level') return b.level - a.level || b.weaponStar - a.weaponStar;
        if (sortBy === 'weapon') return b.weaponStar - a.weaponStar || b.weaponLevel - a.weaponLevel || b.level - a.level;
        if (sortBy === 'bond') return b.bond - a.bond || b.level - a.level;
        if (sortBy === 'name') return a.name.localeCompare(b.name, 'ko');
        if (sortBy === 'recent') {
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        }
        return 0;
      });
  }, [students, searchQuery, selectedAttackType, selectedRole, sortBy]);

  // JSON 백업 내보내기 (복원용 원본)
  const exportData = () => {
    const jsonStr = JSON.stringify(students, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `블루아카이브_백업_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // XML 특수문자 이스케이프
  const escapeXml = (str: string | number) =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  // 깔끔한 한글 중심 XML 내보내기 (불필요한 ID·날짜·루트속성 제거, 엑셀/시트 열람 최적화)
  const exportXml = () => {
    const targetList = filteredStudents.length > 0 ? filteredStudents : students;
    const xmlItems = targetList
      .map((s) => {
        const roleKo = ROLE_KO[s.role] || s.role;
        const atkKo = ATTACK_KO[s.attackType] || s.attackType;
        const defKo = DEFENSE_KO[s.defenseType] || s.defenseType;
        const schoolKo = SCHOOL_KO[s.school] || '기타';
        const gradeKo = formatGradeText(s);
        const weaponLv = s.weaponStar > 0 && s.weaponLevel > 0 ? String(s.weaponLevel) : '-';
        const skillSum = formatSkillSummary(s.skills);
        const eqText = formatEquipmentSummary(s.equipment, ' / ');
        const favText = s.favoriteItemTier > 0 ? `T${s.favoriteItemTier}` : '-';
        const tl = getStudentTalent(s);
        const talentText = formatTalentSummary(s, ' / ');

        return `  <학생>
    <이름>${escapeXml(s.name)}</이름>
    <학원>${escapeXml(schoolKo)}</학원>
    <역할>${escapeXml(roleKo)}</역할>
    <공격속성>${escapeXml(atkKo)}</공격속성>
    <방어장갑>${escapeXml(defKo)}</방어장갑>
    <레벨>${s.level}</레벨>
    <성급>${escapeXml(gradeKo)}</성급>
    <무기레벨>${escapeXml(weaponLv)}</무기레벨>
    <스킬요약>${escapeXml(skillSum)}</스킬요약>
    <EX>${escapeXml(formatSkillValue(s.skills.ex, true))}</EX>
    <기본>${escapeXml(formatSkillValue(s.skills.basic, false))}</기본>
    <강화>${escapeXml(formatSkillValue(s.skills.enhanced, false))}</강화>
    <서브>${escapeXml(formatSkillValue(s.skills.sub, false))}</서브>
    <능력개방>${escapeXml(talentText)}</능력개방>
    <개방_체력>${tl.hp}</개방_체력>
    <개방_공격>${tl.atk}</개방_공격>
    <개방_치유>${tl.heal}</개방_치유>
    <장비>${escapeXml(eqText)}</장비>
    <애용품>${escapeXml(favText)}</애용품>
    <인연랭크>${s.bond}</인연랭크>
  </학생>`;
      })
      .join('\n');

    const xmlStr = `<?xml version="1.0" encoding="UTF-8"?>\n<학생목록>\n${xmlItems}\n</학생목록>`;
    const blob = new Blob([xmlStr], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `블루아카이브_학생현황_${new Date().toISOString().slice(0, 10)}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 엑셀(CSV) 바로 열기용 내보내기 (UTF-8 BOM 적용으로 엑셀 한글 깨짐 0%)
  const exportCsv = () => {
    const targetList = filteredStudents.length > 0 ? filteredStudents : students;
    const headers = [
      '이름',
      '학원',
      '역할',
      '공격속성',
      '방어장갑',
      '레벨',
      '성급',
      '무기레벨',
      '스킬요약',
      'EX',
      '기본',
      '강화',
      '서브',
      '능력개방(체/공/치)',
      '개방_체력',
      '개방_공격',
      '개방_치유',
      '장비',
      '애용품',
      '인연랭크',
    ];

    const escapeCsv = (val: string | number) => {
      const s = String(val);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = targetList.map((s) => {
      const tl = getStudentTalent(s);
      return [
        s.name,
        SCHOOL_KO[s.school] || '기타',
        ROLE_KO[s.role] || s.role,
        ATTACK_KO[s.attackType] || s.attackType,
        DEFENSE_KO[s.defenseType] || s.defenseType,
        s.level,
        formatGradeText(s),
        s.weaponStar > 0 && s.weaponLevel > 0 ? s.weaponLevel : '-',
        `="${formatSkillSummary(s.skills)}"`,
        formatSkillValue(s.skills.ex, true),
        formatSkillValue(s.skills.basic, false),
        formatSkillValue(s.skills.enhanced, false),
        formatSkillValue(s.skills.sub, false),
        formatTalentSummary(s, ' / '),
        tl.hp,
        tl.atk,
        tl.heal,
        formatEquipmentSummary(s.equipment, ' / '),
        s.favoriteItemTier > 0 ? `T${s.favoriteItemTier}` : '-',
        s.bond,
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `블루아카이브_학생현황_${new Date().toISOString().slice(0, 10)}.csv`;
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
          const repaired = repairStudentList(parsed);
          onBulkLoad(repaired);
          alert(`${repaired.length}명의 학생 데이터를 성공적으로 불러왔습니다!`);
        }
      } catch {
        alert('올바른 JSON 백업 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
  };

  // 샘플 프리셋 채우기 (기존 데이터 유지 + 없는 샘플만 병합)
  const loadSamplePreset = () => {
    const samples = getSamplePresets().map(createDefaultStudentData);
    const existingIds = new Set(students.map((s) => s.id));
    const newSamples = samples.filter((s) => !existingIds.has(s.id));
    if (newSamples.length === 0) {
      alert('이미 모든 테스트 샘플 학생이 목록에 포함되어 있습니다.');
      return;
    }
    onBulkLoad([...students, ...newSamples]);
  };

  // 다중 선택 및 삭제 관련 함수
  const toggleSelectStudent = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectionMode = () => {
    setSelectionMode((prev) => !prev);
    setSelectedIds(new Set());
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredStudents.map((s) => s.id)));
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  const handleDeleteSelected = () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`선택한 ${selectedIds.size}명의 학생 데이터를 삭제하시겠습니까?`)) return;
    onBulkLoad(students.filter((s) => !selectedIds.has(s.id)));
    setSelectedIds(new Set());
    setSelectionMode(false);
  };

  const handleDeleteAll = () => {
    if (students.length === 0) return;
    if (!confirm(`등록된 모든 학생(${students.length}명) 데이터를 전부 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`))
      return;
    onBulkLoad([]);
    setSelectedIds(new Set());
    setSelectionMode(false);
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
          <span className="text-xs text-slate-400 font-semibold block">전용무기 3성 이상</span>
          <span className="text-2xl font-black text-sky-300 font-mono mt-1 block">
            {stats.weapon3Count}
            <span className="text-xs text-slate-500 font-normal ml-1">명</span>
          </span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 backdrop-blur">
          <span className="text-xs text-slate-400 font-semibold block">퍼펙트 (MMMM)</span>
          <span className="text-2xl font-black text-amber-400 font-mono mt-1 block">
            {stats.mmmmCount}
            <span className="text-xs text-slate-500 font-normal ml-1">명</span>
          </span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 backdrop-blur">
          <span className="text-xs text-slate-400 font-semibold block">평균 레벨</span>
          <span className="text-2xl font-black text-emerald-400 font-mono mt-1 block">Lv.{stats.avgLevel}</span>
        </div>
      </div>

      {/* 필터 및 검색 바 */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-center justify-between">
          {/* 검색창 */}
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="학생 이름 또는 학원 검색 (예: 미카, 밀레니엄...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* 우측 뷰 모드 및 데이터 내보내기/삭제 버튼들 */}
          <div className="flex items-center gap-2 w-full lg:w-auto justify-end flex-wrap">
            <button
              onClick={loadSamplePreset}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition"
              title="기존 데이터를 유지하며 테스트용 샘플 학생 추가"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              샘플 추가
            </button>

            <button
              onClick={exportCsv}
              className="px-3 py-2 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-700/50 text-xs font-semibold flex items-center gap-1.5 transition"
              title="엑셀에서 바로 열리는 한글 표(CSV) 다운로드"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              엑셀(CSV)
            </button>

            <button
              onClick={exportXml}
              className="px-3 py-2 rounded-xl bg-sky-950/60 hover:bg-sky-900/60 text-sky-300 border border-sky-700/50 text-xs font-semibold flex items-center gap-1.5 transition"
              title="깔끔한 한글 항목으로 정리된 XML 다운로드"
            >
              <FileCode2 className="w-3.5 h-3.5 text-sky-400" />
              XML
            </button>

            <button
              onClick={exportData}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition"
              title="복원용 원본 JSON 백업"
            >
              <Download className="w-3.5 h-3.5" />
              백업
            </button>

            <label
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
              title="백업한 JSON 파일 불러오기"
            >
              <Upload className="w-3.5 h-3.5" />
              복원
              <input type="file" accept=".json" onChange={handleImport} className="hidden" />
            </label>

            <button
              onClick={toggleSelectionMode}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
                selectionMode
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-transparent'
              }`}
              title="여러 학생을 체크하여 삭제"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              {selectionMode ? '선택 취소' : '선택 삭제'}
            </button>

            {students.length > 0 && (
              <button
                onClick={handleDeleteAll}
                className="px-3 py-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 text-rose-400 border border-rose-800/60 text-xs font-semibold flex items-center gap-1.5 transition"
                title="등록된 모든 학생 삭제"
              >
                <Trash2 className="w-3.5 h-3.5" />
                전체 삭제
              </button>
            )}

            <div className="h-6 w-px bg-slate-800 mx-0.5 hidden sm:block" />

            <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
              <button
                onClick={() => setViewMode('grid')}
                className={`px-2 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                  viewMode === 'grid' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
                title="카드 뷰"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">카드</span>
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`px-2 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                  viewMode === 'table' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
                title="한눈에 보는 요약 표 뷰"
              >
                <Table className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">표</span>
              </button>
            </div>
          </div>
        </div>

        {/* 하단 속성·역할 및 정렬 필터 행 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-3">
            {/* 공격 속성 필터 */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-1">
              <span className="text-xs text-slate-500 mr-0.5 flex items-center gap-1 font-semibold">
                <Filter className="w-3 h-3" />
                공격:
              </span>
              {[
                { id: 'ALL', label: '전체', color: 'bg-slate-800 text-slate-200' },
                { id: 'Explosive', label: '폭발', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
                { id: 'Piercing', label: '관통', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
                { id: 'Mystic', label: '신비', color: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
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

            {/* 역할 필터 */}
            <div className="flex items-center gap-1.5 py-1">
              <span className="text-xs text-slate-500 mr-0.5 font-semibold">역할:</span>
              {[
                { id: 'ALL', label: '전체', color: 'bg-slate-800 text-slate-200' },
                { id: 'Striker', label: '스트라이커', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
                { id: 'Special', label: '스페셜', color: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedRole(tab.id as Role | 'ALL')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                    selectedRole === tab.id
                      ? `${tab.color} border-current ring-1 ring-cyan-400/40`
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* 정렬 드롭다운 */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <ArrowUpDown className="w-3 h-3" />
              정렬:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'level' | 'weapon' | 'name' | 'bond' | 'recent')}
              className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-lg px-2.5 py-1 focus:outline-none focus:border-cyan-500"
            >
              <option value="recent">최근 스캔 순</option>
              <option value="level">레벨 높은 순</option>
              <option value="weapon">전용무기 높은 순</option>
              <option value="bond">인연 랭크 순</option>
              <option value="name">이름 가나다순</option>
            </select>
          </div>
        </div>
      </div>

      {/* 다중 선택 모드 액션 바 */}
      {selectionMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-950/30 border border-rose-500/40 animate-in fade-in duration-150">
          <div className="flex items-center gap-2 text-xs text-rose-200 font-semibold">
            <CheckSquare className="w-4 h-4 text-rose-400" />
            <span>삭제할 학생을 클릭하여 선택하세요.</span>
            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono">
              {selectedIds.size}명 선택됨
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={selectAllFiltered}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
            >
              현재 목록 전체 선택
            </button>
            <button
              onClick={deselectAll}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
            >
              선택 해제
            </button>
            <button
              onClick={handleDeleteSelected}
              disabled={selectedIds.size === 0}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1.5 transition shadow"
            >
              <Trash2 className="w-3.5 h-3.5" />
              선택 삭제 ({selectedIds.size})
            </button>
            <button
              onClick={toggleSelectionMode}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
              title="선택 모드 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 학생 목록 표시 영역 */}
      {filteredStudents.length === 0 ? (
        <div className="text-center py-16 bg-slate-900/40 border border-dashed border-slate-800 rounded-2xl">
          <Sparkles className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 text-sm font-semibold">등록된 학생이 없거나 검색 결과가 없습니다.</p>
          <p className="text-slate-500 text-xs mt-1">
            위의 실시간 화면 공유 또는 사진 업로드를 이용해 학생을 등록해보세요!
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredStudents.map((student) => (
            <StudentCard
              key={student.id}
              student={student}
              selectionMode={selectionMode}
              isSelected={selectedIds.has(student.id)}
              onClick={() => {
                if (selectionMode) {
                  toggleSelectStudent(student.id);
                } else {
                  setEditingStudent(student);
                }
              }}
            />
          ))}
        </div>
      ) : (
        /* 한글 UX 최적화 요약 테이블 뷰 */
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-x-auto shadow-xl">
          <table className="w-full text-left text-xs text-slate-300 border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-slate-950/90 border-b border-slate-800 text-slate-400 font-bold">
                {selectionMode && <th className="py-3.5 px-3 w-10 text-center">선택</th>}
                <th
                  onClick={() => setSortBy('name')}
                  className="py-3.5 px-4 cursor-pointer hover:text-cyan-400 transition"
                >
                  학생 ↕
                </th>
                <th className="py-3.5 px-3">학원 / 역할</th>
                <th className="py-3.5 px-3">공격 / 방어</th>
                <th
                  onClick={() => setSortBy('level')}
                  className="py-3.5 px-3 cursor-pointer hover:text-cyan-400 transition"
                >
                  레벨 ↕
                </th>
                <th
                  onClick={() => setSortBy('weapon')}
                  className="py-3.5 px-3 cursor-pointer hover:text-cyan-400 transition"
                >
                  성급 / 고유무기 ↕
                </th>
                <th className="py-3.5 px-3">스킬 (EX · 기본 · 강화 · 서브)</th>
                <th className="py-3.5 px-3">능력개방 (체·공·치)</th>
                <th className="py-3.5 px-3">장비 티어</th>
                <th className="py-3.5 px-3 text-center">애용품</th>
                <th
                  onClick={() => setSortBy('bond')}
                  className="py-3.5 px-4 text-right cursor-pointer hover:text-pink-300 transition"
                >
                  인연 ↕
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredStudents.map((student) => {
                const atkBadge = ATTACK_BADGE_STYLE[student.attackType];
                const defBadge = DEFENSE_BADGE_STYLE[student.defenseType];
                const isMMMM =
                  student.skills.ex === 5 &&
                  student.skills.basic === 10 &&
                  student.skills.enhanced === 10 &&
                  student.skills.sub === 10;

                return (
                  <tr
                    key={student.id}
                    onClick={() => {
                      if (selectionMode) {
                        toggleSelectStudent(student.id);
                      } else {
                        setEditingStudent(student);
                      }
                    }}
                    className={`cursor-pointer transition ${
                      selectionMode && selectedIds.has(student.id)
                        ? 'bg-rose-950/30 hover:bg-rose-950/40'
                        : 'hover:bg-slate-800/50'
                    }`}
                  >
                    {selectionMode && (
                      <td className="py-2.5 px-3 text-center">
                        <div
                          className={`w-4 h-4 mx-auto rounded flex items-center justify-center border ${
                            selectedIds.has(student.id)
                              ? 'bg-rose-500 border-rose-400 text-white'
                              : 'bg-slate-950 border-slate-600 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      </td>
                    )}

                    {/* 학생 이름 & 초상화 */}
                    <td className="py-2.5 px-4 font-bold text-white">
                      <div className="flex items-center gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={student.thumbnailUrl || 'https://schaledb.com/images/student/icon/10058.webp'}
                          alt={student.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = 'https://schaledb.com/images/student/icon/10058.webp';
                          }}
                          className="w-9 h-9 rounded-lg object-cover border border-slate-700 flex-shrink-0"
                        />
                        <span>{student.name}</span>
                      </div>
                    </td>

                    {/* 학원 & 역할 한글 표시 */}
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-300 font-medium">{SCHOOL_KO[student.school] || '기타'}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                            student.role === 'Striker'
                              ? 'bg-rose-950/40 text-rose-300 border-rose-800/50'
                              : 'bg-sky-950/40 text-sky-300 border-sky-800/50'
                          }`}
                        >
                          {ROLE_KO[student.role]}
                        </span>
                      </div>
                    </td>

                    {/* 공격 & 방어 한글 컬러 배지 */}
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-bold border ${atkBadge.bg} ${atkBadge.text} ${atkBadge.border}`}
                        >
                          {atkBadge.label}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-medium border ${defBadge.bg} ${defBadge.text} ${defBadge.border}`}
                        >
                          {defBadge.label}
                        </span>
                      </div>
                    </td>

                    {/* 레벨 */}
                    <td className="py-2.5 px-3 font-mono font-bold text-cyan-400">Lv.{student.level}</td>

                    {/* 성급 / 고유무기 */}
                    <td className="py-2.5 px-3 font-mono">
                      {student.weaponStar >= 4 ? (
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-950 text-indigo-200 border border-indigo-400/70 font-black text-[11px]">
                            전4
                          </span>
                          {student.weaponLevel > 0 && (
                            <span className="text-[11px] text-slate-400">Lv.{student.weaponLevel}</span>
                          )}
                        </div>
                      ) : student.weaponStar > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-sky-950 text-cyan-300 border border-cyan-500/60 font-bold text-[11px]">
                            전{student.weaponStar}
                          </span>
                          {student.weaponLevel > 0 && (
                            <span className="text-[11px] text-slate-400">Lv.{student.weaponLevel}</span>
                          )}
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-amber-950/60 text-amber-300 border border-amber-600/50 font-bold text-[11px]">
                          {student.star}성
                        </span>
                      )}
                    </td>

                    {/* 스킬 */}
                    <td className="py-2.5 px-3 font-mono">
                      <div className="flex items-center gap-1.5">
                        <div className="font-bold">
                          <span className={student.skills.ex === 5 ? 'text-amber-300 font-black' : 'text-slate-200'}>
                            {formatSkillValue(student.skills.ex, true)}
                          </span>
                          <span className="text-slate-600"> · </span>
                          <span className={student.skills.basic === 10 ? 'text-amber-300 font-black' : 'text-slate-200'}>
                            {formatSkillValue(student.skills.basic, false)}
                          </span>
                          <span className="text-slate-600"> · </span>
                          <span
                            className={student.skills.enhanced === 10 ? 'text-amber-300 font-black' : 'text-slate-200'}
                          >
                            {formatSkillValue(student.skills.enhanced, false)}
                          </span>
                          <span className="text-slate-600"> · </span>
                          <span className={student.skills.sub === 10 ? 'text-amber-300 font-black' : 'text-slate-200'}>
                            {formatSkillValue(student.skills.sub, false)}
                          </span>
                        </div>
                        {isMMMM && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-sans font-bold">
                            퍼펙트
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 능력개방 */}
                    <td className="py-2.5 px-3 font-mono">
                      {hasAnyTalent(student) ? (
                        <div className="flex items-center gap-1 font-bold">
                          {[
                            getStudentTalent(student).hp,
                            getStudentTalent(student).atk,
                            getStudentTalent(student).heal,
                          ].map((v, idx) => (
                            <React.Fragment key={idx}>
                              {idx > 0 && <span className="text-slate-600">·</span>}
                              <span
                                className={
                                  v >= 25
                                    ? 'text-amber-300 font-black'
                                    : v > 0
                                    ? 'text-cyan-300 font-bold'
                                    : 'text-slate-600 font-normal'
                                }
                              >
                                {v > 0 ? v : '-'}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-600">-</span>
                      )}
                    </td>

                    {/* 장비 티어 */}
                    <td className="py-2.5 px-3 font-mono">
                      <span className={student.equipment.every((e) => e === 0) ? 'text-slate-500 font-sans' : 'text-slate-200'}>
                        {formatEquipmentSummary(student.equipment)}
                      </span>
                    </td>

                    {/* 애용품 */}
                    <td className="py-2.5 px-3 text-center font-mono">
                      {student.favoriteItemTier > 0 ? (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-950/70 text-indigo-300 border border-indigo-700/50 text-[11px] font-bold">
                          T{student.favoriteItemTier}
                        </span>
                      ) : (
                        <span className="text-slate-600">-</span>
                      )}
                    </td>

                    {/* 인연 랭크 */}
                    <td className="py-2.5 px-4 text-right font-mono text-pink-300 font-bold">♥ {student.bond}</td>
                  </tr>
                );
              })}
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
