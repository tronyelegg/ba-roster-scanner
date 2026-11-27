import { AttackType, DefenseType, Role, School, StudentData, StudentTalent } from '@/types/student';

export const ROLE_KO: Record<Role, string> = {
  Striker: '스트라이커',
  Special: '스페셜',
};

export const ATTACK_KO: Record<AttackType, string> = {
  Explosive: '폭발',
  Piercing: '관통',
  Mystic: '신비',
  Sonic: '진동',
};

export const DEFENSE_KO: Record<DefenseType, string> = {
  Light: '경장갑',
  Heavy: '중장갑',
  Special: '특수장갑',
  Elastic: '탄력장갑',
  Composite: '복합장갑',
};

export const SCHOOL_KO: Record<School, string> = {
  Gehenna: '게헨나',
  Trinity: '트리니티',
  Millennium: '밀레니엄',
  Abydos: '아비도스',
  Hyakkiyako: '백귀야행',
  Shanhaijing: '산해경',
  RedWinter: '붉은겨울',
  Valkyrie: '발키리',
  Arius: '아리우스',
  SRT: 'SRT',
  Kronos: '크로노스',
  Highlander: '하이랜더',
  WildHunt: '와일드헌트',
  Odyssey: '오디세이',
  Tokiwadai: '토키와다이',
  Sakugawa: '사쿠가와',
  Other: '기타',
};

export const ATTACK_BADGE_STYLE: Record<AttackType, { bg: string; text: string; border: string; label: string }> = {
  Explosive: { bg: 'bg-rose-500/15', text: 'text-rose-400', border: 'border-rose-500/30', label: '폭발' },
  Piercing: { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30', label: '관통' },
  Mystic: { bg: 'bg-sky-500/15', text: 'text-sky-400', border: 'border-sky-500/30', label: '신비' },
  Sonic: { bg: 'bg-purple-500/15', text: 'text-purple-400', border: 'border-purple-500/30', label: '진동' },
};

export const DEFENSE_BADGE_STYLE: Record<DefenseType, { bg: string; text: string; border: string; label: string }> = {
  Light: { bg: 'bg-red-500/10', text: 'text-red-300', border: 'border-red-500/25', label: '경장갑' },
  Heavy: { bg: 'bg-yellow-500/10', text: 'text-yellow-300', border: 'border-yellow-500/25', label: '중장갑' },
  Special: { bg: 'bg-blue-500/10', text: 'text-blue-300', border: 'border-blue-500/25', label: '특수장갑' },
  Elastic: { bg: 'bg-fuchsia-500/10', text: 'text-fuchsia-300', border: 'border-fuchsia-500/25', label: '탄력장갑' },
  Composite: { bg: 'bg-teal-500/15', text: 'text-teal-300', border: 'border-teal-500/30', label: '복합장갑' },
};

export function formatSkillValue(val: number, isEx: boolean): string {
  if (isEx && val >= 5) return 'M';
  if (!isEx && val >= 10) return 'M';
  return String(val);
}

export function formatSkillSummary(s: StudentData['skills']): string {
  return `${formatSkillValue(s.ex, true)}${formatSkillValue(s.basic, false)}${formatSkillValue(s.enhanced, false)}${formatSkillValue(s.sub, false)}`;
}

export function formatGradeText(student: StudentData): string {
  if (student.weaponStar > 0) {
    return `전${student.weaponStar}`;
  }
  return `${student.star}성`;
}

export function formatEquipmentSummary(eq: [number, number, number], separator = ' · '): string {
  if (eq[0] === 0 && eq[1] === 0 && eq[2] === 0) return '미장착';
  return eq.map((t) => (t > 0 ? `T${t}` : '-')).join(separator);
}

export function getStudentTalent(student: StudentData): StudentTalent {
  return student.talent ?? { hp: 0, atk: 0, heal: 0 };
}

export function hasAnyTalent(student: StudentData): boolean {
  const t = getStudentTalent(student);
  return t.hp > 0 || t.atk > 0 || t.heal > 0;
}

export function formatTalentSummary(student: StudentData, separator = ' / '): string {
  const t = getStudentTalent(student);
  if (t.hp === 0 && t.atk === 0 && t.heal === 0) return '-';
  return `${t.hp}${separator}${t.atk}${separator}${t.heal}`;
}
