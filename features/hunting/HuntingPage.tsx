'use client';
import { NotebookPen } from 'lucide-react';
import { PageHeading } from '@/components/ledger/PageHeading';
import { useRef, useState } from 'react';

import './hunting.css';
import '@/components/ledger/ledger.css';
import { z } from 'zod';
import { ledgerRecordSchema } from '@/contracts/ledger/schema';
import type { LedgerRecord } from '@/contracts/ledger/request';
import { BookDialog } from '@/components/ledger/BookDialog';
import { downloadJson } from '@/lib/ledger/backup';
import { errorMessage } from '@/lib/ledger/api';
import { useHuntingBook } from './useHuntingBook';
import { Calendar } from './Calendar';
import { dateKey, latestRecord, money, reviewReasons, total, signed } from './model';
import { BatchDialog } from './BatchDialog';
import type { PairMode } from './batch-model';
import type { Photo } from './batch-photo';
import { FolderWatch } from './FolderWatch';
import { useScreenshotFolder } from './useScreenshotFolder';
import type { Region } from './ocr';
import { ScreenshotReader } from './ScreenshotReader';
type Values = Record<'bm' | 'am' | 'bf' | 'af', string>;
const empty: Values = { bm: '', am: '', bf: '', af: '' };
const MODE_KEY = 'maple-hunt-pair-mode';
function savedMode(): PairMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'chain' ? 'chain' : 'pairs';
  } catch {
    return 'pairs';
  }
}
export function HuntingPage() {
  const book = useHuntingBook();
  const [selected, setSelected] = useState(dateKey()),
    [month, setMonth] = useState(dateKey().slice(0, 7)),
    [date, setDate] = useState(dateKey());
  const [values, setValues] = useState<Values>(empty),
    [minutes, setMinutes] = useState(''),
    [memo, setMemo] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    // 스크린샷에서 읽은 숫자가 확실하지 않은 상태
    [uncertain, setUncertain] = useState(false),
    // 사냥 전 값을 직전 기록에서 가져온 상태
    [carried, setCarried] = useState(false),
    [showBook, setShowBook] = useState(false),
    // 여러 장 등록 창에 처음 넘길 사진 파일, 폴더에서 읽어 둔 사진, 수동 위치. null이면 창을 닫은 상태
    [batch, setBatch] = useState<{
      files: File[];
      initial: Photo[];
      regions: Region[] | null;
    } | null>(null),
    [mode, setMode] = useState(savedMode),
    // 스크린샷에서 숫자를 읽는 동안에는 입력칸과 저장을 잠근다.
    [reading, setReading] = useState(false),
    [readerKey, setReaderKey] = useState(0);
  const folder = useScreenshotFolder(batch !== null || showBook || reading);
  const [editing, setEditing] = useState<{ id: string; revision: number } | null>(null);
  const form = useRef<HTMLFormElement>(null),
    file = useRef<HTMLInputElement>(null);
  const rows = book.records.filter((r) => r.date.startsWith(month));
  const previous = editing ? null : latestRecord(book.records);
  const reasons = reviewReasons(values, uncertain);
  function carry(on: boolean) {
    setCarried(on);
    setConfirmed(false);
    setValues((v) => ({
      ...v,
      bm: on && previous ? BigInt(previous.am).toLocaleString('ko-KR') : '',
      bf: on && previous ? BigInt(previous.af).toLocaleString('ko-KR') : '',
    }));
  }
  function reset() {
    setEditing(null);
    setValues(empty);
    setMemo('');
    setMinutes('');
    setConfirmed(false);
    setUncertain(false);
    setCarried(false);
    setReaderKey((k) => k + 1);
    setReading(false);
  }
  function select(d: string) {
    setSelected(d);
    setDate(d);
  }
  function edit(r: LedgerRecord) {
    reset();
    setEditing({ id: r.id, revision: book.revision });
    setValues({ bm: r.bm, am: r.am, bf: r.bf, af: r.af });
    setDate(r.date);
    setMinutes(r.minutes ? String(r.minutes) : '');
    setMemo(r.memo);
    form.current?.scrollIntoView({ behavior: 'smooth' });
  }
  function difference(k: 'm' | 'f') {
    const b = values[k === 'm' ? 'bm' : 'bf'].replace(/,/g, ''),
      a = values[k === 'm' ? 'am' : 'af'].replace(/,/g, '');
    return /^\d{1,16}$/.test(b) && /^\d{1,16}$/.test(a) ? signed(BigInt(a) - BigInt(b)) : '—';
  }
  function openBatch(files: File[], initial: Photo[], regions: Region[] | null) {
    if (book.name) setBatch({ files, initial, regions });
    else {
      book.setStatus('여러 장 등록은 기록장을 연 뒤에 할 수 있어요.');
      setShowBook(true);
    }
  }
  function changeMode(next: PairMode) {
    setMode(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {}
  }
  async function saveHunts(added: LedgerRecord[], done: Photo[]) {
    if (!book.name) {
      book.setStatus('기록장을 열면 읽어 둔 사냥을 저장할 수 있어요.');
      setShowBook(true);
      return false;
    }
    if (!(await book.persist([...book.records, ...added]))) return false;
    const last = added.map((r) => r.date).sort()[added.length - 1];
    setSelected(last);
    setMonth(last.slice(0, 7));
    await folder.settle(done);
    return true;
  }
  async function restore(records: LedgerRecord[]) {
    const known = new Set(book.records.map((r) => r.id));
    const add = records.filter((r) => !known.has(r.id) && known.add(r.id));
    return book.persist([...book.records, ...add]);
  }
  return (
    <div className="hunting-page">
      <main>
        <PageHeading
          title="사냥 기록"
          description={
            book.name
              ? undefined
              : '사냥 전후 메소와 조각을 입력해 보세요. 기록장을 열면 달력에 저장할 수 있어요.'
          }
        >
          <button
            id="cloudStatus"
            className={book.name ? undefined : 'primary'}
            onClick={() => setShowBook(true)}
          >
            {book.name ? book.name + ' · 기록장' : '기록장 열기'}
          </button>
        </PageHeading>
        <p id="bookStatus" role="status">
          {book.status}
        </p>
        {book.name && (
          <div className="book-actions">
            <button className="text-btn" disabled={book.busy} onClick={() => void book.load()}>
              서버 새로고침
            </button>
            <button
              className="text-btn"
              disabled={book.busy}
              onClick={async () => {
                try {
                  const old = z
                    .array(ledgerRecordSchema)
                    .parse(JSON.parse(localStorage.getItem('maple-ledger-v1') || '[]'));
                  if (!old.length) {
                    book.setStatus('이 브라우저에 이전 기록이 없어요.');
                    return;
                  }
                  if (confirm('이 브라우저의 이전 기록을 가져올까요? 원본은 유지됩니다.'))
                    await restore(old);
                } catch (e) {
                  book.setStatus(errorMessage(e));
                }
              }}
            >
              이 브라우저의 이전 기록 가져오기
            </button>
            <button
              className="text-btn"
              disabled={book.busy}
              onClick={async () => {
                await book.close();
                reset();
              }}
            >
              기록장 닫기
            </button>
          </div>
        )}
        {book.name && (
          <section className="stats">
            <article>
              <span>선택한 달 · 메소 순증감</span>
              <strong>{signed(total(rows, 'm'))} 메소</strong>
            </article>
            <article>
              <span>솔 에르다 조각</span>
              <strong>{signed(total(rows, 'f'))} 개</strong>
            </article>
            <article>
              <span>사냥 기록</span>
              <strong>{rows.length} 회</strong>
              <small>기록한 날 {new Set(rows.map((r) => r.date)).size}일</small>
            </article>
          </section>
        )}
        <nav className="hunt-jumps" aria-label="사냥 화면 바로가기">
          <a href="#hunt-entry">사냥 기록 입력</a>
          <a href="#hunt-calendar">캘린더 보기</a>
        </nav>
        <div className="workspace">
          <section id="hunt-entry" className="panel entry">
            <div className="section-head">
              <h2>
                <NotebookPen size={19} aria-hidden="true" />
                {editing ? '사냥 기록 수정' : '새 사냥 기록'}
              </h2>
            </div>
            <form
              id="entryForm"
              ref={form}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!book.name) {
                  setShowBook(true);
                  return;
                }
                if (editing && editing.revision !== book.revision) {
                  book.setStatus(
                    '다른 기기의 변경을 불러왔어요. 입력 내용을 복사한 뒤 수정 버튼을 다시 눌러 주세요.',
                  );
                  return;
                }
                const data = ledgerRecordSchema.safeParse({
                  id: editing?.id || crypto.randomUUID(),
                  date,
                  bm: values.bm.replace(/,/g, ''),
                  am: values.am.replace(/,/g, ''),
                  bf: values.bf.replace(/,/g, ''),
                  af: values.af.replace(/,/g, ''),
                  memo: memo.trim(),
                  minutes: minutes ? Number(minutes) : null,
                });
                if (!data.success) {
                  book.setStatus('날짜·시간·메소·조각 입력값을 확인해 주세요.');
                  return;
                }
                if (
                  await book.persist(
                    editing
                      ? book.records.map((r) => (r.id === editing.id ? data.data : r))
                      : [...book.records, data.data],
                  )
                ) {
                  select(date);
                  setMonth(date.slice(0, 7));
                  reset();
                }
              }}
            >
              <div className="fields top-fields">
                <label>
                  기록 날짜
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
                <label>
                  사냥 시간 (분, 선택)
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={minutes}
                    placeholder="예: 60"
                    onChange={(e) => setMinutes(e.target.value)}
                  />
                </label>
              </div>
              <FolderWatch
                folder={folder}
                mode={mode}
                records={book.records}
                busy={book.busy}
                onSave={saveHunts}
                onReview={(photos) => openBatch([], photos, null)}
              />
              <ScreenshotReader
                key={readerKey}
                previous={
                  previous && {
                    date: previous.date,
                    meso: money(BigInt(previous.am)),
                    fragment: money(BigInt(previous.af)),
                  }
                }
                carried={carried}
                onCarry={carry}
                onUncertain={setUncertain}
                paused={batch !== null || showBook}
                onBatch={(files, regions) => openBatch(files, [], regions)}
                onRead={(next) => {
                  setValues((v) => ({ ...v, ...next }));
                  setConfirmed(false);
                }}
                onBusy={setReading}
              />
              {(['m', 'f'] as const).map((k) => (
                <section className="value-section" key={k}>
                  <div className="value-title">
                    <h3>{k === 'm' ? '메소' : '솔 에르다 조각'}</h3>
                    {k === 'f' && <span>기타 탭 첫 칸</span>}
                  </div>
                  <div className="fields">
                    {(['b', 'a'] as const).map((side) => {
                      const key =
                        side === 'b' ? (k === 'm' ? 'bm' : 'bf') : k === 'm' ? 'am' : 'af';
                      return (
                        <label key={key}>
                          {side === 'b' ? '사냥 전' : '사냥 후'}
                          <input
                            required
                            inputMode="numeric"
                            pattern="[0-9,]{1,22}"
                            disabled={reading}
                            value={values[key]}
                            onChange={(e) => {
                              setValues({ ...values, [key]: e.target.value });
                              setConfirmed(false);
                            }}
                            onBlur={() => {
                              const n = values[key].replace(/,/g, '');
                              if (/^\d{1,16}$/.test(n))
                                setValues((v) => ({
                                  ...v,
                                  [key]: BigInt(n).toLocaleString('ko-KR'),
                                }));
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                  <div className="delta">
                    {difference(k)} {k === 'm' ? '메소' : '개'}
                  </div>
                </section>
              ))}
              <label>
                메모
                <input
                  maxLength={200}
                  value={memo}
                  placeholder="사냥터, 획득 아이템 등"
                  onChange={(e) => setMemo(e.target.value)}
                />
              </label>
              {reasons.length > 0 && !reading && (
                <label className="confirm">
                  <input
                    type="checkbox"
                    required
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  <span>{reasons.join(' ')} 숫자를 확인했어요.</span>
                </label>
              )}
              <button id="save" className="primary" disabled={book.busy || reading}>
                {editing ? '수정한 기록 저장' : '확인하고 기록하기'}
                {(difference('m') !== '—' || difference('f') !== '—') && (
                  <span>
                    메소 {difference('m')} · 조각 {difference('f')}
                  </span>
                )}
              </button>
              {editing && (
                <button type="button" className="text-btn" onClick={reset}>
                  수정 취소
                </button>
              )}
            </form>
          </section>
          <Calendar
            showSummary={!!book.name}
            records={book.records}
            month={month}
            selected={selected}
            onMonth={setMonth}
            onSelect={select}
            onEdit={edit}
            onDelete={async (r) => {
              if (
                confirm('이 사냥 기록을 삭제할까요?') &&
                (await book.persist(book.records.filter((x) => x.id !== r.id)))
              ) {
                if (editing?.id === r.id) reset();
              }
            }}
          />
        </div>
        <div className="backup">
          <span>내 기록 보관함</span>
          <div>
            <button
              className="text-btn"
              onClick={() =>
                downloadJson(
                  { version: 1, records: book.records },
                  '메소저장소-' + dateKey() + '.json',
                )
              }
            >
              백업 ↓
            </button>
            <button className="text-btn" disabled={book.busy} onClick={() => file.current?.click()}>
              복원 ↑
            </button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              aria-label="백업 파일 선택"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  if (f.size > 5000000) throw Error('파일이 너무 커요.');
                  const data = z
                    .object({ version: z.literal(1), records: z.array(ledgerRecordSchema) })
                    .parse(JSON.parse((await f.text()).replace(/^\uFEFF/, '')));
                  await restore(data.records);
                } catch (e) {
                  book.setStatus(errorMessage(e));
                }
              }}
            />
          </div>
        </div>
      </main>
      {batch && (
        <BatchDialog
          files={batch.files}
          initial={batch.initial}
          mode={mode}
          onMode={changeMode}
          regions={batch.regions}
          records={book.records}
          busy={book.busy}
          status={book.status}
          onSave={saveHunts}
          onClose={() => setBatch(null)}
        />
      )}
      {showBook && (
        <BookDialog
          onClose={() => setShowBook(false)}
          onOpened={async () => {
            // 기록을 입력하다 기록장을 열어도 입력값은 남긴다. 수정 중이던 기록은 다른 기록장 것일 수 있어 새 기록으로 바꾼다.
            setEditing(null);
            // 이어 쓰던 값은 이전 기록장 것이라 비운다.
            if (carried) carry(false);
            await book.load();
            if (values.bm || values.am || values.bf || values.af || minutes || memo)
              book.setStatus('기록장을 열었어요. 입력한 내용은 그대로예요. 저장을 눌러 주세요.');
          }}
        />
      )}
    </div>
  );
}
