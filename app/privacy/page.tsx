import { pageMetadata } from '@/lib/page-metadata';
import { PrivacyPage } from '@/features/privacy/PrivacyPage';
export const metadata = pageMetadata(
  '개인정보 안내',
  '메소저장소가 어떤 정보를 저장하고 어떻게 쓰는지, 지우려면 어떻게 하는지 알려 드려요.',
  '/privacy',
);
export default function Page() {
  return <PrivacyPage />;
}
