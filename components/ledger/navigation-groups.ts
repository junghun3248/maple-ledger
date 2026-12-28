import {
  Box,
  History,
  CalendarDays,
  Swords,
  ChartNoAxesCombined,
  Hexagon,
  Star,
  House,
  Timer,
  type LucideIcon,
} from 'lucide-react';
type Page = { path: string; name: string; hint: string; icon: LucideIcon };
type Group = { name: string; icon: LucideIcon; pages: Page[] };
export const enhancementPages: Page[] = [
  {
    path: '/enhance-log',
    name: '내 강화 기록',
    hint: '장비별 큐브·스타포스 내역',
    icon: History,
  },
  { path: '/starforce', name: '스타포스 계산', hint: '목표 별까지 드는 메소', icon: Star },
  { path: '/potential', name: '잠재능력 계산', hint: '원하는 옵션까지 드는 메소', icon: Box },
  { path: '/hexa', name: '헥사 계산', hint: '필요한 조각과 솔 에르다', icon: Hexagon },
];
/** 하는 일에 따라 묶은 메뉴. 페이지가 하나인 묶음은 바로 가는 링크가 된다. */
export const groups: Group[] = [
  {
    name: '홈',
    icon: House,
    pages: [{ path: '/', name: '홈', hint: '이번 주 수입과 최근 활동', icon: House }],
  },
  {
    name: '사냥',
    icon: CalendarDays,
    pages: [
      { path: '/hunting', name: '사냥 기록', hint: '메소·조각을 달력에 기록', icon: CalendarDays },
      { path: '/hunting/live', name: '재획 타이머', hint: '버프·룬 알림 (PC 전용)', icon: Timer },
    ],
  },
  {
    name: '보스 정산',
    icon: Swords,
    pages: [{ path: '/boss', name: '보스 정산', hint: '결정석과 물욕템 수익', icon: Swords }],
  },
  {
    name: '강화',
    icon: Star,
    pages: enhancementPages,
  },
  {
    name: '수입·목표',
    icon: ChartNoAxesCombined,
    pages: [
      { path: '/income', name: '수입·목표', hint: '수입 그래프와 목표', icon: ChartNoAxesCombined },
    ],
  },
];
