import { pageMetadata } from '@/lib/page-metadata';
import { EnhanceLogPage } from '@/features/income/EnhanceLogPage';
export const metadata = pageMetadata(
  '내 강화 기록',
  '메이플 가계부 메소저장소에서 스타포스·큐브 이력을 불러와 장비별로 어떤 큐브를 얼마나 썼는지, 강화 결과가 어떤지 확인해요.',
  '/enhance-log',
);
export default function Page() {
  return <EnhanceLogPage />;
}
