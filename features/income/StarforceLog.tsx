'use client';
import { useMemo, Fragment } from 'react';
import { Tabs } from 'radix-ui';
import { ViewTabs, Pages, historyTime } from './EnhancementViews';
import { enhancementCost } from './enhancement-model';
import { Star } from 'lucide-react';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { RESTORE_TARGETS } from '@/features/starforce/model';
import { money } from '@/lib/ledger/format';
import { ItemIcon } from './EnhanceIcons';
import {
  starSpending,
  starRates,
  starforceLuck,
  type LuckSettings,
  type StarLuck,
} from './enhancement-luck';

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
function StarCard({ star, icon, show }: { show: boolean; star: StarLuck; icon?: string }) {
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
        <small>
          최다 연속 실패{' '}
          {star.longest.count ? star.longest.star + '성에서 ' + star.longest.count + '번' : '0번'}
        </small>
        {show && <Gain value={star.gain} />}
      </summary>
      <p className="enh-note">
        쓴 메소 {amount(star.spent)}
        {show && <> · 평균 {star.expected > 0 ? amount(star.expected) : '—'}</>}
      </p>
      <div className="enh-scroll" tabIndex={0}>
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
  show,
  onShow,
  onRestoreTo,
  onPrice,
}: {
  rows: EnhancementRow[];
  icons: Record<string, string>;
  settings: LuckSettings;
  show: boolean;
  onShow: (value: boolean) => void;
  onRestoreTo: (star: number) => void;
  onPrice: (item: string, meso: number) => void;
}) {
  const tries = useMemo(
    () =>
      rows
        .filter((r) => r.kind === 'starforce')
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    [rows],
  );
  const stars = useMemo(() => starforceLuck(tries, settings), [tries, settings]);
  const rates = useMemo(() => starRates(tries), [tries]);
  const spending = useMemo(() => starSpending(tries, stars, settings), [tries, stars, settings]);
  const comparable = stars.reduce((sum, g) => sum + g.tries, 0);
  const broken = [...new Set(tries.filter((r) => r.result === 'destroy').map((r) => r.item))];
  const total = stars.reduce((sum, g) => sum + g.gain, 0);
  const skipped = tries.filter((r) => !r.excluded && !r.result).length;
  if (!tries.length) return <p className="enh-note">이 기간에 스타포스 이력이 없어요.</p>;

  return (
    <section className="enh-luck" aria-label="스타포스 내역">
      <Tabs.Root defaultValue="summary">
        <ViewTabs label="스타포스 보기" />
        <div className="enh-form">
          <label className="enh-check">
            <input
              type="checkbox"
              role="switch"
              checked={show}
              onChange={(e) => onShow(e.target.checked)}
            />
            손익 표시
          </label>
        </div>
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
        <Tabs.Content value="summary">
          <p className="enh-luck-total">
            쓴 메소 <strong>{spending.count ? amount(spending.spent) : '—'}</strong> · 시도{' '}
            {tries.filter((r) => !r.excluded).length}회 · 파괴{' '}
            {tries.filter((r) => r.result === 'destroy').length}회
          </p>
          {show && comparable > 0 && (
            <p className="enh-luck-total">
              평균과 비교 <Gain value={total} />
            </p>
          )}
          <p className="enh-note">
            쓴 메소는 비용을 계산한 {spending.count}회, 평균 비교는 결과까지 확인한 {comparable}회
            기준이에요. 확률 표는 100% 성공 이벤트를 제외해요. 차이는 퍼센트포인트(%p)예요.
          </p>
          <div className="enh-scroll" tabIndex={0}>
            <table className="enh-table">
              <thead>
                <tr>
                  <th rowSpan={2}>구간</th>
                  <th rowSpan={2}>시도</th>
                  {['성공', '유지', '파괴'].map((t) => (
                    <th key={t} colSpan={3}>
                      {t}
                    </th>
                  ))}
                </tr>
                <tr>
                  {[0, 1, 2].map((i) => (
                    <Fragment key={i}>
                      <th>원래 확률</th>
                      <th>내 확률</th>
                      <th>차이</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rates.map((s) => (
                  <tr key={s.star}>
                    <td>
                      {s.star}→{s.star + 1}성
                    </td>
                    <td>{s.tries}</td>
                    {s.rates.map(({ expected, actual, diff }, i) => {
                      const delta = Number((diff * 100).toFixed(2));
                      return (
                        <Fragment key={i}>
                          <td>{(expected * 100).toFixed(2)}%</td>
                          <td>{(actual * 100).toFixed(2)}%</td>
                          <td
                            className={
                              delta === 0
                                ? ''
                                : (i === 0 ? delta > 0 : delta < 0)
                                  ? 'enh-gain'
                                  : 'enh-loss'
                            }
                          >
                            {delta > 0 ? '+' : ''}
                            {delta}%p
                          </td>
                        </Fragment>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tabs.Content>
        <Tabs.Content value="items">
          {!stars.length && <p>결과와 장비 레벨을 확인할 수 있는 시도가 없어요.</p>}
          <Pages items={stars}>
            {(page) => (
              <div className="enh-cards">
                {page.map((star) => (
                  <StarCard key={star.id} star={star} icon={icons[star.item]} show={show} />
                ))}
              </div>
            )}
          </Pages>
        </Tabs.Content>
        <Tabs.Content value="history">
          <Pages items={tries}>
            {(page) => (
              <div className="enh-scroll" tabIndex={0}>
                <table className="enh-table enh-history">
                  <thead>
                    <tr>
                      {['결과', '별 변화', '장비', '1회 비용', '이벤트·보호', '캐릭터', '시각'].map(
                        (t) => (
                          <th key={t}>{t}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {page.map((r) => {
                      const cost = enhancementCost(r, settings);
                      const after =
                        r.starsAfter ??
                        (r.stars !== undefined && r.result === 'success'
                          ? r.stars + 1
                          : r.result === 'keep'
                            ? r.stars
                            : undefined);
                      const flags = [
                        r.sure && '성공 100%',
                        r.discount && '할인 ' + percent(r.discount),
                        r.destroyCut && '파괴 감소 ' + percent(r.destroyCut),
                        r.restoreCut && '복구 할인 ' + percent(r.restoreCut),
                        r.safeguard && '파괴 방지',
                      ].filter(Boolean);
                      return (
                        <tr key={r.id}>
                          <td>
                            <b
                              className={
                                r.result === 'success'
                                  ? 'enh-gain'
                                  : r.result === 'destroy'
                                    ? 'enh-loss'
                                    : 'enh-keep'
                              }
                            >
                              {r.result
                                ? { success: '성공', keep: '유지', destroy: '파괴' }[r.result]
                                : '미확인'}
                            </b>
                          </td>
                          <td>
                            {r.stars ?? '—'} → {after ?? '—'}
                          </td>
                          <td>
                            {r.item}
                            <small>{r.excluded}</small>
                          </td>
                          <td>{cost === null ? '—' : money(String(cost))}</td>
                          <td>{flags.join(' · ') || '—'}</td>
                          <td>{r.character}</td>
                          <td>{historyTime(r.at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Pages>
        </Tabs.Content>
      </Tabs.Root>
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
