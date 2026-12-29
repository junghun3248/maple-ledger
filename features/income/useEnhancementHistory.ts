'use client';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { useItemIcons } from '@/hooks/useItemIcons';
import {
  readEnhancementMemory,
  writeEnhancementMemory,
  type EnhancementMemory,
} from './enhancement-memory';
import { keepEnhancements, recentEnhancements } from './enhancement-session';

/** 장비 레벨 → 그 레벨의 장비 이름들 (`public/equip-levels.json`) */
const equipLevelsSchema = z.record(z.string(), z.array(z.string()));

/** 조회한 강화 이력과 비용 계산 조건. 내 강화 기록과 수입·목표가 함께 쓴다. */
export function useEnhancementHistory(book: string) {
  const [recent] = useState(() => recentEnhancements(book));
  const [rows, setRows] = useState<EnhancementRow[] | null>(recent?.rows ?? null);
  // 지난번에 반영한 조건. 기록장이 바뀌면 화면이 새로 만들어져 다시 읽는다.
  const [memory, setMemory] = useState(() => readEnhancementMemory(localStorage, book));
  const [typed, setTyped] = useState<Record<string, number>>(recent?.typed ?? memory?.levels ?? {});
  // 장착 장비에서 자동으로 찾은 레벨. 직접 입력하는 동안 입력란이 사라지지 않도록 따로 둔다.
  const [equipped, setEquipped] = useState<Record<string, number>>(recent?.equipped ?? {});
  // 게임의 장비 목록에서 이름으로 찾은 레벨. 장착하지 않은 장비도 계산할 수 있다.
  const [known, setKnown] = useState<Record<string, number>>({});
  const [mvp, setMvp] = useState(recent?.mvp ?? memory?.mvp ?? 0);
  const [pc, setPc] = useState(recent?.pc ?? memory?.pc ?? false);
  const [prices, setPrices] = useState<Record<string, number>>(memory?.prices ?? {});
  // 장비 이름별 그림: 장착 장비에서 찾은 것(기억함)과 사이트에 있는 그림
  const [icons, setIcons] = useState<Record<string, string>>(memory?.icons ?? {});
  const siteIcons = useItemIcons();
  useEffect(() => {
    let mounted = true;
    fetch('/equip-levels.json')
      .then((response) => response.json())
      .then((data) => {
        const groups = Object.entries(equipLevelsSchema.parse(data));
        const levels = groups.flatMap(([level, names]) =>
          names.map((name) => [name, Number(level)]),
        );
        if (mounted) setKnown(Object.fromEntries(levels));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    keepEnhancements(book, rows && { rows, equipped, typed, mvp, pc });
  }, [book, rows, equipped, typed, mvp, pc]);

  const found = useMemo(() => ({ ...known, ...equipped }), [known, equipped]);
  const levels = useMemo(() => ({ ...typed, ...found }), [typed, found]);
  const itemIcons = useMemo(() => ({ ...siteIcons, ...icons }), [siteIcons, icons]);
  /** 레벨을 찾지 못해 직접 적어야 하는 장비 */
  const missingItems = useMemo(
    () => [
      ...new Set(
        (rows ?? [])
          .filter((r) => r.kind === 'starforce' && !r.excluded && !found[r.item])
          .map((r) => r.item),
      ),
    ],
    [rows, found],
  );

  /** 화면에만 쓰는 값은 기록에 반영하지 않아도 기억한다. 할인·레벨은 지난번에 반영한 값을 지킨다. */
  function rememberView(next: Pick<EnhancementMemory, 'prices' | 'icons'>) {
    const kept = memory ?? { mvp: 0, pc: false, levels: {} };
    writeEnhancementMemory(localStorage, book, { ...kept, ...next }, found);
  }

  return {
    rows,
    levels,
    typed,
    mvp,
    pc,
    prices,
    itemIcons,
    missingItems,
    remembered: !!memory && (memory.mvp > 0 || memory.pc || Object.keys(memory.levels).length > 0),
    setTyped,
    setMvp,
    setPc,
    clear: () => setRows(null),
    load(
      all: EnhancementRow[],
      foundLevels: Record<string, number>,
      foundIcons: Record<string, string>,
    ) {
      setEquipped(foundLevels);
      setIcons((old) => ({ ...old, ...foundIcons }));
      rememberView({ prices, icons: foundIcons });
      setRows(all);
    },
    setPrice(item: string, meso: number) {
      const next = { ...prices, [item]: meso };
      setPrices(next);
      rememberView({ prices: next });
    },
    /** 기록에 반영한 조건을 다음에도 쓰도록 기억한다. */
    rememberConditions() {
      writeEnhancementMemory(localStorage, book, { mvp, pc, levels, prices, icons }, found);
      setMemory(readEnhancementMemory(localStorage, book));
    },
  };
}
export type EnhancementHistory = ReturnType<typeof useEnhancementHistory>;
