'use client';
import { useEffect } from 'react';
import { RefreshCw, House } from 'lucide-react';
import { claimModuleReload } from './module-reload';
import './page-error.css';

/** 화면이 깨진 상태라 홈은 새로 불러온다. */
const HOME = '/';

export function PageError({ error }: { error: Error }) {
  useEffect(() => {
    try {
      if (claimModuleReload(error, window.sessionStorage)) window.location.reload();
    } catch {
      // 저장소가 막혔을 때는 자동으로 다시 불러오지 않는다.
    }
  }, [error]);
  return (
    <main className="page-error">
      <h1>화면을 불러오지 못했어요</h1>
      <p role="alert">잠시 후 다시 불러오거나 홈에서 원하는 메뉴를 선택해 주세요.</p>
      <div>
        <button type="button" className="primary" onClick={() => window.location.reload()}>
          <RefreshCw size={16} aria-hidden="true" />
          다시 불러오기
        </button>
        <a href={HOME}>
          <House size={16} aria-hidden="true" />
          홈으로
        </a>
      </div>
    </main>
  );
}
