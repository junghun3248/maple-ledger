import { pageMetadata } from '@/lib/page-metadata';
import { HuntingPage } from '@/features/hunting/HuntingPage';
export const metadata = pageMetadata(
  '사냥 기록',
  '메이플 가계부 메소저장소에서 사냥 전·후 스크린샷으로 메소와 솔 에르다 조각 수익을 기록하고 캘린더로 모아 보세요.',
  '/hunting',
);
export default function Page() {
  return <HuntingPage />;
}
