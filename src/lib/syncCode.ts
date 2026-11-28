import { StudentData } from '@/types/student';
import { STUDENT_PRESETS, repairStudentList } from '@/data/students';

const SYNC_PREFIX = 'SCHALE1:';

const PRESET_INDEX_BY_ID = new Map<string, number>(
  STUDENT_PRESETS.map((p, idx) => [p.id, idx])
);

function getPresetIndexById(id: string): number | undefined {
  const cached = PRESET_INDEX_BY_ID.get(id);
  if (cached !== undefined) return cached;
  const dynamicIdx = STUDENT_PRESETS.findIndex((p) => p.id === id);
  if (dynamicIdx >= 0) {
    PRESET_INDEX_BY_ID.set(id, dynamicIdx);
    return dynamicIdx;
  }
  return undefined;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function compressBytes(data: Uint8Array): Promise<{ compressed: boolean; payload: Uint8Array }> {
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      writer.write(new Uint8Array(data));
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return { compressed: true, payload: new Uint8Array(buf) };
    } catch {
      // 폴백: 비압축 바이너리
    }
  }
  return { compressed: false, payload: data };
}

async function decompressBytes(data: Uint8Array, compressed: boolean): Promise<Uint8Array> {
  if (!compressed) return data;
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('이 브라우저는 압축 해제를 지원하지 않습니다.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(new Uint8Array(data));
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * 학생 명부를 서버 통신/로그인 없이 100% 로컬에서 학생당 12바이트 바이너리로 패킹 후
 * Deflate 압축 + Base64URL 문자열로 인코딩합니다.
 */
export async function encodeRosterSyncCode(students: StudentData[]): Promise<string> {
  const validRows: Uint8Array[] = [];

  for (const s of students) {
    const idx = getPresetIndexById(s.id);
    if (idx === undefined) continue;

    const row = new Uint8Array(12);
    row[0] = (idx >> 8) & 0xff;
    row[1] = idx & 0xff;
    row[2] = Math.max(1, Math.min(90, s.level || 1));
    row[3] = ((s.star || 3) & 0x0f) | (((s.weaponStar || 0) & 0x0f) << 4);
    row[4] = Math.max(0, Math.min(60, s.weaponLevel || 0));
    row[5] = ((s.skills?.ex || 1) & 0x0f) | (((s.skills?.basic || 1) & 0x0f) << 4);
    row[6] = ((s.skills?.enhanced || 1) & 0x0f) | (((s.skills?.sub || 1) & 0x0f) << 4);
    row[7] = ((s.equipment?.[0] ?? 0) & 0x0f) | (((s.equipment?.[1] ?? 0) & 0x0f) << 4);
    row[8] = ((s.equipment?.[2] ?? 0) & 0x0f) | (((s.favoriteItemTier || 0) & 0x0f) << 4);
    row[9] = Math.max(1, Math.min(100, s.bond || 1));
    row[10] = Math.max(0, Math.min(25, s.talent?.hp || 0));
    // row[11]: 상위 5비트에 공격개방(0~25)은 6비트가 필요하므로 2바이트로 넉넉히 배정 (총 13바이트)
    validRows.push(row);
  }

  // 정확도를 위해 학생당 13바이트 고정 레코드 사용
  const packed = new Uint8Array(validRows.length * 13);
  let offset = 0;
  for (const s of students) {
    const idx = getPresetIndexById(s.id);
    if (idx === undefined) continue;

    packed[offset + 0] = (idx >> 8) & 0xff;
    packed[offset + 1] = idx & 0xff;
    packed[offset + 2] = Math.max(1, Math.min(90, s.level || 1));
    packed[offset + 3] = ((s.star || 3) & 0x0f) | (((s.weaponStar || 0) & 0x0f) << 4);
    packed[offset + 4] = Math.max(0, Math.min(60, s.weaponLevel || 0));
    packed[offset + 5] = ((s.skills?.ex || 1) & 0x0f) | (((s.skills?.basic || 1) & 0x0f) << 4);
    packed[offset + 6] = ((s.skills?.enhanced || 1) & 0x0f) | (((s.skills?.sub || 1) & 0x0f) << 4);
    packed[offset + 7] = ((s.equipment?.[0] ?? 0) & 0x0f) | (((s.equipment?.[1] ?? 0) & 0x0f) << 4);
    packed[offset + 8] = ((s.equipment?.[2] ?? 0) & 0x0f) | (((s.favoriteItemTier || 0) & 0x0f) << 4);
    packed[offset + 9] = Math.max(1, Math.min(100, s.bond || 1));
    packed[offset + 10] = Math.max(0, Math.min(25, s.talent?.hp || 0));
    packed[offset + 11] = Math.max(0, Math.min(25, s.talent?.atk || 0));
    packed[offset + 12] = Math.max(0, Math.min(25, s.talent?.heal || 0));
    offset += 13;
  }

  const { compressed, payload } = await compressBytes(packed);
  const flag = compressed ? 'Z' : 'R';
  return `${SYNC_PREFIX}${flag}.${bytesToBase64Url(payload)}`;
}

/**
 * 동기화 코드 또는 공유 링크(#sync=...)에서 학생 명부를 복원합니다.
 */
export async function decodeRosterSyncCode(rawInput: string): Promise<StudentData[]> {
  let clean = rawInput.trim();
  const hashIdx = clean.indexOf('#sync=');
  if (hashIdx >= 0) {
    clean = decodeURIComponent(clean.slice(hashIdx + 6));
  }

  if (!clean.startsWith(SYNC_PREFIX)) {
    throw new Error('유효한 샬레 동기화 코드가 아닙니다.');
  }

  const body = clean.slice(SYNC_PREFIX.length);
  const flag = body[0];
  if ((flag !== 'Z' && flag !== 'R') || body[1] !== '.') {
    throw new Error('동기화 코드 형식이 손상되었습니다.');
  }

  const rawBytes = base64UrlToBytes(body.slice(2));
  const unpacked = await decompressBytes(rawBytes, flag === 'Z');

  if (unpacked.length % 13 !== 0) {
    throw new Error('동기화 데이터 길이가 올바르지 않습니다.');
  }

  const nowIso = new Date().toISOString();
  const restored: StudentData[] = [];

  for (let offset = 0; offset < unpacked.length; offset += 13) {
    const idx = (unpacked[offset] << 8) | unpacked[offset + 1];
    const preset = STUDENT_PRESETS[idx];
    if (!preset) continue;

    const level = unpacked[offset + 2];
    const star = unpacked[offset + 3] & 0x0f;
    const weaponStar = (unpacked[offset + 3] >> 4) & 0x0f;
    const weaponLevel = unpacked[offset + 4];
    const ex = unpacked[offset + 5] & 0x0f;
    const basic = (unpacked[offset + 5] >> 4) & 0x0f;
    const enhanced = unpacked[offset + 6] & 0x0f;
    const sub = (unpacked[offset + 6] >> 4) & 0x0f;
    const eq1 = unpacked[offset + 7] & 0x0f;
    const eq2 = (unpacked[offset + 7] >> 4) & 0x0f;
    const eq3 = unpacked[offset + 8] & 0x0f;
    const favoriteItemTier = (unpacked[offset + 8] >> 4) & 0x0f;
    const bond = unpacked[offset + 9];
    const hp = unpacked[offset + 10];
    const atk = unpacked[offset + 11];
    const heal = unpacked[offset + 12];

    restored.push({
      id: preset.id,
      name: preset.name,
      originalName: preset.enName,
      role: preset.role,
      attackType: preset.attackType,
      defenseType: preset.defenseType,
      school: preset.school,
      level,
      star,
      weaponStar,
      weaponLevel,
      skills: { ex, basic, enhanced, sub },
      equipment: [eq1, eq2, eq3],
      bond,
      favoriteItemTier,
      talent: { hp, atk, heal },
      thumbnailUrl: preset.thumbnailUrl,
      updatedAt: nowIso,
    });
  }

  return repairStudentList(restored);
}

/**
 * 브라우저 URL Fragment(#sync=...) 기반 무서버 공유 링크 생성.
 * HTTP 표준(RFC 3986)에 의해 '#' 뒤의 데이터는 서버로 절대 전송되지 않으며 브라우저 내부에서만 해석됩니다.
 */
export async function buildZeroServerSyncUrl(students: StudentData[]): Promise<{ code: string; url: string }> {
  const code = await encodeRosterSyncCode(students);
  const origin = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : 'https://ba-roster-scanner.vercel.app/';
  const cleanBase = origin.endsWith('/') ? origin : `${origin}/`;
  return {
    code,
    url: `${cleanBase}#sync=${encodeURIComponent(code)}`,
  };
}
