import rawStudentDb from '@/data/studentDb.json';
import { mergeDynamicPresets, type StudentPreset } from '@/data/students';
import type { AttackType, DefenseType, Role, School } from '@/types/student';

const IGNORED_SCHALE_IDS = new Set([10099]);
const VALID_SCHOOLS = new Set<School>([
  'Gehenna',
  'Trinity',
  'Millennium',
  'Abydos',
  'Hyakkiyako',
  'Shanhaijing',
  'RedWinter',
  'Valkyrie',
  'Arius',
  'SRT',
  'Kronos',
  'Highlander',
  'WildHunt',
  'Odyssey',
  'Tokiwadai',
  'Sakugawa',
]);

const KNOWN_SCHOOL_ICONS = new Set([
  'Abydos',
  'Arius',
  'Gehenna',
  'Highlander',
  'Hyakkiyako',
  'Millennium',
  'Odyssey',
  'RedWinter',
  'SRT',
  'Shanhaijing',
  'Tokiwadai',
  'Trinity',
  'Valkyrie',
  'WildHunt',
]);

interface RawSchaleStudent {
  Id: number;
  PathName?: string;
  Name?: string;
  School?: string;
  SquadType?: string;
  BulletType?: string;
  ArmorType?: string;
  StreetBattleAdaptation?: number;
  OutdoorBattleAdaptation?: number;
  IndoorBattleAdaptation?: number;
  Weapon?: {
    AdaptationType?: string;
    AdaptationValue?: number;
  };
}

interface RawVoiceGroup {
  Group?: string;
  AudioClip?: string;
  Transcription?: string;
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 1시간 메모리 캐시
let deltaCache: { fetchedAt: number; added: StudentPreset[] } | null = null;
let inflightPromise: Promise<{ added: StudentPreset[]; cached: boolean }> | null = null;

function toGrade(val: number): string {
  if (val >= 5) return 'SS';
  if (val >= 4) return 'G';
  if (val >= 2) return 'Y';
  return 'R';
}

function mapBulletType(bullet?: string): AttackType {
  if (bullet === 'Explosion') return 'Explosive';
  if (bullet === 'Pierce') return 'Piercing';
  if (bullet === 'Mystic') return 'Mystic';
  if (bullet === 'Sonic') return 'Sonic';
  return 'Explosive';
}

function mapArmorType(armor?: string): DefenseType {
  if (armor === 'LightArmor') return 'Light';
  if (armor === 'HeavyArmor') return 'Heavy';
  if (armor === 'Unarmed') return 'Special';
  if (armor === 'ElasticArmor') return 'Elastic';
  if (armor === 'CompositeArmor') return 'Composite';
  return 'Light';
}

function normalizeById(raw: unknown): Record<string, RawSchaleStudent> {
  if (Array.isArray(raw)) {
    const out: Record<string, RawSchaleStudent> = {};
    for (const item of raw) {
      if (item && typeof item === 'object' && 'Id' in item) {
        const typed = item as RawSchaleStudent;
        out[String(typed.Id)] = typed;
      }
    }
    return out;
  }
  return (raw as Record<string, RawSchaleStudent>) || {};
}

/**
 * 일일 GitHub Actions 크론이 돌기 전이라도 신규 학생이 SchaleDB에 출시되면
 * 서버 런타임 메모리에 자동 병합하고 델타 목록을 반환합니다 (1시간 캐시).
 */
export async function ensureLatestSchalePresets(): Promise<{ added: StudentPreset[]; cached: boolean }> {
  const now = Date.now();
  if (deltaCache && now - deltaCache.fetchedAt < CACHE_TTL_MS) {
    if (deltaCache.added.length > 0) {
      mergeDynamicPresets(deltaCache.added);
    }
    return { added: deltaCache.added, cached: true };
  }

  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    const existingList = rawStudentDb as StudentPreset[];
    const existingIds = new Set<number>(existingList.map((s) => Number(s.schaleId)));
    const usedSlugs = new Set<string>(existingList.map((s) => s.id));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const krRes = await fetch('https://schaledb.com/data/kr/students.min.json', {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!krRes.ok) {
        return { added: deltaCache?.added ?? [], cached: false };
      }
      const krMap = normalizeById(await krRes.json());

      const missingNumericIds = Object.keys(krMap)
        .map((k) => Number(k))
        .filter((n) => !Number.isNaN(n) && !IGNORED_SCHALE_IDS.has(n) && !existingIds.has(n))
        .sort((a, b) => a - b);

      if (missingNumericIds.length === 0) {
        deltaCache = { fetchedAt: Date.now(), added: [] };
        return { added: [], cached: false };
      }

      const [enRes, voiceRes] = await Promise.all([
        fetch('https://schaledb.com/data/en/students.min.json', { signal: controller.signal, cache: 'no-store' }),
        fetch('https://schaledb.com/data/kr/voice.min.json', { signal: controller.signal, cache: 'no-store' }),
      ]);
      const enMap = enRes.ok ? normalizeById(await enRes.json()) : {};
      const voiceMap = voiceRes.ok ? ((await voiceRes.json()) as Record<string, { Normal?: RawVoiceGroup[] }>) : {};

      const added: StudentPreset[] = [];

      for (const numId of missingNumericIds) {
        const sid = String(numId);
        const kr = krMap[sid];
        if (!kr?.Name) continue;
        const en = enMap[sid] || kr;

        let slug = kr.PathName || `student_${numId}`;
        if (usedSlugs.has(slug)) slug = `${slug}_${numId}`;
        usedSlugs.add(slug);

        const rawSchool = (kr.School || 'Other') as School;
        const school: School = VALID_SCHOOLS.has(rawSchool) ? rawSchool : 'Other';
        const role: Role = kr.SquadType === 'Support' ? 'Special' : 'Striker';

        const street = Number(kr.StreetBattleAdaptation ?? 2);
        const outdoor = Number(kr.OutdoorBattleAdaptation ?? 2);
        const indoor = Number(kr.IndoorBattleAdaptation ?? 2);
        const adaptType = kr.Weapon?.AdaptationType;
        const adaptBonus = Number(kr.Weapon?.AdaptationValue ?? 0);

        const normalVoices = voiceMap[sid]?.Normal || [];
        const getVoice =
          normalVoices.find((v) => String(v.Group || '').startsWith('CharacterGet')) ||
          normalVoices.find((v) => Boolean(v.AudioClip));
        const remoteVoiceUrl = getVoice?.AudioClip
          ? `https://r2.schaledb.com/voice/${getVoice.AudioClip}`
          : undefined;

        added.push({
          id: slug,
          schaleId: numId,
          name: kr.Name,
          enName: en?.Name || kr.Name,
          role,
          attackType: mapBulletType(kr.BulletType),
          defenseType: mapArmorType(kr.ArmorType),
          school,
          baseTerrain: [toGrade(street), toGrade(outdoor), toGrade(indoor)],
          ue3Terrain: [
            toGrade(street + (adaptType === 'Street' ? adaptBonus : 0)),
            toGrade(outdoor + (adaptType === 'Outdoor' ? adaptBonus : 0)),
            toGrade(indoor + (adaptType === 'Indoor' ? adaptBonus : 0)),
          ],
          thumbnailUrl: `https://schaledb.com/images/student/icon/${numId}.webp`,
          voiceText: getVoice?.Transcription?.trim(),
          remoteVoiceUrl,
          voiceUrl: remoteVoiceUrl,
          collectionUrl: `https://schaledb.com/images/student/collection/${numId}.webp`,
          portraitUrl: `https://schaledb.com/images/student/portrait/${numId}.webp`,
          lobbyUrl: `https://schaledb.com/images/student/lobby/${numId}.webp`,
          weaponImgUrl: `https://schaledb.com/images/weapon/weapon_icon_${numId}.webp`,
          schoolIconUrl: KNOWN_SCHOOL_ICONS.has(school) ? `/ba/schools/${school}.png` : '/ba/schools/ETC.png',
        });
      }

      if (added.length > 0) {
        mergeDynamicPresets(added);
      }
      deltaCache = { fetchedAt: Date.now(), added };
      return { added, cached: false };
    } catch {
      return { added: deltaCache?.added ?? [], cached: false };
    } finally {
      clearTimeout(timer);
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}
