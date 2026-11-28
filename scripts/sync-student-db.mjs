#!/usr/bin/env node
/**
 * SchaleDB 공식 데이터 기반 블루아카이브 신규 학생 DB & 캐릭터 획득 보이스 자동 동기화 스크립트
 * - 기존 studentDb.json의 배열 순서(인덱스)를 100% 보존하여 #sync=... 무서버 동기화 코드 호환성 유지
 * - 신규 출시 학생 감지 시 자동으로 studentDb.json 끝에 추가 및 public/voices/{id}.mp3 다운로드
 * - 미번역(일섭 선행 출시 등) 학생의 한국어 정식 번역명 및 보이스 대사 자동 최신화
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DB_PATH = path.join(ROOT_DIR, 'src', 'data', 'studentDb.json');
const VOICES_DIR = path.join(ROOT_DIR, 'public', 'voices');
const SCHOOLS_DIR = path.join(ROOT_DIR, 'public', 'ba', 'schools');

const KR_STUDENTS_URL = 'https://schaledb.com/data/kr/students.min.json';
const EN_STUDENTS_URL = 'https://schaledb.com/data/en/students.min.json';
const KR_VOICE_URL = 'https://schaledb.com/data/kr/voice.min.json';

// 폼 체인지 중복 엔트리 제외 (호시노(무장) 딜러 폼은 10100 탱커 폼과 동일 학생)
const IGNORED_SCHALE_IDS = new Set([10099]);

const VALID_SCHOOLS = new Set([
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

function toGrade(val) {
  if (val >= 5) return 'SS';
  if (val >= 4) return 'G';
  if (val >= 2) return 'Y';
  return 'R';
}

function mapBulletType(bullet) {
  if (bullet === 'Explosion') return 'Explosive';
  if (bullet === 'Pierce') return 'Piercing';
  if (bullet === 'Mystic') return 'Mystic';
  if (bullet === 'Sonic') return 'Sonic';
  return 'Explosive';
}

function mapArmorType(armor) {
  if (armor === 'LightArmor') return 'Light';
  if (armor === 'HeavyArmor') return 'Heavy';
  if (armor === 'Unarmed') return 'Special';
  if (armor === 'ElasticArmor') return 'Elastic';
  if (armor === 'CompositeArmor') return 'Composite';
  return 'Light';
}

function normalizeMapById(raw) {
  if (Array.isArray(raw)) {
    const out = {};
    for (const item of raw) {
      if (item && item.Id != null) out[String(item.Id)] = item;
    }
    return out;
  }
  return raw || {};
}

function extractCharacterGetVoice(voiceEntry) {
  const normalList = Array.isArray(voiceEntry?.Normal) ? voiceEntry.Normal : [];
  const found =
    normalList.find((v) => String(v.Group || '').startsWith('CharacterGet')) ||
    normalList.find((v) => v.AudioClip);
  if (!found) return { remoteVoiceUrl: undefined, voiceText: undefined };
  return {
    remoteVoiceUrl: found.AudioClip ? `https://r2.schaledb.com/voice/${found.AudioClip}` : undefined,
    voiceText: found.Transcription ? String(found.Transcription).trim() : undefined,
  };
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ba-roster-scanner-db-sync/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (${res.status})`);
  }
  return res.json();
}

async function downloadVoiceIfMissing(schaleId, remoteVoiceUrl) {
  if (!remoteVoiceUrl) return undefined;
  fs.mkdirSync(VOICES_DIR, { recursive: true });
  const localFile = path.join(VOICES_DIR, `${schaleId}.mp3`);
  if (fs.existsSync(localFile) && fs.statSync(localFile).size > 512) {
    return `/voices/${schaleId}.mp3`;
  }
  try {
    const res = await fetch(remoteVoiceUrl);
    if (!res.ok) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 512) {
      fs.writeFileSync(localFile, buf);
      console.log(`  [voice] Downloaded /voices/${schaleId}.mp3 (${buf.length} bytes)`);
      return `/voices/${schaleId}.mp3`;
    }
  } catch (err) {
    console.warn(`  [voice] Skip download for ${schaleId}:`, err.message);
  }
  return undefined;
}

function resolveSchoolIcon(school) {
  if (school === 'Other') return '/ba/schools/ETC.png';
  const candidate = path.join(SCHOOLS_DIR, `${school}.png`);
  if (fs.existsSync(candidate)) {
    return `/ba/schools/${school}.png`;
  }
  return '/ba/schools/ETC.png';
}

async function main() {
  console.log('Fetching latest student & voice data from SchaleDB...');
  const [krRaw, enRaw, voiceRaw] = await Promise.all([
    fetchJson(KR_STUDENTS_URL),
    fetchJson(EN_STUDENTS_URL),
    fetchJson(KR_VOICE_URL),
  ]);

  const krMap = normalizeMapById(krRaw);
  const enMap = normalizeMapById(enRaw);
  const voiceMap = voiceRaw || {};

  const existingDb = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const existingBySchaleId = new Map(existingDb.map((item) => [Number(item.schaleId), item]));
  const usedIds = new Set(existingDb.map((item) => item.id));

  let updatedCount = 0;
  let addedCount = 0;

  // 1) 기존 학생 한국어 번역명 / 보이스 대사 최신화 (인덱스 순서 절대 유지)
  for (const item of existingDb) {
    const sid = String(item.schaleId);
    const kr = krMap[sid];
    if (!kr) continue;

    if (kr.Name && kr.Name !== item.name) {
      console.log(`  [update] ${item.id}: name "${item.name}" -> "${kr.Name}"`);
      item.name = kr.Name;
      updatedCount++;
    }

    const { remoteVoiceUrl, voiceText } = extractCharacterGetVoice(voiceMap[sid]);
    if (voiceText && !item.voiceText) {
      item.voiceText = voiceText;
      updatedCount++;
    }
    if (remoteVoiceUrl && !item.remoteVoiceUrl) {
      item.remoteVoiceUrl = remoteVoiceUrl;
      updatedCount++;
    }
  }

  // 2) 신규 출시 학생 감지 및 끝에 추가
  const sortedIds = Object.keys(krMap)
    .map((k) => Number(k))
    .filter((n) => !Number.isNaN(n) && !IGNORED_SCHALE_IDS.has(n))
    .sort((a, b) => a - b);

  for (const numId of sortedIds) {
    if (existingBySchaleId.has(numId)) continue;

    const sid = String(numId);
    const kr = krMap[sid];
    const en = enMap[sid] || kr;
    if (!kr || !kr.Name) continue;

    let presetId = kr.PathName === 'hoshino_battle_tank' ? 'hoshino_battle' : String(kr.PathName || `student_${numId}`);
    if (usedIds.has(presetId)) {
      presetId = `${presetId}_${numId}`;
    }
    usedIds.add(presetId);

    const school = VALID_SCHOOLS.has(kr.School) ? kr.School : 'Other';
    const street = Number(kr.StreetBattleAdaptation ?? 2);
    const outdoor = Number(kr.OutdoorBattleAdaptation ?? 2);
    const indoor = Number(kr.IndoorBattleAdaptation ?? 2);
    const adaptType = kr.Weapon?.AdaptationType;
    const adaptBonus = Number(kr.Weapon?.AdaptationValue ?? 0);

    const baseTerrain = [toGrade(street), toGrade(outdoor), toGrade(indoor)];
    const ue3Terrain = [
      toGrade(street + (adaptType === 'Street' ? adaptBonus : 0)),
      toGrade(outdoor + (adaptType === 'Outdoor' ? adaptBonus : 0)),
      toGrade(indoor + (adaptType === 'Indoor' ? adaptBonus : 0)),
    ];

    const { remoteVoiceUrl, voiceText } = extractCharacterGetVoice(voiceMap[sid]);
    const localVoicePath = await downloadVoiceIfMissing(numId, remoteVoiceUrl);

    const newEntry = {
      id: presetId,
      schaleId: numId,
      name: kr.Name,
      enName: en?.Name || kr.Name,
      role: kr.SquadType === 'Support' ? 'Special' : 'Striker',
      attackType: mapBulletType(kr.BulletType),
      defenseType: mapArmorType(kr.ArmorType),
      school,
      baseTerrain,
      ue3Terrain,
      thumbnailUrl: `https://schaledb.com/images/student/icon/${numId}.webp`,
      ...(voiceText ? { voiceText } : {}),
      ...(remoteVoiceUrl ? { remoteVoiceUrl } : {}),
      ...(localVoicePath ? { voiceUrl: localVoicePath } : remoteVoiceUrl ? { voiceUrl: remoteVoiceUrl } : {}),
      collectionUrl: `https://schaledb.com/images/student/collection/${numId}.webp`,
      portraitUrl: `https://schaledb.com/images/student/portrait/${numId}.webp`,
      lobbyUrl: `https://schaledb.com/images/student/lobby/${numId}.webp`,
      weaponImgUrl: `https://schaledb.com/images/weapon/weapon_icon_${numId}.webp`,
      schoolIconUrl: resolveSchoolIcon(school),
    };

    existingDb.push(newEntry);
    addedCount++;
    console.log(`  [NEW] Added #${numId} ${newEntry.name} (${newEntry.enName}) [${newEntry.id}]`);
  }

  if (addedCount > 0 || updatedCount > 0) {
    fs.writeFileSync(DB_PATH, JSON.stringify(existingDb, null, 2) + '\n', 'utf8');
    console.log(`Sync complete! Added: ${addedCount}, Updated: ${updatedCount}, Total students: ${existingDb.length}`);
  } else {
    console.log(`Already up to date! Total students: ${existingDb.length}`);
  }
}

main().catch((err) => {
  console.error('Student DB sync failed:', err);
  process.exit(1);
});
