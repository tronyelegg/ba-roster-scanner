export type AttackType = 'Explosive' | 'Piercing' | 'Mystic' | 'Sonic';
export type DefenseType = 'Light' | 'Heavy' | 'Special' | 'Elastic' | 'Composite';
export type Role = 'Striker' | 'Special';
export type Position = 'Front' | 'Middle' | 'Back';
export type School = 
  | 'Gehenna' 
  | 'Trinity' 
  | 'Millennium' 
  | 'Abydos' 
  | 'Hyakkiyako' 
  | 'Shanhaijing' 
  | 'RedWinter' 
  | 'Valkyrie' 
  | 'Arius' 
  | 'SRT' 
  | 'Kronos'
  | 'Highlander'
  | 'WildHunt'
  | 'Odyssey'
  | 'Tokiwadai'
  | 'Sakugawa'
  | 'Other';

export interface StudentSkills {
  ex: number;       // 1 ~ 5
  basic: number;    // 1 ~ 10
  enhanced: number; // 1 ~ 10
  sub: number;      // 1 ~ 10
}

export interface StudentTalent {
  hp: number;   // 최대체력 능력개방 (0 ~ 25)
  atk: number;  // 공격력 능력개방 (0 ~ 25)
  heal: number; // 치유력 능력개방 (0 ~ 25)
}

export interface StudentEquipment {
  slot1: number; // T1 ~ T9 (모자, 장갑, 신발)
  slot2: number; // T1 ~ T9 (헤어핀, 배지, 부적)
  slot3: number; // T1 ~ T9 (시계, 부적, 목걸이 등)
}

export interface StudentData {
  id: string;              // 고유 ID (예: mika, hina_dress)
  name: string;            // 한국어 이름
  originalName?: string;   // 일어/영어
  role: Role;
  attackType: AttackType;
  defenseType: DefenseType;
  school: School;
  
  // 육성 데이터
  level: number;           // 1 ~ 90
  star: number;            // 1 ~ 5
  weaponStar: number;      // 0 (없음), 1 (전1), 2 (전2), 3 (전3)
  weaponLevel: number;     // 1 ~ 50
  skills: StudentSkills;
  equipment: [number, number, number]; // [T10, T10, T10]
  bond: number;            // 인연 랭크 1 ~ 100
  favoriteItemTier: number;// 애용품 티어 (0, 1, 2)
  talent?: StudentTalent;  // 능력개방 (최대체력/공격력/치유력 각 0~25)
  
  // 메타 정보
  thumbnailUrl?: string;
  notes?: string;
  updatedAt: string;       // ISO String
}

export type ScanStatus = 
  | 'idle'           // 캡처 미시작
  | 'streaming'      // 화면 수신 중, 대기
  | 'moving'         // 사용자가 화면을 넘기거나 스크롤 중
  | 'stabilizing'    // 화면이 멈춤, 안정화 카운트다운
  | 'capturing'      // 캡처 트리거
  | 'analyzing'      // 서버/OCR 분석 중
  | 'success'        // 인식 성공
  | 'error';         // 오류 발생

export interface ScanResult {
  detectedStudent: Partial<StudentData>;
  rawImage?: string; // Base64
  confidence?: number;
  timestamp: string;
}
