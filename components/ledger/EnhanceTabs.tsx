import './enhance-tabs.css';

const tabs = [
  { path: '/starforce', name: '스타포스' },
  { path: '/potential', name: '잠재능력' },
  { path: '/enhance-log', name: '내 강화 결과' },
];
/** 강화 계산 페이지끼리 오가는 탭 */
export function EnhanceTabs({ current }: { current: string }) {
  return (
    <nav className="enhance-tabs" aria-label="강화 계산 종류">
      {tabs.map((tab) => (
        <a key={tab.path} href={tab.path} aria-current={tab.path === current ? 'page' : undefined}>
          {tab.name}
        </a>
      ))}
    </nav>
  );
}
