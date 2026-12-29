'use client';
import { useState, useEffect, useRef } from 'react';
import {
  earliestReset,
  enhancementLevelResponseSchema,
  enhancementResponseSchema,
  type EnhancementRow,
} from '@/contracts/ledger/enhancement-schema';
import { historyRange, shiftDay } from './enhancement-range';
import { NEXON_KEY_STORAGE } from '@/features/boss/auto-sync';
import { ledgerRequest, errorMessage } from '@/lib/ledger/api';
import { koreaDate } from '@/lib/ledger/korea-date';
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const kindLabels = { starforce: '스타포스', potential: '잠재능력', cube: '큐브' };

export function EnhancementQuery({
  working,
  disabled,
  setLoading,
  setRows,
  setMessage,
  onLoaded,
}: {
  working: boolean;
  disabled: boolean;
  setLoading: (v: boolean) => void;
  setRows: (v: null) => void;
  setMessage: (v: string) => void;
  onLoaded: (
    rows: EnhancementRow[],
    levels: Record<string, number>,
    icons: Record<string, string>,
  ) => void;
}) {
  const today = koreaDate();
  const earliest = earliestReset(today);
  const [preset, setPreset] = useState(7);
  const active = useRef<AbortController | null>(null);
  const [key, setKey] = useState('');
  const [remember, setRemember] = useState(false);
  const [from, setFrom] = useState(() => shiftDay(today, -6));
  const [to, setTo] = useState(today);
  // 이력 불러오기 진행률: 날짜×종류 단계 + 장비 레벨 확인 1단계
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(
    null,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setKey(localStorage.getItem(NEXON_KEY_STORAGE) || '');
      } catch {}
    }, 0);

    return () => {
      clearTimeout(timer);
      active.current?.abort();
      active.current = null;
    };
  }, []);
  const {
    requests,
    error: rangeError,
    days,
  } = historyRange(preset ? shiftDay(today, 1 - preset) : from, preset ? today : to, today);
  async function fetchHistory() {
    const apiKey = key.trim();
    if (working || disabled || rangeError || !apiKey) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setLoading(true);
    setRows(null);
    setMessage('');
    try {
      const all: EnhancementRow[] = [];
      // 페이지가 겹쳐 같은 이력이 두 번 와도 한 번만 센다.
      const ids = new Set<string>();
      let calls = 0;
      let done = 0;
      const total = requests.length + 1;
      for (const { date, kind } of requests) {
        let cursor = '';
        const seen = new Set<string>();
        const label = `${date.slice(5).replace('-', '.')} ${kindLabels[kind]}`;
        setProgress({ done, total, label: `${label} 확인 중 · ${all.length}건 찾음` });
        do {
          if (calls++) await pause(700);
          signal.throwIfAborted();
          const page = enhancementResponseSchema.parse(
            await ledgerRequest('enhancement-history', { key: apiKey, date, kind, cursor }, signal),
          );
          for (const row of page.rows) {
            const id = `${row.kind}:${row.id}`;
            if (ids.has(id)) continue;
            ids.add(id);
            all.push(row);
          }
          if (page.cursor && seen.has(page.cursor))
            throw Error('같은 이력이 반복돼 조회를 멈췄어요. 아직 저장하지 않았어요.');
          seen.add(page.cursor);
          cursor = page.cursor;
          setProgress({ done, total, label: `${label} 확인 중 · ${all.length}건 찾음` });
        } while (cursor);
        done++;
      }
      setProgress({ done, total, label: `장비 정보 확인 중 · ${all.length}건 찾음` });

      // 장비 그림과 스타포스 장비 레벨은 현재 장착 장비에서 자동으로 찾는다. 못 찾은 장비만 직접 입력한다.
      const characters = [...new Set(all.map((r) => r.character))].filter(Boolean).slice(0, 10);
      let equipment = { levels: {}, icons: {} };
      if (characters.length) {
        await pause(700);
        signal.throwIfAborted();
        try {
          equipment = enhancementLevelResponseSchema.parse(
            await ledgerRequest('enhancement-levels', { key: apiKey, characters }, signal),
          );
        } catch {}
      }
      signal.throwIfAborted();
      if (remember)
        try {
          localStorage.setItem(NEXON_KEY_STORAGE, apiKey);
        } catch {}
      onLoaded(all, equipment.levels, equipment.icons);
      setMessage(all.length ? `${all.length}건을 찾았어요.` : '이 기간에 강화 이력이 없어요.');
    } catch (e) {
      if (active.current === controller)
        setMessage(signal.aborted ? '조회를 취소했어요. 저장된 내용은 없어요.' : errorMessage(e));
    } finally {
      if (active.current === controller) {
        active.current = null;
        setLoading(false);
        setProgress(null);
      }
    }
  }

  return (
    <>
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
        <div className="enh-presets" role="group" aria-label="조회 기간">
          {[7, 30, 90, 0].map((n) => (
            <button type="button" key={n} aria-pressed={preset === n} onClick={() => setPreset(n)}>
              {n ? '최근 ' + n + '일' : '직접 고르기'}
            </button>
          ))}
        </div>
        {!preset && (
          <>
            <label>
              시작일
              <input
                type="date"
                min={earliest}
                max={today}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label>
              종료일
              <input
                type="date"
                min={earliest}
                max={today}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </>
        )}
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
      {days >= 90 && !rangeError && (
        <p className="enh-note">90일 이상 조회하면 몇 분 걸릴 수 있어요.</p>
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
          <button type="button" onClick={() => active.current?.abort()}>
            조회 취소
          </button>
        </div>
      )}
    </>
  );
}
