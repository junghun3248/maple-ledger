import { enhancementPages as tabs } from './navigation-groups';
import './enhance-tabs.css';

/** 강화 메뉴의 페이지끼리 오가는 탭 */
export function EnhanceTabs({ current }: { current: string }) {
  return (
    <nav className="enhance-tabs" aria-label="강화 메뉴">
      {tabs.map((tab) => (
        <a key={tab.path} href={tab.path} aria-current={tab.path === current ? 'page' : undefined}>
          <tab.icon size={16} aria-hidden="true" />
          {tab.name}
        </a>
      ))}
    </nav>
  );
}
