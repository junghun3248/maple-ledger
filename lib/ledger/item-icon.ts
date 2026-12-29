/** 세트 이름만 적었을 때 보여 줄 대표 장비. 부위를 함께 적으면 그 부위 그림을 쓴다. */
const sets: [RegExp, Record<string, string>][] = [
  [
    /에테/,
    {
      default: '에테르넬 나이트헬름',
      상의: '에테르넬 나이트아머',
      하의: '에테르넬 나이트팬츠',
      신발: '에테르넬 나이트슈즈',
      장갑: '에테르넬 나이트글러브',
      망토: '에테르넬 나이트케이프',
      견장: '에테르넬 나이트숄더',
    },
  ],
  [
    /아케인/,
    {
      default: '아케인셰이드 나이트햇',
      상의: '아케인셰이드 나이트슈트',
      신발: '아케인셰이드 나이트슈즈',
      장갑: '아케인셰이드 나이트글러브',
      망토: '아케인셰이드 나이트케이프',
      견장: '아케인셰이드 나이트숄더',
    },
  ],
  [
    /앱솔/,
    {
      default: '앱솔랩스 나이트헬름',
      상의: '앱솔랩스 나이트슈트',
      신발: '앱솔랩스 나이트슈즈',
      장갑: '앱솔랩스 나이트글러브',
      망토: '앱솔랩스 나이트케이프',
      견장: '앱솔랩스 나이트숄더',
    },
  ],
  [
    /루타비스|카루타/,
    {
      default: '하이네스 워리어헬름',
      상의: '이글아이 워리어아머',
      하의: '트릭스터 워리어팬츠',
    },
  ],
  [/데스티니|데티/, { default: '데스티니 세이버' }],
  [/제네시스|제네무기|해방/, { default: '제네시스 세이버' }],
];
const partWords: [string, RegExp][] = [
  ['상의', /상의|한벌/],
  ['하의', /하의|바지/],
  ['신발', /신발/],
  ['장갑', /장갑/],
  ['망토', /망토/],
  ['견장', /견장|어깨/],
];
const nicknames: [RegExp, string][] = [
  [/거공/, '거대한 공포'],
  [/몽벨/, '몽환의 벨트'],
  [/마깃안/, '마력이 깃든 안대'],
  [/루컨마/, '루즈 컨트롤 머신 마크'],
  [/커포링|커포이/, '커맨더 포스 이어링'],
  [/컴언컨/, '컴플리트 언더컨트롤'],
  [/죽맹/, '죽음의 맹세'],
  [/가엔링/, '가디언 엔젤 링'],
  [/데브펜/, '데이브레이크 펜던트'],
  [/트와마/, '트와일라이트 마크'],
];
const plain = (text: string) => text.replace(/\s/g, '');

/** 목표 이름처럼 자유롭게 적은 글에서 장비 그림을 찾는다. 모르면 undefined */
export function itemIconFor(text: string, icons: Record<string, string>): string | undefined {
  if (icons[text]) return icons[text];
  const target = plain(text);
  let found = '';
  for (const name of Object.keys(icons)) {
    if (name.length > found.length && target.includes(plain(name))) found = name;
  }
  if (found) return icons[found];
  const nickname = nicknames.find(([pattern]) => pattern.test(target));
  if (nickname) return icons[nickname[1]];
  const set = sets.find(([pattern]) => pattern.test(target))?.[1];
  if (!set) return undefined;
  const part = partWords.find(([, pattern]) => pattern.test(target))?.[0] ?? '';
  return icons[set[part] ?? set.default];
}
