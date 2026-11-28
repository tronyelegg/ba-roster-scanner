import { StudentData, AttackType, DefenseType, Role, School } from '@/types/student';
import rawStudentDb from './studentDb.json';

export interface StudentPreset {
  id: string;
  schaleId: number;
  name: string;
  enName: string;
  role: Role;
  attackType: AttackType;
  defenseType: DefenseType;
  school: School;
  baseTerrain?: [string, string, string];
  ue3Terrain?: [string, string, string];
  voiceUrl?: string;
  remoteVoiceUrl?: string;
  voiceText?: string;
  collectionUrl?: string;
  portraitUrl?: string;
  lobbyUrl?: string;
  weaponImgUrl?: string;
  schoolIconUrl?: string;
  thumbnailUrl: string;
}

export const STUDENT_PRESETS: StudentPreset[] = rawStudentDb as StudentPreset[];

// 이름 정규화: 한/영 모두 공백·특수괄호 차이를 제거하고 이격 표기 별칭을 통일
export function normalizeStudentKey(raw: string): string {
  if (!raw) return '';
  let s = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[（［\[]/g, '(')
    .replace(/[）］\]]/g, ')')
    .replace(/[＊★·・]/g, '*');

  // 한국어 흔한 별칭 통일
  const krAliasMap: Record<string, string> = {
    '시로코테러': '시로코*테러',
    '시로코(테러)': '시로코*테러',
    '쿠로코': '시로코*테러',
    '드히나': '히나(드레스)',
    '수호시노': '호시노(수영복)',
    '무장호시노': '호시노(무장)',
    '임시노': '호시노(무장)',
    '드아코': '아코(드레스)',
    '캠하레': '하레(캠핑)',
    '체유카': '유우카(체육복)',
    '수즈나': '이즈나(수영복)',
    '드카요코': '카요코(드레스)',
    '정후카': '후우카(새해)',
    '새후카': '후우카(새해)',
  };
  if (krAliasMap[s]) return krAliasMap[s];

  // 괄호 안 이격 접미사 한/영 표기 차이 정규화
  s = s
    .replace('(캠프)', '(캠핑)')
    .replace('(바니)', '(바니걸)')
    .replace('(유녀)', '(어린이)')
    .replace('(어린)', '(어린이)')
    .replace('(bunnygirl)', '(bunny)')
    .replace('(camping)', '(camp)')
    .replace('(schooluniform)', '(school)')
    .replace('(uniform)', '(school)')
    .replace('(sportswear)', '(track)')
    .replace('(gym)', '(track)')
    .replace('(battle)', '(armed)')
    .replace('(tactical)', '(armed)')
    .replace('(cheerleader)', '(cheersquad)')
    .replace('(kid)', '(small)')
    .replace('(young)', '(small)')
    .replace('(idol)', '(popidol)')
    .replace('(ny)', '(newyear)')
    .replace('(onsen)', '(hotspring)')
    .replace('(xmas)', '(christmas)');

  if (s === 'shirokoterror' || s === 'shiroko(terror)' || s === 'kuroko') {
    s = 'shiroko*terror';
  }

  return s;
}

// O(1) 해시맵 구축 (부분 일치 includes 버그 완전 제거 — 오직 정규화된 완전 일치만 매칭)
const LOOKUP_MAP: Map<string, StudentPreset> = (() => {
  const map = new Map<string, StudentPreset>();
  for (const preset of STUDENT_PRESETS) {
    const krKey = normalizeStudentKey(preset.name);
    const enKey = normalizeStudentKey(preset.enName);
    const idKey = preset.id.toLowerCase();
    if (krKey && !map.has(krKey)) map.set(krKey, preset);
    if (enKey && !map.has(enKey)) map.set(enKey, preset);
    if (idKey && !map.has(idKey)) map.set(idKey, preset);
  }
  return map;
})();

const KNOWN_SCHALE_IDS = new Set<number>(STUDENT_PRESETS.map((p) => Number(p.schaleId)));

/**
 * 런타임에 SchaleDB에서 감지된 신규 출시 학생 프리셋을 기존 순서를 유지한 채 동적 병합합니다.
 */
export function mergeDynamicPresets(addedPresets: StudentPreset[]): number {
  let count = 0;
  for (const preset of addedPresets) {
    if (!preset || KNOWN_SCHALE_IDS.has(Number(preset.schaleId))) continue;
    KNOWN_SCHALE_IDS.add(Number(preset.schaleId));
    STUDENT_PRESETS.push(preset);

    const krKey = normalizeStudentKey(preset.name);
    const enKey = normalizeStudentKey(preset.enName);
    const idKey = preset.id.toLowerCase();
    if (krKey && !LOOKUP_MAP.has(krKey)) LOOKUP_MAP.set(krKey, preset);
    if (enKey && !LOOKUP_MAP.has(enKey)) LOOKUP_MAP.set(enKey, preset);
    if (idKey && !LOOKUP_MAP.has(idKey)) LOOKUP_MAP.set(idKey, preset);
    count++;
  }
  return count;
}

/**
 * 한국어 이름, 영어 이름(예: "Haruka (Dress)", "Maki"), 또는 ID로 공식 학생 프리셋을 정확히 조회합니다.
 * 부분 문자열(includes) 매칭을 사용하지 않으므로 '히나'와 '히나(드레스)'가 절대 혼동되지 않습니다.
 */
export function findPresetByName(nameQuery: string): StudentPreset | undefined {
  const key = normalizeStudentKey(nameQuery);
  if (!key) return undefined;
  return LOOKUP_MAP.get(key);
}

/**
 * 기존에 잘못된 ID나 구 도메인(schale.gg)으로 저장된 학생 목록을 공식 DB 기준으로 자동 복구합니다.
 */
export function repairStudentList(list: StudentData[]): StudentData[] {
  const dedupMap = new Map<string, StudentData>();

  for (const item of list) {
    // 항상 화면에서 읽힌 이름(item.name)을 최우선 기준으로 매칭하여 잘못 매칭된 id(예: 히나 -> hina_dress)를 복구
    const preset = findPresetByName(item.name) || LOOKUP_MAP.get(item.id.toLowerCase());
    const defaultTalent = item.talent ?? { hp: 0, atk: 0, heal: 0 };
    const repaired: StudentData = preset
      ? {
          ...item,
          id: preset.id,
          name: preset.name, // 영어 이름으로 저장되어 있었더라도 공식 한국어 이름으로 통일
          originalName: preset.enName,
          role: preset.role,
          attackType: preset.attackType,
          defenseType: preset.defenseType,
          school: preset.school,
          talent: defaultTalent,
          thumbnailUrl: preset.thumbnailUrl,
        }
      : {
          ...item,
          talent: defaultTalent,
          thumbnailUrl: item.thumbnailUrl?.replace('schale.gg', 'schaledb.com'),
        };

    const existing = dedupMap.get(repaired.id);
    if (!existing || new Date(repaired.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
      dedupMap.set(repaired.id, repaired);
    }
  }

  return Array.from(dedupMap.values());
}

// 샘플 로드용 대표 학생 ID 목록
const SAMPLE_IDS = [
  'mika',
  'hina_dress',
  'hoshino_swimsuit',
  'shiroko_terror',
  'kisaki',
  'ako',
  'himari',
  'rio',
];

export function getSamplePresets(): StudentPreset[] {
  const found = SAMPLE_IDS.map((id) => LOOKUP_MAP.get(id)).filter((p): p is StudentPreset => Boolean(p));
  return found.length > 0 ? found : STUDENT_PRESETS.slice(0, 8);
}

export function createDefaultStudentData(preset: StudentPreset): StudentData {
  return {
    id: preset.id,
    name: preset.name,
    originalName: preset.enName,
    role: preset.role,
    attackType: preset.attackType,
    defenseType: preset.defenseType,
    school: preset.school,
    level: 90,
    star: 5,
    weaponStar: 3,
    weaponLevel: 50,
    skills: { ex: 5, basic: 10, enhanced: 10, sub: 10 },
    equipment: [9, 9, 9],
    bond: 20,
    favoriteItemTier: 0,
    talent: { hp: 0, atk: 0, heal: 0 },
    thumbnailUrl: preset.thumbnailUrl,
    updatedAt: new Date().toISOString(),
  };
}
