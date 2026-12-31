/* Below the Glass — hosting adapter.
   The app was first written for claude.ai, where the page talks to `claude.use("db" | "user" | "downloads")`.
   This file provides the same small interface for GitHub Pages (or any static host):
   - Firebase mode: shared, live data in Cloud Firestore, sign-in with Google. Set it up in config.js.
   - Local mode (no config): everything is saved in this browser only, and you are the GM.
*/
(function(){
'use strict';
window.BTG_HOST='static';
const CFG=window.BTG_CONFIG||{};
const FB=!!(CFG.firebase&&CFG.firebase.apiKey&&window.firebase);
const GM_IDS=new Set(CFG.gmUids||[]);
const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const freeze=o=>Object.freeze(o);
const snapDoc=(id,data,meta)=>freeze({id,exists:data!=null,data:()=>data==null?undefined:freeze(clone(data)),metadata:meta||{fromCache:false,hasPendingWrites:false}});
const err=(code,message)=>({code,message});

/* ---------- bar for sign-in / mode ---------- */
function bar(html){let b=document.getElementById('hostbar');if(!b){b=document.createElement('div');b.id='hostbar';document.body.prepend(b)}b.innerHTML=html;return b}
const css=document.createElement('style');css.textContent=`#hostbar{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between;padding:8px max(4vw,16px);background:var(--tip,#0d0505);border-bottom:1px solid var(--ln,#4a221e);font:14px/1.4 "Alegreya Sans",system-ui,sans-serif;color:var(--mut,#b9a597)}
#hostbar b{color:var(--ink,#efe4d6)}#hostbar button{min-height:34px;padding:2px 12px;border-radius:8px;border:1px solid var(--ln,#4a221e);background:var(--pn2,#2b1513);color:var(--ink,#efe4d6);font:inherit;cursor:pointer}
#hostbar button.pri{background:var(--red,#c41e26);border-color:var(--red,#c41e26);color:#fff;font-weight:700}#hostbar code{color:var(--teal,#46e3cb);font-size:13px;user-select:all}#hostbar .r{display:flex;gap:8px;flex-wrap:wrap;align-items:center}`;
document.head.appendChild(css);

/* ---------- local mode ---------- */
function localBackend(){
 const KEY='btg:v1';
 let store={};try{store=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){store={}}
 const docSubs={},colSubs={};
 const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){}};
 const colOf=p=>p.split('/').slice(0,-1).join('/');
 const colSnap=c=>{const docs=Object.keys(store).filter(k=>colOf(k)===c).sort().map(k=>snapDoc(k.split('/').pop(),store[k]));return freeze({docs,size:docs.length,empty:!docs.length,docChanges:()=>[],metadata:{fromCache:false,hasPendingWrites:false}})};
 const fire=p=>{(docSubs[p]||[]).forEach(cb=>cb(snapDoc(p.split('/').pop(),store[p]??null)));const c=colOf(p);(colSubs[c]||[]).forEach(cb=>cb(colSnap(c)))};
 addEventListener('storage',e=>{if(e.key!==KEY)return;try{const old=store;store=JSON.parse(e.newValue||'{}')||{};new Set([...Object.keys(old),...Object.keys(store)]).forEach(fire)}catch(_){}});
 const doc=p=>({id:p.split('/').pop(),path:p,
  get:async()=>snapDoc(p.split('/').pop(),store[p]??null),
  set:async d=>{store[p]=clone(d);persist();fire(p)},
  update:async d=>{if(!(p in store))throw err('invalid_argument','missing');store[p]=Object.assign({},store[p],clone(d));persist();fire(p)},
  delete:async()=>{delete store[p];persist();fire(p)},
  acquire:async()=>({acquired:true}),
  onSnapshot:(cb)=>{(docSubs[p]=docSubs[p]||[]).push(cb);setTimeout(()=>cb(snapDoc(p.split('/').pop(),store[p]??null)),0);return()=>{docSubs[p]=docSubs[p].filter(x=>x!==cb)}},
  collection:c=>col(p+'/'+c)});
 const col=c=>({path:c,doc:id=>doc(c+'/'+(id||Math.random().toString(36).slice(2,12))),
  onSnapshot:(cb)=>{(colSubs[c]=colSubs[c]||[]).push(cb);setTimeout(()=>cb(colSnap(c)),0);return()=>{colSubs[c]=colSubs[c].filter(x=>x!==cb)}},
  get:async()=>colSnap(c)});
 const api={doc,collection:col};
 const user={id:async()=>'local-gm',me:async()=>({id:'local-gm'}),isOwner:async()=>true,canEdit:async()=>true,can:async()=>true,profiles:async()=>({})};
 window.BTG_EXPORT=()=>JSON.stringify(store,null,1);
 window.BTG_IMPORT=txt=>{const d=JSON.parse(txt);if(!d||typeof d!=='object')throw new Error('Not a backup file');store=d;persist();location.reload()};
 const showBar=()=>bar(`<span><b>Local mode</b> — saved in this browser only. Add Firebase in config.js to share with players.</span><span class="r"><button id="bk-ex">Export backup</button><label style="display:inline-flex;align-items:center;gap:6px"><button id="bk-im" type="button">Import backup</button><input id="bk-f" type="file" accept=".json,application/json" hidden></label></span>`);
 const wire=()=>{showBar();document.getElementById('bk-ex').onclick=()=>dlFile('below-the-glass-backup.json',window.BTG_EXPORT(),'application/json');
  const f=document.getElementById('bk-f');document.getElementById('bk-im').onclick=()=>f.click();
  f.onchange=async()=>{const t=await f.files[0].text();try{window.BTG_IMPORT(t)}catch(e){alert('That file is not a Below the Glass backup.')}}};
 if(document.readyState==='loading')addEventListener('DOMContentLoaded',wire);else wire();
 return {ready:Promise.resolve(),db:api,user};
}

/* ---------- Firebase mode ---------- */
function firebaseBackend(){
 firebase.initializeApp(CFG.firebase);
 const auth=firebase.auth(),fs=firebase.firestore();
 let uid=null;
 const ready=new Promise(res=>{
  auth.onAuthStateChanged(u=>{
   if(u){uid=u.uid;const gm=GM_IDS.has(uid);
    bar(`<span>Signed in as <b>${esc(u.displayName||u.email||'player')}</b>${gm?' · <b>GM</b>':''}</span><span class="r"><span>Your id: <code>${esc(uid)}</code></span><button id="so">Sign out</button></span>`);
    document.getElementById('so').onclick=()=>auth.signOut().then(()=>location.reload());res()}
   else{bar(`<span><b>Below the Glass</b> — sign in to see and save characters.</span><button class="pri" id="si">Sign in with Google</button>`);
    document.getElementById('si').onclick=()=>auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>alert('Sign-in failed: '+e.message))}});
 });
 const mapErr=e=>{const c=e&&e.code||'';return err(c==='permission-denied'?'invalid_argument':c==='resource-exhausted'?'resource_exhausted':c==='unavailable'?'unavailable':'unavailable',e&&e.message||String(e))};
 const ds=s=>snapDoc(s.id,s.exists?s.data():null,{fromCache:s.metadata.fromCache,hasPendingWrites:s.metadata.hasPendingWrites});
 const qs=q=>{const docs=q.docs.map(ds);const ch=q.docChanges().map(c=>({type:c.type,doc:ds(c.doc),oldIndex:c.oldIndex,newIndex:c.newIndex}));return freeze({docs,size:docs.length,empty:!docs.length,docChanges:()=>ch,metadata:{fromCache:q.metadata.fromCache,hasPendingWrites:q.metadata.hasPendingWrites}})};
 const doc=p=>{const r=fs.doc(p);return{id:r.id,path:p,
  get:()=>r.get().then(ds,e=>{throw mapErr(e)}),
  set:d=>r.set(clone(d)).catch(e=>{throw mapErr(e)}),
  update:d=>r.update(clone(d)).catch(e=>{throw mapErr(e)}),
  delete:()=>r.delete().catch(e=>{throw mapErr(e)}),
  acquire:async o=>{try{let ok=false;await fs.runTransaction(async t=>{const s=await t.get(r);const l=s.exists&&s.data()._lease;const now=Date.now();
     if(l&&l.until>now&&l.holder!==o.holder){ok=false;return}t.set(r,{_lease:{holder:o.holder,until:now+(o.ttlMs||30000)}},{merge:true});ok=true});return{acquired:ok}}catch(e){return{acquired:true}}},
  onSnapshot:(cb,eb)=>r.onSnapshot({includeMetadataChanges:true},s=>cb(ds(s)),e=>eb&&eb(mapErr(e))),
  collection:c=>col(p+'/'+c)}};
 const col=c=>{const r=fs.collection(c);return{path:c,doc:id=>doc(c+'/'+(id||r.doc().id)),get:()=>r.get().then(qs),
  onSnapshot:(cb,eb)=>r.onSnapshot({includeMetadataChanges:true},q=>cb(qs(q)),e=>eb&&eb(mapErr(e)))}};
 const user={id:async()=>uid,me:async()=>({id:uid}),isOwner:async()=>GM_IDS.has(uid),canEdit:async()=>GM_IDS.has(uid),can:async()=>!!uid,profiles:async()=>({})};
 return {ready,db:{doc,collection:col},user};
}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function dlFile(name,data,type){const blob=data instanceof Blob?data:new Blob([data],{type:type||'text/plain'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}

let backend=null;
const get=()=>backend||(backend=FB?firebaseBackend():localBackend());
window.claude={use:async name=>{const b=get();await b.ready;
 if(name==='db')return b.db;if(name==='user')return b.user;
 if(name==='downloads')return{save:async({filename,data})=>dlFile(filename,data,'text/html')};
 return null}};
})();
