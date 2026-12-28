'use client';
import { useMemo, useState } from 'react';
import { Tabs } from 'radix-ui';
import { ViewTabs, Pages } from './EnhancementViews';
import { StarHistory, starResults } from './StarHistory';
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

/** '한눈에'에 먼저 보여 줄 장비 수 */
const TILES = 12;
const resultKeys = ['success', 'keep', 'destroy'] as const;
const initial = { item: '', character: '', hideLow: false };
const starOrders = {
  spent: { label: '메소 많이 쓴 순', compare: (a: StarLuck, b: StarLuck) => b.spent - a.spent },
  tries: { label: '많이 강화한 순', compare: (a: StarLuck, b: StarLuck) => b.tries - a.tries },
  gain: { label: '이득 큰 순', compare: (a: StarLuck, b: StarLuck) => b.gain - a.gain },
};
type StarOrder = keyof typeof starOrders;

/** 장비 하나: 접으면 결과와 이득·손해, 펼치면 별마다의 성공률 */
function StarCard({ star, icon, show }: { show: boolean; star: StarLuck; icon?: string }) {
  const top = star.steps.at(-1);
  const topKeep = top ? top.tries - top.success - top.destroys : 0;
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
        <b>{amount(star.spent)}</b>
        <span className="enh-card-tags">
          강화 {star.tries}번
          {star.destroys > 0 && <b className="enh-loss"> · 파괴 {star.destroys}</b>}
        </span>
        {top && (
          <span className="star-top">
            <span className="star-range">
              <Star size={13} aria-hidden />
              {top.star + 1}
            </span>{' '}
            도전 {top.success > 0 && <b className="enh-gain">{top.success}성공 </b>}
            {topKeep > 0 && <b className="enh-keep">{topKeep}유지 </b>}
            {top.destroys > 0 && <b className="enh-loss">{top.destroys}파괴</b>}
          </span>
        )}
        {star.longest.count > 1 && (
          <small>
            {star.longest.star}성에서 {star.longest.count}번 연속 실패
          </small>
        )}
        {show && <Gain value={star.gain} />}
      </summary>
      <p className="enh-note">
        {show && <>평균 {star.expected > 0 ? amount(star.expected) : '—'} · </>}강화 단계마다의 결과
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
  const [view, setView] = useState('summary');
  const [filter, setFilter] = useState(initial);
  const [order, setOrder] = useState<StarOrder>('spent');
  const all = useMemo(
    () =>
      rows
        .filter((r) => r.kind === 'starforce')
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    [rows],
  );
  const choices = useMemo(
    () => ({
      item: [...new Set(all.map((r) => r.item))],
      character: [...new Set(all.map((r) => r.character))],
    }),
    [all],
  );
  const tries = useMemo(
    () =>
      all.filter(
        (r) =>
          (!filter.item || r.item === filter.item) &&
          (!filter.character || r.character === filter.character),
      ),
    [all, filter.item, filter.character],
  );
  const history = useMemo(
    () => (filter.hideLow ? tries.filter((r) => r.stars === undefined || r.stars >= 12) : tries),
    [tries, filter.hideLow],
  );
  const stars = useMemo(() => starforceLuck(tries, settings), [tries, settings]);
  const rates = useMemo(() => starRates(tries), [tries]);
  const sorted = useMemo(() => [...stars].sort(starOrders[order].compare), [stars, order]);
  const spending = useMemo(() => starSpending(tries, stars, settings), [tries, stars, settings]);
  const comparable = stars.reduce((sum, g) => sum + g.tries, 0);
  const broken = [...new Set(tries.filter((r) => r.result === 'destroy').map((r) => r.item))];
  const total = stars.reduce((sum, g) => sum + g.gain, 0);
  const counts = resultKeys.map((key) => ({
    key,
    count: tries.filter((r) => !r.excluded && r.result === key).length,
  }));
  const skipped = tries.filter((r) => !r.excluded && !r.result).length;
  if (!all.length) return <p className="enh-note">이 기간에 스타포스 이력이 없어요.</p>;

  return (
    <section className="enh-luck" aria-label="스타포스 내역">
      <Tabs.Root value={view} onValueChange={setView}>
        <ViewTabs label="스타포스 보기" />
        <div className="enh-form enh-filters">
          {(['item', 'character'] as const).map((field) => (
            <label key={field}>
              {{ item: '장비', character: '캐릭터' }[field]}
              <select
                value={filter[field]}
                onChange={(e) => setFilter({ ...filter, [field]: e.target.value })}
              >
                <option value="">전체</option>
                {choices[field].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          {view === 'items' && (
            <label>
              정렬
              <select value={order} onChange={(e) => setOrder(e.target.value as StarOrder)}>
                {Object.entries(starOrders)
                  .filter(([key]) => show || key !== 'gain')
                  .map(([key, { label }]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {view === 'history' && (
            <label className="enh-check">
              <input
                type="checkbox"
                checked={filter.hideLow}
                onChange={(e) => setFilter({ ...filter, hideLow: e.target.checked })}
              />
              12성 미만 숨기기
            </label>
          )}
          <label className="enh-check">
            <input
              type="checkbox"
              role="switch"
              checked={show}
              onChange={(e) => {
                onShow(e.target.checked);
                if (!e.target.checked && order === 'gain') setOrder('spent');
              }}
            />
            손익 표시
          </label>
        </div>
        {broken.length > 0 && (
          <details className="star-prices">
            <summary>파괴 복구 방법·장비 가격 ({broken.length}개)</summary>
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
          </details>
        )}
        {!tries.length && <p role="status">조건에 맞는 내역이 없어요.</p>}
        <Tabs.Content value="summary">
          <p className="enh-luck-total">
            쓴 메소 <strong>{spending.count ? amount(spending.spent) : '—'}</strong>
          </p>
          {show && comparable > 0 && (
            <p className="enh-luck-total">
              평균과 비교 <Gain value={total} />
            </p>
          )}
          <div className="star-results">
            {counts.map(({ key, count }) => {
              const { label, Icon } = starResults[key];
              return (
                <span key={key} data-result={key}>
                  <Icon size={24} aria-hidden />
                  <b>{count.toLocaleString('ko-KR')}</b>
                  <small>{label}</small>
                </span>
              );
            })}
          </div>
          {stars.length > 0 && (
            <>
              <h4 className="star-heading">메소를 많이 쓴 장비</h4>
              <div className="star-tiles">
                {stars.slice(0, TILES).map((star) => (
                  <span key={star.id} className="star-tile">
                    <ItemIcon src={icons[star.item]} />
                    <span className="star-range">
                      <Star size={14} aria-hidden />
                      {star.to}
                    </span>
                    <b>{amount(star.spent)}</b>
                    <small>{star.item}</small>
                  </span>
                ))}
              </div>
              {stars.length > TILES && (
                <button type="button" className="enh-more" onClick={() => setView('items')}>
                  장비 {stars.length}개 모두 보기
                </button>
              )}
            </>
          )}
          {rates.length > 0 && (
            <table className="enh-table star-rates">
              <caption>별마다 내 확률 (작은 글씨는 원래 확률)</caption>
              <thead>
                <tr>
                  <th>구간</th>
                  <th>시도</th>
                  {resultKeys.map((key) => (
                    <th key={key}>{starResults[key].label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rates.map((s) => (
                  <tr key={s.star}>
                    <td>
                      <span className="star-range">
                        <Star size={14} aria-hidden />
                        {s.star}
                      </span>
                    </td>
                    <td>{s.tries}</td>
                    {s.rates.map(({ expected, actual, diff }, i) => {
                      const delta = Math.round(diff * 1000);
                      const good = i === 0 ? delta > 0 : delta < 0;
                      return (
                        <td key={resultKeys[i]}>
                          <b className={delta === 0 ? '' : good ? 'enh-gain' : 'enh-loss'}>
                            {percent(actual)}
                          </b>
                          <small>{percent(expected)}</small>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="enh-note">
            쓴 메소는 비용을 계산한 {spending.count}회, 평균 비교는 결과까지 확인한 {comparable}회
            기준이에요. 확률은 원래보다 좋으면 초록색, 나쁘면 빨간색이고 100% 성공 이벤트는 뺐어요.
          </p>
        </Tabs.Content>
        <Tabs.Content value="items">
          {tries.length > 0 && !stars.length && (
            <p>결과와 장비 레벨을 확인할 수 있는 시도가 없어요.</p>
          )}
          <Pages key={JSON.stringify(filter) + order} items={sorted}>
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
          <StarHistory
            key={JSON.stringify(filter)}
            rows={history}
            icons={icons}
            settings={settings}
          />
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
