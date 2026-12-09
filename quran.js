/* ---------- القرآن: recitation and memorization record per page (604 pages, 114 surahs, Madinah mushaf) ----------
   Independent of programs and goals. db.quran.ev holds one entry per recording, keyed by id so entries added on two
   devices merge in sync: {k:'t'|'h' (تلاوة | حفظ), a:fromPage, b:toPage, d:'YYYY-MM-DD', at:ms, e:{page:errors}}.
   Rating is optional: e lists only the rated pages (stars = 5 − errors, 0 at 5 or more). A rated page is recorded as
   recited or memorized by the same entry. A new rating never replaces an old one: the page shows its latest rating and
   keeps its whole history. Older entries may carry s (stars for all pages) and base. */
const SURAH_NAMES='الفاتحة البقرة آل_عمران النساء المائدة الأنعام الأعراف الأنفال التوبة يونس هود يوسف الرعد إبراهيم الحجر النحل الإسراء الكهف مريم طه الأنبياء الحج المؤمنون النور الفرقان الشعراء النمل القصص العنكبوت الروم لقمان السجدة الأحزاب سبأ فاطر يس الصافات ص الزمر غافر فصلت الشورى الزخرف الدخان الجاثية الأحقاف محمد الفتح الحجرات ق الذاريات الطور النجم القمر الرحمن الواقعة الحديد المجادلة الحشر الممتحنة الصف الجمعة المنافقون التغابن الطلاق التحريم الملك القلم الحاقة المعارج نوح الجن المزمل المدثر القيامة الإنسان المرسلات النبأ النازعات عبس التكوير الانفطار المطففين الانشقاق البروج الطارق الأعلى الغاشية الفجر البلد الشمس الليل الضحى الشرح التين العلق القدر البينة الزلزلة العاديات القارعة التكاثر العصر الهمزة الفيل قريش الماعون الكوثر الكافرون النصر المسد الإخلاص الفلق الناس'.split(' ').map(s=>s.replace('_',' '));
const SURAH_START=[1,2,50,77,106,128,151,177,187,208,221,235,249,255,262,267,282,293,305,312,322,332,342,350,359,367,377,385,396,404,411,415,418,428,434,440,446,453,458,467,477,483,489,496,499,502,507,511,515,518,520,523,526,528,531,534,537,542,545,549,551,553,554,556,558,560,562,564,566,568,570,572,574,575,577,578,580,582,583,585,586,587,587,589,590,591,591,592,593,594,595,595,596,596,597,597,598,598,599,599,600,600,601,601,601,602,602,602,603,603,603,604,604,604];
const JUZ_START=[1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
const QPAGES=604;
/* Surah i (0-based) ends on the page before the next surah starts, or on that page when the next one starts mid-page. */
/* Surahs (1-based) that begin in the middle of a page, so the surah before them ends on that same page. */
const SURAH_MID=new Set([5,11,12,14,16,18,20,25,28,29,30,35,36,39,40,43,46,49,51,52,54,55,56,57,59,61,63,68,69,70,71,74,75,76,77,79,83,84,87,88,90,92,93,94,96,98,99,100,101,102,104,105,107,108,110,111,113,114]);
const surahEnd=i=>i===113?QPAGES:Math.max(SURAH_START[i],SURAH_START[i+1]-(SURAH_MID.has(i+2)?0:1));
const surahsOn=pg=>SURAH_NAMES.filter((_,i)=>SURAH_START[i]<=pg&&surahEnd(i)>=pg);
const juzOf=pg=>JUZ_START.filter(s=>s<=pg).length;
const starsOf=e=>Math.max(0,5-Math.round(+e||0));
/* Memorization works by levels: a rated page whose latest rating is under the accepted level (★3 at first) needs
   memorizing. «واصل الحفظ» goes through those pages only; a page is done when its rating reaches the level. When no rated
   page is under it, the level rises by one star, up to ★5. */
const qLevel=()=>Number.isInteger(db.cfg.quranLevel)&&db.cfg.quranLevel>=1&&db.cfg.quranLevel<=5?db.cfg.quranLevel:3;
const qWeak=P=>P.cur!=null&&P.cur<qLevel();
function qNeeds(){const Q=quranState(),out=[];for(let pg=1;pg<=QPAGES;pg++)if(qWeak(Q[pg]))out.push(pg);return out}
function qLevelUp(){const Q=quranState();if(!Q.some(P=>P.cur!=null))return 0;let L=qLevel(),up=0;
 while(L<5&&!Q.some(P=>P.cur!=null&&P.cur<L)){L++;up=L}
 if(up){db.cfg.quranLevel=up;save();toast('كل صفحاتك المقيّمة بلغت المستوى المقبول، فرفعته إلى '+'★'.repeat(up)+' ('+n(up)+' من 5)')}return up}
const qGap=()=>Number.isInteger(db.cfg.quranGap)?db.cfg.quranGap:30;
let qSel=null,qPeriod=30,qView='juz';

function quranEvents(){return Object.entries(db.quran?.ev||{}).map(([id,e])=>({id,...e}))}
/* Per page, oldest first: acts [{d,at,k,stars|null,errors|null,id}], with rates (rated acts), reads (recitations) and
   mems (memorization). cur = latest stars, last = latest recitation or memorization date, known = touched at all. */
function quranState(){
 const pages=Array.from({length:QPAGES+1},()=>({acts:[]}));
 for(const e of quranEvents()){for(let pg=e.a;pg<=e.b;pg++){const P=pages[pg];if(!P)continue;
  const off=e.u&&e.u[pg],err=!off&&e.e&&e.e[pg]!=null?e.e[pg]:null,stars=off?null:err!=null?starsOf(err):Number.isInteger(e.s)?e.s:null;
  P.acts.push({d:e.d,at:e.at||0,k:e.k,stars,errors:err,id:e.id,base:!!e.base})}}
 const ord=(x,y)=>x.d<y.d?-1:x.d>y.d?1:x.at-y.at;
 for(const P of pages){P.acts.sort(ord);P.rates=P.acts.filter(a=>a.stars!=null);P.reads=P.acts.filter(a=>a.k==='t');P.mems=P.acts.filter(a=>a.k==='h');
  P.cur=P.rates.at(-1)?.stars??null;P.rateAge=P.rates.length?between(P.rates.at(-1).d,today()):null;P.last=P.acts.filter(a=>!a.base).at(-1)?.d||'';P.known=P.acts.length>0}
 return pages;
}
const qColor=P=>P.cur!=null?'s'+P.cur:P.known?'unrated':'none';
function qCount(P,days){const from=shift(today(),-days+1);return P.reads.filter(r=>r.d>=from).length}
const qStale=P=>P.known&&(!P.last||between(P.last,today())>=qGap());

function quranPage(){
 const Q=quranState(),pages=Q.slice(1),known=pages.filter(P=>P.known),rated=pages.filter(P=>P.cur!=null),weak=rated.filter(qWeak),old=pages.filter(qStale);
 const readRecent=pages.filter(P=>qCount(P,qPeriod)>0).length;
 let h=hero('القرآن الكريم',known.length?n(known.length)+' صفحة سجّلتها من 604 · تلوت '+n(readRecent)+' صفحة في آخر '+n(qPeriod)+' يومًا':'سجّل تلاوتك وحفظك صفحة صفحة',btn(ic('settings')+'إعدادات المصحف','mushafset',' ','ghost'));
 h+='<div class="qcont">'+btn(ic('play')+'<span>واصل التلاوة<small>صفحة '+n(qContinue('t'))+'</small></span>','qcont','t','primary')+btn(ic('play')+'<span>واصل الحفظ<small>'+(weak.length?n(weak.length)+' صفحة تحت '+'★'.repeat(qLevel()):'المستوى '+'★'.repeat(qLevel())+' · لا شيء الآن')+'</small></span>','qcont','h','tonal')+'</div>';
 h+='<div class="tiles qsum">'+qTile('weak',weak.length,'تحتاج حفظًا','أقل من '+n(qLevel())+' نجوم')+qTile('old',old.length,'تحتاج تلاوة','لم تُتلَ منذ '+n(qGap())+' يومًا')+qTile('',rated.filter(P=>P.rateAge<7).length,'قيّمتها هذا الأسبوع','آخر 7 أيام')+'</div>';
 h+='<div class="row qbar"><div class="seg">'+btn('الأجزاء','qview','juz',qView==='juz'?'on':'')+btn('السور','qview','surah',qView==='surah'?'on':'')+'</div><label class="qper">التلاوة خلال<select data-qper>'+opts({7:'7 أيام',30:'30 يومًا',90:'90 يومًا',365:'سنة'},qPeriod)+'</select></label></div>';
 h+='<p class="muted hint">اضغط على الصفحة الأولى ثم الأخيرة لتحديد ما بينهما، ثم سجّل تلاوة أو حفظًا. والضغط مرتين على صفحة واحدة يفتح سجلها.</p>';
 h+='<div class="qlegend">'+[5,4,3,2,1,0].map(s=>'<span><i class="qc s'+s+'"></i>'+n(s)+'</span>').join('')+'<span><i class="qc unrated"></i>بلا تقييم</span><span><i class="qc none"></i>لم تُسجَّل</span><span><i class="qc s5 stale"></i>بعيدة العهد</span><span><i class="qc s5 fresh"></i>تقييم جديد</span><span><i class="qc s5 old"></i>تقييم قديم</span></div>';
 const cell=pg=>{const P=Q[pg],c=qCount(P,qPeriod),sel=qSel&&pg>=Math.min(qSel.a,qSel.b??qSel.a)&&pg<=Math.max(qSel.a,qSel.b??qSel.a);
  return '<button class="qc '+qColor(P)+(qStale(P)?' stale':'')+(P.rateAge!=null?P.rateAge<7?' fresh':' old':'')+(sel?' sel':'')+'" data-act="qpage" data-id="'+pg+'" aria-label="صفحة '+pg+'"><b>'+n(pg)+'</b>'+(c?'<small>×'+n(c)+'</small>':'')+'</button>'};
 const range=(a,b)=>{let s='';for(let pg=a;pg<=b;pg++)s+=cell(pg);return s};
 if(qView==='juz')h+=JUZ_START.map((a,i)=>{const b=i===29?QPAGES:JUZ_START[i+1]-1;return '<details class="qgroup"'+(qOpen.has('j'+i)?' open':'')+' data-qg="j'+i+'"><summary>'+qGroupHead('الجزء '+n(i+1),Q,a,b)+'</summary><div class="qgrid">'+range(a,b)+'</div></details>'}).join('');
 else h+=SURAH_NAMES.map((nm,i)=>{const a=SURAH_START[i],b=surahEnd(i);return '<details class="qgroup"'+(qOpen.has('s'+i)?' open':'')+' data-qg="s'+i+'"><summary>'+qGroupHead(n(i+1)+'. '+nm,Q,a,b)+'</summary><div class="qgrid">'+range(a,b)+'</div></details>'}).join('');
 if(qSel)h+=qSelBar();
 return h;
}
const qOpen=new Set();
function qTile(act,v,l,s){return '<'+(act?'button data-act="qlist" data-id="'+act+'"':'div')+' class="tile"><b>'+(typeof v==='number'?n(v):v)+'</b><span>'+l+'</span><small>'+s+'</small></'+(act?'button':'div')+'>'}
function qGroupHead(title,Q,a,b){let k=0,r=0,sum=0;for(let pg=a;pg<=b;pg++){if(Q[pg].known)k++;if(Q[pg].cur!=null){r++;sum+=Q[pg].cur}}const all=b-a+1;
 return '<span class="qgh"><b>'+esc(title)+'</b><small>'+(a===b?'صفحة '+n(a):'ص '+n(a)+'–'+n(b))+' · '+(k?n(k)+' من '+n(all)+' مسجلة'+(r?' · '+n(r)+' مقيّمة':''):'لم تُسجَّل بعد')+'</small></span>'}
const qSpan=()=>[Math.min(qSel.a,qSel.b??qSel.a),Math.max(qSel.a,qSel.b??qSel.a)];
const qNames=(a,b)=>[...new Set([surahsOn(a)[0],surahsOn(b).at(-1)])].join(' – ');
function qSelBar(){const [a,b]=qSpan();
 return '<div class="qselbar"><b>'+(a===b?'صفحة '+n(a):'من صفحة '+n(a)+' إلى '+n(b)+' ('+n(b-a+1)+')')+'</b><small>'+esc(qNames(a,b))+'</small><div class="actions">'+btn(ic('book')+'تلاوة','qrecord','t|'+a+'|'+b,'primary')+btn(ic('star')+'حفظ','qrecord','h|'+a+'|'+b,'tonal')+(a===b?btn('السجل','qdetail',a,'ghost'):'')+btn(ic('x'),'qclear',' ','ghost icononly" aria-label="إلغاء التحديد')+'</div></div>'}

function qTap(pg){
 if(qSel&&qSel.b==null&&qSel.a===pg){qSel=null;qDetail(pg);render();return}
 if(!qSel||qSel.b!=null)qSel={a:pg};else qSel.b=pg;
 render();
}
/* Record a recitation or memorization for pages a..b. Rating is optional: one rating for all the pages, then change only
   the pages that differ from it. */
const Q_RATES={'':'بلا تقييم',0:'★★★★★ بلا خطأ',1:'★★★★ خطأ واحد',2:'★★★ خطآن',3:'★★ 3 أخطاء',4:'★ 4 أخطاء',5:'0 نجوم · 5 أخطاء أو أكثر'};
function qRecord(k,a,b){
 if(b-a>=120){toast('حدد 120 صفحة أو أقل في المرة الواحدة');return}
 let list='';for(let pg=a;pg<=b;pg++)list+='<div class="qerr"><span>صفحة '+n(pg)+'<small>'+esc(surahsOn(pg).join('، '))+'</small></span><select name="e'+pg+'">'+opts({same:'مثل التقييم العام',...Q_RATES},'same')+'</select></div>';
 modal(k==='t'?'تسجيل تلاوة':'تسجيل حفظ',form('qform','<p><b>'+(a===b?'صفحة '+n(a):'من صفحة '+n(a)+' إلى '+n(b))+'</b> · '+esc(qNames(a,b))+'</p>'+input('d','التاريخ','date',today(),'required max='+today())
  +sel('all',a===b?'التقييم (اختياري)':'التقييم العام (اختياري)',Q_RATES,'')+'<p class="muted hint">'+(k==='t'?'قيّم إن تلوت من حفظك. ':'')+'التقييم يُحفظ في سجل الصفحة ولا يمحو ما قبله.</p>'
  +(a===b?'':'<details id="qdiff"><summary>صفحات تختلف عن التقييم العام</summary>'+list+'</details>'),'حفظ'));
 const f=$('#qform');
 f.onsubmit=e=>{e.preventDefault();const d=f.d.value;if(!d||d>today()){toast('اختر تاريخًا حتى اليوم');return}
  const ev={k,a,b,d,at:Date.now()},m={};
  for(let pg=a;pg<=b;pg++){const v=a===b?f.all.value:f['e'+pg].value==='same'?f.all.value:f['e'+pg].value;if(v!=='')m[pg]=+v}
  if(Object.keys(m).length)ev.e=m;
  const what=(k==='t'?'تلاوة ':'حفظ ')+(a===b?'صفحة':n(b-a+1)+' صفحات');qAdd(ev,'سُجل '+what+(ev.e?' مع التقييم':''))};
}
function qAdd(ev,msg){db.quran=db.quran||{ev:{}};db.quran.ev=db.quran.ev||{};const id=uid();db.quran.ev[id]=ev;
 if(save()!==true){delete db.quran.ev[id];toast('لم يُحفظ التسجيل. حاول مرة أخرى.');return false}
 qSel=null;closeD();render();toast(msg,()=>{delete db.quran.ev[id];save();render()});return true}
const qStars=s=>'<span class="stars">'+'★'.repeat(s)+'<i>'+'★'.repeat(5-s)+'</i></span>';
function qDetail(pg){
 const P=quranState()[pg],from=d=>fmt(date(d),{day:'numeric',month:'short',year:'numeric'});
 modal('صفحة '+n(pg),'<p class="muted">'+esc(surahsOn(pg).join('، '))+' · الجزء '+n(juzOf(pg))+'</p>'
  +'<div class="tiles qsum"><div class="tile"><b>'+(P.cur==null?'—':qStars(P.cur))+'</b><span>الحفظ الآن</span></div><div class="tile"><b>'+(P.last?n(between(P.last,today())):'—')+'</b><span>يومًا منذ آخر تلاوة أو حفظ</span></div><div class="tile"><b>'+n(qCount(P,30))+' · '+n(qCount(P,90))+'</b><span>تلاوات في 30 · 90 يومًا</span></div></div>'
  +'<div class="actions">'+btn(ic('book')+'تلاوة','qrecord','t|'+pg+'|'+pg,'primary')+btn(ic('star')+'حفظ','qrecord','h|'+pg+'|'+pg,'tonal')+btn('اقرأها في المصحف','mushaf',pg,'ghost')+'</div>'
  +'<h4 class="sgroup">السجل ('+n(P.acts.length)+')</h4>'+(P.acts.length?'<ul class="qhist">'+[...P.acts].reverse().slice(0,120).map(r=>'<li><span class="qk '+r.k+'">'+(r.k==='t'?'تلاوة':'حفظ')+'</span><span>'+from(r.d)+(r.stars!=null?' · '+qStars(r.stars)+(r.errors?' '+n(r.errors)+(r.errors>=5?'+':'')+' أخطاء':''):'')+'</span>'+btn(ic('trash'),'qdel',r.id,'ghost icononly" aria-label="حذف')+'</li>').join('')+'</ul>':'<p class="muted">لم تُسجَّل هذه الصفحة بعد.</p>'));
 $('#body').dataset.qpage=pg;
}
function qDelete(id){const e=db.quran?.ev?.[id];if(!e)return;
 ask('حذف هذا التسجيل؟',e.a===e.b?'يُحذف من سجل الصفحة '+e.a+'.':'سُجل معًا للصفحات من '+e.a+' إلى '+e.b+'، فيُحذف منها كلها.','حذف',true).then(ok=>{if(!ok)return;const pg=+$('#body').dataset.qpage;delete db.quran.ev[id];save();render();if(pg)qDetail(pg)})}
function qList(kind){const Q=quranState(),rows=[];for(let pg=1;pg<=QPAGES;pg++){const P=Q[pg];
  if(kind==='weak'&&qWeak(P))rows.push([pg,'★'.repeat(P.cur)||'0 نجوم']);if(kind==='old'&&qStale(P))rows.push([pg,P.last?'منذ '+n(between(P.last,today()))+' يومًا':'لم تُتلَ'])}
 modal(kind==='weak'?'صفحات تحتاج حفظًا':'صفحات تحتاج تلاوة',(rows.length?'<p class="muted">'+(kind==='weak'?'آخر تقييم لها نجمتان فأقل.':'لم تُتلَ منذ '+n(qGap())+' يومًا أو أكثر.')+' اضغط صفحة لفتح سجلها.</p><div class="qlist">'+rows.map(([pg,t])=>'<button data-act="qdetail" data-id="'+pg+'"><b>'+n(pg)+'</b><small>'+esc(surahsOn(pg)[0])+'</small><small>'+t+'</small></button>').join('')+'</div>':'<p>لا صفحات هنا الآن.</p>')
  +(kind==='old'?form('qgapForm',input('gap','تُعد الصفحة بعيدة العهد بعد (يومًا)','number',qGap(),'min=3 max=365 required')):''));
 const f=$('#qgapForm');if(f)f.onsubmit=e=>{e.preventDefault();db.cfg.quranGap=Math.round(+f.gap.value);save();closeD();render();toast('حُفظت المدة')}}

/* ---------- المصحف: the person's own mushaf PDF, kept on this device (IndexedDB), shown full screen inside the app ----------
   The file never leaves the device and is not synced. «رقم صفحة الفاتحة في الملف» lines the PDF up with page 1 when the
   file has cover pages. */
/* Quran part of «التقارير», for the same week or month: what was recited and memorized (pages, readings, juz), the ratings
   given, and regularity: on how many days of the period there was recitation or memorization, the longest run of days in
   a row, and the current run. Compared with the period before. */
function quranStats(from,to){const days=new Map(),pagesT=new Set(),pagesH=new Set(),stars=[];let readsT=0,readsH=0;
 for(const e of quranEvents()){if(e.base||e.d<from||e.d>to)continue;const cnt=e.b-e.a+1;const D=days.get(e.d)||{t:0,h:0};D[e.k]+=cnt;days.set(e.d,D);
  for(let pg=e.a;pg<=e.b;pg++){(e.k==='t'?pagesT:pagesH).add(pg);if(e.u?.[pg])continue;const er=e.e?.[pg];const st=er!=null?starsOf(er):Number.isInteger(e.s)?e.s:null;if(st!=null)stars.push(st)}
  if(e.k==='t')readsT+=cnt;else readsH+=cnt}
 const last=to<today()?to:today();let n=0;for(let d=from;d<=last;d=shift(d,1))n++;
 let best=0,run=0;for(let d=from;d<=last;d=shift(d,1)){if(days.has(d)){run++;best=Math.max(best,run)}else run=0}
 return {days,pagesT,pagesH,readsT,readsH,stars,active:days.size,n,best,avg:stars.length?stars.reduce((a,b)=>a+b,0)/stars.length:null}}
function quranStreak(){const set=new Set(quranEvents().filter(e=>!e.base).map(e=>e.d));let d=today();if(!set.has(d))d=shift(d,-1);let k=0;while(set.has(d)){k++;d=shift(d,-1)}return k}
function quranReport(from,to,pf,pt,current){const Q=quranStats(from,to),P=quranStats(pf,pt);if(!Q.active&&!P.active&&!quranEvents().length)return '';
 const reg=Q.n?Math.round(100*Q.active/Q.n):0,preg=P.n?Math.round(100*P.active/P.n):null,delta=(a,b,u)=>b==null?'':'<small class="delta '+(a>=b?'up':'down')+'">'+(a===b?'مثل السابق':(a>b?'+':'−')+n(Math.abs(a-b))+u+' عن السابق')+'</small>';
 const S=quranState(),now={weak:S.filter(P=>P&&qWeak(P)).length,old:S.slice(1).filter(qStale).length,known:S.slice(1).filter(P=>P.known).length};
 const juz=[];for(let i=0;i<30;i++){const a=JUZ_START[i],b=i===29?QPAGES:JUZ_START[i+1]-1;let t=0,h=0;for(let pg=a;pg<=b;pg++){if(Q.pagesT.has(pg))t++;if(Q.pagesH.has(pg))h++}if(t||h)juz.push([i+1,t,h,b-a+1])}
 let h='<h2>القرآن الكريم</h2><div class="tiles">'
  +'<div class="tile hero">'+ring(reg,n(reg)+'٪',72)+'<div><b>المواظبة: '+n(Q.active)+' من '+n(Q.n)+' يومًا</b><small>أيام فيها تلاوة أو حفظ'+(current?'<br>متتالية الآن: '+n(quranStreak())+' يومًا':'')+' · أطول تتابع '+n(Q.best)+'</small>'+delta(reg,preg,'٪')+'</div></div>'
  +'<div class="tile"><b>'+n(Q.readsT)+'</b><small>صفحة تلوتها ('+n(Q.pagesT.size)+' صفحة مختلفة)</small>'+delta(Q.readsT,P.active?P.readsT:null,'')+'</div>'
  +'<div class="tile"><b>'+n(Q.readsH)+'</b><small>صفحة حفظ أو مراجعة ('+n(Q.pagesH.size)+' مختلفة)</small>'+delta(Q.readsH,P.active?P.readsH:null,'')+'</div>'
  +'<div class="tile"><b>'+(Q.avg==null?'—':n(Math.round(10*Q.avg)/10)+' ★')+'</b><small>متوسط التقييم · '+n(Q.stars.length)+' تقييمًا</small></div>'
  +'<div class="tile"><b>'+n(now.weak)+' · '+n(now.old)+'</b><small>تحتاج حفظًا · تحتاج تلاوة (الآن)</small></div></div>';
 const days=[];for(let d=from;d<=to;d=shift(d,1))days.push(d);const W=340,H=130,G=18,bw=(W-2*G)/days.length,max=Math.max(1,...days.map(d=>{const D=Q.days.get(d);return D?D.t+D.h:0}));
 let svg='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="صفحات التلاوة والحفظ لكل يوم">';
 days.forEach((d,i)=>{const D=Q.days.get(d)||{t:0,h:0},x=G+i*bw+bw*.15,w=bw*.7,y=v=>H-G-(H-2*G)*v/max;
  if(D.t)svg+='<rect x="'+x.toFixed(1)+'" y="'+y(D.t).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+(H-G-y(D.t)).toFixed(1)+'" class="donebar"/>';
  if(D.h)svg+='<rect x="'+x.toFixed(1)+'" y="'+y(D.t+D.h).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+(y(D.t)-y(D.t+D.h)).toFixed(1)+'" class="qhbar"/>';
  if(days.length<=7||i%5===0)svg+='<text x="'+(x+w/2).toFixed(1)+'" y="'+(H-4)+'" text-anchor="middle">'+(days.length<=7?fmt(date(d),{weekday:'short'}):n(date(d).getDate()))+'</text>'});
 h+='<article class="card">'+svg+'</svg><p class="muted hint"><i class="lg t"></i> تلاوة <i class="lg h"></i> حفظ ومراجعة · عدد الصفحات كل يوم</p></article>';
 if(juz.length)h+='<div class="tablewrap"><table><tr><th>الجزء</th><th>صفحات تلوتها</th><th>صفحات حفظتها</th></tr>'+juz.map(([j,t,hh,all])=>'<tr><td>'+n(j)+'</td><td>'+n(t)+' من '+n(all)+'</td><td>'+(hh?n(hh):'—')+'</td></tr>').join('')+'</table></div>';
 h+='<p class="muted hint">سجّلت حتى الآن '+n(now.known)+' صفحة من 604.</p>';
 return h}
const MUSHAF_DB='baramiji-mushaf';
function mushafStore(mode,f){return new Promise((res,rej)=>{const r=indexedDB.open(MUSHAF_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onerror=()=>rej(r.error);
 r.onsuccess=()=>{const t=r.result.transaction('files',mode),q=f(t.objectStore('files'));t.oncomplete=()=>{r.result.close();res(q?.result)};t.onerror=()=>{r.result.close();rej(t.error)}}})}
const mushafGet=()=>mushafStore('readonly',s=>s.get('pdf')),mushafPut=v=>mushafStore('readwrite',s=>s.put(v,'pdf')),mushafDel=()=>mushafStore('readwrite',s=>s.delete('pdf'));
let pdfLib=null,mushafDoc=null,reader=null;
async function pdfjs(){if(!pdfLib){pdfLib=await import('./vendor/pdfjs/pdf.min.mjs');pdfLib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/pdf.worker.min.mjs',location.href).href}return pdfLib}
async function mushafLoad(){if(mushafDoc)return mushafDoc;const rec=await mushafGet().catch(()=>null);if(!rec?.data)return null;
 const lib=await pdfjs();mushafDoc=await lib.getDocument({data:new Uint8Array(rec.data),isEvalSupported:false}).promise;mushafDoc.first=rec.first||1;mushafDoc.fileName=rec.name||'';return mushafDoc}
let readerMode='';
async function mushafOpen(pg,mode=''){
 readerMode=mode;let doc;try{doc=await mushafLoad()}catch{doc=null}
 if(!doc){mushafSetup(pg);return}
 let list=null;if(mode==='h'&&!pg){qLevelUp();list=qNeeds();if(!list.length){toast(quranState().some(P=>P.cur!=null)?'كل صفحاتك المقيّمة بلغت '+'★'.repeat(qLevel())+'. قيّم صفحات أخرى أثناء التلاوة من الحفظ.':'لا صفحات تحتاج حفظًا بعد. قيّم الصفحات أثناء «واصل التلاوة» من الحفظ، فتظهر هنا الضعيفة منها.');render();return}
  const at=db.quran?.pos?.h||0;pg=list.find(p=>p>=at)||list[0]}
 closeD();readerShow(Math.max(1,Math.min(QPAGES,+pg||(mode?qContinue(mode):qLastRead()))),list);
}
/* Where «واصل التلاوة / الحفظ» resumes: the last page shown in that mode (synced), else after the last page recorded in it. */
function qContinue(k){const pos=db.quran?.pos?.[k];if(Number.isInteger(pos))return pos;let last=0;for(const e of quranEvents())if(e.k===k)last=Math.max(last,e.b);return Math.min(QPAGES,last+1)||1}
const qLastRead=()=>{try{return +localStorage.getItem('baramiji-mushaf-page')||1}catch{return 1}};
/* Margin trimming, kept per device: on by default. */
const MCROP='baramiji-mushaf-crop';
const cropOn=()=>{try{return localStorage.getItem(MCROP)!=='0'}catch{return true}};
/* «إعدادات المصحف», outside the reader: upload or replace the PDF, the page of al-Fatiha in the file, margin trimming, delete. */
async function mushafSetup(pg){
 let doc=null;try{doc=await mushafLoad()}catch{}
 modal('إعدادات المصحف',(doc?'<p>المصحف المحفوظ على هذا الجهاز'+(doc.fileName?': <b>'+esc(doc.fileName)+'</b>':'')+' · '+n(doc.numPages)+' صفحة</p>':'<p>ارفع ملف PDF للمصحف (604 صفحة) مرة واحدة، فيُحفظ على هذا الجهاز وتقرأ منه داخل التطبيق بكامل الشاشة.</p>')
  +'<p class="muted hint">الملف يبقى على هذا الجهاز ولا يُرفع للمزامنة، فارفعه على كل جهاز تقرأ منه.</p>'
  +'<div class="actions">'+btn(ic('download')+(doc?'استبدال الملف':'اختيار ملف PDF'),'mushafpick',pg||'',doc?'tonal':'primary')+(doc?btn(ic('trash')+'حذف الملف','mushafdel',' ','ghost danger'):'')+'</div>'
  +(doc?form('mfirst',input('first','رقم صفحة الفاتحة في الملف','number',doc.first,'min=1 max='+doc.numPages+' required')+'<p class="muted hint">إن كان في أول الملف غلاف أو مقدمة، اكتب رقم الصفحة التي فيها الفاتحة.</p>'
   +check('crop','قص الهوامش البيضاء لتكبير الخط',cropOn())+'<p class="muted hint">يُقص كل صفحة بحسب موضع النص فيها، فالصفحة اليمنى تختلف عن اليسرى.</p>','حفظ'):''));
 const f=$('#mfirst');if(f)f.onsubmit=async e=>{e.preventDefault();const first=Math.round(+f.first.value);const rec=await mushafGet();rec.first=first;await mushafPut(rec);mushafDoc.first=first;
  try{localStorage.setItem(MCROP,f.crop.checked?'1':'0')}catch{}cropBoxes.clear();closeD();toast('حُفظت إعدادات المصحف')}
}
function mushafPick(pg){const f=document.createElement('input');f.type='file';f.accept='application/pdf,.pdf';
 f.onchange=async()=>{const file=f.files[0];if(!file)return;toast('جارٍ فتح الملف…');
  try{const data=await file.arrayBuffer(),lib=await pdfjs(),doc=await lib.getDocument({data:new Uint8Array(data.slice(0)),isEvalSupported:false}).promise;
   const first=doc.numPages>QPAGES?doc.numPages-QPAGES+1:1;await mushafPut({data,name:file.name,first,pages:doc.numPages});mushafDoc=doc;doc.first=first;doc.fileName=file.name;cropBoxes.clear();
   closeD();toast(doc.numPages<QPAGES?'في الملف '+n(doc.numPages)+' صفحة فقط':doc.numPages>QPAGES?'في الملف '+n(doc.numPages)+' صفحة. اعتبرت الصفحة '+n(first)+' هي الفاتحة، وتغيّرها من «إعدادات المصحف».':'حُفظ المصحف على هذا الجهاز');mushafSetup(pg)}
  catch(e){toast('تعذر فتح الملف. تأكد أنه PDF، أو أن في الجوال مساحة كافية.')}};
 f.click()}

/* Content box of a mushaf page, as fractions of the page [x0,y0,x1,y1]: the page is drawn small, and rows and columns that
   differ from the paper colour (taken from the brightest corner) mark the text and its frame. Each page gets its own box,
   since the text sits nearer the spine on right and left pages alike. */
const cropBoxes=new Map();
async function contentBox(page){
 const v=page.getViewport({scale:1}),vp=page.getViewport({scale:480/v.width}),c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
 const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await page.render({canvasContext:x,viewport:vp}).promise;
 const W=c.width,H=c.height,d=x.getImageData(0,0,W,H).data,at=(i,j)=>(j*W+i)*4;
 const bg=[[1,1],[W-2,1],[1,H-2],[W-2,H-2]].map(([i,j])=>{const k=at(i,j);return [d[k],d[k+1],d[k+2]]}).sort((a,b)=>b[0]+b[1]+b[2]-a[0]-a[1]-a[2])[0];
 const ink=new Uint8Array(W*H),rows=new Uint16Array(H),cols=new Uint16Array(W);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const k=at(i,j);if(Math.abs(d[k]-bg[0])+Math.abs(d[k+1]-bg[1])+Math.abs(d[k+2]-bg[2])>70){ink[j*W+i]=1;rows[j]++;cols[i]++}}
 const f=frameBox(ink,W,H);if(f){f.frame=true;return f}
 const lo=(a,m)=>a.findIndex(t=>t>m),hi=(a,m)=>{for(let i=a.length-1;i>=0;i--)if(a[i]>m)return i;return -1};
 const x0=lo(cols,1),x1=hi(cols,1),y0=lo(rows,1),y1=hi(rows,1);
 if(x0<0||y0<0||x1-x0<W*.3||y1-y0<H*.3)return [0,0,1,1];
 const px=.012,py=px*v.width/v.height;
 return [Math.max(0,x0/W-px),Math.max(0,y0/H-py),Math.min(1,(x1+1)/W+px),Math.min(1,(y1+1)/H+py)];
}
/* The text block inside the page's frame: going out from the middle of the page, the first row (and column) crossed by an
   unbroken line over most of the page is the inner edge of the frame. Text never makes such a line, since words and
   lines have gaps. Everything from that line outwards (the frame, the surah and juz names, the page number, the hizb
   mark) is cut. A page with no such frame on all four sides gives null, and its content box is used instead. */
function frameBox(ink,W,H){
 const at=(i,j)=>j>=0&&j<H&&i>=0&&i<W&&ink[j*W+i];
 const runH=j=>{let best=0,cur=0,gap=0;for(let i=0;i<W;i++){if(at(i,j)||at(i,j-1)||at(i,j+1)){cur+=gap+1;gap=0;if(cur>best)best=cur}else if(cur&&gap<3)gap++;else{cur=0;gap=0}}return best};
 const runV=i=>{let best=0,cur=0,gap=0;for(let j=0;j<H;j++){if(at(i,j)||at(i-1,j)||at(i+1,j)){cur+=gap+1;gap=0;if(cur>best)best=cur}else if(cur&&gap<3)gap++;else{cur=0;gap=0}}return best};
 const find=(from,to,step,run,need)=>{for(let k=from;k!==to;k+=step)if(run(k)>need)return k;return -1};
 const cy=H>>1,cx=W>>1,t=find(cy,-1,-1,runH,W*.5),b=find(cy,H,1,runH,W*.5),l=find(cx,-1,-1,runV,H*.5),r=find(cx,W,1,runV,H*.5);
 if(t<0||b<0||l<0||r<0||b-t<H*.4||r-l<W*.4)return null;
 const p=Math.max(3,Math.round(W*.008));
 return [(l+p)/W,(t+p)/H,(r+1-p)/W,(b+1-p)/H];
}
/* The box used for a page: its own content box, but never smaller than a typical page of the same side (pages 300 and 301),
   so the opening pages and short surah ends keep the same text size as the rest. */
async function cropOf(pg){
 if(!cropOn())return [0,0,1,1];if(cropBoxes.has(pg))return cropBoxes.get(pg);
 const doc=mushafDoc,box=async p=>{const ip=p-1+(doc.first||1);if(ip<1||ip>doc.numPages)return [0,0,1,1];return contentBox(await doc.getPage(ip))};
 const own=await box(pg),key='std'+pg%2;if(own.frame){cropBoxes.set(pg,own);return own}let std=cropBoxes.get(key);if(!std){std=await box(pg%2?301:300);cropBoxes.set(key,std)}
 const w=Math.min(1,Math.max(own[2]-own[0],std[2]-std[0])),h=Math.min(1,Math.max(own[3]-own[1],std[3]-std[1])),cx=(own[0]+own[2])/2,cy=(own[1]+own[3])/2;
 const x0=Math.max(0,Math.min(1-w,cx-w/2)),y0=Math.max(0,Math.min(1-h,cy-h/2)),r=[x0,y0,x0+w,y0+h];
 cropBoxes.set(pg,r);return r}

/* Reader: one mushaf page at a time, shaped like the printed page: odd pages are right-hand pages with the binding strip
   on their left, even pages are left-hand pages with the strip on their right. Dragging sideways slides in the facing page
   of the same pair only (1|2, 3|4 …); dragging up or down slides in the next or previous pair. The page follows the
   finger, and lets go to the new page past a quarter of the way or on a quick flick. Rendered pages are kept, and the
   neighbours are drawn ahead, so a turn shows the page at once. In تلاوة or حفظ mode stars under the page rate it at once
   (a rated page counts as recited from memory or memorized); a fresh rating is gold and one older than a week is faded.
   The pen draws red marks over mistakes; they are kept per page (synced) and can be erased. */
function readerShow(pg,list=null){
 let el=$('#reader');if(!el){el=document.createElement('dialog');el.id='reader';document.body.append(el);
  el.addEventListener('cancel',e=>{e.preventDefault();readerClose()});
  el.innerHTML='<div class="rpage"></div><div class="rstars"></div><div class="rbar top"><button class="iconbtn" data-act="readerclose" aria-label="إغلاق">'+ic('x')+'</button><b class="rtitle"></b><button class="iconbtn rpen" data-act="readerpen" aria-label="قلم">'+ic('edit')+'</button><button class="iconbtn rerase" data-act="readererase" aria-label="ممحاة">'+ic('eraser')+'</button></div>'
   +'<div class="rbar bottom"><button class="iconbtn" data-act="readerprev" aria-label="الصفحة السابقة">'+ic('back')+'</button><button data-act="readergo" class="rpg"></button><button class="iconbtn" data-act="readernext" aria-label="الصفحة التالية">'+ic('next')+'</button></div>';
  const box=el.querySelector('.rpage');
  box.addEventListener('pointerdown',e=>{if(!reader||reader.anim)return;if(reader.tool==='pen'&&e.target.closest('.sheet')){inkStart(e);return}reader.g={x:e.clientX,y:e.clientY,t:Date.now(),axis:null};box.setPointerCapture?.(e.pointerId)});
  box.addEventListener('pointermove',e=>{if(!reader)return;if(reader.drawing){inkMove(e);return}const g=reader.g;if(!g)return;
   const dx=e.clientX-g.x,dy=e.clientY-g.y;if(!g.axis){if(Math.hypot(dx,dy)<12)return;g.axis=Math.abs(dx)>Math.abs(dy)?'x':'y'}
   dragTo(g.axis==='x'?dx:dy)});
  const up=e=>{if(!reader)return;if(reader.drawing){inkEnd();return}const g=reader.g;if(!g)return;reader.g=null;
   const dx=e.clientX-g.x,dy=e.clientY-g.y,dt=Date.now()-g.t;
   if(g.axis){const d=g.axis==='x'?dx:dy,size=g.axis==='x'?box.clientWidth:box.clientHeight;dragEnd(g,e.type!=='pointercancel'&&(Math.abs(d)>size*.25||dt<300&&Math.abs(d)>40));return}
   if(e.type==='pointercancel')return;
   if(reader.tool==='erase'){inkErase(e);return}
   if(dt<400)readerBars(!el.classList.contains('bars'))};
  box.addEventListener('pointerup',up);box.addEventListener('pointercancel',up);
  el.querySelector('.rstars').addEventListener('click',e=>{const b=e.target.closest('[data-star]');if(b)readerRate(+b.dataset.star);else if(e.target.closest('[data-unrate]'))readerUnrate()});
  let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(!reader||!el.open)return;const g=reader.geo;/* the phone's bars coming and going may resize the view: only a turn of the screen (another width), or a taller view on the web, lays the page out again */
   if(g&&Math.abs(innerWidth-g.W)<40&&innerHeight<=g.H+40)return;reader.geo=null;readerGeo();readerGo(reader.pg,true)},150)})}
 reader={pg:0,el,mode:readerMode,tool:'',cache:new Map(),list};el.classList.toggle('rated',!!readerMode);el.classList.remove('pen','erase');if(!el.open)el.showModal();
 try{if(window.Phone?.immersive)Phone.immersive(true);else el.requestFullscreen?.().catch(()=>{})}catch{}
 reader.geo=null;readerGeo();readerBars(true);readerGo(pg,true);
}
/* Reader layout, worked out once when the mushaf opens and kept fixed: the screen is split into the top band (the
   phone's status bar, then the reader's title bar), the page, and the bottom band (the stars in تلاوة/حفظ, the page
   number bar, then the phone's navigation bar). The bands are reserved whether their bars are shown or not, so a tap
   shows or hides the bars (the reader's and the phone's together) in that space and the page never moves or changes size.
   The page is as wide as the screen, less the thin binding strip, unless it would then be taller than its room. */
const RD={top:52,nav:52,stars:58,strip:10};
function readerGeo(){let t=0,b=0;try{if(window.Phone?.insets){[t,b]=String(Phone.insets()).split(',').map(x=>Math.max(0,+x||0))}}catch{}
 const W=innerWidth,H=Math.max(innerHeight,reader.geo?.W===W?reader.geo.H:0),T=t+RD.top,B=b+RD.nav+(reader.mode?RD.stars:0);
 reader.geo={W,H,t,b,T,B};const el=reader.el;el.style.setProperty('--sys-t',t+'px');el.style.setProperty('--sys-b',b+'px');
 const box=el.querySelector('.rpage');box.style.top=T+'px';box.style.height=Math.max(100,H-T-B)+'px';box.style.bottom='auto';
 reader.size={W:Math.max(100,W-RD.strip),H:Math.max(100,H-T-B)};reader.dpr=Math.min(3,devicePixelRatio||1);reader.cache.clear()}
function readerBars(on){reader.el.classList.toggle('bars',on);try{window.Phone?.systemBars?.(on)}catch{}}
function readerFit(){}
function readerSize(){readerGeo()}
/* The page a drag along an axis brings in, or 0 when there is none that way: sideways only the facing page of the pair. */
function readerNext(axis,d){const pg=reader.pg,right=pg%2===1?pg:pg-1,L=reader.list;
 if(L){const mate=pg%2?pg+1:pg-1;if(axis==='x')return (d>0?pg%2===1:pg%2===0)&&L.includes(mate)?mate:0;
  return d<0?L.find(p=>p>Math.max(pg,mate))||0:[...L].reverse().find(p=>p<Math.min(pg,mate))||0}
 if(axis==='x')return d>0&&pg%2===1&&pg<QPAGES?pg+1:d<0&&pg%2===0?pg-1:0;
 const t=d<0?right+2:right-2;return t>=1&&t<=QPAGES?t:0}
function slotOf(pg){const s=document.createElement('div');s.className='slot';s.dataset.pg=pg;
 const blank=document.createElement('div');blank.className='sheet blank '+(pg%2?'right':'left');const z=reader.blank;if(z){blank.style.width=z[0]+'px';blank.style.height=z[1]+'px'}s.append(blank);
 sheetFor(pg).then(sh=>{if(s.isConnected&&sh){sheetFit(sh);s.replaceChildren(sh);if(reader?.pg===pg&&s===reader.cur)readerInk(sh)}});return s}
function dragTo(d){const g=reader.g,box=reader.el.querySelector('.rpage'),axis=g.axis,size=axis==='x'?box.clientWidth:box.clientHeight,t=readerNext(axis,d);
 if(g.nb&&g.nbPg!==t){g.nb.remove();g.nb=null}
 if(t&&!g.nb){g.nb=slotOf(t);g.nbPg=t;box.append(g.nb)}
 g.d=d;g.size=size;slide(g,t?d:d*.25,false)}
function slide(g,d,anim){const tr=v=>g.axis==='x'?'translateX('+v+'px)':'translateY('+v+'px)',tt=anim?'transform .24s cubic-bezier(.2,.7,.3,1)':'';
 reader.cur.style.transition=tt;reader.cur.style.transform=tr(d);
 if(g.nb){g.nb.style.transition=tt;g.nb.style.transform=tr(g.d>0?d-g.size:d+g.size)}}
/* Letting go: past the threshold the new page settles in and becomes the current one; otherwise both spring back. */
function dragEnd(g,go){const t=g.nb?g.nbPg:0;go=go&&!!t;reader.anim=true;
 slide(g,go?(g.d>0?g.size:-g.size):0,true);
 setTimeout(()=>{if(!reader)return;reader.anim=false;
  if(go){reader.cur.remove();reader.cur=g.nb;reader.cur.style.transition='';reader.cur.style.transform='';readerAt(t);const sh=reader.cur.querySelector('.sheet:not(.blank)');if(sh)readerInk(sh)}
  else{g.nb?.remove();reader.cur.style.transition='';reader.cur.style.transform=''}},250)}
/* A turn from the buttons slides the same way a drag would: to the facing page sideways, else to the next or previous pair. */
function readerTurn(dir){if(!reader||reader.anim)return;const pg=reader.pg,box=reader.el.querySelector('.rpage');
 const tx=readerNext('x',dir>0?1:-1),axis=tx?'x':'y',d=tx?(dir>0?1:-1):(dir>0?-1:1),t=tx||readerNext('y',d);
 if(!t||t<1||t>QPAGES)return;const g={axis,d,size:axis==='x'?box.clientWidth:box.clientHeight,nb:slotOf(t),nbPg:t};box.append(g.nb);
 slide(g,0,false);requestAnimationFrame(()=>requestAnimationFrame(()=>dragEnd(g,true)))}
let readerJob=0;
/* Show a page at once (opening, jumping, a new size): the current slot is replaced; the old page stays until the new is drawn. */
function readerGo(pg,force){if(!reader)return;pg=Math.max(1,Math.min(QPAGES,pg));if(pg===reader.pg&&!force)return;
 const box=reader.el.querySelector('.rpage'),job=++readerJob,s=document.createElement('div');s.className='slot';s.dataset.pg=pg;readerAt(pg);
 sheetFor(pg).then(sh=>{if(job!==readerJob||!reader||!sh)return;sheetFit(sh);s.append(sh);box.replaceChildren(s);reader.cur=s;readerInk(sh)});
 if(!reader.cur){box.replaceChildren(s);reader.cur=s}}
/* Bookkeeping for the page now shown: title, number, stars, the remembered place, and drawing its neighbours ahead. */
function readerAt(pg){reader.pg=pg;
 try{localStorage.setItem('baramiji-mushaf-page',pg)}catch{}
 if(reader.mode){db.quran=db.quran||{ev:{}};db.quran.pos={...(db.quran.pos||{}),[reader.mode]:pg};clearTimeout(reader.posSave);reader.posSave=setTimeout(()=>save(),800)}
 const el=reader.el;el.querySelector('.rtitle').textContent=(reader.mode==='t'?'تلاوة · ':reader.mode==='h'?'حفظ'+(reader.list?' '+n(reader.list.indexOf(pg)+1)+'/'+n(reader.list.length):'')+' · ':'')+surahsOn(pg).join('، ')+' · الجزء '+juzOf(pg);el.querySelector('.rpg').textContent='صفحة '+pg;
 readerStars();localDigits(el);
 const ahead=[readerNext('x',1)||readerNext('x',-1),readerNext('y',-1),readerNext('y',1)].filter(Boolean);
 clearTimeout(reader.pre);reader.pre=setTimeout(async()=>{for(const p of ahead){if(!reader||reader.pg!==pg)return;await sheetFor(p)}},120)}
/* A drawn page, kept for this size: the cropped page fitted to the screen, its pen layer and binding strip. */
function sheetFor(pg){let p=reader.cache.get(pg);if(p)return p;p=drawSheet(pg).catch(()=>null);reader.cache.set(pg,p);
 if(reader.cache.size>8)for(const k of reader.cache.keys()){if(Math.abs(k-reader.pg)>3){reader.cache.delete(k);break}}return p}
/* A page is drawn once at the width of the screen, so the text is as large as it can be, and shrunk only if it is taller
   than the room between the bars. The page itself is never changed inside its frame. (lineCuts and the spreading in
   sheetFit are kept for a page with cuts, but no page gets them now: Mohamed prefers the page untouched.) */
async function drawSheet(pg){const doc=mushafDoc,ip=pg-1+(doc.first||1),R=reader;if(ip<1||ip>doc.numPages)return null;
 const page=await doc.getPage(ip),crop=await cropOf(pg),v=page.getViewport({scale:1}),cw=(crop[2]-crop[0])*v.width,ch=(crop[3]-crop[1])*v.height,{W,H}=R.size,dpr=R.dpr,scale=Math.min(W/cw,H/ch),k=scale*dpr;
 const vp=page.getViewport({scale:k,offsetX:-crop[0]*v.width*k,offsetY:-crop[1]*v.height*k}),src=document.createElement('canvas'),w=Math.floor(cw*scale),h=Math.floor(ch*scale);
 src.width=Math.floor(cw*k);src.height=Math.floor(ch*k);
 const sx=src.getContext('2d');sx.fillStyle='#fff';sx.fillRect(0,0,src.width,src.height);await page.render({canvasContext:sx,viewport:vp}).promise;
 const c=document.createElement('canvas'),sheet=document.createElement('div');sheet.className='sheet '+(pg%2?'right':'left');sheet.dataset.pg=pg;
 const ink=document.createElement('canvas');ink.className='ink';
 sheet.append(c,ink,Object.assign(document.createElement('i'),{className:'spine'}));Object.assign(sheet,{ink,crop,src,main:c,w,h,dpr,cuts:null,pg});
 R.blank=[w,h];return sheet}
/* Where to cut the page between its n lines: near each n-th of the height, the row with the least ink. */
function lineCuts(src,n){const sw=160,sh=Math.round(src.height*sw/src.width),t=document.createElement('canvas');t.width=sw;t.height=sh;const x=t.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,sw,sh);
 const d=x.getImageData(0,0,sw,sh).data,prof=new Float32Array(sh);for(let j=0;j<sh;j++){let a=0;for(let i=0;i<sw;i++){const k=(j*sw+i)*4;if(d[k]+d[k+1]+d[k+2]<450)a++}prof[j]=a}
 const cuts=[0],slot=sh/n;for(let i=1;i<n;i++){let best=Math.round(i*slot),bv=Infinity;for(let j=Math.round((i-.35)*slot);j<=Math.round((i+.35)*slot);j++)if(j>0&&j<sh&&prof[j]<bv){bv=prof[j];best=j}cuts.push(best)}cuts.push(sh);
 for(let i=0;i<n;i++){let a=0;for(let j=cuts[i];j<cuts[i+1];j++)a+=prof[j];if(!a)return null}
 return cuts.map(y=>Math.round(y*src.height/sh))}
/* Lay a drawn page out for the room it has now: spread its lines when there is spare height, else show it as drawn. */
function sheetFit(sh){const box=reader.el.querySelector('.rpage'),room=Math.max(100,box.clientHeight),Hc=Math.max(sh.h,sh.cuts?room:sh.h);
 if(sh.fitH===Hc&&sh.fitRoom===room)return;sh.fitH=Hc;sh.fitRoom=room;const dpr=sh.dpr,src=sh.src,c=sh.main,Ho=Math.round(Hc*dpr),n=sh.cuts?sh.cuts.length-1:1,d=sh.cuts?(Ho-src.height)/n:0;
 c.width=src.width;c.height=Math.max(src.height,Ho);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
 if(!sh.cuts||d<=0){x.drawImage(src,0,0);sh.shift=null}
 else{for(let i=0;i<n;i++){const a=sh.cuts[i],b=sh.cuts[i+1];x.drawImage(src,0,a,src.width,b-a,0,a+i*d+d/2,src.width,b-a)}sh.shift={d,cuts:sh.cuts,hs:src.height,Ho:c.height}}
 const cssH=Math.round(c.height/dpr),fit=Math.min(1,room/cssH);
 for(const e of [c,sh.ink]){e.style.width=Math.round(sh.w*fit)+'px';e.style.height=Math.round(cssH*fit)+'px'}
 sh.ink.width=c.width;sh.ink.height=c.height;sh.style.width=Math.round(sh.w*fit)+'px';sh.style.height=Math.round(cssH*fit)+'px';
 inkPaint(sh.ink,sh.pg,sh.crop,null,sh.shift)}
/* Page heights between the drawn page (fractions of the cropped page) and the laid-out page with spread lines. */
function yOut(f,S){if(!S)return f;const y=f*S.hs;let i=0;while(i<S.cuts.length-2&&y>=S.cuts[i+1])i++;return (y+i*S.d+S.d/2)/S.Ho}
function yIn(f,S){if(!S)return f;const y=f*S.Ho;let i=0;while(i<S.cuts.length-2&&y>=S.cuts[i+1]+(i+1)*S.d)i++;const a=S.cuts[i],b=S.cuts[i+1];return Math.max(a,Math.min(b,y-i*S.d-S.d/2))/S.hs}
function readerInk(sh){reader.ink=sh.ink;reader.crop=sh.crop;reader.shift=sh.shift;inkDraw()}
/* Stars under the page: the latest rating of this page, gold when it is from the last 7 days, faded when older.
   Beside 0, a button erases that latest rating. */
function readerStars(){const el=reader.el.querySelector('.rstars');if(!reader.mode){el.innerHTML='';return}
 const P=quranState()[reader.pg],last=P.rates.at(-1),cur=last?.stars,fresh=last&&between(last.d,today())<7;
 el.className='rstars '+(last?fresh?'fresh':'old':'');
 el.innerHTML='<button data-unrate class="unrate" aria-label="محو التقييم"'+(last?'':' disabled')+'>'+ic('eraser')+'</button><button data-star="0" class="r0'+(cur===0?' on':'')+'" aria-label="صفر نجوم">0</button>'+[1,2,3,4,5].map(k=>'<button data-star="'+k+'" class="'+(cur!=null&&k<=cur?'on':'')+'" aria-label="'+k+' نجوم">★</button>').join('')
  +'<small>'+(last?(fresh?'':'تقييم قديم · ')+fmt(date(last.d),{day:'numeric',month:'short'}):'اضغط النجوم لتقييم هذه الصفحة')+'</small>'}
/* Rating from the reader: one entry per page, mode and day; rating again the same day changes it instead of adding another. */
function readerRate(stars){const pg=reader.pg,k=reader.mode,d=today();db.quran=db.quran||{ev:{}};db.quran.ev=db.quran.ev||{};
 let id=Object.keys(db.quran.ev).find(i=>{const e=db.quran.ev[i];return e.src==='reader'&&e.k===k&&e.a===pg&&e.b===pg&&e.d===d});const before=id?{...db.quran.ev[id]}:null;
 if(!id)id=uid();db.quran.ev[id]={k,a:pg,b:pg,d,at:Date.now(),e:{[pg]:5-stars},src:'reader'};
 if(save()!==true){if(before)db.quran.ev[id]=before;else delete db.quran.ev[id];toast('لم يُحفظ التقييم');return}
 readerStars();localDigits(reader.el.querySelector('.rstars'));
 if(!qLevelUp()&&k==='h'&&reader.list)toast(stars>=qLevel()?'أحسنت، بلغت الصفحة المستوى المقبول. بقي '+n(qNeeds().length)+' صفحة':'ما زالت تحت '+'★'.repeat(qLevel())+'. أعد حفظها ثم قيّمها');
}
/* Erase the latest rating of this page: a one-page entry goes away; in an entry for several pages only this page loses its
   rating (it stays recorded as recited or memorized). Undo puts it back. */
function readerUnrate(){const pg=reader.pg,last=quranState()[pg].rates.at(-1);if(!last)return;const ev=db.quran.ev,before=structuredClone(ev[last.id]);
 const e=ev[last.id];if(e.a===e.b)delete ev[last.id];else{if(e.e){delete e.e[pg];if(!Object.keys(e.e).length)delete e.e}e.u={...(e.u||{}),[pg]:1}}
 const back=()=>{db.quran.ev[last.id]=before;save();if(reader){readerStars();localDigits(reader.el.querySelector('.rstars'))}};
 if(save()!==true){back();toast('لم يُمحَ التقييم');return}
 readerStars();localDigits(reader.el.querySelector('.rstars'));toast('مُحي تقييم الصفحة',back)}
/* Pen marks: db.quran.marks[page][id] = {p:[x,y,x,y…]} in fractions of the whole PDF page, so they fit any screen and crop. */
function inkMarks(pg){return db.quran?.marks?.[pg]||{}}
function inkPaint(c,pg,crop,extra,S){const x=c.getContext('2d'),cw=crop[2]-crop[0],ch=crop[3]-crop[1],X=v=>(v-crop[0])/cw*c.width,Y=v=>yOut((v-crop[1])/ch,S)*c.height;
 x.clearRect(0,0,c.width,c.height);x.strokeStyle='rgba(214,40,40,.9)';x.lineWidth=Math.max(2,c.width/180);x.lineCap=x.lineJoin='round';
 for(const m of [...Object.values(inkMarks(pg)),...(extra?[extra]:[])]){const p=m.p;if(!p||p.length<2)continue;x.beginPath();x.moveTo(X(p[0]),Y(p[1]));for(let i=2;i<p.length;i+=2)x.lineTo(X(p[i]),Y(p[i+1]));if(p.length===2)x.lineTo(X(p[0])+1,Y(p[1]));x.stroke()}}
function inkDraw(extra){if(reader?.ink)inkPaint(reader.ink,reader.pg,reader.crop||[0,0,1,1],extra,reader.shift)}
function inkPoint(e){const r=reader.ink.getBoundingClientRect(),c=reader.crop||[0,0,1,1];return [Math.round(1000*(c[0]+(e.clientX-r.left)/r.width*(c[2]-c[0])))/1000,Math.round(1000*(c[1]+yIn((e.clientY-r.top)/r.height,reader.shift)*(c[3]-c[1])))/1000]}
function inkStart(e){if(!reader.ink)return;reader.drawing={p:inkPoint(e)};e.target.setPointerCapture?.(e.pointerId);inkDraw(reader.drawing)}
function inkMove(e){const [x,y]=inkPoint(e),p=reader.drawing.p;if(Math.hypot(x-p.at(-2),y-p.at(-1))<0.004)return;p.push(x,y);inkDraw(reader.drawing)}
function inkEnd(){const m=reader.drawing;reader.drawing=null;if(!m||m.p.length<4){inkDraw();return}
 db.quran=db.quran||{ev:{}};db.quran.marks=db.quran.marks||{};db.quran.marks[reader.pg]={...(db.quran.marks[reader.pg]||{}),[uid()]:{p:m.p}};save();inkDraw()}
function inkErase(e){if(!reader.ink)return;const [x,y]=inkPoint(e),marks=inkMarks(reader.pg);let best=null,dist=0.03;
 const seg=(ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/L)):0;return Math.hypot(ax+t*dx-x,ay+t*dy-y)};
 for(const [id,m] of Object.entries(marks))for(let i=0;i<m.p.length;i+=2){const d=i+3<m.p.length?seg(m.p[i],m.p[i+1],m.p[i+2],m.p[i+3]):Math.hypot(m.p[i]-x,m.p[i+1]-y);if(d<dist){dist=d;best=id}}
 if(!best){toast('اضغط على الخط الذي تريد مسحه');return}
 delete marks[best];if(!Object.keys(marks).length)delete db.quran.marks[reader.pg];save();inkDraw()}
function readerTool(t){reader.tool=reader.tool===t?'':t;reader.el.classList.toggle('pen',reader.tool==='pen');reader.el.classList.toggle('erase',reader.tool==='erase');
 if(reader.tool)toast(reader.tool==='pen'?'القلم: ارسم خطًا تحت موضع الخطأ. اضغط القلم مرة أخرى للعودة للتصفح':'الممحاة: اضغط على الخط لمسحه')}
function readerClose(){const el=$('#reader');if(reader?.posSave){clearTimeout(reader.posSave);save()}if(el?.open)el.close();try{if(window.Phone?.immersive)Phone.immersive(false);else if(document.fullscreenElement)document.exitFullscreen()}catch{}reader=null;if(page==='القرآن')render()}
/* «انتقل إلى»: the surah and juz of the page shown are already selected, and choosing another goes there at once. The page
   box shows the current page only as a faint hint, so typing a number needs no deleting; it sits at the top with its
   button beside it, so the keyboard never hides the button. */
function readerJump(){const cur=reader.pg,si=SURAH_START.findLastIndex(a=>a<=cur);
 modal('انتقل إلى','<form id="rjump"><label>رقم الصفحة<span class="rjrow"><input name="page" type="number" inputmode="numeric" min="1" max="604" placeholder="'+cur+'" aria-label="رقم الصفحة"><button class="primary" type="submit">انتقل</button></span></label>'
  +sel('surah','السورة',Object.fromEntries(SURAH_NAMES.map((nm,i)=>[i,n(i+1)+'. '+nm])),si)+sel('juz','الجزء',Object.fromEntries(JUZ_START.map((_,i)=>[i,'الجزء '+n(i+1)])),juzOf(cur)-1)+'</form>');
 const f=$('#rjump'),go=pg=>{closeD();readerGo(pg)};
 f.surah.onchange=()=>go(SURAH_START[+f.surah.value]);f.juz.onchange=()=>go(JUZ_START[+f.juz.value]);
 f.onsubmit=e=>{e.preventDefault();const pg=Math.round(+f.page.value);if(!pg||pg<1||pg>QPAGES){f.page.focus();return}go(pg)};
}
document.addEventListener('change',e=>{if(e.target.matches('[data-qper]')){qPeriod=+e.target.value;render()}});
document.addEventListener('toggle',e=>{const d=e.target;if(d.matches?.('details.qgroup')){d.open?qOpen.add(d.dataset.qg):qOpen.delete(d.dataset.qg)}},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const id=b.dataset.id;
 switch(b.dataset.act){
 case 'qpage':qTap(+id);break;
 case 'qclear':qSel=null;render();break;
 case 'qrecord':{const [k,a,c]=id.split('|');qRecord(k,+a,+c);break}
 case 'qdetail':qDetail(+id);break;
 case 'qdel':qDelete(id);break;
 case 'qlist':qList(id);break;
 case 'qview':qView=id;render();break;
 case 'mushaf':mushafOpen(+id||0);break;
 case 'mushafset':mushafSetup(0);break;
 case 'qcont':mushafOpen(0,id);break;
 case 'readerpen':readerTool('pen');break;
 case 'readererase':readerTool('erase');break;
 case 'mushafpick':mushafPick(+id||0);break;
 case 'mushafdel':ask('حذف ملف المصحف من هذا الجهاز؟','يبقى سجل تلاوتك وحفظك كما هو.','حذف',true).then(async ok=>{if(!ok)return;await mushafDel().catch(()=>{});mushafDoc=null;cropBoxes.clear();closeD();toast('حُذف الملف')});break;
 case 'readerclose':readerClose();break;
 case 'readernext':readerTurn(1);break;
 case 'readerprev':readerTurn(-1);break;
 case 'readergo':readerJump();break;
 }});
