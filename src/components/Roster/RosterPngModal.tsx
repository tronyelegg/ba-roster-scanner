'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { StudentData, AttackType } from '@/types/student';
import { STUDENT_PRESETS, StudentPreset } from '@/data/students';
import {
  SCHOOL_KO,
  formatSkillSummary,
  getStudentTalent,
  hasAnyTalent,
} from '@/lib/labels';
import { matchesStudentQuery } from '@/lib/search';
import { ImageDown, Copy, Check, X, Sparkles, RefreshCw, Search, Users } from 'lucide-react';

export interface RosterCardEntry {
  student: StudentData;
  owned: boolean;
}

interface RosterPngModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownedStudents: StudentData[];
  filteredEntries: RosterCardEntry[];
  initialSelectedIds?: string[];
  openInSelectedMode?: boolean;
}

type ScopeMode = 'filtered' | 'owned_all' | 'selected' | 'unowned_only' | 'collection_all';
type GroupMode = 'attack' | 'role' | 'none';
type PngSortMode = 'level' | 'weapon' | 'bond' | 'skill' | 'name' | 'current';

const IMAGE_CACHE = new Map<string, HTMLImageElement>();

function loadCachedImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  const cached = IMAGE_CACHE.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    const timer = setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      clearTimeout(timer);
      IMAGE_CACHE.set(url, img);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function presetToUnownedStudent(preset: StudentPreset): StudentData {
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

const ATTACK_META: Record<AttackType, { label: string; short: string; color: string }> = {
  Explosive: { label: '폭발 EXPLOSIVE', short: '폭', color: '#B42929' },
  Piercing: { label: '관통 PIERCING', short: '관', color: '#C58B14' },
  Mystic: { label: '신비 MYSTIC', short: '신', color: '#1E6EA6' },
  Sonic: { label: '진동 SONIC', short: '진', color: '#7D39A3' },
};

const DEFENSE_SHORT: Record<string, { short: string; color: string }> = {
  Light: { short: '경', color: '#A62626' },
  Heavy: { short: '중', color: '#BA8214' },
  Special: { short: '특', color: '#216FA8' },
  Elastic: { short: '탄', color: '#7F3BA3' },
  Composite: { short: '복', color: '#13795B' },
};

const TITLE_PRESETS = [
  '샬레 학생 육성 현황판',
  '총력전 / 대결전 육성 질문드립니다',
  '선택권 추천 부탁드립니다',
  '조력자 및 보유 학생 풀 공유',
];

export default function RosterPngModal({
  isOpen,
  onClose,
  ownedStudents,
  filteredEntries,
  initialSelectedIds,
  openInSelectedMode = false,
}: RosterPngModalProps) {
  const [title, setTitle] = useState<string>('샬레 학생 육성 현황판');
  const [memo, setMemo] = useState<string>('');
  const [scope, setScope] = useState<ScopeMode>(() =>
    openInSelectedMode && initialSelectedIds && initialSelectedIds.length > 0 ? 'selected' : 'filtered'
  );
  const [groupMode, setGroupMode] = useState<GroupMode>('attack');
  const [sortMode, setSortMode] = useState<PngSortMode>('level');
  const [columns, setColumns] = useState<number>(10);

  // PNG 전용 학생 개별 선택 상태 (마운트 시 초기값 계산으로 불필요한 effect 렌더링 방지)
  const [customSelectedIds, setCustomSelectedIds] = useState<Set<string>>(() => {
    if (openInSelectedMode && initialSelectedIds && initialSelectedIds.length > 0) {
      return new Set(initialSelectedIds);
    }
    const filteredOwned = filteredEntries.filter((e) => e.owned).map((e) => e.student.id);
    if (filteredOwned.length > 0) return new Set(filteredOwned);
    return new Set(ownedStudents.map((s) => s.id));
  });
  const [isPickerExpanded, setIsPickerExpanded] = useState<boolean>(() =>
    Boolean(openInSelectedMode && initialSelectedIds && initialSelectedIds.length > 0)
  );
  const [pickerQuery, setPickerQuery] = useState<string>('');
  const [pickerPool, setPickerPool] = useState<'owned' | 'all'>('owned');
  const [pickerAttack, setPickerAttack] = useState<AttackType | 'ALL'>('ALL');

  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [loadProgress, setLoadProgress] = useState<{ loaded: number; total: number }>({ loaded: 0, total: 0 });
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const ownedMap = useMemo(() => {
    const m = new Map<string, StudentData>();
    for (const s of ownedStudents) m.set(s.id, s);
    return m;
  }, [ownedStudents]);

  // 선택 패널에 표시할 후보 학생 엔트리
  const allCandidateEntries = useMemo<RosterCardEntry[]>(() => {
    const presetIds = new Set(STUDENT_PRESETS.map((p) => p.id));
    const customOwned: RosterCardEntry[] = ownedStudents
      .filter((s) => !presetIds.has(s.id))
      .map((s) => ({ student: s, owned: true }));
    const fromDb: RosterCardEntry[] = STUDENT_PRESETS.map((p) => {
      const owned = ownedMap.get(p.id);
      return owned ? { student: owned, owned: true } : { student: presetToUnownedStudent(p), owned: false };
    });
    const combined = [...customOwned, ...fromDb];
    return combined.sort((a, b) => {
      if (a.owned !== b.owned) return a.owned ? -1 : 1;
      if (a.owned && b.owned) {
        return b.student.level - a.student.level || b.student.weaponStar - a.student.weaponStar;
      }
      return a.student.name.localeCompare(b.student.name, 'ko');
    });
  }, [ownedStudents, ownedMap]);

  const pickerVisibleEntries = useMemo<RosterCardEntry[]>(() => {
    return allCandidateEntries.filter((entry) => {
      if (pickerPool === 'owned' && !entry.owned) return false;
      if (pickerAttack !== 'ALL' && entry.student.attackType !== pickerAttack) return false;
      return matchesStudentQuery(entry.student, pickerQuery);
    });
  }, [allCandidateEntries, pickerPool, pickerAttack, pickerQuery]);

  const togglePngStudent = (id: string) => {
    setCustomSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    if (scope !== 'selected') {
      setScope('selected');
    }
  };

  const addVisibleToSelection = () => {
    setCustomSelectedIds((prev) => {
      const next = new Set(prev);
      for (const e of pickerVisibleEntries) next.add(e.student.id);
      return next;
    });
    setScope('selected');
  };

  const removeVisibleFromSelection = () => {
    setCustomSelectedIds((prev) => {
      const next = new Set(prev);
      for (const e of pickerVisibleEntries) next.delete(e.student.id);
      return next;
    });
    setScope('selected');
  };

  const selectOnlyUe4 = () => {
    setCustomSelectedIds(new Set(ownedStudents.filter((s) => s.weaponStar >= 4).map((s) => s.id)));
    setScope('selected');
  };

  const sortEntries = useCallback(
    (list: RosterCardEntry[]): RosterCardEntry[] => {
      if (sortMode === 'current') return list;
      const skillScore = (s: StudentData) =>
        (s.skills.ex / 5) * 10 + s.skills.basic + s.skills.enhanced + s.skills.sub;

      return [...list].sort((a, b) => {
        if (sortMode !== 'name' && a.owned !== b.owned) {
          return a.owned ? -1 : 1;
        }
        const sa = a.student;
        const sb = b.student;
        if (sortMode === 'name' || (!a.owned && !b.owned)) {
          return sa.name.localeCompare(sb.name, 'ko');
        }
        if (sortMode === 'level') {
          return (
            sb.level - sa.level ||
            sb.weaponStar - sa.weaponStar ||
            sb.star - sa.star ||
            sa.name.localeCompare(sb.name, 'ko')
          );
        }
        if (sortMode === 'weapon') {
          return (
            sb.weaponStar - sa.weaponStar ||
            sb.weaponLevel - sa.weaponLevel ||
            sb.star - sa.star ||
            sb.level - sa.level ||
            sa.name.localeCompare(sb.name, 'ko')
          );
        }
        if (sortMode === 'bond') {
          return sb.bond - sa.bond || sb.level - sa.level || sa.name.localeCompare(sb.name, 'ko');
        }
        if (sortMode === 'skill') {
          return (
            skillScore(sb) - skillScore(sa) ||
            sb.weaponStar - sa.weaponStar ||
            sb.level - sa.level ||
            sa.name.localeCompare(sb.name, 'ko')
          );
        }
        return 0;
      });
    },
    [sortMode]
  );

  const targetEntries = useMemo<RosterCardEntry[]>(() => {
    let rawList: RosterCardEntry[];
    if (scope === 'selected') {
      rawList = allCandidateEntries.filter((e) => customSelectedIds.has(e.student.id));
    } else if (scope === 'filtered') {
      rawList = filteredEntries;
    } else if (scope === 'owned_all') {
      rawList = ownedStudents.map((s) => ({ student: s, owned: true }));
    } else if (scope === 'unowned_only') {
      rawList = STUDENT_PRESETS.filter((p) => !ownedMap.has(p.id)).map((p) => ({
        student: presetToUnownedStudent(p),
        owned: false,
      }));
    } else {
      rawList = allCandidateEntries;
    }
    return sortEntries(rawList);
  }, [scope, allCandidateEntries, customSelectedIds, filteredEntries, ownedStudents, ownedMap, sortEntries]);

  const groupedSections = useMemo(() => {
    if (groupMode === 'none') {
      return [{ title: `전체 목록 (${targetEntries.length}명)`, color: '#1E3148', items: targetEntries }];
    }
    if (groupMode === 'role') {
      const strikers = targetEntries.filter((e) => e.student.role === 'Striker');
      const specials = targetEntries.filter((e) => e.student.role === 'Special');
      return [
        { title: `STRIKER 스트라이커 (${strikers.length}명)`, color: '#D93838', items: strikers },
        { title: `SPECIAL 스페셜 (${specials.length}명)`, color: '#0084E6', items: specials },
      ].filter((sec) => sec.items.length > 0);
    }
    const order: AttackType[] = ['Explosive', 'Piercing', 'Mystic', 'Sonic'];
    return order
      .map((atk) => {
        const items = targetEntries.filter((e) => e.student.attackType === atk);
        return {
          title: `${ATTACK_META[atk].label} (${items.length}명)`,
          color: ATTACK_META[atk].color,
          items,
        };
      })
      .filter((sec) => sec.items.length > 0);
  }, [targetEntries, groupMode]);

  const renderCanvas = useCallback(async () => {
    if (!isOpen || !canvasRef.current) return;
    setIsRendering(true);

    const uniqueUrls = Array.from(
      new Set(
        targetEntries
          .map((e) => e.student.thumbnailUrl || '')
          .filter(Boolean)
      )
    );
    setLoadProgress({ loaded: 0, total: uniqueUrls.length });

    // 병렬 이미지 프리로드 (최대 16개 동시성)
    let loadedCount = 0;
    const queue = [...uniqueUrls];
    const workers = Array.from({ length: Math.min(16, queue.length) }, async () => {
      while (queue.length > 0) {
        const nextUrl = queue.shift();
        if (!nextUrl) break;
        await loadCachedImage(nextUrl);
        loadedCount += 1;
        setLoadProgress({ loaded: loadedCount, total: uniqueUrls.length });
      }
    });
    await Promise.all(workers);

    const canvas = canvasRef.current;
    if (!canvas) {
      setIsRendering(false);
      return;
    }

    const dpr = 2; // 고해상도 2x 렌더링
    const padX = 28;
    const tileW = 104;
    const tileH = 144;
    const gapX = 10;
    const gapY = 12;

    const contentW = columns * tileW + (columns - 1) * gapX;
    const canvasW = contentW + padX * 2;

    const headerH = memo.trim() ? 124 : 98;
    const sectionHeaderH = 34;
    const sectionGap = 18;
    const footerH = 44;

    let bodyH = 20;
    if (groupedSections.length === 0) {
      bodyH += 120;
    } else {
      for (const sec of groupedSections) {
        const rows = Math.ceil(sec.items.length / columns);
        bodyH += sectionHeaderH + rows * tileH + Math.max(0, rows - 1) * gapY + sectionGap;
      }
    }

    const canvasH = headerH + bodyH + footerH;
    canvas.width = canvasW * dpr;
    canvas.height = canvasH * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setIsRendering(false);
      return;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const fontSans = '"Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

    // 1. 전체 배경 (키보토스 라이트 블루 스카이)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvasH);
    bgGrad.addColorStop(0, '#EEF5FC');
    bgGrad.addColorStop(1, '#E2EEF9');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // 은은한 도트/사선 장식
    ctx.strokeStyle = 'rgba(18, 138, 250, 0.05)';
    ctx.lineWidth = 1;
    for (let x = -canvasH; x < canvasW + canvasH; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - canvasH * 0.4, canvasH);
      ctx.stroke();
    }

    // 2. 상단 샬레 네이비 헤더 배너
    const navGrad = ctx.createLinearGradient(0, 0, canvasW, headerH);
    navGrad.addColorStop(0, '#182B42');
    navGrad.addColorStop(0.6, '#223E5E');
    navGrad.addColorStop(1, '#29517A');
    ctx.fillStyle = navGrad;
    ctx.fillRect(0, 0, canvasW, headerH);

    // 상단 시그니처 시안-옐로우 라인
    const topBarGrad = ctx.createLinearGradient(0, 0, canvasW, 0);
    topBarGrad.addColorStop(0, '#128AFA');
    topBarGrad.addColorStop(0.7, '#3AC8FF');
    topBarGrad.addColorStop(1, '#FFE033');
    ctx.fillStyle = topBarGrad;
    ctx.fillRect(0, 0, canvasW, 5);

    // 좌측 샬레 헤일로 서클 아이콘
    const cx = padX + 22;
    const cy = 48;
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.fillStyle = '#132235';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#3AC8FF';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.strokeStyle = '#7CE0FF';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy - 15);
    ctx.lineTo(cx, cy + 15);
    ctx.moveTo(cx - 15, cy);
    ctx.lineTo(cx + 15, cy);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#FFE033';
    ctx.fill();

    // 헤더 타이틀 & 서브 라벨
    ctx.fillStyle = '#7CE0FF';
    ctx.font = `900 italic 11px ${fontSans}`;
    ctx.fillText('S.C.H.A.L.E. TACTICAL ROSTER REPORT', padX + 52, 32);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 24px ${fontSans}`;
    ctx.fillText(title.trim() || '샬레 학생 육성 현황판', padX + 52, 61);

    // 우측 통계 배지들 (전용무기는 4성만 집계)
    const totalDb = STUDENT_PRESETS.length;
    const ownedCount = ownedStudents.length;
    const ratePct = totalDb > 0 ? ((ownedCount / totalDb) * 100).toFixed(1) : '0.0';
    const statPool = scope === 'selected' ? targetEntries.filter((e) => e.owned).map((e) => e.student) : ownedStudents;
    const ue4Count = statPool.filter((s) => s.weaponStar >= 4).length;
    const mmmmCount = statPool.filter(
      (s) => s.skills.ex === 5 && s.skills.basic === 10 && s.skills.enhanced === 10 && s.skills.sub === 10
    ).length;
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');

    const chips = [
      scope === 'selected'
        ? { label: '선택 학생', val: `${targetEntries.length}명`, bg: '#13263B', fg: '#5AD2FF' }
        : { label: '수집률', val: `${ownedCount}/${totalDb} (${ratePct}%)`, bg: '#13263B', fg: '#5AD2FF' },
      { label: '전용무기 4성', val: `${ue4Count}명`, bg: '#13263B', fg: '#7CE0FF' },
      { label: '퍼펙트(MMMM)', val: `${mmmmCount}명`, bg: '#13263B', fg: '#FFE033' },
      { label: '기준일', val: todayStr, bg: '#13263B', fg: '#CBDCEB' },
    ];

    let chipRightX = canvasW - padX;
    for (let i = chips.length - 1; i >= 0; i--) {
      const ch = chips[i];
      ctx.font = `800 12px ${fontSans}`;
      const textStr = `${ch.label} ${ch.val}`;
      const w = ctx.measureText(textStr).width + 22;
      const x = chipRightX - w;
      const y = 34;

      roundRectPath(ctx, x, y, w, 28, 8);
      ctx.fillStyle = ch.bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(124, 224, 255, 0.32)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#9BB8D6';
      ctx.font = `700 11px ${fontSans}`;
      ctx.fillText(ch.label, x + 11, y + 18);
      const lw = ctx.measureText(`${ch.label} `).width;
      ctx.fillStyle = ch.fg;
      ctx.font = `900 12px ${fontSans}`;
      ctx.fillText(ch.val, x + 11 + lw, y + 18);

      chipRightX = x - 8;
    }

    // 메모 배너 (입력 시 표시)
    if (memo.trim()) {
      roundRectPath(ctx, padX + 52, 74, canvasW - padX * 2 - 52, 34, 8);
      ctx.fillStyle = 'rgba(255, 224, 51, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 51, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#FFE033';
      ctx.font = `800 13px ${fontSans}`;
      const memoTxt = truncateText(ctx, `💬 ${memo.trim()}`, canvasW - padX * 2 - 76);
      ctx.fillText(memoTxt, padX + 64, 96);
    }

    // 3. 본문 섹션 & 학생 타일 렌더링
    let curY = headerH + 20;

    if (groupedSections.length === 0) {
      ctx.fillStyle = '#536F8E';
      ctx.font = `800 16px ${fontSans}`;
      ctx.textAlign = 'center';
      ctx.fillText('표시할 학생 데이터가 없습니다.', canvasW / 2, curY + 60);
      ctx.textAlign = 'left';
    }

    for (const sec of groupedSections) {
      // 섹션 사선 배지 헤더
      ctx.font = `900 13px ${fontSans}`;
      const secTitleW = ctx.measureText(sec.title).width + 28;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(padX + 6, curY);
      ctx.lineTo(padX + secTitleW + 6, curY);
      ctx.lineTo(padX + secTitleW, curY + 24);
      ctx.lineTo(padX, curY + 24);
      ctx.closePath();
      ctx.fillStyle = sec.color;
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 12px ${fontSans}`;
      ctx.fillText(sec.title, padX + 14, curY + 16.5);

      // 우측 구분선
      ctx.beginPath();
      ctx.moveTo(padX + secTitleW + 14, curY + 12);
      ctx.lineTo(canvasW - padX, curY + 12);
      ctx.strokeStyle = '#C9DCEF';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      curY += sectionHeaderH;

      // 타일 그리드
      sec.items.forEach((entry, idx) => {
        const col = idx % columns;
        const row = Math.floor(idx / columns);
        const tx = padX + col * (tileW + gapX);
        const ty = curY + row * (tileH + gapY);

        const s = entry.student;
        const isOwned = entry.owned;
        const isMMMM =
          isOwned &&
          s.skills.ex === 5 &&
          s.skills.basic === 10 &&
          s.skills.enhanced === 10 &&
          s.skills.sub === 10;

        // 카드 바탕
        roundRectPath(ctx, tx, ty, tileW, tileH, 10);
        ctx.fillStyle = isOwned ? '#FFFFFF' : '#F1F5F9';
        ctx.fill();

        ctx.lineWidth = isMMMM && s.weaponStar >= 4 ? 1.8 : 1;
        ctx.strokeStyle = !isOwned
          ? '#CBD5E1'
          : isMMMM && s.weaponStar >= 4
          ? '#F2B824'
          : '#CBDCEB';
        ctx.stroke();

        // 상단 역할군 컬러 바
        ctx.save();
        roundRectPath(ctx, tx, ty, tileW, tileH, 10);
        ctx.clip();
        ctx.fillStyle = !isOwned
          ? '#94A3B8'
          : s.role === 'Striker'
          ? '#E54545'
          : '#0095FF';
        ctx.fillRect(tx, ty, tileW, 4);

        // 초상화 박스 영역
        const imgX = tx + 6;
        const imgY = ty + 8;
        const imgW = tileW - 12;
        const imgH = 78;

        roundRectPath(ctx, imgX, imgY, imgW, imgH, 7);
        ctx.fillStyle = isOwned ? '#E6F1FB' : '#E2E8F0';
        ctx.fill();

        const loadedImg = s.thumbnailUrl ? IMAGE_CACHE.get(s.thumbnailUrl) : undefined;
        if (loadedImg) {
          ctx.save();
          roundRectPath(ctx, imgX, imgY, imgW, imgH, 7);
          ctx.clip();
          if (!isOwned) {
            ctx.filter = 'grayscale(100%) opacity(42%)';
          }
          // 정사각형 아이콘 비율 유지 커버
          const scale = Math.max(imgW / loadedImg.naturalWidth, imgH / loadedImg.naturalHeight);
          const dw = loadedImg.naturalWidth * scale;
          const dh = loadedImg.naturalHeight * scale;
          ctx.drawImage(loadedImg, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh);
          ctx.filter = 'none';
          ctx.restore();
        }

        // 좌측 상단: 공격/방어 속성 미니 배지
        const atkInfo = ATTACK_META[s.attackType] || ATTACK_META.Explosive;
        const defInfo = DEFENSE_SHORT[s.defenseType] || { short: '기', color: '#475569' };

        roundRectPath(ctx, imgX + 3, imgY + 3, 15, 14, 3);
        ctx.fillStyle = atkInfo.color;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `900 9px ${fontSans}`;
        ctx.fillText(atkInfo.short, imgX + 6, imgY + 13);

        roundRectPath(ctx, imgX + 20, imgY + 3, 15, 14, 3);
        ctx.fillStyle = defInfo.color;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(defInfo.short, imgX + 23, imgY + 13);

        if (isOwned) {
          // 우측 상단: 레벨 배지
          const lvTxt = `Lv.${s.level}`;
          ctx.font = `900 9.5px ${fontSans}`;
          const lvw = ctx.measureText(lvTxt).width + 8;
          roundRectPath(ctx, imgX + imgW - lvw - 3, imgY + 3, lvw, 15, 4);
          ctx.fillStyle = 'rgba(24, 43, 66, 0.88)';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(lvTxt, imgX + imgW - lvw + 1, imgY + 13.5);

          // 좌측 하단: 성급 / 고유무기 배지
          const gradeTxt = s.weaponStar > 0 ? `전${s.weaponStar}` : `${s.star}★`;
          ctx.font = `900 10px ${fontSans}`;
          const gw = ctx.measureText(gradeTxt).width + 9;
          roundRectPath(ctx, imgX + 3, imgY + imgH - 18, gw, 15, 4);
          if (s.weaponStar >= 4) {
            const gGrad = ctx.createLinearGradient(imgX + 3, 0, imgX + 3 + gw, 0);
            gGrad.addColorStop(0, '#0EA5E9');
            gGrad.addColorStop(1, '#6366F1');
            ctx.fillStyle = gGrad;
          } else if (s.weaponStar > 0) {
            ctx.fillStyle = '#0284C7';
          } else {
            ctx.fillStyle = '#D97706';
          }
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(gradeTxt, imgX + 7.5, imgY + imgH - 7);

          // 우측 하단: 애용품 배지 (있을 경우)
          if (s.favoriteItemTier > 0) {
            const favTxt = `애T${s.favoriteItemTier}`;
            ctx.font = `900 9px ${fontSans}`;
            const fw = ctx.measureText(favTxt).width + 7;
            roundRectPath(ctx, imgX + imgW - fw - 3, imgY + imgH - 17, fw, 14, 4);
            ctx.fillStyle = '#E63980';
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(favTxt, imgX + imgW - fw + 0.5, imgY + imgH - 7);
          }
        } else {
          // 미보유 중앙 오버레이 배지
          roundRectPath(ctx, imgX + imgW / 2 - 22, imgY + imgH / 2 - 9, 44, 18, 5);
          ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
          ctx.fill();
          ctx.fillStyle = '#F8FAFC';
          ctx.font = `800 10px ${fontSans}`;
          ctx.textAlign = 'center';
          ctx.fillText('미보유', imgX + imgW / 2, imgY + imgH / 2 + 3.5);
          ctx.textAlign = 'left';
        }

        // 하단 텍스트 정보 영역
        const textY = imgY + imgH + 15;
        ctx.fillStyle = isOwned ? '#1E2D40' : '#64748B';
        ctx.font = `800 11.5px ${fontSans}`;
        const nameStr = truncateText(ctx, s.name, tileW - 12);
        ctx.fillText(nameStr, tx + 6, textY);

        if (isOwned) {
          // 스킬 요약 + 인연 랭크
          const skStr = formatSkillSummary(s.skills);
          ctx.font = `900 10px ${fontSans}`;
          ctx.fillStyle = isMMMM ? '#C97A00' : '#2B445E';
          ctx.fillText(skStr, tx + 6, textY + 15);

          const bondStr = `♥${s.bond}`;
          ctx.font = `800 9.5px ${fontSans}`;
          const bw = ctx.measureText(bondStr).width;
          ctx.fillStyle = '#E64980';
          ctx.fillText(bondStr, tx + tileW - 6 - bw, textY + 15);

          // 장비 티어 또는 능력개방 표시
          const eqStr = s.equipment.every((e) => e === 0)
            ? '장비 -'
            : `T${s.equipment[0]}·${s.equipment[1]}·${s.equipment[2]}`;
          ctx.font = `700 9.5px ${fontSans}`;
          ctx.fillStyle = '#627D98';
          ctx.fillText(eqStr, tx + 6, textY + 29);

          if (hasAnyTalent(s)) {
            const tl = getStudentTalent(s);
            const tlStr = `${tl.hp || '-'}·${tl.atk || '-'}·${tl.heal || '-'}`;
            ctx.font = `800 8.5px ${fontSans}`;
            const tw = ctx.measureText(tlStr).width;
            ctx.fillStyle = '#0D9488';
            ctx.fillText(tlStr, tx + tileW - 6 - tw, textY + 29);
          }
        } else {
          ctx.font = `700 10px ${fontSans}`;
          ctx.fillStyle = '#94A3B8';
          const schoolStr = truncateText(
            ctx,
            `${SCHOOL_KO[s.school] || '기타'} · ${s.role === 'Striker' ? '스트라이커' : '스페셜'}`,
            tileW - 12
          );
          ctx.fillText(schoolStr, tx + 6, textY + 16);
        }

        ctx.restore();
      });

      const rows = Math.ceil(sec.items.length / columns);
      curY += rows * tileH + Math.max(0, rows - 1) * gapY + sectionGap;
    }

    // 4. 하단 워터마크 바
    ctx.fillStyle = '#DCE9F6';
    ctx.fillRect(0, canvasH - footerH, canvasW, footerH);
    ctx.fillStyle = '#536F8E';
    ctx.font = `800 11px ${fontSans}`;
    ctx.fillText('S.C.H.A.L.E. ARCHIVE DESK · 블루아카이브 학생 육성 자동 스캐너', padX, canvasH - 17);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#128AFA';
    ctx.font = `800 11px ${fontSans}`;
    ctx.fillText('ba-roster-scanner.vercel.app', canvasW - padX, canvasH - 17);
    ctx.textAlign = 'left';

    ctx.restore();

    try {
      setPreviewUrl(canvas.toDataURL('image/png'));
    } catch (e) {
      console.error('PNG 미리보기 생성 실패:', e);
    }
    setIsRendering(false);
  }, [isOpen, scope, targetEntries, columns, memo, groupedSections, title, ownedStudents]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      renderCanvas();
    }, 80);
    return () => clearTimeout(timer);
  }, [isOpen, renderCanvas]);

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `샬레_학생현황_${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
  };

  const handleCopyClipboard = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('이미지 변환 실패');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      alert('브라우저 권한 문제로 클립보드 복사에 실패했습니다. 우측의 [고화질 PNG 저장] 버튼을 이용해주세요.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#112031]/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white border-2 border-white w-full max-w-5xl max-h-[92vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col">
        {/* 상단 모달 헤더 */}
        <div className="ba-navy-bar px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FFE033]" />
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              질문 · 공유용 한 장 요약 이미지(PNG) 생성기
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 설정 컨트롤 바 */}
        <div className="p-4 sm:px-6 bg-[#F4F9FE] border-b border-[#DCE9F6] space-y-3 text-xs text-[#334E68]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="font-extrabold block mb-1 text-[#1E2D40]">이미지 상단 제목</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 다음 총력전 누구 키워야 할까요?"
                className="w-full bg-white border border-[#CBDCEB] rounded-xl px-3 py-2 text-xs font-bold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
              />
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {TITLE_PRESETS.map((presetTitle) => (
                  <button
                    key={presetTitle}
                    onClick={() => setTitle(presetTitle)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                      title === presetTitle
                        ? 'bg-[#128AFA] text-white border-[#128AFA]'
                        : 'bg-white text-[#536F8E] border-[#CBDCEB] hover:border-[#128AFA]'
                    }`}
                  >
                    {presetTitle}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="font-extrabold block mb-1 text-[#1E2D40]">
                질문 내용 / 한 줄 메모 <span className="text-[#829AB1] font-normal">(선택)</span>
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="예: 엘리그마 4,500개 보유 · 인세인/토먼트 목표 · 선택권 추천 부탁드립니다!"
                className="w-full bg-white border border-[#CBDCEB] rounded-xl px-3 py-2 text-xs font-medium text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                <select
                  value={scope}
                  onChange={(e) => {
                    const nextScope = e.target.value as ScopeMode;
                    setScope(nextScope);
                    if (nextScope === 'selected') {
                      setIsPickerExpanded(true);
                    }
                  }}
                  className="bg-white border border-[#CBDCEB] rounded-lg px-2 py-1.5 font-bold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
                >
                  <option value="filtered">현재 화면 목록 ({filteredEntries.length}명)</option>
                  <option value="selected">학생 직접 선택 ({customSelectedIds.size}명)</option>
                  <option value="owned_all">보유 학생 전체 ({ownedStudents.length}명)</option>
                  <option value="unowned_only">
                    미보유만 ({STUDENT_PRESETS.length - ownedStudents.length}명 · 선택권용)
                  </option>
                  <option value="collection_all">전체 도감 ({STUDENT_PRESETS.length}명)</option>
                </select>

                <select
                  value={groupMode}
                  onChange={(e) => setGroupMode(e.target.value as GroupMode)}
                  className="bg-white border border-[#CBDCEB] rounded-lg px-2 py-1.5 font-bold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
                >
                  <option value="attack">공격 속성별 분류</option>
                  <option value="role">스트라이커 / 스페셜</option>
                  <option value="none">분류 없음 (단일 표)</option>
                </select>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as PngSortMode)}
                  className="bg-white border border-[#CBDCEB] rounded-lg px-2 py-1.5 font-bold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
                >
                  <option value="level">정렬: 레벨 높은 순</option>
                  <option value="weapon">정렬: 전용무기·성급 순</option>
                  <option value="skill">정렬: 스킬 육성도 순</option>
                  <option value="bond">정렬: 인연 랭크 순</option>
                  <option value="name">정렬: 이름 가나다순</option>
                  <option value="current">정렬: 화면 순서 유지</option>
                </select>

                <select
                  value={columns}
                  onChange={(e) => setColumns(Number(e.target.value))}
                  className="bg-white border border-[#CBDCEB] rounded-lg px-2 py-1.5 font-bold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
                >
                  <option value={8}>가로 8열 (크게)</option>
                  <option value={10}>가로 10열 (표준)</option>
                  <option value={12}>가로 12열 (컴팩트)</option>
                </select>
              </div>
            </div>
          </div>

          {/* 학생 직접 선택 토글 & 선택 패널 */}
          <div className="pt-1 border-t border-[#E1ECF7]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !isPickerExpanded;
                  setIsPickerExpanded(nextOpen);
                  if (nextOpen && scope !== 'selected') {
                    setScope('selected');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition cursor-pointer ${
                  scope === 'selected' || isPickerExpanded
                    ? 'bg-[#128AFA] text-white border-[#128AFA] shadow-xs'
                    : 'bg-white text-[#1E2D40] border-[#CBDCEB] hover:border-[#128AFA]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {isPickerExpanded
                    ? `학생 선택 창 접기 (현재 ${customSelectedIds.size}명 선택됨)`
                    : `원하는 학생만 골라서 만들기 (${customSelectedIds.size}명 선택됨)`}
                </span>
              </button>

              {scope === 'selected' && (
                <span className="text-[11px] text-[#0E74D8] font-bold">
                  체크한 {customSelectedIds.size}명의 학생만 PNG 한 장으로 생성됩니다.
                </span>
              )}
            </div>

            {isPickerExpanded && (
              <div className="mt-2.5 p-3 rounded-2xl bg-white border border-[#CBDCEB] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-[#829AB1] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={pickerQuery}
                      onChange={(e) => setPickerQuery(e.target.value)}
                      placeholder="초성·별명·이름 검색 (예: 드히나, ㅁㄹㅅ, 폭발)"
                      className="w-full bg-[#F2F7FC] border border-[#CBDCEB] rounded-xl pl-8 pr-7 py-1.5 text-xs font-medium text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
                    />
                    {pickerQuery && (
                      <button
                        type="button"
                        onClick={() => setPickerQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#829AB1] hover:text-[#1E2D40] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="inline-flex bg-[#E8F1FA] p-0.5 rounded-lg border border-[#CBDCEB] text-[11px] font-extrabold">
                    <button
                      type="button"
                      onClick={() => setPickerPool('owned')}
                      className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                        pickerPool === 'owned' ? 'bg-[#128AFA] text-white' : 'text-[#486581]'
                      }`}
                    >
                      보유만 ({ownedStudents.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickerPool('all')}
                      className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                        pickerPool === 'all' ? 'bg-[#128AFA] text-white' : 'text-[#486581]'
                      }`}
                    >
                      미보유 포함 ({allCandidateEntries.length})
                    </button>
                  </div>

                  <div className="flex items-center gap-1 flex-wrap">
                    {(
                      [
                        { id: 'ALL', label: '전체' },
                        { id: 'Explosive', label: '폭발' },
                        { id: 'Piercing', label: '관통' },
                        { id: 'Mystic', label: '신비' },
                        { id: 'Sonic', label: '진동' },
                      ] as const
                    ).map((atk) => (
                      <button
                        key={atk.id}
                        type="button"
                        onClick={() =>
                          setPickerAttack((prev) => (atk.id !== 'ALL' && prev === atk.id ? 'ALL' : atk.id))
                        }
                        className={`px-2 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                          pickerAttack === atk.id
                            ? 'bg-[#1E3148] text-white border-[#1E3148]'
                            : 'bg-white text-[#536F8E] border-[#CBDCEB] hover:border-[#128AFA]'
                        }`}
                      >
                        {atk.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#627D98] font-bold">
                    표시 중 {pickerVisibleEntries.length}명 · 선택됨{' '}
                    <strong className="text-[#128AFA]">{customSelectedIds.size}명</strong>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={addVisibleToSelection}
                      className="px-2.5 py-1 rounded-lg bg-[#EEF7FF] hover:bg-[#DCEEFF] text-[#0B77E0] border border-[#BEE1FF] font-extrabold cursor-pointer"
                    >
                      현재 목록 전체 추가
                    </button>
                    <button
                      type="button"
                      onClick={removeVisibleFromSelection}
                      className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#486581] border border-[#CBDCEB] font-bold cursor-pointer"
                    >
                      현재 목록 해제
                    </button>
                    <button
                      type="button"
                      onClick={selectOnlyUe4}
                      className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] font-extrabold cursor-pointer"
                    >
                      전4만 선택
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomSelectedIds(new Set());
                        setScope('selected');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#E11D48] border border-[#FECDD3] font-bold cursor-pointer"
                    >
                      전체 비우기
                    </button>
                  </div>
                </div>

                <div className="max-h-44 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
                  {pickerVisibleEntries.map((entry) => {
                    const s = entry.student;
                    const checked = customSelectedIds.has(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => togglePngStudent(s.id)}
                        className={`flex items-center gap-2 p-1.5 rounded-xl border text-left transition cursor-pointer ${
                          checked
                            ? 'bg-[#EEF7FF] border-[#128AFA] ring-1 ring-[#128AFA]/40'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] opacity-75 hover:opacity-100 hover:border-[#94AFC9]'
                        }`}
                      >
                        <div className="relative flex-shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={s.thumbnailUrl || 'https://schaledb.com/images/student/icon/10059.webp'}
                            alt={s.name}
                            referrerPolicy="no-referrer"
                            className={`w-8 h-8 rounded-lg object-cover border border-[#CBDCEB] ${
                              !entry.owned ? 'grayscale opacity-60' : ''
                            }`}
                          />
                          {checked && (
                            <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-[#128AFA] text-white flex items-center justify-center shadow">
                              <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-extrabold text-[#1E2D40] truncate leading-tight">
                            {s.name}
                          </div>
                          <div className="text-[10px] text-[#627D98] font-bold leading-tight">
                            {entry.owned
                              ? `Lv.${s.level} · ${s.weaponStar > 0 ? `전${s.weaponStar}` : `${s.star}★`}`
                              : '미보유'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 실시간 이미지 미리보기 영역 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#E5EEF7] flex flex-col items-center justify-start min-h-[260px]">
          {isRendering && (
            <div className="mb-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#182B42] text-white text-xs font-bold shadow">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#3AC8FF]" />
              <span>
                고해상도 현황판 렌더링 중...
                {loadProgress.total > 0 ? ` (${loadProgress.loaded}/${loadProgress.total})` : ''}
              </span>
            </div>
          )}

          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="샬레 학생 현황판 미리보기"
              className="w-full h-auto rounded-2xl shadow-lg border-2 border-white"
            />
          ) : (
            <div className="py-16 text-xs font-bold text-[#627D98]">미리보기를 준비하고 있습니다...</div>
          )}

          {/* 실제 고해상도 드로잉 캔버스 (숨김) */}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* 하단 저장 / 복사 액션 바 */}
        <div className="px-5 py-3.5 bg-white border-t border-[#DCE9F6] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#627D98] font-medium">
            💡 <strong>클립보드 복사</strong>를 누르면 커뮤니티·디스코드 글쓰기 창에서 바로 <strong>Ctrl+V</strong>로 이미지를 첨부할 수 있습니다.
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={handleCopyClipboard}
              disabled={isRendering}
              className="ba-skew-sub px-4 py-2 rounded-lg text-xs font-extrabold border-[#3AC8FF]! text-[#0B77E0]! cursor-pointer disabled:opacity-50"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                {copied ? <Check className="w-4 h-4 text-[#059669]" /> : <Copy className="w-4 h-4 text-[#128AFA]" />}
                <span>{copied ? '클립보드 복사 완료!' : '클립보드에 이미지 복사'}</span>
              </span>
            </button>
            <button
              onClick={handleDownloadPng}
              disabled={isRendering}
              className="ba-skew-btn px-5 py-2 rounded-lg text-xs font-black cursor-pointer disabled:opacity-50"
            >
              <span className="ba-unskew inline-flex items-center gap-1.5">
                <ImageDown className="w-4 h-4" />
                <span>고화질 PNG 저장</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
