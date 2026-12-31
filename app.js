if(!document.documentElement.dataset.theme)document.documentElement.dataset.theme='chalk';
const D=window.BTG_DATA;
const CLS={};D.classes.forEach(c=>CLS[c.n]=c);
const CALL={};D.callings.forEach(c=>CALL[c.n]=c);
const SK=['Compel','Delve','Discern','Endure','Evade','Hunt','Kill','Mend','Sneak'];
const DO=['Cursed','Desolate','Haven','Occult','Religion','Technology','Warren','Wild'];
const RS=['Blood','Mind','Echo','Fortune','Supplies'];
const DEF={Compel:'Threaten, lie, flatter, persuade.',Delve:'Push into dangerous or unknown ground; the main skill on delves.',Discern:'Understand things from the information you have.',Endure:"Resist the Heart's effects on body and mind.",Evade:'Get away; shake pursuit.',Hunt:'Track down something that is fleeing.',Kill:'End lives. The combat skill.',Mend:'Repair, heal, build.',Sneak:'Hide yourself or things.',
Cursed:'Places touched by the Heart; actively harmful.',Desolate:'Wastes and abandoned places.',Haven:'Settlements and the people in them.',Occult:'Hidden knowledge and black magic.',Religion:'Gods and god-like things.',Technology:'Machines, buildings, devices.',Warren:'Cramped, dense passages.',Wild:'Wilderness, plants, beasts.',
Blood:'Physical harm.',Mind:'Fear, madness, mental strain.',Echo:'The Heart rewriting you; mutation and weirdness.',Fortune:'Luck, reputation, money.',Supplies:'Running out of gear, food, light.'};
const ANC=['Aelfir','Drow','Gnoll','Human'];
const N=6, IDS=['s1','s2','s3','s4','s5','s6'];
const blank=()=>({player:'',name:'',ancestry:'',calling:'',cls:'',major:'',minors:[],choices:{},equip:'',equip2:'',gear:'',items:[],beats:[{t:'minor',x:''},{t:'minor',x:''}],adv:[],answers:{},haven:{people:{n:'',a:''},place:{n:'',a:''}},bonds:'',look:'',claimedBy:''});
const S={slots:{},open:null,tab:'pcs'};IDS.forEach(i=>S.slots[i]=blank());
let db=null,usr=null,me=null,owner=false,gm=false,loaded=false,canWrite=true;
const dirty={},inflight={},timers={};

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=d=>{const b=blank();d=d||{};for(const k in b){if(d[k]!==undefined)b[k]=JSON.parse(JSON.stringify(d[k]))}
 if(!Array.isArray(b.minors))b.minors=[];if(!Array.isArray(b.beats))b.beats=[];if(!Array.isArray(b.adv))b.adv=[];while(b.beats.length<2)b.beats.push({t:'minor',x:''});
 b.beats=b.beats.map(x=>({t:['minor','major','zenith'].includes(x&&x.t)?x.t:'minor',x:String(x&&x.x||''),hit:!!(x&&x.hit),adv:String(x&&x.adv||''),ch:String(x&&x.ch||'')}));
 b.adv=b.adv.map(x=>({t:String(x.t||''),x:String(x.x||''),adv:String(x.adv||''),ch:String(x.ch||'')}));
 b.items=(Array.isArray(b.items)?b.items:[]).slice(0,30).map(itemNorm);
 const hv=(b.haven&&typeof b.haven==='object')?b.haven:{};b.haven={};['people','place'].forEach(k=>{const v=hv[k]||{};const n=parseInt(v.n,10);b.haven[k]={n:n>=1&&n<=20?String(n):'',a:String(v.a||'')}});return b};
/* all abilities a character holds: [{n,ch,src}] */
function owned(s){const o=[];if(s.major)o.push({n:s.major,ch:s.choices[s.major],src:'start'});s.minors.forEach(n=>o.push({n,ch:s.choices[n],src:'start'}));
 s.adv.forEach(a=>a.adv&&o.push({n:a.adv,ch:a.ch,src:'adv',beat:a.x}));s.beats.forEach(b=>b.hit&&b.adv&&o.push({n:b.adv,ch:b.ch,src:'beat',beat:b.x}));return o}
function eligible(s,tier,keep){const c=CLS[s.cls];if(!c)return[];const have=owned(s).map(o=>o.n).filter(n=>n!==keep);const own=new Set(have);
 const majors=new Set(c.ab.filter(a=>a.t==='major'&&own.has(a.n)).map(a=>a.n));const ok=a=>!own.has(a.n)||(a.g&&a.g.repeat);
 if(tier==='minor'){const L=c.ab.filter(a=>a.t==='minor'&&ok(a)).map(a=>({n:a.n,lbl:a.n}));c.ab.filter(a=>a.t==='major'&&majors.has(a.n)).forEach(m=>(m.s||[]).forEach(u=>{if(!own.has(u.n))L.push({n:u.n,lbl:`${u.n} (${m.n} upgrade)`})}));return L}
 return c.ab.filter(a=>a.t===tier&&!own.has(a.n)).map(a=>({n:a.n,lbl:a.n}))}
const abil=(c,n)=>{for(const a of (CLS[c]?.ab||[])){if(a.n===n)return a;for(const u of (a.s||[]))if(u.n===n)return {...u,t:'upgrade',p:a.p,parent:a.n}}return null};
const parentOf=(c,n)=>{const a=abil(c,n);return a&&a.parent||null};

/* ---------- rules engine ---------- */
function grantOf(a,choice){const g=a.g||{},o={sk:[],dom:[],prot:{}};
 if(g.skill)o.sk.push(g.skill);if(g.domain)o.dom.push(g.domain);
 if(g.prot)for(const r in g.prot)o.prot[r]=(o.prot[r]||0)+g.prot[r];
 if(g.choose&&choice){if(g.choose==='skill')o.sk.push(choice);else if(g.choose==='domain')o.dom.push(choice);else o.prot[choice]=(o.prot[choice]||0)+1}
 return o}
function compute(s){const c=CLS[s.cls],src={sk:{},dom:{}},prot={},warn=[],note=[];RS.forEach(r=>prot[r]=0);
 const add=(o,from)=>{o.sk.forEach(x=>(src.sk[x]=src.sk[x]||[]).push(from));o.dom.forEach(x=>(src.dom[x]=src.dom[x]||[]).push(from));for(const r in o.prot)prot[r]+=o.prot[r]};
 if(c){add({sk:[c.skill],dom:[c.domain],prot:{}},c.n);c.ab.filter(a=>a.t==='core').forEach(a=>add(grantOf(a),a.n))}
 const cl=CALL[s.calling];if(cl&&cl.grant){const g=cl.grant;add({sk:g.skill?[g.skill]:[],dom:[],prot:g.prot||{}},cl.n)}
 if(c){const picks=[s.major,...s.minors].filter(Boolean);
  picks.forEach(n=>{const a=abil(s.cls,n);if(!a)return;if(a.g.choose&&!s.choices[n])warn.push(`Choose what “${n}” gives you.`);add(grantOf(a,s.choices[n]),n)});
  owned(s).filter(o=>o.src!=='start').forEach(o=>{const a=abil(s.cls,o.n);if(!a)return;if(a.g&&a.g.choose&&!o.ch)warn.push(`Choose what “${o.n}” gives you.`);add(grantOf({g:a.g||{}},o.ch),o.n)});
  s.beats.forEach((b,i)=>{if(b.hit&&!b.adv&&b.t!=='zenith')warn.push(`Beat ${i+1} was hit — pick your ${b.t} advance.`);if(b.hit&&!b.adv&&b.t==='zenith')warn.push(`Beat ${i+1} (zenith) was hit — pick a zenith ability.`)});
  if(!s.major)warn.push('Pick 1 major ability.');
  if(s.minors.length!==3)warn.push(`Pick 3 minor abilities (${s.minors.length}/3).`);s.minors.forEach(n=>{const p=parentOf(s.cls,n);if(p&&p!==s.major)warn.push(`“${n}” needs the major ability “${p}”.`)});
  if(s.cls==='Deep Apiarist'&&prot.Mind>0)warn.push('The Hive: a Deep Apiarist can never have Mind protection — that pick is wasted.');
  if(s.cls==='Deep Apiarist')prot.Mind=0;
  if(!s.equip||(c.eq.picks.length>1&&!s.equip2))warn.push('Choose your starting equipment.')}
 [s.equip,s.equip2].forEach(e=>{const m=/\+(\d) (Blood|Mind|Echo|Fortune|Supplies) protection/.exec(e||'');if(m)prot[m[2]]+=+m[1]});if(!s.calling)warn.push('Choose a calling.');if(!s.cls)warn.push('Choose a class.');
 const filled=s.beats.filter(b=>b.x&&b.x.trim()).length;if(s.cls&&filled<2)warn.push(`Write 2 beats for session one (${filled}/2).`);
 for(const k of ['sk','dom'])for(const x in src[k])if(src[k][x].length>1)note.push(`${x} twice (${src[k][x].join(' + ')}): the extra one is a knack — name a narrow facet; it gives mastery.`);
 return {src,prot,warn,note}}
function reach(cn){const c=CLS[cn];if(!c)return null;const dom=new Set([c.domain]),pr=new Set();
 c.ab.filter(a=>a.t!=='zenith').forEach(a=>{const g=a.g;if(g.domain)dom.add(g.domain);if(g.choose==='domain')g.from.forEach(x=>dom.add(x));if(g.choose==='prot')g.from.forEach(x=>pr.add(x));for(const r in(g.prot||{}))pr.add(r)});
 if(cn==='Deep Apiarist')pr.delete('Mind');
 return {noDom:DO.filter(d=>!dom.has(d)),noProt:RS.filter(r=>!pr.has(r))}}

/* ---------- tooltips ---------- */
const TIER={core:'Core ability',minor:'Minor ability',major:'Major ability',zenith:'Zenith ability',upgrade:'Minor upgrade'};
function gline(g){const p=[];if(g.skill)p.push(`Gain ${g.skill}`);if(g.domain)p.push(`Gain ${g.domain}`);
 if(g.prot)for(const r in g.prot)p.push(`+${g.prot[r]} ${r} protection`);
 if(g.choose==='skill')p.push(`Gain one skill: ${g.from.join(', ')}`);if(g.choose==='domain')p.push(`Gain one domain: ${g.from.join(', ')}`);
 if(g.choose==='prot')p.push(`+1 protection: ${g.from.join(', ')}`);if(g.repeat)p.push('can be taken again');return p.join(' · ')}
function tipHTML(k){const [t,a,b]=k.split('|');
 if(t==='ab'){const x=abil(a,b);if(!x)return'';const gl=gline(x.g);
  return `<b>${esc(x.n)}</b><small>${TIER[x.t]}${x.parent?' of '+esc(x.parent):''} · ${esc(a)} · ${esc(x.p)}</small>${gl?`<p class="gl">${esc(gl)}</p>`:''}${x.d?`<p>${esc(x.d)}</p>`:''}${x.parent?`<p class="up">Counts as one of your minor picks; needs ${esc(x.parent)}. Allowed at character creation (community FAQ).</p>`:''}${x.s&&x.s.length?`<p class="up">Minor upgrades: ${esc(x.s.map(u=>u.n).join(', '))}</p>`:''}<p class="pg">Full wording: ${esc(x.p)}</p>`}
 if(t==='cls'){const c=CLS[a];const r=reach(a);
  return `<b>${esc(c.n)}</b><small>${esc(c.blurb)} · ${esc(c.p)}${c.wm?' · Ways & Means':''}</small><p class="gl">Starts with ${esc(c.skill)} + ${esc(c.domain)} · resource: ${esc(c.res)}</p>${c.ab.filter(x=>x.t==='core').map(x=>`<p><b class="in">${esc(x.n)}:</b> ${esc(x.d)}</p>`).join('')}${r.noDom.length?`<p class="pg">Can never gain: ${esc(r.noDom.join(', '))}${r.noProt.length?` · no ${esc(r.noProt.join('/'))} protection from class abilities`:''}</p>`:''}`}
 if(t==='call'){const c=CALL[a];return `<b>${esc(c.n)}</b><small>Calling · ${esc(c.p)}${c.wm?' · Ways & Means':''}</small><p><b class="in">${esc(c.core)}:</b> ${esc(c.g)}</p><p class="pg">Beat lists: ${esc(c.p)} (next page)</p>`}
 if(t==='def')return `<b>${esc(a)}</b><p>${esc(DEF[a]||'')}</p>`;
 if(t==='txt')return `<p>${esc(a)}</p>`;
 if(t==='fo'){const parts=k.split('|'),n=parts.slice(3).join('|'),f=fxFind(a,b,n);return `<b>${esc(n)}</b><small>${esc(a)} ${esc(b)} fallout${f&&f.t?' · '+esc(FXT[f.t]||f.t):''}</small><p>${f?esc(f.d||'See the core book.'):'Custom fallout (landmark, adversary or table-made).'}</p><p class="pg">${a==='Minor'?'Remove at a haunt with a d6 resource.':a==='Major'?'Downgrade to Minor at a haunt with a d8 resource.':'Retires or kills the character.'} Core p. 84–93.</p>`}
 return''}
const tip=document.createElement('div');tip.id='tip';tip.setAttribute('role','tooltip');document.body.appendChild(tip);
let tipFor=null;
function showTip(el){const h=tipHTML(el.dataset.tip);if(!h)return;tip.innerHTML=h;tip.classList.add('on');tipFor=el;
 const r=el.getBoundingClientRect(),w=Math.min(360,innerWidth-16);tip.style.width=w+'px';
 let x=Math.min(Math.max(8,r.left),innerWidth-w-8);tip.style.left=x+'px';
 const th=tip.offsetHeight;let y=r.bottom+8;if(y+th>innerHeight-8)y=Math.max(8,r.top-th-8);tip.style.top=y+'px'}
function hideTip(){tip.classList.remove('on');tipFor=null}
document.addEventListener('mouseover',e=>{const el=e.target.closest('[data-tip]');if(el&&el!==tipFor)showTip(el);else if(!el&&tipFor&&!e.target.closest('#tip'))hideTip()});
document.addEventListener('focusin',e=>{const el=e.target.closest('[data-tip]');if(el)showTip(el);else hideTip()});
document.addEventListener('click',e=>{const b=e.target.closest('.qi');if(b){e.preventDefault();const el=b.closest('[data-tip]')||b;tipFor===el?hideTip():showTip(el);return}if(!e.target.closest('[data-tip]'))hideTip()});
addEventListener('scroll',()=>tipFor&&hideTip(),{passive:true});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip()});

/* ---------- permissions ---------- */
const mine=s=>!!me&&s.claimedBy===me;
const editable=id=>{const s=S.slots[id];if(db&&!loaded)return false;return canWrite&&(owner||mine(s)||(!s.claimedBy&&!me))};

/* ---------- render: shell ---------- */
function shell(){$('#root').innerHTML=`
<header class="band top"><div><h1>Below the Glass · Delvers</h1><div class="sub">Heart: The City Beneath · six slots · hover or tap <span class="qi" aria-hidden="true">?</span> for rules</div></div>
<div class="tb"><span class="pill" id="conn">Connecting…</span><div class="tabs" role="tablist"><button role="tab" id="t-pcs" aria-selected="true">Characters</button><button role="tab" id="t-brd" aria-selected="false">Board</button><button role="tab" id="t-trk" aria-selected="false">Tracker</button><button role="tab" id="t-gm" aria-selected="false">GM view</button></div></div></header>
<section class="band" id="pcs"><div class="slots" id="slots"></div><div id="ed"></div></section>
<section class="band" id="brd" hidden></section>
<section id="trk" hidden></section>
<section class="band" id="gm" hidden><div id="gmroll"></div><section class="gmt" id="gmt"></section></section>
<div class="modal" id="m"><div class="box" id="mb" role="dialog" aria-modal="true"></div></div>
<footer class="band foot"><span>Summaries are paraphrased; page numbers point to the full wording (p. = core Delve Edition, W = Ways &amp; Means).</span><span id="who"></span>
 <p class="credit">Below the Glass · Delvers is an independent production by mrknight9-coder and is not affiliated with Rowan, Rook and Decard. It is published under the RR&amp;D Community License. Heart: The City Beneath is copyright Rowan, Rook and Decard. You can find out more and support these games at <a href="https://rowanrookanddecard.com" target="_blank" rel="noopener">rowanrookanddecard.com</a>.</p></footer>`;
 $('#t-pcs').onclick=()=>setTab('pcs');$('#t-gm').onclick=()=>setTab('gm');$('#t-trk').onclick=()=>setTab('trk');$('#t-brd').onclick=()=>setTab('brd');renderSlots();renderEditor()}
function setTab(t){S.tab=t;['pcs','brd','trk','gm'].forEach(k=>{$('#t-'+k).setAttribute('aria-selected',t===k);$('#'+k).hidden=t!==k});if(t==='gm'){renderGM();renderGMTools()}if(t==='trk')renderTrk();if(t==='brd')renderBoard()}
function conn(txt,ok){const c=$('#conn');if(c){c.textContent=txt;c.className='pill'+(ok?' ok':'')}}

function renderSlots(){const box=$('#slots');box.innerHTML=IDS.map((id,i)=>{const s=S.slots[id],c=s.cls,taken=!!(s.name||s.cls||s.player||s.claimedBy);
 const tag=s.claimedBy?(mine(s)?'<span class="you">yours</span>':'<span class="mut">claimed</span>'):'<span class="mut">open</span>';
 return `<button class="slot${S.open===id?' on':''}${taken?'':' empty'}" data-id="${id}" aria-pressed="${S.open===id}"><span class="sn">${i+1}</span><span class="st"><b>${esc(s.name||(taken?'Unnamed delver':'Empty slot'))}</b><small>${esc([s.cls,s.calling].filter(Boolean).join(' · ')||'—')}</small><small>${s.player?esc(s.player)+' · ':''}${tag}</small></span></button>`}).join('');
 box.querySelectorAll('.slot').forEach(b=>b.onclick=()=>{S.open=S.open===b.dataset.id?null:b.dataset.id;renderSlots();renderEditor();if(S.open)$('#ed').scrollIntoView({behavior:'smooth',block:'start'})})}

/* ---------- gear ---------- */
const GTY=['Kill','Delve','Mend','Misc','Kill/Delve'],GQ=['Standard','Good','Excellent','Renowned'],GD=[0,4,6,8,10,12];
const QRULE={Standard:'No change to difficulty.',Good:'Drops difficulty one step when it fits the action: Risky → Standard, Dangerous → Risky (core p.96).',Excellent:'Risky or Dangerous becomes Standard when it fits the action. Rare (core p.96).',Renowned:'Grants a knack while held. One renowned item per PC (core p.96).'};
const itemNorm=x=>{x=x||{};return {n:String(x.n||'').slice(0,80),ty:GTY.includes(x.ty)?x.ty:'Misc',d:GD.includes(+x.d)?+x.d:0,q:GQ.includes(x.q)?x.q:'Standard',k:String(x.k||'').slice(0,120),tags:String(x.tags||'').slice(0,120),from:String(x.from||''),hid:!!x.hid}};
function parseGear(str,key){if(!str)return[];return str.split(/\s\+\s/).map((part,i)=>{const m=part.match(/^(.*?)\s*\((.*)\)\s*$/);const n=(m?m[1]:part).trim(),inn=m?m[2]:'';
  const tyM=inn.match(/^(Kill or Delve|Kill|Delve|Mend)/),dM=inn.match(/d(4|6|8|10|12)\b/);let ty=tyM?(tyM[1]==='Kill or Delve'?'Kill/Delve':tyM[1]):'Misc';
  let tags=inn;if(dM)tags=inn.slice(inn.indexOf(dM[0])+dM[0].length).replace(/^[,;]\s*/,'');else if(tyM)tags=inn.slice(tyM[0].length).replace(/^[,;]\s*/,'');
  if(ty==='Kill'&&/\bDelve d\d/.test(inn)){ty='Kill/Delve';tags=tags.replace(/Delve d\d+,?\s*/,'')}
  if(ty==='Mend'){const r=inn.match(/^Mend\s+([A-Za-z/]+)/);if(r)tags=('heals '+r[1]+(tags?', '+tags:''))}
  return itemNorm({n:n.charAt(0).toUpperCase()+n.slice(1),ty,d:dM?+dM[1]:0,tags,from:key+'#'+i})})}
function startGear(s){const c=CLS[s.cls];if(!c)return[];return [...parseGear(c.eq.get,'get'),...parseGear(s.equip,'eq1'),...parseGear(s.equip2,'eq2')]}
function gearOf(s){const own=s.items||[],out=[];startGear(s).forEach(g=>{const ov=own.findIndex(x=>x.from===g.from);if(ov>-1){if(!own[ov].hid)out.push({...own[ov],idx:ov,start:true})}else out.push({...g,idx:-1,start:true})});
 own.forEach((x,i)=>{if(!x.from)out.push({...x,idx:i,start:false})});return out}
const gLabel=g=>`${g.ty!=='Misc'||g.d?g.ty+(g.d?' d'+g.d:''):'Misc'}${g.tags?', '+g.tags:''}`;
function edGear(){const box=$('#edgear'),id=S.open;if(!box||!id)return;const s=S.slots[id],c=CLS[s.cls],dis=editable(id)?'':' disabled',G=gearOf(s),ren=G.filter(g=>g.q==='Renowned').length;
 const book=c?startGear(s):[],same=(g)=>{const o=book.find(x=>x.from===g.from);return o&&['n','ty','d','q','k','tags'].every(k=>o[k]===g[k])};
 const badge=g=>!g.start?'<span class="gb add" title="Added: found, bought or given">added</span>':g.idx>-1&&!same(g)?`<span class="gb mod" title="Changed from the book">changed</span>${dis?'':`<button class="sm gr" data-greset="${g.from}" title="Reset to the book's version" aria-label="Reset ${esc(g.n)} to the book">↺</button>`}`:'<span class="gb bk" title="Straight from the book">book</span>';
 const row=(g,j)=>`<tr data-gj="${j}"><td><input data-gk="n" value="${esc(g.n)}" maxlength="80" aria-label="Item name"${dis}><div class="gbs">${badge(g)}</div></td>
  <td><select data-gk="ty" aria-label="Type"${dis}>${GTY.map(x=>`<option${x===g.ty?' selected':''}>${x}</option>`).join('')}</select></td>
  <td><select data-gk="d" aria-label="Die"${dis}>${GD.map(x=>`<option value="${x}"${x===g.d?' selected':''}>${x?'d'+x:'—'}</option>`).join('')}</select></td>
  <td><select data-gk="q" aria-label="Quality" class="q-${g.q.toLowerCase()}"${dis}>${GQ.map(x=>`<option${x===g.q?' selected':''}>${x}</option>`).join('')}</select>${g.q==='Renowned'?`<input data-gk="k" value="${esc(g.k)}" placeholder="Knack it grants" maxlength="120" aria-label="Knack"${dis}>`:''}</td>
  <td><input data-gk="tags" value="${esc(g.tags)}" placeholder="Tags" maxlength="120" aria-label="Tags"${dis}></td>
  <td>${dis?'':`<button class="sm" data-gx="${j}" aria-label="Remove ${esc(g.n)}" title="${g.start?'Remove (Restore starting gear brings it back)':'Remove'}">×</button>`}</td></tr>`;
 const eqSel=(i,f)=>`<select data-geq="${f}"${dis}>${opt(c.eq.picks[i],s[f],'Choose one…')}</select>`;
 box.innerHTML=`<div class="fohead"><h3>Gear <span class="pg">core p.96–101</span></h3>${dis?'':'<button class="foadd" data-gadd="1">+ Add gear</button>'}</div>
 ${c?`<div class="gstart"><p class="lbl">1 · Starting gear from the book <span class="pg">${esc(c.p)}</span></p>${c.eq.get?`<p class="eqget">Every ${esc(c.n)} gets: ${esc(c.eq.get)}</p>`:''}<div class="grid g2">${c.eq.picks.map((p,i)=>`<label>Pick one${c.eq.picks.length>1?' ('+(i+1)+')':''}${eqSel(i,i?'equip2':'equip')}</label>`).join('')}</div></div>
 <p class="lbl" style="margin:12px 0 4px">2 · Your gear <span class="tl">· change anything that's been upgraded, damaged or swapped; <b>+ Add gear</b> for anything found, bought or given</span></p>`:'<p class="tl">Pick a class first to get its starting gear.</p>'}
 ${G.length?`<div class="gwrap"><table class="gear"><thead><tr><th>Item</th><th>Type</th><th>Die</th><th>Quality <span class="qi" data-tip="txt|Good: −1 difficulty step when it fits. Excellent: Risky or Dangerous → Standard. Renowned: grants a knack; one per PC." tabindex="0">?</span></th><th>Tags</th><th></th></tr></thead><tbody>${G.map(row).join('')}</tbody></table></div>`:(c?'<p class="tl">Choose your starting pick above and it appears here.</p>':'')}
 ${ren>1?'<p class="warn">Only one renowned item per PC (core p.96).</p>':''}${!dis&&(s.items||[]).some(x=>x.from&&x.hid)?'<button class="sm" data-grestore="1">Restore starting gear</button>':''}
 <label class="eq" style="margin-top:10px">Other notes<input data-gnote="1" value="${esc(s.gear)}" maxlength="200" placeholder="Anything that isn't a piece of gear"${dis}></label>`;
 box._g=G}
function gearSet(id,j,fn){const s=S.slots[id],g=$('#edgear')._g[j];if(!g)return;if(g.idx>-1)fn(s.items[g.idx]);else{const x=itemNorm(g);fn(x);s.items.push(x)}save(id)}
document.addEventListener('change',e=>{const q=e.target.closest('#edgear [data-geq],#edgear [data-gnote]');if(!q)return;const id=S.open;if(!id||!editable(id))return;const s=S.slots[id];
 if(q.dataset.gnote){s.gear=q.value;save(id);return}
 const f=q.dataset.geq,pre=f==='equip'?'eq1#':'eq2#';s[f]=q.value;s.items=s.items.filter(x=>!(x.from&&x.from.startsWith(pre)));save(id);edGear();renderSum(id)});
document.addEventListener('change',e=>{const el=e.target.closest('#edgear [data-gk]');if(!el)return;const id=S.open;if(!id||!editable(id))return;const j=+el.closest('tr').dataset.gj,k=el.dataset.gk;
 gearSet(id,j,x=>{x[k]=k==='d'?+el.value:el.value;Object.assign(x,itemNorm(x))});edGear();renderSum(id)});
document.addEventListener('click',e=>{const b=e.target.closest('#edgear button');if(!b)return;const id=S.open;if(!id||!editable(id))return;const s=S.slots[id];
 if(b.dataset.gadd){s.items.push(itemNorm({n:'New item',ty:'Kill',d:6}));save(id);edGear();const r=$('#edgear tbody tr:last-child input');if(r){r.focus();r.select()}return}
 if(b.dataset.greset){s.items=s.items.filter(x=>x.from!==b.dataset.greset);save(id);edGear();renderSum(id);return}
 if(b.dataset.grestore){s.items=s.items.filter(x=>!(x.from&&x.hid));save(id);edGear();return}
 if(b.dataset.gx!==undefined){const g=$('#edgear')._g[+b.dataset.gx];if(!g)return;if(g.start){if(g.idx>-1)s.items[g.idx].hid=true;else s.items.push({...itemNorm(g),hid:true})}else s.items.splice(g.idx,1);save(id);edGear()}});

/* ---------- render: editor ---------- */
function opt(list,v,ph){return `<option value="">${ph}</option>`+list.map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('')}
function renderEditor(){const ed=$('#ed');const id=S.open;if(!id){ed.innerHTML=`<p class="hint">Pick a slot to make or edit a character. ${me?'Claim an open slot to make it yours; only you and the GM can change it.':''}</p>`;return}
 const s=S.slots[id],c=CLS[s.cls],cl=CALL[s.calling],can=editable(id),dis=can?'':' disabled';
 const claimBar=!s.claimedBy&&me&&canWrite&&!owner?`<div class="claim"><span>This slot is open.</span><button class="pri" id="claim">Claim slot ${IDS.indexOf(id)+1}</button></div>`:
  (s.claimedBy&&!mine(s)&&!owner?`<div class="claim mut">Claimed by another player — read only.</div>`:'');
 const rel=owner&&(s.claimedBy||s.name||s.cls)?`<button class="sm" id="release" title="Clear claim">Release claim</button> <button class="sm danger" id="wipe">Clear slot</button>`:'';
 ed.innerHTML=`<article class="sheet" data-id="${id}">
 <div class="shead"><h2>Slot ${IDS.indexOf(id)+1}</h2><div class="sbtns"><button id="sheetbtn"${s.cls?'':' disabled'}>Character sheet</button>${rel}</div></div>${claimBar}
 <div class="sumbar" id="sumbar" aria-live="polite"></div>
 <div class="grid g4">
  <label>Player<input data-f="player" value="${esc(s.player)}" maxlength="40"${dis}></label>
  <label>Character name<input data-f="name" value="${esc(s.name)}" maxlength="60"${dis}></label>
  <label><span data-tip="txt|Ancestry has no mechanical effect in Heart (p.16–19). Pick what fits your story.">Ancestry <span class="qi">?</span></span><select data-f="ancestry"${dis}>${opt(ANC,s.ancestry,'—')}</select></label>
  <label>Look &amp; manner<input data-f="look" value="${esc(s.look)}" maxlength="120"${dis}></label>
 </div>
 <div class="grid g2">
  <div class="pick"><label for="f-calling">Calling — why you're down here</label><div class="row"><select id="f-calling" data-f="calling"${dis}>${opt(D.callings.map(x=>x.n),s.calling,'Choose a calling…')}</select>${cl?`<span class="qi" data-tip="call|${esc(cl.n)}" tabindex="0">?</span>`:''}</div>
   <div class="cards">${D.callings.map(x=>`<button class="chip${x.n===s.calling?' on':''}" data-tip="call|${esc(x.n)}" data-set="calling" data-v="${esc(x.n)}"${dis}>${esc(x.n)}${x.wm?'<i>W&amp;M</i>':''}</button>`).join('')}</div>
   ${cl?`<p class="core"><b>${esc(cl.core)}</b> — ${esc(cl.g)}</p>`:''}</div>
  <div class="pick"><label for="f-cls">Class — why you're not dead yet</label><div class="row"><select id="f-cls" data-f="cls"${dis}>${opt(D.classes.map(x=>x.n),s.cls,'Choose a class…')}</select>${c?`<span class="qi" data-tip="cls|${esc(c.n)}" tabindex="0">?</span>`:''}</div>
   <div class="cards">${D.classes.map(x=>`<button class="chip${x.n===s.cls?' on':''}" data-tip="cls|${esc(x.n)}" data-set="cls" data-v="${esc(x.n)}"${dis}>${esc(x.n)}${x.wm?'<i>W&amp;M</i>':''}</button>`).join('')}</div></div>
 </div>
 ${c?classBlock(s,c,dis):'<p class="hint">Choose a class to see its core traits and pick abilities.</p>'}
 <div class="grid g2">
  <div><div id="edfo"></div><h3>Beats</h3><p class="hint">Pick 2 from your calling's beat lists${cl?` (${esc(cl.p)}–next page)`:''}. Minor ≈ one session, major 2–3 sessions. Each can be hit once; max one per situation. Tick a beat when it's hit to take its advance.</p>
   ${s.beats.slice(0,2).map((b,i)=>beatRow(s,b,i,dis)).join('')}
   ${s.adv.length?`<h4 class="advh">Advances taken</h4><ul class="advl">${s.adv.map((a,k)=>`<li data-tip="ab|${esc(s.cls)}|${esc(a.adv)}"><span class="bt ${esc(a.t)}">${esc(a.t)}</span><span><b>${esc(a.adv)}</b>${a.ch?' ('+esc(a.ch)+')':''}<small>from “${esc(a.x||'beat')}”</small></span>${can?`<button class="sm" data-advx="${k}" aria-label="Remove advance">×</button>`:''}</li>`).join('')}</ul>`:''}</div>
  <div><h3>Calling questions</h3>${cl?cl.q.map((q,i)=>`<label class="q">${esc(q)}<textarea data-ans="${i}" rows="2" maxlength="600"${dis}>${esc(s.answers[i]||'')}</textarea></label>`).join(''):'<p class="hint">Choose a calling to see its questions. Answer them as a group — they tie you to other delvers.</p>'}
   <label class="q">Connections to other delvers<textarea data-f="bonds" rows="2" maxlength="600"${dis}>${esc(s.bonds)}</textarea></label>
   <h3 class="hvh">Haven questions <span class="qi" data-tip="txt|Session 0: roll a d20 (or pick) for one People and one Place question from the haven questions sheet, then answer out loud. Your answers make Derelictus and the Wakehouse your own." tabindex="0">?</span></h3>
   ${[['people','People','A person in Derelictus'],['place','Place','A place in Derelictus or the Wakehouse']].map(([k,l,ph])=>`<div class="hvq"><label class="hvn">${l} #<select data-hvn="${k}"${dis}><option value="">—</option>${Array.from({length:20},(_,i)=>`<option${String(i+1)===s.haven[k].n?' selected':''}>${i+1}</option>`).join('')}</select></label><label class="hva">Answer<textarea data-hva="${k}" rows="2" maxlength="600" placeholder="${ph}"${dis}>${esc(s.haven[k].a)}</textarea></label></div>`).join('')}</div>
 </div>
 <div id="sum"></div></article>`;
 bindEditor(id);edFo();edGear();renderSum(id)}
function beatRow(s,b,i,dis){const c=CLS[s.cls];const el=c?eligible(s,b.t,b.adv):[];const a=b.adv?abil(s.cls,b.adv):null;const g=a&&a.g||{};
 const pick=b.hit?`<div class="advpick"><label>${b.t==='zenith'?'Zenith ability unlocked':b.t==='major'?'Major advance — pick an ability':'Minor advance — pick an ability'}<select data-beat-adv="${i}"${dis}>${opt(el.map(x=>x.n),b.adv,c?'Choose…':'Choose a class first')}</select></label>
  ${g.choose?`<label>${g.choose==='prot'?'Resistance':g.choose==='skill'?'Skill':'Domain'}<select data-beat-ch="${i}"${dis}>${opt(g.from,b.ch,'Choose…')}</select></label>`:''}
  ${a?`<p class="advd" data-tip="ab|${esc(s.cls)}|${esc(a.n)}"><b>${esc(a.n)}</b> — ${esc(a.d||gline(g))} <span class="qi" tabindex="0">?</span></p>`:''}
  ${b.adv&&!dis?`<button class="sm" data-bank="${i}">Bank it &amp; start a new beat</button>`:''}</div>`:'';
 return `<div class="beatb${b.hit?' hit':''}"><div class="beat"><label class="hitck" title="Hit this beat"><input type="checkbox" data-beat-hit="${i}"${b.hit?' checked':''}${dis} aria-label="Beat ${i+1} hit"></label><select data-beat-t="${i}" aria-label="Beat ${i+1} size"${dis}>${['minor','major','zenith'].map(t=>`<option${t===b.t?' selected':''}>${t}</option>`).join('')}</select><input data-beat-x="${i}" value="${esc(b.x)}" placeholder="Beat ${i+1}: pick from the list or write your own" maxlength="200"${dis}></div>${bpick(s,b,i,dis)}${pick}</div>`}
function edFo(){const box=$('#edfo'),id=S.open;if(!box||!id)return;const t=T.track[id];if(!t)return;const tot=tTotal(t);
 box.innerHTML=`<div class="fohead"><h3>Fallout <span class="pg">stress ${tot} · ${Math.round(Math.min(tot,12)/12*100)}% fallout chance</span></h3>${gm?'<button class="foadd" data-efadd="1">+ Add fallout</button>':''}</div><div class="fo">${t.fallout.length?t.fallout.map((f,k)=>`<span class="tag ${f.sev}" data-tip="fo|${f.sev}|${esc(f.r)}|${esc(f.n)}" tabindex="0">${esc(f.n)} <span class="tl">${f.sev==='Minor'?'m':'M'} · ${esc(f.r)}</span>${gm?`<button data-efx="${k}" aria-label="Remove ${esc(f.n)}">×</button>`:''}</span>`).join(''):'<span class="tl">None yet</span>'}</div><p class="hint">${gm?'Stress and fallout are also on the Tracker tab.':'The GM adds and clears fallout. Hover or tap one for what it does.'}</p>`}
document.addEventListener('click',e=>{const b=e.target.closest('#edfo button');if(!b||!gm)return;const id=S.open;if(!id)return;
 if(b.dataset.efadd)return falloutPrompt(id,'Blood','Minor','Add fallout by hand. Stress clears as the rules say.',true);
 if(b.dataset.efx)return tChange(id,x=>x.fallout.splice(+b.dataset.efx,1))});
function bpick(s,b,i,dis){const L=D.beats&&D.beats[s.calling];if(!L)return s.calling?'':`<p class="tl bpk">Pick a calling to get its beat list.</p>`;const list=L[b.t]||[];
 return `<label class="bpk tl">${esc(s.calling)} ${b.t} beats <span class="pg">${esc(L.p)}</span><select data-beat-pick="${i}"${dis}><option value="">Choose a ${b.t} beat…</option>${list.map(x=>`<option${x===b.x?' selected':''}>${esc(x)}</option>`).join('')}</select></label>`}
function classBlock(s,c,dis){const core=c.ab.filter(a=>a.t==='core'),mi=c.ab.filter(a=>a.t==='minor'),ma=c.ab.filter(a=>a.t==='major'),ze=c.ab.filter(a=>a.t==='zenith');
 const row=(a,kind,parent)=>{const on=kind==='major'?s.major===a.n:s.minors.includes(a.n);const g=a.g||{};const live=!parent||s.major===parent;
  const ch=g.choose?`<select class="chs" data-choice="${esc(a.n)}" aria-label="${esc(a.n)} choice"${on&&!dis?'':' disabled'}>${opt(g.from,s.choices[a.n],g.choose==='prot'?'resistance…':g.choose+'…')}</select>`:'';
  return `<li data-tip="ab|${esc(c.n)}|${esc(a.n)}"${parent?` class="upg${live?'':' off'}" data-parent="${esc(parent)}"`:''}><label><input type="${kind==='major'?'radio':'checkbox'}" name="${kind}" data-pick="${kind}" value="${esc(a.n)}"${parent?` data-parent="${esc(parent)}"`:''}${on?' checked':''}${dis}><span><b>${esc(a.n)}</b><small>${esc(parent?a.d:(gline(g)||a.d))}</small></span></label>${ch}<span class="qi" tabindex="0" aria-label="Rules for ${esc(a.n)}">?</span></li>`};
 const majRow=a=>row(a,'major')+`<li class="upwrap${s.major===a.n?'':' off'}" data-ups="${esc(a.n)}"><span class="uph">Minor upgrades — count toward your 3 minors</span><ul class="ab">${(a.s||[]).map(u=>row(u,'minor',a.n)).join('')}</ul></li>`;
 return `<section class="cls"><div class="traits"><div><span class="lbl">Core skill</span><b data-tip="def|${c.skill}">${c.skill}</b></div><div><span class="lbl">Core domain</span><b data-tip="def|${c.domain}">${c.domain}</b></div><div><span class="lbl">Resource</span><b>${esc(c.res)}</b></div><div><span class="lbl">Page</span><b>${esc(c.p)}${c.wm?' · W&amp;M':''}</b></div></div>
 ${c.extra?`<p class="hint">${esc(c.extra)}</p>`:''}
 <div class="corea">${core.map(a=>`<p data-tip="ab|${esc(c.n)}|${esc(a.n)}"><b>${esc(a.n)}</b> — ${esc(a.d)} <span class="qi" tabindex="0">?</span></p>`).join('')}</div>
 <div id="edgear"></div>
 <div class="grid g2 abl"><div><h3>Major ability <span class="cnt" id="cnt-major"></span></h3><ul class="ab">${ma.map(majRow).join('')}</ul>
  <h3 class="ze">Zenith abilities <span class="mut">— unlocked by a zenith beat, later</span></h3><ul class="ab zen">${ze.map(a=>`<li data-tip="ab|${esc(c.n)}|${esc(a.n)}"><span><b>${esc(a.n)}</b><small>${esc(a.d)}</small></span><span class="qi" tabindex="0">?</span></li>`).join('')}</ul></div>
 <div><h3>Minor abilities <span class="cnt" id="cnt-minor"></span></h3><ul class="ab">${mi.map(a=>row(a,'minor')).join('')}</ul></div></div></section>`}
function renderSum(id){const s=S.slots[id],box=$('#sum');if(!box)return;const r=compute(s);
 const sb=$('#sumbar');if(sb){const sk=Object.keys(r.src.sk),dm=Object.keys(r.src.dom),n=r.warn.length;
  sb.innerHTML=`<span><b>Skills</b> ${sk.length?esc(sk.join(', ')):'—'}</span><span><b>Domains</b> ${dm.length?esc(dm.join(', ')):'—'}</span><span class="sbp">${RS.map(x=>`<i style="--c:var(--${x})" title="${x} protection">${r.prot[x]}${x[0]}</i>`).join('')}</span><a href="#sum" class="${n?'w':'ok'}">${n?`${n} to finish ▾`:'✓ Ready'}</a>`;
  sb.querySelector('a').onclick=e=>{e.preventDefault();box.scrollIntoView({behavior:'smooth',block:'center'})}}
 const chips=(list,src)=>list.map(x=>{const n=(src[x]||[]).length;return `<span class="tg${n?' have':''}${n>1?' knack':''}" data-tip="def|${x}">${x}${n>1?' ✦':''}</span>`}).join('');
 box.innerHTML=`<div class="summary"><div><h3>Skills</h3><div class="tgs">${chips(SK,r.src.sk)}</div></div><div><h3>Domains</h3><div class="tgs">${chips(DO,r.src.dom)}</div></div>
 <div><h3>Protection</h3><div class="prot">${RS.map(x=>`<span style="--c:var(--${x})" data-tip="def|${x}"><b>${r.prot[x]}</b>${x}</span>`).join('')}</div></div></div>
 ${r.warn.length||r.note.length?`<ul class="chk">${r.warn.map(w=>`<li class="w">${esc(w)}</li>`).join('')}${r.note.map(w=>`<li class="n">${esc(w)}</li>`).join('')}</ul>`:'<p class="ok">✓ Ready for session one.</p>'}`;
 const cm=$('#cnt-major'),cn=$('#cnt-minor');if(cm)cm.textContent=s.major?'1/1':'0/1';if(cn)cn.textContent=`${s.minors.length}/3`;
 document.querySelectorAll('[data-ups]').forEach(w=>w.classList.toggle('off',w.dataset.ups!==s.major));
 document.querySelectorAll('[data-pick="minor"]').forEach(i=>{if(!editable(id))return;const p=i.dataset.parent;i.disabled=(!i.checked&&s.minors.length>=3)||(!!p&&p!==s.major&&!i.checked)});
 document.querySelectorAll('.chs').forEach(sel=>{const n=sel.dataset.choice;sel.disabled=!editable(id)||!(s.major===n||s.minors.includes(n))})}

function bindEditor(id){const ed=$('#ed'),s=()=>S.slots[id];
 ed.querySelectorAll('[data-f]').forEach(el=>{const f=el.dataset.f;const ev=el.tagName==='SELECT'?'change':'input';el.addEventListener(ev,()=>{
  const v=el.value;const o=s();if(f==='cls'&&v!==o.cls){o.cls=v;o.major='';o.minors=[];o.choices={};o.equip='';o.equip2='';o.items=(o.items||[]).filter(x=>!x.from);save(id);renderEditor();renderSlots();return}
  if(f==='calling'&&v!==o.calling){o.calling=v;o.answers={};save(id);renderEditor();renderSlots();return}
  o[f]=v;save(id);if(['name','player'].includes(f))renderSlots();renderSum(id)})});
 ed.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>{const f=b.dataset.set,v=b.dataset.v,o=s();if(o[f]===v)return;
  if(f==='cls'){o.major='';o.minors=[];o.choices={};o.equip='';o.equip2='';o.items=(o.items||[]).filter(x=>!x.from)}if(f==='calling')o.answers={};o[f]=v;save(id);hideTip();renderEditor();renderSlots()});
 ed.querySelectorAll('[data-pick]').forEach(i=>i.addEventListener('change',()=>{const o=s();if(i.dataset.pick==='major'){o.major=i.value;const drop=o.minors.filter(n=>{const p=parentOf(o.cls,n);return p&&p!==o.major});if(drop.length){o.minors=o.minors.filter(n=>!drop.includes(n));document.querySelectorAll('[data-pick="minor"]').forEach(x=>{if(drop.includes(x.value))x.checked=false})}}else{
  const set=new Set(o.minors);i.checked?set.add(i.value):set.delete(i.value);o.minors=[...set].slice(0,3)}save(id);renderSum(id)}));
 ed.querySelectorAll('[data-choice]').forEach(el=>el.addEventListener('change',()=>{s().choices[el.dataset.choice]=el.value;save(id);renderSum(id)}));
 ed.querySelectorAll('[data-beat-t]').forEach(el=>el.addEventListener('change',()=>{const b=s().beats[+el.dataset.beatT];b.t=el.value;b.adv='';b.ch='';save(id);renderEditor()}));
 ed.querySelectorAll('[data-beat-hit]').forEach(el=>el.addEventListener('change',()=>{const b=s().beats[+el.dataset.beatHit];b.hit=el.checked;if(!b.hit){b.adv='';b.ch=''}save(id);renderEditor()}));
 ed.querySelectorAll('[data-beat-adv]').forEach(el=>el.addEventListener('change',()=>{const b=s().beats[+el.dataset.beatAdv];b.adv=el.value;b.ch='';save(id);renderEditor()}));
 ed.querySelectorAll('[data-beat-ch]').forEach(el=>el.addEventListener('change',()=>{s().beats[+el.dataset.beatCh].ch=el.value;save(id);renderSum(id)}));
 ed.querySelectorAll('[data-bank]').forEach(el=>el.onclick=()=>{const o=s(),i=+el.dataset.bank,b=o.beats[i];o.adv.push({t:b.t,x:b.x,adv:b.adv,ch:b.ch});o.beats[i]={t:'minor',x:'',hit:false,adv:'',ch:''};save(id);renderEditor()});
 ed.querySelectorAll('[data-advx]').forEach(el=>el.onclick=()=>{s().adv.splice(+el.dataset.advx,1);save(id);renderEditor()});
 const sb=$('#sheetbtn');if(sb)sb.onclick=()=>openSheet(id);
 ed.querySelectorAll('[data-beat-pick]').forEach(el=>el.addEventListener('change',()=>{if(!el.value)return;const b=s().beats[+el.dataset.beatPick];b.x=el.value;save(id);renderEditor()}));
 ed.querySelectorAll('[data-beat-x]').forEach(el=>el.addEventListener('input',()=>{s().beats[+el.dataset.beatX].x=el.value;save(id);renderSum(id)}));
 ed.querySelectorAll('[data-hvn]').forEach(el=>el.addEventListener('change',()=>{s().haven[el.dataset.hvn].n=el.value;save(id)}));
 ed.querySelectorAll('[data-hva]').forEach(el=>el.addEventListener('input',()=>{s().haven[el.dataset.hva].a=el.value;save(id)}));
 ed.querySelectorAll('[data-ans]').forEach(el=>el.addEventListener('input',()=>{s().answers[el.dataset.ans]=el.value;save(id)}));
 const cb=$('#claim');if(cb)cb.onclick=()=>claim(id);
 const rb=$('#release');if(rb)rb.onclick=()=>{s().claimedBy='';save(id,true);renderEditor();renderSlots()};
 const wb=$('#wipe');if(wb)wb.onclick=()=>{if(wb.dataset.arm){S.slots[id]=blank();save(id,true);renderEditor();renderSlots()}else{wb.dataset.arm=1;wb.textContent='Click again to clear';setTimeout(()=>{if(wb.isConnected){delete wb.dataset.arm;wb.textContent='Clear slot'}},3000)}}}

/* ---------- GM view ---------- */
function filled(){return IDS.map((id,i)=>({id,i,s:S.slots[id]})).filter(x=>x.s.name||x.s.cls||x.s.player)}
function renderGM(){const g=$('#gmroll');if(!G2.edit&&$('#gmt')&&!$('#gmt').innerHTML)renderGMTools();const P=filled();
 if(!P.length){g.innerHTML='<p class="hint">No characters yet. Once players fill in slots, their beats, coverage and calling answers collect here.</p>';return}
 const R=P.map(x=>({...x,r:compute(x.s)}));
 const cov=(list,k)=>`<table class="cov"><thead><tr><th></th>${R.map(x=>`<th>${esc(x.s.name||'Slot '+(x.i+1))}</th>`).join('')}<th>#</th></tr></thead><tbody>${list.map(it=>{const n=R.filter(x=>x.r.src[k][it]).length;
  return `<tr class="${n?'':'gap'}"><th data-tip="def|${it}">${it}</th>${R.map(x=>{const m=(x.r.src[k][it]||[]).length;return `<td>${m?(m>1?'✦':'●'):''}</td>`}).join('')}<td>${n||'—'}</td></tr>`}).join('')}</tbody></table>`;
 const beats=[];R.forEach(x=>x.s.beats.slice(0,2).forEach((b,k)=>{if(b.x&&b.x.trim())beats.push({who:x.s.name||'Slot '+(x.i+1),cl:x.s.calling,...b})}));
 const gapsSk=SK.filter(k=>!R.some(x=>x.r.src.sk[k])),gapsDo=DO.filter(k=>!R.some(x=>x.r.src.dom[k]));
 g.innerHTML=`<div class="gmtop"><h2>GM view</h2><div><button id="copy">Copy summary</button></div></div>
 <nav class="jump tl">Jump to: <a href="#gj-beats">Beats</a> · <a href="#gj-haven">Haven</a> · <a href="#gj-ans">Calling answers</a>${T.table.recaps.length?' · <a href="#gj-rec">Recaps</a>':''} · <a href="#gmt">Tables &amp; reference</a></nav>
 <div class="party2">${R.map(x=>{const s=x.s;return `<div class="pcard"><h3>${esc(s.name||'Slot '+(x.i+1))}</h3><div class="sub">${esc([s.player,s.ancestry,s.calling,s.cls].filter(Boolean).join(' · '))}</div>
  <div class="mini">${RS.map(r=>`<span style="--c:var(--${r})" title="${r} protection"><b>${x.r.prot[r]}</b>${r[0]}</span>`).join('')}</div>${tTotal(T.track[x.id])||T.track[x.id].fallout.length?`<p class="sub">Stress ${tTotal(T.track[x.id])}${T.track[x.id].fallout.length?' · fallout: '+esc(T.track[x.id].fallout.map(f=>f.n).join(', ')):''}</p>`:''}
  <p class="ab2">${owned(s).map(o=>`<span data-tip="ab|${esc(s.cls)}|${esc(o.n)}">${esc(o.n)}${o.ch?' ('+esc(o.ch)+')':''}${o.src!=='start'?' ↑':''}</span>`).join(' · ')||'<span class="mut">No abilities picked</span>'}</p>
  ${gearOf(s).length?`<p class="sub">Gear: ${esc(gearOf(s).map(g=>g.n+(g.q!=='Standard'?' ['+g.q+']':'')).join(' · '))}</p>`:''}
  ${x.r.warn.length?`<p class="w">${x.r.warn.length} item${x.r.warn.length>1?'s':''} unfinished</p>`:'<p class="ok">✓ ready</p>'}</div>`}).join('')}</div>
 <div class="grid g2"><div><h3 id="gj-beats">Beats in play</h3>${beats.length?`<ul class="beats">${beats.map(b=>`<li><span class="bt ${b.t}">${b.t}</span><span><b>${esc(b.who)}</b> <span class="mut">${esc(b.cl)}</span><br>${esc(b.x)}${b.hit?` <span class="hitm">✓ hit${b.adv?' → '+esc(b.adv):' — advance not picked'}</span>`:''}</span></li>`).join('')}</ul>`:'<p class="hint">No beats written yet.</p>'}
  <h3>Party gaps</h3><ul class="chk">${gapsSk.length?`<li class="w">No one has: ${gapsSk.join(', ')}</li>`:''}${gapsDo.length?`<li class="n">Domains no one has: ${gapsDo.join(', ')} — handy as threatening landmarks.</li>`:''}${R.every(x=>!x.r.prot.Mind)?'<li class="w">No one has Mind protection.</li>':''}
  <li class="n">Starting domains to seed on the map: ${[...new Set(P.map(x=>CLS[x.s.cls]?.domain).filter(Boolean))].join(', ')||'—'}</li></ul></div>
  <div><h3>Skills</h3>${cov(SK,'sk')}<h3>Domains</h3>${cov(DO,'dom')}<p class="hint">● has it · ✦ knack (has it twice)</p></div></div>
 <h3 id="gj-haven">Derelictus &amp; the Wakehouse <span class="pg">haven questions</span></h3>${havenGM(R)}
 <h3 id="gj-ans">Calling answers &amp; connections</h3><div class="answers">${R.map(x=>{const cl=CALL[x.s.calling];const qs=cl?cl.q.map((q,i)=>x.s.answers[i]?`<dt>${esc(q)}</dt><dd>${esc(x.s.answers[i])}</dd>`:'').join(''):'';
  return `<div><h4>${esc(x.s.name||'Slot '+(x.i+1))}</h4>${qs||x.s.bonds?`<dl>${qs}${x.s.bonds?`<dt>Connections</dt><dd>${esc(x.s.bonds)}</dd>`:''}</dl>`:'<p class="hint">Nothing yet.</p>'}</div>`}).join('')}</div>
 ${T.table.recaps.length?`<h3 id="gj-rec">Session recaps</h3>${T.table.recaps.map(r=>`<pre class="recap">${esc(r)}</pre>`).join('')}`:''}`;
 $('#copy').onclick=async()=>{const t=mdSummary(R);try{await navigator.clipboard.writeText(t);$('#copy').textContent='Copied ✓'}catch(e){const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');$('#copy').textContent='Copied ✓'}catch(_){}ta.remove()}setTimeout(()=>{const b=$('#copy');if(b)b.textContent='Copy summary'},2000)}}
function havenGM(R){const col=(k,l)=>{const rows=R.filter(x=>x.s.haven[k].a.trim());const cnt={};rows.forEach(x=>{const n=x.s.haven[k].n;if(n)cnt[n]=(cnt[n]||0)+1});return `<div><h4>${l}</h4>${rows.length?`<dl>${rows.map(x=>`<dt>${esc(x.s.name||'Slot '+(x.i+1))}${x.s.haven[k].n?' · #'+esc(x.s.haven[k].n):''}${cnt[x.s.haven[k].n]>1?' <span class="dup">same question as another player</span>':''}</dt><dd>${esc(x.s.haven[k].a)}</dd>`).join('')}</dl>`:'<p class="hint">Nothing yet.</p>'}</div>`};
 return `<div class="answers hv2">${col('people','People')}${col('place','Places')}</div><p class="hint">After Session 0, file people in <code>npcs/</code> and places in <code>world/locations/derelictus.md</code>.</p>`}
function mdSummary(R){let o='# Below the Glass — party\n\n';R.forEach(x=>{const s=x.s;o+=`## ${s.name||'Slot '+(x.i+1)} (${s.player||'?'})\n${[s.ancestry,s.calling,s.cls].filter(Boolean).join(' · ')}\n`;
 o+=`- Skills: ${Object.keys(x.r.src.sk).join(', ')}\n- Domains: ${Object.keys(x.r.src.dom).join(', ')}\n- Protection: ${RS.map(r=>r+' '+x.r.prot[r]).join(', ')}\n- Abilities: ${owned(s).map(o=>o.n+(o.ch?' ('+o.ch+')':'')+(o.src!=='start'?' [advance]':'')).join(', ')}\n- Gear: ${gearOf(s).map(g=>`${g.n} (${gLabel(g)}${g.q!=='Standard'?'; '+g.q+(g.k?': '+g.k:''):''})`).join('; ')}${s.gear?'; notes: '+s.gear:''}\n`;
 s.beats.filter(b=>b.x).forEach(b=>o+=`- Beat (${b.t}): ${b.x}\n`);[['people','People'],['place','Place']].forEach(([k,l])=>{const h=s.haven[k];if(h.a.trim())o+=`- Haven (${l}${h.n?' #'+h.n:''}): ${h.a}\n`});const cl=CALL[s.calling];if(cl)cl.q.forEach((q,i)=>{if(s.answers[i])o+=`- ${q} — ${s.answers[i]}\n`});if(s.bonds)o+=`- Connections: ${s.bonds}\n`;o+='\n'});return o}

/* ---------- persistence ---------- */
function save(id,now){if(!db||!canWrite)return;dirty[id]=true;clearTimeout(timers[id]);timers[id]=setTimeout(()=>flush(id),now?0:700);if(S.tab==='gm')renderGM()}
async function flush(id){if(inflight[id]){timers[id]=setTimeout(()=>flush(id),300);return}if(!dirty[id])return;dirty[id]=false;inflight[id]=true;
 try{await db.doc('slots/'+id).set({...JSON.parse(JSON.stringify(S.slots[id])),updated:new Date().toISOString()});conn('Saved',true)}
 catch(e){if(e&&e.code==='invalid_argument'){canWrite=false;conn('Read only',false);renderEditor()}else if(e&&e.code==='quota_exceeded'){conn('Storage full',false)}else{dirty[id]=true;conn('Retrying…',false);timers[id]=setTimeout(()=>flush(id),2500+Math.random()*1000)}}
 finally{inflight[id]=false}}
async function claim(id){const b=$('#claim');if(b){b.disabled=true;b.textContent='Claiming…'}
 try{const ref=db.doc('slots/'+id);const l=await ref.acquire({holder:me,ttlMs:5000});if(!l.acquired){conn('Someone else is claiming — try again',false);return}
  const sn=await ref.get();const cur=sn.exists?sn.data():null;if(cur&&cur.claimedBy&&cur.claimedBy!==me){S.slots[id]=norm(cur);conn('Already claimed',false)}else{S.slots[id]=norm(cur||{});S.slots[id].claimedBy=me;dirty[id]=true;await flush(id)}}
 catch(e){conn('Claim failed',false)}finally{renderSlots();renderEditor()}}
function applyRemote(id,data){if(dirty[id]||inflight[id])return;const n=norm(data);if(JSON.stringify(n)===JSON.stringify(S.slots[id]))return;S.slots[id]=n;
 renderSlots();if(S.open===id){const a=document.activeElement;if(a&&$('#ed').contains(a)&&a.matches('input,textarea,select')){renderSum(id)}else renderEditor()}if(S.tab==='gm')renderGM();if(S.tab==='trk')renderTrk()}
async function start(){shell();conn('Connecting…');
 try{usr=await claude.use('user')}catch(e){usr=null}
 if(usr){try{me=await usr.id()}catch(e){}try{owner=!!(await usr.isOwner())}catch(e){}try{const c=await usr.can('data.write');if(c===false)canWrite=false}catch(e){}try{gm=owner||!!(await usr.canEdit())}catch(e){gm=owner}}else gm=true;
 $('#who').textContent=owner?'You are the GM (owner): you can edit every slot.':(me?'Claim one slot for your character.':'');
 try{db=await claude.use('db')}catch(e){db=null}
 if(!db){conn('Offline — changes are not saved',false);renderEditor();return}
 const to=setTimeout(()=>{if(!loaded)conn('Can’t reach saved data yet',false)},10000);
 db.collection('slots').onSnapshot(snap=>{if(!snap.metadata.fromCache){const first=!loaded;loaded=true;if(first)setTimeout(()=>{renderSlots();renderEditor()},0);clearTimeout(to);conn(canWrite?'Live':'Read only',canWrite)}
  snap.docs.forEach(d=>{if(IDS.includes(d.id)&&d.exists)applyRemote(d.id,d.data())});
  snap.docChanges().forEach(ch=>{if(ch.type==='removed'&&IDS.includes(ch.doc.id))applyRemote(ch.doc.id,{})})},
 e=>{clearTimeout(to);conn('Connection lost — reload to reconnect',false)});
 subTrk();subGM();renderSlots();renderEditor()}
/* ---------- tracker ---------- */
const DICE=[4,6,8,10,12];
const FALL={Minor:{Blood:'Battered,Bleeding,Disarmed,Furious,Limping,Ringing Head,Shattered,Spitting Teeth,Tired,Winded',Mind:'Clouded,Creepy,Collateral Magic,Fascination,Figment,Shaken,Take the Edge Off,Vulnerable,Weird',Echo:'Buboes,Conduit,Deja Vu,Exodus,Follower,Glitch,Hex-Eye,The Ravening Call,Strange Appetite,Siren Song',Fortune:'Broken,Collateral,Foreboding,The Hard Way,In Trouble,Long Way Round,Separated,Word of Mouth,Unlucky',Supplies:'Broken,Damaged,Darkness,Debtor,Empty,Half Rations,Out of Ammo,Shattered,Used Up'},Major:{Blood:'Arterial Wound,Blinded,Broken Arm,Broken Leg,Critical Injury,Downed,Exhausted',Mind:'Aetheric Resonance,Addict,Delusion,Despair,Memory Holes,Phantasm,Scarred,Unsettling',Echo:'Blooded,Cult,Dark Cravings,Eyes,The Life Not Lived,Meat,Mirage,The Ravening Beast,Reconfigured Physiology,Vanished',Fortune:'Crisis,Destroyed,Exiled,Grievance,Hell For Weather,Lost Map,Lost Property,No Way Out,Reputation,The Road Less Travelled,Unwilling Leader',Supplies:'In The Dark,Lost Property,No Rations,Services Rendered,Sold,Spoiled'}};
const z0=()=>Object.fromEntries(RS.map(r=>[r,0]));
const tblank=()=>({stress:z0(),adj:z0(),fallout:[],hit:[false,false]});
const TBL0=()=>({die:4,log:[],sess:0,minus:-1,saved:[],recaps:[],board:{},wake:{scr:0,str:0},delve:{name:"The Lamplighters' Cut",route:'Derelictus → Grip Station',max:12,cur:12,conn:'Relight all the marker lamps',connDone:false,events:[]}});
const T={table:TBL0(),track:{},tblVer:false,undo:[]};const pushUndo=u=>{T.undo.push(u);if(T.undo.length>15)T.undo.shift()};IDS.forEach(i=>T.track[i]=tblank());
const tnorm=d=>{const b=tblank();d=d||{};if(d.stress)RS.forEach(r=>b.stress[r]=+d.stress[r]||0);if(d.adj)RS.forEach(r=>b.adj[r]=+d.adj[r]||0);if(Array.isArray(d.fallout))b.fallout=d.fallout.map(f=>({n:String(f.n||''),sev:f.sev==='Major'?'Major':'Minor',r:RS.includes(f.r)?f.r:'Blood'}));if(Array.isArray(d.hit))b.hit=[!!d.hit[0],!!d.hit[1]];return b};
const tbnorm=d=>{const b=TBL0();if(!d)return b;if(d.wake){b.wake.scr=Math.max(0,Math.min(10,+d.wake.scr||0));b.wake.str=Math.max(0,Math.min(3,+d.wake.str||0))}b.die=DICE.includes(+d.die)?+d.die:4;b.sess=Math.max(0,Math.min(99,Math.floor(+d.sess||0)));b.minus=Number.isFinite(+d.minus)?+d.minus:-1;
 b.saved=Array.isArray(d.saved)?d.saved.slice(0,30).map(x=>({name:String(x&&x.name||'Untitled delve'),route:String(x&&x.route||''),max:Math.max(1,Math.min(60,+(x&&x.max)||12)),conn:String(x&&x.conn||'')})):[];
 b.recaps=Array.isArray(d.recaps)?d.recaps.slice(0,12).map(String):[];
 if(d.board&&typeof d.board==='object')for(const k in d.board){const n=+k;if(Number.isInteger(n)&&n>=0&&n<100){const v=d.board[k]||{};b.board[n]={hidden:!!v.hidden,taken:['A','B','C','D'].includes(v.taken)?v.taken:''}}}b.log=Array.isArray(d.log)?d.log.slice(0,8).map(String):[];const v=d.delve||{};
 Object.assign(b.delve,{name:String(v.name??b.delve.name),route:String(v.route??''),max:Math.max(1,+v.max||12),cur:Math.max(0,+(v.cur??v.max??12)),conn:String(v.conn??''),connDone:!!v.connDone,events:Array.isArray(v.events)?v.events.map(e=>({t:String(e.t||''),d:!!e.d})):[]});return b};
const rollD=n=>1+Math.floor(Math.random()*n);
const tTotal=t=>RS.reduce((a,r)=>a+(+t.stress[r]||0),0);
const protOf=id=>{const r=compute(S.slots[id]).prot,a=T.track[id].adj,o={};RS.forEach(x=>o[x]=Math.max(0,(r[x]||0)+(a[x]||0)));if(S.slots[id].cls==='Deep Apiarist')o.Mind=0;return o};
let tDeferred=false,lastRoll=null;

const SCHEMES=[['broadsheet','Minor','The broadsheet','Word of Mouth'],['picket','Minor','The picket','In Trouble'],['informant','Minor','The informant (Little Horn)','Collateral'],['inquiry','Major','The inquiry','Reputation'],['raid','Major','The raid','Grievance'],['order','Zenith','The order (warn a session early)','']];
const SCR_AT={4:'Minor scheme lands',7:'Major scheme lands · Board inquiry',10:'Closing Night'};
const CLOSE_SESS=4; // Closing Night can't come before this session
const scrCap=sess=>sess<CLOSE_SESS?9:10;
const PRESETS=()=>{const f=filled().length>=5;return [
 {s:1,name:"The Lamplighters' Cut",route:'s01 · Derelictus → Grip Station',max:f?14:12,conn:'Relight all the marker lamps'},
 {s:2,name:'To Last Orders',route:'s02 · Derelictus → Grip Station → the Vermissian (start at Grip over a lit Cut: 5/6)',max:f?9:8,conn:''},
 {s:2,name:'The gnawed cellar',route:"s02 · Last Orders → the Rat-King's Court, via the Labyrinth pocket",max:f?13:11,conn:'Broker a peace with the Rat-King'},
 {s:3,j:'A',name:'The Redcap run',route:'s03 Job A · Redcap Grove → Grip Station by the Vermissian',max:f?12:10,conn:''},
 {s:3,j:'B',name:'The Hang Station egg',route:'s03 Job B · Derelictus → Hang Station by the Pulse line',max:f?14:12,conn:''},
 {s:3,j:'B',name:'The egg heist',route:'s03 Job B · the flooded nest under the lowest platform',max:6,conn:''},
 {s:3,j:'C',name:'The pilgrim road',route:'s03 Job C · the Temple of the Moon Beneath → Chollerous',max:f?11:9,conn:''},
 {s:0,name:'The Uncharted Line (practice run)',route:'s00 · Muttonbone Station → Derelictus, home to the Wakehouse door',max:f?5:4,conn:''},
 {s:-1,name:'The Uncharted Line (full)',route:'Tier 0–1 · Derelictus → Muttonbone Station',max:8,conn:''}]};
const presetOpts=()=>{const pre=PRESETS(),cur=T.table.sess,ss=[...new Set(pre.map(x=>x.s))].sort((a,b)=>(a===cur?-1:b===cur?1:0)||((a<0?99:a)-(b<0?99:b)));
 return ss.map(n=>`<optgroup label="${n<0?'Other':`Session ${n}${n===cur?' · this session':''}`}">${pre.map((x,i)=>x.s===n?`<option value="p${i}">${x.j?'Job '+x.j+' · ':''}${esc(x.name)} (${x.max})</option>`:'').join('')}</optgroup>`).join('')};
// Player-facing notices, by session. k = job key, d = delve to load when taken.
const RULES_NOTE={rules:1,h:"MOTHER VOLL'S HOUSE RULES",t:'"You want a bed under my roof, you live by my rules. They\u2019re short. I\u2019ve had forty years to sand them down."',
 list:[['Rent before rest.','Coin or kind, paid at the door, a week ahead. Credit three times. There is no fourth time.'],
  ['Leave the Heart on the step.','Anything cursed, crawling, humming or warm when it shouldn\u2019t be goes in the iron box by the door.'],
  ['Sister Ashe looks you over at the door.','If the Heart\u2019s written on you, you sleep on the step till she says you\u2019re clean.'],
  ['No blades, no blood, no raised voices.','You want a fight, the platform\u2019s right there.'],
  ['What\u2019s said at my table stays at my table.','Mine included.'],
  ['Ring the bell going out. Ring it coming in.','Everybody gets counted. Don\u2019t make me reach for the chalk.'],
  ['Nobody outstays their welcome.','Seven nights without going below, and you go down or move on.']],
 ask:'"Break one and I\u2019ll know. Break three and you\u2019ll be sleeping somewhere else for a week." · M.V.'};
const BOARD={
 0:[RULES_NOTE],
 1:[RULES_NOTE,{k:'A',h:'LAMPLIGHTERS WANTED',t:"Crew of four went down the old maintenance cut toward Grip Station to relight the marker lamps. Four bells overdue. Bring them home.",pay:'d6 Haven each, bonus for the lamp ledger',ask:'Ossery Vane, at the counter',d:"The Lamplighters' Cut"}],
 2:[{k:'A',h:'PEST CONTROL WANTED',t:'Rats in the cellar. Big ones. Previous help did not work out.',pay:'Good pay. Ask at the bar.',ask:'Last Orders. Voll has added, in chalk: "Two drinks. No more."',d:'To Last Orders'}],
 3:[{k:'A',h:'DELIVERY. NO QUESTIONS.',t:"Six crates, Redcap Grove to the sages at Grip Station by the Vermissian. Handle gently. Don't open them. Bring back what the sages give you, unopened.",pay:'A fair share of the goods, and nobody counts too carefully',ask:"Versival at the Grove. You'll know him. He won't be wearing much.",d:'The Redcap run'},
  {k:'B',h:'WANTED: ONE EGG, WHOLE.',t:'From the lake under Hang Station, on the Pulse line. Discretion valued above all. Half paid up front, in Spire coin.',pay:'Handsomely',ask:"Velvet Mor. Bring nothing you'd mind getting wet.",d:'The Hang Station egg'},
  {k:'C',h:'ESCORTS WANTED FOR PILGRIMS',t:'The Temple of the Moon Beneath seeks steady delvers to see a party of the faithful safely to Chollerous, Temple of Fury. Patience required. Pilgrims are not to be carried unless they ask.',pay:"Per temple, as is customary, and the Temple's gratitude",ask:'The Temple gate, before the second bell',d:'The pilgrim road'}]};
function renderBoard(){const box=$('#brd');if(!box)return;const n=T.table.sess,st=T.table.board[n]||{},L=BOARD[n]||[],show=L.length&&!st.hidden;
 box.innerHTML=`<div class="dhead"><h2>Mother Voll's Board</h2><span class="tl">Session ${n}${gm&&L.length?` · ${st.hidden?'taken down: players see nothing':'pinned up: players can see this'}`:''}</span></div>
 ${gm&&L.length?`<div class="ctl" style="margin:8px 0 14px"><button class="sm" data-bd="vis">${st.hidden?'Pin the board up':'Take the board down'}</button>${st.taken?'<button class="sm" data-bd="clear">Clear the taken job</button>':''}<span class="tl">Change the session in the Tracker's top bar.</span></div>`:''}
 ${show||gm&&L.length?`<div class="notes">${L.map(x=>x.rules?`<article class="note rules${st.hidden?' dim':''}"><h3>${esc(x.h)}</h3><p class="ask">${esc(x.t)}</p><ol>${x.list.map(r=>`<li><b>${esc(r[0])}</b> ${esc(r[1])}</li>`).join('')}</ol><p class="ask">${esc(x.ask)}</p></article>`:`<article class="note${st.taken===x.k?' taken':st.taken?' gone':''}${st.hidden?' dim':''}"><h3>${esc(x.h)}</h3><p>${esc(x.t)}</p><p><b>Pays:</b> ${esc(x.pay)}</p><p class="ask">${esc(x.ask)}</p>${st.taken===x.k?'<span class="stamp">Taken</span>':''}${gm?`<div class="ctl"><button class="sm${st.taken===x.k?' on':''}" data-bd="take" data-k="${x.k}">${st.taken===x.k?'Taken ✓':'Party took this'}</button><span class="tl">loads ${esc(x.d)}</span></div>`:''}</article>`).join('')}</div>`:`<p class="hint">Nothing pinned up right now.</p>`}`}
document.addEventListener('click',e=>{const b=e.target.closest('#brd button');if(!b||!gm)return;const n=T.table.sess,L=BOARD[n]||[];
 if(b.dataset.bd==='vis')return tTable(t=>{const st=t.board[n]=t.board[n]||{};st.hidden=!st.hidden;tNote(`Board ${st.hidden?'taken down':'pinned up'} for session ${n}`)});
 if(b.dataset.bd==='clear')return tTable(t=>{if(t.board[n])t.board[n].taken=''});
 if(b.dataset.bd==='take'){const x=L.find(y=>y.k===b.dataset.k);if(!x)return;const pr=PRESETS().find(y=>y.name===x.d);
  return tTable(t=>{const st=t.board[n]=t.board[n]||{};st.taken=x.k;if(pr)t.delve={name:pr.name,route:pr.route,max:pr.max,cur:pr.max,conn:pr.conn,connDone:false,events:[]};tNote(`Job taken: ${x.h}${pr?` · delve loaded (${pr.max})`:''}`)})}});
const WK={sch:{},loaded:false};
function subWake(){if(!db||!gm)return;db.doc('gmref/wake').onSnapshot(sn=>{WK.loaded=true;const d=sn.exists?sn.data():{};WK.sch={};if(d&&d.sch)for(const k in d.sch)if(['landed','thwarted'].includes(d.sch[k]))WK.sch[k]=d.sch[k];if(S.tab==='trk')trkRefresh()},()=>{})}
function wakePanel(){const w=T.table.wake,ro=!gm,ss=T.table.sess,held=ss<CLOSE_SESS;const next=[4,7,10].find(n=>w.scr<n);
 const boxes=Array.from({length:10},(_,i)=>{const n=i+1;const lock=n===10&&held;return `<span class="sbx${n<=w.scr?' on':''}${SCR_AT[n]?' mk':''}${lock?' lock':''}" title="${lock?`Locked until session ${CLOSE_SESS}`:n===9?"Hobb's warning":SCR_AT[n]||''}">${lock?'🔒':SCR_AT[n]?n:''}</span>`}).join('');
 const status=w.scr>=10?'<b class="red">Closing Night.</b> The Board orders the house shut by the next bell.':held&&w.scr>=9?`<b class="red">Held at 9.</b> Hobb has tipped Voll off: the order is coming, but it can't come down before session ${CLOSE_SESS}.`:`Next: <b>${esc(SCR_AT[next])}</b> at ${next}.${held&&next===10?` Can't reach 10 before session ${CLOSE_SESS}.`:''}`;
 return `<section class="band wake"><div class="dhead"><h2>The Wakehouse</h2><span class="tl">Session ${ss} · Closing Night no earlier than session ${CLOSE_SESS}</span></div>
 <div class="wgrid"><div><div class="wl"><b>Scrutiny</b> <span class="big2">${w.scr}</span><span class="tl">/ 10</span>${gm?`<button class="sm" data-wk="scr-1" aria-label="Scrutiny minus 1">−</button><button class="sm" data-wk="scr+1" aria-label="Scrutiny plus 1">+</button>`:''}</div>
  <div class="sbar" role="img" aria-label="Scrutiny ${w.scr} of 10">${boxes}</div>
  <p class="tl" style="margin:6px 0 0">${status} +1 at each End session, +1 per public rule break, fame or landed scheme · −1 max per session${T.table.minus===ss?' (used this session)':''}.</p></div>
 <div><div class="wl"><b>Strikes</b> <span class="big2">${w.str}</span><span class="tl">/ 3</span>${gm?`<button class="sm" data-wk="str-1" aria-label="Strikes minus 1">−</button><button class="sm" data-wk="str+1" aria-label="Strikes plus 1">+</button>`:''}</div>
  <div class="stk">${[1,2,3].map(n=>`<span class="sbx big${n<=w.str?' on':''}"></span>`).join('')}</div>
  <p class="tl" style="margin:6px 0 0">${w.str>=3?`<b class="red">Out for a week.</b> Voll's doctor, priest, fence and fixer won't answer until she gets an apology she believes.${gm?' <button class="sm" data-wk="apology">Apology accepted</button>':''}`:'Shared by the party. Three strikes and Voll sends you away for a week.'}</p></div>
 ${gm?`<div><b>Pellucid's schemes</b> <span class="tl">GM only</span><ul class="sch">${SCHEMES.map(([k,t,n,f])=>{const st=WK.sch[k]||'';return `<li class="${st}"><span class="bt ${t==='Minor'?'minor':t==='Major'?'major':'zenith'}">${t}</span><span class="sn2"><span class="nm">${esc(n)}</span>${f&&st==='thwarted'?` <small>→ ${esc(f)} fallout</small>`:''}</span><span class="sbtn"><button class="sm${st==='landed'?' on':''}" data-sch="${k}" data-st="landed">Landed</button>${k==='order'?'':`<button class="sm${st==='thwarted'?' on':''}" data-sch="${k}" data-st="thwarted">Thwarted</button>`}</span></li>`}).join('')}</ul></div>`:''}</div></section>`}
function subTrk(){if(!db)return;subWake();
 db.collection('track').onSnapshot(sn=>{let ch=false;sn.docs.forEach(d=>{if(IDS.includes(d.id)&&d.exists&&!tBusy['track/'+d.id]){T.track[d.id]=tnorm(d.data());ch=true}});
   sn.docChanges().forEach(c=>{if(c.type==='removed'&&IDS.includes(c.doc.id)){T.track[c.doc.id]=tblank();ch=true}});if(ch)trkRefresh()},()=>{});
 db.doc('table/state').onSnapshot(sn=>{if(tBusy['table/state'])return;T.table=tbnorm(sn.exists?sn.data():null);trkRefresh()},()=>{})}
function trkRefresh(){if(S.tab==='pcs')edFo();if(S.tab==='gm')renderGM();if(S.tab==='brd')renderBoard();if(S.tab!=='trk')return;const a=document.activeElement;
 if(a&&$('#trk').contains(a)&&a.matches('input[type=text],input[type=number],input:not([type])')){tDeferred=true;return}renderTrk()}
document.addEventListener('focusout',e=>{if(tDeferred&&$('#trk')?.contains(e.target))setTimeout(()=>{const a=document.activeElement;if(!(a&&$('#trk').contains(a)&&a.matches('input')))
 {tDeferred=false;renderTrk()}},0)});

const tBusy={};
async function tWrite(path,data,undoable=true){if(!db||!gm)return;const prev=path==='table/state'?JSON.parse(JSON.stringify(T.table)):JSON.parse(JSON.stringify(T.track[path.split('/')[1]]));
 if(undoable)pushUndo({path,prev});tBusy[path]=(tBusy[path]||0)+1;
 try{await db.doc(path).set(JSON.parse(JSON.stringify(data)));conn('Saved',true)}catch(e){if(e&&e.code==='invalid_argument'){gm=false;conn('Tracker is GM-only',false);renderTrk()}else conn('Not saved — try again',false)}
 finally{tBusy[path]--;if(!tBusy[path])delete tBusy[path]}}
// apply a change locally then persist
function tChange(id,fn,undoable=true){if(!gm)return;const prev=JSON.parse(JSON.stringify(T.track[id]));fn(T.track[id]);renderTrk();if(S.tab==='pcs')edFo();if(S.tab==='gm')renderGM();
 pushUndo({path:'track/'+id,prev});tWrite('track/'+id,T.track[id],false)}
function tTable(fn,undoable=true){if(!gm)return;const prev=JSON.parse(JSON.stringify(T.table));fn(T.table);renderTrk();if(S.tab==='brd')renderBoard();if(undoable)pushUndo({path:'table/state',prev});tWrite('table/state',T.table,false)}
const tNote=m=>{T.table.log=[m,...(T.table.log||[])].slice(0,8)};

function renderTrk(){const box=$('#trk');if(!box)return;const d=T.table.delve,done=d.max-d.cur,P=filled(),ro=gm?'':' disabled',L=T.table.log||[];
 const opts=(v)=>DICE.map(x=>`<option value="${x}"${x==v?' selected':''}>d${x}</option>`).join('');
 const pre=PRESETS(),sv=T.table.saved;
 box.innerHTML=`
 <div class="band tbar"><div class="roller" aria-label="Dice pool roller"><span class="tl">Pool</span><select id="pool">${[1,2,3,4,5,6].map(n=>`<option${n==(lastRoll?.n||3)?' selected':''}>${n}</option>`).join('')}</select>
 <select id="diff" aria-label="Difficulty">${['Standard','Risky','Dangerous'].map((x,i)=>`<option value="${i}"${i==(lastRoll?.k||0)?' selected':''}>${x}</option>`).join('')}</select>
 <select id="using" aria-label="Gear used for this roll"><option value="">No gear</option>${P.map(x=>{const G=gearOf(x.s);return G.length?`<optgroup label="${esc(x.s.name||'Slot '+(x.i+1))}">${G.map((g,j)=>`<option value="${x.id}|${j}"${lastRoll&&lastRoll.u===x.id+'|'+j?' selected':''}>${esc(g.n)} (${esc(g.ty)}${g.d?' d'+g.d:''}${g.q!=='Standard'?', '+g.q:''})</option>`).join('')}</optgroup>`:''}).join('')}</select>
 <button class="pri" id="rollp">Roll d10s</button><div class="dice" id="dice">${lastRoll?lastRoll.html:''}</div><span class="out" id="out">${lastRoll?esc(lastRoll.o):''}</span><span class="gnote" id="gnote">${lastRoll&&lastRoll.note?esc(lastRoll.note):''}</span></div>
 <div class="sess">${gm?`<label class="tl">Session <select id="sesspick" aria-label="Current session">${Array.from({length:Math.max(21,T.table.sess+6)},(_,n)=>`<option value="${n}"${n===T.table.sess?' selected':''}>${n}${n===CLOSE_SESS?' · Closing Night possible':''}</option>`).join('')}</select></label>`:`<span class="pill">Session ${T.table.sess}</span>`}${gm?`<button id="undo"${T.undo.length?'':' disabled'}>Undo${T.undo.length>1?' ('+T.undo.length+')':''}</button><button class="pri" id="endsess">End session</button>`:'<span class="pill">View only — the GM runs the tracker</span>'}</div>
 <div class="rlog" aria-live="polite"><span class="tl">Recent rolls</span>${L.length?L.slice(0,3).map(x=>`<div>${esc(x)}</div>`).join('')+(L.length>3?`<details><summary class="tl">${L.length-3} more</summary>${L.slice(3).map(x=>`<div>${esc(x)}</div>`).join('')}</details>`:''):'<div class="mut">Nothing rolled yet</div>'}</div></div>
 <section class="band"><div class="dhead" style="margin-bottom:12px"><h2>The delvers</h2>${gm?`<div class="ctl"><span class="tl">Stress die</span><select id="sdie">${opts(T.table.die)}</select></div>`:''}</div>
 ${P.length?`<div class="party">${P.map(x=>cardT(x.id,x.i)).join('')}</div>`:'<p class="hint">No delvers yet — characters from the Characters tab show up here automatically.</p>'}</section>
 <section class="band delve"><div class="dhead"><div><input class="bare dn" id="dn" value="${esc(d.name)}" aria-label="Delve name"${ro}><div><input class="bare sub" id="dr" value="${esc(d.route)}" aria-label="Route" style="width:min(100%,36em)"${ro}></div></div>
 <div style="text-align:right"><div class="big">${d.cur}<span class="sub" style="font-size:20px"> / ${d.max}</span></div><div class="tl">${d.cur<=0?'Arrived':'resistance left'}</div></div></div>
 ${gm?`<div class="ctl dsave"><label class="tl">Load delve <select id="dload"><option value="">Choose…</option>${presetOpts()}${sv.length?`<optgroup label="Saved">${sv.map((x,i)=>`<option value="s${i}">${esc(x.name)} (${x.max})</option>`).join('')}</optgroup>`:''}</select></label>
  <button class="sm" id="dsave" title="Save this delve's name, route, resistance and connection">Save delve</button><button class="sm" id="dnew">New delve</button>${sv.some(x=>x.name===d.name)?'<button class="sm" id="dforget">Forget saved</button>':''}</div>`:''}
 <div class="fig" id="lamps" role="img" aria-label="${done} of ${d.max} resistance cleared"><svg></svg></div>
 ${gm?`<div class="dgrid"><div class="ctl"><span class="tl">Success vs delve:</span>${DICE.map(n=>`<button class="sm" data-hit="${n}">−d${n}</button>`).join('')}
 <span class="tl">Boon / bane</span><select id="bbd" aria-label="Boon or bane die">${opts(6)}</select><button class="sm" id="boon">Boon −</button><button class="sm" id="bane">Bane +</button>
 <span class="tl">Max</span><input id="dmax" type="number" min="1" max="60" value="${d.max}" style="width:5em" aria-label="Starting resistance"><button class="sm" id="dreset">Reset</button></div>`:'<div class="dgrid"><div></div>'}
 <div><ul class="ev">${d.events.map((e,i)=>`<li><input type="checkbox" data-ev="${i}"${e.d?' checked':''} aria-label="Event done"${ro}><input type="text" class="bare" data-evt="${i}" value="${esc(e.t)}" aria-label="Event"${ro}>${gm?`<button class="sm" data-evx="${i}" aria-label="Remove event">×</button>`:''}</li>`).join('')}</ul>
 <div class="ctl">${gm?'<button class="sm" id="evadd">+ Event</button>':''}<label class="tl cl"><input type="checkbox" id="cd"${d.connDone?' checked':''}${ro}> Connection:</label><input class="bare" id="cn" value="${esc(d.conn)}" style="flex:1" aria-label="Connection goal"${ro}></div></div></div></section>
 ${wakePanel()}
  <div class="band tfoot"><span>Fallout: d12 ≤ total stress (full rules on the GM view's Fallout tab).</span><span>Protection comes from the character sheet; adjust it here for gear or effects.</span></div>`;
 drawLamps()}
function cardT(id,i){const s=S.slots[id],t=T.track[id],tot=tTotal(t),pr=protOf(id),ro=gm?'':' disabled';
 return `<article class="pc${tot>=8?' warn':''}" data-slot="${id}"><div class="pch"><div><div class="pcn">${esc(s.name||'Slot '+(i+1))}</div><div class="sub">${esc([s.player,s.calling,s.cls].filter(Boolean).join(' · '))}</div></div>
 <div class="tot"><b>${tot}</b><small>stress · ${Math.round(Math.min(tot,12)/12*100)}% fallout</small></div></div>
 ${gearOf(s).length?`<p class="gchips">${gearOf(s).map(g=>`<span class="gchip q-${g.q.toLowerCase()}" tabindex="0" data-tip="txt|${esc(g.n)}: ${esc(gLabel(g))}. ${g.q}${g.q!=='Standard'?' — '+esc(QRULE[g.q])+(g.k?' Knack: '+esc(g.k)+'.':''):''}">${esc(g.n)} <i>${g.ty!=='Misc'||g.d?esc(g.ty)+(g.d?' d'+g.d:''):'Misc'}</i>${g.q!=='Standard'?` <b>${g.q}</b>`:''}</span>`).join('')}</p>`:''}
 ${owned(s).length?`<p class="ab2 tab2">${owned(s).map(o=>`<span data-tip="ab|${esc(s.cls)}|${esc(o.n)}" tabindex="0">${esc(o.n)}${o.ch?' ('+esc(o.ch)+')':''}</span>`).join(' · ')}</p>`:''}
 <div class="res">${RS.map(r=>{const v=+t.stress[r]||0,p=pr[r];return `<div class="rcell"><span class="rn" style="color:var(--${r})" data-tip="def|${r}">${r}${p?` <i>P${p}</i>`:''}</span><div class="bar"><span style="width:${Math.min(v,12)/12*100}%;background:var(--${r})"></span></div></div>
 <div class="rb">${gm?`<button class="sm" data-adj="-1" data-r="${r}" aria-label="${r} minus 1">−</button>`:''}<output>${v}</output>${gm?`<button class="sm" data-adj="1" data-r="${r}" aria-label="${r} plus 1">+</button><button class="sm" data-mark="${r}" title="Roll stress die, apply protection, check fallout">Mark</button><button class="sm" data-heal="${r}" title="Haunt or Mend: remove a roll of the stress die">Heal</button>`:''}</div>`}).join('')}</div>
 <div><div class="fohead"><span class="tl">Fallout</span>${gm?'<button class="foadd" data-fadd="1">+ Add fallout</button>':''}</div><div class="fo">${t.fallout.length?t.fallout.map((f,k)=>`<span class="tag ${f.sev}" data-tip="fo|${f.sev}|${esc(f.r)}|${esc(f.n)}" tabindex="0">${esc(f.n)} <span class="tl">${f.sev==='Minor'?'m':'M'} · ${esc(f.r)}</span>${gm?`<button data-fx="${k}" aria-label="Remove ${esc(f.n)}">×</button>`:''}</span>`).join(''):'<span class="tl">None yet</span>'}</div></div>
 <div><div class="tl">Active beats</div>${s.beats.slice(0,2).map((b,k)=>`<label class="tbeat"><input type="checkbox" data-bh="${k}"${b.hit?' checked':''}${ro}><span class="bt ${esc(b.t)}">${esc(b.t)}</span><span><span class="${b.hit?'hitb':''}">${esc(b.x||'—')}</span>${b.hit?`<small class="hitm">${b.adv?' → '+esc(b.adv):' → player picks advance on Characters'}</small>`:''}</span></label>`).join('')}</div>
 ${gm?`<details><summary class="tl">Protection adjustments (gear, effects)</summary><div class="ctl" style="margin-top:6px">${RS.map(r=>`<label class="tl">${r} <input type="number" min="-9" max="9" data-padj="${r}" value="${+t.adj[r]||0}" style="width:4em"></label>`).join('')}<button class="sm" data-tclear="1">Clear stress &amp; fallout</button></div></details>`:''}</article>`}
function drawLamps(){const box=$('#lamps');if(!box)return;const s=box.querySelector('svg');
 const draw=()=>{const W=s.clientWidth,H=s.clientHeight,d=T.table.delve,n=Math.max(1,Math.min(d.max,30)),lit=Math.round((d.max-d.cur)/d.max*n),gap=W/n,base=H-14;let o=`<defs><radialGradient id="g"><stop offset="0" style="stop-color:var(--lamp);stop-opacity:.85"/><stop offset="1" style="stop-color:var(--lamp);stop-opacity:0"/></radialGradient></defs><rect x="0" y="${base}" width="${W}" height="14" style="fill:var(--ground)"/><path d="M0 ${base+5}H${W}" style="stroke:var(--ln)" stroke-width="2"/>`;
  for(let i=0;i<n;i++){const x=gap*(i+.5),on=i<lit,h=H*.62;o+=`${on?`<circle class="flame" cx="${x}" cy="${base-h}" r="${Math.min(gap*.9,46)}" fill="url(#g)"/>`:''}<path d="M${x} ${base}V${base-h+8}" style="stroke:var(${on?'--postlit':'--post'})" stroke-width="3"/><path d="M${x-7} ${base-h+8}h14l-3 -16h-8z" style="fill:var(${on?'--lamp':'--unlit'});stroke:var(${on?'--lampedge':'--ln'})"/>`}
  s.innerHTML=o};const ro=new ResizeObserver(draw);ro.observe(s)}
let mOpen=false;
function modal(h,wide){$('#mb').innerHTML=h;$('#mb').classList.toggle('wide',!!wide);$('#m').classList.add('on');mOpen=true;setTimeout(()=>$('#mb input,#mb button')?.focus(),0)}
function closeM(){$('#m').classList.remove('on');mOpen=false}
const FX={"Minor":{"Blood":[{"n":"Battered","t":"O","d":"Offensive attacks are Risky; no fine dexterity"},{"n":"Bleeding","t":"O","d":"d4 Blood at the end of each situation"},{"n":"Disarmed","t":"I","d":"Lose your held item; deal d4 until re-armed"},{"n":"Furious","t":"O","d":"Can't help others' rolls"},{"n":"Limping","t":"O","d":"Attacked first, arrives last; fast or stealthy movement is Risky"},{"n":"Ringing Head","t":"I","d":"Next action Dangerous, the one after Risky, then clears"},{"n":"Shattered","t":"O","d":"No Blood protection"},{"n":"Spitting Teeth","t":"O","d":"Speaking or looking respectable is Risky"},{"n":"Tired","t":"O","d":"No dice from skills"},{"n":"Winded","t":"O","d":"Melee stress −1 step"}],"Mind":[{"n":"Clouded","t":"O","d":"No dice from domains"},{"n":"Creepy","t":"I","d":"Friendly witnesses take d4 Mind"},{"n":"Collateral Magic","t":"I","d":"Involuntarily cast Aetheric Scourge (d6 to a nearby target) on an ally, at no stress cost"},{"n":"Fascination","t":"O","d":"Obsession; mastery when pursuing it; d4 Mind if you refuse a chance to pursue it"},{"n":"Figment","t":"O","d":"You believe you have a Minor fallout from another resistance (the GM picks it and decides whether to tell you)"},{"n":"Shaken","t":"I","d":"Fight, flight or freeze (the GM picks) until the situation ends"},{"n":"Take the Edge Off","t":"O","d":"Roll Mind stress twice and keep the higher until you get intoxicated at a landmark; upgrades to Addict"},{"n":"Vulnerable","t":"O","d":"No Mind protection"},{"n":"Weird","t":"I/O","d":"The GM can make your behaviour put off a useful NPC"}],"Echo":[{"n":"Buboes","t":"O","d":"+d4 whenever you take Blood stress"},{"n":"Conduit","t":"O","d":"No Echo protection"},{"n":"Deja Vu","t":"I/O","d":"Pieces of your past appear in the Heart"},{"n":"Exodus","t":"I","d":"Vomit up creatures; unprepared witnesses take d4 Mind"},{"n":"Follower","t":"O","d":"A harmless weirdo or creature trails you"},{"n":"Glitch","t":"I","d":"Vanish until everyone else has acted"},{"n":"Hex-Eye","t":"O","d":"Anything that needs distance judgement is Risky; once per session you see something useful"},{"n":"The Ravening Call","t":"O","d":"No effect yet; upgrades to The Ravening Beast"},{"n":"Strange Appetite","t":"O","d":"You must indulge a taboo craving before a haunt can refresh your Blood or Mind; upgrades to Dark Cravings"},{"n":"Siren Song","t":"O","d":"Anything except moving toward a GM-chosen place or NPC is Risky"}],"Fortune":[{"n":"Broken","t":"O","d":"An important item is unusable until repaired"},{"n":"Collateral","t":"I","d":"The next stress you mark is also marked by a nearby ally"},{"n":"Foreboding","t":"O","d":"An ominous omen; upgrades to Crisis"},{"n":"The Hard Way","t":"I","d":"The group's next obstacle is Dangerous; a good plan can lower it"},{"n":"In Trouble","t":"I/O","d":"You upset an important local figure"},{"n":"Long Way Round","t":"I","d":"+d6 delve resistance, or you arrive just too late"},{"n":"Separated","t":"I","d":"You're split from the party"},{"n":"Word of Mouth","t":"I","d":"Someone at your next destination is waiting to exploit you"},{"n":"Unlucky","t":"O","d":"No Fortune protection"}],"Supplies":[{"n":"Broken","t":"O","d":"An important item is unusable until repaired"},{"n":"Damaged","t":"I","d":"A carried resource drops one step"},{"n":"Darkness","t":"O","d":"Delve and Discern rolls are Risky; an ally can fix it with d6 Supplies"},{"n":"Debtor","t":"I","d":"A lender calls in a favour"},{"n":"Empty","t":"O","d":"No Supplies protection"},{"n":"Half Rations","t":"O","d":"When removing stress, roll two dice and keep the lower; an ally can fix it with d6 Supplies"},{"n":"Out of Ammo","t":"O","d":"A ranged weapon is unusable; an ally with a similar weapon can fix it with d6 Supplies"},{"n":"Shattered","t":"O","d":"No Blood protection"},{"n":"Used Up","t":"O","d":"Your healing items are unusable"}]},"Major":{"Blood":[{"n":"Arterial Wound","t":"O","d":"d6 Blood at the end of each situation"},{"n":"Blinded","t":"O","d":"Anything that needs sight is Dangerous"},{"n":"Broken Arm","t":"O","d":"Arm unusable; links to Battered"},{"n":"Broken Leg","t":"O","d":"Anything that uses the leg fails automatically; links to Limping"},{"n":"Critical Injury","t":"O","d":"Lose a skill (the GM picks)"},{"n":"Downed","t":"O","d":"Can't move under your own power; upgrades to Bleeding Out"},{"n":"Exhausted","t":"I/O","d":"Stop, get carried, or take one more action and pass out"}],"Mind":[{"n":"Aetheric Resonance","t":"O","d":"You permanently know Aetheric Scourge and can cast it at will"},{"n":"Addict","t":"O","d":"High, concentration tasks are Risky; sober, roll Mind stress twice and keep the higher"},{"n":"Delusion","t":"","d":"The other players and the GM decide a false belief you hold, and reality contradicts it"},{"n":"Despair","t":"O","d":"Lose a domain (the GM picks)"},{"n":"Memory Holes","t":"I","d":"The other players and the GM decide awful things you did and blocked out"},{"n":"Phantasm","t":"O","d":"As Figment, but the delusion is a Major fallout"},{"n":"Scarred","t":"O","d":"As Shaken; meeting the source again calls for Endure or d8 Mind"},{"n":"Unsettling","t":"I","d":"As Creepy, but d6"}],"Echo":[{"n":"Blooded","t":"O","d":"Visible marks of the Heart; roll Blood stress twice and keep the higher"},{"n":"Cult","t":"O","d":"Weirdos worship you; havens are hard to enter"},{"n":"Dark Cravings","t":"O","d":"Strange Appetite, permanently"},{"n":"Eyes","t":"O","d":"You see in the dark, but bright light calls for Endure or stress"},{"n":"The Life Not Lived","t":"I","d":"You meet someone from your past who should be dead"},{"n":"Meat","t":"O","d":"Long talks with mundane NPCs call for Endure or d6; intimacy calls for Endure or d10"},{"n":"Mirage","t":"I","d":"The next landmark is a fake built by the Heart"},{"n":"The Ravening Beast","t":"I/O","d":"A beast from your mind attacks (Risky, Resistance 10, Protection 2, Kill d8)"},{"n":"Reconfigured Physiology","t":"O","d":"Blood stress and Blood fallout can't be healed"},{"n":"Vanished","t":"I","d":"The next landmark isn't there"}],"Fortune":[{"n":"Crisis","t":"I","d":"The foreboding comes true"},{"n":"Destroyed","t":"I","d":"Lose a delve's connection, or wreck one of a landmark's haunts"},{"n":"Exiled","t":"I/O","d":"Banned from a haven"},{"n":"Grievance","t":"I/O","d":"A group marks you as its enemy"},{"n":"Hell For Weather","t":"I/O","d":"Standard actions are Risky until you reach a landmark"},{"n":"Lost Map","t":"O","d":"No connections; every journey is unexplored"},{"n":"Lost Property","t":"I","d":"An item is misplaced (the GM picks)"},{"n":"No Way Out","t":"I","d":"You lead the party into a dead end, trap or ambush"},{"n":"Reputation","t":"I","d":"A rival delver ambushes you"},{"n":"The Road Less Travelled","t":"I","d":"You arrive at the wrong landmark"},{"n":"Unwilling Leader","t":"I/O","d":"A needy group adopts you as its leader"}],"Supplies":[{"n":"In The Dark","t":"I/O","d":"As Darkness, plus an ambush; the fight is Dangerous until you have light; an ally fixes it with d6 Supplies"},{"n":"Lost Property","t":"I","d":"An item is misplaced"},{"n":"No Rations","t":"O","d":"As Half Rations, and every action is Risky; an ally fixes it with d8 Supplies"},{"n":"Services Rendered","t":"I","d":"Unpleasant work to pay your debts (can be a flashback)"},{"n":"Sold","t":"I","d":"You sold something valuable"},{"n":"Spoiled","t":"I","d":"A resource is destroyed"}]},"Critical":{"Blood":[{"n":"Bleeding Out","t":"","d":"One last action rolled with mastery, or survive at a terrible cost"},{"n":"Chosen","t":"","d":"You become an Angel"},{"n":"Ghost","t":"","d":"You haunt the party; they take d6 Mind or Echo each session until you're laid to rest"}],"Mind":[{"n":"Abandon","t":"","d":"You wander off into the dark"},{"n":"Break","t":"","d":"Loved ones nearby take d8 Mind; disliked ones take d8 Blood from your attack"},{"n":"Obsessed","t":"","d":"You become an antagonist"}],"Echo":[{"n":"Beast","t":"","d":"You return later as a Greater Heartsblood Beast"},{"n":"Burst","t":"","d":"Everyone nearby takes d6 Echo"},{"n":"Descent","t":"","d":"The landmark you're in sinks a Tier"},{"n":"Messiah","t":"","d":""},{"n":"Petrified","t":"","d":""},{"n":"The Ravening","t":"","d":"A beast hatches from you"},{"n":"Stranded","t":"","d":"You're lost in another reality"}],"Fortune":[{"n":"Fool's Gold","t":"","d":""},{"n":"Heavy Hangs the Head","t":"","d":""},{"n":"A Slow and Insidious Killer","t":"","d":""},{"n":"Wrong Place","t":"","d":""}],"Supplies":[{"n":"Defenceless","t":"","d":""},{"n":"Pitch Black","t":"","d":""},{"n":"Plummet","t":"","d":""},{"n":"Starvation","t":"","d":""}]}};
const FXT={I:'Immediate',O:'Ongoing','I/O':'Immediate or ongoing'};
function fxFind(sev,r,n){const k=String(n||'').trim().toLowerCase();if(!k)return null;const L=(FX[sev]||{})[r]||[];let f=L.find(x=>x.n.toLowerCase()===k);if(f)return f;
 for(const sv of ['Minor','Major','Critical'])for(const rr in FX[sv]){f=FX[sv][rr].find(x=>x.n.toLowerCase()===k);if(f)return f}return null}
function fxLine(f){return f?`${f.t?`<b>${esc(FXT[f.t]||f.t)}.</b> `:''}${esc(f.d||'See the core book.')}`:''}
function falloutPrompt(id,r,sev,why,manual){const nm=S.slots[id].name||'Delver',list=FALL[sev][r].split(',');
 modal(`<h3>${sev} fallout · ${esc(nm)}</h3><p class="sub" style="margin:0">${why}</p>
 ${manual?`<label>Severity<select id="fsv">${['Minor','Major'].map(x=>`<option${x===sev?' selected':''}>${x}</option>`).join('')}</select></label>`:''}
 <label>Resistance<select id="fr">${RS.map(x=>`<option${x==r?' selected':''}>${x}</option>`).join('')}</select></label>
 <label>Fallout<input id="fn" list="fl" value="${esc(list[0])}"><datalist id="fl">${list.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></label>
 <p class="fxd" id="fxd"></p><ul class="fxl" id="fxl"></ul><p class="tl" style="margin:0">Type your own for landmark or adversary fallout.</p>
 <p class="sub" style="margin:0" id="fclr">${sev==='Minor'?'Clears all stress in the chosen resistance.':'Clears stress in every resistance.'}</p>
 <div class="ctl"><button class="pri" id="fok">Take it</button><button id="fno">Skip</button></div>`);
 $('#fok').onclick=()=>{const rr=$('#fr').value,n=$('#fn').value.trim()||'Fallout';closeM();tChange(id,t=>{t.fallout.push({n,sev,r:rr});if(sev==='Minor')t.stress[rr]=0;else RS.forEach(x=>t.stress[x]=0)})};
 $('#fno').onclick=closeM;
 const fxShow=()=>{const f=fxFind(sev,$('#fr').value,$('#fn').value);$('#fxd').innerHTML=f?fxLine(f):'<span class="tl">Custom fallout: describe its effect at the table.</span>';
  document.querySelectorAll('#fxl button').forEach(b=>b.classList.toggle('on',b.dataset.fx.toLowerCase()===$('#fn').value.trim().toLowerCase()))};
 const fxList=()=>{const L=(FX[sev]||{})[$('#fr').value]||[];$('#fxl').innerHTML=L.map(f=>`<li><button type="button" data-fx="${esc(f.n)}"><b>${esc(f.n)}</b>${f.t?` <span class="tl">${esc(f.t)}</span>`:''}<small>${esc(f.d)}</small></button></li>`).join('');
  $('#fxl').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('#fn').value=b.dataset.fx;fxShow()});fxShow()};
 $('#fn').addEventListener('input',fxShow);
 if(manual)$('#fsv').onchange=()=>{sev=$('#fsv').value;$('#fclr').textContent=sev==='Minor'?'Clears all stress in the chosen resistance.':'Clears stress in every resistance.';$('#m h3').textContent=`${sev} fallout · ${nm}`;$('#fr').onchange()};
 $('#fr').onchange=()=>{const l=FALL[sev][$('#fr').value].split(',');$('#fl').innerHTML=l.map(x=>`<option value="${esc(x)}">`).join('');$('#fn').value=l[0];fxList()};fxList()}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mOpen)closeM()});
document.addEventListener('click',e=>{const b=e.target.closest('#trk button');if(!b)return;const card=b.closest('[data-slot]'),id=card&&card.dataset.slot,d=T.table.delve;
 if(b.id==='rollp'){const n=+$('#pool').value,k0=+$('#diff').value,u=$('#using').value;let k=k0,note='';const DN=['Standard','Risky','Dangerous'];
  if(u){const [uid,j]=u.split('|'),g=S.slots[uid]&&gearOf(S.slots[uid])[+j];if(g){if(g.q==='Good')k=Math.max(0,k0-1);if(g.q==='Excellent')k=0;
   const kh={Kill:'Brutal',Delve:'Trusty',Mend:'Potent'};const twice=Object.entries(kh).some(([t,tag])=>g.ty.includes(t)&&new RegExp('\\b'+tag+'\\b','i').test(g.tags));
   note=`${g.n}${g.q!=='Standard'?' ('+g.q+')':''}: ${k!==k0?DN[k0]+' → '+DN[k]+'. ':''}${g.d&&g.ty!=='Misc'?`On a success, ${g.ty==='Mend'?'heal':'deal'} d${g.d}${twice?' (roll twice, keep the higher)':''}.`:''}${g.q==='Renowned'&&g.k?' Knack: '+g.k+'.':''}`.trim()}}const ds=Array.from({length:n},()=>rollD(10));const sorted=[...ds].sort((a,c)=>c-a);let keep=sorted.slice(k),zero=false;if(!keep.length){zero=true;keep=[rollD(10)]}
  const hi=Math.max(...keep),dropped=sorted.slice(0,Math.min(k,n));const o=zero?(hi===10?'Success at a cost':hi===1?'Critical failure':'Failure'):hi===10?'Critical success':hi>=8?'Success':hi>=6?'Success at a cost':hi>=2?'Failure':'Critical failure';
  let used=[...dropped];const html=(zero?keep:ds).map(v=>{const i=used.indexOf(v);if(!zero&&i>-1){used.splice(i,1);return `<span class="d x">${v}</span>`}return `<span class="d${v===hi?' hi':''}">${v}</span>`}).join('')+(zero?'<span class="tl">pool emptied: 1d10</span>':'');
  lastRoll={n,k:k0,html,o,u,note};$('#dice').innerHTML=html;$('#out').textContent=o;$('#gnote').textContent=note;if(gm&&db)tTable(t=>tNote(`Rolled ${n}d10 ${DN[k]}${note?' · '+note.split(':')[0]:''}: ${(zero?keep:ds).join(' ')} → ${o}`),false);return}
 if(!gm)return;
 if(b.dataset.wk){const a=b.dataset.wk;tTable(t=>{const w=t.wake;const cap=scrCap(t.sess),was=w.scr;if(a==='scr+1')w.scr=Math.min(cap,w.scr+1);if(a==='scr-1'){w.scr=Math.max(0,w.scr-1);t.minus=t.sess}if(a==='scr+1'&&w.scr===was){tNote(`Scrutiny held at ${w.scr}: no closing before session ${CLOSE_SESS}`);return}if(a==='str+1')w.str=Math.min(3,w.str+1);if(a==='str-1')w.str=Math.max(0,w.str-1);if(a==='apology')w.str=0;
   tNote(a==='apology'?'Wakehouse: apology accepted, strikes reset':a.startsWith('scr')?`Wakehouse Scrutiny ${w.scr}/10${SCR_AT[w.scr]&&a==='scr+1'?' — '+SCR_AT[w.scr]:''}`:`Wakehouse strikes ${w.str}/3`)});return}
 if(b.dataset.sch){const k=b.dataset.sch,st=b.dataset.st;WK.sch[k]=WK.sch[k]===st?undefined:st;if(!WK.sch[k])delete WK.sch[k];renderTrk();
   const sc=SCHEMES.find(x=>x[0]===k);if(WK.sch[k])tTable(t=>tNote(`Scheme ${WK.sch[k]}: ${sc[2]}`),false);
   db&&db.doc('gmref/wake').set({sch:{...WK.sch}}).then(()=>conn('Saved',true)).catch(()=>conn('Not saved',false));return}
 if(b.dataset.hit){const v=rollD(+b.dataset.hit);tTable(t=>{t.delve.cur=Math.max(0,t.delve.cur-v);tNote(`Delve −${v} (d${b.dataset.hit})`)});return}
 if(b.id==='boon'||b.id==='bane'){const v=rollD(+$('#bbd').value);tTable(t=>{t.delve.cur=Math.max(0,b.id==='boon'?t.delve.cur-v:t.delve.cur+v);tNote(`${b.id==='boon'?'Boon −':'Bane +'}${v} on the delve`)});return}
 if(b.id==='dreset'){const m=Math.max(1,+$('#dmax').value||12);tTable(t=>{t.delve.max=m;t.delve.cur=m;t.delve.events.forEach(x=>x.d=false);t.delve.connDone=false});return}
 if(b.id==='endsess'){endSession();return}
 if(b.id==='dsave'){tTable(t=>{const x={name:d.name||'Untitled delve',route:d.route,max:d.max,conn:d.conn};const i=t.saved.findIndex(y=>y.name===x.name);if(i>-1)t.saved[i]=x;else t.saved.push(x);tNote(`Saved delve: ${x.name}`)},false);return}
 if(b.id==='dforget'){tTable(t=>{t.saved=t.saved.filter(y=>y.name!==d.name)});return}
 if(b.id==='dnew'){tTable(t=>{t.delve={name:'New delve',route:'',max:12,cur:12,conn:'',connDone:false,events:[]}});return}
 if(b.id==='evadd'){tTable(t=>t.delve.events.push({t:'New problem',d:false}));return}
 if(b.dataset.evx){tTable(t=>t.delve.events.splice(+b.dataset.evx,1));return}
 if(b.id==='undo'&&T.undo.length){const u=T.undo.pop();if(u.path==='table/state')T.table=u.prev;else T.track[u.path.split('/')[1]]=u.prev;renderTrk();tWrite(u.path,u.prev,false);return}
 if(!id)return;const t=T.track[id],nm=S.slots[id].name||'Delver';
 if(b.dataset.adj){tChange(id,x=>x.stress[b.dataset.r]=Math.max(0,(+x.stress[b.dataset.r]||0)+ +b.dataset.adj));return}
 if(b.dataset.heal){const r=b.dataset.heal,v=rollD(T.table.die);tChange(id,x=>x.stress[r]=Math.max(0,x.stress[r]-v));tTable(tb=>tNote(`${nm} healed ${v} ${r}`),false);return}
 if(b.dataset.mark){const r=b.dataset.mark,raw=rollD(T.table.die),v=Math.max(0,raw-(protOf(id)[r]||0));
  if(!v){tTable(tb=>tNote(`${nm} rolled ${raw} ${r} — protection soaked it`),false);return}
  const tot=tTotal(t)+v,c=rollD(12);tChange(id,x=>x.stress[r]=(+x.stress[r]||0)+v);tTable(tb=>tNote(`${nm} +${v} ${r} (rolled ${raw}) · fallout d12 ${c} vs ${tot}${c>tot?': safe':c<=6?': Minor':': Major'}`),false);
  if(c<=tot)falloutPrompt(id,r,c<=6?'Minor':'Major',`Marked ${v} ${r} (rolled ${raw}). Fallout d12 rolled <b>${c}</b> against total stress ${tot}.`);return}
 if(b.dataset.fadd){falloutPrompt(id,'Blood','Minor','Add fallout by hand. Stress clears as the rules say.',true);return}
 if(b.dataset.fx){tChange(id,x=>x.fallout.splice(+b.dataset.fx,1));return}
 if(b.dataset.tclear){tChange(id,x=>{x.stress=z0();x.fallout=[]});return}});
document.addEventListener('change',e=>{const el=e.target;if(!el.closest('#trk')||!gm)return;const card=el.closest('[data-slot]'),id=card&&card.dataset.slot;
 if(el.id==='pool'||el.id==='diff'||el.id==='bbd'||el.id==='dmax')return;
 if(el.id==='sdie')return tTable(t=>t.die=+el.value);
 if(el.id==='sesspick'){const n=+el.value,was=T.table.sess;if(n===was)return;return tTable(t=>{t.sess=n;if(t.wake.scr>scrCap(n)){t.wake.scr=scrCap(n);tNote(`Session set to ${n} (was ${was}) · Scrutiny held at ${t.wake.scr} until session ${CLOSE_SESS}`)}else tNote(`Session set to ${n} (was ${was}) · no Scrutiny change`)})}
 if(el.id==='dload'){const v=el.value;if(!v)return;const x=v[0]==='p'?PRESETS()[+v.slice(1)]:T.table.saved[+v.slice(1)];if(!x)return;return tTable(t=>{t.delve={name:x.name,route:x.route,max:x.max,cur:x.max,conn:x.conn,connDone:false,events:[]};tNote(`Delve loaded: ${x.name} (${x.max})`)})}
 if(el.id==='dn')return tTable(t=>t.delve.name=el.value);if(el.id==='dr')return tTable(t=>t.delve.route=el.value);if(el.id==='cn')return tTable(t=>t.delve.conn=el.value);
 if(el.id==='cd')return tTable(t=>t.delve.connDone=el.checked);
 if(el.dataset.ev)return tTable(t=>t.delve.events[+el.dataset.ev].d=el.checked);if(el.dataset.evt)return tTable(t=>t.delve.events[+el.dataset.evt].t=el.value);
 if(!id)return;
 if(el.dataset.bh){const b=S.slots[id].beats[+el.dataset.bh];b.hit=el.checked;if(!b.hit){b.adv='';b.ch=''}save(id);renderTrk();return}
 if(el.dataset.padj)return tChange(id,x=>x.adj[el.dataset.padj]=Math.max(-9,Math.min(9,+el.value||0)))});

function recapText(){const tb=T.table,w=tb.wake,P=filled(),d=tb.delve,ns=tb.sess+1,nscr=Math.min(scrCap(ns),w.scr+1);
 let o=`Session ${tb.sess} recap\n`;
 const hits=[];P.forEach(x=>x.s.beats.forEach(b=>{if(b.hit)hits.push(`- ${x.s.name||'Slot '+(x.i+1)}: ${b.x||'(beat)'} (${b.t})${b.adv?' → '+b.adv:' → advance not picked yet'}`)}));
 o+=`\nBeats hit\n${hits.length?hits.join('\n'):'- none'}\n`;
 const fo=[];P.forEach(x=>{const t=T.track[x.id];if(t.fallout.length)fo.push(`- ${x.s.name||'Slot '+(x.i+1)}: ${t.fallout.map(f=>`${f.n} (${f.sev} ${f.r})`).join(', ')}`)});
 if(fo.length)o+=`\nFallout carried\n${fo.join('\n')}\n`;
 o+=`\nDelve: ${d.name} ${d.max-d.cur}/${d.max}${d.cur<=0?' (arrived)':''}${d.conn?` · connection ${d.connDone?'made':'not made'}: ${d.conn}`:''}\n`;
 const sch=SCHEMES.filter(x=>WK.sch[x[0]]).map(x=>`${x[2]} (${WK.sch[x[0]]})`);
 o+=`Wakehouse: Scrutiny ${w.scr} → ${nscr}/10 · Strikes ${w.str}/3${sch.length?' · schemes: '+sch.join(', '):''}\n`;
 if(nscr===w.scr)o+=`(Held at ${w.scr}: the order can't come down before session ${CLOSE_SESS}.)\n`;
 if(ns===CLOSE_SESS-1&&nscr>=8)o+=`Next session: Hobb's warning. Closing Night can land in session ${CLOSE_SESS}.\n`;
 return {o,ns,nscr}}
function endSession(){if(!gm)return;const r=recapText(),tb=T.table;
 modal(`<h3>End session ${tb.sess}</h3><p class="sub">This saves the recap, moves to session ${r.ns} and ticks Scrutiny ${tb.wake.scr} → ${r.nscr}${r.nscr===tb.wake.scr?` (held: no closing before session ${CLOSE_SESS})`:''}. Undo reverses it.</p>
 <textarea id="rcp" rows="14" style="width:100%;font:13px/1.4 ui-monospace,monospace">${esc(r.o)}</textarea>
 <p class="tl">Edit the recap before saving if you like. Beats stay ticked so players can still pick or bank their advances.</p>
 <div class="ctl"><button class="pri" id="esok">End session ${tb.sess}</button><button id="escp">Copy recap</button><button id="esno">Cancel</button></div>`,true);
 $('#esno').onclick=closeM;
 $('#escp').onclick=async()=>{const ta=$('#rcp');try{await navigator.clipboard.writeText(ta.value)}catch(e){ta.select();try{document.execCommand('copy')}catch(_){}}$('#escp').textContent='Copied ✓'};
 $('#esok').onclick=()=>{const txt=$('#rcp').value;closeM();tTable(t=>{t.recaps=[txt,...t.recaps].slice(0,12);const was=t.sess;t.sess=was+1;t.wake.scr=Math.min(scrCap(t.sess),t.wake.scr+1);tNote(`Session ${was} ended · Scrutiny ${t.wake.scr}/10${SCR_AT[t.wake.scr]?' — '+SCR_AT[t.wake.scr]:''}`)})}}

/* ---------- character sheet ---------- */
const SHEETCSS=`.cs{--k:#1a1110;--m:#6b5a55;--r:#a3161d;--l:#cdbdb6;background:#fffdf9;color:var(--k);font:13px/1.4 "Alegreya Sans",system-ui,sans-serif;padding:28px 30px;max-width:820px;margin:0 auto}
.cs *{box-sizing:border-box}.cs h1,.cs h2{font-family:"Grenze Gotisch",Georgia,serif;font-weight:600;margin:0;line-height:1.05;color:var(--k)}
.cs h1{font-size:34px}.cs h2{font-size:17px;color:var(--r);border-bottom:1.5px solid var(--r);padding-bottom:2px;margin:14px 0 6px}
.cs .hd{display:flex;justify-content:space-between;gap:12px;align-items:flex-end;border-bottom:3px double var(--k);padding-bottom:8px}
.cs .meta{color:var(--m);font-size:13px}.cs .meta b{color:var(--k)}
.cs .g2{display:grid;grid-template-columns:1fr 1fr;gap:0 22px}.cs .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:0 18px}
.cs .res{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}.cs .rb{border:1.5px solid var(--k);border-radius:6px;padding:6px;text-align:center}
.cs .rb b{display:block;font-family:"Grenze Gotisch",Georgia,serif;font-size:15px}.cs .rb .p{font-size:11px;color:var(--m)}
.cs .boxes{display:flex;flex-wrap:wrap;gap:3px;justify-content:center;margin-top:5px}.cs .boxes i{width:12px;height:12px;border:1px solid var(--k);border-radius:2px;display:block}.cs .boxes i.f{background:var(--k)}
.cs ul{margin:0;padding:0;list-style:none}.cs li{padding:3px 0;border-bottom:1px solid var(--l);break-inside:avoid}.cs li small{color:var(--m)}
.cs .tg{display:inline-block;border:1px solid var(--k);border-radius:4px;padding:0 6px;margin:0 4px 4px 0}.cs .tg.no{border-color:var(--l);color:#b3a7a2}.cs .tg.k{border-width:2px}
.cs .ln{border-bottom:1px solid var(--l);height:20px}.cs .pg{color:var(--m);font-size:11px}.cs .bt{font-size:10px;text-transform:uppercase;letter-spacing:.05em;border:1px solid var(--k);border-radius:3px;padding:0 4px;margin-right:5px}
.cs .qa dt{color:var(--m);font-size:12px;margin-top:5px}.cs .qa dd{margin:0}.cs .foot{margin-top:14px;color:var(--m);font-size:10px;text-align:center}`;
function sheetHTML(id){const s=S.slots[id],c=CLS[s.cls],cl=CALL[s.calling],r=compute(s),t=T.track[id],pr=protOf(id);
 const tags=(list,src)=>list.map(x=>{const n=(src[x]||[]).length;return `<span class="tg${n?'':' no'}${n>1?' k':''}">${x}${n>1?' ✦':''}</span>`}).join('');
 const ab=n=>abil(s.cls,n);
 const abLi=(o)=>{const a=ab(o.n);if(!a)return'';return `<li><b>${esc(a.n)}</b>${o.ch?' ('+esc(o.ch)+')':''} <small>${esc(TIER[a.t])}${a.parent?' of '+esc(a.parent):''}${o.src!=='start'?' · advance':''}</small><br>${esc(a.d||gline(a.g||{}))} <span class="pg">${esc(a.p)}</span></li>`};
 const qs=cl?cl.q.map((q,i)=>`<dt>${esc(q)}</dt><dd>${esc(s.answers[i]||'')||'<div class="ln"></div>'}</dd>`).join(''):'';
 return `<div class="cs"><div class="hd"><div><h1>${esc(s.name||'Unnamed delver')}</h1><div class="meta">${[s.ancestry,s.calling,s.cls].filter(Boolean).map(esc).join(' · ')}</div></div><div class="meta" style="text-align:right">Player: <b>${esc(s.player||'—')}</b><br>Below the Glass · Heart: The City Beneath</div></div>
 ${s.look?`<p class="meta" style="margin:6px 0 0">${esc(s.look)}</p>`:''}
 <h2>Resistances</h2><div class="res">${RS.map(x=>{const v=+t.stress[x]||0;return `<div class="rb"><b>${x}</b><span class="p">Protection ${pr[x]}</span><div class="boxes">${Array.from({length:12},(_,k)=>`<i class="${k<v?'f':''}"></i>`).join('')}</div></div>`}).join('')}</div>
 <div class="g2"><div><h2>Skills</h2>${tags(SK,r.src.sk)}</div><div><h2>Domains</h2>${tags(DO,r.src.dom)}</div></div>
 ${r.note.length?`<p class="pg">✦ knack — note its narrow facet: ${r.note.map(n=>esc(n.split(' twice')[0])).join(', ')}</p>`:''}
 <div class="g2"><div><h2>Calling — ${esc(s.calling||'')}</h2>${cl?`<p style="margin:0"><b>${esc(cl.core)}.</b> ${esc(cl.g)} <span class="pg">${esc(cl.p)}</span></p>`:''}
  <h2>Class — ${esc(s.cls||'')}</h2>${c?`<ul>${c.ab.filter(a=>a.t==='core').map(a=>`<li><b>${esc(a.n)}</b> <small>Core</small><br>${esc(a.d)} <span class="pg">${esc(a.p)}</span></li>`).join('')}</ul>`:''}
  <h2>Abilities</h2><ul>${owned(s).map(abLi).join('')||'<li class="ln"></li>'}</ul></div>
 <div><h2>Equipment &amp; resources</h2><ul>${c?`<li>${esc(c.res)} <small>resource</small></li>`:''}${gearOf(s).map(g=>`<li>${esc(g.n)} <small>${esc(gLabel(g))}${g.q!=='Standard'?' · <b>'+g.q+'</b>'+(g.k?': '+esc(g.k):''):''}</small></li>`).join('')}${s.gear?`<li>${esc(s.gear)}</li>`:''}<li class="ln"></li><li class="ln"></li></ul>
  <h2>Fallout</h2><ul>${t.fallout.map(f=>{const x=fxFind(f.sev,f.r,f.n);return `<li>${esc(f.n)} <small>${f.sev} · ${esc(f.r)}</small>${x&&x.d?`<br><small>${esc(x.d)}</small>`:''}</li>`}).join('')}<li class="ln"></li><li class="ln"></li></ul>
  <h2>Beats</h2><ul>${s.beats.slice(0,2).map(b=>`<li><span class="bt">${esc(b.t)}</span>${esc(b.x)||'&nbsp;'}${b.hit?' ✓':''}</li>`).join('')}</ul>
  ${s.adv.length?`<p class="pg">Advances banked: ${s.adv.map(a=>esc(a.adv)).join(', ')}</p>`:''}
  <h2>Calling questions</h2><dl class="qa">${qs}</dl>
  <h2>Connections</h2><p style="margin:0">${esc(s.bonds)||'<span class="ln" style="display:block"></span>'}</p>
  <h2>Haven</h2><dl class="qa">${[['people','People'],['place','Place']].map(([k,l])=>`<dt>${l}${s.haven[k].n?' (#'+esc(s.haven[k].n)+')':''}</dt><dd>${esc(s.haven[k].a)||'<div class="ln"></div>'}</dd>`).join('')}</dl></div></div>
 <div class="foot">Ability text is summarised; page numbers point to the full wording (p. = Heart core Delve Edition, W = Ways &amp; Means).</div></div>`}
function sheetText(id){const s=S.slots[id],r=compute(s);let o=`${s.name||'Unnamed delver'} — ${[s.ancestry,s.calling,s.cls].filter(Boolean).join(' · ')} (${s.player||'?'})\n`;
 o+=`Skills: ${Object.keys(r.src.sk).join(', ')}\nDomains: ${Object.keys(r.src.dom).join(', ')}\nProtection: ${RS.map(x=>x+' '+protOf(id)[x]).join(', ')}\n`;
 o+=`Abilities: ${owned(s).map(x=>x.n+(x.ch?' ('+x.ch+')':'')).join(', ')}\nResource: ${CLS[s.cls]?.res||'—'}\nGear: ${gearOf(s).map(g=>`${g.n} (${gLabel(g)}${g.q!=='Standard'?'; '+g.q+(g.k?': '+g.k:''):''})`).join('; ')||'—'}${s.gear?'\nNotes: '+s.gear:''}\n`;
 s.beats.forEach(b=>b.x&&(o+=`Beat (${b.t}): ${b.x}${b.hit?' [hit]':''}\n`));[['people','People'],['place','Place']].forEach(([k,l])=>{if(s.haven[k].a.trim())o+=`Haven ${l}${s.haven[k].n?' #'+s.haven[k].n:''}: ${s.haven[k].a}\n`});return o}
let dl=null;
async function openSheet(id){hideTip();const s=S.slots[id];if(dl===null){try{dl=await claude.use('downloads')}catch(e){dl=false}}
 modal(`<div class="shbar"><b>Character sheet</b><span class="sp"></span>${window.BTG_HOST?'<button class="pri" id="shpr">Print / Save as PDF</button>':''}${dl?`<button${window.BTG_HOST?'':' class="pri"'} id="shdl">Download sheet</button>`:''}<button id="shcp">Copy as text</button><button id="shx">Close</button></div>
 <p class="sub" id="shmsg" style="margin:0">${window.BTG_HOST?'Print opens the sheet in a new tab with the print dialog.':dl?'Downloads an HTML file — open it and it prints (or Save as PDF).':'Downloads aren\u2019t available here — use Copy as text, or open the page from claude.ai.'}</p><div class="shwrap">${sheetHTML(id)}</div>`,'wide');
 $('#shx').onclick=closeM;
 $('#shcp').onclick=async()=>{try{await navigator.clipboard.writeText(sheetText(id));$('#shcp').textContent='Copied ✓'}catch(e){$('#shcp').textContent='Copy failed'}};
 const sheetDoc=()=>`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(s.name||'Delver')} · character sheet</title><link href="https://fonts.googleapis.com/css2?family=Grenze+Gotisch:wght@600&family=Alegreya+Sans:wght@400;700&display=swap" rel="stylesheet"><style>body{margin:0;background:#e9e2dc}${SHEETCSS}.bar{text-align:center;padding:10px;font:14px system-ui}@media print{.bar{display:none}body{background:#fff}.cs{padding:0}@page{margin:12mm}}</style></head><body><div class="bar"><button onclick="print()">Print / Save as PDF</button></div>${sheetHTML(id)}<script>addEventListener('load',()=>setTimeout(()=>print(),400))<\/script></body></html>`;
 const pr=$('#shpr');if(pr)pr.onclick=()=>{const w=window.open('','_blank');if(!w){$('#shmsg').textContent='Pop-up blocked — allow pop-ups or use Download sheet.';return}w.document.open();w.document.write(sheetDoc());w.document.close()};
 const b=$('#shdl');if(b)b.onclick=async()=>{const doc=sheetDoc();
  const fn=(s.name||'delver').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').toLowerCase()+'-sheet.html';
  try{await dl.save({filename:fn,data:new Blob([doc],{type:'text/html'})});$('#shmsg').textContent='Saved '+fn+' — open it to print.'}catch(e){try{await dl.save({filename:fn,data:doc});$('#shmsg').textContent='Saved '+fn}catch(e2){$('#shmsg').textContent='Download was declined or blocked.'}}}}

/* ---------- GM tables & reference ---------- */
const DS=[ // Deranged Scrawlings vol.1 d10 tables: [key, title, printed page, group]
 ['ds-mush','Blightborn: eating one of your mushrooms',3,'Class tables'],['ds-shell','Snail Pilgrim: notable shell-haven residents',3,'Class tables'],['ds-loot','Crawler: what\u2019s odd about this loot',3,'Class tables'],['ds-songs','Witness: popular songs',5,'Class tables'],
 ['ds-acc-blightborn','Blightborn accoutrements',5,'Accoutrements'],['ds-acc-cleaver','Cleaver accoutrements',5,'Accoutrements'],['ds-acc-crawler','Crawler accoutrements',5,'Accoutrements'],['ds-acc-deadwalker','Deadwalker accoutrements',5,'Accoutrements'],
 ['ds-acc-apiarist','Deep Apiarist accoutrements',7,'Accoutrements'],['ds-acc-heretic','Heretic accoutrements',7,'Accoutrements'],['ds-acc-hound','Hound accoutrements',7,'Accoutrements'],['ds-acc-incarnadine','Incarnadine accoutrements',7,'Accoutrements'],
 ['ds-acc-knight','Vermissian Knight accoutrements',9,'Accoutrements'],['ds-acc-junkmage','Junk Mage accoutrements',9,'Accoutrements'],['ds-acc-snail','Snail Pilgrim accoutrements',9,'Accoutrements'],['ds-acc-witch','Witch accoutrements',9,'Accoutrements'],['ds-acc-witness','Witness accoutrements',9,'Accoutrements'],
 ['ds-fo-blood','Ways to remove Blood fallout',11,'Removing fallout'],['ds-fo-echo','Ways to remove Echo fallout',11,'Removing fallout'],['ds-fo-mind','Ways to remove Mind fallout',11,'Removing fallout'],['ds-fo-fortune','Ways to remove Fortune fallout',13,'Removing fallout'],['ds-fo-supplies','Ways to remove Supplies fallout',13,'Removing fallout'],
 ['ds-absent','Reasons a delver is suddenly absent',15,'Life in the Heart'],['ds-noises','Ominous noises in the distance',17,'Life in the Heart'],['ds-corridor','Intriguing things found in a corridor',17,'Life in the Heart'],['ds-announce','Automated announcements heard',17,'Life in the Heart'],
 ['ds-platform','Things found on a Vermissian platform',19,'Life in the Heart'],['ds-beliefs','Fringe beliefs of Heartborn denizens',19,'Life in the Heart'],['ds-zenith','Vestiges of malformed zeniths',21,'Life in the Heart'],
 ['ds-festival','Festivals the haven is celebrating',23,'Life in the Heart']];
const PULSE=[[1,1,'Rot','Fecund, stinking; the ground feels hungry.'],[2,3,'Constrict','Passages tighten; travel gets harder.'],[4,5,'Swelter','Heat rises and beasts turn angry.'],[6,6,'Scratch','Ghosts stir toward the living; drums carry.'],[7,8,'Bloom','Corridors grow; darkflowers open.'],[9,9,'Breath','Wind runs the tunnels, singing.'],[10,10,'Drip','Water trickles and floods through the City.']];
const RESV=[[1,5,'d4'],[6,7,'d6'],[8,8,'d8'],[9,9,'d10'],[10,10,'d12']];
const RESD=['Cursed','Desolate','Haven','Haven','Occult','Religion','Technology','Warren','Wild','Pick two'];
const QREF=[
 ['Rolling',[ 'Start with 1d10. +1d10 for the skill, +1d10 for the domain, +1d10 for mastery (knack, ability, tag; max one).','Helpers add 1d10 each if they have something relevant — and risk the stress too.','<b>Standard</b> keep all · <b>Risky</b> drop the highest · <b>Dangerous</b> drop the two highest · <b>Impossible</b> fails and deals stress.','If difficulty empties the pool, roll 1d10: 1 crit fail, 2–9 fail, 10 success at a cost.']],
 ['Outcomes',[ '<b>1</b> critical failure — double stress.','<b>2–5</b> failure — take stress.','<b>6–7</b> success at a cost — take stress.','<b>8–9</b> success.','<b>10</b> critical — no stress, and any stress you inflict steps up a die.','Rolling only to avoid stress: 1 double · 2–5 normal · 6–7 die drops a step · 8–10 none.']],
 ['Stress (p.78)',[ 'Stress dice run d4→d12. Default by Tier: 0–1 d4 · 2–3 d6 · 4 d8; landmarks often list their own.','Protection subtracts from stress in its resistance; reduced to 0 means no fallout roll.','Fallout rules and the full list: see the Fallout tab.']],
 ['Healing',[ 'Haunts: spend a resource to clear that much stress. Haunts improve a step every few uses.','Mend+domain clears d4 Blood or Mind; Delve+domain clears d4 Supplies. Healing yourself is Risky; a miss costs the healer d4 Supplies. Echo and Fortune can\u2019t be healed by skills.','Bonds can soak stress (they may take fallout). A few days in Derelictus clears everything.','Removing fallout: a d6 resource at a haunt clears a Minor; d8 downgrades a Major (or Critical) a step.']],
 ['Combat',[ 'Usually Kill+domain; the weapon sets the stress die.','Outnumbered PCs face foes whose stress die steps up.','Ranges: melee (same room) · ranged (across streets, rooftop to ground) · extreme (anything beyond, in sight).','Mobs: pool resistance, or groups of ~5 at half combined resistance. At 0 resistance an NPC flees, yields or does what the PCs want.','Sizing: a PC averages ~4 stress per action; total enemy resistance ≈ actions you want × 4.']],
 ['Delves (p.124–129)',[ 'Set resistance; successes chip at it (d4 without suitable gear).','Boons reduce it d4–d12; resting or extra risk adds a bane d4–d12.','Abandoning: the way back costs half (round up) of what was cleared.','A connection adds a challenge; completed, it halves the route\u2019s resistance for good.','Any extended challenge can run as a delve.']],
 ['Bonds',[ 'Bonds act by rolling 1d10, +1d10 on home turf, +1d10 in their expertise; resolve like a PC roll.','Their fallout: Minor = a problem they need solved · Major = serious trouble · Critical = the bond is lost.']],
 ['Resources & trade',[ 'Value d4 common · d8 valuable · d12 remarkable. Domain says where it\u2019s from or who wants it.','Buying: mark Supplies stress equal to the cost, or trade a resource of equal value. A roll can shift the cost a step either way; selling works the same in reverse.','Quality: Good eases difficulty a step (+1 cost step) · Excellent treats Risky/Dangerous as Standard (+2, rare) · Renowned grants a knack (can\u2019t be bought).','Optional slots: 4 to start; +2 for a minor advance; overloaded = Risky to move fast or quietly.']],
 ['Resource tags',[ '<b>Harmful</b> can hurt the carrier · <b>Fragile</b> breaks if dropped · <b>Awkward</b> heavy or bulky · <b>Deteriorating</b> rotting, sell it fast · <b>Taboo</b> most haunts won\u2019t take it · <b>Volatile</b> may explode · <b>Mobile</b> wanders off · <b>Beacon</b> draws danger · <b>Niche</b> only some buyers care.']],
 ['Equipment tags',[ '<b>Block</b> +1 Blood protection · <b>Bloodbound</b> mark d4 Blood for mastery this situation · <b>Conduit</b> same, with d4 Mind · <b>Brutal</b> roll an extra stress die, keep highest · <b>Potent</b> same for healing · <b>Trusty</b> same for delve stress.','<b>Dangerous / Distressing / Expensive / Loud / Wyrd</b> rolling max stress costs you d6 Blood / Mind / Supplies / Fortune / Echo.','<b>Debilitating</b> once per situation the next attack on the target has mastery · <b>Degenerating</b> victims test Endure at scene end or mark stress.','<b>Piercing</b> ignores protection · <b>Spread</b> nearby targets must Evade or take stress · <b>Obscuring / Smoke</b> ranged stress drops a step.','<b>Ranged / Extreme Range / Point-Blank</b> reach · <b>Reload / Double-Barrelled / One-Shot / Limited X</b> uses · <b>Tiring</b> each miss drops its die a step · <b>Unreliable</b> a miss puts it out for the scene or journey.']],
];
const IDX={'Landmarks':[['Tier 0','Derelictus, the City Between 144'],['Tier 1','God of Corpses 145 · Grip Station 146 · Labyrinth 147 · Redcap Grove 148 · Sump Station 149 · Resonance Chamber Five 149 · Temple of the Moon Beneath 150 (Sonderwood 151, Chollerous 151, Athane 152, Ranvess 152) · The Tower 153 · Tunnels of Wet Filth 154'],['Tier 2','Avulse 155 · Ghorryn 155 · Grin Station 156 · Hallow 157 · Hang Station 158 · Harvest Bazaar 158 · Highrise 159 · The Hoard 160 · Last Orders 161 · Machines of Dust 162 · Red Market 163 · Sightless 164 · Swinefall 164 · Trypogenesis Chamber 164'],['Tier 3','Well Station 165 · Briar 165 · The Bunker 166 · Cairnmor 167 · Ghastling Plain 167 · The Maw 168 · Moon Grove 168 · Plaza of Silicate Flowers 169 · Soufri 170 · Terminus 170 · Wardstone Nasonov 171'],['Rogue','Magi-Mal\u2019s Domain 172 · The Room 172 · Salvatious Gryndel Hunting Club 173'],['Fractures & Heavens','Elsewhere 173 · Papilious Both 174 · UnSpire 176 · The Forest 176 · Grail Road 177 · The Grey 177 · The Moon\u2019s Faces 178 · Palace Multifaceted 180 · Slumbering Depths 181']],
 'Adversaries':[['Standard','Angel 185 · Automaton 186 · The Blighted 186 · Blooded 187 · Burnt-Out Occultist 187 · Butcher 188 · The Carnival 189 · Carrion-Pig 189 · Cult of Knives 190 · Druid Legbreaker 191 · False Hallow 192 · Feral Psychopomp 193 · Flightless Owl Hive 194 · Ghost 194 · Gnoll Incursion Team 196 · Godbeast 197 · Harpies 197 · Heartsblood Beast 198 · Heartseed 199 · Market Serf 201 · Mirror Spiders 202 · Pitchkin 203 · Red Saint 203 · Signal-Box Cultists 204 · Sourceborn Construct 205 · Skeleton Courtier 205 · Tunnel Brigands 206 · Walking Wounded 206 · Wretch 207'],['Legendary','Basilisk 208 · Gorgon 209 · Hydra 210 · Huntress 212 · Minotaur 213']],
 'Notes & errata':[['Errata','Temple of the Moon Beneath (p.150) grants a <b>major</b> advance, not medium.'],['GM screen','Its resource-generator domain column has a typo: 7 = Technology, 8 = Warren.'],['Pages','Index pages are Delve Edition printed pages. The GM screen v1.3 uses older page numbers.']]};
const G2={tab:'roll',out:null,ds:{},dsLoaded:false,edit:null};
function subGM(){if(!db)return;db.doc('gmref/tables').onSnapshot(sn=>{G2.dsLoaded=true;const d=sn.exists?sn.data():{};G2.ds={};if(d&&d.t&&typeof d.t==='object')for(const k in d.t)if(Array.isArray(d.t[k]))G2.ds[k]=d.t[k].slice(0,10).map(x=>String(x||''));
 if(S.tab==='gm'&&!G2.edit)renderGMTools()},()=>{})}
function gmToolsShell(){return `<section class="gmt" id="gmt"></section>`}
function renderGMTools(){const box=$('#gmt');if(!box)return;const t=G2.tab;
 const tabs=[['roll','Rolls'],['ds','Deranged Scrawlings'],['ref','Rules quick-ref'],['idx','Index'],['fo','Fallout']].map(([k,l])=>`<button class="gtab${t===k?' on':''}" data-gtab="${k}" aria-pressed="${t===k}">${l}</button>`).join('');
 let body='';
 if(t==='roll'){body=`<div class="rolls">
  <div class="rcard"><h4>Resource generator <span class="pg">core p.95</span></h4><button class="pri" data-groll="res">Roll</button><p class="ro" id="ro-res"></p></div>
  <div class="rcard"><h4>Pulse <span class="pg">core p.135</span></h4><button class="pri" data-groll="pulse">Roll</button><p class="ro" id="ro-pulse"></p><p class="sub">Discern + Wild or Cursed predicts the next change. Weaker in havens and Tier 0–1.</p></div>
  <div class="rcard"><h4>Any die</h4><div class="ctl">${[4,6,8,10,12,20].map(n=>`<button class="sm" data-groll="d${n}">d${n}</button>`).join('')}</div><p class="ro" id="ro-d"></p></div>
  <div class="rcard"><h4>Stress die by Tier</h4><p>Tier 0–1 <b>d4</b> · Tier 2–3 <b>d6</b> · Tier 4 <b>d8</b></p><p class="sub">Landmarks often set their own, higher die.</p></div></div>`}
 if(t==='ds'){const groups=[...new Set(DS.map(x=>x[3]))];
  body=`<p class="hint">Each roll gives the row and page in <i>Deranged Scrawlings vol. 1</i> — the GM-screen booklet, not Ways &amp; Means. Page numbers are the booklet's printed ones; PDF page numbers are shown too. ${gm?'Paste a table\u2019s 10 entries once with <b>Fill in</b> and rolls will show the result here. Entries are saved where only you and your Editors can read them.':'Only the GM sees table entries.'}</p>
  ${!gm?'':(!G2.dsLoaded&&db?'<p class="hint">Loading your saved entries…</p>':'')}
  ${groups.map(g=>`<h4 class="gg">${g}</h4><ul class="dsl">${DS.filter(x=>x[3]===g).map(([k,ti,p])=>{const n=(G2.ds[k]||[]).filter(Boolean).length,o=G2.out&&G2.out.k===k?G2.out:null;
   return `<li><div class="dsr"><span class="dst"><b>${esc(ti)}</b><small>Deranged Scrawlings p.${p} (PDF page ${p+2})${n?` · ${n}/10 filled`:''}</small></span><button class="sm pri" data-ds="${k}">Roll d10</button>${gm?`<button class="sm" data-dsedit="${k}">${n?'Edit':'Fill in'}</button>`:''}</div>
   ${o?`<p class="ro on">${o.r}: ${o.txt?esc(o.txt):`<span class="mut">row ${o.r} — Deranged Scrawlings p.${p} (PDF page ${p+2})</span>`}</p>`:''}
   ${G2.edit===k?`<div class="dsedit"><textarea id="dsta" rows="10" placeholder="One entry per line, 1 to 10">${esc((G2.ds[k]||[]).join('\n'))}</textarea><div class="ctl"><button class="sm pri" data-dssave="${k}">Save</button><button class="sm" data-dscancel="1">Cancel</button><span class="tl">Lines starting with a number like “3.” are cleaned up.</span></div></div>`:''}</li>`}).join('')}</ul>`).join('')}`}
 if(t==='ref'){body=`<p class="hint">In my own words. Delve Edition pages where known.</p><div class="qref">${QREF.map(([h,l])=>`<div class="qc"><h4>${h}</h4><ul>${l.map(x=>`<li>${x}</li>`).join('')}</ul></div>`).join('')}</div>`}
 if(t==='fo'){body=`<p class="hint">Core fallout (p. 84–93), in my own words. <b>I</b> immediate · <b>O</b> ongoing. Landmarks and adversaries often have their own.</p>
  <div class="qref"><div class="qc"><h4>The rules</h4><ul><li>After marking stress, roll d12. If it's ≤ total stress: fallout.</li><li><b>1–6 Minor:</b> clear that resistance's stress. <b>7–12 Major:</b> clear all stress.</li><li>Remove a Minor at a haunt with a d6 resource; downgrade a Major with a d8.</li><li>Two Minors can merge into a Major. Two Majors become a Critical only if player and GM agree. Critical retires or kills the character.</li><li><b>Aetheric Scourge</b> (spell): mark d6 stress to cast; a nearby target takes d6.</li></ul></div></div>
  ${['Minor','Major','Critical'].map(sv=>`<h4 class="gg">${sv}</h4><div class="qref">${RS.filter(r=>(FX[sv][r]||[]).length).map(r=>`<div class="qc fxc" style="--c:var(--${r})"><h4>${r}</h4><ul>${FX[sv][r].map(f=>`<li><b>${esc(f.n)}</b>${f.t?` <span class="tl">${esc(f.t)}</span>`:''}${f.d?` — ${esc(f.d)}`:''}</li>`).join('')}</ul></div>`).join('')}</div>`).join('')}
`}
 if(t==='idx'){body=`<div class="qref">${Object.entries(IDX).map(([h,rows])=>`<div class="qc"><h4>${h}</h4><dl>${rows.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>`).join('')}</div>`}
 box.innerHTML=`<div class="gmthead"><h2>Tables &amp; reference</h2><div class="gtabs" role="group" aria-label="GM tools">${tabs}</div></div>${body}`;
 if(t==='ds'&&G2.edit)setTimeout(()=>$('#dsta')?.focus(),0)}
function gNote(m){if(gm)tTable(tb=>tNote(m),false)}

document.addEventListener('click',e=>{const b=e.target.closest('#gmt button');if(!b)return;
 if(b.dataset.gtab){G2.tab=b.dataset.gtab;G2.edit=null;renderGMTools();return}
 const g=b.dataset.groll;
 if(g==='res'){const v=rollD(10),d=rollD(10),val=RESV.find(([a,z])=>v>=a&&v<=z)[2],dom=RESD[d-1];$('#ro-res').innerHTML=`<b>${val}</b> ${esc(dom)} <span class="mut">(rolled ${v} · ${d})</span>`;gNote(`Resource: ${val} ${dom}`);return}
 if(g==='pulse'){const v=rollD(10),p=PULSE.find(([a,z])=>v>=a&&v<=z);$('#ro-pulse').innerHTML=`<b>${p[2]}</b> — ${esc(p[3])} <span class="mut">(${v})</span>`;gNote(`Pulse: ${p[2]}`);return}
 if(g&&g[0]==='d'){const n=+g.slice(1),v=rollD(n);$('#ro-d').innerHTML=`d${n}: <b>${v}</b>`;return}
 if(b.dataset.ds){const k=b.dataset.ds,def=DS.find(x=>x[0]===k),r=rollD(10),txt=(G2.ds[k]||[])[r-1]||'';G2.out={k,r,txt};renderGMTools();gNote(`${def[1]}: ${r}${txt?' — '+txt:''}`);return}
 if(b.dataset.dsedit){G2.edit=b.dataset.dsedit;renderGMTools();return}
 if(b.dataset.dscancel){G2.edit=null;renderGMTools();return}
 if(b.dataset.dssave){const k=b.dataset.dssave;const raw=$('#dsta').value.split('\n').map(x=>x.trim()).filter(Boolean),num=/^(\d{1,2})[.):-]?\s+(.*)$/;let lines=[];
  if(raw.some(x=>num.test(x))){raw.forEach(x=>{const m=num.exec(x);if(m&&+m[1]>=1&&+m[1]<=10)lines[+m[1]-1]=m[2];else{const i=lines.length-1;if(i>=0)lines[i]=(lines[i]||'')+' '+x}});lines=Array.from({length:10},(_,i)=>lines[i]||'')}else lines=raw.slice(0,10);
  while(lines.length<10)lines.push('');G2.ds[k]=lines;G2.edit=null;renderGMTools();
  if(db&&gm){const all={};for(const x in G2.ds)all[x]=G2.ds[x];db.doc('gmref/tables').set({t:all}).then(()=>conn('Saved',true)).catch(()=>conn('Table not saved',false))}return}});

start();
