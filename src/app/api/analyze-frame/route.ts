import { NextRequest, NextResponse } from 'next/server';
import { findPresetByName } from '@/data/students';

// 블루아카이브 인게임 화면 분석 전문 프롬프트
const SYSTEM_PROMPT = `
당신은 모바일 게임 '블루아카이브(Blue Archive)'의 학생 상세 정보 화면 전문 분석 AI입니다.
주어진 게임 스크린샷에서 학생의 상세 육성 정보를 찾아 정확히 파싱하여 JSON 형식으로만 반환하세요.
다른 설명이나 마크다운 코드블록(\`\`\`json) 없이 순수 JSON 문자열만 출력하세요.

반환해야 할 JSON 형식:
{
  "isDetailScreen": boolean (매우 중요: 화면 우측에 '기본 정보' 탭과 4개의 스킬(EX/기본/강화/서브), 무기 칸, 장비 3칸이 모두 보이는 '단일 학생 상세 정보 화면'일 때만 true. 메인 로비, 학생 목록(여러 학생 카드가 나열된 화면), 카페, 전투, 가챠, 로딩 등 다른 화면이면 무조건 false),
  "name": "화면 좌측 하단 이름 (예: 사츠키(수영복), 미카, 호시노(수영복) 등 텍스트 그대로)",
  "level": 숫자 (화면 좌측 하단의 'Lv.80' 같은 학생 레벨 숫자 1~90),
  "star": 숫자 (기본 별 개수 1~5. 화면 좌측 하단 이름 옆 노란색 별 개수. 만약 별이 파란색/하늘색이면 5),
  "isWeaponLocked": boolean (우측 중앙 무기/총기 칸이 어둡게 비활성화되어 있고 중앙에 자물쇠 아이콘과 노란색 '★5'가 보이면 true! 무기가 잠금 해제되어 'Lv.30' 등 레벨과 총기가 밝게 보이면 false),
  "weaponStar": 숫자 0, 1, 2, 3, 4 (전용무기 별 개수. 만약 isWeaponLocked가 true면 무조건 0! 해금된 경우 우측 중앙 총기 칸 우측 하단의 하늘색 별 모양 개수를 세세요. 중요: 진한 하늘색이든 연하고 흐릿한 하늘색 별이든 별 모양이 총 4개면 4, 3개면 3, 2개면 2, 1개면 1입니다),
  "weaponLevel": 숫자 (isWeaponLocked가 true면 무조건 0! 해금된 경우 오직 '무기(총기) 박스' 내부 좌측 상단에 적힌 'Lv.XX' 숫자만 읽으세요! 그 아래쪽 장비 슬롯(모자/시계 등) 위에 적힌 'Lv.50', 'Lv.45' 같은 장비 레벨과 절대 혼동하지 마세요!),
  "skills": {
    "ex": 숫자 또는 문자열 (EX 스킬 레벨: 'MAX'이면 5, 숫자면 1~5),
    "basic": 숫자 또는 문자열 (기본 스킬: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10),
    "enhanced": 숫자 또는 문자열 (강화 스킬: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10),
    "sub": 숫자 또는 문자열 (서브 스킬: 'MAX'이면 10, 'Lv.8'이면 8 등 1~10)
  },
  "equipment": [슬롯1, 슬롯2, 슬롯3] (우측 하단 장비 슬롯 4칸 중 왼쪽 1, 2, 3번째 칸의 티어 숫자 예: [6, 6, 5]. 'T6'이면 6, EMPTY는 0),
  "bond": 숫자 (매우 중요: 화면 좌측 하단 학생 이름 바로 왼쪽의 분홍색 하트(♥) 아이콘 '내부'에 적힌 숫자만 읽으세요! 예: 리오 왼쪽 하트 '3', 히비키 왼쪽 하트 '23'. 그 아래 경험치 바의 '20/39385' 같은 숫자와 절대 혼동하지 마세요!),
  "favoriteItemTier": 숫자 0, 1, 2 중 하나 (매우 중요: 우측 하단 장비 슬롯 4칸 중 '맨 오른쪽 4번째 슬롯'을 확인하세요! 4번째 칸에 'EMPTY'라고 적혀 있으면 0, 애용품 아이템이 장착되어 있고 좌측 하단에 'T1'이 적혀 있으면 1, 'T2'가 적혀 있으면 2입니다! 중앙의 '심장개화' 자물쇠와는 무관합니다!),
  "role": "Striker" 또는 "Special",
  "attackType": "폭발" 또는 "관통" 또는 "신비" 또는 "진동",
  "defenseType": "경장갑" 또는 "중장갑" 또는 "특수장갑" 또는 "탄력장갑"
}
`;

function parseSkillLevel(val: unknown, isEx: boolean): number {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const s = val.trim().toUpperCase();
    if (s === 'MAX' || s === 'M') return isEx ? 5 : 10;
    const match = s.match(/\d+/);
    if (match) return parseInt(match[0], 10);
  }
  return isEx ? 5 : 10;
}

function parseEquipTier(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const match = val.match(/\d+/);
    if (match) return parseInt(match[0], 10);
  }
  return 0;
}

function parseItemTier(val: unknown): number {
  if (typeof val === 'number') return Math.max(0, Math.min(2, val));
  if (typeof val === 'string') {
    const s = val.trim().toUpperCase();
    if (s.includes('T2') || s.includes('2')) return 2;
    if (s.includes('T1') || s.includes('1')) return 1;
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

    // Base64 데이터 추출
    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');

    // 지원되는 최신 Gemini 모델 우선순위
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

    // 단일 학생 상세 정보 화면이 아닌 경우 (메인 로비, 학생 목록 그리드 등) 저장 차단
    if (parsed.isDetailScreen === false || !parsed.name || String(parsed.name).trim() === '') {
      return NextResponse.json({
        success: false,
        ignored: true,
        error: '학생 상세 정보 화면이 아니어서 건너뛰었습니다.',
      });
    }

    const preset = findPresetByName(parsed.name || '');

    // 속성 한글/영문 정규화
    let attackType = parsed.attackType || preset?.attackType || 'Explosive';
    if (attackType === '폭발') attackType = 'Explosive';
    else if (attackType === '관통') attackType = 'Piercing';
    else if (attackType === '신비') attackType = 'Mystic';
    else if (attackType === '진동') attackType = 'Sonic';

    let defenseType = parsed.defenseType || preset?.defenseType || 'Light';
    if (defenseType === '경장갑') defenseType = 'Light';
    else if (defenseType === '중장갑') defenseType = 'Heavy';
    else if (defenseType === '특수장갑') defenseType = 'Special';
    else if (defenseType === '탄력장갑') defenseType = 'Elastic';

    // 스킬 레벨 정규화
    const skills = {
      ex: parseSkillLevel(parsed.skills?.ex, true),
      basic: parseSkillLevel(parsed.skills?.basic, false),
      enhanced: parseSkillLevel(parsed.skills?.enhanced, false),
      sub: parseSkillLevel(parsed.skills?.sub, false),
    };

    // 장비 티어 정규화
    const rawEquip = Array.isArray(parsed.equipment) ? parsed.equipment : [0, 0, 0];
    const equipment: [number, number, number] = [
      parseEquipTier(rawEquip[0]),
      parseEquipTier(rawEquip[1]),
      parseEquipTier(rawEquip[2]),
    ];

    // 전용무기 성급 및 레벨 정규화 & 게임 규칙 기반 교차 보정
    let weaponLevel = typeof parsed.weaponLevel === 'number' ? parsed.weaponLevel : parseInt(String(parsed.weaponLevel || 0), 10);
    let weaponStar = typeof parsed.weaponStar === 'number' ? parsed.weaponStar : 0;

    // 전용무기가 잠겨있는 경우 (자물쇠 아이콘 + ★5) 무조건 0으로 강제
    if (parsed.isWeaponLocked === true || (typeof parsed.star === 'number' && parsed.star < 5)) {
      weaponStar = 0;
      weaponLevel = 0;
    } else {
      // 무기가 해금되어 있는데 별이 0으로 읽힌 경우에만 레벨 기반으로 최소 성급 보정
      if (weaponStar === 0 && weaponLevel >= 1) {
        if (weaponLevel >= 51) weaponStar = 4;
        else if (weaponLevel >= 41) weaponStar = 3;
        else if (weaponLevel >= 31) weaponStar = 2;
        else weaponStar = 1;
      }
      weaponStar = Math.max(0, Math.min(4, weaponStar));
    }

    // 호감도(인연 랭크) 정규화
    const bondVal = typeof parsed.bond === 'number' ? parsed.bond : parseInt(String(parsed.bond || 1), 10);
    const bond = Number.isNaN(bondVal) ? 1 : bondVal;

    return NextResponse.json({
      success: true,
      detectedStudent: {
        id: preset ? preset.id : (parsed.name || 'custom').toLowerCase().replace(/\s+/g, '_'),
        name: parsed.name || preset?.name || '학생',
        role: parsed.role === 'Special' ? 'Special' : 'Striker',
        attackType,
        defenseType,
        school: preset?.school || 'Gehenna',
        level: typeof parsed.level === 'number' ? parsed.level : parseInt(String(parsed.level || 80), 10),
        star: typeof parsed.star === 'number' ? parsed.star : (weaponStar > 0 ? 5 : 4),
        weaponStar,
        weaponLevel,
        skills,
        equipment,
        bond,
        favoriteItemTier: parseItemTier(parsed.favoriteItemTier),
        thumbnailUrl: preset?.thumbnailUrl || 'https://schale.gg/images/student/icon/10099.webp',
        updatedAt: new Date().toISOString(),
      },
      mode: 'gemini-vision',
    });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.';
    return NextResponse.json({ success: false, error: errorMessage }, { status: 500 });
  }
}
