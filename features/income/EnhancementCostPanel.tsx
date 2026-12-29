'use client';
import { PageLink } from '@/components/ledger/PageLink';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssetSettings } from '@/contracts/ledger/finance-schema';
import { errorMessage } from '@/lib/ledger/api';
import { money } from '@/lib/ledger/format';
import {
  enhancementCost,
  enhancementDays,
  mergeEnhancements,
  removeEnhancementDay,
} from './enhancement-model';
import { ItemIcon } from './EnhanceIcons';
import { EnhancementConditions } from './EnhancementConditions';
import { EnhancementQuery } from './EnhancementQuery';
import { useEnhancementHistory } from './useEnhancementHistory';
import './enhancement.css';

/** 강화 이력으로 계산한 메소를 수입 기록에서 빼고, 반영한 비용을 날짜별로 보여 준다. */
export function EnhancementCostPanel({
  book,
  assets,
  disabled,
  save,
}: {
  book: string;
  assets: AssetSettings;
  disabled: boolean;
  save: (next: AssetSettings) => Promise<boolean>;
}) {
  const history = useEnhancementHistory(book);
  const { rows, levels, mvp, pc, itemIcons } = history;
  const [huntIncluded, setHuntIncluded] = useState(false);
  const [applied, setApplied] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const section = useRef<HTMLElement>(null);
  // 기록장을 읽은 뒤에야 그려지므로 내 강화 기록에서 넘어온 주소의 위치로 직접 옮긴다.
  // 위쪽 그래프가 늦게 그려져 밀리므로 잠시 뒤 한 번 더 맞춘다.
  useEffect(() => {
    if (location.hash !== '#enhance-cost') return;
    const show = () => section.current?.scrollIntoView();
    show();
    const timer = setTimeout(show, 600);
    return () => clearTimeout(timer);
  }, []);

  const saved = useMemo(() => enhancementDays(assets.expenses), [assets.expenses]);
  const settings = useMemo(
    () => ({ levels, mvp, pc, huntIncluded }),
    [levels, mvp, pc, huntIncluded],
  );
  const { paid, total, counted, excludedGroups } = useMemo(() => {
    // 큐브 아이템은 메소가 들지 않아 비용 계산에서 뺀다.
    const paid = (rows || []).filter((r) => r.kind !== 'cube');
    const costs = paid.map((row) => enhancementCost(row, settings));
    const total = costs.reduce<number>((s, c) => s + (c ?? 0), 0);
    const counted = costs.filter((c) => c !== null).length;
    // 빠진 이유를 묶어서 보여 준다. 이유에 넥슨이 돌려준 값이 들어 있어 원인을 바로 알 수 있다.
    const excludedGroups = [
      ...paid
        .reduce((map, r, i) => {
          if (costs[i] !== null) return map;
          const reason =
            (r.kind === 'starforce' ? '[스타포스] ' : '[잠재능력] ') +
            (r.excluded || '장비 레벨 필요');
          const group = map.get(reason) || { count: 0, items: [] as string[] };
          group.count++;
          if (group.items.length < 3 && !group.items.includes(r.item)) group.items.push(r.item);
          return map.set(reason, group);
        }, new Map<string, { count: number; items: string[] }>())
        .entries(),
    ].sort((a, b) => b[1].count - a[1].count);
    return { paid, total, counted, excludedGroups };
  }, [rows, settings]);

  async function apply() {
    if (working || disabled || !rows) return;
    setWorking(true);
    try {
      const result = await mergeEnhancements(assets, paid, settings);
      if (result.added && !(await save(result.finance))) {
        setMessage('저장하지 못했어요. 위의 기록장 상태를 확인한 뒤 다시 시도해 주세요.');
        return;
      }
      history.rememberConditions();
      setApplied(true);
      setMessage(
        `${result.added}건 반영했어요.` +
          (result.duplicate ? ` 이미 반영된 ${result.duplicate}건은 건너뛰었어요.` : '') +
          (result.excluded ? ` 계산할 수 없는 ${result.excluded}건은 빼었어요.` : ''),
      );
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

  async function remove(date: string) {
    if (working || disabled || !confirm(`${date} 강화 비용을 기록에서 지울까요?`)) return;
    setWorking(true);
    try {
      if (await save(removeEnhancementDay(assets, date))) {
        setApplied(false);
        setMessage(`${date} 강화 비용을 지웠어요. 조건을 바꿔 다시 불러올 수 있어요.`);
      }
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="enh-panel" id="enhance-cost" ref={section}>
      <h2>강화 비용</h2>
      <p className="enh-note">
        스타포스와 잠재능력에 쓴 메소를 수입 기록과 목표 진행률에서 빼요. 2026-10-22부터의 이력을
        계산해요. 장비별 결과는 <PageLink href="/enhance-log">내 강화 기록</PageLink>에서 볼 수
        있어요.
      </p>
      <EnhancementQuery
        working={working}
        disabled={disabled}
        setRows={history.clear}
        setMessage={setMessage}
        setLoading={setWorking}
        onLoaded={(all, foundLevels, foundIcons) => {
          history.load(all, foundLevels, foundIcons);
          setApplied(false);
        }}
      />
      {rows && rows.length > 0 && (
        <div className="enh-review">
          <h3 className="enh-days-title">
            기록에 반영할 메소 · 조회한 {rows.length.toLocaleString('ko-KR')}건
          </h3>
          <EnhancementConditions history={history} disabled={working || disabled} />
          <label className="enh-check">
            <input
              type="checkbox"
              disabled={working || disabled}
              checked={huntIncluded}
              onChange={(e) => setHuntIncluded(e.target.checked)}
            />
            사냥 전후 메소에 이미 포함됨 (중복으로 빼지 않음)
          </label>
          <p className="enh-total">
            <strong>−{money(String(total))} 메소</strong>
            <span>
              계산 {counted}건 · 제외 {paid.length - counted}건
            </span>
          </p>
          {counted < paid.length && (
            <details>
              <summary>계산에서 빠진 이력 (이유별)</summary>
              <ul className="enh-excluded">
                {excludedGroups.map(([reason, group]) => (
                  <li key={reason}>
                    <b>{group.count}건</b> {reason}
                    <small>{group.items.slice(0, 3).join(', ')}</small>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <button
            type="button"
            className="primary"
            disabled={working || disabled || !counted || applied}
            onClick={() => void apply()}
          >
            {applied ? '반영했어요' : '기록에 반영'}
          </button>
        </div>
      )}
      <p role="status" className="enh-status">
        {message}
      </p>
      {saved.length > 0 && (
        <>
          <h3 className="enh-days-title">기록에 반영한 강화 비용</h3>
          <ul className="enh-days">
            {saved.slice(0, 31).map((day) => (
              <li key={day.date}>
                <div className="enh-day-head">
                  <time>{day.date}</time>
                  <b>−{money(day.amount)}</b>
                  <button
                    type="button"
                    className="quiet"
                    disabled={working || disabled}
                    onClick={() => void remove(day.date)}
                  >
                    지우기
                  </button>
                </div>
                <ul className="enh-day-items">
                  {day.items.map((it) => (
                    <li key={it.character + it.item}>
                      <ItemIcon src={itemIcons[it.item]} small />
                      <span>
                        {it.item}
                        <small>{[it.character, ...it.work].filter(Boolean).join(' · ')}</small>
                      </span>
                      <span>−{money(it.amount)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
