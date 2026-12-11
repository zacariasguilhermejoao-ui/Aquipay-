import test from 'node:test';
import assert from 'node:assert/strict';
import {moderateImageWithAI,moderateVideoWithAI,parseMediaDecision,MAX_IMAGE_BYTES,MAX_VIDEO_BYTES,OCR_MODEL,OCR_FALLBACK_MODEL,phoneEvidence} from '../src/moderation-media.mjs';

function envFor(ocrText,decision={choice:'allow',confidence:0.93}){
 return {AI:{run:async(model,input)=>{
  if(model===OCR_MODEL){assert.equal(input.task,'query');assert.ok(input.image.startsWith('data:image/'));return {answer:ocrText};}
  assert.equal(model,'@cf/cloudflare/clef-flash');
  return {answers:{decision,safety_priority:{type:'noul',noul:0.01}}};
 }}};
}
test('parseMediaDecision accepts only typed decision and valid confidence',()=>{
 assert.deepEqual(parseMediaDecision({answers:{decision:{choice:'allow',confidence:0.94}}}),{choice:'allow',confidence:0.94});
 assert.equal(parseMediaDecision({answers:{decision:{choice:'block',confidence:1.2}}}),null);
 assert.equal(parseMediaDecision({answers:{decision:{choice:'unknown',confidence:0.9}}}),null);
});
test('phone detection catches Angola and international numbers in OCR text',()=>{
 assert.equal(phoneEvidence('WhatsApp: +244 923 456 789').confidence,'high');
 assert.equal(phoneEvidence('Ligue 923-456-789').confidence,'high');
 assert.equal(phoneEvidence('Contacto: 244 923 456 789').confidence,'high');
 assert.equal(phoneEvidence('Call us at +351 912 345 678').confidence,'high');
});
test('unlabelled local nine-digit sequence is sent to human review, not auto-blocked',()=>{
 assert.equal(phoneEvidence('Referência 923456789').confidence,'review');
 assert.equal(phoneEvidence('Produto modelo 123456789').found,false);
});
test('listing image with phone number is blocked before vision publication',async()=>{
 let visionCalled=false;
 const env={AI:{run:async(model,input)=>{
  if(model===OCR_MODEL)return {answer:'Contacte pelo WhatsApp: +244 923 456 789'};
  visionCalled=true;return {answers:{decision:{choice:'allow',confidence:0.99},safety_priority:{type:'noul',noul:0.01}}};
 }}};
 const r=await moderateImageWithAI(env,{bytes:new Uint8Array([1,2,3]),contentType:'image/jpeg',context:'Fotografia de anúncio abc'});
 assert.equal(r.decision,'block');assert.equal(r.layer,'image_ocr_phone');assert.equal(visionCalled,false);
});
test('ambiguous phone-like text in listing image goes to review',async()=>{
 const r=await moderateImageWithAI(envFor('Referência 923456789'),{bytes:new Uint8Array([1]),contentType:'image/jpeg',context:'Fotografia de anúncio'});
 assert.equal(r.decision,'review');assert.equal(r.layer,'image_ocr_phone_review');
});
test('OCR outage or unreadable OCR fails closed for listing images',async()=>{
 const env={AI:{run:async()=>({})}};
 const r=await moderateImageWithAI(env,{bytes:new Uint8Array([1]),contentType:'image/png',context:'Fotografia de anúncio'});
 assert.equal(r.decision,'review');assert.equal(r.layer,'image_ocr_unavailable');
});
test('listing image with no phone continues to visual moderation',async()=>{
 const r=await moderateImageWithAI(envFor('Anúncio de cadeira, preço 25.000 Kz'),{bytes:new Uint8Array([1]),contentType:'image/png',context:'Fotografia de anúncio'});
 assert.equal(r.decision,'publish');assert.equal(r.layer,'vision');
});
test('non-listing image does not apply listing-only phone policy',async()=>{
 let calls=0;
 const env={AI:{run:async()=>{calls++;return {answers:{decision:{choice:'allow',confidence:0.93},safety_priority:{type:'noul',noul:0.01}}}}}};
 const r=await moderateImageWithAI(env,{bytes:new Uint8Array([1]),contentType:'image/png',context:'Fotografia de perfil'});
 assert.equal(r.decision,'publish');assert.equal(calls,1);
});
test('safe image is published only with high confidence after OCR',async()=>{
 const r=await moderateImageWithAI(envFor('Produto: cadeira'),{bytes:new Uint8Array([137,80,78,71]),contentType:'image/png',context:'Fotografia de anúncio'});
 assert.equal(r.decision,'publish');assert.equal(r.layer,'vision');
});
test('ambiguous or low-confidence image goes to human review',async()=>{
 const r=await moderateImageWithAI(envFor('Produto: cadeira',{choice:'allow',confidence:0.71}),{bytes:new Uint8Array([1,2,3]),contentType:'image/jpeg',context:'Fotografia de perfil'});
 assert.equal(r.decision,'review');
});
test('high-confidence clear violation is blocked without account sanction',async()=>{
 const r=await moderateImageWithAI(envFor('sem texto',{choice:'block',confidence:0.97}),{bytes:new Uint8Array([1,2,3]),contentType:'image/jpeg',context:'Fotografia de perfil'});
 assert.equal(r.decision,'block');assert.equal(r.layer,'vision');
});
test('AI outage, missing binding, unsupported type and oversize fail closed to review',async()=>{
 const cases=[
  [null,{bytes:new Uint8Array([1]),contentType:'image/png'}],
  [{AI:{run:async()=>{throw Error('quota')}}},{bytes:new Uint8Array([1]),contentType:'image/png'}],
  [{AI:{run:async()=>({})}},{bytes:new Uint8Array([1]),contentType:'image/gif'}],
  [{AI:{run:async()=>({})}},{bytes:new Uint8Array(MAX_IMAGE_BYTES+1),contentType:'image/png'}]
 ];
 for(const [env,input] of cases){const r=await moderateImageWithAI(env,input);assert.equal(r.decision,'review')}
});

test('video moderation uses Clef Omni and only publishes a high-confidence allow',async()=>{
 let called=false;
 const env={AI:{run:async(model,input)=>{
  called=true;assert.equal(model,'@cf/cloudflare/clef-omni');assert.equal(input.videos.length,1);
  return {answers:{decision:{choice:'allow',confidence:0.94},safety_priority:{type:'noul',noul:0.01}}};
 }}};
 const r=await moderateVideoWithAI(env,{bytes:new Uint8Array([0,0,0,24,102,116,121,112]),contentType:'video/mp4',context:'Vídeo de portefólio'});
 assert.equal(called,true);assert.equal(r.decision,'publish');assert.equal(r.layer,'video');
});
test('video moderation blocks only a high-confidence clear violation',async()=>{
 const env={AI:{run:async()=>({answers:{decision:{choice:'block',confidence:0.97},safety_priority:{type:'noul',noul:0.01}}})}};
 const r=await moderateVideoWithAI(env,{bytes:new Uint8Array([0,0,0,24,102,116,121,112]),contentType:'video/mp4'});
 assert.equal(r.decision,'block');
});
test('video ambiguity, AI outage, missing binding and oversized files fail closed',async()=>{
 const data=new Uint8Array([0,0,0,24,102,116,121,112]);
 const cases=[
  [{AI:{run:async()=>({answers:{decision:{choice:'allow',confidence:0.6},safety_priority:{type:'noul',noul:0.01}}})}},data],
  [{AI:{run:async()=>{throw Error('quota')}}},data],
  [null,data],
  [{AI:{run:async()=>({})}},new Uint8Array(MAX_VIDEO_BYTES+1)]
 ];
 for(const [env,bytes] of cases){const r=await moderateVideoWithAI(env,{bytes,contentType:'video/mp4'});assert.equal(r.decision,'review')}
});

test('Moondream empty response falls back to Llama 4 Scout OCR',async()=>{
 const calls=[];
 const env={AI:{run:async(model,input)=>{
  calls.push(model);
  if(model===OCR_MODEL)return {};
  assert.equal(model,OCR_FALLBACK_MODEL);
  assert.equal(input.messages[0].content[1].type,'image_url');
  return {response:'WhatsApp +244 923 456 789'};
 }}};
 const r=await (await import('../src/moderation-media.mjs')).extractImageText(env,{bytes:new Uint8Array([1,2,3]),contentType:'image/png'});
 assert.equal(r.ok,true);assert.match(r.text,/\+244 923 456 789/);
 assert.deepEqual(calls,[OCR_MODEL,OCR_FALLBACK_MODEL]);
});
test('listing phone number is still blocked when OCR uses fallback model',async()=>{
 const env={AI:{run:async(model)=>{
  if(model===OCR_MODEL)return {};
  if(model===OCR_FALLBACK_MODEL)return {response:'WhatsApp: +244 923 456 789'};
  throw Error('Vision must not run after a phone match');
 }}};
 const r=await moderateImageWithAI(env,{bytes:new Uint8Array([1,2,3]),contentType:'image/png',context:'Fotografia de anúncio'});
 assert.equal(r.decision,'block');assert.equal(r.layer,'image_ocr_phone');
});
test('both OCR models unavailable means human review, never automatic publication',async()=>{
 const env={AI:{run:async()=>({})}};
 const r=await moderateImageWithAI(env,{bytes:new Uint8Array([1,2,3]),contentType:'image/png',context:'Fotografia de anúncio'});
 assert.equal(r.decision,'review');assert.equal(r.layer,'image_ocr_unavailable');
});

test('visual safety priority flags exploitation or consent ambiguity for urgent human review',async()=>{
 const env={AI:{run:async()=>({answers:{decision:{choice:'allow',confidence:0.99},safety_priority:{type:'noul',noul:0.72}}})}};
 const image=await moderateImageWithAI(env,{bytes:new Uint8Array([1]),contentType:'image/png',context:'Fotografia de perfil'});
 assert.equal(image.decision,'review');assert.equal(image.category,'safety_priority');assert.equal(image.layer,'vision_safety');
 const video=await moderateVideoWithAI(env,{bytes:new Uint8Array([0,0,0,24,102,116,121,112]),contentType:'video/mp4'});
 assert.equal(video.decision,'review');assert.equal(video.category,'safety_priority');assert.equal(video.layer,'video_safety');
});
test('missing safety priority answer prevents automatic publication',async()=>{
 const env={AI:{run:async()=>({answers:{decision:{choice:'allow',confidence:0.99}}})}};
 const r=await moderateImageWithAI(env,{bytes:new Uint8Array([1]),contentType:'image/png',context:'Fotografia de perfil'});
 assert.equal(r.decision,'review');assert.equal(r.layer,'vision_invalid');
});
