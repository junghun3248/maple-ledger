'use client';
import { useEffect, useState } from 'react';
import { z } from 'zod';

const bossItemsSchema = z.array(z.object({ name: z.string(), icon: z.string() }));
/** 장비 이름 → `public/equip-icons`의 그림 번호 */
const equipIconsSchema = z.record(z.string(), z.number().int());

const load = (path: string) => fetch(path).then((response) => response.json());
async function loadIcons(): Promise<Record<string, string>> {
  const [equips, bosses] = await Promise.allSettled([
    load('/equip-icons.json').then((data) =>
      Object.entries(equipIconsSchema.parse(data)).map(([name, id]) => [
        name,
        `/equip-icons/${id}.png`,
      ]),
    ),
    load('/boss-items.json').then((data) =>
      bossItemsSchema.parse(data).map(({ name, icon }) => [name, icon]),
    ),
  ]);
  return Object.fromEntries(
    [equips, bosses].flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
  );
}

/** 사이트에 있는 장비 그림(이름 → 주소). 못 불러오면 비어 있고 화면은 그림 없이 나온다. */
export function useItemIcons() {
  const [icons, setIcons] = useState<Record<string, string>>({});
  useEffect(() => {
    let mounted = true;
    void loadIcons().then((loaded) => {
      if (mounted) setIcons(loaded);
    });
    return () => {
      mounted = false;
    };
  }, []);
  return icons;
}
