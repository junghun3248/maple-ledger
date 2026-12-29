'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { z } from 'zod';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { EnhancementQuery } from './EnhancementQuery';
import { Tabs } from 'radix-ui';
import type { AssetSettings } from '@/contracts/ledger/finance-schema';
import { errorMessage } from '@/lib/ledger/api';
import { money } from '@/lib/ledger/format';
import {
  MVP_DISCOUNTS,
  enhancementCost,
  enhancementDays,
  mergeEnhancements,
  removeEnhancementDay,
} from './enhancement-model';
import { CubeLog } from './CubeLog';
import { CubeIcon, ItemIcon } from './EnhanceIcons';
import { guessRestore } from './enhancement-luck';
import { StarforceLog } from './StarforceLog';
import {
  readEnhancementMemory,
  writeEnhancementMemory,
  type EnhancementMemory,
} from './enhancement-memory';
import './enhancement.css';

const bossItemsSchema = z.array(z.object({ name: z.string(), icon: z.string() }));
/** 장비 이름 → `public/equip-icons`의 그림 번호 */
const equipIconsSchema = z.record(z.string(), z.number().int());
const mvpLabels = ['없음', '실버 3%', '골드 5%', '다이아 이상 10%'];

/** 넥슨 스타포스·큐브 이력을 장비별로 보여 주고, 쓴 메소를 계산해 기록에서 뺀다. */
export function EnhancementPanel({
  book,
  assets,
  disabled,
  save,
}: {
  /** 열린 기록장 이름. 할인과 장비 레벨을 기록장마다 기억한다. */
  book: string | null;
  assets: AssetSettings;
  disabled: boolean;
  save: (next: AssetSettings) => Promise<boolean>;
}) {
  const [rows, setRows] = useState<EnhancementRow[] | null>(null);
  // 지난번에 반영한 조건. 기록장이 바뀌면 패널이 새로 만들어져 다시 읽는다.
  const [memory, setMemory] = useState(() =>
    book ? readEnhancementMemory(localStorage, book) : null,
  );
  const [levels, setLevels] = useState<Record<string, number>>(memory?.levels || {});
  // 장착 장비에서 자동으로 찾은 레벨. 직접 입력하는 동안 입력란이 사라지지 않도록 따로 둔다.
  const [found, setFound] = useState<Record<string, number>>({});
  const [mvp, setMvp] = useState(memory?.mvp ?? 0);
  const [pc, setPc] = useState(memory?.pc ?? false);
  const [huntIncluded, setHuntIncluded] = useState(false);
  // 평균과 비교할 때만 쓰는 조건
  const [showGain, setShowGain] = useState(true);
  const [restoreTo, setRestoreTo] = useState(12);
  const [prices, setPrices] = useState<Record<string, number>>(memory?.prices || {});
  // 장비 이름별 그림: 장착 장비에서 찾은 것(기억함)과 사이트에 있는 보스·강화 장비 그림
  const [icons, setIcons] = useState<Record<string, string>>(memory?.icons || {});
  const [bossIcons, setBossIcons] = useState<Record<string, string>>({});
  const [equipIcons, setEquipIcons] = useState<Record<string, string>>({});
  const [applied, setApplied] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    fetch('/boss-items.json')
      .then((response) => response.json())
      .then((data) => {
        const items = bossItemsSchema.parse(data);
        if (mounted.current)
          setBossIcons(Object.fromEntries(items.map(({ name, icon }) => [name, icon])));
      })
      .catch(() => {});
    fetch('/equip-icons.json')
      .then((response) => response.json())
      .then((data) => {
        const items = Object.entries(equipIconsSchema.parse(data));
        if (mounted.current)
          setEquipIcons(
            Object.fromEntries(items.map(([name, id]) => [name, `/equip-icons/${id}.png`])),
          );
      })
      .catch(() => {});
    return () => {
      mounted.current = false;
    };
  }, []);

  const settings = { levels, mvp, pc, huntIncluded };
  const itemIcons = { ...equipIcons, ...bossIcons, ...icons };
  // 큐브 아이템은 메소가 들지 않아 비용 계산에서 뺀다.
  const saved = useMemo(() => enhancementDays(assets.expenses), [assets.expenses]);
  const { paid, total, counted, missingItems, excludedGroups } = useMemo(() => {
    const settings = { levels, mvp, pc, huntIncluded };
    const paid = (rows || []).filter((r) => r.kind !== 'cube');
    const costs = paid.map((row) => enhancementCost(row, settings));
    const total = costs.reduce<number>((s, c) => s + (c ?? 0), 0);
    const counted = costs.filter((c) => c !== null).length;
    const missingItems = [
      ...new Set(
        paid
          .filter((r) => r.kind === 'starforce' && !r.excluded && !found[r.item])
          .map((r) => r.item),
      ),
    ];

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
    return { paid, total, counted, missingItems, excludedGroups };
  }, [rows, levels, mvp, pc, huntIncluded, found]);
  /** 화면에만 쓰는 값은 기록에 반영하지 않아도 기억한다. 할인·레벨은 지난번에 반영한 값을 지킨다. */
  function rememberView(next: Pick<EnhancementMemory, 'prices' | 'icons'>) {
    if (!book) return;
    const kept = memory ?? { mvp: 0, pc: false, levels: {} };
    writeEnhancementMemory(localStorage, book, { ...kept, ...next }, found);
  }

  async function apply() {
    if (working || disabled || !rows) return;
    setWorking(true);
    try {
      const result = await mergeEnhancements(assets, paid, settings);
      if (result.added && !(await save(result.finance))) {
        setMessage('저장하지 못했어요. 위의 기록장 상태를 확인한 뒤 다시 시도해 주세요.');
        return;
      }
      if (book) {
        writeEnhancementMemory(localStorage, book, { mvp, pc, levels, prices, icons }, found);
        setMemory(readEnhancementMemory(localStorage, book));
      }
      // 평균과 비교한 결과는 계속 볼 수 있게 이력을 남겨 둔다.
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
      if (await save(removeEnhancementDay(assets, date)))
        setMessage(`${date} 강화 비용을 지웠어요. 조건을 바꿔 다시 불러올 수 있어요.`);
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="enh-panel">
      <h2>스타포스·큐브 내역</h2>
      <p className="enh-note">
        넥슨 API 키로 스타포스와 큐브 이력을 불러와 장비별로 보여 줘요. 쓴 메소는 수입 기록과 목표
        진행률에서 뺄 수 있어요. 큐브와 잠재능력은 최근 2년, 스타포스와 비용 계산은 2026-10-22부터
        지원해요. 한 번에 최대 92일까지 조회할 수 있어요.
      </p>
      <EnhancementQuery
        working={working}
        disabled={disabled}
        setRows={setRows}
        setMessage={setMessage}
        setLoading={setWorking}
        onLoaded={(all, levels, icons) => {
          setFound(levels);
          setLevels((old) => ({ ...old, ...levels }));
          setIcons((old) => ({ ...old, ...icons }));
          rememberView({ prices, icons });
          setRows(all);
          setApplied(false);
          setRestoreTo(guessRestore(all));
        }}
      />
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
                settings={{ ...settings, restoreTo, prices }}
                onRestoreTo={setRestoreTo}
                onPrice={(item, meso) => {
                  const next = { ...prices, [item]: meso };
                  setPrices(next);
                  rememberView({ prices: next });
                }}
              />
            </Tabs.Content>
          </Tabs.Root>
          <h3 className="enh-days-title">기록에 반영할 메소 · 조회 전체</h3>
          <fieldset disabled={working || disabled} className="enh-form">
            <label>
              MVP 할인
              <select value={mvp} onChange={(e) => setMvp(Number(e.target.value))}>
                {MVP_DISCOUNTS.map((v, i) => (
                  <option key={v} value={v}>
                    {mvpLabels[i]}
                  </option>
                ))}
              </select>
            </label>
            <label className="enh-check">
              <input type="checkbox" checked={pc} onChange={(e) => setPc(e.target.checked)} />
              PC방 5%
            </label>
            <label className="enh-check">
              <input
                type="checkbox"
                checked={huntIncluded}
                onChange={(e) => setHuntIncluded(e.target.checked)}
              />
              사냥 전후 메소에 이미 포함됨 (중복으로 빼지 않음)
            </label>
          </fieldset>
          {memory && (memory.mvp > 0 || memory.pc || Object.keys(memory.levels).length > 0) && (
            <p className="enh-note">
              지난번 할인과 직접 적은 장비 레벨을 불러왔어요. 할인이 바뀌었으면 고쳐 주세요.
            </p>
          )}
          {missingItems.length > 0 && (
            <div className="enh-levels">
              <p>장착 중이 아니라 레벨을 못 찾은 장비예요. 레벨을 입력하면 계산에 포함돼요.</p>
              {missingItems.map((item) => (
                <label key={item}>
                  {item}
                  <input
                    type="number"
                    min="10"
                    max="250"
                    placeholder="레벨"
                    value={levels[item] || ''}
                    onChange={(e) => setLevels({ ...levels, [item]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
          )}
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

      {saved.length > 0 && <h3 className="enh-days-title">기록에 반영한 강화 비용</h3>}
      {saved.length > 0 && (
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
      )}
    </section>
  );
}
