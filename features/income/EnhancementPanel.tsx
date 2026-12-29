'use client';
import { PageLink } from '@/components/ledger/PageLink';
import { useState } from 'react';
import { Star } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { EnhancementConditions } from './EnhancementConditions';
import { EnhancementQuery } from './EnhancementQuery';
import { CubeLog } from './CubeLog';
import { CubeIcon } from './EnhanceIcons';
import { guessRestore } from './enhancement-luck';
import { StarforceLog } from './StarforceLog';
import { useEnhancementHistory } from './useEnhancementHistory';
import './enhancement.css';

/** 넥슨 스타포스·큐브 이력을 조회해 장비별로 보여 준다. 기록에 반영하는 일은 수입·목표에서 한다. */
export function EnhancementPanel({ book, disabled }: { book: string; disabled: boolean }) {
  const history = useEnhancementHistory(book);
  const { rows, levels, mvp, pc, prices, itemIcons } = history;
  // 평균과 비교할 때만 쓰는 조건
  const [showGain, setShowGain] = useState(true);
  const [restoreTo, setRestoreTo] = useState(() => (rows ? guessRestore(rows) : 12));
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');

  return (
    <section className="enh-panel">
      <h2>스타포스·큐브 내역</h2>
      <p className="enh-note">
        넥슨 API 키로 스타포스와 큐브 이력을 불러와 장비별로 보여 줘요. 큐브와 잠재능력은 최근 2년,
        스타포스와 비용 계산은 2026-10-22부터 지원해요. 한 번에 최대 92일까지 조회할 수 있어요.
      </p>
      <EnhancementQuery
        working={working}
        disabled={disabled}
        setRows={history.clear}
        setMessage={setMessage}
        setLoading={setWorking}
        onLoaded={(all, foundLevels, foundIcons) => {
          history.load(all, foundLevels, foundIcons);
          setRestoreTo(guessRestore(all));
        }}
      />
      <p role="status" className="enh-status">
        {message}
      </p>
      {rows && rows.length > 0 && (
        <div className="enh-review">
          <Tabs.Root defaultValue={rows.some((r) => r.kind !== 'starforce') ? 'cube' : 'starforce'}>
            <Tabs.List className="enh-tabs" aria-label="강화 종류">
              <Tabs.Trigger value="cube">
                <CubeIcon cube="카르마 블랙 큐브" size={20} />
                큐브
              </Tabs.Trigger>
              <Tabs.Trigger value="starforce">
                <Star size={18} aria-hidden />
                스타포스
              </Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="cube">
              <CubeLog levels={levels} rows={rows} icons={itemIcons} />
            </Tabs.Content>
            <Tabs.Content value="starforce">
              <StarforceLog
                show={showGain}
                onShow={setShowGain}
                rows={rows}
                icons={itemIcons}
                settings={{ levels, mvp, pc, huntIncluded: false, restoreTo, prices }}
                onRestoreTo={setRestoreTo}
                onPrice={history.setPrice}
              />
            </Tabs.Content>
          </Tabs.Root>
          <h3 className="enh-days-title">메소 계산 조건</h3>
          <EnhancementConditions history={history} disabled={working || disabled} />
          <p className="enh-note">
            쓴 메소를 수입에서 빼려면{' '}
            <PageLink href="/income#enhance-cost">수입·목표에서 기록에 반영</PageLink>하세요. 지금
            조회한 이력을 그대로 써요.
          </p>
        </div>
      )}
    </section>
  );
}
