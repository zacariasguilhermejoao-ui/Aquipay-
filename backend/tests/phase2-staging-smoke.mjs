const base=process.env.AQUIPAY_STAGING_URL||'https://aquipay-api-phase2-staging.osamariches.workers.dev';
const run=(process.env.GITHUB_RUN_ID||'run')+'-'+Date.now().toString();
const email='aquipay.phase2.ci+'+run+'@gmail.com';
const password='Staging-'+crypto.randomUUID()+'-A9!';
async function attempt(path,body,token){
 const headers={origin:'https://localhost'};if(body)headers['content-type']='application/json';if(token)headers.authorization='Bearer '+token;
 const response=await fetch(base+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
 const data=await response.json().catch(()=>({}));
 return {status:response.status,data};
}
async function request(path,body,token){
 const headers={origin:'https://localhost'};if(body)headers['content-type']='application/json';if(token)headers.authorization='Bearer '+token;
 const response=await fetch(base+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(path+' returned '+response.status+': '+(data.error||'unknown error'));
 return data;
}
const health=await request('/api/health');if(health.ok!==true)throw new Error('staging health failed');
const registration=await request('/api/auth/register',{name:'AquiPay Staging CI',email,password,ageConfirmed:true,termsAccepted:true,termsVersion:'1.0-2026-12-10'});
if(!registration.token||!registration.user?.id)throw new Error('staging registration did not return a session');
const listing=await request('/api/listings',{kind:'job',title:'Assistente administrativo para equipa comercial',description:'Empresa procura assistente administrativo para organizar documentos, apoiar a equipa comercial e responder a clientes. Trabalho remunerado com funções e condições descritas claramente.',currency:'AOA',country:'AO',province:'Luanda',city:'Luanda'},registration.token);
if(!listing.ok&&listing.status!=='pending_review')throw new Error('staging moderation returned an unexpected result');
if(listing.status!=='pending_review'&&!listing.id)throw new Error('listing was not created or placed in review');
const sellerToken=registration.token;
const bidderOne=await request('/api/auth/register',{name:'Leilão Teste Licitante Um',email:'aquipay.auction.one+'+run+'@gmail.com',password:'Staging-'+crypto.randomUUID()+'-A9!',ageConfirmed:true,termsAccepted:true,termsVersion:'1.0-2026-12-10'});
const bidderTwo=await request('/api/auth/register',{name:'Leilão Teste Licitante Dois',email:'aquipay.auction.two+'+run+'@gmail.com',password:'Staging-'+crypto.randomUUID()+'-A9!',ageConfirmed:true,termsAccepted:true,termsVersion:'1.0-2026-12-10'});
const auctionListing=await request('/api/listings',{kind:'product',title:'Produto de teste para leilão real',description:'Produto de teste para validar lances reais, privacidade dos licitantes e escolha do vendedor no ambiente isolado de staging.',currency:'AOA',country:'AO',province:'Luanda',city:'Luanda',auction:{enabled:true,startPriceMinor:100000,currency:'AOA',durationDays:1}},sellerToken);
if(!auctionListing.id||auctionListing.auction?.enabled!==true)throw new Error('staging auction was not created');
const auctionPath='/api/auctions/'+encodeURIComponent(auctionListing.id);
const sellerOwnBid=await attempt(auctionPath+'/bids',{amountMinor:100100,hideName:false},sellerToken);
if(sellerOwnBid.status!==403)throw new Error('auction seller was allowed to bid on their own listing');
const firstBid=await request(auctionPath+'/bids',{amountMinor:100100,hideName:true},bidderOne.token);
const duplicateBid=await attempt(auctionPath+'/bids',{amountMinor:100100,hideName:false},bidderTwo.token);
if(duplicateBid.status!==409||duplicateBid.data.code!=='bid_not_high_enough')throw new Error('server accepted a bid that did not exceed the current highest bid');
await request(auctionPath+'/bids',{amountMinor:100200,hideName:false},bidderTwo.token);
const sellerView=await request(auctionPath,undefined,sellerToken);
const publicView=await request(auctionPath,undefined,bidderTwo.token);
const hidden=sellerView.bids.find(x=>x.bidId===firstBid.bidId);
const hiddenPublic=publicView.bids.find(x=>x.amountMinor===100100);
if(!hidden?.bidderName||hiddenPublic?.bidderName!==null)throw new Error('hidden bidder name was not restricted to the seller');
const concurrent=await Promise.all([
 attempt(auctionPath+'/bids',{amountMinor:100300,hideName:false},bidderOne.token),
 attempt(auctionPath+'/bids',{amountMinor:100300,hideName:false},bidderTwo.token)
]);
if(concurrent.filter(x=>x.status===201).length!==1||concurrent.filter(x=>x.status===409).length!==1)throw new Error('concurrent bids were not serialized by the server');
const finalSellerView=await request(auctionPath,undefined,sellerToken);
const chosen=finalSellerView.bids.find(x=>x.bidId===firstBid.bidId);
if(!chosen)throw new Error('seller cannot see bidder identities or bid IDs');
await request(auctionPath+'/choose',{bidId:chosen.bidId},sellerToken);
const closed=await request(auctionPath,undefined,sellerToken);
if(closed.auction.status!=='closed'||closed.auction.selectedBidId!==chosen.bidId)throw new Error('seller could not choose a non-highest bid');
const secondAuction=await attempt('/api/listings',{kind:'product',title:'Segundo leilão diário de teste',description:'Segundo produto de teste para validar o limite diário Free de um leilão.',currency:'AOA',country:'AO',province:'Luanda',city:'Luanda',auction:{enabled:true,startPriceMinor:50000,currency:'AOA',durationDays:1}},sellerToken);
if(secondAuction.status!==429||secondAuction.data.code!=='auction_daily_limit')throw new Error('Free daily auction limit was not enforced');
process.stdout.write(JSON.stringify({health:'ok',registration:'ok',moderationStatus:listing.status||'published',auction:'real staging bids, privacy, concurrency, seller choice and Free daily limit passed',stagingOnly:true})+'\\n');
