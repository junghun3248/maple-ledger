import './enhance-tabs.css';

const tabs = [
  { path: '/enhance-log', name: '내 강화 기록' },
  { path: '/starforce', name: '스타포스 계산' },
  { path: '/potential', name: '잠재능력 계산' },
  { path: '/hexa', name: '헥사 계산' },
];
/** 강화 메뉴의 페이지끼리 오가는 탭 */
export function EnhanceTabs({ current }: { current: string }) {
  return (
    <nav className="enhance-tabs" aria-label="강화 메뉴">
      {tabs.map((tab) => (
        <a key={tab.path} href={tab.path} aria-current={tab.path === current ? 'page' : undefined}>
          {tab.name}
        </a>
      ))}
    </nav>
  );
}
