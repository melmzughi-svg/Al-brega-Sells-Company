/* ===== Printing the whole screen, not only what fits in the window =====
   Every dashboard prints through window.print() (its own «طباعة» button, Ctrl+P, or the command palette).
   On screen the panels live inside scroll boxes sized to the window, and the analysis overlay is a modal
   <dialog> in the browser's top layer, which the browser lays out at the window height: printed as is,
   only the first screenful reached the paper. Just before printing this file:
     1. turns an open modal dialog into a normal one for the duration of the print (its own 'close'
        listeners are not told, so nothing is cleared), so it can flow over as many pages as it needs;
     2. marks every scroll box in the printed area that hides content, so print styles let it grow;
     3. switches to the light theme (paper is white), and puts everything back after printing. */
(function(){
"use strict";
const ROOT=document.documentElement;
let st=null;
/* a box that scrolls vertically and hides rows (tables, lists, the overlay body); ellipsis labels are left alone */
const scrolls=el=>{const s=getComputedStyle(el);return /(auto|scroll)/.test(s.overflowY)&&(el.scrollHeight>el.clientHeight+2||s.maxHeight!=='none')};
function before(){
  if(st)return;
  st={theme:ROOT.getAttribute('data-theme'),dlgs:[],marked:[]};
  ROOT.setAttribute('data-theme','light');ROOT.classList.add('printing');
  const modal=[...document.querySelectorAll('dialog[open]')].filter(d=>{try{return d.matches(':modal')}catch(e){return false}});
  const top=modal[modal.length-1]||null;
  modal.forEach(d=>{const f=document.activeElement&&d.contains(document.activeElement)?document.activeElement:null;
    d.__printSwap=(d.__printSwap||0)+1;d.close();d.show();st.dlgs.push({d,f})});
  if(top){top.classList.add('print-top');ROOT.classList.add('print-dlg')}
  const area=top||document.getElementById('view')||document.body;
  [area,...area.querySelectorAll('*')].forEach(el=>{if(el.tagName==='svg'||el.closest('svg'))return;if(scrolls(el)){el.classList.add('print-grow');st.marked.push(el)}});
}
function after(){
  if(!st)return;const s=st;st=null;
  s.marked.forEach(el=>el.classList.remove('print-grow'));
  ROOT.classList.remove('printing','print-dlg');
  if(s.theme==null)ROOT.removeAttribute('data-theme');else ROOT.setAttribute('data-theme',s.theme);
  s.dlgs.forEach(({d,f})=>{d.classList.remove('print-top');if(!d.open)return;d.__printSwap=(d.__printSwap||0)+1;d.close();try{d.showModal()}catch(e){d.show()}if(f&&f.isConnected){try{f.focus({preventScroll:true})}catch(e){}}});
}
/* the swap closes and re-opens the dialog: hide those two 'close' events from the dialog's own listeners */
window.addEventListener('close',e=>{const d=e.target;if(d&&d.__printSwap>0){d.__printSwap--;e.stopImmediatePropagation()}},true);
window.addEventListener('beforeprint',before);
window.addEventListener('afterprint',after);
window.__printPrep={before,after};
})();
