/* ===== التوقيع والختم الإلكتروني (Electronic signature & company stamp) =====
   Loaded after attach.js and meetings.js. Three Firestore collections (access enforced in firestore.rules):
     esign/<id>          the document sent for signature: a PDF or image kept in `files` (scope {k:'esign',id}) or a typed text,
                         its SHA-256 digest, the signers and where each signature goes, the signatures, the stamp, and a log.
                         Seen only by its creator, its signers, the system administrator, and (once fully signed) the stamp keepers.
     esign_sig/<email>   each user's saved signature image; only its owner reads or writes it.
     esign_cfg/stamp     the company stamp image and the e-mails allowed to apply it; written by the administrator.
   A document is frozen once it leaves «مسودة»: the rules accept only one more signature in the signer's own name with the
   server time and the document digest, a rejection, the stamp, or a cancellation. Signing and stamping ask for the password
   (or the Google account) again. The signed copy is built in the browser: each page is drawn with the signatures and the stamp
   on it, followed by a completion certificate, and saved as one PDF. */
"use strict";
(function(){
const EN=()=>{if(window.I18N&&I18N.lang)return I18N.lang==='en';try{return localStorage.getItem('cm_lang')==='en'}catch(e){return false}};
const tr=(ar,en)=>EN()&&en?en:ar;
const me=()=>(window.__me&&window.__me())||null;
const FS=()=>window.__fs&&window.__fs();
const isAdmin=()=>(me()||{}).role==='admin';
const canWrite=()=>{const m=me();return !!m&&m.role!=='viewer'};
const myMail=()=>String((me()||{}).email||'').toLowerCase();
const say=m=>{try{toast(m)}catch(e){}};
/* إن فُتحت الشاشة من بطاقة مهمة في «مهام الإدارات» يُقيَّد الإجراء على المهمة (dutywork.js) */
const dwNote=(id,act)=>{try{const d=ES.list.get(id)||{};if(window.__dw&&window.__dw.note)window.__dw.note('esign','esign',id,act+(d.title?': '+d.title:''))}catch(e){}};
const nowISO=()=>new Date().toISOString();
const IO=()=>window.ATT&&window.ATT.io;
const LOGIN_DOMAIN='u.brega-sales.web.app';
const MAX_SIGNERS=12,MAX_PAGES=40,PW=1240,PH=1754;
const CATS=[['contracts','العقود','Contracts'],['sales','المبيعات','Sales'],['commercial','الشؤون التجارية والتحصيلات','Commercial affairs & collections'],['finance','المالية','Finance'],
 ['purchasing','المشتريات','Purchasing'],['legal','الشؤون القانونية','Legal affairs'],['hr','الموارد البشرية','Human resources'],['letters','المراسلات','Correspondence']];
const catName=k=>{const c=CATS.find(x=>x[0]===k);return c?tr(c[1],c[2]):(k||tr('بلا تصنيف','Uncategorized'))};
const STATUS={draft:['مسودة','Draft','p-neutral'],pending:['بانتظار التوقيع','Awaiting signature','p-warn'],signed:['موقّع بالكامل','Fully signed','p-ok'],
 rejected:['مرفوض','Rejected','p-crit'],cancelled:['ملغى','Cancelled','p-neutral'],expired:['منتهي الصلاحية','Expired','p-crit']};
const eff=d=>d.status==='pending'&&d.expires&&d.expires<iso(new Date())?'expired':(STATUS[d.status]?d.status:'draft');
const stPill=s=>{const x=STATUS[s]||STATUS.draft;return `<span class="pill ${x[2]}">${esc(tr(x[0],x[1]))}</span>`};
const sv=(p,w)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w||1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC={pen:sv('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/><path d="M3 22h18" opacity=".55"/>'),
 up:sv('<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
 write:sv('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
 stamp:sv('<path d="M9 3h6l-1 7h2a3 3 0 0 1 3 3v2H5v-2a3 3 0 0 1 3-3h2z"/><path d="M4 20h16"/>'),
 print:sv('<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z"/>'),
 shield:sv('<path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
 dl:sv('<path d="M12 4v12m0 0-4.5-4.5M12 16l4.5-4.5M4 20h16"/>'),
 cards:sv('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
 rows:sv('<path d="M4 6h16M4 12h16M4 18h16"/>'),
 ok:sv('<circle cx="12" cy="12" r="9.5"/><path d="m7.5 12.5 3 3 6-6.5"/>',2.1),
 wait:sv('<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/>'),
 mail:sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6 8.5-6"/>'),
 pin:sv('<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>')};
I.esign=IC.pen;
if(window.I18N&&I18N.add)I18N.add({'التوقيع الإلكتروني':'Electronic signature'});

(function(){const st=document.createElement('style');st.textContent=`
.es-wrap{display:grid;grid-template-columns:250px minmax(0,1fr);gap:16px;align-items:start}
.es-side{position:sticky;top:76px;display:flex;flex-direction:column;gap:16px}
.es-side h4{margin:0 0 6px;font-size:13.5px;display:flex;gap:6px;align-items:center}.es-side h4 svg{width:16px;height:16px;color:var(--accent)}
.es-side label{display:flex;gap:8px;align-items:center;padding:5px 2px;font-size:13px;font-weight:500;cursor:pointer}
.es-side label input{width:16px;height:16px;accent-color:var(--accent)}.es-side label .k{margin-inline-start:auto;color:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}
.es-bar{display:flex;gap:8px;align-items:center;margin-bottom:12px}.es-bar .grow{flex:1;position:relative}
.es-bar input[type=search]{width:100%;height:38px;border:1px solid var(--line);background:var(--surface);border-radius:10px;padding-inline:36px 12px}
.es-bar .grow svg{position:absolute;inset-inline-start:11px;top:10px;width:17px;height:17px;color:var(--muted)}
.es-count{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.es-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:12px}
.es-card{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:8px;padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:var(--surface);transition:border-color .15s,box-shadow .15s,transform .15s;min-width:0}
.es-card:hover{border-color:var(--accent);box-shadow:0 8px 20px rgba(15,23,42,.08);transform:translateY(-1px)}.es-card:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.es-card.mine{border-inline-start:4px solid var(--warn)}
.es-card b{font-size:15px;line-height:1.45;overflow-wrap:anywhere}.es-card .es-no{font-size:12px;color:var(--muted);direction:ltr;text-align:start}
.es-card .es-meta{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:12px;color:var(--muted);align-items:center}
.es-prog{height:6px;border-radius:99px;background:var(--line2);overflow:hidden}.es-prog i{display:block;height:100%;background:var(--ok);border-radius:99px}
.es-list{display:flex;flex-direction:column;gap:8px}.es-list .es-card{flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:10px 14px}.es-list .es-card b{flex:1 1 220px}.es-list .es-prog{flex:0 0 90px}
.es-empty{padding:44px 20px;text-align:center;border:1px solid var(--line);border-radius:14px;background:var(--surface)}
.es-empty b{display:block;font-size:17px;margin-bottom:6px}.es-empty p{margin:0;color:var(--muted);font-size:13.5px}
.es-signer{display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--line2)}.es-signer:first-child{border-top:0}
.es-signer>svg{width:22px;height:22px;flex:none;color:var(--muted)}.es-signer.done>svg{color:var(--ok)}
.es-signer span{flex:1;min-width:0}.es-signer b{display:block;font-size:14px;overflow-wrap:anywhere}.es-signer small{display:block;color:var(--muted);font-size:12px;overflow-wrap:anywhere}
.es-signer img{height:38px;max-width:110px;background:#fff;border-radius:6px;border:1px solid var(--line2)}
.es-prev{display:flex;flex-direction:column;gap:10px}.es-prev canvas{width:100%;height:auto;border:1px solid var(--line);border-radius:8px;background:#fff;box-shadow:0 2px 10px rgba(15,23,42,.08)}
.es-hash{direction:ltr;text-align:start;word-break:break-all;font-size:11.5px;font-family:ui-monospace,Consolas,monospace}
.es-row{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr) auto;gap:6px;margin-bottom:6px}
.es-row input{height:36px;border:1px solid var(--line);background:var(--surface);border-radius:8px;padding-inline:10px;min-width:0}
.es-pad{border:1.5px dashed var(--line);border-radius:12px;background:#fff;touch-action:none;width:100%;height:190px;display:block;cursor:crosshair}
.es-padbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}
.es-saved{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface2)}
.es-saved img{height:70px;max-width:240px;background:#fff;border-radius:8px;border:1px solid var(--line2)}
.es-consent{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:10px;background:var(--accent-soft);font-size:13.5px;line-height:1.7}
.es-consent input{width:18px;height:18px;margin-top:4px;accent-color:var(--accent);flex:none}
.es-verify{padding:12px 14px;border-radius:12px;border:1px solid var(--line)}.es-verify.ok{background:var(--ok-soft);border-color:var(--ok)}.es-verify.bad{background:var(--crit-soft);border-color:var(--crit)}
.es-stage{position:relative;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff;cursor:crosshair;max-width:560px;margin-inline:auto}
.es-stage canvas{display:block;width:100%;height:auto}
.es-box{position:absolute;border:2px dashed var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent);border-radius:6px;font-size:11px;color:#0b3168;display:grid;place-items:center;text-align:center;padding:2px;pointer-events:none;overflow:hidden;line-height:1.3}
.es-box.stamp{border-color:#b0700a;background:rgba(176,112,10,.14);color:#6b4300;border-radius:50%}
.es-box.sel{border-style:solid;box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 30%,transparent)}
.es-stampimg{max-width:200px;max-height:200px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:6px}
.es-note{font-size:12.5px;color:var(--muted);line-height:1.8;margin:0}
@media (max-width:900px){.es-wrap{grid-template-columns:1fr}.es-side{position:static;order:2;flex-direction:row;flex-wrap:wrap}.es-side>.panel{flex:1 1 220px}.es-row{grid-template-columns:1fr 1fr}}
@media print{.es-side,.es-bar,.es-tools{display:none!important}.es-wrap{grid-template-columns:1fr}}
`;document.head.appendChild(st)})();

const ES={list:new Map(),src:{},loaded:false,err:'',subs:[],ui:{st:[],cat:[],mine:false,q:'',mode:'cards'},open:null,sig:null,stamp:null,keeper:false,people:new Map(),pages:new Map(),form:null};
S.esign=ES;
window.__esign=()=>[...ES.list.values()];
try{const m=localStorage.getItem('es_mode');if(m==='rows')ES.ui.mode='rows'}catch(e){}

/* ---------- time, digest, small helpers ---------- */
const tms=v=>{if(!v)return 0;if(typeof v.toMillis==='function')return v.toMillis();if(typeof v.seconds==='number')return v.seconds*1000;const t=Date.parse(v);return isNaN(t)?0:t};
const z2=n=>String(n).padStart(2,'0');
const fdt=v=>{const t=tms(v);if(!t)return '—';const d=new Date(t);return `${d.getFullYear()}/${z2(d.getMonth()+1)}/${z2(d.getDate())} ${z2(d.getHours())}:${z2(d.getMinutes())}`};
const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
const sha=async buf=>hex(await crypto.subtle.digest('SHA-256',buf));
const textDigest=(title,body)=>sha(new TextEncoder().encode(JSON.stringify([String(title||''),String(body||'')])));
const rnd=(n,abc)=>{const r=crypto.getRandomValues(new Uint8Array(n));let s='';r.forEach(b=>s+=abc[b%abc.length]);return s};
const newNo=()=>{const d=new Date();return 'ES-'+d.getFullYear()+z2(d.getMonth()+1)+z2(d.getDate())+'-'+rnd(4,'ABCDEFGHJKLMNPQRSTUVWXYZ23456789')};
const newCode=()=>rnd(10,'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
const normMail=v=>{v=String(v||'').trim().toLowerCase();if(v&&!v.includes('@')&&/^[a-z0-9]{3,30}$/.test(v))v+='@'+LOGIN_DOMAIN;return v};
const okMail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const shown=e=>String(e||'').replace('@'+LOGIN_DOMAIN,'');
const sigOf=(d,email)=>Object.values(d.sigs||{}).find(s=>s&&s.email===email)||null;
const isOwner=d=>d.createdBy===myMail();
const isSigner=d=>(d.signerEmails||[]).includes(myMail());
const awaitsMe=d=>eff(d)==='pending'&&isSigner(d)&&!(d.signedBy||[]).includes(myMail());
const canStamp=d=>ES.keeper&&d.status==='signed'&&!d.stamp;
const logAdd=(d,a,n)=>(d.log||[]).concat([{t:nowISO(),by:myMail(),name:(me()||{}).name||'',a,n:String(n||'').slice(0,300)}]).slice(-200);
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const loadImg=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('image'));i.src=src});
const toBlob=(c,type,q)=>new Promise(r=>c.toBlob(r,type||'image/png',q));
const FONT=()=>{try{return getComputedStyle(document.body).fontFamily||'sans-serif'}catch(e){return 'sans-serif'}};
const isRtl=s=>/[\u0600-\u06FF]/.test(s||'');

/* ---------- signature and stamp images ---------- */
/* turns the paper of a scanned signature or stamp transparent; ink keeps its colour (or becomes dark blue for signatures) */
function cleanInk(src,ink){const c=mk(src.width,src.height),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);
  const im=x.getImageData(0,0,c.width,c.height),p=im.data;let clear=0;for(let i=3;i<p.length;i+=4)if(p[i]<250)clear++;
  if(clear<p.length/4*0.02){for(let i=0;i<p.length;i+=4){const lum=Math.min(p[i],p[i+1],p[i+2]);const a=lum>=236?0:Math.min(255,(250-lum)*3.2);p[i+3]=a;if(ink&&a){p[i]=11;p[i+1]=42;p[i+2]=91}}x.putImageData(im,0,0)}
  return c}
function trimInk(c){const x=c.getContext('2d',{willReadFrequently:true}),d=x.getImageData(0,0,c.width,c.height).data;let l=c.width,t=c.height,r=-1,b=-1;
  for(let y=0;y<c.height;y++)for(let X=0;X<c.width;X++)if(d[(y*c.width+X)*4+3]>24){if(X<l)l=X;if(X>r)r=X;if(y<t)t=y;if(y>b)b=y}
  if(r<0)return null;const pad=6;l=Math.max(0,l-pad);t=Math.max(0,t-pad);r=Math.min(c.width-1,r+pad);b=Math.min(c.height-1,b+pad);
  const o=mk(r-l+1,b-t+1);o.getContext('2d').drawImage(c,l,t,o.width,o.height,0,0,o.width,o.height);return o}
function fitInto(c,maxW,maxH){const s=Math.min(1,maxW/c.width,maxH/c.height);if(s>=1)return c;const o=mk(c.width*s,c.height*s),x=o.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,o.width,o.height);return o}
function pngUnder(c,limit,maxW,maxH){let w=maxW,h=maxH,o=fitInto(c,w,h),u=o.toDataURL('image/png');let n=0;while(u.length>limit&&n++<6){w*=.8;h*=.8;o=fitInto(c,w,h);u=o.toDataURL('image/png')}return u.length<=limit?u:''}
async function fileToCanvas(file){const u=URL.createObjectURL(file);try{const i=await loadImg(u);const c=mk(i.naturalWidth||i.width,i.naturalHeight||i.height);c.getContext('2d').drawImage(i,0,0);return c}finally{setTimeout(()=>URL.revokeObjectURL(u),1500)}}

/* drawing pad: smooth pen with pointer events; get() returns the trimmed signature as a PNG data URL, or '' when empty */
function padHTML(id){return `<canvas class="es-pad" id="${id}" width="900" height="300" aria-label="${esc(tr('مساحة رسم التوقيع','Signature drawing area'))}"></canvas>
  <div class="es-padbar"><button type="button" class="btn sm" data-es="pad-clear" data-pad="${id}">${tr('مسح','Clear')}</button>
   <label class="btn sm" style="cursor:pointer">${IC.up}${tr('رفع صورة توقيع','Upload a signature image')}<input type="file" accept="image/png,image/jpeg,image/webp" data-es-pad-file="${id}" hidden></label>
   <span class="muted" style="font-size:12px">${tr('ارسم بالفأرة أو بالإصبع أو بقلم الشاشة.','Draw with the mouse, a finger or a stylus.')}</span></div>`}
const PADS=new Map();
function padInit(id){const c=document.getElementById(id);if(!c)return null;
  /* the drawing surface takes the shape of the box on screen (twice its size), so the saved signature keeps its proportions on a phone */
  const box=c.getBoundingClientRect();if(box.width>0&&box.height>0){c.width=Math.round(box.width*2);c.height=Math.round(box.height*2)}
  const x=c.getContext('2d');let down=false,last=null,dirty=false;
  x.lineCap='round';x.lineJoin='round';x.strokeStyle='#0b2a5b';x.lineWidth=4.4;
  const pos=e=>{const r=c.getBoundingClientRect();return {x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height}};
  c.addEventListener('pointerdown',e=>{e.preventDefault();down=true;last=pos(e);dirty=true;try{c.setPointerCapture(e.pointerId)}catch(_){}x.beginPath();x.arc(last.x,last.y,x.lineWidth/2,0,Math.PI*2);x.fillStyle='#0b2a5b';x.fill()});
  c.addEventListener('pointermove',e=>{if(!down)return;const p=pos(e),m={x:(last.x+p.x)/2,y:(last.y+p.y)/2};x.beginPath();x.moveTo(last.mx!=null?last.mx:last.x,last.my!=null?last.my:last.y);x.quadraticCurveTo(last.x,last.y,m.x,m.y);x.stroke();last={x:p.x,y:p.y,mx:m.x,my:m.y}});
  const up=()=>{down=false;last=null};c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);c.addEventListener('pointerleave',up);
  const api={clear(){x.clearRect(0,0,c.width,c.height);dirty=false},put(src){api.clear();const s=Math.min(c.width/src.width,c.height/src.height,1.6);const w=src.width*s,h=src.height*s;x.drawImage(src,(c.width-w)/2,(c.height-h)/2,w,h);dirty=true},
    get(){if(!dirty)return '';const t=trimInk(c);return t?pngUnder(t,48000,600,240):''}};
  PADS.set(id,api);return api}
document.addEventListener('change',async e=>{const f=e.target&&e.target.dataset&&e.target.dataset.esPadFile;if(!f)return;const file=e.target.files&&e.target.files[0];if(!file)return;
  try{const t=trimInk(cleanInk(await fileToCanvas(file),true));if(!t){say(tr('الصورة فارغة','The image is empty'));return}const p=PADS.get(f);p&&p.put(t)}catch(err){say(tr('تعذّرت قراءة الصورة','Could not read the image'))}e.target.value=''});

/* ---------- data ---------- */
function rebuild(){const m=new Map();Object.values(ES.src).forEach(s=>s.forEach((d,id)=>m.set(id,d)));ES.list=m}
function apply(qs,key){const s=new Map();qs.forEach(d=>s.set(d.id,Object.assign({id:d.id},d.data())));ES.src[key]=s;rebuild();ES.loaded=true;ES.err='';refresh()}
async function start(){
  await window.appRuntime.use('db');const m=me(),fs=FS();if(!m||!fs)return;
  ES.subs.forEach(u=>u());ES.subs=[];ES.src={};
  const col=fs.collection('esign'),onErr=e=>{console.warn('esign',e);ES.loaded=true;ES.err=(e&&(e.code||e.message))||'';refresh()};
  if(isAdmin())ES.subs.push(col.onSnapshot(qs=>apply(qs,'all'),onErr));
  else{ES.subs.push(col.where('createdBy','==',m.email).onSnapshot(qs=>apply(qs,'own'),onErr));
    ES.subs.push(col.where('signerEmails','array-contains',m.email).onSnapshot(qs=>apply(qs,'signer'),onErr))}
  ES.subs.push(fs.collection('esign_sig').doc(m.email).onSnapshot(d=>{ES.sig=d.exists?d.data():null;refresh()},()=>{}));
  let keeperSub=null;
  ES.subs.push(fs.collection('esign_cfg').doc('stamp').onSnapshot(d=>{ES.stamp=d.exists?d.data():null;const k=isAdmin()||((ES.stamp&&ES.stamp.keepers)||[]).includes(m.email);
    if(k&&!ES.keeper&&!isAdmin()&&!keeperSub){keeperSub=col.where('status','==','signed').onSnapshot(qs=>apply(qs,'keeper'),()=>{});ES.subs.push(keeperSub)}
    ES.keeper=k;refresh()},()=>{ES.stamp=null;ES.keeper=isAdmin();refresh()}));
  if(isAdmin())fs.collection('roles').get().then(qs=>{qs.forEach(d=>ES.people.set(d.id,(d.data()||{}).name||''));}).catch(()=>{});
  try{if(localStorage.getItem('cm_view')==='esign'&&S.view!=='esign')go('esign')}catch(e){}
}
const refresh=debounce(()=>{renderNav();
  const ae=document.activeElement,typing=ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&(ae.closest('.drawer')||ae.id==='es-q');
  if(S.view==='esign'&&!dlg.open&&!typing)render();
  if(ES.open&&document.querySelector('.drawer[data-es-doc]')&&!dlg.open){if(ES.list.has(ES.open))openDoc(ES.open,true);else closeDrawer()}
},120);

/* ---------- navigation ---------- */
const sIdx=VIEWS.findIndex(v=>v.id==='settings');
VIEWS.splice(sIdx<0?VIEWS.length:sIdx,0,{id:'esign',label:'التوقيع الإلكتروني',icon:'esign',group:'مشترك',count:()=>[...ES.list.values()].filter(awaitsMe).length||''});
const __render=render;
render=function(){
  if(S.view!=='esign')return __render();
  recompute();document.getElementById('view').innerHTML=dbBanner()+viewEsign();
};

/* ---------- page ---------- */
function filtered(){const u=ES.ui,q=norm(u.q);let rows=[...ES.list.values()];
  if(u.st.length)rows=rows.filter(d=>u.st.includes(eff(d)));
  if(u.cat.length)rows=rows.filter(d=>u.cat.includes(d.cat||''));
  if(u.mine)rows=rows.filter(awaitsMe);
  if(q)rows=rows.filter(d=>norm([d.title,d.no,d.code,d.by,catName(d.cat),(d.signers||[]).map(s=>s.name+' '+s.email).join(' ')].join(' ')).includes(q));
  rows.sort((a,b)=>(awaitsMe(b)-awaitsMe(a))||String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));return rows}
function cardHTML(d){const n=(d.signerEmails||[]).length,k=(d.signedBy||[]).length,st=eff(d);
  return `<button type="button" class="es-card${awaitsMe(d)?' mine':''}" data-es-open="${esc(d.id)}">
   <span class="es-meta">${stPill(st)}${d.stamp?`<span class="pill p-info">${esc(tr('مختوم','Stamped'))}</span>`:''}${awaitsMe(d)?`<span class="pill p-fl">${esc(tr('بانتظار توقيعي','Awaiting my signature'))}</span>`:''}</span>
   <b dir="auto">${esc(d.title||'')}</b><span class="es-no">${esc(d.no||'')}</span>
   <span class="es-prog" title="${k} / ${n}"><i style="width:${n?Math.round(k/n*100):0}%"></i></span>
   <span class="es-meta"><span>${esc(tr(`وقّع ${k} من ${n}`,`${k} of ${n} signed`))}</span><span>${esc(catName(d.cat))}</span><span class="num">${esc(fd(String(d.createdAt||'').slice(0,10)))}</span>${d.expires&&(st==='pending'||st==='expired')?`<span>${esc(tr('ينتهي','Expires'))} <span class="num">${esc(fd(d.expires))}</span></span>`:''}</span></button>`}
function viewEsign(){const all=[...ES.list.values()],u=ES.ui,rows=filtered();
  const cnt=k=>all.filter(d=>eff(d)===k).length,ccnt=k=>all.filter(d=>(d.cat||'')===k).length,w=canWrite();
  const box=(grp,val,label,n,on)=>`<label><input type="checkbox" data-es-f="${grp}" value="${esc(val)}" ${on?'checked':''}>${esc(label)}<span class="k">${n}</span></label>`;
  const side=`<aside class="es-side" aria-label="${esc(tr('تصفية المستندات','Filter documents'))}">
    <div class="panel"><h4>${IC.rows}${tr('الحالة','Status')}</h4>${box('st','',tr('الكل','All'),all.length,!u.st.length)}${Object.keys(STATUS).map(k=>box('st',k,tr(STATUS[k][0],STATUS[k][1]),cnt(k),u.st.includes(k))).join('')}</div>
    <div class="panel"><h4>${IC.pin}${tr('التصنيفات','Categories')}</h4>${box('cat','',tr('كل التصنيفات','All categories'),all.length,!u.cat.length)}${CATS.map(c=>box('cat',c[0],tr(c[1],c[2]),ccnt(c[0]),u.cat.includes(c[0]))).join('')}</div>
    <div class="panel"><h4>${IC.pen}${tr('خاص بي','Mine')}</h4>${box('mine','1',tr('بانتظار توقيعي','Awaiting my signature'),all.filter(awaitsMe).length,u.mine)}</div></aside>`;
  const empty=!ES.loaded?`<div class="es-empty"><p>${tr('جارٍ تحميل المستندات…','Loading documents…')}</p></div>`
    :!all.length?`<div class="es-empty"><b>${tr('لا مستندات بعد','No documents yet')}</b><p>${w?tr('ارفع ملف PDF أو صورة، أو اكتب نص المستند، ثم حدد الموقّعين وأماكن التوقيع.','Upload a PDF or an image, or type the document text, then choose the signers and where they sign.'):tr('ستظهر هنا المستندات التي يُطلب منك توقيعها.','Documents sent to you for signature will appear here.')}</p></div>`
    :`<div class="es-empty"><b>${tr('لا نتائج','No results')}</b><p>${tr('غيّر التصفية أو عبارة البحث.','Change the filters or the search text.')}</p></div>`;
  return `<div class="page-head"><div><h2>${tr('التوقيع الإلكتروني','Electronic signature')}</h2><p>${tr('أرسل المستندات للتوقيع داخل الشركة، وتابع من وقّع ومتى، ونزّل النسخة الموقعة والمختومة مع شهادة الإتمام.','Send documents for signature inside the company, follow who signed and when, and download the signed and stamped copy with its completion certificate.')}</p></div>
   <div class="toolbar es-tools">${w?`<button type="button" class="btn primary" data-es="new-file">${IC.up}${tr('رفع مستند وتوقيعه','Upload a document to sign')}</button><button type="button" class="btn" data-es="new-text">${IC.write}${tr('كتابة مستند للتوقيع','Write a document to sign')}</button>`:''}
    <button type="button" class="btn" data-es="my-sig">${IC.pen}${tr('توقيعي','My signature')}</button>
    <button type="button" class="btn" data-es="stamp-cfg">${IC.stamp}${tr('ختم الشركة','Company stamp')}</button>
    <button type="button" class="btn" data-es="verify">${IC.shield}${tr('التحقق من مستند','Verify a document')}</button>
    <button type="button" class="btn" data-es="print">${IC.print}${tr('طباعة','Print')}</button></div></div>
  ${ES.err?`<div class="banner">${esc(tr('تعذّر تحميل مستندات التوقيع. إن استمر ذلك فاطلب من مدير النظام نشر قواعد الأمان الجديدة.','Could not load the signature documents. If this continues, ask the administrator to publish the new security rules.'))}</div>`:''}
  <div class="es-wrap">${side}<div><div class="es-bar"><div class="grow">${I.search}<input type="search" id="es-q" value="${esc(u.q)}" placeholder="${esc(tr('بحث بالعنوان أو الرقم أو اسم الموقّع…','Search by title, number or signer…'))}" aria-label="${esc(tr('بحث في المستندات','Search documents'))}"></div>
     <span class="es-count">${rows.length} / ${all.length}</span>
     <div class="seg" role="tablist"><button type="button" data-es="mode" data-m="cards" aria-selected="${u.mode==='cards'}" title="${esc(tr('بطاقات','Cards'))}" aria-label="${esc(tr('بطاقات','Cards'))}">${IC.cards.replace('<svg','<svg style="width:17px;height:17px;vertical-align:middle"')}</button><button type="button" data-es="mode" data-m="rows" aria-selected="${u.mode==='rows'}" title="${esc(tr('قائمة','List'))}" aria-label="${esc(tr('قائمة','List'))}">${IC.rows.replace('<svg','<svg style="width:17px;height:17px;vertical-align:middle"')}</button></div></div>
    ${rows.length?`<div class="${u.mode==='rows'?'es-list':'es-grid'}">${pg('esign',rows).map(cardHTML).join('')}</div>${pgMore('esign',rows)}`:empty}</div></div>`}

/* ---------- pages of a document, drawn on canvases ---------- */
function wrapLines(x,text,maxW){const out=[];String(text||'').split(/\r?\n/).forEach(par=>{if(!par.trim()){out.push('');return}let line='';par.split(/\s+/).forEach(w=>{const t=line?line+' '+w:w;if(line&&x.measureText(t).width>maxW){out.push(line);line=w}else line=t});
    while(x.measureText(line).width>maxW&&line.length>4){let n=line.length;while(n>1&&x.measureText(line.slice(0,n)).width>maxW)n--;out.push(line.slice(0,n));line=line.slice(n)}out.push(line)});return out}
function layout(d){const n=(d.signers||[]).length,rows=Math.max(1,Math.ceil(n/3)),y0=Math.max(.3,.955-rows*.108);return {rows,y0,textEnd:y0-.16}}
/* where a signer's box goes: the place chosen by the sender, or a tidy row at the bottom of the last page */
function posOf(d,i,nPages){const s=(d.signers||[])[i]||{};if(typeof s.p==='number'&&s.p>=0&&s.p<nPages&&typeof s.x==='number')return {p:s.p,x:s.x,y:s.y};
  const L=layout(d),row=Math.floor(i/3),col=i%3;return {p:nPages-1,x:.70-col*.31,y:L.y0+row*.108}}
function stampPos(d,nPages){const s=d.stampPos;if(s&&typeof s.p==='number'&&s.p>=0&&s.p<nPages)return s;return {p:nPages-1,x:.07,y:layout(d).y0-.155}}
const BOX={w:.25,h:.062,stamp:.19};
async function textPages(d){const pages=[],M=120,font=FONT();let c,x,y;let logo=null;try{logo=await loadImg('icons/logo.webp')}catch(e){}
  const page=()=>{c=mk(PW,PH);x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,PW,PH);x.fillStyle='#111';x.textBaseline='alphabetic';pages.push(c);y=M};
  page();if(logo){const h=120,w=logo.width*h/logo.height;x.drawImage(logo,(PW-w)/2,60,w,h);y=220}
  x.font='700 40px '+font;x.textAlign='center';x.direction=isRtl(d.title)?'rtl':'ltr';wrapLines(x,d.title,PW-2*M).forEach(l=>{x.fillText(l,PW/2,y+40);y+=60});
  x.font='500 22px '+font;x.fillStyle='#555';x.direction='ltr';x.fillText((d.no||'')+'   ·   '+fdt(d.createdAt).slice(0,10),PW/2,y+26);y+=58;
  x.strokeStyle='#c9d2de';x.lineWidth=2;x.beginPath();x.moveTo(M,y);x.lineTo(PW-M,y);x.stroke();y+=44;
  const LH=50,lim=()=>PH-M;x.fillStyle='#111';
  const set=()=>{x.font='500 28px '+font;x.fillStyle='#111'};set();
  wrapLines(x,d.body,PW-2*M).forEach(l=>{if(y+LH>lim()){page();set()}const r=isRtl(l);x.direction=r?'rtl':'ltr';x.textAlign=r?'right':'left';if(l)x.fillText(l,r?PW-M:M,y+34);y+=LH});
  if(y>PH*layout(d).textEnd)page();return pages}
async function filePages(d){const io=IO();if(!io)throw new Error('attach');const blob=await io.getBlob(d.file);
  if(/pdf/i.test(d.file.type||'')||/\.pdf$/i.test(d.file.name||'')){const lib=await io.pdfjs();const pdf=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;const out=[];
    for(let i=1;i<=Math.min(pdf.numPages,MAX_PAGES);i++){const pg=await pdf.getPage(i),v0=pg.getViewport({scale:1}),vp=pg.getViewport({scale:PW/v0.width});const c=mk(vp.width,vp.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await pg.render({canvasContext:x,viewport:vp}).promise;out.push(c)}
    return out}
  const u=URL.createObjectURL(blob);try{const i=await loadImg(u);const s=Math.min(1,1654/(i.naturalWidth||i.width));const c=mk((i.naturalWidth||i.width)*s,(i.naturalHeight||i.height)*s),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.drawImage(i,0,0,c.width,c.height);return [c]}finally{setTimeout(()=>URL.revokeObjectURL(u),1500)}}
async function basePages(d){const key=d.id+'|'+(d.hash||'')+'|'+(d.kind==='text'?(d.signers||[]).length:'');if(ES.pages.has(key))return ES.pages.get(key);
  const p=d.kind==='text'?await textPages(d):await filePages(d);if(ES.pages.size>6)ES.pages.delete(ES.pages.keys().next().value);ES.pages.set(key,p);return p}
/* the pages with every signature, the stamp, and (optionally) dashed boxes where signatures are still awaited */
async function compose(d,opt){opt=opt||{};const base=await basePages(d),font=FONT(),n=base.length;
  const out=base.map(b=>{const c=mk(b.width,b.height);c.getContext('2d').drawImage(b,0,0);return c});
  for(let i=0;i<(d.signers||[]).length;i++){const s=d.signers[i],g=sigOf(d,s.email),po=posOf(d,i,n),c=out[po.p],x=c.getContext('2d');const w=BOX.w*c.width,h=BOX.h*c.height,X=po.x*c.width,Y=po.y*c.height;
    if(g&&g.img){try{const im=await loadImg(g.img);const k=Math.min(w/im.width,h/im.height),iw=im.width*k,ih=im.height*k;x.drawImage(im,X+(w-iw)/2,Y+(h-ih),iw,ih)}catch(e){}}
    else if(opt.placeholders){x.save();x.setLineDash([10,7]);x.strokeStyle='#0063ad';x.lineWidth=2.5;x.strokeRect(X,Y,w,h);x.restore()}else continue;
    x.save();x.strokeStyle='#33475f';x.lineWidth=1.6;x.beginPath();x.moveTo(X,Y+h+6);x.lineTo(X+w,Y+h+6);x.stroke();
    x.fillStyle='#111';x.textAlign='center';x.textBaseline='alphabetic';const f=Math.round(c.width*.0155);x.font='700 '+f+'px '+font;x.direction=isRtl(s.name)?'rtl':'ltr';x.fillText(String(s.name||shown(s.email)).slice(0,42),X+w/2,Y+h+6+f*1.35,w*1.15);
    x.font='500 '+Math.round(f*.86)+'px '+font;x.fillStyle='#444';const t2=(g&&g.title)||s.title||'';if(t2){x.direction=isRtl(t2)?'rtl':'ltr';x.fillText(String(t2).slice(0,48),X+w/2,Y+h+6+f*2.55,w*1.15)}
    x.direction='ltr';x.fillText(g?fdt(g.at||g.ts):tr('بانتظار التوقيع','Awaiting signature'),X+w/2,Y+h+6+f*(t2?3.7:2.55),w*1.15);x.restore()}
  const sp=stampPos(d,n);
  if(d.stamp&&d.stamp.img){try{const im=await loadImg(d.stamp.img),c=out[sp.p],x=c.getContext('2d'),w=BOX.stamp*c.width,h=w*im.height/im.width;x.save();x.globalAlpha=.9;x.translate(sp.x*c.width+w/2,sp.y*c.height+h/2);x.rotate(-8*Math.PI/180);x.drawImage(im,-w/2,-h/2,w,h);x.restore()}catch(e){}}
  else if(opt.placeholders&&d.stampPos){const c=out[sp.p],x=c.getContext('2d'),w=BOX.stamp*c.width;x.save();x.setLineDash([10,7]);x.strokeStyle='#b0700a';x.lineWidth=2.5;x.beginPath();x.arc(sp.x*c.width+w/2,sp.y*c.height+w/2,w/2,0,Math.PI*2);x.stroke();x.restore()}
  if(opt.footer)out.forEach((c,i)=>{const x=c.getContext('2d'),f=Math.round(c.width*.0118);x.save();x.font='500 '+f+'px '+font;x.fillStyle='#5b6b80';x.textAlign='center';x.direction='ltr';
    x.fillText(`${d.no||''} · ${tr('رمز التحقق','Verification code')} ${d.code||''} · SHA-256 ${(d.hash||'').slice(0,16)}… · ${i+1}/${n}`,c.width/2,c.height-f*1.1);x.restore()});
  return out}
/* completion certificate: who signed, when (server time), how the identity was confirmed, and the document digest */
function certificate(d){const c=mk(PW,PH),x=c.getContext('2d'),font=FONT(),M=110;x.fillStyle='#fff';x.fillRect(0,0,PW,PH);x.strokeStyle='#0b3168';x.lineWidth=5;x.strokeRect(46,46,PW-92,PH-92);x.lineWidth=1.5;x.strokeRect(58,58,PW-116,PH-116);
  let y=170;const rtl=!EN();x.textBaseline='alphabetic';x.fillStyle='#0b3168';x.textAlign='center';x.direction=rtl?'rtl':'ltr';x.font='700 44px '+font;x.fillText(tr('شهادة إتمام التوقيع الإلكتروني','Electronic signature completion certificate'),PW/2,y);y+=50;
  x.font='500 24px '+font;x.fillStyle='#55677f';x.fillText(tr('منظومة الإدارة العامة للمبيعات والشؤون التجارية — شركة البريقة لتسويق النفط','General Administration for Sales and Commercial Affairs — Brega Petroleum Marketing Company'),PW/2,y);y+=60;
  const row=(k,v,mono)=>{x.font='700 24px '+font;x.fillStyle='#55677f';x.direction=rtl?'rtl':'ltr';x.textAlign=rtl?'right':'left';x.fillText(k,rtl?PW-M:M,y);
    x.font=(mono?'500 21px ui-monospace,Consolas,monospace':'500 25px '+font);x.fillStyle='#111';const lines=wrapLines(x,String(v||'—'),PW-2*M-250);lines.forEach((l,i)=>{const r=!mono&&isRtl(l);x.direction=r?'rtl':'ltr';x.textAlign=rtl?'right':'left';x.fillText(l,rtl?PW-M-250:M+250,y+i*34)});y+=Math.max(1,lines.length)*34+14};
  row(tr('عنوان المستند','Document'),d.title);row(tr('رقم المستند','Number'),d.no,true);row(tr('رمز التحقق','Verification code'),d.code,true);row(tr('التصنيف','Category'),catName(d.cat));
  row(tr('أرسله','Sent by'),(d.by||'')+' · '+shown(d.createdBy));row(tr('تاريخ الإرسال','Sent at'),fdt(d.sentAt||d.createdAt),true);row(tr('الحالة','Status'),tr(STATUS[eff(d)][0],STATUS[eff(d)][1]));
  row(tr('بصمة المستند','Document digest'),'SHA-256 '+(d.hash||''),true);
  y+=10;x.strokeStyle='#c9d2de';x.lineWidth=2;x.beginPath();x.moveTo(M,y);x.lineTo(PW-M,y);x.stroke();y+=50;
  x.font='700 28px '+font;x.fillStyle='#0b3168';x.direction=rtl?'rtl':'ltr';x.textAlign=rtl?'right':'left';x.fillText(tr('الموقّعون','Signers'),rtl?PW-M:M,y);y+=44;
  (d.signers||[]).forEach((s,i)=>{const g=sigOf(d,s.email);if(y>PH-330)return;x.font='700 24px '+font;x.fillStyle='#111';x.direction=isRtl(s.name)?'rtl':'ltr';x.textAlign=rtl?'right':'left';x.fillText((i+1)+'. '+String(s.name||shown(s.email)).slice(0,60)+((g&&g.title)||s.title?' — '+String((g&&g.title)||s.title).slice(0,50):''),rtl?PW-M:M,y);y+=32;
    x.font='500 21px '+font;x.fillStyle='#444';x.direction='ltr';x.fillText(shown(s.email)+'   ·   '+(g?fdt(g.at||g.ts)+'   ·   '+(g.method==='google'?tr('تأكيد الهوية بحساب Google','identity confirmed with Google'):tr('تأكيد الهوية بكلمة المرور','identity confirmed with the password')):tr('لم يوقّع','not signed')),rtl?PW-M:M,y);y+=44});
  if(d.stamp){x.font='700 24px '+font;x.fillStyle='#111';x.direction=rtl?'rtl':'ltr';x.fillText(tr('ختم الشركة','Company stamp')+': '+(d.stamp.name||shown(d.stamp.by))+' · \u2066'+fdt(d.stamp.at||d.stamp.ts)+'\u2069',rtl?PW-M:M,y);y+=44}
  x.font='500 21px '+font;x.fillStyle='#55677f';x.direction=rtl?'rtl':'ltr';x.textAlign=rtl?'right':'left';y=Math.max(y+20,PH-290);
  wrapLines(x,tr('أوقات التوقيع من خادم المنظومة ولا يحددها جهاز الموقّع. كل توقيع مرتبط ببصمة SHA-256 للمستند وقت التوقيع، وأي تغيير في المستند بعد ذلك يُظهره زر «التحقق من مستند» داخل المنظومة. هذه الشهادة تثبت الاعتماد الداخلي في الشركة وليست توقيعًا رقميًا بشهادة من جهة تصديق معتمدة.','Signing times come from the system server, not from the signer’s device. Each signature is bound to the SHA-256 digest of the document at signing time; any later change is shown by «Verify a document» in the system. This certificate records internal approval in the company and is not a certificate-based digital signature from an accredited authority.'),PW-2*M).forEach(l=>{x.fillText(l,rtl?PW-M:M,y);y+=32});
  return c}
async function signedPdf(d){const io=IO();const pages=(await compose(d,{footer:true})).concat([certificate(d)]);const out=[];
  for(const c of pages){const b=await toBlob(c,'image/jpeg',.9);out.push({w:c.width,h:c.height,u8:new Uint8Array(await b.arrayBuffer())})}
  return io.makePDF(out,(d.title||'')+' — '+(d.no||''))}

/* ---------- document drawer ---------- */
const LOGTXT={create:['أُنشئ المستند','Document created'],send:['أُرسل للتوقيع','Sent for signature'],sign:['وقّع','Signed'],reject:['رفض التوقيع','Declined to sign'],stamp:['وُضع ختم الشركة','Company stamp applied'],cancel:['أُلغي','Cancelled'],edit:['عُدّلت المسودة','Draft edited'],place:['حُددت أماكن التوقيع','Signature places set']};
function openDoc(id,keep){const d=ES.list.get(id);if(!d)return;ES.open=id;const st=eff(d),own=isOwner(d)||isAdmin(),w=canWrite();
  const signers=(d.signers||[]).map(s=>{const g=sigOf(d,s.email);return `<div class="es-signer${g?' done':''}">${g?IC.ok:IC.wait}<span><b dir="auto">${esc(s.name||shown(s.email))}</b><small dir="auto">${esc([s.title,shown(s.email)].filter(Boolean).join(' · '))}</small><small>${g?esc(tr('وقّع في','Signed at')+' ')+`<span class="num">${esc(fdt(g.at||g.ts))}</span>`:esc(tr('لم يوقّع بعد','Not signed yet'))}</small></span>${g&&g.img?`<img src="${esc(g.img)}" alt="${esc(tr('توقيع','Signature of')+' '+(s.name||''))}">`:''}</div>`}).join('');
  const pend=(d.signers||[]).filter(s=>!sigOf(d,s.email)&&s.email!==myMail()&&!s.email.endsWith('@'+LOGIN_DOMAIN));
  const remind=st==='pending'&&own&&pend.length?`<a class="btn sm" href="${esc('mailto:?bcc='+pend.map(s=>encodeURIComponent(s.email)).join(',')+'&subject='+encodeURIComponent(tr('مستند بانتظار توقيعك','Document awaiting your signature')+': '+d.title)+'&body='+encodeURIComponent(tr('يوجد مستند بانتظار توقيعك في منظومة الإدارة العامة للمبيعات والشؤون التجارية','A document is awaiting your signature in the system')+':\n'+d.title+' ('+d.no+')\n'+location.origin+location.pathname))}">${IC.mail}${tr('تذكير بالبريد','Remind by e-mail')}</a>`:'';
  const acts=[awaitsMe(d)?`<button type="button" class="btn primary" data-es="sign" data-id="${esc(id)}">${IC.pen}${tr('وقّع الآن','Sign now')}</button><button type="button" class="btn danger" data-es="reject" data-id="${esc(id)}">${tr('رفض التوقيع','Decline')}</button>`:'',
    canStamp(d)?`<button type="button" class="btn primary" data-es="stamp" data-id="${esc(id)}">${IC.stamp}${tr('وضع ختم الشركة','Apply the company stamp')}</button>`:'',
    st==='draft'&&isOwner(d)&&w?`<button type="button" class="btn primary" data-es="send" data-id="${esc(id)}">${tr('إرسال للتوقيع','Send for signature')}</button><button type="button" class="btn" data-es="place" data-id="${esc(id)}">${IC.pin}${tr('أماكن التوقيع والختم','Signature & stamp places')}</button><button type="button" class="btn" data-es="edit" data-id="${esc(id)}">${I.edit}${tr('تعديل','Edit')}</button>`:'',
    st!=='draft'?`<button type="button" class="btn" data-es="pdf" data-id="${esc(id)}">${IC.dl}${d.status==='signed'?tr('تنزيل النسخة الموقعة مع الشهادة','Download the signed copy with certificate'):tr('تنزيل النسخة الحالية','Download the current copy')}</button>`:'',
    d.kind==='file'?`<button type="button" class="btn" data-es="orig" data-id="${esc(id)}">${IC.dl}${tr('الملف الأصلي','Original file')}</button>`:'',
    st!=='draft'?`<button type="button" class="btn" data-es="check" data-id="${esc(id)}">${IC.shield}${tr('التحقق من السلامة','Check integrity')}</button>`:'',remind,
    d.status==='pending'&&own&&(w||isAdmin())?`<button type="button" class="btn danger" data-es="cancel" data-id="${esc(id)}">${tr('إلغاء المستند','Cancel document')}</button>`:'',
    (st==='draft'&&isOwner(d)&&w)||isAdmin()?`<button type="button" class="btn ghost danger" data-es="del" data-id="${esc(id)}">${tr('حذف','Delete')}</button>`:''].filter(Boolean).join('');
  const log=(d.log||[]).slice().reverse().map(l=>`<div class="es-signer"><span><b>${esc(tr(...(LOGTXT[l.a]||[l.a,l.a])))}${l.n?' · '+esc(l.n):''}</b><small>${esc(l.name||shown(l.by))} · <span class="num">${esc(fdt(l.t))}</span></small></span></div>`).join('');
  const head=`<div><h3 dir="auto">${esc(d.title||'')}</h3><div class="sub">${stPill(st)}${d.stamp?`<span class="pill p-info">${esc(tr('مختوم','Stamped'))}</span>`:''}<span class="num" dir="ltr">${esc(d.no||'')}</span></div></div><button class="iconbtn" data-act="close-drawer" style="margin-inline-start:auto" aria-label="${esc(tr('إغلاق','Close'))}">${I.close}</button>`;
  const body=`${acts?`<div class="toolbar">${acts}</div>`:''}
   ${d.reject?`<div class="banner">${esc(tr('رفض التوقيع','Declined by'))}: ${esc(d.reject.name||shown(d.reject.by))} · ${esc(fdt(d.reject.at||d.reject.ts))}${d.reject.reason?' — '+esc(d.reject.reason):''}</div>`:''}
   <dl class="dl"><div><dt>${tr('التصنيف','Category')}</dt><dd>${esc(catName(d.cat))}</dd></div><div><dt>${tr('أرسله','Sent by')}</dt><dd dir="auto">${esc(d.by||shown(d.createdBy))}</dd></div>
    <div><dt>${tr('أُنشئ في','Created')}</dt><dd class="num">${esc(fdt(d.createdAt))}</dd></div><div><dt>${tr('ينتهي في','Expires')}</dt><dd class="num">${d.expires?esc(fd(d.expires)):'—'}</dd></div>
    <div><dt>${tr('رمز التحقق','Verification code')}</dt><dd class="num" dir="ltr">${esc(d.code||'—')}</dd></div><div><dt>${tr('ختم الشركة','Company stamp')}</dt><dd>${d.stamp?esc((d.stamp.name||shown(d.stamp.by))+' · '+fdt(d.stamp.at||d.stamp.ts)):esc(tr('لم يوضع','Not applied'))}</dd></div>
    <div class="full"><dt>${tr('بصمة المستند (SHA-256)','Document digest (SHA-256)')}</dt><dd class="es-hash">${esc(d.hash||'—')}</dd></div></dl>
   <div class="panel"><h3 class="section-title">${IC.pen} ${tr('الموقّعون','Signers')} <span class="muted" style="font-weight:500">${(d.signedBy||[]).length} / ${(d.signerEmails||[]).length}</span></h3>${signers||`<p class="es-note">${tr('لم يُحدد موقّعون بعد.','No signers yet.')}</p>`}</div>
   <div class="panel"><h3 class="section-title">${IC.write} ${tr('المستند','Document')}</h3><div class="es-prev" id="es-prev"><p class="es-note">${tr('جارٍ تجهيز المعاينة…','Preparing the preview…')}</p></div></div>
   <div class="panel"><h3 class="section-title">${IC.rows} ${tr('سجل المستند','Document log')}</h3>${log||'—'}</div>`;
  const old=document.querySelector('.drawer[data-es-doc] .drawer-body'),top=keep&&old?old.scrollTop:0;
  drawer(head,body);const dr=document.querySelector('#drawer-root .drawer');if(dr){dr.dataset.esDoc=id;if(top)dr.querySelector('.drawer-body').scrollTop=top}
  preview(d)}
let prevSeq=0;
async function preview(d){const my=++prevSeq;try{const pages=await compose(d,{placeholders:true});const box=document.getElementById('es-prev');if(!box||my!==prevSeq)return;box.innerHTML='';pages.forEach((c,i)=>{c.setAttribute('role','img');c.setAttribute('aria-label',tr('صفحة','Page')+' '+(i+1));box.appendChild(c)})}
  catch(e){console.warn('esign preview',e);const box=document.getElementById('es-prev');if(box&&my===prevSeq)box.innerHTML=`<p class="es-note">${esc(tr('تعذّر عرض المعاينة. نزّل الملف الأصلي لقراءته.','Could not show the preview. Download the original file to read it.'))}</p>`}}

/* ---------- new document / edit draft ---------- */
function signerRows(){const F=ES.form;return F.signers.map((s,i)=>`<div class="es-row"><input data-es-sg="email" data-i="${i}" dir="ltr" list="es-people" autocomplete="off" placeholder="${esc(tr('البريد أو اسم المستخدم','E-mail or user name'))}" aria-label="${esc(tr('بريد الموقّع','Signer e-mail')+' '+(i+1))}" value="${esc(shown(s.email))}">
   <input data-es-sg="name" data-i="${i}" placeholder="${esc(tr('الاسم','Name'))}" aria-label="${esc(tr('اسم الموقّع','Signer name')+' '+(i+1))}" value="${esc(s.name)}"><input data-es-sg="title" data-i="${i}" placeholder="${esc(tr('الصفة','Job title'))}" aria-label="${esc(tr('صفة الموقّع','Signer title')+' '+(i+1))}" value="${esc(s.title)}">
   <button type="button" class="btn sm ghost danger" data-es="sg-rm" data-i="${i}" aria-label="${esc(tr('إزالة الموقّع','Remove signer'))}">${I.close}</button></div>`).join('')}
function formDoc(kind,d){const m=me()||{};ES.form={kind,id:d?d.id:'',signers:d?(d.signers||[]).map(s=>({email:s.email,name:s.name||'',title:s.title||'',p:s.p,x:s.x,y:s.y})):[]};
  const known=new Map(ES.people);ES.list.forEach(x=>(x.signers||[]).forEach(s=>{if(!known.get(s.email))known.set(s.email,s.name||'')}));
  const isNew=!d;
  modal(isNew?(kind==='file'?tr('رفع مستند وتوقيعه','Upload a document to sign'):tr('كتابة مستند للتوقيع','Write a document to sign')):tr('تعديل المسودة','Edit draft'),
  `<div class="grid2"><div class="field full"><label for="es-title">${tr('عنوان المستند','Document title')} <span class="req">*</span></label><input id="es-title" maxlength="300" value="${esc(d?d.title:'')}" required></div>
    <div class="field"><label for="es-cat">${tr('التصنيف','Category')}</label><select id="es-cat"><option value="">${tr('بلا تصنيف','Uncategorized')}</option>${CATS.map(c=>`<option value="${c[0]}" ${d&&d.cat===c[0]?'selected':''}>${esc(tr(c[1],c[2]))}</option>`).join('')}</select></div>
    <div class="field"><label for="es-exp">${tr('آخر موعد للتوقيع (اختياري)','Sign by (optional)')}</label><input id="es-exp" type="date" min="${iso(new Date())}" value="${esc(d?d.expires||'':'')}"></div>
    ${kind==='file'?(isNew?`<div class="field full"><label for="es-file">${tr('الملف (PDF أو صورة، حتى 15 ميغابايت)','File (PDF or image, up to 15 MB)')} <span class="req">*</span></label><input id="es-file" type="file" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp" style="height:auto;padding:7px 10px"></div>`
       :`<div class="field full"><label>${tr('الملف','File')}</label><div class="hint" dir="auto">${esc(d.file&&d.file.name||'')} — ${tr('لا يُستبدل الملف بعد رفعه. لاستعمال ملف آخر احذف المسودة وأنشئ مستندًا جديدًا.','The file cannot be replaced after upload. To use another file, delete the draft and create a new document.')}</div></div>`)
     :`<div class="field full"><label for="es-body">${tr('نص المستند','Document text')} <span class="req">*</span></label><textarea id="es-body" rows="10" maxlength="20000" dir="auto">${esc(d?d.body:'')}</textarea></div>`}
    <div class="field full"><label>${tr('الموقّعون (حتى 12)','Signers (up to 12)')} <span class="req">*</span></label><div id="es-signers">${signerRows()}</div>
     <div class="toolbar"><button type="button" class="btn sm" data-es="sg-add">${I.plus}${tr('إضافة موقّع','Add signer')}</button><button type="button" class="btn sm" data-es="sg-me">${tr('أضف نفسي','Add myself')}</button></div>
     <datalist id="es-people">${[...known.entries()].map(([e,n])=>`<option value="${esc(shown(e))}">${esc(n)}</option>`).join('')}</datalist>
     <div class="hint">${tr('يوقّع من له حساب في المنظومة فقط: اكتب بريده كما في حسابه، أو اسم المستخدم لمن حسابه بلا بريد.','Only people with an account in the system can sign: type the e-mail of the account, or the user name for accounts without e-mail.')}</div></div></div>
   <div class="lg-msg" id="es-msg" role="alert" style="margin-top:8px"></div>`,
  `<button type="button" class="btn primary" data-es="save-doc" data-send="1">${tr('إرسال للتوقيع','Send for signature')}</button><button type="button" class="btn" data-es="save-doc">${tr('حفظ كمسودة','Save as draft')}</button><button type="button" class="btn" data-act="close-dlg">${tr('إلغاء','Cancel')}</button>`);
  if(isNew&&!ES.form.signers.length){ES.form.signers.push({email:'',name:'',title:''});document.getElementById('es-signers').innerHTML=signerRows()}}
function readSigners(){const F=ES.form;document.querySelectorAll('#es-signers [data-es-sg]').forEach(i=>{const s=F.signers[+i.dataset.i];if(s)s[i.dataset.esSg]=i.dataset.esSg==='email'?normMail(i.value):i.value.trim()})}
async function saveDoc(send,btn){const F=ES.form,fs=FS(),m=me(),msg=document.getElementById('es-msg');if(!F||!fs||!m)return;const fail=t=>{msg.textContent=t};
  readSigners();const title=document.getElementById('es-title').value.trim(),cat=document.getElementById('es-cat').value,expires=document.getElementById('es-exp').value||'';
  if(!title)return fail(tr('اكتب عنوان المستند','Enter the document title'));
  const signers=F.signers.filter(s=>s.email||s.name);
  for(const s of signers){if(!okMail(s.email))return fail(tr('بريد غير صحيح: ','Invalid e-mail: ')+(s.email||s.name));if(!s.name)s.name=ES.people.get(s.email)||(s.email===m.email?m.name:'')||shown(s.email)}
  if(new Set(signers.map(s=>s.email)).size!==signers.length)return fail(tr('الموقّع مكرر في القائمة','A signer is listed twice'));
  if(signers.length>MAX_SIGNERS)return fail(tr('الحد الأقصى 12 موقّعًا','At most 12 signers'));
  if(send&&!signers.length)return fail(tr('أضف موقّعًا واحدًا على الأقل','Add at least one signer'));
  if(expires&&expires<iso(new Date()))return fail(tr('آخر موعد للتوقيع يجب أن يكون اليوم أو بعده','The deadline must be today or later'));
  const old=F.id?ES.list.get(F.id):null,id=F.id||fs.collection('esign').doc().id;let file=old?old.file||null:null,body=old?old.body||'':'',hash=old?old.hash||'':'';
  btn.disabled=true;
  try{
    if(F.kind==='text'){body=document.getElementById('es-body').value.trim();if(!body){btn.disabled=false;return fail(tr('اكتب نص المستند','Enter the document text'))}hash=await textDigest(title,body)}
    else if(!old){const f=document.getElementById('es-file').files[0];if(!f){btn.disabled=false;return fail(tr('اختر الملف','Choose the file'))}
      if(!/pdf|image\/(png|jpeg|webp)/i.test(f.type||'')&&!/\.(pdf|png|jpe?g|webp)$/i.test(f.name)){btn.disabled=false;return fail(tr('الملف يجب أن يكون PDF أو صورة','The file must be a PDF or an image'))}
      fail(tr('جارٍ رفع الملف…','Uploading the file…'));hash=await sha(await f.arrayBuffer());const a=await IO().upload(f,f.name,{},null,{k:'esign',id});file={id:a.id,name:a.name,type:a.type,size:a.size,n:a.n}}
    const base=old?{no:old.no,code:old.code,createdBy:old.createdBy,by:old.by||'',createdAt:old.createdAt,log:old.log||[]}:{no:newNo(),code:newCode(),createdBy:m.email,by:String(m.name||m.email).slice(0,120),createdAt:nowISO(),log:[]};
    const doc=Object.assign(base,{title,cat,kind:F.kind,body:F.kind==='text'?body:'',hash,expires,status:send?'pending':'draft',
      signers:signers.map(s=>{const o={email:s.email,name:String(s.name).slice(0,120),title:String(s.title||'').slice(0,120)};if(typeof s.p==='number'&&typeof s.x==='number'){o.p=s.p;o.x=s.x;o.y=s.y}return o}),
      signerEmails:signers.map(s=>s.email),signedBy:[],sigs:{},updatedAt:nowISO()});
    if(file)doc.file=file;if(old&&old.stampPos)doc.stampPos=old.stampPos;if(send)doc.sentAt=nowISO();
    doc.log=logAdd({log:base.log},old?'edit':'create','');if(send)doc.log=logAdd(doc,'send',signers.length+' '+tr('موقّع','signer(s)'));
    await fs.collection('esign').doc(id).set(doc);ES.pages.clear();dlg.close();ES.form=null;
    try{if(window.__dw&&window.__dw.note)window.__dw.note('esign','esign',id,(send?'إرسال مستند للتوقيع':old?'تعديل مسودة مستند':'إنشاء مسودة مستند')+': '+title)}catch(e){}
    say(send?tr('أُرسل المستند للتوقيع','Document sent for signature'):tr('حُفظت المسودة','Draft saved'));setTimeout(()=>openDoc(id),350)}
  catch(e){console.warn('esign save',e);btn.disabled=false;fail((e&&e.code==='permission-denied')?tr('لا تملك صلاحية الحفظ','You are not allowed to save'):(e&&e.message)||tr('تعذّر الحفظ','Could not save'))}}
async function sendDoc(id){const d=ES.list.get(id);if(!d)return;if(!(d.signers||[]).length){say(tr('أضف موقّعًا واحدًا على الأقل ثم أرسل','Add at least one signer first'));return}
  try{await FS().collection('esign').doc(id).update({status:'pending',sentAt:nowISO(),updatedAt:nowISO(),log:logAdd(d,'send',d.signers.length+' '+tr('موقّع','signer(s)'))});dwNote(id,'إرسال مستند للتوقيع');say(tr('أُرسل المستند للتوقيع','Document sent for signature'))}catch(e){say(tr('تعذّر الإرسال','Could not send'))}}

/* ---------- signature & stamp places (draft only) ---------- */
async function placeDoc(id){const d=ES.list.get(id);if(!d)return;let pages;try{pages=await basePages(d)}catch(e){say(tr('تعذّر فتح المستند','Could not open the document'));return}
  const P={id,page:pages.length-1,sel:0,pos:(d.signers||[]).map((s,i)=>Object.assign({},posOf(d,i,pages.length))),stamp:Object.assign({},stampPos(d,pages.length)),n:pages.length};ES.place=P;
  const items=()=>(d.signers||[]).map((s,i)=>({k:i,t:s.name||shown(s.email)})).concat([{k:'stamp',t:tr('ختم الشركة','Company stamp')}]);
  modal(tr('أماكن التوقيع والختم','Signature & stamp places'),`<p class="es-note">${tr('اختر اسمًا ثم اضغط على المكان المطلوب في الصفحة. ما لا تحدده يوضع في أسفل الصفحة الأخيرة.','Choose a name, then click where it goes on the page. Anything you leave is placed at the bottom of the last page.')}</p>
   <div class="chips" id="es-pl-chips" style="margin:10px 0"></div>
   <div class="toolbar" style="justify-content:center;margin-bottom:8px"><button type="button" class="btn sm" data-es="pl-prev">${tr('السابقة','Previous')}</button><span class="num" id="es-pl-n"></span><button type="button" class="btn sm" data-es="pl-next">${tr('التالية','Next')}</button></div>
   <div class="es-stage" id="es-stage"></div>`,
   `<button type="button" class="btn primary" data-es="pl-save">${tr('حفظ الأماكن','Save places')}</button><button type="button" class="btn" data-act="close-dlg">${tr('إلغاء','Cancel')}</button>`);
  P.draw=()=>{document.getElementById('es-pl-chips').innerHTML=items().map(it=>`<button type="button" class="chip" data-es="pl-sel" data-k="${it.k}" aria-pressed="${String(P.sel)===String(it.k)}">${esc(it.t)}</button>`).join('');
    document.getElementById('es-pl-n').textContent=(P.page+1)+' / '+P.n;const st=document.getElementById('es-stage');st.innerHTML='';const src=pages[P.page],c=mk(src.width/2,src.height/2);c.getContext('2d').drawImage(src,0,0,c.width,c.height);st.appendChild(c);
    const ar=src.width/src.height;
    P.pos.forEach((p,i)=>{if(p.p!==P.page)return;const b=document.createElement('div');b.className='es-box'+(P.sel===i?' sel':'');b.style.cssText=`left:${p.x*100}%;top:${p.y*100}%;width:${BOX.w*100}%;height:${BOX.h*100}%`;b.textContent=(d.signers[i].name||shown(d.signers[i].email));st.appendChild(b)});
    if(P.stamp.p===P.page){const b=document.createElement('div');b.className='es-box stamp'+(P.sel==='stamp'?' sel':'');b.style.cssText=`left:${P.stamp.x*100}%;top:${P.stamp.y*100}%;width:${BOX.stamp*100}%;height:${BOX.stamp*ar*100}%`;b.textContent=tr('الختم','Stamp');st.appendChild(b)}};
  P.draw();
  document.getElementById('es-stage').addEventListener('click',e=>{const st=e.currentTarget,r=st.getBoundingClientRect(),fx=(e.clientX-r.left)/r.width,fy=(e.clientY-r.top)/r.height,ar=r.width/r.height;
    const cl=(v,max)=>Math.max(0,Math.min(max,v));
    if(P.sel==='stamp')P.stamp={p:P.page,x:+cl(fx-BOX.stamp/2,1-BOX.stamp).toFixed(4),y:+cl(fy-BOX.stamp*ar/2,1-BOX.stamp*ar).toFixed(4)};
    else if(P.pos[P.sel])P.pos[P.sel]={p:P.page,x:+cl(fx-BOX.w/2,1-BOX.w).toFixed(4),y:+cl(fy-BOX.h/2,.93-BOX.h).toFixed(4)};
    const keys=items().map(i=>i.k),ix=keys.findIndex(k=>String(k)===String(P.sel));if(ix>=0&&ix<keys.length-1)P.sel=keys[ix+1];P.draw()})}
async function savePlaces(){const P=ES.place,d=P&&ES.list.get(P.id);if(!d)return;
  try{await FS().collection('esign').doc(P.id).update({signers:(d.signers||[]).map((s,i)=>Object.assign({},s,P.pos[i]||{})),stampPos:P.stamp,updatedAt:nowISO(),log:logAdd(d,'place','')});dlg.close();ES.place=null;say(tr('حُفظت أماكن التوقيع','Places saved'))}catch(e){say(tr('تعذّر الحفظ','Could not save'))}}

/* ---------- signing ceremony ---------- */
const authMethod=()=>{try{const u=window.__auth().currentUser;const pv=(u.providerData||[]).map(p=>p&&p.providerId);return pv.includes('google.com')&&!pv.includes('password')?'google':'password'}catch(e){return 'password'}};
function signDoc(id){const d=ES.list.get(id);if(!d||!awaitsMe(d))return;const m=me(),s=(d.signers||[]).find(x=>x.email===m.email)||{},saved=ES.sig&&ES.sig.img;
  modal(tr('توقيع المستند','Sign the document'),`<dl class="dl" style="margin-bottom:12px"><div class="full"><dt>${tr('المستند','Document')}</dt><dd dir="auto">${esc(d.title)} · <span class="num" dir="ltr">${esc(d.no||'')}</span></dd></div><div class="full"><dt>${tr('بصمة المستند (SHA-256)','Document digest (SHA-256)')}</dt><dd class="es-hash">${esc(d.hash||'')}</dd></div></dl>
   ${saved?`<div class="es-saved" id="es-use-saved"><img src="${esc(ES.sig.img)}" alt="${esc(tr('توقيعي المحفوظ','My saved signature'))}"><span style="flex:1;min-width:150px"><b>${tr('توقيعي المحفوظ','My saved signature')}</b><small class="muted" style="display:block">${tr('سيوضع هذا التوقيع على المستند.','This signature will be placed on the document.')}</small></span><button type="button" class="btn sm" data-es="sign-redraw">${tr('رسم توقيع آخر','Draw another')}</button></div>`:''}
   <div id="es-sign-pad" ${saved?'hidden':''}>${padHTML('es-pad-sign')}<label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px"><input type="checkbox" id="es-keep" checked style="width:16px;height:16px">${tr('احفظ هذا التوقيع لاستعماله لاحقًا','Save this signature for next time')}</label></div>
   <div class="field" style="margin-top:12px"><label for="es-jt">${tr('الصفة','Job title')}</label><input id="es-jt" maxlength="120" value="${esc(s.title||(ES.sig&&ES.sig.title)||'')}"></div>
   <label class="es-consent" style="margin-top:12px"><input type="checkbox" id="es-agree"><span>${tr('أقر بأنني اطلعت على المستند وأوافق على توقيعه إلكترونيًا، وأن هذا التوقيع يمثلني.','I confirm that I have read the document, agree to sign it electronically, and that this signature represents me.')}</span></label>
   <div class="lg-msg" id="es-msg" role="alert" style="margin-top:8px"></div>`,
   `<button type="button" class="btn primary" data-es="do-sign" data-id="${esc(id)}">${IC.pen}${tr('توقيع','Sign')}</button><button type="button" class="btn" data-act="close-dlg">${tr('إلغاء','Cancel')}</button>`);
  if(!saved)padInit('es-pad-sign')}
async function doSign(id,btn){const d=ES.list.get(id),m=me(),fs=FS(),msg=document.getElementById('es-msg');if(!d||!m||!fs)return;const fail=t=>{msg.textContent=t;btn.disabled=false};
  const drawing=!document.getElementById('es-sign-pad').hidden;let img=drawing?(PADS.get('es-pad-sign')||{get:()=>''}).get():(ES.sig&&ES.sig.img)||'';
  if(!img)return fail(tr('ارسم توقيعك أو ارفع صورته','Draw your signature or upload its image'));
  if(!document.getElementById('es-agree').checked)return fail(tr('أشّر على الإقرار للمتابعة','Tick the confirmation to continue'));
  const title=document.getElementById('es-jt').value.trim().slice(0,120),keep=drawing&&document.getElementById('es-keep').checked;btn.disabled=true;
  if(window.__reauth){const ok=await window.__reauth(tr('التوقيع إجراء رسمي: أكّد هويتك للمتابعة.','Signing is a formal act: confirm your identity to continue.'),true);if(!ok)return fail(tr('لم تُؤكَّد الهوية، فلم يُوقَّع المستند','Identity not confirmed; the document was not signed'))}
  const cur=ES.list.get(id)||d;if(!awaitsMe(cur))return fail(tr('لم يعد المستند بانتظار توقيعك','The document is no longer awaiting your signature'));
  const n=(cur.signedBy||[]).length,signedBy=(cur.signedBy||[]).concat([m.email]),all=(cur.signerEmails||[]).every(e=>signedBy.includes(e));
  const entry={email:m.email,name:String(m.name||m.email).slice(0,120),title,at:firebase.firestore.FieldValue.serverTimestamp(),ts:nowISO(),hash:cur.hash,img,method:authMethod()};
  try{await fs.collection('esign').doc(id).update({sigs:Object.assign({},cur.sigs||{},{[String(n)]:entry}),signedBy,status:all?'signed':'pending',updatedAt:nowISO(),log:logAdd(cur,'sign','')});
    if(keep)fs.collection('esign_sig').doc(m.email).set({img,name:entry.name,title,updatedAt:nowISO()}).catch(()=>{});
    dwNote(id,'توقيع مستند');dlg.close();say(all?tr('وُقّع المستند واكتملت التوقيعات','Signed; all signatures are complete'):tr('وُقّع المستند','Document signed'))}
  catch(e){console.warn('esign sign',e);fail(e&&e.code==='permission-denied'?tr('رُفض التوقيع: تحقق من أن المستند ما زال بانتظار توقيعك ولم تنته مهلته','Signing was refused: check the document still awaits you and has not expired'):tr('تعذّر التوقيع','Could not sign'))}}
function rejectDoc(id){const d=ES.list.get(id);if(!d||!awaitsMe(d))return;
  modal(tr('رفض التوقيع','Decline to sign'),`<div class="field"><label for="es-reason">${tr('سبب الرفض','Reason')} <span class="req">*</span></label><textarea id="es-reason" rows="3" maxlength="1000" dir="auto"></textarea></div><p class="es-note">${tr('الرفض يوقف المستند: لا يوقّع عليه أحد بعده، ويراه المرسل وبقية الموقّعين.','Declining stops the document: nobody can sign it afterwards, and the sender and the other signers see it.')}</p><div class="lg-msg" id="es-msg" role="alert"></div>`,
   `<button type="button" class="btn danger" data-es="do-reject" data-id="${esc(id)}">${tr('رفض التوقيع','Decline')}</button><button type="button" class="btn" data-act="close-dlg">${tr('رجوع','Back')}</button>`)}
async function doReject(id){const d=ES.list.get(id),m=me(),reason=document.getElementById('es-reason').value.trim();if(!reason){document.getElementById('es-msg').textContent=tr('اكتب سبب الرفض','Enter the reason');return}
  try{await FS().collection('esign').doc(id).update({status:'rejected',reject:{by:m.email,name:String(m.name||m.email).slice(0,120),at:firebase.firestore.FieldValue.serverTimestamp(),ts:nowISO(),reason},updatedAt:nowISO(),log:logAdd(d,'reject',reason)});dwNote(id,'رفض توقيع مستند');dlg.close();say(tr('سُجّل الرفض','Decline recorded'))}catch(e){say(tr('تعذّر الحفظ','Could not save'))}}
async function stampDoc(id){const d=ES.list.get(id),m=me();if(!d||!canStamp(d))return;if(!ES.stamp||!ES.stamp.img){say(tr('لم يُرفع ختم الشركة بعد. يرفعه مدير النظام من زر «ختم الشركة».','The company stamp has not been uploaded yet. The administrator uploads it from «Company stamp».'));return}
  if(window.__reauth){const ok=await window.__reauth(tr('ختم الشركة إجراء رسمي: أكّد هويتك للمتابعة.','The company stamp is a formal act: confirm your identity to continue.'),true);if(!ok)return}
  try{await FS().collection('esign').doc(id).update({stamp:{by:m.email,name:String(m.name||m.email).slice(0,120),at:firebase.firestore.FieldValue.serverTimestamp(),ts:nowISO(),hash:d.hash,img:ES.stamp.img},updatedAt:nowISO(),log:logAdd(d,'stamp','')});dwNote(id,'ختم مستند');say(tr('وُضع ختم الشركة على المستند','The company stamp was applied'))}
  catch(e){say(e&&e.code==='permission-denied'?tr('لا تملك صلاحية وضع الختم','You are not allowed to apply the stamp'):tr('تعذّر وضع الختم','Could not apply the stamp'))}}
async function cancelDoc(id,btn){if(!btn.classList.contains('armed')){btn.classList.add('armed');btn.textContent=tr('اضغط ثانية للتأكيد','Press again to confirm');setTimeout(()=>{if(btn.isConnected){btn.classList.remove('armed');btn.textContent=tr('إلغاء المستند','Cancel document')}},3500);return}
  const d=ES.list.get(id);try{await FS().collection('esign').doc(id).update({status:'cancelled',updatedAt:nowISO(),log:logAdd(d,'cancel','')});say(tr('أُلغي المستند','Document cancelled'))}catch(e){say(tr('تعذّر الإلغاء','Could not cancel'))}}
async function delDoc(id,btn){if(!btn.classList.contains('armed')){btn.classList.add('armed');btn.textContent=tr('اضغط ثانية للحذف','Press again to delete');setTimeout(()=>{if(btn.isConnected){btn.classList.remove('armed');btn.textContent=tr('حذف','Delete')}},3500);return}
  const d=ES.list.get(id);try{await FS().collection('esign').doc(id).delete();if(d&&d.file&&IO())IO().removeFile(d.file);closeDrawer();ES.open=null;say(tr('حُذف المستند','Document deleted'))}catch(e){say(tr('تعذّر الحذف','Could not delete'))}}

/* ---------- my signature, company stamp ---------- */
function mySig(){const m=me()||{};modal(tr('توقيعي','My signature'),`${ES.sig&&ES.sig.img?`<div class="es-saved" style="margin-bottom:12px"><img src="${esc(ES.sig.img)}" alt="${esc(tr('توقيعي المحفوظ','My saved signature'))}"><span><b>${tr('التوقيع المحفوظ','Saved signature')}</b><small class="muted num" style="display:block">${esc(fdt(ES.sig.updatedAt))}</small></span></div>`:''}
   ${padHTML('es-pad-my')}<div class="field" style="margin-top:12px"><label for="es-my-title">${tr('الصفة','Job title')}</label><input id="es-my-title" maxlength="120" value="${esc((ES.sig&&ES.sig.title)||'')}"></div>
   <p class="es-note" style="margin-top:10px">${tr('لا يقرأ صورة توقيعك أحد غيرك. تُنسخ إلى المستند فقط حين توقّعه أنت بعد تأكيد هويتك.','Nobody but you can read your signature image. It is copied to a document only when you sign it yourself after confirming your identity.')}</p><div class="lg-msg" id="es-msg" role="alert"></div>`,
   `<button type="button" class="btn primary" data-es="save-sig">${tr('حفظ التوقيع','Save signature')}</button>${ES.sig?`<button type="button" class="btn danger" data-es="del-sig">${tr('حذف التوقيع المحفوظ','Delete saved signature')}</button>`:''}<button type="button" class="btn" data-act="close-dlg">${tr('إغلاق','Close')}</button>`);padInit('es-pad-my')}
async function saveSig(){const m=me(),img=(PADS.get('es-pad-my')||{get:()=>''}).get(),title=document.getElementById('es-my-title').value.trim().slice(0,120);
  if(!img&&!(ES.sig&&ES.sig.img)){document.getElementById('es-msg').textContent=tr('ارسم توقيعك أو ارفع صورته','Draw your signature or upload its image');return}
  try{await FS().collection('esign_sig').doc(m.email).set({img:img||ES.sig.img,name:String(m.name||m.email).slice(0,120),title,updatedAt:nowISO()});dlg.close();say(tr('حُفظ التوقيع','Signature saved'))}catch(e){say(tr('تعذّر الحفظ','Could not save'))}}
function stampCfg(){const s=ES.stamp,adm=isAdmin();
  modal(tr('ختم الشركة','Company stamp'),`${s&&s.img?`<div class="es-saved" style="margin-bottom:12px"><img class="es-stampimg" src="${esc(s.img)}" alt="${esc(tr('ختم الشركة','Company stamp'))}"><span><b>${tr('الختم الحالي','Current stamp')}</b><small class="muted" style="display:block">${esc(shown(s.by||''))} · <span class="num">${esc(fdt(s.at))}</span></small></span></div>`
     :`<p class="es-note">${adm?tr('لم يُرفع ختم بعد. ارفع صورة الختم (PNG بخلفية شفافة، أو صورة ممسوحة على ورق أبيض وتُزال الخلفية تلقائيًا).','No stamp yet. Upload the stamp image (a PNG with a transparent background, or a scan on white paper; the background is removed automatically).'):ES.keeper?'':tr('ختم الشركة يضعه المخوّلون بالختم بعد اكتمال التوقيعات، ولا يراه غيرهم قبل وضعه على المستند.','The company stamp is applied by the authorized stamp keepers once all signatures are complete; others see it only on stamped documents.')}</p>`}
   ${adm?`<div class="field"><label for="es-st-file">${tr('صورة الختم','Stamp image')}</label><input id="es-st-file" type="file" accept="image/png,image/jpeg,image/webp" style="height:auto;padding:7px 10px"></div>
    <div class="field" style="margin-top:10px"><label for="es-st-keep">${tr('المخوّلون بوضع الختم (بريد أو اسم مستخدم في كل سطر)','Stamp keepers (one e-mail or user name per line)')}</label><textarea id="es-st-keep" rows="3" dir="ltr">${esc(((s&&s.keepers)||[]).map(shown).join('\n'))}</textarea><div class="hint">${tr('مدير النظام مخوّل دائمًا. الختم يوضع على المستند بعد اكتمال كل التوقيعات فقط، وبعد تأكيد الهوية.','The administrator is always allowed. The stamp goes on a document only after every signature is complete, and after identity confirmation.')}</div></div>`
    :ES.keeper?`<p class="es-note">${tr('أنت مخوّل بوضع الختم: افتح مستندًا «موقّعًا بالكامل» واضغط «وضع ختم الشركة».','You are a stamp keeper: open a «Fully signed» document and press «Apply the company stamp».')}</p>`:''}
   <div class="lg-msg" id="es-msg" role="alert" style="margin-top:8px"></div>`,
   `${adm?`<button type="button" class="btn primary" data-es="save-stamp">${tr('حفظ','Save')}</button>`:''}${ES.keeper?`<button type="button" class="btn" data-es="to-stamp">${tr('المستندات الجاهزة للختم','Documents ready for the stamp')}</button>`:''}<button type="button" class="btn" data-act="close-dlg">${tr('إغلاق','Close')}</button>`)}
async function saveStamp(btn){const m=me(),msg=document.getElementById('es-msg'),f=document.getElementById('es-st-file').files[0];let img=(ES.stamp&&ES.stamp.img)||'';
  const keepers=[...new Set(document.getElementById('es-st-keep').value.split(/[\s,;،]+/).map(normMail).filter(Boolean))];
  if(keepers.some(k=>!okMail(k))){msg.textContent=tr('بريد غير صحيح في قائمة المخوّلين','Invalid e-mail in the keepers list');return}
  if(keepers.length>20){msg.textContent=tr('الحد الأقصى 20 مخوّلًا','At most 20 keepers');return}
  if(f){try{const t=trimInk(cleanInk(await fileToCanvas(f),false));img=t?pngUnder(t,200000,460,460):''}catch(e){img=''}if(!img){msg.textContent=tr('تعذّرت قراءة صورة الختم','Could not read the stamp image');return}}
  if(!img){msg.textContent=tr('اختر صورة الختم','Choose the stamp image');return}
  btn.disabled=true;if(window.__reauth){const ok=await window.__reauth(tr('تغيير ختم الشركة إجراء حساس: أكّد هويتك للمتابعة.','Changing the company stamp is sensitive: confirm your identity to continue.'),true);if(!ok){btn.disabled=false;return}}
  try{const fs=FS();await fs.collection('esign_cfg').doc('stamp').set({img,keepers,by:m.email,at:nowISO()});
    fs.collection('log').add({at:firebase.firestore.FieldValue.serverTimestamp(),ts:nowISO(),user:m.email,name:m.name||'',action:'تحديث ختم الشركة',col:'esign_cfg',id:'stamp',summary:keepers.length+' مخوّل'}).catch(()=>{});
    dlg.close();say(tr('حُفظ ختم الشركة','Company stamp saved'))}catch(e){btn.disabled=false;msg.textContent=tr('تعذّر الحفظ','Could not save')}}

/* ---------- verification ---------- */
async function contentDigest(d){if(d.kind==='text')return textDigest(d.title,d.body);const b=await IO().getBlob(d.file);return sha(await b.arrayBuffer())}
function verdictHTML(d,ok,why){const sigs=(d.signers||[]).map(s=>{const g=sigOf(d,s.email);return `<div><dt dir="auto">${esc(s.name||shown(s.email))}</dt><dd>${g?(g.hash===d.hash?'✓ ':'✗ ')+`<span class="num">${esc(fdt(g.at||g.ts))}</span>`:esc(tr('لم يوقّع','Not signed'))}</dd></div>`}).join('');
  return `<div class="es-verify ${ok?'ok':'bad'}"><b>${ok?'✓ '+esc(tr('المستند سليم: يطابق البصمة التي وُقّع عليها','Intact: the document matches the digest that was signed')):'✗ '+esc(why||tr('المستند لا يطابق البصمة الموقّع عليها','The document does not match the signed digest'))}</b>
   <dl class="dl" style="margin-top:10px"><div class="full"><dt>${tr('المستند','Document')}</dt><dd dir="auto">${esc(d.title)} · <span class="num" dir="ltr">${esc(d.no||'')}</span></dd></div><div><dt>${tr('الحالة','Status')}</dt><dd>${stPill(eff(d))}</dd></div><div><dt>${tr('ختم الشركة','Company stamp')}</dt><dd>${d.stamp?(d.stamp.hash===d.hash?'✓ ':'✗ ')+esc(fdt(d.stamp.at||d.stamp.ts)):'—'}</dd></div>${sigs}
    <div class="full"><dt>SHA-256</dt><dd class="es-hash">${esc(d.hash||'')}</dd></div></dl></div>`}
async function checkDoc(id){const d=ES.list.get(id);if(!d)return;say(tr('جارٍ التحقق…','Checking…'));let h='';try{h=await contentDigest(d)}catch(e){}
  const sigOk=Object.values(d.sigs||{}).every(g=>g.hash===d.hash)&&(!d.stamp||d.stamp.hash===d.hash);const ok=!!h&&h===d.hash&&sigOk;
  modal(tr('التحقق من سلامة المستند','Document integrity check'),verdictHTML(d,ok,!h?tr('تعذّرت قراءة محتوى المستند','Could not read the document content'):h!==d.hash?tr('محتوى المستند تغيّر بعد التوقيع','The content changed after signing'):tr('توقيع لا يخص هذه النسخة من المستند','A signature does not belong to this version'))+
   `<p class="es-note" style="margin-top:10px">${tr('تُعاد قراءة المستند المحفوظ وتُحسب بصمته SHA-256 ثم تُقارن بالبصمة المسجلة في كل توقيع.','The stored document is read again, its SHA-256 digest is computed and compared with the digest recorded in every signature.')}</p>`,`<button class="btn primary" value="ok">${tr('إغلاق','Close')}</button>`)}
function verifyDlg(){modal(tr('التحقق من مستند','Verify a document'),`<div class="field"><label for="es-v-code">${tr('رقم المستند أو رمز التحقق','Document number or verification code')}</label><input id="es-v-code" dir="ltr" autocomplete="off" placeholder="ES-20261221-AB12"></div>
   <div class="field" style="margin-top:10px"><label for="es-v-file">${tr('أو اختر الملف الأصلي الذي وُقّع عليه','Or choose the original file that was signed')}</label><input id="es-v-file" type="file" style="height:auto;padding:7px 10px"></div>
   <div id="es-v-out" style="margin-top:12px"></div><p class="es-note" style="margin-top:10px">${tr('البحث يجري في المستندات التي تملك صلاحية رؤيتها. الملف لا يُرفع: تُحسب بصمته على جهازك فقط.','The search covers the documents you are allowed to see. The file is not uploaded: its digest is computed on your device only.')}</p>`,
   `<button type="button" class="btn primary" data-es="do-verify">${tr('تحقق','Verify')}</button><button type="button" class="btn" data-act="close-dlg">${tr('إغلاق','Close')}</button>`)}
async function doVerify(){const out=document.getElementById('es-v-out'),code=document.getElementById('es-v-code').value.trim().toUpperCase(),f=document.getElementById('es-v-file').files[0];let d=null,h='';
  if(f){h=await sha(await f.arrayBuffer());d=[...ES.list.values()].find(x=>x.hash===h)}
  if(!d&&code)d=[...ES.list.values()].find(x=>String(x.code||'').toUpperCase()===code||String(x.no||'').toUpperCase()===code);
  if(!f&&!code){out.innerHTML=`<p class="es-note">${esc(tr('اكتب الرقم أو الرمز، أو اختر الملف.','Type the number or the code, or choose the file.'))}</p>`;return}
  if(!d){out.innerHTML=`<div class="es-verify bad"><b>✗ ${esc(tr('لم يُعثر على مستند موقّع يطابق ذلك ضمن ما تملك صلاحية رؤيته','No signed document matching this was found among the documents you can see'))}</b>${h?`<div class="es-hash" style="margin-top:8px">${esc(h)}</div>`:''}</div>`;return}
  const ok=(!f||h===d.hash)&&Object.values(d.sigs||{}).every(g=>g.hash===d.hash);out.innerHTML=verdictHTML(d,ok,f&&h!==d.hash?tr('الملف المختار يختلف عن الملف الذي وُقّع عليه','The chosen file differs from the file that was signed'):'')}

/* ---------- events ---------- */
document.addEventListener('click',async e=>{
  const o=e.target.closest('[data-es-open]');if(o){openDoc(o.dataset.esOpen);return}
  const b=e.target.closest('[data-es]');if(!b)return;const a=b.dataset.es,id=b.dataset.id;
  if(a==='new-file'||a==='new-text'){formDoc(a==='new-file'?'file':'text');return}
  if(a==='edit'){const d=ES.list.get(id);if(d)formDoc(d.kind,d);return}
  if(a==='sg-add'||a==='sg-me'||a==='sg-rm'){readSigners();const F=ES.form;if(!F)return;const m=me()||{};
    if(a==='sg-rm')F.signers.splice(+b.dataset.i,1);else if(F.signers.length>=MAX_SIGNERS){say(tr('الحد الأقصى 12 موقّعًا','At most 12 signers'));return}
    else if(a==='sg-me'){if(F.signers.some(s=>s.email===m.email)){say(tr('أنت في القائمة','You are already listed'));return}const blank=F.signers.findIndex(s=>!s.email&&!s.name);const row={email:m.email,name:m.name||'',title:(ES.sig&&ES.sig.title)||''};if(blank>=0)F.signers[blank]=row;else F.signers.push(row)}
    else F.signers.push({email:'',name:'',title:''});
    document.getElementById('es-signers').innerHTML=signerRows();const em=document.getElementById('es-msg');if(em)em.textContent='';return}
  if(a==='save-doc'){saveDoc(!!b.dataset.send,b);return}
  if(a==='send'){sendDoc(id);return}
  if(a==='place'){placeDoc(id);return}
  if(a==='pl-sel'){const P=ES.place;if(P){P.sel=b.dataset.k==='stamp'?'stamp':+b.dataset.k;const p=P.sel==='stamp'?P.stamp:P.pos[P.sel];if(p)P.page=p.p;P.draw()}return}
  if(a==='pl-prev'||a==='pl-next'){const P=ES.place;if(P){P.page=Math.max(0,Math.min(P.n-1,P.page+(a==='pl-next'?1:-1)));P.draw()}return}
  if(a==='pl-save'){savePlaces();return}
  if(a==='sign'){signDoc(id);return}
  if(a==='sign-redraw'){document.getElementById('es-use-saved').hidden=true;document.getElementById('es-sign-pad').hidden=false;padInit('es-pad-sign');return}
  if(a==='do-sign'){doSign(id,b);return}
  if(a==='reject'){rejectDoc(id);return}
  if(a==='do-reject'){doReject(id);return}
  if(a==='stamp'){stampDoc(id);return}
  if(a==='cancel'){cancelDoc(id,b);return}
  if(a==='del'){delDoc(id,b);return}
  if(a==='pad-clear'){const p=PADS.get(b.dataset.pad);p&&p.clear();return}
  if(a==='my-sig'){mySig();return}
  if(a==='save-sig'){saveSig();return}
  if(a==='del-sig'){try{await FS().collection('esign_sig').doc(myMail()).delete();dlg.close();say(tr('حُذف التوقيع المحفوظ','Saved signature deleted'))}catch(err){say(tr('تعذّر الحذف','Could not delete'))}return}
  if(a==='stamp-cfg'){stampCfg();return}
  if(a==='save-stamp'){saveStamp(b);return}
  if(a==='to-stamp'){dlg.close();ES.ui.st=['signed'];ES.ui.cat=[];ES.ui.mine=false;ES.ui.q='';render();return}
  if(a==='verify'){verifyDlg();return}
  if(a==='do-verify'){doVerify();return}
  if(a==='check'){checkDoc(id);return}
  if(a==='print'){try{window.print()}catch(err){}return}
  if(a==='mode'){ES.ui.mode=b.dataset.m==='rows'?'rows':'cards';try{localStorage.setItem('es_mode',ES.ui.mode)}catch(err){}render();return}
  if(a==='pdf'){const d=ES.list.get(id);if(!d)return;b.disabled=true;say(tr('جارٍ تجهيز الملف…','Preparing the file…'));try{IO().saveBlob(await signedPdf(d),(d.no||'document')+(d.status==='signed'?'-signed':'')+'.pdf')}catch(err){console.warn('esign pdf',err);say(tr('تعذّر تجهيز الملف','Could not prepare the file'))}b.disabled=false;return}
  if(a==='orig'){const d=ES.list.get(id);if(!d||!d.file)return;try{IO().saveBlob(await IO().getBlob(d.file),d.file.name||'file')}catch(err){say(tr('تعذّر تنزيل الملف','Could not download the file'))}return}
});
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.esF)return;const u=ES.ui,g=t.dataset.esF,v=t.value;
  if(g==='mine')u.mine=t.checked;else if(!v)u[g]=[];else if(t.checked)u[g]=[...new Set(u[g].concat([v]))];else u[g]=u[g].filter(x=>x!==v);render()});
document.addEventListener('input',debounce(e=>{if(e.target&&e.target.id==='es-q'){ES.ui.q=e.target.value;const pos=e.target.selectionStart;render();const q=document.getElementById('es-q');if(q){q.focus();try{q.setSelectionRange(pos,pos)}catch(err){}}}},160));
/* a signer's e-mail picked from the list fills the name */
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||t.dataset.esSg!=='email')return;const row=t.closest('.es-row'),nm=row&&row.querySelector('[data-es-sg="name"]');const k=normMail(t.value);if(nm&&!nm.value){const n=ES.people.get(k)||(k===myMail()?(me()||{}).name:'');if(n)nm.value=n}});

window.__esignOpen=id=>{go('esign');setTimeout(()=>openDoc(id),150)};
window.ESIGN={_test:{textDigest,sha,eff,posOf,layout,cleanInk,trimInk,compose,certificate,signedPdf}};
start();
})();
