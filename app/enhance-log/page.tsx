import { pageMetadata } from '@/lib/page-metadata';
import { EnhanceLogPage } from '@/features/income/EnhanceLogPage';
export const metadata = pageMetadata(
  '내 강화 결과',
  '메이플 가계부 메소저장소에서 스타포스·잠재능력 이력을 불러와 쓴 메소가 평균보다 이득인지 손해인지 확인해요.',
  '/enhance-log',
);
export default function Page() {
  return <EnhanceLogPage />;
}
