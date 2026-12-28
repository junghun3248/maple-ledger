import { requestEnvelopeSchema, saveLedgerSchema } from '@/contracts/ledger/schema';
import { financeAction } from './finance-store';
import type { RequestEnvelope } from '@/contracts/ledger/request';
import { searchCharacter } from '@/server/ledger/character-search';
import { env } from 'cloudflare:workers';
import { hexaSearch, nexonAction } from '@/server/ledger/nexon';
import { bossAction } from '@/server/ledger/boss-store';
import { enhancementHistory, enhancementLevels } from './enhancement-history';
import { ledgerDatabase as db } from '@/db/ledger';
import { session } from './auth';
import { accountAction } from './account';
import { limit } from './rate-limit';
import { bookChanged, json } from './response';
export const dynamic = 'force-dynamic';
// 기록 조회·저장은 자동 저장·30초 동기화를 넉넉히 감당하되, 반복 호출로 DB를 두드리지 못하게 한다.
const bookLimit = (id: string) => limit('book:' + id, 120, 60000);
const tooMany = () => json({ error: '요청이 많아요. 잠시 후 다시 시도해 주세요.' }, 429);
export async function GET(req: Request) {
  const book = await session(req);
  if (!book) return json({ error: '기록장을 먼저 열어 주세요.' }, 401);
  if (!(await bookLimit(book.id))) return tooMany();
  // 30초 동기화: 화면이 가진 revision과 같으면 기록 본문을 읽지도 보내지도 않는다.
  const known = Number(new URL(req.url).searchParams.get('rev'));
  if (Number.isSafeInteger(known) && known >= 0 && new URL(req.url).searchParams.has('rev')) {
    const current = await db()
      .prepare('SELECT revision FROM ledger_books WHERE id=?')
      .bind(book.id)
      .first<{ revision: number }>();
    if (!current) return json({ error: '기록장을 먼저 열어 주세요.' }, 401);
    if (current.revision === known)
      return json({ name: book.name, revision: known, unchanged: true });
  }
  const row = await db()
    .prepare('SELECT records,revision FROM ledger_books WHERE id=?')
    .bind(book.id)
    .first<{ records: string; revision: number }>();
  if (!row) return json({ error: '기록장을 먼저 열어 주세요.' }, 401);
  return json({ name: book.name, records: JSON.parse(row.records), revision: row.revision });
}
export async function POST(req: Request) {
  if (req.headers.get('origin') !== new URL(req.url).origin)
    return json({ error: '허용되지 않은 요청입니다.' }, 403);
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    return json({ error: 'JSON 요청이 필요합니다.' }, 415);
  const reader = req.body?.getReader();
  if (!reader) return json({ error: '빈 요청입니다.' }, 400);
  let size = 0;
  const parts: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 2500000) {
      await reader.cancel();
      return json({ error: '기록 용량이 너무 큽니다.' }, 413);
    }
    parts.push(value);
  }
  let body: RequestEnvelope;
  try {
    const data = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      data.set(part, offset);
      offset += part.length;
    }
    body = requestEnvelopeSchema.parse(JSON.parse(new TextDecoder().decode(data)));
    if (!body || typeof body !== 'object') throw Error();
  } catch {
    return json({ error: '요청을 읽을 수 없습니다.' }, 400);
  }
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  if (
    [
      'nexon-characters',
      'nexon-scheduler',
      'nexon-powers',
      'nexon-schedulers',
      'nexon-hexa',
    ].includes(body.action || '')
  ) {
    if (!(await limit('nexon:' + ip, 30, 60000)))
      return json({ error: '조회가 많아요. 1분 뒤 다시 시도해 주세요.' }, 429);
    return nexonAction(body);
  }
  if (body.action === 'hexa-search') {
    const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
    if (!/^[가-힣a-zA-Z0-9]{2,12}$/.test(nickname))
      return json({ error: '닉네임은 한글·영문·숫자 2~12자로 입력해 주세요.' }, 400);
    // 사이트 키의 하루 호출 한도를 지키려고 IP별·전체 검색 수를 함께 제한한다(검색 1번에 넥슨 호출 4번).
    if (!(await limit('hexa-search:' + ip, 10, 60000)))
      return json({ error: '검색이 많아요. 1분 뒤 다시 시도해 주세요.' }, 429);
    if (!(await limit('hexa-search-day', 1000, 86400000)))
      return json(
        { error: '오늘 닉네임 검색이 많아 잠시 멈췄어요. 내 API 키로 불러와 주세요.' },
        429,
      );
    return hexaSearch(nickname, env.NEXON_API_KEY);
  }
  if (body.action === 'character-search') {
    const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
    if (!/^[가-힣a-zA-Z0-9]{2,12}$/.test(nickname))
      return json({ error: '닉네임은 한글·영문·숫자 2~12자로 입력해 주세요.' }, 400);
    if (!(await limit('character:' + ip, 15, 60000)))
      return json({ error: '검색이 많아요. 1분 뒤 다시 시도해 주세요.' }, 429);
    // HEXA 검색과 같은 사이트 키를 쓰므로 하루 전체 검색 수도 제한한다(검색 1번에 넥슨 호출 2번).
    if (!(await limit('character-search-day', 1000, 86400000)))
      return json(
        { error: '오늘 닉네임 검색이 많아 잠시 멈췄어요. 이름을 입력해 직접 추가해 주세요.' },
        429,
      );
    try {
      const character = await searchCharacter(nickname, env.NEXON_API_KEY);
      return character
        ? json({ character })
        : json({ error: '캐릭터를 찾지 못했어요. 닉네임을 확인하거나 직접 추가해 주세요.' }, 404);
    } catch {
      return json(
        { error: '캐릭터 조회가 지연되고 있어요. 잠시 후 다시 검색하거나 직접 추가해 주세요.' },
        502,
      );
    }
  }
  if (['create', 'open', 'close'].includes(body.action || '')) return accountAction(req, body, ip);
  const book = await session(req);
  if (!book) return json({ error: '기록장을 다시 열어 주세요.' }, 401);
  if (!(await bookLimit(book.id))) return tooMany();
  if (body.action === 'enhancement-history' || body.action === 'enhancement-levels') {
    // 넥슨 호출이라 기록장별로 따로 제한한다. 여러 날짜·페이지를 순서대로 읽는 정도는 허용한다.
    if (!(await limit('enhancement:' + book.id, 120, 60000)))
      return json({ error: '조회가 많아요. 1분 뒤 다시 시도해 주세요.' }, 429);
    return body.action === 'enhancement-history'
      ? enhancementHistory(body)
      : enhancementLevels(body);
  }
  if (body.action === 'finance-read' || body.action === 'finance-save')
    return financeAction(db(), book, body);
  if (body.action === 'boss-read' || body.action === 'boss-save')
    return bossAction(db(), book, body);
  if (body.action === 'save') {
    const parsed = saveLedgerSchema.safeParse(body);
    if (!parsed.success)
      return json({ error: '기록 형식을 확인해 주세요. 최대 10,000개까지 저장할 수 있어요.' }, 400);
    if (parsed.data.book !== book.name) return bookChanged();
    const clean = parsed.data.records;
    const result = await db()
      .prepare('UPDATE ledger_books SET records=?,revision=revision+1 WHERE id=? AND revision=?')
      .bind(JSON.stringify(clean), book.id, parsed.data.revision)
      .run();
    if (!result.meta.changes)
      return json(
        { error: '다른 기기에서 기록이 바뀌었어요. 새로 동기화한 뒤 다시 저장해 주세요.' },
        409,
      );
    return json({ revision: parsed.data.revision + 1 });
  }
  return json({ error: '지원하지 않는 요청입니다.' }, 400);
}
