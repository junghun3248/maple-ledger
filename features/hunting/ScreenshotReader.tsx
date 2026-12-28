'use client';
import { useEffect, useRef, useState } from 'react';
import './screenshot-reader.css';
import { CaptureGuide } from './CaptureGuide';
import Image from 'next/image';
import {
  engine,
  defaults,
  loadPicture,
  manualFields,
  REGIONS_KEY,
  savedRegions,
  type Fields,
  type Region,
} from './ocr';
import { errorMessage } from '@/lib/ledger/api';
type Side = 'b' | 'a';
/**
 * 스크린샷 입력. 사냥 전·후 스크린샷에서 메소와 솔 에르다 조각을 읽어 입력칸을 채운다.
 * 사진은 브라우저 안에서만 읽고 저장하거나 서버로 보내지 않는다.
 */
type Picture = { image: HTMLImageElement; fields?: Fields };
export function ScreenshotReader({
  previous,
  carried,
  onCarry,
  onRead,
  onBusy,
  onUncertain,
  onBatch,
  paused,
}: {
  /** 직전 기록의 사냥 후 값. 없으면 이어서 쓰기 버튼을 숨긴다. */
  previous: { date: string; meso: string; fragment: string } | null;
  /** 사냥 전 값을 직전 기록에서 가져온 상태. 사냥 후 사진 한 장만 읽는다. */
  carried: boolean;
  onCarry: (value: boolean) => void;
  onRead: (values: Partial<Record<'bm' | 'am' | 'bf' | 'af', string>>) => void;
  onBusy: (value: boolean) => void;
  /** 읽은 숫자를 사용자가 한 번 더 확인해야 하는지 알린다. */
  onUncertain: (value: boolean) => void;
  /** 사진이 여러 장이면 여러 장 등록 창으로 넘긴다. 수동 위치를 쓰는 중이면 그 위치도 넘긴다. */
  onBatch: (files: File[], regions: Region[] | null) => void;
  /** 여러 장 등록 창이 열려 있어 붙여 넣기를 받지 않는 상태 */
  paused: boolean;
}) {
  const [pictures, setPictures] = useState<Partial<Record<Side, Picture>>>({}),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(''),
    [manual, setManual] = useState(false);
  const [regions, setRegions] = useState<Region[]>(savedRegions);
  const urls = useRef<string[]>([]),
    mounted = useRef(true),
    running = useRef(false);
  useEffect(() => {
    const owned = urls.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      owned.forEach(URL.revokeObjectURL);
    };
  }, []);
  async function recognize(next = pictures, afterOnly = carried) {
    if (running.current || !next.a || !(afterOnly || next.b)) return;
    running.current = true;
    setBusy(true);
    onBusy(true);
    onUncertain(true);
    onRead(afterOnly ? { am: '', af: '' } : { bm: '', am: '', bf: '', af: '' });
    try {
      const ocr = await engine();
      let uncertain = false,
        assisted = false;
      for (const k of afterOnly ? (['a'] as const) : (['b', 'a'] as const)) {
        if (!mounted.current) return;
        const p = next[k];
        if (!p) continue;
        const fields = manual ? manualFields(p.image, regions) : await ocr.detect(p.image);
        next = { ...next, [k]: { ...p, fields } };
        setPictures(next);
        const result = await ocr.read(p.image, fields, (text) => {
          if (mounted.current) setStatus((k === 'b' ? '사냥 전' : '사냥 후') + ' · ' + text);
        });
        if (!mounted.current) return;
        uncertain ||=
          result.fragmentIssue !== null || result.meso === null || result.fragment === null;
        assisted ||= result.assisted;
        onRead(
          k === 'b'
            ? { bm: result.meso ?? '', bf: result.fragment ?? '' }
            : { am: result.meso ?? '', af: result.fragment ?? '' },
        );
      }
      onUncertain(uncertain || assisted);
      setStatus(
        uncertain
          ? '불확실한 칸은 비웠어요. 확대 사진을 보고 직접 확인해 주세요.'
          : assisted
            ? '조각 수가 조금 불확실해요. 확대 사진과 비교해 주세요.'
            : '인식 완료 · 사진과 비교 후 저장하세요.',
      );
    } catch (e) {
      if (mounted.current) setStatus(errorMessage(e));
      if (window.MapleOCR) await window.MapleOCR.resetWorkers();
    } finally {
      running.current = false;
      if (mounted.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  }
  async function upload(k: Side, file?: File) {
    if (!file || running.current) return;
    try {
      const { image, url } = await loadPicture(file);
      if (!mounted.current) {
        URL.revokeObjectURL(url);
        return;
      }
      urls.current.push(url);
      const next = { ...pictures, [k]: { image } };
      // 사냥 전 사진을 넣으면 직전 기록 대신 그 사진을 쓴다.
      const afterOnly = carried && k === 'a';
      if (carried && !afterOnly) onCarry(false);
      setPictures(next);
      onRead(k === 'b' ? { bm: '', bf: '' } : { am: '', af: '' });
      await recognize(next, afterOnly);
    } catch (e) {
      setStatus(errorMessage(e));
    }
  }
  function carry() {
    if (running.current) return;
    onCarry(!carried);
    if (carried) return;
    // 이미 넣어 둔 사냥 후 사진이 있으면 바로 읽는다.
    const next = pictures.a ? { a: pictures.a } : {};
    setPictures(next);
    void recognize(next, true);
  }
  // Ctrl+V로 붙여 넣은 스크린샷은 사냥 전이 비어 있으면 사냥 전, 아니면(직전 기록을 이어 쓸 때 포함) 사냥 후 칸에 넣는다.
  const openBatch = (files: File[]) => {
    if (!running.current) onBatch(files, manual ? regions : null);
  };
  const pasteInto = useRef<(files: File[]) => void>(() => {});
  useEffect(() => {
    pasteInto.current = (files) => {
      if (files.length > 1) {
        openBatch(files);
        return;
      }
      const [file] = files;
      const side: Side = pictures.b || carried ? 'a' : 'b';
      setStatus((side === 'b' ? '사냥 전' : '사냥 후') + ' 칸에 붙여 넣었어요.');
      void upload(side, file);
    };
  });
  useEffect(() => {
    if (paused) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      );
      // 숫자 입력칸에 글자를 붙여 넣는 것은 그대로 두고, 그림이 있을 때만 가로챈다.
      if (!files.length) return;
      e.preventDefault();
      pasteInto.current(files);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [paused]);
  function setRegion(i: number, key: keyof Region, value: number) {
    if (
      !Number.isInteger(value) ||
      value < (key === 'x' || key === 'y' ? 0 : 1) ||
      value > (key === 'y' || key === 'h' ? 1080 : 1920)
    )
      return;
    const next = regions.map((r, index) => (index === i ? { ...r, [key]: value } : r));
    setRegions(next);
    try {
      localStorage.setItem(REGIONS_KEY, JSON.stringify(next));
    } catch {
      setStatus('위치 설정을 저장하지 못했어요.');
    }
  }
  return (
    <section className="screenshot-reader" aria-label="스크린샷으로 입력">
      <h3>스크린샷으로 입력</h3>
      <CaptureGuide />
      {previous && (
        <div className="carry-over">
          <button
            type="button"
            className="secondary"
            aria-pressed={carried}
            disabled={busy}
            onClick={carry}
          >
            {carried ? '이어서 쓰기 취소' : '직전 기록에서 이어서 쓰기'}
          </button>
          <small>
            {carried
              ? '사냥 후 사진 한 장만 넣으면 돼요. 사냥 사이에 메소를 쓰거나 받았다면 사냥 전 사진을 새로 넣어 주세요.'
              : `${previous.date.slice(5).replace('-', '.')} 기록의 사냥 후 값 · 메소 ${previous.meso} · 조각 ${previous.fragment}개`}
          </small>
        </div>
      )}
      <div className="uploads">
        {(['b', 'a'] as const).map((k) => (
          <label
            className="upload"
            key={k}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const files = Array.from(e.dataTransfer.files);
              if (files.length > 1) openBatch(files);
              else void upload(k, files[0]);
            }}
          >
            <span>{k === 'b' ? '01 · 사냥 전' : '02 · 사냥 후'}</span>
            {pictures[k] ? (
              <Image
                unoptimized
                src={pictures[k].image.src}
                width={180}
                height={100}
                alt={(k === 'b' ? '사냥 전' : '사냥 후') + ' 스크린샷'}
              />
            ) : k === 'b' && carried && previous ? (
              <em>
                직전 기록 값
                <br />
                메소 {previous.meso}
                <br />
                조각 {previous.fragment}개
              </em>
            ) : (
              <b>＋</b>
            )}
            <small>클릭 · 끌어 놓기 · Ctrl+V</small>
            <input
              type="file"
              disabled={busy}
              accept="image/png,image/jpeg,image/webp"
              aria-label={(k === 'b' ? '사냥 전' : '사냥 후') + ' 사진'}
              onChange={(e) => void upload(k, e.target.files?.[0])}
            />
          </label>
        ))}
      </div>
      <div className="recognition">
        <button
          className="secondary"
          type="button"
          disabled={busy}
          onClick={() => void recognize()}
        >
          ✧ 사진에서 숫자 읽기
        </button>
        <button className="secondary" type="button" disabled={busy} onClick={() => openBatch([])}>
          여러 장 한꺼번에 등록
        </button>
        <span role="status">{status}</span>
      </div>
      <details>
        <summary>인벤토리 자동 탐지 / 수동 위치 조정</summary>
        <p>
          동전 옆 메소 금액과 첫 칸 솔 에르다 조각 수량을 찾습니다. 인식이 어려우면 위치를
          조정하거나 직접 입력하세요.
        </p>
        <label>
          <input
            type="checkbox"
            checked={manual}
            disabled={busy}
            onChange={(e) => setManual(e.target.checked)}
          />{' '}
          수동 위치 사용
        </label>
        <div id="regionInputs">
          <div>
            <span>1920×1080 기준</span>
            {['X', 'Y', '폭', '높이'].map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
          {regions.map((r, i) => (
            <div key={i}>
              <span>{['메소 억', '메소 만', '메소 끝자리', '조각 첫 칸'][i]}</span>
              {(['x', 'y', 'w', 'h'] as const).map((k) => (
                <input
                  key={k}
                  type="number"
                  disabled={busy}
                  value={r[k]}
                  aria-label={`${i + 1}번 영역 ${k}`}
                  onChange={(e) => setRegion(i, k, Number(e.target.value))}
                />
              ))}
            </div>
          ))}
        </div>
        <button
          className="text-btn"
          type="button"
          disabled={busy}
          onClick={() => {
            setRegions(defaults.map((r) => ({ ...r })));
            try {
              localStorage.removeItem(REGIONS_KEY);
            } catch {}
          }}
        >
          기본 위치로 되돌리기
        </button>
      </details>
      <div id="cropPreviews" className="crop-previews">
        {(['b', 'a'] as const).map((k) => {
          const p = pictures[k];
          return p ? (
            <CropPreview
              key={k}
              picture={p}
              fields={manual ? manualFields(p.image, regions) : p.fields}
              label={k === 'b' ? '사냥 전' : '사냥 후'}
            />
          ) : null;
        })}
      </div>
    </section>
  );
}
function CropPreview({
  picture,
  fields,
  label,
}: {
  picture: Picture;
  fields?: Fields;
  label: string;
}) {
  const meso = useRef<HTMLCanvasElement>(null),
    fragment = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    for (const [key, ref] of [
      ['meso', meso],
      ['fragment', fragment],
    ] as const) {
      const canvas = ref.current,
        box = fields?.[key];
      if (!canvas) continue;
      const context = canvas.getContext('2d');
      if (!context) continue;
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (!box) continue;
      canvas.width = Math.max(1, Math.round(box.w * 3));
      canvas.height = Math.max(1, Math.round(box.h * 3));
      context.imageSmoothingEnabled = false;
      context.drawImage(
        picture.image,
        box.x,
        box.y,
        box.w,
        box.h,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    }
  }, [picture, fields]);
  return (
    <div>
      <b>{label} · 인식 영역</b>
      <span>동전 옆 메소{!fields?.meso && ' · 아직 찾지 못했어요'}</span>
      <canvas hidden={!fields?.meso} ref={meso} />
      <span>솔 에르다 조각 수량{!fields?.fragment && ' · 아직 찾지 못했어요'}</span>
      <canvas hidden={!fields?.fragment} ref={fragment} />
    </div>
  );
}
