'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import './batch.css';
import { Dialog } from '@/components/ledger/Dialog';
import type { LedgerRecord } from '@/contracts/ledger/request';
import { errorMessage } from '@/lib/ledger/api';
import {
  pairMinutes,
  pairPhotos,
  pairReady,
  pairReasons,
  pairRecord,
  photoTime,
  type BatchPhoto,
  type PairMode,
} from './batch-model';
import { signed } from './model';
import { engine, isPicture, loadPicture, manualFields, type OcrEngine, type Region } from './ocr';

const MAX_PHOTOS = 40;
type Photo = BatchPhoto & {
  name: string;
  found: boolean;
  /** 확인용 작은 그림(전체 사진, 메소 칸, 조각 칸) */
  thumb: string;
  crops: { meso: string; fragment: string };
};

async function fingerprint(file: File) {
  const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('');
}
function thumbnail(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 240 / image.width);
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', 0.8);
}
async function readPhoto(ocr: OcrEngine, file: File, id: string, regions: Region[] | null) {
  const { image, url } = await loadPicture(file);
  try {
    const fields = regions ? manualFields(image, regions) : await ocr.detect(image);
    // 인벤토리가 없는 사진(레벨업 자동 촬영 등)은 숫자를 읽지 않고 뺀다.
    const found = !!(fields.meso || fields.fragment);
    const result = found ? await ocr.read(image, fields, () => {}) : null;
    const crop = (box: Region | null) => (box ? ocr.rawCrop(image, box).toDataURL() : '');
    const photo: Photo = {
      id,
      name: file.name,
      time: photoTime(file.name, file.lastModified),
      meso: result?.meso ?? '',
      fragment: result?.fragment ?? '',
      uncertain: !!result && (result.assisted || result.fragmentIssue !== null),
      excluded: !found,
      found,
      thumb: thumbnail(image),
      crops: { meso: crop(fields.meso), fragment: crop(fields.fragment) },
    };
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const two = (n: number) => String(n).padStart(2, '0');
const clock = (time: number) => {
  const d = new Date(time);
  return `${two(d.getMonth() + 1)}.${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
const comma = (v: string) => (/^\d{1,16}$/.test(v) ? BigInt(v).toLocaleString('ko-KR') : v);

/**
 * 스크린샷 여러 장을 한꺼번에 등록하는 창. 사진을 찍은 순서로 늘어놓고 짝지어 사냥 기록 여러 개를 만든다.
 * 사진은 브라우저 안에서만 읽고 저장하거나 서버로 보내지 않는다.
 */
export function BatchDialog({
  files,
  regions,
  records,
  busy,
  status,
  onSave,
  onClose,
}: {
  files: File[];
  /** 수동 위치를 쓰는 중이면 그 위치, 아니면 null(자동 탐지) */
  regions: Region[] | null;
  records: LedgerRecord[];
  busy: boolean;
  status: string;
  onSave: (records: LedgerRecord[]) => Promise<boolean>;
  onClose: () => void;
}) {
  const [photos, setPhotos] = useState<Photo[]>([]),
    [mode, setMode] = useState<PairMode>('pairs'),
    [progress, setProgress] = useState<{ done: number; total: number } | null>(null),
    [message, setMessage] = useState(''),
    [saveFailed, setSaveFailed] = useState(false);
  // 사용자가 직접 바꾼 저장 여부와 사냥 시간. 짝이나 숫자가 바뀌면 키가 달라져 처음 판단으로 돌아간다.
  const [chosen, setChosen] = useState<Record<string, boolean>>({}),
    [typedMinutes, setTypedMinutes] = useState<Record<string, string>>({});
  const mounted = useRef(true),
    waiting = useRef<File[]>([]),
    running = useRef(false),
    seen = useRef(new Set<string>());

  async function add(list: File[]) {
    const pictures = list.filter(isPicture);
    const notes = [];
    if (pictures.length < list.length) notes.push('사진이 아니거나 25MB가 넘는 파일은 뺐어요.');
    const room = MAX_PHOTOS - seen.current.size - waiting.current.length;
    if (pictures.length > room) notes.push(`한 번에 ${MAX_PHOTOS}장까지 넣을 수 있어요.`);
    waiting.current.push(...pictures.slice(0, Math.max(0, room)));
    setMessage(notes.join(' '));
    if (running.current || !waiting.current.length) return;
    running.current = true;
    let done = 0;
    try {
      setProgress({ done, total: waiting.current.length });
      const ocr = await engine();
      while (waiting.current.length && mounted.current) {
        const file = waiting.current.shift()!;
        setProgress({ done, total: done + 1 + waiting.current.length });
        try {
          const id = await fingerprint(file);
          if (seen.current.has(id)) notes.push(`${file.name}: 같은 사진이 이미 있어요.`);
          else {
            const photo = await readPhoto(ocr, file, id, regions);
            if (!mounted.current) return;
            seen.current.add(id);
            setPhotos((old) => [...old, photo].sort((a, b) => a.time - b.time));
          }
        } catch (e) {
          notes.push(`${file.name}: ${errorMessage(e)}`);
        }
        done++;
        if (mounted.current) setMessage(notes.join(' '));
      }
    } catch (e) {
      waiting.current = [];
      if (mounted.current) setMessage(errorMessage(e));
    } finally {
      running.current = false;
      if (mounted.current) setProgress(null);
    }
  }
  const addFiles = useRef(add);
  useEffect(() => {
    addFiles.current = add;
  });
  useEffect(() => {
    mounted.current = true;
    const timer = setTimeout(() => void addFiles.current(files), 0);
    const onPaste = (e: ClipboardEvent) => {
      const pasted = Array.from(e.clipboardData?.files ?? []);
      if (!pasted.length) return;
      e.preventDefault();
      void addFiles.current(pasted);
    };
    document.addEventListener('paste', onPaste);
    return () => {
      mounted.current = false;
      clearTimeout(timer);
      document.removeEventListener('paste', onPaste);
    };
  }, [files]);

  const change = (id: string, next: Partial<Photo>) =>
    setPhotos((old) => old.map((p) => (p.id === id ? { ...p, ...next } : p)));
  const moveUp = (index: number) =>
    setPhotos((old) => {
      const next = [...old];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next;
    });

  const { pairs, single } = pairPhotos(photos, mode);
  const hunts = pairs.map((pair) => {
    const { before, after } = pair;
    const ids = `${before.id}>${after.id}`;
    const key = [ids, before.meso, before.fragment, after.meso, after.fragment].join('|');
    const reasons = pairReasons(pair, records);
    const ready = pairReady(pair);
    const typed = typedMinutes[ids];
    const minutes = typed ?? String(pairMinutes(pair) ?? '');
    return {
      pair,
      ids,
      key,
      reasons,
      ready,
      minutes,
      minutesValid:
        minutes === '' ||
        (/^\d{1,4}$/.test(minutes) && Number(minutes) >= 1 && Number(minutes) <= 1440),
      save: ready && (chosen[key] ?? reasons.length === 0),
    };
  });
  const saving = hunts.filter((h) => h.save);
  const reading = progress !== null;

  function close() {
    if (busy) return;
    if (
      (hunts.length > 0 || reading) &&
      !confirm('아직 저장하지 않은 사냥이 있어요. 저장하지 않고 닫을까요?')
    )
      return;
    onClose();
  }
  async function save() {
    if (busy || reading || !saving.length) return;
    setSaveFailed(false);
    const added = saving.map((h) =>
      pairRecord(h.pair, crypto.randomUUID(), h.minutes ? Number(h.minutes) : null),
    );
    if (await onSave(added)) onClose();
    else if (mounted.current) setSaveFailed(true);
  }

  return (
    <Dialog title="스크린샷 여러 장 등록" onClose={close} className="hunt-batch">
      <label
        className="hunt-batch-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void add(Array.from(e.dataTransfer.files));
        }}
      >
        <b>사진 더 넣기</b>
        <span>여러 장 고르기 · 끌어 놓기 · Ctrl+V</span>
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          aria-label="스크린샷 여러 장 고르기"
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            e.target.value = '';
            void add(list);
          }}
        />
      </label>
      <p className="hunt-batch-status" role="status">
        {progress
          ? `사진 읽는 중… ${progress.done + 1} / ${progress.total}`
          : photos.length
            ? `사진 ${photos.length}장을 찍은 순서로 늘어놓았어요. 짝이 맞는지 확인해 주세요.`
            : '사냥 전·후 인벤토리를 찍은 사진을 넣어 주세요.'}
      </p>
      {message && <p role="alert">{message}</p>}
      {photos.length > 0 && (
        <>
          <fieldset className="hunt-batch-mode">
            <legend>사진을 어떻게 찍었나요?</legend>
            {(
              [
                ['pairs', '사냥마다 전·후 두 장씩'],
                ['chain', '이어서 사냥하며 한 장씩'],
              ] as const
            ).map(([value, text]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="hunt-batch-mode"
                  checked={mode === value}
                  onChange={() => setMode(value)}
                />
                {text}
              </label>
            ))}
          </fieldset>
          <h3>사진 {photos.length}장</h3>
          <ol className="hunt-batch-photos">
            {photos.map((photo, i) => (
              <li key={photo.id} data-excluded={photo.excluded}>
                <Image unoptimized src={photo.thumb} width={96} height={64} alt={photo.name} />
                <div className="hunt-batch-photo-info">
                  <b>{clock(photo.time)}</b>
                  <small>{photo.found ? photo.name : '인벤토리를 못 찾아 뺐어요.'}</small>
                </div>
                {!photo.excluded && (
                  <div className="hunt-batch-values">
                    {(['meso', 'fragment'] as const).map((k) => (
                      <label key={k}>
                        <span>{k === 'meso' ? '메소' : '조각'}</span>
                        {photo.crops[k] && (
                          <Image
                            unoptimized
                            src={photo.crops[k]}
                            width={k === 'meso' ? 130 : 62}
                            height={22}
                            alt={`사진에 찍힌 ${k === 'meso' ? '메소' : '조각'} 칸`}
                          />
                        )}
                        <input
                          inputMode="numeric"
                          aria-label={`${clock(photo.time)} 사진 ${k === 'meso' ? '메소' : '조각'}`}
                          aria-invalid={!photo[k]}
                          placeholder="직접 입력"
                          value={comma(photo[k])}
                          onChange={(e) => {
                            const value = e.target.value.replace(/,/g, '');
                            if (/^\d{0,16}$/.test(value))
                              change(photo.id, { [k]: value, uncertain: false });
                          }}
                        />
                      </label>
                    ))}
                  </div>
                )}
                <div className="hunt-batch-photo-actions">
                  {i > 0 && (
                    <button
                      type="button"
                      aria-label={`${clock(photo.time)} 사진을 앞으로 옮기기`}
                      onClick={() => moveUp(i)}
                    >
                      ↑
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => change(photo.id, { excluded: !photo.excluded })}
                  >
                    {photo.excluded ? '넣기' : '빼기'}
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <h3>만들 사냥 기록 {hunts.length}개</h3>
          {single && (
            <p className="hunt-batch-single">
              {clock(single.time)} 사진은 짝이 없어요. 사진을 더 넣거나 필요 없는 사진을 빼 주세요.
            </p>
          )}
          <ul className="hunt-batch-hunts">
            {hunts.map((h) => {
              const { before, after } = h.pair;
              return (
                <li key={h.ids} data-save={h.save}>
                  <label className="hunt-batch-pick">
                    <input
                      type="checkbox"
                      checked={h.save}
                      disabled={!h.ready}
                      onChange={(e) => setChosen((old) => ({ ...old, [h.key]: e.target.checked }))}
                    />
                    <b>
                      {clock(before.time)} → {clock(after.time)}
                    </b>
                  </label>
                  <span className="hunt-batch-gain">
                    {h.ready
                      ? `메소 ${signed(BigInt(after.meso) - BigInt(before.meso))} · 조각 ${signed(BigInt(after.fragment) - BigInt(before.fragment))}`
                      : '—'}
                  </span>
                  <label className="hunt-batch-minutes">
                    <input
                      inputMode="numeric"
                      aria-label={`${clock(before.time)} 사냥 시간(분)`}
                      aria-invalid={!h.minutesValid}
                      placeholder="선택"
                      value={h.minutes}
                      onChange={(e) =>
                        setTypedMinutes((old) => ({ ...old, [h.ids]: e.target.value.trim() }))
                      }
                    />
                    분
                  </label>
                  {h.reasons.length > 0 && <small>{h.reasons.join(' ')}</small>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="hunt-batch-foot">
        {saveFailed && <p role="alert">{status}</p>}
        <button
          type="button"
          className="primary"
          disabled={busy || reading || !saving.length || saving.some((h) => !h.minutesValid)}
          onClick={() => void save()}
        >
          {saving.length ? `사냥 ${saving.length}개 기록하기` : '저장할 사냥을 골라 주세요'}
        </button>
      </div>
    </Dialog>
  );
}
