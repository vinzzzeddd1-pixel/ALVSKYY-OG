(()=>{
const h=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
document.head.append(h('style',{textContent:`#disc{display:none!important}
.z{position:fixed;z-index:99999;font:14px Outfit,system-ui;color:#fff}.zb{border:0;border-radius:99px;padding:10px 14px;margin:3px;background:linear-gradient(100deg,#0f172a,#33477a 55%,#6366f1);color:#fff;font:600 14px Outfit,system-ui;cursor:pointer}
#zp{left:12px;bottom:14px;display:flex;align-items:center;gap:8px;background:#0f172a;border-radius:99px;padding:6px;box-shadow:0 8px 24px #0006}
#zd{width:54px;height:54px;border-radius:50%;border:2px solid #475569;animation:zs 5s linear infinite;animation-play-state:paused}#zp.on #zd{animation-play-state:running}@keyframes zs{to{transform:rotate(360deg)}}
#zc{left:12px;right:12px;bottom:88px;max-width:420px;max-height:65vh;overflow:auto;background:#0f172a;border-radius:22px;padding:16px}#zc input{width:100%;box-sizing:border-box;padding:10px;border-radius:12px;border:0}
#zn{top:12px;left:12px;right:12px;max-width:460px;margin:auto;background:#0f172a;border:1px solid #6366f1;border-radius:18px;padding:14px}
.zg{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:16px 0}.zg>div{border:1px solid #6366f155;border-radius:18px;padding:16px}[hidden]{display:none!important}`}));
const logo=h('img',{id:'zd',src:'/logo.jpg',alt:'Buka pemutar'}),title=h('b'),time=h('div'),pp=h('button',{className:'zb'}),mini=h('div',{hidden:true},title,time),
bar=h('div',{id:'zp',className:'z'},logo,mini,pp),range=h('input',{type:'range',max:100,value:0}),q=h('input',{placeholder:'Cari lagu…'}),list=h('div'),card=h('div',{id:'zc',className:'z',hidden:true});
const play=()=>{off=false;set('la_off',0);a.muted=false;a.play().catch(e=>title.textContent='Ketuk ▶ lagi ('+e.name+')')};
const go=i=>{if(!A.length)return;ai=(i+A.length)%A.length;set('la_song',ai);a.src=A[ai];play();draw()};
const btn=(t,f)=>h('button',{className:'zb',textContent:t,onclick:f});
const fav=()=>JSON.parse(localStorage.getItem('zfav')||'[]');
function draw(){title.textContent=N[ai]||'Musik';pp.textContent=a.paused?'▶':'⏸';bar.classList.toggle('on',!a.paused);const f=fav();
list.replaceChildren(...N.map((n,i)=>({n,i})).filter(x=>x.n.toLowerCase().includes(q.value.toLowerCase())).sort((x,y)=>f.includes(y.n)-f.includes(x.n)).map(x=>h('div',{},btn((f.includes(x.n)?'★ ':'')+x.n,()=>go(x.i)))))}
card.append(h('b',{textContent:'Musik'}),range,h('div',{},btn('⏮',()=>go(ai-1)),btn('⏯',()=>a.paused?play():pp.click()),btn('⏭',()=>go(ai+1)),btn('⏹',()=>{off=true;set('la_off',1);a.pause();a.currentTime=0}),
btn('☆ Favorit',()=>{const f=fav(),n=N[ai];localStorage.setItem('zfav',JSON.stringify(f.includes(n)?f.filter(x=>x!==n):[...f,n]));draw()}),btn('✕',()=>card.hidden=true)),q,list);
pp.onclick=e=>{e.stopPropagation();mini.hidden=false;if(a.paused)play();else{off=true;set('la_off',1);a.pause()}};
logo.onclick=e=>{e.stopPropagation();mini.hidden=false;card.hidden=!card.hidden;draw()};card.onclick=e=>e.stopPropagation();q.oninput=draw;
range.oninput=()=>{if(a.duration)a.currentTime=a.duration*range.value/100};
const mmss=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
a.addEventListener('timeupdate',()=>{time.textContent=mmss(a.currentTime)+' / '+mmss(a.duration||0);range.value=a.currentTime/a.duration*100||0});
['play','pause','loadstart'].forEach(n=>a.addEventListener(n,draw));
const note=h('div',{id:'zn',className:'z',hidden:true});document.body.append(bar,card,note);draw();
const ask=btn('🔔 Aktifkan notifikasi',async()=>{if(await Notification.requestPermission()==='granted')ask.remove()});
const vip=h('div',{className:'zg'}),code=h('input',{placeholder:'Kode diskon'}),res=h('p');let price=0;
const rp=n=>'Rp'+n.toLocaleString('id-ID');
const box=h('section',{},h('h2',{textContent:'Paket Free & VIP'}),vip,code,btn('Pakai kode',async()=>{const r=await(await fetch('/api/coupon?code='+encodeURIComponent(code.value))).json();res.textContent=r.percent?`Diskon ${r.percent}%: ${rp(Math.round(price*(100-r.percent)/100))}. Tunjukkan kode ke owner saat membeli.`:'Kode tidak berlaku'}),res);
(document.getElementById('paket')||document.body).prepend(box);
if('Notification' in window&&Notification.permission==='default')box.append(ask);
navigator.serviceWorker?.register('/sw.js');
async function poll(){try{const s=await(await fetch('/api/state',{cache:'no-store'})).json();price=s.price||0;
vip.replaceChildren(h('div',{},h('h3',{textContent:'Free'}),h('p',{textContent:'Menu utama, grup, stiker, game, RPG, unduhan, audio dasar.'})),h('div',{},h('h3',{textContent:'VIP '+(price?rp(price):'(hubungi owner)')}),h('p',{textContent:'Semua fitur Free + efek audio VIP.'})));
if(s.ownerName&&typeof own!=='undefined'){const b=own.querySelector('b');if(b)b.textContent=s.ownerName}
const m=s.msg;if(m&&localStorage.getItem('zmsg')!=m.id){note.hidden=false;note.replaceChildren(h('b',{textContent:'📢 '+(s.ownerName||s.brand)}),h('p',{textContent:m.text}),btn('Tutup',()=>{note.hidden=true;localStorage.setItem('zmsg',m.id)}));
if(window.Notification?.permission==='granted'&&sessionStorage.getItem('zn')!=m.id){sessionStorage.setItem('zn',m.id);(await navigator.serviceWorker.ready).showNotification(s.brand,{body:m.text,icon:'/logo.jpg',tag:'z'+m.id})}}
else if(!m)note.hidden=true}catch(e){}}
poll();setInterval(poll,10000);
})();
