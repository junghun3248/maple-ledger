import type { Handled } from './folder-model';

/** 연결한 스크린샷 폴더. 표준 타입에 아직 없는 메서드가 있어 쓰는 것만 적는다. */
export interface ScreenshotFolder {
  name: string;
  values: () => AsyncIterable<{ kind: string; name: string; getFile: () => Promise<File> }>;
  queryPermission: (options: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission: (options: { mode: 'read' }) => Promise<PermissionState>;
}
declare global {
  interface Window {
    showDirectoryPicker?: (options: {
      id: string;
      mode: 'read';
      startIn: 'pictures';
    }) => Promise<ScreenshotFolder>;
  }
}
/** since 이후에 저장된 사진만 본다. 폴더 손잡이는 이 브라우저의 IndexedDB에만 두고 서버로 보내지 않는다. */
export interface FolderLink {
  folder: ScreenshotFolder;
  since: number;
  handled: Handled;
}

const STORE = 'links',
  KEY = 'screenshots';
const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
async function store<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) {
  const open = indexedDB.open('maple-hunt-folder', 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  const db = await result(open);
  try {
    return await result(work(db.transaction(STORE, mode).objectStore(STORE)));
  } finally {
    db.close();
  }
}
export const loadLink = () =>
  store<FolderLink | undefined>(
    'readonly',
    (s) => s.get(KEY) as IDBRequest<FolderLink | undefined>,
  );
export const saveLink = (link: FolderLink) => store('readwrite', (s) => s.put(link, KEY));
export const removeLink = () => store('readwrite', (s) => s.delete(KEY));
