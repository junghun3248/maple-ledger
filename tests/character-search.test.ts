import test from 'node:test';
import assert from 'node:assert/strict';
import { searchCharacter } from '@/server/ledger/character-search';
import { hexaSearch } from '@/server/ledger/nexon';

const siteKey = 's'.repeat(48);
const image = 'https://open.api.nexon.com/static/maplestory/character/look/ABC';
const basic = {
  character_name: '테스트용사',
  world_name: '엘리시움',
  character_class: '히어로',
  character_level: 280,
  character_image: image,
};

async function withNexon(reply: (url: string) => Response, run: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.ok(String(url).startsWith('https://open.api.nexon.com/maplestory/v1/'));
    assert.equal(new Headers(init?.headers).get('x-nxopen-api-key'), siteKey);
    return reply(String(url));
  };
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}
const nexonError = (name: string) =>
  Response.json({ error: { name, message: 'x' } }, { status: 400 });

test('character search reads id then basic and keeps the profile shape', async () => {
  const seen: string[] = [];
  await withNexon(
    (url) => {
      seen.push(url);
      return Response.json(url.includes('/id?') ? { ocid: 'a'.repeat(32) } : basic);
    },
    async () => {
      const found = await searchCharacter('테스트용사', siteKey);
      assert.ok(found);
      const { checkedAt, ...profile } = found.profile;
      assert.equal(found.name, '테스트용사');
      assert.deepEqual(profile, { world: '엘리시움', job: '히어로', level: 280, image });
      assert.ok(!Number.isNaN(Date.parse(checkedAt)));
      assert.equal(JSON.stringify(found).includes(siteKey), false);
    },
  );
  assert.equal(seen.length, 2);
  assert.ok(seen[0].endsWith('id?character_name=' + encodeURIComponent('테스트용사')));
  assert.ok(seen[1].endsWith('character/basic?ocid=' + 'a'.repeat(32)));
});

test('images outside Nexon hosts are dropped', async () => {
  await withNexon(
    (url) =>
      Response.json(
        url.includes('/id?')
          ? { ocid: 'a'.repeat(32) }
          : { ...basic, character_image: 'https://example.com/x.png' },
      ),
    async () => assert.equal((await searchCharacter('테스트용사', siteKey))?.profile.image, ''),
  );
});

test('unknown nicknames are not found while other failures are errors', async () => {
  await withNexon(
    () => nexonError('OPENAPI00004'),
    async () => {
      assert.equal(await searchCharacter('없는용사', siteKey), null);
      assert.equal((await hexaSearch('없는용사', siteKey)).status, 404);
    },
  );
  await withNexon(
    () => nexonError('OPENAPI00010'),
    async () => {
      await assert.rejects(searchCharacter('테스트용사', siteKey));
    },
  );
});

test('a missing or malformed site key fails without calling Nexon', async () => {
  await withNexon(
    () => assert.fail('must not call Nexon'),
    async () => {
      await assert.rejects(searchCharacter('테스트용사', undefined));
      await assert.rejects(searchCharacter('테스트용사', 'short'));
    },
  );
});
