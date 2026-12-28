'use client';
import { useMemo, useState } from 'react';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { GRADES } from '@/features/potential/model';
import { countCubes, cubeItems, type CubeItem } from './cube-log';
import { CubeCounts, CubeIcon, ItemIcon } from './EnhanceIcons';

const PAGE = 30;
const time = (at: string) =>
  new Date(at).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

function Grade({ grade, label }: { grade?: number; label?: string }) {
  if (!grade) return null;
  return (
    <span className="cube-grade" data-grade={grade}>
      {label && `${label} `}
      {GRADES[grade - 1]}
    </span>
  );
}

function CubeCard({ item, icon }: { item: CubeItem; icon?: string }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);
  return (
    <details className="enh-card" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <ItemIcon src={icon} />
        <span className="enh-card-name">
          {item.item}
          <small>{[item.character, item.part].filter(Boolean).join(' · ')}</small>
        </span>
        <span className="enh-card-tags">
          <Grade grade={item.grade} />
          <Grade grade={item.additionalGrade} label="에디" />
        </span>
        <CubeCounts cubes={item.cubes} />
      </summary>
      {open && (
        <>
          <CubeCounts cubes={item.cubes} names />
          <ul className="cube-uses">
            {item.uses.slice(0, shown).map((use) => (
              <li key={use.id} data-up={use.up || undefined}>
                <CubeIcon cube={use.cube} />
                <span className="cube-use-name">
                  {use.cube}
                  {use.count > 1 && ` ${use.count}번`}
                  <small>{time(use.at)}</small>
                </span>
                <span className="cube-use-options">
                  {use.options.map((set, i) => (
                    <span key={i}>{set.join(' · ')}</span>
                  ))}
                </span>
                <span className="cube-use-grade">
                  <Grade grade={use.grade} />
                  {use.up && <b>등급 상승</b>}
                </span>
              </li>
            ))}
          </ul>
          {item.uses.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + PAGE)}>
              더 보기 ({item.uses.length - shown}건 남음)
            </button>
          )}
        </>
      )}
    </details>
  );
}

/** 장비마다 어떤 큐브를 몇 개 썼는지와 나온 옵션을 보여 준다. */
export function CubeLog({
  rows,
  icons,
}: {
  rows: EnhancementRow[];
  icons: Record<string, string>;
}) {
  const items = useMemo(() => cubeItems(rows), [rows]);
  const totals = useMemo(() => countCubes(items.flatMap((i) => i.uses)), [items]);
  if (!items.length) return <p className="enh-note">이 기간에 큐브를 쓴 이력이 없어요.</p>;
  return (
    <section aria-label="큐브 사용 내역">
      <div className="cube-total">
        <CubeCounts cubes={totals} names />
      </div>
      <div className="enh-cards">
        {items.map((item) => (
          <CubeCard key={item.id} item={item} icon={icons[item.item]} />
        ))}
      </div>
    </section>
  );
}
