'use client';
import { lazy, Suspense, useMemo, useState } from 'react';
import { BookOpen, ChevronRight } from 'lucide-react';
import { groups } from '@/components/ledger/navigation-groups';
import { PageHeading } from '@/components/ledger/PageHeading';
import { PageLink } from '@/components/ledger/PageLink';
import { useRouter } from 'next/navigation';
import { BookDialog } from '@/components/ledger/BookDialog';
import { money } from '@/lib/ledger/format';
import { koreaDate } from '@/lib/ledger/korea-date';
import { useAssetLedger } from '@/features/income/useAssetLedger';
import { dailyIncome, earnedBetween, recentNetHistory } from '@/features/income/asset-model';
import { NextGoalCard } from '@/features/income/GoalsPanel';
import { WeeklyLeftCard } from '@/features/boss/WeeklyLeftCard';
import type { ItemDefinition } from '@/contracts/boss/state';
import { dashboardSummary, recentActivity } from './model';
import '@/features/income/income.css';
import '@/features/income/asset.css';
import './dashboard.css';

// recharts(약 330KB)는 첫 화면을 그린 뒤 따로 받는다.
const WeekChart = lazy(() => import('./WeekChart').then((m) => ({ default: m.WeekChart })));

const short = (date: string) => `${Number(date.slice(5, 7))}.${Number(date.slice(8))}`;

export function DashboardPage({
  items,
  rules,
}: {
  items: ItemDefinition[];
  rules: Record<string, string[]>;
}) {
  const { records, bosses, name, busy, assets, load } = useAssetLedger();
  const [opened, setOpened] = useState(false);
  const router = useRouter();
  const today = koreaDate();
  // 기록이 바뀔 때만 다시 계산한다(대화상자 열기 등 다른 상태 변화에는 재사용).
  const { summary, activity, total, history } = useMemo(
    () => ({
      summary: dashboardSummary(records, bosses, today, assets.expenses),
      activity: recentActivity(records, bosses, 8, assets.expenses),
      // 홈에는 오늘까지 기록한 전체 수입을 보여준다 (예전 보유 메소 입력값은 쓰지 않음)
      total: earnedBetween(dailyIncome(records, bosses, assets.expenses), null, today),
      history: recentNetHistory(records, bosses, today, 28, assets.expenses),
    }),
    [records, bosses, assets.expenses, today],
  );
  const weekEnd = new Date(summary.weekStart + 'T00:00:00Z');
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
  const chart = summary.last7.map((d) => ({
    date: short(d.date),
    hunting: Number(d.hunting) / 1e8,
    boss: Number(d.boss) / 1e8,
  }));
  return (
    <div className="income-page dashboard">
      <main>
        <PageHeading
          title={name ? '내 기록장' : '쌓이는 기록만큼, 가까워지는 목표'}
          description={name ? undefined : '사냥 메소와 보스 수익을 기록하는 메이플 가계부예요.'}
        >
          {name && (
            <button disabled={busy} onClick={() => setOpened(true)}>
              {name} · 기록장
            </button>
          )}
        </PageHeading>
        {!name ? (
          <>
            <section className="dash-welcome">
              <BookOpen size={32} aria-hidden="true" />
              <div>
                <h2>내 기록을 한곳에서 확인하세요</h2>
                <p>기록장을 열면 다른 기기에서도 수입과 목표를 이어서 볼 수 있어요.</p>
              </div>
              <button className="primary" disabled={busy} onClick={() => setOpened(true)}>
                기록장 열기
              </button>
            </section>
            <nav className="dash-shortcuts" aria-label="기능 바로가기">
              {groups
                .flatMap((group) => group.pages)
                .filter((page) => page.path !== '/')
                .map(({ path, name, hint, icon: Icon }) => (
                  <PageLink key={path} href={path}>
                    <Icon size={25} aria-hidden="true" />
                    <strong>{name}</strong>
                    <span>{hint}</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </PageLink>
                ))}
            </nav>
          </>
        ) : (
          <>
            <section className="dash-cards">
              <article className="dash-primary">
                <span>
                  이번 주 수익 · {short(summary.weekStart)}~
                  {short(weekEnd.toISOString().slice(0, 10))}
                </span>
                <strong>
                  {money(summary.week.hunting + summary.week.boss - summary.week.spend)} 메소
                </strong>
                <small>
                  사냥 {money(summary.week.hunting)} · 보스 {money(summary.week.boss)}
                  {summary.week.spend > 0n && <> · 강화 −{money(summary.week.spend)}</>}
                </small>
              </article>
              <article>
                <span>{Number(today.slice(5, 7))}월 수익</span>
                <strong>
                  {money(summary.month.hunting + summary.month.boss - summary.month.spend)} 메소
                </strong>
                <small>
                  사냥 {money(summary.month.hunting)} · 보스 {money(summary.month.boss)}
                  {summary.month.spend > 0n && <> · 강화 −{money(summary.month.spend)}</>}
                </small>
              </article>
              <article>
                <span>지금까지 모은 메소</span>
                <strong>{money(total)} 메소</strong>
                <PageLink href="/income">수입 그래프 보기 →</PageLink>
              </article>
            </section>
            <div className="dash-grid">
              <NextGoalCard
                goals={assets.goals}
                ledger={{ records, bosses, expenses: assets.expenses }}
                history={history}
                onOpen={() => router.push('/income')}
                onCreate={() => router.push('/income?goal=new')}
              />
              <section className="dash-panel">
                <div className="dash-panel-head">
                  <h2>최근 활동</h2>
                  <PageLink href="/hunting">기록 보기 →</PageLink>
                </div>
                {activity.length ? (
                  <ul className="dash-activity">
                    {activity.map((a, i) => (
                      <li key={a.date + a.kind + i}>
                        <span className="dash-kind" data-kind={a.kind}>
                          {a.kind}
                        </span>
                        <span className="dash-title">{a.title}</span>
                        <time>{short(a.date)}</time>
                        <b data-negative={a.amount < 0n || undefined}>
                          {a.amount > 0n ? '+' : ''}
                          {money(a.amount)}
                        </b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="goal-empty">아직 기록이 없어요. 사냥이나 보스를 기록해 보세요.</p>
                )}
              </section>
            </div>
            <WeeklyLeftCard state={bosses} items={items} rules={rules} />
            <section className="dash-panel">
              <h2>최근 7일</h2>
              <div className="dash-chart" role="img" aria-label="최근 7일 일별 사냥·보스 수입">
                <Suspense fallback={<div style={{ height: 220 }} />}>
                  <WeekChart chart={chart} />
                </Suspense>
              </div>
              <p className="dash-legend">
                <span data-kind="hunting">사냥</span>
                <span data-kind="boss">보스</span>
              </p>
            </section>
          </>
        )}
      </main>
      {opened && <BookDialog onClose={() => setOpened(false)} onOpened={load} />}
    </div>
  );
}
