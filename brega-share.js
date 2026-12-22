/* ===== حصة شركة البريقة وحصة النهر الصناعي وحصة المؤسسة الوطنية للنفط في كل فاتورة =====
   Source: the company's fuel report «نموذج تقرير المحروقات» BPMC-FIN-ACC-F01, August 2026, chosen by the owner
   (2026-12-22) as the reference. Every figure below reproduces that report line by line.
   Per product, a Brega base margin b and a Great Man-Made River share r, per unit of the product's basis:
     gasoline              per litre    b 0.0689   r 0.020
     diesel (and marine)   per litre    b 0.0689   r 0.025   (r 0 on sales in foreign currency)
     jet kerosene          per litre    b 0.0689   r 0       (also on dollar sales: Brega's share stays 0.0689 LYD/litre)
     domestic kerosene     per litre    b 0.0689   r 0.020
     heavy fuel oil        per litre    b 0.0689   r 0
     LPG cylinder 11 kg    per cylinder b 2.3879   r 0.25
     LPG cylinder 15 kg    per cylinder b 2.3879   r 0.25
     bulk LPG              per kg       b 0.1892   r 0
   Two customer channels:
     standard   (distribution companies, other customers, state-funded bodies, airlines, ships):
                Brega = quantity × b, River = quantity × r, Corporation = invoice value − Brega − River
     own retail (private stations, direct sales, gas centres, gas distributors): the Corporation keeps the share it
                has on a sale to a distribution company (quantity × n: gasoline 0, diesel −0.005/litre, cylinder 11
                −2.243, cylinder 15 −1.743) and Brega keeps the rest: Brega = invoice value − River − quantity × n
   e.g. a litre of gasoline at 0.150 to another customer: 0.0689 Brega + 0.020 River + 0.0611 Corporation;
        to a private station at 0.140: 0.120 Brega + 0.020 River + 0 Corporation.
   Products the report does not give a rule for (lubricants, battery water, gas equipment) are left out.
   The liquid-fuel base margin (0.0689) is effective-dated and editable (margin/prices, field «brega»):
     brega: [{from:'YYYY-MM-DD', mode:'L'|'pct', v:number, by, at, why}]   L: v LYD per litre · pct: v % of the invoice
   Quantities: litres as is, m³ × 1000, tonnes through the density at 15 °C (units.js); cylinders by count, or kg ÷ size.
   Loaded before margin.js; margin.js, margin-econ.js and the invoice calculator all call split(). */
"use strict";
(function(){
const EN=()=>{if(window.I18N&&I18N.lang)return I18N.lang==='en';try{return localStorage.getItem('cm_lang')==='en'}catch(e){return false}};
const tr=(ar,en)=>EN()&&en?en:ar;
const DEFAULT={from:'2000-01-01',mode:'L',v:0.0689,by:'',at:'',why:'تقرير المحروقات لشهر 8-2026: هامش البريقة 0.0689 د.ل للتر من الوقود السائل'};
let RULES=[DEFAULT];
/* product families: key, test, basis (L litre · cyl cylinder · kg), base margin, river share, corporation share on own-retail sales */
const FAM=[
 {k:'jet',ar:'كيروسين الطيران',en:'Jet kerosene',re:/طائر|طيران|جيت|jet|avtur|a-?1\b/i,b:'L',m:0.0689,r:0,n:null},
 {k:'cyl11',ar:'أسطوانة غاز 11',en:'LPG cylinder 11',re:/(اسطوان|أسطوان|إسطوان|cylinder).*11|11.*(اسطوان|أسطوان|cylinder)/i,b:'cyl',size:11,m:2.3879,r:0.25,n:-2.243},
 {k:'cyl15',ar:'أسطوانة غاز 15',en:'LPG cylinder 15',re:/(اسطوان|أسطوان|إسطوان|cylinder).*15|15.*(اسطوان|أسطوان|cylinder)/i,b:'cyl',size:15,m:2.3879,r:0.25,n:-1.743},
 {k:'lube',re:/زيوت|زيت محركات|lubric|مياه|مياة|نضائد|معدات|battery|equipment/i,none:true},
 {k:'gas',ar:'بنزين',en:'Gasoline',re:/بنزين|gasoline|petrol/i,b:'L',m:0.0689,r:0.02,n:0},
 {k:'diesel',ar:'ديزل',en:'Diesel',re:/ديزل|سولار|diesel|gas ?oil|سفن|marine|mgo/i,b:'L',m:0.0689,r:0.025,n:-0.005},
 {k:'hfo',ar:'الزيت الثقيل',en:'Heavy fuel oil',re:/ثقيل|مازوت|زيت وقود|fuel oil|hfo/i,b:'L',m:0.0689,r:0,n:null},
 {k:'kero',ar:'كيروسين منزلي',en:'Domestic kerosene',re:/كيروسين|كاز|kerosene/i,b:'L',m:0.0689,r:0.02,n:null},
 {k:'lpg',ar:'غاز مسال سائب',en:'Bulk LPG',re:/غاز|مسال|lpg/i,b:'kg',m:0.1892,r:0,n:null}];
const OWN=/محطات خاصة|محطة خاصة|محطات الخاصة|private station|مبيعات مباشر|بيع مباشر|direct sale|مراكز الغاز|مركز غاز|موزعي الغاز|موزع غاز|gas cent|gas distributor/i;
const CHANNELS=[['std','زبون عادي / شركة توزيع / جهة ممولة','Other customer / distribution company / state-funded'],['own','محطة خاصة / مبيعات مباشرة / مراكز وموزعو الغاز','Private station / direct sale / gas centres and distributors']];
const r6=v=>Math.round(v*1e6)/1e6;
const toNum=v=>{if(v==null)return null;const s=String(v).trim().replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,\s٬]/g,'').replace('٫','.');if(s==='')return null;const n=Number(s);return isFinite(n)?n:null};

function valid(r){return r&&/^\d{4}-\d{2}-\d{2}$/.test(String(r.from||''))&&(r.mode==='L'||r.mode==='pct')&&typeof r.v==='number'&&isFinite(r.v)&&r.v>=0&&r.v<100}
function setRules(list){const L=(Array.isArray(list)?list:[]).filter(valid).map(r=>({from:r.from,mode:r.mode,v:+r.v,by:String(r.by||''),at:String(r.at||''),why:String(r.why||'')}));
  L.sort((a,b)=>a.from.localeCompare(b.from));
  /* before the first saved rule the approved default applies, so a later rule never rewrites earlier months */
  RULES=L.length&&L[0].from<=DEFAULT.from?L:[DEFAULT].concat(L);return RULES}
function rules(){return RULES.slice()}
function ruleAt(d){const k=String(d||'9999-12-31').slice(0,10);let e=null;RULES.forEach(r=>{if(r.from<=k)e=r});return e||RULES[0]}
function current(){return ruleAt('9999-12-31')}
function family(pn){const s=String(pn||'');return FAM.find(f=>f.re.test(s))||null}
const isJet=pn=>{const f=family(pn);return !!f&&f.k==='jet'};
/* the customer channel from a category key, a customer name or a category label */
function channelOf(c){if(!c)return 'std';if(c==='own'||c==='std')return c;const s=String(c);if(OWN.test(s))return 'own';if(s==='station')return 'own';
  try{if(window.custCat&&window.custCat(s)==='station')return 'own'}catch(e){}return 'std'}

/* litres from a quantity in its own unit (litre, m³, tonne); null when the unit is not a volume or mass of fuel */
function litresOf(q,u,pn,p){q=toNum(q);if(q==null)return null;const k=String(u||'').trim().toLowerCase();
  if(!k||/^(لتر|ل|litre|liter|l|lt|ltr)s?$/.test(k))return q;
  if(/^(م³|م3|متر مكعب|m3|m³|cbm|kl|كيلولتر)$/.test(k))return q*1000;
  if(/طن|ton|^mt$|^t$/.test(k)){const F=window.FuelUnits;if(F&&F.toM3){try{const x=F.toM3(q,'طن',p||'',pn||'');if(x&&x.q!=null)return x.q*1000}catch(e){}}return null}
  return null}
/* the quantity on the family's basis: litres, cylinders or kg */
function basisQty(f,x){const k=String(x.u||'').trim().toLowerCase();const q=toNum(x.q);
  if(f.b==='L'){const L=x.litres!=null?+x.litres:x.m3!=null?+x.m3*1000:(x.q!=null?litresOf(x.q,x.u,x.pn,x.p):null);return L!=null&&isFinite(L)?L:null}
  if(f.b==='cyl'){if(q==null)return null;if(!k||/اسطوان|أسطوان|إسطوان|cyl|عدد|قطعة|unit|pcs/.test(k))return q;if(/كغ|كجم|كيلو|kg/.test(k))return q/f.size;if(/طن|ton/.test(k))return q*1000/f.size;return null}
  if(f.b==='kg'){if(q==null)return null;if(/كغ|كجم|كيلو|kg/.test(k))return q;if(/طن|ton|^t$|^mt$/.test(k))return q*1000;
    const L=x.litres!=null?+x.litres:x.m3!=null?+x.m3*1000:litresOf(x.q,x.u,x.pn,x.p);return L!=null?L*0.54:null}
  return null}

/* one invoice line: {pn, p, date, fx, ch (channel or customer name/category), amount (LYD, after discounts), litres | m3 | q+u}
   → {ok, why, qty, basis, litres, brega, river, noc, rule, channel} */
function split(x){x=x||{};const rule=ruleAt(x.date);const amount=x.amount==null||x.amount===''?null:+x.amount;const f=family(x.pn);const ch=channelOf(x.ch);
  if(!f||f.none)return {ok:false,why:tr('لا توجد قاعدة لهذا المنتج في تقرير المحروقات','No rule for this product in the fuel report'),rule,amount};
  const q=basisQty(f,x);
  if(q==null)return {ok:false,why:f.b==='L'?tr('الكمية ليست باللتر أو المتر المكعب أو الطن','Quantity is not in litres, m³ or tonnes'):f.b==='cyl'?tr('الكمية ليست بعدد الأسطوانات أو الكيلوغرام','Quantity is not in cylinders or kg'):tr('الكمية ليست بالكيلوغرام أو الطن','Quantity is not in kg or tonnes'),rule,amount};
  const river=x.fx?0:q*f.r;let brega;
  if(f.b==='L'&&rule.mode==='pct'){if(amount==null)return {ok:false,why:tr('قيمة الفاتورة غير معروفة','Invoice value unknown'),rule};brega=amount*rule.v/100}
  else{const m=f.b==='L'?rule.v:f.m;brega=q*m;if(ch==='own'&&f.n!=null&&amount!=null&&!x.fx)brega=amount-river-q*f.n}
  brega=r6(brega);const rv=r6(river);const noc=amount==null?null:r6(amount-brega-rv);
  return {ok:true,qty:q,basis:f.b,fam:f.k,litres:f.b==='L'?q:null,amount,brega,river:rv,noc,rule,channel:ch,over:amount!=null&&brega+rv>amount+1e-9}}

/* totals over many lines */
function total(lines){const T={brega:0,river:0,noc:0,amount:0,litres:0,n:0,miss:0,missAmt:0};
  lines.forEach(l=>{const s=split(l);if(s.ok){T.n++;T.brega+=s.brega;T.river+=s.river;if(s.noc!=null){T.noc+=s.noc;T.amount+=s.amount}if(s.litres!=null)T.litres+=s.litres}
    else{T.miss++;T.missAmt+=+l.amount||0}});
  return T}

function label(r){r=r||current();return r.mode==='L'?tr(`${r.v} د.ل لكل لتر`,`${r.v} LYD per litre`):tr(`${r.v}% من قيمة الفاتورة`,`${r.v}% of the invoice value`)}

/* ---------- the invoice calculator ---------- */
const ST={lines:[{pn:'',q:'',u:'لتر',price:'',amt:''}],date:'',ch:'std',fx:false};
const UNITS=[['لتر','لتر','litre'],['م³','متر مكعب','m³'],['طن','طن','tonne'],['اسطوانة','أسطوانة','cylinder'],['كغ','كيلوغرام','kg']];
const q2=v=>v==null||isNaN(v)?'—':(Math.round(v*100)/100).toLocaleString(EN()?'en':'ar-LY',{minimumFractionDigits:2,maximumFractionDigits:2});
const q3=v=>v==null||isNaN(v)?'—':(Math.round(v*1000)/1000).toLocaleString(EN()?'en':'ar-LY',{maximumFractionDigits:3});
const BAS={L:['لتر','litres'],cyl:['أسطوانة','cylinders'],kg:['كغ','kg']};
function prodList(){try{const P=window.__pm&&window.__pm.PM;const list=(P&&P.cfg&&P.cfg.products)||[];return list.map(x=>({pn:x.pn||x.p,p:x.p,u:x.u||''}))}catch(e){return []}}
function priceFor(pn){try{const P=window.__pm;if(!P)return null;const x=(P.PM.cfg.products||[]).find(y=>(y.pn||y.p)===pn);if(!x)return null;const e=P.priceAt(x.p,ST.date||new Date().toISOString().slice(0,10));return e&&e.loc!=null?{v:+e.loc,u:x.u==='م³'||!x.u?'م³':x.u}:null}catch(e){return null}}
function lineOf(l){const q=toNum(l.q),pr=toNum(l.price),am=toNum(l.amt);const amount=am!=null?am:(q!=null&&pr!=null?q*pr:null);
  return {pn:l.pn,date:ST.date||new Date().toISOString().slice(0,10),q,u:l.u,amount,fx:!!ST.fx,ch:ST.ch}}
function calcBody(){const r=ruleAt(ST.date||undefined);const names=prodList().map(x=>x.pn).concat(FAM.filter(f=>!f.none).map(f=>tr(f.ar,f.en)));
  const rows=ST.lines.map((l,i)=>`<tr data-bs-row="${i}">
    <td><input type="text" list="bs-prods" data-bs-k="pn" value="${esc(l.pn)}" placeholder="${esc(tr('بنزين، ديزل، أسطوانة 11…','Gasoline, diesel, cylinder 11…'))}" aria-label="${esc(tr('المنتج','Product'))}"></td>
    <td><input type="number" step="any" min="0" inputmode="decimal" data-bs-k="q" value="${esc(l.q)}" aria-label="${esc(tr('الكمية','Quantity'))}"></td>
    <td><select data-bs-k="u" aria-label="${esc(tr('الوحدة','Unit'))}">${UNITS.map(u=>`<option value="${u[0]}" ${l.u===u[0]?'selected':''}>${esc(tr(u[1],u[2]))}</option>`).join('')}</select></td>
    <td><input type="number" step="any" min="0" inputmode="decimal" data-bs-k="price" value="${esc(l.price)}" aria-label="${esc(tr('سعر الوحدة د.ل','Unit price LYD'))}"></td>
    <td><input type="number" step="any" min="0" inputmode="decimal" data-bs-k="amt" value="${esc(l.amt)}" placeholder="${esc(tr('تلقائي','auto'))}" aria-label="${esc(tr('قيمة السطر د.ل','Line value LYD'))}"></td>
    <td><button type="button" class="iconbtn" data-brega="del" data-i="${i}" aria-label="${esc(tr('حذف السطر','Remove line'))}" ${ST.lines.length<2?'disabled':''}>×</button></td></tr>`).join('');
  return `<div class="bs-calc">
   <p class="sm-note" style="margin:0 0 10px;line-height:1.8">${esc(tr(`حسب تقرير المحروقات: للبريقة ${label(r)} من الوقود السائل (و2.3879 د.ل للأسطوانة و0.1892 د.ل لكغ الغاز السائب)، وللنهر الصناعي 0.02 للتر بنزين وكيروسين منزلي و0.025 للتر ديزل و0.25 للأسطوانة، والباقي للمؤسسة الوطنية للنفط. في المحطات الخاصة والمبيعات المباشرة ومراكز الغاز وموزعيه تأخذ المؤسسة حصتها كما في البيع لشركات التوزيع، والباقي للبريقة.`,
     `Per the fuel report: Brega gets ${label(r)} of liquid fuel (2.3879 LYD per cylinder, 0.1892 LYD per kg of bulk LPG), the Great Man-Made River 0.02 per litre of gasoline and domestic kerosene, 0.025 per litre of diesel and 0.25 per cylinder, and the National Oil Corporation the rest. On private stations, direct sales and gas centres the Corporation keeps its distribution-company share and Brega the rest.`))}</p>
   <div style="display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:0 0 8px">
    <label class="bs-date">${esc(tr('تاريخ الفاتورة','Invoice date'))} <input type="date" id="bs-date" value="${esc(ST.date)}"></label>
    <label class="bs-date">${esc(tr('نوع الزبون','Customer type'))} <select id="bs-ch">${CHANNELS.map(c=>`<option value="${c[0]}" ${ST.ch===c[0]?'selected':''}>${esc(tr(c[1],c[2]))}</option>`).join('')}</select></label>
    <label class="bs-date"><input type="checkbox" id="bs-fx" ${ST.fx?'checked':''} style="width:auto;height:auto"> ${esc(tr('بيع بالعملة الأجنبية (اكتب القيمة محوّلة إلى الدينار)','Foreign-currency sale (enter the value converted to LYD)'))}</label></div>
   <datalist id="bs-prods">${[...new Set(names)].map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
   <div class="tablewrap" style="max-height:none;min-height:0"><table class="sm-tbl bs-tbl"><thead><tr><th>${esc(tr('المنتج','Product'))}</th><th>${esc(tr('الكمية','Quantity'))}</th><th>${esc(tr('الوحدة','Unit'))}</th><th>${esc(tr('سعر الوحدة د.ل','Unit price LYD'))}</th><th>${esc(tr('أو قيمة السطر د.ل','or line value LYD'))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
   <button type="button" class="btn sm" data-brega="add" style="margin-top:8px">+ ${esc(tr('سطر','Line'))}</button>
   <div id="bs-out" aria-live="polite" style="margin-top:12px"></div></div>`}
function outHtml(){const ls=ST.lines.map(lineOf);const res=ls.map(l=>({l,s:split(l)}));const T=total(ls);
  const body=res.map(({l,s})=>`<tr><td>${esc(l.pn||'—')}</td><td class="n">${s.ok?q3(s.qty)+' '+esc(tr(BAS[s.basis][0],BAS[s.basis][1])):'—'}</td><td class="n">${q2(l.amount)}</td>
    <td class="n"><b>${s.ok?q2(s.brega):'—'}</b></td><td class="n">${s.ok?q2(s.river):'—'}</td><td class="n">${s.ok&&s.noc!=null?q2(s.noc):'—'}</td><td>${s.ok?(s.over?`<small class="muted">${esc(tr('السعر أقل من حصة البريقة والنهر، فحصة المؤسسة بالسالب كما في التقرير','Price is below the Brega and River shares, so the Corporation share is negative, as in the report'))}</small>`:''):`<small class="muted">${esc(s.why||'')}</small>`}</td></tr>`).join('');
  return `<div class="pm-out bs-kpis"><div class="good"><b>${q2(T.brega)}</b><span>${esc(tr('حصة شركة البريقة د.ل','Brega share LYD'))}</span></div>
    <div><b>${q2(T.river)}</b><span>${esc(tr('حصة النهر الصناعي د.ل','Great Man-Made River share LYD'))}</span></div>
    <div><b>${q2(T.noc)}</b><span>${esc(tr('حصة المؤسسة الوطنية للنفط د.ل','National Oil Corporation share LYD'))}</span></div>
    <div><b>${q2(T.amount)}</b><span>${esc(tr('قيمة الفاتورة المحسوبة د.ل','Invoice value counted LYD'))}</span></div></div>
   <div class="tablewrap" style="max-height:none;min-height:0;margin-top:10px"><table class="sm-tbl pm-tbl"><thead><tr><th>${esc(tr('المنتج','Product'))}</th><th class="n">${esc(tr('الكمية','Quantity'))}</th><th class="n">${esc(tr('القيمة د.ل','Value LYD'))}</th><th class="n">${esc(tr('البريقة د.ل','Brega LYD'))}</th><th class="n">${esc(tr('النهر د.ل','River LYD'))}</th><th class="n">${esc(tr('المؤسسة د.ل','Corporation LYD'))}</th><th></th></tr></thead><tbody>${body}</tbody></table></div>
   ${T.miss?`<p class="sm-note" style="margin:8px 0 0">${esc(tr(`${T.miss} سطر خارج الحساب بقيمة ${q2(T.missAmt)} د.ل (انظر السبب بجانبه).`,`${T.miss} lines left out, value ${q2(T.missAmt)} LYD (see the reason beside each).`))}</p>`:''}`}
function refreshOut(){const el=document.getElementById('bs-out');if(el)el.innerHTML=outHtml()}
function canEdit(){try{return !!(window.__pm&&window.__pm.PM.canEdit)}catch(e){return false}}
function openCalc(){if(typeof modal!=='function')return;ST.date=ST.date||new Date().toISOString().slice(0,10);
  modal(tr('حصص البريقة والنهر والمؤسسة في الفاتورة','Brega, River and Corporation shares of an invoice'),calcBody(),
    `${canEdit()?`<button type="button" class="btn ghost" data-brega="rule">${esc(tr('تعديل القاعدة','Edit the rule'))}</button>`:''}<button type="button" class="btn" data-brega="copy">${esc(tr('نسخ النتيجة','Copy result'))}</button><button type="button" class="btn primary" data-act="close-dlg">${esc(tr('إغلاق','Close'))}</button>`);
  refreshOut()}
function ruleDlg(){const r=current();const H=rules().slice().reverse();
  modal(tr('قاعدة حصة البريقة','Brega share rule'),`<div class="pm-set" style="flex-wrap:wrap">
    <label>${esc(tr('طريقة الحساب','Method'))}<select id="bs-mode"><option value="L" ${r.mode==='L'?'selected':''}>${esc(tr('مبلغ ثابت د.ل لكل لتر','Fixed LYD per litre'))}</option><option value="pct" ${r.mode==='pct'?'selected':''}>${esc(tr('نسبة % من قيمة الفاتورة','Percent of invoice value'))}</option></select></label>
    <label>${esc(tr('القيمة','Value'))}<input type="number" id="bs-v" step="any" min="0" value="${esc(String(r.v))}"></label>
    <label>${esc(tr('ساري من','Effective from'))}<input type="date" id="bs-from" value="${esc(new Date().toISOString().slice(0,10))}"></label>
    <label style="flex:1 1 100%">${esc(tr('السبب أو المرجع','Reason or reference'))}<input type="text" id="bs-why" maxlength="300" style="width:100%"></label></div>
   <p class="sm-note">${esc(tr('القاعدة الجديدة تسري من تاريخها فقط، والفواتير السابقة تُحسب بالقاعدة التي كانت سارية في شهرها.','A new rule applies from its date only; earlier invoices keep the rule in effect in their month.'))}</p>
   <h4 style="margin:12px 0 6px">${esc(tr('السجل','History'))}</h4><ul class="pm-def">${H.map(h=>`<li><b>${esc(h.from)}</b> · ${esc(label(h))}${h.by?` · ${esc(h.by)}`:''}${h.why?`<br><small class="muted">${esc(h.why)}</small>`:''}</li>`).join('')}</ul>
   <p id="bs-msg" style="font-size:12.5px;margin:6px 0 0"></p>`,
   `<button type="button" class="btn ghost" data-act="close-dlg">${esc(tr('إلغاء','Cancel'))}</button><button type="button" class="btn primary" data-brega="save-rule">${esc(tr('حفظ القاعدة','Save the rule'))}</button>`)}
async function saveRule(btn){const msg=document.getElementById('bs-msg');const mode=(document.getElementById('bs-mode')||{}).value;const v=toNum((document.getElementById('bs-v')||{}).value);
  const from=(document.getElementById('bs-from')||{}).value;const why=((document.getElementById('bs-why')||{}).value||'').trim().slice(0,300);
  const bad=t=>{msg.style.color='var(--crit)';msg.textContent=t};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(from||''))return bad(tr('حدّد تاريخ السريان.','Set the effective date.'));
  if(v==null||v<0||v>=100)return bad(tr('القيمة يجب أن تكون رقمًا من 0 إلى أقل من 100.','The value must be a number from 0 to under 100.'));
  if(!why)return bad(tr('اكتب السبب أو المرجع (قرار أو مراسلة).','Write the reason or reference (decision or letter).'));
  const P=window.__pm;if(!P||!P.saveBrega)return bad(tr('صفحة هامش الربح غير محمّلة.','The margin page is not loaded.'));
  btn.disabled=true;msg.style.color='';msg.textContent=tr('جارٍ الحفظ…','Saving…');
  try{await P.saveBrega({from,mode,v:+v,why});if(typeof dlg!=='undefined'&&dlg.open)dlg.close();if(typeof render==='function')render();if(typeof toast==='function')toast(tr('حُفظت قاعدة حصة البريقة','Brega share rule saved'))}
  catch(err){btn.disabled=false;bad(err&&err.code==='permission-denied'?tr('لا تملك صلاحية الحفظ','You are not allowed to save'):tr('تعذّر الحفظ: ','Could not save: ')+((err&&err.message)||''))}}

(function(){const st=document.createElement('style');st.textContent=`
.bs-tbl input,.bs-tbl select,.bs-date input{height:32px;border:1px solid var(--line);border-radius:7px;background:var(--surface);color:var(--ink);font:inherit;padding-inline:6px;min-width:0;width:100%}
.bs-tbl input[type=number]{width:110px;text-align:end;font-variant-numeric:tabular-nums}.bs-tbl td{vertical-align:middle}
.bs-date{display:inline-flex;gap:8px;align-items:center;font-size:12.5px;color:var(--muted);margin:0 0 8px}.bs-date input{width:auto}
.bs-split{display:flex;height:12px;border-radius:6px;overflow:hidden;background:var(--line);margin-top:8px}.bs-split i{display:block;height:100%}
.bs-split .b{background:var(--sm-c1,#0f766e)}.bs-split .n{background:var(--sm-c3,#a16207)}`;document.head.appendChild(st)})();

document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('[data-brega]');if(!a)return;const act=a.dataset.brega;
  if(act==='calc'){openCalc();return}
  if(act==='add'){ST.lines.push({pn:'',q:'',u:'لتر',price:'',amt:''});openCalc();return}
  if(act==='del'){const i=+a.dataset.i;if(ST.lines.length>1)ST.lines.splice(i,1);openCalc();return}
  if(act==='rule'){ruleDlg();return}
  if(act==='save-rule'){saveRule(a);return}
  if(act==='copy'){const ls=ST.lines.map(lineOf),T=total(ls);const t=tr(`حصة شركة البريقة: ${q2(T.brega)} د.ل\nحصة النهر الصناعي: ${q2(T.river)} د.ل\nحصة المؤسسة الوطنية للنفط: ${q2(T.noc)} د.ل\nقيمة الفاتورة: ${q2(T.amount)} د.ل`,
    `Brega share: ${q2(T.brega)} LYD\nGreat Man-Made River share: ${q2(T.river)} LYD\nNational Oil Corporation share: ${q2(T.noc)} LYD\nInvoice value: ${q2(T.amount)} LYD`);
    try{navigator.clipboard.writeText(t).then(()=>{if(typeof toast==='function')toast(tr('نُسخت النتيجة','Copied'))})}catch(e2){}return}});
const onEdit=e=>{const el=e.target;if(!el.closest)return;if(el.id==='bs-date'){ST.date=el.value;refreshOut();return}if(el.id==='bs-ch'){ST.ch=el.value;refreshOut();return}if(el.id==='bs-fx'){ST.fx=el.checked;refreshOut();return}
  const k=el.dataset&&el.dataset.bsK;if(!k)return;const tr0=el.closest('[data-bs-row]');if(!tr0)return;const l=ST.lines[+tr0.dataset.bsRow];if(!l)return;l[k]=el.value;
  if(k==='pn'&&e.type==='change'&&!l.price){const p=priceFor(l.pn);if(p){const row=tr0.querySelector('[data-bs-k="price"]'),us=tr0.querySelector('[data-bs-k="u"]');if(p.u==='م³'){l.u='م³';if(us)us.value='م³'}l.price=String(p.v);if(row)row.value=l.price}}
  refreshOut()};
document.addEventListener('input',onEdit);document.addEventListener('change',onEdit);

window.BregaShare={DEFAULT,FAM,setRules,rules,ruleAt,current,family,isJet,channelOf,litresOf,split,total,label,openCalc,_st:ST};
})();
