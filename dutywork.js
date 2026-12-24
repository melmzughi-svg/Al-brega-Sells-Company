/* ===== مساحات عمل الجهات: ربط كل مهمة بأداتها وتسجيل العمل عليها =====
   - خريطة «المهمة ← الأداة»: لكل مهمة موثّقة أداة أو أكثر. الجهات التي تُوثَّق مهامها لاحقًا تُصنَّف مهامها تلقائيًا
     بحسب نصها (تقارير، بيانات، تقييم أداء، تكليفات، جهات رقابية، موازنة، معالجة وتحسين، وإلا سجل العمل).
   - مجموعة واحدة جديدة duty_work: كل بند عمل يحمل الجهة ورقم المهمة والأداة والمنفّذ والتاريخ ووقت الخادم.
     الأدوات المشتركة الست تحفظ فيها: سجل العمل، سجل المشاكل والتوصيات، المستهدفات والأداء، سجل استلام البيانات،
     الوارد والصادر والجهات الرقابية، موازنة الزبائن. لا يُمسّ أي سجل قائم.
   - التطبيقات القائمة تُفتح من بطاقة المهمة في «سياق مهمة»: ما يُحفظ فيها يُربط بالمهمة تلقائيًا، وللتطبيقات التي
     تعرض بيانات مستوردة زر «تسجيل متابعة».
   - صفحة الجهة: شريط «المطلوب اليوم / المتأخر / بانتظار الاعتماد»، وتغطية المهام تُحسب من هذا الربط.
   يُحمَّل بعد duties.js (window.__dt) وقبل periodic.js. */
(function(){
"use strict";
const D=window.__dt;if(!D){console.warn('dutywork: duties.js missing');return}
const {DT,HK,tr,me,isAdmin,canWrite,myU,seesAll,all,dutiesOf,dutyTag,dutyTxt,uTitle,unitTree,deptUnits,isOpen,isLate,issuerSide,setTab,errMsg}=D;
const FS=()=>window.__fs&&window.__fs();
const EN=()=>!!(window.I18N&&I18N.lang==='en');
const nowISO=()=>new Date().toISOString();
const W={list:new Map(),idx:new Map(),loaded:false,err:'',subs:[],unit:'',cfg:{heads:{},regions:{}},ctx:null,ui:{allDuties:false,q:''}};
S.dw=W;

/* ---------- scope: a unit sees itself and everything below it (ids are hierarchical: parent + '-' + child) ---------- */
const under=(u,base)=>!!u&&!!base&&(u===base||u.startsWith(base+'-'));
const inScope=u=>seesAll()||under(u,myU());
const canEdit=u=>canWrite()&&(isAdmin()||myU()==='gm'||under(u,myU()));
/* مسار الجهة في الهيكل (هي وما فوقها حتى الإدارة): تُبنى عليه استعلامات النطاق وتتحقق منه القواعد */
const pathOf=u=>u==='gm'||u==='board'?[u]:orgPath(u).map(o=>o.id).filter(x=>x!=='gm'&&x!=='board');

/* ---------- periods ---------- */
const addD=(d,n)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const wkStart=d=>{const x=new Date(d+'T00:00:00Z');return addD(d,-x.getUTCDay())};      // الأسبوع يبدأ الأحد
const mEnd=(y,m)=>new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
function period(kind,ref){ref=ref||TODAY_ISO;const y=+ref.slice(0,4),m=+ref.slice(5,7);
  if(kind==='d')return {kind,key:ref,from:ref,to:ref};
  if(kind==='w'){const f=wkStart(ref);return {kind,key:f,from:f,to:addD(f,6)}}
  if(kind==='m')return {kind,key:ref.slice(0,7),from:ref.slice(0,7)+'-01',to:mEnd(y,m)};
  if(kind==='q'){const q=Math.ceil(m/3),fm=(q-1)*3+1;return {kind,key:y+'-Q'+q,from:y+'-'+String(fm).padStart(2,'0')+'-01',to:mEnd(y,fm+2)}}
  return {kind:'y',key:String(y),from:y+'-01-01',to:y+'-12-31'}}
const prevPeriod=p=>period(p.kind,addD(p.from,-1));
const nextPeriod=p=>period(p.kind,addD(p.to,1));
const MON=[['يناير','January'],['فبراير','February'],['مارس','March'],['أبريل','April'],['مايو','May'],['يونيو','June'],['يوليو','July'],['أغسطس','August'],['سبتمبر','September'],['أكتوبر','October'],['نوفمبر','November'],['ديسمبر','December']];
const mName=k=>tr(...MON[+k.slice(5,7)-1])+' '+k.slice(0,4);
function periodLabel(p){if(p.kind==='d')return fd(p.from);if(p.kind==='w')return tr('الأسبوع','Week')+' '+fd(p.from)+' – '+fd(p.to);
  if(p.kind==='m')return mName(p.key);if(p.kind==='q')return tr('الربع ','Q')+p.key.slice(6)+' '+p.key.slice(0,4);return tr('سنة ','Year ')+p.key}

/* ---------- tools ---------- */
const IC={
 log:'<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/>',
 iss:'<path d="M12 3 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>',
 tgt:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>',
 dat:'<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>',
 io:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
 bud:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
 rep:'<path d="M6 3h9l4 4v14H6z"/><path d="M9 17v-4M12 17v-7M15 17v-2"/>',
 app:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 12h6M12 9v6"/>',
 asg:'<path d="M4 12 20 4l-6 16-3-7z"/><path d="m11 13 9-9"/>'};
const ic=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${IC[k]||IC.app}</svg>`;
/* kind: reg = سجل في duty_work · app = تطبيق قائم يُفتح في سياق المهمة · nav = انتقال داخل مركز المهام */
const TOOLS={
 log:{kind:'reg',ar:'سجل العمل',en:'Work log',add:['تسجيل عمل','Log work'],ico:'log'},
 iss:{kind:'reg',ar:'المشاكل والتوصيات',en:'Issues & recommendations',add:['بند جديد','New item'],ico:'iss'},
 tgt:{kind:'reg',ar:'المستهدفات والأداء',en:'Targets & performance',add:['مستهدف جديد','New target'],ico:'tgt'},
 dat:{kind:'reg',ar:'استلام البيانات',en:'Data receipt register',add:['بيان مطلوب جديد','New required item'],ico:'dat'},
 io:{kind:'reg',ar:'الوارد والصادر',en:'Incoming & outgoing',add:['قيد جديد','New entry'],ico:'io'},
 bud:{kind:'reg',ar:'موازنة الزبائن',en:'Customer budget',add:['بند موازنة','Budget line'],ico:'bud'},
 asg:{kind:'nav',ar:'التكليفات',en:'Assignments',ico:'asg'},
 rep:{kind:'nav',ar:'التقارير الدورية',en:'Periodic reports',ico:'rep'},
 ctr:{kind:'app',ar:'العقود والتمديدات',en:'Contracts & extensions',view:'contracts',cols:['contracts','extensions','letters'],more:[['ext','التمديدات والمراسلات','Extensions & letters']]},
 needs:{kind:'app',ar:'كشوفات الاحتياجات',en:'Needs sheets',view:'needs',cols:['needs','batches']},
 cs:{kind:'app',ar:'خدمة الزبائن',en:'Customer service',view:'cs',cols:['tickets','notices','companies']},
 dir:{kind:'app',ar:'دليل الزبائن والمحطات',en:'Customers directory',view:'dir',cols:['companies']},
 esign:{kind:'app',ar:'التوقيع الإلكتروني',en:'E-signature',view:'esign',cols:[],auto:1},
 fuel:{kind:'app',ar:'تحليل احتياجات الوقود',en:'Fuel needs analysis',view:'fuel',cols:[],auto:1},
 debt:{kind:'app',ar:'لوحة الديون والتحصيل',en:'Debts & collection',view:'debts',cols:[],ro:1,auto:1},
 sms:{kind:'app',ar:'لوحة SMS055',en:'SMS055 dashboard',view:'sms055',cols:[],ro:1},
 sales:{kind:'app',ar:'تحليل المبيعات',en:'Sales analysis',view:'sales',cols:[],ro:1},
 trf:{kind:'app',ar:'حركة التحويلات والاستلام',en:'Transfers & receipts',view:'transfers',cols:[],ro:1,more:[['receipts','أذونات الاستلام','Receipts']]}};
const tLabel=t=>{const T=TOOLS[t];return T?tr(T.ar,T.en):t};

/* duty → tools and periodicity (d يومي · w أسبوعي · m شهري · q ربع سنوي · y سنوي · x عند الحدوث), in the order of each unit's duties */
const SALES9=['tgt+sales:m','cs+dir:d','trf:d','debt:m','dir:w','fuel+needs:m','cs:d','rep+sales:m','log:x'];
const AREA5=['dat:w','rep+dat:w','asg+iss:d','log:x','rep+sales:m'];
const MAP={
 gm:['log+esign:y','asg:d','fuel+needs:m','trf+iss:d','ctr+esign:x','debt+sms:m','iss:q','rep:m'],
 w:SALES9,e:SALES9,
 ca:['ctr:w','debt:m','debt:m','debt+sms:m','debt:m','rep+debt+sales:m'],
 'gm-rep':['asg:d','asg:w','ctr:x','rep+dat:d','needs+fuel:x','asg:w'],
 'gm-rep-a':['fuel:x','iss:m'],'gm-rep-r':['ctr:x','rep:w'],'gm-rep-f':['io:d'],
 'gm-fo':['rep+dat:w','tgt:m','rep:w','asg:d','iss:m','asg:w','sales+sms:d','bud:y','asg:d','io:x','iss:x','tgt:w'],
 'gm-fo-ip':['rep+dat:w','tgt:m','rep:w','sales+sms:d','bud:y'],
 'gm-fo-tr':AREA5,'gm-fo-br':AREA5,'gm-fo-ms':AREA5,'gm-fo-zw':AREA5,'gm-fo-sb':AREA5,
 'gm-fo-is':['iss:m','tgt:q','dat:q','log:x']};
/* مهام تُوثَّق لاحقًا أو يعدّلها مدير النظام: تُصنَّف من نصها */
const CLASS=[[/تقرير|تقارير/,'rep','m'],[/بيانات|احصا|تجميع/,'dat','w'],[/تقييم|مستهدف|مؤشر|اداء/,'tgt','m'],[/تكليف|توزيع المهام|متابعه تنفيذ/,'asg','d'],
 [/رقابي|ديوان المحاسبه|المراجعه الداخليه|مراسلات/,'io','x'],[/موازن/,'bud','y'],[/مشاكل|مشكل|معالج|تحسين|تطوير|مقترح|توصي/,'iss','m']];
function classify(d){const s=norm((d.tag||'')+' '+(d.txt||''));for(const [re,t,p] of CLASS)if(re.test(s))return {tools:[t],per:p,auto:true};return {tools:['log'],per:'x',auto:true}}
function plan(u,n){const d=dutiesOf(u)[n-1];if(!d)return {tools:['log'],per:'x'};const m=MAP[u],mm=D.META[u]||{};
  if(m&&m[n-1]&&!mm.admin){const [ts,p]=m[n-1].split(':');return {tools:ts.split('+'),per:p}}
  return classify(d)}
const toolsOf=(u,n)=>{const t=plan(u,n).tools.slice();if(!t.includes('log'))t.push('log');return t};
const PER={d:['يومي','Daily'],w:['أسبوعي','Weekly'],m:['شهري','Monthly'],q:['ربع سنوي','Quarterly'],y:['سنوي','Annual'],x:['عند الحدوث','As it occurs']};

/* ---------- register definitions (schema-driven forms and tables) ---------- */
const ST={
 log:{done:['منجز','Done','p-ok'],progress:['جارٍ','In progress','p-warn']},
 iss:{open:['مفتوح','Open','p-info'],progress:['قيد المعالجة','In progress','p-warn'],done:['منفَّذ','Done','p-ok'],dropped:['مصروف عنه','Dropped','p-neutral']},
 io:{open:['بانتظار الرد','Awaiting reply','p-warn'],replied:['تم الرد','Replied','p-ok'],info:['للعلم','For information','p-neutral'],closed:['مغلق','Closed','p-neutral']},
 rcv:{ok:['مستلم','Received','p-info'],reviewed:['روجِع','Reviewed','p-ok'],returned:['أُعيد للاستكمال','Returned','p-warn']}};
const opts=m=>Object.keys(m).map(k=>[k,m[k][0],m[k][1]]);
const LOGT=[['عمل منجز','Work done'],['مراسلة','Correspondence'],['محضر','Minutes'],['مذكرة','Memo'],['سياسة','Policy'],['متابعة','Follow-up'],['أخرى','Other']].map(x=>[x[0],x[0],x[1]]);
const ISST=[['مشكلة','Problem'],['مشكلة طارئة','Urgent problem'],['اختناق توزيع','Distribution bottleneck'],['توصية','Recommendation'],['مقترح تحسين','Improvement proposal'],['مقترح رقمنة','Digitisation proposal'],['طلب تطوير المنظومة','System change request'],['ملاحظة على الضوابط','Note on rules']].map(x=>[x[0],x[0],x[1]]);
const FREQ=[['d','يومي','Daily'],['w','أسبوعي','Weekly'],['m','شهري','Monthly'],['q','ربع سنوي','Quarterly'],['y','سنوي','Annual']];
const YN=[['','لا','No'],['1','نعم','Yes']];
/* field: [key, ar, en, type, options] · types: text textarea date number month select unit */
const REG={
 log:[['title','ما الذي أُنجز','What was done','text',{req:1,full:1}],['cat','النوع','Type','select',{o:LOGT,def:'عمل منجز'}],['date','التاريخ','Date','date',{req:1}],
   ['status','الحالة','Status','select',{o:opts(ST.log),def:'done'}],['ref','المرجع','Reference','text'],['note','ملاحظات أو معوقات','Notes or obstacles','textarea',{full:1}]],
 iss:[['title','الموضوع','Subject','text',{req:1,full:1}],['cat','التصنيف','Category','select',{o:ISST,def:'مشكلة'}],['urgent','عاجل','Urgent','select',{o:YN}],
   ['about','الجهة المعنية','Unit concerned','unit'],['owner','المسؤول عن المعالجة','Owner','text'],['date','تاريخ التسجيل','Date','date',{req:1}],['due','موعد المعالجة','Due date','date'],
   ['status','الحالة','Status','select',{o:opts(ST.iss),def:'open'}],['note','التفاصيل والحل المقترح','Details and proposed solution','textarea',{full:1}]],
 tgt:[['title','المؤشر','Indicator','text',{req:1,full:1}],['about','الجهة المقيَّمة','Unit measured','unit'],['period','الفترة (شهر)','Period (month)','month',{req:1}],
   ['src','مصدر المتحقق','Source of the actual','select',{o:[['','يُسجَّل هنا','Recorded here'],['sales','من تحليل المبيعات (منتج)','From sales analysis (product)']]}],
   ['product','المنتج (عند السحب من المبيعات)','Product (when read from sales)','text'],['uom','وحدة القياس','Unit of measure','text'],
   ['target','المستهدف','Target','number',{req:1}],['actual','المتحقق','Actual','number'],['reason','سبب الانحراف','Reason for the deviation','textarea',{full:1}],['date','تاريخ التسجيل','Date','date',{req:1}]],
 dat:[['title','البيان أو التقرير المطلوب','Required data or report','text',{req:1,full:1}],['about','الجهة المُرسِلة','Sending unit','unit'],['party','أو جهة أخرى','Or another party','text'],
   ['freq','الدورية','Frequency','select',{o:FREQ,def:'m'}],['dueDay','يوم الاستحقاق (من الأسبوع 1–7 أو من الشهر 1–31)','Due day (of week 1–7 or of month 1–31)','number'],
   ['note','القالب الموحّد أو الملاحظات','Unified template or notes','textarea',{full:1}],['date','تاريخ التسجيل','Date','date',{req:1}]],
 rcv:[['date','تاريخ الورود','Date received','date',{req:1}],['sender','المُرسِل','Sender','text'],['status','نتيجة المراجعة','Review result','select',{o:opts(ST.rcv),def:'ok'}],['ref','المرجع','Reference','text'],['note','ملاحظات المراجعة','Review notes','textarea',{full:1}]],
 io:[['dir','الاتجاه','Direction','select',{o:[['in','وارد','Incoming'],['out','صادر','Outgoing']],def:'in',req:1}],['party','الجهة','Party','text',{req:1}],['oversight','جهة رقابية','Oversight body','select',{o:YN}],
   ['title','الموضوع','Subject','text',{req:1,full:1}],['ref','رقم المرجع','Reference no.','text'],['date','التاريخ','Date','date',{req:1}],['due','موعد الرد','Reply due','date'],['repliedAt','تاريخ الرد','Replied on','date'],
   ['status','الحالة','Status','select',{o:opts(ST.io),def:'open'}],['note','ملاحظات','Notes','textarea',{full:1}]],
 bud:[['title','الزبون','Customer','text',{req:1,full:1}],['about','الجهة','Unit','unit'],['period','الفترة (مثل 2027 أو 2027-Q1)','Period (e.g. 2027 or 2027-Q1)','text',{req:1}],['product','المنتج','Product','text'],
   ['qty','الكمية','Quantity','number'],['uom','وحدة القياس','Unit of measure','text'],['value','القيمة (دينار)','Value (LYD)','number'],['note','ملاحظات','Notes','textarea',{full:1}],['date','تاريخ الإدخال','Date','date',{req:1}]],
 follow:[['title','الموضوع','Subject','text',{req:1,full:1}],['date','التاريخ','Date','date',{req:1}],['note','ما تبيّن والإجراء المتخذ','Findings and action taken','textarea',{full:1,req:1}]]};
const NUMS=['target','actual','qty','value','dueDay'];
/* ما يُسجَّل في كل أداة (يظهر أعلى صفحة الأداة) */
const HINT={
 log:['سجّل كل عمل أنجزته تحت هذه المهمة: موضوعه ونوعه وتاريخه وحالته.','Log every piece of work done under this duty: subject, type, date and status.'],
 iss:['سجّل المشكلة أو التوصية أو المقترح مع المسؤول وموعد المعالجة، وحدّث حالته حتى يُنفَّذ.','Record the problem, recommendation or proposal with its owner and due date, and update it until done.'],
 tgt:['حدّد المستهدف لكل مؤشر وفترة، ثم سجّل المتحقق (أو اسحبه من تحليل المبيعات) وسبب الانحراف.','Set the target per indicator and period, then record the actual (or read it from sales analysis) and the reason for any deviation.'],
 dat:['عرّف البيانات والتقارير المطلوبة من كل جهة ودوريتها، ثم سجّل استلامها: من أرسل ومتى، ومن تأخر.','Define the data and reports required from each unit and how often, then register receipt: who sent, when, and who is late.'],
 io:['قيّد الوارد والصادر مع موعد الرد. مراسلات الجهات الرقابية تُعلَّم لمتابعة التأخر عن الرد.','Register incoming and outgoing items with the reply due date. Oversight bodies are flagged to follow late replies.'],
 bud:['أدخل موازنة كل زبون لكل جهة وفترة بالكمية والقيمة، فتتجمع تلقائيًا.','Enter each customer’s budget per unit and period by quantity and value; totals are compiled automatically.'],
 app:['افتح التطبيق من هنا: ما تحفظه فيه يُسجَّل على هذه المهمة تلقائيًا، أو سجّل متابعة لما اطّلعت عليه.','Open the application from here: what you save there is logged on this duty automatically, or record a follow-up of what you reviewed.']};

/* ---------- data ---------- */
/* سجل «الوارد والصادر» يُقرأ من قسم البريد (mail.js): قيد لكل جهة أُحيلت إليها المراسلة. القيود القديمة التي نُقلت إلى البريد تُخفى هنا حتى لا تُحسب مرتين. */
const MAIL=()=>window.__mail||null;
const isMailId=id=>String(id||'').startsWith('mail:');
const openMail=id=>{const m=MAIL(),k=String(id||'').replace(/^mail:/,'').split('|')[0];if(!m||!m.open(k))toast(tr('لا تملك صلاحية الاطلاع على هذه المراسلة، أو لم تعد متاحة','You may not see this letter, or it is no longer available'))};
let _ent=null;
const entries=()=>{if(_ent)return _ent;const own=[...W.list.values()];let mv=null,rows=[];try{const m=MAIL();if(m){mv=m.moved();rows=m.work()}}catch(e){}
  return _ent=(mv&&mv.size?own.filter(e=>!(e.tool==='io'&&mv.has(e.id))):own).concat(rows)};
function mailChanged(){_ent=null;reindex();D.refresh();if(window.__periodic)try{window.__periodic.changed()}catch(e){}}
const dOf=e=>e.date||(e.ts||'').slice(0,10);
const live=e=>e.k!=='item';                         // تعريف البيان المطلوب ليس «عملًا» بحد ذاته
function reindex(){W.idx=new Map();entries().forEach(e=>{if(!live(e))return;const k=e.unit+'|'+e.duty;W.idx.set(k,(W.idx.get(k)||0)+1)})}
function apply(qs,tag){qs.docChanges().forEach(ch=>{const id=ch.doc.id;if(ch.type==='removed'){const o=W.list.get(id);if(o){o._t.delete(tag);if(!o._t.size)W.list.delete(id)}}
    else{const prev=W.list.get(id);const t=prev?prev._t:new Set();t.add(tag);W.list.set(id,Object.assign({id,_t:t},ch.doc.data()))}});
  W.loaded=true;W.err='';_ent=null;reindex();D.refresh();if(window.__periodic)try{window.__periodic.changed()}catch(e){}}
async function start(){
  await window.appRuntime.use('db');const m=me();if(!m||!FS())return;
  try{const r=await FS().collection('roles').doc(m.email).get();W.unit=(r.exists&&r.data().unit)||''}catch(e){}
  W.subs.forEach(u=>u());W.subs=[];
  const col=FS().collection('duty_work'),onErr=e=>{W.loaded=true;W.err=(e&&e.code)||'error';D.refresh()};
  const top=m.role==='admin'||W.unit==='gm'||W.unit==='board';
  if(top)W.subs.push(col.onSnapshot(qs=>apply(qs,'all'),onErr));
  else if(W.unit)W.subs.push(col.where('path','array-contains',W.unit).onSnapshot(qs=>apply(qs,'own'),onErr));
  else W.loaded=true;
  W.subs.push(FS().collection('config').doc('dutywork').onSnapshot(d=>{const x=(d.exists&&d.data())||{};W.cfg={heads:x.heads||{},regions:x.regions||{}};D.refresh()},()=>{}));
  D.refresh()}

/* events: every recorded act on a duty inside [from,to] — work entries, department records, assignment moves */
function events(units,from,to){const U=units instanceof Set?units:new Set(units),out=[],inR=d=>d&&d>=from&&d<=to;
  entries().forEach(e=>{if(!U.has(e.unit)||!live(e))return;const d=dOf(e);
    if(inR(d))out.push({src:'work',id:e.id,unit:e.unit,duty:+e.duty||0,date:d,ts:e.ts||d,title:e.title||'',tool:e.tool,by:e.byName||e.by||'',st:e.status||''});
    (e.log||[]).forEach(l=>{const ld=(l.ts||'').slice(0,10);if(ld!==d&&inR(ld))out.push({src:'work',upd:1,id:e.id,unit:e.unit,duty:+e.duty||0,date:ld,ts:l.ts,title:e.title||'',tool:e.tool,by:l.name||l.by||'',st:e.status||''})})});
  (S.records||[]).forEach(r=>{if(!U.has(r.unit))return;const d=r.date||(r.createdAt||'').slice(0,10);if(inR(d))out.push({src:'rec',id:r.id,unit:r.unit,duty:+r.duty||0,date:d,ts:r.createdAt||d,title:r.title||'',tool:'rec',by:r.by||r.createdBy||'',st:r.status||''})});
  all().forEach(a=>{const u=a.dutyUnit||a.toUnit;if(!U.has(u))return;(a.log||[]).forEach(l=>{const d=(l.ts||'').slice(0,10);if(inR(d))out.push({src:'asg',id:a.id,unit:u,duty:+a.duty||0,date:d,ts:l.ts,title:a.title||'',tool:'asg',act:l.act,by:l.name||l.by||'',st:a.status})})});
  return out.sort((a,b)=>String(a.ts).localeCompare(String(b.ts)))}
const hasWork=(u,n,p)=>events([u],p.from,p.to).some(e=>e.duty===n);

/* late items of the registers */
const issLate=e=>e.tool==='iss'&&(e.status==='open'||e.status==='progress')&&e.due&&e.due<TODAY_ISO;
const ioLate=e=>e.tool==='io'&&e.status==='open'&&e.due&&e.due<TODAY_ISO;
/* required data item: current period and its due date */
function itemDue(it,ref){const p=period(it.freq||'m',ref||TODAY_ISO),n=Math.round(Number(it.dueDay))||0;let due=p.to;
  if(it.freq==='w'&&n>=1&&n<=7)due=addD(p.from,n-1);
  else if((it.freq==='m'||it.freq==='q'||it.freq==='y')&&n>=1&&n<=31){const last=+mEnd(+p.from.slice(0,4),+p.from.slice(5,7)).slice(8);due=p.from.slice(0,8)+String(Math.min(n,last)).padStart(2,'0')}
  return {p,due}}
const receiptsOf=(it,key)=>entries().filter(e=>e.tool==='dat'&&e.k==='rcv'&&e.item===it.id&&(!key||e.period===key));
function itemState(it,ref){const {p,due}=itemDue(it,ref),r=receiptsOf(it,p.key)[0];
  if(r)return {p,due,r,st:dOf(r)<=due?'ontime':'lateRcv'};return {p,due,r:null,st:due<TODAY_ISO?'missing':'pending'}}
const DST={ontime:['ورد في موعده','Received on time','p-ok'],lateRcv:['ورد متأخرًا','Received late','p-warn'],missing:['متأخر لم يرد','Late, not received','p-crit'],pending:['لم يحن موعده','Not due yet','p-neutral']};
const lateItems=units=>{const U=new Set(units);return entries().filter(e=>U.has(e.unit)&&(issLate(e)||ioLate(e)||(e.tool==='dat'&&e.k==='item'&&itemState(e).st==='missing')))};

/* ---------- sales figures for targets ---------- */
function salesRows(){const cx=window.__cx;if(!cx)return null;const s=cx.ST.sales;if(!s.loaded){if(!s.loading)cx.load('sales').then(()=>D.refresh());return null}if(s.err)return null;try{return cx.data('sales')}catch(e){return null}}
function regionOf(u){let x=u;while(x){const r=W.cfg.regions[x];if(r&&((r.rgn||[]).length||(r.wn||[]).length))return r;const o=ORG_BY.get(x);x=o&&o.parent&&o.parent!=='gm'&&o.parent!=='board'?o.parent:''}return null}
const WIDE=u=>u==='gm'||u==='board'||under(u,'ca')||u==='gm-fo'||u==='gm-fo-ip'||under(u,'gm-rep');   // جهات اختصاصها كل الشركة
function salesFor(u,from,to){const rows=salesRows();if(!rows)return {err:(window.__cx&&window.__cx.ST.sales.err)?'denied':'loading'};
  let R=rows.filter(r=>r.d>=from&&r.d<=to);
  if(!WIDE(u)){const rg=regionOf(u);if(!rg)return {err:'unmapped'};const a=new Set(rg.rgn||[]),b=new Set(rg.wn||[]);R=R.filter(r=>a.has(r.rgn)||b.has(r.wn))}
  return {rows:R}}
function salesActual(e){const p=period('m',(e.period||'')+'-01'),x=salesFor(e.about||e.unit,p.from.slice(0,7)+'-01',p.to);if(x.err)return x;
  const q=norm(e.product||'');const R=x.rows.filter(r=>!q||norm(r.pn||r.p||'').includes(q));const by={};R.forEach(r=>{by[r.u||'']=(by[r.u||'']||0)+(+r.q||0)});
  const u=Object.keys(by).sort((a,b)=>by[b]-by[a])[0];return {v:u==null?null:by[u],uom:u||'',n:R.length}}
const nf=v=>v==null||v===''||!isFinite(v)?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:2});
function tgtCalc(e){let actual=e.actual==null||e.actual===''?null:Number(e.actual),srcNote='';
  if(e.src==='sales'){const s=salesActual(e);if(s.err){actual=null;srcNote=s.err==='unmapped'?tr('لم تُربط المنطقة بعد','Region not mapped yet'):s.err==='denied'?tr('لا صلاحية على بيانات المبيعات','No access to sales data'):tr('جارٍ التحميل…','Loading…')}
    else if(!s.n){actual=null;srcNote=tr('لا مبيعات مستوردة لهذه الفترة','No imported sales for this period')}else{actual=s.v;srcNote=tr('من تحليل المبيعات','from sales analysis')+(s.uom?' · '+s.uom:'')}}
  const t=Number(e.target);const pct=actual!=null&&t?Math.round(actual/t*1000)/10:null;return {actual,pct,dev:actual!=null&&isFinite(t)?actual-t:null,srcNote}}

/* ---------- duty card + unit page hooks ---------- */
HK.covered=(u,n)=>W.idx.has(u+'|'+n);
HK.dutyBtn=(u,d,n)=>{const ts=toolsOf(u,n),c=W.idx.get(u+'|'+n)||0,ok=inScope(u),p=plan(u,n);
  return `${c?`<span><b class="num">${c}</b> ${esc(tr('بند عمل','work items'))}</span>`:''}<span class="dw-per" data-tip="${esc(tr('دورية المهمة','Duty frequency'))}">${esc(tr(...PER[p.per]))}</span>
   <span class="dw-tools">${ts.map((t,i)=>ok?`<button type="button" class="btn sm ${i?'ghost':''} dw-tb" data-dw-open="${esc(u)}|${n}|${t}">${ic(TOOLS[t].ico||'app')}${esc(tLabel(t))}</button>`:`<span class="dw-chip">${esc(tLabel(t))}</span>`).join('')}</span>`};
function openTool(u,n,t){const T=TOOLS[t];if(!T)return;
  if(t==='asg'){setTab('tasks',{duty:u+'|'+n,f:'all',u:'',tool:null});return}
  if(t==='rep'){if(window.__periodic){window.__periodic.open(u);return}}
  DT.ui.tool={u,n:+n,t};DT.ui.tab='guide';DT.ui.unit=u;W.ui.allDuties=false;W.ui.q='';if(S.view!=='duties')go('duties');else render();window.scrollTo(0,0);
  if(t==='tgt')salesRows()}

/* what is required today / late / awaiting approval for a unit and the units below it */
function board(id){const units=deptUnits(id).filter(u=>inScope(u)),U=new Set(units),req=[],late=[],wait=[];
  units.forEach(u=>dutiesOf(u).forEach((d,i)=>{const n=i+1,pl=plan(u,n);if(pl.per==='x')return;const p=period(pl.per);if(hasWork(u,n,p))return;
    req.push({k:'duty',u,n,t:dutyTag(d),s:pl.per==='d'?tr('لم يُسجَّل عمل اليوم','nothing recorded today'):pl.per==='w'?tr('لم يُسجَّل عمل هذا الأسبوع','nothing recorded this week'):pl.per==='m'?tr('لم يُسجَّل عمل هذا الشهر','nothing recorded this month'):pl.per==='q'?tr('لم يُسجَّل عمل هذا الربع','nothing recorded this quarter'):tr('لم يُسجَّل عمل هذه السنة','nothing recorded this year'),per:pl.per,tool:pl.tools[0]})}));
  const ord={d:0,w:1,m:2,q:3,y:4};req.sort((a,b)=>ord[a.per]-ord[b.per]);
  const A=all().filter(a=>U.has(a.dutyUnit||a.toUnit)||U.has(a.toUnit));
  A.filter(a=>isOpen(a)&&a.due===TODAY_ISO).forEach(a=>req.unshift({k:'asg',id:a.id,t:a.title,s:tr('تكليف موعده اليوم','assignment due today')}));
  entries().filter(e=>U.has(e.unit)&&((e.tool==='iss'&&(e.status==='open'||e.status==='progress'))||(e.tool==='io'&&e.status==='open'))&&e.due===TODAY_ISO).forEach(e=>req.unshift({k:'work',e,t:e.title,s:e.tool==='io'?tr('رد موعده اليوم','reply due today'):tr('معالجة موعدها اليوم','due today')}));
  entries().filter(e=>U.has(e.unit)&&e.tool==='dat'&&e.k==='item').forEach(e=>{const s=itemState(e);if(s.st==='pending'&&s.due===TODAY_ISO)req.unshift({k:'work',e,t:e.title,s:tr('بيان يُنتظر وروده اليوم','data expected today')})});
  A.filter(isLate).forEach(a=>late.push({k:'asg',id:a.id,t:a.title,s:tr('تكليف متأخر منذ','assignment overdue since')+' '+fd(a.due)}));
  lateItems(units).forEach(e=>late.push({k:'work',e,t:e.title,s:e.tool==='io'?tr('تأخر الرد منذ','reply overdue since')+' '+fd(e.due):e.tool==='dat'?tr('بيان لم يرد، موعده','data not received, due')+' '+fd(itemState(e).due):tr('تأخرت المعالجة منذ','overdue since')+' '+fd(e.due)}));
  A.filter(a=>a.status==='review').forEach(a=>wait.push({k:'asg',id:a.id,t:a.title,s:issuerSide(a)?tr('تكليف بانتظار اعتمادك','assignment awaiting your approval'):tr('تكليف بانتظار اعتماد الجهة المُصدِرة','assignment awaiting the issuer’s approval')}));
  if(window.__periodic)try{window.__periodic.waiting(units).forEach(x=>wait.push(x))}catch(e){}
  if(window.__periodic)try{window.__periodic.overdue(units).forEach(x=>late.push(x))}catch(e){}
  return {req,late,wait,today:events(units,TODAY_ISO,TODAY_ISO).length}}
function bItem(x){const a=x.k==='asg'?`data-dt-open="${esc(x.id)}"`:x.k==='duty'?`data-dw-open="${esc(x.u)}|${x.n}|${x.tool}"`:x.k==='work'?`data-dw-go="${esc(x.e.id)}"`:x.k==='rep'?`data-pr-open="${esc(x.id)}"`:'';
  return `<li><button type="button" ${a}><b dir="auto">${esc(x.t)}</b><small>${esc(x.s)}${x.k==='duty'?' · '+esc(uTitle(x.u))+' · '+esc(tr('المهمة','duty'))+' '+x.n:''}</small></button></li>`}
HK.unitTop=id=>{if(!inScope(id))return '';const b=board(id);
  const col=(cls,title,list,empty)=>`<div class="dw-bc ${cls}"><h4>${esc(title)} <span class="num">${list.length}</span></h4>${list.length?`<ul>${list.slice(0,6).map(bItem).join('')}</ul>${list.length>6?`<details><summary>${esc(tr('عرض الكل','Show all'))} (${list.length})</summary><ul>${list.slice(6).map(bItem).join('')}</ul></details>`:''}`:`<p class="muted">${esc(empty)}</p>`}</div>`;
  return `<section class="panel dw-board" id="dw-board"><div class="xd-ph"><h3 class="section-title">${esc(tr('مساحة العمل','Workspace'))} <small>${esc(fd(TODAY_ISO))}</small></h3><span class="muted">${b.today?`<b class="num">${b.today}</b> ${esc(tr('بند عمل سُجِّل اليوم','work items recorded today'))}`:esc(tr('لم يُسجَّل عمل اليوم بعد','No work recorded today yet'))}</span>
    <div class="dt-acts">${window.__periodic?`<button type="button" class="btn sm" data-pr-unit="${esc(id)}">${ic('rep')}${esc(tr('التقارير الدورية للجهة','Unit periodic reports'))}</button>`:''}${isAdmin()?`<button type="button" class="btn sm ghost" data-dw="cfg">${esc(tr('مسؤولو الجهات وربط المناطق','Unit heads & regions'))}</button>`:''}</div></div>
   ${W.err?`<div class="banner">${esc(tr('تعذّر تحميل سجل العمل','Could not load the work register'))} (${esc(W.err)}). ${isAdmin()?esc(tr('انشر ملف القواعد الجديد firestore.rules.','Publish the new firestore.rules.')):''}</div>`:''}
   <div class="dw-bg">${col('req',tr('المطلوب اليوم','Required today'),b.req,tr('لا شيء مطلوب الآن','Nothing required now'))}${col('late',tr('المتأخر','Overdue'),b.late,tr('لا تأخير','Nothing overdue'))}${col('wait',tr('بانتظار الاعتماد','Awaiting approval'),b.wait,tr('لا شيء بانتظار الاعتماد','Nothing awaiting approval'))}</div></section>`};

/* ---------- tool page ---------- */
const pill=(m,k)=>{const x=m[k];return x?`<span class="pill ${x[2]}">${esc(tr(x[0],x[1]))}</span>`:''};
const who=e=>esc(e.byName||e.by||'');
const unitName=u=>u?esc(uTitle(u)):'';
function rowsFor(u,n,t){return entries().filter(e=>e.unit===u&&e.tool===t&&(W.ui.allDuties||+e.duty===+n)).filter(e=>!W.ui.q||norm([e.title,e.note,e.party,e.owner,e.ref,e.product].join(' ')).includes(norm(W.ui.q))).sort((a,b)=>String(b.ts||'').localeCompare(String(a.ts||'')))}
function table(heads,rows,empty){return rows.length?`<div class="tablewrap dw-tw"><table><thead><tr>${heads.map(h=>`<th class="nosort">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:`<div class="panel dt-empty dw-empty"><b>${esc(empty)}</b></div>`}
const trow=(e,cells)=>`<tr data-dw-edit="${esc(e.id)}" tabindex="0">${cells.map(c=>`<td>${c}</td>`).join('')}</tr>`;
const dutyCell=e=>W.ui.allDuties?`<span class="num">${+e.duty||'—'}</span>`:null;
function regTable(u,n,t){const R=rowsFor(u,n,t),dc=W.ui.allDuties,H=h=>dc?[tr('المهمة','Duty'),...h]:h,C=(e,c)=>trow(e,dc?[dutyCell(e),...c]:c),none=tr('لا يوجد عمل مسجّل هنا بعد','No work recorded here yet');
  if(t==='log')return table(H([tr('التاريخ','Date'),tr('البند','Item'),tr('النوع','Type'),tr('الحالة','Status'),tr('المنفّذ','By')]),R.map(e=>C(e,[`<span class="num">${fd(dOf(e))}</span>`,`<b dir="auto">${esc(e.title)}</b>${e.ref?`<small class="dw-sub">${esc(e.ref)}</small>`:''}${xtra(e)}`,esc(e.cat||''),pill(ST.log,e.status),who(e)])),none);
  if(t==='iss')return table(H([tr('الموضوع','Subject'),tr('التصنيف','Category'),tr('الجهة المعنية','Unit'),tr('المسؤول','Owner'),tr('الموعد','Due'),tr('الحالة','Status')]),R.map(e=>C(e,[`<b dir="auto">${esc(e.title)}</b>${e.urgent?` <span class="pill p-crit">${esc(tr('عاجل','Urgent'))}</span>`:''}`,esc(e.cat||''),unitName(e.about),esc(e.owner||''),e.due?`<span class="num ${issLate(e)?'dw-crit':''}">${fd(e.due)}</span>`:'—',pill(ST.iss,e.status)+(issLate(e)?` <span class="pill p-crit">${esc(tr('متأخر','Late'))}</span>`:'')])),none);
  if(t==='io')return table(H([tr('الاتجاه','Direction'),tr('الجهة','Party'),tr('الموضوع','Subject'),tr('المرجع','Ref.'),tr('التاريخ','Date'),tr('موعد الرد','Reply due'),tr('الحالة','Status')]),R.map(e=>C(e,[esc(e.dir==='out'?tr('صادر','Outgoing'):tr('وارد','Incoming')),`<span dir="auto">${esc(e.party||'')}</span>${e.oversight?` <span class="pill p-info">${esc(tr('رقابية','Oversight'))}</span>`:''}`,`<b dir="auto">${esc(e.title)}</b>`,esc(e.ref||''),`<span class="num">${fd(dOf(e))}</span>`,e.due?`<span class="num ${ioLate(e)?'dw-crit':''}">${fd(e.due)}</span>`:'—',pill(ST.io,e.status)+(ioLate(e)?` <span class="pill p-crit">${esc(tr('متأخر','Late'))}</span>`:'')])),none);
  if(t==='tgt')return table(H([tr('المؤشر','Indicator'),tr('الجهة','Unit'),tr('الفترة','Period'),tr('المستهدف','Target'),tr('المتحقق','Actual'),tr('نسبة التحقيق','Achieved'),tr('الانحراف','Deviation'),tr('السبب','Reason')]),R.map(e=>{const c=tgtCalc(e);return C(e,[`<b dir="auto">${esc(e.title)}</b>${e.product?`<small class="dw-sub">${esc(e.product)}</small>`:''}`,unitName(e.about||e.unit),`<span class="num">${esc(e.period||'')}</span>`,`<span class="num">${nf(e.target)}</span> <small>${esc(e.uom||'')}</small>`,c.actual==null?`<span class="muted">${esc(c.srcNote||tr('لم يُسجَّل بعد','not recorded yet'))}</span>`:`<span class="num">${nf(c.actual)}</span>${c.srcNote?`<small class="dw-sub">${esc(c.srcNote)}</small>`:''}`,c.pct==null?'—':`<span class="pill ${c.pct>=100?'p-ok':c.pct>=85?'p-warn':'p-crit'} num">${c.pct}%</span>`,c.dev==null?'—':`<span class="num ${c.dev<0?'dw-crit':''}">${c.dev>0?'+':''}${nf(c.dev)}</span>`,`<span dir="auto">${esc(e.reason||'')}</span>`])}),none);
  if(t==='bud'){const tq=R.reduce((s,e)=>s+(+e.qty||0),0),tv=R.reduce((s,e)=>s+(+e.value||0),0);
    return table(H([tr('الزبون','Customer'),tr('الجهة','Unit'),tr('الفترة','Period'),tr('المنتج','Product'),tr('الكمية','Quantity'),tr('القيمة','Value'),tr('أدخلها','Entered by')]),R.map(e=>C(e,[`<b dir="auto">${esc(e.title)}</b>`,unitName(e.about||e.unit),`<span class="num">${esc(e.period||'')}</span>`,esc(e.product||''),`<span class="num">${nf(e.qty)}</span> <small>${esc(e.uom||'')}</small>`,`<span class="num">${nf(e.value)}</span>`,who(e)])).concat(R.length?[`<tr class="dw-tot"><td colspan="${dc?5:4}">${esc(tr('الإجمالي','Total'))} · ${R.length}</td><td><span class="num">${nf(tq)}</span></td><td><span class="num">${nf(tv)}</span></td><td></td></tr>`]:[]),none)}
  if(t==='dat'){const items=R.filter(e=>e.k==='item'),rc=R.filter(e=>e.k==='rcv');
    return `<h3 class="section-title">${esc(tr('البيانات والتقارير المطلوبة وحالة الفترة الحالية','Required data and reports — current period'))} <small>${items.length}</small></h3>`+
     table(H([tr('البيان المطلوب','Required item'),tr('المُرسِل','Sender'),tr('الدورية','Frequency'),tr('الفترة','Period'),tr('الموعد','Due'),tr('الحالة','Status'),'']),items.map(e=>{const s=itemState(e);return C(e,[`<b dir="auto">${esc(e.title)}</b>`,e.about?unitName(e.about):esc(e.party||''),esc(tr(...(PER[e.freq]||PER.m))),`<span class="num">${esc(periodLabel(s.p))}</span>`,`<span class="num">${fd(s.due)}</span>`,pill(DST,s.st)+(s.r?`<small class="dw-sub">${fd(dOf(s.r))} · ${esc(s.r.sender||'')}</small>`:''),canEdit(e.unit)&&!s.r?`<button type="button" class="btn sm" data-dw-rcv="${esc(e.id)}">${esc(tr('تسجيل استلام','Register receipt'))}</button>`:''])}),tr('لم تُعرَّف بيانات مطلوبة بعد. أضف البيان المطلوب أولًا ثم سجّل استلامه.','No required items defined yet. Add the required item first, then register its receipt.'))+
     `<h3 class="section-title" style="margin-top:16px">${esc(tr('سجل الاستلام','Receipt log'))} <small>${rc.length}</small></h3>`+
     table(H([tr('تاريخ الورود','Received'),tr('البيان','Item'),tr('الفترة','Period'),tr('المُرسِل','Sender'),tr('في الموعد','On time'),tr('المراجعة','Review'),tr('سجّله','By')]),rc.map(e=>{const it=W.list.get(e.item),due=it?itemDue(it,e.pfrom||dOf(e)).due:'';return C(e,[`<span class="num">${fd(dOf(e))}</span>`,`<b dir="auto">${esc(e.title)}</b>`,`<span class="num">${esc(e.period||'')}</span>`,esc(e.sender||''),due?(dOf(e)<=due?`<span class="pill p-ok">${esc(tr('نعم','Yes'))}</span>`:`<span class="pill p-warn">${esc(tr('متأخر','Late'))}</span>`):'—',pill(ST.rcv,e.status),who(e)])}),tr('لا يوجد استلام مسجّل بعد','No receipt registered yet'))}
  return table(H([tr('التاريخ','Date'),tr('البند','Item'),tr('النوع','Type'),tr('المنفّذ','By')]),R.map(e=>C(e,[`<span class="num">${fd(dOf(e))}</span>`,`<b dir="auto">${esc(e.title)}</b>${e.note?`<small class="dw-sub" dir="auto">${esc(e.note)}</small>`:''}${xtra(e)}`,esc(e.k==='app'?tr('حُفظ من التطبيق','Saved in the app'):tr('متابعة','Follow-up')),who(e)])),none)}
function page(){const x=DT.ui.tool;if(!x)return '';const {u,n,t}=x,T=TOOLS[t],o=ORG_BY.get(u),d=dutiesOf(u)[n-1];if(!T||!o)return '';
  const ed=canEdit(u),R=inScope(u)?rowsFor(u,n,t):[],isApp=T.kind==='app';
  const k=(v,l,c='')=>`<div class="${c}"><b class="num">${v}</b><span>${esc(l)}</span></div>`;
  const lateN=R.filter(e=>issLate(e)||ioLate(e)||(e.k==='item'&&itemState(e).st==='missing')).length;
  return `<div class="dt-crumbs"><button class="btn sm ghost" data-dt-unit="${esc(u)}">← ${esc(tr('صفحة الجهة','Unit page'))}</button><span class="dt-cr">${esc(o.title)}</span></div>
  <section class="dt-uh dw-th"><div class="dt-uh-m"><span class="xd-type">${ic(T.ico||'app')} ${esc(tr('أداة المهمة','Duty tool'))}</span><h2>${esc(tLabel(t))}</h2>
    ${d?`<p><b>${esc(tr('المهمة','Duty'))} ${n}: ${esc(dutyTag(d))}</b></p><p dir="auto">${esc(dutyTxt(d))}</p>`:''}<p class="dw-hint">${esc(tr(...(HINT[isApp?'app':t]||HINT.log)))}</p></div>
   <div class="dt-uh-k">${k(R.filter(live).length,tr('بند مسجّل','items'))}${k(R.filter(e=>live(e)&&dOf(e)===TODAY_ISO).length,tr('اليوم','today'))}${k(R.filter(e=>live(e)&&dOf(e)>=period('m').from).length,tr('هذا الشهر','this month'))}${k(lateN,tr('متأخر','late'),lateN?'crit':'')}</div>
   <div class="dt-uh-a">${isApp?`<button type="button" class="btn sm primary" data-dw="app" data-v="${esc(T.view)}">${esc(tr('فتح','Open'))} ${esc(tLabel(t))}</button>${(T.more||[]).map(m=>`<button type="button" class="btn sm" data-dw="app" data-v="${esc(m[0])}">${esc(tr(m[1],m[2]))}</button>`).join('')}${ed?`<button type="button" class="btn sm" data-dw="follow">${esc(tr('تسجيل متابعة','Record a follow-up'))}</button>`:''}`
     :ed?`<button type="button" class="btn sm primary" data-dw="add">${I.plus||''}${esc(tr(...T.add))}</button>`:''}
    <button type="button" class="btn sm" data-dw="xlsx">${esc(tr('تصدير Excel','Export Excel'))}</button>
    <label class="dw-all"><input type="checkbox" id="dw-all" ${W.ui.allDuties?'checked':''}> ${esc(tr('كل مهام الجهة في هذه الأداة','All duties of the unit in this tool'))}</label>
    <input type="search" id="dw-q" class="dw-q" placeholder="${esc(tr('بحث…','Search…'))}" value="${esc(W.ui.q)}" aria-label="${esc(tr('بحث','Search'))}"></div></section>
  ${!inScope(u)?`<div class="banner info">${esc(tr('هذه الجهة خارج نطاق صلاحيتك، فلا تظهر سجلاتها.','This unit is outside your scope, so its records are not shown.'))}</div>`:!W.loaded?`<div class="tablewrap"><div class="empty">${esc(tr('جارٍ التحميل…','Loading…'))}</div></div>`:regTable(u,n,t)}`}
HK.page=page;

/* ---------- forms ---------- */
function unitOpts(sel){const ids=unitTree('gm');return `<option value=""></option>`+ids.map(id=>{const o=ORG_BY.get(id);if(!o)return '';const lvl=Math.max(0,orgPath(id).length-2);return `<option value="${esc(id)}" ${id===sel?'selected':''}>${'  '.repeat(lvl)}${esc(o.title)}</option>`}).join('')}
function field(f,v){const [k,ar,en,type,o={}]=f,id='dw-f-'+k,lab=`<label for="${id}">${esc(tr(ar,en))}${o.req?'<span class="req">*</span>':''}</label>`,cls='field'+(o.full?' full':'');
  if(v==null||v==='')v=o.def!=null?o.def:(type==='date'?TODAY_ISO:type==='month'?TODAY_ISO.slice(0,7):'');
  if(type==='select')return `<div class="${cls}">${lab}<select id="${id}">${o.o.map(x=>`<option value="${esc(x[0])}" ${String(x[0])===String(v)?'selected':''}>${esc(tr(x[1],x[2]))}</option>`).join('')}</select></div>`;
  if(type==='unit')return `<div class="${cls}">${lab}<select id="${id}">${unitOpts(v)}</select></div>`;
  if(type==='textarea')return `<div class="${cls}">${lab}<textarea id="${id}" maxlength="4000">${esc(v)}</textarea></div>`;
  return `<div class="${cls}">${lab}<input id="${id}" type="${type}" value="${esc(v)}" ${type==='number'?'step="any"':''} ${type==='text'?'maxlength="300"':''}></div>`}
/* ربط بند العمل بمراسلة مقيَّدة في البريد، وإرفاق مستند إثبات للبند نفسه (محضر، كشف موقَّع). المراسلة الرسمية تُقيَّد في البريد ولا تُرفق هنا. */
const attScope=u=>()=>({k:'units',u:[...pathOf(u),'gm','board']});
const mailList=()=>{const m=MAIL();return m?[...m.M.list.values()].filter(d=>d.status!=='cancelled'):[]};
const mailOpts=id=>`<datalist id="${id}">${mailList().map(d=>`<option value="${esc(d.no)}">${esc(d.conf==='secret'?tr('سري','Confidential'):d.title||'')}</option>`).join('')}</datalist>`;
function linkOf(no){no=String(no||'').trim();if(!no)return {o:{mail:null,mailNo:null,mailSec:null}};const k=normNo(no),d=mailList().find(x=>normNo(x.no)===k);
  if(!d)return {err:tr('لا يوجد في البريد الذي تراه قيد بهذا الرقم. اختر الرقم من القائمة.','No entry with this number in the mail you can see. Choose the number from the list.')};
  return {o:{mail:d.id,mailNo:d.no,mailSec:d.conf==='secret'}}}
function linkFields(e,u,ed){if(!MAIL()&&!window.ATT)return '';
  return `${MAIL()?`<div class="dw-form dw-lk"><div class="field full"><label for="dw-f-mailNo">${esc(tr('مراسلة مرتبطة (رقم القيد في البريد، اختياري)','Linked letter (mail entry number, optional)'))}</label><input id="dw-f-mailNo" type="text" list="dw-mails" maxlength="40" autocomplete="off" value="${esc(e.mailNo||'')}" placeholder="${esc(tr('مثال: وارد/2027/0012','e.g. وارد/2027/0012'))}">${mailOpts('dw-mails')}</div></div>`:''}
   ${window.ATT?`<div class="dw-lk"><label class="dw-lkl">${esc(tr('مستند إثبات للبند (اختياري): محضر أو كشف موقَّع. المراسلة الرسمية ذات الرقم تُقيَّد في قسم البريد وتُربط من الخانة أعلاه.','Supporting document for the item (optional): minutes or a signed sheet. An official numbered letter is registered in the mail section and linked from the box above.'))}</label>${ATT.field('dw',e.attachments||[],{reset:true,readonly:!ed,name:e.title||tr('بند عمل','work item'),scope:attScope(u)})}</div>`:''}`}
function xtra(e){const n=(e.attachments||[]).length;return (e.mailNo?`<small class="dw-sub"><button type="button" class="dw-ml" data-dw-mail="${esc(e.mail||'')}">${esc(tr('مراسلة','Letter'))} <span class="num">${esc(e.mailNo)}</span>${e.mailSec?' · '+esc(tr('سري','Confidential')):''}</button></small>`:'')+(n?`<small class="dw-sub">${esc(tr('مرفقات','Attachments'))}: <span class="num">${n}</span></small>`:'')}
function form(spec,e,ctx){const isNew=!e.id,ed=canEdit(ctx.u),T=TOOLS[ctx.t],d=dutiesOf(ctx.u)[ctx.n-1];
  const title=ctx.spec==='rcv'?tr('تسجيل استلام','Register receipt'):ctx.spec==='follow'?tr('تسجيل متابعة','Record a follow-up'):isNew?tr(...((T&&T.add)||['بند جديد','New item'])):tr('تفاصيل البند','Item details');
  const meta=isNew?'':`<p class="dw-meta">${esc(tr('سجّله','Recorded by'))}: <b>${who(e)}</b> · <span class="num" dir="ltr">${esc((e.ts||'').slice(0,16).replace('T',' '))}</span>${e.updatedAt?` · ${esc(tr('آخر تعديل','last edit'))}: <span class="num" dir="ltr">${esc(e.updatedAt.slice(0,16).replace('T',' '))}</span>`:''}</p>`;
  modal(title,`<p class="dw-fd"><b>${esc(uTitle(ctx.u))}</b>${d?` · ${esc(tr('المهمة','Duty'))} ${ctx.n}: ${esc(dutyTag(d))}`:''}${ctx.head?`<br><span dir="auto">${esc(ctx.head)}</span>`:''}</p>
    <fieldset ${ed?'':'disabled'}><div class="dw-form">${REG[spec].map(f=>field(f,e[f[0]])).join('')}</div>${spec!=='io'?linkFields(e,ctx.u,ed):''}</fieldset>${meta}<div id="f-err" class="err" role="alert"></div>`,
   `${ed?`<button type="submit" class="btn primary" data-dw="save">${esc(tr('حفظ','Save'))}</button>`:''}<button type="button" class="btn" data-act="close-dlg">${esc(tr('إغلاق','Close'))}</button>${!isNew&&(isAdmin()||(ed&&e.by===(me()||{}).email))?`<button type="button" class="btn danger" data-dw="del" style="margin-inline-start:auto">${esc(tr('حذف','Delete'))}</button>`:''}`);
  W.form={spec,e,ctx}}
function collect(spec){const o={};let bad='';REG[spec].forEach(([k,ar,en,type,op={}])=>{let v=val('dw-f-'+k);
    if(op.req&&!v)bad=bad||tr(ar,en);if(NUMS.includes(k)){o[k]=v===''?null:Number(v);if(v!==''&&!isFinite(o[k]))bad=bad||tr(ar,en)}else o[k]=type==='textarea'?v.slice(0,4000):v.slice(0,300)});
  return {o,bad}}
const DEL=()=>firebase.firestore.FieldValue.delete();
async function save(){const F=W.form;if(!F)return;const err=document.getElementById('f-err'),{o,bad}=collect(F.spec),m=me()||{},now=nowISO(),col=FS().collection('duty_work');
  if(bad){err.textContent=tr('أكمل الحقل المطلوب: ','Complete the required field: ')+bad;return}
  if(o.urgent!==undefined)o.urgent=!!o.urgent;if(o.oversight!==undefined)o.oversight=!!o.oversight;
  if(F.spec==='tgt'&&!/^\d{4}-\d{2}$/.test(o.period)){err.textContent=tr('اختر شهر الفترة.','Choose the period month.');return}
  if(F.spec==='tgt'&&o.src==='sales')o.actual=null;
  if(F.spec==='io'&&o.repliedAt&&o.status==='open')o.status='replied';
  if(F.spec!=='io'){if(document.getElementById('dw-f-mailNo')){const r=linkOf(val('dw-f-mailNo'));if(r.err){err.textContent=r.err;return}Object.assign(o,r.o)}
    if(window.ATT&&document.querySelector('#dlg [data-att="dw"]'))o.attachments=await ATT.val('dw','f-err')}
  try{if(F.e.id){const old=F.e,upd={updatedAt:now,updatedBy:m.email||''};Object.keys(o).forEach(k=>{upd[k]=o[k]===null?DEL():o[k]});
      const act=o.status&&o.status!==old.status?'status:'+o.status:'edit';upd.log=[...(old.log||[]).slice(-150),{ts:now,by:m.email||'',name:m.name||'',act}];
      if((o.status==='done'||o.status==='dropped'||o.status==='closed'||o.status==='replied')&&!old.closedAt)upd.closedAt=now;
      await col.doc(old.id).update(upd)}
    else{const doc=Object.assign({},F.base||{},o,{unit:F.ctx.u,path:pathOf(F.ctx.u),duty:+F.ctx.n||0,tool:F.ctx.t,by:m.email||'',byName:m.name||'',ts:now,at:firebase.firestore.FieldValue.serverTimestamp(),log:[]});
      Object.keys(doc).forEach(k=>{if(doc[k]===null||doc[k]===undefined)delete doc[k]});await col.doc(uid('w')).set(doc)}
    dlg.close();W.form=null;toast(tr('تم الحفظ وسُجِّل العمل على المهمة','Saved and logged on the duty'))}catch(e){err.textContent=errMsg(e)}}
function newEntry(){const x=DT.ui.tool;if(!x||!canEdit(x.u))return;if(x.t==='io'&&MAIL()){if(S.mail)S.mail.ui.unit='';go('mail');toast(tr('الوارد والصادر يُقيَّد في قسم البريد: اختر «قيد وارد» أو «قيد صادر»','Incoming and outgoing mail is registered in the mail section: choose “Register incoming” or “Register outgoing”'));return}const spec=x.t;if(!REG[spec])return;W.form=null;form(spec,{k:spec==='dat'?'item':undefined},{u:x.u,n:x.n,t:x.t,spec});W.form.base=spec==='dat'?{k:'item'}:{}}
function editEntry(id){if(isMailId(id)){openMail(id);return}const e=W.list.get(id);if(!e)return;const spec=e.tool==='dat'?(e.k==='rcv'?'rcv':'dat'):REG[e.tool]?e.tool:'follow';
  form(spec,e,{u:e.unit,n:+e.duty||0,t:e.tool,spec,head:e.k==='rcv'?e.title:e.k==='app'?tr('حُفظ تلقائيًا من التطبيق','Saved automatically from the application'):''})}
function receipt(itemId){const it=W.list.get(itemId);if(!it||!canEdit(it.unit))return;const s=itemState(it);
  form('rcv',{sender:it.about?uTitle(it.about):(it.party||'')},{u:it.unit,n:+it.duty||0,t:'dat',spec:'rcv',head:it.title+' · '+periodLabel(s.p)});
  W.form.base={k:'rcv',item:it.id,title:it.title,period:s.p.key,pfrom:s.p.from,about:it.about||'',party:it.party||''}}
function follow(u,n,t){if(!canEdit(u))return;form('follow',{title:tr('متابعة','Follow-up of')+' '+tLabel(t)},{u,n,t,spec:'follow'});W.form.base={k:'follow',status:'done',srcInfo:srcInfo(t)}}
function srcInfo(t){try{const v=TOOLS[t].view,cx=window.__cx;if(cx&&cx.ST[v]){const b=cx.ST[v].batches.slice(-1)[0];if(b)return (b.file||'')+' ('+(b.from||'')+' → '+(b.to||'')+')'}}catch(e){}return ''}
function exportX(){const x=DT.ui.tool;if(!x)return;const R=rowsFor(x.u,x.n,x.t),L=(a,e)=>tr(a,e);
  const rows=R.map(e=>{const r={[L('الجهة','Unit')]:uTitle(e.unit),[L('رقم المهمة','Duty no.')]:+e.duty||'',[L('الأداة','Tool')]:tLabel(e.tool),[L('البند','Item')]:e.title||'',[L('التاريخ','Date')]:dOf(e)};
    const add=(k,a,en)=>{if(e[k]!=null&&e[k]!=='')r[L(a,en)]=typeof e[k]==='boolean'?(e[k]?L('نعم','Yes'):L('لا','No')):e[k]};
    add('cat','التصنيف','Category');add('party','الجهة الخارجية','Party');add('ref','المرجع','Reference');add('period','الفترة','Period');add('product','المنتج','Product');add('uom','وحدة القياس','UoM');add('target','المستهدف','Target');
    if(e.tool==='tgt'){const c=tgtCalc(e);if(c.actual!=null)r[L('المتحقق','Actual')]=c.actual;if(c.pct!=null)r[L('نسبة التحقيق %','Achieved %')]=c.pct}else add('actual','المتحقق','Actual');
    add('qty','الكمية','Quantity');add('value','القيمة','Value');add('owner','المسؤول','Owner');add('due','الموعد','Due');add('repliedAt','تاريخ الرد','Replied on');add('sender','المُرسِل','Sender');add('mailNo','مراسلة مرتبطة','Linked letter');add('reason','سبب الانحراف','Reason');add('note','ملاحظات','Notes');
    if(e.about)r[L('الجهة المعنية','Unit concerned')]=uTitle(e.about);const st=(ST[e.k==='rcv'?'rcv':e.tool]||{})[e.status];if(st)r[L('الحالة','Status')]=tr(st[0],st[1]);
    r[L('المنفّذ','By')]=e.byName||e.by||'';r[L('وقت التسجيل','Recorded at')]=(e.ts||'').slice(0,16).replace('T',' ');return r});
  saveXlsx([[tLabel(x.t).slice(0,28),rows]],tLabel(x.t)+'-'+uTitle(x.u)+'-'+TODAY_ISO+'.xlsx')}

/* ---------- existing applications opened in the context of a duty ---------- */
function openApp(view){const x=DT.ui.tool;if(!x)return;W.ctx={u:x.u,n:x.n,t:x.t,view,views:[TOOLS[x.t].view,...((TOOLS[x.t].more||[]).map(m=>m[0]))]};go(view)}
function ctxBar(){const c=W.ctx;if(!c)return '';const d=dutiesOf(c.u)[c.n-1],T=TOOLS[c.t];
  return `<div class="dw-ctx" role="status"><span class="dw-ctx-i">${ic(T.ico||'app')}</span><div><b>${esc(tr('تعمل على المهمة','Working on duty'))} ${c.n}${d?': '+esc(dutyTag(d)):''}</b><small>${esc(uTitle(c.u))} · ${esc((T.cols&&T.cols.length)||T.auto?tr('ما تحفظه هنا يُسجَّل على المهمة تلقائيًا','What you save here is logged on the duty automatically'):tr('بعد الاطلاع سجّل متابعة ليُحتسب العمل على المهمة','After reviewing, record a follow-up so the work counts for the duty'))}</small></div>
   <span class="dw-ctx-a">${canEdit(c.u)?`<button type="button" class="btn sm primary" data-dw="ctx-follow">${esc(tr('تسجيل متابعة','Record a follow-up'))}</button>`:''}<button type="button" class="btn sm" data-dw="ctx-back">${esc(tr('العودة إلى المهمة','Back to the duty'))}</button><button type="button" class="btn sm ghost" data-dw="ctx-end">${esc(tr('إنهاء','End'))}</button></span></div>`}
const __render=render;
render=function(){__render();try{const c=W.ctx,v=document.getElementById('view');if(c&&v&&c.views.includes(S.view)&&!v.querySelector('.dw-ctx'))v.insertAdjacentHTML('afterbegin',ctxBar())}catch(e){console.warn('dutywork',e)}};
/* كل حفظ في تطبيق قائم أثناء «سياق مهمة» يُقيَّد على المهمة، دون تغيير وثيقة التطبيق نفسها */
const SUM=o=>[o.no,o.title,o.subject,o.company,o.customer,o.name,o.tradeName].filter(Boolean).slice(0,2).join(' — ').slice(0,280);
/* قيد مرتبط على المهمة الجارية: يُستدعى بعد كل حفظ ناجح في تطبيق فُتح من بطاقة مهمة. لا يغيّر وثيقة التطبيق. */
function linkWork(col,id,title){const c=W.ctx,m=me()||{};if(!c||!canEdit(c.u)||!FS())return false;
  FS().collection('duty_work').doc(uid('w')).set({unit:c.u,path:pathOf(c.u),duty:+c.n||0,tool:c.t,k:'app',title:String(title||col).slice(0,300),date:TODAY_ISO,status:'done',link:{col:String(col),id:String(id)},by:m.email||'',byName:m.name||'',ts:nowISO(),at:firebase.firestore.FieldValue.serverTimestamp(),log:[]})
    .then(()=>toast(tr('حُفظ وسُجِّل العمل على المهمة','Saved and logged on the duty'))).catch(e=>console.warn('dutywork link',e));return true}
/* اللوحات التي لا تحفظ عبر write() (الوقود، التوقيع الإلكتروني، الديون) تستدعي هذه بعد حفظها: tool هو مفتاح الأداة في TOOLS */
function note(tool,col,id,title){try{const c=W.ctx;if(!c||c.t!==tool||!c.views.includes(S.view))return false;return linkWork(col,id,title)}catch(e){console.warn('dutywork',e);return false}}
const __write=write;
write=async function(col,id,obj,isNew){const r=await __write.apply(this,arguments);
  try{const c=W.ctx;if(c&&TOOLS[c.t].cols.includes(col))linkWork(col,id,(SUM(obj||{})||col)+(isNew?'':' ('+tr('تحديث','update')+')'))}catch(e){console.warn('dutywork',e)}
  return r};

/* ---------- administrator: unit heads and sales-region mapping ---------- */
function cfgDlg(){if(!isAdmin())return;const rows=salesRows()||[],rg=[...new Set(rows.map(r=>r.rgn).filter(Boolean))].sort(),wn=[...new Set(rows.map(r=>r.wn).filter(Boolean))].sort();
  const units=unitTree('gm').filter(u=>dutiesOf(u).length||W.cfg.heads[u]||W.cfg.regions[u]);
  modal(tr('مسؤولو الجهات وربط المناطق','Unit heads and region mapping'),`<p class="muted">${esc(tr('مسؤول الجهة يراجع تقاريرها الدورية قبل الاعتماد. ربط المنطقة يحدد مبيعات أي مناطق ومستودعات تظهر في تقارير الجهة؛ الجهة غير المربوطة يظهر في تقريرها «لم تُربط المنطقة بعد». الجهات التابعة ترث ربط الجهة التي فوقها.','The unit head reviews its periodic reports before approval. Region mapping decides which regions and warehouses feed the unit’s reports; an unmapped unit shows “Region not mapped yet”. Sub-units inherit the mapping above them.'))}</p>
   ${rows.length?'':`<div class="banner info">${esc(tr('لم يُحمَّل تقرير مبيعات مستورد بعد، فاكتب أسماء المناطق والمستودعات كما ترد في التقرير، مفصولة بفاصلة.','No imported sales report is loaded yet; type region and warehouse names exactly as in the report, separated by commas.'))}</div>`}
   <datalist id="dw-rg">${rg.map(x=>`<option value="${esc(x)}">`).join('')}</datalist><datalist id="dw-wn">${wn.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
   <div class="tablewrap dw-tw" style="max-height:52vh"><table><thead><tr><th class="nosort">${esc(tr('الجهة','Unit'))}</th><th class="nosort">${esc(tr('بريد مسؤول الجهة','Head’s e-mail or user name'))}</th><th class="nosort">${esc(tr('المناطق','Regions'))}</th><th class="nosort">${esc(tr('المستودعات','Warehouses'))}</th></tr></thead><tbody>
   ${units.map(u=>{const r=W.cfg.regions[u]||{};return `<tr data-dw-cu="${esc(u)}"><td><b>${esc(uTitle(u))}</b>${WIDE(u)?`<small class="dw-sub">${esc(tr('كل الشركة','whole company'))}</small>`:''}</td><td><input type="text" class="dw-ch" dir="ltr" value="${esc(W.cfg.heads[u]||'')}" aria-label="${esc(tr('مسؤول الجهة','Head'))}"></td><td><input type="text" class="dw-cr" list="dw-rg" value="${esc((r.rgn||[]).join('، '))}" ${WIDE(u)?'disabled':''} aria-label="${esc(tr('المناطق','Regions'))}"></td><td><input type="text" class="dw-cw" list="dw-wn" value="${esc((r.wn||[]).join('، '))}" ${WIDE(u)?'disabled':''} aria-label="${esc(tr('المستودعات','Warehouses'))}"></td></tr>`}).join('')}</tbody></table></div><div id="f-err" class="err" role="alert"></div>`,
   `<button type="submit" class="btn primary" data-dw="cfg-save">${esc(tr('حفظ','Save'))}</button><button type="button" class="btn" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button>`)}
async function cfgSave(){const heads={},regions={},sp=v=>v.split(/[،,]/).map(x=>x.trim()).filter(Boolean).slice(0,40);
  document.querySelectorAll('#dlg tr[data-dw-cu]').forEach(r=>{const u=r.dataset.dwCu;let h=r.querySelector('.dw-ch').value.trim().toLowerCase();if(h&&!h.includes('@')&&/^[a-z0-9]{3,30}$/.test(h))h+='@u.brega-sales.web.app';if(h)heads[u]=h.slice(0,200);
    const a=sp(r.querySelector('.dw-cr').value),b=sp(r.querySelector('.dw-cw').value);if(a.length||b.length)regions[u]={rgn:a,wn:b}});
  try{await FS().collection('config').doc('dutywork').set({heads,regions,by:(me()||{}).email||'',updatedAt:nowISO()});dlg.close();toast(tr('تم الحفظ','Saved'));
    /* شرائح المناطق في تحليل المبيعات تُعاد بحسب الربط الجديد */
    const cx=window.__cx;if(cx&&cx.rebuildSlices)cx.load('sales').then(()=>cx.rebuildSlices(true)).then(n=>{if(n)toast(tr('حُدّثت شرائح مبيعات المناطق','Region sales slices updated'))}).catch(e=>console.warn('dutywork slices',e))}catch(e){document.getElementById('f-err').textContent=errMsg(e)}}

/* ---------- events ---------- */
function goEntry(id){if(isMailId(id)){const gr0=document.getElementById('gres');if(gr0)gr0.hidden=true;openMail(id);return}const e=W.list.get(id);if(!e)return;const gr=document.getElementById('gres');if(gr)gr.hidden=true;const t=e.tool;DT.ui.tool={u:e.unit,n:+e.duty||0,t};DT.ui.tab='guide';DT.ui.unit=e.unit;W.ui.allDuties=!(+e.duty);if(S.view!=='duties')go('duties');else render();setTimeout(()=>editEntry(id),60)}
document.addEventListener('click',async e=>{
  const op=e.target.closest('[data-dw-open]');if(op){e.preventDefault();const [u,n,t]=op.dataset.dwOpen.split('|');openTool(u,+n,t);return}
  const gw=e.target.closest('[data-dw-go]');if(gw){e.preventDefault();goEntry(gw.dataset.dwGo);return}
  const ml=e.target.closest('[data-dw-mail]');if(ml){e.preventDefault();e.stopPropagation();openMail(ml.dataset.dwMail);return}
  const rc=e.target.closest('[data-dw-rcv]');if(rc){e.preventDefault();e.stopPropagation();receipt(rc.dataset.dwRcv);return}
  const ed=e.target.closest('tr[data-dw-edit]');if(ed&&!e.target.closest('button,a,input')){editEntry(ed.dataset.dwEdit);return}
  const b=e.target.closest('[data-dw]');if(!b)return;const k=b.dataset.dw;
  if(k==='add'){newEntry();return}
  if(k==='save'){e.preventDefault();b.disabled=true;try{await save()}finally{b.disabled=false}return}
  if(k==='del'){const F=W.form;if(!F||!F.e.id)return;if(!b.classList.contains('armed')){b.classList.add('armed');b.textContent=tr('تأكيد الحذف','Confirm delete');setTimeout(()=>{if(b.isConnected){b.classList.remove('armed');b.textContent=tr('حذف','Delete')}},4000);return}
    try{await FS().collection('duty_work').doc(F.e.id).delete();dlg.close();toast(tr('تم الحذف','Deleted'))}catch(err){document.getElementById('f-err').textContent=errMsg(err)}return}
  if(k==='xlsx'){exportX();return}
  if(k==='app'){openApp(b.dataset.v);return}
  if(k==='follow'){const x=DT.ui.tool;if(x)follow(x.u,x.n,x.t);return}
  if(k==='ctx-follow'){const c=W.ctx;if(c)follow(c.u,c.n,c.t);return}
  if(k==='ctx-back'){const c=W.ctx;if(!c)return;DT.ui.tool={u:c.u,n:c.n,t:c.t};DT.ui.tab='guide';DT.ui.unit=c.u;go('duties');return}
  if(k==='ctx-end'){W.ctx=null;const x=document.querySelector('.dw-ctx');if(x)x.remove();return}
  if(k==='cfg'){cfgDlg();return}
  if(k==='cfg-save'){e.preventDefault();b.disabled=true;try{await cfgSave()}finally{b.disabled=false}return}
},true);
document.addEventListener('change',e=>{if(e.target.id==='dw-all'){W.ui.allDuties=e.target.checked;render()}});
document.addEventListener('input',debounce(e=>{if(e.target.id!=='dw-q')return;W.ui.q=e.target.value;const p=e.target.selectionStart;render();const n=document.getElementById('dw-q');if(n){n.focus();try{n.setSelectionRange(p,p)}catch(x){}}},250));
document.addEventListener('keydown',e=>{if(e.key!=='Enter')return;const t=e.target.closest&&e.target.closest('tr[data-dw-edit]');if(t&&e.target===t){e.preventDefault();editEntry(t.dataset.dwEdit)}});

/* ---------- global search (the box in the top bar): work entries of the user's scope ---------- */
(function(){const gq=document.getElementById('gq'),gres=document.getElementById('gres');if(!gq||!gres)return;
  const more=debounce(()=>{const q=norm(gq.value);if(q.length<2||gres.querySelector('[data-dw-go]'))return;const L=entries().filter(e=>inScope(e.unit)&&norm([e.title,e.note,e.party,e.ref,e.owner].join(' ')).includes(q)).slice(0,6);if(!L.length)return;
    const em=gres.querySelector('.empty');if(em)em.remove();gres.insertAdjacentHTML('beforeend','<h6>'+esc(tr('العمل المسجّل على المهام','Work recorded on duties'))+'</h6>'+L.map(e=>`<button data-dw-go="${esc(e.id)}"><b dir="auto">${esc(e.title)}</b><span>${esc(uTitle(e.unit))} · ${esc(tLabel(e.tool))}</span></button>`).join(''));gres.hidden=false},180);
  gq.addEventListener('input',more);gq.addEventListener('focus',more)})();

/* ---------- styles ---------- */
(function(){const st=document.createElement('style');st.id='dw-css';st.textContent=`
.dw-tools{display:inline-flex;flex-wrap:wrap;gap:6px;margin-inline-start:auto}.dw-tb svg,.dw-board .btn svg,.dw-th .xd-type svg{width:14px;height:14px;flex:none}
.dw-chip,.dw-per{font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted);background:var(--surface2)}
.dw-board{margin-top:14px}.dw-board .xd-ph{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.dw-board .dt-acts{margin-inline-start:auto;display:flex;gap:8px;flex-wrap:wrap}
.dw-bg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:10px}
.dw-bc{border:1px solid var(--line);border-top:3px solid var(--info);border-radius:10px;padding:10px 12px;background:var(--surface2);min-width:0}.dw-bc.late{border-top-color:var(--crit)}.dw-bc.wait{border-top-color:var(--warn)}
.dw-bc h4{margin:0 0 6px;font-size:13.5px;display:flex;justify-content:space-between;gap:8px}.dw-bc h4 span{color:var(--muted)}.dw-bc.late h4 span{color:var(--crit)}
.dw-bc ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}.dw-bc li button{all:unset;box-sizing:border-box;cursor:pointer;display:block;width:100%;padding:6px 8px;border-radius:8px;border:1px solid transparent}
.dw-bc li button:hover,.dw-bc li button:focus-visible{background:var(--surface);border-color:var(--accent)}.dw-bc li b{display:block;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dw-bc li small{color:var(--muted);font-size:11.5px}
.dw-bc details{margin-top:4px}.dw-bc summary{cursor:pointer;color:var(--accent);font-size:12px}.dw-bc p{margin:0;font-size:12.5px}
.dw-th .dw-hint{margin-top:8px;padding:8px 10px;border-radius:8px;background:var(--info-soft);color:var(--ink);font-size:12.5px}
.dw-all{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--muted)}.dw-q{margin-inline-start:auto;max-width:220px;min-width:120px;flex:1;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink);font:inherit}
.dw-tw{margin-top:12px}.dw-tw tr[data-dw-edit]{cursor:pointer}.dw-tw tr[data-dw-edit]:hover td,.dw-tw tr[data-dw-edit]:focus-visible td{background:var(--accent-soft)}.dw-sub{display:block;color:var(--muted);font-size:11.5px}.dw-crit{color:var(--crit)}
.dw-lk{margin-top:10px}.dw-lkl{display:block;font-size:12px;color:var(--muted);margin-bottom:6px}.dw-ml{all:unset;cursor:pointer;color:var(--accent)}.dw-ml:hover{text-decoration:underline}
.dw-tot td{font-weight:800;background:var(--surface2)}.dw-empty{margin-top:12px}
.dw-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}.dw-form .full{grid-column:1/-1}.dw-fd{margin:0 0 10px;padding:8px 10px;border-radius:8px;background:var(--surface2);border:1px solid var(--line2);font-size:12.5px}.dw-meta{margin:10px 0 0;color:var(--muted);font-size:12px}
#dlg fieldset[disabled] input,#dlg fieldset[disabled] select,#dlg fieldset[disabled] textarea{opacity:.85}
.dw-ctx{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;margin:0 0 12px;padding:10px 14px;border:1px solid color-mix(in srgb,var(--accent) 40%,transparent);border-inline-start:4px solid var(--accent);border-radius:10px;background:var(--accent-soft)}
.dw-ctx-i svg{width:22px;height:22px;color:var(--accent)}.dw-ctx b{display:block}.dw-ctx small{color:var(--muted)}.dw-ctx-a{margin-inline-start:auto;display:flex;gap:8px;flex-wrap:wrap}
.dw-ch,.dw-cr,.dw-cw{width:100%;min-width:130px;padding:5px 8px;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink);font:inherit}
@media (max-width:900px){.dw-bg{grid-template-columns:1fr}.dw-form{grid-template-columns:1fr}.dw-tools{margin-inline-start:0}}
@media print{.dw-ctx,.dw-tools,.dw-board .dt-acts{display:none!important}}
`;document.head.appendChild(st)})();

window.__dw={mailChanged,linkOf,mailOpts,attScope,xtra,isMailId,openMail,note,W,TOOLS,ST,DST,PER,REG,pathOf,under,inScope,canEdit,period,prevPeriod,nextPeriod,periodLabel,mName,addD,events,entries,dOf,live,plan,toolsOf,tLabel,issLate,ioLate,itemState,lateItems,salesFor,regionOf,WIDE,tgtCalc,nf,goEntry,openTool,ic};
start();
})();
