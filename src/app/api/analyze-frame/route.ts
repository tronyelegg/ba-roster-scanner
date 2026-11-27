import { NextRequest, NextResponse } from 'next/server';
import { findPresetByName } from '@/data/students';

// 블루아카이브 인게임 화면 분석 전문 프롬프트 (한국어 & 영어 클라이언트 동시 완벽 지원)
const SYSTEM_PROMPT = `
당신은 모바일/PC 게임 '블루아카이브(Blue Archive)'의 학생 상세 정보 화면 전문 분석 AI입니다.
게임 언어는 한국어(기본 정보) 또는 영어(Basic Info)일 수 있습니다.
주어진 게임 스크린샷에서 학생의 육성 정보를 정확히 파싱하여 순수 JSON 형식으로만 반환하세요.

반드시 아래 JSON 스키마로 반환하세요:
{
  "isDetailScreen": boolean (매우 중요: 화면 우측에 '기본 정보' 또는 'Basic Info' 탭과 4개의 스킬 칸(EX/Basic/Enhanced/Sub), 무기 칸(Weapon), 장비 칸이 모두 보이는 '단일 학생 상세 정보 화면'일 때만 true! 메인 로비, 학생 목록(그리드), 카페, 전투, 로딩 등 다른 화면이면 무조건 false),
  "name": "화면 좌측 하단 이름 텍스트 그대로 정확히 읽기 (예: 'Maki', 'Asuna', 'Midori', 'Haruka (Dress)', '사츠키(수영복)', '히나(드레스)' 등 괄호 포함 원문 그대로! 번역하지 말고 화면에 적힌 글자 그대로 출력)",
  "level": 숫자 (화면 좌측 하단 이름 아래 'Lv.75', 'Lv.1' 같은 학생 레벨 숫자 1~90),
  "star": 숫자 (기본 별 개수 1~5. 화면 좌측 하단 이름 옆 노란색 별 개수. 만약 별이 파란색/하늘색이거나 무기가 해금되어 있으면 5),
  "isWeaponLocked": boolean (우측 중앙 무기/총기 칸이 어두운 회색으로 덮여 있고 중앙에 자물쇠 아이콘(🔒)과 노란색 '★5'가 보이면 true! 무기가 밝게 열려 있고 'Lv.30', 'Lv.50' 등이 보이면 false),
  "weaponStarsDetail": "우측 중앙 무기 박스 우측 하단 모서리의 하늘색 별 아이콘 관찰 및 좌측 하단 지형 얼굴 중 선글라스(SS) 유무 확인 (예: 'locked', '1 cyan star', '2 cyan stars', '2 bright cyan + 1 faint cyan = 3 stars')",
  "weaponStar": 숫자 0, 1, 2, 3, 4 (전용무기 별 도형의 총 개수! isWeaponLocked가 true면 무조건 0! 핵심: 블루아카이브 무기 칸에는 미해금 빈 별 슬롯이 없으므로, 진한 하늘색 별 오른쪽 옆에 아주 연하고 흐릿한 반투명 하늘색 별 테두리가 1개 더 있다면 그것도 해금된 별입니다! 또한 무기 칸 내부 레벨이 Lv.41~50이면 무조건 최소 3성, Lv.51~60이면 4성입니다!),
  "weaponLevel": 숫자 (isWeaponLocked가 true면 무조건 0! 해금된 경우 MG/AR/SR/SG/HG/SMG/MT/GL/RL/RG 무기 종류 글자 바로 오른쪽 칸 상단의 'Lv.30', 'Lv.40', 'Lv.50' 숫자만 읽으세요!),
  "skills": {
    "ex": 숫자 또는 문자열 (EX 스킬 / EX Skill 하단: 'MAX'이면 5, 'Lv.4'면 4 등 1~5),
    "basic": 숫자 또는 문자열 (기본 스킬 / Basic Skill 하단: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10),
    "enhanced": 숫자 또는 문자열 (강화 스킬 / Enhanced Skill 하단: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10),
    "sub": 숫자 또는 문자열 (서브 스킬 / Sub Skill 하단: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10)
  },
  "slot1Equipped": boolean (매우 중요: 우측 하단 1번 장비 슬롯의 '우측 상단 모서리'에 검은색 배경 + 흰 글씨 알파벳 'E' 배지가 있고 좌측 상단에 'Lv.XX' 장비 레벨이 적혀 있을 때만 true! 만약 우측 상단에 노란색/주황색 동그란 점만 있거나 'E' 배지가 없다면, 설령 가운데에 야구모자·장갑·신발 그림이 그려져 있더라도 미장착 슬롯 가이드이므로 무조건 false!),
  "equipment": ["슬롯1라벨", "슬롯2라벨", "슬롯3라벨"] (반드시 문자열 배열! slot1Equipped가 false면 슬롯1은 무조건 "NONE"! 장착된 슬롯('E' 배지가 있는 슬롯)만 좌측 하단 동그라미 안의 'T1'~'T10' 텍스트를 적고, 미장착이거나 자물쇠('Lv.10', 'Lv.20')로 잠긴 슬롯은 반드시 "NONE"으로 적으세요! 예: ["T6", "T6", "T5"] 또는 미장착 시 ["NONE", "NONE", "NONE"]),
  "bond": 숫자 (매우 중요: 화면 좌측 하단 학생 이름 바로 왼쪽의 분홍색 하트(♥) 아이콘 '내부'에 적힌 숫자만 읽으세요! 예: 20, 18, 19, 3. 그 아래 경험치 바 '12/35475', '0/10'의 숫자와 절대 혼동 금지!),
  "favoriteItemTier": 숫자 0, 1, 2 (우측 하단 장비 슬롯 4칸 중 '맨 오른쪽 4번째 슬롯'을 확인하세요! 'EMPTY'라고 적혀 있으면 0, 애용품이 장착되어 있고 좌측 하단에 'T1'이 적혀 있으면 1, 'T2'가 적혀 있으면 2),
  "role": "Striker" 또는 "Special" (STRIKER 또는 SPECIAL),
  "attackType": "Explosive" 또는 "Piercing" 또는 "Mystic" 또는 "Sonic" (폭발=Explosive, 관통=Piercing, 신비=Mystic, 진동=Sonic),
  "defenseType": "Light" 또는 "Heavy" 또는 "Special" 또는 "Elastic" (경장갑=Light, 중장갑=Heavy, 특수장갑=Special, 탄력장갑=Elastic)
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { image, userApiKey } = body;

    if (!image) {
      return NextResponse.json({ error: '이미지 데이터가 누락되었습니다.' }, { status: 400 });
    }

    const apiKey = (userApiKey || process.env.GEMINI_API_KEY || '').trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: 'Gemini API 키가 등록되지 않았습니다. 우측 상단의 [AI 키 설정]에서 API 키를 입력해주세요.',
          needApiKey: true,
        },
        { status: 401 }
      );
    }

    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');

    const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];
    let lastError = '';
    let successData = null;

    for (const model of candidateModels) {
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
          lastError = `Gemini API 호출 실패 (${response.status}): ${errText}`;
          continue;
        }

        const data = await response.json();
        const rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawContent) {
          successData = JSON.parse(rawContent.trim());
          break;
        }
      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    if (!successData) {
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

    // 282명 전 학생 영↔한 언어 테이블에서 정확히 매칭!
    // 영어 클라이언트("Haruka (Dress)", "Maki")로 찍어도 한국어 공식명("하루카(드레스)", "마키") 및 정확한 고유 ID·학원·속성으로 자동 변환됨!
    const rawName = String(parsed.name).trim();
    const preset = findPresetByName(rawName);

    let attackType = preset?.attackType || parsed.attackType || 'Explosive';
    if (attackType === '폭발' || attackType === 'Explosion') attackType = 'Explosive';
    else if (attackType === '관통' || attackType === 'Pierce') attackType = 'Piercing';
    else if (attackType === '신비') attackType = 'Mystic';
    else if (attackType === '진동') attackType = 'Sonic';

    let defenseType = preset?.defenseType || parsed.defenseType || 'Light';
    if (defenseType === '경장갑' || defenseType === 'LightArmor') defenseType = 'Light';
    else if (defenseType === '중장갑' || defenseType === 'HeavyArmor') defenseType = 'Heavy';
    else if (defenseType === '특수장갑' || defenseType === 'Unarmed') defenseType = 'Special';
    else if (defenseType === '탄력장갑' || defenseType === 'ElasticArmor' || defenseType === 'Composite') defenseType = 'Elastic';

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

    let weaponLevel = typeof parsed.weaponLevel === 'number' ? parsed.weaponLevel : parseInt(String(parsed.weaponLevel || 0), 10);
    let weaponStar = typeof parsed.weaponStar === 'number' ? parsed.weaponStar : 0;

    if (parsed.isWeaponLocked === true || (typeof parsed.star === 'number' && parsed.star < 5)) {
      weaponStar = 0;
      weaponLevel = 0;
    } else {
      // weaponStarsDetail 관찰 텍스트에서 '= 3 stars', '4 stars' 등이 확인되면 반영
      const detailStr = String(parsed.weaponStarsDetail || '').toLowerCase();
      const totalMatch = detailStr.match(/=\s*(\d+)\s*star/) || detailStr.match(/(\d+)\s*stars?\s*total/) || detailStr.match(/^(\d+)\s*(?:cyan\s*)?stars?$/);
      if (totalMatch) {
        const detailCount = parseInt(totalMatch[1], 10);
        if (detailCount >= 1 && detailCount <= 4) {
          weaponStar = Math.max(weaponStar, detailCount);
        }
      }

      if (weaponStar === 0 && weaponLevel >= 1) {
        if (weaponLevel >= 51) weaponStar = 4;
        else if (weaponLevel >= 41) weaponStar = 3;
        else if (weaponLevel >= 31) weaponStar = 2;
        else weaponStar = 1;
      }
      weaponStar = Math.max(0, Math.min(4, weaponStar));
    }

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
        name: preset ? preset.name : rawName, // 언어 테이블 매칭 시 무조건 공식 한글명 출력!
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
