'use client';
import { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen,
  Box,
  ChevronDown,
  History,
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
  type LucideIcon,
} from 'lucide-react';
import './site-nav.css';
import { VisitorCount } from './VisitorCount';
import { ThemeToggle } from './ThemeToggle';
import { QuickAdd } from './QuickAdd';
type Page = { path: string; name: string; hint: string; icon: LucideIcon };
type Group = { name: string; icon: LucideIcon; pages: Page[] };
/** 하는 일에 따라 묶은 메뉴. 페이지가 하나인 묶음은 바로 가는 링크가 된다. */
const groups: Group[] = [
  {
    name: '홈',
    icon: House,
    pages: [{ path: '/', name: '홈', hint: '이번 주 수입과 최근 활동', icon: House }],
  },
  {
    name: '사냥',
    icon: CalendarDays,
    pages: [
      { path: '/hunting', name: '사냥 기록', hint: '메소·조각을 달력에 기록', icon: CalendarDays },
      { path: '/hunting/live', name: '재획 타이머', hint: '버프·룬 알림 (PC 전용)', icon: Timer },
    ],
  },
  {
    name: '보스 정산',
    icon: Swords,
    pages: [{ path: '/boss', name: '보스 정산', hint: '결정석과 물욕템 수익', icon: Swords }],
  },
  {
    name: '강화',
    icon: Star,
    pages: [
      {
        path: '/enhance-log',
        name: '내 강화 기록',
        hint: '장비별 큐브·스타포스 내역',
        icon: History,
      },
      { path: '/starforce', name: '스타포스 계산', hint: '목표 별까지 드는 메소', icon: Star },
      { path: '/potential', name: '잠재능력 계산', hint: '원하는 옵션까지 드는 메소', icon: Box },
      { path: '/hexa', name: '헥사 계산', hint: '필요한 조각과 솔 에르다', icon: Hexagon },
    ],
  },
  {
    name: '수입·목표',
    icon: ChartNoAxesCombined,
    pages: [
      { path: '/income', name: '수입·목표', hint: '수입 그래프와 목표', icon: ChartNoAxesCombined },
    ],
  },
];
export function Navigation() {
  const pathname = usePathname(),
    [open, setOpen] = useState(false),
    [group, setGroup] = useState('');
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open && !group) return;
    function close() {
      setOpen(false);
      setGroup('');
    }
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) close();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        close();
        if (open) trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, group]);
  const current = groups.flatMap((g) => g.pages).find((p) => p.path === pathname);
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
          {groups.map(({ name, icon: Icon, pages }) => {
            const inside = pages.some((p) => p.path === pathname);
            if (pages.length === 1)
              return (
                <a key={name} href={pages[0].path} aria-current={inside ? 'page' : undefined}>
                  <Icon size={17} aria-hidden />
                  {name}
                </a>
              );
            return (
              <div key={name} className="nav-group">
                <button
                  type="button"
                  className="nav-group-button"
                  aria-expanded={group === name}
                  data-current={inside || undefined}
                  onClick={() => setGroup((old) => (old === name ? '' : name))}
                >
                  <Icon size={17} aria-hidden />
                  {name}
                  <ChevronDown size={15} aria-hidden />
                </button>
                <div className="nav-group-list" data-open={group === name}>
                  <span className="nav-group-title">{name}</span>
                  {pages.map(({ path, name: page, hint, icon: PageIcon }) => (
                    <a key={path} href={path} aria-current={path === pathname ? 'page' : undefined}>
                      <PageIcon size={18} aria-hidden />
                      <span>
                        {page}
                        <small>{hint}</small>
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            );
          })}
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
