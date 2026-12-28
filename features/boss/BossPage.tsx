'use client';
import Image from 'next/image';
import { PageHeading } from '@/components/ledger/PageHeading';
import { useState, useMemo, useCallback } from 'react';

import './boss.css';
import './boss-board.css';
import '@/components/ledger/ledger.css';
import type { BossDefinition, ItemDefinition, Character, Run } from '@/contracts/boss/state';
import { BookDialog } from '@/components/ledger/BookDialog';
import { Dialog } from '@/components/ledger/Dialog';
import { WeeklyLeftCard } from './WeeklyLeftCard';
import { useBossBook } from './useBossBook';
import { useBossSync } from './useBossSync';
import { BossDataMenu } from './BossDataMenu';
import { BossBoard } from './BossBoard';
import { CharacterDialog } from './CharacterDialog';
import { SchedulerDialog } from './SchedulerDialog';
import { RosterDialog, AddBossDialog } from './RosterDialog';
import { RunDialog } from './RunDialog';
import { UnsoldDialog } from './UnsoldDialog';
import { BossRecoveryDialog } from './BossRecoveryDialog';
import { applyPrices, countUnsold } from './unsold';
import { crystalIfAllCleared, dateKey, weekKey, money, sumRuns, summarizeRuns } from './model';

export function BossPage({
  catalog,
  items,
  rules,
}: {
  catalog: BossDefinition[];
  items: ItemDefinition[];
  rules: Record<string, string[]>;
}) {
  const book = useBossBook();
  const sync = useBossSync(book, catalog);
  const [date, setDate] = useState(dateKey()),
    [period, setPeriod] = useState<'week' | 'month'>('week');
  const [selected, setSelected] = useState(''),
    [dialog, setDialog] = useState(''),
    [runId, setRunId] = useState('');
  const [visible, setVisible] = useState<string[] | null>(null);
  const character =
    book.state.characters.find((c) => c.id === selected) || book.state.characters[0];
  const run = character?.runs.find((r) => r.id === runId);
  const all = useMemo(() => book.state.characters.flatMap((c) => c.runs), [book.state.characters]);
  const week = weekKey(date);
  const month = date.slice(0, 7);
  // 주간 카드는 주간 보스만 센다. 월간 보스(검은 마법사)는 월 수익에 들어간다.
  const weekRuns = useMemo(
    () => all.filter((r) => r.period === 'week' && weekKey(r.date) === week),
    [all, week],
  );
  const weekly = useMemo(() => summarizeRuns(weekRuns), [weekRuns]);
  const unsold = useMemo(() => countUnsold(book.state), [book.state]);
  const fullCrystal = useMemo(() => crystalIfAllCleared(weekRuns), [weekRuns]);
  const characterTotal = useMemo(
    () =>
      sumRuns(character?.runs.filter((r) => r.period === 'week' && weekKey(r.date) === week) || []),
    [character, week],
  );
  const monthTotal = useMemo(
    () => sumRuns(all.filter((r) => r.date.slice(0, 7) === month)),
    [all, month],
  );
  const shownCharacters = useMemo(
    () => book.state.characters.filter((c) => !visible || visible.includes(c.id)),
    [book.state.characters, visible],
  );
  const openRoster = useCallback((id: string) => {
    setSelected(id);
    setDialog('roster');
  }, []);
  const openManage = useCallback((id: string) => {
    setSelected(id);
    setDialog('manage');
  }, []);
  const openRun = useCallback((id: string, run: Run) => {
    setSelected(id);
    setRunId(run.id);
    setDialog('run');
  }, []);
  const close = () => setDialog('');
  function updateCharacter(c: Character) {
    return book.change({
      ...book.state,
      characters: book.state.characters.map((x) => (x.id === c.id ? c : x)),
    });
  }
  function shift(days: number) {
    const d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + days);
    setDate(dateKey(d));
  }
  function addRun(r: Run) {
    if (!character) return false;
    const same = character.runs.filter(
      (x) =>
        x.period === r.period &&
        (r.period === 'week'
          ? weekKey(x.date) === weekKey(r.date)
          : x.date.slice(0, 7) === r.date.slice(0, 7)),
    );
    if (same.some((x) => x.name === r.name) || (r.period === 'week' && same.length >= 12)) {
      book.setStatus('같은 주 보스는 중복 없이 12마리까지 선택하세요.');
      return false;
    }
    return updateCharacter({ ...character, runs: [...character.runs, r] });
  }
  const end = new Date(weekKey(date) + 'T12:00:00');
  end.setDate(end.getDate() + 6);
  return (
    <div className="boss-dashboard">
      <main>
        <PageHeading title="보스 정산">
          {book.name && (
            <button className="primary" disabled={book.busy} onClick={() => void book.save()}>
              저장
            </button>
          )}
          <button
            className={book.name ? undefined : 'primary'}
            disabled={book.busy}
            onClick={() => setDialog('book')}
          >
            {book.name ? book.name + ' · 기록장' : '기록장 열기'}
          </button>
        </PageHeading>
        <BossDataMenu book={book} onOpenBook={() => setDialog('book')} />
        <WeeklyLeftCard state={book.state} items={items} rules={rules} />
        <div className="sync-bar" aria-live="polite">
          {sync.hasKey ? (
            <>
              <span>
                {sync.syncing
                  ? '넥슨 클리어 기록 확인 중…'
                  : sync.lastSync
                    ? `클리어 동기화 ${syncTimeText(sync.lastSync)}`
                    : '클리어 동기화 전'}
                {sync.message && !sync.syncing ? ` · ${sync.message}` : ''}
              </span>
              <button
                className="quiet"
                disabled={sync.syncing || book.busy}
                onClick={() => void sync.sync(true)}
              >
                새로고침
              </button>
              {book.state.characters.some((c) => c.nexonId) && (
                <button
                  className="quiet"
                  disabled={sync.syncing || book.busy}
                  onClick={() => setDialog('recovery')}
                >
                  지난 기록 찾기
                </button>
              )}
            </>
          ) : (
            !!book.state.characters.some((c) => c.nexonId) && (
              <>
                <span>API 키를 연결하면 클리어 기록이 자동으로 갱신돼요.</span>
                <button className="quiet" onClick={() => setDialog('scheduler')}>
                  API 키 연결
                </button>
              </>
            )
          )}
        </div>
        <div className="week-toolbar">
          <div>
            <h2>
              {shortDate(weekKey(date))} ~ {shortDate(dateKey(end))}
            </h2>
          </div>
          <div className="week-nav">
            <button className="secondary" aria-label="이전 주" onClick={() => shift(-7)}>
              ←
            </button>
            <button className="secondary" onClick={() => setDate(dateKey())}>
              이번 주
            </button>
            <button className="secondary" aria-label="다음 주" onClick={() => shift(7)}>
              →
            </button>
          </div>
        </div>
        {(book.name || character) && (
          <section className="stats" aria-label="주간 수익 요약">
            <article className="week-hero">
              <span>주간 보스 · 이번 주 수익 / 전체 수익</span>
              {/* 전체 수익: 등록한 보스를 다 깨서 결정석을 다 먹었을 때 + 지금까지 얻은 물욕템 */}
              <strong className="week-split">
                <span>{money(weekly.total)}</span>
                <span>/ {money(fullCrystal + weekly.loot)} 메소</span>
              </strong>
              <div>
                결정석 {money(weekly.crystal)} + 물욕템 {money(weekly.loot)}
              </div>
            </article>
            <article>
              <span>{character?.name || '선택한 캐릭터'} · 이번 주</span>
              <strong>{money(characterTotal)} 메소</strong>
            </article>
            <article>
              <span>{Number(date.slice(5, 7))}월 수익</span>
              <strong>{money(monthTotal)} 메소</strong>
            </article>
          </section>
        )}
        <fieldset disabled={book.busy} className="boss-workspace">
          <div className="board-toolbar">
            <div>
              <h2>캐릭터</h2>
            </div>
            {!!book.state.characters.length && (
              <div className="sheet-actions">
                <button className="secondary" onClick={() => setDialog('filter')}>
                  표시 선택
                </button>
                <button className="primary" onClick={() => setDialog('scheduler')}>
                  ＋ API로 추가
                </button>
                <button className="quiet" onClick={() => setDialog('nickname')}>
                  닉네임으로 추가
                </button>
              </div>
            )}
          </div>
          <div className="board-subtoolbar">
            <div className="board-tabs">
              <button aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>
                주간 보스
              </button>
              <button aria-pressed={period === 'month'} onClick={() => setPeriod('month')}>
                월간 보스
              </button>
            </div>
            <label className="board-date">
              기록 기준일
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value || dateKey())}
              />
            </label>
          </div>
          {unsold > 0 && (
            <p className="unsold-line">
              판매가가 없는 물욕템 {unsold}건은 합계에서 빠져 있어요.
              <button className="secondary" onClick={() => setDialog('unsold')}>
                한꺼번에 입력
              </button>
            </p>
          )}
          <BossBoard
            catalog={catalog}
            onRoster={openRoster}
            characters={shownCharacters}
            date={date}
            period={period}
            onManage={openManage}
            onRun={openRun}
          />
          {!book.state.characters.length && (
            <div className="empty">
              <div className="boss-preview" aria-hidden="true">
                {['스우', '가디언 엔젤 슬라임', '루시드'].map((name) => {
                  const icon = catalog.find((b) => b.name === name)?.icon;
                  return (
                    icon && (
                      <Image key={name} src={icon} alt="" width={64} height={64} unoptimized />
                    )
                  );
                })}
              </div>
              <h3>내 캐릭터와 보스를 한눈에</h3>
              <p>게임 내 스케줄러에서 보스를 가져와 결정석과 물욕템 수익을 계산해 보세요.</p>
              <button className="primary" onClick={() => setDialog('scheduler')}>
                스케줄러에서 API로 캐릭터 추가
              </button>
              <details className="boss-add-alternatives">
                <summary>다른 방법으로 추가</summary>
                <div>
                  <button className="quiet" onClick={() => setDialog('nickname')}>
                    닉네임으로 추가
                  </button>
                </div>
              </details>
            </div>
          )}
          {!!book.state.characters.length && visible?.length === 0 && (
            <p className="empty">캐릭터 선택에서 표시할 캐릭터를 골라 주세요.</p>
          )}
        </fieldset>
        <footer>
          <p>
            결정석 기본값: 2026.09.17 공식 가격표 및 10월 변경 반영 · 인원과 아이템 판매가는 직접
            확인해 주세요.
          </p>
        </footer>
      </main>
      {dialog === 'book' && (
        <BookDialog
          onClose={close}
          onOpened={async () => {
            await book.load(true);
          }}
        />
      )}
      {dialog === 'scheduler' && (
        <SchedulerDialog
          targetDate={date}
          state={book.state}
          catalog={catalog}
          onClose={close}
          onApply={(s, d) => {
            if (book.change(s)) {
              setDate(d);
              setVisible(null);
              sync.markSynced();
            }
          }}
        />
      )}
      {dialog === 'nickname' && (
        <CharacterDialog
          onClose={close}
          onAdd={(c) => {
            const old = book.state.characters.find(
              (x) => x.name.toLowerCase() === c.name.toLowerCase(),
            );
            return book.change({
              ...book.state,
              characters: old
                ? book.state.characters.map((x) => (x === old ? { ...old, profile: c.profile } : x))
                : [...book.state.characters, c],
            });
          }}
        />
      )}
      {dialog === 'filter' && (
        <Dialog title="표시할 캐릭터 선택" onClose={close}>
          <p>표시만 바뀌며 기록은 삭제되지 않아요. 합계는 전체 캐릭터 기준입니다.</p>
          <div className="filter-actions">
            <button className="secondary" onClick={() => setVisible(null)}>
              전체 선택
            </button>
            <button className="quiet" onClick={() => setVisible([])}>
              전체 해제
            </button>
          </div>
          <div className="character-choices">
            {book.state.characters.map((c) => (
              <label className="character-choice" key={c.id}>
                <input
                  type="checkbox"
                  checked={!visible || visible.includes(c.id)}
                  onChange={(e) =>
                    setVisible(
                      e.target.checked
                        ? [...(visible || []), c.id]
                        : (visible || book.state.characters.map((c) => c.id)).filter(
                            (id) => id !== c.id,
                          ),
                    )
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
        </Dialog>
      )}
      {dialog === 'manage' && character && (
        <Dialog title={character.name + ' · 캐릭터 관리'} onClose={close}>
          <div className="manage-actions">
            <button className="primary" onClick={() => setDialog('scheduler')}>
              API · 스케줄러 가져오기
            </button>
            <button className="secondary" onClick={() => setDialog('roster')}>
              보스 구성 수정
            </button>
            {period === 'week' && (
              <button className="secondary" onClick={() => setDialog('add')}>
                개별 보스 추가
              </button>
            )}
            <button
              className="quiet"
              onClick={() => {
                const name = prompt('캐릭터 이름', character.name);
                if (name?.trim())
                  updateCharacter({
                    ...character,
                    name: name.trim().slice(0, 40),
                    profile: undefined,
                  });
              }}
            >
              이름 수정
            </button>
            <button
              className="quiet"
              onClick={() => {
                if (confirm(character.name + '의 보스 기록도 삭제할까요?')) {
                  book.change({
                    ...book.state,
                    characters: book.state.characters.filter((c) => c.id !== character.id),
                  });
                  close();
                }
              }}
            >
              캐릭터 삭제
            </button>
          </div>
        </Dialog>
      )}
      {dialog === 'roster' && character && (
        <RosterDialog
          character={character}
          catalog={catalog}
          date={date}
          period={period}
          saved={book.state.presets || []}
          onClose={close}
          onApply={(runs) => {
            const ok = updateCharacter({ ...character, runs });
            // 난이도를 바꿨을 수 있으니 넥슨 클리어 기록을 바로 다시 확인한다(10분 간격을 기다리지 않는다).
            if (ok && character.nexonId) setTimeout(() => void sync.sync(true), 0);
            return ok;
          }}
          onSavePreset={(name, selection) => {
            const old = book.state.presets || [];
            book.change({
              ...book.state,
              presets: [
                ...old.filter((p) => p.name !== name),
                { name: name.slice(0, 40), selection },
              ],
            });
          }}
        />
      )}
      {dialog === 'add' && (
        <AddBossDialog
          catalog={catalog.filter((b) => b.period === 'week')}
          linked={!!character?.nexonId}
          date={date}
          onAdd={(r) => {
            const ok = addRun(r);
            if (ok && character?.nexonId) setTimeout(() => void sync.sync(true), 0);
            return ok;
          }}
          onClose={close}
        />
      )}
      {dialog === 'recovery' && (
        <BossRecoveryDialog book={book} catalog={catalog} onClose={close} />
      )}
      {dialog === 'unsold' && (
        <UnsoldDialog
          state={book.state}
          onClose={close}
          onSave={(prices) => {
            // 창이 열려 있는 동안 동기화로 바뀐 기록을 덮어쓰지 않도록 최신 상태에 넣는다.
            const result = applyPrices(book.snapshot().state, prices);
            return result.applied === 0 || book.change(result.state);
          }}
        />
      )}
      {dialog === 'run' && run && character && (
        <RunDialog
          run={run}
          items={items}
          rules={rules}
          onClose={close}
          update={(r) =>
            updateCharacter({
              ...character,
              runs: character.runs.map((x) => (x.id === r.id ? r : x)),
            })
          }
          remove={() => {
            if (confirm('이 보스 기록을 삭제할까요?')) {
              updateCharacter({
                ...character,
                runs: character.runs.filter((x) => x.id !== run.id),
              });
              close();
            }
          }}
        />
      )}
    </div>
  );
}

function syncTimeText(time: number) {
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  const d = new Date(time);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 2026-11-12 → 11.12(목)
function shortDate(key: string) {
  const d = new Date(key + 'T12:00:00');
  return `${d.getMonth() + 1}.${d.getDate()}(${'일월화수목금토'[d.getDay()]})`;
}
