import { PageLink } from '@/components/ledger/PageLink';

/** 사용자 요청(2026-11-27)으로 운영자 메일을 공개한다. */
export const CONTACT = 'wkdwndgns17@gmail.com';

/** 모든 페이지 맨 아래: 문의 연락처, 개인정보 안내, 넥슨 Open API 출처 표시(약관 제6조 4항). */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>
        문의·오류 제보: <a href={`mailto:${CONTACT}`}>{CONTACT}</a> ·{' '}
        <PageLink href="/privacy">개인정보 안내</PageLink>
      </p>
      <p>Data based on NEXON Open API · 넥슨이 운영하거나 보증하지 않는 비공식 사이트예요.</p>
    </footer>
  );
}
