/* ===== البريد الصادر والوارد (Incoming & outgoing mail register) =====
   Loaded after attach.js, dutywork.js and periodic.js. Firestore (access enforced in firestore.rules):
     mail/<id>            one permanent entry per letter: direction, serial number, the letter's own number and date, party,
                          subject, confidentiality, the units it is referred to, status, reply due date, the scanned image
                          (kept in `files` with scope {k:'mail',id}) and a log. Entries are never deleted: they are cancelled
                          with a reason and keep their number.
     mail_seq/<dir-year>  the last serial number given for that direction and year.
     mail_no/<dir-year-n> one document per number given, pointing at its entry. The three are written in one transaction
                          and the rules cross-check them, so a number is never given twice and never skipped.
     config/mail          the mail clerks (register and see every ordinary letter) and those allowed to register confidential ones.
   Who sees a letter: ordinary = the units it is referred to and the units above them, the general department, the mail
   clerks and the administrator; confidential = the people named in the entry, whoever registered it and the administrator.
   The old «الوارد والصادر» register of the unit workspaces reads from here (work() below), so there is one register only. */
"use strict";
(function(){
const EN=()=>{if(window.I18N&&I18N.lang)return I18N.lang==='en';try{return localStorage.getItem('cm_lang')==='en'}catch(e){return false}};
const tr=(ar,en)=>EN()&&en?en:ar;
const me=()=>(window.__me&&window.__me())||null;
const FS=()=>window.__fs&&window.__fs();
const isAdmin=()=>(me()||{}).role==='admin';
const canWrite=()=>{const m=me();return !!m&&m.role!=='viewer'};
const myMail=()=>String((me()||{}).email||'').toLowerCase();
const myUnit=()=>String((me()||{}).unit||'');
const say=m=>{try{toast(m)}catch(e){}};
const nowISO=()=>new Date().toISOString();
const DW=()=>window.__dw||null,DT=()=>window.__dt||null;
const LOGIN_DOMAIN='u.brega-sales.web.app';
const shown=e=>String(e||'').replace('@'+LOGIN_DOMAIN,'');
/* the register's calendar is Libya time (UTC+2, no daylight saving); the rules compute the year the same way */
const lyDate=()=>new Date(Date.now()+2*3600e3).toISOString().slice(0,10);
const lyYear=()=>+lyDate().slice(0,4);
const MAX_UNITS=12,MAX_PEOPLE=20;
const DIR={in:['وارد','Incoming'],out:['صادر','Outgoing']};
const STATUS={todo:['بانتظار الإجراء','Awaiting action','p-warn'],open:['بانتظار الرد','Awaiting reply','p-warn'],replied:['تم الرد','Replied','p-ok'],
 info:['للعلم والحفظ','For information, filed','p-neutral'],cancelled:['ملغى','Cancelled','p-crit']};
const CATS=[['letter','خطاب','Letter'],['circular','تعميم','Circular'],['minutes','محضر','Minutes'],['memo','مذكرة','Memo'],['request','طلب','Request'],['notice','إخطار','Notice']];
const catName=k=>{const c=CATS.find(x=>x[0]===k);return c?tr(c[1],c[2]):''};
const LOGTXT={reg:['قُيِّدت','Registered'],edit:['عُدِّلت','Edited'],refer:['أُحيلت','Referred'],'status:todo':['أُعيدت إلى «بانتظار الإجراء»','Back to awaiting action'],'status:open':['بانتظار الرد','Awaiting reply'],
 'status:replied':['سُجِّل الرد','Reply recorded'],'status:info':['حُفظت للعلم','Filed for information'],cancel:['أُلغي القيد','Entry cancelled'],hold:['وُضع حجز قانوني','Legal hold placed'],unhold:['رُفع الحجز القانوني','Legal hold lifted'],move:['نُقلت من السجل القديم','Moved from the old register']};
const sv=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC={zoom:sv('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/>'),text:sv('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>'),in:sv('<path d="M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><path d="M12 3v11m0 0-4-4m4 4 4-4"/>'),out:sv('<path d="M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><path d="M12 15V4m0 0L8 8m4-4 4 4"/>'),
 lock:sv('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),xls:sv('<path d="M5 4h14v16H5z"/><path d="m9 9 6 6m0-6-6 6"/>'),print:sv('<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z"/>'),
 people:sv('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.6 3-5.5 6-5.5s5.4 1.9 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.8c1.7.7 2.7 2.4 3 5.2"/>'),move:sv('<path d="M4 7h11a5 5 0 0 1 5 5M20 17H9a5 5 0 0 1-5-5"/><path d="m17 4 3 3-3 3M7 14l-3 3 3 3"/>')};
const M={src:{},list:new Map(),loaded:false,err:'',subs:[],clerkSub:null,cfg:{clerks:[],secret:[],all:[],deleg:[]},ui:{dir:'',st:'',unit:'',q:''},open:'',form:null};
S.mail=M;

/* ---------- people and units ---------- */
const isClerk=()=>isAdmin()||(canWrite()&&M.cfg.clerks.includes(myMail()));
/* Confidential mail is seen by the people named on it and by those listed under «المطّلعون على كل السري» (the general
   manager and the board member). An administrator account does not see it merely for being administrator, so the
   system can be run by IT staff without opening confidential letters to them. «خاص» letters are seen only by the
   people named on them, whoever else is listed. */
const ADMIN_SECRET=false;
const seesAll=()=>M.cfg.all.includes(myMail());
const admSec=()=>isAdmin()&&ADMIN_SECRET;
const isSecretClerk=()=>admSec()||(canWrite()&&(M.cfg.secret.includes(myMail())||seesAll()));
/* a trusted person named by the general manager or the board member carries the private letters between them:
   registers them and sees those registered by, or naming, that person */
const isDeleg=()=>M.cfg.deleg.includes(myMail());
const canPrivate=()=>canWrite()&&(seesAll()||isDeleg());
const CONF={normal:['عادي','Ordinary'],secret:['سري','Confidential'],private:['خاص','Private']};
const confName=d=>tr(...(CONF[d.conf]||CONF.secret));
const ownOut=dir=>dir==='out'&&canWrite()&&!!myUnit();
const mayRegister=dir=>isClerk()||isSecretClerk()||canPrivate()||ownOut(dir);
const uTitle=u=>{const o=ORG_BY.get(u);return o?o.title:u};
const pathOf=u=>u==='gm'||u==='board'?[u]:orgPath(u).map(o=>o.id).filter(x=>x!=='gm'&&x!=='board');
const visOf=units=>[...new Set(units.flatMap(u=>pathOf(u)).concat(['gm']))].slice(0,60);
const isLate=d=>(d.status==='open'||d.status==='todo')&&!!d.due&&d.due<TODAY_ISO;
const stPill=d=>{const x=STATUS[d.status]||STATUS.info;return `<span class="pill ${x[2]}">${esc(tr(x[0],x[1]))}</span>${isLate(d)?` <span class="pill p-crit">${esc(tr('متأخر','Late'))}</span>`:''}`};
const fdt=t=>{const s=String(t||'');if(!s)return '—';if(s.length<=10)return fd(s);const d=new Date(s);if(isNaN(d))return fd(s.slice(0,10));const z=n=>String(n).padStart(2,'0');return fd(d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()))+' '+z(d.getHours())+':'+z(d.getMinutes())};
const noOf=(dir,year,seq)=>DIR[dir][0]+'/'+year+'/'+String(seq).padStart(4,'0');
const registrar=d=>{const adm=isAdmin()&&(d.conf==='normal'||(d.conf==='secret'&&ADMIN_SECRET));return d.status!=='cancelled'?adm||(canWrite()&&(d.by===myMail()||(d.conf==='normal'&&M.cfg.clerks.includes(myMail())))):adm};
const handler=d=>d.status!=='cancelled'&&canWrite()&&((!!myUnit()&&(d.units||[]).includes(myUnit()))||(d.people||[]).includes(myMail()));
const parseMails=v=>[...new Set(String(v||'').split(/[\s,،;]+/).map(x=>x.trim().toLowerCase()).filter(Boolean).map(x=>!x.includes('@')&&/^[a-z0-9]{3,30}$/.test(x)?x+'@'+LOGIN_DOMAIN:x).filter(x=>x.includes('@')))];
function errMsg(e){const c=e&&e.code;
  if(c==='permission-denied')return tr('لا تملك صلاحية هذا الإجراء. إن كان القسم جديدًا فاطلب من مدير النظام نشر قواعد الأمان.','You do not have permission for this action. If the section is new, ask the administrator to publish the security rules.');
  if(c==='unavailable'||c==='failed-precondition'||(typeof navigator!=='undefined'&&navigator.onLine===false))return tr('القيد يحتاج اتصالًا بالإنترنت ليُمنح رقمه المتسلسل. أعد المحاولة عند عودة الاتصال.','Registering needs a connection so the serial number can be given. Try again when you are back online.');
  return (e&&e.message)||tr('تعذّر الحفظ','Could not save')}

/* ---------- retention: the entry says how many years it is kept; nothing is deleted automatically ---------- */
const keepUntil=d=>{if(!d.keep||!d.regDate)return '';const y=+String(d.regDate).slice(0,4)+(+d.keep||0);return y+String(d.regDate).slice(4)};
const expired=d=>{const k=keepUntil(d);return !!k&&k<TODAY_ISO&&!d.hold&&d.status!=='todo'&&d.status!=='open'};

/* ---------- reminders shown in the notification bell ----------
   A letter referred to my department (or naming me) that still waits for action, one whose reply date is within three
   days, and one whose reply date has passed. The person who registered it is reminded too. */
function alerts(){const out=[],m=me();if(!m)return out;const mail=myMail(),u=myUnit();
  const mine=d=>(!!u&&(d.units||[]).includes(u))||(d.people||[]).includes(mail)||d.by===mail;
  M.list.forEach(d=>{if((d.status!=='todo'&&d.status!=='open')||!mine(d))return;
    const body=(d.no||'')+' — '+(d.conf!=='normal'?tr('مراسلة سرية','Confidential letter'):(d.title||''))+(d.conf!=='normal'?'':' · '+(d.party||''));
    if(d.due){const n=Math.round((Date.parse(d.due+'T00:00:00Z')-Date.parse(TODAY_ISO+'T00:00:00Z'))/864e5);
      if(n<0){out.push({id:'ml-late-'+d.id+'-'+d.due,mid:d.id,at:d.due,prio:3,late:-n,title:tr('مراسلة تأخر الرد عليها','Letter past its reply date'),body});return}
      if(n<=3){out.push({id:'ml-soon-'+d.id+'-'+d.due,mid:d.id,at:d.due,prio:1,soon:n,title:n===0?tr('مراسلة يستحق الرد عليها اليوم','Letter reply due today'):tr('مراسلة يقترب موعد الرد عليها','Letter reply due soon'),body});return}}
    if(d.status==='todo'&&d.by!==mail&&d.regDate&&Date.parse(TODAY_ISO)-Date.parse(d.regDate)<=14*864e5)
      out.push({id:'ml-new-'+d.id,mid:d.id,at:d.regDate,prio:1,title:d.conf!=='normal'?tr('مراسلة سرية بانتظار إجرائك','Confidential letter awaiting your action'):tr('مراسلة محالة إلى إدارتك بانتظار الإجراء','Letter referred to your department awaiting action'),body})});
  return out}

/* ---------- the text inside the scanned letter ----------
   After an entry is registered, the text of its pages is read on this computer (the text layer of a PDF when it has one,
   otherwise Arabic and English character recognition) and kept beside the entry in mail_text/<id>, readable by exactly
   those who may see the entry. The register search can then look inside the scanned pages. Recognition is never perfect,
   so the text only helps to find a letter; the scanned image stays the record. */
const OCR_PAGES=8,OCR_MIN=300;
M.text=new Map();M.reading=new Set();
async function textOf(d,onStep){const io=window.ATT&&ATT.io;if(!io)return '';let out='',left=OCR_PAGES;const canv=[];
  const fit=src=>{const w=src.width,h=src.height;if(w<OCR_MIN||h<OCR_MIN)return null;const k=Math.min(1,2400/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(src,0,0,c.width,c.height);return c};
  for(const a of d.attachments||[]){if(left<=0)break;const name=String(a.name||'').toLowerCase(),type=String(a.type||'').toLowerCase();
    const pdf=type.includes('pdf')||name.endsWith('.pdf'),img=type.startsWith('image/')||/\.(jpe?g|png|webp|gif|bmp)$/.test(name);if(!pdf&&!img)continue;
    let blob;try{blob=await io.getBlob(a)}catch(e){continue}
    if(img){try{const c=fit(await createImageBitmap(blob));if(c){canv.push(c);left--}}catch(e){}continue}
    try{const lib=await io.pdfjs(),doc=await lib.getDocument({data:await blob.arrayBuffer()}).promise;
      for(let i=1;i<=doc.numPages&&left>0;i++,left--){const pg=await doc.getPage(i),tc=await pg.getTextContent(),t=tc.items.map(x=>x.str||'').join(' ').replace(/\s+/g,' ').trim();
        if(t.length>=20){out+=' '+t;continue}
        const vp=pg.getViewport({scale:2}),c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;const f=fit(c);if(f)canv.push(f)}}
    catch(e){console.warn('mail text',e)}}
  if(canv.length){if(!window.OCRImport||!OCRImport._||!OCRImport._.worker)throw new Error('ocr');
    for(let i=0;i<canv.length;i++){if(onStep)onStep(i+1,canv.length);const w=await OCRImport._.worker('page'),r=await w.recognize(canv[i]);out+=' '+String((r&&r.data&&r.data.text)||'')}}
  return out.replace(/\s+/g,' ').trim().slice(0,60000)}
async function readText(id,quiet){const d=M.list.get(id),fs=FS();if(!d||!fs||M.reading.has(id)||!(d.attachments||[]).length)return false;
  M.reading.add(id);const paintState=t=>{const el=document.querySelector('.drawer[data-ml-doc="'+id+'"] [data-ml-ocr-msg]');if(el)el.textContent=t};
  try{paintState(tr('جارٍ قراءة نص الصورة…','Reading the text of the scan…'));
    const t=await textOf(d,(i,n)=>paintState(tr(`جارٍ قراءة الصفحة ${i} من ${n}…`,`Reading page ${i} of ${n}…`))),now=nowISO();
    await fs.collection('mail_text').doc(id).set({t,by:myMail(),ts:now});M.text.set(id,{t,n:norm(t)});
    if((d.ocr||0)!==(t?1:2))await fs.collection('mail').doc(id).update({ocr:t?1:2,updatedAt:now,updatedBy:myMail()});
    if(!quiet)say(t?tr('قُرئ نص المراسلة وأصبح البحث يشمله','The letter text was read and is now searchable'):tr('لم يُعثر على نص مقروء في الصورة','No readable text was found in the scan'));return true}
  catch(e){console.warn('mail ocr',e);if(!quiet)say(e&&e.code==='permission-denied'?errMsg(e):tr('تعذّرت قراءة النص. حاول مرة أخرى عند توفر الاتصال.','Could not read the text. Try again when you are connected.'));return false}
  finally{M.reading.delete(id);refresh()}}
async function loadText(id){if(M.text.has(id))return M.text.get(id);const fs=FS();
  try{const x=await fs.collection('mail_text').doc(id).get(),t=x.exists?String(x.data().t||''):'';M.text.set(id,{t,n:norm(t)})}catch(e){M.text.set(id,{t:'',n:''})}return M.text.get(id)}
async function loadTexts(){const ids=[...M.list.values()].filter(d=>d.ocr===1&&!M.text.has(d.id)).map(d=>d.id);if(!ids.length)return;M.textBusy=true;
  for(let i=0;i<ids.length;i+=10)await Promise.all(ids.slice(i,i+10).map(loadText));M.textBusy=false}
const inText=(d,q)=>{const x=M.text.get(d.id);return !!(x&&x.n&&x.n.includes(q))};
const snippet=(d,q)=>{const x=M.text.get(d.id);if(!x||!x.n)return '';const i=x.n.indexOf(q);if(i<0)return '';return (i>40?'…':'')+x.n.slice(Math.max(0,i-40),i+q.length+60)+'…'};

/* ---------- data ---------- */
function rebuild(){const m=new Map();Object.values(M.src).forEach(s=>s.forEach((d,id)=>m.set(id,d)));M.list=m;_duty.clear()}
function apply(qs,key){const s=new Map();qs.forEach(d=>s.set(d.id,Object.assign({id:d.id},d.data())));M.src[key]=s;rebuild();M.loaded=true;M.err='';refresh()}
function clerkWatch(){const fs=FS();if(!fs||isAdmin())return;const want=canWrite()&&M.cfg.clerks.includes(myMail());
  if(want&&!M.clerkSub)M.clerkSub=fs.collection('mail').where('conf','==','normal').onSnapshot(qs=>apply(qs,'clerk'),()=>{});
  if(!want&&M.clerkSub){M.clerkSub();M.clerkSub=null;delete M.src.clerk;rebuild();refresh()}}
function allWatch(){const fs=FS();if(!fs||admSec())return;const want=seesAll();
  if(want&&!M.allSub)M.allSub=fs.collection('mail').where('conf','==','secret').onSnapshot(qs=>apply(qs,'sec'),()=>{});
  if(!want&&M.allSub){M.allSub();M.allSub=null;delete M.src.sec;rebuild();refresh()}}
async function start(){
  await window.appRuntime.use('db');const m=me(),fs=FS();if(!m||!fs)return;
  M.subs.forEach(u=>u());M.subs=[];M.src={};if(M.clerkSub){M.clerkSub();M.clerkSub=null}if(M.allSub){M.allSub();M.allSub=null}
  const col=fs.collection('mail'),onErr=e=>{console.warn('mail',e);M.loaded=true;M.err=(e&&(e.code||e.message))||'error';refresh()};
  if(admSec())M.subs.push(col.onSnapshot(qs=>apply(qs,'all'),onErr));
  else{if(isAdmin())M.subs.push(col.where('conf','==','normal').onSnapshot(qs=>apply(qs,'all'),onErr));
    M.subs.push(col.where('by','==',m.email).onSnapshot(qs=>apply(qs,'own'),onErr));
    M.subs.push(col.where('people','array-contains',m.email).onSnapshot(qs=>apply(qs,'named'),onErr));
    if(m.unit&&!isAdmin())M.subs.push(col.where('vis','array-contains',m.unit).onSnapshot(qs=>apply(qs,'unit'),onErr))}
  M.subs.push(fs.collection('config').doc('mail').onSnapshot(d=>{const x=(d.exists&&d.data())||{};M.cfgOk=true;M.cfg={clerks:(x.clerks||[]).map(String),secret:(x.secret||[]).map(String),all:(x.all||[]).map(String),deleg:(x.deleg||[]).map(String)};clerkWatch();allWatch();refresh()},()=>{}));
  try{if(localStorage.getItem('cm_view')==='mail'&&S.view!=='mail')go('mail')}catch(e){}
}
const refresh=debounce(()=>{renderNav();if(window.__ntRefresh)try{window.__ntRefresh()}catch(e){}
  if(M.ui.deep)loadTexts().then(()=>{});
  const dw=DW();if(dw&&dw.mailChanged)try{dw.mailChanged()}catch(e){}
  const ae=document.activeElement,typing=ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&(ae.closest('.drawer')||ae.id==='ml-q');
  if(S.view==='mail'&&!dlg.open&&!typing)render();
  if(M.open&&document.querySelector('.drawer[data-ml-doc]')&&!dlg.open){if(M.list.has(M.open))openDoc(M.open,true);else closeDrawer()}
},120);

/* ---------- the unit workspaces read their «الوارد والصادر» register from here ---------- */
const _duty=new Map();
function ioDuty(u){if(_duty.has(u))return _duty.get(u);let n=0;try{const dw=DW(),dt=DT();if(dw&&dt){const ds=dt.dutiesOf(u);for(let i=0;i<ds.length;i++)if(dw.toolsOf(u,i+1).includes('io')){n=i+1;break}}}catch(e){}_duty.set(u,n);return n}
/* one work item per unit a letter is referred to. Confidential and cancelled letters never appear in unit registers or reports. */
function work(){const out=[];M.list.forEach(d=>{if(d.conf!=='normal'||d.status==='cancelled')return;
    (d.units||[]).forEach(u=>out.push({id:'mail:'+d.id+'|'+u,_mid:d.id,unit:u,duty:ioDuty(u),tool:'io',title:(d.no||'')+' · '+(d.title||''),dir:d.dir,party:d.party||'',oversight:!!d.oversight,ref:d.ref||'',
      date:d.regDate||String(d.ts||'').slice(0,10),ts:d.ts||'',due:d.due||'',repliedAt:d.repliedAt||'',status:d.status==='todo'?'open':d.status,note:d.note||'',by:d.by||'',byName:d.byName||'',log:d.log||[]}))});return out}
/* entries of the old register that were moved here (hidden there so nothing is counted twice) */
function moved(){const s=new Set();M.list.forEach(d=>{if(d.from)s.add(d.from)});return s}
function pendingOld(){const dw=DW();if(!dw||!dw.W)return [];const mv=moved();return [...dw.W.list.values()].filter(e=>e.tool==='io'&&!mv.has(e.id))}

/* ---------- navigation ---------- */
const sIdx=VIEWS.findIndex(v=>v.id==='settings');
VIEWS.splice(sIdx<0?VIEWS.length:sIdx,0,{id:'mail',label:'البريد الصادر والوارد',icon:'mail',group:'مشترك',count:()=>[...M.list.values()].filter(d=>(d.status==='todo'||d.status==='open')&&(handler(d)||d.by===myMail())).length||''});
if(typeof I==='object'&&!I.mail)I.mail='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
const __render=render;
render=function(){
  if(S.view!=='mail')return __render();
  recompute();document.getElementById('view').innerHTML=dbBanner()+viewMail();
};

/* ---------- page ---------- */
function filtered(){const u=M.ui,q=norm(u.q);let rows=[...M.list.values()];
  if(u.dir)rows=rows.filter(d=>d.dir===u.dir);
  if(u.st==='late')rows=rows.filter(isLate);else if(u.st==='expired')rows=rows.filter(expired);else if(u.st)rows=rows.filter(d=>d.status===u.st);
  if(u.unit)rows=rows.filter(d=>(d.units||[]).includes(u.unit));
  if(q)rows=rows.filter(d=>norm([d.no,d.ref,d.party,d.title,d.note,d.contractNo,catName(d.cat),(d.units||[]).map(uTitle).join(' ')].join(' ')).includes(q)||(u.deep&&inText(d,q)));
  rows.sort((a,b)=>(b.year-a.year)||String(b.regDate||'').localeCompare(String(a.regDate||''))||(b.seq-a.seq));return rows}
function rowHTML(d){const sec=d.conf!=='normal';
  return `<tr data-ml-open="${esc(d.id)}" tabindex="0"${d.status==='cancelled'?' class="ml-x"':''}><td><span class="ml-dir ml-${esc(d.dir)}">${IC[d.dir]||''}</span><b class="num" dir="rtl">${esc(d.no||'')}</b>${sec?` <span class="pill p-crit ml-sec">${IC.lock}${esc(confName(d))}</span>`:''}</td>
   <td class="num">${esc(fd(d.regDate))}</td><td dir="auto">${esc(d.party||'')}${d.oversight?` <span class="pill p-info">${esc(tr('رقابية','Oversight'))}</span>`:''}</td>
   <td><b dir="auto">${esc(d.title||'')}</b>${d.ref?`<small class="ml-sub"><span dir="auto">${esc(d.ref)}</span>${d.date?' · '+esc(fd(d.date)):''}</small>`:''}${M.ui.deep&&M.ui.q&&inText(d,norm(M.ui.q))?`<small class="ml-sub ml-hit">${IC.text}${esc(tr('في نص الصورة: ','In the scanned text: '))}<span dir="auto">${esc(snippet(d,norm(M.ui.q)))}</span></small>`:''}</td>
   <td>${(d.units||[]).map(u=>`<span class="ml-chip">${esc(uTitle(u))}</span>`).join('')||(sec?`<span class="muted">${(d.people||[]).length} ${esc(tr('شخص','people'))}</span>`:'—')}</td>
   <td class="num${isLate(d)?' ml-crit':''}">${d.due?esc(fd(d.due)):'—'}</td><td>${stPill(d)}</td><td class="num">${(d.attachments||[]).length||'—'}</td></tr>`}
function viewMail(){const all=[...M.list.values()],live=all.filter(d=>d.status!=='cancelled'),u=M.ui,rows=filtered(),y=lyYear();
  const k=(v,l,c,f)=>`<button type="button" class="ml-k ${c||''}" data-ml-kpi="${esc(f)}"><b class="num">${v}</b><span>${esc(l)}</span></button>`;
  const units=[...new Set(all.flatMap(d=>d.units||[]))].sort((a,b)=>uTitle(a).localeCompare(uTitle(b),'ar'));
  const old=isAdmin()?pendingOld().length:0,nExp=all.filter(expired).length;
  const empty=!M.loaded?`<div class="tablewrap"><div class="empty">${esc(tr('جارٍ تحميل البريد…','Loading the mail register…'))}</div></div>`
    :!all.length?`<div class="panel ml-empty"><b>${esc(tr('لا قيود في السجل بعد','No entries in the register yet'))}</b><p>${esc(mayRegister('in')||mayRegister('out')?tr('ابدأ بـ«قيد وارد» أو «قيد صادر»: امسح الورقة بزر السكان أو ارفع ملفها، فيُمنح القيد رقمه المتسلسل عند الحفظ.','Start with “Register incoming” or “Register outgoing”: scan the paper or upload its file, and the entry gets its serial number on saving.'):tr('ستظهر هنا المراسلات المحالة إلى إدارتك.','Letters referred to your department will appear here.'))}</p></div>`
    :`<div class="panel ml-empty"><b>${esc(tr('لا نتائج','No results'))}</b><p>${esc(tr('غيّر التصفية أو عبارة البحث.','Change the filters or the search text.'))}</p></div>`;
  return `<div class="page-head"><div><h2>${esc(tr('البريد الصادر والوارد','Incoming & outgoing mail'))}</h2><p>${esc(tr('سجل واحد دائم لكل مراسلة رسمية: رقم قيد متسلسل لا يتكرر، صورة الورقة، الإحالة إلى الإدارات، وموعد الرد. القيد لا يُحذف، ويُلغى بقرار مسبَّب يبقى ظاهرًا.','One permanent register for every official letter: a serial number that never repeats, the scanned paper, referral to departments, and the reply due date. An entry is never deleted; it is cancelled with a stated reason that stays visible.'))}</p></div>
   <div class="toolbar ml-tools">${mayRegister('in')?`<button type="button" class="btn primary" data-ml="new" data-dir="in">${IC.in}${esc(tr('قيد وارد','Register incoming'))}</button>`:''}${mayRegister('out')?`<button type="button" class="btn${mayRegister('in')?'':' primary'}" data-ml="new" data-dir="out">${IC.out}${esc(tr('قيد صادر','Register outgoing'))}</button>`:''}
    <button type="button" class="btn" data-ml="xlsx">${IC.xls}${esc(tr('تصدير Excel','Export Excel'))}</button><button type="button" class="btn" data-ml="print">${IC.print}${esc(tr('طباعة السجل','Print the register'))}</button>
    ${isAdmin()?`<button type="button" class="btn" data-ml="cfg">${IC.people}${esc(tr('موظفو البريد','Mail clerks'))}</button>`:''}${old?`<button type="button" class="btn" data-ml="move">${IC.move}${esc(tr('نقل قيود السجل القديم','Move the old register entries'))} (${old})</button>`:''}</div></div>
  ${M.err?`<div class="banner">${esc(tr('تعذّر تحميل سجل البريد. إن استمر ذلك فاطلب من مدير النظام نشر قواعد الأمان الجديدة.','Could not load the mail register. If this continues, ask the administrator to publish the new security rules.'))}</div>`:''}
  ${nExp&&(isAdmin()||isClerk()||isSecretClerk())?`<div class="banner ml-exp">${esc(tr(`انتهت مدة حفظ ${nExp} قيدًا. المنظومة لا تحذف شيئًا تلقائيًا؛ راجعها وقرّر تمديد مدة الحفظ أو الإتلاف الورقي وفق لائحة المحفوظات.`,`The retention period of ${nExp} entries has ended. Nothing is deleted automatically; review them and decide to extend the period or dispose of the paper under the records policy.`))} <button type="button" class="btn sm" data-ml-kpi="st:expired">${esc(tr('عرضها','Show them'))}</button></div>`:''}
  ${isAdmin()&&M.cfgOk&&!M.cfg.all.length?`<div class="banner warn ml-cfwarn" role="status"><span>${esc(tr('قائمة «المطّلعون على كل السري» فارغة: المراسلة السرية لا يراها الآن إلا من سُمِّي عليها ومن قيّدها.','The “See all confidential mail” list is empty: a confidential letter is now seen only by those named on it and whoever registered it.'))}</span> <button type="button" class="btn sm" data-ml="cfg">${esc(tr('تسمية المطّلعين','Name them'))}</button></div>`:''}<div class="ml-kpis">${k(live.filter(d=>d.dir==='in'&&d.year===y).length,tr('وارد هذه السنة','Incoming this year'),'','dir:in')}${k(live.filter(d=>d.dir==='out'&&d.year===y).length,tr('صادر هذه السنة','Outgoing this year'),'','dir:out')}
   ${k(live.filter(d=>d.status==='todo').length,tr('بانتظار الإجراء','Awaiting action'),'','st:todo')}${k(live.filter(d=>d.status==='open').length,tr('بانتظار الرد','Awaiting reply'),'','st:open')}${k(live.filter(isLate).length,tr('متأخر عن موعده','Past its due date'),live.some(isLate)?'crit':'','st:late')}</div>
  <div class="ml-bar"><div class="seg" role="tablist">${[['',tr('الكل','All')],['in',tr('الوارد','Incoming')],['out',tr('الصادر','Outgoing')]].map(x=>`<button type="button" role="tab" data-ml-dir="${x[0]}" aria-selected="${u.dir===x[0]}">${esc(x[1])}</button>`).join('')}</div>
   <select id="ml-st" aria-label="${esc(tr('الحالة','Status'))}"><option value="">${esc(tr('كل الحالات','All statuses'))}</option>${Object.keys(STATUS).map(s=>`<option value="${s}" ${u.st===s?'selected':''}>${esc(tr(STATUS[s][0],STATUS[s][1]))}</option>`).join('')}<option value="late" ${u.st==='late'?'selected':''}>${esc(tr('متأخر عن موعده','Past its due date'))}</option><option value="expired" ${u.st==='expired'?'selected':''}>${esc(tr('انتهت مدة حفظها','Retention period ended'))}</option></select>
   <select id="ml-unit" aria-label="${esc(tr('الإدارة المحال إليها','Referred to'))}"><option value="">${esc(tr('كل الإدارات','All departments'))}</option>${units.map(x=>`<option value="${esc(x)}" ${u.unit===x?'selected':''}>${esc(uTitle(x))}</option>`).join('')}</select>
   <div class="grow">${I.search}<input type="search" id="ml-q" value="${esc(u.q)}" placeholder="${esc(tr('بحث برقم القيد أو المراسلة أو الجهة أو الموضوع…','Search by entry number, letter number, party or subject…'))}" aria-label="${esc(tr('بحث في البريد','Search the mail register'))}"></div>
   <button type="button" class="btn sm ml-deep" data-ml="deep" aria-pressed="${!!u.deep}" title="${esc(tr('يبحث أيضًا في النص المقروء آليًا من صور المراسلات','Also searches the text read from the scanned letters'))}">${IC.text}${esc(tr('داخل نص الصور','Inside scanned text'))}</button><span class="ml-count num">${rows.length} / ${all.length}</span></div>
  ${rows.length?`<div class="tablewrap ml-tw"><table><thead><tr>${[tr('رقم القيد','Entry no.'),tr('تاريخ القيد','Registered'),tr('الجهة','Party'),tr('الموضوع ورقم المراسلة','Subject and letter no.'),tr('الإحالة','Referred to'),tr('موعد الرد','Reply due'),tr('الحالة','Status'),tr('الصور','Files')].map(h=>`<th class="nosort">${esc(h)}</th>`).join('')}</tr></thead><tbody>${pg('mail',rows).map(rowHTML).join('')}</tbody></table></div>${pgMore('mail',rows)}`:empty}`}

/* ---------- entry drawer ---------- */
function openDoc(id,keep){const d=M.list.get(id);if(!d)return;M.open=id;const reg=registrar(d),han=handler(d);
  const replies=[...M.list.values()].filter(x=>x.replyTo===d.no),parent=d.replyTo?[...M.list.values()].find(x=>x.no===d.replyTo):null;
  const link=x=>`<button type="button" class="ml-link" data-ml-open="${esc(x.id)}"><b class="num">${esc(x.no)}</b> <span dir="auto">${esc(x.title||'')}</span></button>`;
  const live=d.status!=='cancelled';
  const acts=[live&&(reg||han)&&d.status!=='replied'?`<button type="button" class="btn primary" data-ml="reply" data-id="${esc(id)}">${IC[d.dir==='in'?'out':'in']}${esc(d.dir==='in'?tr('قيد الرد الصادر','Register the outgoing reply'):tr('قيد الرد الوارد','Register the incoming reply'))}</button>`:'',
    live&&(reg||han)?`<button type="button" class="btn" data-ml="status" data-id="${esc(id)}">${esc(tr('تغيير الحالة','Change the status'))}</button>`:'',
    live&&reg?`<button type="button" class="btn" data-ml="edit" data-id="${esc(id)}">${I.edit||''}${esc(tr('تعديل وإحالة','Edit and refer'))}</button>`:'',
    isAdmin()&&live?`<button type="button" class="btn" data-ml="hold" data-id="${esc(id)}">${IC.lock}${esc(d.hold?tr('رفع الحجز القانوني','Lift the legal hold'):tr('حجز قانوني','Legal hold'))}</button>`:'',
    live&&reg&&!d.hold?`<button type="button" class="btn danger" data-ml="cancel" data-id="${esc(id)}">${esc(tr('إلغاء القيد','Cancel the entry'))}</button>`:''].filter(Boolean).join('');
  const log=(d.log||[]).slice().reverse().map(l=>`<div class="ml-log"><b>${esc(tr(...(LOGTXT[l.act]||[l.act,l.act])))}${l.note?' — <span dir="auto">'+esc(l.note)+'</span>':''}</b><small>${esc(l.name||shown(l.by))} · <span class="num">${esc(fdt(l.ts))}</span></small></div>`).join('');
  const dd=(t,v,full)=>`<div${full?' class="full"':''}><dt>${esc(t)}</dt><dd>${v}</dd></div>`;
  const head=`<div><h3 dir="auto">${esc(d.title||'')}</h3><div class="sub">${stPill(d)}<span class="pill p-neutral">${esc(tr(...DIR[d.dir]))}</span>${d.conf!=='normal'?`<span class="pill p-crit">${esc(confName(d))}</span>`:''}${d.hold?`<span class="pill p-info">${esc(tr('حجز قانوني','Legal hold'))}</span>`:''}<b class="num">${esc(d.no||'')}</b></div></div><button class="iconbtn" data-act="close-drawer" style="margin-inline-start:auto" aria-label="${esc(tr('إغلاق','Close'))}">${I.close}</button>`;
  const hasPv=(d.attachments||[]).length>0;
  const info=`${acts?`<div class="toolbar">${acts}</div>`:''}
   ${d.status==='cancelled'?`<div class="banner">${esc(tr('قيد ملغى','Cancelled entry'))}: <span dir="auto">${esc(d.cancelNote||'')}</span></div>`:''}
   <dl class="dl">${dd(tr('رقم القيد','Entry no.'),`<b class="num">${esc(d.no||'')}</b>`)}${dd(tr('تاريخ القيد','Registered'),`<span class="num">${esc(fdt(d.ts||d.regDate))}</span>`)}
    ${dd(d.dir==='in'?tr('الجهة المُرسِلة','From'):tr('الجهة المُرسَل إليها','To'),`<span dir="auto">${esc(d.party||'')}</span>${d.oversight?` <span class="pill p-info">${esc(tr('جهة رقابية','Oversight body'))}</span>`:''}`)}${dd(tr('رقم المراسلة وتاريخها','Letter no. and date'),`<span dir="auto">${esc(d.ref||'—')}</span> · <span class="num">${esc(fd(d.date))}</span>`)}
    ${dd(tr('التصنيف','Type'),esc(catName(d.cat)||'—'))}${dd(tr('موعد الرد','Reply due'),`<span class="num${isLate(d)?' ml-crit':''}">${d.due?esc(fd(d.due)):'—'}</span>${d.repliedAt?` · ${esc(tr('رُدّ في','replied on'))} <span class="num">${esc(fd(d.repliedAt))}</span>`:''}`)}
    ${dd(tr('قيّدها','Registered by'),`<span dir="auto">${esc(d.byName||shown(d.by))}</span>`)}${dd(tr('مدة الحفظ','Retention'),d.keep?`<span class="num">${esc(d.keep)}</span> ${esc(tr('سنة','years'))} · ${esc(tr('حتى','until'))} <span class="num">${esc(fd(keepUntil(d)))}</span>${expired(d)?` <span class="pill p-warn">${esc(tr('انتهت مدة الحفظ','Retention ended'))}</span>`:''}`:'—')}
    ${d.contractNo?dd(tr('رقم العقد','Contract no.'),`<span dir="auto">${esc(d.contractNo)}</span>`):''}
    ${dd(d.conf!=='normal'?tr('المسموح لهم بالاطلاع','People allowed to see it'):tr('محالة إلى','Referred to'),d.conf!=='normal'?(d.people||[]).map(p=>`<span class="ml-chip" dir="ltr">${esc(shown(p))}</span>`).join('')||'—':(d.units||[]).map(u=>`<span class="ml-chip">${esc(uTitle(u))}</span>`).join('')||'—',true)}
    ${d.note?dd(tr('ملاحظة الإحالة','Referral note'),`<span dir="auto" class="ml-pre">${esc(d.note)}</span>`,true):''}
    ${parent||d.replyTo?dd(tr('ردًّا على','In reply to'),parent?link(parent):`<span class="num">${esc(d.replyTo)}</span>`,true):''}${replies.length?dd(tr('الردود المقيَّدة','Registered replies'),replies.map(link).join(''),true):''}</dl>
   <div class="panel"><h3 class="section-title">${esc(tr('صورة المراسلة','Scanned letter'))}</h3>${window.ATT&&ATT.view?ATT.view(d.attachments||[],{empty:true}):''}</div>
   ${(d.attachments||[]).length?`<div class="panel"><h3 class="section-title">${esc(tr('نص المراسلة المقروء آليًا','Text read from the scan'))}</h3>
     <p class="muted ml-note">${esc(d.ocr===1?tr('قُرئ نص هذه المراسلة ويشمله البحث «داخل نص الصور». القراءة الآلية قد تخطئ، والمرجع هو الصورة.','The text of this letter was read and is covered by the “Inside scanned text” search. Automatic reading can be wrong; the scan is the reference.'):d.ocr===2?tr('لم يُعثر على نص مقروء في الصورة.','No readable text was found in the scan.'):tr('لم يُقرأ نص هذه المراسلة بعد.','The text of this letter has not been read yet.'))}</p>
     <div class="toolbar">${d.ocr===1?`<button type="button" class="btn sm" data-ml="text" data-id="${esc(id)}">${IC.text}${esc(tr('عرض النص','Show the text'))}</button>`:''}${reg&&live?`<button type="button" class="btn sm" data-ml="ocr" data-id="${esc(id)}" ${M.reading.has(id)?'disabled':''}>${esc(d.ocr?tr('إعادة قراءة النص','Read the text again'):tr('قراءة نص الصورة','Read the text of the scan'))}</button>`:''}<span class="muted" data-ml-ocr-msg>${M.reading.has(id)?esc(tr('جارٍ قراءة نص الصورة…','Reading the text of the scan…')):''}</span></div><div data-ml-text></div></div>`:''}
   <div class="panel"><h3 class="section-title">${esc(tr('سجل القيد','Entry log'))}</h3>${log||'—'}</div>`;
  /* the scanned letter is shown beside the entry, so it can be read before it is printed */
  const body=hasPv?`<div class="ml-split"><section class="ml-prev" data-ml-prev aria-label="${esc(tr('معاينة صورة المراسلة','Preview of the scanned letter'))}"></section><div class="ml-info">${info}</div></div>`:info;
  const oldB=document.querySelector('.drawer[data-ml-doc] .drawer-body'),top=keep&&oldB?oldB.scrollTop:0;
  drawer(head,body);const dr=document.querySelector('#drawer-root .drawer');if(dr){dr.dataset.mlDoc=id;dr.classList.toggle('ml-wide',hasPv);if(top)dr.querySelector('.drawer-body').scrollTop=top}
  if(hasPv)preview(id,keep)}

/* ---------- preview of the scanned letter beside the entry ----------
   Pages are drawn once per file and kept (as images) while the section is open, so moving between entries and the
   live refresh of the drawer do not read the file again. PDF pages are drawn with the vendored PDF reader. */
const PV={id:'',ai:0,cache:new Map(),zoom:false},PV_PAGES=30;
const pvKind=a=>{const n=String(a.name||'').toLowerCase(),t=String(a.type||'').toLowerCase();return t.includes('pdf')||n.endsWith('.pdf')?'pdf':(t.startsWith('image/')||/\.(jpe?g|png|webp|gif|bmp)$/.test(n))?'img':'file'};
async function pvPages(a){if(PV.cache.has(a.id))return PV.cache.get(a.id);const io=window.ATT&&ATT.io;if(!io)throw new Error('att');
  const k=pvKind(a);let out={pages:[],more:0};
  if(k!=='file'){const blob=await io.getBlob(a);
    if(k==='img')out.pages.push(URL.createObjectURL(blob));
    else{const lib=await io.pdfjs(),doc=await lib.getDocument({data:await blob.arrayBuffer()}).promise,n=Math.min(doc.numPages,PV_PAGES);out.more=doc.numPages-n;
      for(let i=1;i<=n;i++){const pg=await doc.getPage(i),v0=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(2.2,1500/v0.width)}),c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);
        await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;out.pages.push(URL.createObjectURL(await new Promise(r=>c.toBlob(r,'image/jpeg',.88))))}}}
  if(PV.cache.size>=8){const old=PV.cache.keys().next().value;PV.cache.get(old).pages.forEach(u=>URL.revokeObjectURL(u));PV.cache.delete(old)}
  PV.cache.set(a.id,out);return out}
async function preview(id,keep){const d=M.list.get(id),box=document.querySelector('.drawer[data-ml-doc="'+id+'"] [data-ml-prev]');if(!d||!box)return;
  const L=d.attachments||[];if(PV.id!==id||!keep){if(PV.id!==id)PV.ai=0;PV.id=id}if(PV.ai>=L.length)PV.ai=0;const a=L[PV.ai],k=pvKind(a);
  const bar=`<div class="ml-pvbar">${L.length>1?`<div class="seg" role="tablist">${L.map((x,i)=>`<button type="button" role="tab" data-ml-pv="${i}" aria-selected="${i===PV.ai}" title="${esc(x.name||'')}">${i+1}</button>`).join('')}</div>`:''}
    <b dir="auto" class="ml-pvname">${esc(a.name||'')}</b><span class="ml-pvcount muted num"></span>
    <button type="button" class="btn sm" data-ml-pvz aria-pressed="${PV.zoom}" title="${esc(tr('تكبير الصفحة إلى حجمها الكامل','Enlarge the page to full size'))}">${IC.zoom}${esc(tr('تكبير','Enlarge'))}</button>
    <button type="button" class="btn sm" data-ml-pvp ${k==='file'?'disabled':''}>${IC.print}${esc(tr('طباعة الصورة','Print the scan'))}</button></div>`;
  box.innerHTML=bar+`<div class="ml-pvbody${PV.zoom?' zoom':''}"><p class="muted ml-pvmsg">${esc(k==='file'?tr('لا معاينة لهذا النوع من الملفات. نزِّله من قائمة «صورة المراسلة».','No preview for this file type. Download it from the “Scanned letter” list.'):tr('جارٍ تحميل صورة المراسلة…','Loading the scanned letter…'))}</p></div>`;
  if(k==='file')return;
  try{const r=await pvPages(a),bd=document.querySelector('.drawer[data-ml-doc="'+id+'"] .ml-pvbody');if(!bd||PV.id!==id||L[PV.ai]!==a)return;
    bd.innerHTML=r.pages.map((u,i)=>`<img src="${u}" alt="${esc(tr('صفحة','Page'))} ${i+1}" loading="lazy">`).join('')+(r.more?`<p class="muted ml-pvmsg">${esc(tr(`تُعرض أول ${PV_PAGES} صفحة. بقي ${r.more} صفحة؛ افتح الملف من قائمة «صورة المراسلة» لرؤيتها.`,`The first ${PV_PAGES} pages are shown. ${r.more} more; open the file from the “Scanned letter” list to see them.`))}</p>`:'');
    const cnt=box.querySelector('.ml-pvcount');if(cnt)cnt.textContent=r.pages.length>1?tr(`${r.pages.length+r.more} صفحات`,`${r.pages.length+r.more} pages`):''}
  catch(e){console.warn('mail preview',e);const bd=box.querySelector('.ml-pvmsg');if(bd)bd.textContent=tr('تعذّر عرض الصورة. جرّب فتحها من قائمة «صورة المراسلة».','Could not show the scan. Try opening it from the “Scanned letter” list.')}}
/* prints the pages that are on screen, one sheet per page, in a plain window with nothing else on it */
async function pvPrint(){const d=M.list.get(PV.id);if(!d)return;const a=(d.attachments||[])[PV.ai];if(!a)return;let r;try{r=await pvPages(a)}catch(e){return say(tr('تعذّرت الطباعة','Could not print'))}
  const w=window.open('','_blank');if(!w)return say(tr('اسمح بالنوافذ المنبثقة لهذه الصفحة ثم أعد المحاولة','Allow pop-ups for this page and try again'));
  const doc=w.document;doc.title=(d.no||'')+' - '+(a.name||'');const st=doc.createElement('style');st.textContent='@page{margin:8mm}html,body{margin:0;background:#fff}img{display:block;width:100%;max-height:100vh;object-fit:contain;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}';doc.head.appendChild(st);
  await Promise.all(r.pages.map(u=>new Promise(res=>{const im=doc.createElement('img');im.onload=im.onerror=res;im.src=u;doc.body.appendChild(im)})));
  w.focus();w.print()}

/* ---------- registration form ---------- */
function unitBoxes(sel,lock){const S2=new Set(sel);return `<div class="ml-units" id="ml-units">${ORG.filter(o=>o.id!=='board').map(o=>{const lvl=Math.max(0,orgPath(o.id).length-1);
    return `<label style="padding-inline-start:${lvl*14}px"><input type="checkbox" value="${esc(o.id)}" ${S2.has(o.id)?'checked':''} ${lock?'disabled':''}> ${esc(o.title)}</label>`}).join('')}</div>`}
function form(dir,d,pre){const isNew=!d,m=me()||{};pre=pre||{};
  const clerk=isClerk(),sec=isSecretClerk(),own=!clerk;                    // without the clerk role: only the outgoing of one's own unit, or confidential mail if allowed
  const okNormal=clerk||ownOut(dir)||(!isNew&&d.conf==='normal');
  const e=d||{dir,date:TODAY_ISO,conf:okNormal?'normal':(sec?'secret':'private'),units:own?(myUnit()?[myUnit()]:[]):(pre.units||[]),people:[],status:dir==='in'?'todo':'info',replyTo:pre.replyTo||'',title:pre.title||'',party:pre.party||'',contractNo:pre.contractNo||''};
  const id=isNew?FS().collection('mail').doc().id:d.id;
  M.form={id,isNew,dir:e.dir,old:d||null,own};
  const sel=(fid,label,opts,v,extra)=>`<div class="field"><label for="${fid}">${esc(label)}</label><select id="${fid}" ${extra||''}>${opts.map(o=>`<option value="${esc(o[0])}" ${String(o[0])===String(v)?'selected':''}>${esc(o[1])}</option>`).join('')}</select></div>`;
  const parties=[...new Set([...M.list.values()].map(x=>x.party).concat((S.companies||[]).map(c=>c.name)).filter(Boolean))];
  const confOpts=(okNormal?[['normal',tr('عادي','Ordinary')]]:[]).concat((isNew&&sec)||e.conf==='secret'?[['secret',tr('سري: يراه المسمَّون والمدير العام والعضو','Confidential: seen by those named, the general manager and the board member')]]:[]).concat((isNew&&canPrivate())||e.conf==='private'?[['private',tr('خاص: لا يراه إلا المسمَّون','Private: seen only by those named')]]:[]);
  const stOpts=['todo','open','info'].concat(isNew?[]:['replied']).map(s=>[s,tr(STATUS[s][0],STATUS[s][1])]);
  modal(isNew?(e.dir==='in'?tr('قيد وارد جديد','New incoming entry'):tr('قيد صادر جديد','New outgoing entry')):tr('تعديل القيد','Edit the entry')+' '+(d.no||''),
   `<p class="ml-fd">${isNew?esc(tr('يُمنح رقم القيد المتسلسل تلقائيًا عند الحفظ، ولا يُكتب باليد.','The serial entry number is given automatically on saving; it is never typed.')):`<b class="num">${esc(d.no)}</b> · ${esc(fdt(d.ts))}`}</p>
   <fieldset><legend>${esc(tr('المراسلة','The letter'))}</legend><div class="ml-form">
     ${F('ml-ref',esc(tr('رقم المراسلة (الإشاري)','Letter reference no.')),e.ref,{req:1})}${F('ml-date',esc(tr('تاريخ المراسلة','Letter date')),e.date,{type:'date',req:1})}
     ${F('ml-party',esc(e.dir==='in'?tr('الجهة المُرسِلة','From'):tr('الجهة المُرسَل إليها','To')),e.party,{req:1,list:'ml-parties'})}${sel('ml-over',tr('جهة رقابية','Oversight body'),[['',tr('لا','No')],['1',tr('نعم','Yes')]],e.oversight?'1':'')}
     ${F('ml-title',esc(tr('الموضوع','Subject')),e.title,{req:1,full:1})}
     ${sel('ml-cat',tr('التصنيف','Type'),[['','']].concat(CATS.map(c=>[c[0],tr(c[1],c[2])])),e.cat||'')}${sel('ml-conf',tr('درجة السرية','Confidentiality'),confOpts,e.conf,!isNew&&!isAdmin()?'disabled':'')}</div></fieldset>
   <fieldset><legend>${esc(tr('صورة المراسلة','Scanned letter'))} <span class="req">*</span></legend>${window.ATT?ATT.formField('mail',e.attachments||[],{name:(e.dir==='in'?'وارد':'صادر')+' '+(e.ref||''),scope:()=>({k:'mail',id})}):''}</fieldset>
   <fieldset><legend>${esc(tr('الإحالة والإجراء','Referral and action'))}</legend>
     <div id="ml-ubox" ${e.conf!=='normal'?'hidden':''}><label class="ml-lab">${esc(e.dir==='in'?tr('محالة إلى (إدارة أو أكثر)','Referred to (one department or more)'):tr('الإدارة المُصدِرة','Issuing department'))}</label>${unitBoxes(e.units||[],own)}</div>
     <div id="ml-pbox" class="field full" ${e.conf!=='normal'?'':'hidden'}><label for="ml-people">${esc(tr('المسموح لهم بالاطلاع (بريد أو اسم مستخدم، مفصولة بفاصلة)','People allowed to see it (e-mails or user names, comma separated)'))}</label><textarea id="ml-people" dir="ltr">${esc((e.people||[]).map(shown).join(', '))}</textarea></div>
     <div class="ml-form">${sel('ml-status',tr('الإجراء المطلوب','Action required'),stOpts,e.status)}${F('ml-due',esc(tr('موعد الرد (إن طُلب رد)','Reply due (when a reply is required)')),e.due||'',{type:'date'})}
     ${F('ml-reply',esc(tr('ردًّا على (رقم قيد سابق)','In reply to (an earlier entry no.)')),e.replyTo||'',{list:'ml-nos'})}${F('ml-contract',esc(tr('رقم العقد (إن وُجد)','Contract no. (if any)')),e.contractNo||'',{list:'ml-cnos'})}
     ${F('ml-keep',esc(tr('مدة الحفظ بالسنوات','Retention in years')),e.keep||'',{type:'number'})}${F('ml-note',esc(tr('ملاحظة الإحالة','Referral note')),e.note||'',{type:'textarea',full:1})}</div></fieldset>
   ${dl('ml-parties',parties)}${dl('ml-nos',[...M.list.values()].filter(x=>x.status!=='cancelled'&&x.id!==id).map(x=>x.no))}${dl('ml-cnos',(S.contracts||[]).map(c=>c.no))}<div id="f-err" class="err" role="alert"></div>`,
   `<button type="submit" class="btn primary" data-ml="save">${esc(isNew?tr('حفظ ومنح رقم القيد','Save and give the entry number'):tr('حفظ','Save'))}</button><button type="button" class="btn" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button>`)}
async function save(){const Fm=M.form;if(!Fm)return;const err=document.getElementById('f-err'),fs=FS(),m=me()||{},old=Fm.old,now=nowISO();
  const conf=val('ml-conf')||(old?old.conf:'normal'),units=conf!=='normal'?[]:[...document.querySelectorAll('#ml-units input:checked')].map(x=>x.value).slice(0,MAX_UNITS);
  const people=conf!=='normal'?parseMails(val('ml-people')).slice(0,MAX_PEOPLE):[];
  const o={dir:Fm.dir,ref:val('ml-ref').slice(0,200),date:val('ml-date'),party:val('ml-party').slice(0,300),oversight:!!val('ml-over'),title:val('ml-title').slice(0,300),cat:val('ml-cat'),conf,
    units,vis:conf!=='normal'?[]:visOf(units),people,status:val('ml-status')||'info',due:val('ml-due'),replyTo:val('ml-reply').slice(0,60),contractNo:val('ml-contract').slice(0,100),note:val('ml-note').slice(0,4000)};
  const keep=Math.round(Number(val('ml-keep')));if(keep>0&&keep<=100)o.keep=keep;
  const need=(v,ar,en)=>{if(!v){err.textContent=tr('أكمل الحقل المطلوب: ','Complete the required field: ')+tr(ar,en);return true}return false};
  if(need(o.ref,'رقم المراسلة','Letter reference no.')||need(o.date,'تاريخ المراسلة','Letter date')||need(o.party,'الجهة','Party')||need(o.title,'الموضوع','Subject'))return;
  if(conf==='normal'&&!units.length){err.textContent=tr('اختر إدارة واحدة على الأقل للإحالة.','Choose at least one department.');return}
  if(conf!=='normal'&&!people.length){err.textContent=tr('سمِّ شخصًا واحدًا على الأقل يطّلع على المراسلة السرية.','Name at least one person who may see the confidential letter.');return}
  if(o.status==='open'&&!o.due){err.textContent=tr('حدّد موعد الرد ما دامت المراسلة بانتظار رد.','Set the reply due date while the letter awaits a reply.');return}
  o.attachments=window.ATT?await ATT.val('mail','f-err'):[];
  if(!o.attachments.length&&!(old&&old.from)){err.textContent=tr('لا يُحفظ القيد بلا صورة المراسلة: امسحها بزر السكان أو ارفع ملفها.','An entry is not saved without the scanned letter: scan it or upload its file.');return}
  if(o.attachments.length>10){err.textContent=tr('عشرة ملفات على الأكثر في القيد الواحد.','Ten files at most per entry.');return}
  try{
    if(old){const act=o.units.join()!==(old.units||[]).join()||o.people.join()!==(old.people||[]).join()?'refer':o.status!==old.status?'status:'+o.status:'edit';
      const upd=Object.assign({},o,{updatedAt:now,updatedBy:m.email||'',log:[...(old.log||[]).slice(-150),{ts:now,by:m.email||'',name:m.name||'',act}]});
      if(o.keep==null&&old.keep!=null)upd.keep=firebase.firestore.FieldValue.delete();
      await fs.collection('mail').doc(old.id).update(upd);dlg.close();M.form=null;say(tr('تم حفظ القيد','Entry saved'));return}
    const doc=Object.assign({},o,{by:m.email||'',byName:m.name||'',ts:now,regDate:lyDate(),at:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:now,updatedBy:m.email||'',log:[{ts:now,by:m.email||'',name:m.name||'',act:'reg'}]});
    const no=await register(Fm.id,doc,lyYear());dlg.close();M.form=null;say(tr('قُيِّدت المراسلة برقم ','Registered as ')+no);
    closeParent(doc,no);
    /* read the text of the scan in the background so the search can look inside it */
    if(!(navigator.connection&&navigator.connection.saveData))setTimeout(()=>{if(M.list.has(Fm.id))readText(Fm.id,true)},1500);
    try{fs.collection('log').add({at:firebase.firestore.FieldValue.serverTimestamp(),ts:now,user:m.email,name:m.name||'',action:'قيد '+DIR[doc.dir][0],col:'mail',id:Fm.id,summary:(no+' · '+(doc.conf!=='normal'?'سري':doc.title)).slice(0,500)}).catch(()=>{})}catch(e){}
  }catch(e){console.warn('mail save',e);err.textContent=errMsg(e)}}
/* a reply registered against an entry closes it: the outgoing reply to an incoming letter, or the reverse */
function closeParent(doc,no){if(!doc.replyTo)return;const d=[...M.list.values()].find(x=>x.no===doc.replyTo);
  if(!d||d.dir===doc.dir||(d.status!=='open'&&d.status!=='todo')||!(registrar(d)||handler(d)))return;
  FS().collection('mail').doc(d.id).update(Object.assign({status:'replied',repliedAt:doc.regDate},stamp(d,'status:replied',no))).catch(e=>console.warn('mail reply',e))}
/* the number, its index document and the entry are written together; the rules refuse any of them alone */
async function register(id,doc,year){const fs=FS(),key=doc.dir+'-'+year,cRef=fs.collection('mail_seq').doc(key);
  return fs.runTransaction(async t=>{const c=await t.get(cRef),n=((c.exists&&c.data().n)||0)+1,no=noOf(doc.dir,year,n);
    t.set(cRef,{n});t.set(fs.collection('mail_no').doc(key+'-'+n),{mail:id});t.set(fs.collection('mail').doc(id),Object.assign({},doc,{year,seq:n,no}));return no})}

/* ---------- status, cancellation, legal hold ---------- */
function stamp(d,act,note){const m=me()||{},now=nowISO();return {updatedAt:now,updatedBy:m.email||'',log:[...(d.log||[]).slice(-150),Object.assign({ts:now,by:m.email||'',name:m.name||'',act},note?{note:String(note).slice(0,300)}:{})]}}
function statusDlg(id){const d=M.list.get(id);if(!d)return;M.form={status:id};
  modal(tr('تغيير حالة المراسلة','Change the letter status')+' '+(d.no||''),`<div class="ml-form"><div class="field"><label for="ml-s-st">${esc(tr('الحالة','Status'))}</label><select id="ml-s-st">${['todo','open','replied','info'].map(s=>`<option value="${s}" ${d.status===s?'selected':''}>${esc(tr(STATUS[s][0],STATUS[s][1]))}</option>`).join('')}</select></div>
    ${F('ml-s-rep',esc(tr('تاريخ الرد (عند «تم الرد»)','Reply date (for “Replied”)')),d.repliedAt||'',{type:'date'})}${F('ml-s-note',esc(tr('ما الذي تم (يظهر في سجل القيد)','What was done (shown in the entry log)')),'',{full:1})}</div><div id="f-err" class="err" role="alert"></div>`,
   `<button type="submit" class="btn primary" data-ml="status-save">${esc(tr('حفظ','Save'))}</button><button type="button" class="btn" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button>`)}
async function statusSave(){const d=M.list.get((M.form||{}).status);if(!d)return;const st=val('ml-s-st'),err=document.getElementById('f-err');let rep=val('ml-s-rep');
  if(st==='replied'&&!rep)rep=TODAY_ISO;if(st==='open'&&!d.due){err.textContent=tr('حدّد موعد الرد من «تعديل وإحالة» أولًا.','Set the reply due date from “Edit and refer” first.');return}
  try{await FS().collection('mail').doc(d.id).update(Object.assign({status:st,repliedAt:st==='replied'?rep:''},stamp(d,'status:'+st,val('ml-s-note'))));dlg.close();M.form=null;say(tr('تم تحديث الحالة','Status updated'))}catch(e){err.textContent=errMsg(e)}}
function cancelDlg(id){const d=M.list.get(id);if(!d)return;M.form={cancel:id};
  modal(tr('إلغاء القيد','Cancel the entry')+' '+(d.no||''),`<p class="muted">${esc(tr('القيد الملغى يبقى ظاهرًا في السجل مع سبب إلغائه، ويحتفظ رقمه بمكانه في التسلسل ولا يُعاد استخدامه.','A cancelled entry stays visible in the register with its reason; its number keeps its place in the series and is not reused.'))}</p>
    ${F('ml-c-note',esc(tr('سبب الإلغاء','Reason for cancelling')),'',{type:'textarea',full:1,req:1})}<div id="f-err" class="err" role="alert"></div>`,
   `<button type="submit" class="btn danger" data-ml="cancel-save">${esc(tr('إلغاء القيد','Cancel the entry'))}</button><button type="button" class="btn" data-act="close-dlg">${esc(tr('رجوع','Back'))}</button>`)}
async function cancelSave(){const d=M.list.get((M.form||{}).cancel);if(!d)return;const note=val('ml-c-note').slice(0,300),err=document.getElementById('f-err');
  if(note.length<3){err.textContent=tr('اكتب سبب الإلغاء.','Write the reason for cancelling.');return}
  try{await FS().collection('mail').doc(d.id).update(Object.assign({status:'cancelled',cancelNote:note},stamp(d,'cancel',note)));dlg.close();M.form=null;say(tr('أُلغي القيد','Entry cancelled'))}catch(e){err.textContent=errMsg(e)}}
async function toggleHold(id){const d=M.list.get(id);if(!d||!isAdmin())return;const m=me()||{};
  try{await FS().collection('mail').doc(id).update(Object.assign({hold:d.hold?firebase.firestore.FieldValue.delete():{by:m.email||'',at:nowISO()}},stamp(d,d.hold?'unhold':'hold')));say(d.hold?tr('رُفع الحجز القانوني','Legal hold lifted'):tr('وُضع الحجز القانوني: لا يُلغى القيد ما دام قائمًا','Legal hold placed: the entry cannot be cancelled while it stands'))}catch(e){say(errMsg(e))}}

/* ---------- administrator: who does what in the mail, and moving the old register ----------
   The four lists of config/mail hold account addresses. They are picked from the accounts of the system (collection roles,
   readable by the administrator), never typed, so a misspelt address cannot silently grant nothing. */
const CF_LISTS=[
  {k:'clerks',max:40,writes:true,ar:'موظفو البريد',en:'Mail clerks',tag:['موظف بريد','Mail clerk'],
   har:'يقيّدون كل الوارد والصادر العادي ويرونه كله. محرر أي إدارة يقيّد صادر إدارته دون تسميته هنا.',hen:'They register and see every ordinary incoming and outgoing letter. A department editor registers the outgoing of the department without being named here.'},
  {k:'secret',max:40,writes:true,ar:'المخوَّلون بقيد السري',en:'Allowed to register confidential mail',tag:['يقيّد السري','Registers confidential'],
   har:'يقيّدون المراسلات السرية، ولا يرون منها إلا ما قيّدوه أو سُمّوا فيه.',hen:'They register confidential letters and see only the ones they registered or are named in.'},
  {k:'all',max:10,ar:'المطّلعون على كل السري (المدير العام والعضو)',en:'See all confidential mail (general manager and board member)',tag:['مطّلع على السري','Sees all confidential'],
   har:'يرون كل مراسلة سرية ويقيّدون السري و«الخاص». المراسلة «الخاصة» لا يراها إلا من سُمِّي عليها. حساب مدير النظام لا يرى السري ما لم يكن في هذه القائمة.',hen:'They see every confidential letter and register confidential and “private” ones. A “private” letter is seen only by those named on it. An administrator account does not see confidential mail unless it is in this list.'},
  {k:'deleg',max:6,writes:true,ar:'المكلَّفون بمراسلات العضو والمدير العام (شخص موثوق عن كلٍّ منهما)',en:'Entrusted with the letters between the board member and the general manager (one trusted person for each)',tag:['مكلَّف بالخاص','Entrusted with private'],
   har:'المكلَّف يقيّد المراسلة «الخاصة» ويسمّي عليها من يطّلع، ولا يرى من الخاص إلا ما قيّده أو سُمِّي عليه، ولا يرى بقية السري.',hen:'The entrusted person registers a “private” letter and names who may see it; sees only the private letters registered by or naming that person, and none of the other confidential mail.'}];
const CF={users:[],err:'',d:null,q:{},one:null};
const cfName=l=>tr(l.ar,l.en);
const cfUser=e=>CF.users.find(u=>u.email===e)||null;
const cfLabel=e=>{const u=cfUser(e);return (u&&u.name)||shown(e)};
const cfCopy=()=>{const o={};CF_LISTS.forEach(l=>o[l.k]=[...new Set(M.cfg[l.k]||[])]);return o};
async function cfLoad(){CF.err='';try{const qs=await FS().collection('roles').get(),L=[];qs.forEach(d=>{const x=d.data()||{};L.push({email:String(d.id).toLowerCase(),name:String(x.name||''),role:String(x.role||''),unit:String(x.unit||'')})});
    CF.users=L.sort((a,b)=>(a.name||a.email).localeCompare(b.name||b.email,'ar'))}catch(e){CF.users=[];CF.err=errMsg(e)}}
function cfWho(l,e){const u=cfUser(e),nm=cfLabel(e);
  const warn=!u?tr('لا حساب له في المنظومة','No account in the system'):l.writes&&u.role==='viewer'?tr('قارئ: لا يستطيع القيد','Viewer: cannot register'):'';
  return `<span class="ml-who${warn?' warn':''}"><span><b dir="auto">${esc(nm)}</b><small>${esc([u&&u.unit?uTitle(u.unit):'',shown(e)!==nm?shown(e):''].filter(Boolean).join(' · '))}</small>${warn?`<small class="ml-crit">${esc(warn)}</small>`:''}</span><button type="button" data-ml-rm="${esc(l.k)}" data-e="${esc(e)}" aria-label="${esc(tr('إزالة ','Remove ')+nm)}">×</button></span>`}
function cfFound(l){const q=norm(CF.q[l.k]||''),have=CF.d[l.k];
  const L=CF.users.filter(u=>!have.includes(u.email)&&(!q||norm([u.name,shown(u.email),u.unit?uTitle(u.unit):''].join(' ')).includes(q)));
  if(have.length>=l.max)return `<p class="muted ml-fmsg">${esc(tr('اكتملت القائمة: أزل اسمًا لتضيف غيره.','The list is full: remove a name to add another.'))}</p>`;
  if(!L.length)return `<p class="muted ml-fmsg">${esc(CF.users.length?tr('لا حساب بهذا الاسم. أنشئ الحساب أولًا من «الإعدادات ← المستخدمون».','No account matches. Create the account first in “Settings → Users”.'):tr('لا حسابات للاختيار منها.','No accounts to choose from.'))}</p>`;
  return L.slice(0,40).map(u=>`<button type="button" class="ml-opt" data-ml-pick="${esc(l.k)}" data-e="${esc(u.email)}"><b dir="auto">${esc(u.name||shown(u.email))}</b><small>${esc([u.unit?uTitle(u.unit):tr('بلا إدارة','No department'),shown(u.email),(window.__roleAr||{})[u.role]||u.role].filter(Boolean).join(' · '))}</small></button>`).join('')}
function cfSec(l){const have=CF.d[l.k];
  return `<label class="ml-lab" for="ml-cf-${l.k}">${esc(cfName(l))} <span class="muted num">${have.length} / ${l.max}</span></label>
    <div class="ml-whos">${have.map(e=>cfWho(l,e)).join('')||`<span class="muted">${esc(tr('لا أحد','Nobody'))}</span>`}</div>
    <input id="ml-cf-${l.k}" type="search" data-ml-find="${esc(l.k)}" autocomplete="off" spellcheck="false" placeholder="${esc(tr('ابحث باسم الموظف أو إدارته ثم اختره…','Search by name or department, then pick…'))}" value="${esc(CF.q[l.k]||'')}">
    <div class="ml-found" data-ml-found="${esc(l.k)}" hidden></div><small class="muted">${esc(tr(l.har,l.hen))}</small>`}
const cfNoAll=d=>!d.all.length?`<div class="banner warn ml-cfwarn" role="status">${esc(tr('قائمة «المطّلعون على كل السري» فارغة: المراسلة السرية لا يراها الآن إلا من سُمِّي عليها ومن قيّدها، ولا يراها المدير العام ولا مدير النظام.','The “See all confidential mail” list is empty: a confidential letter is now seen only by those named on it and whoever registered it, not by the general manager nor by the administrator.'))}</div>`:'';
function cfPaint(k,focus){const b=dlg.querySelector('[data-ml-cfsec="'+k+'"]'),l=CF_LISTS.find(x=>x.k===k);if(!b||!l)return;b.innerHTML=cfSec(l);
  const w=dlg.querySelector('[data-ml-cfwarn]');if(w)w.innerHTML=cfNoAll(CF.d);if(focus){const i=b.querySelector('input');if(i){i.focus();cfShow(i)}}}
function cfShow(i){const l=CF_LISTS.find(x=>x.k===i.dataset.mlFind),f=i.parentNode.querySelector('[data-ml-found]');if(!l||!f)return;
  dlg.querySelectorAll('[data-ml-found]').forEach(x=>{if(x!==f)x.hidden=true});f.innerHTML=cfFound(l);f.hidden=false}
function cfDiff(){return CF_LISTS.map(l=>{const a=M.cfg[l.k]||[],b=CF.d[l.k];return {l,add:b.filter(e=>!a.includes(e)),del:a.filter(e=>!b.includes(e))}}).filter(x=>x.add.length||x.del.length)}
function cfEditHTML(){return `${CF.err?`<div class="err" role="alert">${esc(tr('تعذّر تحميل الحسابات: ','Could not load the accounts: ')+CF.err)}</div>`:''}<p class="muted ml-fd">${esc(tr('اختر الموظف من حسابات المنظومة: يظهر باسمه وإدارته، ويُزال بضغطة. التغيير لا يُحفظ إلا بعد مراجعته وتأكيده.','Pick each person from the accounts of the system: the name and department are shown, and one click removes. Nothing is saved until you review and confirm the change.'))}</p>
    <div data-ml-cfwarn>${cfNoAll(CF.d)}</div>${CF_LISTS.map(l=>`<div class="field full ml-cfsec" data-ml-cfsec="${l.k}">${cfSec(l)}</div>`).join('')}<div id="f-err" class="err" role="alert"></div>`}
const cfEditFoot=()=>`<button type="submit" class="btn primary" data-ml="cfg-save">${esc(tr('مراجعة وحفظ','Review and save'))}</button><button type="button" class="btn" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button>`;
function cfSet(body,foot){dlg.querySelector('.m-body').innerHTML=body;dlg.querySelector('.m-foot').innerHTML=foot}
async function cfgDlg(){if(!isAdmin())return;CF.d=cfCopy();CF.q={};CF.one=null;
  modal(tr('موظفو البريد','Mail clerks'),`<p class="muted">${esc(tr('جارٍ تحميل الحسابات…','Loading the accounts…'))}</p>`,`<button type="button" class="btn" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button>`);
  await cfLoad();if(dlg.open&&CF.d&&!CF.one)cfSet(cfEditHTML(),cfEditFoot())}
function cfReview(){const D=cfDiff();if(!D.length){dlg.close();say(tr('لا تغيير للحفظ','Nothing changed'));return}
  const names=L=>L.map(cfLabel).map(esc).join(tr('، ',', '));
  cfSet(`<p>${esc(tr('راجع التغيير قبل تثبيته. يُسجَّل باسمك في سجل النشاط.','Review the change before it is applied. It is recorded under your name in the activity log.'))}</p>${cfNoAll(CF.d)}
    ${D.map(x=>`<div class="ml-rev"><b>${esc(cfName(x.l))}</b>${x.add.length?`<p><span class="pill p-ok">${esc(tr('يُضاف','Added'))}</span> <span dir="auto">${names(x.add)}</span></p>`:''}${x.del.length?`<p><span class="pill p-crit">${esc(tr('يُزال','Removed'))}</span> <span dir="auto">${names(x.del)}</span></p>`:''}</div>`).join('')}<div id="f-err" class="err" role="alert"></div>`,
   `<button type="submit" class="btn primary" data-ml="cfg-ok">${esc(tr('تأكيد الحفظ','Confirm and save'))}</button><button type="button" class="btn" data-ml="cfg-back">${esc(tr('رجوع','Back'))}</button>`)}
/* one write for the lists and the activity-log line, so a change of who sees confidential mail is never left unrecorded */
async function cfWrite(D){const m=me()||{},fs=FS(),ts=nowISO();
  if(window.__reauth&&!(await window.__reauth(tr('تغيير صلاحيات البريد إجراء حساس، أدخل كلمة المرور للمتابعة.','Changing the mail permissions is sensitive: enter your password to continue.'))))throw new Error(tr('أُلغي الإجراء','Cancelled'));
  const doc={by:m.email||'',updatedAt:ts};CF_LISTS.forEach(l=>doc[l.k]=CF.d[l.k].slice(0,l.max));
  const sum=D.map(x=>x.l.ar+': '+[...x.add.map(e=>'+'+cfLabel(e)),...x.del.map(e=>'−'+cfLabel(e))].join('، ')).join(' ؛ ').slice(0,500);
  const b=fs.batch();b.set(fs.collection('config').doc('mail'),doc);
  b.set(fs.collection('log').doc(),{at:firebase.firestore.FieldValue.serverTimestamp(),ts,user:m.email||'',name:m.name||'',action:'صلاحيات البريد',col:'config',id:'mail',summary:sum});await b.commit()}
async function cfgSave(){try{await cfWrite(cfDiff());dlg.close();say(tr('حُفظت صلاحيات البريد','Mail permissions saved'))}catch(e){const x=document.getElementById('f-err');if(x)x.textContent=errMsg(e)}}
/* the same lists, seen from one account: opened from «الإعدادات ← المستخدمون» */
const badges=e=>{e=String(e||'').toLowerCase();return CF_LISTS.filter(l=>(M.cfg[l.k]||[]).includes(e)).map(l=>`<span class="pill ${l.k==='all'?'p-fl':l.k==='clerks'?'p-ok':'p-info'}">${esc(tr(l.tag[0],l.tag[1]))}</span>`).join(' ')};
async function userPerms(email,after){if(!isAdmin())return;email=String(email||'').toLowerCase();CF.d=cfCopy();CF.one={email,after};await cfLoad();const u=cfUser(email)||{};
  modal(tr('صلاحيات البريد: ','Mail permissions: ')+(u.name||shown(email)),`<p class="muted ml-fd">${esc([u.unit?uTitle(u.unit):'',shown(email),(window.__roleAr||{})[u.role]||''].filter(Boolean).join(' · '))}</p>
    ${CF_LISTS.map(l=>{const on=CF.d[l.k].includes(email),full=!on&&CF.d[l.k].length>=l.max;return `<label class="ml-up"><input type="checkbox" id="ml-up-${l.k}"${on?' checked':''}${full?' disabled':''}><span><b>${esc(tr(l.tag[0],l.tag[1]))}</b><small class="muted">${esc(tr(l.har,l.hen))}${full?' '+esc(tr('(القائمة مكتملة)','(the list is full)')):''}${l.writes&&u.role==='viewer'?` <span class="ml-crit">${esc(tr('هذا الحساب قارئ: لا يستطيع القيد.','This account is a viewer: it cannot register.'))}</span>`:''}</small></span></label>`}).join('')}<div id="f-err" class="err" role="alert"></div>`,
   `<button type="submit" class="btn primary" data-ml="up-save">${esc(tr('حفظ','Save'))}</button><button type="button" class="btn" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button>`)}
async function userSave(){const o=CF.one;if(!o)return;CF_LISTS.forEach(l=>{const c=document.getElementById('ml-up-'+l.k);if(!c||c.disabled)return;CF.d[l.k]=CF.d[l.k].filter(e=>e!==o.email);if(c.checked)CF.d[l.k].push(o.email)});
  const D=cfDiff();if(!D.length){dlg.close();return}
  try{await cfWrite(D);dlg.close();say(tr('حُفظت صلاحيات البريد','Mail permissions saved'));if(o.after)setTimeout(o.after,60)}catch(e){const x=document.getElementById('f-err');if(x)x.textContent=errMsg(e)}}
function moveDlg(){if(!isAdmin())return;const n=pendingOld().length;
  modal(tr('نقل قيود السجل القديم','Move the old register entries'),`<p>${esc(tr(`في سجل «الوارد والصادر» القديم داخل مهام الإدارات ${n} قيدًا. تُنقل إلى هذا السجل بأرقام متسلسلة بحسب سنة كل قيد وترتيب تاريخه، مع بقاء تاريخها وجهتها وحالتها. القيود القديمة نفسها لا تُحذف ولا تُعدَّل، وتُخفى من العرض فقط حتى لا تُحسب مرتين.`,`The old “Incoming & outgoing” register of the unit workspaces holds ${n} entries. They are moved here with serial numbers by the year and date order of each entry, keeping their date, party and status. The old entries themselves are neither deleted nor changed; they are only hidden so nothing is counted twice.`))}</p><div id="f-err" class="err" role="alert"></div>`,
   `<button type="submit" class="btn primary" data-ml="move-go">${esc(tr('نقل القيود','Move the entries'))}</button><button type="button" class="btn" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button>`)}
async function moveGo(btn){if(!isAdmin())return;const dw=DW(),m=me()||{},err=document.getElementById('f-err'),cur=lyYear();
  const L=pendingOld().sort((a,b)=>String(dw.dOf(a)).localeCompare(String(dw.dOf(b)))||String(a.ts||'').localeCompare(String(b.ts||'')));let ok=0;
  for(const e of L){const date=dw.dOf(e)||lyDate(),year=Math.min(cur,Math.max(2020,+date.slice(0,4)||cur)),now=nowISO(),dir=e.dir==='out'?'out':'in';
    const st=e.status==='replied'?'replied':e.status==='open'?'open':'info';
    const doc={dir,ref:String(e.ref||'').slice(0,200),date,party:String(e.party||'—').slice(0,300),oversight:!!e.oversight,title:String(e.title||'—').slice(0,300),cat:'',conf:'normal',units:[e.unit],vis:visOf([e.unit]),people:[],
      status:st==='open'&&!e.due?'todo':st,due:e.due||'',repliedAt:e.repliedAt||'',replyTo:'',contractNo:'',note:String(e.note||'').slice(0,4000),attachments:[],from:e.id,origBy:String(e.byName||e.by||'').slice(0,200),
      by:m.email||'',byName:m.name||'',ts:e.ts||now,regDate:date,at:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:now,updatedBy:m.email||'',log:[{ts:now,by:m.email||'',name:m.name||'',act:'move'}]};
    try{await register(FS().collection('mail').doc().id,doc,year);ok++;if(btn)btn.textContent=tr('جارٍ النقل… ','Moving… ')+ok+' / '+L.length}
    catch(x){console.warn('mail move',x);if(err)err.textContent=tr(`نُقل ${ok} من ${L.length} ثم توقف النقل: `,`Moved ${ok} of ${L.length}, then stopped: `)+errMsg(x);return}}
  dlg.close();say(tr(`نُقل ${ok} قيدًا إلى سجل البريد`,`${ok} entries moved to the mail register`))}

/* ---------- export and print ---------- */
function exportRows(){const L=(a,e)=>tr(a,e);return filtered().map(d=>({[L('رقم القيد','Entry no.')]:d.no||'',[L('الاتجاه','Direction')]:tr(...DIR[d.dir]),[L('تاريخ القيد','Registered')]:d.regDate||'',[L('نهاية مدة الحفظ','Retention ends')]:keepUntil(d),[L('رقم المراسلة','Letter no.')]:d.ref||'',[L('تاريخ المراسلة','Letter date')]:d.date||'',
  [L('الجهة','Party')]:d.party||'',[L('جهة رقابية','Oversight body')]:d.oversight?L('نعم','Yes'):L('لا','No'),[L('الموضوع','Subject')]:d.title||'',[L('التصنيف','Type')]:catName(d.cat),[L('درجة السرية','Confidentiality')]:d.conf!=='normal'?L('سري','Confidential'):L('عادي','Ordinary'),
  [L('الإحالة','Referred to')]:(d.units||[]).map(uTitle).join('، '),[L('الحالة','Status')]:tr(...(STATUS[d.status]||STATUS.info)),[L('موعد الرد','Reply due')]:d.due||'',[L('تاريخ الرد','Replied on')]:d.repliedAt||'',[L('ردًّا على','In reply to')]:d.replyTo||'',
  [L('رقم العقد','Contract no.')]:d.contractNo||'',[L('عدد الصور','Files')]:(d.attachments||[]).length,[L('قيّدها','Registered by')]:d.byName||shown(d.by),[L('سبب الإلغاء','Cancel reason')]:d.cancelNote||''}))}
function exportX(){const rows=exportRows();if(!rows.length){say(tr('لا قيود للتصدير','Nothing to export'));return}saveXlsx([[tr('سجل البريد','Mail register'),rows]],'سجل-البريد-'+TODAY_ISO+'.xlsx')}
function printReg(){const rows=filtered(),en=EN(),w=window.open('','_blank');if(!w){say(tr('اسمح بالنوافذ المنبثقة للطباعة','Allow pop-ups to print'));return}
  const H=[tr('رقم القيد','Entry no.'),tr('تاريخ القيد','Registered'),tr('الجهة','Party'),tr('الموضوع','Subject'),tr('رقم المراسلة','Letter no.'),tr('الإحالة','Referred to'),tr('موعد الرد','Reply due'),tr('الحالة','Status')];
  w.document.open();w.document.write(`<!doctype html><html lang="${en?'en':'ar'}" dir="${en?'ltr':'rtl'}"><head><meta charset="utf-8"><title>${esc(tr('سجل البريد الصادر والوارد','Incoming & outgoing mail register'))}</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:Tahoma,Arial,sans-serif;font-size:11px;color:#111}h1{font-size:16px;margin:0 0 4px}p{margin:0 0 10px;color:#444}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:4px 6px;text-align:start;vertical-align:top}th{background:#eee}tr.x td{color:#888;text-decoration:line-through}</style></head><body>
   <h1>${esc(tr('سجل البريد الصادر والوارد','Incoming & outgoing mail register'))}</h1><p>${esc(tr('شركة البريقة لتسويق النفط · الإدارة العامة للمبيعات والشؤون التجارية','Brega Oil Marketing Company · General Department of Sales and Commercial Affairs'))} · ${rows.length} ${esc(tr('قيد','entries'))} · ${esc(fd(TODAY_ISO))}</p>
   <table><thead><tr>${H.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(d=>`<tr${d.status==='cancelled'?' class="x"':''}><td>${esc(d.no||'')}${d.conf!=='normal'?' ('+esc(tr('سري','Confidential'))+')':''}</td><td>${esc(fd(d.regDate))}</td><td>${esc(d.party||'')}</td><td>${esc(d.title||'')}</td><td>${esc(d.ref||'')}</td><td>${esc((d.units||[]).map(uTitle).join('، '))}</td><td>${d.due?esc(fd(d.due)):''}</td><td>${esc(tr(...(STATUS[d.status]||STATUS.info)))}</td></tr>`).join('')}</tbody></table></body></html>`);
  w.document.close();setTimeout(()=>{try{w.focus();w.print()}catch(e){}},300)}

/* ---------- events ---------- */
function add(dir,pre){if(!FS()){say(tr('قاعدة البيانات غير متصلة','Database not connected'));return}if(!mayRegister(dir)){say(tr('قيد الوارد لموظف البريد. محرر الإدارة يقيّد صادر إدارته.','Incoming mail is registered by a mail clerk. A department editor registers the department’s outgoing mail.'));return}form(dir,null,pre)}
function openById(id){if(!M.list.has(id))return false;if(S.view!=='mail')go('mail');openDoc(id);return true}
document.addEventListener('click',async e=>{
  const kp=e.target.closest('[data-ml-kpi]');if(kp){const [a,b]=kp.dataset.mlKpi.split(':');M.ui.dir=a==='dir'?b:'';M.ui.st=a==='st'?b:'';render();return}
  const dr=e.target.closest('[data-ml-dir]');if(dr){M.ui.dir=dr.dataset.mlDir;render();return}
  const pv=e.target.closest('[data-ml-pv],[data-ml-pvz],[data-ml-pvp]');
  if(pv){if(pv.dataset.mlPv!==undefined){PV.ai=+pv.dataset.mlPv;preview(PV.id,true)}else if(pv.dataset.mlPvz!==undefined){PV.zoom=!PV.zoom;pv.setAttribute('aria-pressed',PV.zoom);const b=pv.closest('[data-ml-prev]').querySelector('.ml-pvbody');if(b)b.classList.toggle('zoom',PV.zoom)}else pvPrint();return}
  const p3=e.target.closest('[data-ml="deep"],[data-ml="ocr"],[data-ml="text"]');
  if(p3){const a=p3.dataset.ml,id=p3.dataset.id;
    if(a==='deep'){M.ui.deep=!M.ui.deep;render();if(M.ui.deep){await loadTexts();render()}return}
    if(a==='ocr'){const d=M.list.get(id);if(d&&registrar(d)){p3.disabled=true;readText(id)}return}
    if(a==='text'){const box=p3.closest('.panel').querySelector('[data-ml-text]');if(box.firstChild){box.textContent='';return}const x=await loadText(id);const pre=document.createElement('div');pre.className='ml-text';pre.dir='auto';pre.textContent=x.t||tr('لا نص','No text');box.appendChild(pre);return}}
  const op=e.target.closest('[data-ml-open]');if(op&&!e.target.closest('.att')){e.preventDefault();openDoc(op.dataset.mlOpen);return}
  const pk=e.target.closest('[data-ml-pick],[data-ml-rm]');
  if(pk&&CF.d){const add=pk.dataset.mlPick!==undefined,key=add?pk.dataset.mlPick:pk.dataset.mlRm,l=CF_LISTS.find(x=>x.k===key),em=pk.dataset.e;if(!l)return;
    if(add){if(CF.d[key].length<l.max&&!CF.d[key].includes(em))CF.d[key].push(em);CF.q[key]=''}else CF.d[key]=CF.d[key].filter(x=>x!==em);cfPaint(key,add);return}
  if(CF.d&&dlg.open&&!e.target.closest('[data-ml-find]'))dlg.querySelectorAll('[data-ml-found]').forEach(x=>x.hidden=true);
  const b=e.target.closest('[data-ml]');if(!b)return;const k=b.dataset.ml,id=b.dataset.id;
  const run=async f=>{e.preventDefault();b.disabled=true;try{await f()}finally{if(b.isConnected)b.disabled=false}};
  if(k==='new'){add(b.dataset.dir);return}
  if(k==='save')return run(save);
  if(k==='edit'){const d=M.list.get(id);if(d&&registrar(d))form(d.dir,d);return}
  if(k==='reply'){const d=M.list.get(id);if(d)add(d.dir==='in'?'out':'in',{replyTo:d.no,party:d.party,title:tr('رد: ','Re: ')+(d.title||''),units:d.conf==='normal'?d.units:[],contractNo:d.contractNo||''});return}
  if(k==='status'){statusDlg(id);return}
  if(k==='status-save')return run(statusSave);
  if(k==='cancel'){cancelDlg(id);return}
  if(k==='cancel-save')return run(cancelSave);
  if(k==='hold'){toggleHold(id);return}
  if(k==='cfg'){cfgDlg();return}
  if(k==='cfg-save'){e.preventDefault();cfReview();return}
  if(k==='cfg-back'){cfSet(cfEditHTML(),cfEditFoot());return}
  if(k==='cfg-ok')return run(cfgSave);
  if(k==='up-save')return run(userSave);
  if(k==='move'){moveDlg();return}
  if(k==='move-go')return run(()=>moveGo(b));
  if(k==='xlsx'){exportX();return}
  if(k==='print'){printReg();return}
});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='ml-st'){M.ui.st=t.value;render()}else if(t.id==='ml-unit'){M.ui.unit=t.value;render()}
  else if(t.id==='ml-conf'){const s=t.value!=='normal',u=document.getElementById('ml-ubox'),p=document.getElementById('ml-pbox');if(u)u.hidden=s;if(p)p.hidden=!s}});
document.addEventListener('input',debounce(e=>{if(e.target.id!=='ml-q')return;M.ui.q=e.target.value;const p=e.target.selectionStart;render();const n=document.getElementById('ml-q');if(n){n.focus();try{n.setSelectionRange(p,p)}catch(x){}}},250));
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||t.dataset.mlFind===undefined||!CF.d)return;CF.q[t.dataset.mlFind]=t.value;cfShow(t)});
document.addEventListener('focusin',e=>{const t=e.target;if(t.dataset&&t.dataset.mlFind!==undefined&&CF.d)cfShow(t)});
document.addEventListener('keydown',e=>{const t=e.target;if(!t.dataset||t.dataset.mlFind===undefined)return;
  if(e.key==='Enter'){e.preventDefault();const o=t.parentNode.querySelector('[data-ml-pick]');if(o)o.click()}
  else if(e.key==='Escape'){const f=t.parentNode.querySelector('[data-ml-found]');if(f&&!f.hidden){e.preventDefault();f.hidden=true}}
  else if(e.key==='ArrowDown'){const o=t.parentNode.querySelector('[data-ml-pick]');if(o){e.preventDefault();o.focus()}}});
document.addEventListener('keydown',e=>{if(e.key!=='Enter')return;const t=e.target.closest&&e.target.closest('tr[data-ml-open]');if(t&&e.target===t){e.preventDefault();openDoc(t.dataset.mlOpen)}});
/* ---------- styles ---------- */
(function(){const st=document.createElement('style');st.id='ml-css';st.textContent=`
.ml-tools .btn svg{width:16px;height:16px;flex:none}
.ml-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:0 0 12px}
.ml-k{all:unset;box-sizing:border-box;cursor:pointer;display:grid;gap:2px;padding:10px 12px;border:1px solid var(--line);border-top:3px solid var(--info);border-radius:10px;background:var(--surface)}
.ml-k:hover,.ml-k:focus-visible{border-color:var(--accent)}.ml-k b{font-size:22px}.ml-k span{font-size:12px;color:var(--muted)}.ml-k.crit{border-top-color:var(--crit)}.ml-k.crit b{color:var(--crit)}
.ml-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}.ml-bar select{padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink);font:inherit;max-width:220px}
.ml-bar .grow{flex:1;min-width:200px;display:flex;align-items:center;gap:6px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--surface)}.ml-bar .grow svg{width:16px;height:16px;color:var(--muted);flex:none}
.ml-bar .grow input{flex:1;border:0;background:none;color:var(--ink);font:inherit;padding:7px 0;outline:none;min-width:0}.ml-count{color:var(--muted);font-size:12.5px}
.ml-tw table{min-width:0;width:100%}.ml-tw td{white-space:normal}.ml-tw td:first-child,.ml-tw td.num,.ml-tw td .pill{white-space:nowrap}
.ml-tw tr[data-ml-open]{cursor:pointer}.ml-tw tr[data-ml-open]:hover td,.ml-tw tr[data-ml-open]:focus-visible td{background:var(--accent-soft)}.ml-tw tr.ml-x td{opacity:.6}.ml-tw tr.ml-x b{text-decoration:line-through}
.ml-dir{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:6px;margin-inline-end:6px;vertical-align:middle}.ml-dir svg{width:14px;height:14px}.ml-in{background:var(--info-soft);color:var(--info)}.ml-out{background:var(--accent-soft);color:var(--accent)}
.ml-sec svg{width:11px;height:11px;vertical-align:-1px;margin-inline-end:3px}.ml-sub{display:block;color:var(--muted);font-size:11.5px}.ml-crit{color:var(--crit);font-weight:700}
.ml-chip{display:inline-block;font-size:11.5px;padding:2px 8px;margin:1px 2px;border-radius:999px;border:1px solid var(--line);background:var(--surface2)}
.ml-hit{margin-top:3px;color:var(--accent)}.ml-hit svg,.ml-deep svg{width:13px;height:13px;vertical-align:-2px;margin-inline-end:4px}.ml-deep[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.ml-text{white-space:pre-wrap;line-height:1.9;font-size:13px;max-height:260px;overflow:auto;padding:10px;margin-top:8px;border:1px solid var(--line);border-radius:8px;background:var(--surface2)}.ml-note{margin:0 0 8px;font-size:12.5px}.ml-exp .btn{margin-inline-start:8px}
.drawer.ml-wide{width:min(1240px,100%)}.ml-split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:14px;align-items:start}
.ml-prev{position:sticky;top:0;display:flex;flex-direction:column;max-height:calc(100vh - 130px);border:1px solid var(--line);border-radius:12px;background:var(--surface);overflow:hidden}
.ml-pvbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--line)}.ml-pvbar .btn svg{width:14px;height:14px}.ml-pvname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px}
.ml-pvbar [aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.ml-pvbody{overflow:auto;padding:10px;background:var(--surface2);display:grid;gap:10px;justify-items:center;min-height:240px}.ml-pvbody img{max-width:100%;height:auto;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.18);border-radius:2px}
.ml-pvbody.zoom img{max-width:none;width:170%}.ml-pvbody.zoom{justify-items:start}.ml-pvmsg{margin:24px 8px;text-align:center}
@media (max-width:980px){.ml-split{grid-template-columns:1fr}.ml-prev{position:static;max-height:70vh}}
.ml-whos{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}
.ml-who{display:inline-flex;align-items:center;gap:8px;padding:4px 6px 4px 10px;border:1px solid var(--line);border-radius:10px;background:var(--surface2)}.ml-who.warn{border-color:var(--crit)}
.ml-who b,.ml-opt b{display:block;font-size:13px}.ml-who small,.ml-opt small{display:block;font-size:11.5px;color:var(--muted)}.ml-who small.ml-crit{color:var(--crit)}
.ml-who button{all:unset;cursor:pointer;width:24px;height:24px;display:grid;place-items:center;border-radius:6px;font-size:17px;color:var(--muted)}.ml-who button:hover,.ml-who button:focus-visible{background:var(--crit);color:#fff}
.ml-cfsec input[type=search]{width:100%;box-sizing:border-box}.ml-cfsec{margin-bottom:14px}.ml-cfwarn{margin:0 0 12px}
.ml-found{max-height:210px;overflow:auto;border:1px solid var(--line);border-radius:8px;background:var(--surface);margin:4px 0;display:grid}.ml-found[hidden]{display:none}.ml-fmsg{margin:0;padding:10px}
.ml-opt{all:unset;box-sizing:border-box;cursor:pointer;padding:7px 10px;border-bottom:1px solid var(--line)}.ml-opt:last-child{border-bottom:0}.ml-opt:hover,.ml-opt:focus-visible{background:var(--accent-soft)}
.ml-rev{padding:8px 0;border-bottom:1px solid var(--line)}.ml-rev:last-of-type{border-bottom:0}.ml-rev p{margin:6px 0 0}
.ml-up{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--line)}.ml-up b,.ml-up small{display:block}.ml-up input{margin-top:4px}
.ml-empty{text-align:center;padding:28px 16px}.ml-empty p{color:var(--muted);margin:6px 0 0}
.ml-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}.ml-form .full{grid-column:1/-1}.ml-fd{margin:0 0 10px;color:var(--muted);font-size:12.5px}.ml-lab{display:block;font-size:12.5px;font-weight:700;margin-bottom:4px}
.ml-units{max-height:170px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 10px;margin-bottom:10px;display:grid;gap:3px;background:var(--surface)}.ml-units label{display:flex;gap:6px;align-items:center;font-size:12.5px}
.ml-log{padding:6px 0;border-bottom:1px solid var(--line)}.ml-log:last-child{border-bottom:0}.ml-log b{display:block;font-size:12.5px}.ml-log small{color:var(--muted);font-size:11.5px}
.ml-link{all:unset;cursor:pointer;display:block;padding:3px 0;color:var(--accent)}.ml-link:hover{text-decoration:underline}.ml-pre{white-space:pre-wrap}
@media (max-width:900px){.ml-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ml-form{grid-template-columns:1fr}}`;document.head.appendChild(st)})();

window.__mail={badges,userPerms,alerts,keepUntil,expired,readText,M,work,moved,open:openById,add,isLate,STATUS,DIR,noOf,visOf,lyYear};
if(window.appRuntime&&window.appRuntime.use)start();
})();
