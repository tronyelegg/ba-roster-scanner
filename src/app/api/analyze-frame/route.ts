import { NextRequest, NextResponse } from 'next/server';
import { findPresetByName } from '@/data/students';
import { ensureLatestSchalePresets } from '@/lib/schaleDelta';

// 블루아카이브 인게임 화면 분석 전문 프롬프트 (한국어 & 영어 클라이언트 동시 완벽 지원 + 능력개방 지원)
const SYSTEM_PROMPT = `
당신은 모바일/PC 게임 '블루아카이브(Blue Archive)'의 학생 상세 정보 화면 전문 분석 AI입니다.
게임 언어는 한국어(기본 정보) 또는 영어(Basic Info)일 수 있습니다.
주어진 게임 스크린샷에서 학생의 육성 정보를 정확히 파싱하여 순수 JSON 형식으로만 반환하세요.

반드시 아래 JSON 스키마로 반환하세요:
{
  "isDetailScreen": boolean (매우 중요: 화면 우측에 '기본 정보' 또는 'Basic Info' 탭과 4개의 스킬 칸(EX/Basic/Enhanced/Sub), 무기 칸(Weapon), 장비 칸이 모두 보이는 '단일 학생 상세 정보 화면'일 때만 true! 메인 로비, 학생 목록(그리드), 카페, 전투, 로딩 등 다른 화면이면 무조건 false),
  "name": "화면 좌측 하단 이름 텍스트 그대로 정확히 읽기 (예: 'Maki', 'Asuna', 'Midori', 'Haruka (Dress)', 'Chiaki (Swimsuit)', '히나(드레스)', '마리(아이돌)', '아리스(무장)' 등 괄호 포함 원문 그대로 출력)",
  "level": 숫자 (화면 좌측 하단 이름 아래 'Lv.90', 'Lv.75', 'Lv.1' 같은 학생 레벨 숫자 1~90),
  "star": 숫자 (기본 별 개수 1~5. 화면 좌측 하단 이름 옆 노란색 별 개수. 만약 별이 파란색/하늘색이거나 무기가 해금되어 있으면 5),
  "weaponSlotBg": "dark_locked" 또는 "bright_unlocked" (우측 중앙 총기 칸의 배경 상태 판별! 칸 전체가 어두운 회색/검정색으로 덮여 있고 총기 한가운데에 흰색 자물쇠 아이콘(🔒)과 노란색 '★5'가 있으며 바로 오른쪽 [무기 성장 / Weapon] 버튼이 회색 비활성이면 "dark_locked"! 반대로 총기 칸 배경이 밝은 흰색이고 컬러 총기 그림과 좌측 하단 주황/노란색 작은 사각 아이콘이 보이며 바로 오른쪽 [무기 성장 / Weapon] 버튼이 위아래 [스킬 성장]·[장비 성장]과 똑같은 밝은 하늘색이면 레벨이 Lv.1로 흐릿하더라도 무조건 "bright_unlocked"! 주의: 왼쪽의 동그란 '심장개화 🔒'나 우측 상단 '능력 개방 🔒' 자물쇠와 절대 혼동하지 마세요!),
  "isWeaponLocked": boolean (weaponSlotBg가 "dark_locked"일 때만 true! "bright_unlocked"이면 전무 1성 1레벨(Lv.1)이라도 무조건 false!),
  "skill3Title": "4개의 스킬 칸 중 왼쪽에서 3번째 칸(1번째=EX, 2번째=기본, 3번째=강화, 4번째=서브)의 상단 제목 텍스트 그대로 읽기 (예: '강화 스킬', '강화 스킬+', 'Enhanced Skill', 'Enhanced Skill+'. 매우 중요: 애용품 T2 때문에 2번째 칸이 '기본 스킬+' / 'Basic Skill+'로 되어 있더라도 절대 속지 말고 오직 3번째 칸 제목만 정확히 적으세요!)",
  "hasEnhancedPlus": boolean (오직 3번째 칸 skill3Title 끝에 '+' 기호가 붙어 '강화 스킬+' 또는 'Enhanced Skill+'일 때만 true! 2번째 칸 '기본 스킬+'는 무관하며, 3번째 칸이 '+' 없는 '강화 스킬'이면 무조건 false),
  "weaponStarsDetail": "weaponSlotBg가 'dark_locked'이면 'locked'. 'bright_unlocked'이면 우측 중앙 무기 박스 우측 하단 모서리([무기 성장] 버튼 왼쪽 아래)의 하늘색 별 도형 총 개수를 세어 '1 star', '2 stars', '3 stars', '4 stars' 중 하나로 표기 (전무 1성 Lv.1~30은 작은 하늘색 별 1개가 밝은 배경 위에 있어 흐릿할 수 있으나 해금된 상태라면 최소 '1 star'입니다)",
  "weaponStar": 숫자 0, 1, 2, 3, 4 (전용무기 별 개수! isWeaponLocked가 true면 0, 해금 시 최소 1 ~ 최대 4),
  "weaponLevel": 숫자 (isWeaponLocked가 true면 무조건 0! 해금된 경우("bright_unlocked") 무기 종류(MG/AR/SR/SG/HG/SMG/MT/GL/RL/RG) 바로 오른쪽 밝은 총기 칸 좌측 상단의 'Lv.1' ~ 'Lv.60' 숫자를 읽으세요! 매우 중요: 전무 1성 1레벨('Lv.1')은 밝은 흰 배경 위에 흰 글씨로 적혀 있어 매우 흐릿하거나 잘 안 보일 수 있습니다. 무기가 해금("bright_unlocked")되어 있는데 숫자가 흐릿하거나 'Lv.1'이면 절대 0으로 쓰지 말고 반드시 1을 반환하세요! 아래쪽 장비 슬롯의 'Lv.45', 'Lv.20'과 절대 혼동 금지!),
  "skills": {
    "ex": 숫자 또는 문자열 (EX 스킬 / EX Skill 하단: 'MAX'이면 5, 'Lv.4'면 4 등 1~5),
    "basic": 숫자 또는 문자열 (기본 스킬 / Basic Skill 하단: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10),
    "enhanced": 숫자 또는 문자열 (강화 스킬 / Enhanced Skill 하단: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10),
    "sub": 숫자 또는 문자열 (서브 스킬 / Sub Skill 하단: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10)
  },
  "talent": {
    "hp": 숫자 0~25 (우측 상단 '능력치 / Stats' 박스의 '최대체력 / Max HP' 수치 바로 오른쪽 옆에 붙은 작은 네모 'Lv.1'~'Lv.25' 배지의 레벨 숫자! 배지가 없으면 반드시 0! 예: '최대체력 59326 [Lv.25]' -> 25, '최대체력 71424 [Lv.1]' -> 1, '최대체력 89118 [Lv.17]' -> 17, '최대체력 63462'처럼 네모 Lv 배지가 없으면 0! 우측 '능력 개방 / Talent Unlock' 버튼에 자물쇠가 걸려 있으면 무조건 0),
    "atk": 숫자 0~25 ('능력치 / Stats' 박스의 '공격력 / ATK' 수치 바로 오른쪽 옆에 붙은 작은 네모 'Lv.1'~'Lv.25' 배지의 레벨 숫자! 네모 Lv 배지가 없으면 반드시 0! 예: '공격력 7334 [Lv.17]' -> 17, '공격력 9414 [Lv.25]' -> 25, '공격력 5330'처럼 배지가 없으면 0),
    "heal": 숫자 0~25 ('능력치 / Stats' 박스의 '치유력 / Healing' 수치 바로 오른쪽 옆에 붙은 작은 네모 'Lv.1'~'Lv.25' 배지의 레벨 숫자! 네모 Lv 배지가 없으면 반드시 0! 예: '치유력 11640 [Lv.25]' -> 25, '치유력 5749'처럼 배지가 없으면 0)
  },
  "slot1Equipped": boolean (매우 중요: 우측 하단 1번 장비 슬롯의 '우측 상단 모서리'에 검은색 배경 + 흰 글씨 알파벳 'E' 배지가 있고 좌측 상단에 'Lv.XX' 장비 레벨이 적혀 있을 때만 true! 우측 상단에 노란색 점만 있거나 'E' 배지가 없으면 반투명 모자·장갑·신발 그림이 보이더라도 미장착이므로 무조건 false!),
  "equipment": ["슬롯1라벨", "슬롯2라벨", "슬롯3라벨"] (반드시 문자열 배열! slot1Equipped가 false면 슬롯1은 무조건 "NONE"! 장착된 슬롯('E' 배지가 있는 슬롯)만 좌측 하단 동그라미 안의 'T1'~'T10' 텍스트를 적고, 미장착이거나 자물쇠('Lv.10', 'Lv.20')로 잠긴 슬롯은 반드시 "NONE"으로 적으세요! 예: ["T10", "T10", "T10"] 또는 미장착 시 ["NONE", "NONE", "NONE"]),
  "bond": 숫자 (매우 중요: 화면 좌측 하단 학생 이름 바로 왼쪽의 분홍색 하트(♥) 아이콘 '내부'에 적힌 숫자만 읽으세요! 예: 58, 52, 1, 3. 그 아래 경험치 바 숫자와 절대 혼동 금지!),
  "favoriteItemTier": 숫자 0, 1, 2 (우측 하단 장비 슬롯 4칸 중 '맨 오른쪽 4번째 슬롯'을 확인하세요! 'EMPTY'라고 적혀 있으면 0, 애용품이 장착되어 있고 좌측 하단에 'T1'이 적혀 있으면 1, 'T2'가 적혀 있으면 2),
  "role": "Striker" 또는 "Special",
  "attackType": "Explosive" 또는 "Piercing" 또는 "Mystic" 또는 "Sonic",
  "defenseType": "Light" 또는 "Heavy" 또는 "Special" 또는 "Elastic" 또는 "Composite" (복합장갑=Composite)
}
`;

function parseSkillLevel(val: unknown, isEx: boolean): number {
  if (typeof val === 'number') return Math.max(1, Math.min(isEx ? 5 : 10, val));
  if (typeof val === 'string') {
    const s = val.trim().toUpperCase();
    if (s === 'MAX' || s === 'M') return isEx ? 5 : 10;
    const match = s.match(/\d+/);
    if (match) return Math.max(1, Math.min(isEx ? 5 : 10, parseInt(match[0], 10)));
  }
  return 1;
}

function parseEquipTier(val: unknown): number {
  if (typeof val === 'number') {
    return val >= 1 && val <= 10 ? val : 0;
  }
  if (typeof val === 'string') {
    const s = val.trim().toUpperCase();
    if (s === 'NONE' || s === 'EMPTY' || s === 'LOCKED' || s === '0' || s.startsWith('LV')) return 0;
    const match = s.match(/^T(\d+)$/) || s.match(/T(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      return num >= 1 && num <= 10 ? num : 0;
    }
  }
  return 0;
}

function parseItemTier(val: unknown): number {
  if (typeof val === 'number') return Math.max(0, Math.min(2, val));
  if (typeof val === 'string') {
    const s = val.trim().toUpperCase();
    if (s.includes('T2') || s === '2') return 2;
    if (s.includes('T1') || s === '1') return 1;
    return 0;
  }
  return 0;
}

function parseTalentLevel(val: unknown): number {
  if (typeof val === 'number') {
    // 만약 스탯 수치(예: 59326)를 잘못 넘긴 경우 방어
    if (val > 25 || val < 0) return 0;
    return Math.round(val);
  }
  if (typeof val === 'string') {
    const s = val.trim().toUpperCase();
    if (s === 'NONE' || s === '0' || s === '-') return 0;
    if (s === 'MAX') return 25;
    const match = s.match(/\d+/);
    if (match) {
      const num = parseInt(match[0], 10);
      return num >= 0 && num <= 25 ? num : 0;
    }
  }
  return 0;
}

// 공용 서버 키 사용 시 악용 방지용 IP별 메모리 속도 제한 (개인 키 입력 시 무제한)
interface IpUsageRecord {
  minuteCount: number;
  minuteResetAt: number;
  dailyCount: number;
  dailyResetAt: number;
}

const ipUsageMap = new Map<string, IpUsageRecord>();
let roundRobinCounter = 0;

function checkAndRecordIpUsage(ip: string): {
  allowed: boolean;
  reason?: 'minute' | 'daily';
  dailyLimit: number;
  record?: IpUsageRecord;
} {
  const now = Date.now();
  const minuteLimit = Number(process.env.MINUTE_SCAN_LIMIT_PER_IP || 45);
  const dailyLimit = Number(process.env.DAILY_SCAN_LIMIT_PER_IP || 450);

  if (ipUsageMap.size > 2000) {
    for (const [k, v] of ipUsageMap.entries()) {
      if (now > v.dailyResetAt) {
        ipUsageMap.delete(k);
      }
    }
  }

  let rec = ipUsageMap.get(ip);
  if (!rec) {
    rec = {
      minuteCount: 0,
      minuteResetAt: now + 60_000,
      dailyCount: 0,
      dailyResetAt: now + 86_400_000,
    };
    ipUsageMap.set(ip, rec);
  } else {
    if (now > rec.minuteResetAt) {
      rec.minuteCount = 0;
      rec.minuteResetAt = now + 60_000;
    }
    if (now > rec.dailyResetAt) {
      rec.dailyCount = 0;
      rec.dailyResetAt = now + 86_400_000;
    }
  }

  if (rec.dailyCount >= dailyLimit) {
    return { allowed: false, reason: 'daily', dailyLimit };
  }
  if (rec.minuteCount >= minuteLimit) {
    return { allowed: false, reason: 'minute', dailyLimit };
  }

  rec.minuteCount += 1;
  rec.dailyCount += 1;
  return { allowed: true, dailyLimit, record: rec };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { image, userApiKey } = body;

    if (!image) {
      return NextResponse.json({ error: '이미지 데이터가 누락되었습니다.' }, { status: 400 });
    }

    const personalKey = typeof userApiKey === 'string' ? userApiKey.trim() : '';
    const isUsingPersonalKey = personalKey.length > 0;

    // 쉼표(,) 또는 줄바꿈으로 여러 개의 공용 API 키를 등록하면 자동 라운드로빈 분산 및 페일오버 수행
    const rawServerKeys = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '';
    const serverKeyPool = rawServerKeys
      .split(/[,;\r\n]+/)
      .map((k) => k.trim())
      .filter(Boolean);

    const activeKeyPool = isUsingPersonalKey ? [personalKey] : serverKeyPool;

    if (activeKeyPool.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: '서버 공용 API 키가 아직 설정되지 않았습니다. 우측 상단의 [개인 키 설정]에서 무료 API 키를 입력해주세요.',
          needApiKey: true,
        },
        { status: 401 }
      );
    }

    // 공용 키 사용 시에만 IP당 속도/일일 한도 체크 (개인 키 보유자는 무제한)
    let trackedRecord: IpUsageRecord | undefined;
    if (!isUsingPersonalKey) {
      const forwarded = req.headers.get('x-forwarded-for');
      const clientIp =
        (forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip')?.trim()) || 'anonymous';
      const rateCheck = checkAndRecordIpUsage(clientIp);

      if (!rateCheck.allowed) {
        if (rateCheck.reason === 'daily') {
          return NextResponse.json(
            {
              success: false,
              quotaExceeded: true,
              needApiKey: true,
              error: `오늘의 무료 공용 스캔 한도(${rateCheck.dailyLimit}회)를 모두 사용하셨습니다. 우측 상단 [개인 키 설정]에 무료 키를 등록하시면 제한 없이 계속 스캔하실 수 있습니다.`,
            },
            { status: 429 }
          );
        }
        return NextResponse.json(
          {
            success: false,
            rateLimited: true,
            error: '스캔 요청이 너무 빠릅니다. 약 10초 후 다시 시도해주세요.',
          },
          { status: 429 }
        );
      }
      trackedRecord = rateCheck.record;
    }

    const startIdx = roundRobinCounter++ % activeKeyPool.length;
    const orderedKeys = activeKeyPool.map((_, idx) => activeKeyPool[(startIdx + idx) % activeKeyPool.length]);

    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');

    const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];
    const deadKeys = new Set<string>();
    let lastError = '';
    let sawQuotaExhausted = false;
    let sawInvalidKey = false;
    let successData = null;

    outerLoop: for (const model of candidateModels) {
      for (const apiKey of orderedKeys) {
        if (deadKeys.has(apiKey)) continue;

        try {
          const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-goog-api-key': apiKey,
              },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      { text: SYSTEM_PROMPT },
                      {
                        inline_data: {
                          mime_type: 'image/jpeg',
                          data: base64Data,
                        },
                      },
                    ],
                  },
                ],
                generationConfig: {
                  temperature: 0.1,
                  response_mime_type: 'application/json',
                },
              }),
            }
          );

          if (!response.ok) {
            const errText = await response.text();
            console.warn(`Model ${model} failed (${response.status}):`, errText);
            lastError = `Gemini API 호출 실패 (${response.status})`;

            if (
              response.status === 429 ||
              errText.includes('RESOURCE_EXHAUSTED') ||
              errText.toLowerCase().includes('quota')
            ) {
              sawQuotaExhausted = true;
              continue; // 다음 공용 키(또는 다음 후보 모델)로 즉시 우회
            }

            if (
              response.status === 401 ||
              (response.status === 400 && errText.includes('API_KEY_INVALID'))
            ) {
              sawInvalidKey = true;
              deadKeys.add(apiKey);
              continue;
            }

            // 404 등 해당 모델 미지원 시 안쪽 키 루프를 빠져나가 다음 모델 시도
            if (response.status === 404) {
              break;
            }
            continue;
          }

          const data = await response.json();
          const rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawContent) {
            successData = JSON.parse(rawContent.trim());
            break outerLoop;
          }
        } catch (err: unknown) {
          lastError = err instanceof Error ? err.message : String(err);
        }
      }
    }

    if (!successData) {
      if (trackedRecord && trackedRecord.dailyCount > 0) {
        trackedRecord.dailyCount -= 1;
      }

      if (isUsingPersonalKey && sawInvalidKey) {
        return NextResponse.json(
          {
            success: false,
            needApiKey: true,
            error:
              '입력하신 개인 API 키가 유효하지 않습니다. [개인 키 설정]에서 다시 확인하시거나 비워서 공용 AI 모드로 전환해주세요.',
          },
          { status: 401 }
        );
      }

      if (sawQuotaExhausted) {
        return NextResponse.json(
          {
            success: false,
            quotaExceeded: true,
            needApiKey: !isUsingPersonalKey,
            error: isUsingPersonalKey
              ? '개인 API 키의 무료 호출 한도(429)가 일시 초과되었습니다. 잠시 후 다시 시도해주세요.'
              : '현재 이용자가 많아 공용 무료 AI 한도가 일시 소진되었습니다. 우측 상단 [개인 키 설정]에 무료 키를 등록하시면 대기 없이 즉시 이용 가능합니다.',
          },
          { status: 429 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: lastError || 'Gemini AI로부터 분석 결과를 받지 못했습니다.',
        },
        { status: 500 }
      );
    }

    const parsed = successData;

    if (parsed.isDetailScreen === false || !parsed.name || String(parsed.name).trim() === '') {
      return NextResponse.json({
        success: false,
        ignored: true,
        error: '학생 상세 정보 화면이 아니어서 건너뛰었습니다.',
      });
    }

    const rawName = String(parsed.name).trim();
    let preset = findPresetByName(rawName);
    if (!preset) {
      // 정적 DB에 아직 없는 신규 출시 캐릭터일 경우 실시간 SchaleDB 델타 동기화 후 재조회
      await ensureLatestSchalePresets();
      preset = findPresetByName(rawName);
    }

    let attackType = preset?.attackType || parsed.attackType || 'Explosive';
    if (attackType === '폭발' || attackType === 'Explosion') attackType = 'Explosive';
    else if (attackType === '관통' || attackType === 'Pierce') attackType = 'Piercing';
    else if (attackType === '신비') attackType = 'Mystic';
    else if (attackType === '진동') attackType = 'Sonic';

    let defenseType = preset?.defenseType || parsed.defenseType || 'Light';
    if (defenseType === '경장갑' || defenseType === 'LightArmor') defenseType = 'Light';
    else if (defenseType === '중장갑' || defenseType === 'HeavyArmor') defenseType = 'Heavy';
    else if (defenseType === '특수장갑' || defenseType === 'Unarmed') defenseType = 'Special';
    else if (defenseType === '탄력장갑' || defenseType === 'ElasticArmor') defenseType = 'Elastic';
    else if (defenseType === '복합장갑' || defenseType === 'CompositeArmor') defenseType = 'Composite';

    const skills = {
      ex: parseSkillLevel(parsed.skills?.ex, true),
      basic: parseSkillLevel(parsed.skills?.basic, false),
      enhanced: parseSkillLevel(parsed.skills?.enhanced, false),
      sub: parseSkillLevel(parsed.skills?.sub, false),
    };

    const studentLevel = typeof parsed.level === 'number' ? parsed.level : parseInt(String(parsed.level || 1), 10);

    const rawEquip = Array.isArray(parsed.equipment) ? parsed.equipment : [0, 0, 0];
    const equipment: [number, number, number] = [
      parsed.slot1Equipped === false ? 0 : parseEquipTier(rawEquip[0]),
      studentLevel < 10 ? 0 : parseEquipTier(rawEquip[1]),
      studentLevel < 20 ? 0 : parseEquipTier(rawEquip[2]),
    ];

    let weaponLevel =
      typeof parsed.weaponLevel === 'number'
        ? parsed.weaponLevel
        : parseInt(String(parsed.weaponLevel || 0), 10);
    if (Number.isNaN(weaponLevel) || weaponLevel < 0) weaponLevel = 0;

    let weaponStar =
      typeof parsed.weaponStar === 'number'
        ? parsed.weaponStar
        : parseInt(String(parsed.weaponStar || 0), 10);
    if (Number.isNaN(weaponStar) || weaponStar < 0) weaponStar = 0;

    const rawStar =
      typeof parsed.star === 'number' ? parsed.star : parseInt(String(parsed.star || 3), 10);
    const parsedStar = Number.isNaN(rawStar) ? 3 : Math.max(1, Math.min(5, rawStar));

    const slotBg = String(parsed.weaponSlotBg || '').toLowerCase();
    const detailStr = String(parsed.weaponStarsDetail || '').toLowerCase();
    const totalMatch =
      detailStr.match(/=\s*(\d+)\s*star/) ||
      detailStr.match(/(\d+)\s*stars?/) ||
      detailStr.match(/^(\d+)$/);
    const detailCount = totalMatch ? parseInt(totalMatch[1], 10) : 0;

    const hasExplicitUnlock =
      slotBg === 'bright_unlocked' ||
      parsed.isWeaponLocked === false ||
      weaponLevel >= 1 ||
      weaponStar >= 1 ||
      (detailCount >= 1 && detailCount <= 4);

    const isLocked =
      (parsedStar <= 4 && slotBg !== 'bright_unlocked' && weaponLevel === 0 && weaponStar === 0) ||
      (slotBg === 'dark_locked' && weaponLevel === 0 && weaponStar === 0) ||
      (!hasExplicitUnlock && parsed.isWeaponLocked === true);

    if (isLocked) {
      weaponStar = 0;
      weaponLevel = 0;
    } else {
      // 무기가 밝게 해금된 상태인데 흰 배경 위 흰 글씨('Lv.1')가 흐릿해 0으로 읽힌 경우 최소 Lv.1로 보정
      if (weaponLevel < 1 || weaponLevel > 60) {
        weaponLevel = 1;
      }

      // 3번째 스킬 칸 제목('강화 스킬' vs '강화 스킬+')을 우선 검사하여 애용품 T2의 '기본 스킬+' 오인식 차단
      const skill3Title = String(parsed.skill3Title || '').trim();
      const hasEnhancedPlus =
        skill3Title.length > 0 ? skill3Title.includes('+') : parsed.hasEnhancedPlus === true;

      if (!hasEnhancedPlus && weaponLevel <= 30) {
        // 강화 스킬+ 가 아직 열리지 않았고 무기 레벨이 30 이하이면 블루아카이브 시스템상 무조건 전무 1성!
        weaponStar = 1;
      } else {
        if (detailCount >= 1 && detailCount <= 4) {
          weaponStar = Math.max(weaponStar, detailCount);
        }

        // 블루아카이브 전용무기 레벨 상한 법칙 교차 보정:
        // - Lv.51~60: 무조건 전무 4성
        // - Lv.41~50: 최소 전무 3성 (별이 4개로 관찰된 경우는 4성 유지!)
        // - Lv.31~40 또는 강화 스킬+ 보유: 최소 전무 2성
        if (weaponLevel >= 51) {
          weaponStar = 4;
        } else if (weaponLevel >= 41) {
          weaponStar = Math.max(weaponStar, 3);
        } else if (weaponLevel >= 31 || hasEnhancedPlus) {
          weaponStar = Math.max(weaponStar, 2);
        } else {
          weaponStar = Math.max(weaponStar, 1);
        }
        weaponStar = Math.max(1, Math.min(4, weaponStar));
      }
    }

    const talent = {
      hp: parseTalentLevel(parsed.talent?.hp),
      atk: parseTalentLevel(parsed.talent?.atk),
      heal: parseTalentLevel(parsed.talent?.heal),
    };

    const bondVal = typeof parsed.bond === 'number' ? parsed.bond : parseInt(String(parsed.bond || 1), 10);
    const bond = Number.isNaN(bondVal) ? 1 : bondVal;

    const customFallbackId = rawName
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[()]/g, '');

    return NextResponse.json({
      success: true,
      detectedStudent: {
        id: preset ? preset.id : customFallbackId,
        name: preset ? preset.name : rawName,
        originalName: preset ? preset.enName : rawName,
        role: preset ? preset.role : (String(parsed.role).toLowerCase() === 'special' ? 'Special' : 'Striker'),
        attackType,
        defenseType,
        school: preset ? preset.school : 'Other',
        level: studentLevel,
        star: weaponStar > 0 ? 5 : (typeof parsed.star === 'number' ? parsed.star : 3),
        weaponStar,
        weaponLevel,
        skills,
        equipment,
        bond,
        favoriteItemTier: parseItemTier(parsed.favoriteItemTier),
        talent,
        thumbnailUrl: preset?.thumbnailUrl || 'https://schaledb.com/images/student/icon/10058.webp',
        updatedAt: new Date().toISOString(),
      },
      mode: 'gemini-vision',
    });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.';
    return NextResponse.json({ success: false, error: errorMessage }, { status: 500 });
  }
}
