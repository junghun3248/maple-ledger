'use client';
import '@/components/ledger/theme.css';
import { PageError } from '@/components/ledger/PageError';
export default function GlobalError({ error }: { error: Error }) {
  return (
    <html lang="ko">
      <body>
        <PageError error={error} />
      </body>
    </html>
  );
}
