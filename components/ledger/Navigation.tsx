'use client';
import { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { PageLink } from '@/components/ledger/PageLink';
import { BookOpen, ChevronDown, Menu, X, MessageCircle } from 'lucide-react';
import './site-nav.css';
import { VisitorCount } from './VisitorCount';
import { ThemeToggle } from './ThemeToggle';
import { QuickAdd } from './QuickAdd';
import { groups } from './navigation-groups';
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
        <PageLink className="maple-home" href="/">
          <BookOpen size={20} aria-hidden />
          메소저장소
          <small className="maple-tagline">메이플 가계부</small>
        </PageLink>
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
