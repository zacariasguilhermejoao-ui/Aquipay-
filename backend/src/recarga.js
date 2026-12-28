const START='2026-12-28T00:00:00.000Z',END='2027-01-02T22:59:59.000Z',TOTAL=10;
export async function handleRecharge(req,env,me,isAdmin,p,{out,err,push}){
  const db=env.DB,m=req.method,now=new Date().toISOString();
  const steps=async()=>{const r=await db.prepare("SELECT u.created_at AS joined,(SELECT avatar_key FROM profiles WHERE user_id=u.id) AS avatar,(SELECT COUNT(*) FROM listings WHERE owner_id=u.id AND status='active') AS posts FROM users u WHERE u.id=?").bind(me.id).first();
    return{isNew:new Date(r.joined).getTime()>=Date.parse(START),photo:!!r.avatar,post:r.posts>0}};
  if(p==='/api/recharge'&&m==='GET'){
    const mine=await db.prepare('SELECT sent_at FROM recharge_entries WHERE user_id=?').bind(me.id).first();
    const {results:w}=await db.prepare('SELECT u.name,r.phone,r.sent_at FROM recharge_entries r JOIN users u ON u.id=r.user_id WHERE r.sent_at IS NOT NULL ORDER BY r.sent_at').all();
    const data={open:now<=END&&w.length<TOTAL,total:TOTAL,sent:w.length,joined:!!mine,received:!!mine?.sent_at,steps:await steps(),
      winners:w.map(x=>({name:String(x.name).trim().split(/\s+/)[0],phone:'9•• ••• •'+x.phone.slice(-2),date:x.sent_at}))};
    if(isAdmin)data.pending=(await db.prepare("SELECT r.user_id AS id,u.name,r.phone,r.operator,(SELECT avatar_key IS NOT NULL FROM profiles WHERE user_id=u.id) AS photo,(SELECT COUNT(*) FROM listings WHERE owner_id=u.id AND status='active') AS posts FROM recharge_entries r JOIN users u ON u.id=r.user_id WHERE r.sent_at IS NULL ORDER BY r.created_at LIMIT 200").all()).results;
    return out(data);
  }
  if(p==='/api/recharge/join'&&m==='POST'){
    if(now>END)return err('A campanha já terminou.',409);
    const b=await req.json().catch(()=>({})),phone='+244'+String(b.phone||'').replace(/\D/g,'').replace(/^244/,'');
    if(!/^\+2449\d{8}$/.test(phone))return err('Escreve um número angolano com 9 dígitos.');
    if(!['Unitel','Africell'].includes(b.operator))return err('Escolhe Unitel ou Africell.');
    if(b.consent!==true)return err('É preciso aceitar as regras.');
    const s=await steps();
    if(!s.isNew)return err('Esta campanha é só para contas novas.',403);
    if(!s.photo||!s.post)return err('Falta pôr foto no perfil e publicar um anúncio.',409);
    try{await db.prepare('INSERT INTO recharge_entries(user_id,phone,operator,created_at) VALUES(?,?,?,?)').bind(me.id,phone,b.operator,now).run()}
    catch{return err('Esta conta ou este número já está a participar.',409)}
    return out({ok:true},201);
  }
  if(p==='/api/admin/recharge/send'&&m==='POST'){
    if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
    const b=await req.json().catch(()=>({}));
    const r=await db.prepare('UPDATE recharge_entries SET sent_at=?,sent_by=? WHERE user_id=? AND sent_at IS NULL AND (SELECT COUNT(*) FROM recharge_entries WHERE sent_at IS NOT NULL)<?').bind(now,me.id,String(b.userId||''),TOTAL).run();
    if(!r.meta.changes)return err('Já foi enviada ou o limite de 10 foi atingido.',409);
    await push(String(b.userId),'Recebeste internet','1 GB de internet foi enviado para o teu número.');
    return out({ok:true});
  }
  return err('Não encontrado.',404);
}
