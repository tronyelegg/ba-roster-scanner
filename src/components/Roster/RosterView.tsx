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

  const [editingStudent, setEditingStudent] = useState<StudentData | null>(null);
  const [selectionMode, setSelectionMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const stats = useMemo(() => {
    const total = students.length;
    const weapon3Count = students.filter((s) => s.weaponStar >= 3).length;
    const mmmmCount = students.filter(
      (s) => s.skills.ex === 5 && s.skills.basic === 10 && s.skills.enhanced === 10 && s.skills.sub === 10
    ).length;
    const avgLevel = total > 0 ? Math.round(students.reduce((acc, s) => acc + s.level, 0) / total) : 0;
    return { total, weapon3Count, mmmmCount, avgLevel };
  }, [students]);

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

  const escapeXml = (str: string | number) =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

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
    <div className="space-y-5">
      {/* 샬레 전술 요약 리포트 카드 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {[
          { label: '등록 학생', value: stats.total, unit: '명', accent: 'from-[#128AFA] to-[#3AC8FF]', text: 'text-[#0E74D8]' },
          { label: '전용무기 3성+', value: stats.weapon3Count, unit: '명', accent: 'from-[#00A8E8] to-[#56CFE1]', text: 'text-[#0284C7]' },
          { label: '퍼펙트 (MMMM)', value: stats.mmmmCount, unit: '명', accent: 'from-[#F59F00] to-[#FFD43B]', text: 'text-[#C97A00]' },
          { label: '평균 육성 레벨', value: `Lv.${stats.avgLevel}`, unit: '', accent: 'from-[#10B981] to-[#34D399]', text: 'text-[#059669]' },
        ].map((card, i) => (
          <div key={i} className="ba-panel rounded-2xl p-4 relative overflow-hidden">
            <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r ${card.accent}`} />
            <span className="text-xs text-[#536F8E] font-extrabold block">{card.label}</span>
            <span className={`text-2xl font-ba-display italic font-black ${card.text} mt-1 block`}>
              {card.value}
              {card.unit && <span className="text-xs font-sans not-italic text-[#829AB1] font-bold ml-1">{card.unit}</span>}
            </span>
          </div>
        ))}
      </div>

      {/* 필터 및 컨트롤 패널 */}
      <div className="ba-panel rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row gap-3 items-center justify-between">
          {/* 검색창 */}
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[#829AB1] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="학생 이름 또는 학원 검색 (예: 미카, 트리니티...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl pl-9 pr-3 py-2 text-sm text-[#1E2D40] placeholder:text-[#829AB1] font-medium focus:outline-none focus:border-[#128AFA] focus:bg-white transition"
            />
          </div>

          {/* 우측 액션 버튼 모음 */}
          <div className="flex items-center gap-2 w-full lg:w-auto justify-end flex-wrap">
            <button
              onClick={loadSamplePreset}
              className="ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
              title="기존 데이터를 유지하며 테스트용 샘플 학생 추가"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#128AFA]" />
                샘플 추가
              </span>
            </button>

            <button
              onClick={exportCsv}
              className="ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold border-[#6EE7B7]! text-[#047857]! cursor-pointer"
              title="엑셀에서 바로 열리는 한글 표(CSV) 다운로드"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#059669]" />
                엑셀(CSV)
              </span>
            </button>

            <button
              onClick={exportXml}
              className="ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold border-[#7DD3FC]! text-[#0369A1]! cursor-pointer"
              title="깔끔한 한글 항목으로 정리된 XML 다운로드"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <FileCode2 className="w-3.5 h-3.5 text-[#0284C7]" />
                XML
              </span>
            </button>

            <button
              onClick={exportData}
              className="ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
              title="복원용 원본 JSON 백업"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-[#486581]" />
                백업
              </span>
            </button>

            <label
              className="ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
              title="백업한 JSON 파일 불러오기"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-[#486581]" />
                복원
              </span>
              <input type="file" accept=".json" onChange={handleImport} className="hidden" />
            </label>

            <button
              onClick={toggleSelectionMode}
              className={`ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                selectionMode ? 'border-[#FF4D6D]! bg-[#FFF0F3]! text-[#E11D48]!' : ''
              }`}
              title="여러 학생을 체크하여 삭제"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <CheckSquare className="w-3.5 h-3.5" />
                {selectionMode ? '선택 취소' : '선택 삭제'}
              </span>
            </button>

            {students.length > 0 && (
              <button
                onClick={handleDeleteAll}
                className="ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold border-[#FDA4AF]! text-[#E11D48]! cursor-pointer"
                title="등록된 모든 학생 삭제"
              >
                <span className="ba-unskew inline-flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5" />
                  전체 삭제
                </span>
              </button>
            )}

            {/* 뷰 전환 토글 */}
            <div className="bg-[#E6EFF8] p-1 rounded-xl border border-[#CBDCEB] flex items-center gap-1 ml-1">
              <button
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition cursor-pointer ${
                  viewMode === 'grid' ? 'bg-[#128AFA] text-white shadow-xs' : 'text-[#536F8E] hover:text-[#1E2D40]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">카드</span>
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition cursor-pointer ${
                  viewMode === 'table' ? 'bg-[#128AFA] text-white shadow-xs' : 'text-[#536F8E] hover:text-[#1E2D40]'
                }`}
              >
                <Table className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">표</span>
              </button>
            </div>
          </div>
        </div>

        {/* 하단 속성·역할 및 정렬 필터 행 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E1ECF7]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
              <span className="text-xs text-[#627D98] mr-0.5 flex items-center gap-1 font-extrabold">
                <Filter className="w-3 h-3 text-[#128AFA]" />
                공격:
              </span>
              {[
                { id: 'ALL', label: '전체', activeCls: 'bg-[#1E3148] text-white border-[#1E3148]' },
                { id: 'Explosive', label: '폭발', activeCls: 'bg-[#A62626] text-white border-[#A62626]' },
                { id: 'Piercing', label: '관통', activeCls: 'bg-[#C28B16] text-white border-[#C28B16]' },
                { id: 'Mystic', label: '신비', activeCls: 'bg-[#216FA8] text-white border-[#216FA8]' },
                { id: 'Sonic', label: '진동', activeCls: 'bg-[#7F3BA3] text-white border-[#7F3BA3]' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedAttackType(tab.id as AttackType | 'ALL')}
                  className={`transform -skew-x-8 px-2.5 py-1 rounded text-xs font-extrabold border transition cursor-pointer ${
                    selectedAttackType === tab.id
                      ? `${tab.activeCls} shadow-xs`
                      : 'bg-white border-[#D4E4F4] text-[#536F8E] hover:border-[#3AC8FF] hover:text-[#128AFA]'
                  }`}
                >
                  <span className="inline-block skew-x-8">{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 py-0.5">
              <span className="text-xs text-[#627D98] mr-0.5 font-extrabold">역할:</span>
              {[
                { id: 'ALL', label: '전체', activeCls: 'bg-[#1E3148] text-white border-[#1E3148]' },
                { id: 'Striker', label: '스트라이커', activeCls: 'bg-[#E54545] text-white border-[#E54545]' },
                { id: 'Special', label: '스페셜', activeCls: 'bg-[#0095FF] text-white border-[#0095FF]' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedRole(tab.id as Role | 'ALL')}
                  className={`transform -skew-x-8 px-2.5 py-1 rounded text-xs font-extrabold border transition cursor-pointer ${
                    selectedRole === tab.id
                      ? `${tab.activeCls} shadow-xs`
                      : 'bg-white border-[#D4E4F4] text-[#536F8E] hover:border-[#3AC8FF] hover:text-[#128AFA]'
                  }`}
                >
                  <span className="inline-block skew-x-8">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#627D98] font-extrabold flex items-center gap-1">
              <ArrowUpDown className="w-3 h-3 text-[#128AFA]" />
              정렬:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'level' | 'weapon' | 'name' | 'bond' | 'recent')}
              className="bg-white border border-[#CBDCEB] text-[#1E2D40] text-xs font-bold rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#128AFA] cursor-pointer"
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
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[#FFF0F3] border-2 border-[#FF8FA3] shadow-sm animate-in fade-in duration-150">
          <div className="flex items-center gap-2 text-xs text-[#9F1239] font-extrabold">
            <CheckSquare className="w-4 h-4 text-[#E11D48]" />
            <span>삭제할 학생 카드를 클릭해 선택하세요.</span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FF4D6D] text-white font-mono">
              {selectedIds.size}명 선택됨
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={selectAllFiltered}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-[#1E2D40] border border-[#FDA4AF] text-xs font-extrabold transition cursor-pointer"
            >
              현재 목록 전체 선택
            </button>
            <button
              onClick={deselectAll}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-[#64748B] border border-[#CBD5E1] text-xs font-extrabold transition cursor-pointer"
            >
              선택 해제
            </button>
            <button
              onClick={handleDeleteSelected}
              disabled={selectedIds.size === 0}
              className="px-3.5 py-1.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold flex items-center gap-1.5 transition shadow cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              선택 삭제 ({selectedIds.size})
            </button>
            <button
              onClick={toggleSelectionMode}
              className="p-1.5 rounded-xl bg-white text-[#64748B] hover:text-[#1E2D40] border border-[#CBD5E1] transition cursor-pointer"
              title="선택 모드 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 학생 목록 표시 영역 */}
      {filteredStudents.length === 0 ? (
        <div className="text-center py-16 ba-panel rounded-3xl">
          <Sparkles className="w-10 h-10 text-[#94AFC9] mx-auto mb-3" />
          <p className="text-[#334E68] text-sm font-extrabold">등록된 학생이 없거나 검색 결과가 없습니다.</p>
          <p className="text-[#829AB1] text-xs mt-1">
            상단의 화면 공유 스캐너 또는 사진 업로드를 통해 학생들을 명부에 등록해보세요!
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
        /* 샬레 문서 양식 요약 테이블 뷰 */
        <div className="ba-panel rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#1E2D40] border-collapse whitespace-nowrap">
              <thead>
                <tr className="ba-navy-bar text-white font-extrabold">
                  {selectionMode && <th className="py-3.5 px-3 w-10 text-center">선택</th>}
                  <th
                    onClick={() => setSortBy('name')}
                    className="py-3.5 px-4 cursor-pointer hover:text-[#7CE0FF] transition"
                  >
                    학생 ↕
                  </th>
                  <th className="py-3.5 px-3">학원 / 역할</th>
                  <th className="py-3.5 px-3">공격 / 방어</th>
                  <th
                    onClick={() => setSortBy('level')}
                    className="py-3.5 px-3 cursor-pointer hover:text-[#7CE0FF] transition"
                  >
                    레벨 ↕
                  </th>
                  <th
                    onClick={() => setSortBy('weapon')}
                    className="py-3.5 px-3 cursor-pointer hover:text-[#7CE0FF] transition"
                  >
                    성급 / 고유무기 ↕
                  </th>
                  <th className="py-3.5 px-3">스킬 (EX · 기본 · 강화 · 서브)</th>
                  <th className="py-3.5 px-3">능력개방 (체·공·치)</th>
                  <th className="py-3.5 px-3">장비 티어</th>
                  <th className="py-3.5 px-3 text-center">애용품</th>
                  <th
                    onClick={() => setSortBy('bond')}
                    className="py-3.5 px-4 text-right cursor-pointer hover:text-[#FF9ECA] transition"
                  >
                    인연 ↕
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2EDF7] bg-white/90">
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
                          ? 'bg-[#FFF0F3] hover:bg-[#FFE4E8]'
                          : 'hover:bg-[#F0F7FF]'
                      }`}
                    >
                      {selectionMode && (
                        <td className="py-2.5 px-3 text-center">
                          <div
                            className={`w-4 h-4 mx-auto rounded flex items-center justify-center border ${
                              selectedIds.has(student.id)
                                ? 'bg-[#FF4D6D] border-[#FF4D6D] text-white'
                                : 'bg-white border-[#94AFC9] text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        </td>
                      )}

                      <td className="py-2.5 px-4 font-extrabold text-[#1E2D40]">
                        <div className="flex items-center gap-2.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={student.thumbnailUrl || 'https://schaledb.com/images/student/icon/10059.webp'}
                            alt={student.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = 'https://schaledb.com/images/student/icon/10059.webp';
                            }}
                            className="w-9 h-9 rounded-xl object-cover border border-[#CBDCEB] flex-shrink-0 bg-[#EBF3FA]"
                          />
                          <span>{student.name}</span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#486581] font-bold">{SCHOOL_KO[student.school] || '기타'}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-xs text-[10px] font-ba-display italic font-black text-white ${
                              student.role === 'Striker' ? 'bg-[#E54545]' : 'bg-[#0095FF]'
                            }`}
                          >
                            {student.role === 'Striker' ? 'STRIKER' : 'SPECIAL'}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1">
                          <span className={`px-2 py-0.5 rounded-xs text-[11px] font-bold ${atkBadge.bg} text-white`}>
                            {atkBadge.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-xs text-[11px] font-bold ${defBadge.bg} text-white`}>
                            {defBadge.label}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 font-ba-display italic font-black text-[#0E74D8]">
                        Lv.{student.level}
                      </td>

                      <td className="py-2.5 px-3 font-ba-display">
                        {student.weaponStar >= 4 ? (
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-gradient-to-r from-[#1DA4FF] to-[#6366F1] text-white font-black text-[11px]">
                              전4
                            </span>
                            {student.weaponLevel > 0 && (
                              <span className="text-[11px] font-bold text-[#627D98]">Lv.{student.weaponLevel}</span>
                            )}
                          </div>
                        ) : student.weaponStar > 0 ? (
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-[#DFF4FF] text-[#0568A6] border border-[#7DD3FC] font-black text-[11px]">
                              전{student.weaponStar}
                            </span>
                            {student.weaponLevel > 0 && (
                              <span className="text-[11px] font-bold text-[#627D98]">Lv.{student.weaponLevel}</span>
                            )}
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-[#FFF3BF] text-[#9C6500] border border-[#FCD34D] font-extrabold text-[11px]">
                            {student.star}성
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 font-ba-display">
                        <div className="flex items-center gap-1.5">
                          <div className="font-extrabold">
                            <span className={student.skills.ex === 5 ? 'text-[#C97A00] font-black' : 'text-[#1E2D40]'}>
                              {formatSkillValue(student.skills.ex, true)}
                            </span>
                            <span className="text-[#94AFC9]"> · </span>
                            <span
                              className={student.skills.basic === 10 ? 'text-[#C97A00] font-black' : 'text-[#1E2D40]'}
                            >
                              {formatSkillValue(student.skills.basic, false)}
                            </span>
                            <span className="text-[#94AFC9]"> · </span>
                            <span
                              className={
                                student.skills.enhanced === 10 ? 'text-[#C97A00] font-black' : 'text-[#1E2D40]'
                              }
                            >
                              {formatSkillValue(student.skills.enhanced, false)}
                            </span>
                            <span className="text-[#94AFC9]"> · </span>
                            <span className={student.skills.sub === 10 ? 'text-[#C97A00] font-black' : 'text-[#1E2D40]'}>
                              {formatSkillValue(student.skills.sub, false)}
                            </span>
                          </div>
                          {isMMMM && <span className="ba-max-pill px-1.5 py-0.2 rounded text-[10px]">MAX</span>}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 font-mono">
                        {hasAnyTalent(student) ? (
                          <div className="flex items-center gap-1 font-extrabold">
                            {[
                              getStudentTalent(student).hp,
                              getStudentTalent(student).atk,
                              getStudentTalent(student).heal,
                            ].map((v, idx) => (
                              <React.Fragment key={idx}>
                                {idx > 0 && <span className="text-[#CBD5E1]">·</span>}
                                <span
                                  className={
                                    v >= 25
                                      ? 'text-[#B45309] font-black'
                                      : v > 0
                                      ? 'text-[#0284C7] font-extrabold'
                                      : 'text-[#94A3B8] font-normal'
                                  }
                                >
                                  {v > 0 ? v : '-'}
                                </span>
                              </React.Fragment>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">-</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 font-ba-display font-bold">
                        <span
                          className={
                            student.equipment.every((e) => e === 0) ? 'text-[#94A3B8] font-sans font-normal' : 'text-[#1E2D40]'
                          }
                        >
                          {formatEquipmentSummary(student.equipment)}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-center font-ba-display">
                        {student.favoriteItemTier > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#FFEBF4] text-[#D63384] border border-[#FBCFE8] text-[11px] font-black">
                            T{student.favoriteItemTier}
                          </span>
                        ) : (
                          <span className="text-[#94A3B8]">-</span>
                        )}
                      </td>

                      <td className="py-2.5 px-4 text-right font-ba-display font-black text-[#E64980]">
                        ♥ {student.bond}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
