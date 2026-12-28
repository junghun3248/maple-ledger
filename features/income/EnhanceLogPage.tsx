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

/** 강화 메뉴의 "내 강화 기록". 수입·목표의 패널과 같은 것을 쓴다. */
export function EnhanceLogPage() {
  const { name, status, busy, failed, assets, load, save } = useAssetLedger();
  const [opened, setOpened] = useState(false);
  return (
    <div className="income-page">
      <main>
        <PageHeading
          title="내 강화 기록"
          description="장비마다 어떤 큐브를 얼마나 썼는지, 스타포스는 어떻게 됐는지 확인해요."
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
