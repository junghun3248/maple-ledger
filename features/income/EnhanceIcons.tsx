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

/** 넥슨 이력에 나오는 이름 → `public/cube-icons`의 게임 그림 */
const cubeImages: Record<string, string> = {
  '메소 재설정': 'potential',
  '에디셔널 메소 재설정': 'additional_potential',
  '소울 잠재능력 재설정': 'sp',
  '카르마 블랙 큐브': 'kbc',
  '대적자의 블랙 큐브': 'dbc',
  '프라임 큐브': 'pc',
  '카르마 화이트 에디셔널 큐브': 'kwac',
  '대적자의 화이트 에디셔널 큐브': 'dwac',
  '프라임 에디셔널 큐브': 'pac',
  '카르마 브론즈 에디셔널 큐브': 'kbac',
  '메멘토 브론즈 에디셔널 큐브 (200제)': 'mbac',
  '카르마 실버 큐브': 'ksc',
  '메멘토 실버 큐브 (200제)': 'msc',
  '메멘토 골드 큐브 (200제)': 'mgc',
  '이벤트 링 전용 골드 큐브': 'egc',
  '카르마 장인의 큐브': 'kjc',
  '명장의 큐브': 'mc',
  '카르마 명장의 큐브': 'kmc',
  '이벤트 링 전용 명장의 큐브': 'emc',
  '수상한 큐브': 'sc',
  '수상한 에디셔널 큐브': 'sac',
  '카르마 수상한 에디셔널 큐브': 'ksac',
  '펄스 인핸서': 'pe',
};

/** 큐브 그림. 그림이 없는 큐브는 비워 두고 이름으로만 알린다. */
export function CubeIcon({ cube, size = 24 }: { cube: string; size?: number }) {
  const image = cubeImages[cube];
  if (!image) return null;
  return (
    // 작은 정적 그림이라 이미지 최적화가 필요 없다.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="cube-icon"
      src={`/cube-icons/${image}.png`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
    />
  );
}

/** 큐브마다 아이콘과 개수 */
export function CubeCounts({ cubes, names = false }: { cubes: CubeCount[]; names?: boolean }) {
  return (
    <span className="cube-counts">
      {cubes.map(({ cube, count }) => (
        <span key={cube} className="cube-count" title={`${cube} ${count}개`}>
          <CubeIcon cube={cube} size={names ? 36 : 24} />
          <span className={names || !cubeImages[cube] ? undefined : 'enh-sr'}>{cube}</span>
          <b>{count.toLocaleString('ko-KR')}</b>
        </span>
      ))}
    </span>
  );
}
