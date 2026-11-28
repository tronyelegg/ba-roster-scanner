'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { StudentData, AttackType } from '@/types/student';
import { STUDENT_PRESETS, StudentPreset } from '@/data/students';
import {
  SCHOOL_KO,
  formatSkillValue,
  getStudentTalent,
  hasAnyTalent,
} from '@/lib/labels';
import { matchesStudentQuery } from '@/lib/search';
import {
  ImageDown,
  Copy,
  Check,
  X,
  RefreshCw,
  Search,
  Users,
  ZoomIn,
  ZoomOut,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';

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

type ScopeMode = 'filtered' | 'selected' | 'owned_all' | 'unowned_only' | 'collection_all';
type GroupMode = 'attack' | 'role' | 'none';
type PngSortMode = 'level' | 'weapon' | 'skill' | 'bond' | 'name' | 'current';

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
  Explosive: { label: '폭발', short: '폭발', color: '#B42323' },
  Piercing: { label: '관통', short: '관통', color: '#B87E0E' },
  Mystic: { label: '신비', short: '신비', color: '#1B689E' },
  Sonic: { label: '진동', short: '진동', color: '#78349E' },
};

const DEFENSE_SHORT: Record<string, { short: string; color: string }> = {
  Light: { short: '경장', color: '#9E2626' },
  Heavy: { short: '중장', color: '#AD7710' },
  Special: { short: '특수', color: '#1D6496' },
  Elastic: { short: '탄력', color: '#723494' },
  Composite: { short: '복합', color: '#117054' },
};

export default function RosterPngModal({
  isOpen,
  onClose,
  ownedStudents,
  filteredEntries,
  initialSelectedIds,
  openInSelectedMode = false,
}: RosterPngModalProps) {
  const [title, setTitle] = useState<string>('학생 육성 현황');
  const [memo, setMemo] = useState<string>('');
  const [showTextInputs, setShowTextInputs] = useState<boolean>(false);

  const [scope, setScope] = useState<ScopeMode>(() =>
    openInSelectedMode && initialSelectedIds && initialSelectedIds.length > 0 ? 'selected' : 'filtered'
  );
  const [groupMode, setGroupMode] = useState<GroupMode>('attack');
  const [sortMode, setSortMode] = useState<PngSortMode>('level');
  // 모바일에서는 4열(세로 스크롤 가독성 최적), PC에서는 6열(크고 선명한 표준)로 기본값 설정
  const [columns, setColumns] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 4 : 6
  );

  // 학생 개별 선택 상태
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
  const [isZoomed, setIsZoomed] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const ownedMap = useMemo(() => {
    const m = new Map<string, StudentData>();
    for (const s of ownedStudents) m.set(s.id, s);
    return m;
  }, [ownedStudents]);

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
    if (scope !== 'selected') setScope('selected');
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
      return [{ title: `전체 (${targetEntries.length}명)`, color: '#1E3148', items: targetEntries }];
    }
    if (groupMode === 'role') {
      const strikers = targetEntries.filter((e) => e.student.role === 'Striker');
      const specials = targetEntries.filter((e) => e.student.role === 'Special');
      return [
        { title: `스트라이커 (${strikers.length})`, color: '#D93838', items: strikers },
        { title: `스페셜 (${specials.length})`, color: '#0084E6', items: specials },
      ].filter((sec) => sec.items.length > 0);
    }
    const order: AttackType[] = ['Explosive', 'Piercing', 'Mystic', 'Sonic'];
    return order
      .map((atk) => {
        const items = targetEntries.filter((e) => e.student.attackType === atk);
        return {
          title: `${ATTACK_META[atk].label} (${items.length})`,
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
      new Set(targetEntries.map((e) => e.student.thumbnailUrl || '').filter(Boolean))
    );
    setLoadProgress({ loaded: 0, total: uniqueUrls.length });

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

    // 큼직하고 한눈에 들어오는 고시인성 타일 규격
    const dpr = 2;
    const padX = 24;
    const tileW = 156;
    const tileH = 212;
    const gapX = 12;
    const gapY = 14;

    const contentW = columns * tileW + (columns - 1) * gapX;
    const canvasW = contentW + padX * 2;
    const isCompactHeader = canvasW < 860;

    const hasMemo = Boolean(memo.trim());
    const headerH = isCompactHeader ? (hasMemo ? 136 : 104) : hasMemo ? 114 : 82;
    const sectionHeaderH = 38;
    const sectionGap = 20;
    const footerH = 40;

    let bodyH = 20;
    if (groupedSections.length === 0) {
      bodyH += 140;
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

    const fontSans = '"Pretendard Variable", "Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

    // 1. 깔끔한 고대비 라이트 슬레이트 배경
    ctx.fillStyle = '#EAF2FA';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // 2. 심플 네이비 상단 헤더 바
    const navGrad = ctx.createLinearGradient(0, 0, canvasW, 0);
    navGrad.addColorStop(0, '#16283D');
    navGrad.addColorStop(1, '#234264');
    ctx.fillStyle = navGrad;
    ctx.fillRect(0, 0, canvasW, headerH);

    // 상단 블루 포인트 라인
    ctx.fillStyle = '#29B6FF';
    ctx.fillRect(0, 0, canvasW, 4);

    // 제목 렌더링
    const displayTitle = title.trim() || '학생 육성 현황';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${isCompactHeader ? 22 : 25}px ${fontSans}`;
    ctx.fillText(displayTitle, padX, isCompactHeader ? 40 : 50);

    // 요약 통계 배지 (좁은 4열/5열 모바일 이미지에서도 절대 겹치지 않도록 반응형 배치)
    const totalDb = STUDENT_PRESETS.length;
    const ownedCount = ownedStudents.length;
    const statPool =
      scope === 'selected' ? targetEntries.filter((e) => e.owned).map((e) => e.student) : ownedStudents;
    const ue4Count = statPool.filter((s) => s.weaponStar >= 4).length;
    const mmmmCount = statPool.filter(
      (s) => s.skills.ex === 5 && s.skills.basic === 10 && s.skills.enhanced === 10 && s.skills.sub === 10
    ).length;
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');

    const chips = [
      scope === 'selected'
        ? { label: '표시', val: `${targetEntries.length}명`, fg: '#5AD2FF' }
        : { label: '수집', val: `${ownedCount}/${totalDb}`, fg: '#5AD2FF' },
      { label: '전4', val: `${ue4Count}명`, fg: '#8CE3FF' },
      { label: 'MMMM', val: `${mmmmCount}명`, fg: '#FFE033' },
      { label: '기준', val: todayStr, fg: '#CBDCEB' },
    ];

    if (isCompactHeader) {
      let chipX = padX;
      const chipY = 54;
      for (const ch of chips) {
        ctx.font = `800 12px ${fontSans}`;
        const labelW = ctx.measureText(`${ch.label} `).width;
        const valW = ctx.measureText(ch.val).width;
        const boxW = labelW + valW + 18;

        roundRectPath(ctx, chipX, chipY, boxW, 26, 7);
        ctx.fillStyle = 'rgba(12, 25, 40, 0.65)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(124, 224, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#9BB8D6';
        ctx.font = `700 11.5px ${fontSans}`;
        ctx.fillText(ch.label, chipX + 9, chipY + 17);
        ctx.fillStyle = ch.fg;
        ctx.font = `900 12px ${fontSans}`;
        ctx.fillText(ch.val, chipX + 9 + labelW, chipY + 17);

        chipX += boxW + 7;
      }
    } else {
      let chipRightX = canvasW - padX;
      const chipY = 27;
      for (let i = chips.length - 1; i >= 0; i--) {
        const ch = chips[i];
        ctx.font = `800 13px ${fontSans}`;
        const labelW = ctx.measureText(`${ch.label} `).width;
        const valW = ctx.measureText(ch.val).width;
        const boxW = labelW + valW + 22;
        const x = chipRightX - boxW;

        roundRectPath(ctx, x, chipY, boxW, 30, 8);
        ctx.fillStyle = 'rgba(12, 25, 40, 0.65)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(124, 224, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#9BB8D6';
        ctx.font = `700 12px ${fontSans}`;
        ctx.fillText(ch.label, x + 11, chipY + 19.5);
        ctx.fillStyle = ch.fg;
        ctx.font = `900 13px ${fontSans}`;
        ctx.fillText(ch.val, x + 11 + labelW, chipY + 19.5);

        chipRightX = x - 8;
      }
    }

    if (hasMemo) {
      const memoY = isCompactHeader ? 90 : 68;
      roundRectPath(ctx, padX, memoY, canvasW - padX * 2, 32, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fill();
      ctx.fillStyle = '#FFE033';
      ctx.font = `800 13.5px ${fontSans}`;
      const memoTxt = truncateText(ctx, memo.trim(), canvasW - padX * 2 - 24);
      ctx.fillText(memoTxt, padX + 12, memoY + 21);
    }

    // 3. 본문 섹션 및 고시인성 학생 카드 그리드
    let curY = headerH + 20;

    if (groupedSections.length === 0) {
      ctx.fillStyle = '#536F8E';
      ctx.font = `800 17px ${fontSans}`;
      ctx.textAlign = 'center';
      ctx.fillText('선택된 학생이 없습니다.', canvasW / 2, curY + 70);
      ctx.textAlign = 'left';
    }

    for (const sec of groupedSections) {
      // 섹션 타이틀 배지
      ctx.font = `900 14.5px ${fontSans}`;
      const secTitleW = ctx.measureText(sec.title).width + 28;
      roundRectPath(ctx, padX, curY, secTitleW, 28, 8);
      ctx.fillStyle = sec.color;
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(sec.title, padX + 14, curY + 19.5);

      ctx.beginPath();
      ctx.moveTo(padX + secTitleW + 12, curY + 14);
      ctx.lineTo(canvasW - padX, curY + 14);
      ctx.strokeStyle = '#C5D9EC';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      curY += sectionHeaderH;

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
        const isUe4 = isOwned && s.weaponStar >= 4;

        // 카드 베이스 그림자 & 테두리
        ctx.save();
        roundRectPath(ctx, tx, ty, tileW, tileH, 13);
        ctx.fillStyle = isOwned ? '#FFFFFF' : '#F1F5F9';
        ctx.shadowColor = 'rgba(15, 35, 60, 0.08)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.fill();
        ctx.shadowColor = 'transparent';

        ctx.lineWidth = isMMMM && isUe4 ? 2.4 : 1.4;
        ctx.strokeStyle = !isOwned
          ? '#CBD5E1'
          : isMMMM && isUe4
          ? '#F59F00'
          : '#BFD6EC';
        ctx.stroke();

        // 상단 역할 구분 바 (스트라이커 레드 / 스페셜 블루)
        roundRectPath(ctx, tx, ty, tileW, tileH, 13);
        ctx.clip();
        ctx.fillStyle = !isOwned
          ? '#94A3B8'
          : s.role === 'Striker'
          ? '#E54545'
          : '#0095FF';
        ctx.fillRect(tx, ty, tileW, 5);

        // 큼직한 초상화 영역
        const imgX = tx + 8;
        const imgY = ty + 10;
        const imgW = tileW - 16;
        const imgH = 108;

        roundRectPath(ctx, imgX, imgY, imgW, imgH, 10);
        ctx.fillStyle = isOwned ? '#E6F1FB' : '#E2E8F0';
        ctx.fill();

        const loadedImg = s.thumbnailUrl ? IMAGE_CACHE.get(s.thumbnailUrl) : undefined;
        if (loadedImg) {
          ctx.save();
          roundRectPath(ctx, imgX, imgY, imgW, imgH, 10);
          ctx.clip();
          if (!isOwned) {
            ctx.filter = 'grayscale(100%) opacity(42%)';
          }
          const scale = Math.max(imgW / loadedImg.naturalWidth, imgH / loadedImg.naturalHeight);
          const dw = loadedImg.naturalWidth * scale;
          const dh = loadedImg.naturalHeight * scale;
          ctx.drawImage(loadedImg, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh);
          ctx.filter = 'none';

          // 하단 배지 가독성을 위한 은은한 다크 그라데이션 스크림
          if (isOwned) {
            const scrim = ctx.createLinearGradient(0, imgY + imgH - 34, 0, imgY + imgH);
            scrim.addColorStop(0, 'rgba(10, 20, 35, 0)');
            scrim.addColorStop(1, 'rgba(10, 20, 35, 0.55)');
            ctx.fillStyle = scrim;
            ctx.fillRect(imgX, imgY + imgH - 34, imgW, 34);
          }
          ctx.restore();
        }

        // 좌측 상단: 공격 / 방어 속성 고대비 배지
        const atkInfo = ATTACK_META[s.attackType] || ATTACK_META.Explosive;
        const defInfo = DEFENSE_SHORT[s.defenseType] || { short: '기타', color: '#475569' };

        roundRectPath(ctx, imgX + 4, imgY + 4, 28, 18, 5);
        ctx.fillStyle = atkInfo.color;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `900 10.5px ${fontSans}`;
        ctx.textAlign = 'center';
        ctx.fillText(atkInfo.short, imgX + 18, imgY + 16.5);

        roundRectPath(ctx, imgX + 34, imgY + 4, 28, 18, 5);
        ctx.fillStyle = defInfo.color;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(defInfo.short, imgX + 48, imgY + 16.5);
        ctx.textAlign = 'left';

        if (isOwned) {
          // 우측 상단: 큼직한 레벨 배지
          const lvTxt = `Lv.${s.level}`;
          ctx.font = `900 12.5px ${fontSans}`;
          const lvw = ctx.measureText(lvTxt).width + 12;
          roundRectPath(ctx, imgX + imgW - lvw - 4, imgY + 4, lvw, 20, 6);
          ctx.fillStyle = 'rgba(15, 30, 48, 0.9)';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(lvTxt, imgX + imgW - lvw + 2, imgY + 18);

          // 좌측 하단: 성급 / 고유무기 큼직한 배지
          const gradeTxt =
            s.weaponStar > 0
              ? s.weaponLevel > 0
                ? `전${s.weaponStar} · ${s.weaponLevel}`
                : `전${s.weaponStar}`
              : `${s.star}★`;
          ctx.font = `900 12px ${fontSans}`;
          const gw = ctx.measureText(gradeTxt).width + 12;
          roundRectPath(ctx, imgX + 4, imgY + imgH - 24, gw, 20, 6);
          if (s.weaponStar >= 4) {
            const gGrad = ctx.createLinearGradient(imgX + 4, 0, imgX + 4 + gw, 0);
            gGrad.addColorStop(0, '#0284C7');
            gGrad.addColorStop(1, '#4F46E5');
            ctx.fillStyle = gGrad;
          } else if (s.weaponStar > 0) {
            ctx.fillStyle = '#0369A1';
          } else {
            ctx.fillStyle = '#D97706';
          }
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(gradeTxt, imgX + 10, imgY + imgH - 10);

          // 우측 하단: 애용품 배지
          if (s.favoriteItemTier > 0) {
            const favTxt = `애T${s.favoriteItemTier}`;
            ctx.font = `900 11px ${fontSans}`;
            const fw = ctx.measureText(favTxt).width + 10;
            roundRectPath(ctx, imgX + imgW - fw - 4, imgY + imgH - 23, fw, 19, 6);
            ctx.fillStyle = '#DB2777';
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(favTxt, imgX + imgW - fw + 1, imgY + imgH - 9.5);
          }
        } else {
          roundRectPath(ctx, imgX + imgW / 2 - 28, imgY + imgH / 2 - 11, 56, 22, 6);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
          ctx.fill();
          ctx.fillStyle = '#F8FAFC';
          ctx.font = `900 12px ${fontSans}`;
          ctx.textAlign = 'center';
          ctx.fillText('미보유', imgX + imgW / 2, imgY + imgH / 2 + 4.5);
          ctx.textAlign = 'left';
        }

        // 하단 정보 영역 (이름 + 4칸 스킬 바 + 장비/인연/개방)
        const nameY = imgY + imgH + 20;
        ctx.fillStyle = isOwned ? '#0F1E2E' : '#64748B';
        ctx.font = `900 14px ${fontSans}`;

        if (isOwned) {
          const bondStr = `♥${s.bond}`;
          ctx.font = `800 11.5px ${fontSans}`;
          const bondW = ctx.measureText(bondStr).width;
          ctx.fillStyle = '#E11D48';
          ctx.fillText(bondStr, tx + tileW - 8 - bondW, nameY - 0.5);

          ctx.fillStyle = '#0F1E2E';
          ctx.font = `900 14px ${fontSans}`;
          const nameStr = truncateText(ctx, s.name, tileW - 22 - bondW);
          ctx.fillText(nameStr, tx + 8, nameY);

          // 4칸 분리형 고시인성 스킬 박스
          const skBoxY = nameY + 7;
          const skBoxH = 26;
          const skVals = [
            { txt: formatSkillValue(s.skills.ex, true), max: s.skills.ex >= 5 },
            { txt: formatSkillValue(s.skills.basic, false), max: s.skills.basic >= 10 },
            { txt: formatSkillValue(s.skills.enhanced, false), max: s.skills.enhanced >= 10 },
            { txt: formatSkillValue(s.skills.sub, false), max: s.skills.sub >= 10 },
          ];
          const cellGap = 3;
          const cellW = (imgW - cellGap * 3) / 4;

          skVals.forEach((sk, sIdx) => {
            const cx = imgX + sIdx * (cellW + cellGap);
            roundRectPath(ctx, cx, skBoxY, cellW, skBoxH, 6);
            ctx.fillStyle = sk.max ? '#FFF4CC' : '#F1F6FC';
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = sk.max ? '#F59F00' : '#D5E3F0';
            ctx.stroke();

            ctx.fillStyle = sk.max ? '#B45309' : '#1E3A5F';
            ctx.font = `900 13px ${fontSans}`;
            ctx.textAlign = 'center';
            ctx.fillText(sk.txt, cx + cellW / 2, skBoxY + 17.5);
          });
          ctx.textAlign = 'left';

          // 최하단: 장비 티어 & 능력개방
          const footInfoY = skBoxY + skBoxH + 17;
          const eqStr = s.equipment.every((e) => e === 0)
            ? '장비 -'
            : `T${s.equipment[0]}·${s.equipment[1]}·${s.equipment[2]}`;
          ctx.font = `800 11.5px ${fontSans}`;
          ctx.fillStyle = '#486581';
          ctx.fillText(eqStr, tx + 8, footInfoY);

          if (hasAnyTalent(s)) {
            const tl = getStudentTalent(s);
            const tlStr = `${tl.hp || '-'}·${tl.atk || '-'}·${tl.heal || '-'}`;
            ctx.font = `900 11px ${fontSans}`;
            const tw = ctx.measureText(tlStr).width;
            ctx.fillStyle = '#0D9488';
            ctx.fillText(tlStr, tx + tileW - 8 - tw, footInfoY);
          }
        } else {
          const nameStr = truncateText(ctx, s.name, tileW - 16);
          ctx.fillText(nameStr, tx + 8, nameY);
          ctx.font = `700 11.5px ${fontSans}`;
          ctx.fillStyle = '#94A3B8';
          const schoolStr = truncateText(
            ctx,
            `${SCHOOL_KO[s.school] || '기타'} · ${s.role === 'Striker' ? '스트라이커' : '스페셜'}`,
            tileW - 16
          );
          ctx.fillText(schoolStr, tx + 8, nameY + 20);
        }

        ctx.restore();
      });

      const rows = Math.ceil(sec.items.length / columns);
      curY += rows * tileH + Math.max(0, rows - 1) * gapY + sectionGap;
    }

    // 4. 심플 하단 바
    ctx.fillStyle = '#DCE8F5';
    ctx.fillRect(0, canvasH - footerH, canvasW, footerH);
    ctx.fillStyle = '#536F8E';
    ctx.font = `800 11.5px ${fontSans}`;
    ctx.fillText('S.C.H.A.L.E. ARCHIVE', padX, canvasH - 15);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#128AFA';
    ctx.font = `800 11.5px ${fontSans}`;
    ctx.fillText('ba-roster-scanner.vercel.app', canvasW - padX, canvasH - 15);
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
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, renderCanvas]);

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `학생현황판_${new Date().toISOString().slice(0, 10)}.png`;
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
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert('이 브라우저에서는 클립보드 이미지 복사가 제한됩니다. [PNG 저장] 또는 [공유]를 이용해주세요.');
    }
  };

  const handleNativeShare = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) return;
      const file = new File([blob], `학생현황판_${new Date().toISOString().slice(0, 10)}.png`, {
        type: 'image/png',
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: title.trim() || '학생 육성 현황',
        });
      } else {
        handleDownloadPng();
      }
    } catch {
      // 사용자가 공유 시트를 닫은 경우 무시
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#0F1E2E]/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white sm:border-2 sm:border-white w-full max-w-6xl h-[95dvh] sm:h-auto sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col">
        {/* 심플 상단 헤더 */}
        <div className="ba-navy-bar px-4 sm:px-6 py-3 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
              학생 현황판 이미지
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-white/15 text-[#8CE3FF] text-[11px] font-bold">
              {targetEntries.length}명
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 컴팩트 컨트롤 바 (잘림 없는 4열 반응형 그리드 + 선택형 토글) */}
        <div className="px-4 sm:px-6 py-3 bg-[#F4F9FE] border-b border-[#DCE9F6] space-y-2.5 text-xs text-[#334E68] flex-shrink-0">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <select
              value={scope}
              onChange={(e) => {
                const nextScope = e.target.value as ScopeMode;
                setScope(nextScope);
                if (nextScope === 'selected') {
                  setIsPickerExpanded(true);
                }
              }}
              className="w-full bg-white border border-[#CBDCEB] rounded-xl px-2.5 py-2 text-xs font-extrabold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
            >
              <option value="filtered">현재 목록 ({filteredEntries.length}명)</option>
              <option value="selected">직접 선택 ({customSelectedIds.size}명)</option>
              <option value="owned_all">보유 전체 ({ownedStudents.length}명)</option>
              <option value="unowned_only">미보유 ({STUDENT_PRESETS.length - ownedStudents.length}명)</option>
              <option value="collection_all">전체 도감 ({STUDENT_PRESETS.length}명)</option>
            </select>

            <select
              value={groupMode}
              onChange={(e) => setGroupMode(e.target.value as GroupMode)}
              className="w-full bg-white border border-[#CBDCEB] rounded-xl px-2.5 py-2 text-xs font-extrabold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
            >
              <option value="attack">분류: 공격 속성별</option>
              <option value="role">분류: 역할군별</option>
              <option value="none">분류 없음</option>
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as PngSortMode)}
              className="w-full bg-white border border-[#CBDCEB] rounded-xl px-2.5 py-2 text-xs font-extrabold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
            >
              <option value="level">정렬: 레벨순</option>
              <option value="weapon">정렬: 전용무기순</option>
              <option value="skill">정렬: 스킬순</option>
              <option value="bond">정렬: 인연순</option>
              <option value="name">정렬: 가나다순</option>
              <option value="current">정렬: 화면 순서</option>
            </select>

            <select
              value={columns}
              onChange={(e) => setColumns(Number(e.target.value))}
              className="w-full bg-white border border-[#CBDCEB] rounded-xl px-2.5 py-2 text-xs font-extrabold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
            >
              <option value={4}>크기: 4열 (모바일 최적)</option>
              <option value={6}>크기: 6열 (크고 선명)</option>
              <option value={8}>크기: 8열 (중간)</option>
              <option value={10}>크기: 10열 (한눈에 요약)</option>
            </select>
          </div>

          {/* 보조 액션 토글 버튼 (학생 직접 선택 / 제목·메모 변경) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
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
                    ? 'bg-[#128AFA] text-white border-[#128AFA]'
                    : 'bg-white text-[#1E2D40] border-[#CBDCEB] hover:border-[#128AFA]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>학생 선택 ({customSelectedIds.size}명)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTextInputs((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition cursor-pointer ${
                  showTextInputs || memo.trim()
                    ? 'bg-[#1E3148] text-white border-[#1E3148]'
                    : 'bg-white text-[#486581] border-[#CBDCEB] hover:border-[#128AFA]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>제목 · 메모</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsZoomed((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1 transition cursor-pointer ${
                isZoomed
                  ? 'bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC]'
                  : 'bg-white text-[#486581] border-[#CBDCEB] hover:border-[#128AFA]'
              }`}
            >
              {isZoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
              <span>{isZoomed ? '화면 맞춤' : '크게 보기'}</span>
            </button>
          </div>

          {/* 선택적으로 여는 심플 제목·메모 입력창 */}
          {showTextInputs && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="상단 제목 (기본: 학생 육성 현황)"
                className="w-full bg-white border border-[#CBDCEB] rounded-xl px-3 py-2 text-xs font-bold text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
              />
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="추가 메모 (선택 사항 · 비워두면 숨김)"
                className="w-full bg-white border border-[#CBDCEB] rounded-xl px-3 py-2 text-xs font-medium text-[#1E2D40] focus:outline-none focus:border-[#128AFA]"
              />
            </div>
          )}

          {/* 학생 직접 선택 패널 */}
          {isPickerExpanded && (
            <div className="p-2.5 sm:p-3 rounded-2xl bg-white border border-[#CBDCEB] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="w-3.5 h-3.5 text-[#829AB1] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="이름·초성·별명 검색"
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
                    className={`px-2 py-1 rounded-md transition cursor-pointer ${
                      pickerPool === 'owned' ? 'bg-[#128AFA] text-white' : 'text-[#486581]'
                    }`}
                  >
                    보유 ({ownedStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerPool('all')}
                    className={`px-2 py-1 rounded-md transition cursor-pointer ${
                      pickerPool === 'all' ? 'bg-[#128AFA] text-white' : 'text-[#486581]'
                    }`}
                  >
                    전체 ({allCandidateEntries.length})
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

              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <span className="text-[#627D98] font-bold">
                  선택 <strong className="text-[#128AFA]">{customSelectedIds.size}명</strong>
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={addVisibleToSelection}
                    className="px-2 py-1 rounded-lg bg-[#EEF7FF] text-[#0B77E0] border border-[#BEE1FF] font-extrabold cursor-pointer"
                  >
                    목록 전체 추가
                  </button>
                  <button
                    type="button"
                    onClick={removeVisibleFromSelection}
                    className="px-2 py-1 rounded-lg bg-[#F8FAFC] text-[#486581] border border-[#CBDCEB] font-bold cursor-pointer"
                  >
                    목록 해제
                  </button>
                  <button
                    type="button"
                    onClick={selectOnlyUe4}
                    className="px-2 py-1 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] font-extrabold cursor-pointer"
                  >
                    전4만
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomSelectedIds(new Set());
                      setScope('selected');
                    }}
                    className="px-2 py-1 rounded-lg bg-[#FFF1F2] text-[#E11D48] border border-[#FECDD3] font-bold cursor-pointer"
                  >
                    비우기
                  </button>
                </div>
              </div>

              <div className="max-h-36 sm:max-h-44 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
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
                          : 'bg-[#F8FAFC] border-[#E2E8F0] opacity-75 hover:opacity-100'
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

        {/* 실시간 이미지 미리보기 영역 (터치/스크롤 확대 지원) */}
        <div className="flex-1 overflow-auto p-3 sm:p-5 bg-[#E2ECF6] flex flex-col items-center justify-start min-h-[220px]">
          {isRendering && (
            <div className="mb-2.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16283D] text-white text-xs font-bold shadow">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#3AC8FF]" />
              <span>
                이미지 생성 중...
                {loadProgress.total > 0 ? ` (${loadProgress.loaded}/${loadProgress.total})` : ''}
              </span>
            </div>
          )}

          {previewUrl ? (
            <div className={isZoomed ? 'w-max mx-auto' : 'w-full max-w-4xl mx-auto'}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="학생 현황판 미리보기"
                onClick={() => setIsZoomed((prev) => !prev)}
                title="클릭하여 확대/축소 전환"
                className={`rounded-2xl shadow-lg border-2 border-white cursor-zoom-in ${
                  isZoomed ? 'w-[960px] sm:w-[1160px] max-w-none cursor-zoom-out' : 'w-full h-auto'
                }`}
              />
            </div>
          ) : (
            <div className="py-16 text-xs font-bold text-[#627D98]">미리보기를 불러오는 중...</div>
          )}

          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* 모바일 친화적 하단 액션 바 */}
        <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#DCE9F6] flex items-center justify-end gap-2 flex-shrink-0">
          {canNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              disabled={isRendering}
              className="sm:hidden flex-1 py-2.5 px-3 rounded-xl bg-[#EEF7FF] text-[#0B77E0] border border-[#9BD8FF] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Share2 className="w-4 h-4" />
              <span>공유</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyClipboard}
            disabled={isRendering}
            className="flex-1 sm:flex-initial py-2.5 px-4 rounded-xl bg-[#F2F7FC] hover:bg-[#E5F0FA] text-[#1E2D40] border border-[#CBDCEB] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            {copied ? <Check className="w-4 h-4 text-[#059669]" /> : <Copy className="w-4 h-4 text-[#128AFA]" />}
            <span>{copied ? '복사 완료' : '이미지 복사'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isRendering}
            className="flex-1 sm:flex-initial py-2.5 px-5 rounded-xl bg-[#128AFA] hover:bg-[#0E74D8] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer disabled:opacity-50"
          >
            <ImageDown className="w-4 h-4" />
            <span>PNG 저장</span>
          </button>
        </div>
      </div>
    </div>
  );
}
