import { z } from 'zod';
import { characterImageSchema, profileSchema } from '@/contracts/boss/schema';
import { NexonError, nexonReader } from './nexon-client';

export const ocidSchema = z.string().regex(/^\w{16,128}$/);

const basicSchema = z.object({
  character_name: z.string(),
  world_name: z.string(),
  character_class: z.string(),
  character_level: z.number().int(),
  character_image: z.string().nullish(),
});

/** 넥슨은 없는 닉네임을 404가 아니라 "잘못된 파라미터" 오류로 알려 준다. */
const UNKNOWN_NICKNAME = 'OPENAPI00004';

/** 사이트 운영 키(Cloudflare Secret NEXON_API_KEY)용 조회 함수. 키가 없거나 형식이 다르면 null. */
export function siteReader(siteKey: string | undefined) {
  return siteKey && /^[A-Za-z0-9_-]{32,256}$/.test(siteKey) ? nexonReader(siteKey) : null;
}

/** 닉네임으로 식별값과 기본 정보를 찾는다. 없는 닉네임이면 null. */
export async function findCharacter(read: ReturnType<typeof nexonReader>, nickname: string) {
  const found = await read('id?character_name=' + encodeURIComponent(nickname)).catch((e) => {
    if (e instanceof NexonError && e.code === UNKNOWN_NICKNAME) return null;
    throw e;
  });
  const id = z.object({ ocid: ocidSchema }).safeParse(found);
  if (!id.success) return null;
  const ocid = id.data.ocid;
  const basic = basicSchema.parse(await read('character/basic?ocid=' + encodeURIComponent(ocid)));
  return {
    ocid,
    name: basic.character_name,
    world: basic.world_name,
    job: basic.character_class.trim(),
    level: basic.character_level,
    image: characterImageSchema.safeParse(basic.character_image ?? '').data ?? '',
  };
}

/** 보스 정산의 캐릭터 추가용 검색. 없는 닉네임이면 null, 키가 없거나 조회에 실패하면 예외. */
export async function searchCharacter(nickname: string, siteKey: string | undefined) {
  const read = siteReader(siteKey);
  if (!read) throw Error('NEXON_API_KEY is not configured');
  const found = await findCharacter(read, nickname);
  if (!found) return null;
  const { name, world, job, level, image } = found;
  return {
    name,
    profile: profileSchema.parse({
      world,
      job,
      level,
      image,
      checkedAt: new Date().toISOString(),
    }),
  };
}
