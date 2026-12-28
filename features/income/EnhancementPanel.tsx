'use client';
import { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { z } from 'zod';
import {
  enhancementKinds,
  enhancementLevelResponseSchema,
  enhancementResponseSchema,
  type EnhancementRow,
} from '@/contracts/ledger/enhancement-schema';
import type { AssetSettings } from '@/contracts/ledger/finance-schema';
import { NEXON_KEY_STORAGE } from '@/features/boss/auto-sync';
import { ledgerRequest, errorMessage } from '@/lib/ledger/api';
import { koreaDate } from '@/lib/ledger/korea-date';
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

// 서버의 ENHANCEMENT_FROM과 같다. 비용표가 바뀐 날 이전 기록은 계산하지 않는다.
const FROM = '2026-10-22';
const MAX_DAYS = 31;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function shiftDay(date: string, days: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function daysBetween(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to && out.length <= MAX_DAYS; d = shiftDay(d, 1)) out.push(d);
  return out;
}
const kindLabels = { starforce: '스타포스', potential: '잠재능력', cube: '큐브' };
const bossItemsSchema = z.array(z.object({ name: z.string(), icon: z.string() }));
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
  const today = koreaDate();
  const [key, setKey] = useState('');
  const [remember, setRemember] = useState(false);
  const [from, setFrom] = useState(() => [FROM, shiftDay(today, -6)].sort()[1]);
  const [to, setTo] = useState(today);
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
  const [restoreTo, setRestoreTo] = useState(12);
  const [prices, setPrices] = useState<Record<string, number>>(memory?.prices || {});
  // 장비 이름별 그림: 장착 장비에서 찾은 것(기억함)과 사이트에 있는 보스 장비 그림
  const [icons, setIcons] = useState<Record<string, string>>(memory?.icons || {});
  const [bossIcons, setBossIcons] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'starforce' | 'cube'>('cube');
  const [applied, setApplied] = useState(false);
  const [working, setWorking] = useState(false);
  // 이력 불러오기 진행률: 날짜×종류 단계 + 장비 레벨 확인 1단계
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(
    null,
  );
  const [message, setMessage] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const timer = setTimeout(() => {
      try {
        setKey(localStorage.getItem(NEXON_KEY_STORAGE) || '');
      } catch {}
    }, 0);
    fetch('/boss-items.json')
      .then((response) => response.json())
      .then((data) => {
        const items = bossItemsSchema.parse(data);
        if (mounted.current)
          setBossIcons(Object.fromEntries(items.map(({ name, icon }) => [name, icon])));
      })
      .catch(() => {});
    return () => {
      mounted.current = false;
      clearTimeout(timer);
    };
  }, []);

  const settings = { levels, mvp, pc, huntIncluded };
  const itemIcons = { ...bossIcons, ...icons };
  // 큐브 아이템은 메소가 들지 않아 비용 계산에서 뺀다.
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
  const saved = enhancementDays(assets.expenses);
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
        if (!group.items.includes(r.item)) group.items.push(r.item);
        return map.set(reason, group);
      }, new Map<string, { count: number; items: string[] }>())
      .entries(),
  ].sort((a, b) => b[1].count - a[1].count);
  const validDates = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to);
  const range = validDates ? daysBetween(from, to) : [];
  const rangeError = !validDates
    ? '시작일과 종료일을 입력해 주세요.'
    : from < FROM
      ? `${FROM} 이후 날짜만 계산할 수 있어요.`
      : from > to || to > today
        ? '날짜 범위를 확인해 주세요.'
        : range.length > MAX_DAYS
          ? `한 번에 ${MAX_DAYS}일까지 불러올 수 있어요.`
          : '';

  async function fetchHistory() {
    const apiKey = key.trim();
    if (working || disabled || rangeError || !apiKey) return;
    setWorking(true);
    setRows(null);
    setMessage('');
    try {
      const all: EnhancementRow[] = [];
      let calls = 0;
      let done = 0;
      const total = range.length * enhancementKinds.length + 1;
      for (const date of range)
        for (const kind of enhancementKinds) {
          let cursor = '';
          const seen = new Set<string>();
          const label = `${date.slice(5).replace('-', '.')} ${kindLabels[kind]}`;
          setProgress({ done, total, label: `${label} 확인 중 · ${all.length}건 찾음` });
          do {
            if (!mounted.current) return;
            if (calls++) await pause(700);
            const page = enhancementResponseSchema.parse(
              await ledgerRequest('enhancement-history', { key: apiKey, date, kind, cursor }),
            );
            all.push(...page.rows);
            if (page.cursor && seen.has(page.cursor))
              throw Error('같은 이력이 반복돼 조회를 멈췄어요. 아직 저장하지 않았어요.');
            seen.add(page.cursor);
            cursor = page.cursor;
            setProgress({ done, total, label: `${label} 확인 중 · ${all.length}건 찾음` });
          } while (cursor);
          done++;
        }
      setProgress({ done, total, label: `장비 정보 확인 중 · ${all.length}건 찾음` });
      if (remember)
        try {
          localStorage.setItem(NEXON_KEY_STORAGE, apiKey);
        } catch {}
      // 장비 그림과 스타포스 장비 레벨은 현재 장착 장비에서 자동으로 찾는다. 못 찾은 장비만 직접 입력한다.
      const characters = [...new Set(all.map((r) => r.character))].filter(Boolean).slice(0, 10);
      if (characters.length) {
        try {
          const result = enhancementLevelResponseSchema.parse(
            await ledgerRequest('enhancement-levels', { key: apiKey, characters }),
          );
          if (mounted.current) {
            setFound(result.levels);
            // 직접 적거나 기억한 레벨보다 지금 장비에서 찾은 레벨이 정확하다.
            setLevels((old) => ({ ...old, ...result.levels }));
            setIcons((old) => ({ ...old, ...result.icons }));
            rememberView({ prices, icons: result.icons });
          }
        } catch {}
      }
      if (!mounted.current) return;
      setProgress({ done: total, total, label: `완료 · ${all.length}건 찾음` });
      setRows(all);
      setApplied(false);
      setRestoreTo(guessRestore(all));
      setTab(all.some((r) => r.kind !== 'starforce') ? 'cube' : 'starforce');
      setMessage(all.length ? `${all.length}건을 찾았어요.` : '이 기간에 강화 이력이 없어요.');
    } catch (e) {
      if (mounted.current) setMessage(errorMessage(e));
    } finally {
      if (mounted.current) {
        setWorking(false);
        setProgress(null);
      }
    }
  }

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
        진행률에서 뺄 수 있어요. 메소는 추정값이며 {FROM} 이후 이력만 불러와요.
      </p>
      <fieldset disabled={working || disabled} className="enh-form">
        <label>
          넥슨 API 키
          <input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setRows(null);
            }}
          />
        </label>
        <label>
          시작일
          <input
            type="date"
            min={FROM}
            max={today}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          종료일
          <input
            type="date"
            min={FROM}
            max={today}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="primary"
          disabled={!key.trim() || !!rangeError}
          onClick={() => void fetchHistory()}
        >
          이력 불러오기
        </button>
        <label className="enh-check">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          이 기기에 키 저장 (보스 자동 동기화와 같이 사용)
        </label>
      </fieldset>
      {rangeError && <p className="enh-warn">{rangeError}</p>}

      {rows && rows.length > 0 && (
        <div className="enh-review">
          <div className="enh-tabs" role="tablist" aria-label="강화 종류">
            {(['cube', 'starforce'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                role="tab"
                aria-selected={tab === kind}
                onClick={() => setTab(kind)}
              >
                {kind === 'cube' ? (
                  <CubeIcon cube="블랙" size={20} />
                ) : (
                  <Star size={18} aria-hidden />
                )}
                {kind === 'cube' ? '큐브' : '스타포스'}
              </button>
            ))}
          </div>
          {tab === 'cube' ? (
            <CubeLog rows={rows} icons={itemIcons} />
          ) : (
            <StarforceLog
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
          )}
          <h3 className="enh-days-title">기록에 반영할 메소</h3>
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
      {progress && (
        <div className="enh-progress">
          <div
            className="enh-progress-bar"
            role="progressbar"
            aria-label="강화 이력 불러오기"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
          >
            <span style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
          <small>
            {Math.round((progress.done / progress.total) * 100)}% · {progress.label}
          </small>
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
