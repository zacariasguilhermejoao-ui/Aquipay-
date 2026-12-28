import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {handleRecharge} from '../src/recarga.js';
test('recarga: participar, enviar uma vez e listar',async()=>{
  const q=new DatabaseSync(':memory:');q.exec("CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,created_at TEXT);CREATE TABLE profiles(user_id TEXT,avatar_key TEXT);CREATE TABLE listings(owner_id TEXT,status TEXT);INSERT INTO users VALUES('u','Ana Manuel','2026-12-29T10:00:00Z');INSERT INTO profiles VALUES('u','a');INSERT INTO listings VALUES('u','active')");
  q.exec(readFileSync(new URL('../migrations/0031_recharge.sql',import.meta.url),'utf8'));
  const DB={prepare:sql=>{let a=[];const o={bind:(...x)=>(a=x,o),first:async()=>q.prepare(sql).get(...a),all:async()=>({results:q.prepare(sql).all(...a)}),run:async()=>({meta:q.prepare(sql).run(...a)})};return o}};
  let pushed=0;const call=(p,body,admin=false)=>handleRecharge({method:body?'POST':'GET',json:async()=>body},{DB},{id:'u'},admin,p,{out:(d,s=200)=>({s,d}),err:(e,s=400)=>({s,d:e}),push:async()=>pushed++});
  const join={phone:'923 000 118',operator:'Unitel',consent:true};
  assert.equal((await call('/api/recharge/join',join)).s,201);
  assert.equal((await call('/api/recharge/join',join)).s,409);
  assert.equal((await call('/api/admin/recharge/send',{userId:'u'})).s,403);
  assert.equal((await call('/api/admin/recharge/send',{userId:'u'},true)).s,200);
  assert.equal((await call('/api/admin/recharge/send',{userId:'u'},true)).s,409);
  assert.equal(pushed,1);
  const r=(await call('/api/recharge')).d;assert.equal(r.sent,1);assert.equal(r.winners[0].name,'Ana');assert.equal(r.pending,undefined);
});
