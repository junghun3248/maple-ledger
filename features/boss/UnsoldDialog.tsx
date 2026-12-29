'use client';
import { useState } from 'react';
import type { BossState } from '@/contracts/boss/state';
import { Dialog } from '@/components/ledger/Dialog';
import { useItemIcons } from '@/hooks/useItemIcons';
import { DropIcon } from './DropIcon';
import { money } from './model';
import { unsoldGroups, unsoldShare } from './unsold';
import './unsold.css';

const comma = (v: string) => (v ? BigInt(v).toLocaleString('ko-KR') : '');
function PriceInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      inputMode="numeric"
      aria-label={label}
      placeholder="개당 판매가"
      value={comma(value)}
      onChange={(e) => {
        const next = e.target.value.replace(/,/g, '');
        if (/^\d{0,15}$/.test(next)) onChange(next);
      }}
    />
  );
}

/** 판매가를 적지 않은 물욕템을 캐릭터·날짜와 관계없이 모아 한꺼번에 입력한다. */
export function UnsoldDialog({
  state,
  onSave,
  onClose,
}: {
  state: BossState;
  onSave: (prices: Map<string, string>) => boolean;
  onClose: () => void;
}) {
  const [prices, setPrices] = useState<Record<string, string>>({}),
    [failed, setFailed] = useState(false);
  const icons = useItemIcons();
  const groups = unsoldGroups(state);
  const rows = groups.flatMap((g) => g.drops);
  const filled = rows.filter((row) => prices[row.key]);
  const share = filled.reduce((sum, row) => sum + unsoldShare(row, prices[row.key]), 0n);
  function close() {
    if (filled.length && !confirm('적은 판매가를 저장하지 않고 닫을까요?')) return;
    onClose();
  }
  return (
    <Dialog title="판매가 한꺼번에 입력" onClose={close} className="unsold">
      <p className="unsold-note">
        먹었다고 표시했지만 판매가가 없는 물욕템이에요. 지난 기록도 함께 나와요. 안 팔 물건은 0을
        적으면 목록에서 빠져요.
      </p>
      {!rows.length && <p>판매가가 없는 물욕템이 없어요.</p>}
      {groups.map((group) => (
        <section key={group.name}>
          <div className="unsold-item">
            <DropIcon drop={group} icons={icons} size={32} />
            <h3>
              {group.name}
              {group.drops.length > 1 && <small> {group.drops.length}건</small>}
            </h3>
            {group.drops.length > 1 && (
              <label>
                모두 같은 값
                <PriceInput
                  label={`${group.name} 모두 같은 판매가`}
                  value={
                    group.drops.every((d) => prices[d.key] === prices[group.drops[0].key])
                      ? prices[group.drops[0].key] || ''
                      : ''
                  }
                  onChange={(value) =>
                    setPrices((old) => ({
                      ...old,
                      ...Object.fromEntries(group.drops.map((d) => [d.key, value])),
                    }))
                  }
                />
              </label>
            )}
          </div>
          <ul>
            {group.drops.map((row) => (
              <li key={row.key}>
                <span>
                  <b>{row.character}</b> {row.run.date.slice(5).replace('-', '.')} {row.run.name}{' '}
                  {row.run.difficulty}
                  <small>
                    {row.drop.qty > 1 && `${row.drop.qty}개 · `}
                    {row.run.party}인 · 수수료 {row.run.fee / 100}%
                  </small>
                </span>
                <PriceInput
                  label={`${row.character} ${row.run.date} ${row.run.name} ${row.drop.name} 개당 판매가`}
                  value={prices[row.key] || ''}
                  onChange={(value) => setPrices((old) => ({ ...old, [row.key]: value }))}
                />
                <small className="unsold-share">
                  {prices[row.key] ? `내 몫 ${money(unsoldShare(row, prices[row.key]))}` : ''}
                </small>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {rows.length > 0 && (
        <div className="unsold-foot">
          {failed && <p role="alert">저장하지 못했어요. 입력값을 확인해 주세요.</p>}
          <button
            type="button"
            className="primary"
            disabled={!filled.length}
            onClick={() => {
              if (onSave(new Map(filled.map((row) => [row.key, prices[row.key]])))) onClose();
              else setFailed(true);
            }}
          >
            {filled.length
              ? `${filled.length}건 저장 · 내 몫 ${money(share)} 메소`
              : '판매가를 적어 주세요'}
          </button>
        </div>
      )}
    </Dialog>
  );
}
