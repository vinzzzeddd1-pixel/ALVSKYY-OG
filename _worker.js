const DEF={ver:0,brand:'Lucent Archive',closed:false,title:'Website ditutup',reason:'',msg:null,features:[],
media:{video:[0,1].map(i=>({id:'bv'+i,name:'Video live '+(i+1),src:'builtin:'+i})),audio:[0,1,2,3,4].map(i=>({id:'ba'+i,name:i?'Musik '+(i+1):'Inti Audio AZA',src:'builtin:'+i}))}};
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
const esc=t=>String(t).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const txt=(v,n)=>String(v??'').trim().slice(0,n);
const link=v=>/^https:\/\//i.test(v||'')?txt(v,500):'';
async function load(env){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS s(k TEXT PRIMARY KEY,v TEXT)').run();
  const r=await env.DB.prepare("SELECT v FROM s WHERE k='state'").first();
  return r?JSON.parse(r.v):structuredClone(DEF);
}
async function save(env,s){s.ver=Date.now();await env.DB.prepare("INSERT OR REPLACE INTO s VALUES('state',?)").bind(JSON.stringify(s)).run();return json(s)}
async function owner(req,env){
  if(!env.OWNER_PASSWORD)return false;
  const h=async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
  const a=await h(req.headers.get('authorization')||''),b=await h('Bearer '+encodeURIComponent(env.OWNER_PASSWORD));
  return a.reduce((d,x,i)=>d|(x^b[i]),0)===0;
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
export default{async fetch(req,env){
  const u=new URL(req.url),p=u.pathname;
  try{
    if(p.startsWith('/media/'))return await media(req,env,p.slice(7));
    if(p==='/api/state')return json(await load(env));
    if(p.startsWith('/api/')){
      if(!await owner(req,env))return json({error:'Password salah'},401);
      if(req.method!=='POST')return json({error:'Metode salah'},405);
      const s=await load(env);
      if(p==='/api/upload'){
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
        default:return json({error:'Perintah tidak dikenal'},400);
      }
      return save(env,s);
    }
    if(p==='/'||p==='/index.html'){
      const s=await load(env);
      if(s.closed)return new Response(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(s.brand)}</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;padding:24px;font-family:system-ui;background:#0a0f1c;color:#eef2ff"><h1>${esc(s.title)}</h1><p style="white-space:pre-wrap">${esc(s.reason)}</p><script>setInterval(()=>fetch('/api/state').then(r=>r.json()).then(s=>{if(!s.closed)location.reload()}),5000)</script>`,{status:503,headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}});
    }
  }catch(e){
    if(p.startsWith('/api/'))return json({error:'Server: periksa binding DB dan MEDIA'},500);
  }
  return env.ASSETS.fetch(req);
}};
