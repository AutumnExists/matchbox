/* Matchbox accounts, survey and sync. Load this BEFORE the main <script>. */
(()=>{
const SUPABASE_URL='https://whvgvcacaozbocxxkzie.supabase.co';      // e.g. https://abcd1234.supabase.co
const SUPABASE_KEY='sb_publishable_-GmtVjgs-uR2B3XSr35RdQ_qC_OLQpA';      // the public "anon" / "publishable" key. NEVER the service_role key.

const START=new URL(location.href);           // captured before the app rewrites the URL
const ON=!!(SUPABASE_URL&&SUPABASE_KEY),K='matchbox',OWNER='matchbox_owner',DIRTY='matchbox_dirty';
const rawSet=Storage.prototype.setItem;
let db=null,user=null,ready=false,timer=null,lastSync='';
const empty=()=>({items:[],saved:[],cal:{},likes:[],gen:0});
const put=(k,v)=>{try{rawSet.call(localStorage,k,v)}catch(e){}};
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const drop=k=>{try{localStorage.removeItem(k)}catch(e){}};

/* ---------- sync ---------- */
Storage.prototype.setItem=function(k,v){rawSet.call(this,k,v);
  if(k===K&&this===localStorage&&user&&ready){put(DIRTY,'1');clearTimeout(timer);timer=setTimeout(push,1200)}};
async function push(){
  if(!user||!ready)return;clearTimeout(timer);
  const at=new Date().toISOString(),body=get(K);
  const{error}=await db.from('matchbox_data').upsert({user_id:user.id,data:JSON.parse(body||'{}'),updated_at:at});
  if(error)return toast('Not synced yet. Your changes are kept on this device.');
  lastSync=at;if(get(K)===body)drop(DIRTY);
}
async function pull(){
  const{data,error}=await db.from('matchbox_data').select('data,updated_at').eq('user_id',user.id).maybeSingle();
  if(error)throw error;
  const owner=get(OWNER),mine=owner===user.id;
  if(mine&&get(DIRTY)){ready=true;await push()}                       // unsent offline changes win
  else if(data){D={...empty(),...data.data};lastSync=data.updated_at;put(K,JSON.stringify(D))}
  else{if(owner&&!mine)D=empty();put(K,JSON.stringify(D));ready=true;await push()} // first sign-in keeps guest items
  put(OWNER,user.id);ready=true;
}
document.addEventListener('visibilitychange',async()=>{
  if(!user||!ready)return;
  if(document.visibilityState==='hidden'){if(get(DIRTY))push();return}
  if(get(DIRTY))return push();
  const{data}=await db.from('matchbox_data').select('data,updated_at').eq('user_id',user.id).maybeSingle();
  if(data&&new Date(data.updated_at)>new Date(lastSync)&&!adding&&!edit){D={...empty(),...data.data};lastSync=data.updated_at;put(K,JSON.stringify(D));applyPrefs();draw()}
});

/* ---------- screens ---------- */
const css=document.createElement('style');
css.textContent=`.gate{position:fixed;inset:0;z-index:99;background:#FFF8E6;overflow:auto;padding:32px 16px}
.gate .card{max-width:460px;margin:0 auto;text-align:center}.gate input{width:100%;margin:6px 0}.gate .wide-btn{width:100%;margin:6px 0}
.gate .row{justify-content:center}.gate .msg{min-height:1.6em;font-weight:700}`;
document.head.append(css);
let gate=null;
function screen(html){if(!gate){gate=document.createElement('div');gate.className='gate';document.body.append(gate);document.body.style.overflow='hidden'}
  gate.innerHTML=`<div class="card">${html}</div>`;gate.scrollTop=0}
function close(){gate?.remove();gate=null;document.body.style.overflow=''}
function toast(t){const d=document.createElement('div');d.className='card';d.setAttribute('role','alert');d.textContent=t;document.querySelector('main').prepend(d);setTimeout(()=>d.remove(),5000)}
const say=t=>{const m=gate?.querySelector('.msg');if(m)m.textContent=t};
const back=()=>location.origin+BASE;

function authScreen(mode='up',note=''){
  if(!ON){screen(`<h2>Matchbox</h2><p><b>Accounts aren’t connected yet.</b></p><p>Add your Supabase URL and key at the top of matchbox-account.js. Until then, your wardrobe stays on this device.</p><button class="p wide-btn" data-x="guest">Continue without an account</button>`);return}
  const up=mode==='up';
  screen(`<h2>${up?'Create your account':'Welcome back'}</h2><button class="wide-btn" data-x="google">Continue with Google</button><p><small>or use email</small></p>
  <form id="authform" data-mode="${mode}"><input id="em" type="email" placeholder="Email" autocomplete="email" required aria-label="Email"><input id="pw" type="password" placeholder="Password (8+ characters)" minlength="8" autocomplete="${up?'new-password':'current-password'}" required aria-label="Password"><button class="p wide-btn">${up?'Sign up':'Log in'}</button></form>
  <p class="msg" role="status"></p><button class="link" data-x="${up?'in':'up'}">${up?'I already have an account':'Create an account'}</button>${up?'':'<button class="link" data-x="forgot">Forgot password?</button>'}`);
  say(note);
}
function newPassword(){screen(`<h2>Choose a new password</h2><form id="pwform"><input id="pw" type="password" minlength="8" required placeholder="New password (8+ characters)" aria-label="New password"><button class="p wide-btn">Save password</button></form><p class="msg" role="status"></p>`)}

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
  <div class="row">${step?'<button data-x="prev">Back</button>':''}<button class="p" data-x="next" ${sel.length||optional?'':'disabled'}>${step===Q.length-1?'Finish':'Next'}</button></div>`);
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
  V.Settings=()=>settings().replace('Your wardrobe is stored only in this browser.',user?'Your wardrobe syncs to your account.':'Your wardrobe is stored only in this browser.')
    .replace('</h1>',`</h1><div class="card"><h2>Account</h2><p>${user?esc(user.email):'Not signed in'}</p><div class="row"><button data-x="survey">Edit style survey</button><button data-x="${user?'out':'login'}">${user?'Sign out':'Sign in'}</button></div></div>`);
}

/* ---------- events ---------- */
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-x]');if(!b)return;const x=b.dataset.x;
  if(x==='up'||x==='in')return authScreen(x);
  if(x==='login')return authScreen('in');
  if(x==='guest'){close();if(!D.profile)startSurvey();return}
  if(x==='google'){const{error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:back()}});if(error)say(error.message);return}
  if(x==='forgot'){const em=document.querySelector('#em').value;if(!em)return say('Type your email first.');
    const{error}=await db.auth.resetPasswordForEmail(em,{redirectTo:back()+'?reset=1'});return say(error?error.message:'Check your email for a reset link.')}
  if(x==='pick'){const[key,,,multi]=QUESTIONS()[step],v=b.dataset.v;
    if(multi){const s=[].concat(ans[key]||[]);ans[key]=s.includes(v)?s.filter(a=>a!==v):[...s,v];
      const other=key==='colors'?'avoid':key==='avoid'?'colors':null;if(other&&ans[other])ans[other]=ans[other].filter(a=>a!==v)}
    else ans[key]=v;return survey()}
  if(x==='prev'){step--;return survey()}
  if(x==='next'){if(step<QUESTIONS().length-1){step++;return survey()}
    D.profile=ans;D.likes=[...(ans.colors||[])];applyPrefs();res=[];deck=[];close();save();draw();return}
  if(x==='survey')return startSurvey();
  if(x==='out'){await push();if(get(DIRTY))return toast('Could not sync, so you are still signed in. Check your connection.');
    ready=false;await db.auth.signOut();drop(K);drop(OWNER);location.href=back()}
});
document.addEventListener('submit',async e=>{
  if(e.target.id!=='authform'&&e.target.id!=='pwform')return;e.preventDefault();
  const password=document.querySelector('#pw').value;say('One moment…');
  if(e.target.id==='pwform'){const{error}=await db.auth.updateUser({password});return error?say(error.message):start()}
  const email=document.querySelector('#em').value;
  if(e.target.dataset.mode==='up'){
    const{data,error}=await db.auth.signUp({email,password,options:{emailRedirectTo:back()}});
    if(error)return say(error.message);
    if(!data.session)return authScreen('in','Check your email to confirm your account, then log in.');
  }else{const{error}=await db.auth.signInWithPassword({email,password});if(error)return say(error.message)}
  start();
});

/* ---------- start ---------- */
async function start(){
  const{data}=await db.auth.getSession();user=data.session?.user||null;
  if(!user)return authScreen(get(OWNER)?'in':'up',START.searchParams.get('error_description')||'');
  try{screen('<p>Loading your wardrobe…</p>');await pull()}
  catch(e){ready=false;screen('<h2>Couldn’t load your wardrobe</h2><p>Check your connection and the database setup, then reload.</p>');return}
  applyPrefs();close();draw();if(!D.profile)startSurvey();
}
addEventListener('DOMContentLoaded',()=>{
  personalise();applyPrefs();
  if(!ON){if(!D.profile)authScreen();return}
  screen('<p>Loading…</p>');
  const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  s.onerror=()=>screen('<h2>Can’t reach sign-in</h2><p>Check your connection and reload.</p>');
  s.onload=async()=>{
    db=supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{flowType:'pkce',detectSessionInUrl:false}});
    const code=START.searchParams.get('code');
    if(code){const{error}=await db.auth.exchangeCodeForSession(code);
      if(error)return authScreen('in','Please log in to continue.');
      if(START.searchParams.get('reset'))return newPassword()}
    start();
  };
  document.head.append(s);
});
})();
