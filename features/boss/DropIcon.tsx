import Image from 'next/image';
import { itemIconFor } from '@/lib/ledger/item-icon';

/** 물욕템 그림. 직접 적은 아이템은 이름으로 찾고, 모르면 그리지 않는다. */
export function DropIcon({
  drop,
  icons,
  size,
}: {
  drop: { name: string; icon: string };
  icons: Record<string, string>;
  size: number;
}) {
  const src = drop.icon || itemIconFor(drop.name, icons);
  return src ? <Image src={src} alt="" width={size} height={size} unoptimized /> : null;
}
