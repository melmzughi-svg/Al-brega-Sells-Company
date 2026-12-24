/* Fake firebase-compat for browser tests. Data comes from window.__FAKE = {user:{email,displayName,emailVerified}, data:{col:{id:doc}}} */
(function(){
const F=window.__FAKE||{user:null,data:{}};
const DB={};for(const c in F.data){DB[c]=new Map(Object.entries(F.data[c]));}
const LIS=[];const log=[];window.__FBLOG=log;
/* F.hang=true holds every write like the real SDK does offline (resolves only on server ack); __fakeFlush(err) acknowledges or rejects them */
const HANG=[];const gate=run=>{if(!F.hang)return run();return new Promise((res,rej)=>HANG.push({res,rej,run}))};
window.__fakeFlush=async err=>{while(HANG.length){const h=HANG.shift();if(err){h.rej(Object.assign(new Error(err),{code:err}))}else{try{h.res(await h.run())}catch(e){h.rej(e)}}}};
window.__fakeHeld=()=>HANG.length;
function clone(x){return x==null?x:JSON.parse(JSON.stringify(x))}
function col(c){if(!DB[c])DB[c]=new Map();return DB[c]}
function emitAll(c){LIS.filter(l=>l.col===c).forEach(l=>{try{l.fire()}catch(e){console.error(e)}})}
function docSnap(c,id){const d=col(c).get(id);return {id,exists:!!d,data:()=>clone(d),metadata:{hasPendingWrites:false,fromCache:false},ref:docRef(c,id)}}
function match(d,f,op,v){const x=d?d[f]:undefined;if(op==='==')return x===v;if(op==='!=')return x!==v;if(op==='array-contains')return Array.isArray(x)&&x.includes(v);if(op==='in')return v.includes(x);if(op==='>=')return x>=v;if(op==='<=')return x<=v;if(op==='>')return x>v;if(op==='<')return x<v;return true}
function query(c,filters,order,lim){
  let rows=[...col(c).entries()].filter(([id,d])=>filters.every(([f,op,v])=>match(d,f,op,v)));
  if(order){const [f,dir]=order;rows.sort((a,b)=>{const x=a[1][f],y=b[1][f];return (x>y?1:x<y?-1:0)*(dir==='desc'?-1:1)})}
  if(lim)rows=rows.slice(0,lim);
  const docs=rows.map(([id])=>docSnap(c,id));
  return {docs,size:docs.length,empty:!docs.length,forEach:f=>docs.forEach(f),docChanges:()=>docs.map(doc=>({type:'added',doc,oldIndex:-1,newIndex:0})),metadata:{hasPendingWrites:false,fromCache:false}}
}
function docRef(c,id){return {id,path:c+'/'+id,
  get:async o=>{if(o&&o.source)log.push(['get-src',c,id,o.source]);const f=F.fail&&F.fail[c];if(f&&f.n>0){f.n--;log.push(['get-fail',c,id,f.code]);throw Object.assign(new Error(f.code),{code:f.code})}return docSnap(c,id)},
  set:(d,o)=>gate(async()=>{log.push(['set',c,id,clone(d)]);if(o&&o.merge){col(c).set(id,Object.assign({},col(c).get(id)||{},clone(d)))}else col(c).set(id,clone(d));emitAll(c)}),
  update:d=>gate(async()=>{log.push(['update',c,id,clone(d)]);if(!col(c).has(id))throw Object.assign(new Error('not-found'),{code:'not-found'});col(c).set(id,Object.assign({},col(c).get(id),clone(d)));emitAll(c)}),
  delete:()=>gate(async()=>{log.push(['delete',c,id]);col(c).delete(id);emitAll(c)}),
  onSnapshot:(cb,err)=>{const l={col:c,fire:()=>cb(docSnap(c,id))};LIS.push(l);setTimeout(l.fire,0);return()=>{const i=LIS.indexOf(l);if(i>=0)LIS.splice(i,1)}},
  collection:sub=>colRef(c+'/'+id+'/'+sub)}}
function colRef(c,filters=[],order=null,lim=0){return {path:c,
  doc:id=>docRef(c,id||('auto'+Math.random().toString(36).slice(2,10))),
  add:async d=>{const id='auto'+Math.random().toString(36).slice(2,10);await docRef(c,id).set(d);return docRef(c,id)},
  where:(f,op,v)=>colRef(c,filters.concat([[f,op,v]]),order,lim),
  orderBy:(f,dir)=>colRef(c,filters,[f,dir||'asc'],lim),
  limit:n=>colRef(c,filters,order,n),
  get:async()=>{const f=F.fail&&F.fail[c];if(f&&f.col&&f.n>0){f.n--;log.push(['get-fail',c,'*',f.code]);throw Object.assign(new Error(f.code),{code:f.code})}return query(c,filters,order,lim)},
  onSnapshot:(cb,err)=>{const l={col:c,fire:()=>cb(query(c,filters,order,lim))};LIS.push(l);setTimeout(l.fire,0);return()=>{const i=LIS.indexOf(l);if(i>=0)LIS.splice(i,1)}}}}
const FS={collection:colRef,doc:p=>{const [c,id]=p.split('/');return docRef(c,id)},enablePersistence:async()=>{},terminate:async()=>{log.push(['terminate'])},clearPersistence:async()=>{log.push(['clearPersistence']);try{sessionStorage.setItem('fake_cleared','1')}catch(e){}},waitForPendingWrites:()=>new Promise(r=>{const t=()=>HANG.length?setTimeout(t,50):r();t()}),
  runTransaction:async fn=>{const ops=[];const r=await fn({get:ref=>ref.get(),set:(ref,d,o)=>{ops.push(()=>ref.set(d,o))},update:(ref,d)=>{ops.push(()=>ref.update(d))},delete:ref=>{ops.push(()=>ref.delete())}});for(const o of ops)await o();return r},
  batch:()=>{const ops=[];return {set:(r,d,o)=>ops.push(()=>r.set(d,o)),update:(r,d)=>ops.push(()=>r.update(d)),delete:r=>ops.push(()=>r.delete()),commit:async()=>{for(const o of ops)await o()}}}};
let authCbs=[];let USER=F.user?Object.assign({emailVerified:true,sendEmailVerification:async()=>{log.push(['verify'])},reload:async()=>{},updateProfile:async()=>{},updatePassword:async pw=>{log.push(['updatePassword',pw.length])},getIdToken:async force=>{if(force)log.push(['token-refresh']);return 'tok'},reauthenticateWithCredential:async()=>{log.push(['reauth'])},reauthenticateWithPopup:async p=>{log.push(['reauth-popup',p&&p.providerId])},metadata:{lastSignInTime:new Date().toISOString()}},F.user):null;
const AUTH={get currentUser(){return USER},onAuthStateChanged:cb=>{authCbs.push(cb);setTimeout(()=>cb(USER),0);return()=>{}},
  signOut:async()=>{USER=null;log.push(['signOut']);try{sessionStorage.setItem('fake_signout','1')}catch(e){}authCbs.forEach(cb=>cb(null))},
  signInWithEmailAndPassword:async(e,p)=>{log.push(['signIn',e]);return {user:USER}},
  createUserWithEmailAndPassword:async(e,p)=>{log.push(['register',e]);return {user:USER}},
  sendPasswordResetEmail:async e=>{log.push(['reset',e])},
  signInWithPopup:async p=>{log.push(['popup',p&&p.providerId]);try{sessionStorage.setItem('fake_popup',p&&p.providerId)}catch(e){}if(USER){USER.emailVerified=true;USER.providerData=[{providerId:'google.com'}]}return {user:USER}},
  signInWithRedirect:async p=>{log.push(['redirect',p&&p.providerId])}};
/* a named app (initializeApp(cfg,name)) gets its own auth: the admin's user-name account form creates accounts there. F.taken lists e-mails already registered */
function secondApp(name){const A2={setPersistence:async p=>{log.push(['persist2',p])},signOut:async()=>{log.push(['signOut2'])},
  createUserWithEmailAndPassword:async(e,p)=>{if((F.taken||[]).includes(e))throw Object.assign(new Error('taken'),{code:'auth/email-already-in-use'});log.push(['create2',e,p.length]);return {user:{uid:'uid-'+e.split('@')[0],email:e,updateProfile:async o=>{log.push(['profile2',o&&o.displayName])}}}}};
  return {name,auth:()=>A2,delete:async()=>{log.push(['app-delete',name])}}}
window.firebase={initializeApp:(c,name)=>name?secondApp(name):({}),auth:Object.assign(()=>AUTH,{Auth:{Persistence:{NONE:'none',LOCAL:'local',SESSION:'session'}}}),firestore:Object.assign(()=>FS,{FieldValue:{serverTimestamp:()=>new Date().toISOString(),arrayUnion:(...a)=>a,delete:()=>null}})};
window.firebase.auth.EmailAuthProvider={credential:(e,p)=>({e,p})};
window.firebase.auth.GoogleAuthProvider=function(){this.providerId='google.com';this.setCustomParameters=()=>this};
window.__FAKEDB=DB;
})();
