'use client';
import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { PageHeading } from '@/components/ledger/PageHeading';
import { BookDialog } from '@/components/ledger/BookDialog';
import { EnhanceTabs } from '@/components/ledger/EnhanceTabs';
import { useAssetLedger } from '@/features/income/useAssetLedger';
import { GOAL_MAX } from '@/features/starforce/model';
import { koreaDate } from '@/lib/ledger/korea-date';
import { money } from '@/lib/ledger/format';
import {
  choices,
  expectation,
  GRADES,
  LEVELS,
  luck,
  partsOf,
  type Mode,
  type PartKey,
  type Plan,
  type StatKey,
} from './model';
import '@/features/starforce/starforce.css';
import './potential.css';

const STORAGE = 'maple-potential-v1';
const modes: { key: Mode; name: string }[] = [
  { key: 'potential', name: '잠재능력(윗잠)' },
  { key: 'additional', name: '에디셔널(아랫잠)' },
];
/** 종류를 바꾸면 옵션 수치가 달라 목표도 흔한 값으로 다시 시작한다. */
const startTargets: Record<Mode, Plan['target']> = {
  potential: { main: 27 },
  additional: { main: 14 },
};
const defaults: Plan = {
  mode: 'potential',
  part: 'ring',
  level: 160,
  from: 1,
  target: startTargets.potential,
};
const savedSchema = z.object({
  mode: z.enum(['potential', 'additional']),
  part: z.string(),
  level: z.number(),
  from: z.number().int().min(1).max(4),
  target: z.record(z.string(), z.number()),
});

/** 부위·레벨을 바꾸면 나올 수 없는 목표는 가장 가까운 높은 값(없으면 최댓값)으로 맞춘다. */
function fit(plan: Plan): Plan {
  const parts = partsOf(plan.mode);
  const part = parts.some((p) => p.key === plan.part) ? plan.part : parts[0].key;
  const level = LEVELS.some((l) => l.level === plan.level) ? plan.level : defaults.level;
  const target: Plan['target'] = {};
  for (const { key, values } of choices({ mode: plan.mode, part, level })) {
    const want = plan.target[key] ?? 0;
    if (want > 0) target[key] = values.find((v) => v >= want) ?? values[values.length - 1];
  }
  return { ...plan, part, level, target };
}
function read(): Plan {
  try {
    const saved = savedSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE) || 'null'));
    return saved.success ? fit(saved.data) : defaults;
  } catch {
    return defaults;
  }
}

const count = (n: number) =>
  n < 10
    ? n.toFixed(1)
    : n < 1e4
      ? Math.round(n).toLocaleString('ko-KR')
      : money(BigInt(Math.round(n)));
/** 평균값이라 1억이 넘으면 만 단위 아래는 버린다. */
const amount = (n: number) => money(BigInt(n < 1e8 ? Math.round(n) : Math.round(n / 1e4) * 1e4));
const meso = (n: number) => `${amount(n)} 메소`;
function chanceText(p: number) {
  const once = `${count(1 / p)}번 중 1번`;
  return p >= 0.0001 ? `${(p * 100).toFixed(p >= 0.01 ? 2 : 3)}% (${once})` : once;
}

/** 부위마다 대표 장비 그림(`public/equip-icons`의 번호) */
const partIcons: Record<PartKey, number> = {
  weapon: 1302355,
  secondary: 1353504,
  emblem: 1190301,
  hat: 1005980,
  top: 1042433,
  bottom: 1062285,
  shoes: 1073629,
  gloves: 1082760,
  cape: 1103433,
  ring: 1113055,
  heart: 1672099,
};

export function PotentialPage() {
  const ledger = useAssetLedger();
  const [plan, setPlan] = useState<Plan>(defaults);
  const [loaded, setLoaded] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalSaved, setGoalSaved] = useState('');
  const [bookOpen, setBookOpen] = useState(false);
  const [spread, setSpread] = useState<ReturnType<typeof luck> | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPlan(read());
      setLoaded(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE, JSON.stringify(plan));
    } catch {}
  }, [loaded, plan]);

  const stats = useMemo(
    () => choices({ mode: plan.mode, part: plan.part, level: plan.level }),
    [plan.mode, plan.part, plan.level],
  );
  const result = useMemo(() => expectation(plan), [plan]);
  useEffect(() => {
    const timer = setTimeout(() => setSpread(result.chance ? luck(plan) : null), 150);
    return () => {
      clearTimeout(timer);
      setSpread(null);
    };
  }, [plan, result.chance]);

  const update = (next: Partial<Plan>) => {
    setPlan((old) => fit({ ...old, ...next }));
    setGoalSaved('');
  };
  const setTarget = (key: StatKey, value: number) =>
    update({ target: { ...plan.target, [key]: value } });

  const partName = partsOf(plan.mode).find((p) => p.key === plan.part)?.name ?? '';
  const targetText = stats
    .filter((s) => plan.target[s.key])
    .map((s) => `${s.name.replace(' 줄 수', '')} ${plan.target[s.key]}${s.unit}`)
    .join(' + ');
  const goalText = targetText || '레전드리 등급';
  const modeName = plan.mode === 'potential' ? '윗잠' : '에디';
  const defaultGoalName = `${partName} ${modeName} ${goalText}`.slice(0, 100);
  const possible = result.chance > 0;
  const savable = possible && result.meso > 0 && result.meso <= GOAL_MAX;

  async function saveGoal() {
    if (!savable) return;
    const name = (goalName.trim() || defaultGoalName).slice(0, 100);
    const goals = ledger.assets.goals;
    const ok = await ledger.save({
      ...ledger.assets,
      goals: [
        ...goals,
        {
          id: crypto.randomUUID(),
          name,
          amount: String(Math.round(result.meso)),
          memo: `${plan.level}제 ${partName} ${modeName} · ${GRADES[plan.from - 1]}에서 시작 · ${goalText} 평균 ${count(result.tries)}회`.slice(
            0,
            200,
          ),
          startDate: koreaDate(),
          priority: Math.max(0, ...goals.map((g) => g.priority)) + 1,
          active: true,
          completed: false,
        },
      ],
    });
    setGoalSaved(ok ? `'${name}' 목표를 저장했어요.` : '');
  }

  return (
    <main className="starforce-page potential-page">
      <PageHeading
        title="잠재능력 기대 비용"
        description="메소로 재설정할 때 원하는 옵션까지 평균 몇 메소가 드는지 계산해요. 결과는 목표 금액으로 등록할 수 있어요."
      />
      <EnhanceTabs current="/potential" />
      <div className="starforce-layout">
        <section className="starforce-card" aria-labelledby="pt-setup">
          <h2 id="pt-setup">장비</h2>
          <div className="sf-option">
            <span>종류</span>
            <div className="sf-segment" role="group" aria-label="종류">
              {modes.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={plan.mode === m.key}
                  onClick={() => update({ mode: m.key, target: startTargets[m.key] })}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
          <div className="sf-option">
            <span>부위</span>
            <div className="sf-segment pt-parts" role="group" aria-label="부위">
              {partsOf(plan.mode).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={plan.part === p.key}
                  onClick={() => update({ part: p.key })}
                >
                  <Image
                    src={`/equip-icons/${partIcons[p.key]}.png`}
                    width={28}
                    height={28}
                    alt=""
                    unoptimized
                  />
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          {plan.mode === 'additional' && (
            <p className="starforce-note sf-small">
              에디셔널은 공식 확률을 확인한 무기·모자·반지만 먼저 넣었어요.
            </p>
          )}
          <div className="sf-option">
            <span>레벨</span>
            <div className="sf-segment" role="group" aria-label="장비 레벨">
              {LEVELS.map((l) => (
                <button
                  key={l.level}
                  type="button"
                  aria-pressed={plan.level === l.level}
                  onClick={() => update({ level: l.level })}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>
          <div className="sf-option">
            <span>지금 등급</span>
            <div className="sf-segment" role="group" aria-label="지금 등급">
              {GRADES.map((grade, i) => (
                <button
                  key={grade}
                  type="button"
                  aria-pressed={plan.from === i + 1}
                  onClick={() => update({ from: i + 1 })}
                >
                  {grade}
                </button>
              ))}
            </div>
          </div>
          <h2 className="sf-gap">원하는 옵션</h2>
          <p className="starforce-note sf-small">
            레전드리에서 세 줄을 더한 값이에요. 여러 개를 고르면 모두 만족해야 해요.
          </p>
          <div className="pt-targets">
            {stats.map((s) => (
              <label key={s.key} data-on={!!plan.target[s.key]}>
                {s.name}
                <select
                  value={plan.target[s.key] ?? 0}
                  onChange={(e) => setTarget(s.key, Number(e.target.value))}
                >
                  <option value={0}>상관없음</option>
                  {s.values.map((v) => (
                    <option key={v} value={v}>
                      {v}
                      {s.unit} 이상
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </section>

        <section className="starforce-card starforce-result" aria-labelledby="pt-result">
          <h2 id="pt-result">
            {partName} {modeName} · {goalText}
          </h2>
          {!possible || result.meso === 0 ? (
            <p role="status">
              {possible
                ? '이미 레전드리예요. 원하는 옵션을 골라 주세요.'
                : '세 줄로는 함께 나올 수 없는 조합이에요. 목표를 낮춰 주세요.'}
            </p>
          ) : (
            <>
              <div className="sf-summary">
                <div>
                  <span>평균</span>
                  <strong className="starforce-total">{meso(result.meso)}</strong>
                </div>
                <dl className="starforce-stats">
                  <div>
                    <dt>평균 재설정</dt>
                    <dd>{count(result.tries)}회</dd>
                  </div>
                  <div>
                    <dt>한 번에 나올 확률</dt>
                    <dd>{targetText ? chanceText(result.chance) : '—'}</dd>
                  </div>
                  <div>
                    <dt>절반의 사람은</dt>
                    <dd>{spread ? `${meso(spread.median)} 안에 끝나요` : '계산 중…'}</dd>
                  </div>
                  <div>
                    <dt>운이 나쁜 10%는</dt>
                    <dd>{spread ? `${meso(spread.unlucky)} 넘게 써요` : '계산 중…'}</dd>
                  </div>
                </dl>
                <div className="starforce-goal">
                  {ledger.name ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void saveGoal();
                      }}
                    >
                      <input
                        aria-label="목표 이름"
                        value={goalName}
                        maxLength={100}
                        placeholder={defaultGoalName}
                        onChange={(e) => {
                          setGoalName(e.target.value);
                          setGoalSaved('');
                        }}
                      />
                      <button className="starforce-primary" disabled={ledger.busy || !savable}>
                        목표로 등록
                      </button>
                    </form>
                  ) : (
                    <button type="button" disabled={ledger.busy} onClick={() => setBookOpen(true)}>
                      기록장 열고 목표로 등록
                    </button>
                  )}
                  {goalSaved && (
                    <p className="starforce-note sf-small" role="status">
                      {goalSaved}
                    </p>
                  )}
                </div>
              </div>
              <div className="sf-table-scroll">
                <table className="starforce-table pt-table">
                  <thead>
                    <tr>
                      <th>단계</th>
                      <th>평균 횟수</th>
                      <th>1회 비용</th>
                      <th>평균 비용</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.steps.map((s) => (
                      <tr key={s.from}>
                        <td>
                          {GRADES[s.from - 1]} → {GRADES[s.from]}
                        </td>
                        <td>{count(s.tries)}</td>
                        <td>{money(BigInt(s.cost))}</td>
                        <td>{amount(s.meso)}</td>
                      </tr>
                    ))}
                    {targetText && (
                      <tr>
                        <td>레전드리에서 옵션 맞추기</td>
                        <td>{count(result.option.tries)}</td>
                        <td>{money(BigInt(result.option.cost))}</td>
                        <td>{amount(result.option.meso)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="starforce-note sf-small">
            옵션·등급 상승 확률은{' '}
            <a
              href="https://maplestory.nexon.com/Guide/OtherProbability/cube/black"
              target="_blank"
              rel="noreferrer"
            >
              넥슨 공식 확률 안내
            </a>
            를 따르고, 등급 상승은 보장 횟수까지 반영해요. 이미 쌓인 보장 횟수와 할인 이벤트는 넣지
            않았어요. 주스탯은 STR·DEX·INT·LUK 중 하나를 정했을 때, 공격력(마력)도 둘 중 하나를
            정했을 때 기준이에요. &quot;9레벨 당&quot; 스탯과 %가 아닌 스탯은 세지 않아요.
          </p>
        </section>
      </div>
      {bookOpen && <BookDialog onClose={() => setBookOpen(false)} onOpened={ledger.load} />}
    </main>
  );
}
