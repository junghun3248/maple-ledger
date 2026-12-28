'use client';
import { useMemo } from 'react';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { GRADES } from '@/features/potential/model';
import { RESTORE_TARGETS } from '@/features/starforce/model';
import { money } from '@/lib/ledger/format';
import {
  gradeLuck,
  itemLuck,
  MAIN_STATS,
  optionLuck,
  starforceLuck,
  type GradeLuck,
  type ItemLuck,
  type LuckSettings,
  type MainStat,
} from './enhancement-luck';

/** 평균과 비교하는 값이라 1억이 넘으면 만 단위 아래는 버린다. */
const amount = (n: number) => {
  const size = Math.abs(n);
  return money(BigInt(size < 1e8 ? Math.round(size) : Math.round(size / 1e4) * 1e4));
};
const count = (n: number) =>
  n < 10 ? String(Math.round(n * 10) / 10) : Math.round(n).toLocaleString('ko-KR');
const kindName = (mode: 'potential' | 'additional') => (mode === 'additional' ? '에디' : '윗잠');

function Gain({ value }: { value: number }) {
  return (
    <b className={value >= 0 ? 'enh-gain' : 'enh-loss'}>
      {amount(value)} {value >= 0 ? '이득' : '손해'}
    </b>
  );
}

const percent = (rate: number) => `${Math.round(rate * 1000) / 10}%`;

const gradeText = (g: GradeLuck) =>
  g.to > g.from ? `${GRADES[g.from - 1]}→${GRADES[g.to - 1]}` : `${GRADES[g.from - 1]}에서 아직`;

/** 장비 하나: 접으면 결과와 이득·손해, 펼치면 별마다의 성공률과 잠재능력 내역 */
function ItemCard({ luck, open }: { luck: ItemLuck; open: boolean }) {
  const { star, grades, options } = luck;
  const summary = [
    luck.character,
    star &&
      `${star.from === star.to ? `${star.to}성 그대로` : `${star.from}→${star.to}성`}${star.destroys ? ` (파괴 ${star.destroys}번)` : ''}`,
    ...grades.map((g) => `${kindName(g.mode)} ${gradeText(g)}`),
    ...options.map((g) => `${kindName(g.mode)} 옵션 ${g.tries}번`),
  ];
  return (
    <details className="enh-item" open={open || undefined}>
      <summary>
        <span className="enh-item-name">
          {luck.item}
          <small>{summary.filter(Boolean).join(' · ')}</small>
        </span>
        <span className="enh-item-result">
          {luck.gain !== null && <Gain value={luck.gain} />}
          <small>{amount(luck.spent)} 씀</small>
        </span>
      </summary>
      {star && (
        <>
          <p className="enh-item-line">
            <b>스타포스</b> {star.tries}번 · 쓴 메소 {amount(star.spent)} · 평균{' '}
            {star.expected > 0 ? amount(star.expected) : '—'} · <Gain value={star.gain} />
          </p>
          <div className="enh-scroll">
            <table className="enh-table">
              <thead>
                <tr>
                  <th>강화</th>
                  <th>시도</th>
                  <th>성공</th>
                  <th>파괴</th>
                  <th>내 성공률</th>
                  <th>원래 확률</th>
                  <th>쓴 메소</th>
                </tr>
              </thead>
              <tbody>
                {star.steps.map((s) => (
                  <tr key={s.star}>
                    <td>
                      {s.star}→{s.star + 1}성
                    </td>
                    <td>{s.tries}</td>
                    <td>{s.success}</td>
                    <td>{s.destroys || '—'}</td>
                    <td className={s.success >= s.chance ? 'enh-gain' : 'enh-loss'}>
                      {percent(s.success / s.tries)}
                    </td>
                    <td>{percent(s.chance / s.tries)}</td>
                    <td>{amount(s.spent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {grades.map((g) => (
        <p key={g.id} className="enh-item-line">
          <b>{kindName(g.mode)} 등급</b> {gradeText(g)} · {g.tries}번 · 쓴 메소 {amount(g.spent)} ·
          평균 {amount(g.expected)} · <Gain value={g.gain} />
        </p>
      ))}
      {options.map((g) => (
        <p key={g.id} className="enh-item-line">
          <b>{kindName(g.mode)} 레전드리 옵션</b> {g.tries}번 · 쓴 메소 {amount(g.spent)}
          {g.best &&
            ` · 가장 드문 결과 ${g.best.name} (평균 ${count(1 / g.best.chance)}번에 한 번)`}
        </p>
      ))}
    </details>
  );
}

/** 불러온 강화 이력에 쓴 메소를 평균과 비교해 이득·손해를 보여 준다. */
export function EnhancementLuck({
  rows,
  settings,
  onRestoreTo,
  onPrice,
  stat,
  onStat,
}: {
  rows: EnhancementRow[];
  settings: LuckSettings;
  onRestoreTo: (star: number) => void;
  onPrice: (item: string, meso: number) => void;
  stat: MainStat;
  onStat: (stat: MainStat) => void;
}) {
  const stars = starforceLuck(rows, settings);
  const grades = useMemo(() => gradeLuck(rows), [rows]);
  const options = useMemo(() => optionLuck(rows, stat), [rows, stat]);
  const items = itemLuck(stars, grades, options);
  const broken = [
    ...new Set(
      rows.filter((r) => r.kind === 'starforce' && r.result === 'destroy').map((r) => r.item),
    ),
  ];
  const sum = (list: { gain: number }[]) => list.reduce((total, g) => total + g.gain, 0);
  const starGain = sum(stars);
  const gradeGain = sum(grades);
  const total = starGain + gradeGain;
  const compared = stars.length + grades.length > 0;
  const skipped = rows.filter(
    (r) => !r.excluded && (r.kind === 'starforce' ? !r.result : !r.gradeAfter),
  ).length;
  if (!compared && !options.length && !broken.length) return null;

  return (
    <section className="enh-luck" aria-label="평균과 비교">
      <h3>평균과 비교</h3>
      {compared && (
        <p className="enh-luck-total">
          <span>평균보다</span>
          <strong className={total >= 0 ? 'enh-gain' : 'enh-loss'}>{amount(total)} 메소</strong>
          <span>{total >= 0 ? '이득 봤어요' : '더 썼어요'}</span>
        </p>
      )}
      {stars.length > 0 && grades.length > 0 && (
        <p className="enh-note">
          스타포스 <Gain value={starGain} /> · 잠재 등급 <Gain value={gradeGain} />
        </p>
      )}
      {broken.length > 0 && (
        <div className="enh-form">
          <label>
            파괴되면
            <select
              value={settings.restoreTo}
              onChange={(e) => onRestoreTo(Number(e.target.value))}
            >
              {RESTORE_TARGETS.map((s) => (
                <option key={s} value={s}>
                  {s === 12 ? '12성부터 다시' : s === 22 ? '직전 별로 복구' : `${s}성까지 복구`}
                </option>
              ))}
            </select>
          </label>
          {broken.map((item) => (
            <label key={item}>
              {item} 1개 가격 (억)
              <input
                type="number"
                min="0"
                step="0.1"
                placeholder="0"
                value={settings.prices[item] ? settings.prices[item] / 1e8 : ''}
                onChange={(e) =>
                  onPrice(item, Math.max(0, Math.round(Number(e.target.value || 0) * 1e8)))
                }
              />
            </label>
          ))}
        </div>
      )}
      {options.length > 0 && (
        <div className="enh-form">
          <label>
            주스탯
            <select
              value={stat}
              onChange={(e) =>
                onStat(MAIN_STATS.find((s) => s === e.target.value) ?? MAIN_STATS[0])
              }
            >
              {MAIN_STATS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {items.length > 0 && <h4>장비별 결과 {items.length}개</h4>}
      {items.map((luck, i) => (
        <ItemCard key={luck.id} luck={luck} open={i === 0} />
      ))}
      {options.length > 0 && (
        <p className="enh-note">
          레전드리 옵션은 무엇을 노렸는지 이력에 없어 이득·손해에는 넣지 않았어요.
        </p>
      )}
      <details>
        <summary>어떻게 계산하나요?</summary>
        <p className="enh-note">
          시도할 때마다 그때의 확률·할인·파괴 방지로 평균 비용을 구해 실제로 쓴 메소와 비교해요.
          파괴되면 고른 방법의 복구비와 장비 가격도 쓴 메소에 넣고, 잠재 등급은 이미 쌓인 보장
          횟수까지 반영해요. 이름이 같은 장비는 하나로 합쳐요.
          {skipped > 0 && ` 결과를 읽지 못한 ${skipped}건은 비교에서 뺐어요.`}
        </p>
      </details>
    </section>
  );
}
