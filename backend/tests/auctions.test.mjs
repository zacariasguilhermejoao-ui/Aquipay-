import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const auction = read('../src/auctions.js');
const api = read('../src/index.js');
const migration = read('../migrations/0027_auctions.sql');
const app = read('../../site/app.js');
const createUi = read('../../site/nova-interface-novo-anuncio.html');

test('leilões têm tabelas, integridade referencial e limite diário Free atómico', () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS auctions/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS auction_bids/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_auctions_free_daily_owner/);
  assert.match(migration, /REFERENCES listings\(id\) ON DELETE CASCADE/);
});

test('API liga criação, consulta, lances e fecho automático', () => {
  assert.match(api, /createAuctionForListing\(env,me\.id,id,b\.auction\)/);
  assert.match(api, /handleAuctionRequest\(req,env,me\)/);
  assert.match(api, /closeExpiredAuctions\(env\)/);
  assert.match(api, /auctionEnabled&&\['gambling','adult'\]\.includes\(moderation\.category\)/);
});

test('lances são validados no SQL e não aceitam vendedor como licitante', () => {
  assert.match(auction, /a\.seller_id<>\?/);
  assert.match(auction, /\?>COALESCE\(\(SELECT MAX\(b\.amount_minor\)/);
  assert.match(auction, /bid_not_high_enough/);
});

test('nomes ocultos só são devolvidos ao vendedor', () => {
  assert.match(auction, /isSeller \? b\.bidder_name : \(Number\(b\.hide_name\) === 1 \? null : b\.bidder_name\)/);
  assert.match(auction, /if \(!isSeller\) return err\("Só o vendedor pode escolher o vencedor\./);
});

test('o fim do tempo bloqueia lances e mantém o leilão à espera da escolha', () => {
  assert.match(auction, /status='awaiting_choice'/);
  assert.match(auction, /auction-expired-/);
  assert.match(auction, /Foste escolhido no leilão/);
  assert.match(auction, /Leilão encerrado/);
});

test('feed mostra dados reais do leilão e Start/Plus podem escolher duração longa', () => {
  assert.match(app, /auction:row\.auction_status\?/);
  assert.match(app, /canLongAuction:S\.usage\?\.plan==='start'\|\|hasPlus\(S\.me\)/);
  assert.equal((app.match(/canLongAuction:S\\.usage\\?\\.plan==='start'\\|\\|hasPlus\\(S\\.me\\)/g)||[]).length, 2);\n  assert.match(app, /openAuctionSheet/);
  assert.match(app, /placeAuctionBid/);
});

test('scripts do formulário de publicação têm sintaxe válida e incluem a opção de leilão', () => {
  assert.match(createUi, /id="auctionEnabled"/);
  assert.match(createUi, /id="auctionStartPrice"/);
  assert.match(createUi, /id="auctionCurrency"/);
  assert.match(createUi, /durationDays: Number\(auctionDuration\.value\)/);
  for (const [, source] of createUi.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (source.trim()) new vm.Script(source, { filename: 'nova-interface-novo-anuncio.html' });
  }
  new vm.Script(app, { filename: 'site/app.js' });
});
