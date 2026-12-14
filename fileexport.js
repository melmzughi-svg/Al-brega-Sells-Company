/* ===== التصدير بكل الصيغ الشائعة (FileExport) =====
   Every export in the system builds a list of sheets [[name, rows]] and hands it to saveXlsx(). This file adds a third
   button «صيغ أخرى» to every Excel / Power BI button group. It runs the same export, but saveXlsx is routed to a dialog
   where the person picks the file type:
     Excel .xlsx · Excel 97-2003 .xls (BIFF8) · OpenDocument .ods · CSV (UTF-8) · Unicode text .txt (tab separated)
     PDF (A4 landscape, drawn by the browser so Arabic is shaped correctly) · Word .docx · PowerPoint .pptx
     HTML · JSON · XML (Excel 2003 SpreadsheetML) · Markdown .md
   On an import group the same button lists every type the reader accepts, then opens the file picker.
   Loaded after settings.js (zipStore, buildXlsx), fileimport.js and bi.js (which builds the button groups).
   FileExport.build(format, sheets, filename) → {blob, filename} is used by the tests. */
(function(){
"use strict";
const en=()=>!!(window.I18N&&I18N.lang==='en');
const T=(a,e)=>en()?e:a;
const enc=new TextEncoder();
const xe=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'');
const NUMS=/^-?\d+(\.\d+)?$/;
const today=()=>{try{return TODAY_ISO}catch(e){return new Date().toISOString().slice(0,10)}};
const fileSafe=s=>String(s).replace(/[\/\\:*?"<>|\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,60)||'table';
const isNum=v=>typeof v==='number'&&isFinite(v);
/* one value as it is written in a file */
const raw=v=>v==null?'':v instanceof Date?v.toISOString().slice(0,10):typeof v==='object'?JSON.stringify(v):v;
const txt=v=>{v=raw(v);return typeof v==='boolean'?(v?T('نعم','Yes'):T('لا','No')):typeof v==='number'?(isFinite(v)?String(v):''):String(v)};
function tables(sheets){const names=[];
  return (sheets||[]).map(([name,rows],i)=>{rows=rows||[];const keys=[];rows.forEach(r=>Object.keys(r||{}).forEach(k=>{if(!keys.includes(k))keys.push(k)}));
    let nm=String(name||('Sheet'+(i+1)));while(names.includes(nm))nm+='_';names.push(nm);return {name:nm,keys,rows}}).filter(t=>t.keys.length)}
const baseOf=fn=>String(fn||'export').replace(/\.(xlsx|xls|csv)$/i,'')||'export';

/* ---------- delimited text ---------- */
/* a text cell that a spreadsheet would read as a formula is prefixed with an apostrophe (CSV injection) */
function guard(s){return /^[=+@\t\r]/.test(s)||(/^-/.test(s)&&!NUMS.test(s))?"'"+s:s}
function csvCell(v){v=raw(v);if(typeof v==='boolean')return v?'TRUE':'FALSE';if(typeof v==='number')return isFinite(v)?String(v):'';
  const s=guard(String(v).replace(/\r\n?/g,'\n'));return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
const toCsv=t=>'\uFEFF'+[t.keys.map(csvCell).join(','),...t.rows.map(r=>t.keys.map(k=>csvCell(r[k])).join(','))].join('\r\n')+'\r\n';
function tsvCell(v){v=raw(v);if(typeof v==='boolean')return v?'TRUE':'FALSE';if(typeof v==='number')return isFinite(v)?String(v):'';return guard(String(v).replace(/[\t\r\n]+/g,' '))}
function utf16(s){const b=new Uint8Array(2+s.length*2);b[0]=0xFF;b[1]=0xFE;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);b[2+i*2]=c&255;b[3+i*2]=c>>8}return b}
const toTsv=t=>[t.keys.map(tsvCell).join('\t'),...t.rows.map(r=>t.keys.map(k=>tsvCell(r[k])).join('\t'))].join('\r\n')+'\r\n';
/* one file for one table; several tables go into a .zip with one file each */
function perTable(ts,base,ext,mime,make){
  if(ts.length===1)return {blob:new Blob([make(ts[0])],{type:mime}),filename:base+'.'+ext};
  const used=[];const files=ts.map(t=>{let n=fileSafe(t.name);while(used.includes(n))n+='_';used.push(n);return [n+'.'+ext,make(t)]});
  return {blob:new Blob([zipStore(files)],{type:'application/zip'}),filename:base+'-'+ext+'.zip'}}

/* ---------- Excel 97-2003 (.xls, BIFF8 in an OLE2 compound file) ---------- */
function biffBook(ts){
  const parts=[];let size=0;
  const rec=(id,data)=>{const n=data?data.length:0;const b=new Uint8Array(4+n);b[0]=id&255;b[1]=id>>8;b[2]=n&255;b[3]=n>>8;if(n)b.set(data,4);parts.push(b);size+=b.length;return b};
  const le=(...w)=>{const b=new Uint8Array(w.length*2);w.forEach((x,i)=>{b[i*2]=x&255;b[i*2+1]=(x>>8)&255});return b};
  const cat=(...a)=>{const b=new Uint8Array(a.reduce((s,x)=>s+x.length,0));let o=0;a.forEach(x=>{b.set(x,o);o+=x.length});return b};
  const wide=s=>{const b=new Uint8Array(s.length*2);for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);b[i*2]=c&255;b[i*2+1]=c>>8}return b};
  const u32=x=>new Uint8Array([x&255,(x>>>8)&255,(x>>>16)&255,(x>>>24)&255]);
  rec(0x0809,le(0x0600,0x0005,0x0DBB,0x07CC,0x0041,0,0x0006,0));
  rec(0x0042,le(1200));
  rec(0x003D,le(0,0,0x4000,0x2000,0x0038,0,0,1,0x0258));
  rec(0x0022,le(0));
  const font=(bold,color)=>rec(0x0031,cat(le(220,0,color,bold?700:400,0),new Uint8Array([0,0,1,0,5,0]),enc.encode('Arial')));
  font(0,0x7FFF);font(0,0x7FFF);font(0,0x7FFF);font(0,0x7FFF);font(1,9); // the fifth font record is index 5 (index 4 is never used)
  const xf=(fnt,flags,attr,fill,colors)=>rec(0x00E0,cat(le(fnt,0,flags),new Uint8Array([0x20,0,0,attr]),u32(0),u32(fill),le(colors)));
  for(let i=0;i<15;i++)xf(0,0xFFF5,0xF4,0,0x20C0);
  xf(0,0x0001,0,0,0x20C0);            // 15: cells
  xf(5,0x0001,0x48,0x04000000,0x201E); // 16: header row, white bold on blue
  rec(0x0293,new Uint8Array([0,0x80,0,0xFF]));
  const names=[];const bound=ts.map((t,i)=>{let nm=t.name.replace(/[\[\]\*\?\/\\:]/g,' ').slice(0,31)||('Sheet'+(i+1));while(names.includes(nm))nm=nm.slice(0,28)+i;names.push(nm);
    return rec(0x0085,cat(u32(0),new Uint8Array([0,0,nm.length,1]),wide(nm)))});
  rec(0x000A);
  ts.forEach((t,si)=>{const at=size;bound[si].set(u32(at),4);
    const keys=t.keys.slice(0,256),rows=t.rows.slice(0,65535);
    rec(0x0809,le(0x0600,0x0010,0x0DBB,0x07CC,0x0041,0,0x0006,0));
    keys.forEach((k,i)=>{const w=Math.min(50,Math.max(10,2+Math.max(String(k).length,...rows.slice(0,300).map(r=>txt(r[k]).length))));rec(0x007D,le(i,i,w*256,15,0,0))});
    rec(0x0200,cat(u32(0),u32(rows.length+1),le(0,keys.length,0)));
    const label=(r,c,x,s)=>{s=String(s).slice(0,4000);rec(0x0204,cat(le(r,c,x,s.length),new Uint8Array([1]),wide(s)))};
    keys.forEach((k,c)=>label(0,c,16,k));
    const f8=new DataView(new ArrayBuffer(8));
    rows.forEach((row,ri)=>keys.forEach((k,c)=>{const v=raw(row[k]);if(v==='')return;
      if(isNum(v)){f8.setFloat64(0,v,true);rec(0x0203,cat(le(ri+1,c,15),new Uint8Array(f8.buffer.slice(0))))}
      else if(typeof v==='boolean')rec(0x0205,cat(le(ri+1,c,15),new Uint8Array([v?1:0,0])));
      else if(typeof v!=='number')label(ri+1,c,15,v)}));
    rec(0x023E,cat(le(si?0x00F6:0x06F6,0,0),u32(0x40),le(0,0),u32(0)));
    rec(0x000A)});
  return cat(...parts)}
function cfb(stream){
  const SS=512,END=0xFFFFFFFE,FREE=0xFFFFFFFF;
  const len=Math.max(4096,Math.ceil(stream.length/SS)*SS);const nData=len/SS;
  let nFat=1,nDif=0;for(;;){const need=Math.ceil((nData+1+nFat+nDif)/128);const dif=need>109?Math.ceil((need-109)/127):0;if(need===nFat&&dif===nDif)break;nFat=need;nDif=dif}
  const dirSec=nFat+nDif,first=dirSec+1,total=first+nData;
  const out=new Uint8Array(SS*(1+total));const d=new DataView(out.buffer);
  out.set([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1],0);
  d.setUint16(24,0x003E,true);d.setUint16(26,3,true);d.setUint16(28,0xFFFE,true);d.setUint16(30,9,true);d.setUint16(32,6,true);
  d.setUint32(44,nFat,true);d.setUint32(48,dirSec,true);d.setUint32(56,4096,true);d.setUint32(60,END,true);d.setUint32(64,0,true);
  d.setUint32(68,nDif?nFat:END,true);d.setUint32(72,nDif,true);
  for(let i=0;i<109;i++)d.setUint32(76+i*4,i<nFat?i:FREE,true);
  const sec=s=>SS*(1+s);
  /* DIFAT sectors list the FAT sectors beyond the first 109 */
  for(let k=0;k<nDif;k++){const o=sec(nFat+k);for(let j=0;j<127;j++){const f=109+k*127+j;d.setUint32(o+j*4,f<nFat?f:FREE,true)}d.setUint32(o+508,k+1<nDif?nFat+k+1:END,true)}
  const fat=i=>sec(Math.floor(i/128))+(i%128)*4;
  for(let i=0;i<nFat*128;i++)d.setUint32(fat(i),FREE,true);
  for(let i=0;i<nFat;i++)d.setUint32(fat(i),0xFFFFFFFD,true);
  for(let i=0;i<nDif;i++)d.setUint32(fat(nFat+i),0xFFFFFFFC,true);
  d.setUint32(fat(dirSec),END,true);
  for(let i=0;i<nData;i++)d.setUint32(fat(first+i),i+1<nData?first+i+1:END,true);
  const entry=(o,name,type,child,start,size)=>{for(let i=0;i<name.length;i++)d.setUint16(o+i*2,name.charCodeAt(i),true);d.setUint16(o+64,(name.length+1)*2,true);
    out[o+66]=type;out[o+67]=1;d.setUint32(o+68,FREE,true);d.setUint32(o+72,FREE,true);d.setUint32(o+76,child,true);d.setUint32(o+116,start,true);d.setUint32(o+120,size,true)};
  const dir=sec(dirSec);
  entry(dir,'Root Entry',5,1,END,0);entry(dir+128,'Workbook',2,FREE,first,len);
  for(let k=2;k<4;k++){const o=dir+k*128;d.setUint32(o+68,FREE,true);d.setUint32(o+72,FREE,true);d.setUint32(o+76,FREE,true)}
  out.set(stream,sec(first));
  return out}
const toXls=ts=>new Blob([cfb(biffBook(ts))],{type:'application/vnd.ms-excel'});

/* ---------- OpenDocument spreadsheet (.ods) ---------- */
function toOds(ts){
  const O='xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2"';
  const cell=(v,st)=>{v=raw(v);if(v==='')return '<table:table-cell/>';const s=st?` table:style-name="${st}"`:'';
    if(isNum(v))return `<table:table-cell${s} office:value-type="float" office:value="${v}"><text:p>${v}</text:p></table:table-cell>`;
    if(typeof v==='boolean')return `<table:table-cell${s} office:value-type="boolean" office:boolean-value="${v}"><text:p>${v?'TRUE':'FALSE'}</text:p></table:table-cell>`;
    return `<table:table-cell${s} office:value-type="string"><text:p>${String(v).split(/\r\n|\n|\r/).map(xe).join('</text:p><text:p>')}</text:p></table:table-cell>`};
  let x=`<?xml version="1.0" encoding="UTF-8"?><office:document-content ${O}><office:automatic-styles><style:style style:name="ta1" style:family="table" style:master-page-name="Default"><style:table-properties table:display="true" style:writing-mode="${en()?'lr-tb':'rl-tb'}"/></style:style><style:style style:name="co1" style:family="table-column"><style:table-column-properties style:column-width="3.4cm"/></style:style><style:style style:name="hd" style:family="table-cell"><style:table-cell-properties fo:background-color="#0063ad"/><style:text-properties fo:color="#ffffff" fo:font-weight="bold" style:font-weight-complex="bold"/></style:style></office:automatic-styles><office:body><office:spreadsheet>`;
  const names=[];
  ts.forEach((t,i)=>{let nm=t.name.replace(/[\[\]\*\?\/\\:]/g,' ').slice(0,31)||('Sheet'+(i+1));while(names.includes(nm))nm=nm.slice(0,28)+i;names.push(nm);
    x+=`<table:table table:name="${xe(nm)}" table:style-name="ta1"><table:table-column table:style-name="co1" table:number-columns-repeated="${t.keys.length}"/><table:table-row>${t.keys.map(k=>cell(String(k),'hd')).join('')}</table:table-row>`;
    t.rows.forEach(r=>{x+='<table:table-row>'+t.keys.map(k=>cell(r[k])).join('')+'</table:table-row>'});
    x+='</table:table>'});
  x+='</office:spreadsheet></office:body></office:document-content>';
  const mt='application/vnd.oasis.opendocument.spreadsheet';
  return new Blob([zipStore([['mimetype',mt],
    ['META-INF/manifest.xml',`<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${mt}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>`],
    ['styles.xml',`<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${O}><office:automatic-styles><style:page-layout style:name="pm1"><style:page-layout-properties style:print-orientation="landscape" fo:page-width="29.7cm" fo:page-height="21cm" fo:margin="1.2cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Default" style:page-layout-name="pm1"/></office:master-styles></office:document-styles>`],
    ['content.xml',x]])],{type:mt})}

/* ---------- XML: Excel 2003 SpreadsheetML (opens in Excel, readable by any XML tool) ---------- */
function toXml(ts){
  let x='<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n<Styles><Style ss:ID="h"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0063AD" ss:Pattern="Solid"/></Style></Styles>\n';
  const cell=(v,h)=>{v=raw(v);if(v==='')return '<Cell/>';const ty=isNum(v)?'Number':typeof v==='boolean'?'Boolean':'String';
    return `<Cell${h?' ss:StyleID="h"':''}><Data ss:Type="${ty}">${ty==='Boolean'?(v?1:0):xe(v).replace(/\r\n|\n|\r/g,'&#10;')}</Data></Cell>`};
  const names=[];
  ts.forEach((t,i)=>{let nm=t.name.replace(/[\[\]\*\?\/\\:]/g,' ').slice(0,31)||('Sheet'+(i+1));while(names.includes(nm))nm=nm.slice(0,28)+i;names.push(nm);
    x+=`<Worksheet ss:Name="${xe(nm)}"${en()?'':' ss:RightToLeft="1"'}><Table>\n<Row>${t.keys.map(k=>cell(String(k),1)).join('')}</Row>\n`;
    t.rows.forEach(r=>{x+='<Row>'+t.keys.map(k=>cell(r[k])).join('')+'</Row>\n'});
    x+='</Table></Worksheet>\n'});
  return new Blob([x+'</Workbook>\n'],{type:'application/xml'})}

/* ---------- JSON ---------- */
function toJson(ts){const o={};ts.forEach(t=>{o[t.name]=t.rows.map(r=>{const x={};t.keys.forEach(k=>{const v=raw(r[k]);x[k]=v===''?null:typeof v==='number'&&!isFinite(v)?null:v});return x})});
  return new Blob([JSON.stringify(ts.length===1?o[ts[0].name]:o,null,1)],{type:'application/json'})}

/* ---------- HTML ---------- */
function toHtml(ts,title){const rtl=!en();
  let x=`<!doctype html><html lang="${rtl?'ar':'en'}" dir="${rtl?'rtl':'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${xe(title)}</title><style>body{font-family:Tahoma,"Segoe UI",Arial,sans-serif;margin:24px;color:#16202b;background:#fff}h1{font-size:20px;margin:0 0 4px;color:#0b3a6e}.d{color:#5b6875;font-size:13px;margin:0 0 18px}h2{font-size:16px;margin:22px 0 8px;color:#0063ad}table{border-collapse:collapse;width:100%;font-size:13px}caption{display:none}th{background:#0063ad;color:#fff;font-weight:700;position:sticky;top:0}th,td{border:1px solid #c8d1dc;padding:5px 8px;text-align:start;vertical-align:top}tr:nth-child(even) td{background:#f3f6fa}td.n{text-align:center;font-variant-numeric:tabular-nums;white-space:nowrap}@media print{body{margin:0}th{position:static}tr{break-inside:avoid}}</style></head><body><h1>${xe(title)}</h1><p class="d">${xe(today())}</p>\n`;
  ts.forEach(t=>{x+=`<h2>${xe(t.name)}</h2>\n<table><caption>${xe(t.name)}</caption><thead><tr>${t.keys.map(k=>`<th>${xe(k)}</th>`).join('')}</tr></thead><tbody>\n`;
    t.rows.forEach(r=>{x+='<tr>'+t.keys.map(k=>{const v=raw(r[k]);return `<td${isNum(v)?' class="n"':''}>${xe(txt(v)).replace(/\r\n|\n|\r/g,'<br>')}</td>`}).join('')+'</tr>\n'});
    x+='</tbody></table>\n'});
  return new Blob([x+'</body></html>\n'],{type:'text/html;charset=utf-8'})}

/* ---------- Markdown ---------- */
function toMd(ts,title){const c=v=>txt(v).replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
  let x='# '+title+'\n\n'+today()+'\n';
  ts.forEach(t=>{x+='\n## '+t.name+'\n\n| '+t.keys.map(c).join(' | ')+' |\n|'+t.keys.map(()=>' --- ').join('|')+'|\n';t.rows.forEach(r=>{x+='| '+t.keys.map(k=>c(r[k])).join(' | ')+' |\n'})});
  return new Blob([x],{type:'text/markdown;charset=utf-8'})}

/* column widths that follow the length of the text, within limits, and add up to the given total */
function widths(t,total){const wt=t.keys.map(k=>Math.min(30,Math.max(4,String(k).length+1,...t.rows.slice(0,200).map(r=>Math.min(30,txt(r[k]).length)))));const sum=wt.reduce((a,b)=>a+b,0);return wt.map(w=>Math.floor(total*w/sum))}
/* ---------- Word (.docx) ---------- */
function toDocx(ts,title){const rtl=!en();const W='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const run=(s,o)=>{o=o||{};const sz=o.sz||18;const lines=String(s).split(/\r\n|\n|\r/);
    return `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${o.b?'<w:b/><w:bCs/>':''}${o.color?`<w:color w:val="${o.color}"/>`:''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${rtl?'<w:rtl/>':''}</w:rPr>${lines.map((l,i)=>(i?'<w:br/>':'')+`<w:t xml:space="preserve">${xe(l)}</w:t>`).join('')}</w:r>`};
  const par=(s,o)=>{o=o||{};return `<w:p><w:pPr>${rtl?'<w:bidi/>':''}<w:spacing w:before="${o.before||0}" w:after="${o.after||0}"/>${o.jc?`<w:jc w:val="${o.jc}"/>`:''}</w:pPr>${s===''?'':run(s,o)}</w:p>`};
  const bd=['top','left','bottom','right','insideH','insideV'].map(k=>`<w:${k} w:val="single" w:sz="4" w:space="0" w:color="C8D1DC"/>`).join('');
  let x=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>`+par(title,{b:1,sz:30,color:'0B3A6E',after:40})+par(today(),{sz:18,color:'5B6875',after:160});
  ts.forEach(t=>{const n=t.keys.length;const sz=n<=8?18:n<=14?16:n<=20?14:12;
    const cw=widths(t,15138);const tcw=i=>`<w:tcW w:w="${cw[i]}" w:type="dxa"/>`;
    x+=par(t.name,{b:1,sz:24,color:'0063AD',before:200,after:80})+`<w:tbl><w:tblPr>${rtl?'<w:bidiVisual/>':''}<w:tblW w:w="15138" w:type="dxa"/><w:tblBorders>${bd}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cw.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
    x+='<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>'+t.keys.map((k,i)=>`<w:tc><w:tcPr>${tcw(i)}<w:shd w:val="clear" w:color="auto" w:fill="0063AD"/></w:tcPr>${par(String(k),{b:1,sz,color:'FFFFFF',jc:'center'})}</w:tc>`).join('')+'</w:tr>';
    t.rows.forEach((r,ri)=>{x+='<w:tr><w:trPr><w:cantSplit/></w:trPr>'+t.keys.map((k,i)=>{const v=raw(r[k]);return `<w:tc><w:tcPr>${tcw(i)}${ri%2?'<w:shd w:val="clear" w:color="auto" w:fill="F3F6FA"/>':''}</w:tcPr>${par(txt(v),{sz,jc:isNum(v)?'center':''})}</w:tc>`}).join('')+'</w:tr>'});
    x+='</w:tbl>'});
  x+=`<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/>${rtl?'<w:bidi/>':''}</w:sectPr></w:body></w:document>`;
  const mt='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return new Blob([zipStore([
    ['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${mt}.main+xml"/></Types>`],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml',x]])],{type:mt})}

/* ---------- PowerPoint (.pptx): one table per slide, the header repeated on every slide ---------- */
const PPT_ROWS=12,PPT_MAX=1200;
const THEME='<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="4F81BD"/></a:accent1><a:accent2><a:srgbClr val="C0504D"/></a:accent2><a:accent3><a:srgbClr val="9BBB59"/></a:accent3><a:accent4><a:srgbClr val="8064A2"/></a:accent4><a:accent5><a:srgbClr val="4BACC6"/></a:accent5><a:accent6><a:srgbClr val="F79646"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="50000"/><a:satMod val="300000"/></a:schemeClr></a:gs><a:gs pos="35000"><a:schemeClr val="phClr"><a:tint val="37000"/><a:satMod val="300000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:tint val="15000"/><a:satMod val="350000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="16200000" scaled="1"/></a:gradFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="100000"/><a:shade val="100000"/><a:satMod val="130000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:tint val="50000"/><a:shade val="100000"/><a:satMod val="350000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="16200000" scaled="0"/></a:gradFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"><a:shade val="95000"/><a:satMod val="105000"/></a:schemeClr></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="25400" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="38100" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst><a:outerShdw blurRad="40000" dist="20000" dir="5400000" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="38000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad="40000" dist="23000" dir="5400000" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="35000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad="40000" dist="23000" dir="5400000" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="35000"/></a:srgbClr></a:outerShdw></a:effectLst><a:scene3d><a:camera prst="orthographicFront"><a:rot lat="0" lon="0" rev="0"/></a:camera><a:lightRig rig="threePt" dir="t"><a:rot lat="0" lon="0" rev="1200000"/></a:lightRig></a:scene3d><a:sp3d><a:bevelT w="63500" h="25400"/></a:sp3d></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="40000"/><a:satMod val="350000"/></a:schemeClr></a:gs><a:gs pos="40000"><a:schemeClr val="phClr"><a:tint val="45000"/><a:shade val="99000"/><a:satMod val="350000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:shade val="20000"/><a:satMod val="255000"/></a:schemeClr></a:gs></a:gsLst><a:path path="circle"><a:fillToRect l="50000" t="-80000" r="50000" b="180000"/></a:path></a:gradFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="80000"/><a:satMod val="300000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:shade val="30000"/><a:satMod val="200000"/></a:schemeClr></a:gs></a:gsLst><a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path></a:gradFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults><a:spDef><a:spPr/><a:bodyPr/><a:lstStyle/><a:style><a:lnRef idx="1"><a:schemeClr val="accent1"/></a:lnRef><a:fillRef idx="3"><a:schemeClr val="accent1"/></a:fillRef><a:effectRef idx="2"><a:schemeClr val="accent1"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="lt1"/></a:fontRef></a:style></a:spDef><a:lnDef><a:spPr/><a:bodyPr/><a:lstStyle/><a:style><a:lnRef idx="2"><a:schemeClr val="accent1"/></a:lnRef><a:fillRef idx="0"><a:schemeClr val="accent1"/></a:fillRef><a:effectRef idx="1"><a:schemeClr val="accent1"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="tx1"/></a:fontRef></a:style></a:lnDef></a:objectDefaults><a:extraClrSchemeLst/></a:theme>';
function toPptx(ts,title){const rtl=!en();
  const A='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const XH='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const CW=12192000,CH=6858000,MX=380000;
  const tree0='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const rp=(sz,o)=>`<a:rPr lang="${rtl?'ar-LY':'en-GB'}" sz="${sz}"${o&&o.b?' b="1"':''} dirty="0"><a:solidFill><a:srgbClr val="${(o&&o.color)||'16202B'}"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr>`;
  const box=(id,x,y,w,h,s,sz,o)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="${(o&&o.algn)||(rtl?'r':'l')}" rtl="${rtl?1:0}"/><a:r>${rp(sz,o)}<a:t>${xe(s)}</a:t></a:r></a:p></p:txBody></p:sp>`;
  const ln=k=>`<a:${k} w="6350"><a:solidFill><a:srgbClr val="C8D1DC"/></a:solidFill></a:${k}>`;
  const tc=(s,sz,o)=>`<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${o.algn}" rtl="${rtl?1:0}"/>${s===''?`<a:endParaRPr lang="en-GB" sz="${sz}"/>`:`<a:r>${rp(sz,o)}<a:t>${xe(s)}</a:t></a:r>`}</a:p></a:txBody><a:tcPr marL="45720" marR="45720" marT="27432" marB="27432" anchor="ctr">${ln('lnL')}${ln('lnR')}${ln('lnT')}${ln('lnB')}${o.fill?`<a:solidFill><a:srgbClr val="${o.fill}"/></a:solidFill>`:'<a:noFill/>'}</a:tcPr></a:tc>`;
  const slides=[];let cut=false;
  const slide=inner=>slides.push(`${XH}<p:sld ${A}><p:cSld><p:spTree>${tree0}${inner}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
  slide(`<p:sp><p:nvSpPr><p:cNvPr id="2" name="Band"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="2500000"/><a:ext cx="${CW}" cy="1900000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="0B3A6E"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`+
    box(3,MX,2650000,CW-2*MX,1000000,title,3200,{b:1,color:'FFFFFF',algn:'ctr'})+box(4,MX,3650000,CW-2*MX,500000,today()+' · '+ts.map(t=>t.name).join(' · ').slice(0,140),1400,{color:'D7E3F1',algn:'ctr'}));
  ts.forEach(t=>{const n=t.keys.length;const sz=n<=6?1200:n<=9?1050:n<=13?900:n<=18?750:650;
    const rows=t.rows.slice(0,PPT_MAX);if(rows.length<t.rows.length)cut=true;
        /* the columns are laid out from the right by hand: the table's own right-to-left flag is not honoured everywhere */
    const TW=CW-2*MX;const keys=rtl?t.keys.slice().reverse():t.keys;const cw=widths({keys,rows},TW);
    const pages=Math.max(1,Math.ceil(rows.length/PPT_ROWS));
    for(let p=0;p<pages;p++){const part=rows.slice(p*PPT_ROWS,(p+1)*PPT_ROWS);
      const head='<a:tr h="420000">'+keys.map(k=>tc(String(k),sz,{b:1,color:'FFFFFF',fill:'0063AD',algn:'ctr'})).join('')+'</a:tr>';
      const body=part.map((r,i)=>'<a:tr h="400000">'+keys.map(k=>{const v=raw(r[k]);return tc(txt(v).replace(/[\r\n]+/g,' ').slice(0,160),sz,{algn:isNum(v)?'ctr':(rtl?'r':'l'),fill:i%2?'F3F6FA':''})}).join('')+'</a:tr>').join('');
      slide(box(2,MX,260000,CW-2*MX,520000,t.name,2000,{b:1,color:'0B3A6E'})+
        `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="3" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${MX}" y="900000"/><a:ext cx="${TW}" cy="${420000+400000*part.length}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${cw.map(w=>`<a:gridCol w="${w}"/>`).join('')}</a:tblGrid>${head}${body}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`+
        box(4,MX,6400000,CW-2*MX,300000,(pages>1?(p+1)+' / '+pages+' · ':'')+today(),1000,{color:'5B6875',algn:'ctr'}))}});
  const n=slides.length;
  const lvl=sz=>`<a:lvl1pPr algn="${rtl?'r':'l'}" rtl="${rtl?1:0}"><a:defRPr sz="${sz}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr>`;
  const files=[
    ['[Content_Types].xml',`${XH}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides.map((_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`],
    ['_rels/.rels',`${XH}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/></Relationships>`],
    ['ppt/presentation.xml',`${XH}<p:presentation ${A}${rtl?' rtl="1"':''} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${CW}" cy="${CH}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr>${lvl(1800)}</p:defaultTextStyle></p:presentation>`],
    ['ppt/_rels/presentation.xml.rels',`${XH}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideMaster" Target="slideMasters/slideMaster1.xml"/>${slides.map((_,i)=>`<Relationship Id="rId${i+2}" Type="${REL}/slide" Target="slides/slide${i+1}.xml"/>`).join('')}<Relationship Id="rId${n+2}" Type="${REL}/theme" Target="theme/theme1.xml"/></Relationships>`],
    ['ppt/slideMasters/slideMaster1.xml',`${XH}<p:sldMaster ${A}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${tree0}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${lvl(3200)}</p:titleStyle><p:bodyStyle>${lvl(1800)}</p:bodyStyle><p:otherStyle>${lvl(1800)}</p:otherStyle></p:txStyles></p:sldMaster>`],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels',`${XH}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${REL}/theme" Target="../theme/theme1.xml"/></Relationships>`],
    ['ppt/slideLayouts/slideLayout1.xml',`${XH}<p:sldLayout ${A} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${tree0}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels',`${XH}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`],
    ['ppt/theme/theme1.xml',XH+THEME]];
  slides.forEach((s,i)=>{files.push([`ppt/slides/slide${i+1}.xml`,s],[`ppt/slides/_rels/slide${i+1}.xml.rels`,`${XH}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`])});
  return {blob:new Blob([zipStore(files)],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),cut}}

/* ---------- PDF (A4 landscape) ----------
   The pages are drawn on a canvas by the browser, so Arabic is joined and ordered exactly as on screen, then each page
   is stored as one JPEG inside a small PDF. The text of such a PDF cannot be selected; Word and HTML keep it as text. */
const PDF_MAX_PAGES=300;
async function toPdf(ts,title,onPage){const rtl=!en();
  const PW=841.89,PH=595.28,K=2,W=Math.round(PW*K),H=Math.round(PH*K),M=30*K;
  let fam='Tahoma, Arial, sans-serif';try{fam=getComputedStyle(document.body).fontFamily||fam}catch(e){}
  try{if(document.fonts&&document.fonts.ready)await document.fonts.ready}catch(e){}
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
  const font=(px,b)=>{g.font=(b?'700 ':'400 ')+px+'px '+fam};
  const jpegs=[];let cut=false;
  const flush=()=>new Promise((res,rej)=>cv.toBlob(async b=>{if(!b)return rej(new Error('pdf'));jpegs.push(new Uint8Array(await b.arrayBuffer()));if(onPage)onPage(jpegs.length);res()},'image/jpeg',0.86));
  const wrap=(s,w,max)=>{const out=[];const words=String(s).replace(/[\r\n]+/g,' ').split(' ');let line='';
    for(let wd of words){const t=line?line+' '+wd:wd;if(g.measureText(t).width<=w){line=t;continue}
      if(line){out.push(line);line=''}
      while(g.measureText(wd).width>w&&wd.length>1){let n=wd.length;while(n>1&&g.measureText(wd.slice(0,n)).width>w)n--;out.push(wd.slice(0,n));wd=wd.slice(n)}
      line=wd}
    if(line)out.push(line);
    if(out.length>max){out.length=max;let l=out[max-1];while(l.length>1&&g.measureText(l+'…').width>w)l=l.slice(0,-1);out[max-1]=l+'…'}
    return out.length?out:['']};
  let pageNo=0;const pagesOf=[];
  const start=(sub)=>{g.setTransform(1,0,0,1,0,0);g.fillStyle='#fff';g.fillRect(0,0,W,H);g.direction=rtl?'rtl':'ltr';g.textBaseline='middle';
    g.fillStyle='#0b3a6e';font(15*K,1);g.textAlign=rtl?'right':'left';g.fillText(title,rtl?W-M:M,M+8*K,W-2*M-140*K);
    g.fillStyle='#5b6875';font(9.5*K,0);g.textAlign=rtl?'left':'right';g.fillText(today(),rtl?M:W-M,M+8*K);
    g.fillStyle='#0063ad';font(11.5*K,1);g.textAlign=rtl?'right':'left';g.fillText(sub,rtl?W-M:M,M+27*K,W-2*M);
    g.fillStyle='#0063ad';g.fillRect(M,M+38*K,W-2*M,1.2*K);pageNo++};
  const foot=()=>{g.fillStyle='#5b6875';font(8.5*K,0);g.textAlign='center';g.direction='ltr';g.fillText(String(pageNo),W/2,H-M+10*K);g.direction=rtl?'rtl':'ltr'};
  for(const t of ts){const n=t.keys.length;const fs=(n<=8?10:n<=12?9:n<=17?8:n<=24?7:6)*K;const pad=4*K,lh=fs*1.45;
    const TW=W-2*M;
    /* column widths: the widest text of the header and a sample of rows, within limits, scaled to the page */
    font(fs,1);const hw=t.keys.map(k=>g.measureText(String(k)).width);font(fs,0);
    const sample=t.rows.slice(0,400);const want=t.keys.map((k,i)=>{let w=hw[i];for(const r of sample){const x=g.measureText(txt(r[k]).slice(0,60)).width;if(x>w)w=x}return Math.min(Math.max(w,fs*2.2),TW*0.32)+2*pad});
    const sum=want.reduce((a,b)=>a+b,0);const cw=want.map(w=>w*TW/sum);
    const cx=[];let acc=0;cw.forEach(w=>{cx.push(acc);acc+=w});const left=i=>rtl?M+TW-cx[i]-cw[i]:M+cx[i];
    const cell=(i,y,h,lines,o)=>{const x=left(i);if(o.fill){g.fillStyle=o.fill;g.fillRect(x,y,cw[i],h)}
      g.strokeStyle='#c8d1dc';g.lineWidth=0.6*K;g.strokeRect(x,y,cw[i],h);g.fillStyle=o.color||'#16202b';
      const top=y+(h-lines.length*lh)/2+lh/2;
      lines.forEach((l,j)=>{if(o.center){g.textAlign='center';g.fillText(l,x+cw[i]/2,top+j*lh)}else{g.textAlign=rtl?'right':'left';g.fillText(l,rtl?x+cw[i]-pad:x+pad,top+j*lh)}})};
    const header=y=>{font(fs,1);const ls=t.keys.map((k,i)=>wrap(String(k),cw[i]-2*pad,3));const h=Math.max(...ls.map(l=>l.length))*lh+2*pad;
      t.keys.forEach((k,i)=>cell(i,y,h,ls[i],{fill:'#0063ad',color:'#fff',center:true}));font(fs,0);return h};
    const top=M+46*K,bottom=H-M-6*K;
    start(t.name);let y=top+header(top);let odd=false;
    if(!t.rows.length){font(fs,0);g.fillStyle='#5b6875';g.textAlign='center';g.fillText(T('لا توجد بيانات','No data'),W/2,y+20*K)}
    for(const r of t.rows){font(fs,0);const vals=t.keys.map(k=>raw(r[k]));const ls=vals.map((v,i)=>wrap(txt(v),cw[i]-2*pad,4));const h=Math.max(...ls.map(l=>l.length))*lh+2*pad*0.8;
      if(y+h>bottom){foot();await flush();if(jpegs.length>=PDF_MAX_PAGES){cut=true;break}start(t.name);y=top+header(top);odd=false}
      vals.forEach((v,i)=>cell(i,y,h,ls[i],{fill:odd?'#f3f6fa':'',center:isNum(v)}));y+=h;odd=!odd}
    if(cut)break;foot();await flush();pagesOf.push(pageNo)}
  /* the PDF file: catalog, page tree, then for every page its dictionary, content stream and image */
  const parts=[];let off=0;const xref=[];const put=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);off+=b.length};
  const obj=(n,s)=>{xref[n]=off;put(n+' 0 obj\n'+s+'\nendobj\n')};
  const N=jpegs.length;put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Count '+N+' /Kids ['+jpegs.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
  jpegs.forEach((j,i)=>{const p=3+i*3;const c='q '+PW+' 0 0 '+PH+' 0 0 cm /Im0 Do Q';
    obj(p,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+PW+' '+PH+'] /Resources << /XObject << /Im0 '+(p+2)+' 0 R >> >> /Contents '+(p+1)+' 0 R >>');
    obj(p+1,'<< /Length '+c.length+' >>\nstream\n'+c+'\nendstream');
    xref[p+2]=off;put((p+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+j.length+' >>\nstream\n');put(j);put('\nendstream\nendobj\n')});
  const total=3+N*3;const at=off;
  put('xref\n0 '+total+'\n0000000000 65535 f \n'+Array.from({length:total-1},(_,i)=>String(xref[i+1]).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+total+' /Root 1 0 R >>\nstartxref\n'+at+'\n%%EOF\n');
  return {blob:new Blob(parts,{type:'application/pdf'}),cut,pages:N}}

/* ---------- the list of types ---------- */
const FORMATS=[
  {k:'xlsx',ext:'XLSX',c:'#1d7044',n:['Excel','Excel'],d:['مصنف Excel الحديث، ورقة لكل جدول','Excel workbook, one sheet per table']},
  {k:'xls',ext:'XLS',c:'#1d7044',n:['Excel 97-2003','Excel 97-2003'],d:['للإصدارات القديمة من Excel و WPS','For older Excel and WPS versions']},
  {k:'ods',ext:'ODS',c:'#2a78d6',n:['OpenDocument','OpenDocument'],d:['LibreOffice و OpenOffice و WPS','LibreOffice, OpenOffice and WPS']},
  {k:'csv',ext:'CSV',c:'#5b6875',n:['CSV','CSV'],d:['نص مفصول بفواصل (UTF-8)، ملف لكل جدول','Comma separated (UTF-8), one file per table']},
  {k:'txt',ext:'TXT',c:'#5b6875',n:['نص Unicode','Unicode text'],d:['أعمدة مفصولة بـ Tab، يفتح في Excel مباشرة','Tab separated, opens directly in Excel']},
  {k:'pdf',ext:'PDF',c:'#c8322b',n:['PDF','PDF'],d:['جاهز للطباعة والإرسال، A4 أفقي','Ready to print and send, A4 landscape']},
  {k:'docx',ext:'DOCX',c:'#2b579a',n:['Word','Word'],d:['مستند Word بجداول قابلة للتعديل','Word document with editable tables']},
  {k:'pptx',ext:'PPTX',c:'#c9512c',n:['PowerPoint','PowerPoint'],d:['عرض تقديمي، جدول في كل شريحة','Presentation, one table per slide']},
  {k:'html',ext:'HTML',c:'#b8651b',n:['صفحة ويب','Web page'],d:['تُفتح في أي متصفح','Opens in any browser']},
  {k:'json',ext:'JSON',c:'#6b4fb3',n:['JSON','JSON'],d:['للمبرمجين وربط الأنظمة','For developers and integrations']},
  {k:'xml',ext:'XML',c:'#6b4fb3',n:['XML','XML'],d:['Excel 2003 XML، يفتح في Excel','Excel 2003 XML, opens in Excel']},
  {k:'md',ext:'MD',c:'#5b6875',n:['Markdown','Markdown'],d:['جداول نصية للتوثيق','Text tables for documentation']}];
async function build(k,sheets,filename,onPage){const ts=tables(sheets);const base=baseOf(filename);const title=base.replace(/-\d{4}-\d{2}-\d{2}$/,'').replace(/-/g,' ');
  switch(k){
    case 'xlsx':return {blob:buildXlsx(sheets.map(([n,r])=>[n,r&&r.length?r:[{'':T('لا توجد بيانات','No data')}]])),filename:base+'.xlsx'};
    case 'xls':return {blob:toXls(ts),filename:base+'.xls',cut:ts.some(t=>t.rows.length>65535||t.keys.length>256)};
    case 'ods':return {blob:toOds(ts),filename:base+'.ods'};
    case 'csv':return perTable(ts,base,'csv','text/csv;charset=utf-8',toCsv);
    case 'txt':return perTable(ts,base,'txt','text/plain;charset=utf-16le',t=>utf16(toTsv(t)));
    case 'pdf':{const r=await toPdf(ts,title,onPage);return {blob:r.blob,filename:base+'.pdf',cut:r.cut,pages:r.pages}}
    case 'docx':return {blob:toDocx(ts,title),filename:base+'.docx'};
    case 'pptx':{const r=toPptx(ts,title);return {blob:r.blob,filename:base+'.pptx',cut:r.cut}}
    case 'html':return {blob:toHtml(ts,title),filename:base+'.html'};
    case 'json':return {blob:toJson(ts),filename:base+'.json'};
    case 'xml':return {blob:toXml(ts),filename:base+'.xml'};
    case 'md':return {blob:toMd(ts,title),filename:base+'.md'}}
  throw new Error('format')}

/* ---------- dialog ---------- */
const ICON='<svg class="fx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 3h7l4 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M15 3v4h4"/><path d="M4 8v11a2 2 0 0 0 2 2h9"/></svg>';
let dl=null,PEND=null,IMPT=null,BUSY=false;
function dialog(){if(dl&&document.body.contains(dl))return dl;dl=document.createElement('dialog');dl.id='fx-dlg';dl.className='bi-dlg fx-dlg';dl.setAttribute('aria-labelledby','fx-title');document.body.appendChild(dl);
  dl.addEventListener('click',e=>{if(e.target===dl&&!BUSY)dl.close()});dl.addEventListener('cancel',e=>{if(BUSY)e.preventDefault()});return dl}
function show(title,sub,body,foot){const d=dialog();
  d.innerHTML=`<div class="m-head"><span class="bi-badge fx-badge">${ICON}</span><div><h3 id="fx-title">${esc(title)}</h3>${sub?`<p class="muted bi-sub">${esc(sub)}</p>`:''}</div><button type="button" class="iconbtn" data-fx="close" style="margin-inline-start:auto" aria-label="${esc(T('إغلاق','Close'))}">${I.close}</button></div><div class="m-body">${body}</div><div class="m-foot">${foot}</div>`;
  if(!d.open)d.showModal()}
const fmt=n=>{try{return Number(n).toLocaleString('en-US')}catch(e){return String(n)}};
function exportDialog(sheets,filename){const ts=tables(sheets);
  if(!ts.length||!ts.some(t=>t.rows.length)){toast(T('لا توجد بيانات للتصدير','Nothing to export'));return}
  PEND={sheets,filename};const rows=ts.reduce((s,t)=>s+t.rows.length,0);
  const body=`<div class="fx-grid" role="list">${FORMATS.map(f=>`<button type="button" class="fx-card" role="listitem" data-fx="go" data-k="${f.k}"><span class="fx-ext" style="--fx-c:${f.c}">${f.ext}</span><span class="fx-tx"><b>${esc(T(f.n[0],f.n[1]))}</b><small>${esc(T(f.d[0],f.d[1]))}</small></span></button>`).join('')}</div>
   <p class="muted bi-note" id="fx-msg" role="status" aria-live="polite">${esc(T('اختر الصيغة فيبدأ التنزيل مباشرة. البيانات داخلية: لا تشاركها خارج الشركة دون إذن.','Pick a type and the download starts. Internal data: do not share it outside the company without permission.'))}</p>`;
  show(T('تصدير بصيغة أخرى','Export in another format'),baseOf(filename)+' · '+fmt(ts.length)+' '+T(ts.length>2&&ts.length<11?'جداول':'جدول','table(s)')+' · '+fmt(rows)+' '+T('صف','rows'),body,
    `<button type="button" class="btn" data-fx="close" style="margin-inline-start:auto">${esc(T('إلغاء','Cancel'))}</button>`)}
function importDialog(target){IMPT=target;
  const G=[[T('جداول البيانات','Spreadsheets'),'Excel (xlsx · xlsm · xlsb · xls · xlt) · WPS (et · ett) · OpenDocument (ods · ots · fods) · dBase (dbf)'],
    [T('نصوص','Text'),'CSV · TSV · TXT · Markdown (md)'+T(' بترميز UTF-8 أو UTF-16 أو Windows-1256',' in UTF-8, UTF-16 or Windows-1256')],
    [T('مستندات وعروض','Documents and slides'),T('الجداول داخل Word (docx) و PowerPoint (pptx) و OpenDocument (odt · odp) و RTF','Tables inside Word (docx), PowerPoint (pptx), OpenDocument (odt · odp) and RTF')],
    [T('PDF وصور','PDF and pictures'),T('PDF مطبوع أو ممسوح ضوئيًا · JPG · PNG · WEBP · BMP · GIF (مع نافذة مراجعة)','Printed or scanned PDF · JPG · PNG · WEBP · BMP · GIF (with a review window)')],
    [T('ويب وأنظمة','Web and systems'),'HTML · XML · JSON'],
    [T('ملفات مضغوطة','Archives'),T('ZIP أو GZ يحتوي أيًّا من الصيغ السابقة','ZIP or GZ holding any of the types above')]];
  const body=`<ul class="fx-list">${G.map(([h,d])=>`<li><b>${esc(h)}</b><span dir="auto">${esc(d)}</span></li>`).join('')}</ul>
   <p class="muted bi-note">${esc(T('تُعرف الصيغة من محتوى الملف لا من امتداده، وتُعرض نتيجة القراءة قبل الحفظ.','The type is recognised from the content of the file, not its extension, and the result is shown before anything is saved.'))}</p>`;
  show(T('استيراد من أي صيغة','Import from any format'),T('كل الصيغ التي يقرؤها زر الاستيراد','Every type the import button reads'),body,
    `<button type="button" class="btn primary" data-fx="pick">${I.up}${esc(T('اختيار ملف','Choose file'))}</button><button type="button" class="btn" data-fx="close" style="margin-inline-start:auto">${esc(T('إلغاء','Cancel'))}</button>`)}

let ARM=0;
document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest&&e.target.closest('[data-bi-done]'))ARM=0},true);
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-fx]');if(!b)return;const k=b.dataset.fx;
  if(k==='close'){if(!BUSY)dialog().close();return}
  if(k==='exp'){const src=document.getElementById(b.dataset.fxFor);if(!src)return;ARM=Date.now();src.click();return}
  if(k==='imp'){const src=document.getElementById(b.dataset.fxFor);if(!src)return;const inp=src.matches('input[type=file]')?src:src.querySelector('input[type=file]');importDialog(inp||src);return}
  if(k==='pick'&&IMPT){const t=IMPT;dialog().close();if(t.isConnected===false){toast(T('أعد فتح الصفحة ثم حاول مرة أخرى','Reopen the page and try again'));return}t.click();return}
  if(k==='go'&&PEND&&!BUSY){const p=PEND,d=dialog(),msg=d.querySelector('#fx-msg');BUSY=true;d.querySelectorAll('.fx-card').forEach(x=>x.disabled=true);b.classList.add('busy');
    const say=s=>{if(msg)msg.textContent=s};say(T('جارٍ تجهيز الملف…','Preparing the file…'));
    try{await new Promise(r=>setTimeout(r,30));
      const r=await build(b.dataset.k,p.sheets,p.filename,n=>say(T('جارٍ تجهيز الملف… صفحة ','Preparing the file… page ')+n));
      if(!S.downloads){toast(T('التنزيل غير متاح في هذا العرض','Download is not available in this view'));return}
      await S.downloads.save({filename:r.filename,data:r.blob});BUSY=false;d.close();
      toast(r.cut?T('تم تنزيل الملف، لكن هذه الصيغة لا تتسع لكل الصفوف: استخدم Excel للنسخة الكاملة','File downloaded, but this type cannot hold every row: use Excel for the full copy'):T('تم تنزيل الملف','File downloaded'))}
    catch(err){console.error(err);say(T('تعذّر تجهيز الملف بهذه الصيغة. جرّب صيغة أخرى.','Could not prepare the file in this type. Try another one.'));toast(T('تعذّر تجهيز الملف','Could not prepare the file'))}
    finally{BUSY=false;if(d.open){d.querySelectorAll('.fx-card').forEach(x=>x.disabled=false);b.classList.remove('busy')}}}
});

/* ---------- route saveXlsx while the «other formats» button is armed ---------- */
const __save=saveXlsx;
saveXlsx=async function(sheets,filename){if(ARM&&Date.now()-ARM<4000){ARM=0;exportDialog(sheets,filename);return}return __save.apply(this,arguments)};

/* ---------- a third button in every Excel / Power BI group ---------- */
function decorate(){document.querySelectorAll('.bi-grp:not([data-fx-done])').forEach(g=>{const p=g.querySelector('.bi-btn[data-bi]');if(!p)return;g.dataset.fxDone='1';
  const exp=p.dataset.bi==='exp';const b=document.createElement('button');b.type='button';b.className='btn bi-btn fx-btn'+(p.classList.contains('sm')?' sm':'')+(p.classList.contains('bi-on-primary')?' bi-on-primary':'');
  b.dataset.fx=exp?'exp':'imp';b.dataset.fxFor=p.dataset.biFor;
  const lab=exp?T('تصدير بصيغة أخرى: PDF و Word و PowerPoint و CSV وغيرها','Export in another format: PDF, Word, PowerPoint, CSV and more'):T('كل صيغ الملفات المقبولة في الاستيراد','Every file type the import accepts');
  b.title=lab;b.setAttribute('aria-label',lab);b.innerHTML=ICON+`<span class="bi-lbl">${esc(exp?T('صيغ أخرى','More formats'):T('كل الصيغ','All formats'))}</span>`;g.appendChild(b)})}
let q=0;new MutationObserver(()=>{if(q)return;q=requestAnimationFrame(()=>{q=0;try{decorate()}catch(e){}})}).observe(document.body,{childList:true,subtree:true});
if(window.I18N&&I18N.add)I18N.add({'صيغ أخرى':'More formats','كل الصيغ':'All formats','استيراد من ملف':'Import from a file','اختيار ملف':'Choose file',
  'فترات التنبيه والقوائم المستخدمة في النماذج، واستيراد البيانات وتصديرها بكل صيغ الملفات.':'Alert periods and lists used in forms, and importing and exporting data in every file format.',
  'نسخة كاملة بكل الجداول: العقود (مع الحالة المحسوبة)، الكشوفات، الدفعات، التمديدات، المراسلات. اختر Excel أو Power BI، أو «صيغ أخرى» للتنزيل بصيغة PDF أو Word أو PowerPoint أو CSV أو ODS أو HTML أو JSON أو XML.':'A full copy with every table: contracts (with computed status), needs sheets, batches, extensions, letters. Choose Excel or Power BI, or «More formats» to download as PDF, Word, PowerPoint, CSV, ODS, HTML, JSON or XML.',
  'يقبل ملف سجل العقود بنفس أعمدة ورقة «العقود» القديمة، أو ملفًا مُصدَّرًا من هذه المنظومة. السجلات الموجودة بنفس رقم العقد والشركة تُحدَّث ولا تتكرر. يُقبل الملف بأي صيغة: Excel و WPS و OpenDocument و CSV و PDF والصور و Word و PowerPoint و dBase و XML و JSON والملفات المضغوطة ZIP.':'Accepts a contracts register with the same columns as the old «العقود» sheet, or a file exported from this system. Existing records with the same contract no. and company are updated, not duplicated. Any file type is accepted: Excel, WPS, OpenDocument, CSV, PDF, pictures, Word, PowerPoint, dBase, XML, JSON and ZIP archives.'});
decorate();
window.FileExport={FORMATS,build,exportDialog,importDialog,decorate,_:{tables,biffBook,cfb,toCsv,toTsv}};
})();
