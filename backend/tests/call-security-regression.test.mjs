import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('bilhetes WebSocket são consumidos atomicamente e só podem ser usados uma vez', async () => {
  const source = await read('../src/index.js');
  assert.match(source, /DELETE FROM call_tickets WHERE token_hash=\? AND expires_at>\? RETURNING user_id,call_id/);
  assert.doesNotMatch(source, /SELECT t\.user_id,t\.call_id,c\.caller_id,c\.callee_id,c\.status FROM call_tickets/);
});

test('criação de chamadas e emissão de bilhetes têm limites por conta', async () => {
  const source = await read('../src/index.js');
  assert.match(source, /limitedAccountAction\(env,me\.id,'call-create',5,60\)/);
  assert.match(source, /limitedAccountAction\(env,me\.id,'call-realtime-ticket',5,60\)/);
  assert.match(source, /limitedAccountAction\(env,me\.id,'call-ticket',10,60\)/);
});

test('responder ou terminar uma chamada usa atualizações condicionais atómicas', async () => {
  const source = await read('../src/index.js');
  assert.match(source, /UPDATE calls SET status='active'.*WHERE id=\? AND callee_id=\? AND status='ringing' RETURNING id/);
  assert.match(source, /UPDATE calls SET status=\?,ended_at=\? WHERE id=\? AND status IN \('ringing','active'\).*RETURNING id/);
});

test('CallRoom valida eventos de broadcast e identidade da ligação', async () => {
  const source = await read('../src/call-room.js');
  assert.match(source, /\["incoming-call", "call-ended"\]/);
  assert.match(source, /\/\^\[\\w-\]\{1,80\}\$\//);
  assert.match(source, /other\?\.roomType === "call"/);
  assert.match(source, /socket\.close\(1000, "Chamada terminada"\)/);
  assert.match(source, /storage\.delete\("latest-offer"\)/);
});

test('observabilidade de traces está ativada na configuração do Worker', async () => {
  const source = await read('../wrangler.jsonc');
  assert.match(source, /"observability"[\s\S]*"enabled": true[\s\S]*"traces": \{ "enabled": true \}/);
});
