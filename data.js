// The app with no computer behind it. Projections come from locked files GitHub rebuilds about hourly. Prices come straight from Polymarket and scores from ESPN,
// and every edge and verdict is worked out again here from the fresh price. calc() mirrors judge() in export.py and verdict() in markets.py; tests/test_online.py checks that they agree.
const CALC=(()=>{
const phi=x=>{const t=1/(1+.2316419*Math.abs(x)),d=Math.exp(-x*x/2)/2.50662827463,p=d*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>0?1-p:p};
const probit=p=>{p=Math.min(Math.max(p,1e-4),1-1e-4);let a=-4,b=4;for(let i=0;i<40;i++){const m=(a+b)/2;phi(m)<p?a=m:b=m}return(a+b)/2};
const fee=p=>.11*p*(1-p),c0=v=>`${Math.round(Math.abs(v)*100)}¢`,r1=v=>Math.round(v*1000)/10;
// bid and ask of our Yes, moved by how far the top of the book sat from what 20 contracts cost when it was last read
const real=(x,b,a)=>{if(x.fl)[b,a]=[1-a,1-b];return[Math.max(b-x.gp[0],.001),Math.min(a+x.gp[1],.999)]};
function calc(r,bid,ask,live){
  const x=r.x,mid=Math.min(Math.max((bid+ask)/2+x.off,.001),.999),o={y:r1(ask),no:r1(1-bid),bid,ask,mid};
  if(x.raw==null||live)return{...o,our:null,s:null,e:null,v:'No read',w:live?'The game has started, so this is the live price only. Our chances are for before the game':r.w};
  const p=phi((1-x.wt)*probit(mid)+x.wt*probit(x.raw)),ey=p-ask-fee(ask),en=bid-p-fee(1-bid),yes=ey>=en,e=yes?ey:en,px=yes?ask:1-bid,T=x.T,safer=!!T?.safer&&px>=.7&&px<=.92&&e>=0&&e<T.min_edge,E9=1e-9;
  const no=ask-bid>.05+E9?`The gap between buying and selling is ${c0(ask-bid)}, too wide to get a fair price`:x.q?x.q:Math.abs(x.raw-mid)>.15?'We are far from the market here. It usually knows about a role change we have missed':
    !safer&&e<(T?T.min_edge:.03)?(e<-.005?`Costs ${c0(e)} more than it is worth after the fee`:'About fair, with too little edge to count on'):!T?'This type of bet has not made money in our tests':
    !(T.safer?mid>=.08&&mid<=.92:mid>=.25&&mid<=.75)||!(safer||px>=.2&&px<=.85)?'Outside the price range we have tested':x.no[yes?0:1];
  let v='Skip',w=no,s=yes?'YES':'NO';
  if(!no){v='Play';w=`${safer?'Safer play':T.tier}: clears a rule that made money in our tests`}
  else if(x.sf==='reb'&&ask-bid<=.05+E9&&ask>=.7-E9&&ask<=.92+E9&&x.raw>=ask&&Math.abs(x.raw-mid)<=.12){v='Safe leg';s='YES';w='Rebound overs by starters won 87% at 83¢, a little profit but not proven. Recheck inside 30 minutes of tip'}
  else if(x.sf==='car'&&ask-bid<=.05+E9&&ask>=.7-E9&&ask<=.92+E9&&x.raw>=ask-.05){v='Safe leg';s='YES';w='Carries at safer lines won 82% at 79¢, about break even after fees'}
  else if(e>=-.01&&/^(About fair|Costs|This type)/.test(no))v='Fair';
  return{...o,our:r1(p),s,e:r1(e),v,w,pr:p,safer}}
const pay=(fair,margin)=>{for(let c=Math.floor(fair*100);c>0;c--)if(fair-c/100-fee(c/100)>=margin)return c;return 0};
// the NBA limit order rule, from nba_sheet.py
const limit=(b,a,p)=>{const g=p-(b+a)/2;if(a-b<.0195||a-b>.08||Math.abs(g)<.06||Math.abs(g)>.15)return null;const q=Math.round(((g>0?b:1-a)+.01)*100)/100;return q>.10&&q<.92?[g>0?'YES':'NO',r1(q),r1((g>0?p:1-p)-q)]:null};
return{calc,real,pay,fee,r1,limit}})();
if(typeof document==='undefined')module.exports=CALC;
const DATA=typeof document==='undefined'?null:(()=>{
const P='https://gateway.polymarket.us/v1/',ESPN='https://site.api.espn.com/apis/site/v2/sports/',F={},RANK={Play:0,'Safe leg':2,Fair:3};let key=null,pm=0,scores={},scoreAt=0;
const get=(u,o)=>fetch(u,{signal:AbortSignal.timeout(15000),...o}),store={get:()=>{try{return localStorage.getItem('edgewire-pass')}catch(e){return null}},set:v=>{try{v?localStorage.setItem('edgewire-pass',v):localStorage.removeItem('edgewire-pass')}catch(e){}}};
const unlock=async pass=>{const l=await(await get('lock.json',{cache:'no-cache'})).json(),b=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass.trim().toLowerCase()),'PBKDF2',false,['deriveKey']);
  return{salt:l.salt,k:await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:Uint8Array.from(l.salt.match(/../g),h=>parseInt(h,16)),iterations:l.rounds},b,{name:'AES-GCM',length:256},false,['decrypt'])}};
const decode=async(k,buf)=>{const z=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},k,buf.slice(12));return JSON.parse(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).text())};
// the password is asked for once and kept on this phone
const ask=()=>new Promise(done=>{const d=document.createElement('form');d.id='lock';d.style.cssText='position:fixed;inset:0;z-index:20;background:var(--bg);display:grid;align-content:center;gap:14px;padding:24px;max-width:460px;margin:auto';d.innerHTML='<h2>Enter your app password</h2><p class="mut">It was shown when you set this up. You only need it once on this phone.</p><input id="pw" type="password" autocomplete="current-password" autocapitalize="none" aria-label="App password" style="height:50px;border-radius:12px;border:1px solid var(--line);background:var(--soft);padding:0 14px"><button class="yn on" style="font-size:16px;font-weight:650">Open</button><p class="bad" id="pwe" role="alert"></p>';
  d.onsubmit=async e=>{e.preventDefault();const v=d.querySelector('#pw').value,m=d.querySelector('#pwe');m.textContent='Checking.';try{const u=await unlock(v),b=await(await get('home.bin',{cache:'no-cache'})).arrayBuffer();try{await decode(u.k,b)}catch(x){m.textContent='That password did not work.';return}store.set(v);key=u;d.remove();done()}catch(x){m.textContent='Could not reach the app. Check your connection.'}};document.body.append(d);d.querySelector('#pw').focus()});
let opening=null;const ready=()=>key?Promise.resolve():opening??=(async()=>{const s=store.get();if(s){const u=await unlock(s);try{await decode(u.k,await(await get('home.bin',{cache:'no-cache'})).arrayBuffer());key=u;return}catch(e){if(e.name!=='OperationError')throw e;store.set(null)}}await ask()})().finally(()=>{opening=null});
const file=async(n,every)=>{await ready();const f=F[n];if(f&&Date.now()-f.at<every)return f;const r=await get(n+'.bin',{cache:'no-cache'});if(!r.ok){if(f)return f;throw Error('gone')}const tag=r.headers.get('etag')||r.headers.get('last-modified');if(f&&tag&&f.tag===tag){f.at=Date.now();return f}
  const b=await r.arrayBuffer();let d;try{d=await decode(key.k,b)}catch(e){key=null;await ready();d=await decode(key.k,b)}return F[n]={d,tag,at:Date.now()}};
const day=t=>new Date(t).toLocaleDateString('en-CA',{timeZone:'America/New_York'}).replaceAll('-','');
async function live(games){if(Date.now()-scoreAt<20000)return;scoreAt=Date.now();const now=Date.now(),J=new Set(games.filter(g=>new Date(g.tip)-now<9e5).map(g=>(g.league==='NBA'?'basketball/nba':'football/nfl')+'/scoreboard?dates='+day(g.tip)));
  await Promise.all([...J].map(async u=>{try{for(const e of(await(await get(ESPN+u)).json()).events||[]){const s=e.status,c=e.competitions[0].competitors,p=h=>+c.find(x=>x.homeAway===h).score||0;scores[e.id]={state:s.type.state,clock:s.type.shortDetail,score_h:p('home'),score_a:p('away')}}}catch(e){}}))}
const state=g=>scores[g.gid]||{state:Date.now()>new Date(g.tip)?'in':g.state};
const two=(r,b,a,on)=>{const[q,k]=CALC.real(r.x,b,a),z=CALC.calc(r,q,k,on),[tb,ta]=r.x.fl?[1-a,1-b]:[b,a];return{...r,...z,lim:r.x.lm&&!on?CALC.limit(tb,ta,r.x.raw):null,at:'Polymarket',pm:[z.y,z.no]}};
const redo=(r,Q,on)=>{const q=Q.get(r.x.sl);if(q)return two(r,q[0],q[1],on);return on?{...r,lim:null,our:null,s:null,e:null,v:'No read',w:'The game has started and Polymarket has no price on this now'}:{...r,lim:null,at:r.at==='Polymarket'?'Old price':r.at}};
const best=R=>{const s=new Set();return R.filter(r=>r.v in RANK).sort((a,b)=>RANK[a.v]-RANK[b.v]||b.e-a.e).filter(r=>{const k=(r.p||r.tm)+r.k;return!s.has(k)&&s.add(k)}).slice(0,8)};
const quotes=ev=>{const Q=new Map();for(const m of ev.markets||[]){if(m.closed||m.active===false)continue;const s=(m.marketSides||[]).find(x=>x.long);if(!s?.price||!s.quote?.value)continue;const b=+s.price,a=+s.quote.value;if(b>0&&a>b&&a<1)Q.set(m.slug,[b,a])}return Q};
const bbo=async s=>{const d=(await(await get(P+`markets/${encodeURIComponent(s)}/bbo`)).json()).marketData,b=+d?.bestBid?.value,a=+d?.bestAsk?.value;return b>0&&a>b?[b,a]:null};
let last={},hq=new Map(),hat=0;
return{
async home(){const f=await file('home',60000),G=f.d.games;await live(G);
  if(Date.now()-hat>28000){hat=Date.now();const w=new Set(G.flatMap(g=>[g.mls?.[0],...g.best.map(r=>r.x.sl),...(g.lims||[]).map(r=>r.x.sl)]).filter(Boolean));let ok=0;await Promise.all([...w].map(async s=>{try{const q=await bbo(s);ok++;q?hq.set(s,q):hq.delete(s)}catch(e){}}));if(ok)pm=Date.now()}
  const games=G.map(g=>{const s=state(g),on=s.state!=='pre',m=g.mls,q=m&&hq.get(m[0]),ml={...g.ml};if(q){const[b,a]=m[2]?[1-q[1],1-q[0]]:q,o=Object.keys(ml).find(k=>k!==m[1]);ml[m[1]]=CALC.r1(a);ml[o]=CALC.r1(1-b)}
    const B=on?[]:g.best.map(r=>redo(r,hq,false)).filter(r=>['Play','Safe leg'].includes(r.v));return{...g,...s,ml,lims:on?[]:(g.lims||[]).map(r=>redo(r,hq,false)).filter(r=>r.lim),best:B,plays:B.filter(r=>r.v==='Play').length}});
  const d={built:f.d.built,games},t=JSON.stringify(d),changed=t!==last.home;last.home=t;return{d,changed}},
async game(id){const f=await file('g-'+id,60000),g=f.d,s=state(g),on=s.state!=='pre';let L=last['q'+id];
  if(!L||Date.now()-L.at>28000){try{const ev=(await(await get(P+'events/slug/'+encodeURIComponent(g.slug))).json()).event;if(ev){L=last['q'+id]={Q:quotes(ev),at:Date.now()};pm=L.at}}catch(e){}}
  const Q=L?.Q||new Map(),R=L?g.markets.map(r=>redo(r,Q,on)):g.markets,O=L?g.others.map(r=>{const q=Q.get(r.t);return q&&{...r,y:CALC.r1(q[1]),no:CALC.r1(1-q[0])}}).filter(Boolean):g.others,ml={...g.ml};R.forEach(r=>{if(r.k==='ml'&&r.y!=null)ml[r.tm]=r.y});
  const w=R.find(r=>r.k==='ml'&&r.tm===g.home&&r.pm),d={...g,...s,markets:R,others:O,ml,best:on?[]:best(R).map(r=>r.t),home_win:w?Math.round((w.y+100-w.no)/2):g.home_win},t=JSON.stringify([d.markets,d.others,s]),changed=t!==last['g'+id];last['g'+id]=t;last['d'+id]=d;return{d,changed}},
study:async id=>(await file('a-'+id,300000)).d,
async pick(id,t,side){const g=last['d'+id]||(await this.game(id)).d,on=g.state!=='pre',r=g.markets.find(x=>x.t===t),o=r?null:g.others.find(x=>x.t===t),up=side==='yes';if(!r&&!o)throw Error('gone');
  const sl=r?r.x.sl:t,fl=!!r?.x.fl;let depth=null;if(sl)try{const b=(await(await get(P+`markets/${encodeURIComponent(sl)}/book`)).json()).marketData||{},walk=l=>{let n=0;for(const x of l||[]){n+=+x.qty;if(n>=20)return+x.px.value}},v=up!==fl?walk(b.offers):walk(b.bids);depth={enough:v!=null,cost:v==null?null:CALC.r1(up!==fl?v:1-v)}}catch(e){}
  const none={pro:[],con:[],ifs:[],rec:null,combos:[],gauge:null,works:null,pay:null,stake:null,depth,live:on,our:null,edge:null};
  if(o)return{...none,lab:o.lab,price:up?o.y:o.no,v:o.w?'Skip':'No read',why:o.w||'We have no projection for this one, so this is the price only'};
  const px=(up?r.y:r.no)/100,D=on?null:(await file('d-'+id,300000)).d[t]?.[up?0:1]||null,n=x=>x.filter(q=>!/^(We make it|This is Kalshi)/.test(q)),known=r.our!=null;
  if(!D)return{...none,lab:r.lab,price:up?r.y:r.no,v:r.v,why:r.w,con:known||on?[]:[r.w]};
  const base={...none,...D,pro:n(D.pro),con:n(D.con),price:up?r.y:r.no};if(!known)return{...base,our:null,v:r.v,why:r.w};
  const p=r.pr??r.our/100,fair=up?p:1-p,e=fair-px-CALC.fee(px),mine=r.s===(up?'YES':'NO');let v=r.v,why=r.w;(e>=0?base.pro:base.con).unshift(`We make it ${Math.round(fair*100)}%. It costs ${Math.round(px*100)}¢, or ${Math.round((px+CALC.fee(px))*100)}¢ with the fee`);
  if(r.at==='Kalshi'||r.at==='Old price')base.con.push(r.at==='Kalshi'?"This is Kalshi's price from the last hourly update. Polymarket has no usable price on it":'Polymarket has nothing for sale here right now, so this price is old');
  if(!mine){v='Skip';why=e<0?`The other side is the better price here. This one costs ${Math.round(-e*100)}¢ more than it is worth after the fee`:'The other side is the better price here'}
  return{...base,our:CALC.r1(fair),edge:CALC.r1(e),v,why,pay:v==='Safe leg'?Math.min(92,Math.floor((r.x.raw+(r.x.sf==='car'?.05:0))*100+1e-6)):CALC.pay(fair,r.safer?0:.03),stake:v==='Play'?5:null}},
age:()=>pm?(Date.now()-pm)/1000:null,
note:h=>{const m=(Date.now()-new Date(h.built))/60000,t=m<90?`${Math.round(m)} minute${Math.round(m)===1?'':'s'}`:`${Math.round(m/60)} hours`;return{old:m>240,text:`Prices are live from Polymarket. Our projections and injury news are ${t} old.`}}}})();
