/* ---------- Edit goals, programs and records in Excel ----------
   Export writes three sheets (الأهداف، البرامج، السجلات) plus a short guide. Import reads the same file back:
   a row with an id updates that item, a row without an id adds a new one, and rows removed from the file are left
   untouched in the app (nothing is deleted by import). Every import is checked before it is applied, shows a summary
   to confirm, and takes a snapshot first on the phone. */
const XL_MODES={none:'متابعة فقط',sum:'تلقائي من الجلسات',measure:'قياس يدوي'};
const XL_STATUS={done:'منجزة',part:'جزئية',missed:'فاتتني',closed:'أُغلقت',open:'مفتوحة'};
const XL_SCHEDULE=['repeat','days','every','months','calendar','anchor','clock','offset','duration','grace','allow'];

function xlRev(map,v){v=String(v??'').trim();if(!v)return '';for(const [k,l] of Object.entries(map))if(l===v||k===v)return k;return null}
function xlDay(v){
 if(v instanceof Date&&!isNaN(v))return !v.getUTCHours()&&!v.getUTCMinutes()?v.toISOString().slice(0,10):iso(v);
 if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Date.UTC(1899,11,30)+v*86400000);return d.toISOString().slice(0,10)}
 v=String(v??'').trim();if(!v)return '';
 let m=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);if(m)return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
 m=v.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);if(m)return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
 return null}
function xlTime(v){
 if(v instanceof Date&&!isNaN(v))return String(v.getHours()).padStart(2,'0')+':'+String(v.getMinutes()).padStart(2,'0');
 if(typeof v==='number'&&v>=0&&v<1){const m=Math.round(v*1440);return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
 v=String(v??'').trim().replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));if(!v)return '';
 const m=v.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(ص|م|AM|PM|am|pm)?$/);if(!m)return null;
 let h=+m[1];const pm=/م|PM|pm/.test(m[3]||''),am=/ص|AM|am/.test(m[3]||'');if(pm&&h<12)h+=12;if(am&&h===12)h=0;
 return h<24&&+m[2]<60?String(h).padStart(2,'0')+':'+m[2]:null}
function xlNum(v){if(v===''||v==null)return '';const n=+String(v).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));return Number.isFinite(n)?n:null}
const xlYes=v=>/^(نعم|yes|true|1)$/i.test(String(v??'').trim());
function xlDays(v){const t=String(v??'').trim();if(!t)return [];const out=[];for(const w of t.split(/[،,]\s*/)){const i=weekdays.indexOf(w.trim());if(i<0)return null;out.push(i)}return [...new Set(out)].sort((a,b)=>a-b)}
const xlKindLabel=k=>(kinds[k||'']||kinds['']).label,xlKind=v=>{v=String(v??'').trim();if(!v)return '';for(const k of Object.keys(kinds))if(kinds[k].label===v||k===v)return k;return null};
const xlAnchorLabel=a=>a?'أذان '+prayers[a]:'ساعة محددة';
function xlAnchor(v){v=String(v??'').trim().replace(/^أذان\s*/,'');if(!v||v==='ساعة محددة')return '';return xlRev(prayers,v)}
function xlState(r){return r.done?'done':r.part?'part':r.missed?'missed':r.closed?'closed':'open'}

function exportSheets(){
 const goals=db.goals.map(g=>({'المعرف':g.id,'الاسم':g.name,'طريقة الحساب':XL_MODES[g.mode]||'','الوحدة':g.unit||'','قيمة البداية':g.base===''?'':g.base,'المستهدف':g.target===''?'':g.target,'من تاريخ':dmy(g.from),'الموعد':dmy(g.due)}));
 /* Current versions only: a program edited from the app keeps older versions for its history, which are not edited here. */
 const ps=db.ps.filter(p=>!p.replacedBy).map(p=>({'المعرف':p.id,'الاسم':p.name,'المجال':p.cat,'الهدف':db.goals.find(g=>g.id===p.goalId)?.name||'','التكرار':monthsOf(p)>1&&monthsOf(p)<12?'كل عدة شهور':freq[p.repeat],'الأيام':(p.days||[]).map(d=>weekdays[d]).join('، '),'كل كم يوم':p.repeat==='every'?p.every||2:'','كل كم شهر':monthsOf(p)>1&&monthsOf(p)<12?monthsOf(p):'','التقويم':p.calendar==='h'?'هجري':'ميلادي','التوقيت':xlAnchorLabel(p.anchor),'الساعة':p.anchor?'':p.clock,'دقائق من الأذان (سالب = قبل)':p.anchor?p.offset||0:'','المدة بالدقائق':p.duration||'','طريقة القياس':xlKindLabel(p.kind),'المستهدف لكل جلسة':p.target||'','الحد الأدنى':p.mini||'','الخطوات (كل خطوة في سطر)':p.steps.join('\n'),'يبدأ':dmy(p.start),'ينتهي':dmy(p.end),'التذكير':p.remind===false?'لا':'نعم','موقوف':p.archived?'نعم':'لا'}));
 const logs=Object.entries(db.logs).map(([id,r])=>{const x=ref(id);if(!x)return null;return {'معرف الجلسة':id,'البرنامج':x.p.name,'التاريخ':dmy(x.s),'الحالة':XL_STATUS[xlState(r)],'الدقائق':r.minutes||'','الكمية':r.quantity??'','الخطوات المنجزة':(r.steps||[]).map(i=>i+1).join('، '),'سبب النقص':reasonLabel(r.reason),'ملاحظة':r.note||''}}).filter(Boolean).sort((a,b)=>xlDay(a['التاريخ'])<xlDay(b['التاريخ'])?-1:1);
 const guide=[['كيف تعدّل هذا الملف'],['• عدّل أي خانة ثم استورد الملف من الإعدادات ← النسخ الاحتياطي ← «استيراد من Excel».'],['• صف بلا «معرف» يُضاف جديدًا. ولا تغيّر عمود المعرف للصفوف الموجودة.'],['• حذف صف من الملف لا يحذف شيئًا من التطبيق. للحذف أو الإيقاف استخدم التطبيق أو اكتب «نعم» في عمود «موقوف».'],['• التكرار: '+Object.values(formFreq).join('، ')+'. ومع «كل عدة شهور» اكتب العدد في «كل كم شهر»'],['• الأيام: أسماء أيام مفصولة بفاصلة، مثل: السبت، الثلاثاء'],['• التوقيت: «ساعة محددة» أو أذان الصلاة، مثل: أذان الفجر'],['• الحالة في السجلات: '+Object.values(XL_STATUS).join('، ')+'. ولإضافة سجل اكتب اسم البرنامج والتاريخ (يوم/شهر/سنة) واترك المعرف فارغًا.'],['• التواريخ بصيغة 31/12/2026 والساعات بصيغة 18:30.'],['• تعديل موعد برنامج له سجلات يبدأ نسخة جديدة منه، وتبقى سجلاته السابقة كما هي.'],['• بعد كل استيراد صدّر ملفًا جديدًا قبل أن تعدّل مرة أخرى.']];
 const wb=XLSX.utils.book_new();
 const sheet=(rows,head)=>{const ws=XLSX.utils.json_to_sheet(rows,{header:head});ws['!cols']=head.map(h=>({wch:Math.max(10,Math.min(40,h.length+4))}));return ws};
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(guide),'اقرأني');
 XLSX.utils.book_append_sheet(wb,sheet(goals,['المعرف','الاسم','طريقة الحساب','الوحدة','قيمة البداية','المستهدف','من تاريخ','الموعد']),'الأهداف');
 XLSX.utils.book_append_sheet(wb,sheet(ps,['المعرف','الاسم','المجال','الهدف','التكرار','الأيام','كل كم يوم','كل كم شهر','التقويم','التوقيت','الساعة','دقائق من الأذان (سالب = قبل)','المدة بالدقائق','طريقة القياس','المستهدف لكل جلسة','الحد الأدنى','الخطوات (كل خطوة في سطر)','يبدأ','ينتهي','التذكير','موقوف']),'البرامج');
 XLSX.utils.book_append_sheet(wb,sheet(logs,['معرف الجلسة','البرنامج','التاريخ','الحالة','الدقائق','الكمية','الخطوات المنجزة','سبب النقص','ملاحظة']),'السجلات');
 wb.Workbook={Views:[{RTL:true}]};
 writeFile('Baramiji-data-'+today()+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',XLSX.write(wb,{type:'base64',bookType:'xlsx'}));
}

/* Reads the workbook into a plan of changes on a copy of the data; nothing touches db until the person confirms. */
function planImport(wb){
 const read=name=>wb.Sheets[name]?XLSX.utils.sheet_to_json(wb.Sheets[name],{defval:'',raw:true}):null;
 const G=read('الأهداف'),P=read('البرامج'),L=read('السجلات');
 if(!G&&!P&&!L)throw Error('لم أجد أوراق «الأهداف» أو «البرامج» أو «السجلات». صدّر الملف من التطبيق أولًا ثم عدّله.');
 const next=JSON.parse(JSON.stringify(db)),errs=[],count={goals:[0,0],ps:[0,0],logs:[0,0]};
 const bad=(sheet,i,msg)=>errs.push(sheet+'، الصف '+(i+2)+': '+msg);
 const renamed={},goalByName=name=>{name=String(name||'').trim();if(!name)return null;let g=next.goals.find(g=>g.name===name)||renamed[name];if(!g){g={id:uid(),name,mode:'none',from:today(),unit:'',base:'',target:'',due:'',milestones:[],entries:{}};next.goals.push(g);count.goals[0]++}return g};
 for(const [i,r] of (G||[]).entries()){
  const id=String(r['المعرف']||'').trim(),name=String(r['الاسم']||'').trim();if(!id&&!name)continue;
  const mode=xlRev(XL_MODES,r['طريقة الحساب']),from=xlDay(r['من تاريخ']),due=xlDay(r['الموعد']),base=xlNum(r['قيمة البداية']),target=xlNum(r['المستهدف']);
  if(!name||mode===null||from===null||due===null||base===null||target===null){bad('الأهداف',i,'تحقق من الاسم وطريقة الحساب والتواريخ والأرقام');continue}
  const v={name,mode:mode||'none',unit:String(r['الوحدة']||'').trim(),base,target,from:from||today(),due};
  const g=id&&next.goals.find(g=>g.id===id);
  if(g){if(JSON.stringify({...g,...v})!==JSON.stringify(g)){if(g.name!==name)renamed[g.name]=g;Object.assign(g,v);count.goals[1]++}for(const p of next.ps)if(p.goalId===g.id)p.goal=g.name}
  else if(id){bad('الأهداف',i,'المعرف غير موجود في التطبيق. امسحه ليُضاف الهدف جديدًا')}
  else if(next.goals.some(g=>g.name===name))continue;
  else{next.goals.push({id:uid(),...v,milestones:[],entries:{}});count.goals[0]++}
 }
 const ds=domains(next).map(d=>d.name);
 for(const [i,r] of (P||[]).entries()){
  const id=String(r['المعرف']||'').trim(),name=String(r['الاسم']||'').trim();if(!id&&!name)continue;
  let old=id&&next.ps.find(p=>p.id===id);while(old&&old.replacedBy)old=next.ps.find(p=>p.id===old.replacedBy)||null;if(id&&!old){bad('البرامج',i,'المعرف غير موجود في التطبيق. امسحه ليُضاف البرنامج جديدًا');continue}
  const manyMonths=String(r['التكرار']??'').trim()==='كل عدة شهور',repeat=manyMonths?'monthly':xlRev(freq,r['التكرار']),months=xlNum(r['كل كم شهر']),days=xlDays(r['الأيام']),anchor=xlAnchor(r['التوقيت']),clock=xlTime(r['الساعة']),offset=xlNum(r['دقائق من الأذان (سالب = قبل)']),duration=xlNum(r['المدة بالدقائق']),every=xlNum(r['كل كم يوم']),kind=xlKind(r['طريقة القياس']),target=xlNum(r['المستهدف لكل جلسة']),mini=xlNum(r['الحد الأدنى']),start=xlDay(r['يبدأ']),end=xlDay(r['ينتهي']);
  let why=!name?'الاسم فارغ':repeat===null||repeat===''&&!old?'التكرار غير معروف':days===null?'أسماء الأيام غير صحيحة':anchor===null?'التوقيت غير معروف':clock===null||!anchor&&!clock&&!old?'الساعة غير صحيحة':offset===null||offset!==''&&Math.abs(offset)>240?'دقائق الأذان بين -240 و240':duration===null||duration!==''&&(duration<0||duration>1440)?'المدة غير صحيحة':every===null||every!==''&&(every<2||every>365)?'«كل كم يوم» بين 2 و365':manyMonths&&!(months>=2&&months<=60)?'«كل كم شهر» بين 2 و60':kind===null?'طريقة القياس غير معروفة':target===null||mini===null?'المستهدف أو الحد الأدنى غير صحيح':start===null||end===null||end&&start&&end<start?'تحقق من تاريخي البدء والانتهاء':'';
  const gname=String(r['الهدف']||'').trim();if(!why&&old&&gname&&!next.goals.some(g=>g.name===gname)&&!renamed[gname])why='الهدف «'+gname+'» غير موجود. أضفه في ورقة الأهداف أولًا';
  if(!why&&!old&&next.ps.some(p=>!p.archived&&p.name===name))why='يوجد برنامج بهذا الاسم. للتعديل صدّر ملفًا جديدًا فيه المعرف';
  if(why){bad('البرامج',i,why);continue}
  const rep=repeat||old.repeat,g=goalByName(r['الهدف']);
  const v={name,cat:String(r['المجال']||'').trim()||old?.cat||'خططي',repeat:rep,calendar:String(r['التقويم']).trim()==='هجري'?'h':'g',anchor,clock:anchor?(old?.clock||'07:00'):clock||old.clock,offset:anchor?Math.round(+offset||0):0,duration:duration===''?0:Math.round(duration),kind,unit:kind?kinds[kind].unit||'':old?.unit||'',target:target===''?0:target,steps:String(r['الخطوات (كل خطوة في سطر)']||'').split(/\r?\n/).map(t=>t.trim()).filter(Boolean),end:end||'',remind:!/^لا$/.test(String(r['التذكير']).trim()),goalId:g?.id,goal:g?.name};
  if(!g){delete v.goalId;delete v.goal}
  if(rep==='weekly'&&days.length)v.days=days;
  if(manyMonths)v.months=Math.round(months);
  if(rep==='every')v.every=Math.round(+every||old?.every||2);
  if(mini>0)v.mini=mini;
  const stop=xlYes(r['موقوف']);
  if(old){
   const change={};for(const [k,val] of Object.entries(v))if(JSON.stringify(old[k])!==JSON.stringify(val))change[k]=val;
   if(rep!=='weekly'&&old.days)change.days=undefined;if(rep!=='every'&&old.every)change.every=undefined;if(!manyMonths&&old.months)change.months=undefined;if(!g&&old.goalId){change.goalId=undefined;change.goal=undefined}if(!(mini>0)&&old.mini)change.mini=undefined;
   if(start&&start!==old.start&&old.start>today())change.start=start;
   const keys=Object.keys(change);if(!keys.length&&stop===!!old.archived)continue;
   withDb(next,()=>{let q=old;
    if(keys.some(k=>XL_SCHEDULE.includes(k)))q=reviseFrom(old,change);else Object.assign(old,change);
    for(const k of Object.keys(change))if(change[k]===undefined)delete q[k];
    if(stop&&!q.archived){q.end=q.end&&q.end<today()?q.end:today();q.archived=true}else if(!stop&&q.archived&&!q.replacedBy){q.archived=false;if(q.end&&q.end<=today())q.end=''}});
   count.ps[1]++;
  }else{
   const p=newProgram({...v,start:start||today(),cat:ds.includes(v.cat)?v.cat:v.cat});p.lineage=p.id;if(stop){p.archived=true;p.end=today()}next.ps.push(p);count.ps[0]++;
  }
 }
 for(const [i,r] of (L||[]).entries()){
  let id=String(r['معرف الجلسة']||'').trim();const pname=String(r['البرنامج']||'').trim();if(!id&&!pname)continue;
  const state=xlRev(XL_STATUS,r['الحالة']),minutes=xlNum(r['الدقائق']),stepsTxt=String(r['الخطوات المنجزة']??'').trim();
  if(state===null||minutes===null||minutes!==''&&(minutes<0||minutes>1440)){bad('السجلات',i,'تحقق من الحالة والدقائق');continue}
  let x=null;
  withDb(next,()=>{
   if(id)x=ref(id);
   else{const d=xlDay(r['التاريخ']);const ps=next.ps.filter(p=>p.name===pname);for(const p of ps)if(d&&occurs(p,d)){x=item(p,d,next);break}if(x)id=x.id}});
  if(!x){bad('السجلات',i,id?'الجلسة غير موجودة':'لا توجد جلسة لهذا البرنامج في هذا التاريخ');continue}
  const steps=stepsTxt?stepsTxt.split(/[،,\s]+/).map(Number).filter(k=>Number.isInteger(k)&&k>=1&&k<=x.p.steps.length).map(k=>k-1):[];
  const old=next.logs[id]||{},rec={...old,minutes:minutes===''?0:Math.round(minutes),quantity:String(r['الكمية']??'').trim(),note:String(r['ملاحظة']||'').trim(),steps};
  const reason=String(r['سبب النقص']||'').trim(),rk=Object.entries(builtinReasons).find(([,l])=>l===reason)?.[0];rec.reason=reason?rk||reason:'';
  const st=state||'open';rec.done=st==='done'?old.done||x.at:0;rec.missed=st==='missed'?old.missed||x.at:0;rec.part=st==='part'?old.part||x.at:0;rec.closed=st==='closed'?old.closed||Date.now():0;
  for(const k of ['minutes','quantity','note','reason','done','missed','part','closed'])if(!rec[k])delete rec[k];if(!rec.steps.length)delete rec.steps;
  if(JSON.stringify(rec)===JSON.stringify(old))continue;
  next.logs[id]=rec;count.logs[next.logs[id]&&Object.keys(old).length?1:0]++;
 }
 validateState(JSON.parse(JSON.stringify(next)));
 return {next,errs,count};
}
/* Run code that reads the global db (ref, items, reviseFrom, newProgram) against the import copy. */
function withDb(v,f){const keep=db;db=v;try{return f()}finally{db=keep}}

function importSheets(){
 const f=document.createElement('input');f.type='file';f.accept='.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 f.onchange=async()=>{const file=f.files[0];if(!file)return;
  let plan;try{plan=planImport(XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true}))}catch(e){toast(e.message&&/[ء-ي]/.test(e.message)?e.message:'تعذر قراءة الملف أو أن بعض قيمه غير صالحة. صدّر نسخة جديدة وعدّلها.');return}
  const {next,errs,count}=plan,c=count,line=(l,[a,u])=>a||u?l+': '+(a?n(a)+' جديد':'')+(a&&u?' و':'')+(u?n(u)+' معدّل':''):'';
  const sum=[line('الأهداف',c.goals),line('البرامج',c.ps),line('السجلات',c.logs)].filter(Boolean).join(' · ');
  if(!sum){toast(errs.length?'لم يُستورد شيء. '+errs.slice(0,3).join(' | '):'لا تغييرات في الملف عن بياناتك الحالية');return}
  const ok=await ask('استيراد من Excel',sum+'.'+(errs.length?' وسيُتجاهل '+n(errs.length)+' صفوف فيها أخطاء: '+errs.slice(0,3).join(' | ')+(errs.length>3?' …':''):'')+' تُحفظ لقطة من بياناتك قبل الاستيراد.','استيراد');
  if(!ok)return;
  if(window.Phone&&!loadError){let snap=false;try{snap=Phone.snapshot('before-excel')===true}catch{}if(!snap){toast('تعذر حفظ لقطة من بياناتك الحالية، فلم يُستورد شيء.');return}}
  const before=JSON.stringify(db);adoptSynced(next);
  if(save()!==true){adoptSynced(JSON.parse(before));render();toast('تعذر حفظ الاستيراد، وبقيت بياناتك كما هي.');return}
  closeD();toast('استُورد الملف: '+sum)};
 f.click();
}
