import test from 'node:test';
import assert from 'node:assert/strict';
import { rankSmartFeed } from '../src/feed-ranking.mjs';

const now = Date.parse('2026-12-12T12:00:00.000Z');
const post = (id, kind, owner, hours, city = 'Luanda') => ({
  id, kind, owner_id: owner, city, country: 'AO',
  created_at: new Date(now - hours * 3600000).toISOString()
});

test('Smart Feed prioriza interesses explícitos sobre mera cronologia', () => {
  const rows = [
    post('new-job', 'job', 'seller-a', 1),
    post('older-product', 'product', 'seller-b', 30)
  ];
  const ranked = rankSmartFeed(rows, {
    favoriteKinds: ['product'], now, userCountry: 'AO', userCity: 'Luanda'
  });
  assert.deepEqual(ranked.map(x => x.id), ['older-product', 'new-job']);
});

test('Smart Feed considera propostas e favoritos como sinais de interesse', () => {
  const rows = [
    post('service', 'service', 'seller-a', 3),
    post('job', 'job', 'seller-b', 3),
    post('product', 'product', 'seller-c', 3)
  ];
  const ranked = rankSmartFeed(rows, {
    favoriteKinds: ['product'], proposalKinds: ['job'], now
  });
  assert.equal(ranked[0].id, 'product');
  assert.equal(ranked[1].id, 'job');
});

test('Smart Feed dá relevância à cidade e mantém publicações novas descobríveis', () => {
  const rows = [
    post('far', 'service', 'seller-a', 2, 'Benguela'),
    post('local', 'service', 'seller-b', 12, 'Luanda')
  ];
  const ranked = rankSmartFeed(rows, { now, userCity: 'Luanda' });
  assert.equal(ranked[0].id, 'local');
});

test('Smart Feed intercala vendedores e não altera nem remove publicações', () => {
  const rows = [
    post('a1', 'job', 'seller-a', 1),
    post('a2', 'job', 'seller-a', 2),
    post('a3', 'job', 'seller-a', 3),
    post('b1', 'job', 'seller-b', 4)
  ];
  const ranked = rankSmartFeed(rows, { now });
  assert.equal(ranked.length, rows.length);
  assert.equal(ranked[2].owner_id, 'seller-b');
  assert.deepEqual(new Set(ranked.map(x => x.id)), new Set(rows.map(x => x.id)));
});

test('Smart Feed aceita lista vazia e sinais ausentes', () => {
  assert.deepEqual(rankSmartFeed(null), []);
  assert.deepEqual(rankSmartFeed([post('one', 'job', 'seller', 1)]).map(x => x.id), ['one']);
});
