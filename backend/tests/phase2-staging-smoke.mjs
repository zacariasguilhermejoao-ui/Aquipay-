const base=process.env.AQUIPAY_STAGING_URL||'https://aquipay-api-phase2-staging.osamariches.workers.dev';
const run=process.env.GITHUB_RUN_ID||Date.now().toString();
const email='aquipay.phase2.ci+'+run+'@gmail.com';
const password='Staging-'+crypto.randomUUID()+'-A9!';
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
process.stdout.write(JSON.stringify({health:'ok',registration:'ok',moderationStatus:listing.status||'published',stagingOnly:true})+'\n');
