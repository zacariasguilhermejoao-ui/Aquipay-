import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {handleBuy} from '../src/compras.js';
test('compras: só a província escolhida é avisada; um pedido de cada vez',async()=>{
  const q=new DatabaseSync(':memory:');q.exec("CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,status TEXT DEFAULT 'active');CREATE TABLE fcm_tokens(user_id TEXT);CREATE TABLE push_subscriptions(user_id TEXT);CREATE TABLE notifications(id TEXT PRIMARY KEY,user_id TEXT,kind TEXT,title TEXT,body TEXT,data_json TEXT,created_at TEXT);CREATE TABLE pending_pushes(notification_id TEXT PRIMARY KEY,user_id TEXT,kind TEXT,title TEXT,body TEXT,data_json TEXT,attempts INTEGER,created_at TEXT);CREATE TABLE profiles(user_id TEXT,country TEXT);CREATE TABLE blocks(blocker_id TEXT,blocked_id TEXT);CREATE TABLE wallets(user_id TEXT,available_coins INTEGER,updated_at TEXT);CREATE TABLE wallet_ledger(id TEXT,user_id TEXT,event_type TEXT,amount_coins INTEGER,reference TEXT,idempotency_key TEXT UNIQUE,status TEXT);CREATE TABLE user_subscriptions(user_id TEXT,product_id TEXT,status TEXT,expires_at TEXT);CREATE TABLE conversations(id TEXT PRIMARY KEY,proposal_id TEXT,participant_a TEXT,participant_b TEXT,created_at TEXT);INSERT INTO users(id,name) VALUES('c','Comprador'),('l','Luanda'),('h','Huambo')");
  q.exec(readFileSync(new URL('../migrations/0032_buy_requests.sql',import.meta.url),'utf8'));
  const st=sql=>{let a=[];const o={bind:(...x)=>(a=x,o),first:async()=>q.prepare(sql).get(...a)??null,all:async()=>({results:q.prepare(sql).all(...a)}),run:async()=>q.prepare(sql).run(...a)};return o};
  const sent=[];let n=0;
  const call=(who,method,p,body)=>handleBuy({method,json:async()=>body},{DB:{prepare:st,batch:async l=>{for(const x of l)await x.run()}}},{id:who},p,{out:(d,s=200)=>({s,d}),err:(d,s=400)=>({s,d}),uid:()=>'id'+(++n),push:async ids=>sent.push(ids),kick:async()=>{}});
  await call('l','PUT','/api/buy/province',{province:'Luanda'});await call('h','PUT','/api/buy/province',{province:'Huambo'});
  const ask={product:'Samsung A14',price:60000,province:'Luanda'};
  const made=await call('c','POST','/api/buy',ask);assert.equal(made.s,201);assert.deepEqual(q.prepare("SELECT user_id FROM notifications").all().map(x=>x.user_id),['l']);
  assert.equal((await call('c','POST','/api/buy',ask)).s,409);
  const url='/api/buy/requests/'+made.d.id;
  assert.equal((await call('h','GET',url)).s,403);
  assert.equal((await call('l','POST',url+'/offer',{price:65000,state:'Usado'})).s,201);
  assert.equal((await call('c','GET','/api/buy')).d.mine.offers.length,1);
  assert.equal((await call('l','POST',url+'/close',{})).s,403);
  assert.equal((await call('c','POST',url+'/close',{})).s,200);
  assert.equal((await call('c','GET','/api/buy')).d.mine,null);
  // Free: 3 procuras e 3 respostas por dia; a 4.ª é recusada
  for(const i of [2,3,4]){
    const x=await call('c','POST','/api/buy',ask);
    if(i===4){assert.equal(x.s,429);break}
    assert.equal((await call('l','POST','/api/buy/requests/'+x.d.id+'/offer',{price:1,state:'Usado'})).s,201);
    await call('c','POST','/api/buy/requests/'+x.d.id+'/close',{});
  }
  q.exec("INSERT INTO users(id,name) VALUES('d','Outro')");
  const y=await call('d','POST','/api/buy',ask);
  assert.equal((await call('l','POST','/api/buy/requests/'+y.d.id+'/offer',{price:1,state:'Usado'})).s,429);
  // com moedas passa o limite e desconta 5; sem saldo é recusado
  const url2='/api/buy/requests/'+y.d.id+'/offer',pay={price:1,state:'Usado',payWithCoins:true};
  assert.equal((await call('l','POST',url2,pay)).s,402);
  q.exec("INSERT INTO wallets VALUES('l',7,'')");
  assert.equal((await call('l','POST',url2,pay)).s,201);
  assert.equal(q.prepare("SELECT available_coins AS n FROM wallets WHERE user_id='l'").get().n,2);
  // "Toda Angola" chega a quem é de outra província
  q.exec("INSERT INTO users(id,name) VALUES('e','Mais um')");
  sent.length=0;const all=await call('e','POST','/api/buy',{...ask,province:'Toda Angola'});assert.equal(all.s,201);const got=q.prepare("SELECT user_id FROM notifications WHERE id LIKE ?").all('buy:'+all.d.id+':%').map(x=>x.user_id);assert.ok(got.includes('h')&&got.includes('l'));
  assert.equal((await call('h','GET','/api/buy/requests/'+all.d.id)).s,200);
  // GPS: converte em província e não aceita coordenadas fora de Angola
  assert.equal((await call('h','PUT','/api/buy/location',{lat:-12.58,lng:13.41})).d.province,'Benguela');
  assert.equal((await call('h','PUT','/api/buy/location',{lat:38.7,lng:-9.1})).d.province,null);
  assert.equal((await call('h','GET','/api/buy')).d.province,'Benguela');
});
