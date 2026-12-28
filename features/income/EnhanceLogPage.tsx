'use client';
import { useState } from 'react';
import { BookDialog } from '@/components/ledger/BookDialog';
import { EnhanceTabs } from '@/components/ledger/EnhanceTabs';
import { PageHeading } from '@/components/ledger/PageHeading';
import { EnhancementPanel } from './EnhancementPanel';
import { useAssetLedger } from './useAssetLedger';
import '@/components/ledger/ledger.css';
import './income.css';
import './asset.css';

/** 강화 계산 메뉴의 "내 강화 결과" 탭. 수입·목표의 강화 비용 패널과 같은 것을 쓴다. */
export function EnhanceLogPage() {
  const { name, status, busy, failed, assets, load, save } = useAssetLedger();
  const [opened, setOpened] = useState(false);
  return (
    <div className="income-page">
      <main>
        <PageHeading
          title="내 강화 결과"
          description="스타포스와 잠재능력에 쓴 메소가 평균보다 이득인지 손해인지 확인해요."
        >
          <button disabled={busy} onClick={() => setOpened(true)}>
            {name ? `${name} · 기록장` : '기록장 열기'}
          </button>
        </PageHeading>
        <EnhanceTabs current="/enhance-log" />
        {!busy && (!name || failed) && (
          <p className="income-status">
            <span role="status">{status}</span>
            {failed && (
              <button type="button" onClick={() => void load()}>
                다시 불러오기
              </button>
            )}
          </p>
        )}
        <EnhancementPanel
          key={name}
          book={name}
          assets={assets}
          disabled={busy || !name}
          save={save}
        />
      </main>
      {opened && <BookDialog onClose={() => setOpened(false)} onOpened={load} />}
    </div>
  );
}
