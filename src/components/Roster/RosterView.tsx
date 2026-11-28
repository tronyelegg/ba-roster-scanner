'use client';

import React, { useState, useMemo } from 'react';
import { StudentData, AttackType, Role } from '@/types/student';
import StudentCard from './StudentCard';
import StudentEditModal from './StudentEditModal';
import RosterPngModal, { RosterCardEntry } from './RosterPngModal';
import RosterSyncModal from './RosterSyncModal';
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
  Image as ImageIcon,
  Link2,
  PlusCircle,
  ExternalLink,
} from 'lucide-react';
import {
  STUDENT_PRESETS,
  StudentPreset,
  findPresetByName,
  getSamplePresets,
  createDefaultStudentData,
  repairStudentList,
} from '@/data/students';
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
import { matchesStudentQuery } from '@/lib/search';

interface RosterViewProps {
  students: StudentData[];
  onUpdateStudent: (student: StudentData) => void;
  onDeleteStudent: (id: string) => void;
  onAddStudent: (student: StudentData) => void;
  onBulkLoad: (students: StudentData[]) => void;
}

type OwnershipFilter = 'owned' | 'all' | 'unowned';

function createUnownedPlaceholder(preset: StudentPreset): StudentData {
  return {
    id: preset.id,
    name: preset.name,
    originalName: preset.enName,
    role: preset.role,
    attackType: preset.attackType,
    defenseType: preset.defenseType,
    school: preset.school,
    level: 1,
    star: 3,
    weaponStar: 0,
    weaponLevel: 0,
    skills: { ex: 1, basic: 1, enhanced: 1, sub: 1 },
    equipment: [0, 0, 0],
    bond: 1,
    favoriteItemTier: 0,
    talent: { hp: 0, atk: 0, heal: 0 },
    thumbnailUrl: preset.thumbnailUrl,
    updatedAt: '',
  };
}

export default function RosterView({
  students,
  onUpdateStudent,
  onDeleteStudent,
  onAddStudent,
  onBulkLoad,
}: RosterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('owned');
  const [selectedAttackType, setSelectedAttackType] = useState<AttackType | 'ALL'>('ALL');
  const [selectedRole, setSelectedRole] = useState<Role | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<'level' | 'weapon' | 'name' | 'bond' | 'recent'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const [editingState, setEditingState] = useState<{ student: StudentData; isNew: boolean } | null>(null);
  const [selectionMode, setSelectionMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [isPngModalOpen, setIsPngModalOpen] = useState<boolean>(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);

  const ownedMap = useMemo(() => {
    const map = new Map<string, StudentData>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const stats = useMemo(() => {
    const total = students.length;
    const totalDb = STUDENT_PRESETS.length;
    const rate = totalDb > 0 ? Math.min(100, Math.round((total / totalDb) * 1000) / 10) : 0;
    const weapon3Count = students.filter((s) => s.weaponStar >= 3).length;
    const mmmmCount = students.filter(
      (s) => s.skills.ex === 5 && s.skills.basic === 10 && s.skills.enhanced === 10 && s.skills.sub === 10
    ).length;
    const avgLevel = total > 0 ? Math.round(students.reduce((acc, s) => acc + s.level, 0) / total) : 0;
    return { total, totalDb, unownedCount: Math.max(0, totalDb - total), rate, weapon3Count, mmmmCount, avgLevel };
  }, [students]);

  const baseEntries = useMemo<RosterCardEntry[]>(() => {
    if (ownershipFilter === 'owned') {
      return students.map((s) => ({ student: s, owned: true }));
    }
    if (ownershipFilter === 'unowned') {
      return STUDENT_PRESETS.filter((p) => !ownedMap.has(p.id)).map((p) => ({
        student: createUnownedPlaceholder(p),
        owned: false,
      }));
    }
    // 'all': 보유 학생(커스텀 학생 포함) + 미보유 전체 도감
    const presetIds = new Set(STUDENT_PRESETS.map((p) => p.id));
    const customOwned: RosterCardEntry[] = students
      .filter((s) => !presetIds.has(s.id))
      .map((s) => ({ student: s, owned: true }));

    const fromDb: RosterCardEntry[] = STUDENT_PRESETS.map((p) => {
      const owned = ownedMap.get(p.id);
      return owned ? { student: owned, owned: true } : { student: createUnownedPlaceholder(p), owned: false };
    });

    return [...customOwned, ...fromDb];
  }, [ownershipFilter, students, ownedMap]);

  const filteredEntries = useMemo<RosterCardEntry[]>(() => {
    return baseEntries
      .filter(({ student: s }) => {
        const matchesSearch = matchesStudentQuery(s, searchQuery);
        const matchesAttack = selectedAttackType === 'ALL' || s.attackType === selectedAttackType;
        const matchesRole = selectedRole === 'ALL' || s.role === selectedRole;
        return matchesSearch && matchesAttack && matchesRole;
      })
      .sort((a, b) => {
        // 전체 도감에서 이름순 외의 정렬일 때는 보유 학생을 먼저 배치
        if (sortBy !== 'name' && a.owned !== b.owned) {
          return a.owned ? -1 : 1;
        }
        const sa = a.student;
        const sb = b.student;
        if (sortBy === 'name' || (!a.owned && !b.owned)) {
          return sa.name.localeCompare(sb.name, 'ko');
        }
        if (sortBy === 'level') return sb.level - sa.level || sb.weaponStar - sa.weaponStar;
        if (sortBy === 'weapon') {
          return sb.weaponStar - sa.weaponStar || sb.weaponLevel - sa.weaponLevel || sb.level - sa.level;
        }
        if (sortBy === 'bond') return sb.bond - sa.bond || sb.level - sa.level;
        if (sortBy === 'recent') {
          return new Date(sb.updatedAt || 0).getTime() - new Date(sa.updatedAt || 0).getTime();
        }
        return 0;
      });
  }, [baseEntries, searchQuery, selectedAttackType, selectedRole, sortBy]);

  const filteredOwnedStudents = useMemo(
    () => filteredEntries.filter((e) => e.owned).map((e) => e.student),
    [filteredEntries]
  );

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

  /**
   * Justin163 Resource Planner (justin163.com/planner) 공식 V2 스키마 호환 JSON 내보내기
   */
  const exportJustin163 = () => {
    if (students.length === 0) {
      alert('먼저 내보낼 보유 학생을 스캔하거나 등록해주세요.');
      return;
    }

    const characters = [];
    const characterOrder: string[] = [];
    const seenSchaleIds = new Set<string>();

    for (const s of students) {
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

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Justin163_플래너연동_${new Date().toISOString().slice(0, 10)}.json`;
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
    const targetList = filteredOwnedStudents.length > 0 ? filteredOwnedStudents : students;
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
    <영문명>${escapeXml(s.originalName || '')}</영문명>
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
    const targetList = filteredOwnedStudents.length > 0 ? filteredOwnedStudents : students;
    const headers = [
      '이름',
      '영문명',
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
        s.originalName || '',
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
        } else {
          alert('올바른 JSON 백업 파일 형식이 아닙니다.');
        }
      } catch {
        alert('올바른 JSON 백업 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplySyncedStudents = (incoming: StudentData[], mode: 'merge' | 'replace') => {
    if (mode === 'replace') {
      onBulkLoad(incoming);
      alert(`동기화 완료! 총 ${incoming.length}명의 명부로 교체되었습니다.`);
      return;
    }
    const map = new Map<string, StudentData>();
    for (const s of students) map.set(s.id, s);
    for (const inc of incoming) map.set(inc.id, inc);
    const merged = Array.from(map.values());
    onBulkLoad(merged);
    alert(`동기화 병합 완료! 총 ${merged.length}명의 학생 데이터가 반영되었습니다.`);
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
    setSelectedIds(new Set(filteredOwnedStudents.map((s) => s.id)));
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

  const handleEntryClick = (entry: RosterCardEntry) => {
    if (!entry.owned) {
      // 미보유 학생 클릭 -> 보유 등록용 기본값 세팅 후 편집 모달 열기
      setEditingState({
        student: {
          ...entry.student,
          level: 1,
          star: 3,
          weaponStar: 0,
          weaponLevel: 0,
          skills: { ex: 1, basic: 1, enhanced: 1, sub: 1 },
          equipment: [0, 0, 0],
          bond: 1,
          favoriteItemTier: 0,
          talent: { hp: 0, atk: 0, heal: 0 },
          updatedAt: new Date().toISOString(),
        },
        isNew: true,
      });
      return;
    }
    if (selectionMode) {
      toggleSelectStudent(entry.student.id);
    } else {
      setEditingState({ student: entry.student, isNew: false });
    }
  };

  return (
    <div className="space-y-5">
      {/* 샬레 전술 요약 리포트 카드 (수집률 게이지 포함) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="ba-panel rounded-2xl p-4 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[#128AFA] to-[#3AC8FF]" />
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#536F8E] font-extrabold">도감 수집률</span>
            <span className="text-[11px] font-ba-display italic font-black text-[#128AFA]">{stats.rate}%</span>
          </div>
          <span className="text-2xl font-ba-display italic font-black text-[#0E74D8] mt-1 block">
            {stats.total}
            <span className="text-xs font-sans not-italic text-[#829AB1] font-bold ml-1">/ {stats.totalDb}명</span>
          </span>
          <div className="mt-2 w-full h-1.5 rounded-full bg-[#E3EEF8] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#128AFA] to-[#3AC8FF] transition-all duration-300"
              style={{ width: `${stats.rate}%` }}
            />
          </div>
        </div>

        {[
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
        {/* 상단 도감 탭 (보유 / 전체 도감 / 미보유) & 핵심 공유 도구 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E1ECF7]">
          <div className="inline-flex bg-[#E8F1FA] p-1 rounded-2xl border border-[#CBDCEB] gap-1 self-start">
            {[
              { id: 'owned' as const, label: `보유 학생 (${stats.total})` },
              { id: 'all' as const, label: `전체 도감 (${stats.totalDb})` },
              { id: 'unowned' as const, label: `미보유 (${stats.unownedCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setOwnershipFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  ownershipFilter === tab.id
                    ? 'bg-[#128AFA] text-white shadow-xs'
                    : 'text-[#486581] hover:text-[#1E2D40]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setIsPngModalOpen(true)}
              className="ba-skew-btn px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer"
              title="질문·공유용 한 장 요약 이미지(PNG)를 생성하거나 클립보드에 복사합니다"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>질문용 PNG 한 장 만들기</span>
              </span>
            </button>

            <button
              onClick={() => setIsSyncModalOpen(true)}
              className="ba-skew-sub px-3.5 py-1.5 rounded-lg text-xs font-extrabold border-[#3AC8FF]! text-[#0B77E0]! cursor-pointer"
              title="로그인·서버 통신 없이 PC와 모바일 간 명부를 코드/링크로 동기화합니다"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#128AFA]" />
                <span>기기 동기화</span>
              </span>
            </button>

            <button
              onClick={exportJustin163}
              className="ba-skew-sub px-3 py-1.5 rounded-lg text-xs font-extrabold border-[#C4B5FD]! text-[#6D28D9]! cursor-pointer"
              title="Justin163 재화 플래너(justin163.com/planner) Import 호환 JSON 다운로드"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>Justin163 연동</span>
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-3 items-center justify-between">
          {/* 초성 · 별명 · 영문 통합 검색창 */}
          <div className="relative w-full lg:w-96">
            <Search className="w-4 h-4 text-[#829AB1] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="초성·별명·영문·학원 검색 (예: ㅁㄹㅅ, 무리스, 임리스, 건리스, Aris)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-[#1E2D40] placeholder:text-[#829AB1] font-medium focus:outline-none focus:border-[#128AFA] focus:bg-white transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#829AB1] hover:text-[#1E2D40] cursor-pointer"
                title="검색어 지우기"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 우측 파일 관리 & 뷰 전환 버튼 모음 */}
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
            <span>삭제할 보유 학생 카드를 클릭해 선택하세요.</span>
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
      {filteredEntries.length === 0 ? (
        <div className="text-center py-16 ba-panel rounded-3xl space-y-3">
          <Sparkles className="w-10 h-10 text-[#94AFC9] mx-auto" />
          <div>
            <p className="text-[#334E68] text-sm font-extrabold">
              {searchQuery
                ? `'${searchQuery}' 조건과 일치하는 학생이 없습니다.`
                : '아직 등록된 보유 학생이 없습니다.'}
            </p>
            <p className="text-[#829AB1] text-xs mt-1">
              {searchQuery && ownershipFilter === 'owned'
                ? '미보유 학생까지 찾으시려면 아래 버튼을 눌러 전체 도감(282명)에서 검색해보세요!'
                : '상단의 화면 공유 스캐너, 사진 업로드, 또는 [전체 도감] 탭에서 학생을 등록해보세요!'}
            </p>
          </div>
          {ownershipFilter === 'owned' && (
            <button
              onClick={() => setOwnershipFilter('all')}
              className="ba-skew-sub px-4 py-2 rounded-lg text-xs font-extrabold border-[#3AC8FF]! text-[#0B77E0]! cursor-pointer"
            >
              <span className="ba-unskew inline-block">전체 도감 ({stats.totalDb}명) 보기</span>
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredEntries.map((entry) => (
            <StudentCard
              key={entry.student.id}
              student={entry.student}
              isUnowned={!entry.owned}
              selectionMode={selectionMode}
              isSelected={entry.owned && selectedIds.has(entry.student.id)}
              onClick={() => handleEntryClick(entry)}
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
                {filteredEntries.map((entry) => {
                  const student = entry.student;
                  const isOwned = entry.owned;
                  const atkBadge = ATTACK_BADGE_STYLE[student.attackType];
                  const defBadge = DEFENSE_BADGE_STYLE[student.defenseType];
                  const isMMMM =
                    isOwned &&
                    student.skills.ex === 5 &&
                    student.skills.basic === 10 &&
                    student.skills.enhanced === 10 &&
                    student.skills.sub === 10;

                  return (
                    <tr
                      key={student.id}
                      onClick={() => handleEntryClick(entry)}
                      className={`cursor-pointer transition ${
                        !isOwned
                          ? 'bg-[#F8FAFC] opacity-75 hover:opacity-100 hover:bg-[#EEF6FF]'
                          : selectionMode && selectedIds.has(student.id)
                          ? 'bg-[#FFF0F3] hover:bg-[#FFE4E8]'
                          : 'hover:bg-[#F0F7FF]'
                      }`}
                    >
                      {selectionMode && (
                        <td className="py-2.5 px-3 text-center">
                          {isOwned ? (
                            <div
                              className={`w-4 h-4 mx-auto rounded flex items-center justify-center border ${
                                selectedIds.has(student.id)
                                  ? 'bg-[#FF4D6D] border-[#FF4D6D] text-white'
                                  : 'bg-white border-[#94AFC9] text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          ) : (
                            <span className="text-[#CBD5E1]">-</span>
                          )}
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
                            className={`w-9 h-9 rounded-xl object-cover border border-[#CBDCEB] flex-shrink-0 bg-[#EBF3FA] ${
                              !isOwned ? 'grayscale opacity-60' : ''
                            }`}
                          />
                          <div>
                            <div className="leading-tight">{student.name}</div>
                            {student.originalName && (
                              <div className="text-[10px] text-[#829AB1] font-medium leading-tight">
                                {student.originalName}
                              </div>
                            )}
                          </div>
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

                      {!isOwned ? (
                        <td colSpan={7} className="py-2.5 px-4 text-right">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#CBDCEB] text-[#128AFA] font-extrabold text-[11px]">
                            <PlusCircle className="w-3.5 h-3.5" />
                            미보유 · 클릭하여 등록
                          </span>
                        </td>
                      ) : (
                        <>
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
                                  className={
                                    student.skills.basic === 10 ? 'text-[#C97A00] font-black' : 'text-[#1E2D40]'
                                  }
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
                                <span
                                  className={student.skills.sub === 10 ? 'text-[#C97A00] font-black' : 'text-[#1E2D40]'}
                                >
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
                                student.equipment.every((e) => e === 0)
                                  ? 'text-[#94A3B8] font-sans font-normal'
                                  : 'text-[#1E2D40]'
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
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editingState && (
        <StudentEditModal
          student={editingState.student}
          isOpen={!!editingState}
          isNewRegistration={editingState.isNew}
          onClose={() => setEditingState(null)}
          onSave={(saved) => {
            if (editingState.isNew) {
              onAddStudent(saved);
            } else {
              onUpdateStudent(saved);
            }
          }}
          onDelete={onDeleteStudent}
        />
      )}

      <RosterPngModal
        isOpen={isPngModalOpen}
        onClose={() => setIsPngModalOpen(false)}
        ownedStudents={students}
        filteredEntries={filteredEntries}
      />

      <RosterSyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        students={students}
        onApplySyncedStudents={handleApplySyncedStudents}
      />
    </div>
  );
}
