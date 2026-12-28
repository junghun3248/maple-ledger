import { pageMetadata } from '@/lib/page-metadata';
import { PotentialPage } from '@/features/potential/PotentialPage';
export const metadata = pageMetadata(
  '잠재능력 기대 비용',
  '메이플 가계부 메소저장소의 잠재능력·에디셔널 기대 비용 계산기. 원하는 옵션까지 평균 메소와 재설정 횟수를 계산하고 목표 금액으로 등록해요.',
  '/potential',
);
export default function Page() {
  return <PotentialPage />;
}
