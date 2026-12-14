import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const worker = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../site/app.js', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../../site/nova-interface-definicoes.html', import.meta.url), 'utf8');

test('all notification categories default to enabled', () => {
  assert.match(worker, /const NOTIFICATION_DEFAULTS=\{mensagens:true,propostas:true,oportunidades:true,leiloes:true,pagamentos:true,atividade:true,novidades:true\}/);
  assert.match(worker, /saved\[key\]!==false/);
});

test('notification preferences are authenticated and persisted per account', () => {
  assert.match(worker, /p==='\/api\/notifications\/preferences'&&m==='GET'/);
  assert.match(worker, /p==='\/api\/notifications\/preferences'&&m==='PATCH'/);
  assert.match(worker, /INSERT INTO notification_preferences\(user_id,preferences_json,updated_at\)/);
});

test('push event types map to the intended categories', () => {
  for (const entry of ["message:'mensagens'", "proposal:'propostas'", "auction:'leiloes'", "payment:'pagamentos'", "post:'oportunidades'"]) assert.ok(worker.includes(entry), entry);
  assert.match(worker, /getNotificationPreferences\(env,userId\)/);
});

test('settings interface exposes all categories and saves changes', () => {
  for (const key of ['mensagens','propostas','oportunidades','leiloes','pagamentos','atividade','novidades']) assert.ok(app.includes("['"+key+"'"), key);
  assert.match(app, /\/api\/notifications\/preferences/);
  assert.match(settings, /panel-notifications/);
  assert.match(settings, /aquipay:preferences-change/);
});
