/* Matchbox survey and sync key. No accounts. Load this BEFORE the main <script>. */
(()=>{
const SUPABASE_URL='https://whvgvcacaozbocxxkzie.supabase.co';      // e.g. https://abcd1234.supabase.co
const SUPABASE_KEY='sb_publishable_-GmtVjgs-uR2B3XSr35RdQ_qC_OLQpA';      // the public "anon" / "publishable" key. NEVER the service_role key.

const K='matchbox',SYNC='matchbox_key';
const empty=()=>({items:[],saved:[],cal:{},likes:[],gen:0});
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const put=(k,v)=>{try{localStorage.setItem(k,v);return true}catch(e){return false}};

const css=document.createElement('style');
css.textContent=`.gate{position:fixed;inset:0;z-index:99;display:flex;overflow:auto;padding:24px 16px;background:#3d281740;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
.gate .card{width:100%;max-width:460px;margin:auto;text-align:center;box-shadow:0 20px 50px #3d281755}.gate .row{justify-content:center}`;
document.head.append(css);
let gate=null;
function screen(html){
  const fresh=!gate;
  if(fresh){gate=document.createElement('div');gate.className='gate';document.body.append(gate);document.body.style.overflow='hidden'}
  gate.innerHTML=`<div class="card">${html}</div>`;gate.scrollTop=0;
  if(fresh&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    gate.animate([{opacity:0},{opacity:1}],350);
    gate.firstElementChild.animate([{opacity:0,transform:'translateY(40px)'},{opacity:1,transform:'none'}],{duration:450,easing:'ease-out'});
  }
}
function close(){gate?.remove();gate=null;document.body.style.overflow=''}
const note=t=>{const m=document.querySelector('#syncmsg');if(m)m.textContent=t};

/* ---------- sync key ---------- */
function newKey(){const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(crypto.getRandomValues(new Uint8Array(20)),(n,i)=>(i&&i%4===0?'-':'')+A[n%32]).join('')}
const tidy=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').match(/.{1,4}/g)?.join('-')||'';
async function call(fn,body){
  const h={apikey:SUPABASE_KEY,'Content-Type':'application/json'};if(SUPABASE_KEY.startsWith('eyJ'))h.Authorization='Bearer '+SUPABASE_KEY;
  const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:h,body:JSON.stringify(body)});
  if(!r.ok)throw new Error(r.status);const t=await r.text();return t?JSON.parse(t):null}
async function saveKey(){
  if(!SUPABASE_URL||!SUPABASE_KEY)return note('Add your Supabase URL and key to matchbox-account.js first.');
  const key=get(SYNC)||newKey();note('Saving…');
  try{await call('matchbox_save',{k:key,payload:D});put(SYNC,key);draw();note('Saved. Enter this key on your other device.')}
  catch(e){note('Not saved. Check your connection and the database setup.')}}
async function loadKey(){
  if(!SUPABASE_URL||!SUPABASE_KEY)return note('Add your Supabase URL and key to matchbox-account.js first.');
  const key=tidy(document.querySelector('#keyin').value);if(key.length!==24)return note('A key has 20 letters and numbers.');
  note('Looking for your wardrobe…');
  try{const data=await call('matchbox_load',{k:key});
    if(!data)return note('No wardrobe found for that key.');
    if(D.items.length&&!confirm('Replace the wardrobe on this device with the one saved under this key?'))return note('Nothing changed.');
    D={...empty(),...data};if(!put(K,JSON.stringify(D)))return note('This device does not have enough storage.');
    put(SYNC,key);res=[];deck=[];anchor=null;edit=null;applyPrefs();draw();note('Loaded.')}
  catch(e){note('Could not load. Check your connection and the database setup.')}}

/* ---------- survey (8 questions) ---------- */
const QUESTIONS=()=>[
 ['gender','How do you identify?',['Male','Female','Other','Prefer not to say']],
 ['race','What is your race or ethnicity?',['Asian','Black or African','Hispanic or Latino','Middle Eastern or North African','Native American or Alaska Native','Pacific Islander','White','Mixed','Other','Prefer not to say']],
 ['styles','What styles are you going for?',STY,true],
 ['colors','What colors do you like to wear?',Object.keys(COL),true],
 ['avoid','Any colors you avoid?',Object.keys(COL),true,true],
 ['fit','How do you like clothes to fit?',['Fitted','Balanced','Relaxed']],
 ['occasion','What do you dress for most?',Object.keys(OCC)],
 ['warmth','Do you tend to run cold or warm?',['I run cold','About average','I run warm']]];
let step=0,ans={};
function survey(){
  const Q=QUESTIONS(),[key,title,list,multi,optional]=Q[step],sel=[].concat(ans[key]||[]);
  screen(`<small>Question ${step+1} of ${Q.length}</small><div class="bar" style="width:${(step+1)/Q.length*100}%"></div><h2>${title}</h2>${multi?'<p><small>Pick any that apply.</small></p>':''}
  <div class="row">${list.map(v=>`<button data-x="pick" data-v="${v}" class="${sel.includes(v)?'p':''}" aria-pressed="${sel.includes(v)}">${v}</button>`).join('')}</div>
  <div class="row"><button class="link" data-x="skip">Skip survey</button>${step?'<button data-x="prev">Back</button>':''}<button class="p" data-x="next" ${sel.length||optional?'':'disabled'}>${step===Q.length-1?'Finish':'Next'}</button></div>`);
}
function startSurvey(){step=0;ans={...(D.profile||{})};survey()}
function applyPrefs(){const p=D.profile;if(!p)return;opt.style=p.styles?.[0]||opt.style;opt.occ=p.occasion||opt.occ}

/* ---------- personalise outfits ---------- */
function personalise(){
  const baseScore=score;
  score=ids=>{const o=baseScore(ids),p=D.profile;if(!p)return o;
    const x=ids.map(by).filter(Boolean);let t=o.total;
    t-=8*x.filter(i=>p.avoid?.includes(i.color)).length;
    t+=Math.round(6*x.filter(i=>p.styles?.includes(i.style)).length/(x.length||1));
    const main=x.filter(i=>i.cat==='Top'||i.cat==='Bottom');
    if(p.fit==='Fitted'&&main.some(i=>fitOf(i)==='Tight'))t+=4;
    if(p.fit==='Relaxed'&&main.some(i=>fitOf(i)==='Baggy'))t+=4;
    t=Math.max(0,Math.min(100,t));if(clash(x))t=Math.min(t,50);
    return{...o,total:t}};
  const shifted=fn=>(...a)=>{const real=opt.temp,w=D.profile?.warmth;opt.temp=real+(w==='I run cold'?-8:w==='I run warm'?8:0);try{return fn(...a)}finally{opt.temp=real}};
  generate=shifted(generate);buildDeck=shifted(buildDeck);
  const settings=V.Settings;
  V.Settings=()=>{const key=get(SYNC);return settings().replace('Your wardrobe is stored only in this browser.','Your wardrobe is stored in this browser. Use a sync key to copy it to another device.')
    .replace('</h1>',`</h1><div class="card"><h2>Sync key</h2>${key?`<p><b style="font-size:1.2rem;user-select:all">${esc(key)}</b></p><p><small>Keep it private. Anyone with this key can see and change this saved wardrobe.</small></p>`:'<p>Save your wardrobe to get a key.</p>'}<div class="row"><button class="p" data-x="save">${key?'Save latest changes':'Create my key'}</button>${key?'<button data-x="copy">Copy key</button>':''}</div><div class="row"><input id="keyin" placeholder="Enter a key" aria-label="Sync key" autocomplete="off"><button data-x="load">Load wardrobe</button></div><p id="syncmsg" role="status"></p></div><div class="row"><button data-x="survey">Edit style survey</button></div>`)};
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-x]');if(!b)return;const x=b.dataset.x;
  if(x==='save')return saveKey();
  if(x==='load')return loadKey();
  if(x==='copy')return navigator.clipboard?.writeText(get(SYNC)).then(()=>note('Copied.'),()=>note('Select the key and copy it.'));
  if(x==='pick'){const[key,,,multi]=QUESTIONS()[step],v=b.dataset.v;
    if(multi){const s=[].concat(ans[key]||[]);ans[key]=s.includes(v)?s.filter(a=>a!==v):[...s,v];
      const other=key==='colors'?'avoid':key==='avoid'?'colors':null;if(other&&ans[other])ans[other]=ans[other].filter(a=>a!==v)}
    else ans[key]=v;return survey()}
  if(x==='prev'){step--;return survey()}
  if(x==='next'){if(step<QUESTIONS().length-1){step++;return survey()}
    D.profile=ans;D.likes=[...(ans.colors||[])];applyPrefs();res=[];deck=[];close();save();draw();return}
  if(x==='skip'){D.profile=D.profile||{};close();save();return}
  if(x==='survey')return startSurvey();
});
addEventListener('DOMContentLoaded',()=>{
  personalise();applyPrefs();
  const show=draw;
  draw=(...args)=>{show(...args);if(tab==='Wardrobe'&&!D.profile&&!gate)startSurvey()};
  draw();
});
})();
