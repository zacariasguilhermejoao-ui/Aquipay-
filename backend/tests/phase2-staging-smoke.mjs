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
async function request(path,body,token,method){
 const headers={origin:'https://localhost'};if(body)headers['content-type']='application/json';if(token)headers.authorization='Bearer '+token;
 const response=await fetch(base+path,{method:method||(body?'POST':'GET'),headers,body:body?JSON.stringify(body):undefined});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(path+' returned '+response.status+': '+(data.error||'unknown error'));
 return data;
}
const health=await request('/api/health');if(health.ok!==true)throw new Error('staging health failed');
const registration=await request('/api/auth/register',{name:'AquiPay Staging CI',email,password,accountType:'business',ageConfirmed:true,termsAccepted:true,termsVersion:'1.0-2026-12-10'});
if(!registration.token||!registration.user?.id||registration.user.accountType!=='business'||registration.user.activeProfileType!=='business')throw new Error('business account registration did not preserve the selected account type');
const initialBusiness=await request('/api/business-profile',undefined,registration.token);if(!initialBusiness.profile)throw new Error('business signup did not create its business profile');
await request('/api/business-profile',{displayName:'AquiPay Staging Empresa',legalName:'AquiPay Staging Empresa Lda',description:'Perfil empresarial isolado para testes.'},registration.token);
const savedBusiness=await request('/api/business-profile',undefined,registration.token);if(savedBusiness.profile?.displayName!=='AquiPay Staging Empresa')throw new Error('business profile was not saved');
const personalMode=await request('/api/profile/active',{activeProfileType:'personal'},registration.token,'PATCH');if(personalMode.activeProfileType!=='personal')throw new Error('could not switch to personal profile');
const businessMode=await request('/api/profile/active',{activeProfileType:'business'},registration.token,'PATCH');if(businessMode.activeProfileType!=='business')throw new Error('could not switch back to business profile');
const login=await request('/api/auth/login',{email,password});if(login.user?.accountType!=='business'||login.user?.activeProfileType!=='business')throw new Error('business account type/profile did not persist after email login');
const listing=await request('/api/listings',{kind:'job',title:'Assistente administrativo para equipa comercial',description:'Empresa procura assistente administrativo para organizar documentos, apoiar a equipa comercial e responder a clientes. Trabalho remunerado com funções e condições descritas claramente.',currency:'AOA',country:'AO',province:'Luanda',city:'Luanda',jobDetails:{skills:'Excel, comunicação',requirements:'Ensino médio',responsibilities:'Organizar documentos',salaryType:'range',salaryMin:120000,salaryMax:180000,salaryPeriod:'monthly',contractType:'permanent',schedule:'Segunda a sexta',applicationDeadline:'2027-01-15'}},registration.token);
if(!listing.ok&&listing.status!=='pending_review')throw new Error('staging moderation returned an unexpected result');
if(listing.status!=='pending_review'&&!listing.id)throw new Error('listing was not created or placed in review');
if(listing.id){const feed=await request('/api/listings?kind=job',undefined,registration.token);const stored=feed.listings?.find(x=>x.id===listing.id);const details=stored?.job_details_json?JSON.parse(stored.job_details_json):null;if(details?.skills!=='Excel, comunicação'||details?.salaryMin!==120000||details?.salaryMax!==180000||details?.applicationDeadline!=='2027-01-15')throw new Error('structured business job details were not returned from the feed');const shared=await request('/api/public/listings/'+encodeURIComponent(listing.id),undefined,registration.token);const sharedDetails=shared.listing?.job_details_json?JSON.parse(shared.listing.job_details_json):null;if(sharedDetails?.salaryMax!==180000)throw new Error('structured job details were not returned by the public listing endpoint');}
const sellerToken=registration.token;
const bidderOne=await request('/api/auth/register',{name:'Leilão Teste Licitante Um',email:'aquipay.auction.one+'+run+'@gmail.com',password:'Staging-'+crypto.randomUUID()+'-A9!',ageConfirmed:true,termsAccepted:true,termsVersion:'1.0-2026-12-10'});
const bidderTwo=await request('/api/auth/register',{name:'Leilão Teste Licitante Dois',email:'aquipay.auction.two+'+run+'@gmail.com',password:'Staging-'+crypto.randomUUID()+'-A9!',ageConfirmed:true,termsAccepted:true,termsVersion:'1.0-2026-12-10'});
if(bidderOne.user?.accountType!=='personal')throw new Error('personal account did not retain its selected/default account type');
const personalJob=await request('/api/listings',{kind:'job',title:'Designer freelancer conta pessoal',description:'Profissional independente procura novos projectos de design e criação de conteúdos digitais.',currency:'AOA',country:'AO',province:'Luanda',city:'Luanda',jobDetails:{skills:'Design gráfico',requirements:'Portfólio',responsibilities:'Criar peças gráficas',salaryType:'fixed',salaryMin:50000,salaryPeriod:'project'}},bidderOne.token);
if(!personalJob.id)throw new Error('personal account could not publish a job');
const personalFeed=await request('/api/listings?kind=job',undefined,bidderOne.token);const personalStored=personalFeed.listings?.find(x=>x.id===personalJob.id);if(!personalStored?.job_details_json||JSON.parse(personalStored.job_details_json).salaryMin!==50000)throw new Error('personal job details were not persisted');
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
