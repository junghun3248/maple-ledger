'use client';
import { useState, useSyncExternalStore } from 'react';
import './folder-watch.css';
import type { LedgerRecord } from '@/contracts/ledger/request';
import {
  pairMinutes,
  pairPhotos,
  pairReasons,
  pairRecord,
  settledPhotos,
  type PairMode,
} from './batch-model';
import { clock, type Photo } from './batch-photo';
import { money, signed } from './model';
import type { useScreenshotFolder } from './useScreenshotFolder';

const never = () => () => {};
/** 스크린샷 폴더 연결 상태와, 새 사진으로 만든 사냥 기록 미리보기 */
export function FolderWatch({
  folder,
  mode,
  records,
  busy,
  onSave,
  onReview,
}: {
  folder: ReturnType<typeof useScreenshotFolder>;
  mode: PairMode;
  records: LedgerRecord[];
  busy: boolean;
  onSave: (records: LedgerRecord[], done: Photo[]) => Promise<boolean>;
  onReview: (photos: Photo[]) => void;
}) {
  // 폴더 고르기는 크롬·엣지 계열에만 있다. 없는 브라우저에는 이 칸을 보이지 않는다.
  const supported = useSyncExternalStore(
    never,
    () => 'showDirectoryPicker' in window,
    () => false,
  );
  const [saving, setSaving] = useState(false);
  const { state, photos } = folder;
  if (!supported || state === 'checking') return null;
  const { pairs, single } = pairPhotos(photos, mode);
  const hunts = pairs.map((pair) => ({
    pair,
    minutes: pairMinutes(pair),
    reasons: pairReasons(pair, records),
  }));
  const clean = hunts.length > 0 && hunts.every((h) => !h.reasons.length);
  async function save() {
    setSaving(true);
    await onSave(
      hunts.map((h) => pairRecord(h.pair, crypto.randomUUID(), h.minutes)),
      settledPhotos(photos, mode, pairs),
    );
    setSaving(false);
  }
  return (
    <section className="folder-watch" aria-label="스크린샷 폴더 연결">
      <div className="folder-watch-head">
        <div>
          <h3>스크린샷 폴더 연결</h3>
          <p>
            {state === 'on'
              ? `${folder.name} 폴더의 새 사진을 확인하고 있어요.`
              : state === 'ask'
                ? `${folder.name} 폴더를 다시 보려면 브라우저 허용이 필요해요.`
                : '한 번 연결하면 게임에서 찍기만 해도 새 인벤토리 사진을 찾아 읽어 줘요.'}
          </p>
        </div>
        <div className="folder-watch-actions">
          {state === 'off' && (
            <button type="button" onClick={() => void folder.connect()}>
              폴더 연결하기
            </button>
          )}
          {state === 'ask' && (
            <button type="button" onClick={() => void folder.allow()}>
              다시 허용하기
            </button>
          )}
          {state !== 'off' && (
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                if (confirm('폴더 연결을 끊을까요? 사진과 저장한 기록은 지워지지 않아요.'))
                  void folder.disconnect();
              }}
            >
              연결 끊기
            </button>
          )}
        </div>
      </div>
      {state === 'off' && (
        <small>
          게임이 스크린샷을 저장하는 폴더를 고르세요. 연결한 뒤에 찍은 사진만 읽고, 사진은 서버로
          보내지 않아요.
        </small>
      )}
      <p className="folder-watch-status" role="status">
        {folder.message ||
          (folder.waiting > 0
            ? `새 사진 읽는 중… ${folder.waiting}장 남음`
            : folder.skipped > 0
              ? `인벤토리가 안 보이는 사진 ${folder.skipped}장은 건너뛰었어요.`
              : '')}
      </p>
      {hunts.length > 0 && (
        <ul>
          {hunts.map(({ pair: { before, after }, minutes, reasons }) => (
            <li key={before.id + after.id}>
              <b>
                {clock(before.time)} → {clock(after.time)}
                {minutes !== null && ` · ${minutes}분`}
              </b>
              {(
                [
                  ['메소', 'meso'],
                  ['조각', 'fragment'],
                ] as const
              ).map(([label, k]) =>
                before[k] && after[k] ? (
                  <span key={k}>
                    {label} {money(BigInt(before[k]))} → {money(BigInt(after[k]))}{' '}
                    <strong>({signed(BigInt(after[k]) - BigInt(before[k]))})</strong>
                  </span>
                ) : null,
              )}
              {reasons.length > 0 && <small>{reasons.join(' ')}</small>}
            </li>
          ))}
        </ul>
      )}
      {single && (
        <p className="folder-watch-single">
          {clock(single.time)} 사진을 사냥 전으로 읽어 뒀어요. 사냥이 끝나고 한 장 더 찍으세요.
        </p>
      )}
      {photos.length > 0 && (
        <div className="folder-watch-actions">
          {clean && (
            <button
              type="button"
              className="folder-watch-save"
              disabled={busy || saving || folder.waiting > 0}
              onClick={() => void save()}
            >
              {hunts.length > 1 ? `사냥 ${hunts.length}개 확인하고 기록하기` : '확인하고 기록하기'}
            </button>
          )}
          <button type="button" disabled={busy || saving} onClick={() => onReview(photos)}>
            사진 보고 고치기
          </button>
          <button
            type="button"
            className="text-btn"
            disabled={busy || saving}
            onClick={() => {
              if (confirm('읽어 둔 사진을 목록에서 비울까요? 폴더의 사진 파일은 그대로 있어요.'))
                void folder.settle(photos);
            }}
          >
            목록 비우기
          </button>
        </div>
      )}
    </section>
  );
}
