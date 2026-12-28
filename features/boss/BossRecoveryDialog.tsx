'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import type { BossDefinition } from '@/contracts/boss/state';
import { schedulerSchema } from '@/contracts/boss/nexon';
import { Dialog } from '@/components/ledger/Dialog';
import { errorMessage, ledgerRequest } from '@/lib/ledger/api';
import { koreaDate } from '@/lib/ledger/korea-date';
import { NEXON_KEY_STORAGE, syncTargets } from './auto-sync';
import {
  applyRecovery,
  collectPast,
  recoveryRows,
  requestDelay,
  type PastResponse,
  type PastSnapshot,
} from './boss-recovery';
import { money, settle } from './model';
import type { useBossBook } from './useBossBook';
import './boss-recovery.css';

const responseSchema = z.object({
  results: z.array(schedulerSchema.extend({ status: z.number().optional() })),
});

const day = (key: string) => key.slice(5).replace('-', '.');
function cycleText(period: 'week' | 'month', cycle: string) {
  if (period === 'month') return `${Number(cycle.slice(5))}월 월간 보스`;
  const end = new Date(Date.parse(cycle) + 6 * 86400000).toISOString().slice(0, 10);
  return `${day(cycle)} ~ ${day(end)} 주간 보스`;
}

/** 지난 2주 동안 정산표에서 빠진 보스 클리어를 넥슨에서 찾아, 고른 것만 넣는다. */
export function BossRecoveryDialog({
  book,
  catalog,
  onClose,
}: {
  book: ReturnType<typeof useBossBook>;
  catalog: BossDefinition[];
  onClose: () => void;
}) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [snapshots, setSnapshots] = useState<PastSnapshot[] | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState('');
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  const { rows, kept } = useMemo(
    () => (snapshots ? recoveryRows(book.state, snapshots, catalog) : { rows: [], kept: [] }),
    [book.state, snapshots, catalog],
  );
  const chosen = rows.filter((row) => !excluded.has(row.key));
  const total = chosen.reduce((sum, row) => sum + settle(row.run).crystal, 0n);
  const groups = [...new Set(rows.map((row) => row.period + '|' + row.cycle))].map((id) => ({
    id,
    rows: rows.filter((row) => row.period + '|' + row.cycle === id),
  }));

  async function find() {
    const apiKey = localStorage.getItem(NEXON_KEY_STORAGE)?.trim() || '';
    if (!apiKey) {
      setError('API 키를 먼저 연결해 주세요.');
      return;
    }
    const { state } = book.snapshot();
    const sent: number[] = [];
    setError('');
    setProgress({ done: 0, total: 1 });
    const request = async (date: string, ocids: string[]): Promise<PastResponse[]> => {
      const wait = requestDelay(sent, Date.now());
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      // 창을 닫으면 남은 조회를 보내지 않는다.
      if (closed.current) return ocids.map((ocid) => ({ ocid, error: '취소했어요.' }));
      sent.push(Date.now());
      try {
        const data = await ledgerRequest('nexon-schedulers', { apiKey, ocids, date });
        return responseSchema.parse(data).results;
      } catch (e) {
        return ocids.map((ocid) => ({ ocid, error: errorMessage(e) }));
      }
    };
    const result = await collectPast(syncTargets(state), koreaDate(), request, (done, all) => {
      if (!closed.current) setProgress({ done, total: all });
    });
    if (closed.current) return;
    setFailed(
      [...result.failed].map(([ocid, message]) => {
        const name = state.characters.find((c) => c.nexonId === ocid)?.name || '캐릭터';
        return `${name}: ${message}`;
      }),
    );
    setSnapshots(result.snapshots);
    setProgress(null);
  }
  function toggle(keys: string[], include: boolean) {
    const next = new Set(excluded);
    for (const key of keys) {
      if (include) next.delete(key);
      else next.add(key);
    }
    setExcluded(next);
  }
  function apply() {
    if (!snapshots) return;
    // 창이 열려 있는 동안 바뀐 기록을 덮어쓰지 않도록 최신 정산표와 다시 비교한다.
    const keys = new Set(chosen.map((row) => row.key));
    const result = applyRecovery(book.snapshot().state, snapshots, catalog, keys);
    if (result && (result.applied === 0 || book.change(result.state))) onClose();
    else setError('저장할 수 있는 보스 기록 수를 넘어요. 넣을 보스를 줄여 주세요.');
  }

  return (
    <Dialog title="지난 기록 찾기" onClose={onClose} className="recovery">
      {!snapshots && (
        <>
          <p className="recovery-note">
            지난 2주 동안 깼는데 정산표에 빠진 보스를 넥슨에서 찾아요. 이번 주 기록은 ‘새로고침’으로
            갱신돼요.
          </p>
          <ul className="recovery-guide">
            <li>게임 스케줄러에 등록한 보스만 찾을 수 있어요.</li>
            <li>찾은 뒤 넣을 보스를 고를 수 있고, 직접 바꾼 기록은 그대로 둬요.</li>
          </ul>
          {progress ? (
            <div role="status" className="recovery-progress">
              <progress max={progress.total} value={progress.done} aria-label="지난 기록 조회" />
              지난 날짜를 하루씩 확인하고 있어요. 캐릭터가 많으면 몇 분 걸릴 수 있어요.
            </div>
          ) : (
            <button type="button" className="primary" onClick={() => void find()}>
              찾기
            </button>
          )}
        </>
      )}
      {snapshots && !rows.length && (
        <p>
          {snapshots.length
            ? '확인한 기록에서는 빠진 보스가 없어요.'
            : '지난 2주의 접속 기록을 넥슨에서 찾지 못했어요.'}
        </p>
      )}
      {!!failed.length && (
        <div className="recovery-failed" role="alert">
          <b>다 확인하지 못한 캐릭터가 있어요</b>
          <ul>
            {failed.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </div>
      )}
      {groups.map((group) => {
        const keys = group.rows.map((row) => row.key);
        const { period, cycle } = group.rows[0];
        return (
          <section key={group.id}>
            <label className="recovery-cycle">
              <input
                type="checkbox"
                checked={keys.every((key) => !excluded.has(key))}
                onChange={(e) => toggle(keys, e.target.checked)}
              />
              <h3>{cycleText(period, cycle)}</h3>
              <small>{keys.length}개</small>
            </label>
            <ul className="recovery-rows">
              {group.rows.map((row) => (
                <li key={row.key}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!excluded.has(row.key)}
                      onChange={(e) => toggle([row.key], e.target.checked)}
                    />
                    <span>
                      <b>{row.character}</b> {row.run.name} {row.run.difficulty}
                      <small>
                        {row.kind === 'add' ? '새로 추가' : '클리어로 변경'} · {row.run.party}인 ·{' '}
                        {day(row.run.date)}
                      </small>
                    </span>
                    <span className="recovery-share">{money(settle(row.run).crystal)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!!kept.length && (
        <details className="recovery-kept">
          <summary>그대로 둔 기록 {kept.length}개</summary>
          <ul>
            {kept.map((row) => (
              <li key={row.key}>
                {row.character} · {cycleText(row.period, row.cycle)} · {row.name} {row.difficulty}:{' '}
                {row.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      {!!rows.length && (
        <>
          <p className="recovery-note">
            새로 추가하는 보스는 지금 결정석 가격으로 계산해요. 파티 인원은 같은 보스의 예전 기록을
            따르고, 없으면 1인으로 넣어요. 날짜는 그 주(달)에 마지막으로 접속한 날이에요. 넣은 뒤
            보스를 눌러 고칠 수 있어요.
          </p>
          <div className="recovery-foot">
            {error && <p role="alert">{error}</p>}
            <button type="button" className="primary" disabled={!chosen.length} onClick={apply}>
              {chosen.length
                ? `${chosen.length}개 넣기 · 내 몫 ${money(total)} 메소`
                : '넣을 보스를 골라 주세요'}
            </button>
          </div>
        </>
      )}
      {!rows.length && error && <p role="alert">{error}</p>}
    </Dialog>
  );
}
