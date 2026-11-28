import { StudentPreset, STUDENT_PRESETS } from '@/data/students';
import { SCHOOL_KO } from '@/lib/labels';

const CHOSUNG_LIST = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

const CHOSUNG_SET = new Set(CHOSUNG_LIST);

/**
 * 문자열에서 한글 음절을 초성으로 변환하고 공백·특수문자를 제거합니다.
 * 예: "아리스(무장)" -> "ㅇㄹㅅㅁㅈ", "무리스" -> "ㅁㄹㅅ"
 */
export function extractChosung(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const chosungIndex = Math.floor((code - 0xac00) / 588);
      out += CHOSUNG_LIST[chosungIndex];
    } else if (CHOSUNG_SET.has(text[i])) {
      out += text[i];
    }
  }
  return out;
}

/**
 * 검색어가 한글 자음(초성)을 포함하고 있는지 판별합니다.
 */
export function hasChosungChar(query: string): boolean {
  for (let i = 0; i < query.length; i++) {
    if (CHOSUNG_SET.has(query[i])) return true;
  }
  return false;
}

function normalizeSearchToken(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s()（）[\]*＊·・\-_.'"]/g, '');
}

/**
 * 이격(코스튬) 괄호 태그별 한국 블루아카이브 커뮤니티 실전 접두사 사전
 * 예: (무장)은 일섭 원문 '臨戦(임전)' 표기에서 유래한 '임~'과 한섭 '무~'가 모두 쓰입니다.
 */
const COSTUME_PREFIX_MAP: Record<string, string[]> = {
  수영복: ['수', '물'],
  드레스: ['드'],
  새해: ['정', '뉴', '새', '설'],
  바니걸: ['바', '토'],
  온천: ['온'],
  체육복: ['체', '운'],
  무장: ['무', '임', '전', '임전', '무장'],
  캠핑: ['캠'],
  메이드: ['메'],
  아이돌: ['돌', '아'],
  응원단: ['응', '치어'],
  크리스마스: ['크', '성', '산타'],
  밴드: ['밴'],
  파자마: ['파', '잠'],
  교복: ['교'],
  사복: ['사'],
  치파오: ['치'],
  라이딩: ['라', '자전거'],
  어린이: ['유', '유녀', '로리', '어린', '키즈'],
  아르바이트: ['알', '알바'],
  매지컬: ['매', '마법'],
  레이싱: ['레'],
  가이드: ['가'],
};

/**
 * 커뮤니티 고유 밈·무기·이명 기반 수동 별명 사전 (학생 id -> 별명 배열)
 */
const SPECIAL_NICKNAMES: Record<string, string[]> = {
  // 아리스 계열 (요청 예시: 무리스, 임리스, 건리스 완벽 지원)
  aris: ['앨리스', '냉장고', '빛의검', '용사', '왕녀', 'alice', 'arisu'],
  aris_maid: ['메리스', '메앨', '메이드아리스', 'alice maid'],
  aris_battle: ['무리스', '임리스', '건리스', '전리스', '임전아리스', '무장아리스', '배틀아리스'],

  // 호시노 계열
  hoshino: ['아저씨', '으헤', '호시노아저씨'],
  hoshino_swimsuit: ['수시노', '수호시노', '물시노'],
  hoshino_battle: ['무시노', '임시노', '전시노', '방시노', '공시노', '임전호시노', '무장호시노', '배틀호시노'],

  // 시로코 / 쿠로코 계열
  shiroko: ['응애', '은행강도', '털자'],
  shiroko_swimsuit: ['수로코'],
  shiroko_cycling: ['라로코', '자전거시로코'],
  shiroko_terror: ['쿠로코', '테로코', '프센세', '흑로코', '시로코테러', 'kuroko'],

  // 히나 / 게헨나 주요 학생
  hina: ['선도부장', '히나짱'],
  hina_swimsuit: ['수히나'],
  hina_dress: ['드히나', '드레스히나'],
  ako: ['아코', '선도부행정관'],
  ako_dress: ['드아코'],
  iori: ['이오리'],
  iori_swimsuit: ['수오리', '수이오리'],
  aru: ['아루', '흥신소사장', '육아루'],
  aru_newyear: ['뉴아루', '정아루', '새아루'],
  aru_dress: ['드아루'],
  mutsuki: ['무츠키', '쿠후후'],
  mutsuki_newyear: ['뉴츠키', '정츠키', '새츠키'],
  mutsuki_dress: ['드츠키', '드무츠키'],
  kayoko: ['카요코'],
  kayoko_newyear: ['뉴요코', '정요코', '새요코', '뉴카요코', '정카요코'],
  kayoko_dress: ['드요코', '드카요코'],
  haruka_newyear: ['뉴루카', '정루카', '새루카'],
  haruka_dress: ['드루카', '드하루카'],
  fuuka_newyear: ['정후카', '뉴후카', '새후카'],
  haruna_newyear: ['정루나', '뉴루나', '폭루나'],
  haruna_track: ['체루나', '운루나'],
  junko_newyear: ['뉴준코', '정준코'],
  akari_newyear: ['뉴카리', '정카리'],
  izumi_newyear: ['뉴즈미', '정즈미'],
  izumi_swimsuit: ['수즈미', '수이즈미'],
  iroha: ['이로하', '토라마루', '탱크', '땡땡이'],
  iroha_swimsuit: ['수로하', '수이로하'],
  makoto: ['마코토', '만마전'],
  makoto_swimsuit: ['수코토', '수마코토'],
  ibuki: ['이부키'],
  ibuki_swimsuit: ['수부키', '수이부키'],
  satsuki_swimsuit: ['수츠키', '수사츠키'],
  chiaki_swimsuit: ['수아키', '수치아키'],
  kasumi_swimsuit: ['수스미', '수카스미'],
  sena_casual: ['사세나'],
  juri_parttime: ['알주리', '알바주리'],
  chinatsu_onsen: ['온나츠', '온치나츠'],
  megu: ['메구'],

  // 트리니티 주요 학생
  mika: ['미카', '공주', '고릴라', '미카매미'],
  mika_swimsuit: ['수미카'],
  nagisa: ['나기사', '롤케이크', '티파티'],
  nagisa_swimsuit: ['수기사', '수나기사'],
  seia: ['세이아'],
  seia_swimsuit: ['수이아', '수세이아'],
  hanako_swimsuit: ['수나코', '물나코'],
  ui: ['우이', '고서관'],
  ui_swimsuit: ['수우이'],
  hinata_swimsuit: ['수나타', '수히나타'],
  koharu: ['코하루', '사형', '야한건안돼'],
  koharu_swimsuit: ['수하루', '수코하루'],
  azusa: ['아즈사', '아즈냥'],
  azusa_swimsuit: ['수즈사'],
  azusa_racing: ['레즈사', '레이싱아즈사'],
  hifumi: ['히후미', '파우스트', '페로로'],
  hifumi_swimsuit: ['수후미', '수히후미', '크루세이더'],
  hifumi_racing: ['레후미', '레이싱히후미'],
  mari_track: ['체마리', '운마리'],
  mari_idol: ['돌마리', '아마리', '아이돌마리'],
  sakurako: ['사쿠라코', '각오', '워워'],
  sakurako_idol: ['돌쿠라코', '돌사쿠', '아쿠라코', '아이돌사쿠라코'],
  mine: ['미네', '구호기사단장', '미네단장'],
  mine_idol: ['돌미네', '아미네', '아이돌미네'],
  serina_christmas: ['크리나', '성리나'],
  hanae_christmas: ['크나에', '성나에'],
  hasumi_track: ['체스미', '운스미'],
  hasumi_swimsuit: ['수스미', '수하스미'],
  tsurugi: ['츠루기', '기행녀'],
  tsurugi_swimsuit: ['수루기', '수츠루기'],
  mashiro_swimsuit: ['수시로', '수마시로'],
  kazusa: ['카즈사', '카스팔루그'],
  kazusa_band: ['밴즈사', '밴카즈사'],
  yoshimi_band: ['밴시미', '밴요시미'],
  airi_band: ['밴이리', '밴아이리'],
  natsu: ['나츠', '로망'],
  natsu_band: ['밴나츠'],
  reisa: ['레이사', '슈퍼스타'],
  reisa_magical: ['매이사', '매레이사', '마법레이사'],
  suzumi_magical: ['매즈미', '매스즈미', '마법스즈미'],
  ichika: ['이치카', '슴치카'],
  ichika_swimsuit: ['수치카', '수이치카'],

  // 밀레니엄 주요 학생
  yuuka: ['유우카', '100kg', '백킬로', '정실'],
  yuuka_track: ['체유카', '운유카'],
  yuuka_pajama: ['파유카', '잠유카'],
  noa: ['노아', '서기'],
  noa_pajama: ['파노아', '잠노아'],
  koyuki: ['코유키', '니하하', '분홍악마'],
  koyuki_pajama: ['파유키', '파코유키', '잠유키'],
  rio: ['리오', '빅시스터', '밀레니엄회장'],
  rio_battle: ['무리오', '임리오', '전리오', '임전리오', '무장리오'],
  himari: ['히마리', '초천재', '병약미소녀', '할머니'],
  himari_battle: ['무마리', '임마리', '무히마리', '임히마리', '임전히마리', '무장히마리'],
  eimi_swimsuit: ['수이미', '수에이미'],
  eimi_battle: ['무이미', '임이미', '무에이미', '임에이미', '임전에이미'],
  kei: ['케이', '왕녀', '열쇠', '텐도케이', 'key'],
  toki: ['토키', '피스피스', '아비에슈흐'],
  toki_bunnygirl: ['바토키', '뿅뿅'],
  toki_battle: ['무토키', '임토키', '임전토키', '무장토키'],
  neru_bunnygirl: ['바네루'],
  neru_uniform: ['교네루', '교복네루'],
  karin_bunnygirl: ['바카린'],
  karin_uniform: ['교카린', '교복카린'],
  asuna_bunnygirl: ['바스나', '바아스나'],
  asuna_uniform: ['교스나', '교복아스나'],
  akane_bunnygirl: ['바카네', '바아카네'],
  akane_uniform: ['교카네', '교복아카네'],
  hare_camp: ['캠하레'],
  kotama_camp: ['캠타마', '캠코타마'],
  maki_camp: ['캠마키'],
  momoi_maid: ['메모이'],
  midori_maid: ['메도리'],
  yuzu: ['유즈', '유즈퀸', '캐비닛'],
  yuzu_maid: ['메유즈'],
  yuzu_battle: ['무유즈', '임유즈', '임전유즈', '무장유즈'],
  utaha_cheerleader: ['응타하', '치어우타하'],
  hibiki_cheerleader: ['응비키', '치어히비키'],
  kotori_cheerleader: ['응토리', '치어코토리'],
  sumire_parttime: ['알미레', '알스미레', '알바스미레'],

  // 백귀야행 / 산해경 / 붉은겨울 / 아리우스 / SRT / 발키리 / 콜라보 등
  wakamo: ['와카모', '여우', '재액의여우'],
  wakamo_swimsuit: ['수카모', '수와카모'],
  izuna: ['이즈나', '닌닌'],
  izuna_swimsuit: ['수즈나'],
  chise_swimsuit: ['수치세'],
  mimori_swimsuit: ['수모리', '수미모리'],
  shizuko_swimsuit: ['수즈코', '수시즈코'],
  tsubaki_guide: ['가바키', '가츠바키'],
  pina_guide: ['가피나'],
  kikyou: ['키쿄'],
  kikyou_swimsuit: ['수키쿄'],
  renge_swimsuit: ['수렌게'],
  yukari_swimsuit: ['수카리', '수유카리'],
  nagusa_swimsuit: ['수구사', '수나구사'],
  tsukuyo_dress: ['드쿠요', '드츠쿠요'],
  michiru_dress: ['드치루', '드미치루'],
  kisaki: ['키사키', '문주님', '현룡문'],
  kisaki_swimsuit: ['수사키', '수키사키'],
  shun: ['슌', '교관님'],
  shun_small: ['유녀슌', '로리슌', '어린슌', '키즈슌'],
  shun_swimsuit: ['수슌'],
  shunling_swimsuit: ['수에링', '수슈에링'],
  kokona: ['코코나', '코코나교관'],
  saya_casual: ['사사야'],
  cherino: ['체리노', '숙청', '수염'],
  cherino_onsen: ['온리노', '온체리노'],
  nodoka_onsen: ['온도카', '온노도카'],
  shigure_onsen: ['온구레', '온시구레'],
  tomoe_qipao: ['치모에', '치토모에'],
  marina_qipao: ['치리나', '치마리나'],
  saori: ['사오리', '아츠코공주지킴이'],
  saori_swimsuit: ['수오리', '수사오리'],
  saori_dress: ['드오리', '드사오리'],
  atsuko: ['아츠코', '공주님'],
  atsuko_swimsuit: ['수츠코', '수아츠코'],
  hiyori_swimsuit: ['수요리', '수히요리'],
  misaki_swimsuit: ['수사키', '수미사키'],
  miyako_swimsuit: ['수야코', '수미야코'],
  saki_swimsuit: ['수사키'],
  miyu: ['미유', '쓰레기통'],
  miyu_swimsuit: ['수미유'],
  moe_swimsuit: ['수모에'],
  kanna: ['칸나', '미친개', '국장'],
  kanna_swimsuit: ['수칸나'],
  fubuki_swimsuit: ['수부키', '수후부키'],
  kirino_swimsuit: ['수리노', '수키리노'],
  serika_newyear: ['뉴리카', '정리카'],
  serika_swimsuit: ['수리카', '수세리카'],
  nonomi_swimsuit: ['수노미'],
  ayane_swimsuit: ['수야네', '수아야네'],
  hatsune_miku: ['미쿠', '하츠네미쿠', 'miku'],
  misaka_mikoto: ['미코토', '초전자포', '레일건', '어마금', 'mikoto', 'railgun'],
  shokuhou_misaki: ['쇼쿠호', '멘탈아웃', '식봉이'],
  saten_ruiko: ['사텐', '사텐루이코'],
};

/**
 * 단일 학생 프리셋에 대한 모든 별명(자동 생성 이격 약칭 + 수동 별명) 목록을 생성합니다.
 */
export function generateNicknamesForPreset(preset: StudentPreset): string[] {
  const aliases = new Set<string>();

  // 1) 수동 지정 별명
  const manual = SPECIAL_NICKNAMES[preset.id];
  if (manual) {
    for (const m of manual) aliases.add(m);
  }

  // 2) 괄호 이격 패턴 기반 자동 약칭 생성 (예: "아리스(무장)" -> 무리스, 임리스, 무아리스, 임아리스...)
  const match = preset.name.match(/^(.+?)\(([^)]+)\)$/);
  if (match) {
    const base = match[1].trim();
    const tag = match[2].trim();
    const prefixes = COSTUME_PREFIX_MAP[tag] || [tag.slice(0, 1)];

    // 태그 앞뒤 조합 (예: 무장아리스, 아리스무장)
    aliases.add(`${tag}${base}`);
    aliases.add(`${base}${tag}`);

    for (const p of prefixes) {
      // 접두사 + 원이름 (예: 수히나, 드아코, 바카린, 수호시노)
      aliases.add(`${p}${base}`);
      // 3글자 이상 이름은 첫 글자를 생략한 축약형 추가 (예: 호시노 -> 수시노/임시노, 아리스 -> 무리스/임리스, 사쿠라코 -> 돌쿠라코)
      if (base.length >= 3) {
        aliases.add(`${p}${base.slice(1)}`);
      }
      // 4글자 이상 이름은 앞 2글자 축약형도 추가 (예: 사쿠라코 -> 돌사쿠)
      if (base.length >= 4) {
        aliases.add(`${p}${base.slice(0, 2)}`);
      }
    }
  }

  return Array.from(aliases);
}

interface SearchIndexEntry {
  presetId: string;
  normalizedTexts: string[];
  chosungTexts: string[];
  displayNicknames: string[];
}

function buildSearchIndexEntry(preset: StudentPreset): SearchIndexEntry {
  const schoolKo = SCHOOL_KO[preset.school] || '';
  const nicknames = generateNicknamesForPreset(preset);

  const rawCandidates = [
    preset.name,
    preset.enName,
    preset.id.replace(/_/g, ' '),
    preset.id,
    schoolKo,
    preset.school,
    ...nicknames,
  ];

  const normalizedSet = new Set<string>();
  const chosungSet = new Set<string>();

  for (const c of rawCandidates) {
    if (!c) continue;
    const norm = normalizeSearchToken(c);
    if (norm) normalizedSet.add(norm);
    const cho = extractChosung(c);
    if (cho) chosungSet.add(cho);
  }

  return {
    presetId: preset.id,
    normalizedTexts: Array.from(normalizedSet),
    chosungTexts: Array.from(chosungSet),
    displayNicknames: nicknames,
  };
}

const SEARCH_INDEX: Map<string, SearchIndexEntry> = (() => {
  const map = new Map<string, SearchIndexEntry>();
  for (const preset of STUDENT_PRESETS) {
    map.set(preset.id, buildSearchIndexEntry(preset));
  }
  return map;
})();

/**
 * 런타임에 동적 추가된 신규 학생도 초성·별명·영문 통합 검색 인덱스에 즉시 반영합니다.
 */
export function indexDynamicPresets(addedPresets: StudentPreset[]): void {
  for (const preset of addedPresets) {
    if (!SEARCH_INDEX.has(preset.id)) {
      SEARCH_INDEX.set(preset.id, buildSearchIndexEntry(preset));
    }
  }
}

export function getStudentNicknames(studentId: string): string[] {
  return SEARCH_INDEX.get(studentId)?.displayNicknames || [];
}

/**
 * 학생 통합 검색 매칭 (한글 이름, 한글 초성, 영문명, 학원명, 별명/별명 초성 모두 지원)
 */
export function matchesStudentQuery(
  student: {
    id: string;
    name: string;
    originalName?: string;
    school: string;
  },
  rawQuery: string
): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;

  // 공백으로 여러 키워드를 입력한 경우 AND 매칭 (예: "밀레니엄 무리스", "게헨나 폭발")
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const indexEntry = SEARCH_INDEX.get(student.id);

  return tokens.every((token) => {
    const normToken = normalizeSearchToken(token);
    if (!normToken) return true;

    const isChosungQuery = hasChosungChar(normToken);
    const tokenChosung = isChosungQuery ? extractChosung(normToken) : '';

    if (indexEntry) {
      if (indexEntry.normalizedTexts.some((t) => t.includes(normToken))) {
        return true;
      }
      if (isChosungQuery && tokenChosung && indexEntry.chosungTexts.some((c) => c.includes(tokenChosung))) {
        return true;
      }
    }

    // 인덱스에 없는 커스텀 학생 폴백 매칭
    const schoolKo = (SCHOOL_KO as Record<string, string>)[student.school] || '';
    const fallbackNorms = [
      normalizeSearchToken(student.name),
      normalizeSearchToken(student.originalName || ''),
      normalizeSearchToken(schoolKo),
      normalizeSearchToken(student.school),
    ];
    if (fallbackNorms.some((t) => t.includes(normToken))) return true;

    if (isChosungQuery && tokenChosung) {
      const fallbackChosungs = [extractChosung(student.name), extractChosung(schoolKo)];
      if (fallbackChosungs.some((c) => c.includes(tokenChosung))) return true;
    }

    return false;
  });
}
