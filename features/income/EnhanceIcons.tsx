import { Package } from 'lucide-react';
import type { CubeCount } from './cube-log';

/** 장비 아이콘. 장착 중이 아니어서 그림을 못 찾은 장비는 상자 모양으로 보여 준다. */
export function ItemIcon({ src, small = false }: { src?: string; small?: boolean }) {
  return (
    <span className="enh-icon" data-small={small || undefined}>
      {src ? (
        // 넥슨 Open API가 주는 작은 정적 아이콘이라 이미지 최적화가 필요 없다.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" />
      ) : (
        <Package size={small ? 18 : 26} aria-hidden />
      )}
    </span>
  );
}

/** 이름에 들어 있는 말로 큐브 색을 고른다. 위에서부터 먼저 맞는 것을 쓴다. */
const cubeColors: [string, string][] = [
  ['브론즈', '#bd774c'],
  ['실버', '#a8b7cb'],
  ['골드', '#efb325'],
  ['소울', '#9372c6'],
  ['프라임', '#f0cf6a'],
  ['펄스', '#8fd3ea'],
  ['메소', '#e2a51c'],
  ['수상한 에디셔널', '#35a39b'],
  ['수상한', '#4f86c6'],
  ['화이트', '#cfd6e4'],
  ['에디셔널', '#3f9e5b'],
  ['레드', '#d8403a'],
  ['블랙', '#453c57'],
  ['장인', '#9a63d1'],
  ['명장', '#e08a2e'],
];
export function CubeIcon({ cube, size = 24 }: { cube: string; size?: number }) {
  const color = cubeColors.find(([word]) => cube.includes(word))?.[1] ?? '#8b8f99';
  if (cube.includes('메소'))
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <title>{cube}</title>
        <circle cx="12" cy="12" r="10" fill={color} stroke="#8f6206" strokeWidth="1.2" />
        <circle cx="12" cy="12" r="7" fill="#f6cf5a" />
        <path
          d="M8.5 15.5v-7l3.5 4 3.5-4v7"
          fill="none"
          stroke={cube.includes('에디셔널') ? '#2c7a43' : '#8f6206'}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <title>{cube}</title>
      <path d="M12 1.5 21.5 6.7v10.6L12 22.5 2.5 17.3V6.7Z" fill={color} />
      <path
        d="M12 1.5 21.5 6.7 12 12 2.5 6.7Z"
        fill={cube.includes('에디셔널') ? '#55d88d' : '#fff'}
        fillOpacity={cube.includes('에디셔널') ? 1 : 0.35}
      />
      <path d="M21.5 6.7v10.6L12 22.5V12Z" fill="#000" fillOpacity=".25" />
      <path
        d="M12 1.5 21.5 6.7v10.6L12 22.5 2.5 17.3V6.7ZM2.5 6.7 12 12l9.5-5.3M12 12v10.5"
        fill="none"
        stroke="#000"
        strokeOpacity=".45"
        strokeLinejoin="round"
      />
      {['카르마', '이벤트'].map(
        (word, i) =>
          cube.includes(word) && (
            <g key={word} transform={i ? 'translate(0 0)' : 'translate(14 0)'}>
              <rect width="10" height="10" rx="3" fill="var(--text)" />
              <text
                x="5"
                y="8"
                textAnchor="middle"
                fontSize="9"
                fontWeight="bold"
                fill="var(--surface)"
              >
                {i ? 'E' : 'K'}
              </text>
            </g>
          ),
      )}
    </svg>
  );
}

/** 큐브마다 아이콘과 개수 */
export function CubeCounts({ cubes, names = false }: { cubes: CubeCount[]; names?: boolean }) {
  return (
    <span className="cube-counts">
      {cubes.map(({ cube, count }) => (
        <span key={cube} className="cube-count" title={`${cube} ${count}개`}>
          <CubeIcon cube={cube} size={names ? 36 : 20} />
          <span className={names ? undefined : 'enh-sr'}>{cube}</span>
          <b>{count.toLocaleString('ko-KR')}</b>
        </span>
      ))}
    </span>
  );
}
