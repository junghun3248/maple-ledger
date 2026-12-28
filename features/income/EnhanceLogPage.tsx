'use client';
import { BookPrompt } from './BookPrompt';
import { History } from 'lucide-react';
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
          {name && (
            <button disabled={busy} onClick={() => setOpened(true)}>
              {name} · 기록장
            </button>
          )}
        </PageHeading>
        <EnhanceTabs current="/enhance-log" />
        {!name ? (
          <BookPrompt
            icon={History}
            title="장비별 강화 내역을 모아 보세요"
            detail="기록장을 열면 큐브와 스타포스 내역을 조회하고 강화 비용을 기록할 수 있어요."
            busy={busy}
            error={failed ? status : undefined}
            onRetry={() => void load()}
            onOpen={() => setOpened(true)}
          />
        ) : (
          <EnhancementPanel
            key={name}
            book={name}
            assets={assets}
            disabled={busy || !name}
            save={save}
          />
        )}
      </main>
      {opened && <BookDialog onClose={() => setOpened(false)} onOpened={load} />}
    </div>
  );
}
