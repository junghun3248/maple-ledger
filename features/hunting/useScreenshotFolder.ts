'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/lib/ledger/api';
import { MAX_PHOTOS } from './batch-model';
import { fingerprint, readPhoto, type Photo } from './batch-photo';
import { fileKey, isPictureName, judgeFile, oldByName, pruneHandled } from './folder-model';
import {
  loadLink,
  removeLink,
  saveLink,
  type FolderLink,
  type ScreenshotFolder,
} from './folder-store';
import { engine } from './ocr';

const SCAN_MS = 5000;
const TRIES = 3;
/** checking: 확인 중, off: 연결 안 함, ask: 브라우저 허용이 다시 필요, on: 새 사진 확인 중 */
export type FolderState = 'checking' | 'off' | 'ask' | 'on';
const isError = (e: unknown, name: string) => e instanceof DOMException && e.name === name;

/**
 * 연결한 스크린샷 폴더에서 새 인벤토리 사진을 찾아 숫자를 읽어 둔다.
 * 게임이 느려지지 않도록 이 화면이 보일 때만 확인하고 한 장씩 읽는다.
 * paused면(다른 입력을 읽거나 창이 열려 있으면) 새 사진을 읽지 않는다.
 */
export function useScreenshotFolder(paused: boolean) {
  const [state, setState] = useState<FolderState>('checking'),
    [name, setName] = useState(''),
    [photos, setPhotos] = useState<Photo[]>([]),
    [waiting, setWaiting] = useState(0),
    [skipped, setSkipped] = useState(0),
    [message, setMessage] = useState('');
  const mounted = useRef(true),
    pausedNow = useRef(paused),
    scanning = useRef(false),
    held = useRef<Photo[]>([]),
    // 다시 열어 볼 필요가 없는 파일 이름과, 읽기에 실패한 횟수
    decided = useRef(new Set<string>()),
    failures = useRef(new Map<string, number>()),
    writes = useRef<Promise<unknown>>(Promise.resolve()),
    // 연결을 바꾸거나 끊으면 올라가, 그 전에 시작한 확인을 멈춘다.
    session = useRef(0);
  useEffect(() => {
    pausedNow.current = paused;
  }, [paused]);

  const hold = useCallback((next: Photo[]) => {
    held.current = next;
    setPhotos(next);
  }, []);
  /** 처리한 사진을 기억한다. 동시에 저장해 서로 덮어쓰지 않도록 차례로 쓴다. */
  const handle = useCallback((files: { key: string; time: number }[]) => {
    const own = session.current;
    const next = writes.current.then(async () => {
      const link = await loadLink();
      if (!link || own !== session.current) return;
      for (const f of files) link.handled[f.key] = f.time;
      await saveLink({ ...link, ...pruneHandled(link.since, link.handled, Date.now()) });
    });
    writes.current = next.catch(() => {});
    return next;
  }, []);

  const collect = useCallback(async (link: FolderLink) => {
    const files: File[] = [];
    for await (const entry of link.folder.values()) {
      if (entry.kind !== 'file' || !isPictureName(entry.name) || decided.current.has(entry.name))
        continue;
      if (oldByName(entry.name, link.since)) {
        decided.current.add(entry.name);
        continue;
      }
      const file = await entry.getFile().catch(() => null);
      if (!file) continue;
      const verdict = judgeFile(file, link.since, link.handled, Date.now());
      if (verdict === 'skip') decided.current.add(entry.name);
      if (verdict === 'read') files.push(file);
    }
    return files.sort((a, b) => a.lastModified - b.lastModified);
  }, []);

  const scan = useCallback(async () => {
    if (scanning.current || pausedNow.current || document.hidden) return;
    scanning.current = true;
    const own = session.current;
    const active = () => mounted.current && own === session.current;
    try {
      const link = await loadLink();
      if (!active()) return;
      if (!link) {
        hold([]);
        setState('off');
        return;
      }
      setName(link.folder.name);
      if ((await link.folder.queryPermission({ mode: 'read' })) !== 'granted') {
        if (active()) setState('ask');
        return;
      }
      if (!active()) return;
      setState('on');
      // 다른 탭에서 이미 저장한 사진은 치운다.
      const left = held.current.filter((p) => !p.source || !(p.source in link.handled));
      if (left.length < held.current.length) hold(left);
      const files = await collect(link);
      if (!active()) return;
      setMessage('');
      if (!files.length || held.current.length >= MAX_PHOTOS) return;
      const ocr = await engine();
      for (const [i, file] of files.entries()) {
        if (!active() || pausedNow.current || document.hidden) return;
        if (held.current.length >= MAX_PHOTOS) return;
        setWaiting(files.length - i);
        const source = fileKey(file);
        const done = { key: source, time: file.lastModified };
        try {
          const id = await fingerprint(file);
          const photo = await readPhoto(ocr, file, id, null);
          if (!active()) return;
          if (!photo.found) setSkipped((n) => n + 1);
          if (photo.found && !held.current.some((p) => p.id === id))
            hold([...held.current, { ...photo, source }].sort((a, b) => a.time - b.time));
          else await handle([done]);
          decided.current.add(file.name);
        } catch {
          // 저장이 덜 끝난 파일일 수 있어 몇 번 더 읽어 보고, 계속 안 되면 건너뛴다.
          const tries = (failures.current.get(source) ?? 0) + 1;
          failures.current.set(source, tries);
          if (tries < TRIES || !active()) continue;
          decided.current.add(file.name);
          setSkipped((n) => n + 1);
          await handle([done]);
        }
      }
    } catch (e) {
      if (!active()) return;
      if (isError(e, 'NotAllowedError')) setState('ask');
      else if (isError(e, 'NotFoundError'))
        setMessage('폴더를 찾을 수 없어요. 옮기거나 지웠다면 다시 연결해 주세요.');
      else {
        setMessage(errorMessage(e));
        setState((s) => (s === 'checking' ? 'off' : s));
      }
    } finally {
      scanning.current = false;
      if (mounted.current) setWaiting(0);
    }
  }, [collect, handle, hold]);

  useEffect(() => {
    mounted.current = true;
    const run = () => void scan();
    const initial = setTimeout(run, 0);
    const timer = setInterval(run, SCAN_MS);
    document.addEventListener('visibilitychange', run);
    window.addEventListener('focus', run);
    return () => {
      mounted.current = false;
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('focus', run);
    };
  }, [scan]);

  function restart() {
    session.current++;
    decided.current.clear();
    failures.current.clear();
    hold([]);
    setSkipped(0);
    setMessage('');
  }
  async function connect() {
    try {
      const folder: ScreenshotFolder | undefined = await window.showDirectoryPicker?.({
        id: 'maple-screenshots',
        mode: 'read',
        startIn: 'pictures',
      });
      if (!folder) return;
      restart();
      await writes.current;
      await saveLink({ folder, since: Date.now(), handled: {} });
      setName(folder.name);
      setState('on');
    } catch (e) {
      // 폴더 고르기를 취소한 것은 오류가 아니다.
      if (!isError(e, 'AbortError')) setMessage(errorMessage(e));
    }
  }
  async function allow() {
    try {
      const link = await loadLink();
      if ((await link?.folder.requestPermission({ mode: 'read' })) === 'granted') await scan();
      else setMessage('브라우저에서 폴더 보기를 허용해야 새 사진을 읽을 수 있어요.');
    } catch (e) {
      setMessage(errorMessage(e));
    }
  }
  async function disconnect() {
    try {
      restart();
      await writes.current;
      await removeLink();
      setState('off');
    } catch (e) {
      setMessage(errorMessage(e));
    }
  }
  /** 저장했거나 필요 없는 사진을 대기 목록에서 치우고 다시 읽지 않게 한다. */
  async function settle(done: Photo[]) {
    const keys = new Set(done.flatMap((p) => (p.source ? [p.source] : [])));
    if (!keys.size) return;
    hold(held.current.filter((p) => !p.source || !keys.has(p.source)));
    try {
      await handle(Array.from(keys, (key) => ({ key, time: Number(key.split('|').pop()) })));
    } catch (e) {
      setMessage(errorMessage(e));
    }
  }
  return {
    state,
    name,
    photos,
    waiting,
    skipped,
    message,
    connect,
    allow,
    disconnect,
    settle,
  };
}
