const DEF={ver:0,brand:'ALVSKYY OG',closed:false,title:'Website ditutup',reason:'',msg:null,features:[],
media:{video:[0,1].map(i=>({id:'bv'+i,name:'Video live '+(i+1),src:'builtin:'+i})),audio:[0,1,2,3,4].map(i=>({id:'ba'+i,name:i?'Musik '+(i+1):'Inti Audio AZA',src:'builtin:'+i}))}};
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
const esc=t=>String(t).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const txt=(v,n)=>String(v??'').trim().slice(0,n);
const link=v=>/^https:\/\//i.test(v||'')?txt(v,500):'';
async function load(env){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS s(k TEXT PRIMARY KEY,v TEXT)').run();
  const r=await env.DB.prepare("SELECT v FROM s WHERE k='state'").first();
  const s=r?JSON.parse(r.v):structuredClone(DEF);
  if(s.brand==='Lucent Archive'){s.brand=DEF.brand;s.ver=(s.ver||0)+1}
  return s;
}
async function save(env,s){s.ver=Date.now();await env.DB.prepare("INSERT OR REPLACE INTO s VALUES('state',?)").bind(JSON.stringify(s)).run();return json(s)}
async function owner(req,env){
  const sid=cookie(req,'sid');
  if(!sid||!env.DB)return false;
  try{const r=await env.DB.prepare("SELECT email FROM u WHERE token=? AND salt='owner'").bind(sid).first();return !!r&&isOwner(env,r.email)}catch(e){return false}
}
async function media(req,env,key){
  const {value,metadata}=await env.MEDIA.getWithMetadata(key,'arrayBuffer');
  if(!value)return new Response('Tidak ditemukan',{status:404});
  const size=value.byteLength,h={'content-type':metadata.type,'accept-ranges':'bytes','x-content-type-options':'nosniff','cache-control':'public,max-age=31536000,immutable'};
  const m=/bytes=(\d*)-(\d*)/.exec(req.headers.get('range')||'');
  if(!m||(!m[1]&&!m[2]))return new Response(value,{headers:h});
  const start=m[1]?+m[1]:Math.max(0,size-+m[2]),end=m[1]&&m[2]?Math.min(+m[2],size-1):size-1;
  if(start>end||start>=size)return new Response(null,{status:416,headers:{'content-range':`bytes */${size}`}});
  h['content-range']=`bytes ${start}-${end}/${size}`;
  return new Response(value.slice(start,end+1),{status:206,headers:h});
}
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function hash(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},k,256))}
async function auth(req,env,p){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS u(email TEXT PRIMARY KEY,salt TEXT,hash TEXT,token TEXT)').run();
  const token=/(?:^|; )sid=([\w-]+)/.exec(req.headers.get('cookie')||'')?.[1];
  const reply=(d,sid,age)=>{const r=json(d);r.headers.set('set-cookie',`sid=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax${age===undefined?'':'; Max-Age='+age}`);return r};
  if(p==='/api/me'){const u=token&&await env.DB.prepare('SELECT email FROM u WHERE token=?').bind(token).first();return json({email:u?u.email:''})}
  if(req.method!=='POST'||!(req.headers.get('content-type')||'').startsWith('application/json'))return json({error:'Permintaan tidak valid'},400);
  if(p==='/api/signout'){if(token)await env.DB.prepare("UPDATE u SET token='' WHERE token=?").bind(token).run();return reply({email:''},'',0)}
  const b=await req.json(),email=txt(b.email,120).toLowerCase(),pw=String(b.password||'');
  if(!/^\S+@\S+\.\S+$/.test(email)||pw.length<8||pw.length>100)return json({error:'Email atau password tidak valid (min. 8 karakter)'},400);
  if(isOwner(env,email)){
    if(p!=='/api/signin')return json({error:'Email ini khusus owner, gunakan Masuk'},403);
    if(!await ownerPw(env,pw))return json({error:'Email atau password salah'},401);
    const sid=crypto.randomUUID();await session(env,email,sid,'owner');
    return reply({email,owner:true},sid,b.remember?2592000:undefined);
  }
  const u=await env.DB.prepare('SELECT * FROM u WHERE email=?').bind(email).first(),sid=crypto.randomUUID();
  if(p==='/api/register'){if(u)return json({error:'Email sudah terdaftar'},409);const salt=crypto.randomUUID();
    await env.DB.prepare('INSERT INTO u VALUES(?,?,?,?)').bind(email,salt,await hash(pw,salt),sid).run()}
  else{if(!u||await hash(pw,u.salt)!==u.hash)return json({error:'Email atau password salah'},401);
    await env.DB.prepare('UPDATE u SET token=? WHERE email=?').bind(sid,email).run()}
  return reply({email},sid,b.remember?2592000:undefined);
}
const PROV={
 google:{auth:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'openid email'},
 github:{auth:'https://github.com/login/oauth/authorize',token:'https://github.com/login/oauth/access_token',scope:'user:email'}};
// Akun owner. Yang disimpan hanya hash password (PBKDF2), bukan password asli.
// Secret OWNER_EMAIL / OWNER_PASSWORD di Cloudflare akan menggantikan nilai ini.
const OWNER={email:'alvamni0@gmail.com',salt:'d53972ba29ce0cae76e8118672de037f',hash:'b4e9523a9981c5d5c31bdba05e6332c92febdf4743fdd37de7c0e233d57b76e6'};
const isOwner=(env,email)=>email===(env.OWNER_EMAIL||OWNER.email).trim().toLowerCase();
const ownerPw=async(env,pw)=>env.OWNER_PASSWORD?pw===env.OWNER_PASSWORD:await hash(pw,OWNER.salt)===OWNER.hash;
const cookie=(req,n)=>new RegExp('(?:^|; )'+n+'=([\\w-]+)').exec(req.headers.get('cookie')||'')?.[1];
async function session(env,email,sid,salt){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS u(email TEXT PRIMARY KEY,salt TEXT,hash TEXT,token TEXT)').run();
  await env.DB.prepare('INSERT INTO u VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET salt=excluded.salt,hash=excluded.hash,token=excluded.token').bind(email,salt,'',sid).run();
}
const go=(to,...cookies)=>{const h=new Headers({location:to,'cache-control':'no-store'});cookies.forEach(c=>h.append('set-cookie',c));return new Response(null,{status:302,headers:h})};
async function oauth(req,env,u,name,isCallback){
  const P=PROV[name],id=env[name.toUpperCase()+'_CLIENT_ID'],secret=env[name.toUpperCase()+'_CLIENT_SECRET'];
  const redirect=u.origin+'/api/oauth/'+name+'/callback',fail=m=>go('/login.html?err='+encodeURIComponent(m));
  if(!id||!secret)return fail('Login '+name+' belum diatur di Cloudflare');
  const flags='; Path=/; HttpOnly; Secure; SameSite=Lax';
  if(!isCallback){const state=crypto.randomUUID();
    return go(P.auth+'?'+new URLSearchParams({client_id:id,redirect_uri:redirect,response_type:'code',scope:P.scope,state,...(name==='google'?{prompt:'select_account'}:{})}),'ost='+state+flags+'; Max-Age=600')}
  const code=u.searchParams.get('code');
  if(!code||!u.searchParams.get('state')||u.searchParams.get('state')!==cookie(req,'ost'))return fail('Login dibatalkan, coba lagi');
  const t=await(await fetch(P.token,{method:'POST',headers:{accept:'application/json'},body:new URLSearchParams({client_id:id,client_secret:secret,code,redirect_uri:redirect,grant_type:'authorization_code'})})).json();
  if(!t.access_token)return fail('Login '+name+' gagal');
  const get=async url=>(await fetch(url,{headers:{authorization:'Bearer '+t.access_token,accept:'application/json','user-agent':'alvskyy-og'}})).json();
  let email='';
  if(name==='google'){const i=await get('https://openidconnect.googleapis.com/v1/userinfo');if(i.email_verified)email=i.email}
  else{const l=await get('https://api.github.com/user/emails');email=Array.isArray(l)?l.find(e=>e.primary&&e.verified)?.email:''}
  if(!email)return fail('Email akun belum terverifikasi');
  email=email.toLowerCase();const sid=crypto.randomUUID(),own=isOwner(env,email);
  await session(env,email,sid,own?'owner':'oauth');
  return go(own?'/owner.html':'/login.html','sid='+sid+flags+'; Max-Age=2592000');
}
// ---------- data asli (real time) ----------
const dayOf=t=>new Date(t+7*36e5).toISOString().slice(0,10); // zona WIB
const num=(v,max)=>Math.min(Math.max(Math.floor(+v)||0,0),max);
let ready;
function tables(env){
  return ready||=env.DB.batch([
    'CREATE TABLE IF NOT EXISTS v(id TEXT PRIMARY KEY,seen INTEGER)',
    'CREATE TABLE IF NOT EXISTS d(day TEXT PRIMARY KEY,views INTEGER)',
    'CREATE TABLE IF NOT EXISTS b(id TEXT PRIMARY KEY,name TEXT,owner TEXT,server TEXT,vip INTEGER,started INTEGER,seen INTEGER,messages INTEGER)',
    'CREATE TABLE IF NOT EXISTS c(day TEXT,name TEXT,n INTEGER,PRIMARY KEY(day,name))',
    'CREATE TABLE IF NOT EXISTS u(email TEXT PRIMARY KEY,salt TEXT,hash TEXT,token TEXT)'
  ].map(q=>env.DB.prepare(q))).catch(e=>{ready=null;throw e});
}
async function ping(req,env){
  await tables(env);
  const b=await req.json().catch(()=>({})),id=txt(b.id,40),now=Date.now();
  if(!/^[\w-]{8,40}$/.test(id))return json({error:'Permintaan tidak valid'},400);
  const q=[env.DB.prepare('INSERT INTO v VALUES(?,?) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen').bind(id,now)];
  if(b.view)q.push(env.DB.prepare('INSERT INTO d VALUES(?,1) ON CONFLICT(day) DO UPDATE SET views=views+1').bind(dayOf(now)));
  await env.DB.batch(q);
  return json({ok:true});
}
// Dipanggil oleh server bot kamu, memakai secret BOT_KEY
async function report(req,env){
  if(!env.BOT_KEY||req.headers.get('x-bot-key')!==env.BOT_KEY)return json({error:'Kunci bot salah'},401);
  await tables(env);
  const b=await req.json().catch(()=>({})),id=txt(b.id,60),now=Date.now();
  if(!id)return json({error:'id wajib diisi'},400);
  const q=[env.DB.prepare('INSERT INTO b VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,owner=excluded.owner,server=excluded.server,vip=excluded.vip,started=excluded.started,seen=excluded.seen,messages=messages+excluded.messages')
    .bind(id,txt(b.name,60)||'Bot',txt(b.owner,40),txt(b.server,40)||'Server 1',b.vip?1:0,num(b.startedAt,now)||now,b.online===false?0:now,num(b.messages,1e6))];
  for(const [name,n] of Object.entries(b.commands||{}).slice(0,40))if(num(n,1e6))
    q.push(env.DB.prepare('INSERT INTO c VALUES(?,?,?) ON CONFLICT(day,name) DO UPDATE SET n=n+excluded.n').bind(dayOf(now),txt(name,30),num(n,1e6)));
  await env.DB.batch(q);
  return json({ok:true});
}
async function stats(env){
  await tables(env);
  const now=Date.now(),today=dayOf(now),from=dayOf(now-13*864e5),live=now-90000;
  const [v,d,u,t,list,servers,daily,top,total]=(await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) n FROM v WHERE seen>?').bind(now-75000),
    env.DB.prepare('SELECT COALESCE(SUM(views),0) total,COALESCE(SUM(CASE WHEN day=? THEN views END),0) today FROM d').bind(today),
    env.DB.prepare('SELECT COUNT(*) n FROM u'),
    env.DB.prepare('SELECT COUNT(*) bots,COALESCE(SUM(seen>?),0) online,COALESCE(SUM(messages),0) messages FROM b').bind(live),
    env.DB.prepare('SELECT name,owner,vip,started FROM b WHERE seen>? ORDER BY started LIMIT 50').bind(live),
    env.DB.prepare('SELECT server,COUNT(*) total,SUM(seen>?) online,SUM(vip) vip FROM b GROUP BY server ORDER BY server').bind(live),
    env.DB.prepare('SELECT day,SUM(n) n FROM c WHERE day>=? GROUP BY day').bind(from),
    env.DB.prepare('SELECT name,n FROM c WHERE day=? ORDER BY n DESC LIMIT 8').bind(today),
    env.DB.prepare('SELECT COALESCE(SUM(n),0) n FROM c')
  ])).map(r=>r.results);
  const days=Array.from({length:14},(_,i)=>{const day=dayOf(now-(13-i)*864e5);return daily.find(x=>x.day===day)?.n||0});
  return json({time:now,visitors:v[0].n,views:d[0].total,viewsToday:d[0].today,accounts:u[0].n,...t[0],hits:total[0].n,list,servers,days,top});
}

export default{async fetch(req,env){
  const u=new URL(req.url),p=u.pathname;
  if(u.hostname.endsWith('.alvskyy-og.pages.dev'))return Response.redirect('https://alvskyy-og.pages.dev'+u.pathname+u.search,302);
  try{
    if(p.startsWith('/media/'))return await media(req,env,p.slice(7));
    if(p==='/api/stats')return await stats(env);
    if(p==='/api/ping'&&req.method==='POST')return await ping(req,env);
    if(p==='/api/bot/report'&&req.method==='POST')return await report(req,env);
    if(p==='/api/state'){const{codes,...pub}=await load(env);return json(pub)}
    if(p==='/api/coupon'){const c=txt(u.searchParams.get('code'),20).toUpperCase(),f=((await load(env)).codes||[]).find(x=>x.code===c);return json({percent:f?f.percent:0})}
    if(/^\/api\/(me|register|signin|signout)$/.test(p))return await auth(req,env,p);
    const o=/^\/api\/oauth\/(google|github)(\/callback)?$/.exec(p);
    if(o)return await oauth(req,env,u,o[1],!!o[2]).catch(()=>go('/login.html?err='+encodeURIComponent('Login '+o[1]+' gagal, periksa binding DB')));
    if(p.startsWith('/api/')){
      if(!await owner(req,env))return json({error:'Password salah'},401);
      if(req.method!=='POST')return json({error:'Metode salah'},405);
      const s=await load(env);
      if(p==='/api/upload'){
        if(!env.MEDIA)return json({error:'Binding MEDIA belum ada. Tambahkan KV namespace bernama MEDIA lalu deploy ulang.'},500);
        const type=u.searchParams.get('type'),ct=req.headers.get('content-type')||'';
        if(!['video','audio'].includes(type)||!(type==='video'?/^video\/(mp4|webm)$/:/^audio\/(mpeg|mp4|x-m4a|ogg|wav)$/).test(ct))return json({error:'Jenis file tidak didukung'},400);
        const data=await req.arrayBuffer();
        if(data.byteLength>20*1048576)return json({error:'Maksimal 20 MB'},413);
        const id=crypto.randomUUID();
        await env.MEDIA.put(id,data,{metadata:{type:ct}});
        s.media[type].push({id,name:txt(u.searchParams.get('name'),60)||'Tanpa judul',src:'/media/'+id});
        return save(env,s);
      }
      const b=await req.json();
      switch(b.action){
        case'login':return json(s);
        case'brand':s.brand=txt(b.brand,40)||s.brand;break;
        case'site':s.closed=!!b.closed;s.title=txt(b.title,100)||DEF.title;s.reason=txt(b.reason,500);break;
        case'message':s.msg=txt(b.text,500)?{id:Date.now(),text:txt(b.text,500)}:null;break;
        case'addFeature':if(!txt(b.name,60))return json({error:'Nama fitur wajib diisi'},400);
          s.features.push({id:crypto.randomUUID(),name:txt(b.name,60),desc:txt(b.desc,300),url:link(b.url)});break;
        case'delFeature':s.features=s.features.filter(f=>f.id!==b.id);break;
        case'rename':for(const m of s.media[b.type]||[])if(m.id===b.id)m.name=txt(b.name,60)||m.name;break;
        case'delMedia':{const l=s.media[b.type]||[],m=l.find(x=>x.id===b.id);if(m){s.media[b.type]=l.filter(x=>x!==m);if(m.src.startsWith('/media/'))await env.MEDIA.delete(m.id)}break}
        case'ownerName':s.ownerName=txt(b.name,40);break;
        case'price':s.price=num(b.price,1e9);break;
        case'addCode':{const code=txt(b.code,20).toUpperCase(),percent=num(b.percent,100);if(!/^[A-Z0-9_-]{3,20}$/.test(code)||!percent)return json({error:'Kode 3-20 huruf/angka dan diskon 1-100'},400);
          s.codes=[...(s.codes||[]).filter(x=>x.code!==code),{code,percent}];break}
        case'delCode':s.codes=(s.codes||[]).filter(x=>x.code!==b.code);break;
        default:return json({error:'Perintah tidak dikenal'},400);
      }
      return save(env,s);
    }
    if(p==='/'||p==='/index.html'){
      const s=await load(env);
      if(s.closed)return new Response(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(s.brand)}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;700&display=swap"><body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;padding:24px;font-family:Outfit,system-ui,sans-serif;background:#0a0f1c;color:#eef2ff"><h1>${esc(s.title)}</h1><p style="white-space:pre-wrap">${esc(s.reason)}</p><script>setInterval(()=>fetch('/api/state').then(r=>r.json()).then(s=>{if(!s.closed)location.reload()}),5000)</script>`,{status:503,headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}});
    }
  }catch(e){
    if(p.startsWith('/api/'))return json({error:'Server: periksa binding DB dan MEDIA'},500);
  }
  return env.ASSETS.fetch(req);
}};
