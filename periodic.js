/* ===== التقارير الدورية (تبويب في «مهام الإدارات») =====
   تقرير يومي وأسبوعي وشهري وسنوي لكل جهة، يُولَّد من العمل المسجّل فعلًا على مهامها (duty_work، سجل الإدارة، التكليفات)
   ومن أرقام التطبيقات التشغيلية بحسب اختصاصها. لا يُكتب رقم باليد: المُعِدّ يضيف الملاحظات والمعوقات والتوصيات نصًا فقط.
   - المحتوى مشتق من مهام الجهة نفسها، ويتجمّع صعودًا: الوحدة ← القسم ← الإدارة ← الإدارة العامة.
   - المسار: إعداد ← مراجعة مسؤول الجهة ← اعتماد. عند الرفع للمراجعة تُحفظ نسخة ثابتة من التقرير (snap)، والتقرير المعتمد
     مقفل لا يتغيّر ببيانات لاحقة. كل رقم يُفتح بالضغط عليه على السجلات التي جاء منها.
   - مجموعة جديدة reports، معرّف الوثيقة <الجهة>_<النوع>_<الفترة> فلا يتكرر تقرير لفترة واحدة.
   يُحمَّل بعد dutywork.js. */
(function(){
"use strict";
const D=window.__dt,X=window.__dw;if(!D||!X){console.warn('periodic: dutywork.js missing');return}
const {DT,HK,TABS,tr,me,isAdmin,canWrite,myU,seesAll,all,dutiesOf,dutyTag,dutyTxt,uTitle,unitTree,errMsg,typeL}=D;
const {W,pathOf,period,prevPeriod,nextPeriod,periodLabel,mName,addD,events,entries,dOf,live,plan,toolsOf,tLabel,inScope,canEdit,under,nf}=X;
const FS=()=>window.__fs&&window.__fs();
const EN=()=>!!(window.I18N&&I18N.lang==='en');
const nowISO=()=>new Date().toISOString();
const PR={list:new Map(),loaded:false,err:'',subs:[],debts:null,ui:{unit:'',kind:'d',ref:TODAY_ISO,view:'build',q:'',aKind:'',aUnit:''},cur:null};
S.pr=PR;
const KIND={d:['يومي','Daily'],w:['أسبوعي','Weekly'],m:['شهري','Monthly'],y:['سنوي','Annual']};
const KT={d:['التقرير اليومي','Daily report'],w:['التقرير الأسبوعي','Weekly report'],m:['التقرير الشهري','Monthly report'],y:['التقرير السنوي','Annual report']};
const RST={none:['لم يُعَدّ','Not prepared','p-neutral'],draft:['مسودة','Draft','p-neutral'],review:['بانتظار مراجعة مسؤول الجهة','Awaiting the unit head’s review','p-warn'],reviewed:['روجِع، بانتظار الاعتماد','Reviewed, awaiting approval','p-info'],approved:['معتمد ومقفل','Approved and locked','p-ok']};
const rid=(u,k,key)=>u+'_'+k+'_'+key;
const NONE=()=>tr('لا يوجد عمل مسجّل في هذه الفترة','No work recorded in this period');

/* ---------- data ---------- */
function apply(qs,tag){qs.docChanges().forEach(ch=>{const id=ch.doc.id;if(ch.type==='removed'){const o=PR.list.get(id);if(o){o._t.delete(tag);if(!o._t.size)PR.list.delete(id)}}
    else{const prev=PR.list.get(id);const t=prev?prev._t:new Set();t.add(tag);PR.list.set(id,Object.assign({id,_t:t},ch.doc.data()))}});PR.loaded=true;PR.err='';changed()}
const changed=debounce(()=>{if(S.view==='duties'&&!dlg.open){const ae=document.activeElement;if(ae&&/TEXTAREA|INPUT|SELECT/.test(ae.tagName)&&ae.closest('#dt-body'))return;D.refresh()}},150);
async function start(){await window.appRuntime.use('db');const m=me();if(!m||!FS())return;let unit='';
  try{const r=await FS().collection('roles').doc(m.email).get();unit=(r.exists&&r.data().unit)||''}catch(e){}
  PR.subs.forEach(u=>u());PR.subs=[];const col=FS().collection('reports'),onErr=e=>{PR.loaded=true;PR.err=(e&&e.code)||'error';changed()};
  if(m.role==='admin'||unit==='gm'||unit==='board')PR.subs.push(col.onSnapshot(qs=>apply(qs,'all'),onErr));
  else if(unit)PR.subs.push(col.where('path','array-contains',unit).onSnapshot(qs=>apply(qs,'own'),onErr));
  else PR.loaded=true}
const repOf=(u,k,key)=>PR.list.get(rid(u,k,key))||null;
const isHead=u=>!!(me()&&W.cfg.heads[u]&&W.cfg.heads[u]===me().email);
const over=u=>canWrite()&&(isAdmin()||myU()==='gm'||(!!myU()&&u.startsWith(myU()+'-')));

/* ---------- the report model ---------- */
const refOf=e=>({s:e.src,i:e.id,t:String(e.title||'').slice(0,90),d:e.date,b:String(e.by||'').slice(0,40),k:e.tool||'',u:e.unit,n:e.duty,a:e.act||(e.upd?'upd':'')});
const asgOf=u=>all().filter(a=>a.toUnit===u||a.dutyUnit===u||a.subUnit===u);
const doneBy=(a,d)=>a.status==='done'&&(a.doneAt||'').slice(0,10)<=d;
function lateAsOf(units,asOf){const U=new Set(units),out=[];
  all().forEach(a=>{const u=U.has(a.dutyUnit)?a.dutyUnit:U.has(a.subUnit)?a.subUnit:U.has(a.toUnit)?a.toUnit:'';if(!u)return;if(a.due&&a.due<asOf&&(a.createdAt||'').slice(0,10)<=asOf&&!doneBy(a,asOf))out.push({s:'asg',i:a.id,t:String(a.title||'').slice(0,90),d:a.due,b:a.assignee||'',k:'asg',u,n:+a.duty||0,a:'late'})});
  entries().forEach(e=>{if(!U.has(e.unit))return;const closed=e.closedAt&&e.closedAt.slice(0,10)<=asOf;
    if((e.tool==='iss'||e.tool==='io')&&e.due&&e.due<asOf&&dOf(e)<=asOf&&!closed&&!(e.tool==='io'&&e.status==='info'))out.push({s:'work',i:e.id,t:String(e.title||'').slice(0,90),d:e.due,b:e.owner||e.byName||'',k:e.tool,u:e.unit,n:+e.duty||0,a:'late'});
    if(e.tool==='dat'&&e.k==='item'&&dOf(e)<=asOf){const s=X.itemState(e,asOf);if(!s.r&&s.due<asOf)out.push({s:'work',i:e.id,t:String(e.title||'').slice(0,90),d:s.due,b:e.about?uTitle(e.about):(e.party||''),k:'dat',u:e.unit,n:+e.duty||0,a:'late'})}});
  return out}
function unitNums(u,p){const ev=events([u],p.from,p.to),ds=dutiesOf(u),cov=new Set(ev.filter(e=>e.duty>0).map(e=>e.duty));return {ev,c:ev.length,cov:cov.size,tot:ds.length}}
function build(u,kind,ref){const p=period(kind,ref),pv=prevPeriod(p),asOf=p.to<TODAY_ISO?p.to:TODAY_ISO,o=ORG_BY.get(u)||{};
  const cur=unitNums(u,p),prev=unitNums(u,pv),ev=cur.ev,E=[],idx=l=>l.map(e=>{E.push(refOf(e));return E.length-1}),R={};
  R.all=idx(ev);
  const duties=dutiesOf(u).map((d,i)=>{const n=i+1,l=ev.filter(e=>e.duty===n),pl=plan(u,n);R['d'+n]=idx(l);
    return {n,tag:d.tag,tagEn:d.tagEn||'',txt:d.txt,txtEn:d.txtEn||'',per:pl.per,tools:toolsOf(u,n).filter(t=>t!=='log'||pl.tools.includes('log')),c:l.length,pc:prev.ev.filter(e=>e.duty===n).length}});
  const gen=ev.filter(e=>!e.duty);R.d0=idx(gen);
  /* assignments */
  const A=asgOf(u),inP=d=>d&&d>=p.from&&d<=p.to,mv=A.filter(a=>(a.log||[]).some(l=>inP((l.ts||'').slice(0,10)))),dn=A.filter(a=>a.status==='done'&&inP((a.doneAt||'').slice(0,10)));
  const ar=(a,act)=>({s:'asg',i:a.id,t:String(a.title||'').slice(0,90),d:(a.doneAt||a.updatedAt||a.createdAt||'').slice(0,10),b:a.assignee||'',k:'asg',u,n:+a.duty||0,a:act||a.status});
  const pidx=l=>l.map(x=>{E.push(x);return E.length-1});
  R.amv=pidx(mv.map(a=>ar(a)));R.adn=pidx(dn.map(a=>ar(a,'done')));R.anew=pidx(A.filter(a=>inP((a.createdAt||'').slice(0,10))).map(a=>ar(a,'create')));
  const lateL=lateAsOf([u],asOf);R.late=pidx(lateL);
  /* البريد الصادر والوارد للجهة في الفترة: يُحسب من قيود قسم البريد المحالة إليها، ولا يُدخل شيء باليد */
  const ML=entries().filter(e=>X.isMailId(e.id)&&e.unit===u),mref=e=>({s:'work',i:e.id,t:String(e.title||'').slice(0,90),d:e.date,b:String(e.byName||e.by||'').slice(0,40),k:'io',u,n:+e.duty||0,a:''});
  const mIn=ML.filter(e=>e.dir==='in'&&inP(e.date)),mOut=ML.filter(e=>e.dir==='out'&&inP(e.date)),mDone=ML.filter(e=>e.status==='replied'&&inP(e.repliedAt)),mLate=ML.filter(e=>e.status==='open'&&e.due&&e.due<asOf&&e.date<=asOf);
  R.min=pidx(mIn.map(mref));R.mout=pidx(mOut.map(mref));R.mdone=pidx(mDone.map(mref));R.mlate=pidx(mLate.map(mref));
  const onT=dn.filter(a=>!a.due||(a.doneAt||'').slice(0,10)<=a.due).length,cyc=dn.filter(a=>a.createdAt&&a.doneAt).map(a=>Math.max(0,days(a.createdAt.slice(0,10),a.doneAt.slice(0,10))));
  const pdn=A.filter(a=>a.status==='done'&&(a.doneAt||'').slice(0,10)>=pv.from&&(a.doneAt||'').slice(0,10)<=pv.to).length;
  /* notes and obstacles recorded inside the period */
  const notes=entries().filter(e=>e.unit===u&&live(e)&&inP(dOf(e))&&e.note&&(e.tool==='log'||e.tool==='iss'||e.k==='follow')).slice(0,40).map(e=>({i:e.id,t:String(e.title||'').slice(0,90),x:String(e.note).slice(0,300),k:e.tool,n:+e.duty||0,b:e.byName||e.by||''}));
  /* targets of the period (monthly and annual) */
  let targets=[];if(kind==='m'||kind==='y'){targets=entries().filter(e=>e.tool==='tgt'&&(e.unit===u||e.about===u)&&(e.period||'')>=p.from.slice(0,7)&&(e.period||'')<=p.to.slice(0,7)).map(e=>{const c=X.tgtCalc(e);let pp=null;
      if(kind==='m'){const pe=entries().find(z=>z.tool==='tgt'&&z.unit===e.unit&&z.title===e.title&&(z.about||'')===(e.about||'')&&z.period===pv.from.slice(0,7));if(pe)pp=X.tgtCalc(pe).pct}
      return {i:e.id,t:String(e.title||'').slice(0,90),per:e.period,uom:e.uom||'',target:+e.target||0,actual:c.actual,pct:c.pct,ppct:pp,why:String(e.reason||'').slice(0,200),src:c.srcNote||'',u:e.unit,n:+e.duty||0}})}
  /* roll-up of the units below */
  const subs=unitTree(u).slice(1).filter(x=>inScope(x)).map(x=>{const c=unitNums(x,p),pc=unitNums(x,pv);if(!c.tot&&!c.c&&!pc.c)return null;const r=repOf(x,kind,p.key);
    return {u:x,title:uTitle(x),c:c.c,pc:pc.c,cov:c.cov,tot:c.tot,late:lateAsOf([x],asOf).length,rs:r?r.status:'none'}}).filter(Boolean);
  const roll={c:cur.c+subs.reduce((s,x)=>s+x.c,0),pc:prev.c+subs.reduce((s,x)=>s+x.pc,0),cov:cur.cov+subs.reduce((s,x)=>s+x.cov,0),tot:cur.tot+subs.reduce((s,x)=>s+x.tot,0),late:lateL.length+subs.reduce((s,x)=>s+x.late,0)};
  /* trend */
  let trend=[];if(kind==='m'){let q=period('m',p.from);const ks=[];for(let i=0;i<6;i++){ks.unshift(q);q=prevPeriod(q)}trend=ks.map(k=>({k:k.key,l:mName(k.key),c:unitNums(u,k).c}))}
  let months=[],prevYear=null;if(kind==='y'){const y=+p.key;for(let m=1;m<=12;m++){const k=period('m',y+'-'+String(m).padStart(2,'0')+'-01'),pk=period('m',(y-1)+'-'+String(m).padStart(2,'0')+'-01');
      const an=A.filter(a=>a.status==='done'&&(a.doneAt||'').slice(0,7)===k.key).length;months.push({k:k.key,l:mName(k.key),c:unitNums(u,k).c,pc:unitNums(u,pk).c,done:an})}
    prevYear={c:prev.c,done:pdn}}
  const m={v:1,unit:u,title:o.title||u,type:o.type||'',kind,key:p.key,from:p.from,to:p.to,pfrom:pv.from,pto:pv.to,gen:nowISO(),asOf,
    c:cur.c,pc:prev.c,cov:cur.cov,tot:cur.tot,pcov:prev.cov,duties,gen0:gen.length,
    asg:{moved:mv.length,done:dn.length,pdone:pdn,created:R.anew.length,open:A.filter(a=>a.status!=='done').length,onTime:dn.length?Math.round(onT/dn.length*100):null,cycle:cyc.length?Math.round(cyc.reduce((s,x)=>s+x,0)/cyc.length*10)/10:null},
    mail:{in:mIn.length,out:mOut.length,done:mDone.length,late:mLate.length},
    late:lateL.length,notes,targets,subs,roll,trend,months,prevYear,ops:kind==='m'||kind==='y'?ops(u,p,pv):null,E,R};
  m.empty=!m.c&&!m.asg.moved&&!m.asg.done&&!roll.c;
  if(kind==='y')m.annual=annual(m,u,p,A);
  return m}
/* operational figures by remit: only what the unit's own duties use */
function ops(u,p,pv){const T=new Set();dutiesOf(u).forEach((_,i)=>plan(u,i+1).tools.forEach(t=>T.add(t)));const out=[],inP=d=>d&&d>=p.from&&d<=p.to,inV=d=>d&&d>=pv.from&&d<=pv.to;
  if(T.has('sales')||T.has('trf')||T.has('tgt')){const s=X.salesFor(u,p.from,p.to),sv=X.salesFor(u,pv.from,pv.to);
    if(s.err)out.push({k:'sales',t:['المبيعات (من تحليل المبيعات المستورد)','Sales (from imported sales analysis)'],err:s.err});
    else{const by={},pby={};s.rows.forEach(r=>{const k=(r.pn||r.p||'—')+'|'+(r.u||'');by[k]=(by[k]||0)+(+r.q||0)});(sv.rows||[]).forEach(r=>{const k=(r.pn||r.p||'—')+'|'+(r.u||'');pby[k]=(pby[k]||0)+(+r.q||0)});
      out.push({k:'sales',t:['المبيعات (من تحليل المبيعات المستورد)','Sales (from imported sales analysis)'],n:s.rows.length,rows:Object.keys(by).sort((a,b)=>by[b]-by[a]).slice(0,12).map(k=>({l:k.split('|')[0],uom:k.split('|')[1],v:Math.round(by[k]*100)/100,pv:pby[k]==null?null:Math.round(pby[k]*100)/100}))})}}
  if(T.has('ctr')){const C=S.contracts||[],soon=C.filter(c=>{try{const d=derive(c);return d.remain!=null&&d.remain>=0&&d.remain<=90}catch(e){return false}}).length;
    out.push({k:'ctr',t:['العقود','Contracts'],kv:[[['إجمالي العقود','Contracts in total'],C.length],[['تنتهي خلال 90 يومًا','Expiring within 90 days'],soon],[['تمديدات سُجِّلت في الفترة','Extensions recorded in the period'],(S.extensions||[]).filter(e=>inP(e.date||(e.createdAt||'').slice(0,10))).length,(S.extensions||[]).filter(e=>inV(e.date||(e.createdAt||'').slice(0,10))).length],[['مراسلات في الفترة','Letters in the period'],(S.letters||[]).filter(e=>inP(e.date)).length,(S.letters||[]).filter(e=>inV(e.date)).length]]})}
  if(T.has('cs')){const K=S.tickets||[];out.push({k:'cs',t:['خدمة الزبائن','Customer service'],kv:[[['طلبات وردت في الفترة','Requests received in the period'],K.filter(t=>inP(t.date)).length,K.filter(t=>inV(t.date)).length],[['طلبات أُغلقت في الفترة','Requests closed in the period'],K.filter(t=>t.status==='مغلق'&&inP((t.closedAt||'').slice(0,10))).length,K.filter(t=>t.status==='مغلق'&&inV((t.closedAt||'').slice(0,10))).length],[['طلبات مفتوحة الآن','Requests open now'],K.filter(t=>t.status!=='مغلق').length]]})}
  if(T.has('needs'))out.push({k:'needs',t:['كشوفات الاحتياجات','Needs sheets'],kv:[[['منشآت في الكشوفات','Entities in the sheets'],(S.needs||[]).length],[['كشوفات (دفعات)','Sheets (batches)'],(S.batches||[]).length]]});
  if(T.has('debt')){const d=PR.debts;if(!d){loadDebts();out.push({k:'debt',t:['الديون والتحصيل (من آخر كشف مستورد)','Debts & collection (latest imported statement)'],err:'loading'})}
    else if(d.err)out.push({k:'debt',t:['الديون والتحصيل (من آخر كشف مستورد)','Debts & collection (latest imported statement)'],err:d.err});
    else out.push({k:'debt',t:['الديون والتحصيل (من آخر كشف مستورد)','Debts & collection (latest imported statement)'],note:d.file+' · '+fd(d.to),kv:[[['عدد الزبائن في الكشف','Customers in the statement'],d.n],[['إجمالي الأرصدة المدينة','Total receivable balance'],d.bal],[['منها أقدم من 180 يومًا','Of which older than 180 days'],d.old]]})}
  return out}
async function loadDebts(){if(PR.debtsLoading)return;PR.debtsLoading=true;const dz=window.__debts;try{if(!dz||!FS())throw {code:'unavailable'};const q=await FS().collection('debts_report').get(),docs=[];q.forEach(d=>docs.push(Object.assign({id:d.id},d.data())));
    const b=docs.filter(d=>d.kind==='batch').sort((a,b)=>(a.to||'').localeCompare(b.to||'')).pop();if(!b){PR.debts={err:'nodata'}}else{const ps=docs.filter(d=>d.kind==='part'&&d.batch===b.id).sort((x,y)=>x.n-y.n);const o=JSON.parse(ps.map(p=>p.d).join(''));
      if(o.T!=='ar')PR.debts={err:'nodata'};else{const cs=dz.prep(o).cs||[];PR.debts={file:b.file||'',to:b.to||o.to||'',n:cs.length,bal:Math.round(cs.reduce((s,c)=>s+(+c.bal||0),0)),old:Math.round(cs.reduce((s,c)=>s+((c.ag&&+c.ag.b5)||0),0))}}}}
  catch(e){PR.debts={err:e&&e.code==='permission-denied'?'denied':'nodata'}}changed()}
function annual(m,u,p,A){const y=p.key,done=A.filter(a=>a.status==='done'&&(a.doneAt||'').slice(0,4)===y),T=m.targets,by={};
  T.forEach(t=>{const k=t.t+'|'+t.uom;const g=by[k]=by[k]||{t:t.t,uom:t.uom,target:0,actual:0,has:0,n:0};g.target+=t.target;g.n++;if(t.actual!=null){g.actual+=t.actual;g.has++}});
  const G=Object.values(by).map(g=>({t:g.t,uom:g.uom,target:g.target,actual:g.has?g.actual:null,pct:g.has&&g.target?Math.round(g.actual/g.target*1000)/10:null,next:g.has?Math.max(g.actual,g.target):g.target}));
  const top=m.duties.filter(d=>d.c).sort((a,b)=>b.c-a.c).slice(0,5).map(d=>({n:d.n,tag:d.tag,tagEn:d.tagEn,c:d.c}));
  const iss=entries().filter(e=>e.unit===u&&e.tool==='iss'&&dOf(e).slice(0,4)===y);
  return {met:G.filter(g=>g.pct!=null&&g.pct>=100).length,measured:G.filter(g=>g.pct!=null).length,groups:G,top,
    ach:done.slice(0,12).map(a=>String(a.title||'').slice(0,90)).concat(iss.filter(e=>e.status==='done').slice(0,8).map(e=>String(e.title||'').slice(0,90))),
    chal:iss.filter(e=>e.status==='open'||e.status==='progress').slice(0,12).map(e=>String(e.title||'').slice(0,90)),idle:m.duties.filter(d=>!d.c).map(d=>({n:d.n,tag:d.tag,tagEn:d.tagEn}))}}

/* ---------- rendering (the same model feeds the screen, the PDF and Excel) ---------- */
const T2=(a,e)=>EN()&&e?e:a;
const delta=(c,pc)=>pc?(c===pc?tr('كالفترة السابقة','same as previous'):(c>pc?'▲ ':'▼ ')+Math.abs(c-pc)+' '+tr('عن الفترة السابقة','vs previous')+' ('+pc+')'):tr('لا عمل مسجّل في الفترة السابقة','no work recorded in the previous period');
function numBtn(m,key,v,live){const l=(m.R[key]||[]);return l.length&&live!==false?`<button type="button" class="pr-num num" data-pr-refs="${esc(key)}" title="${esc(tr('اضغط لعرض السجلات','Click to see the records'))}">${v}</button>`:`<span class="num">${v}</span>`}
function bars(list,label){const mx=Math.max(1,...list.map(x=>x.c));return `<div class="pr-bars" role="img" aria-label="${esc(label)}">${list.map(x=>`<div class="pr-bar"><span class="num">${x.c||''}</span><i style="height:${Math.round(x.c/mx*100)}%" class="${x.c?'':'z'}"></i><small>${esc(x.l)}</small></div>`).join('')}</div>`}
function opsHTML(m){if(!m.ops||!m.ops.length)return '';const E={unmapped:tr('لم تُربط المنطقة بعد: يربطها مدير النظام من «مسؤولو الجهات وربط المناطق».','Region not mapped yet: the administrator maps it under “Unit heads & regions”.'),denied:tr('لا تملك الجهة صلاحية قراءة هذه البيانات.','The unit has no access to this data.'),loading:tr('جارٍ تحميل البيانات المستوردة…','Loading imported data…'),nodata:tr('لا يوجد كشف مستورد.','No imported statement.')};
  return `<section class="panel pr-sec"><h3 class="section-title">${esc(tr('أرقام التطبيقات التشغيلية بحسب اختصاص الجهة','Operational figures within the unit’s remit'))}</h3>${m.ops.map(o=>`<div class="pr-op"><h4>${esc(T2(o.t[0],o.t[1]))}${o.note?` <small dir="auto">${esc(o.note)}</small>`:''}</h4>${o.err?`<p class="muted">${esc(E[o.err]||o.err)}</p>`
    :o.rows?(o.rows.length?`<div class="tablewrap pr-tw"><table><thead><tr><th class="nosort">${esc(tr('المنتج','Product'))}</th><th class="nosort">${esc(tr('الكمية في الفترة','Quantity in the period'))}</th><th class="nosort">${esc(tr('الفترة السابقة','Previous period'))}</th><th class="nosort">${esc(tr('التغيّر','Change'))}</th></tr></thead><tbody>${o.rows.map(r=>`<tr><td dir="auto">${esc(r.l)}</td><td><span class="num">${nf(r.v)}</span> <small>${esc(r.uom)}</small></td><td>${r.pv==null?`<span class="muted">${esc(tr('لا بيانات','no data'))}</span>`:`<span class="num">${nf(r.pv)}</span>`}</td><td>${r.pv?`<span class="num ${r.v<r.pv?'dw-crit':''}">${r.v>=r.pv?'+':''}${Math.round((r.v-r.pv)/r.pv*1000)/10}%</span>`:'—'}</td></tr>`).join('')}</tbody></table></div>`:`<p class="muted">${esc(tr('لا مبيعات مستوردة لهذه الفترة','No imported sales for this period'))}</p>`)
    :`<div class="pr-kv">${o.kv.map(k=>`<div><span>${esc(T2(k[0][0],k[0][1]))}</span><b class="num">${nf(k[1])}</b>${k[2]!=null?`<small>${esc(tr('السابقة','previous'))}: <span class="num">${nf(k[2])}</span></small>`:''}</div>`).join('')}</div>`}</div>`).join('')}</section>`}
function body(m,liveRefs){const k=m.kind,dT=d=>T2(d.tag,d.tagEn),card=(l,v,s,c='')=>`<div class="pr-k ${c}"><span>${esc(l)}</span><b>${v}</b><small>${s}</small></div>`;
  if(m.empty)return `<section class="panel pr-none"><b>${esc(NONE())}</b><p class="muted">${esc(tr('لم يُسجَّل عمل على مهام هذه الجهة ولا على الجهات التابعة لها بين','Nothing was recorded on this unit’s duties or the units below it between'))} ${fd(m.from)} ${esc(tr('و','and'))} ${fd(m.to)}. ${esc(tr('الأرقام لا تُعرض أصفارًا حتى لا توحي بقياس لم يحدث.','Figures are not shown as zeros so they do not suggest a measurement that never happened.'))}</p></section>${k==='m'||k==='y'?opsHTML(m):''}`;
  const covP=m.tot?Math.round(m.cov/m.tot*100):null;
  let h=`<div class="pr-ks">${card(tr('بنود العمل المسجّلة','Work items recorded'),m.c?numBtn(m,'all',m.c,liveRefs):`<span class="pr-nil">${esc(tr('لا يوجد','none'))}</span>`,esc(delta(m.c,m.pc)))}
    ${card(tr('مهام عليها عمل في الفترة','Duties with work in the period'),m.tot?`<span class="num">${m.cov}/${m.tot}</span>`:'—',m.tot?esc(tr('التغطية','coverage'))+` <span class="num">${covP}%</span>`:esc(tr('لا مهام موثّقة','no documented duties')))}
    ${card(tr('تكليفات تحرّكت حالتها','Assignments whose status moved'),m.asg.moved?numBtn(m,'amv',m.asg.moved,liveRefs):`<span class="pr-nil">${esc(tr('لا يوجد','none'))}</span>`,`${esc(tr('أُنجز','done'))} ${m.asg.done?numBtn(m,'adn',m.asg.done,liveRefs):0} · ${esc(tr('جديد','new'))} <span class="num">${m.asg.created}</span>`)}
    ${card(tr('المتأخرات حتى','Overdue as of')+' '+fd(m.asOf),m.late?numBtn(m,'late',m.late,liveRefs):`<span class="num">0</span>`,m.late?esc(tr('تحتاج متابعة','need follow-up')):esc(tr('لا تأخير','nothing overdue')),m.late?'crit':'')}
    ${k==='m'||k==='y'?card(tr('الإنجاز في الموعد','Completed on time'),m.asg.onTime==null?`<span class="pr-nil">${esc(tr('لا يوجد ما يُقاس','nothing to measure'))}</span>`:`<span class="num">${m.asg.onTime}%</span>`,esc(tr('من التكليفات المنجزة في الفترة','of assignments completed in the period')))+card(tr('متوسط مدة الإنجاز','Average completion time'),m.asg.cycle==null?`<span class="pr-nil">${esc(tr('لا يوجد ما يُقاس','nothing to measure'))}</span>`:`<span class="num">${m.asg.cycle}</span> <small>${esc(tr('يوم','days'))}</small>`,esc(tr('من الإصدار إلى الاعتماد','from issue to approval'))):''}</div>`;
  if(m.subs.length)h+=`<p class="pr-roll">${esc(tr('مع الجهات التابعة','Including the units below'))}: <b class="num">${m.roll.c}</b> ${esc(tr('بند عمل','work items'))} · ${esc(tr('التغطية','coverage'))} <b class="num">${m.roll.cov}/${m.roll.tot}</b> · ${esc(tr('متأخرات','overdue'))} <b class="num">${m.roll.late}</b></p>`;
  h+=`<section class="panel pr-sec"><h3 class="section-title">${esc(k==='d'?tr('ما سُجِّل اليوم على كل مهمة','What was recorded today per duty'):tr('مجموع الفترة لكل مهمة','Period total per duty'))}</h3>${m.duties.length?`<div class="tablewrap pr-tw"><table><thead><tr><th class="nosort">#</th><th class="nosort">${esc(tr('المهمة','Duty'))}</th><th class="nosort">${esc(tr('الدورية','Frequency'))}</th><th class="nosort">${esc(tr('الأدوات','Tools'))}</th><th class="nosort">${esc(tr('المسجّل في الفترة','Recorded in the period'))}</th>${k!=='d'?`<th class="nosort">${esc(tr('الفترة السابقة','Previous period'))}</th>`:''}</tr></thead><tbody>
    ${m.duties.map(d=>`<tr class="${d.c?'':'pr-idle'}"><td class="num">${d.n}</td><td><b>${esc(dT(d))}</b><small class="dw-sub" dir="auto">${esc(T2(d.txt,d.txtEn))}</small></td><td>${esc(tr(...X.PER[d.per]))}</td><td>${esc(d.tools.map(tLabel).join(' · '))}</td><td>${d.c?numBtn(m,'d'+d.n,d.c,liveRefs):`<span class="muted">${esc(tr('لا يوجد عمل مسجّل','no work recorded'))}</span>`}</td>${k!=='d'?`<td>${d.pc?`<span class="num">${d.pc}</span>`:`<span class="muted">${esc(tr('لا يوجد','none'))}</span>`}</td>`:''}</tr>`).join('')}
    ${m.gen0?`<tr><td>—</td><td><b>${esc(tr('عمل عام غير مربوط بمهمة','General work not linked to a duty'))}</b></td><td></td><td></td><td>${numBtn(m,'d0',m.gen0,liveRefs)}</td>${k!=='d'?'<td></td>':''}</tr>`:''}</tbody></table></div>`:`<p class="muted">${esc(tr('لم تُوثَّق مهام هذه الجهة بعد. عند توثيقها يُبنى تقريرها منها تلقائيًا.','This unit’s duties are not documented yet. Once documented, its report is built from them automatically.'))}</p>`}</section>`;
  if(k!=='d'){const idle=m.duties.filter(d=>!d.c);h+=`<section class="panel pr-sec"><h3 class="section-title">${esc(tr('مهام لم يُسجَّل عليها عمل في الفترة','Duties with no work recorded in the period'))} <small>${idle.length}</small></h3>${idle.length?`<ul class="pr-list">${idle.map(d=>`<li><span class="num">${d.n}</span> ${esc(dT(d))}</li>`).join('')}</ul>`:`<p class="muted">${esc(tr('كل المهام سُجِّل عليها عمل.','Every duty has recorded work.'))}</p>`}</section>`}
  if(m.targets.length)h+=`<section class="panel pr-sec"><h3 class="section-title">${esc(tr('مؤشرات الجهة مقابل المستهدف','Unit indicators against target'))}</h3><div class="tablewrap pr-tw"><table><thead><tr><th class="nosort">${esc(tr('المؤشر','Indicator'))}</th><th class="nosort">${esc(tr('الفترة','Period'))}</th><th class="nosort">${esc(tr('المستهدف','Target'))}</th><th class="nosort">${esc(tr('المتحقق','Actual'))}</th><th class="nosort">${esc(tr('نسبة التحقيق','Achieved'))}</th>${k==='m'?`<th class="nosort">${esc(tr('الشهر السابق','Previous month'))}</th>`:''}<th class="nosort">${esc(tr('سبب الانحراف','Reason for deviation'))}</th></tr></thead><tbody>
    ${m.targets.map(t=>`<tr><td><b dir="auto">${esc(t.t)}</b></td><td class="num">${esc(t.per)}</td><td><span class="num">${nf(t.target)}</span> <small>${esc(t.uom)}</small></td><td>${t.actual==null?`<span class="muted">${esc(t.src||tr('لم يُسجَّل','not recorded'))}</span>`:`<span class="num">${nf(t.actual)}</span>`}</td><td>${t.pct==null?'—':`<span class="pill ${t.pct>=100?'p-ok':t.pct>=85?'p-warn':'p-crit'} num">${t.pct}%</span>`}</td>${k==='m'?`<td>${t.ppct==null?`<span class="muted">${esc(tr('لا يوجد','none'))}</span>`:`<span class="num">${t.ppct}%</span>`}</td>`:''}<td dir="auto">${esc(t.why)}</td></tr>`).join('')}</tbody></table></div></section>`;
  if(k==='m'&&m.trend.length)h+=`<section class="panel pr-sec"><h3 class="section-title">${esc(tr('اتجاه العمل المسجّل في آخر ستة أشهر','Recorded work over the last six months'))}</h3>${bars(m.trend,tr('اتجاه العمل','Work trend'))}</section>`;
  if(k==='y'){const a=m.annual||{};h+=`<section class="panel pr-sec"><h3 class="section-title">${esc(tr('الأداء شهرًا بشهر والمقارنة بالسنة السابقة','Month-by-month performance and previous-year comparison'))}</h3>${bars(m.months.map(x=>({l:x.l.split(' ')[0],c:x.c})),tr('الأداء الشهري','Monthly performance'))}
     <div class="tablewrap pr-tw"><table><thead><tr><th class="nosort">${esc(tr('الشهر','Month'))}</th><th class="nosort">${esc(tr('بنود العمل','Work items'))}</th><th class="nosort">${esc(tr('السنة السابقة','Previous year'))}</th><th class="nosort">${esc(tr('تكليفات منجزة','Assignments done'))}</th></tr></thead><tbody>${m.months.map(x=>`<tr><td>${esc(x.l)}</td><td>${x.c?`<span class="num">${x.c}</span>`:`<span class="muted">${esc(tr('لا يوجد عمل مسجّل','no work recorded'))}</span>`}</td><td>${x.pc?`<span class="num">${x.pc}</span>`:`<span class="muted">${esc(tr('لا يوجد','none'))}</span>`}</td><td>${x.done?`<span class="num">${x.done}</span>`:'—'}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="panel pr-sec"><h3 class="section-title">${esc(tr('المستهدفات المحققة','Targets achieved'))}</h3>${a.groups&&a.groups.length?`<p><b class="num">${a.met}</b> ${esc(tr('من','of'))} <b class="num">${a.measured}</b> ${esc(tr('مؤشرًا مقيسًا تحقق مستهدفه','measured indicators met their target'))}</p>
      <div class="tablewrap pr-tw"><table><thead><tr><th class="nosort">${esc(tr('المؤشر','Indicator'))}</th><th class="nosort">${esc(tr('مستهدف السنة','Year target'))}</th><th class="nosort">${esc(tr('متحقق السنة','Year actual'))}</th><th class="nosort">${esc(tr('نسبة التحقيق','Achieved'))}</th><th class="nosort">${esc(tr('مستهدف مقترح للسنة القادمة','Proposed target for next year'))}</th></tr></thead><tbody>${a.groups.map(g=>`<tr><td dir="auto"><b>${esc(g.t)}</b></td><td><span class="num">${nf(g.target)}</span> <small>${esc(g.uom)}</small></td><td>${g.actual==null?`<span class="muted">${esc(tr('لم يُسجَّل','not recorded'))}</span>`:`<span class="num">${nf(g.actual)}</span>`}</td><td>${g.pct==null?'—':`<span class="num">${g.pct}%</span>`}</td><td><span class="num">${nf(g.next)}</span></td></tr>`).join('')}</tbody></table></div><p class="muted">${esc(tr('المستهدف المقترح أولي: الأعلى من متحقق هذه السنة ومستهدفها، ويعدّله المُعِدّ في خانة التوصيات.','The proposed target is preliminary: the higher of this year’s actual and target; the preparer adjusts it in the recommendations.'))}</p>`:`<p class="muted">${esc(tr('لم تُسجَّل مستهدفات لهذه الجهة في هذه السنة.','No targets were recorded for this unit this year.'))}</p>`}</section>
    <section class="panel pr-sec pr-two"><div><h3 class="section-title">${esc(tr('أبرز الإنجازات','Main achievements'))}</h3>${(a.top||[]).length||(a.ach||[]).length?`<ul class="pr-list">${(a.top||[]).map(d=>`<li>${esc(T2(d.tag,d.tagEn))}: <b class="num">${d.c}</b> ${esc(tr('بند عمل','work items'))}</li>`).join('')}${(a.ach||[]).map(x=>`<li dir="auto">${esc(x)}</li>`).join('')}</ul>`:`<p class="muted">${esc(NONE())}</p>`}</div>
     <div><h3 class="section-title">${esc(tr('التحديات','Challenges'))}</h3>${(a.chal||[]).length||(a.idle||[]).length||m.late?`<ul class="pr-list">${(a.chal||[]).map(x=>`<li dir="auto">${esc(x)}</li>`).join('')}${m.late?`<li>${esc(tr('متأخرات قائمة','Outstanding overdue items'))}: <b class="num">${m.late}</b></li>`:''}${(a.idle||[]).map(d=>`<li>${esc(tr('مهمة بلا عمل مسجّل','Duty with no recorded work'))}: ${esc(T2(d.tag,d.tagEn))}</li>`).join('')}</ul>`:`<p class="muted">${esc(tr('لا تحديات مسجّلة.','No challenges recorded.'))}</p>`}</div></section>`}
  if(m.mail&&(m.mail.in||m.mail.out||m.mail.done||m.mail.late)){const mc=(l,key,v,c)=>`<div><span>${esc(l)}</span><b class="${c||''}">${v?numBtn(m,key,v,liveRefs):'<span class="num">0</span>'}</b></div>`;
    h+=`<section class="panel pr-sec"><h3 class="section-title">${esc(tr('البريد الصادر والوارد في الفترة','Incoming and outgoing mail in the period'))}</h3><div class="pr-kv">${mc(tr('وارد قُيِّد','Incoming registered'),'min',m.mail.in)}${mc(tr('صادر قُيِّد','Outgoing registered'),'mout',m.mail.out)}${mc(tr('رُدَّ عليه في الفترة','Replied in the period'),'mdone',m.mail.done)}${mc(tr('متأخر عن موعد الرد','Past the reply due date'),'mlate',m.mail.late,m.mail.late?'dw-crit':'')}</div></section>`}
  if(m.notes.length)h+=`<section class="panel pr-sec"><h3 class="section-title">${esc(tr('ملاحظات ومعوقات مسجّلة في الفترة','Notes and obstacles recorded in the period'))}</h3><ul class="pr-list">${m.notes.map(n=>`<li><b dir="auto">${esc(n.t)}</b> <small>(${esc(tLabel(n.k))}${n.n?' · '+esc(tr('المهمة','duty'))+' '+n.n:''} · ${esc(n.b)})</small><br><span dir="auto">${esc(n.x)}</span></li>`).join('')}</ul></section>`;
  if(m.subs.length)h+=`<section class="panel pr-sec"><h3 class="section-title">${esc(tr('الجهات التابعة (يتجمّع التقرير منها صعودًا)','Units below (the report rolls up from them)'))}</h3><div class="tablewrap pr-tw"><table><thead><tr><th class="nosort">${esc(tr('الجهة','Unit'))}</th><th class="nosort">${esc(tr('بنود العمل','Work items'))}</th><th class="nosort">${esc(tr('الفترة السابقة','Previous'))}</th><th class="nosort">${esc(tr('التغطية','Coverage'))}</th><th class="nosort">${esc(tr('متأخرات','Overdue'))}</th><th class="nosort">${esc(tr('تقريرها لهذه الفترة','Its report for this period'))}</th></tr></thead><tbody>
    ${m.subs.map(s=>`<tr><td>${liveRefs!==false?`<button type="button" class="pr-link" data-pr-unit="${esc(s.u)}">${esc(s.title)}</button>`:esc(s.title)}</td><td>${s.c?`<span class="num">${s.c}</span>`:`<span class="muted">${esc(tr('لا يوجد عمل مسجّل','no work recorded'))}</span>`}</td><td>${s.pc?`<span class="num">${s.pc}</span>`:`<span class="muted">${esc(tr('لا يوجد','none'))}</span>`}</td><td>${s.tot?`<span class="num">${s.cov}/${s.tot}</span>`:`<span class="muted">${esc(tr('لم تُوثَّق مهامها','duties not documented'))}</span>`}</td><td><span class="num ${s.late?'dw-crit':''}">${s.late}</span></td><td><span class="pill ${RST[s.rs][2]}">${esc(tr(RST[s.rs][0],RST[s.rs][1]))}</span></td></tr>`).join('')}</tbody></table></div></section>`;
  if(k==='m'||k==='y')h+=opsHTML(m);
  return h}

/* ---------- the tab ---------- */
function scopeUnits(){return unitTree('gm').filter(u=>inScope(u)&&(dutiesOf(u).length||u===myU()||[...PR.list.values()].some(r=>r.unit===u)))}
function current(){const u=PR.ui;if(!u.unit||!ORG_BY.get(u.unit)||!inScope(u.unit)){const s=scopeUnits();u.unit=myU()&&inScope(myU())&&ORG_BY.get(myU())?myU():(s[0]||'')}
  if(!u.unit)return null;const p=period(u.kind,u.ref),r=repOf(u.unit,u.kind,p.key);let m,frozen=false;
  if(r&&r.status!=='draft'&&r.snap){try{m=JSON.parse(r.snap);frozen=true}catch(e){}}
  if(!m)m=build(u.unit,u.kind,u.ref);PR.cur={m,r,p,frozen};return PR.cur}
function actions(c){const {m,r}=c,u=m.unit,st=r?r.status:'none',mine=r&&r.by===(me()||{}).email,b=[],B=(k,l,cls='')=>`<button type="button" class="btn sm ${cls}" data-pr="${k}">${esc(l)}</button>`;
  if((st==='none'||st==='draft')&&canEdit(u)){b.push(B('save',tr('حفظ الملاحظات','Save notes')));b.push(B('submit',tr('رفع للمراجعة','Submit for review'),'primary'))}
  if(st==='review'&&!mine&&(isHead(u)||over(u))){b.push(B('review',tr('تمت المراجعة','Mark as reviewed'),'primary'));b.push(B('return',tr('إعادة للمُعِدّ','Return to preparer')))}
  if(st==='reviewed'&&!mine&&over(u)){b.push(B('approve',tr('اعتماد التقرير','Approve the report'),'primary'));b.push(B('return',tr('إعادة للمُعِدّ','Return to preparer')))}
  if(st==='approved'&&isAdmin())b.push(B('unlock',tr('إلغاء الاعتماد','Revoke approval'),'ghost'));
  if(st==='draft'&&(isAdmin()||mine))b.push(B('delete',tr('حذف المسودة','Delete draft'),'ghost'));
  return b.join('')}
function viewReports(){const u=PR.ui;if(u.view==='archive')return archive();if(u.view==='board'&&MAIN.some(inScope))return board();const c=current();
  const head=`<div class="pr-top"><div class="pr-seg" role="tablist">${Object.keys(KIND).map(k=>`<button type="button" role="tab" data-pr-kind="${k}" aria-selected="${u.kind===k}">${esc(tr(...KIND[k]))}</button>`).join('')}</div>
    <div class="pr-acts">${MAIN.some(inScope)?`<button type="button" class="btn sm primary" data-pr="board">${esc(seesAll()?tr('متابعة تقارير الإدارات','Departments’ reports follow-up'):tr('عمل اليوم وتقارير إدارتي','Today’s work and my department’s reports'))}</button>`:''}<button type="button" class="btn sm" data-pr="archive">${esc(tr('أرشيف التقارير','Reports archive'))} <span class="num">${[...PR.list.values()].length||''}</span></button></div></div>`;
  if(!c)return head+`<div class="banner info">${esc(tr('حسابك غير مربوط بجهة، فلا تقارير تُعرض. اطلب من مدير النظام ربط حسابك بجهتك.','Your account is not linked to a unit, so no reports are shown. Ask the administrator to link it.'))}</div>`;
  const {m,r,p,frozen}=c,st=r?r.status:'none',units=scopeUnits(),edit=(st==='none'||st==='draft')&&canEdit(m.unit),nx=nextPeriod(p);
  const ta=(id,l,v,ph)=>`<div class="field full"><label for="${id}">${esc(l)}</label><textarea id="${id}" maxlength="6000" ${edit?'':'readonly'} placeholder="${esc(edit?ph:'')}">${esc(v||'')}</textarea></div>`;
  const src=frozen?(m.txt||{}):(r||{});
  return head+`<div class="pr-bar1"><div class="field"><label for="pr-unit">${esc(tr('الجهة','Unit'))}</label><select id="pr-unit">${units.map(x=>{const lvl=Math.max(0,orgPath(x).length-2);return `<option value="${esc(x)}" ${x===m.unit?'selected':''}>${'  '.repeat(lvl)}${esc(uTitle(x))}</option>`}).join('')}</select></div>
    <div class="pr-nav"><button type="button" class="btn sm" data-pr="prev" aria-label="${esc(tr('الفترة السابقة','Previous period'))}">→</button><b>${esc(periodLabel(p))}</b><button type="button" class="btn sm" data-pr="next" ${nx.from>TODAY_ISO?'disabled':''} aria-label="${esc(tr('الفترة التالية','Next period'))}">←</button>
     <input type="date" id="pr-ref" value="${esc(u.ref)}" max="${TODAY_ISO}" aria-label="${esc(tr('تاريخ ضمن الفترة','A date inside the period'))}"><button type="button" class="btn sm ghost" data-pr="today">${esc(tr('الفترة الحالية','Current period'))}</button></div>
    <div class="pr-acts"><button type="button" class="btn sm" data-pr="pdf">${esc(tr('PDF / طباعة','PDF / print'))}</button><button type="button" class="btn sm" data-pr="xlsx">${esc(tr('تصدير Excel','Export Excel'))}</button></div></div>
  ${PR.err?`<div class="banner">${esc(tr('تعذّر تحميل التقارير','Could not load the reports'))} (${esc(PR.err)}). ${isAdmin()?esc(tr('انشر ملف القواعد الجديد firestore.rules.','Publish the new firestore.rules.')):''}</div>`:''}
  <section class="pr-sheet"><header class="pr-hd"><div><span class="xd-type">${esc(tr(...KT[m.kind]))}</span><h2>${esc(m.title)}</h2><p>${esc(periodLabel(p))} · <span class="num">${fd(m.from)}</span>${m.from!==m.to?` – <span class="num">${fd(m.to)}</span>`:''}</p></div>
    <div class="pr-st"><span class="pill ${RST[st][2]}">${st==='approved'?'🔒 ':''}${esc(tr(...RST[st]))}</span>
     <small>${r?`${esc(tr('المُعِدّ','Prepared by'))}: <b>${esc(r.byName||r.by)}</b>`:esc(tr('عرض حي من السجلات، لم يُحفظ بعد','Live view from the records, not saved yet'))}${r&&r.reviewedBy?` · ${esc(tr('المراجع','Reviewed by'))}: <b>${esc(r.reviewedByName||r.reviewedBy)}</b>`:''}${r&&r.approvedBy?` · ${esc(tr('المعتمِد','Approved by'))}: <b>${esc(r.approvedByName||r.approvedBy)}</b> <span class="num">${fd((r.approvedAt||'').slice(0,10))}</span>`:''}</small>
     ${frozen?`<small>${esc(tr('نسخة ثابتة حُفظت عند الرفع في','Fixed copy saved on submission at'))} <span class="num" dir="ltr">${esc((m.gen||'').slice(0,16).replace('T',' '))}</span>${st==='approved'?' · '+esc(tr('لا تتغيّر ببيانات لاحقة','does not change with later data')):''}</small>`:''}
     ${r&&r.returnNote&&st==='draft'?`<small class="dw-crit">${esc(tr('أُعيد بملاحظة','Returned with a note'))}: <span dir="auto">${esc(r.returnNote)}</span></small>`:''}</div>
    <div class="pr-btns">${actions(c)}</div></header>
   ${body(m,true)}
   ${st==='approved'&&window.ATT?`<section class="panel pr-sec pr-signed"><h3 class="section-title">${esc(tr('النسخة الورقية الموقَّعة','Signed paper copy'))}</h3><p class="muted" style="margin:0 0 8px">${esc(tr('بعد طباعة التقرير المعتمد وتوقيعه وختمه، امسحه بالسكان وأرفقه هنا للحفظ. التقرير الأصلي يبقى ما بنته المنظومة من السجلات، وإرفاق النسخة لا يغيّر محتواه المقفل.','After printing, signing and stamping the approved report, scan it and attach it here for filing. The original report remains what the system built from the records; attaching the copy does not change its locked content.'))}</p>${ATT.field('prs',r.signed||[],{reset:true,readonly:!canEdit(m.unit),name:m.title+' '+p.key,scope:X.attScope(m.unit),onChange:l=>signedSave(r.id,l)})}</section>`:''}
   <section class="panel pr-sec pr-notes"><h3 class="section-title">${esc(tr('ملاحظات المُعِدّ (نص فقط، الأرقام لا تُكتب باليد)','Preparer’s notes (text only; figures are never typed)'))}</h3><div class="dw-form">
    ${ta('pr-notes',tr('الملاحظات','Notes'),src.notes,tr('ما يلزم توضيحه عن أرقام الفترة…','Anything that needs explaining about the period’s figures…'))}${ta('pr-obst',tr('المعوقات','Obstacles'),src.obstacles,tr('ما أعاق العمل في الفترة…','What hindered the work in the period…'))}${ta('pr-recs',m.kind==='y'?tr('التوصيات والمستهدفات المقترحة للسنة القادمة','Recommendations and proposed targets for next year'):tr('التوصيات','Recommendations'),src.recs,tr('ما توصي به الجهة…','What the unit recommends…'))}</div><div id="pr-err" class="err" role="alert"></div></section></section>`}
function archive(){const u=PR.ui,q=norm(u.q);let L=[...PR.list.values()].filter(r=>inScope(r.unit));
  if(u.aKind)L=L.filter(r=>r.kind===u.aKind);if(u.aUnit)L=L.filter(r=>under(r.unit,u.aUnit));if(q)L=L.filter(r=>norm(uTitle(r.unit)+' '+r.period+' '+(r.byName||'')+' '+periodLabel(period(r.kind,r.from))).includes(q));
  L.sort((a,b)=>String(b.from).localeCompare(String(a.from))||a.unit.localeCompare(b.unit));const units=scopeUnits();
  return `<div class="pr-top"><button type="button" class="btn sm ghost" data-pr="build">← ${esc(tr('العودة إلى التقرير','Back to the report'))}</button><h3 class="section-title" style="margin:0">${esc(tr('أرشيف التقارير','Reports archive'))} <small>${L.length}</small></h3></div>
  <div class="pr-bar1"><div class="field"><label for="pr-aunit">${esc(tr('الجهة','Unit'))}</label><select id="pr-aunit"><option value="">${esc(tr('كل الجهات','All units'))}</option>${units.map(x=>`<option value="${esc(x)}" ${x===u.aUnit?'selected':''}>${'  '.repeat(Math.max(0,orgPath(x).length-2))}${esc(uTitle(x))}</option>`).join('')}</select></div>
   <div class="field"><label for="pr-akind">${esc(tr('النوع','Type'))}</label><select id="pr-akind"><option value="">${esc(tr('كل الأنواع','All types'))}</option>${Object.keys(KIND).map(k=>`<option value="${k}" ${k===u.aKind?'selected':''}>${esc(tr(...KIND[k]))}</option>`).join('')}</select></div>
   <div class="field"><label for="pr-aq">${esc(tr('بحث بالجهة أو الفترة','Search by unit or period'))}</label><input type="search" id="pr-aq" value="${esc(u.q)}" placeholder="${esc(tr('مثال: 2026-12 أو اسم الجهة','e.g. 2026-12 or the unit name'))}"></div>
   <div class="pr-acts"><button type="button" class="btn sm" data-pr="axlsx">${esc(tr('تصدير Excel','Export Excel'))}</button></div></div>
  ${L.length?`<div class="tablewrap pr-tw"><table><thead><tr>${[tr('الجهة','Unit'),tr('النوع','Type'),tr('الفترة','Period'),tr('الحالة','Status'),tr('المُعِدّ','Prepared by'),tr('المراجع','Reviewed by'),tr('المعتمِد','Approved by'),tr('تاريخ الاعتماد','Approved on')].map(h=>`<th class="nosort">${esc(h)}</th>`).join('')}</tr></thead><tbody>
   ${L.map(r=>`<tr data-pr-open="${esc(r.id)}" tabindex="0"><td><b>${esc(uTitle(r.unit))}</b></td><td>${esc(tr(...KIND[r.kind]))}</td><td>${esc(periodLabel(period(r.kind,r.from)))}</td><td><span class="pill ${RST[r.status][2]}">${r.status==='approved'?'🔒 ':''}${esc(tr(...RST[r.status]))}</span></td><td>${esc(r.byName||r.by||'')}</td><td>${esc(r.reviewedByName||r.reviewedBy||'')}</td><td>${esc(r.approvedByName||r.approvedBy||'')}</td><td class="num">${r.approvedAt?fd(r.approvedAt.slice(0,10)):'—'}</td></tr>`).join('')}</tbody></table></div>`
   :`<div class="panel dt-empty"><b>${esc(tr('لا تقارير محفوظة تطابق البحث','No saved reports match the search'))}</b></div>`}`}
/* ---------- متابعة تقارير الإدارات الرئيسية: من أرسل تقريره اليومي والأسبوعي والشهري والسنوي ومن لم يرسل ---------- */
const MAIN=['gm','w','e','ca','gm-fo','gm-rep'];
const BST={none:['لم يُرسل','Not sent','p-neutral'],draft:['مسودة لم تُرسل','Draft, not sent','p-neutral'],review:['أُرسل، بانتظار المراجعة','Sent, awaiting review','p-warn'],reviewed:['روجِع، بانتظار الاعتماد','Reviewed, awaiting approval','p-info'],approved:['معتمد ومقفل','Approved and locked','p-ok']};
function boardRows(ref){return MAIN.filter(u=>ORG_BY.get(u)&&inScope(u)).map(u=>({u,cells:Object.keys(KIND).map(k=>{const p=period(k,ref),r=repOf(u,k,p.key),st=r?r.status:'none';
  return {k,p,st,r,c:events(unitTree(u),p.from,p.to).length,sent:st!=='none'&&st!=='draft'}})}))}
function quick(rows,ref){const ed=rows.map(r=>r.u).filter(canEdit);if(!ed.length)return '';if(!ed.includes(PR.ui.qu))PR.ui.qu=ed.includes(myU())?myU():ed[0];
  const u=PR.ui.qu,ds=dutiesOf(u),kids=orgAll(u).filter(o=>!MAIN.includes(o.id)&&!MAIN.some(x=>x!==u&&x!=='gm'&&under(o.id,x)));
  return `<section class="panel pr-sec pr-q"><h3 class="section-title">${esc(tr('تسجيل ما أنجزته الإدارة','Record what the department did'))} <small class="num">${fd(ref)}</small></h3>
   <p class="muted" style="margin:0 0 8px">${esc(tr('كل بند يُسجَّل على مهمة موثقة من مهام الإدارة، ومنه تُبنى تقاريرها اليومية والأسبوعية والشهرية والسنوية. لا يُكتب التقرير باليد.','Each item is recorded on one of the department’s documented duties, and its daily, weekly, monthly and annual reports are built from them. Reports are never typed by hand.'))}</p>
   <div class="dw-form">
    ${ed.length>1?`<div class="field"><label for="pr-qu">${esc(tr('الإدارة','Department'))}</label><select id="pr-qu">${ed.map(x=>`<option value="${esc(x)}" ${x===u?'selected':''}>${esc(uTitle(x))}</option>`).join('')}</select></div>`:''}
    <div class="field"><label for="pr-qd">${esc(tr('المهمة','Duty'))}</label><select id="pr-qd">${ds.map((d,i)=>`<option value="${i+1}">${i+1}. ${esc(T2(d.tag,d.tagEn))}: ${esc(String(T2(d.txt,d.txtEn)).slice(0,70))}</option>`).join('')}</select></div>
    ${kids.length?`<div class="field"><label for="pr-qa">${esc(tr('الجهة التابعة التي أنجزت العمل (اختياري)','Unit below that did the work (optional)'))}</label><select id="pr-qa"><option value="">${esc(tr('الإدارة نفسها','The department itself'))}</option>${kids.map(o=>`<option value="${esc(o.id)}">${'  '.repeat(Math.max(0,orgPath(o.id).length-orgPath(u).length-1))}${esc(o.title)}</option>`).join('')}</select></div>`:''}
    <div class="field"><label for="pr-qs">${esc(tr('الحالة','Status'))}</label><select id="pr-qs"><option value="done">${esc(tr('منجز','Done'))}</option><option value="progress">${esc(tr('جارٍ','In progress'))}</option></select></div>
    <div class="field full"><label for="pr-qt">${esc(tr('ما الذي أُنجز','What was done'))}</label><input type="text" id="pr-qt" maxlength="300" placeholder="${esc(tr('مثال: مراجعة طلبات محطات اليوم واستكمال إجراءات البيع','e.g. Reviewed today’s station orders and completed the sale procedures'))}"></div>
    <div class="field full"><label for="pr-qn">${esc(tr('تفاصيل أو معوقات (اختياري)','Details or obstacles (optional)'))}</label><textarea id="pr-qn" maxlength="4000"></textarea></div>
    ${window.__mail?`<div class="field full"><label for="pr-qm">${esc(tr('مراسلة مرتبطة (رقم القيد في البريد، اختياري)','Linked letter (mail entry number, optional)'))}</label><input type="text" id="pr-qm" list="pr-qml" maxlength="40" autocomplete="off" placeholder="${esc(tr('مثال: وارد/2027/0012','e.g. وارد/2027/0012'))}">${X.mailOpts('pr-qml')}</div>`:''}
    ${window.ATT?`<div class="field full"><label>${esc(tr('مستند إثبات للبند (اختياري): محضر أو كشف موقَّع، بالسكان أو برفع ملف','Supporting document for the item (optional): minutes or a signed sheet, scanned or uploaded'))}</label>${ATT.field('prq',PR.qatt||[],{name:tr('بند عمل','work item'),scope:X.attScope(u),onChange:l=>{PR.qatt=l}})}</div>`:''}</div>
   <div class="pr-btns"><button type="button" class="btn sm primary" data-pr="qsave">${esc(tr('تسجيل البند','Record the item'))}</button><button type="button" class="btn sm" data-pr-cell="${esc(u)}|d">${esc(tr('فتح التقرير اليومي وإرساله','Open the daily report and send it'))}</button></div><div id="pr-qerr" class="err" role="alert"></div></section>`}
async function qsave(){const err=document.getElementById('pr-qerr'),u=PR.ui.qu,m=me()||{},t=(val('pr-qt')||'').trim(),n=+val('pr-qd')||0,ab=val('pr-qa')||'',note=(val('pr-qn')||'').trim();
  if(!u||!canEdit(u)||!FS())return;if(!n){err.textContent=tr('اختر المهمة.','Choose the duty.');return}if(!t){err.textContent=tr('اكتب ما الذي أُنجز.','Write what was done.');return}
  const now=nowISO(),doc={unit:u,path:pathOf(u),duty:n,tool:'log',title:t.slice(0,300),date:PR.ui.ref,status:val('pr-qs')==='progress'?'progress':'done',by:m.email||'',byName:m.name||'',ts:now,at:firebase.firestore.FieldValue.serverTimestamp(),log:[]};
  if(note)doc.note=note.slice(0,4000);if(ab&&under(ab,u)&&ab!==u)doc.about=ab;
  if(document.getElementById('pr-qm')){const lk=X.linkOf(val('pr-qm'));if(lk.err){err.textContent=lk.err;return}if(lk.o.mail)Object.assign(doc,lk.o)}
  if(window.ATT&&document.querySelector('[data-att="prq"]')){const at=await ATT.val('prq','pr-qerr');if(at.length)doc.attachments=at.slice(0,10)}
  try{await FS().collection('duty_work').doc(uid('w')).set(doc);PR.qatt=[];toast(tr('سُجِّل البند على المهمة ودخل تقارير الإدارة','Recorded on the duty and included in the department’s reports'));render()}catch(e){err.textContent=errMsg(e)}}
function board(){const ref=PR.ui.ref,rows=boardRows(ref),ks=Object.keys(KIND);
  const cell=(u,c)=>{const r=c.r,who=r&&c.sent?`${esc(r.byName||r.by||'')} · <span class="num" dir="ltr">${esc((r.submittedAt||r.updatedAt||'').slice(0,16).replace('T',' '))}</span>`:'';
    return `<td><button type="button" class="pr-cell" data-pr-cell="${esc(u)}|${c.k}" aria-label="${esc(uTitle(u)+' · '+tr(...KT[c.k])+' · '+tr(BST[c.st][0],BST[c.st][1]))}"><span class="pill ${BST[c.st][2]}">${c.st==='approved'?'🔒 ':''}${esc(tr(BST[c.st][0],BST[c.st][1]))}</span>${who?`<small>${who}</small>`:''}<small>${c.c?`<b class="num">${c.c}</b> ${esc(tr('بند عمل مسجّل','work items recorded'))}`:esc(tr('لا يوجد عمل مسجّل','no work recorded'))}</small></button></td>`};
  return `<div class="pr-top"><button type="button" class="btn sm ghost" data-pr="build">← ${esc(tr('العودة إلى التقرير','Back to the report'))}</button><h3 class="section-title" style="margin:0">${esc(seesAll()?tr('متابعة تقارير الإدارات الرئيسية','Main departments’ reports follow-up'):tr('عمل اليوم وتقارير إدارتي','Today’s work and my department’s reports'))}</h3></div>
  <div class="pr-bar1"><div class="pr-nav"><label for="pr-ref">${esc(tr('تاريخ المتابعة','Follow-up date'))}</label><input type="date" id="pr-ref" value="${esc(ref)}" max="${TODAY_ISO}"><button type="button" class="btn sm ghost" data-pr="today">${esc(tr('اليوم','Today'))}</button></div></div>
  ${quick(rows,ref)}
  <div class="pr-ks">${ks.map(k=>{const n=rows.filter(r=>r.cells.find(c=>c.k===k).sent).length;return `<div class="pr-k ${rows.length&&!n?'crit':''}"><span>${esc(tr(...KT[k]))}</span><b><span class="num">${n}</span><small class="dt-of">/${rows.length}</small></b><small>${esc(tr('إدارة أرسلت تقريرها','departments sent their report'))} · ${esc(periodLabel(period(k,ref)))}</small></div>`}).join('')}</div>
  <div class="tablewrap pr-tw"><table class="pr-bd"><thead><tr><th class="nosort">${esc(tr('الإدارة','Department'))}</th>${ks.map(k=>`<th class="nosort">${esc(tr(...KT[k]))}</th>`).join('')}</tr></thead><tbody>
   ${rows.map(r=>`<tr><td><b>${esc(uTitle(r.u))}</b><small class="pr-bsub">${esc(tr('عملها وعمل الجهات التابعة لها','its work and that of the units below it'))}</small></td>${r.cells.map(c=>cell(r.u,c)).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="pr-roll">${esc(tr('اضغط أي خانة لفتح تقرير الإدارة لتلك الفترة، ومنه يُفتح كل رقم على سجلاته. عدد البنود هو العمل المسجّل فعلًا في الفترة، أُرسل التقرير أم لم يُرسل.','Click any cell to open the department’s report for that period, where every figure opens its records. The item count is the work actually recorded in the period, whether or not the report was sent.'))}</p>`}
HK.tabs.reports=viewReports;
if(!TABS.some(t=>t[0]==='reports'))TABS.splice(3,0,['reports','التقارير الدورية','Periodic reports']);
function openUnit(u,kind,ref,view){Object.assign(PR.ui,{unit:u||PR.ui.unit,view:view||'build'},kind?{kind}:{},ref?{ref}:{});DT.ui.tool=null;if(S.view!=='duties'){DT.ui.tab='reports';go('duties')}else D.setTab('reports');window.scrollTo(0,0)}

/* ---------- workflow ---------- */
const texts=()=>({notes:(val('pr-notes')||'').slice(0,6000),obstacles:(val('pr-obst')||'').slice(0,6000),recs:(val('pr-recs')||'').slice(0,6000)});
const logAdd=(r,act,note)=>[...((r&&r.log)||[]).slice(-50),{ts:nowISO(),by:(me()||{}).email||'',name:(me()||{}).name||'',act,note:note||''}];
async function act(k){const c=PR.cur;if(!c)return;const {m,r,p}=c,u=m.unit,mm=me()||{},col=FS().collection('reports'),id=rid(u,m.kind,p.key),err=document.getElementById('pr-err'),now=nowISO();
  const fail=e=>{if(err)err.textContent=errMsg(e);else toast(errMsg(e))};
  try{
   if(k==='save'||k==='submit'){const t=texts(),fresh=build(u,m.kind,PR.ui.ref);
     if(k==='submit'&&fresh.empty&&!t.notes&&!t.obstacles){if(err)err.textContent=tr('لا يوجد عمل مسجّل في هذه الفترة. اكتب ملاحظة توضّح السبب قبل الرفع.','No work is recorded in this period. Write a note explaining why before submitting.');return}
     const base=r?{}:{unit:u,path:X.pathOf(u),kind:m.kind,period:p.key,from:p.from,to:p.to,by:mm.email||'',byName:mm.name||'',createdAt:now};
     const doc=Object.assign(base,t,{status:k==='submit'?'review':'draft',updatedAt:now,log:logAdd(r,k==='submit'?'submit':'save')});
     if(k==='submit'){doc.snap=JSON.stringify(Object.assign(fresh,{txt:t}));doc.submittedAt=now;doc.returnNote=''}
     if(r)await col.doc(id).update(doc);else await col.doc(id).set(Object.assign({snap:''},doc));
     toast(k==='submit'?tr('رُفع التقرير للمراجعة وحُفظت نسخته','Report submitted for review and its copy saved'):tr('حُفظت الملاحظات','Notes saved'));return}
   if(!r)return;
   if(k==='review'){await col.doc(id).update({status:'reviewed',reviewedBy:mm.email||'',reviewedByName:mm.name||'',reviewedAt:now,updatedAt:now,log:logAdd(r,'review')});toast(tr('سُجِّلت المراجعة','Review recorded'));return}
   if(k==='approve'){await col.doc(id).update({status:'approved',approvedBy:mm.email||'',approvedByName:mm.name||'',approvedAt:now,updatedAt:now,log:logAdd(r,'approve')});toast(tr('اعتُمد التقرير وأُقفل','Report approved and locked'));return}
   if(k==='return'||k==='unlock'){modal(k==='unlock'?tr('إلغاء اعتماد التقرير','Revoke the report approval'):tr('إعادة التقرير للمُعِدّ','Return the report to the preparer'),`<div class="field full"><label for="pr-why">${esc(tr('السبب','Reason'))}<span class="req">*</span></label><textarea id="pr-why" maxlength="1000"></textarea></div><div id="f-err" class="err" role="alert"></div>`,
     `<button type="submit" class="btn primary" data-pr="do-return">${esc(tr('تأكيد','Confirm'))}</button><button type="button" class="btn" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button>`);return}
   if(k==='do-return'){const why=val('pr-why').slice(0,1000);if(!why){document.getElementById('f-err').textContent=tr('اكتب السبب.','Enter a reason.');return}
     await col.doc(id).update({status:'draft',returnNote:why,updatedAt:now,log:logAdd(r,r.status==='approved'?'unlock':'return',why)});dlg.close();toast(tr('أُعيد التقرير إلى المُعِدّ','Report returned to the preparer'));return}
   if(k==='delete'){await col.doc(id).delete();toast(tr('حُذفت المسودة','Draft deleted'));return}
  }catch(e){if(dlg.open&&document.getElementById('f-err'))document.getElementById('f-err').textContent=errMsg(e);else fail(e)}}

/* ---------- drill-down: every figure opens the records it came from ---------- */
async function signedSave(id,list){try{await FS().collection('reports').doc(id).update({signed:list.slice(0,5),updatedAt:nowISO()});toast(tr('حُفظت النسخة الموقَّعة مع التقرير','Signed copy saved with the report'))}catch(e){toast(errMsg(e))}}
function openRef(x){if(dlg.open)dlg.close();if(x.s==='asg'){D.setTab('tasks',{f:'all',u:'',duty:'',tool:null});setTimeout(()=>{if(DT.list.has(x.i))D.openTask(x.i);else toast(tr('السجل لم يعد متاحًا','The record is no longer available'))},120);return}
  if(x.s==='rec'){go('org',{om:'dash',of:x.u});return}
  if(W.list.has(x.i)||X.isMailId(x.i))X.goEntry(x.i);else toast(tr('السجل لم يعد متاحًا','The record is no longer available'))}
function refsDlg(key){const c=PR.cur;if(!c)return;const m=c.m,L=(m.R[key]||[]).map(i=>m.E[i]).filter(Boolean),SRC={work:tr('سجل العمل','Work register'),rec:tr('سجل الإدارة','Department records'),asg:tr('تكليف','Assignment')};
  PR.refs=L;modal(tr('السجلات التي جاء منها الرقم','Records behind this figure')+' ('+L.length+')',`<p class="muted">${esc(m.title)} · ${esc(periodLabel(period(m.kind,m.from)))}${c.frozen?' · '+esc(tr('من النسخة الثابتة للتقرير','from the report’s fixed copy')):''}</p>
   <div class="tablewrap pr-tw" style="max-height:56vh"><table><thead><tr>${[tr('التاريخ','Date'),tr('السجل','Record'),tr('المصدر','Source'),tr('المهمة','Duty'),tr('المنفّذ','By')].map(h=>`<th class="nosort">${esc(h)}</th>`).join('')}</tr></thead><tbody>
   ${L.map((x,i)=>`<tr data-pr-ref="${i}" tabindex="0"><td class="num">${fd(x.d)}</td><td><b dir="auto">${esc(x.t)}</b>${x.s==='work'&&W.list.has(x.i)?X.xtra(W.list.get(x.i)):''}${x.a&&x.s==='asg'?`<small class="dw-sub">${esc(x.a)}</small>`:x.a==='upd'?`<small class="dw-sub">${esc(tr('تحديث','update'))}</small>`:''}</td><td>${esc(x.s==='work'?tLabel(x.k):SRC[x.s]||'')}</td><td class="num">${x.n||'—'}</td><td>${esc(x.b)}</td></tr>`).join('')}</tbody></table></div>`,
   `<button type="button" class="btn" data-act="close-dlg">${esc(tr('إغلاق','Close'))}</button>`)}

/* ---------- export: Excel (and through it Power BI and the other formats) + official PDF ---------- */
function sheets(c){const {m,r,p}=c,L=(a,e)=>tr(a,e),K=L('البند','Item'),V=L('القيمة','Value'),st=r?r.status:'none',src=c.frozen?(m.txt||{}):(r||{});
  const sum=[[L('الجهة','Unit'),m.title],[L('نوع التقرير','Report type'),tr(...KT[m.kind])],[L('الفترة','Period'),periodLabel(p)],[L('من','From'),m.from],[L('إلى','To'),m.to],[L('تاريخ الإصدار','Issued on'),TODAY_ISO],[L('الحالة','Status'),tr(...RST[st])],[L('المُعِدّ','Prepared by'),r?(r.byName||r.by):''],[L('المراجع','Reviewed by'),r?(r.reviewedByName||r.reviewedBy||''):''],[L('المعتمِد','Approved by'),r?(r.approvedByName||r.approvedBy||''):''],
    [L('بنود العمل المسجّلة','Work items recorded'),m.empty?NONE():m.c],[L('الفترة السابقة','Previous period'),m.pc||L('لا يوجد عمل مسجّل','no work recorded')],[L('مهام عليها عمل','Duties with work'),m.cov+'/'+m.tot],[L('تكليفات تحرّكت','Assignments moved'),m.asg.moved],[L('تكليفات منجزة','Assignments done'),m.asg.done],[L('المتأخرات','Overdue'),m.late],
    [L('الإنجاز في الموعد %','On time %'),m.asg.onTime==null?L('لا يوجد ما يُقاس','nothing to measure'):m.asg.onTime],[L('متوسط مدة الإنجاز (يوم)','Average completion (days)'),m.asg.cycle==null?L('لا يوجد ما يُقاس','nothing to measure'):m.asg.cycle],
    [L('الملاحظات','Notes'),src.notes||''],[L('المعوقات','Obstacles'),src.obstacles||''],[L('التوصيات','Recommendations'),src.recs||'']].map(x=>({[K]:x[0],[V]:x[1]}));
  const du=m.duties.map(d=>({'#':d.n,[L('المهمة','Duty')]:T2(d.tag,d.tagEn),[L('النص','Text')]:T2(d.txt,d.txtEn),[L('الدورية','Frequency')]:tr(...X.PER[d.per]),[L('الأدوات','Tools')]:d.tools.map(tLabel).join(' · '),[L('المسجّل في الفترة','Recorded')]:d.c||L('لا يوجد عمل مسجّل','no work recorded'),[L('الفترة السابقة','Previous')]:d.pc||L('لا يوجد','none')}));
  const recs=(m.R.all||[]).map(i=>m.E[i]).filter(Boolean).map(x=>({[L('التاريخ','Date')]:x.d,[L('السجل','Record')]:x.t,[L('المصدر','Source')]:x.s==='work'?tLabel(x.k):x.s==='rec'?L('سجل الإدارة','Department records'):L('تكليف','Assignment'),[L('رقم المهمة','Duty no.')]:x.n||'',[L('الجهة','Unit')]:uTitle(x.u),[L('المنفّذ','By')]:x.b,[L('الإجراء','Action')]:x.a||''}));
  const out=[[L('الملخص','Summary'),sum],[L('المهام','Duties'),du],[L('السجلات','Records'),recs]];
  if(m.subs.length)out.push([L('الجهات التابعة','Units below'),m.subs.map(s=>({[L('الجهة','Unit')]:s.title,[L('بنود العمل','Work items')]:s.c||L('لا يوجد عمل مسجّل','no work recorded'),[L('الفترة السابقة','Previous')]:s.pc||L('لا يوجد','none'),[L('التغطية','Coverage')]:s.cov+'/'+s.tot,[L('متأخرات','Overdue')]:s.late,[L('حالة تقريرها','Report status')]:tr(...RST[s.rs])}))]);
  if(m.targets.length)out.push([L('المؤشرات','Indicators'),m.targets.map(t=>({[L('المؤشر','Indicator')]:t.t,[L('الفترة','Period')]:t.per,[L('المستهدف','Target')]:t.target,[L('المتحقق','Actual')]:t.actual==null?'':t.actual,[L('نسبة التحقيق %','Achieved %')]:t.pct==null?'':t.pct,[L('وحدة القياس','UoM')]:t.uom,[L('سبب الانحراف','Reason')]:t.why}))]);
  if(m.months&&m.months.length)out.push([L('الأشهر','Months'),m.months.map(x=>({[L('الشهر','Month')]:x.k,[L('بنود العمل','Work items')]:x.c||L('لا يوجد عمل مسجّل','no work recorded'),[L('السنة السابقة','Previous year')]:x.pc||L('لا يوجد','none'),[L('تكليفات منجزة','Assignments done')]:x.done}))]);
  (m.ops||[]).forEach(o=>{if(o.rows&&o.rows.length)out.push([L('المبيعات','Sales'),o.rows.map(x=>({[L('المنتج','Product')]:x.l,[L('الكمية','Quantity')]:x.v,[L('وحدة القياس','UoM')]:x.uom,[L('الفترة السابقة','Previous')]:x.pv==null?'':x.pv}))])});
  return out}
const fname=c=>tr(...KT[c.m.kind])+'-'+c.m.title+'-'+c.p.key;
function pdf(c){const {m,r,p}=c,en=EN(),st=r?r.status:'none',logo=(document.querySelector('.side img, header img, .lg-card img')||{}).src||'';
  const txt=frozenTexts(c),w=window.open('','_blank');if(!w){toast(tr('اسمح بفتح النوافذ المنبثقة لتصدير PDF','Allow pop-ups to export PDF'));return}
  const box=(l,n,d)=>`<div><span>${esc(l)}</span><b>${esc(n||'')}</b><small>${d?fd(d.slice(0,10)):''}</small><i>${esc(tr('التوقيع','Signature'))}</i></div>`;
  w.document.open();w.document.write(`<!doctype html><html lang="${en?'en':'ar'}" dir="${en?'ltr':'rtl'}"><head><meta charset="utf-8"><title>${esc(fname(c))}</title><style>
@page{size:A4;margin:13mm 11mm 15mm}*{box-sizing:border-box}body{font-family:Arial,Arimo,"Noto Sans Arabic",Tahoma,sans-serif;color:#0e2240;margin:0;font-size:11px;line-height:1.7;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.hd{display:flex;align-items:center;gap:14px;border-bottom:3px solid #0063ad;padding-bottom:10px;margin-bottom:10px}.hd img{width:62px}.hd h1{margin:0;font-size:18px}.hd p{margin:0;color:#55677f}
.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:0 0 10px}.meta div{border:1px solid #d8e0eb;border-radius:6px;padding:5px 8px;background:#f6f8fc}.meta span{display:block;color:#55677f;font-size:9.5px}.meta b{font-size:11.5px}
.panel{border:1px solid #d8e0eb;border-radius:8px;margin:0 0 10px;padding:8px 10px;break-inside:auto}.section-title{margin:0 0 6px;font-size:13px;color:#0063ad}.section-title small{color:#55677f}
table{width:100%;border-collapse:collapse;font-size:10.5px}th,td{border:1px solid #d8e0eb;padding:4px 6px;text-align:start;vertical-align:top}th{background:#eef3f9}tr{break-inside:avoid}
.pr-ks{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:0 0 10px}.pr-k{border:1px solid #d8e0eb;border-radius:8px;padding:6px 8px;break-inside:avoid}.pr-k>span{display:block;color:#55677f;font-size:10px}.pr-k>b{display:block;font-size:17px}.pr-k>small{display:block;color:#55677f;font-size:9.5px}.pr-k.crit>b{color:#b42318}
.pr-num{all:unset;font-weight:700}.pr-link{all:unset}.pr-nil,.muted{color:#7b8aa0;font-weight:400}.pr-nil{font-size:12px}.dw-sub{display:block;color:#55677f;font-size:9.5px}.dw-crit{color:#b42318}
.pill{border:1px solid #c8d3e2;border-radius:999px;padding:0 7px;font-size:9.5px;white-space:nowrap}.pr-list{margin:0;padding-inline-start:18px}.pr-roll{margin:0 0 10px}
.pr-none{text-align:center;padding:18px;border:2px dashed #c8d3e2}.pr-none b{font-size:15px;display:block}
.pr-bars{display:flex;gap:6px;align-items:flex-end;height:90px;margin:6px 0 22px}.pr-bar{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;position:relative}.pr-bar i{display:block;width:70%;background:#0063ad;border-radius:3px 3px 0 0;min-height:1px}.pr-bar i.z{background:#d8e0eb}.pr-bar small{position:absolute;bottom:-17px;font-size:8.5px;color:#55677f;white-space:nowrap}.pr-bar span{font-size:9px}
.pr-kv{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.pr-kv div{border:1px solid #d8e0eb;border-radius:6px;padding:5px 8px}.pr-kv span{display:block;color:#55677f;font-size:10px}.pr-kv small{display:block;color:#55677f;font-size:9.5px}.pr-op h4{margin:6px 0 4px;font-size:11.5px}
.pr-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.txt{white-space:pre-wrap;margin:0 0 6px}.txt b{color:#0063ad}
.sig{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:14px;break-inside:avoid}.sig div{border:1px solid #93aac6;border-radius:8px;padding:8px 10px;min-height:92px;display:flex;flex-direction:column;gap:2px}.sig span{color:#0063ad;font-size:11px;font-weight:700}.sig small{color:#55677f}.sig i{margin-top:auto;border-top:1px dashed #93aac6;padding-top:3px;font-style:normal;color:#93aac6;font-size:9.5px}
.ft{margin-top:10px;color:#93aac6;font-size:9.5px;display:flex;justify-content:space-between}</style></head><body>
<div class="hd">${logo?`<img src="${logo}" alt="">`:''}<div><p>${esc(tr('شركة البريقة لتسويق النفط · الإدارة العامة للمبيعات والشؤون التجارية','Brega Petroleum Marketing Co. · General Administration for Sales & Commercial Affairs'))}</p><h1>${esc(tr(...KT[m.kind]))}: ${esc(m.title)}</h1><p>${esc(orgPath(m.unit).filter(x=>x.id!=='board').map(x=>x.title).join(' ‹ '))}</p></div></div>
<div class="meta"><div><span>${esc(tr('الفترة','Period'))}</span><b>${esc(periodLabel(p))}</b></div><div><span>${esc(tr('من – إلى','From – to'))}</span><b>${fd(m.from)} – ${fd(m.to)}</b></div><div><span>${esc(tr('تاريخ الإصدار','Issued on'))}</span><b>${fd(TODAY_ISO)}</b></div><div><span>${esc(tr('الحالة','Status'))}</span><b>${esc(tr(...RST[st]))}</b></div></div>
${body(m,false)}
<section class="panel"><h3 class="section-title">${esc(tr('ملاحظات المُعِدّ','Preparer’s notes'))}</h3>${txt.notes||txt.obstacles||txt.recs?`${txt.notes?`<p class="txt"><b>${esc(tr('الملاحظات','Notes'))}:</b> ${esc(txt.notes)}</p>`:''}${txt.obstacles?`<p class="txt"><b>${esc(tr('المعوقات','Obstacles'))}:</b> ${esc(txt.obstacles)}</p>`:''}${txt.recs?`<p class="txt"><b>${esc(tr('التوصيات','Recommendations'))}:</b> ${esc(txt.recs)}</p>`:''}`:`<p class="muted">${esc(tr('لا ملاحظات.','No notes.'))}</p>`}</section>
<div class="sig">${box(tr('المُعِدّ','Prepared by'),r?(r.byName||r.by):'',r?(r.submittedAt||r.createdAt||''):'')}${box(tr('مراجعة مسؤول الجهة','Reviewed by the unit head'),r?(r.reviewedByName||r.reviewedBy||''):'',r?(r.reviewedAt||''):'')}${box(tr('الاعتماد','Approval'),r?(r.approvedByName||r.approvedBy||''):'',r?(r.approvedAt||''):'')}</div>
<div class="ft"><span>${esc(tr('صادر من منظومة الإدارة العامة للمبيعات والشؤون التجارية','Issued by the Sales & Commercial Affairs system'))}${st==='approved'?' · '+esc(tr('تقرير معتمد ومقفل','approved and locked report')):st==='none'||st==='draft'?' · '+esc(tr('مسودة غير معتمدة','unapproved draft')):''}</span><span>${fd(TODAY_ISO)}</span></div></body></html>`);
  w.document.close();setTimeout(()=>{try{w.focus();w.print()}catch(e){}},400)}
function frozenTexts(c){if(c.frozen){const t=c.m.txt||{};return {notes:t.notes||'',obstacles:t.obstacles||'',recs:t.recs||''}}const live=document.getElementById('pr-notes')?texts():null;return live||{notes:(c.r||{}).notes||'',obstacles:(c.r||{}).obstacles||'',recs:(c.r||{}).recs||''}}

/* ---------- workspace feeds (dutywork.js board) ---------- */
function waiting(units){const U=new Set(units);return [...PR.list.values()].filter(r=>U.has(r.unit)&&(r.status==='review'||r.status==='reviewed')).map(r=>({k:'rep',id:r.id,t:tr(...KT[r.kind])+' · '+periodLabel(period(r.kind,r.from)),s:uTitle(r.unit)+' · '+tr(...RST[r.status])}))}
function overdue(units){const out=[];units.forEach(u=>{if(!dutiesOf(u).length)return;['w','m'].forEach(k=>{const p=prevPeriod(period(k)),r=repOf(u,k,p.key);if(r&&r.status!=='draft')return;if(!events([u],p.from,p.to).length)return;
    out.push({k:'rep',id:rid(u,k,p.key),t:tr(...KT[k])+' · '+periodLabel(p),s:uTitle(u)+' · '+tr('لم يُرفع بعد','not submitted yet')})})});return out}
function openId(id){const r=PR.list.get(id);if(r){openUnit(r.unit,r.kind,r.from);return}const mm=id.match(/^(.+)_([dwmy])_(.+)$/);if(mm)openUnit(mm[1],mm[2],mm[2]==='m'?mm[3]+'-01':mm[2]==='y'?mm[3]+'-01-01':mm[3])}

/* ---------- events ---------- */
document.addEventListener('click',async e=>{
  const pu=e.target.closest('[data-pr-unit]');if(pu){e.preventDefault();openUnit(pu.dataset.prUnit);return}
  const po=e.target.closest('[data-pr-open]');if(po){e.preventDefault();openId(po.dataset.prOpen);return}
  if(S.view!=='duties'&&!dlg.open)return;
  const pc=e.target.closest('[data-pr-cell]');if(pc){const [bu,bk]=pc.dataset.prCell.split('|');openUnit(bu,bk,PR.ui.ref,'build');return}
  const kd=e.target.closest('[data-pr-kind]');if(kd){PR.ui.kind=kd.dataset.prKind;render();return}
  const rf=e.target.closest('[data-pr-refs]');if(rf){refsDlg(rf.dataset.prRefs);return}
  const rr=e.target.closest('tr[data-pr-ref]');if(rr){const x=(PR.refs||[])[+rr.dataset.prRef];if(x)openRef(x);return}
  const b=e.target.closest('[data-pr]');if(!b)return;const k=b.dataset.pr,c=PR.cur;
  if(k==='archive'){PR.ui.view='archive';render();return}
  if(k==='board'){PR.ui.view='board';render();return}
  if(k==='qsave'){e.preventDefault();b.disabled=true;try{await qsave()}finally{if(b.isConnected)b.disabled=false}return}
  if(k==='build'){PR.ui.view='build';render();return}
  if(k==='prev'&&c){PR.ui.ref=prevPeriod(c.p).from;render();return}
  if(k==='next'&&c){const n=nextPeriod(c.p);if(n.from<=TODAY_ISO){PR.ui.ref=n.from;render()}return}
  if(k==='today'){PR.ui.ref=TODAY_ISO;render();return}
  if(k==='pdf'&&c){pdf(c);return}
  if(k==='xlsx'&&c){saveXlsx(sheets(c),fname(c)+'.xlsx');return}
  if(k==='axlsx'){const L=(a,e2)=>tr(a,e2);saveXlsx([[L('أرشيف التقارير','Reports archive'),[...PR.list.values()].filter(r=>inScope(r.unit)).map(r=>({[L('الجهة','Unit')]:uTitle(r.unit),[L('النوع','Type')]:tr(...KIND[r.kind]),[L('الفترة','Period')]:r.period,[L('من','From')]:r.from,[L('إلى','To')]:r.to,[L('الحالة','Status')]:tr(...RST[r.status]),[L('المُعِدّ','Prepared by')]:r.byName||r.by||'',[L('المراجع','Reviewed by')]:r.reviewedByName||r.reviewedBy||'',[L('المعتمِد','Approved by')]:r.approvedByName||r.approvedBy||'',[L('تاريخ الاعتماد','Approved on')]:(r.approvedAt||'').slice(0,10)}))]],'أرشيف-التقارير-'+TODAY_ISO+'.xlsx');return}
  e.preventDefault();b.disabled=true;try{await act(k)}finally{if(b.isConnected)b.disabled=false}
},true);
document.addEventListener('change',e=>{const t=e.target;if(t.id==='pr-qu'){PR.ui.qu=t.value;render()}else if(t.id==='pr-unit'){PR.ui.unit=t.value;render()}else if(t.id==='pr-ref'&&t.value){PR.ui.ref=t.value>TODAY_ISO?TODAY_ISO:t.value;render()}else if(t.id==='pr-akind'){PR.ui.aKind=t.value;render()}else if(t.id==='pr-aunit'){PR.ui.aUnit=t.value;render()}});
document.addEventListener('input',debounce(e=>{if(e.target.id!=='pr-aq')return;PR.ui.q=e.target.value;const p=e.target.selectionStart;render();const n=document.getElementById('pr-aq');if(n){n.focus();try{n.setSelectionRange(p,p)}catch(x){}}},250));
document.addEventListener('keydown',e=>{if(e.key!=='Enter')return;const t=e.target.closest&&e.target.closest('tr[data-pr-open],tr[data-pr-ref]');if(t&&e.target===t){e.preventDefault();t.click()}});

/* ---------- styles ---------- */
(function(){const st=document.createElement('style');st.id='pr-css';st.textContent=`
.pr-top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin:14px 0 10px}
.pr-seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--surface)}.pr-seg button{all:unset;cursor:pointer;padding:7px 16px;font-weight:700;font-size:13px;color:var(--muted)}.pr-seg button+button{border-inline-start:1px solid var(--line)}
.pr-seg button[aria-selected="true"]{background:var(--accent);color:var(--on-accent,#fff)}.pr-seg button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.pr-bar1{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end;margin:0 0 12px}.pr-bar1 .field{min-width:200px;margin:0}.pr-nav{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.pr-nav b{min-width:150px;text-align:center}
.pr-nav input{padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink);font:inherit}.pr-acts{margin-inline-start:auto;display:flex;gap:8px;flex-wrap:wrap}
.pr-sheet{display:grid;gap:12px}.pr-hd{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 18px;background:var(--surface);border:1px solid var(--line);border-top:4px solid var(--accent);border-radius:12px;padding:16px;box-shadow:var(--shadow)}
.pr-hd h2{margin:6px 0 2px;font-family:var(--f-display);font-size:20px}.pr-hd p{margin:0;color:var(--muted)}.pr-st{display:flex;flex-direction:column;gap:4px;align-items:flex-end;max-width:420px}.pr-st small{color:var(--muted);font-size:12px;text-align:end}.pr-btns{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap}
.pr-ks{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.pr-k{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--surface);min-width:0}.pr-k>span{display:block;color:var(--muted);font-size:12px}.pr-k>b{display:block;font-size:24px;font-family:var(--f-display);line-height:1.5}.pr-k>small{color:var(--muted);font-size:11.5px}.pr-k.crit>b{color:var(--crit)}
.pr-nil{font-size:14px;color:var(--muted);font-weight:600}.pr-num{all:unset;cursor:pointer;color:var(--accent);border-bottom:1px dashed currentColor;font-weight:800}.pr-num:hover,.pr-num:focus-visible{background:var(--accent-soft)}.pr-k.crit .pr-num{color:var(--crit)}
.pr-link{all:unset;cursor:pointer;color:var(--accent);font-weight:700}.pr-link:hover{text-decoration:underline}.pr-roll{margin:0;padding:8px 12px;border-radius:8px;background:var(--surface2);border:1px solid var(--line2);font-size:13px}
.pr-sec .section-title{margin-top:0}.pr-tw{max-height:none;min-height:0}.pr-tw tr[data-pr-open],.pr-tw tr[data-pr-ref]{cursor:pointer}.pr-tw tr[data-pr-open]:hover td,.pr-tw tr[data-pr-ref]:hover td{background:var(--accent-soft)}.pr-idle td{background:color-mix(in srgb,var(--warn-soft) 55%,transparent)}
.pr-list{margin:0;padding-inline-start:20px;display:grid;gap:4px}.pr-none{text-align:center;padding:28px 18px;border:2px dashed var(--line)}.pr-none b{display:block;font-size:17px;margin-bottom:6px}
.pr-bars{display:flex;gap:8px;align-items:flex-end;height:130px;margin:8px 0 26px}.pr-bar{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;position:relative}.pr-bar i{display:block;width:62%;max-width:46px;background:var(--accent);border-radius:4px 4px 0 0;min-height:2px}.pr-bar i.z{background:var(--line)}.pr-bar small{position:absolute;bottom:-20px;font-size:11px;color:var(--muted);white-space:nowrap}.pr-bar span{font-size:11.5px;color:var(--ink)}
.pr-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px}.pr-kv div{border:1px solid var(--line2);border-radius:8px;padding:8px 10px;background:var(--surface2)}.pr-kv span{display:block;color:var(--muted);font-size:12px}.pr-kv b{font-size:18px}.pr-kv small{display:block;color:var(--muted);font-size:11.5px}.pr-op h4{margin:10px 0 6px;font-size:13.5px}.pr-op h4 small{color:var(--muted);font-weight:400}
.pr-cell{all:unset;cursor:pointer;display:grid;gap:4px;justify-items:start;width:100%;box-sizing:border-box;padding:4px;border-radius:8px}.pr-cell:hover{background:var(--accent-soft)}.pr-cell:focus-visible{outline:2px solid var(--accent)}.pr-cell small,.pr-bsub{display:block;color:var(--muted);font-size:11.5px}.pr-bd td{vertical-align:top}.pr-top .pr-acts{margin:0}
.pr-two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.pr-notes textarea{min-height:84px}.pr-notes textarea[readonly]{background:var(--surface2)}
@media (max-width:900px){.pr-hd{grid-template-columns:1fr}.pr-st{align-items:flex-start}.pr-st small{text-align:start}.pr-two{grid-template-columns:1fr}.pr-acts{margin-inline-start:0}}
@media print{.pr-top,.pr-bar1,.pr-btns{display:none!important}}
`;document.head.appendChild(st)})();

window.__periodic={PR,build,boardRows,MAIN,open:openUnit,waiting,overdue,changed,KIND,RST,rid};
start();
})();
