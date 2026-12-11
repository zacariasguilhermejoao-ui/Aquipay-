import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { moderateTextWithAI, parsePolicyResult } from '../src/moderation-ai.mjs';
function fakeDb(ruleRows=[]) { return { prepare() { return { bind() { return this; }, async all() { return { results:ruleRows }; }, async first() { return null; } }; } }; }
function envWithAI(run) { return { DB:fakeDb(), AI:{run} }; }
test('JSON da política valida decisões e confiança',()=>{
 assert.deepEqual(parsePolicyResult('{"decision":"block","category":"fraud","confidence":0.96,"reason":"Fraude clara"}'),{decision:'block',category:'fraud',confidence:0.96,reason:'Fraude clara'});
 assert.equal(parsePolicyResult('{"decision":"block","confidence":1.4,"reason":"x"}'),null);
 assert.equal(parsePolicyResult('texto sem JSON'),null);
});
test('Guard seguro passa pela classificação contextual antes de publicar',async()=>{
 let calls=0; const env=envWithAI(async()=>{calls++;return calls===1?{response:'safe'}:{response:'{"decision":"allow","category":"other","confidence":0.96,"reason":"Conteúdo profissional permitido."}'};});
 const result=await moderateTextWithAI(env,'user-1','listing','Procuro designer gráfico para trabalho remoto.');
 assert.equal(result.decision,'publish');assert.equal(result.layer,'ai');assert.equal(calls,2);
});
test('conteúdo inseguro só é bloqueado com decisão clara e confiança alta',async()=>{
 let calls=0; const env=envWithAI(async()=>{calls++;return calls===1?{response:'unsafe S4'}:{response:'{"decision":"block","category":"fraud","confidence":0.97,"reason":"Promessa fraudulenta de retorno garantido."}'};});
 const result=await moderateTextWithAI(env,'user-2','listing','Oferta de investimento com retorno garantido.');
 assert.equal(result.decision,'block');assert.equal(result.layer,'ai');
});
test('classificação ambígua vai para revisão humana',async()=>{
 let calls=0; const env=envWithAI(async()=>{calls++;return calls===1?{response:'safe'}:{response:'{"decision":"review","category":"fraud","confidence":0.62,"reason":"O contexto precisa de análise humana."}'};});
 const result=await moderateTextWithAI(env,'user-3','listing','Texto ambíguo sobre oportunidade.');
 assert.equal(result.decision,'review');
});
test('falha do Workers AI nunca publica automaticamente',async()=>{
 const env=envWithAI(async()=>{throw new Error('quota exhausted')});
 const result=await moderateTextWithAI(env,'user-4','listing','Procuro assistente administrativo.');
 assert.equal(result.decision,'review');assert.equal(result.layer,'ai_unavailable');
});
test('indisponibilidade do binding AI mantém conteúdo em revisão',async()=>{
 const result=await moderateTextWithAI({DB:fakeDb()},'user-5','proposal','Tenho interesse nesta oportunidade profissional.');
 assert.equal(result.decision,'review');
});
test('regras determinísticas de bloqueio continuam a preceder a IA',async()=>{
 let called=false; const env=envWithAI(async()=>{called=true;return {response:'safe'}});
 const result=await moderateTextWithAI(env,'user-6','listing','Procuro vender cocaína.');
 assert.equal(result.decision,'block');assert.equal(called,false);
});
test('rotas administrativas e de recurso exigem identidade admin no Worker',()=>{
 const source=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
 for(const route of ['/api/admin/moderation/queue','/api/admin/moderation/decide','/api/admin/moderation/appeals','/api/admin/moderation/appeals/resolve','/api/moderation/appeals'])assert.ok(source.includes(route));
 assert.ok(source.includes("if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403)"));assert.ok(source.includes('activeSanction'));assert.ok(source.includes('/api/admin/moderation/reports'));
});
test('páginas de administração e recursos têm JavaScript válido',()=>{
 for(const file of ['../../site/admin-moderation.html','../../site/moderation-appeals.html']){const html=readFileSync(new URL(file,import.meta.url),'utf8');const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];assert.ok(scripts.length>0,file+' deve conter script'); if(file.includes('admin-moderation')){assert.ok(html.includes('function reportCard'));assert.ok(html.includes('function ruleCard'));}for(const script of scripts)new vm.Script(script[1],{filename:file});}
});
