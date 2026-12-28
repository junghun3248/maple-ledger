'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Dialog } from '@/components/ledger/Dialog';

// 안내 내용이 바뀌면 숫자를 올려 "다시 보지 않기"를 누른 사람에게도 한 번 더 보여 준다.
const HIDE_KEY = 'maple-hunt-capture-guide-hidden-v2';
// 스크린샷 입력은 기록을 저장할 때마다 새로 그려지므로, 자동으로 여는 것은 페이지를 열 때 한 번만 한다.
let shownThisVisit = false;

/** 스크린샷 찍는 법. 사냥 기록에 처음 들어오면 뜨고, "다시 보지 않기" 전까지 들어올 때마다 뜬다. */
export function CaptureGuide() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      if (shownThisVisit) return;
      shownThisVisit = true;
      try {
        if (localStorage.getItem(HIDE_KEY) !== '1') setOpen(true);
      } catch {
        setOpen(true);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  function hideForever() {
    try {
      localStorage.setItem(HIDE_KEY, '1');
      setOpen(false);
    } catch {
      setError('브라우저 저장이 막혀 있어요. 사이트 저장 권한을 확인해 주세요.');
    }
  }

  return (
    <>
      <p className="capture-guide-line">
        사냥 전·후 인벤토리(기타 탭)를 찍어 Ctrl+V로 붙여 넣거나 올리세요.{' '}
        <button type="button" className="text-btn" onClick={() => setOpen(true)}>
          찍는 법 보기
        </button>
      </p>
      {open && (
        <Dialog title="스크린샷 찍는 법" onClose={() => setOpen(false)} className="capture-guide">
          <p className="capture-guide-notice">
            <b>솔 에르다 조각은 꼭 기타 탭 첫 번째 칸에 두세요.</b> 첫 칸에 있어야 조각 개수를
            정확하게 읽어요.
          </p>
          <ol>
            <li>인벤토리를 열고 기타 탭을 고르세요.</li>
            <li>
              솔 에르다 조각을 <b>기타 탭 맨 왼쪽 위 첫 칸</b>으로 옮기세요. 예시 수량은 178개예요.
            </li>
            <li>화면 아래 메소 잔액까지 보이게, 사냥 전과 사냥 후에 한 장씩 찍으세요.</li>
            <li>
              <b>PrtSc(또는 Win+Shift+S)로 찍고 이 화면에서 Ctrl+V</b>를 누르면 바로 들어가요. 첫
              장은 사냥 전, 다음 장은 사냥 후 칸에 들어가요. 사진 파일을 골라도 돼요.
            </li>
            <li>두 장이 들어가면 메소와 조각을 읽어 채워요. 저장하기 전에 숫자를 확인해 주세요.</li>
            <li>
              여러 번 사냥한 사진은 <b>여러 장 한꺼번에 등록</b>에 모두 넣으면 찍은 순서로 짝지어
              줘요.
            </li>
          </ol>
          <div className="capture-guide-example">
            <Image
              src="/hunting-example.webp"
              alt="기타 탭 첫 칸의 솔 에르다 조각 178개와 하단 메소 잔액이 보이는 인벤토리 예시"
              width={799}
              height={545}
              unoptimized
            />
            <span className="capture-guide-slot" aria-hidden="true" />
            <span className="capture-guide-meso" aria-hidden="true" />
          </div>
          <p className="capture-guide-caption">
            초록 칸: 기타 탭 첫 칸(솔 에르다 조각) · 노란 칸: 메소 잔액. 사진은 이 브라우저 안에서만
            읽고 서버로 보내지 않아요.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="capture-guide-actions">
            <button type="button" className="text-btn" onClick={hideForever}>
              다시 보지 않기
            </button>
            <button type="button" className="primary" onClick={() => setOpen(false)}>
              확인
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
