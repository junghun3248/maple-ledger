import { MVP_DISCOUNTS } from './enhancement-model';
import type { EnhancementHistory } from './useEnhancementHistory';

const mvpLabels = ['없음', '실버 3%', '골드 5%', '다이아 이상 10%'];

/** 이력에 없어 직접 고르는 비용 조건: MVP·PC방 할인과 못 찾은 장비 레벨 */
export function EnhancementConditions({
  history,
  disabled,
}: {
  history: EnhancementHistory;
  disabled: boolean;
}) {
  const { mvp, pc, typed, missingItems } = history;
  return (
    <>
      <fieldset disabled={disabled} className="enh-form">
        <label>
          MVP 할인
          <select value={mvp} onChange={(e) => history.setMvp(Number(e.target.value))}>
            {MVP_DISCOUNTS.map((v, i) => (
              <option key={v} value={v}>
                {mvpLabels[i]}
              </option>
            ))}
          </select>
        </label>
        <label className="enh-check">
          <input type="checkbox" checked={pc} onChange={(e) => history.setPc(e.target.checked)} />
          PC방 5%
        </label>
      </fieldset>
      {history.remembered && (
        <p className="enh-note">
          지난번 할인과 직접 적은 장비 레벨을 불러왔어요. 할인이 바뀌었으면 고쳐 주세요.
        </p>
      )}
      {missingItems.length > 0 && (
        <div className="enh-levels">
          <p>레벨을 못 찾은 장비예요. 레벨을 입력하면 계산에 포함돼요.</p>
          {missingItems.map((item) => (
            <label key={item}>
              {item}
              <input
                type="number"
                min="10"
                max="250"
                placeholder="레벨"
                value={typed[item] || ''}
                onChange={(e) => history.setTyped({ ...typed, [item]: Number(e.target.value) })}
              />
            </label>
          ))}
        </div>
      )}
    </>
  );
}
