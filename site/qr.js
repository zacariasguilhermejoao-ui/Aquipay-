// QR do perfil: gerador próprio (bytes, correção H, versões 1-10) com o logótipo ao centro.
(()=>{
const ECC=[0,17,28,22,16,22,28,26,26,24,28],BLOCKS=[0,1,1,2,4,4,4,5,6,8,8],TOTAL=[0,26,44,70,100,134,172,196,242,292,346];
const ALIGN=[[],[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
const mul=(x,y)=>{let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11d);z^=((y>>>i)&1)*x}return z&255};
function divisor(n){const r=Array(n).fill(0);r[n-1]=1;let root=1;for(let i=0;i<n;i++){for(let j=0;j<n;j++){r[j]=mul(r[j],root);if(j+1<n)r[j]^=r[j+1]}root=mul(root,2)}return r}
function remainder(data,div){const r=div.map(()=>0);for(const b of data){const f=b^r.shift();r.push(0);div.forEach((c,i)=>r[i]^=mul(c,f))}return r}
function codewords(bytes){
  let v=1;for(;v<=10;v++)if(4+(v<10?8:16)+bytes.length*8<=(TOTAL[v]-ECC[v]*BLOCKS[v])*8)break;
  if(v>10)throw new Error('Link demasiado longo para o QR.');
  const cap=TOTAL[v]-ECC[v]*BLOCKS[v],bits=[],put=(x,n)=>{for(let i=n-1;i>=0;i--)bits.push((x>>>i)&1)};
  put(4,4);put(bytes.length,v<10?8:16);bytes.forEach(b=>put(b,8));put(0,Math.min(4,cap*8-bits.length));put(0,(8-bits.length%8)%8);
  for(let p=236;bits.length<cap*8;p^=236^17)put(p,8);
  const data=[];for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(''),2));
  const nb=BLOCKS[v],short=nb-TOTAL[v]%nb,len=Math.floor(TOTAL[v]/nb)-ECC[v],div=divisor(ECC[v]),ds=[],es=[];
  for(let i=0,k=0;i<nb;i++){const d=data.slice(k,k+=len+(i<short?0:1));ds.push(d);es.push(remainder(d,div))}
  const out=[];for(let i=0;i<=len;i++)ds.forEach(d=>i<d.length&&out.push(d[i]));for(let i=0;i<ECC[v];i++)es.forEach(e=>out.push(e[i]));
  return {v,out};
}
function matrix(text){
  const {v,out}=codewords([...new TextEncoder().encode(text)]),n=v*4+17;
  const m=Array.from({length:n},()=>Array(n).fill(false)),fixed=m.map(r=>r.slice());
  const set=(x,y,d)=>{m[y][x]=!!d;fixed[y][x]=true};
  for(let i=0;i<n;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  for(const [cx,cy] of [[3,3],[n-4,3],[3,n-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const x=cx+dx,y=cy+dy,r=Math.max(Math.abs(dx),Math.abs(dy));if(x>=0&&x<n&&y>=0&&y<n)set(x,y,r!==2&&r!==4)}
  const a=ALIGN[v],last=a.length-1;
  a.forEach((cx,i)=>a.forEach((cy,j)=>{if((!i&&!j)||(!i&&j===last)||(i===last&&!j))return;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(cx+dx,cy+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)}));
  const format=mask=>{const d=16|mask;let r=d;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);const b=((d<<10)|r)^0x5412,g=i=>(b>>>i)&1;
    for(let i=0;i<=5;i++)set(8,i,g(i));set(8,7,g(6));set(8,8,g(7));set(7,8,g(8));for(let i=9;i<15;i++)set(14-i,8,g(i));
    for(let i=0;i<8;i++)set(n-1-i,8,g(i));for(let i=8;i<15;i++)set(8,n-15+i,g(i));set(8,n-8,1)};
  format(0);
  if(v>=7){let r=v;for(let i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1f25);const b=(v<<12)|r;for(let i=0;i<18;i++){const x=n-11+i%3,y=Math.floor(i/3);set(x,y,(b>>>i)&1);set(y,x,(b>>>i)&1)}}
  let k=0;for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let t=0;t<n;t++)for(let j=0;j<2;j++){const x=right-j,y=((right+1)&2)===0?n-1-t:t;if(!fixed[y][x]&&k<out.length*8){m[y][x]=!!((out[k>>>3]>>>(7-(k&7)))&1);k++}}}
  const M=[(x,y)=>(x+y)%2,(x,y)=>y%2,x=>x%3,(x,y)=>(x+y)%3,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2,(x,y)=>x*y%2+x*y%3,(x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2];
  const apply=k=>{for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(!fixed[y][x]&&M[k](x,y)===0)m[y][x]=!m[y][x]};
  const penalty=()=>{let p=0,dark=0;for(let y=0;y<n;y++){let rr=1,rc=1;for(let x=0;x<n;x++){if(m[y][x])dark++;if(x){if(m[y][x]===m[y][x-1]){if(++rr===5)p+=3;else if(rr>5)p++}else rr=1;if(m[x][y]===m[x-1][y]){if(++rc===5)p+=3;else if(rc>5)p++}else rc=1;if(y&&m[y][x]===m[y][x-1]&&m[y][x]===m[y-1][x]&&m[y][x]===m[y-1][x-1])p+=3}}}return p+Math.floor(Math.abs(dark*20-n*n*10)/(n*n))*10};
  let best=0,low=Infinity;for(let i=0;i<8;i++){apply(i);format(i);const p=penalty();if(p<low){low=p;best=i}apply(i)}
  apply(best);format(best);return m;
}
// Retira os quadrados por baixo do logótipo, sem caixa por trás.
function parts(text){const m=matrix(text),n=m.length,w=n*.3,h=w*571/947;let d='';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(m[y][x]&&!(Math.abs(x+.5-n/2)<w/2+.5&&Math.abs(y+.5-n/2)<h/2+.5))d+=`M${x} ${y}h1v1h-1z`;
  return {n,w,h,d}}
const svg=text=>{const q=parts(text);return `<svg viewBox="-4 -4 ${q.n+8} ${q.n+8}" width="100%" role="img" aria-label="QR do meu perfil"><rect x="-4" y="-4" width="${q.n+8}" height="${q.n+8}" fill="#fff"/><path fill="#0b1220" d="${q.d}"/><image href="brand-mark.svg" x="${(q.n-q.w)/2}" y="${(q.n-q.h)/2}" width="${q.w}" height="${q.h}"/></svg>`};
async function png(text,name){
  const q=parts(text),c=document.createElement('canvas'),s=900,u=s/(q.n+8),g=c.getContext('2d'),logo=new Image();
  logo.src='brand-mark.svg';await logo.decode();c.width=s;c.height=s+110;g.fillStyle='#fff';g.fillRect(0,0,s,s+110);
  g.save();g.translate(4*u,4*u);g.scale(u,u);g.fillStyle='#0b1220';g.fill(new Path2D(q.d));g.drawImage(logo,(q.n-q.w)/2,(q.n-q.h)/2,q.w,q.h);g.restore();
  g.fillStyle='#0b1220';g.font='700 44px sans-serif';g.textAlign='center';g.fillText(name,s/2,s+40,s-60);
  const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='aquipay-qr.png';document.body.appendChild(a);a.click();a.remove();
}
window.AqQR={matrix,svg,png};
})();
