import { ArrowRight, Flame, Shield, Star, Sparkles, CircleHelp } from 'lucide-react';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { money } from '@/lib/ledger/format';
import { ItemIcon } from './EnhanceIcons';
import { enhancementCost, type EnhancementSettings } from './enhancement-model';
import { Pages, historyTime } from './EnhancementViews';

export const starResults = {
  success: { label: '성공', Icon: Sparkles },
  keep: { label: '유지', Icon: Shield },
  destroy: { label: '파괴', Icon: Flame },
};
const percent = (rate: number) => `${Math.round(rate * 1000) / 10}%`;

function starsAfter(row: EnhancementRow) {
  if (row.starsAfter !== undefined) return row.starsAfter;
  if (row.stars === undefined) return undefined;
  if (row.result === 'success') return row.stars + 1;
  return row.result === 'keep' ? row.stars : undefined;
}

function StarRow({
  row,
  icon,
  settings,
}: {
  row: EnhancementRow;
  icon?: string;
  settings: EnhancementSettings;
}) {
  const cost = enhancementCost(row, settings);
  const { label, Icon } = row.result
    ? starResults[row.result]
    : { label: '미확인', Icon: CircleHelp };
  const tags = [
    row.sure && '성공 100%',
    row.discount && `할인 ${percent(row.discount)}`,
    row.destroyCut && `파괴 감소 ${percent(row.destroyCut)}`,
    row.restoreCut && `복구 할인 ${percent(row.restoreCut)}`,
    row.safeguard && '파괴 방지',
    row.excluded,
  ].filter(Boolean);
  return (
    <li className="star-row" data-result={row.result}>
      <ItemIcon src={icon} small />
      <span className="star-row-main">
        <b className="star-row-result">
          <Icon size={14} aria-hidden /> {label}
        </b>
        <span className="star-range">
          <Star size={15} aria-hidden />
          {row.stars ?? '—'}
          <ArrowRight size={14} aria-label="에서" />
          {starsAfter(row) ?? '—'}
        </span>
        <span className="star-row-item">{row.item}</span>
        {tags.length > 0 && (
          <span className="star-row-tags">
            {tags.map((tag) => (
              <small key={String(tag)}>{tag}</small>
            ))}
          </span>
        )}
      </span>
      <span className="star-row-side">
        <b>{cost === null ? '—' : money(String(cost))}</b>
        <small>{row.character}</small>
        <small>{historyTime(row.at)}</small>
      </span>
    </li>
  );
}

/** 시도 하나를 결과 색과 장비 아이콘이 있는 한 줄로 보여 준다. */
export function StarHistory({
  rows,
  icons,
  settings,
}: {
  rows: EnhancementRow[];
  icons: Record<string, string>;
  settings: EnhancementSettings;
}) {
  return (
    <Pages items={rows}>
      {(page) => (
        <ul className="star-rows">
          {page.map((row) => (
            <StarRow key={row.id} row={row} icon={icons[row.item]} settings={settings} />
          ))}
        </ul>
      )}
    </Pages>
  );
}
