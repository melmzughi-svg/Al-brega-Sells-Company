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
   Checked against the General Accounts price structure sent by the finance directorate (letter of 2026-12-20, markets 0 to 7):
   the base margin is its «هامش التخزين» (storage margin) and the extra Brega keeps on own-retail sales is its «هامش التوزيع»
   (distribution margin: gasoline/diesel 0.0511 to contracted stations at 0.140 and 0.0611 on direct sales at 0.150; domestic
   kerosene 0.0385 / 0.0484 with a Corporation share of −0.0473; cylinders 0.8551 / 1.1051). Market 0 (the company's own use)
   carries no margin and no River share: the price is the Corporation's share only.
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
 {k:'jet',ar:'وقود الطائرات (كيروسين جيت)',en:'Jet fuel (jet kerosene)',re:/طائر|طيران|جيت|jet|avtur|a-?1\b/i,b:'L',m:0.0689,r:0,n:null},
 {k:'cyl11',ar:'أسطوانة غاز 11',en:'LPG cylinder 11',re:/(اسطوان|أسطوان|إسطوان|cylinder).*11|11.*(اسطوان|أسطوان|cylinder)/i,b:'cyl',size:11,m:2.3879,r:0.25,n:-2.243},
 {k:'cyl15',ar:'أسطوانة غاز 15',en:'LPG cylinder 15',re:/(اسطوان|أسطوان|إسطوان|cylinder).*15|15.*(اسطوان|أسطوان|cylinder)/i,b:'cyl',size:15,m:2.3879,r:0.25,n:-1.743},
 {k:'lube',re:/زيوت|زيت محركات|lubric|مياه|مياة|نضائد|معدات|battery|equipment/i,none:true},
 {k:'gas',ar:'بنزين',en:'Gasoline',re:/بنزين|gasoline|petrol/i,b:'L',m:0.0689,r:0.02,n:0},
 {k:'diesel',ar:'ديزل',en:'Diesel',re:/ديزل|سولار|diesel|gas ?oil|سفن|marine|mgo/i,b:'L',m:0.0689,r:0.025,n:-0.005},
 {k:'hfo',ar:'الزيت الثقيل',en:'Heavy fuel oil',re:/ثقيل|مازوت|زيت وقود|fuel oil|hfo/i,b:'L',m:0.0689,r:0,n:null},
 {k:'kero',ar:'كيروسين منزلي',en:'Domestic kerosene',re:/كيروسين|كاز|kerosene/i,b:'L',m:0.0689,r:0.02,n:-0.0473},
 {k:'lpg',ar:'غاز مسال سائب',en:'Bulk LPG',re:/غاز|مسال|lpg/i,b:'kg',m:0.1892,r:0,n:null}];
const OWN=/محطات خاصة|محطة خاصة|محطات الخاصة|private station|مبيعات مباشر|بيع مباشر|direct sale|مراكز الغاز|مركز غاز|موزعي الغاز|موزع غاز|gas cent|gas distributor/i;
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
function channelOf(c){if(!c)return 'std';if(c==='own'||c==='std'||c==='self'||c==='intl')return c;const s=String(c);if(OWN.test(s))return 'own';if(s==='station')return 'own';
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
function split(x){x=x||{};const rule=ruleAt(x.date);const amount=x.amount==null||x.amount===''?null:+x.amount;let f=family(x.pn);const ch=channelOf(x.ch);
  if(!f||f.none)return {ok:false,why:tr('لا توجد قاعدة لهذا المنتج في تقرير المحروقات','No rule for this product in the fuel report'),rule,amount};
  f=famAt(f,x.date);const q=basisQty(f,x);
  if(q==null)return {ok:false,why:f.b==='L'?tr('الكمية ليست باللتر أو المتر المكعب أو الطن','Quantity is not in litres, m³ or tonnes'):f.b==='cyl'?tr('الكمية ليست بعدد الأسطوانات أو الكيلوغرام','Quantity is not in cylinders or kg'):tr('الكمية ليست بالكيلوغرام أو الطن','Quantity is not in kg or tonnes'),rule,amount};
  /* market 0, the company's own use: no margin and no River share, the whole value is the Corporation's */
  if(ch==='self')return {ok:true,qty:q,basis:f.b,fam:f.k,litres:f.b==='L'?q:null,amount,brega:0,river:0,noc:amount,rule,channel:ch,over:false};
  /* 'intl' (markets 5 and 9, aviation and ships): no River share in either currency */
  const river=x.fx||ch==='intl'?0:q*f.r;let brega;
  /* per-litre margin: whichever was saved later decides, the share rule or a price-structure change */
  const viaRef=f.b==='L'&&f.mL!=null&&f.vf>=rule.from;
  if(f.b==='L'&&rule.mode==='pct'&&!viaRef){if(amount==null)return {ok:false,why:tr('قيمة الفاتورة غير معروفة','Invoice value unknown'),rule};brega=amount*rule.v/100}
  else{const m=f.b==='L'?(viaRef?f.mL:rule.v):f.m;brega=q*m;if(ch==='own'&&f.n!=null&&amount!=null&&!x.fx)brega=amount-river-q*f.n}
  brega=r6(brega);const rv=r6(river);const noc=amount==null?null:r6(amount-brega-rv);
  return {ok:true,qty:q,basis:f.b,fam:f.k,litres:f.b==='L'?q:null,amount,brega,river:rv,noc,rule,channel:ch,over:amount!=null&&brega+rv>amount+1e-9}}

/* totals over many lines */
function total(lines){const T={brega:0,river:0,noc:0,amount:0,litres:0,n:0,miss:0,missAmt:0};
  lines.forEach(l=>{const s=split(l);if(s.ok){T.n++;T.brega+=s.brega;T.river+=s.river;if(s.noc!=null){T.noc+=s.noc;T.amount+=s.amount}if(s.litres!=null)T.litres+=s.litres}
    else{T.miss++;T.missAmt+=+l.amount||0}});
  return T}

function label(r){r=r||current();return r.mode==='L'?tr(`${r.v} د.ل لكل لتر`,`${r.v} LYD per litre`):tr(`${r.v}% من قيمة الفاتورة`,`${r.v}% of the invoice value`)}

/* ---------- the reference price structure (General Accounts, prices section; finance letter of 2026-12-20) ----------
   rows: [product code, family, packaging code, unit, storage margin, distribution margin, River, Corporation, sale price] */
const REF={date:'2026-12-20',src:['مراسلة مدير عام الشؤون المالية بتاريخ 2026/12/20: جداول قسم الأسعار بإدارة الحسابات العامة','Letter of the General Director of Finance, 2026-12-20: tables of the prices section, General Accounts'],
 codes:{'33500':['بنزين ممتاز','Premium gasoline'],'44347':['وقود الديزل','Diesel'],'44348':['وقود الديزل الثقيل','Heavy diesel'],'37422':['كيروسين منزلي','Domestic kerosene'],'16291':['الغاز','LPG'],'55590':['زيت ثقيل','Heavy fuel oil'],'26401':['وقود الطائرات (كيروسين جيت)','Jet fuel (jet kerosene)']},
 markets:[
  {k:'1g',n:1,ch:'own',ar:'سوق 1 · النظام التشاركي: موزعو ومراكز الغاز',en:'Market 1 · partnership: gas distributors and centres',rows:[['16291','cyl11','87','cyl',2.3879,0.8551,0.25,-2.243,1.25],['16291','cyl15','88','cyl',2.3879,0.8551,0.25,-1.743,1.75]]},
  {k:'1s',n:1,ch:'own',ar:'سوق 1 · النظام التشاركي: محطات الوقود المتعاقد معها',en:'Market 1 · partnership: contracted fuel stations',rows:[['33500','gas','01','L',0.0689,0.0511,0.02,0,0.14],['44347','diesel','01','L',0.0689,0.0511,0.025,-0.005,0.14],['37422','kero','01','L',0.0689,0.0385,0.02,-0.0474,0.08]]},
  {k:'2',n:2,ch:'std',ar:'سوق 2 · القطاع العام',en:'Market 2 · public sector',rows:[['16291','cyl11','87','cyl',2.3879,null,0.25,-1.1379,1.5],['16291','cyl15','88','cyl',2.3879,null,0.25,-0.6379,2],['16291','lpg','02','kg',0.1892,null,null,-0.1227,0.0665],['33500','gas','01','L',0.0689,null,0.02,0.0611,0.15],['44347','diesel','01','L',0.0689,null,0.025,0.0561,0.15],['37422','kero','01','L',0.0689,null,0.02,0.0011,0.09]]},
  {k:'3',n:3,ch:'std',ar:'سوق 3 · شركات النفط',en:'Market 3 · oil companies',rows:[['16291','cyl11','87','cyl',2.3879,null,0.25,-1.1379,1.5],['16291','cyl15','88','cyl',2.3879,null,0.25,-0.6379,2],['16291','lpg','02','kg',0.1892,null,null,-0.1227,0.0665],['33500','gas','01','L',0.0689,null,0.02,0.0611,0.15],['44347','diesel','01','L',0.0689,null,0.025,0.0561,0.15],['37422','kero','01','L',0.0689,null,0.02,0.0011,0.09]]},
  {k:'4',n:4,ch:'own',ar:'سوق 4 · البيع المباشر',en:'Market 4 · direct sale',rows:[['16291','cyl11','87','cyl',2.3879,1.1051,0.25,-2.243,1.5],['16291','cyl15','88','cyl',2.3879,1.1051,0.25,-1.743,2],['33500','gas','01','L',0.0689,0.0611,0.02,0,0.15],['44347','diesel','01','L',0.0689,0.0611,0.025,-0.005,0.15],['37422','kero','01','L',0.0689,0.0484,0.02,-0.0473,0.09]]},
  /* markets 5 and 9 follow the weekly bulletin: the sale price is the bulletin's dinar price (a dollar price × the bulletin rate),
     Brega keeps the storage margin and the rest is the Corporation's, with no River share, whatever the invoice currency.
     Last item of each row: where its price comes from, ['b', bulletin row] or ['a', airport price]. */
  {k:'5',n:5,ch:'intl',bul:true,ar:'سوق 5 · وقود الطائرات (كيروسين جيت)',en:'Market 5 · jet fuel',rows:[['26401','jet','01','L',0.0689,null,null,0,0,['سعر النشرة الأسبوعية','Weekly bulletin price'],['b',3]],
    ['26401','jet','01','L',0.0689,null,null,0,0,['السعر التشجيعي: الشركات الوطنية (الركاب)','Incentive price: national airlines (passengers)'],['a',0]],['26401','jet','01','L',0.0689,null,null,0,0,['السعر العادي 25%: جهاز الإسعاف الطائر','Normal price 25%: Air Ambulance'],['a',1]],
    ['26401','jet','01','L',0.0689,null,null,0,0,['السعر العادي 90%: الشركات الوطنية (شحن)','Normal price 90%: national airlines (cargo)'],['a',2]],['26401','jet','01','L',0.0689,null,null,0,0,['السعر العادي 90% بالدولار: الشركات العالمية (محوَّلًا إلى الدينار)','Normal price 90% in dollars: international airlines (converted to LYD)'],['a',3]]]},
  {k:'6d',n:6,ch:'std',ar:'سوق 6 · مستهلكون آخرون: شركات التوزيع',en:'Market 6 · other consumers: distribution companies',rows:[['16291','cyl11','87','cyl',2.3879,null,0.25,-2.243,0.3949],['16291','cyl15','88','cyl',2.3879,null,0.25,-1.743,0.8949],['33500','gas','01','L',0.0689,null,0.02,0,0.0889],['44347','diesel','01','L',0.0689,null,0.025,-0.005,0.0889],['37422','kero','01','L',0.0689,null,0.02,-0.0473,0.0416]]},
  {k:'6o',n:6,ch:'std',ar:'سوق 6 · مستهلكون آخرون: باقي الزبائن',en:'Market 6 · other consumers: other customers',rows:[['16291','cyl11','87','cyl',2.3879,null,0.25,-1.1379,1.5],['16291','cyl15','88','cyl',2.3879,null,0.25,-0.6379,2],['16291','lpg','02','kg',0.1892,null,null,-0.1227,0.0665],['33500','gas','01','L',0.0689,null,0.02,0.0611,0.15],['44347','diesel','01','L',0.0689,null,0.025,0.0561,0.15],['55590','hfo','01','L',0.0689,null,null,-0.0329,0.036],
    ['37422','kero','01','L',0.0689,null,0.02,0.9911,1.08,['كيروسين منزلي محلي','Domestic kerosene, local']],['37422','kero','01','L',0.0689,null,0.02,1.9111,2,['كيروسين منزلي لغرض التصدير','Domestic kerosene, for export']],['37422','kero','01','L',0.0689,null,0.02,0.0011,0.09,['كيروسين منزلي للمخابز','Domestic kerosene, bakeries']]]},
  {k:'7',n:7,ch:'std',ar:'سوق 7 · الشركة العامة للكهرباء',en:'Market 7 · General Electricity Company',rows:[['16291','cyl11','87','cyl',2.3879,null,0.25,-1.1379,1.5],['16291','cyl15','88','cyl',2.3879,null,0.25,-0.6379,2],['16291','lpg','02','kg',0.1892,null,null,-0.1227,0.0665],['33500','gas','01','L',0.0689,null,0.02,0.0611,0.15],['44347','diesel','01','L',0.0689,null,0.025,0.0561,0.15],['44347','diesel','10','m3',68.9,null,25,56.1,150],['55590','hfo','01','L',0.0689,null,null,-0.0329,0.036],['55590','hfo','10','m3',68.9,null,null,-32.9,36],['37422','kero','01','L',0.0689,null,0.02,0.0011,0.09]]},
  {k:'9',n:9,ch:'intl',bul:true,ar:'سوق 9 · تزويد السفن',en:'Market 9 · ship bunkering',rows:[['44347','diesel','01','L',0.0689,null,null,0,0,['وقود الديزل الخفيف','Light diesel'],['b',0]],['44348','diesel','01','L',0.0689,null,null,0,0,['وقود الديزل الثقيل (ويُطبق على سوق 6)','Heavy diesel (also applies to market 6)'],['b',1]],['55590','hfo','01','L',0.0689,null,null,0,0,['وقود الزيت الثقيل','Heavy fuel oil'],['b',2]]]},
  {k:'0',n:0,ch:'self',ar:'سوق 0 · استعمال خاص',en:'Market 0 · own use',rows:[['16291','cyl11','87','cyl',null,null,null,0,0],['16291','cyl15','88','cyl',null,null,null,0,0],['33500','gas','01','L',null,null,null,0.0611,0.0611],['44347','diesel','01','L',null,null,null,0.0561,0.0561],['37422','kero','01','L',null,null,null,0.0011,0.0011]]}],
 /* weekly bulletin of aviation and bunker prices (General Accounts, 2026-12-19): Mediterranean prices in USD per tonne × the
    Central Bank rate ÷ litres per tonne; applies to market 9 (ships), heavy diesel market 6 and jet kerosene market 5 */
 bulletin:{from:'2026-12-21',to:'2026-12-27',
  /* the daily world bulletin behind the weekly average: [date, bulletin number, light diesel, heavy diesel, heavy fuel oil, jet, LYD per USD] */
  daily:[['2026-12-14','242',943.50,605.00,487.00,930.50,6.5375],['2026-12-15','243',934.25,593.25,474.25,921.00,6.5389],['2026-12-16','244',962.50,620.75,487.75,941.75,6.5532],['2026-12-17','245',1002.75,647.25,508.75,980.75,6.5540],['2026-12-18','246',1003.25,657.25,507.25,979.00,6.5679]],basis:['متوسط النشرة اليومية العالمية 14 إلى 18/12/2026','Average of the daily world bulletin, 14 to 18 Dec 2026'],rate:6.5503,
  rows:[['44347',['وقود الديزل الخفيف','Light diesel'],969.25,1206,5.2644],['44348',['وقود الديزل الثقيل','Heavy diesel'],624.70,1360,3.0088],['55590',['وقود الزيت الثقيل','Heavy fuel oil'],493.00,1094,2.9518],['26401',['وقود الطائرات (كيروسين جيت)','Jet fuel (jet kerosene)'],950.60,1271,4.8991]],
  airport:[[['السعر التشجيعي: الشركات الوطنية للطائرات المملوكة والمؤجرة (الركاب)','Incentive price: national airlines, owned and leased aircraft (passengers)'],1.023,'LYD'],[['السعر العادي 25%: جهاز الإسعاف الطائر','Normal price 25%: Air Ambulance'],1.225,'LYD'],[['السعر العادي 90%: الشركات الوطنية للطائرات (شحن)','Normal price 90%: national airlines (cargo)'],4.389,'LYD'],[['السعر العادي 90% بالدولار: الشركات العالمية','Normal price 90% in dollars: international airlines'],0.67,'USD']],
  notes:[['تطبق على مبيعات قطاع السفن (سوق 9)، والديزل الثقيل لسوق 6، وكيروسين Jet لسوق 5 (مراسلة مدير إدارة الحسابات العامة، إشاري 2026/139 بتاريخ 2026/12/19).','Applies to ship sales (market 9), heavy diesel for market 6 and jet kerosene for market 5 (General Accounts letter ref. 2026/139 of 2026-12-19).'],['يضاف 14 دولارًا للطن للزبائن المتعاملين بالعملة الأجنبية.','14 dollars per tonne are added for customers dealing in foreign currency.'],['يطبق 50% من السعر على الشركة الوطنية العامة للنقل البحري فقط (حساب 190950).','50% of the price applies to the General National Maritime Transport Company only (account 190950).'],['الشركات الوطنية لنقل الركاب تُعامل بالسعر المدعوم 150 درهمًا بقرار رقم 642 لسنة 2021.','National passenger carriers are charged the subsidised 150 dirhams, decision 642 of 2021.'],['سعر السوق الخارجي غير ثابت: يُحدد أسبوعيًا من نشرة Platts وسعر صرف مصرف ليبيا المركزي.','The external-market price is not fixed: set weekly from Platts and the Central Bank of Libya rate.']]}};
const UNIT_LBL={L:['لتر','litre'],cyl:['أسطوانة','cylinder'],kg:['كيلو جرام','kg'],m3:['1000 لتر','1000 litres']};
const famName=k=>{const f=FAM.find(x=>x.k===k);return f?tr(f.ar,f.en):k};
const today=()=>new Date().toISOString().slice(0,10);
const num=v=>{if(v==null||v==='')return null;const n=+String(v).replace(',','.');return isFinite(n)?n:null};
/* Saved changes. The price structure and the weekly bulletin each keep their own effective-dated history
   (margin/prices: `ref` and `bul`, entries {from, why, by, at, d: JSON}); REF above is what applies before the first saved entry. */
let SV=[],BV=[];
function parseList(l){return (Array.isArray(l)?l:[]).map(e=>{if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(String(e.from||''))||typeof e.d!=='string')return null;let d=null;try{d=JSON.parse(e.d)}catch(x){}
  return d&&typeof d==='object'?{from:e.from,why:String(e.why||''),by:String(e.by||''),at:String(e.at||''),d}:null}).filter(Boolean).sort((a,b)=>a.from.localeCompare(b.from))}
function setRef(ref,bul){SV=parseList(ref);BV=parseList(bul)}
const pick=(L,d)=>{const k=String(d||'9999-12-31').slice(0,10);let e=null;L.forEach(v=>{if(v.from<=k)e=v});return e};
/* the price structure in force on day d */
/* a bulletin-priced market: the price comes from the bulletin of that day and the Corporation's part is what is left after the storage margin */
function fillBul(m,B){if(!m.bul)return m;const r4=v=>Math.round(v*1e4)/1e4;return Object.assign({},m,{rows:m.rows.map(r=>{const o=r.slice(),src=r[10];let p;
  if(src[0]==='b')p=(B.rows[src[1]]||[])[4];else{const a=B.airport[src[1]]||[];p=a[2]==='USD'?(a[1]||0)*(B.rate||0):a[1]}
  p=r4(p||0);o[8]=p;o[7]=r4(p-(o[4]||0));return o})})}
function structAt(d){const e=pick(SV,d),B=bulAt(d);if(!e)return {base:true,from:REF.date,why:tr(REF.src[0],REF.src[1]),by:'',at:'',markets:REF.markets.map(m=>fillBul(m,B))};
  return {base:false,from:e.from,why:e.why,by:e.by,at:e.at,markets:REF.markets.map(m=>{const R=(e.d.mk||{})[m.k];return fillBul(Object.assign({},m,{rows:m.rows.map((r,i)=>{const x=Array.isArray(R)&&Array.isArray(R[i])?R[i]:null;if(!x)return r;
    const o=r.slice();if(m.bul){const v=num(x[0]);if(v!=null)o[4]=v;return o}for(let c=0;c<5;c++)o[4+c]=num(x[c]);if(o[7]==null)o[7]=0;if(o[8]==null)o[8]=0;return o})}),B)})}}
/* the weekly bulletin in force on day d (the latest one that started on or before d) */
function bulAt(d){const e=pick(BV,d),B=REF.bulletin;if(!e)return Object.assign({base:true,why:'',by:'',at:''},B);const x=e.d;
  return {base:false,from:e.from,to:String(x.to||''),rate:num(x.rate)||0,why:e.why,by:e.by,at:e.at,basis:null,notes:B.notes,daily:(Array.isArray(x.daily)?x.daily:[]).filter(Array.isArray).map(r=>[String(r[0]||''),String(r[1]||''),num(r[2]),num(r[3]),num(r[4]),num(r[5]),num(r[6])]),
    rows:B.rows.map((r,i)=>{const y=(x.rows||[])[i]||[];return [r[0],r[1],num(y[0])||0,num(y[1])||r[3],num(y[2])||0]}),airport:B.airport.map((a,i)=>[a[0],num((x.air||[])[i])||0,a[2]])}}
function market(k,d){const M=structAt(d).markets;return M.find(m=>m.k===k)||M.find(m=>m.k==='6o')}
/* the official sale price of a product in a market on day d: {v, u} or null */
function refPrice(pn,mk,d){const f=family(pn);if(!f||f.none)return null;const m=market(mk,d);const r=m.rows.find(x=>x[1]===f.k&&x[3]!=='m3');if(!r)return null;return {v:r[8],u:r[3]==='L'?'لتر':r[3]==='cyl'?'اسطوانة':'كغ'}}
/* a product family with the storage margin, River share and Corporation share of the structure in force on day d */
function famAt(f,d){const V=structAt(d);if(V.base)return f;const row=ks=>{for(const k of ks){const m=V.markets.find(x=>x.k===k);const r=m&&m.rows.find(x=>x[1]===f.k&&x[3]!=='m3');if(r)return r}return null};
  const a=row(['6o','2','3','7']),o=row(['4','1s','1g']);if(!a&&!o)return f;
  return Object.assign({},f,{m:a&&a[4]!=null?a[4]:f.m,r:a?(a[6]||0):f.r,n:o?o[7]:f.n,mL:a&&a[4]!=null?a[4]:null,vf:V.from})}
function refHistory(){const L=[];SV.forEach(e=>L.push({kind:'ref',from:e.from,why:e.why,by:e.by,at:e.at}));BV.forEach(e=>L.push({kind:'bul',from:e.from,to:String(e.d.to||''),why:e.why,by:e.by,at:e.at,rate:num(e.d.rate)}));
  L.push({kind:'ref',from:REF.date,why:tr(REF.src[0],REF.src[1]),by:'',at:'',base:true});L.push({kind:'bul',from:REF.bulletin.from,to:REF.bulletin.to,why:'',by:'',at:'',rate:REF.bulletin.rate,base:true});
  return L.sort((a,b)=>b.from.localeCompare(a.from))}

const RS={date:'',edit:null,fam:''};
/* the families that appear in the structure, in the order of FAM */
const refFams=()=>FAM.filter(f=>REF.markets.some(m=>m.rows.some(r=>r[1]===f.k)));
/* indicator cards: for one product its prices and shares across the markets, otherwise the headline figures */
function refKpis(V,B){const n4=v=>(+v).toFixed(4),rows=k=>{const L=[];V.markets.forEach(m=>{if(m.ch!=='self'&&(m.ch!=='intl'||k==='jet'))m.rows.forEach(r=>{if(r[1]===k&&r[3]!=='m3')L.push(r)})});return L};
  const rng=(L,c)=>{const v=L.map(r=>r[c]).filter(x=>x!=null);if(!v.length)return '—';const a=Math.min(...v),b=Math.max(...v);return a===b?n4(a):`${n4(a)} – ${n4(b)}`};
  const card=(v,l,g)=>`<div${g?' class="good"':''}><b dir="ltr">${esc(String(v))}</b><span>${esc(l)}</span></div>`;const jet=B.rows[3]||[];let C;
  if(RS.fam){const L=rows(RS.fam),u=L[0]?tr(UNIT_LBL[L[0][3]][0],UNIT_LBL[L[0][3]][1]):'';
    C=[card(rng(L,8),tr(`سعر البيع د.ل لكل ${u}`,`Sale price LYD per ${u}`)),card(rng(L,4),tr('هامش التخزين (البريقة)','Storage margin (Brega)'),1),card(rng(L.filter(r=>r[5]!=null),5),tr('هامش التوزيع (البريقة)','Distribution margin (Brega)'),1),
      card(rng(L,6),tr('حصة النهر الصناعي','River share')),card(rng(L,7),tr('حصة المؤسسة الوطنية','Corporation share')),card(L.length,tr('عدد الأسواق والفئات','Markets and categories'))]}
  else C=[card(rng(rows('gas'),4),tr('هامش البريقة للتر وقود','Brega margin per litre of fuel'),1),card(rng(rows('gas'),8),tr('سعر لتر البنزين د.ل','Gasoline LYD per litre')),card(rng(rows('diesel'),8),tr('سعر لتر الديزل د.ل','Diesel LYD per litre')),
      card(rng(rows('cyl11'),8),tr('سعر أسطوانة الغاز 11 د.ل','11 kg cylinder LYD')),card(B.rate,tr('سعر صرف الدولار (دينار)','Dollar rate (LYD)')),card(jet[4]!=null?n4(jet[4]):'—',tr('وقود الطائرات (جيت) د.ل للتر','Jet fuel LYD per litre'))];
  return `<div class="pm-out bs-kpis rf-kpis" style="margin:8px 0 4px">${C.join('')}</div>`}
function refDlg(){const d=RS.date||today(),V=structAt(d),B=bulAt(d),E=RS.edit,ce=canEdit();const n4=v=>v==null?'—':(+v).toFixed(4);
  const inp=(key,v,w,type)=>`<input class="rf-in" ${type==='date'?'type="date"':type==='text'?'type="text"':'inputmode="decimal"'} data-rf="${key}" value="${esc(v==null?'':String(v))}" style="width:${w||78}px">`;
  const who=x=>x.base?'':` · ${esc(x.by||'')}${x.why?' · '+esc(x.why):''}`;
  const fk=E?'':RS.fam;const tbl=m=>fk&&!m.rows.some(r=>r[1]===fk)?'':`<h4 style="margin:14px 0 6px">${esc(tr(m.ar,m.en))}</h4><div class="tablewrap" style="max-height:none;min-height:0"><table class="sm-tbl pm-tbl"><thead><tr><th>${esc(tr('المنتج','Product'))}</th><th>${esc(tr('رمز المنتج','Code'))}</th><th>${esc(tr('التعبئة','Packaging'))}</th><th class="n">${esc(tr('هامش التخزين','Storage margin'))}</th><th class="n">${esc(tr('هامش التوزيع','Distribution margin'))}</th><th class="n">${esc(tr('النهر الصناعي','River'))}</th><th class="n">${esc(tr('المؤسسة الوطنية','Corporation'))}</th><th class="n">${esc(tr('سعر البيع د.ل','Sale price LYD'))}</th></tr></thead>
    <tbody>${m.rows.map((r,i)=>fk&&r[1]!==fk?'':`<tr><td class="t-strong">${esc(r[9]?tr(r[9][0],r[9][1]):famName(r[1]))}</td><td class="num">${esc(r[0])}</td><td>${esc(tr(UNIT_LBL[r[3]][0],UNIT_LBL[r[3]][1]))} <small class="muted num">${esc(r[2])}</small></td>${[4,5,6,7,8].map(c=>E==='s'&&(!m.bul||c===4)?`<td class="n">${inp(`s|${m.k}|${i}|${c-4}`,r[c])}</td>`:`<td class="n ${c===7&&r[c]<0?'pm-neg':''}">${c===8?`<b>${n4(r[c])}</b>`:n4(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${m.bul?`<p class="sm-note" style="margin:4px 0 0">${esc(tr('سعر البيع من النشرة الأسبوعية بعد التحويل إلى الدينار، ويتغير معها. المؤسسة = سعر البيع − هامش التخزين، ولا حصة للنهر، بالدولار أو بالدينار.','The sale price comes from the weekly bulletin after conversion to dinars and moves with it. Corporation = sale price − storage margin; no River share, in dollars or dinars.'))}</p>`:''}`;
  const stale=!E&&B.to&&d>B.to;
  /* the daily bulletin: shown under the week it produced; typed in day by day when a new week is entered */
  const DH=[tr('ديزل خفيف','Light diesel'),tr('ديزل ثقيل','Heavy diesel'),tr('زيت ثقيل','Heavy fuel oil'),tr('وقود الطائرات','Jet fuel'),tr('سعر الصرف','LYD per USD')];
  const DL=(B.daily||[]),newWk=E==='b'&&d>B.to,avg=c=>{const v=DL.map(r=>r[c]).filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null};
  const dHead=`<thead><tr><th>${esc(tr('التاريخ','Date'))}</th><th>${esc(tr('رقم النشرة','Bulletin no.'))}</th>${DH.map((h,i)=>`<th class="n">${esc(h)}</th>`).join('')}</tr></thead>`;
  const daily=E==='b'?`<div class="pm-set rf-file" style="flex-wrap:wrap;margin:2px 0 10px;align-items:center"><button type="button" class="btn" data-brega="ref-file">${esc(tr('استقبال ملف النشرة','Receive a bulletin file'))}</button><input type="file" id="rf-file" hidden accept="${esc(window.FileImport&&FileImport.ACCEPT||'.xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png')}"><span class="sm-note" id="rf-imp" role="status" style="flex:1 1 260px">${esc(tr('نشرة يومية أو أسبوعية أو شهرية: ملف Excel أو PDF أو صورة ممسوحة. تُملأ الخانات من الملف فتراجعها قبل الحفظ.','A daily, weekly or monthly bulletin: Excel, PDF or a scanned picture. The form is filled from the file for you to check before saving.'))}</span></div><h4 style="margin:6px 0 6px">${esc(tr('النشرة اليومية العالمية (دولار للطن)','Daily world bulletin (USD per tonne)'))}</h4><p class="sm-note" style="margin:0 0 6px">${esc(tr('أدخل أيام النشرة، فيُحسب متوسط الأسبوع وسعر الصرف تلقائيًا في الجدول الذي تحتها. اترك الصف فارغًا إن لم تصدر نشرة ذلك اليوم.','Enter the bulletin days; the weekly average and the rate below follow. Leave a row empty when no bulletin was issued that day.'))}</p>
     <div class="tablewrap" style="max-height:none;min-height:0"><table class="sm-tbl pm-tbl rf-daily">${dHead}<tbody>${[0,1,2,3,4,5,6].map(i=>{const r=newWk?[]:(DL[i]||[]);return `<tr><td>${inp(`d|${i}|0`,r[0]||'',128,'date')}</td><td>${inp(`d|${i}|1`,r[1]||'',52,'text')}</td>${[2,3,4,5,6].map(c=>`<td class="n">${inp(`d|${i}|${c}`,r[c],70)}</td>`).join('')}</tr>`}).join('')}</tbody></table></div>
     <h4 style="margin:14px 0 6px">${esc(tr('متوسط الأسبوع والسعر بالدينار','Weekly average and the dinar price'))}</h4>`
   :DL.length?`<h4 style="margin:10px 0 6px">${esc(tr('النشرة اليومية العالمية (دولار للطن)','Daily world bulletin (USD per tonne)'))} · <span class="num">${esc(DL[0][0])}</span> ${esc(tr('إلى','to'))} <span class="num">${esc(DL[DL.length-1][0])}</span></h4>
     <div class="tablewrap" style="max-height:none;min-height:0"><table class="sm-tbl pm-tbl rf-daily">${dHead}<tbody>${DL.map(r=>`<tr><td class="num">${esc(r[0])}</td><td class="num">${esc(r[1])}</td>${[2,3,4,5].map(c=>`<td class="n">${r[c]==null?'—':(+r[c]).toFixed(2)}</td>`).join('')}<td class="n">${r[6]==null?'—':(+r[6]).toFixed(4)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td class="t-strong" colspan="2">${esc(tr('المتوسط','Average'))}</td>${[2,3,4,5].map(c=>`<td class="n"><b>${avg(c)==null?'—':avg(c).toFixed(2)}</b></td>`).join('')}<td class="n"><b>${avg(6)==null?'—':avg(6).toFixed(4)}</b></td></tr></tfoot></table></div>
     <h4 style="margin:14px 0 6px">${esc(tr('متوسط الأسبوع والسعر بالدينار','Weekly average and the dinar price'))}</h4>`:'';
  const bul=`<h4 style="margin:18px 0 6px">${esc(tr('نشرة أسعار وقود الطيران وتزويد السفن','Aviation and bunker price bulletin'))}${E==='b'?'':` · <span class="num">${esc(B.from)}</span> ${esc(tr('إلى','to'))} <span class="num">${esc(B.to)}</span>`}</h4>
   ${stale?`<p class="sm-note bs-warn" style="margin:0 0 6px">${esc(tr('لا توجد نشرة مسجلة تغطي هذا التاريخ. المعروض هو آخر نشرة قبله.','No bulletin on record covers this date. Shown is the latest one before it.'))}</p>`:''}
   ${E==='b'?`<div class="pm-set" style="flex-wrap:wrap;margin-bottom:8px"><label>${esc(tr('تسري من','From'))} ${inp('from',d>B.to?d:B.from,150,'date')}</label><label>${esc(tr('إلى','To'))} ${inp('to',d>B.to?'':B.to,150,'date')}</label><label>${esc(tr('سعر صرف الدولار (دينار)','Dollar rate (LYD)'))} ${inp('b|rate',B.rate,90)}</label><label style="flex:1 1 220px">${esc(tr('المرجع أو الملاحظة','Reference or note'))} ${inp('why','',220,'text')}</label></div>`
     :`<p class="sm-note" style="margin:0 0 6px">${B.basis?esc(tr(B.basis[0],B.basis[1]))+' · ':''}${esc(tr('متوسط سعر صرف الدولار','average dollar rate'))} <b class="num">${B.rate}</b> ${esc(tr('دينار','LYD'))}${who(B)}</p>`}
   ${daily}
   <div class="tablewrap" style="max-height:none;min-height:0"><table class="sm-tbl pm-tbl"><thead><tr><th>${esc(tr('المنتج','Product'))}</th><th>${esc(tr('رمز المنتج','Code'))}</th><th class="n">${esc(tr('دولار للطن','USD per tonne'))}</th><th class="n">${esc(tr('لتر في الطن','Litres per tonne'))}</th><th class="n">${esc(tr('دينار للتر','LYD per litre'))}</th></tr></thead>
    <tbody>${B.rows.map((r,i)=>`<tr><td class="t-strong">${esc(tr(r[1][0],r[1][1]))}</td><td class="num">${esc(r[0])}</td>${E==='b'?`<td class="n">${inp(`b|${i}|0`,r[2])}</td><td class="n">${inp(`b|${i}|1`,r[3])}</td><td class="n">${inp(`b|${i}|2`,r[4])}</td>`:`<td class="n">${(+r[2]).toFixed(2)}</td><td class="n">${r[3]}</td><td class="n"><b>${(+r[4]).toFixed(4)}</b></td>`}</tr>`).join('')}</tbody></table></div>
   ${E==='b'?`<p class="sm-note" style="margin:6px 0 0">${esc(tr('سعر اللتر بالدينار يُحسب تلقائيًا من سعر الطن وسعر الصرف ومعامل التحويل، ويمكن تصحيحه يدويًا ليطابق النشرة.','The LYD-per-litre price is worked out from the tonne price, the rate and the conversion factor; correct it by hand to match the bulletin if needed.'))}</p>`:''}
   <h4 style="margin:14px 0 6px">${esc(tr('أسعار كيروسين جيت بمستودعات المطارات (للتر)','Jet fuel (jet kerosene) prices at airport depots (per litre)'))}</h4>
   <div class="tablewrap" style="max-height:none;min-height:0"><table class="sm-tbl pm-tbl"><tbody>${B.airport.map((a,i)=>`<tr><td>${esc(tr(a[0][0],a[0][1]))}</td><td class="n">${E==='b'?inp(`a|${i}`,a[1]):`<b>${a[1]}</b>`} ${esc(a[2]==='USD'?tr('دولار','USD'):tr('د.ل','LYD'))}</td></tr>`).join('')}</tbody></table></div>
   ${E?'':`<ul class="pm-def" style="margin-top:10px">${B.notes.map(x=>`<li>${esc(tr(x[0],x[1]))}</li>`).join('')}</ul>`}`;
  const H=refHistory();
  const hist=`<h4 style="margin:18px 0 6px">${esc(tr('سجل التغييرات','Change history'))}</h4><div class="tablewrap" style="max-height:260px;min-height:0"><table class="sm-tbl pm-tbl"><thead><tr><th>${esc(tr('يسري من','In force from'))}</th><th>${esc(tr('النوع','Kind'))}</th><th>${esc(tr('المرجع أو السبب','Reference or reason'))}</th><th>${esc(tr('بواسطة','By'))}</th><th></th></tr></thead>
    <tbody>${H.map(h=>`<tr><td class="num">${esc(h.from)}${h.kind==='bul'&&h.to?` ← ${esc(h.to)}`:''}</td><td>${esc(h.kind==='bul'?tr('نشرة أسبوعية','Weekly bulletin'):tr('هيكل الأسعار','Price structure'))}${h.kind==='bul'&&h.rate?` · <span class="num">${h.rate}</span>`:''}</td><td style="white-space:normal;min-width:180px">${esc(h.why||'')}</td><td>${esc(h.by||(h.base?tr('الأساس','Baseline'):''))}</td><td><button type="button" class="btn sm ghost" data-brega="ref-go" data-d="${esc(h.from)}">${esc(tr('عرض','View'))}</button></td></tr>`).join('')}</tbody></table></div>`;
  const head=E==='s'?`<div class="pm-set" style="flex-wrap:wrap;margin-bottom:4px"><label>${esc(tr('يسري التغيير من تاريخ','Change in force from'))} ${inp('from',today(),150,'date')}</label><label style="flex:1 1 260px">${esc(tr('مرجع التغيير أو سببه','Reference or reason'))} ${inp('why','',260,'text')}</label></div><p class="sm-note" style="margin:0 0 4px">${esc(tr('عدّل الأرقام التي تغيّرت فقط. في كل صف: هامش التخزين + هامش التوزيع + النهر + المؤسسة = سعر البيع. الحسابات قبل تاريخ السريان تبقى على الأسعار السابقة.','Change only the figures that moved. In each row: storage + distribution + River + Corporation = sale price. Calculations before the effective date keep the earlier prices.'))}</p>`
    :E==='b'?'':`<div class="pm-set" style="flex-wrap:wrap;margin-bottom:6px"><label>${esc(tr('الأسعار في تاريخ','Prices on'))} <input type="date" id="rf-date" value="${esc(d)}"></label><label>${esc(tr('المنتج','Product'))} <select id="rf-fam"><option value="">${esc(tr('كل المنتجات','All products'))}</option>${refFams().map(f=>`<option value="${f.k}" ${RS.fam===f.k?'selected':''}>${esc(tr(f.ar,f.en))}</option>`).join('')}</select></label><span class="sm-note">${esc(tr('هيكل الأسعار الساري من','Price structure in force from'))} <b class="num">${esc(V.from)}</b>${who(V)}</span></div>
   <p class="sm-note" style="margin:0 0 6px;line-height:1.8">${V.base?esc(tr(REF.src[0],REF.src[1]))+'. ':''}${esc(tr('المنتجات بضاعة أمانة من المؤسسة الوطنية للنفط، فحصة المؤسسة هي سعر التوريد. سعر البيع = هامش التخزين + هامش التوزيع + النهر الصناعي + المؤسسة الوطنية، وهامشا التخزين والتوزيع للبريقة.','Products are held on consignment from the National Oil Corporation, so its share is the supply price. Sale price = storage margin + distribution margin + River + Corporation; the storage and distribution margins are Brega’s.'))}</p>${refKpis(V,B)}`;
  modal(E==='s'?tr('تعديل هيكل الأسعار','Edit the price structure'):E==='b'?tr('نشرة أسعار أسبوعية','Weekly price bulletin'):tr('هيكل الأسعار المرجعي','Reference price structure'),
   `<div class="bs-ref">${head}${E==='b'?'':V.markets.map(tbl).join('')}${E==='s'?'':bul}${E?'<p id="rf-err" class="sm-note bs-warn" style="margin:10px 0 0" role="alert"></p>':hist}</div>`,
   E?`<button type="button" class="btn" data-brega="ref-cancel">${esc(tr('إلغاء','Cancel'))}</button><button type="button" class="btn primary" data-brega="ref-save">${esc(tr('حفظ التغيير','Save the change'))}</button>`
    :`<button type="button" class="btn" data-brega="calc">${esc(tr('حاسبة حصص الفاتورة','Invoice shares calculator'))}</button>${ce?`<button type="button" class="btn" data-brega="ref-edit-s">${esc(tr('تعديل هيكل الأسعار','Edit the price structure'))}</button><button type="button" class="btn" data-brega="ref-edit-b">${esc(tr('نشرة أسبوعية جديدة','New weekly bulletin'))}</button>`:''}<button type="button" class="btn" data-brega="ref-print">${esc(tr('طباعة','Print'))}</button><button type="button" class="btn primary" data-act="close-dlg">${esc(tr('إغلاق','Close'))}</button>`)}
async function saveRef(){const D=document.getElementById('dlg'),g=k=>{const e=D.querySelector(`[data-rf="${k}"]`);return e?String(e.value).trim():''};
  const err=t=>{const e=document.getElementById('rf-err');if(e){e.textContent=t;e.scrollIntoView({block:'nearest'})}};const from=g('from'),why=g('why'),isD=s=>/^\d{4}-\d{2}-\d{2}$/.test(s);
  if(!isD(from))return err(tr('حدّد تاريخ السريان.','Set the effective date.'));
  if(!window.__pm||!window.__pm.saveRef)return err(tr('تعذر الحفظ.','Could not save.'));
  let kind,d;
  if(RS.edit==='s'){if(!why)return err(tr('اكتب مرجع التغيير أو سببه (رقم المراسلة مثلًا).','Enter the reference or reason of the change (the letter number, for example).'));
    const V=structAt(RS.date||today()),mk={},bad=[];
    V.markets.forEach(m=>{mk[m.k]=m.rows.map((r,i)=>{const x=[0,1,2,3,4].map(c=>num(g(`s|${m.k}|${i}|${c}`)));const nm=`${tr(m.ar,m.en)}: ${r[9]?tr(r[9][0],r[9][1]):famName(r[1])}`;
      if(m.bul){if(x[0]==null||x[0]<0)bad.push(nm);return [x[0],null,null,null,null]}
      if(x[3]==null||x[4]==null||x[4]<0||Math.abs((x[0]||0)+(x[1]||0)+(x[2]||0)+x[3]-x[4])>0.00015)bad.push(nm);return x})});
    if(bad.length)return err(tr('المجموع لا يساوي سعر البيع في: ','The parts do not add up to the sale price in: ')+bad.slice(0,4).join(tr('، ',', '))+(bad.length>4?` (+${bad.length-4})`:''));
    kind='ref';d={mk}}
  else{const to=g('to'),rate=num(g('b|rate'));if(!isD(to)||to<from)return err(tr('حدّد نهاية فترة النشرة.','Set the end of the bulletin period.'));if(!(rate>0))return err(tr('أدخل سعر صرف الدولار.','Enter the dollar rate.'));
    const rows=REF.bulletin.rows.map((r,i)=>[0,1,2].map(c=>num(g(`b|${i}|${c}`))));if(rows.some(r=>r.some(v=>v==null||v<=0)))return err(tr('أكمل أسعار النشرة.','Complete the bulletin prices.'));
    const air=REF.bulletin.airport.map((a,i)=>num(g(`a|${i}`)));if(air.some(v=>v==null||v<0))return err(tr('أكمل أسعار المطارات.','Complete the airport prices.'));
    const daily=[];let badDay=false;for(let i=0;i<7;i++){const r=[g(`d|${i}|0`),g(`d|${i}|1`)].concat([2,3,4,5,6].map(c=>num(g(`d|${i}|${c}`))));if(!r[0]&&!r[1]&&r.slice(2).every(v=>v==null))continue;
      if(!isD(r[0])||r.slice(2).some(v=>v==null||v<=0))badDay=true;daily.push(r)}
    if(badDay)return err(tr('أكمل صف النشرة اليومية: التاريخ والأسعار الأربعة وسعر الصرف، أو أفرغه.','Complete the daily row (date, the four prices and the rate) or clear it.'));
    daily.sort((a,b)=>a[0].localeCompare(b[0]));kind='bul';d={to,rate,rows,air,daily}}
  try{await window.__pm.saveRef(kind,{from,why,d:JSON.stringify(d)})}catch(e){return err(tr('تعذر الحفظ: ','Could not save: ')+(e&&e.message||e))}
  RS.edit=null;RS.date=from>today()?from:today();refDlg();if(typeof toast==='function')toast(tr('حُفظ التغيير','Change saved'))}
/* while a bulletin is typed in, the LYD-per-litre price follows the tonne price, the rate and the conversion factor */
function bulAuto(el){const k=el.dataset.rf||'';const m=/^b\|(\d)\|([01])$/.exec(k);const D=document.getElementById('dlg');const v=q=>{const e=D.querySelector(`[data-rf="${q}"]`);return e?num(e.value):null};
  const one=i=>{const u=v(`b|${i}|0`),l=v(`b|${i}|1`),r=v('b|rate'),o=D.querySelector(`[data-rf="b|${i}|2"]`);if(o&&u>0&&l>0&&r>0)o.value=(Math.round(u*r/l*1e4)/1e4).toFixed(4)};
  if(m)one(+m[1]);else if(k==='b|rate')REF.bulletin.rows.forEach((r,i)=>one(i));
  else if(/^d\|\d\|[2-6]$/.test(k)){/* daily rows: the averages feed the weekly table */
    const av=c=>{const L=[];for(let i=0;i<7;i++){const x=v(`d|${i}|${c}`);if(x!=null&&x>0)L.push(x)}return L.length?L.reduce((a,b)=>a+b,0)/L.length:null},set=(q,x,n)=>{const e=D.querySelector(`[data-rf="${q}"]`);if(e&&x!=null)e.value=(Math.round(x*Math.pow(10,n))/Math.pow(10,n)).toFixed(n)};
    [2,3,4,5].forEach((c,i)=>set(`b|${i}|0`,av(c),2));set('b|rate',av(6),4);REF.bulletin.rows.forEach((r,i)=>one(i))}}

/* ---------- receiving a bulletin file ----------
   The file (Excel, CSV, PDF, a scan or a photo) is read by the shared reader (fileimport.js; a scan goes through its own
   review window first). From the rows it gives, this picks out: the daily lines (a date with four prices and a rate),
   the averages beside the product codes, the average rate, the period the prices apply to and the airport prices.
   Whatever is found fills the entry form; nothing is saved until the user has looked at it and pressed save. */
const BCODES=['44347','44348','55590','26401'];
const latin=s=>String(s==null?'':s).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g,'.').replace(/٬/g,',');
function cellNum(c){if(typeof c==='number')return isFinite(c)?c:null;const s=latin(c).replace(/\s/g,'');if(!/^-?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\d+(\.\d+)?$/.test(s))return null;const n=+s.replace(/,/g,'');return isFinite(n)?n:null}
function isoOf(y,m,d){y=+y;m=+m;d=+d;if(!(y>1990&&y<2100&&m>=1&&m<=12&&d>=1&&d<=31))return null;return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`}
const DATE_RE=/(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})|(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})/g;
function datesIn(c){if(c instanceof Date&&!isNaN(c))return [isoOf(c.getFullYear(),c.getMonth()+1,c.getDate())].filter(Boolean);const out=[];let m;const s=latin(c);DATE_RE.lastIndex=0;
  while((m=DATE_RE.exec(s))){const v=m[1]?isoOf(m[1],m[2],m[3]):isoOf(m[6],m[5],m[4]);if(v)out.push(v)}return out}
const isRate=v=>v!=null&&v>0.5&&v<50,isUsd=v=>v!=null&&v>=50&&v<100000;
function parseBulletin(sheets){const R={daily:[],avg:[null,null,null,null],lyd:[null,null,null,null],rate:null,from:'',to:'',air:null};const seen=new Set();
  (sheets||[]).forEach(sh=>((sh&&sh.grid)||[]).forEach(row=>{const cells=(row||[]).filter(c=>c!=null&&String(c).trim()!=='');if(!cells.length)return;const text=latin(cells.map(c=>c instanceof Date?'':String(c)).join(' '));
    /* a scan often gives a whole table line as one cell: take it word by word, by position from the date outwards, and keep only
       figures written the way the bulletin writes them (two decimals for a price, three or four for the rate); the rest stay empty */
    if(sh.ocr||cells.length<=2){const tk=text.split(/\s+/).filter(Boolean),ti=tk.findIndex(t=>datesIn(t).length===1&&t.replace(DATE_RE,'').replace(/[م.]/g,'')==='');
      if(ti>=0&&tk.length>=6&&cells.length<=2){const side=ti>=tk.length/2?tk.slice(Math.max(0,ti-6),ti).reverse():tk.slice(ti+1,ti+7),day=datesIn(tk[ti])[0];
        const pr=t=>{const v=/^\d{1,3}(,\d{3})*\.\d{2}$|^\d+\.\d{2}$/.test(t||'')?+t.replace(/,/g,''):null;return v!=null&&v>=100&&v<=5000?v:null},rt=t=>{const v=/^\d{1,2}\.\d{3,4}$/.test(t||'')?+t:null;return isRate(v)?v:null};
        const r=[day,/^\d{1,4}$/.test(side[0]||'')?side[0]:'',pr(side[1]),pr(side[2]),pr(side[3]),pr(side[4]),rt(side[5])];
        if(r.slice(2).filter(v=>v!=null).length>=2&&!seen.has(day)){seen.add(day);R.daily.push(r);R.partial=R.partial||r.slice(2).some(v=>v==null)||!r[1];R.scan=true;return}}}
    /* a daily line: one cell that is only a date, at one end of the row, then [number,] four prices and the rate */
    const di=cells.findIndex(c=>datesIn(c).length===1&&(c instanceof Date||latin(c).replace(DATE_RE,'').replace(/[\sم.]/g,'')===''));
    if(di===0||di===cells.length-1){let nums=cells.filter((c,i)=>i!==di).map(cellNum);if(di!==0)nums=nums.reverse();
      if(nums.length>=5&&nums.length<=6&&nums.every(v=>v!=null)){const no=nums.length===6?String(nums[0]):'',p=nums.slice(-5),day=datesIn(cells[di])[0];
        if(p.slice(0,4).every(isUsd)&&isRate(p[4])&&!seen.has(day)){seen.add(day);R.daily.push([day,no].concat(p));return}}}
    /* an average beside a product code: dollars per tonne when large, dinars per litre when small */
    const ci=BCODES.findIndex(c=>new RegExp('(^|\\D)'+c+'(\\D|$)').test(text));
    if(ci>=0){cells.forEach(c=>{const v=cellNum(c);if(v==null||String(v)===BCODES[ci])return;if(isUsd(v)&&R.avg[ci]==null)R.avg[ci]=v;else if(isRate(v)&&R.lyd[ci]==null)R.lyd[ci]=v})}
    else if(/jet|جيت|طائرات|طيران/i.test(text)&&/دينار|لتر/.test(text)&&!/مطار|تشجيعي/.test(text)){const v=cells.map(cellNum).find(isRate);if(v!=null&&R.lyd[3]==null)R.lyd[3]=v}
    if(/سعر\s*الصرف/.test(text)&&/متوسط/.test(text)&&R.rate==null){const v=cells.map(cellNum).find(isRate);if(v!=null)R.rate=v;else{const m=/(\d+\.\d+)/.exec(text.replace(DATE_RE,''));if(m&&isRate(+m[1]))R.rate=+m[1]}}
    /* the period the prices apply to */
    if(!R.from&&/يطبق|يُطبق|اعتبار|بداية/.test(text)){const ds=[];cells.forEach(c=>datesIn(c).forEach(d=>ds.push(d)));if(ds.length>=2){ds.sort();R.from=ds[0];R.to=ds[ds.length-1]}}
    /* the airport prices: the row labelled «السعر» with four small numbers, in the order of the document */
    if(!R.air){const li=cells.findIndex(c=>/^\s*السعر\s*$/.test(String(c)));if(li===0||li===cells.length-1){let n=cells.filter((c,i)=>i!==li).map(cellNum);if(li!==0)n=n.reverse();if(n.length===4&&n.every(v=>v!=null&&v>0&&v<50))R.air=n}}}));
  R.daily.sort((a,b)=>a[0].localeCompare(b[0]));R.daily=R.daily.slice(-7);
  if(R.daily.length&&R.daily.every(r=>r.slice(2).every(v=>v!=null))){const L=R.daily,av=c=>L.reduce((a,r)=>a+r[c],0)/L.length;[2,3,4,5].forEach((c,i)=>{if(R.avg[i]==null)R.avg[i]=Math.round(av(c)*100)/100});if(R.rate==null)R.rate=Math.round(av(6)*1e4)/1e4}
  R.found=R.daily.length+R.avg.filter(v=>v!=null).length+(R.rate!=null?1:0)+(R.air?1:0);return R}
/* put what a file gave into the entry form (the form must be open) */
function fillBulletin(R){const D=document.getElementById('dlg');if(!D||RS.edit!=='b')return false;const set=(k,v)=>{const e=D.querySelector(`[data-rf="${k}"]`);if(e&&v!=null&&v!=='')e.value=String(v)};
  if(R.daily.length)for(let i=0;i<7;i++){const r=R.daily[i]||['','',null,null,null,null,null];['','',2,2,2,2,4].forEach((dp,c)=>{const e=D.querySelector(`[data-rf="d|${i}|${c}"]`);if(e)e.value=r[c]==null?'':(c<2?r[c]:(+r[c]).toFixed(dp))})}
  if(R.rate!=null)set('b|rate',(+R.rate).toFixed(4));
  R.avg.forEach((v,i)=>{if(v!=null)set(`b|${i}|0`,(+v).toFixed(2))});
  const rate=num((D.querySelector('[data-rf="b|rate"]')||{}).value);
  REF.bulletin.rows.forEach((r,i)=>{const u=num((D.querySelector(`[data-rf="b|${i}|0"]`)||{}).value),l=num((D.querySelector(`[data-rf="b|${i}|1"]`)||{}).value);
    if(R.lyd[i]!=null)set(`b|${i}|2`,(+R.lyd[i]).toFixed(4));else if(u>0&&l>0&&rate>0&&(R.avg[i]!=null||R.rate!=null))set(`b|${i}|2`,(Math.round(u*rate/l*1e4)/1e4).toFixed(4))});
  if(R.air)R.air.forEach((v,i)=>set(`a|${i}`,v));
  if(R.from)set('from',R.from);if(R.to)set('to',R.to);return true}
async function importBulletin(file){const say=(t,bad)=>{const e=document.getElementById('rf-imp');if(e){e.textContent=t;e.classList.toggle('bs-warn',!!bad)}};
  if(!file)return;if(!window.FileImport||!FileImport.readGrids)return say(tr('قارئ الملفات غير متاح في هذه الصفحة.','The file reader is not available on this page.'),1);
  say(tr('جارٍ قراءة الملف…','Reading the file…'));let sheets;
  try{sheets=await FileImport.readGrids(file)}catch(e){if(RS.edit!=='b'||!document.querySelector('#dlg .bs-ref')){RS.edit='b';refDlg()}return say(e&&e.cancelled?tr('أُلغيت القراءة.','Reading cancelled.'):tr('تعذرت قراءة الملف: ','Could not read the file: ')+(e&&e.message||e),1)}
  /* a scan's review window replaces this one: open the entry form again before filling it */
  if(RS.edit!=='b'||!document.querySelector('#dlg [data-rf="b|rate"]')){RS.edit='b';refDlg()}
  const R=parseBulletin(sheets);if(!R.found)return say(tr('لم أجد في الملف جدول نشرة: لا أيام بتاريخ وأسعار، ولا متوسطات بجانب رموز المنتجات. أدخل الأرقام يدويًا.','No bulletin table found in the file: no dated lines with prices and no averages beside the product codes. Enter the figures by hand.'),1);
  fillBulletin(R);const parts=[];if(R.daily.length)parts.push(tr(`أيام النشرة اليومية: ${R.daily.length}`,`${R.daily.length} daily lines`));const na=R.avg.filter(v=>v!=null).length;if(na)parts.push(tr(`المتوسطات: ${na} من 4`,`${na} of 4 averages`));
  if(R.rate!=null)parts.push(tr(`سعر الصرف ${R.rate}`,`rate ${R.rate}`));if(R.air)parts.push(tr('أسعار المطارات','airport prices'));if(R.from)parts.push(tr(`الفترة ${R.from} إلى ${R.to}`,`period ${R.from} to ${R.to}`));
  const scan=R.scan||(sheets||[]).some(x=>x&&x.ocr);
  say(tr(`قُرئ من «${file.name}»: ${parts.join('، ')}. ${scan?'الملف ممسوح ضوئيًا والقراءة الآلية قد تخطئ أو تترك خانات فارغة: طابق كل رقم مع الأصل وأكمل الناقص':'راجع الأرقام وأكمل الناقص'} ثم اضغط «حفظ التغيير».`,`Read from “${file.name}”: ${parts.join(', ')}. ${scan?'This is a scan and automatic reading can be wrong or leave gaps: check every figure against the original and complete what is missing':'Check the figures and complete what is missing'}, then press “Save the change”.`),scan&&R.partial)}

/* ---------- the invoice calculator ---------- */
const ST={lines:[{pn:'',q:'',u:'لتر',price:'',amt:''}],date:'',mk:'6o',fx:false};
const UNITS=[['لتر','لتر','litre'],['م³','متر مكعب','m³'],['طن','طن','tonne'],['اسطوانة','أسطوانة','cylinder'],['كغ','كيلوغرام','kg']];
const q2=v=>v==null||isNaN(v)?'—':(Math.round(v*100)/100).toLocaleString(EN()?'en':'ar-LY',{minimumFractionDigits:2,maximumFractionDigits:2});
const q3=v=>v==null||isNaN(v)?'—':(Math.round(v*1000)/1000).toLocaleString(EN()?'en':'ar-LY',{maximumFractionDigits:3});
const BAS={L:['لتر','litres'],cyl:['أسطوانة','cylinders'],kg:['كغ','kg']};
function prodList(){try{const P=window.__pm&&window.__pm.PM;const list=(P&&P.cfg&&P.cfg.products)||[];return list.map(x=>({pn:x.pn||x.p,p:x.p,u:x.u||''}))}catch(e){return []}}
function priceFor(pn){try{const P=window.__pm;if(!P)return null;const x=(P.PM.cfg.products||[]).find(y=>(y.pn||y.p)===pn);if(!x)return null;const e=P.priceAt(x.p,ST.date||new Date().toISOString().slice(0,10));return e&&e.loc!=null?{v:+e.loc,u:x.u==='م³'||!x.u?'م³':x.u}:null}catch(e){return null}}
function lineOf(l){const q=toNum(l.q),pr=toNum(l.price),am=toNum(l.amt);const amount=am!=null?am:(q!=null&&pr!=null?q*pr:null);
  return {pn:l.pn,date:ST.date||new Date().toISOString().slice(0,10),q,u:l.u,amount,fx:!!ST.fx,ch:market(ST.mk,ST.date||today()).ch}}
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
    <label class="bs-date">${esc(tr('السوق','Market'))} <select id="bs-mk">${REF.markets.map(m=>`<option value="${m.k}" ${ST.mk===m.k?'selected':''}>${esc(tr(m.ar,m.en))}</option>`).join('')}</select></label>
    <label class="bs-date"><input type="checkbox" id="bs-fx" ${ST.fx?'checked':''} style="width:auto;height:auto"> ${esc(tr('بيع بالعملة الأجنبية (اكتب القيمة محوّلة إلى الدينار)','Foreign-currency sale (enter the value converted to LYD)'))}</label></div>
   <datalist id="bs-prods">${[...new Set(names)].map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
   <div class="tablewrap" style="max-height:none;min-height:0"><table class="sm-tbl bs-tbl"><thead><tr><th>${esc(tr('المنتج','Product'))}</th><th>${esc(tr('الكمية','Quantity'))}</th><th>${esc(tr('الوحدة','Unit'))}</th><th>${esc(tr('سعر الوحدة د.ل','Unit price LYD'))}</th><th>${esc(tr('أو قيمة السطر د.ل','or line value LYD'))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
   <button type="button" class="btn sm" data-brega="add" style="margin-top:8px">+ ${esc(tr('سطر','Line'))}</button>
   <div id="bs-out" aria-live="polite" style="margin-top:12px"></div></div>`}
/* lines the user has not filled yet (no product typed) stay out of the result */
const filled=()=>ST.lines.filter(l=>String(l.pn||'').trim()).map(lineOf);
function outHtml(){const ls=filled();const res=ls.map(l=>({l,s:split(l)}));const T=total(ls);
  const body=res.map(({l,s})=>`<tr><td>${esc(l.pn||'—')}</td><td class="n">${s.ok?q3(s.qty)+' '+esc(tr(BAS[s.basis][0],BAS[s.basis][1])):'—'}</td><td class="n">${q2(l.amount)}</td>
    <td class="n"><b>${s.ok?q2(s.brega):'—'}</b></td><td class="n">${s.ok?q2(s.river):'—'}</td><td class="n">${s.ok&&s.noc!=null?q2(s.noc):'—'}</td><td>${s.ok?(s.over?`<small class="muted">${esc(tr('السعر أقل من حصة البريقة والنهر، فحصة المؤسسة بالسالب كما في التقرير','Price is below the Brega and River shares, so the Corporation share is negative, as in the report'))}</small>`:''):`<small class="muted">${esc(s.why||'')}</small>`}</td></tr>`).join('');
  return `<div class="pm-out bs-kpis"><div class="good"><b>${q2(T.brega)}</b><span>${esc(tr('حصة شركة البريقة د.ل','Brega share LYD'))}</span></div>
    <div><b>${q2(T.river)}</b><span>${esc(tr('حصة النهر الصناعي د.ل','Great Man-Made River share LYD'))}</span></div>
    <div><b>${q2(T.noc)}</b><span>${esc(tr('حصة المؤسسة الوطنية للنفط د.ل','National Oil Corporation share LYD'))}</span></div>
    <div><b>${q2(T.amount)}</b><span>${esc(tr('قيمة الفاتورة المحسوبة د.ل','Invoice value counted LYD'))}</span></div></div>
   <div class="tablewrap" style="max-height:none;min-height:0;margin-top:10px"><table class="sm-tbl pm-tbl"><thead><tr><th>${esc(tr('المنتج','Product'))}</th><th class="n">${esc(tr('الكمية','Quantity'))}</th><th class="n">${esc(tr('القيمة د.ل','Value LYD'))}</th><th class="n">${esc(tr('البريقة د.ل','Brega LYD'))}</th><th class="n">${esc(tr('النهر د.ل','River LYD'))}</th><th class="n">${esc(tr('المؤسسة د.ل','Corporation LYD'))}</th><th></th></tr></thead><tbody>${body||`<tr><td colspan="7" class="muted" style="text-align:center">${esc(tr('اكتب المنتج والكمية لتظهر الحصص.','Enter a product and a quantity to see the shares.'))}</td></tr>`}</tbody></table></div>
   ${T.miss?`<p class="sm-note" style="margin:8px 0 0">${esc(tr(`${T.miss} سطر خارج الحساب بقيمة ${q2(T.missAmt)} د.ل (انظر السبب بجانبه).`,`${T.miss} lines left out, value ${q2(T.missAmt)} LYD (see the reason beside each).`))}</p>`:''}`}
function refreshOut(){const el=document.getElementById('bs-out');if(el)el.innerHTML=outHtml()}
function canEdit(){try{return !!(window.__pm&&window.__pm.PM.canEdit)}catch(e){return false}}
function openCalc(){if(typeof modal!=='function')return;ST.date=ST.date||new Date().toISOString().slice(0,10);
  modal(tr('حصص البريقة والنهر والمؤسسة في الفاتورة','Brega, River and Corporation shares of an invoice'),calcBody(),
    `<button type="button" class="btn ghost" data-brega="ref">${esc(tr('هيكل الأسعار المرجعي','Reference price structure'))}</button>${canEdit()?`<button type="button" class="btn ghost" data-brega="rule">${esc(tr('تعديل القاعدة','Edit the rule'))}</button>`:''}<button type="button" class="btn" data-brega="copy">${esc(tr('نسخ النتيجة','Copy result'))}</button><button type="button" class="btn primary" data-act="close-dlg">${esc(tr('إغلاق','Close'))}</button>`);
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

(function(){const st=document.createElement('style');st.textContent=`@media print{body:has(#dlg[open] .bs-ref)>*:not(#dlg){display:none!important}#dlg[open]:has(.bs-ref){position:static;width:auto;max-width:none;max-height:none;height:auto;border:0;box-shadow:none;overflow:visible}#dlg[open]:has(.bs-ref) .tablewrap{overflow:visible}#dlg[open]:has(.bs-ref) button{display:none!important}.bs-ref h4,.bs-ref tr{break-inside:avoid;break-after:auto}}
.bs-ref .rf-in{padding:4px 6px;border:1px solid var(--line,#cbd5e1);border-radius:6px;background:var(--card,#fff);color:inherit;font:inherit;text-align:center;direction:ltr}.bs-ref input[type=date]{direction:ltr}.bs-ref .rf-daily th,.bs-ref .rf-daily td{padding-inline:6px}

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
  if(act==='ref'){RS.edit=null;refDlg();return}
  if(act==='ref-edit-s'||act==='ref-edit-b'){if(!canEdit())return;RS.edit=act==='ref-edit-s'?'s':'b';refDlg();return}
  if(act==='ref-cancel'){RS.edit=null;refDlg();return}
  if(act==='ref-save'){saveRef();return}
  if(act==='ref-file'){const f=document.getElementById('rf-file');if(f){f.value='';f.click()}return}
  if(act==='ref-go'){RS.date=a.dataset.d>today()?a.dataset.d:(a.dataset.d||today());RS.edit=null;refDlg();return}
  if(act==='ref-print'){try{window.print()}catch(e2){}return}
  if(act==='save-rule'){saveRule(a);return}
  if(act==='copy'){const ls=filled(),T=total(ls);const t=tr(`حصة شركة البريقة: ${q2(T.brega)} د.ل\nحصة النهر الصناعي: ${q2(T.river)} د.ل\nحصة المؤسسة الوطنية للنفط: ${q2(T.noc)} د.ل\nقيمة الفاتورة: ${q2(T.amount)} د.ل`,
    `Brega share: ${q2(T.brega)} LYD\nGreat Man-Made River share: ${q2(T.river)} LYD\nNational Oil Corporation share: ${q2(T.noc)} LYD\nInvoice value: ${q2(T.amount)} LYD`);
    try{navigator.clipboard.writeText(t).then(()=>{if(typeof toast==='function')toast(tr('نُسخت النتيجة','Copied'))})}catch(e2){}return}});
const onEdit=e=>{const el=e.target;if(!el.closest)return;if(el.id==='rf-file'){if(e.type==='change'&&el.files&&el.files[0])importBulletin(el.files[0]);return}if(el.id==='rf-fam'){if(e.type==='change'){RS.fam=el.value;refDlg()}return}if(el.id==='rf-date'){if(e.type==='change'&&/^\d{4}-\d{2}-\d{2}$/.test(el.value)){RS.date=el.value;refDlg()}return}if(el.dataset&&el.dataset.rf){if(e.type==='input'&&RS.edit==='b')bulAuto(el);return}if(el.id==='bs-date'){ST.date=el.value;refreshOut();return}if(el.id==='bs-mk'){ST.mk=el.value;refreshOut();return}if(el.id==='bs-fx'){ST.fx=el.checked;refreshOut();return}
  const k=el.dataset&&el.dataset.bsK;if(!k)return;const tr0=el.closest('[data-bs-row]');if(!tr0)return;const l=ST.lines[+tr0.dataset.bsRow];if(!l)return;l[k]=el.value;
  if(k==='pn'&&e.type==='change'&&!l.price){const p=refPrice(l.pn,ST.mk,ST.date||today())||priceFor(l.pn);if(p){if(p.u!=='م³'){l.u=p.u;const us0=tr0.querySelector('[data-bs-k="u"]');if(us0)us0.value=p.u}const row=tr0.querySelector('[data-bs-k="price"]'),us=tr0.querySelector('[data-bs-k="u"]');if(p.u==='م³'){l.u='م³';if(us)us.value='م³'}l.price=String(p.v);if(row)row.value=l.price}}
  refreshOut()};
document.addEventListener('input',onEdit);document.addEventListener('change',onEdit);

window.BregaShare={parseBulletin,fillBulletin,importBulletin,DEFAULT,FAM,REF,refPrice,setRef,structAt,bulAt,refHistory,openRef:refDlg,setRules,rules,ruleAt,current,family,isJet,channelOf,litresOf,split,total,label,openCalc,_st:ST};
})();
