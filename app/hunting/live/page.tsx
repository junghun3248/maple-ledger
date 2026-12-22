import { PageHeading } from '@/components/ledger/PageHeading';
import { LivePanel } from '@/features/hunting/live/LivePanel';
import { pageMetadata } from '@/lib/page-metadata';

export const metadata = pageMetadata(
  '재획 타이머',
  '메이플 가계부 메소저장소의 재획 타이머. 게임 화면을 공유하면 재획 시간을 재고 버프·야누스·룬과 동꼽을 음성이나 팝업으로 알려 줘요(PC 전용).',
  '/hunting/live',
);

/** 재획 타이머 페이지(PC 전용). 메소·조각 기록은 사냥 기록 화면에서 스크린샷으로 한다. */
export default function Page() {
  return (
    <main className="live-timer-page">
      <PageHeading title="재획 타이머" description="PC 전용 · 이 탭은 닫지 말고 열어 두세요" />
      <LivePanel />
    </main>
  );
}
