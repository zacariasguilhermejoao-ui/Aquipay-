// Cria as tabelas das lojas (migrações 0029 e 0030) antes de publicar a API. Pode correr várias vezes.
import { readFile } from 'node:fs/promises';
const token=process.env.CLOUDFLARE_D1_API_TOKEN;
if(!token)throw new Error('Define CLOUDFLARE_D1_API_TOKEN com permissão D1 Write.');
const config=JSON.parse(await readFile(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
const db=config.d1_databases.find(x=>x.binding==='DB');
for(const file of ['0029_stores.sql','0030_store_quota_reports.sql','0033_community.sql','0034_gender.sql','0035_read_indexes.sql']){
  const text=await readFile(new URL('../migrations/'+file,import.meta.url),'utf8');
  for(const sql of text.split(';').map(x=>x.trim()).filter(Boolean)){
    const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${config.account_id}/d1/database/${db.database_id}/query`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({sql})});
    const j=await r.json().catch(()=>({}));
    if((!r.ok||j.success!==true)&&!JSON.stringify(j.errors||[]).includes('duplicate column'))throw new Error(`${file}: ${(j.errors||[]).map(x=>x.message).join('; ')||r.status}`);
  }
  console.log('Aplicada',file);
}
