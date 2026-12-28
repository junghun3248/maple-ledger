import { Tabs } from 'radix-ui';
import { useState, type ReactNode } from 'react';
export function ViewTabs({ label }: { label: string }) {
  return (
    <Tabs.List className="enh-tabs enh-views" aria-label={label}>
      <Tabs.Trigger value="summary">한눈에</Tabs.Trigger>
      <Tabs.Trigger value="items">장비별</Tabs.Trigger>
      <Tabs.Trigger value="history">한 번씩</Tabs.Trigger>
    </Tabs.List>
  );
}
export function Pages<T>({ items, children }: { items: T[]; children: (page: T[]) => ReactNode }) {
  const [limit, setLimit] = useState(30);
  return (
    <>
      {children(items.slice(0, limit))}
      {items.length > limit && (
        <button type="button" className="enh-more" onClick={() => setLimit((n) => n + 30)}>
          더 보기 ({items.length - limit}건 남음)
        </button>
      )}
    </>
  );
}
const clock = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  dateStyle: 'short',
  timeStyle: 'medium',
  hour12: false,
});
export const historyTime = (at: string) => clock.format(new Date(at));
