"use strict";
/* ---- ZIP helpers ---- */
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC_T[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function zipStore(files){const enc=new TextEncoder();const parts=[],cd=[];let off=0;
  files.forEach(([name,str])=>{const nb=enc.encode(name),db=typeof str==='string'?enc.encode(str):str,crc=crc32(db);
    const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint32(14,crc,true);h.setUint32(18,db.length,true);h.setUint32(22,db.length,true);h.setUint16(26,nb.length,true);
    parts.push(new Uint8Array(h.buffer),nb,db);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint32(16,crc,true);c.setUint32(20,db.length,true);c.setUint32(24,db.length,true);c.setUint16(28,nb.length,true);c.setUint32(42,off,true);
    cd.push(new Uint8Array(c.buffer),nb);off+=30+nb.length+db.length});
  const cdSize=cd.reduce((s,a)=>s+a.length,0);const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cdSize,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cd,new Uint8Array(e.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
async function unzip(buf){const u8=new Uint8Array(buf),dv=new DataView(buf);let e=u8.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('zip');
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const out={};const dec=new TextDecoder();
  for(let i=0;i<n;i++){const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
    const name=dec.decode(u8.subarray(p+46,p+46+nl));const lnl=dv.getUint16(lo+26,true),lxl=dv.getUint16(lo+28,true);const data=u8.subarray(lo+30+lnl+lxl,lo+30+lnl+lxl+csize);
    out[name]={method,data};p+=46+nl+xl+cl}
  return {names:Object.keys(out),async text(name){const f=out[name];if(!f)return null;if(f.method===0)return dec.decode(f.data);
    const ds=new DecompressionStream('deflate-raw');const s=new Blob([f.data]).stream().pipeThrough(ds);return await new Response(s).text()},
    async bytes(name){const f=out[name];if(!f)return null;if(f.method===0)return f.data;
    const ds=new DecompressionStream('deflate-raw');const s=new Blob([f.data]).stream().pipeThrough(ds);return new Uint8Array(await new Response(s).arrayBuffer())}}}
/* ---- XLSX write ---- */
function xe(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')}
function colL(i){let s='';i++;while(i){const r=(i-1)%26;s=String.fromCharCode(65+r)+s;i=Math.floor((i-1)/26)}return s}
function buildXlsx(sheets){const n=sheets.length;const names=[];
  sheets.forEach(([nm],i)=>{let x=String(nm).replace(/[\[\]\*\?\/\\:]/g,' ').slice(0,31)||('Sheet'+(i+1));while(names.includes(x))x=x.slice(0,28)+i;names.push(x)});
  const files=[['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>'],
   ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
   ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>'+names.map((nm,i)=>`<sheet name="${xe(nm)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>'],
   ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')+`<Relationship Id="rId${n+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
   ['xl/styles.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0063AD"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']];
  sheets.forEach(([,rows],si)=>{const keys=[];rows.forEach(r=>Object.keys(r).forEach(k=>{if(!keys.includes(k))keys.push(k)}));
    const cell=(ref,v,st)=>{if(v==null||v==='')return'';if(typeof v==='number'&&isFinite(v))return `<c r="${ref}" s="${st||2}"><v>${v}</v></c>`;return `<c r="${ref}" t="inlineStr"${st?` s="${st}"`:''}><is><t xml:space="preserve">${xe(v)}</t></is></c>`};
    let x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>';
    keys.forEach((k,i)=>{const w=Math.max(k.length,...rows.slice(0,300).map(r=>String(r[k]??'').length));x+=`<col min="${i+1}" max="${i+1}" width="${Math.min(50,Math.max(10,w+2))}" customWidth="1"/>`});
    x+='</cols><sheetData><row r="1">'+keys.map((k,i)=>cell(colL(i)+'1',k,1)).join('')+'</row>';
    rows.forEach((r,ri)=>{x+=`<row r="${ri+2}">`+keys.map((k,i)=>cell(colL(i)+(ri+2),r[k])).join('')+'</row>'});
    x+='</sheetData>'+(keys.length&&rows.length?`<autoFilter ref="A1:${colL(keys.length-1)}${rows.length+1}"/>`:'')+'</worksheet>';
    files.push([`xl/worksheets/sheet${si+1}.xml`,x])});
  return zipStore(files)}
saveXlsx=async function(sheets,filename){try{const blob=buildXlsx(sheets.map(([n,r])=>[n,r.length?r:[{'':'لا توجد بيانات'}]]));await S.downloads.save({filename,data:blob});toast('تم تنزيل الملف')}catch(e){console.error(e);toast('تعذّر تجهيز الملف')}};
/* ---- reading imports: readWorkbook() and every file format live in fileimport.js ---- */

/* ===== Cloud extras: banners, initial data load, roles (users), activity log ===== */
"use strict";
try{Object.assign(ARTICLES,JSON.parse(document.getElementById('articles-data').textContent))}catch(e){}
loadArticles=async function(){};
dbBanner=function(){
  const me=window.__me();
  if(S.dbState==='wait')return `<div class="banner info">جارٍ تحميل البيانات…</div>`;
  if(me&&me.role==='admin'&&S.loadedOnce&&!S.contracts.length&&!S.needs.length)return `<div class="banner info">قاعدة البيانات فارغة. <button class="btn primary sm" data-act="seed-now" style="margin-inline-start:8px">استيراد ملف البيانات الأولية (JSON)</button></div>`;
  if(!S.canWrite)return `<div class="banner info">حسابك بصلاحية «مشاهد»: يمكنك البحث والاطلاع والتصدير. لطلب صلاحية التعديل تواصل مع مدير النظام.</div>`;
  return '';
};
const __vs=viewSettings;
viewSettings=function(){const me=window.__me()||{};const admin=me.role==='admin';
  return __vs()+`<div class="grid2"><div class="panel"><h3 class="section-title">حسابي <small dir="ltr">${esc(me.login||me.email||'')}</small> <small>· ${esc(window.__roleAr[me.role]||'')}</small></h3>
   <p class="muted" style="margin:0 0 8px;font-size:13px">غيّر كلمة المرور من هنا مباشرة؛ ستُطلب منك إعادة تأكيد هويتك أولًا (بنافذة Google أو بكلمة المرور الحالية). إن كنت تدخل بحساب Google فقط فكلمة المرور اختيارية، وتعيينها يتيح لك الدخول بها أيضًا.</p>
   <form id="pw-form" novalidate style="display:grid;gap:8px;max-width:360px"><div class="field"><label for="pw-new">كلمة المرور الجديدة (8 أحرف على الأقل)</label><input id="pw-new" type="password" autocomplete="new-password" dir="ltr" minlength="8"></div><div class="field"><label for="pw-conf">تأكيد كلمة المرور</label><input id="pw-conf" type="password" autocomplete="new-password" dir="ltr"></div><div><button class="btn primary" type="submit" id="pw-save">تغيير كلمة المرور</button> <span id="pw-msg" role="status" style="font-size:12.5px"></span></div></form>
   ${me.login?`<p class="muted" style="margin:8px 0 0;font-size:12px">تدخل باسم المستخدم <b dir="ltr">${esc(me.login)}</b>. احفظ كلمة مرورك جيدًا: حساب اسم المستخدم لا تُستعاد كلمة مروره بالبريد.</p>`:`<p class="muted" style="margin:8px 0 0;font-size:12px">أو <a href="#" data-act="pw-reset">أرسل رابط التغيير إلى البريد</a> (قد لا تصل الرسالة إلى بعض صناديق البريد).</p>`}</div>
  ${admin&&window.FuelUnits?FuelUnits.panel():''}
  ${admin?`<div class="panel"><h3 class="section-title">النسخ الاحتياطي</h3><p class="muted" style="margin:0 0 8px;font-size:13px">ملف Excel من قسم التصدير أعلاه للقراءة والمشاركة. أما النسخة الاحتياطية الكاملة لكل البيانات فمن لوحة «النسخة الاحتياطية الكاملة» أسفل هذه الصفحة.</p></div>`:''}</div>
  ${admin?`<div class="panel"><h3 class="section-title">المستخدمون والصلاحيات</h3>
   <p class="muted" style="margin:0 0 10px;font-size:13px">يُنشئ كل زميل حسابه بنفسه من شاشة الدخول (إنشاء حساب)، ثم تمنحه الصلاحية هنا ببريده الإلكتروني. ومن ليس له بريد تُنشئ له حسابًا باسم مستخدم من النموذج «حساب باسم مستخدم وكلمة مرور (بلا بريد)» أدناه. <b>مدير النظام</b>: كل الصلاحيات · <b>محرر</b>: إضافة وتعديل وحذف · <b>مشاهد</b>: اطلاع وبحث وتصدير فقط.</p>
   <div id="users-box" class="muted">جارٍ التحميل…</div>
   <fieldset style="margin-top:14px"><legend>منح صلاحية أو تعديلها</legend>
    <div class="field"><label for="u-email">البريد الإلكتروني (أو اسم المستخدم لتعديل حسابه)</label><input id="u-email" type="text" inputmode="email" autocapitalize="none" spellcheck="false" dir="ltr"></div>
    <div class="field"><label for="u-name">الاسم</label><input id="u-name"></div>
    <div class="field"><label for="u-role">الصلاحية</label><select id="u-role"><option value="editor">محرر</option><option value="viewer">مشاهد</option><option value="admin">مدير النظام</option></select></div>
    <div class="field"><label for="u-unit">الإدارة</label><select id="u-unit"><option value="">— بلا إدارة (لا يرى سجلات ولا تكليفات) —</option>${ROLE_UNITS.map(u=>`<option value="${u}">${esc((ORG_BY.get(u)||{}).title||u)}</option>`).join('')}</select></div>
    <div style="grid-column:1/-1;display:flex;gap:8px;align-items:center"><button class="btn primary" data-act="save-role">حفظ</button><span id="u-msg" style="font-size:12.5px"></span></div></fieldset>
   <fieldset style="margin-top:14px;align-items:end" id="mk-panel"><legend>حساب باسم مستخدم وكلمة مرور (بلا بريد)</legend>
    <p class="muted" style="grid-column:1/-1;margin:0 0 8px;font-size:13px">لمن ليس له بريد إلكتروني. تنشئ الحساب هنا وتسلّم صاحبه اسم المستخدم وكلمة المرور المؤقتة، ويُطلب منه تغييرها عند أول دخول. لا يكون هذا الحساب مديرًا للنظام، ولا تُستعاد كلمة مروره بالبريد: إن نسيها فأزل صلاحيته وأنشئ له اسمًا جديدًا.</p>
    <div class="field"><label for="mk-login">اسم المستخدم (حروف إنجليزية صغيرة وأرقام، 3 إلى 30)</label><input id="mk-login" dir="ltr" maxlength="30" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
    <div class="field"><label for="mk-name">الاسم</label><input id="mk-name" maxlength="120" autocomplete="off"></div>
    <div class="field"><label for="mk-role">الصلاحية</label><select id="mk-role"><option value="viewer">مشاهد</option><option value="editor">محرر</option></select></div>
    <div class="field"><label for="mk-unit">الإدارة</label><select id="mk-unit"><option value="">— بلا إدارة (لا يرى سجلات ولا تكليفات) —</option>${ROLE_UNITS.map(u=>`<option value="${u}">${esc((ORG_BY.get(u)||{}).title||u)}</option>`).join('')}</select></div>
    <div style="grid-column:1/-1;height:0" aria-hidden="true"></div>
    <div class="field"><label for="mk-pw">كلمة المرور المؤقتة (8 أحرف على الأقل)</label><input id="mk-pw" type="password" autocomplete="new-password" dir="ltr"></div>
    <div class="field"><label for="mk-pw2">تأكيد كلمة المرور المؤقتة</label><input id="mk-pw2" type="password" autocomplete="new-password" dir="ltr"></div>
    <div style="grid-column:1/-1;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn primary" data-act="mk-user">إنشاء الحساب</button><span id="mk-msg" role="status" style="font-size:12.5px"></span></div></fieldset>
   <fieldset style="margin-top:14px" id="slots-panel"><legend>تخويلات جاهزة (${SLOT_N} خانة)</legend>
    <p class="muted" style="grid-column:1/-1;margin:0 0 8px;font-size:13px">خانات محفوظة في Firebase بصلاحية وإدارة محددة مسبقًا. جهّز الاسم والصلاحية والإدارة الآن، وعندما يصلك بريد الزميل اكتبه في خانته ثم اضغط «تفعيل الخانات المكتملة»: تُمنح كل الخانات المكتملة دفعة واحدة بتأكيد هوية واحد. الخانة دون بريد لا تمنح أي صلاحية.</p>
    <div id="slots-box" class="muted" style="grid-column:1/-1;min-width:0">جارٍ التحميل…</div>
    <div style="grid-column:1/-1;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><button class="btn" data-act="slots-save">حفظ الخانات</button><button class="btn primary" data-act="slots-activate">تفعيل الخانات المكتملة</button><span id="slots-msg" role="status" style="font-size:12.5px"></span></div></fieldset></div>
  <div class="panel"><h3 class="section-title">سجل النشاط <small>آخر 200 عملية</small></h3><div id="log-box" class="muted">جارٍ التحميل…</div></div>`:''}`};
const ROLE_UNITS=['board','gm','gm-rep','gm-fo','ca','w','e'].filter(u=>ORG_BY.get(u));
const __as=afterRender.settings;
afterRender.settings=()=>{__as();const me=window.__me()||{};if(me.role==='admin'){loadRoles();loadLog();loadSlots()}
  const pf=document.getElementById('pw-form');if(pf)pf.addEventListener('submit',changePassword);};
async function changePassword(e){e.preventDefault();const m=document.getElementById('pw-msg'),b=document.getElementById('pw-save'),n=document.getElementById('pw-new'),c=document.getElementById('pw-conf');const pw=n.value,pw2=c.value;
  const say=(t,ok)=>{m.style.color=ok?'var(--ok)':'var(--crit)';m.textContent=t};
  if(pw.length<8){say('كلمة المرور يجب ألا تقل عن 8 أحرف');n.focus();return}
  if(pw!==pw2){say('كلمتا المرور غير متطابقتين');c.focus();return}
  b.disabled=true;say('');
  try{const ok=await window.__reauth('لتغيير كلمة المرور أكّد هويتك أولًا.',true);if(!ok){say('لم يتم التأكيد، لم تتغير كلمة المرور');return}
    const u=window.__auth().currentUser;await u.updatePassword(pw);n.value='';c.value='';say(window.__me().login?'تم تغيير كلمة المرور. استخدمها في الدخول القادم مع اسم المستخدم.':'تم تغيير كلمة المرور. استخدمها في الدخول القادم مع بريدك.',true);
    try{const me=window.__me();await window.__fs().collection('log').add({at:firebase.firestore.FieldValue.serverTimestamp(),ts:new Date().toISOString(),user:me.email,name:me.name||'',action:'تغيير كلمة المرور',col:'settings',id:me.email,summary:'غيّر المستخدم كلمة مروره من «حسابي»'})}catch(err){}
  }catch(err){say((window.__authErr&&window.__authErr(err))||err.message||'تعذّر تغيير كلمة المرور')}finally{b.disabled=false}}
async function loadRoles(){const box=document.getElementById('users-box');if(!box)return;try{const qs=await window.__fs().collection('roles').get();const me=window.__me();const rows=[];qs.forEach(d=>rows.push(Object.assign({email:d.id},d.data())));
  box.innerHTML=`<div class="tablewrap" style="max-height:none;min-height:0"><table><thead><tr><th class="nosort">الاسم</th><th class="nosort">البريد / اسم المستخدم</th><th class="nosort">الصلاحية</th><th class="nosort">الإدارة</th><th class="nosort">البريد</th><th class="nosort"></th></tr></thead><tbody>${rows.map(u=>`<tr style="cursor:default"><td class="t-strong">${esc(u.name||'')}</td><td dir="ltr" style="text-align:right">${window.__isUserLogin(u.email)?`${esc(window.__loginName(u.email))} <span class="pill p-neutral" dir="rtl">اسم مستخدم${u.mustChange?' · لم يغيّر كلمة المرور المؤقتة':''}</span>`:esc(u.email)}</td><td><span class="pill ${u.role==='admin'?'p-fl':u.role==='editor'?'p-ok':'p-neutral'}">${esc(window.__roleAr[u.role]||u.role)}</span></td><td>${u.unit?esc((ORG_BY.get(u.unit)||{}).title||u.unit):`<span class="pill p-crit">بلا إدارة</span>`}</td><td>${(window.__mail&&window.__mail.badges(u.email))||'<span class="muted">—</span>'}</td><td><button class="btn sm ghost" data-act="edit-role" data-e="${esc(window.__loginName(u.email))}" data-n="${esc(u.name||'')}" data-r="${esc(u.role)}" data-u="${esc(u.unit||'')}">${I.edit}تعديل</button>${window.__mail?`<button class="btn sm ghost" data-act="mail-perm" data-e="${esc(u.email)}">صلاحيات البريد</button>`:''}${u.email!==me.email?`<button class="btn sm danger" data-act="del-role" data-e="${esc(u.email)}">إزالة</button>`:''}</td></tr>`).join('')}</tbody></table></div>`}catch(e){box.textContent='تعذّر التحميل: '+(e.message||'')}}
async function loadLog(){const box=document.getElementById('log-box');if(!box)return;try{const qs=await window.__fs().collection('log').orderBy('ts','desc').limit(200).get();const colAr={contracts:'عقد',needs:'منشأة',batches:'دفعة',extensions:'تمديد',letters:'مراسلة',config:'إعدادات',roles:'مستخدم',tickets:'طلب زبون',notices:'إشعار بيع',companies:'زبون'};const rows=[];qs.forEach(d=>rows.push(d.data()));
  box.innerHTML=rows.length?`<div class="tablewrap" style="max-height:420px;min-height:0"><table><thead><tr><th class="nosort">الوقت</th><th class="nosort">المستخدم</th><th class="nosort">العملية</th><th class="nosort">النوع</th><th class="nosort">السجل</th></tr></thead><tbody>${rows.map(r=>`<tr style="cursor:default"><td class="n">${esc((r.ts||'').slice(0,16).replace('T',' '))}</td><td>${esc(r.name||r.user||'')}</td><td>${esc(r.action)}</td><td>${esc(colAr[r.col]||r.col||'')}</td><td>${esc(r.summary||'')}</td></tr>`).join('')}</tbody></table></div>`:'لا توجد عمليات بعد.'}catch(e){box.textContent='تعذّر التحميل: '+(e.message||'')}}
document.addEventListener('click',async e=>{const a=e.target.closest('[data-act]');if(!a)return;const act=a.dataset.act;const FS=window.__fs();
  if(act==='seed-now'){const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';inp.id='seed-file';inp.hidden=true;document.body.appendChild(inp);inp.onchange=async()=>{const f=inp.files&&inp.files[0];inp.remove();if(!f)return;const t=a.textContent;a.disabled=true;a.textContent='جارٍ التحميل…';try{const n=await window.__seedIfEmpty(f);toast('تم تحميل '+n+' سجل')}catch(err){toast('تعذّر التحميل: '+(err.message||''));a.disabled=false;a.textContent=t}};inp.click()}
  if(act==='pw-reset'){e.preventDefault();const m=document.getElementById('pw-msg');try{await window.__auth().sendPasswordResetEmail(window.__me().email);m.style.color='var(--ok)';m.textContent='أُرسلت الرسالة إلى بريدك'}catch(err){m.style.color='var(--crit)';m.textContent=err.message}}
  if(act==='edit-role'){document.getElementById('u-email').value=a.dataset.e;document.getElementById('u-name').value=a.dataset.n;document.getElementById('u-role').value=a.dataset.r;const us=document.getElementById('u-unit');if(us)us.value=a.dataset.u||'';document.getElementById('u-name').focus()}
  if(act==='save-role'){const m=document.getElementById('u-msg');let em=val('u-email').toLowerCase();if(!em.includes('@')&&window.__LOGIN_RE.test(em))em=window.__loginEmail(em);if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){m.style.color='var(--crit)';m.textContent='أدخل بريدًا إلكترونيًا صحيحًا';return}
    const newRole=document.getElementById('u-role').value;if(!['admin','editor','viewer'].includes(newRole)){m.style.color='var(--crit)';m.textContent='صلاحية غير معروفة';return}
    let keep={};if(window.__isUserLogin(em)){if(newRole==='admin'){m.style.color='var(--crit)';m.textContent='حساب اسم المستخدم لا يكون مديرًا للنظام';return}
      let cur=null;try{const d=await FS.collection('roles').doc(em).get();cur=d.exists?d.data():null}catch(err){}
      if(!cur||!cur.uid){m.style.color='var(--crit)';m.textContent='لا يوجد حساب بهذا الاسم. أنشئه من نموذج «حساب باسم مستخدم وكلمة مرور (بلا بريد)».';return}
      keep={uid:cur.uid};if(cur.mustChange===true)keep.mustChange=true}
    if(em===window.__me().email&&newRole!=='admin'){m.style.color='var(--crit)';m.textContent='لا يمكنك تخفيض صلاحيتك بنفسك حتى لا يُقفل النظام؛ اطلب ذلك من مدير آخر.';return}
    if(!(await window.__reauth('منح الصلاحيات إجراء حساس، أدخل كلمة المرور للمتابعة.'))){m.style.color='var(--crit)';m.textContent='أُلغي الإجراء';return}
    const unit=(document.getElementById('u-unit')||{}).value||'';if(unit&&!ROLE_UNITS.includes(unit)){m.style.color='var(--crit)';m.textContent='إدارة غير معروفة';return}
    try{await FS.collection('roles').doc(em).set(Object.assign({},keep,unit?{unit}:{},{name:val('u-name').slice(0,120),role:newRole}));await FS.collection('log').add({at:firebase.firestore.FieldValue.serverTimestamp(),ts:new Date().toISOString(),user:window.__me().email,name:window.__me().name,action:'منح صلاحية',col:'roles',id:em,summary:val('u-name')+' ('+window.__roleAr[document.getElementById('u-role').value]+(unit?' · '+((ORG_BY.get(unit)||{}).title||unit):'')+')'});m.style.color='var(--ok)';m.textContent=unit?(keep.uid?'تم الحفظ.':'تم الحفظ. يستطيع المستخدم الدخول الآن ببريده.'):'تم الحفظ بلا إدارة: لن يرى سجلات ولا تكليفات حتى تحدد إدارته.';['u-email','u-name'].forEach(i=>document.getElementById(i).value='');loadRoles();loadLog();loadSlots()}catch(err){m.style.color='var(--crit)';m.textContent=err.message}}
  if(act==='mail-perm'&&window.__mail){window.__mail.userPerms(a.dataset.e,()=>{loadRoles();loadLog()});return}
  if(act==='del-role'){if(!a.classList.contains('armed')){a.classList.add('armed');a.textContent='تأكيد الإزالة';setTimeout(()=>{a.classList.remove('armed');a.textContent='إزالة'},4000);return}if(a.dataset.e===window.__me().email){toast('لا يمكنك إزالة حسابك بنفسك');return}if(!(await window.__reauth('إزالة صلاحية إجراء حساس، أدخل كلمة المرور للمتابعة.')))return;try{await FS.collection('roles').doc(a.dataset.e).delete();await FS.collection('log').add({at:firebase.firestore.FieldValue.serverTimestamp(),ts:new Date().toISOString(),user:window.__me().email,name:window.__me().name,action:'إزالة صلاحية',col:'roles',id:a.dataset.e,summary:a.dataset.e});loadRoles();loadLog();loadSlots()}catch(err){toast(err.message)}}
});

/* ===== Ready-made authorization slots (role_slots/slot-01 … slot-20) =====
   A slot holds a prepared name, role and department. It grants nothing until an e-mail is written in it and the
   admin activates it: activation writes roles/{email} (the only document the security rules read) plus a log entry. */
const SLOT_N=20,SLOT_ID=n=>'slot-'+String(n).padStart(2,'0');
const EMAIL_RE=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
let SLOTS=[],SLOT_ROLES=new Map();
function slotMsg(t,ok){const m=document.getElementById('slots-msg');if(m){m.style.color=ok?'var(--ok)':'var(--crit)';m.textContent=t}}
function slotStatus(sl){const em=(sl.email||'').toLowerCase();if(!em)return ['p-neutral','جاهزة — بانتظار البريد'];
  const r=SLOT_ROLES.get(em);if(!r)return ['p-warn','بانتظار التفعيل'];
  if(r.role===sl.role&&(r.unit||'')===(sl.unit||'')&&(r.name||'')===(sl.name||''))return ['p-ok','مفعّلة'];
  return ['p-warn','مفعّلة — فيها تعديل لم يُطبَّق']}
async function loadSlots(){const box=document.getElementById('slots-box');if(!box)return;const FS=window.__fs();
  try{const [qs,rs]=await Promise.all([FS.collection('role_slots').get(),FS.collection('roles').get()]);
    SLOT_ROLES=new Map();rs.forEach(d=>SLOT_ROLES.set(d.id,d.data()));
    const have=new Map();qs.forEach(d=>have.set(d.id,d.data()));
    const missing=[];for(let n=1;n<=SLOT_N;n++)if(!have.has(SLOT_ID(n)))missing.push(n);
    if(missing.length){const b=FS.batch();const by=(window.__me()||{}).email||'';const at=new Date().toISOString();
      missing.forEach(n=>{const d={n,name:'',email:'',role:'editor',unit:'',by,updatedAt:at};b.set(FS.collection('role_slots').doc(SLOT_ID(n)),d);have.set(SLOT_ID(n),d)});
      await b.commit();if(missing.length===SLOT_N)toast('جُهّزت '+SLOT_N+' خانة تخويل في Firebase')}
    SLOTS=[];for(let n=1;n<=SLOT_N;n++)SLOTS.push(Object.assign({n,name:'',email:'',role:'editor',unit:''},have.get(SLOT_ID(n)),{id:SLOT_ID(n)}));
    renderSlots()}catch(e){box.textContent='تعذّر التحميل: '+(e.message||'')}}
function renderSlots(){const box=document.getElementById('slots-box');if(!box)return;
  const roleOpt=r=>[['editor','محرر'],['viewer','مشاهد'],['admin','مدير النظام']].map(([v,t])=>`<option value="${v}"${r===v?' selected':''}>${t}</option>`).join('');
  const unitOpt=u=>`<option value="">— بلا إدارة —</option>`+ROLE_UNITS.map(x=>`<option value="${x}"${u===x?' selected':''}>${esc((ORG_BY.get(x)||{}).title||x)}</option>`).join('');
  const ready=SLOTS.filter(s=>s.email).length,active=SLOTS.filter(s=>slotStatus(s)[0]==='p-ok').length;
  box.className='';box.style.gridColumn='1/-1';
  box.innerHTML=`<p style="margin:0 0 6px;font-size:12.5px"><span class="pill p-ok">مفعّلة: ${active}</span> <span class="pill p-neutral">فارغة: ${SLOT_N-ready}</span></p><div class="tablewrap" style="max-height:520px;min-height:0"><table class="slots-t"><thead><tr><th class="nosort">#</th><th class="nosort">الاسم</th><th class="nosort">البريد الإلكتروني</th><th class="nosort">الصلاحية</th><th class="nosort">الإدارة</th><th class="nosort">الحالة</th><th class="nosort"></th></tr></thead><tbody>${SLOTS.map(s=>{const [cls,txt]=slotStatus(s);return `<tr style="cursor:default" data-slot="${s.id}"><td class="n">${s.n}</td><td><input data-sf="name" value="${esc(s.name||'')}" maxlength="120" aria-label="الاسم ${s.n}" style="min-width:140px"></td><td><input data-sf="email" type="email" dir="ltr" value="${esc(s.email||'')}" maxlength="200" aria-label="البريد الإلكتروني ${s.n}" placeholder="name@example.com" style="min-width:190px"></td><td><select data-sf="role" aria-label="الصلاحية ${s.n}">${roleOpt(s.role)}</select></td><td><select data-sf="unit" aria-label="الإدارة ${s.n}">${unitOpt(s.unit||'')}</select></td><td><span class="pill ${cls}">${txt}</span></td><td><button class="btn sm ghost" data-act="slot-clear" data-slot-id="${s.id}" title="تفريغ الخانة (لا يزيل صلاحية مفعّلة)">تفريغ</button></td></tr>`}).join('')}</tbody></table></div>`}
function readSlots(){const rows=[];document.querySelectorAll('#slots-box tr[data-slot]').forEach(tr=>{const g=f=>{const e=tr.querySelector(`[data-sf="${f}"]`);return e?e.value.trim():''};
  const old=SLOTS.find(s=>s.id===tr.dataset.slot)||{};rows.push({id:tr.dataset.slot,n:old.n,name:g('name').slice(0,120),email:g('email').toLowerCase().slice(0,200),role:g('role'),unit:g('unit')})});return rows}
function checkSlots(rows){const seen=new Map();const me=(window.__me()||{}).email;
  for(const r of rows){if(!['admin','editor','viewer'].includes(r.role))return `الخانة ${r.n}: صلاحية غير معروفة`;
    if(r.unit&&!ROLE_UNITS.includes(r.unit))return `الخانة ${r.n}: إدارة غير معروفة`;
    if(!r.email)continue;if(!EMAIL_RE.test(r.email))return `الخانة ${r.n}: البريد غير صحيح`;
    if(window.__isUserLogin(r.email))return `الخانة ${r.n}: حسابات اسم المستخدم تُنشأ من نموذج «حساب باسم مستخدم وكلمة مرور (بلا بريد)»`;
    if(seen.has(r.email))return `البريد ${r.email} مكرر في الخانتين ${seen.get(r.email)} و${r.n}`;seen.set(r.email,r.n);
    if(r.email===me&&r.role!=='admin')return `الخانة ${r.n}: لا يمكنك تخفيض صلاحيتك بنفسك`}
  return ''}
function slotBatchSave(b,FS,rows){const by=(window.__me()||{}).email||'';const at=new Date().toISOString();
  rows.forEach(r=>b.set(FS.collection('role_slots').doc(r.id),{n:r.n,name:r.name,email:r.email,role:r.role,unit:r.unit,by,updatedAt:at}))}
document.addEventListener('click',async e=>{const a=e.target.closest('[data-act]');if(!a)return;const act=a.dataset.act;
  if(act==='slot-clear'){const tr=document.querySelector(`#slots-box tr[data-slot="${a.dataset.slotId}"]`);if(!tr)return;tr.querySelector('[data-sf="name"]').value='';tr.querySelector('[data-sf="email"]').value='';tr.querySelector('[data-sf="unit"]').value='';tr.querySelector('[data-sf="role"]').value='editor';slotMsg('فُرّغت الخانة، اضغط «حفظ الخانات» لحفظ التفريغ.',true);return}
  if(act!=='slots-save'&&act!=='slots-activate')return;const FS=window.__fs();
  const rows=readSlots();if(!rows.length)return;const err=checkSlots(rows);if(err){slotMsg(err);return}
  if(act==='slots-save'){a.disabled=true;try{const b=FS.batch();slotBatchSave(b,FS,rows);await b.commit();slotMsg('حُفظت الخانات. لم تُمنح أي صلاحية بعد.',true);await loadSlots()}catch(x){slotMsg(x.message||'تعذّر الحفظ')}finally{a.disabled=false}return}
  // activation: rows with an e-mail whose role document is missing or different
  const todo=rows.filter(r=>{if(!r.email)return false;const c=SLOT_ROLES.get(r.email);return !c||c.role!==r.role||(c.unit||'')!==r.unit||(c.name||'')!==r.name});
  if(!todo.length){slotMsg(rows.some(r=>r.email)?'كل الخانات المكتملة مفعّلة مسبقًا.':'اكتب بريد زميل واحد على الأقل في خانته ثم فعّل.');return}
  if(!(await window.__reauth('منح الصلاحيات إجراء حساس، أدخل كلمة المرور للمتابعة.'))){slotMsg('أُلغي الإجراء');return}
  a.disabled=true;try{const me=window.__me();const b=FS.batch();slotBatchSave(b,FS,rows);
    todo.forEach(r=>{b.set(FS.collection('roles').doc(r.email),Object.assign({},r.unit?{unit:r.unit}:{},{name:r.name,role:r.role}));
      b.set(FS.collection('log').doc(),{at:firebase.firestore.FieldValue.serverTimestamp(),ts:new Date().toISOString(),user:me.email,name:me.name||'',action:'منح صلاحية',col:'roles',id:r.email,summary:(r.name||r.email)+' ('+window.__roleAr[r.role]+(r.unit?' · '+((ORG_BY.get(r.unit)||{}).title||r.unit):'')+') — خانة '+r.n})});
    await b.commit();const noUnit=todo.filter(r=>!r.unit).length;
    slotMsg('فُعّلت '+todo.length+' خانة. يستطيع أصحابها الدخول الآن ببريدهم.'+(noUnit?' ('+noUnit+' بلا إدارة: لن يروا سجلات ولا تكليفات حتى تحدد إدارتهم)':''),true);
    loadRoles();loadLog();await loadSlots()}catch(x){slotMsg(x.message||'تعذّر التفعيل')}finally{a.disabled=false}
});
/* ===== User-name accounts (no e-mail) =====
   The admin creates the Firebase Authentication account in a second, memory-only app instance so the admin stays
   signed in, then writes roles/<name>@u.brega-sales.web.app with the new account's uid and mustChange=true, plus a log
   entry. firestore.rules accept that role only for the same uid, never as admin, and only after the password change. */
async function makeUserAccount(btn){const m=document.getElementById('mk-msg');const say=(t,ok)=>{m.style.color=ok?'var(--ok)':'var(--crit)';m.textContent=t};
  const login=val('mk-login').toLowerCase(),name=val('mk-name').slice(0,120),role=document.getElementById('mk-role').value,unit=document.getElementById('mk-unit').value||'';
  const pw=document.getElementById('mk-pw').value,pw2=document.getElementById('mk-pw2').value;
  if(!window.__LOGIN_RE.test(login)){say('اسم المستخدم من 3 إلى 30 حرفًا: حروف إنجليزية صغيرة (a-z) وأرقام فقط');document.getElementById('mk-login').focus();return}
  if(!name){say('اكتب اسم صاحب الحساب');document.getElementById('mk-name').focus();return}
  if(!['editor','viewer'].includes(role)){say('صلاحية غير مسموحة لحساب اسم المستخدم');return}
  if(unit&&!ROLE_UNITS.includes(unit)){say('إدارة غير معروفة');return}
  if(pw.length<8){say('كلمة المرور المؤقتة يجب ألا تقل عن 8 أحرف');document.getElementById('mk-pw').focus();return}
  if(pw!==pw2){say('كلمتا المرور غير متطابقتين');document.getElementById('mk-pw2').focus();return}
  const FS=window.__fs(),em=window.__loginEmail(login);
  try{const d=await FS.collection('roles').doc(em).get();if(d.exists){say('اسم المستخدم «'+login+'» مستخدم من قبل، اختر اسمًا آخر');return}}catch(err){}
  if(!(await window.__reauth('إنشاء حساب ومنحه صلاحية إجراء حساس، أدخل كلمة المرور للمتابعة.'))){say('أُلغي الإجراء');return}
  btn.disabled=true;say('جارٍ إنشاء الحساب…',true);let app=null;
  try{app=firebase.initializeApp(window.FIREBASE_CONFIG,'mk-user-'+Date.now());const a2=app.auth();
    try{await a2.setPersistence(firebase.auth.Auth.Persistence.NONE)}catch(e){}
    let cr;try{cr=await a2.createUserWithEmailAndPassword(em,pw)}catch(err){
      if(err&&err.code==='auth/email-already-in-use'){say('اسم المستخدم «'+login+'» محجوز لحساب آخر، اختر اسمًا آخر');return}throw err}
    const uid=cr.user.uid;try{await cr.user.updateProfile({displayName:name})}catch(e){}try{await a2.signOut()}catch(e){}
    const me=window.__me(),b=FS.batch();
    b.set(FS.collection('roles').doc(em),Object.assign({},unit?{unit}:{},{name,role,uid,mustChange:true}));
    b.set(FS.collection('log').doc(),{at:firebase.firestore.FieldValue.serverTimestamp(),ts:new Date().toISOString(),user:me.email,name:me.name||'',action:'إنشاء حساب باسم مستخدم',col:'roles',id:em,summary:name+' — '+login+' ('+window.__roleAr[role]+(unit?' · '+((ORG_BY.get(unit)||{}).title||unit):'')+')'});
    await b.commit();
    ['mk-login','mk-name','mk-pw','mk-pw2'].forEach(i=>{const x=document.getElementById(i);if(x)x.value=''});
    say('أُنشئ الحساب. سلّم صاحبه اسم المستخدم «'+login+'» وكلمة المرور المؤقتة؛ سيُطلب منه تغييرها عند أول دخول.'+(unit?'':' (بلا إدارة: لن يرى سجلات ولا تكليفات حتى تحدد إدارته)'),true);
    loadRoles();loadLog();loadSlots()}
  catch(err){say((window.__authErr&&window.__authErr(err))||err.message||'تعذّر إنشاء الحساب')}
  finally{btn.disabled=false;if(app)try{await app.delete()}catch(e){}}}
document.addEventListener('click',e=>{const a=e.target.closest('[data-act="mk-user"]');if(a&&!a.disabled)makeUserAccount(a)});
if(window.I18N&&I18N.add)I18N.add({'تخويلات جاهزة ({0} خانة)':'Ready-made authorizations ({0} slots)','خانات محفوظة في Firebase بصلاحية وإدارة محددة مسبقًا. جهّز الاسم والصلاحية والإدارة الآن، وعندما يصلك بريد الزميل اكتبه في خانته ثم اضغط «تفعيل الخانات المكتملة»: تُمنح كل الخانات المكتملة دفعة واحدة بتأكيد هوية واحد. الخانة دون بريد لا تمنح أي صلاحية.':'Slots saved in Firebase with a role and department set in advance. Prepare the name, role and department now; when a colleague’s e-mail arrives, type it in their slot and press “Activate completed slots”: every completed slot is granted at once with a single identity check. A slot without an e-mail grants nothing.',
 'حفظ الخانات':'Save slots','تفعيل الخانات المكتملة':'Activate completed slots','البريد الإلكتروني':'Email','الحالة':'Status','تفريغ':'Clear','— بلا إدارة —':'— No department —',
 'جاهزة — بانتظار البريد':'Ready — awaiting e-mail','بانتظار التفعيل':'Awaiting activation','مفعّلة':'Active','مفعّلة — فيها تعديل لم يُطبَّق':'Active — unapplied change',
 'مفعّلة: {0}':'Active: {0}','فارغة: {0}':'Empty: {0}','تفريغ الخانة (لا يزيل صلاحية مفعّلة)':'Clear the slot (does not remove an active role)',
 'حُفظت الخانات. لم تُمنح أي صلاحية بعد.':'Slots saved. No role has been granted yet.','فُرّغت الخانة، اضغط «حفظ الخانات» لحفظ التفريغ.':'Slot cleared; press “Save slots” to keep it.',
 'كل الخانات المكتملة مفعّلة مسبقًا.':'Every completed slot is already active.','اكتب بريد زميل واحد على الأقل في خانته ثم فعّل.':'Type at least one colleague’s e-mail in a slot, then activate.',
 'جُهّزت {0} خانة تخويل في Firebase':'{0} authorization slots prepared in Firebase','الاسم {0}':'Name {0}','البريد الإلكتروني {0}':'Email {0}','الصلاحية {0}':'Role {0}','الإدارة {0}':'Department {0}'});
if(window.I18N&&I18N.add)I18N.add({'حساب باسم مستخدم وكلمة مرور (بلا بريد)':'Account with a user name and password (no e-mail)',
 'لمن ليس له بريد إلكتروني. تنشئ الحساب هنا وتسلّم صاحبه اسم المستخدم وكلمة المرور المؤقتة، ويُطلب منه تغييرها عند أول دخول. لا يكون هذا الحساب مديرًا للنظام، ولا تُستعاد كلمة مروره بالبريد: إن نسيها فأزل صلاحيته وأنشئ له اسمًا جديدًا.':'For colleagues without an e-mail address. Create the account here and hand its owner the user name and the temporary password; they must change it at their first sign-in. This account cannot be a system administrator and its password cannot be recovered by e-mail: if it is forgotten, remove the account’s role and create a new user name.',
 'اسم المستخدم (حروف إنجليزية صغيرة وأرقام، 3 إلى 30)':'User name (lower-case English letters and digits, 3 to 30)','كلمة المرور المؤقتة (8 أحرف على الأقل)':'Temporary password (at least 8 characters)','تأكيد كلمة المرور المؤقتة':'Confirm the temporary password','إنشاء الحساب':'Create account',
 'البريد / اسم المستخدم':'E-mail / user name','اسم مستخدم':'User name','لم يغيّر كلمة المرور المؤقتة':'temporary password not changed yet','البريد الإلكتروني (أو اسم المستخدم لتعديل حسابه)':'E-mail (or the user name to edit that account)',
 'اسم المستخدم من 3 إلى 30 حرفًا: حروف إنجليزية صغيرة (a-z) وأرقام فقط':'The user name is 3 to 30 characters: lower-case letters (a-z) and digits only','اكتب اسم صاحب الحساب':'Type the account owner’s name',
 'كلمة المرور المؤقتة يجب ألا تقل عن 8 أحرف':'The temporary password must be at least 8 characters','كلمتا المرور غير متطابقتين':'The two passwords do not match','جارٍ إنشاء الحساب…':'Creating the account…',
 'حساب اسم المستخدم لا يكون مديرًا للنظام':'A user-name account cannot be a system administrator','لا يوجد حساب بهذا الاسم. أنشئه من نموذج «حساب باسم مستخدم وكلمة مرور (بلا بريد)».':'No account has this user name. Create it with the “Account with a user name and password (no e-mail)” form.',
 'صلاحية غير مسموحة لحساب اسم المستخدم':'This role is not allowed for a user-name account','تعذّر إنشاء الحساب':'Could not create the account'});
