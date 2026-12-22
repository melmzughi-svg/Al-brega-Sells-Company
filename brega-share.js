/* ===== حصة شركة البريقة وحصة المؤسسة الوطنية للنفط في كل فاتورة =====
   Rule approved by the owner (2026-12-22): for every petroleum product sold at the local price in Libyan dinars
   (gasoline, diesel, LPG, kerosene, heavy fuel and the rest) Brega keeps a fixed distribution margin and the remainder
   of the invoice goes to the National Oil Corporation (المؤسسة). Jet fuel is priced in US dollars and is left out until
   its rule is given; so is every line sold in a foreign currency.
   The rule is effective-dated and stored with the margin prices (margin/prices, field «brega»):
     brega: [{from:'YYYY-MM-DD', mode:'L'|'pct', v:number, by, at, why}]
       mode L   : v Libyan dinars per litre sold         (default 0.0689 د.ل/لتر: of a 0.150 litre of gasoline, 0.0689 to Brega, 0.0811 to the Corporation)
       mode pct : v percent of the invoice value
   Formulas:
     Brega share  = litres × v            (L)     or   invoice value × v ÷ 100   (pct)
     NOC share    = invoice value − Brega share
   Litres come from the quantity as invoiced: litres as is, m³ × 1000, tonnes through the density at 15 °C (units.js).
   Loaded before margin.js; margin.js, margin-econ.js and the invoice calculator all call split(). */
"use strict";
(function(){
const EN=()=>{if(window.I18N&&I18N.lang)return I18N.lang==='en';try{return localStorage.getItem('cm_lang')==='en'}catch(e){return false}};
const tr=(ar,en)=>EN()&&en?en:ar;
const DEFAULT={from:'2000-01-01',mode:'L',v:0.0689,by:'',at:'',why:'القاعدة المعتمدة من صاحب المنظومة: هامش البريقة 0.0689 د.ل للتر من كل منتج بالسعر المحلي، والباقي للمؤسسة'};
let RULES=[DEFAULT];
const JET=/طائر|طيران|جيت|jet|avtur|avgas|a-?1\b/i;
const r6=v=>Math.round(v*1e6)/1e6;
const toNum=v=>{if(v==null)return null;const s=String(v).trim().replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,\s٬]/g,'').replace('٫','.');if(s==='')return null;const n=Number(s);return isFinite(n)?n:null};

function valid(r){return r&&/^\d{4}-\d{2}-\d{2}$/.test(String(r.from||''))&&(r.mode==='L'||r.mode==='pct')&&typeof r.v==='number'&&isFinite(r.v)&&r.v>=0&&(r.mode==='L'?r.v<100:r.v<100)}
function setRules(list){const L=(Array.isArray(list)?list:[]).filter(valid).map(r=>({from:r.from,mode:r.mode,v:+r.v,by:String(r.by||''),at:String(r.at||''),why:String(r.why||'')}));
  L.sort((a,b)=>a.from.localeCompare(b.from));
  /* before the first saved rule the approved default applies, so a later rule never rewrites earlier months */
  RULES=L.length&&L[0].from<=DEFAULT.from?L:[DEFAULT].concat(L);return RULES}
function rules(){return RULES.slice()}
function ruleAt(d){const k=String(d||'9999-12-31').slice(0,10);let e=null;RULES.forEach(r=>{if(r.from<=k)e=r});return e||RULES[0]}
function current(){return ruleAt('9999-12-31')}
const isJet=pn=>JET.test(String(pn||''));

/* litres from a quantity in its own unit (litre, m³, tonne); null when the unit is not a volume or mass of fuel */
function litresOf(q,u,pn,p){q=toNum(q);if(q==null)return null;const k=String(u||'').trim().toLowerCase();
  if(!k||/^(لتر|ل|litre|liter|l|lt|ltr)s?$/.test(k))return q;
  if(/^(م³|م3|متر مكعب|m3|m³|cbm|kl|كيلولتر)$/.test(k))return q*1000;
  if(/طن|ton|^mt$|^t$/.test(k)){const F=window.FuelUnits;if(F&&F.toM3){try{const x=F.toM3(q,'طن',p||'',pn||'');if(x&&x.q!=null)return x.q*1000}catch(e){}}return null}
  return null}

/* one invoice line: {pn, p, date, fx, amount (LYD, after discounts), litres | m3 | q+u}
   → {ok, pending:'fx'|'jet'|null, why, litres, brega, noc, rule} */
function split(x){x=x||{};const rule=ruleAt(x.date);const amount=x.amount==null||x.amount===''?null:+x.amount;
  if(x.fx)return {ok:false,pending:'fx',why:tr('بيع بعملة أجنبية: قاعدته لم تُحدَّد بعد','Foreign-currency sale: its rule is not set yet'),rule,amount};
  if(isJet(x.pn))return {ok:false,pending:'jet',why:tr('وقود الطائرات بالدولار: بانتظار قاعدته','Jet fuel is priced in dollars: rule pending'),rule,amount};
  let L=x.litres!=null?+x.litres:x.m3!=null?+x.m3*1000:(x.q!=null?litresOf(x.q,x.u,x.pn,x.p):null);if(L!=null&&!isFinite(L))L=null;
  let brega;
  if(rule.mode==='L'){if(L==null)return {ok:false,pending:null,why:tr('الكمية ليست باللتر أو المتر المكعب أو الطن','Quantity is not in litres, m³ or tonnes'),rule,amount};brega=L*rule.v}
  else{if(amount==null)return {ok:false,pending:null,why:tr('قيمة الفاتورة غير معروفة','Invoice value unknown'),rule,litres:L};brega=amount*rule.v/100}
  brega=r6(brega);const noc=amount==null?null:r6(amount-brega);
  return {ok:true,pending:null,litres:L,amount,brega,noc,rule,over:amount!=null&&brega>amount+1e-9}}

/* totals over many lines */
function total(lines){const T={brega:0,noc:0,amount:0,litres:0,n:0,pendJet:0,pendFx:0,pendAmt:0,miss:0};
  lines.forEach(l=>{const s=split(l);if(s.ok){T.n++;T.brega+=s.brega;if(s.noc!=null){T.noc+=s.noc;T.amount+=s.amount}if(s.litres!=null)T.litres+=s.litres}
    else if(s.pending==='jet'){T.pendJet++;T.pendAmt+=+l.amount||0}else if(s.pending==='fx'){T.pendFx++;T.pendAmt+=+l.amount||0}else T.miss++});
  return T}

function label(r){r=r||current();return r.mode==='L'?tr(`${r.v} د.ل لكل لتر`,`${r.v} LYD per litre`):tr(`${r.v}% من قيمة الفاتورة`,`${r.v}% of the invoice value`)}

/* ---------- the invoice calculator ---------- */
const ST={lines:[{pn:'',q:'',u:'لتر',price:'',amt:''}],date:''};
const UNITS=[['لتر','لتر','litre'],['م³','متر مكعب','m³'],['طن','طن','tonne']];
const p4=v=>v==null||isNaN(v)?'—':(Math.round(v*1e4)/1e4).toLocaleString(EN()?'en':'ar-LY',{maximumFractionDigits:4});
const q2=v=>v==null||isNaN(v)?'—':(Math.round(v*100)/100).toLocaleString(EN()?'en':'ar-LY',{minimumFractionDigits:2,maximumFractionDigits:2});
const q3=v=>v==null||isNaN(v)?'—':(Math.round(v*1000)/1000).toLocaleString(EN()?'en':'ar-LY',{maximumFractionDigits:3});
const LYD=()=>tr('د.ل','LYD');
function prodList(){try{const P=window.__pm&&window.__pm.PM;const list=(P&&P.cfg&&P.cfg.products)||[];return list.map(x=>({pn:x.pn||x.p,p:x.p,u:x.u||''}))}catch(e){return []}}
function priceFor(pn){try{const P=window.__pm;if(!P)return null;const x=(P.PM.cfg.products||[]).find(y=>(y.pn||y.p)===pn);if(!x)return null;const e=P.priceAt(x.p,ST.date||new Date().toISOString().slice(0,10));return e&&e.loc!=null?{v:+e.loc,u:x.u==='م³'||!x.u?'م³':x.u}:null}catch(e){return null}}
function lineOf(l){const q=toNum(l.q),pr=toNum(l.price),am=toNum(l.amt);const amount=am!=null?am:(q!=null&&pr!=null?q*pr:null);
  return {pn:l.pn,date:ST.date||new Date().toISOString().slice(0,10),q,u:l.u,amount,fx:false}}
function calcBody(){const r=ruleAt(ST.date||undefined);const names=prodList().map(x=>x.pn);
  const rows=ST.lines.map((l,i)=>`<tr data-bs-row="${i}">
    <td><input type="text" list="bs-prods" data-bs-k="pn" value="${esc(l.pn)}" placeholder="${esc(tr('بنزين، ديزل، غاز مسال…','Gasoline, diesel, LPG…'))}" aria-label="${esc(tr('المنتج','Product'))}"></td>
    <td><input type="number" step="any" min="0" inputmode="decimal" data-bs-k="q" value="${esc(l.q)}" aria-label="${esc(tr('الكمية','Quantity'))}"></td>
    <td><select data-bs-k="u" aria-label="${esc(tr('الوحدة','Unit'))}">${UNITS.map(u=>`<option value="${u[0]}" ${l.u===u[0]?'selected':''}>${esc(tr(u[1],u[2]))}</option>`).join('')}</select></td>
    <td><input type="number" step="any" min="0" inputmode="decimal" data-bs-k="price" value="${esc(l.price)}" aria-label="${esc(tr('سعر الوحدة د.ل','Unit price LYD'))}"></td>
    <td><input type="number" step="any" min="0" inputmode="decimal" data-bs-k="amt" value="${esc(l.amt)}" placeholder="${esc(tr('تلقائي','auto'))}" aria-label="${esc(tr('قيمة السطر د.ل','Line value LYD'))}"></td>
    <td><button type="button" class="iconbtn" data-brega="del" data-i="${i}" aria-label="${esc(tr('حذف السطر','Remove line'))}" ${ST.lines.length<2?'disabled':''}>×</button></td></tr>`).join('');
  return `<div class="bs-calc">
   <p class="sm-note" style="margin:0 0 10px;line-height:1.8">${esc(tr('القاعدة المعتمدة: ','Approved rule: '))}<b>${esc(tr('هامش البريقة','Brega margin'))} ${esc(label(r))}</b>${esc(tr(' لكل المنتجات النفطية بالسعر المحلي، والباقي من قيمة الفاتورة للمؤسسة الوطنية للنفط. وقود الطائرات (بالدولار) ومبيعات العملة الأجنبية خارج الحساب حتى تُعتمد قاعدتها.',' for every petroleum product at the local price; the rest of the invoice goes to the National Oil Corporation. Jet fuel (in dollars) and foreign-currency sales are left out until their rule is set.'))}</p>
   <label class="bs-date">${esc(tr('تاريخ الفاتورة','Invoice date'))} <input type="date" id="bs-date" value="${esc(ST.date)}"></label>
   <datalist id="bs-prods">${names.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
   <div class="tablewrap" style="max-height:none;min-height:0"><table class="sm-tbl bs-tbl"><thead><tr><th>${esc(tr('المنتج','Product'))}</th><th>${esc(tr('الكمية','Quantity'))}</th><th>${esc(tr('الوحدة','Unit'))}</th><th>${esc(tr('سعر الوحدة د.ل','Unit price LYD'))}</th><th>${esc(tr('أو قيمة السطر د.ل','or line value LYD'))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
   <button type="button" class="btn sm" data-brega="add" style="margin-top:8px">+ ${esc(tr('سطر','Line'))}</button>
   <div id="bs-out" aria-live="polite" style="margin-top:12px"></div></div>`}
function outHtml(){const ls=ST.lines.map(lineOf);const res=ls.map(l=>({l,s:split(l)}));const T=total(ls);
  const body=res.map(({l,s})=>`<tr><td>${esc(l.pn||'—')}</td><td class="n">${s.litres!=null?q3(s.litres):'—'}</td><td class="n">${q2(l.amount)}</td>
    <td class="n"><b>${s.ok?q2(s.brega):'—'}</b></td><td class="n">${s.ok&&s.noc!=null?q2(s.noc):'—'}</td><td>${s.ok?(s.over?`<span class="pm-neg">${esc(tr('حصة البريقة أكبر من قيمة السطر: راجع السعر','Brega share exceeds the line value: check the price'))}</span>`:''):`<small class="muted">${esc(s.why||'')}</small>`}</td></tr>`).join('');
  return `<div class="pm-out bs-kpis"><div class="good"><b>${q2(T.brega)}</b><span>${esc(tr('حصة شركة البريقة د.ل','Brega share LYD'))}</span></div>
    <div><b>${q2(T.noc)}</b><span>${esc(tr('حصة المؤسسة الوطنية للنفط د.ل','National Oil Corporation share LYD'))}</span></div>
    <div><b>${q2(T.amount)}</b><span>${esc(tr('قيمة الفاتورة المحسوبة د.ل','Invoice value counted LYD'))}</span></div>
    <div><b>${q3(T.litres)}</b><span>${esc(tr('لتر','litres'))}</span></div></div>
   <div class="tablewrap" style="max-height:none;min-height:0;margin-top:10px"><table class="sm-tbl pm-tbl"><thead><tr><th>${esc(tr('المنتج','Product'))}</th><th class="n">${esc(tr('لتر','Litres'))}</th><th class="n">${esc(tr('القيمة د.ل','Value LYD'))}</th><th class="n">${esc(tr('البريقة د.ل','Brega LYD'))}</th><th class="n">${esc(tr('المؤسسة د.ل','Corporation LYD'))}</th><th></th></tr></thead><tbody>${body}</tbody></table></div>
   ${T.pendJet||T.pendFx?`<p class="sm-note" style="margin:8px 0 0">${esc(tr(`${T.pendJet+T.pendFx} سطر خارج الحساب (وقود طائرات أو عملة أجنبية) بقيمة ${q2(T.pendAmt)}.`,`${T.pendJet+T.pendFx} lines left out (jet fuel or foreign currency), value ${q2(T.pendAmt)}.`))}</p>`:''}`}
function refreshOut(){const el=document.getElementById('bs-out');if(el)el.innerHTML=outHtml()}
function canEdit(){try{return !!(window.__pm&&window.__pm.PM.canEdit)}catch(e){return false}}
function openCalc(){if(typeof modal!=='function')return;ST.date=ST.date||new Date().toISOString().slice(0,10);
  modal(tr('حصة البريقة والمؤسسة في الفاتورة','Brega and Corporation shares of an invoice'),calcBody(),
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
  if(act==='copy'){const ls=ST.lines.map(lineOf),T=total(ls);const t=tr(`حصة شركة البريقة: ${q2(T.brega)} د.ل\nحصة المؤسسة الوطنية للنفط: ${q2(T.noc)} د.ل\nقيمة الفاتورة: ${q2(T.amount)} د.ل (${q3(T.litres)} لتر)\nالقاعدة: ${label(ruleAt(ST.date))}`,
    `Brega share: ${q2(T.brega)} LYD\nNational Oil Corporation share: ${q2(T.noc)} LYD\nInvoice value: ${q2(T.amount)} LYD (${q3(T.litres)} litres)\nRule: ${label(ruleAt(ST.date))}`);
    try{navigator.clipboard.writeText(t).then(()=>{if(typeof toast==='function')toast(tr('نُسخت النتيجة','Copied'))})}catch(e2){}return}});
const onEdit=e=>{const el=e.target;if(!el.closest)return;if(el.id==='bs-date'){ST.date=el.value;refreshOut();return}
  const k=el.dataset&&el.dataset.bsK;if(!k)return;const tr0=el.closest('[data-bs-row]');if(!tr0)return;const l=ST.lines[+tr0.dataset.bsRow];if(!l)return;l[k]=el.value;
  if(k==='pn'&&e.type==='change'&&!l.price){const p=priceFor(l.pn);if(p){const row=tr0.querySelector('[data-bs-k="price"]'),us=tr0.querySelector('[data-bs-k="u"]');if(p.u==='م³'){l.u='م³';if(us)us.value='م³'}l.price=String(p.v);if(row)row.value=l.price}}
  refreshOut()};
document.addEventListener('input',onEdit);document.addEventListener('change',onEdit);

window.BregaShare={DEFAULT,setRules,rules,ruleAt,current,isJet,litresOf,split,total,label,openCalc,_st:ST};
})();
