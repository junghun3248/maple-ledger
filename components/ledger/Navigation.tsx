'use client';
import { useState, useRef, useEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen,
  CalendarDays,
  Swords,
  ChartNoAxesCombined,
  Hexagon,
  Star,
  House,
  Menu,
  X,
  MessageCircle,
  Timer,
} from 'lucide-react';
import './site-nav.css';
import { VisitorCount } from './VisitorCount';
import { ThemeToggle } from './ThemeToggle';
import { QuickAdd } from './QuickAdd';
const destinations = [
  { path: '/', name: '홈', icon: House },
  { path: '/hunting', name: '사냥 기록', icon: CalendarDays },
  { path: '/hunting/live', name: '재획 타이머', icon: Timer },
  { path: '/boss', name: '보스 정산', icon: Swords },
  { path: '/income', name: '수입·목표', icon: ChartNoAxesCombined },
  { path: '/hexa', name: '헥사', icon: Hexagon },
  { path: '/starforce', name: '강화 계산', icon: Star },
] as const;
export function Navigation() {
  const pathname = usePathname(),
    [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  // 잠재능력 계산과 내 강화 결과는 강화 계산 메뉴 안의 탭이다.
  const active = ['/potential', '/enhance-log'].includes(pathname ?? '') ? '/starforce' : pathname;
  const current = destinations.find((d) => d.path === active);
  return (
    <div className="maple-sitebar" ref={root}>
      <div className="maple-sitebar-inner">
        <Link className="maple-home" href="/">
          <BookOpen size={20} aria-hidden />
          메소저장소
          <small className="maple-tagline">메이플 가계부</small>
        </Link>
        <button
          className="maple-menu"
          ref={trigger}
          type="button"
          aria-controls="maple-destinations"
          aria-expanded={open}
          aria-label={open ? '페이지 메뉴 닫기' : '페이지 메뉴 열기'}
          onClick={() => setOpen((v) => !v)}
        >
          {current?.name || '메뉴'} {open ? <X size={19} /> : <Menu size={19} />}
        </button>
        <nav id="maple-destinations" aria-label="페이지 메뉴" data-open={open}>
          {destinations.map(({ path, name, icon: Icon }) => (
            <a key={path} href={path} aria-current={active === path ? 'page' : undefined}>
              <Icon size={17} aria-hidden />
              {name}
            </a>
          ))}
        </nav>
        <div className="maple-sitebar-tools">
          <QuickAdd />
          <VisitorCount />
          <a
            className="feedback-link"
            href="/feedback"
            aria-current={pathname === '/feedback' ? 'page' : undefined}
            aria-label="건의·버그 제보"
            title="건의·버그 제보"
          >
            <MessageCircle size={16} aria-hidden />
            <span>제보</span>
          </a>
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}
export function PageLink({
  href,
  children,
  className,
}: {
  href: (typeof destinations)[number]['path'];
  children: ReactNode;
  className?: string;
}) {
  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}
