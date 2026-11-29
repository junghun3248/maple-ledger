import type { Metadata } from 'next';

const SITE_NAME = '메소저장소 - 메이플 가계부';
const OG_IMAGE = {
  url: '/og.png',
  width: 1200,
  height: 630,
  alt: '메소저장소 - 무료 메이플 가계부',
};

/** 링크 미리보기(카톡·디스코드·커뮤니티)에 쓰는 공통 정보. 페이지가 openGraph를 정하면 통째로 바뀌므로 매번 함께 넣는다. */
export const sharedOpenGraph = {
  siteName: SITE_NAME,
  locale: 'ko_KR',
  type: 'website' as const,
  images: [OG_IMAGE],
};

export const sharedTwitter = {
  card: 'summary_large_image' as const,
  images: [OG_IMAGE.url],
};

/** 페이지 제목·설명을 검색 결과와 링크 미리보기에 같이 쓴다. */
export function pageMetadata(title: string, description: string, path: string): Metadata {
  const shared = `${title} - 메소저장소`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...sharedOpenGraph, title: shared, description, url: path },
    twitter: { ...sharedTwitter, title: shared, description },
  };
}
