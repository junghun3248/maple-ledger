'use client';
import { useState, useMemo } from 'react';
import { Tabs } from 'radix-ui';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { GRADES } from '@/features/potential/model';
import { money } from '@/lib/ledger/format';
import {
  gradeUp,
  cubeItems,
  cubeName,
  filterCubes,
  cubeSummary,
  sortCubeItems,
  type CubeFilter,
  type CubeItem,
} from './cube-log';
import { CubeCounts, CubeIcon, ItemIcon } from './EnhanceIcons';
import { ViewTabs, Pages, historyTime } from './EnhancementViews';

function Grade({ grade, label }: { grade?: number; label?: string }) {
  return grade ? (
    <span className="cube-grade" data-grade={grade}>
      {label} {GRADES[grade - 1]}
    </span>
  ) : null;
}
function GradeTables({ stats }: { stats: ReturnType<typeof cubeSummary>['totals'] }) {
  return (
    <div className="enh-stats">
      <div className="enh-scroll" tabIndex={0}>
        <table className="enh-table">
          <caption>재설정 전 등급별 횟수</caption>
          <thead>
            <tr>
              <th>등급</th>
              <th>잠재</th>
              <th>에디셔널</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.grade}>
                <td>
                  <Grade grade={s.grade} />
                </td>
                <td>{s.normal}</td>
                <td>{s.additional}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="enh-scroll" tabIndex={0}>
        <table className="enh-table">
          <caption>등급 상승</caption>
          <thead>
            <tr>
              <th>등급 변화</th>
              <th>횟수</th>
              <th>상승</th>
              <th>내 확률</th>
            </tr>
          </thead>
          <tbody>
            {stats.slice(0, 3).map((s) => (
              <tr key={s.grade}>
                <td>
                  {GRADES[s.grade - 1]} → {GRADES[s.grade]}
                </td>
                <td>{s.tries}</td>
                <td>{s.ups}</td>
                <td>{s.tries ? ((100 * s.ups) / s.tries).toFixed(2) + '%' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
function Overview({ rows }: { rows: EnhancementRow[] }) {
  const summary = useMemo(() => cubeSummary(rows), [rows]);
  return (
    <>
      <p className="enh-luck-total">
        메소 재설정 <strong>{money(String(summary.spent))} 메소</strong>
      </p>
      <p className="enh-note">
        계산 가능한 재설정만 합친 추정액이에요. 등급 상승 표에서는 천장·미라클 타임과 적용 여부나
        등급을 알 수 없는 기록을 뺐어요.
      </p>
      <div className="cube-total">
        <CubeCounts cubes={summary.counts} names />
      </div>
      <GradeTables stats={summary.totals} />
      <details>
        <summary>큐브별 상세 표</summary>
        {summary.counts.map(({ cube }) => (
          <div key={cube}>
            <h4>{cube}</h4>
            <GradeTables stats={summary.details.get(cube)!} />
          </div>
        ))}
      </details>
    </>
  );
}
function Card({ item, icon, level }: { item: CubeItem; icon?: string; level?: number }) {
  return (
    <article className="enh-card cube-card">
      <ItemIcon src={icon} />
      <span className="enh-card-name">
        {item.item}
        <small>
          {[item.character, item.part, level ? 'Lv. ' + level : '레벨 미확인']
            .filter(Boolean)
            .join(' · ')}
        </small>
      </span>
      <b>{item.total}회</b>
      <span>메소 재설정 {money(String(item.spent))} 메소 (추정)</span>
      <CubeCounts cubes={item.cubes.slice(0, 4)} />
      {item.cubes.length > 4 && (
        <details>
          <summary>+{item.cubes.length - 4}종</summary>
          <CubeCounts cubes={item.cubes.slice(4)} names />
        </details>
      )}
      <div className="enh-card-tags">
        <Grade grade={item.grade} label="잠재" />
        <Grade grade={item.additionalGrade} label="에디" />
      </div>
    </article>
  );
}
function Options({ grade, lines }: { grade?: number; lines?: string[] }) {
  return (
    <td>
      <Grade grade={grade} />
      {lines?.length
        ? lines.map((line, i) => (
            <span className="cube-line" key={i}>
              {line}
            </span>
          ))
        : ' —'}
    </td>
  );
}
function History({ rows }: { rows: EnhancementRow[] }) {
  return (
    <Pages items={rows}>
      {(page) => (
        <div className="enh-scroll" tabIndex={0}>
          <table className="enh-table enh-history cube-history">
            <thead>
              <tr>
                <th>종류</th>
                <th>장비</th>
                <th>전 옵션</th>
                <th>→</th>
                <th>후 옵션</th>
                <th>캐릭터</th>
                <th>시각</th>
              </tr>
            </thead>
            <tbody>
              {page.map((r) => {
                const up = gradeUp(r);
                return (
                  <tr key={r.kind + r.id} data-up={up || undefined}>
                    <td>
                      <CubeIcon cube={cubeName(r)} /> {cubeName(r)}{' '}
                      {r.rolls && r.rolls > 1 && '×' + r.rolls}
                      {up && <b className="enh-gain"> 등급 상승</b>}
                      <small>{r.excluded}</small>
                    </td>
                    <td>{r.item}</td>
                    <Options grade={r.grade} lines={r.before} />
                    <td>→</td>
                    <Options grade={r.gradeAfter} lines={r.options} />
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
  );
}
const initial: CubeFilter = {
  item: '',
  character: '',
  cube: '',
  hideSuspicious: true,
  upOnly: false,
};
export function CubeLog({
  rows,
  icons,
  levels,
}: {
  rows: EnhancementRow[];
  icons: Record<string, string>;
  levels: Record<string, number>;
}) {
  const [filter, setFilter] = useState(initial);
  const [view, setView] = useState('summary');
  const [order, setOrder] = useState('count');
  const data = useMemo(
    () =>
      rows
        .filter((r) => r.kind !== 'starforce')
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    [rows],
  );
  const choices = useMemo(
    () => ({
      item: [...new Set(data.map((r) => r.item))],
      character: [...new Set(data.map((r) => r.character))],
      cube: [...new Set(data.map(cubeName))],
    }),
    [data],
  );
  const visible = useMemo(
    () => filterCubes(data, { ...filter, upOnly: view === 'history' && filter.upOnly }),
    [data, filter, view],
  );
  const items = useMemo(() => (view === 'items' ? cubeItems(visible) : []), [view, visible]);
  const sorted = useMemo(() => sortCubeItems(items, order), [items, order]);
  if (!data.length) return <p>이 기간에 큐브 내역이 없어요.</p>;
  return (
    <Tabs.Root value={view} onValueChange={setView}>
      <ViewTabs label="큐브 보기" />
      <div className="enh-form enh-filters">
        {(['item', 'character', 'cube'] as const).map((field) => (
          <label key={field}>
            {{ item: '장비', character: '캐릭터', cube: '큐브 종류' }[field]}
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
        <label className="enh-check">
          <input
            type="checkbox"
            checked={filter.hideSuspicious}
            onChange={(e) => setFilter({ ...filter, hideSuspicious: e.target.checked })}
          />
          수상한 큐브 빼기 (에디셔널 포함)
        </label>
        {view === 'history' && (
          <label className="enh-check">
            <input
              type="checkbox"
              checked={filter.upOnly}
              onChange={(e) => setFilter({ ...filter, upOnly: e.target.checked })}
            />
            등급업만
          </label>
        )}
      </div>
      {!visible.length && <p role="status">조건에 맞는 내역이 없어요.</p>}
      <Tabs.Content value="summary">{!!visible.length && <Overview rows={visible} />}</Tabs.Content>
      <Tabs.Content value="items">
        <div className="enh-form">
          <label>
            정렬
            <select value={order} onChange={(e) => setOrder(e.target.value)}>
              <option value="count">많이 돌린 순</option>
              <option value="spent">메소 순</option>
              <option value="recent">최근 순</option>
            </select>
          </label>
        </div>
        <Pages key={JSON.stringify(filter) + order} items={sorted}>
          {(page) => (
            <div className="enh-cards">
              {page.map((it) => (
                <Card
                  key={it.id}
                  item={it}
                  icon={icons[it.item]}
                  level={it.level ?? levels[it.item]}
                />
              ))}
            </div>
          )}
        </Pages>
      </Tabs.Content>
      <Tabs.Content value="history">
        <History key={JSON.stringify(filter)} rows={visible} />
      </Tabs.Content>
    </Tabs.Root>
  );
}
