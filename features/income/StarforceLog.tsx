'use client';
import { Star } from 'lucide-react';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { RESTORE_TARGETS } from '@/features/starforce/model';
import { money } from '@/lib/ledger/format';
import { ItemIcon } from './EnhanceIcons';
import { starforceLuck, type LuckSettings, type StarLuck } from './enhancement-luck';

/** 평균과 비교하는 값이라 1억이 넘으면 만 단위 아래는 버린다. */
const amount = (n: number) => {
  const size = Math.abs(n);
  return money(BigInt(size < 1e8 ? Math.round(size) : Math.round(size / 1e4) * 1e4));
};

function Gain({ value }: { value: number }) {
  return (
    <b className={value >= 0 ? 'enh-gain' : 'enh-loss'}>
      {amount(value)} {value >= 0 ? '이득' : '손해'}
    </b>
  );
}

const percent = (rate: number) => `${Math.round(rate * 1000) / 10}%`;

/** 장비 하나: 접으면 결과와 이득·손해, 펼치면 별마다의 성공률 */
function StarCard({ star, icon }: { star: StarLuck; icon?: string }) {
  return (
    <details className="enh-card">
      <summary>
        <ItemIcon src={icon} />
        <span className="enh-card-name">
          {star.item}
          <small>{star.character}</small>
        </span>
        <span className="star-range">
          <Star size={15} aria-hidden />
          {star.from === star.to ? star.to : `${star.from} → ${star.to}`}
        </span>
        <span className="enh-card-tags">
          {star.tries}번{star.destroys > 0 && <b className="enh-loss"> · 파괴 {star.destroys}</b>}
        </span>
        <Gain value={star.gain} />
      </summary>
      <p className="enh-note">
        쓴 메소 {amount(star.spent)} · 평균 {star.expected > 0 ? amount(star.expected) : '—'}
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
    </details>
  );
}

/** 장비마다 스타포스 결과와, 쓴 메소가 평균보다 이득인지 손해인지 보여 준다. */
export function StarforceLog({
  rows,
  icons,
  settings,
  onRestoreTo,
  onPrice,
}: {
  rows: EnhancementRow[];
  icons: Record<string, string>;
  settings: LuckSettings;
  onRestoreTo: (star: number) => void;
  onPrice: (item: string, meso: number) => void;
}) {
  const tries = rows.filter((r) => r.kind === 'starforce');
  const stars = starforceLuck(tries, settings);
  const broken = [...new Set(tries.filter((r) => r.result === 'destroy').map((r) => r.item))];
  const total = stars.reduce((sum, g) => sum + g.gain, 0);
  const skipped = tries.filter((r) => !r.excluded && !r.result).length;
  if (!tries.length) return <p className="enh-note">이 기간에 스타포스 이력이 없어요.</p>;

  return (
    <section className="enh-luck" aria-label="스타포스 내역">
      {stars.length > 0 && (
        <p className="enh-luck-total">
          <span>평균보다</span>
          <strong className={total >= 0 ? 'enh-gain' : 'enh-loss'}>{amount(total)} 메소</strong>
          <span>{total >= 0 ? '이득 봤어요' : '더 썼어요'}</span>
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
      <div className="enh-cards">
        {stars.map((star) => (
          <StarCard key={star.id} star={star} icon={icons[star.item]} />
        ))}
      </div>
      <details>
        <summary>어떻게 계산하나요?</summary>
        <p className="enh-note">
          시도할 때마다 그때의 확률·할인·파괴 방지로 평균 비용을 구해 실제로 쓴 메소와 비교해요.
          파괴되면 고른 방법의 복구비와 장비 가격도 쓴 메소에 넣어요. 이름이 같은 장비는 하나로
          합쳐요.
          {skipped > 0 && ` 결과를 읽지 못한 ${skipped}건은 비교에서 뺐어요.`}
        </p>
      </details>
    </section>
  );
}
