'use client';
import { useRouter } from 'next/navigation';
import type { ComponentProps, MouseEvent } from 'react';

/**
 * 사이트 안에서 화면을 옮기는 링크. 배포 빌드에서 `next/link`를 누르면 vinext가 이동 함수를 찾지 못해
 * 멈추므로 router로 직접 옮긴다. 새 탭으로 열기 같은 브라우저 기본 동작은 그대로 둔다.
 */
export function PageLink({ href, ...props }: ComponentProps<'a'> & { href: string }) {
  const router = useRouter();
  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    router.push(href);
  }
  return <a {...props} href={href} onClick={open} />;
}
