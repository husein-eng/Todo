(function(){
'use strict';
var APP_VERSION='1.2',APP_BUILD='20261227-0244';
var KEY='todo-harian-v1';
var state={tasks:[],sort:'priority',tpls:[]};
var memOnly=false;

/* ---------- storage ---------- */
function load(){
  try{
    var r=localStorage.getItem(KEY);
    if(r){
      var p=JSON.parse(r);
      if(p&&Array.isArray(p.tasks)){state.tasks=p.tasks;state.sort=p.sort==='manual'?'manual':'priority';state.group=!!p.group;state.hideMiss=!!p.hideMiss;state.lock=p.lock===false?false:true;state.collapsed=p.collapsed&&typeof p.collapsed==='object'?p.collapsed:{};state.compact=!!p.compact;state.hide=!!p.hide;state.tpls=Array.isArray(p.tpls)?p.tpls:[];state.sync=p.sync&&(p.sync.token||p.vault)?p.sync:null;state.tomb=p.tomb&&typeof p.tomb==='object'?p.tomb:{};state.tplsU=p.tplsU||0;state.order=Array.isArray(p.order)?p.order:null;state.orderU=p.orderU||0;state.vault=p.vault||null;state.dz=p.dz&&typeof p.dz==='object'?p.dz:{};state.cap=p.cap===20?20:10;state.catHue=p.catHue&&typeof p.catHue==='object'?p.catHue:{};state.dzU=p.dzU&&typeof p.dzU==='object'?p.dzU:{};state.pauses=cleanPauses(p.pauses);state.tpauses=cleanTP(p.tpauses);state.catHueU=p.catHueU||{};}
    }
  }catch(e){memOnly=true;}
}
var undoStack=[],lastSnap='',ut;
function snap(){return JSON.stringify({tasks:state.tasks,tpls:state.tpls});}
function persist(){
  var c=state;
  if(state.vault&&state.sync){c=Object.assign({},state);c.sync=Object.assign({},state.sync);delete c.sync.token;delete c.sync.pw;}
  try{localStorage.setItem(KEY,JSON.stringify(c));}
  catch(e){memOnly=true;}
  $('#warn').hidden=!memOnly;
}
function showUndo(){
  $('#undo').hidden=false;clearTimeout(ut);
  ut=setTimeout(function(){$('#undo').hidden=true;},6000);
}
function stamp(){
  var prev={},now=Date.now(),has={},id;
  try{JSON.parse(lastSnap).tasks.forEach(function(t){prev[t.id]=JSON.stringify(t);});}catch(e){}
  state.tomb=state.tomb||{};
  state.tasks.forEach(function(t){has[t.id]=1;if(prev[t.id]!==JSON.stringify(t)){t.u=now;delete state.tomb[t.id];}});
  for(id in prev)if(!has[id])state.tomb[id]=now;
  try{if(JSON.stringify(JSON.parse(lastSnap).tpls||[])!==JSON.stringify(state.tpls||[]))state.tplsU=now;}catch(e){}
}
function save(){
  stamp();
  var now=snap();
  if(now!==lastSnap){
    if(state.sync&&state.sync.token)schedule();
    undoStack.push(lastSnap);
    if(undoStack.length>30)undoStack.shift();
    lastSnap=now;showUndo();
  }
  persist();
}

/* ---------- helpers ---------- */
function $(s){return document.querySelector(s);}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function pad(n){return String(n).padStart(2,'0');}
function ymd(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function parse(s){var a=s.split('-').map(Number);return new Date(a[0],a[1]-1,a[2]);}
function addDays(s,n){var d=parse(s);d.setDate(d.getDate()+n);return ymd(d);}
var HARI=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
var BULAN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function longDate(s){var d=parse(s);return HARI[d.getDay()]+', '+d.getDate()+' '+BULAN[d.getMonth()]+' '+d.getFullYear();}
function shortDate(s){var d=parse(s);return HARI[d.getDay()].slice(0,3)+', '+d.getDate()+' '+BULAN[d.getMonth()].slice(0,3)+' '+d.getFullYear();}
function dm(s){var d=parse(s);return d.getDate()+' '+BULAN[d.getMonth()].slice(0,3);}
var seq=0;
function uid(){return Date.now().toString(36)+(seq++).toString(36)+Math.random().toString(36).slice(2,6);}
function isDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);}
var PRI={3:'Tinggi',2:'Sedang',1:'Rendah'};
var DAYORDER=[1,2,3,4,5,6,0];

var todayStr=ymd(new Date());
var cur=todayStr;
var filterCat='';
var editing=null;
var fDays=[];
var openNotes={};
var calY=new Date().getFullYear(),calM=new Date().getMonth();

/* ---------- logic ---------- */
function weekDays(t){return t.days&&t.days.length?t.days:[parse(t.start).getDay()];}
function visible(t,d){
  if(!t.rec)return t.date===d;
  if(t.skip&&t.skip[d])return false;
  if(d<t.start||(t.end&&d>t.end))return false;
  var f=t.freq||'daily';
  if(f==='daily')return true;
  var dt=parse(d);
  if(f==='weekly')return weekDays(t).indexOf(dt.getDay())>=0;
  if(f==='monthly'){
    var sd=parse(t.start).getDate();
    var last=new Date(dt.getFullYear(),dt.getMonth()+1,0).getDate();
    return dt.getDate()===Math.min(sd,last);
  }
  return false;
}
function recLabel(t){
  var f=t.freq||'daily';
  if(f==='daily')return 'Harian';
  if(f==='monthly')return 'Tiap tgl '+parse(t.start).getDate();
  var ds=weekDays(t).slice();
  if(ds.length===7)return 'Harian';
  ds.sort(function(a,b){return ((a+6)%7)-((b+6)%7);});
  return ds.map(function(d){return HARI[d].slice(0,3);}).join(', ');
}
function pauseList(){return (state.pauses||[]).filter(function(p){return !p.del;});}
function isPaused(d){return pauseList().some(function(p){return d>=p.from&&d<=p.to;});}
function cleanPauses(a){return (Array.isArray(a)?a:[]).filter(function(p){return p&&p.id&&isDate(p.from)&&isDate(p.to)&&p.from<=p.to;}).map(function(p){var o={id:String(p.id),from:p.from,to:p.to,u:+p.u||0};if(p.del)o.del=true;return o;});}
function tasksOn(d){return state.tasks.filter(function(t){return visible(t,d);});}
function tpList(){return (state.tpauses||[]).filter(function(p){return !p.del;});}
function cleanTP(a){return (Array.isArray(a)?a:[]).filter(function(p){return p&&p.id&&p.tid&&isDate(p.from)&&(p.to==null||(isDate(p.to)&&p.from<=p.to));}).map(function(p){var o={id:String(p.id),tid:String(p.tid),from:p.from,to:p.to==null?null:p.to,u:+p.u||0};if(p.del)o.del=true;return o;});}
function taskPausedOn(t,d){return tpList().some(function(p){return p.tid===t.id&&d>=p.from&&(p.to===null||d<=p.to);});}
function tpFor(t,d){var r=tpList().filter(function(p){return p.tid===t.id&&d>=p.from&&(p.to===null||d<=p.to);});return r[0]||null;}
function tpNext(t,d){var r=tpList().filter(function(p){return p.tid===t.id&&p.from>d;}).sort(function(a,b){return a.from<b.from?-1:1;});return r[0]||null;}
function statTasks(d){return tasksOn(d).filter(function(t){return !taskPausedOn(t,d);});}
function dayNeutral(d){if(isPaused(d))return true;var l=tasksOn(d);return l.length>0&&statTasks(d).length===0;}
function stat(d){
  var l=statTasks(d),n=0;
  l.forEach(function(t){if(t.done&&t.done[d])n++;});
  return{total:l.length,done:n,pct:l.length?Math.round(n/l.length*100):0};
}
function pendingTasks(){
  if(cur>todayStr)return [];
  var lo=addDays(todayStr,-30);
  return state.tasks.filter(function(t){
    if(t.rec||t.carried||!t.date)return false;
    if(taskPausedOn(t,t.date))return false;
    if((t.done&&t.done[t.date])||(t.ms&&t.ms[t.date]))return false;
    if(cur===todayStr)return t.date<todayStr&&t.date>=lo;
    return t.date===cur;
  });
}
function persistOrder(ids){
  if(state.lock===false)armLock();
  var map={},slots=[];
  state.tasks.forEach(function(t,i){map[t.id]=t;if(ids.indexOf(t.id)>=0)slots.push(i);});
  ids.forEach(function(id,k){state.tasks[slots[k]]=map[id];});
  state.order=state.tasks.map(function(t){return t.id;});state.orderU=Date.now();
  save();
}

/* ---------- render: day ---------- */
function renderDay(){
  applyPrefs();
  renderBk();
  var st=stat(cur);
  $('#dTitle').textContent=longDate(cur);
  var rel=cur===todayStr?'Hari ini':cur===addDays(todayStr,1)?'Besok':cur===addDays(todayStr,-1)?'Kemarin':'';
  $('#dSub').textContent=(rel?rel+', ':'')+(st.total?st.done+' dari '+st.total+' selesai':'Belum ada kegiatan');
  $('#pick').value=cur;
  $('#dNum').textContent=parse(cur).getDate();
  var wk=parse(cur);wk.setDate(wk.getDate()-((wk.getDay()+6)%7));
  var wh='';
  for(var wi=0;wi<7;wi++){
    var wd=ymd(wk),ws=stat(wd);if(dayNeutral(wd))ws={total:0,done:0,pct:0};
    wh+='<button data-wd="'+wd+'" class="'+(wd===cur?'sel':'')+(wd===todayStr?' td':'')+(wd<todayStr?' past':wd>todayStr?' fut':'')+'" aria-label="'+shortDate(wd)+'"><small>'+HARI[wk.getDay()].slice(0,3)+'</small><b>'+wk.getDate()+'</b><i class="'+(ws.total?(wd>todayStr?'h':(ws.pct===100?'f':ws.pct>0?'p':(wd<todayStr?'z':'h'))):'')+'"></i></button>';
    wk.setDate(wk.getDate()+1);
  }
  $('#week').innerHTML=wh;
  $('#pzNote').hidden=!isPaused(cur);
  $('#pzNote').textContent=L('Hari jeda: tidak dihitung di statistik.','Paused day: not counted in statistics.');
  var g=$('#greet');
  if(cur===todayStr){
    var hr=new Date().getHours(),pre=hr<12?'Good morning':hr<18?'Good afternoon':'Good evening';
    var left=st.total-st.done;
    var hi=statTasks(cur).filter(function(t){return t.pri===3&&!(t.done&&t.done[cur]);}).length;
    g.textContent=pre+'. '+(isPaused(cur)?'Paused today.':(tasksOn(cur).length&&!st.total)?'All tasks paused.':st.total===0?'Nothing planned yet.':left===0?'All done for today.':left+(left===1?' task':' tasks')+' left'+(hi?', '+hi+' high priority.':'.'));
    g.hidden=false;
  }else g.hidden=true;
  var C=263.89;
  $('#rbar').style.strokeDashoffset=C*(1-st.pct/100);
  $('#ring').classList.toggle('full',st.total>0&&st.done===st.total);
  $('#rpct').textContent=st.pct+'%';

  var pend=pendingTasks();
  $('#carry').hidden=pend.length===0;
  if(pend.length){
    $('#carryT').textContent=pend.length+(cur===todayStr?' kegiatan dari hari sebelumnya belum selesai.':' kegiatan di tanggal ini belum selesai.');
  }

  var all=tasksOn(cur);
  var cats=[];
  all.forEach(function(t){catList(t).forEach(function(c){if(cats.indexOf(c)<0)cats.push(c);});});
  cats.sort();
  if(filterCat&&cats.indexOf(filterCat)<0)filterCat='';
  $('#ddCat').hidden=usedCats().length===0;
  $('#chips').innerHTML=cats.length?
    '<button class="ddi" data-cat="" aria-pressed="'+(!filterCat)+'">Semua kategori</button>'+
    cats.map(function(c){return '<button class="ddi" style="'+catVars(c)+'" data-cat="'+esc(c)+'" aria-pressed="'+(filterCat===c)+'"><span class="cdot"></span><span class="ucat">'+esc(c)+'</span></button>';}).join(''):'';
  $('#chips').insertAdjacentHTML('beforeend','<button class="ddi" type="button" data-colors data-ni>'+L('Atur warna…','Edit colors…')+'</button>');
  var cl=$('#catLbl'),cb=$('#ddCat .ddb');
  cl.className=filterCat?'ucat':'';
  cl.textContent=filterCat||'Kategori';
  cb.classList.toggle('catsel',!!filterCat);
  if(filterCat)cb.setAttribute('style',catVars(filterCat));else cb.removeAttribute('style');

  var allCats=[];
  state.tasks.forEach(function(t){catList(t).forEach(function(c){if(allCats.indexOf(c)<0)allCats.push(c);});});
  renderCatSug();
  $('#cats').innerHTML=allCats.sort().map(function(c){return '<option value="'+esc(c)+'">';}).join('');

  $('#tools').hidden=all.length<1;
  $('#tpTxt').textContent=st.done+'/'+st.total+' '+L('selesai','done')+', '+st.pct+'%';
  $('#tprog .bar i').style.width=st.pct+'%';
  $('#tprog').classList.toggle('full',st.total>0&&st.done===st.total);
  $('#sortLbl').textContent=state.sort==='manual'?(state.lock===false?'Manual (terbuka)':'Manual'):'Prioritas';
  Array.prototype.forEach.call(document.querySelectorAll('#tools [data-sort]'),function(b){
    b.setAttribute('aria-pressed',String(b.dataset.sort===state.sort));
  });

  var idx={};
  state.tasks.forEach(function(t,i){idx[t.id]=i;});
  var list=all.filter(function(t){return (!filterCat||hasCat(t,filterCat))&&!(state.hide&&t.done&&t.done[cur])&&!(state.hideMiss&&t.ms&&t.ms[cur]);});
  if(state.sort==='priority'){
    list.sort(function(a,b){
      var da=a.done&&a.done[cur]?1:0,db=b.done&&b.done[cur]?1:0;
      if(da!==db)return da-db;
      if(a.pri!==b.pri)return b.pri-a.pri;
      return idx[a.id]-idx[b.id];
    });
  }
  var ul=$('#list');
  ul.className='list'+(state.sort==='manual'&&!state.group&&state.lock===false?' manual':'')+(selMode?' selmode':'');
  if(!list.length){
    ul.innerHTML='<li class="empty">'+(all.length?'Tidak ada kegiatan yang ditampilkan (selesai atau tersaring).':'Belum ada kegiatan di tanggal ini. Tambahkan lewat kolom di atas.')+'</li>';
    return;
  }
  var itemHtml=function(t){
    var dn=t.done&&t.done[cur];
    var open=!!openNotes[t.id];
    var ms=!!(t.ms&&t.ms[cur]),sb=t.sub||[],sdn=(t.sd&&t.sd[cur])||[],sopen=!!openSubs[t.id];
    var pzp=tpFor(t,cur);
    var tgtH=dn?'<button class="tag tgt'+(dn===2?' off':'')+'" data-act="tgt">'+(dn===2?'Tidak sesuai target':'Sesuai target')+'</button>':'';
    var missH=(dn||pzp)?'':'<button class="tag miss'+(ms?' on':'')+'" data-act="miss">'+(ms?'Terlewat':'Tandai terlewat')+'</button>';
    var subT=sb.length?'<button class="tag sub" data-act="sub" aria-expanded="'+sopen+'">Checklist '+sdn.length+'/'+sb.length+'</button>':'';
    var subH=(sb.length&&sopen)?'<div class="subs">'+sb.map(function(x,i){return '<label class="srow2"><input type="checkbox" data-si="'+i+'"'+(sdn.indexOf(i)>=0?' checked':'')+'><span>'+esc(x)+'</span></label>';}).join('')+'</div>':'';
    return '<li class="item p'+t.pri+(dn?' done':'')+(dn===2?' off':'')+(ms&&!pzp?' missed':'')+(pzp?' paused':'')+(sel[t.id]?' picked':'')+'" data-id="'+t.id+'">'+
      (selMode?'<button class="chk pk" data-act="pick" aria-label="Pilih" aria-pressed="'+(!!sel[t.id])+'">&#10003;</button>':'<button class="chk" data-act="toggle" aria-label="Tandai selesai" aria-pressed="'+(!!dn)+'">&#10003;</button>')+
      '<div class="body"><div class="txt">'+esc(t.text)+'</div><div class="meta">'+
        (pzp?pzTag(pzp,true):'')+
        '<span class="tag">'+PRI[t.pri]+'</span>'+
        catList(t).map(function(c){return '<span class="tag cat" style="'+catVars(c)+'">'+esc(c)+'</span>';}).join('')+
        (t.rec?'<span class="tag rec">'+esc(recLabel(t))+'</span>':'')+
        (t.from?'<span class="tag">Dari '+dm(t.from)+'</span>':'')+
        (t.carried?'<span class="tag">Dipindah</span>':'')+
        tgtH+missH+subT+(t.note?'<button class="tag note" data-act="note" aria-expanded="'+open+'">Catatan</button>':'')+(pzp?'':pzTag(null,false))+
      '</div>'+(t.note&&open?'<div class="notebox">'+esc(t.note)+'</div>':'')+subH+'</div>'+
      '<button class="ic drag" data-act="drag" aria-label="Geser untuk mengubah urutan. Gunakan panah atas dan bawah di keyboard.">&#8801;</button>'+
      '<button class="ic" data-act="tom" aria-label="Pindahkan ke besok">&raquo;</button>'+
      '<button class="ic" data-act="edit" aria-label="Ubah">&#9998;</button>'+
      '<button class="ic" data-act="del" aria-label="Hapus">&#10005;</button>'+
    '</li>';
  };
  ul.innerHTML=renderList(list,itemHtml);
}

/* ---------- render: calendar & history ---------- */
function renderCal(){
  $('#calT').textContent=BULAN[calM]+' '+calY;
  var lead=(new Date(calY,calM,1).getDay()+6)%7;
  var days=new Date(calY,calM+1,0).getDate();
  var h='',i,d;
  ['Sen','Sel','Rab','Kam','Jum','Sab','Min'].forEach(function(n){h+='<div class="dow">'+n+'</div>';});
  for(i=0;i<lead;i++)h+='<div></div>';
  for(d=1;d<=days;d++){
    var ds=calY+'-'+pad(calM+1)+'-'+pad(d);
    var s=stat(ds),style='',cls='';
    if(ds===todayStr)cls='t';
    var pz=dayNeutral(ds);
    if(pz){cls+=' pz';}
    else if(s.total&&ds<=todayStr){
      if(s.pct===100)style='background:var(--ok);color:#0e1a14';
      else if(s.pct===0)style='background:color-mix(in srgb,var(--p3) 24%,var(--surface));color:var(--p3)';
      else style='background:color-mix(in srgb,var(--accent) '+Math.round((0.18+0.6*s.pct/100)*100)+'%,transparent);color:'+(s.pct>=50?'#10131c':'var(--text)');
    }else if(s.total){cls+=' fu';}
    h+='<button class="'+cls+'" style="'+style+'" data-date="'+ds+'" aria-label="'+shortDate(ds)+(pz?': '+L('jeda','paused'):s.total?': '+s.pct+'% selesai':'')+'">'+d+'</button>';
  }
  $('#cal').innerHTML=h;
}
function renderHist(){
  var i,d,s;
  var sum=0,cnt=0;
  for(i=0;i<7;i++){s=stat(addDays(todayStr,-i));if(s.total&&!dayNeutral(addDays(todayStr,-i))){sum+=s.pct;cnt++;}}
  $('#sAvg').textContent=(cnt?Math.round(sum/cnt):0)+'%';
  var streak=0;
  d=todayStr;
  s=stat(d);
  if(!dayNeutral(d)&&!(s.total&&s.done===s.total))d=addDays(d,-1);
  for(i=0;i<800;i++){
    if(dayNeutral(d)){d=addDays(d,-1);continue;}
    s=stat(d);
    if(s.total&&s.done===s.total){streak++;d=addDays(d,-1);}else break;
  }
  $('#sStreak').textContent=streak;

  renderPause();renderYear();renderAllDone();renderCal();renderWeek();renderDzHist();renderCatStats();

  var bars='';
  for(i=13;i>=0;i--){
    d=addDays(todayStr,-i);s=stat(d);
    if(dayNeutral(d))s={total:0,done:0,pct:0};
    var cls=band(s);
    bars+='<button data-date="'+d+'" aria-label="'+shortDate(d)+': '+s.pct+'%" title="'+shortDate(d)+': '+(dayNeutral(d)?L('jeda','paused'):s.pct+'%')+'">'+
      '<i class="'+cls+'" style="height:'+(s.total?Math.max(4,Math.round(s.pct*0.8)):3)+'px"></i><span>'+parse(d).getDate()+'</span></button>';
  }
  $('#chart').innerHTML=bars;

  var rows='',nd=histMore?30:14;
  for(i=0;i<nd;i++){
    d=addDays(todayStr,-i);
    s=stat(d);
    if(dayNeutral(d)){
      rows+='<button class="hrow" data-date="'+d+'"><span>'+shortDate(d)+'</span><small data-ni>'+L('Jeda','Paused')+'</small></button>';
    }else if(s.total){
      rows+='<button class="hrow" data-date="'+d+'"><span>'+shortDate(d)+'</span><small>'+s.done+'/'+s.total+' selesai ('+s.pct+'%)</small>'+
        '<span class="pb"><i class="'+band(s)+'" style="width:'+s.pct+'%"></i></span></button>';
    }
  }
  $('#hlist').innerHTML=rows||'<div class="empty">Riwayat muncul setelah Anda menambahkan kegiatan.</div>';
  $('#dateH').textContent=histMore?'Per tanggal (30 hari terakhir)':'Per tanggal (14 hari terakhir)';
  $('#histMore').textContent=histMore?'Tampilkan 14 hari':'Tampilkan 30 hari';
  $('#histMore').hidden=!rows;
}
$('#calPrev').onclick=function(){calM--;if(calM<0){calM=11;calY--;}renderCal();flash('cin');};
$('#calNext').onclick=function(){calM++;if(calM>11){calM=0;calY++;}renderCal();flash('cin');};

/* ---------- tabs ---------- */
function flash(cls){
  var v=$('#v-hist'),f=window.__fl=window.__fl||{};
  cls.split(' ').forEach(function(k){v.classList.add(k);clearTimeout(f[k]);f[k]=setTimeout(function(){v.classList.remove(k);},1200);});
}
function tab(name){
  try{history.replaceState(null,'',name==='day'?location.pathname+location.search:'#'+name);}catch(e){}
  ['day','pr','dz','hist','data'].forEach(function(n){
    $('#v-'+n).hidden=n!==name;
    $('#t-'+n).setAttribute('aria-selected',n===name);
  });
  if(name!=='day'){selMode=false;sel={};$('#bulk').hidden=true;document.body.classList.remove('bk');}
  openPrSheet(false);
  if(name==='hist')flash('hin cin');
  if(name==='data')renderVer();
  $('#fab').hidden=name!=='day';
  if(name==='pr')renderPr();
  if(name==='dz')renderDz();
  if(name==='hist')renderHist();
  if(name==='day')renderDay();
  window.scrollTo(0,0);
}
$('#t-day').onclick=function(){tab('day');};
$('#t-pr').onclick=function(){tab('pr');};
$('#t-dz').onclick=function(){tab('dz');};
$('#t-hist').onclick=function(){tab('hist');};
$('#t-data').onclick=function(){tab('data');};

/* ---------- date nav ---------- */
$('#prev').onclick=function(){cur=addDays(cur,-1);renderDay();};
$('#next').onclick=function(){cur=addDays(cur,1);renderDay();};
$('#today').onclick=function(){cur=todayStr;renderDay();};
$('#pick').onchange=function(){if(this.value){cur=this.value;renderDay();}};
function goDate(d){cur=d;tab('day');}
function dateClick(e){var b=e.target.closest('[data-date]');if(b)goDate(b.dataset.date);}
$('#chart').onclick=dateClick;
$('#hlist').onclick=dateClick;
$('#cal').onclick=dateClick;

/* ---------- carry over ---------- */
$('#carryBtn').onclick=function(){
  var pend=pendingTasks();
  pend.forEach(function(t){
    t.carried=true;
    state.tasks.push({id:uid(),text:t.text,pri:t.pri,cat:t.cat||'',note:t.note||'',rec:false,date:todayStr,done:{},from:t.date});
  });
  save();
  cur=todayStr;
  renderDay();
  toast(pend.length+' kegiatan dipindahkan ke hari ini');
};

/* ---------- search ---------- */
$('#sbtn').onclick=function(){
  var p=$('#sp');p.hidden=!p.hidden;
  if(!p.hidden){$('#q').focus();renderSearch();}
};
$('#q').oninput=renderSearch;
function renderSearch(){
  var q=$('#q').value.trim().toLowerCase();
  var box=$('#sres');
  if(!q){box.innerHTML='<div class="hint">Ketik untuk mencari di semua tanggal.</div>';return;}
  var hits=state.tasks.filter(function(t){
    return (t.text+' '+(t.cat||'')+' '+(t.note||'')).toLowerCase().indexOf(q)>=0;
  });
  hits.sort(function(a,b){
    var da=a.rec?a.start:a.date,db=b.rec?b.start:b.date;
    return da<db?1:da>db?-1:0;
  });
  hits=hits.slice(0,50);
  if(!hits.length){box.innerHTML='<div class="hint">Tidak ada hasil untuk "'+esc($('#q').value.trim())+'".</div>';return;}
  box.innerHTML=hits.map(function(t){
    var info;
    if(t.rec){
      var n=t.done?Object.keys(t.done).length:0;
      info=recLabel(t)+', mulai '+shortDate(t.start)+', selesai '+n+' kali';
    }else{
      info=shortDate(t.date)+(t.done&&t.done[t.date]?' (selesai)':'')+(t.cat?', '+esc(t.cat):'');
      info=info;
    }
    return '<button class="srow" data-id="'+t.id+'"><span>'+esc(t.text)+'</span><small>'+(t.rec?esc(info):info)+'</small></button>';
  }).join('');
}
$('#sres').onclick=function(e){
  var b=e.target.closest('[data-id]');if(!b)return;
  var t=state.tasks.find(function(x){return x.id===b.dataset.id;});
  if(!t)return;
  cur=t.rec?(visible(t,todayStr)?todayStr:t.start):t.date;
  $('#sp').hidden=true;$('#q').value='';
  renderDay();window.scrollTo(0,0);
};

/* ---------- form ---------- */
function renderDayChips(){
  $('#fDays').innerHTML=DAYORDER.map(function(d){
    return '<button type="button" data-d="'+d+'" aria-pressed="'+(fDays.indexOf(d)>=0)+'">'+HARI[d].slice(0,3)+'</button>';
  }).join('');
}
var SEGP=[['3','Tinggi','High'],['2','Sedang','Medium'],['1','Rendah','Low']],SEGR=[['none','Sekali','Once'],['daily','Harian','Daily'],['weekly','Mingguan','Weekly'],['monthly','Bulanan','Monthly']];
function segSync(){
  function draw(box,sel,list){
    var cur=$(sel).value;
    box.innerHTML=list.map(function(o){return '<button type="button" data-v="'+o[0]+'" aria-pressed="'+(cur===o[0])+'">'+L(o[1],o[2])+'</button>';}).join('');
  }
  draw($('#segPri'),'#fPri',SEGP);draw($('#segRep'),'#fRep',SEGR);
  $('#flPri').textContent=L('Prioritas','Priority');$('#flRep').textContent=L('Ulangi','Repeat');
  $('#flCat').textContent=L('Kategori','Category');$('#flNote').textContent=L('Catatan','Notes');
  $('#fTitle').textContent=editing?L('Ubah kegiatan','Edit task'):L('Kegiatan baru','New task');
  $('#fClose').setAttribute('aria-label',L('Tutup','Close'));
  renderPzSec();
}
$('#segPri').onclick=function(e){var b=e.target.closest('[data-v]');if(!b)return;$('#fPri').value=b.dataset.v;segSync();};
$('#segRep').onclick=function(e){var b=e.target.closest('[data-v]');if(!b)return;$('#fRep').value=b.dataset.v;updateRep();};
$('#fClose').onclick=function(){resetForm();};
function updateRep(){
  var weekly=$('#fRep').value==='weekly';
  if(weekly&&!fDays.length)fDays=[parse(cur).getDay()];
  $('#fDays').hidden=!weekly;
  if(weekly)renderDayChips();
  segSync();
}
$('#fRep').onchange=updateRep;
$('#fDays').onclick=function(e){
  var b=e.target.closest('[data-d]');if(!b)return;
  var d=Number(b.dataset.d),i=fDays.indexOf(d);
  if(i>=0)fDays.splice(i,1);else fDays.push(d);
  renderDayChips();
};
function resetForm(){
  document.body.classList.remove('sh');
  editing=null;fDays=[];
  $('#f').reset();
  $('#fPri').value='2';$('#fRep').value='none';renderCatSug();
  $('#fDays').hidden=true;
  $('#fBtn').textContent='Tambah';segSync();
  $('#fCancel').hidden=true;
}
$('#f').onsubmit=function(e){
  e.preventDefault();
  var text=$('#fText').value.trim();
  if(!text)return;
  var pri=Number($('#fPri').value),cat=normCats($('#fCat').value),rep=$('#fRep').value,note=$('#fNote').value.trim(),sub=$('#fSub').value.split(/\r?\n/).map(function(x){return x.trim();}).filter(Boolean).slice(0,30);
  if(rep==='weekly'&&!fDays.length){toast('Pilih minimal satu hari');return;}
  if(editing){
    var t=state.tasks.find(function(x){return x.id===editing;});
    var v={text:text,pri:pri,cat:cat,note:note,sub:sub},days=fDays.slice();
    var doneEdit=function(){toast('Perubahan disimpan');syncOrder();save();resetForm();renderDay();};
    var applyAll=function(){
      t.text=text;t.pri=pri;t.cat=cat;t.note=note;t.sub=sub;
      if(t.sd)Object.keys(t.sd).forEach(function(k){t.sd[k]=t.sd[k].filter(function(i){return i<sub.length;});if(!t.sd[k].length)delete t.sd[k];});
      if(rep==='none'){
        if(t.rec){t.rec=false;t.date=cur;delete t.start;delete t.end;delete t.freq;delete t.days;}
      }else{
        if(!t.rec){t.rec=true;t.start=t.date||cur;t.end=null;delete t.date;}
        t.freq=rep;
        if(rep==='weekly')t.days=days.slice();else delete t.days;
      }
      doneEdit();
    };
    if(!t){doneEdit();return;}
    if(t.rec&&rep!=='none'){
      var oldDays=(t.freq==='weekly')?weekDays(t).slice().sort().join():'0,1,2,3,4,5,6';
      var changed=text!==t.text||pri!==t.pri||cat!==(t.cat||'')||note!==(t.note||'')||sub.join('\n')!==(t.sub||[]).join('\n')||rep!==(t.freq||'daily')||(rep==='weekly'&&days.slice().sort().join()!==oldDays);
      if(changed){
        var allD=(t.freq==='weekly')?weekDays(t):[0,1,2,3,4,5,6];
        var elig=rep==='weekly'&&t.freq!=='monthly'&&days.every(function(d){return allD.indexOf(d)>=0;})&&days.length<allD.length;
        var btns=[{label:'Hanya tanggal ini',cls:'pri',fn:function(){editDateOnly(t,v);doneEdit();}}];
        if(elig)btns.push({label:'Hanya hari terpilih, mulai tanggal ini',cls:'sec',fn:function(){splitDays(t,v,days);doneEdit();}});
        btns.push({label:'Tanggal ini dan seterusnya',cls:'sec',fn:function(){editFollowing(t,v,rep,days);doneEdit();}});
        btns.push({label:'Semua tanggal',cls:'sec',fn:applyAll});
        btns.push({label:'Batal'});
        modal('Ubah kegiatan berulang','Terapkan perubahan ke tanggal mana?',btns);
        return;
      }
    }
    applyAll();
    return;
  }else{
    var nt={id:uid(),text:text,pri:pri,cat:cat,note:note,sub:sub,rec:rep!=='none',done:{}};
    if(nt.rec){nt.freq=rep;nt.start=cur;nt.end=null;if(rep==='weekly')nt.days=fDays.slice();}
    else nt.date=cur;
    var nrep=nt.rec?supersede(nt):0;
    state.tasks.push(nt);
    toast(nrep?'Menggantikan kegiatan berulang bernama sama mulai tanggal ini':'Kegiatan ditambahkan');
  }
  save();resetForm();renderDay();
};
$('#fCancel').onclick=function(){resetForm();};

/* ---------- tempel daftar ---------- */
var DAYMAP={senin:1,sen:1,selasa:2,sel:2,rabu:3,rab:3,kamis:4,kam:4,jumat:5,jum:5,sabtu:6,sab:6,minggu:0,min:0,ahad:0,mon:1,monday:1,tue:2,tues:2,tuesday:2,wed:3,wednesday:3,thu:4,thur:4,thurs:4,thursday:4,fri:5,friday:5,sat:6,saturday:6,sun:0,sunday:0};
var pDays=[],pSkip={},parsed=[];
function cleanCat(s){return String(s).replace(/^[\s*_#]+|[\s*_:#]+$/g,'').replace(/\s+/g,' ').slice(0,24);}
function parseList(txt,def){
  var out=[],hdr='';
  var bullet=/^(?:[-*\u2022\u2013\u2014]|\d+[.)])\s+/;
  txt.split(/\r?\n/).forEach(function(raw){
    var line=raw.replace(/\t/g,' ').replace(/\*\*/g,'').trim();
    if(!line)return;
    var m=line.match(/^#{1,6}\s+(.+)$/);
    if(m){hdr=cleanCat(m[1]);return;}
    var hadBullet=bullet.test(line);
    line=line.replace(bullet,'');
    var done=false;
    var cb=line.match(/^\[([ xX]?)\]\s*/);
    if(cb){done=cb[1].toLowerCase()==='x';line=line.slice(cb[0].length);hadBullet=true;}
    if(!hadBullet&&/:$/.test(line)){hdr=cleanCat(line);return;}
    line=line.replace(/\*\*/g,'');
    var cat='',pri=0,rec=null,keep=[];
    line.split(/\s+/).forEach(function(w){
      var lw=w.toLowerCase();
      if(w.length>1&&/^#[A-Za-z\u00c0-\u024f]/.test(w)){cat=addCat(cat,cleanCat(w.slice(1).replace(/_/g,' ')));return;}
      if(lw==='!tinggi'||lw==='!penting'||lw==='!high'||lw==='!important'){pri=3;return;}
      if(lw==='!sedang'||lw==='!medium'){pri=2;return;}
      if(lw==='!rendah'||lw==='!low'){pri=1;return;}
      if(w.charAt(0)==='@'&&w.length>1){
        var v=lw.slice(1).replace(/[.,;]+$/,'');
        if(v==='harian'||v==='daily'){rec={freq:'daily'};return;}
        if(v==='bulanan'||v==='monthly'){rec={freq:'monthly'};return;}
        if(v==='sekali'||v==='once'){rec={freq:'none'};return;}
        var ds=[];
        v.split(',').forEach(function(p){
          if(Object.prototype.hasOwnProperty.call(DAYMAP,p)&&ds.indexOf(DAYMAP[p])<0)ds.push(DAYMAP[p]);
        });
        if(ds.length){rec={freq:'weekly',days:ds};return;}
      }
      keep.push(w);
    });
    var text=keep.join(' ').trim().slice(0,200);
    if(!text)return;
    if(rec&&rec.freq==='none')rec=null;
    else if(!rec)rec=def.rec;
    out.push({text:text,cat:cat||hdr||def.cat,pri:pri||def.pri,rec:rec,done:done});
  });
  return out;
}
function readPasteDef(){
  var rep=$('#pRep').value;
  return{pri:Number($('#pPri').value),cat:normCats($('#pCat').value),rec:rep==='none'?null:{freq:rep,days:pDays.slice()}};
}
function renderPDays(){
  $('#pDays').innerHTML=DAYORDER.map(function(d){
    return '<button type="button" data-d="'+d+'" aria-pressed="'+(pDays.indexOf(d)>=0)+'">'+HARI[d].slice(0,3)+'</button>';
  }).join('');
}
function updatePRep(){
  var weekly=$('#pRep').value==='weekly';
  if(weekly&&!pDays.length)pDays=[parse(cur).getDay()];
  $('#pDays').hidden=!weekly;
  if(weekly)renderPDays();
}
function renderPaste(){
  parsed=parseList($('#pText').value,readPasteDef());
  var n=parsed.length;
  var sel=parsed.filter(function(x,i){return !pSkip[i];}).length;
  $('#pvh').textContent=n?(n+' kegiatan terdeteksi untuk '+longDate(cur)+'. Hilangkan centang untuk melewati.'):'Pratinjau muncul setelah Anda menempelkan daftar.';
  $('#pv').innerHTML=parsed.map(function(x,i){
    return '<label class="'+(pSkip[i]?'skip':'')+'"><input type="checkbox" data-i="'+i+'"'+(pSkip[i]?'':' checked')+'>'+
      '<div class="body"><div class="txt">'+esc(x.text)+'</div><div class="meta">'+
      '<span class="tag">'+PRI[x.pri]+'</span>'+
      catList(x).map(function(c){return '<span class="tag cat" style="'+catVars(c)+'">'+esc(c)+'</span>';}).join('')+
      (x.rec?'<span class="tag rec">'+esc(recLabel({freq:x.rec.freq,days:x.rec.days,start:cur}))+'</span>':'')+
      (x.done?'<span class="tag">Selesai</span>':'')+
      '</div></div></label>';
  }).join('');
  $('#pAdd').textContent=sel?('Tambahkan '+sel+' kegiatan'):'Tambahkan';
  $('#pAdd').disabled=!sel;
}
$('#pasteBtn').onclick=function(){
  var p=$('#paste');
  p.hidden=!p.hidden;
  if(!p.hidden){updatePRep();renderPaste();renderTpl();$('#pText').focus();p.scrollIntoView({block:'start'});}
};
$('#pClose').onclick=function(){$('#paste').hidden=true;};
$('#pText').oninput=function(){pSkip={};renderPaste();};
$('#pPri').onchange=renderPaste;
$('#pCat').oninput=renderPaste;
$('#pRep').onchange=function(){updatePRep();renderPaste();};
$('#pDays').onclick=function(e){
  var b=e.target.closest('[data-d]');if(!b)return;
  var d=Number(b.dataset.d),i=pDays.indexOf(d);
  if(i>=0)pDays.splice(i,1);else pDays.push(d);
  if(!pDays.length)pDays=[d];
  renderPDays();renderPaste();
};
$('#pv').onchange=function(e){
  var c=e.target.closest('[data-i]');if(!c)return;
  pSkip[c.dataset.i]=!c.checked;
  renderPaste();
};
$('#pAdd').onclick=function(){
  var items=parsed.filter(function(x,i){return !pSkip[i];});
  if(!items.length)return;
  items.forEach(function(x){
    var nt={id:uid(),text:x.text,pri:x.pri,cat:x.cat,note:'',rec:!!x.rec,done:{}};
    if(x.rec){
      nt.freq=x.rec.freq;nt.start=cur;nt.end=null;
      if(x.rec.freq==='weekly')nt.days=(x.rec.days&&x.rec.days.length?x.rec.days:[parse(cur).getDay()]).slice();
    }else nt.date=cur;
    if(x.done)nt.done[cur]=true;
    if(nt.rec)supersede(nt);
    state.tasks.push(nt);
  });
  save();
  var n=items.length;
  $('#pText').value='';pSkip={};
  $('#paste').hidden=true;
  renderDay();
  toast(n+' kegiatan ditambahkan');
  window.scrollTo(0,0);
};

/* ---------- tema, statistik, template, undo ---------- */
function applyPrefs(){
  document.body.classList.toggle('compact',!!state.compact);
  $('#tCompact').setAttribute('aria-pressed',String(!!state.compact));
  $('#tHide').setAttribute('aria-pressed',String(!!state.hide));
  $('#tHideMiss').setAttribute('aria-pressed',String(!!state.hideMiss));
  $('#tGroup').setAttribute('aria-pressed',String(!!state.group));
  $('#tSelect').setAttribute('aria-pressed',String(selMode));
  var lk=state.lock!==false;
  $('#tLock').hidden=!(state.sort==='manual'&&!state.group);
  $('#tLock').textContent=lk?'Urutan terkunci':'Urutan terbuka';
  $('#tLock').setAttribute('aria-pressed',String(!lk));
  var vis=tasksOn(cur),n=vis.filter(function(t){return sel[t.id];}).length;
  $('#bulk').hidden=!selMode;
  $('#bCount').textContent=n+' kegiatan dipilih';
  document.body.classList.toggle('bk',selMode);
}
var catWide=false;
function renderCatStats(){
  var m={},i,d;
  for(i=0;i<(catWide?30:14);i++){
    d=addDays(todayStr,-i);
    if(!dayNeutral(d))statTasks(d).forEach(function(t){
      (catList(t).length?catList(t):['Tanpa kategori']).forEach(function(c){var o=m[c]||(m[c]={n:0,t:0});o.t++;if(t.done&&t.done[d])o.n++;});
    });
  }
  var keys=Object.keys(m).sort(function(a,b){return m[b].t-m[a].t;});
  $('#catStats').innerHTML=keys.length?keys.map(function(c){
    var o=m[c],pc=Math.round(o.n/o.t*100);
    return '<div class="hrow'+(c==='Tanpa kategori'?'':' catrow')+'"'+(c==='Tanpa kategori'?'':' style="'+catVars(c)+'"')+'><span>'+esc(c)+'</span><small>'+o.n+'/'+o.t+' selesai ('+pc+'%)</small><span class="pb"><i class="'+(pc===100?'f':'')+'" style="width:'+pc+'%"></i></span></div>';
  }).join(''):'<div class="empty">Belum ada data.</div>';
  $('#catH').textContent=catWide?'Per kategori (30 hari)':'Per kategori (14 hari)';
  $('#catMore').textContent=catWide?'Tampilkan 14 hari':'Tampilkan 30 hari';
  $('#catMore').hidden=!keys.length;
}
$('#catMore').onclick=function(){catWide=!catWide;renderCatStats();};
function renderTpl(){
  var l=state.tpls||[];
  $('#pTpl').hidden=!l.length;
  $('#pTpl').innerHTML=l.map(function(t,i){
    return '<button type="button" class="chip" data-tl="'+i+'">'+esc(t.name)+'</button><button type="button" class="chip" data-td="'+i+'" aria-label="Hapus template '+esc(t.name)+'">&times;</button>';
  }).join('');
}
$('#pSave').onclick=function(){
  var txt=$('#pText').value.trim();
  if(!txt){toast('Tempel daftar dulu');return;}
  var name=prompt(tr('Nama template:'));
  if(!name||!name.trim())return;
  state.tpls=state.tpls||[];
  state.tpls.push({name:name.trim().slice(0,24),text:txt});
  save();renderTpl();toast('Template disimpan');
};
$('#pTpl').onclick=function(e){
  var l=e.target.closest('[data-tl]'),d=e.target.closest('[data-td]');
  if(l){var t=state.tpls[Number(l.dataset.tl)];if(t){$('#pText').value=t.text;pSkip={};renderPaste();}}
  else if(d){
    var i=Number(d.dataset.td),t2=state.tpls[i];if(!t2)return;
    modal('Hapus template?','Template "'+t2.name+'" akan dihapus.',[
      {label:'Hapus',cls:'dng',fn:function(){state.tpls.splice(i,1);save();renderTpl();}},
      {label:'Batal'}
    ]);
  }
};
$('#undo').onclick=function(){
  if(!undoStack.length)return;
  var p=JSON.parse(undoStack.pop());
  var tn=Date.now(),had={},has={},xi;
  state.tomb=state.tomb||{};
  state.tasks.forEach(function(t){had[t.id]=1;});
  state.tasks=p.tasks;state.tpls=p.tpls||[];state.tplsU=tn;state.order=p.tasks.map(function(t){return t.id;});state.orderU=tn;
  state.tasks.forEach(function(t){has[t.id]=1;t.u=tn;delete state.tomb[t.id];});
  for(xi in had)if(!has[xi])state.tomb[xi]=tn;
  lastSnap=snap();persist();
  if(state.sync&&state.sync.token)schedule();
  if(undoStack.length)showUndo();else $('#undo').hidden=true;
  if(!$('#v-hist').hidden)renderHist();else renderDay();
  renderTpl();toast('Dibatalkan');
};

/* ---------- grup, pilih banyak, pintasan ---------- */
var selMode=false,sel={};
function renderList(list,fn){
  if(!state.group)return list.map(fn).join('');
  var g={};
  list.forEach(function(t){var c=catList(t)[0]||'';(g[c]=g[c]||[]).push(t);});
  var keys=Object.keys(g).sort(function(a,b){return a===''?1:b===''?-1:a.localeCompare(b);});
  return keys.map(function(c){
    var a=g[c],n=a.filter(function(t){return t.done&&t.done[cur];}).length;
    var col=state.collapsed&&state.collapsed[c];
    return '<li class="gh"><button class="ghb"'+(c?' style="'+catVars(c)+'"':'')+' data-gt="'+esc(c)+'" aria-expanded="'+(!col)+'"><span class="chev">'+(col?'&#9656;':'&#9662;')+'</span><b>'+esc(c||'Tanpa kategori')+'</b><small>'+n+'/'+a.length+'</small><span class="pb"><i style="width:'+Math.round(n/a.length*100)+'%"></i></span></button></li>'+(col?'':a.map(fn).join(''));
  }).join('');
}
$('#list').addEventListener('click',function(e){
  var h=e.target.closest('[data-gt]');if(!h)return;
  state.collapsed=state.collapsed||{};
  state.collapsed[h.dataset.gt]=!state.collapsed[h.dataset.gt];
  persist();renderDay();
});
$('#bulk').onclick=function(e){
  var b=e.target.closest('[data-b]');if(!b)return;
  var act=b.dataset.b;
  var vis=tasksOn(cur).filter(function(t){return !filterCat||hasCat(t,filterCat);});
  var picked=vis.filter(function(t){return sel[t.id];});
  function finish(msg){selMode=false;sel={};renderDay();if(msg)toast(msg);}
  if(act==='exit'){finish();return;}
  if(act==='all'){var all=picked.length===vis.length;vis.forEach(function(t){sel[t.id]=!all;});renderDay();return;}
  if(!picked.length){toast('Pilih kegiatan dulu');return;}
  if(act==='miss'){
    var allm=picked.every(function(t){return t.ms&&t.ms[cur];});
    picked.forEach(function(t){t.ms=t.ms||{};if(allm)delete t.ms[cur];else{t.ms[cur]=true;if(t.done)delete t.done[cur];}});
    save();finish(picked.length+' kegiatan diperbarui');
  }else if(act==='done'){
    var every=picked.every(function(t){return t.done&&t.done[cur];});
    picked.forEach(function(t){t.done=t.done||{};if(every)delete t.done[cur];else{t.done[cur]=true;if(t.ms)delete t.ms[cur];}});
    save();finish(picked.length+' kegiatan diperbarui');
  }else if(act==='cat'){
    var c=prompt(tr('Kategori baru (kosongkan untuk menghapus kategori):'),'');
    if(c===null)return;
    c=normCats(c);picked.forEach(function(t){t.cat=c;});
    save();finish('Kategori diubah');
  }else if(act==='move'){
    var d=prompt(tr('Pindah ke tanggal (format 2026-10-27). Kegiatan berulang tidak ikut dipindah:'),addDays(cur,1));
    if(d===null)return;
    d=d.trim();
    if(!isDate(d)){toast('Format tanggal tidak valid');return;}
    var n=0;
    picked.forEach(function(t){if(!t.rec){t.date=d;t.done={};n++;}});
    save();finish(n+' kegiatan dipindahkan');
  }else if(act==='del'){
    var nr=picked.filter(function(t){return t.rec;}).length;
    var removeAll=function(){var ids={};picked.forEach(function(t){ids[t.id]=1;});state.tasks=state.tasks.filter(function(t){return !ids[t.id];});save();finish('Dihapus');};
    var dayOnly=function(){var ids={};picked.forEach(function(t){if(t.rec){t.skip=t.skip||{};t.skip[cur]=true;}else ids[t.id]=1;});state.tasks=state.tasks.filter(function(t){return !ids[t.id];});save();finish('Dihapus');};
    if(!nr)modal('Hapus '+picked.length+' kegiatan?','Kegiatan yang dipilih akan dihapus. Anda masih bisa menekan Urungkan.',[{label:'Hapus',cls:'dng',fn:removeAll},{label:'Batal'}]);
    else modal('Hapus '+picked.length+' kegiatan?','Kegiatan berulang bisa dilewati hanya pada tanggal ini atau dihapus di semua hari. Kegiatan sekali-saja dihapus. Anda masih bisa menekan Urungkan.',[
      {label:'Hapus hanya di tanggal ini',cls:'pri',fn:dayOnly},
      {label:'Hapus permanen di semua hari',cls:'dng',fn:removeAll},
      {label:'Batal'}
    ]);
  }
};
document.addEventListener('keydown',function(e){
  if(e.ctrlKey||e.metaKey||e.altKey||$('#v-day').hidden)return;
  var tg=e.target.tagName;
  if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
  if(e.key==='n'){e.preventDefault();$('#fText').focus();}
  else if(e.key==='/'){e.preventDefault();$('#sp').hidden=false;$('#q').focus();renderSearch();}
});

/* ---------- sheet & minggu ---------- */
$('#week').onclick=function(e){var b=e.target.closest('[data-wd]');if(b){cur=b.dataset.wd;renderDay();}};
$('#fab').onclick=function(){
  if(document.body.classList.contains('sh')){resetForm();return;}
  document.body.classList.add('sh');$('#fText').focus();
};
$('#scrim').onclick=function(){resetForm();openPrSheet(false);};
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){closeDd();if(!$('#prSheet').hidden)openPrSheet(false);else if(!$('#paste').hidden)$('#paste').hidden=true;else resetForm();}
});

/* ---------- sinkron GitHub Gist ---------- */
var FN='todo-harian.enc.json',busy=false,again=false,lastStat='',syncT;
function gh(path,opt){
  opt=opt||{};
  var h={'Authorization':'Bearer '+state.sync.token,'Accept':'application/vnd.github+json'};
  if(opt.body)h['Content-Type']='application/json';
  return fetch('https://api.github.com'+path,{method:opt.method||'GET',headers:h,body:opt.body?JSON.stringify(opt.body):undefined,cache:'no-cache'}).then(function(r){
    if(!r.ok){var er=new Error(r.status===401?'Token ditolak. Buat token baru.':'GitHub error '+r.status);er.status=r.status;throw er;}
    return r.json();
  });
}
function b64(buf){var a=new Uint8Array(buf),t='';for(var i=0;i<a.length;i++)t+=String.fromCharCode(a[i]);return btoa(t);}
function unb64(t){var b=atob(t),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;}
var KC={};
function getKey(pw,salt){
  var id=pw+'|'+b64(salt);
  if(KC.id===id)return Promise.resolve(KC.key);
  return crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']).then(function(k){
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:250000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }).then(function(key){KC={id:id,key:key};return key;});
}
function encrypt(obj,pw,salt){
  var iv=crypto.getRandomValues(new Uint8Array(12));
  return getKey(pw,salt).then(function(key){
    return crypto.subtle.encrypt({name:'AES-GCM',iv:iv},key,new TextEncoder().encode(JSON.stringify(obj)));
  }).then(function(ct){return{v:2,alg:'AES-GCM',kdf:'PBKDF2-SHA256',iter:250000,salt:b64(salt),iv:b64(iv),data:b64(ct)};});
}
function decrypt(env,pw){
  return getKey(pw,unb64(env.salt)).then(function(key){
    return crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(env.iv)},key,unb64(env.data));
  }).then(function(pt){return JSON.parse(new TextDecoder().decode(pt));});
}
function sortObj(o){if(!o||typeof o!=='object')return o;var r={};Object.keys(o).sort().forEach(function(k){r[k]=sortObj(o[k]);});return r;}
function payload(m){return{v:1,tasks:m.tasks,tomb:m.tomb||{},tpls:m.tpls||[],tplsU:m.tplsU||0,order:m.order||null,orderU:m.orderU||0,catHue:m.catHue||{},dz:m.dz||{},dzU:m.dzU||{},pauses:m.pauses||[],tpauses:m.tpauses||[],catHueU:m.catHueU||{}};}
function normalize(r){
  var tb=r.tomb||{};
  return JSON.stringify({t:(r.tasks||[]).slice().sort(function(a,b){return a.id<b.id?-1:1;}),b:Object.keys(tb).sort().map(function(k){return[k,tb[k]];}),l:r.tpls||[],u:r.tplsU||0,o:r.order||null,ou:r.orderU||0,h:Object.keys(r.catHue||{}).sort().map(function(k){return[k,r.catHue[k]];}),z:sortObj(r.dz||{}),zu:sortObj(r.dzU||{}),cu:sortObj(r.catHueU||{}),p:cleanPauses(r.pauses).sort(function(a,b){return a.id<b.id?-1:1;}),tp:cleanTP(r.tpauses).sort(function(a,b){return a.id<b.id?-1:1;})});
}
function readFile(g){
  var f=g.files&&g.files[FN];
  if(!f)return Promise.resolve(null);
  var get=f.truncated?fetch(f.raw_url).then(function(r){return r.text();}):Promise.resolve(f.content);
  return get.then(function(t){try{return JSON.parse(t);}catch(e){return null;}});
}
function merge(r){
  var tomb={},k,map={},order=[],cut=Date.now()-60*864e5;
  [state.tomb||{},r.tomb||{}].forEach(function(o){for(k in o)tomb[k]=Math.max(tomb[k]||0,o[k]);});
  state.tasks.concat(Array.isArray(r.tasks)?r.tasks:[]).forEach(function(t){
    if(!t||!t.id||typeof t.text!=='string')return;
    var c=map[t.id];
    if(!c){map[t.id]=t;order.push(t.id);}else if((t.u||0)>(c.u||0))map[t.id]=t;
  });
  var tasks=[];
  order.forEach(function(id){
    var t=map[id];
    if(tomb[id]&&tomb[id]>=(t.u||0))return;
    delete tomb[id];tasks.push(t);
  });
  for(k in tomb)if(tomb[k]<cut)delete tomb[k];
  var remoteNewer=(r.tplsU||0)>(state.tplsU||0);
  var rOrd=(r.orderU||0)>(state.orderU||0),ord=rOrd?r.order:state.order,ou=Math.max(r.orderU||0,state.orderU||0);
  if(Array.isArray(ord)){var ix={};ord.forEach(function(id,i){ix[id]=i;});tasks.sort(function(a,b){return (a.id in ix?ix[a.id]:1e9)-(b.id in ix?ix[b.id]:1e9);});}
  var chm={},chu={},ck;[[state.catHue||{},state.catHueU||{}],[r.catHue||{},r.catHueU||{}]].forEach(function(s){for(ck in s[0]){var u=+s[1][ck]||0,had=ck in chm,pu=chu[ck]||0;
    if(!had||u>pu||(u===pu&&s[0][ck]<chm[ck])){chm[ck]=s[0][ck];if(u)chu[ck]=u;}}});
  var dzm={},dzu={},cutD=addDays(todayStr,-120),dk={};
  Object.keys(state.dz||{}).concat(Object.keys(r.dz||{})).forEach(function(d){dk[d]=1;});
  Object.keys(dk).forEach(function(d){
    if(d<cutD)return;
    ['am','pm'].forEach(function(p){
      var key=d+'|'+p;
      function rec(o,u){
        var x=(o&&o[d])||{},tp=x[p],dn=x['d_'+p],sum=0,q;
        if(!tp&&!dn)return null;
        for(q in tp)sum+=tp[q];
        return{tp:tp||{},dn:dn,ts:(u&&u[key])||1,sum:sum};
      }
      var a=rec(state.dz,state.dzU),b=rec(r.dz,r.dzU),w=a;
      if(b&&(!a||b.ts>a.ts||(b.ts===a.ts&&b.sum>a.sum)))w=b;
      if(!w)return;
      dzm[d]=dzm[d]||{};dzm[d][p]=w.tp;
      if(w.dn)dzm[d]['d_'+p]=w.dn;
      dzu[key]=w.ts;
    });
  });
  var pzm={};cleanPauses(state.pauses).concat(cleanPauses(r.pauses)).forEach(function(p){var c=pzm[p.id];if(!c||p.u>c.u||(p.u===c.u&&p.del))pzm[p.id]=p;});
  var tpm={};cleanTP(state.tpauses).concat(cleanTP(r.tpauses)).forEach(function(p){var c=tpm[p.id];if(!c||p.u>c.u||(p.u===c.u&&p.del))tpm[p.id]=p;});
  return{tpauses:Object.keys(tpm).sort().map(function(k){return tpm[k];}),pauses:Object.keys(pzm).sort().map(function(k){return pzm[k];}),dz:dzm,dzU:dzu,catHue:chm,catHueU:chu,tasks:tasks,tomb:tomb,tpls:remoteNewer&&Array.isArray(r.tpls)?r.tpls:(state.tpls||[]),tplsU:Math.max(r.tplsU||0,state.tplsU||0),order:Array.isArray(ord)?ord:null,orderU:ou};
}
function findGist(page){
  return gh('/gists?per_page=100&page='+page).then(function(list){
    var g=list.filter(function(x){return x.files&&x.files[FN];})[0];
    if(g||list.length<100||page>=3)return g||null;
    return findGist(page+1);
  });
}
function findOrCreate(){
  return findGist(1).then(function(g){
    if(g){state.sync.gid=g.id;persist();return gh('/gists/'+g.id);}
    if(!state.sync.salt)state.sync.salt=b64(crypto.getRandomValues(new Uint8Array(16)));
    return encrypt(payload(state),state.sync.pw,unb64(state.sync.salt)).then(function(env){
      var files={};files[FN]={content:JSON.stringify(env)};
      return gh('/gists',{method:'POST',body:{description:'todo-harian sync (terenkripsi)',public:false,files:files}});
    }).then(function(c){state.sync.gid=c.id;persist();return c;});
  });
}
function setStat(m){lastStat=m;renderSync();}
function schedule(){clearTimeout(syncT);syncT=setTimeout(doSync,1000);}
function doSync(){
  var sy=state.sync;
  if(!sy||!sy.token||!sy.pw)return;
  if(!(window.crypto&&crypto.subtle)){setStat('Browser ini tidak mendukung enkripsi, sinkron dinonaktifkan.');return;}
  if(typeof drag!=='undefined'&&drag)return;
  if(busy){again=true;return;}
  if(!navigator.onLine){setStat('Offline. Akan disinkron saat online.');return;}
  busy=true;
  (sy.gid?gh('/gists/'+sy.gid):findOrCreate()).then(function(g){
    return readFile(g).then(function(env){
      if(env&&env.data){
        sy.salt=env.salt;
        return decrypt(env,sy.pw).catch(function(){var er=new Error('Kata sandi salah atau data rusak.');er.status='pw';throw er;});
      }
      return null;
    }).then(function(rem){
      var m=merge(rem||{}),out=payload(m);
      var changed=!rem||normalize(rem)!==normalize(out);
      var b4=snap(),z4=JSON.stringify([state.dz,state.pauses||[],state.tpauses||[],state.catHue||{}]);
      state.pauses=m.pauses;state.tpauses=m.tpauses;state.catHueU=m.catHueU;state.tasks=m.tasks;state.tomb=m.tomb;state.tpls=m.tpls;state.tplsU=m.tplsU;state.order=m.order;state.orderU=m.orderU;state.catHue=m.catHue||state.catHue;state.dz=m.dz||state.dz;state.dzU=m.dzU||state.dzU;
      var ch=snap()!==b4||JSON.stringify([state.dz,state.pauses||[],state.tpauses||[],state.catHue||{}])!==z4;
      lastSnap=snap();persist();
      if(ch){if(!$('#v-hist').hidden)renderHist();else if(!$('#v-dz').hidden)renderDz();else if($('#v-pr').hidden)renderDay();}
      if(changed){
        if(!sy.salt)sy.salt=b64(crypto.getRandomValues(new Uint8Array(16)));
        return encrypt(out,sy.pw,unb64(sy.salt)).then(function(env2){
          var f={};f[FN]={content:JSON.stringify(env2)};
          return gh('/gists/'+sy.gid,{method:'PATCH',body:{files:f}});
        });
      }
    });
  }).then(function(){sy.last=Date.now();persist();setStat('');})
  .catch(function(e){
    if(e.status===401){state.sync=null;persist();toast(e.message);setStat('');}
    else if(e.status===404&&sy.gid){sy.gid=null;persist();again=true;setStat('');}
    else setStat('Gagal: '+(e.message||'tidak ada koneksi'));
  }).then(function(){busy=false;if(again){again=false;doSync();}});
}
function renderSync(){
  var on=!!(state.sync&&state.sync.token&&state.sync.pw);
  $('#gHint').hidden=!(state.sync&&state.sync.token&&!state.sync.pw);
  $('#gOffBlock').hidden=on;$('#gOnBlock').hidden=!on;
  if(!on)return;
  var t=state.sync.last?'Terakhir sinkron: '+new Date(state.sync.last).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'Belum pernah sinkron';
  $('#gStat').textContent=lastStat||t;
}
$('#gConn').onclick=function(){
  var tk=$('#gTok').value.trim()||(state.sync&&state.sync.token)||'';
  var pw=$('#gPw').value;
  if(!tk){toast('Tempel token dulu');return;}
  if(pw.length<12){toast('Kata sandi minimal 12 karakter');return;}
  state.sync={token:tk,pw:pw};$('#gTok').value='';$('#gPw').value='';if(PK)saveVault();persist();renderSync();doSync();
};
$('#gNow').onclick=function(){setStat('Menyinkron...');doSync();};
$('#gOff').onclick=function(){
  modal('Putuskan sinkron?','Token dihapus dari perangkat ini. Data di perangkat dan di Gist tetap ada.',[
    {label:'Putuskan',cls:'dng',fn:function(){state.sync=null;if(PK)saveVault();persist();renderSync();toast('Sinkron diputus');}},
    {label:'Batal'}
  ]);
};
document.addEventListener('visibilitychange',function(){if(!document.hidden)doSync();});
window.addEventListener('online',doSync);
window.addEventListener('focus',doSync);
setInterval(function(){if(!document.hidden)doSync();},5000);

/* ---------- bahasa / language ---------- */
var LANG='en';
try{LANG=localStorage.getItem('todo-lang')||'en';}catch(e){}
var HID=HARI.slice(),BID=BULAN.slice(),PID={1:PRI[1],2:PRI[2],3:PRI[3]};
var HEN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
var BEN=['January','February','March','April','May','June','July','August','September','October','November','December'];
var PEN={1:'Low',2:'Medium',3:'High'};
function setArr(){
  var h=LANG==='en'?HEN:HID,b=LANG==='en'?BEN:BID,q=LANG==='en'?PEN:PID,i;
  for(i=0;i<7;i++)HARI[i]=h[i];
  for(i=0;i<12;i++)BULAN[i]=b[i];
  for(i=1;i<4;i++)PRI[i]=q[i];
}
function P(n,w){return n+' '+w+(String(n)==='1'?'':'s');}
var DICT={
'Jeda':'Paused',
'Tandai dzikir pagi selesai (hafalan)':'Mark morning adhkar done (from memory)','Tandai dzikir petang selesai (hafalan)':'Mark evening adhkar done (from memory)',
'Dzikir pagi selesai (hafalan)':'Morning adhkar complete (from memory)','Dzikir petang selesai (hafalan)':'Evening adhkar complete (from memory)','Dihitung':'Counted','Hafalan':'From memory',
'Reset dzikir pagi':'Reset morning adhkar','Reset dzikir petang':'Reset evening adhkar',
'Reset hitungan dzikir pagi?':'Reset morning adhkar counts?','Reset hitungan dzikir petang?':'Reset evening adhkar counts?',
'Semua hitungan sesi ini kembali ke 0.':'All counts for this session go back to 0.','Reset':'Reset','Hitungan direset':'Counts reset',
'Dzikir pagi ditandai selesai (hafalan)':'Morning adhkar marked as done (from memory)','Dzikir petang ditandai selesai (hafalan)':'Evening adhkar marked as done (from memory)',
'Hari selesai semua':'All-done days',
'Per kategori (14 hari)':'By category (14 days)',
'Cadangkan':'Back up','Nanti':'Later',
'Ubah kegiatan berulang':'Edit repeating task','Terapkan perubahan ke tanggal mana?':'Apply the changes to which dates?',
'Hanya tanggal ini':'This date only','Hanya hari terpilih, mulai tanggal ini':'Only the selected weekdays, from this date',
'Tanggal ini dan seterusnya':'This and following dates','Semua tanggal':'All dates',
'Per tanggal (14 hari terakhir)':'By date (last 14 days)','Tampilkan 30 hari':'Show 30 days','Tampilkan 14 hari':'Show 14 days',
'Menggantikan kegiatan berulang bernama sama mulai tanggal ini':'Replaced the repeating task with the same name from this date',
'Terlewat':'Missed','Tandai terlewat':'Mark as missed','Sembunyikan terlewat':'Hide missed',
'Semua kategori':'All categories','Tampilan':'View','Manual (terbuka)':'Manual (unlocked)',
'Hapus hanya di tanggal ini':'Delete on this date only','Hapus permanen di semua hari':'Delete permanently on all days',
'Kegiatan berulang bisa dilewati hanya pada tanggal ini atau dihapus di semua hari. Kegiatan sekali-saja dihapus. Anda masih bisa menekan Urungkan.':'Repeating tasks can be skipped on this date only or deleted on all days. One-time tasks are deleted. You can still tap Undo.',
'Per tanggal (30 hari terakhir)':'By date (last 30 days)',
'Sholat':'Prayer','Waktu sholat':'Prayer times','Lokasi dan metode':'Location and method','Gunakan lokasi saya':'Use my location',
'Kota':'City','Lintang':'Latitude','Bujur':'Longitude','Metode perhitungan':'Calculation method','Ashar':'Asr',
'Kemenag RI (perkiraan)':'Kemenag Indonesia (approximate)','Singapura (MUIS)':'Singapore (MUIS)','Liga Muslim Dunia':'Muslim World League','Umm al-Qura':'Umm al-Qura',
'Ashar standar (Syafi\u2019i)':'Standard Asr (Shafi\u2019i)','Ashar Hanafi':'Hanafi Asr',
'Waktu dihitung di perangkat ini dengan pustaka Adhan (MIT) memakai koordinat dan metode di atas, jadi bisa dipakai tanpa internet. Hasilnya perkiraan dan bisa berbeda 1 sampai 2 menit dari jadwal resmi Kemenag atau masjid setempat. Mohon cocokkan dengan jadwal yang Anda percaya. Waktu ditampilkan mengikuti zona waktu perangkat ini, dan lokasi hanya disimpan di perangkat ini.':'Times are calculated on this device with the Adhan library (MIT) using the coordinates and method above, so they work without internet. Results are approximate and may differ by 1 to 2 minutes from the official Kemenag schedule or your local mosque. Please check against a schedule you trust. Times follow this device time zone, and the location is stored only on this device.',
'Lokasi diperbarui':'Location updated','Lokasi ditolak atau tidak tersedia':'Location denied or unavailable','Lokasi tidak tersedia':'Location is not available','Koordinat tidak valid':'Invalid coordinates',
'Sesuai target':'On target','Tidak sesuai target':'Off target','Pindahkan ke besok':'Move to tomorrow','Dipindahkan ke besok':'Moved to tomorrow',
'Checklist (satu per baris)':'Checklist (one per line)','Tema':'Theme','Tema gelap':'Dark theme','Tema terang':'Light theme','Tema otomatis':'Auto theme',
'Ringkasan minggu ini':'This week summary','Dzikir (7 hari)':'Adhkar (7 days)','Ketukan maks.':'Max taps',
'Dzikir pagi selesai':'Morning adhkar complete','Dzikir petang selesai':'Evening adhkar complete',
'Ketuk angka di kartu untuk menghitung. Bacaan di atas batas dibagi rata, misalnya 100\u00d7 dengan batas 10 berarti 10 ketukan @10\u00d7.':'Tap the number on a card to count. Recitations above the limit are split evenly, for example 100\u00d7 with a limit of 10 means 10 taps of @10\u00d7.',
'Kunci aplikasi (PIN)':'App lock (PIN)',
'PIN melindungi token dan kata sandi sinkron serta menutup layar. Data kegiatan di perangkat tidak dienkripsi.':'The PIN protects the sync token and password and covers the screen. Task data on the device is not encrypted.',
'PIN aktif.':'PIN is on.','PIN belum diatur.':'No PIN set.','Atur PIN':'Set PIN','Ubah PIN':'Change PIN','Kunci sekarang':'Lock now','Hapus PIN':'Remove PIN',
'Terkunci':'Locked','Masukkan PIN untuk membuka.':'Enter your PIN to unlock.','Buka':'Unlock','Atur PIN baru':'Set a new PIN','Gunakan minimal 6 karakter.':'Use at least 6 characters.',
'Ulangi PIN':'Repeat PIN','PIN salah.':'Wrong PIN.','PIN minimal 6 karakter.':'PIN must be at least 6 characters.','PIN tidak sama.':'PINs do not match.',
'PIN disimpan':'PIN saved','PIN dihapus':'PIN removed','Hapus PIN?':'Remove PIN?',
'Token dan kata sandi sinkron akan tersimpan tanpa PIN di perangkat ini.':'The sync token and password will be stored without a PIN on this device.',
'Browser ini tidak mendukung enkripsi':'This browser does not support encryption',
'Pulihkan versi lama':'Restore an earlier version','Pilih salah satu versi untuk dipulihkan.':'Choose a version to restore.','Pulihkan':'Restore',
'Kegiatan saat ini akan diganti oleh isi versi ini. Anda masih bisa menekan Urungkan.':'Current tasks will be replaced by this version. You can still tap Undo.',
'Versi dipulihkan':'Version restored','Memuat riwayat...':'Loading history...','Memuat versi...':'Loading version...','Hubungkan sinkron dulu':'Connect sync first','Versi ini kosong':'This version is empty',
'Dzikir':'Adhkar','Dzikir pagi dan petang':'Morning and evening adhkar','Pagi':'Morning','Petang':'Evening','Waktu dzikir':'Adhkar time',
'Teks Arab dan Inggris dari dataset Hisnul Muslim (lisensi MIT), bab Dzikir Pagi dan Petang. Terjemah Indonesia adalah terjemah makna yang disusun asisten AI. Mohon diperiksa dengan rujukan terpercaya atau ustadz sebelum diandalkan. Waktu otomatis mengikuti jam (sebelum pukul 12 pagi, setelah itu petang) dan bisa diubah manual.':'Arabic and English text from the Hisnul Muslim dataset (MIT license), chapter on morning and evening adhkar. The Indonesian translation is a meaning translation prepared by an AI assistant. Please verify with a trusted reference or a teacher before relying on it. The time of day follows the clock automatically (before 12 noon it is morning, after that evening) and can be changed manually.',
'Opsi tampilan':'View options','Urutan terkunci':'Order locked','Urutan terbuka':'Order unlocked',
'Kategori (pisahkan dengan koma)':'Category (separate with commas)',
'Penyimpanan browser tidak tersedia, jadi data hilang saat halaman ditutup. Buka file ini dengan Chrome atau Safari, dan gunakan menu Data untuk membuat cadangan.':'Browser storage is unavailable, so data is lost when the page closes. Open this file in Chrome or Safari, and use the Data tab to make a backup.',
'Hari ini':'Today','Tempel daftar':'Paste list',
'Tempel seluruh daftar Anda. Setiap baris menjadi satu kegiatan, dan hasilnya bisa dicek sebelum ditambahkan.':'Paste your whole list. Each line becomes one task, and you can review the result before adding.',
'Format yang dikenali':'Recognized format',
'Prioritas tinggi':'High priority','Prioritas sedang':'Medium priority','Prioritas rendah':'Low priority',
'Sekali saja':'One time only','Ulangi setiap hari':'Repeat every day','Ulangi mingguan (pilih hari)':'Repeat weekly (choose days)','Ulangi bulanan (tanggal yang sama)':'Repeat monthly (same date)',
'Tambahkan':'Add','Simpan template':'Save template','Tutup':'Close',
'Opsi: prioritas, kategori, ulangi, catatan':'Options: priority, category, repeat, notes',
'Tambah':'Add','Batal':'Cancel','Pindahkan ke hari ini':'Move to today',
'Urutan':'Sort','Prioritas':'Priority','Manual':'Manual','Ringkas':'Compact','Sembunyikan selesai':'Hide done','Kelompok':'Group','Pilih':'Select',
'Rata-rata 7 hari terakhir':'7-day average','Hari beruntun selesai semua':'Day streak, all done','Kalender':'Calendar',
'Tidak ada kegiatan':'No tasks','Belum ada yang selesai':'None done yet','Sebagian':'Partly done','Semua selesai':'All done',
'Per kategori (30 hari)':'By category (30 days)','14 hari terakhir':'Last 14 days','Per tanggal':'By date',
'Sinkron antar perangkat (GitHub Gist)':'Sync across devices (GitHub Gist)','Buat token':'Create a token',
'(centang gist saja), lalu salin tokennya.':'(tick only gist), then copy the token.',
'2. Tempel di sini, buat kata sandi enkripsi (minimal 12 karakter), lalu ketuk Hubungkan. Ulangi di perangkat lain dengan token dan kata sandi yang sama. Data dienkripsi sebelum dikirim. Jika kata sandi lupa, data di cloud tidak bisa dibuka.':'2. Paste it here, create an encryption password (at least 12 characters), then tap Connect. Repeat on your other devices with the same token and password. Data is encrypted before it is sent. If you forget the password, the data in the cloud cannot be opened.',
'Sinkron lama dinonaktifkan karena kini memakai enkripsi. Token Anda masih tersimpan, cukup isi kata sandi.':'The old sync is disabled because encryption is now used. Your token is still saved, just enter a password.',
'Hubungkan':'Connect','Sinkronkan sekarang':'Sync now','Putuskan':'Disconnect',
'Data tersimpan di browser perangkat ini. Untuk memindahkan ke perangkat lain, ekspor di sini lalu impor di sana.':'Data is stored in this device browser. To move it to another device, export here and import there.',
'Unduh cadangan':'Download backup','Salin data':'Copy data',
'Impor akan mengganti seluruh data di perangkat ini.':'Importing replaces all data on this device.',
'Impor dari teks':'Import from text','Impor dari file':'Import from file',
'Hapus semua kegiatan dan riwayat di perangkat ini.':'Delete all tasks and history on this device.','Hapus semua data':'Delete all data',
'Semua':'All','Selesai':'Done','Kategori':'Category','Pindah':'Move','Hapus':'Delete','Urungkan':'Undo','Harian':'Daily','Riwayat':'History',
'Hari sebelumnya':'Previous day','Hari berikutnya':'Next day','Pilih tanggal':'Choose date','Cari kegiatan':'Search tasks',
'Cari kegiatan, kategori, atau catatan':'Search tasks, categories, or notes',
'Pagi:\n- Olahraga @harian\n- Minum vitamin #kesehatan !tinggi\nKantor:\n1. Balas email\n[x] Rapat tim @senin,kamis':'Morning:\n- Exercise @daily\n- Take vitamins #health !high\nOffice:\n1. Reply to email\n[x] Team meeting @mon,thu',
'Prioritas bawaan':'Default priority','Kategori bawaan':'Default category','Pengulangan bawaan':'Default repeat',
'Tambah kegiatan':'Add task','Kegiatan baru':'New task','Ubah kegiatan':'Edit task','Ulangi':'Repeat','Pengulangan':'Repeat','Catatan (opsional)':'Notes (optional)',
'Bulan sebelumnya':'Previous month','Bulan berikutnya':'Next month','Token GitHub':'GitHub token',
'Kata sandi enkripsi':'Encryption password','Tempel data cadangan di sini':'Paste backup data here',
'Sen':'Mon','Sel':'Tue','Rab':'Wed','Kam':'Thu','Jum':'Fri','Sab':'Sat','Min':'Sun',
'Tidak ada kegiatan yang ditampilkan (selesai atau tersaring).':'No tasks to show (done or filtered out).',
'Belum ada kegiatan di tanggal ini. Tambahkan lewat kolom di atas.':'No tasks on this date yet. Tap + to add one.',
'Tandai selesai':'Mark as done','Ubah':'Edit',
'Geser untuk mengubah urutan. Gunakan panah atas dan bawah di keyboard.':'Drag to reorder. Use the up and down arrow keys on the keyboard.',
'Dipindah':'Moved','Catatan':'Notes',
'Riwayat muncul setelah Anda menambahkan kegiatan.':'History appears after you add tasks.',
'Ketik untuk mencari di semua tanggal.':'Type to search across all dates.',
'Pilih minimal satu hari':'Choose at least one day','Perubahan disimpan':'Changes saved','Kegiatan ditambahkan':'Task added',
'Pratinjau muncul setelah Anda menempelkan daftar.':'A preview appears after you paste a list.',
'Tanpa kategori':'No category','Belum ada data.':'No data yet.',
'Tempel daftar dulu':'Paste a list first','Nama template:':'Template name:','Template disimpan':'Template saved','Hapus template?':'Delete template?',
'Dibatalkan':'Undone','Pilih kegiatan dulu':'Select tasks first',
'Kategori baru (kosongkan untuk menghapus kategori):':'New category (leave empty to remove the category):','Kategori diubah':'Category changed',
'Pindah ke tanggal (format 2026-10-27). Kegiatan berulang tidak ikut dipindah:':'Move to date (format 2026-10-27). Repeating tasks are not moved:',
'Format tanggal tidak valid':'Invalid date format',
'Kegiatan yang dipilih akan dihapus. Anda masih bisa menekan Urungkan.':'The selected tasks will be deleted. You can still tap Undo.','Dihapus':'Deleted',
'Token ditolak. Buat token baru.':'Token rejected. Create a new token.',
'Browser ini tidak mendukung enkripsi, sinkron dinonaktifkan.':'This browser does not support encryption, so sync is disabled.',
'Offline. Akan disinkron saat online.':'Offline. Will sync when back online.',
'Kata sandi salah atau data rusak.':'Wrong password or corrupted data.',
'Belum pernah sinkron':'Never synced','Tempel token dulu':'Paste the token first',
'Kata sandi minimal 12 karakter':'Password must be at least 12 characters','Menyinkron...':'Syncing...',
'Putuskan sinkron?':'Disconnect sync?',
'Token dihapus dari perangkat ini. Data di perangkat dan di Gist tetap ada.':'The token is removed from this device. Data on the device and in the Gist stays.',
'Sinkron diputus':'Sync disconnected','Simpan':'Save','Hapus kegiatan?':'Delete task?','Hapus kegiatan berulang?':'Delete repeating task?',
'Hapus permanen beserta riwayat':'Delete permanently with history',
'Cadangan diunduh':'Backup downloaded','Data disalin':'Data copied','Salin manual dari kolom impor':'Copy manually from the import box',
'Format data tidak valid':'Invalid data format','Ganti semua data?':'Replace all data?','Ganti data':'Replace data',
'Data diimpor':'Data imported','Tempel data dulu':'Paste data first','Hapus semua data?':'Delete all data?',
'Semua kegiatan dan riwayat di perangkat ini akan hilang dan tidak bisa dikembalikan.':'All tasks and history on this device will be lost and cannot be restored.',
'Hapus semua':'Delete all','Semua data dihapus':'All data deleted'
};
var PAT=[
[/^Selesai (\d+)\/(\d+)$/,'Done $1/$2'],
[/^Pulihkan (\d+) kegiatan\?$/,function(m,n){return 'Restore '+P(n,'task')+'?';}],
[/^(?:(Hari ini|Besok|Kemarin), )?(?:(\d+) dari (\d+) selesai|Belum ada kegiatan)$/,function(m,r,d,t){var x=r?{'Hari ini':'Today','Besok':'Tomorrow','Kemarin':'Yesterday'}[r]+', ':'';return x+(d?d+' of '+t+' done':'Nothing planned');}],
[/^(\d+)\/(\d+) selesai \((\d+)%\)$/,'$1/$2 done ($3%)'],
[/^Tiap tgl (\d+)$/,'Monthly, day $1'],
[/^Dari (.+)$/,'From $1'],
[/^Lewati hanya (.+)$/,'Skip only $1'],
[/^Hentikan mulai (.+) \(riwayat lama tetap\)$/,'Stop from $1 (past history stays)'],
[/^"([\s\S]*)" akan dihapus\.$/,'"$1" will be deleted.'],
[/^Template "([\s\S]*)" akan dihapus\.$/,'Template "$1" will be deleted.'],
[/^"([\s\S]*)" berulang \(([\s\S]*)\)\. Pilih cara menghapusnya\.$/,'"$1" repeats ($2). Choose how to delete it.'],
[/^Hapus (\d+) kegiatan\?$/,function(m,n){return 'Delete '+P(n,'task')+'?';}],
[/^(\d+) kegiatan dipilih$/,'$1 selected'],
[/^(\d+) kegiatan diperbarui$/,function(m,n){return P(n,'task')+' updated';}],
[/^(\d+) kegiatan dipindahkan ke hari ini$/,function(m,n){return P(n,'task')+' moved to today';}],
[/^(\d+) kegiatan dipindahkan$/,function(m,n){return P(n,'task')+' moved';}],
[/^(\d+) kegiatan ditambahkan$/,function(m,n){return P(n,'task')+' added';}],
[/^(\d+) kegiatan dari hari sebelumnya belum selesai\.$/,function(m,n){return P(n,'task')+' from previous days not done.';}],
[/^(\d+) kegiatan di tanggal ini belum selesai\.$/,function(m,n){return P(n,'task')+' on this date not done.';}],
[/^(\d+) kegiatan terdeteksi untuk (.+)\. Hilangkan centang untuk melewati\.$/,function(m,n,d){return P(n,'task')+' detected for '+d+'. Uncheck to skip.';}],
[/^Tambahkan (\d+) kegiatan$/,function(m,n){return 'Add '+P(n,'task');}],
[/^(\d+) kegiatan akan menggantikan data di perangkat ini\.$/,function(m,n){return P(n,'task')+' will replace the data on this device.';}],
[/^Tidak ada hasil untuk "([\s\S]*)"\.$/,'No results for "$1".'],
[/^(.*), mulai (.*), selesai (\d+) kali$/,function(m,a,b,n){return a+', from '+b+', done '+P(n,'time');}],
[/^(.*?)( \(selesai\))((?:, [\s\S]*)?)$/,'$1 (done)$3'],
[/^(.*): (\d+)% selesai$/,'$1: $2% done'],
[/^Hapus template ([\s\S]*)$/,'Delete template $1'],
[/^Gagal: ([\s\S]*)$/,function(m,x){return 'Failed: '+trs(x);}],
[/^Terakhir sinkron: (.*)$/,'Last synced: $1']
];
function trs(s){
  var k=s.trim(),r;
  if(!k)return s;
  if(Object.prototype.hasOwnProperty.call(DICT,k))r=DICT[k];
  else for(var i=0;i<PAT.length;i++){if(PAT[i][0].test(k)){r=k.replace(PAT[i][0],PAT[i][1]);break;}}
  return r===undefined?s:s.replace(k,function(){return r;});
}
function tr(s){return LANG==='en'?trs(s):s;}
var HELP_ID='',HELP_EN='<li>Prefixes like <code>-</code>, <code>*</code>, <code>1.</code> or <code>[ ]</code> are removed automatically. <code>[x]</code> marks a task as done.</li><li>A line ending with <code>:</code> or starting with <code># </code> (with a space) becomes the category for the lines below it.</li><li>Per line: <code>#category</code>, <code>!high</code> <code>!medium</code> <code>!low</code>, <code>@daily</code>, <code>@monthly</code>, <code>@mon,thu</code>. All optional, and they override the settings below.</li>';
var SKIP='.ucat,.subs span,.txt,.notebox,.tag.cat,[data-cat]:not([data-cat=""]),[data-tl],.srow>span,.hrow>span:first-child,.ghb b,[data-ni]';
var ORIG=new WeakMap(),AORIG=new WeakMap(),ATTRS=['placeholder','aria-label','title'];
function textNode(n){
  var p=n.parentElement,cur=n.nodeValue;
  if(!p||/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName))return;
  if(p.closest(SKIP)&&cur.trim()!=='Tanpa kategori')return;
  var m=ORIG.get(n),src=(m&&(cur===m.en||cur===m.id))?m.id:cur;
  var out=LANG==='en'?trs(src):src;
  if(out!==cur)n.nodeValue=out;
  if(!m||m.id!==src)ORIG.set(n,{id:src,en:trs(src)});
}
function attrs(el){
  ATTRS.forEach(function(a){
    if(!el.hasAttribute(a)||el.closest('[data-ni]'))return;
    var cur=el.getAttribute(a),all=AORIG.get(el)||{},m=all[a];
    var src=(m&&(cur===m.en||cur===m.id))?m.id:cur;
    var out=LANG==='en'?trs(src):src;
    if(out!==cur)el.setAttribute(a,out);
    if(!m||m.id!==src){all[a]={id:src,en:trs(src)};AORIG.set(el,all);}
  });
}
function walk(n){
  if(n.nodeType===3){textNode(n);return;}
  if(n.nodeType!==1||/^(SCRIPT|STYLE)$/.test(n.tagName))return;
  attrs(n);
  for(var c=n.firstChild;c;c=c.nextSibling)walk(c);
}
var OBS_CFG={childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTRS};
var obs=new MutationObserver(function(recs){
  obs.disconnect();
  recs.forEach(function(r){
    if(r.type==='childList')r.addedNodes.forEach(walk);
    else if(r.type==='characterData')textNode(r.target);
    else attrs(r.target);
  });
  obs.observe(document.body,OBS_CFG);
});
function setLang(l,init){
  LANG=l;
  if(!init){try{localStorage.setItem('todo-lang',l);}catch(e){}}
  document.documentElement.lang=l;
  if(!init){if(!$('#v-hist').hidden)renderHist();else if(!$('#v-day').hidden)renderDay();renderVer();}
  segSync();
  document.title=L('To-Do Harian','Daily To-Do');
  var tbr=document.querySelector('.tabs div');if(tbr)tbr.setAttribute('data-brand',L('To-Do Harian','Daily To-Do'));
  setArr();
  obs.disconnect();
  $('#pHelp').innerHTML=l==='en'?HELP_EN:HELP_ID;
  walk(document.body);
  $('#lEn').setAttribute('aria-pressed',String(l==='en'));
  $('#lId').setAttribute('aria-pressed',String(l==='id'));
  obs.observe(document.body,OBS_CFG);
  if(!$('#v-hist').hidden)renderHist();else if(!$('#v-pr').hidden)renderPr();else if(!$('#v-dz').hidden)renderDz();else renderDay();
}
function initLang(){HELP_ID=$('#pHelp').innerHTML;setLang(LANG,true);$('#fab').hidden=false;}
$('#lEn').onclick=function(){setLang('en');};
$('#lId').onclick=function(){setLang('id');};

/* ---------- kategori ganda, kunci urutan, dzikir, geser tab ---------- */
function catList(t){return (t.cat||'').split(',').map(function(x){return x.trim();}).filter(Boolean);}
function hasCat(t,c){return catList(t).indexOf(c)>=0;}
function addCat(a,b){
  var l=a?a.split(', '):[];
  if(b&&l.map(function(x){return x.toLowerCase();}).indexOf(b.toLowerCase())<0)l.push(b);
  return l.join(', ');
}
function normCats(sv){
  var out=[];
  String(sv).split(/[,;]/).forEach(function(x){
    x=cleanCat(x);
    if(x&&out.map(function(y){return y.toLowerCase();}).indexOf(x.toLowerCase())<0)out.push(x);
  });
  return out.join(', ');
}
function renderCatSug(){
  var all=[],mine=normCats($('#fCat').value).split(', ').filter(Boolean);
  state.tasks.forEach(function(t){catList(t).forEach(function(c){if(all.indexOf(c)<0)all.push(c);});});
  mine.forEach(function(c){if(all.indexOf(c)<0)all.push(c);});
  all.sort();
  $('#catSug').innerHTML=all.map(function(c){
    return '<button type="button" class="chip" style="'+catVars(c)+'" data-cs="'+esc(c)+'" aria-pressed="'+(mine.indexOf(c)>=0)+'">'+esc(c)+'</button>';
  }).join('');
}
$('#catSug').onclick=function(e){
  var b=e.target.closest('[data-cs]');if(!b)return;
  var mine=normCats($('#fCat').value).split(', ').filter(Boolean),c=b.dataset.cs,i=mine.indexOf(c);
  if(i>=0)mine.splice(i,1);else mine.push(c);
  $('#fCat').value=mine.join(', ');renderCatSug();
};
$('#fCat').addEventListener('input',renderCatSug);
var lockT;
function armLock(){
  clearTimeout(lockT);
  lockT=setTimeout(function(){if(state.lock===false){state.lock=true;persist();renderDay();}},45000);
}
var dzP=null;
function dzList(){return DZ.filter(function(d){return !((d.w==='a'&&dzP!=='am')||(d.w==='p'&&dzP!=='pm'));});}
function dzNeed(d){return Math.min(d.c,state.cap===20?20:10);}
function renderDz(){
  if(!dzP)dzP=new Date().getHours()<12?'am':'pm';
  $('#dzAm').setAttribute('aria-pressed',String(dzP==='am'));
  $('#dzPm').setAttribute('aria-pressed',String(dzP==='pm'));
  $('#cap10').setAttribute('aria-pressed',String(state.cap!==20));
  $('#cap20').setAttribute('aria-pressed',String(state.cap===20));
  var day=(state.dz&&state.dz[todayStr]&&state.dz[todayStr][dzP])||{},h='',k=0,dn=0,ev=dzP==='pm';
  function pk(o){return ev&&o.e?o.e:o.m;}
  dzList().forEach(function(d){
    k++;
    var need=dzNeed(d),step=Math.ceil(d.c/need),tp=day[d.n]||0,ok=tp>=need;
    if(ok)dn++;
    h+='<article class="dz"><div class="dzh"><span class="dzl"><span class="dzn">'+k+'</span><span class="dzt">'+d.c+'\u00d7</span></span>'+
      '<button class="dzc'+(ok?' ok':'')+'" data-n="'+d.n+'" aria-label="Count"><span>'+tp+'/'+need+'</span>'+(step>1?'<small>@'+step+'\u00d7</small>':'')+'</button></div>'+
      '<p class="ar" lang="ar" dir="rtl">'+esc(pk(d.ar))+'</p>'+
      '<p class="en" lang="en"><b>EN</b>'+esc(pk(d.en))+'</p>'+
      '<p class="idn" lang="id"><b>ID</b>'+esc(pk(d.id))+'</p>'+
      (d.note?'<p class="dzx">'+esc(d.note.id)+' / '+esc(d.note.en)+'</p>':'')+'</article>';
  });
  $('#dzList').innerHTML=h;
  var mkv=((state.dz&&state.dz[todayStr])||{})['d_'+dzP];
  $('#dzProg').textContent=(k&&dn===k)?(dzP==='am'?'Dzikir pagi selesai':'Dzikir petang selesai')+(mkv===2?' (hafalan)':''):'Selesai '+dn+'/'+k;
  var dzComplete=k>0&&dn===k;
  $('#dzAll').textContent=dzComplete?(dzP==='am'?'Reset dzikir pagi':'Reset dzikir petang'):(dzP==='am'?'Tandai dzikir pagi selesai (hafalan)':'Tandai dzikir petang selesai (hafalan)');
  $('#dzAll').classList.toggle('dzdone',dzComplete);
}
$('#dzList').onclick=function(e){
  var b=e.target.closest('[data-n]');if(!b)return;
  var n=Number(b.dataset.n),d=DZ.filter(function(x){return x.n===n;})[0];if(!d)return;
  state.dz=state.dz||{};
  var dd=state.dz[todayStr]=state.dz[todayStr]||{},day=dd[dzP]=dd[dzP]||{};
  var tp=day[n]||0;day[n]=tp>=dzNeed(d)?0:tp+1;
  var all=dzList().every(function(x){return (day[x.n]||0)>=dzNeed(x);});
  if(all)dd['d_'+dzP]=1;else delete dd['d_'+dzP];
  state.dzU=state.dzU||{};state.dzU[todayStr+'|'+dzP]=Date.now();
  persist();renderDz();
  if(state.sync&&state.sync.token)schedule();
};
$('#dzAll').onclick=function(){
  var items=dzList();
  if(!items.length)return;
  state.dz=state.dz||{};
  var dd=state.dz[todayStr]=state.dz[todayStr]||{},day=dd[dzP]=dd[dzP]||{};
  var complete=items.every(function(x){return (day[x.n]||0)>=dzNeed(x);});
  function commit(){state.dzU=state.dzU||{};state.dzU[todayStr+'|'+dzP]=Date.now();persist();renderDz();if(state.sync&&state.sync.token)schedule();}
  if(complete){
    modal(dzP==='am'?'Reset hitungan dzikir pagi?':'Reset hitungan dzikir petang?','Semua hitungan sesi ini kembali ke 0.',[
      {label:'Reset',cls:'dng',fn:function(){items.forEach(function(x){day[x.n]=0;});delete dd['d_'+dzP];commit();toast('Hitungan direset');}},
      {label:'Batal'}
    ]);
  }else{
    items.forEach(function(x){day[x.n]=dzNeed(x);});
    dd['d_'+dzP]=2;commit();
    toast(dzP==='am'?'Dzikir pagi ditandai selesai (hafalan)':'Dzikir petang ditandai selesai (hafalan)');
  }
};
$('#cap10').onclick=function(){state.cap=10;persist();renderDz();};
$('#cap20').onclick=function(){state.cap=20;persist();renderDz();};
$('#dzAm').onclick=function(){dzP='am';renderDz();};
$('#dzPm').onclick=function(){dzP='pm';renderDz();};
var TABS=['day','pr','dz','hist','data'],sx=0,sy=0,st0=0,sTg=null;
document.addEventListener('touchstart',function(e){
  var t=e.touches[0];sx=t.clientX;sy=t.clientY;st0=Date.now();sTg=e.target;
},{passive:true});
document.addEventListener('touchend',function(e){
  if(!sTg)return;
  var el=sTg,t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;
  sTg=null;
  if(Math.abs(dx)<70||Math.abs(dy)>Math.abs(dx)*0.6||Date.now()-st0>700)return;
  if(drag||document.body.classList.contains('sh')||!$('#paste').hidden||!$('#prSheet').hidden||document.querySelector('.ov'))return;
  if(el.closest&&el.closest('.chips,input,textarea,select,.drag,.pv,.add,.paste,.chart,.daychips,.modal,.cal,.item,.lockbox'))return;
  var ci=-1;
  TABS.forEach(function(n,i){if(!$('#v-'+n).hidden)ci=i;});
  var ni=ci+(dx<0?1:-1);
  if(ci>=0&&ni>=0&&ni<TABS.length)tab(TABS[ni]);
},{passive:true});

/* ---------- fitur lanjutan ---------- */
var openSubs={};
function L(a,b){return LANG==='en'?b:a;}
function findTask(id){return state.tasks.find(function(x){return x.id===id;});}
function moveTomorrow(t){
  var tm=addDays(cur,1);
  if(t.rec){
    t.skip=t.skip||{};t.skip[cur]=true;
    state.tasks.splice(state.tasks.indexOf(t)+1,0,{id:uid(),text:t.text,pri:t.pri,cat:t.cat||'',note:t.note||'',sub:(t.sub||[]).slice(),rec:false,date:tm,done:{},from:cur});
  }else{t.date=tm;t.done={};delete t.sd;delete t.ms;}
  syncOrder();save();renderDay();toast('Dipindahkan ke besok');
}
$('#list').addEventListener('change',function(e){
  var c=e.target.closest('[data-si]');if(!c)return;
  var li=c.closest('[data-id]'),t=li&&findTask(li.dataset.id);if(!t)return;
  var i=Number(c.dataset.si),a=((t.sd&&t.sd[cur])||[]).slice(),k=a.indexOf(i);
  t.sd=t.sd||{};
  if(c.checked&&k<0)a.push(i);
  if(!c.checked&&k>=0)a.splice(k,1);
  if(a.length)t.sd[cur]=a;else delete t.sd[cur];
  save();renderDay();
});
var iw=null;
$('#list').addEventListener('touchstart',function(e){
  var li=e.target.closest('.item');
  if(!li||selMode||document.body.classList.contains('sh')||e.target.closest('button,input,label,.drag')){iw=null;return;}
  var t=e.touches[0];iw={id:li.dataset.id,x:t.clientX,y:t.clientY,t:Date.now()};
},{passive:true});
$('#list').addEventListener('touchend',function(e){
  if(!iw)return;
  var s0=iw,t=e.changedTouches[0],dx=t.clientX-s0.x,dy=t.clientY-s0.y;
  iw=null;
  if($('#list').classList.contains('manual'))return;
  if(Math.abs(dx)<90||Math.abs(dy)>Math.abs(dx)*0.5||Date.now()-s0.t>600)return;
  var task=findTask(s0.id);if(!task)return;
  if(dx>0){task.done=task.done||{};if(task.done[cur])delete task.done[cur];else{task.done[cur]=true;if(task.ms)delete task.ms[cur];}save();renderDay();}
  else askDelete(task);
},{passive:true});

/* tema */
var THEMES=['dark','light','auto'];
function themeMode(){try{return localStorage.getItem('todo-theme')||'dark';}catch(e){return 'dark';}}
var PALS=[['b','Biru','Blue'],['c','Toska','Teal'],['a','Default (navy)','Default (navy)'],['v','Violet','Violet'],['g','Grafit','Graphite']];
var PALV={b:{d:['#121212','#5ea2ff','#ededed'],l:['#f7f7f7','#1f66d1','#1b1b1b']},c:{d:['#0f1720','#4fc3b8','#e8eef4'],l:['#f2f5f8','#0f766e','#16232f']},a:{d:['#0b0d1a','#ff8a5c','#eceaf7'],l:['#f4f3fb','#e2582a','#1d1b33']},v:{d:['#14121a','#a78bfa','#eeeaf6'],l:['#f6f4fb','#6d3fd9','#1f1a33']},g:{d:['#121212','#e8e8e8','#ededed'],l:['#f7f7f7','#222222','#1b1b1b']}};
function palette(){try{var p=localStorage.getItem('todo-palette');return /^[acvg]$/.test(p)?p:'b';}catch(e){return 'b';}}
function setPalette(p){try{localStorage.setItem('todo-palette',p);}catch(e){}applyTheme();}
function applyTheme(){
  var m=themeMode(),mq=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)');
  var r=m==='auto'?(mq&&mq.matches?'light':'dark'):m;
  document.documentElement.setAttribute('data-theme',r);
  document.documentElement.setAttribute('data-pal',palette());
  var mt=document.querySelector('meta[name=theme-color]');if(mt)mt.content=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()||(r==='light'?'#f4f3fb':'#0b0d1a');
}
function openPalettes(){
  var ov=document.createElement('div');ov.className='ov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
  function draw(){
    var cur=palette(),t=document.documentElement.getAttribute('data-theme')==='light'?'l':'d';
    ov.innerHTML='<div class="modal ppick"><h3>'+L('Palet warna','Color palette')+'</h3><p>'+L('Terpisah dari tema gelap atau terang.','Separate from the dark or light theme.')+'</p><div class="pgrid">'+
      PALS.map(function(p){var v=PALV[p[0]][t],on=cur===p[0];
        return '<button type="button" class="pcard" data-p="'+p[0]+'" aria-pressed="'+on+'"><span class="pm" style="background:'+v[0]+'"><i style="width:55%;background:'+v[1]+'"></i><i style="width:80%;background:'+v[2]+';opacity:.55"></i></span><b><span>'+L(p[1],p[2])+'</span>'+(on?'<span style="color:var(--accent)">&#10003;</span>':'')+'</b></button>';}).join('')+
      '</div><div class="col"><button class="btn sec" type="button" data-x>'+L('Tutup','Close')+'</button></div></div>';
  }
  function close(){document.removeEventListener('keydown',key);ov.remove();}
  function key(e){if(e.key==='Escape')close();}
  draw();
  ov.onclick=function(e){
    var b=e.target.closest('[data-p]');
    if(b){setPalette(b.dataset.p);draw();var s=ov.querySelector('[aria-pressed=true]');if(s)s.focus();return;}
    if(e.target===ov||e.target.closest('[data-x]'))close();
  };
  document.addEventListener('keydown',key);document.body.appendChild(ov);
  var f=ov.querySelector('[aria-pressed=true]');if(f)f.focus();
}
$('#palBtn').onclick=openPalettes;
$('#thm').onclick=function(){
  var n=THEMES[(THEMES.indexOf(themeMode())+1)%3];
  try{localStorage.setItem('todo-theme',n);}catch(e){}
  applyTheme();toast(n==='dark'?'Tema gelap':n==='light'?'Tema terang':'Tema otomatis');
};
try{window.matchMedia('(prefers-color-scheme: light)').addEventListener('change',applyTheme);}catch(e){}
applyTheme();

/* ringkasan mingguan dan riwayat dzikir */
function weekStats(o){
  var r={total:0,done:0,on:0,off:0,miss:0,best:null,bestPct:-1,cats:{}},i,d;
  for(i=0;i<7;i++){
    d=addDays(todayStr,-(o*7+i));
    var l=dayNeutral(d)?[]:statTasks(d),dn=0;
    l.forEach(function(t){
      var v=t.done&&t.done[d];
      r.total++;
      if(v){r.done++;dn++;if(v===2)r.off++;else r.on++;}
      else if(t.ms&&t.ms[d])r.miss++;
      (catList(t).length?catList(t):['Tanpa kategori']).forEach(function(c){var x=r.cats[c]||(r.cats[c]={t:0,n:0});x.t++;if(v)x.n++;});
    });
    if(l.length&&dn/l.length>r.bestPct){r.bestPct=dn/l.length;r.best=d;}
  }
  return r;
}
function renderWeek(){
  var a=weekStats(0),b=weekStats(1),box=$('#weekSum');
  if(!a.total){box.innerHTML='<p>'+L('Belum cukup data minggu ini.','Not enough data this week yet.')+'</p>';return;}
  var pa=Math.round(a.done/a.total*100),pb=b.total?Math.round(b.done/b.total*100):null;
  var dl=pb===null?'':' ('+(pa-pb>=0?'+':'')+(pa-pb)+' '+L('dibanding minggu lalu','vs last week')+')';
  var rate=a.done?Math.round(a.on/a.done*100):0,worst=null;
  Object.keys(a.cats).forEach(function(c){var x=a.cats[c];if(x.t>=3){var q=x.n/x.t;if(!worst||q<worst.q)worst={c:c,q:q};}});
  function row(l,v,c){return '<span class="wl">'+l+'</span><span class="wv'+(c?' '+c:'')+'">'+v+'</span>';}
  box.innerHTML='<div class="wk-top"><b>'+pa+'%</b><span>'+L('selesai','completed')+dl+'</span></div><div class="wk-grid">'+
    row(L('Sesuai target','On target'),rate+'% '+L('dari yang selesai','of completed'))+
    row(L('Tidak sesuai target','Off target'),a.off,a.off?'amber':'')+
    row(L('Terlewat','Missed'),a.miss,a.miss?'bad':'')+
    (a.best&&a.bestPct>0?row(L('Hari terbaik','Best day'),shortDate(a.best)+' ('+Math.round(a.bestPct*100)+'%)'):'')+
    (worst?row(L('Paling sering terlewat','Most missed'),esc(worst.c==='Tanpa kategori'?L('Tanpa kategori','No category'):worst.c)+' ('+Math.round(worst.q*100)+'% '+L('selesai','done')+')'):'')+
    '</div>';
}
function renderDzHist(){
  var h='';
  ['am','pm'].forEach(function(p){
    var n=0,dots='',i,d,ok;
    for(i=0;i<7;i++){
      d=addDays(todayStr,-i);var mv=(state.dz&&state.dz[d]&&state.dz[d]['d_'+p])||0;ok=!!mv;if(ok)n++;
      var dt=parse(d);
      dots+='<span class="dc'+(i===0?' t':'')+'"><i class="dot'+(ok?' on'+(mv===2?' q':''):'')+'"></i><small>'+HARI[dt.getDay()].slice(0,3)+'</small><small>'+dt.getDate()+'</small></span>';
    }
    h+='<div class="hrow" style="cursor:default"><span>'+(p==='am'?L('Pagi','Morning'):L('Petang','Evening'))+'</span><small>'+n+'/7</small><span class="dots">'+dots+'</span></div>';
  });
  $('#dzHist').innerHTML=h;
}

/* pulihkan versi lama dari riwayat gist */
$('#gRes').onclick=function(){
  var sy=state.sync;
  if(!sy||!sy.gid||!sy.pw){toast('Hubungkan sinkron dulu');return;}
  setStat('Memuat riwayat...');
  gh('/gists/'+sy.gid+'/commits?per_page=15').then(function(list){
    setStat('');
    var btns=list.slice(0,10).map(function(c){
      return{label:new Date(c.committed_at).toLocaleString([],{dateStyle:'medium',timeStyle:'short'}),cls:'sec',fn:function(){pickRev(c.version);}};
    });
    btns.push({label:'Batal'});
    modal('Pulihkan versi lama','Pilih salah satu versi untuk dipulihkan.',btns);
  }).catch(function(e){setStat('Gagal: '+(e.message||'tidak ada koneksi'));});
};
function pickRev(v){
  var sy=state.sync;
  setStat('Memuat versi...');
  gh('/gists/'+sy.gid+'/'+v).then(readFile).then(function(env){
    if(!env||!env.data)throw new Error('Versi ini kosong');
    return decrypt(env,sy.pw);
  }).then(function(o){
    setStat('');
    modal('Pulihkan '+(o.tasks||[]).length+' kegiatan?','Kegiatan saat ini akan diganti oleh isi versi ini. Anda masih bisa menekan Urungkan.',[
      {label:'Pulihkan',cls:'pri',fn:function(){restoreTasks(o);}},{label:'Batal'}
    ]);
  }).catch(function(e){setStat('Gagal: '+(e.message||'data tidak terbaca'));});
}
function restoreTasks(o){
  var tn=Date.now(),has={},had={},k;
  state.tomb=state.tomb||{};
  state.tasks.forEach(function(t){had[t.id]=1;});
  state.tasks=(o.tasks||[]).filter(function(t){return t&&t.id&&typeof t.text==='string';});
  state.tasks.forEach(function(t){has[t.id]=1;t.u=tn;delete state.tomb[t.id];});
  for(k in had)if(!has[k])state.tomb[k]=tn;
  if(Array.isArray(o.tpls)){state.tpls=o.tpls;state.tplsU=tn;}
  state.order=state.tasks.map(function(t){return t.id;});state.orderU=tn;
  save();renderDay();doSync();toast('Versi dipulihkan');
}

/* kunci PIN */
var PK=null,hideAt=0,lkMode='unlock';
function showLock(on,mode){
  $('#lock').hidden=!on;
  if(!on)return;
  lkMode=mode||'unlock';
  var st=lkMode==='set';
  $('#lkT').textContent=st?'Atur PIN baru':'Terkunci';
  $('#lkP').textContent=st?'Gunakan minimal 6 karakter.':'Masukkan PIN untuk membuka.';
  $('#lkIn').value='';$('#lkIn2').value='';$('#lkErr').textContent='';
  $('#lkIn2').hidden=!st;$('#lkX').hidden=!st;
  $('#lkGo').textContent=st?'Simpan':'Buka';
  setTimeout(function(){$('#lkIn').focus();},50);
}
function lockNow(){
  if(state.sync){delete state.sync.token;delete state.sync.pw;}
  PK=null;renderSync();showLock(true,'unlock');
}
function saveVault(){
  var sy=state.sync||{};
  return encrypt({token:sy.token||'',pw:sy.pw||''},PK.pin,PK.salt).then(function(env){state.vault=env;persist();});
}
$('#lkGo').onclick=function(){
  var p1=$('#lkIn').value;
  if(lkMode==='unlock'){
    if(!state.vault){showLock(false);return;}
    decrypt(state.vault,p1).then(function(o){
      PK={pin:p1,salt:unb64(state.vault.salt)};
      if(state.sync&&o.token){state.sync.token=o.token;state.sync.pw=o.pw;}
      showLock(false);renderSync();doSync();
    }).catch(function(){$('#lkErr').textContent='PIN salah.';$('#lkIn').value='';});
  }else{
    if(p1.length<6){$('#lkErr').textContent='PIN minimal 6 karakter.';return;}
    if(p1!==$('#lkIn2').value){$('#lkErr').textContent='PIN tidak sama.';return;}
    PK={pin:p1,salt:crypto.getRandomValues(new Uint8Array(16))};
    saveVault().then(function(){showLock(false);renderPin();toast('PIN disimpan');});
  }
};
$('#lkX').onclick=function(){showLock(false);};
['lkIn','lkIn2'].forEach(function(id){$('#'+id).addEventListener('keydown',function(e){if(e.key==='Enter')$('#lkGo').click();});});
function renderPin(){
  var on=!!state.vault;
  $('#pinStat').textContent=on?'PIN aktif.':'PIN belum diatur.';
  $('#pinSet').textContent=on?'Ubah PIN':'Atur PIN';
  $('#pinNow').hidden=!on;$('#pinOff').hidden=!on;
}
$('#pinSet').onclick=function(){
  if(!(window.crypto&&crypto.subtle)){toast('Browser ini tidak mendukung enkripsi');return;}
  showLock(true,'set');
};
$('#pinNow').onclick=lockNow;
$('#pinOff').onclick=function(){
  modal('Hapus PIN?','Token dan kata sandi sinkron akan tersimpan tanpa PIN di perangkat ini.',[
    {label:'Hapus PIN',cls:'dng',fn:function(){state.vault=null;PK=null;persist();renderPin();toast('PIN dihapus');}},
    {label:'Batal'}
  ]);
};
document.addEventListener('visibilitychange',function(){
  if(document.hidden){hideAt=Date.now();return;}
  if(PK&&state.vault&&Date.now()-hideAt>300000)lockNow();
});
function initPin(){renderPin();if(state.vault)showLock(true,'unlock');}

/* ---------- warna kategori ---------- */
var chT=null;
var TONES=[[1,0],[0.5,6],[0.9,-10],[0.8,10]];
function catVal(c){
  state.catHue=state.catHue||{};
  var v=state.catHue[c];
  if(v===undefined){
    var used=Object.keys(state.catHue).map(function(k){var x=state.catHue[k];return{h:x%1000,t:Math.floor(x/1000)};}),best=265,bd=-1,hi,ti;
    if(used.length){
      for(ti=0;ti<4;ti++)for(hi=0;hi<36;hi++){
        var h=hi*10+7,md=1e9;
        used.forEach(function(u){var d=Math.abs(h-u.h);d=Math.min(d,360-d)+Math.abs(ti-u.t)*40;if(d<md)md=d;});
        if(md>bd){bd=md;best=ti*1000+h;}
      }
    }
    v=state.catHue[c]=best;
    clearTimeout(chT);chT=setTimeout(persist,0);
  }
  return v;
}
function catHue(c){return catVal(c)%1000;}
function catVars(c){var v=catVal(c),t=TONES[Math.floor(v/1000)]||TONES[0];return '--h:'+(v%1000)+';--s:'+t[0]+';--l:'+t[1]+'%';}

/* ---------- waktu sholat ---------- */
var CITIES=[['Surakarta',-7.5666,110.8167],['Jakarta',-6.2088,106.8456],['Bandung',-6.9175,107.6191],['Semarang',-6.9667,110.4167],['Yogyakarta',-7.7956,110.3695],['Surabaya',-7.2575,112.7521],['Medan',3.5952,98.6722],['Palembang',-2.9761,104.7754],['Balikpapan',-1.2379,116.8529],['Makassar',-5.1477,119.4327],['Denpasar',-8.6705,115.2126],['Banda Aceh',5.5483,95.3238]];
var prDay=null;
function prLoc(){
  try{var o=JSON.parse(localStorage.getItem('todo-loc')||'null');if(o&&isFinite(o.lat)&&isFinite(o.lon))return o;}catch(e){}
  return{name:'Surakarta',lat:-7.5666,lon:110.8167,method:'kemenag',asr:'std'};
}
function prSave(o){try{localStorage.setItem('todo-loc',JSON.stringify(o));}catch(e){}}
function prParams(o){
  var a=adhan,q;
  if(o.method==='mwl')q=a.CalculationMethod.MuslimWorldLeague();
  else if(o.method==='ummq')q=a.CalculationMethod.UmmAlQura();
  else if(o.method==='sing')q=a.CalculationMethod.Singapore();
  else{q=a.CalculationMethod.Other();q.fajrAngle=20;q.ishaAngle=18;q.adjustments={fajr:2,sunrise:-2,dhuhr:2,asr:2,maghrib:2,isha:2};}
  q.madhab=o.asr==='hanafi'?a.Madhab.Hanafi:a.Madhab.Shafi;
  return q;
}
function prTimes(o,day){return new adhan.PrayerTimes(new adhan.Coordinates(o.lat,o.lon),parse(day),prParams(o));}
function hm(d){return pad(d.getHours())+':'+pad(d.getMinutes());}
function renderPr(){
  if(typeof adhan==='undefined'){$('#prList').innerHTML='<p>'+L('Pustaka waktu sholat tidak tersedia.','Prayer time library unavailable.')+'</p>';return;}
  var o=prLoc();
  if(!prDay)prDay=todayStr;
  var cs=$('#prCity');
  if(!cs.options.length){
    cs.innerHTML=CITIES.map(function(c,i){return '<option value="'+i+'">'+esc(c[0])+'</option>';}).join('')+'<option value="custom">'+esc(L('Kustom','Custom'))+'</option>';
  }
  var ci=-1;CITIES.forEach(function(c,i){if(c[0]===o.name)ci=i;});
  cs.value=ci>=0?String(ci):'custom';
  if(document.activeElement!==$('#prLat'))$('#prLat').value=o.lat;
  if(document.activeElement!==$('#prLon'))$('#prLon').value=o.lon;
  $('#prMethod').value=o.method||'kemenag';$('#prAsr').value=o.asr||'std';
  var t=prTimes(o,prDay),now=new Date(),isToday=prDay===todayStr;
  var keys=['fajr','dhuhr','asr','maghrib','isha'];
  var nm=LANG==='en'?['Fajr','Dhuhr','Asr','Maghrib','Isha']:['Subuh','Dzuhur','Ashar','Maghrib','Isya'];
  var nx=-1,i;
  if(isToday)for(i=0;i<5;i++){if(t[keys[i]]>now){nx=i;break;}}
  $('#prDate').textContent=longDate(prDay)+', '+(ci>=0?o.name:o.name==='Lokasi saya'?L('Lokasi saya','My location'):L('Kustom','Custom'));
  var lbl='';
  if(isToday){
    var tg,name;
    if(nx>=0){tg=t[keys[nx]];name=nm[nx];}else{tg=prTimes(o,addDays(prDay,1)).fajr;name=nm[0];}
    var mins=Math.max(0,Math.round((tg-now)/60000)),hh=Math.floor(mins/60),mm=mins%60;
    lbl=L('Berikutnya: ','Next: ')+name+' '+L('dalam ','in ')+(hh?hh+L(' j ','h '):'')+mm+L(' m','m');
  }
  $('#prNext2').textContent=lbl;
  var h='';
  keys.forEach(function(k,j){
    h+='<div class="pr'+((isToday&&t[k]<=now)?' past':'')+(j===nx?' nx':'')+'"><b>'+nm[j]+'</b><time>'+hm(t[k])+'</time></div>';
    if(j===0)h+='<div class="pr sun"><b>'+L('Terbit','Sunrise')+'</b><time>'+hm(t.sunrise)+'</time></div>';
  });
  $('#prList').innerHTML=h;
}
$('#prPrev').onclick=function(){prDay=addDays(prDay||todayStr,-1);renderPr();};
$('#prNextD').onclick=function(){prDay=addDays(prDay||todayStr,1);renderPr();};
$('#prToday').onclick=function(){prDay=todayStr;renderPr();};
$('#prCity').onchange=function(){
  if(this.value==='custom')return;
  var c=CITIES[Number(this.value)],o=prLoc();
  o.name=c[0];o.lat=c[1];o.lon=c[2];prSave(o);renderPr();
};
function prCoord(){
  var la=parseFloat($('#prLat').value),lo=parseFloat($('#prLon').value);
  if(!(la>=-90&&la<=90&&lo>=-180&&lo<=180)){toast('Koordinat tidak valid');return;}
  var o=prLoc();o.lat=la;o.lon=lo;
  var hit=null;CITIES.forEach(function(c){if(Math.abs(c[1]-la)<1e-4&&Math.abs(c[2]-lo)<1e-4)hit=c[0];});
  o.name=hit||'Kustom';prSave(o);renderPr();
}
$('#prLat').onchange=prCoord;$('#prLon').onchange=prCoord;
$('#prMethod').onchange=function(){var o=prLoc();o.method=this.value;prSave(o);renderPr();};
$('#prAsr').onchange=function(){var o=prLoc();o.asr=this.value;prSave(o);renderPr();};
$('#prGeo').onclick=function(){
  if(!navigator.geolocation){toast('Lokasi tidak tersedia');return;}
  navigator.geolocation.getCurrentPosition(function(pos){
    var o=prLoc();o.lat=+pos.coords.latitude.toFixed(4);o.lon=+pos.coords.longitude.toFixed(4);o.name='Lokasi saya';
    prSave(o);renderPr();toast('Lokasi diperbarui');
  },function(){toast('Lokasi ditolak atau tidak tersedia');},{timeout:15000,maximumAge:600000});
};
setInterval(function(){if(!$('#v-pr').hidden&&!document.hidden)renderPr();},30000);

/* ---------- dropdown & sheet lokasi ---------- */
function closeDd(){
  $('#tools').classList.remove('ddopen');
  Array.prototype.forEach.call(document.querySelectorAll('.ddm'),function(m){m.hidden=true;});
  Array.prototype.forEach.call(document.querySelectorAll('.ddb'),function(b){b.setAttribute('aria-expanded','false');});
}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-dd]');
  if(b){
    var m=document.querySelector('#'+b.dataset.dd+' .ddm'),open=m.hidden;
    closeDd();m.hidden=!open;b.setAttribute('aria-expanded',String(open));$('#tools').classList.toggle('ddopen',open);return;
  }
  if(e.target.closest('.ddm')){
    if(e.target.closest('[data-sort],[data-cat],[data-t=lock],[data-t=select]'))closeDd();
    return;
  }
  closeDd();
});
function openPrSheet(on){
  $('#prSheet').hidden=!on;
  document.body.classList.toggle('psh',!!on);
}
$('#prOpen').onclick=function(){openPrSheet(true);};
$('#prClose').onclick=function(){openPrSheet(false);};

/* ---------- band warna, kegiatan pengganti ---------- */
function band(s){
  if(!s.total)return 'z';
  if(s.pct>=100)return 'f';
  if(s.pct>=70)return 'b3';
  if(s.pct>=40)return 'b2';
  return s.done>0?'b1':'b0';
}
function supersede(nt){
  var key=String(nt.text).trim().toLowerCase(),n=0;
  state.tasks=state.tasks.filter(function(o){
    if(!o.rec||o.id===nt.id||String(o.text).trim().toLowerCase()!==key)return true;
    if(o.end&&o.end<nt.start)return true;
    n++;
    if(o.start>=nt.start)return false;
    o.end=addDays(nt.start,-1);
    return true;
  });
  return n;
}

/* ---------- riwayat 14/30 hari ---------- */
var histMore=false;
$('#histMore').onclick=function(){histMore=!histMore;renderHist();};

/* ---------- ubah kegiatan berulang per tanggal ---------- */
function syncOrder(){state.order=state.tasks.map(function(t){return t.id;});state.orderU=Date.now();}
function newSeries(v,rep,days,t){
  var o={id:uid(),text:v.text,pri:v.pri,cat:v.cat,note:v.note,sub:v.sub.slice(),rec:true,freq:rep,start:cur,end:t.end||null,done:{}};
  if(rep==='weekly')o.days=days.slice();
  return o;
}
function moveMaps(from,pick){
  ['done','skip','ms','sd'].forEach(function(k){
    if(!from[k])return;
    Object.keys(from[k]).forEach(function(d){
      if(d<cur)return;
      var tg=pick(d);
      if(tg){tg[k]=tg[k]||{};tg[k][d]=from[k][d];}
      delete from[k][d];
    });
  });
}
function closeOld(t,news){
  var at=state.tasks.indexOf(t);
  if(t.start>=cur)state.tasks.splice(at,1);else{t.end=addDays(cur,-1);at++;}
  news.forEach(function(n,j){state.tasks.splice(at+j,0,n);});
}
function editDateOnly(t,v){
  t.skip=t.skip||{};t.skip[cur]=true;
  var c={id:uid(),text:v.text,pri:v.pri,cat:v.cat,note:v.note,sub:v.sub.slice(),rec:false,date:cur,done:{}};
  if(t.done&&t.done[cur])c.done[cur]=t.done[cur];
  if(t.ms&&t.ms[cur]){c.ms={};c.ms[cur]=true;}
  state.tasks.splice(state.tasks.indexOf(t)+1,0,c);
}
function editFollowing(t,v,rep,days){
  var nt=newSeries(v,rep,days,t);
  moveMaps(t,function(){return nt;});
  closeOld(t,[nt]);
}
function splitDays(t,v,sel){
  var all=(t.freq==='weekly')?weekDays(t):[0,1,2,3,4,5,6];
  var rest=all.filter(function(d){return sel.indexOf(d)<0;});
  var nt=newSeries(v,'weekly',sel,t);
  var keep=null;
  if(rest.length){
    keep={id:uid(),text:t.text,pri:t.pri,cat:t.cat||'',note:t.note||'',sub:(t.sub||[]).slice(),rec:true,freq:rest.length===7?'daily':'weekly',start:cur,end:t.end||null,done:{}};
    if(keep.freq==='weekly')keep.days=rest;
  }
  moveMaps(t,function(d){return sel.indexOf(parse(d).getDay())>=0?nt:(keep||nt);});
  closeOld(t,keep?[keep,nt]:[nt]);
}

/* ---------- pengingat cadangan ---------- */
function bkGet(k){try{return +localStorage.getItem(k)||0;}catch(e){return 0;}}
function bkSet(k,v){try{localStorage.setItem(k,String(v));}catch(e){}}
function markBackup(){bkSet('todo-lastbk',Date.now());renderBk();}
function renderBk(){
  var now=Date.now(),lb=bkGet('todo-lastbk'),fu=bkGet('todo-first'),sn=bkGet('todo-bksnooze');
  if(!fu){fu=now;bkSet('todo-first',fu);}
  function dd(t){return Math.floor((now-t)/864e5);}
  $('#bkStat').textContent=lb?L('Cadangan terakhir: ','Last backup: ')+shortDate(ymd(new Date(lb)))+' ('+dd(lb)+' '+L('hari lalu','days ago')+')':L('Belum pernah membuat cadangan.','No backup yet.');
  var due=lb?dd(lb)>=30:dd(fu)>=7;
  var show=due&&state.tasks.length>0&&now>sn;
  $('#bkBanner').hidden=!show;
  if(show)$('#bkTxt').textContent=lb?L('Cadangan terakhir ','Last backup ')+dd(lb)+L(' hari lalu.',' days ago.'):L('Anda belum pernah membuat cadangan.','You have not made a backup yet.');
}
$('#bkNow').onclick=function(){$('#exFile').click();};
$('#bkLater').onclick=function(){bkSet('todo-bksnooze',Date.now()+7*864e5);renderBk();};

/* ---------- hari selesai semua ---------- */
function allDoneStats(){
  var res={wk:0,wkN:0,mo:0,moN:0,all:0,allN:0,best:0},first=null,floor=addDays(todayStr,-1830);
  state.tasks.forEach(function(t){var d=t.rec?t.start:t.date;if(d&&(first===null||d<first))first=d;});
  if(first===null)return res;
  if(first<floor)first=floor;
  var d=first,wkStart=addDays(todayStr,-((parse(todayStr).getDay()+6)%7)),moStart=todayStr.slice(0,7)+'-01',run=0;
  while(d<=todayStr){
    if(dayNeutral(d)){d=addDays(d,1);continue;}
    var st=stat(d);
    if(st.total&&st.done===st.total){res.all++;run++;if(run>res.best)res.best=run;}else run=0;
    if(st.total){
      res.allN++;
      if(d>=wkStart){res.wkN++;if(st.done===st.total)res.wk++;}
      if(d>=moStart){res.moN++;if(st.done===st.total)res.mo++;}
    }
    d=addDays(d,1);
  }
  return res;
}
function renderAllDone(){
  var r=allDoneStats();
  function tile(n,label,sub){return '<div><b>'+n+'</b><span>'+label+'</span><small>'+sub+'</small></div>';}
  function of(n){return L('dari '+n+' hari berkegiatan','of '+n+(n===1?' day':' days')+' with tasks');}
  $('#adH').textContent=L('Hari selesai semua','All-done days');
  $('#allDone').innerHTML=
    tile(r.wk,L('Minggu ini','This week'),of(r.wkN))+
    tile(r.mo,L('Bulan ini','This month'),of(r.moN))+
    tile(r.all,L('Keseluruhan','All time'),of(r.allN))+
    tile(r.best,L('Rekor beruntun','Best streak'),L('hari berturut-turut','days in a row'));
}

/* ---------- ringkasan tahunan ---------- */
var yrSel=+todayStr.slice(0,4)-(todayStr.slice(5,7)==='01'?1:0),pzOpen=false,pzEdit=null;
function yearStats(y){
  var r={done:0,total:0,all:0,best:0,m:[],cats:{}},run=0,i,d=y+'-01-01',end=y+'-12-31';
  for(i=0;i<12;i++)r.m.push({n:0,t:0});
  if(end>todayStr)end=todayStr;
  for(;d<=end;d=addDays(d,1)){
    if(dayNeutral(d))continue;
    var l=statTasks(d),n=0,mo=r.m[+d.slice(5,7)-1];
    l.forEach(function(t){
      var ok=!!(t.done&&t.done[d]);if(ok)n++;
      (catList(t).length?catList(t):['']).forEach(function(c){var x=r.cats['$'+c]||(r.cats['$'+c]={n:0,t:0});x.t++;if(ok)x.n++;});
    });
    mo.t+=l.length;mo.n+=n;r.total+=l.length;r.done+=n;
    if(l.length&&n===l.length){r.all++;run++;if(run>r.best)r.best=run;}else run=0;
  }
  return r;
}
function renderYear(){
  $('#yrT').textContent=L('Ringkasan tahunan','Yearly summary');
  if(!$('#yr').open){$('#yrBody').innerHTML='';return;}
  var r=yearStats(yrSel);
  function row(a,o,vars){
    var pc=o.t?Math.round(o.n/o.t*100):0;
    return '<div class="yb"'+(vars?' style="'+vars+'"':'')+'><div class="ybt"><span>'+(vars?'<i class="cdot"></i>':'')+a+'</span><span><b>'+(o.t?pc+'%':'&ndash;')+'</b><small>'+(o.t?o.n+'/'+o.t:'')+'</small></span></div><div class="ybar"><i style="width:'+pc+'%"></i></div></div>';
  }
  function tile(v,l){return '<div><b>'+v+'</b><span>'+l+'</span></div>';}
  var months=r.m.map(function(o,i){return row(new Date(yrSel,i,1).toLocaleDateString(LANG,{month:'long'}),o);}).join('');
  var cats=Object.keys(r.cats).sort(function(a,b){return r.cats[b].t-r.cats[a].t;}).map(function(k){var c=k.slice(1);return row(esc(c||L('Tanpa kategori','No category')),r.cats[k],c?catVars(c):'--h:0;--s:0;--l:0%');}).join('');
  $('#yrBody').innerHTML='<div class="ynav"><button class="btn sec" type="button" data-y="-1" aria-label="'+L('Tahun sebelumnya','Previous year')+'">&lsaquo;</button><b>'+yrSel+'</b><button class="btn sec" type="button" data-y="1" aria-label="'+L('Tahun berikutnya','Next year')+'"'+(yrSel>=+todayStr.slice(0,4)?' disabled':'')+'>&rsaquo;</button></div>'+
    (r.total?'<div class="ytiles">'+tile(Math.round(r.done/r.total*100)+'%',L('selesai','completed')+' ('+r.done+'/'+r.total+')')+tile(r.all,L('hari selesai semua','all-done days'))+tile(r.best,L('rekor beruntun','best streak'))+'</div>'+
    '<div class="ycols"><div><h4>'+L('Per bulan','By month')+'</h4>'+months+'</div><div><h4>'+L('Per kategori','By category')+'</h4>'+cats+'</div></div>'
    :'<p>'+L('Belum ada data di tahun ini.','No data for this year.')+'</p>');
}
$('#yr').ontoggle=renderYear;
$('#yrBody').onclick=function(e){var b=e.target.closest('[data-y]');if(b){yrSel+=+b.dataset.y;renderYear();}};

/* ---------- warna kategori manual ---------- */
function toneVars(v){var t=TONES[Math.floor(v/1000)];return '--h:'+(v%1000)+';--s:'+t[0]+';--l:'+t[1]+'%';}
function usedCats(){var cats=[];state.tasks.forEach(function(t){catList(t).forEach(function(c){if(cats.indexOf(c)<0)cats.push(c);});});return cats.sort();}
function openColors(){
  var cats=usedCats(),ov=document.createElement('div');ov.className='ov';ov.setAttribute('data-ni','');
  ov.innerHTML='<div class="modal cpick" role="dialog" aria-modal="true"><h3>'+L('Warna kategori','Category colors')+'</h3><p>'+L('Ketuk kategori untuk memilih warnanya.','Tap a category to choose its color.')+'</p><div id="colList">'+
    cats.map(function(c){return '<button class="btn sec" type="button" data-col="'+esc(c)+'" style="'+catVars(c)+'"><span class="cdot"></span> '+esc(c)+'</button>';}).join('')+
    '</div><div class="col" style="margin-top:12px"><button class="btn sec" type="button" data-x>'+L('Tutup','Close')+'</button></div></div>';
  ov.onclick=function(e){
    var b=e.target.closest('[data-col]');
    if(b){ov.remove();pickColor(b.dataset.col);}
    else if(e.target===ov||e.target.closest('[data-x]'))ov.remove();
  };
  document.body.appendChild(ov);
}
function setColor(c,v){
  state.catHue[c]=v;state.catHueU=state.catHueU||{};state.catHueU[c]=Date.now();
  persist();if(state.sync&&state.sync.token)schedule();renderDay();openColors();
}
function pickColor(c){
  var cur0=catVal(c),tone=Math.floor(cur0/1000),ov=document.createElement('div');
  ov.className='ov';ov.setAttribute('data-ni','');
  var used={},toneUsed={};
  usedCats().forEach(function(o){if(o===c)return;var x=catVal(o);(used[x]=used[x]||[]).push(o);toneUsed[Math.floor(x/1000)]=1;});
  function draw(){
    var h='',i,v;
    for(i=0;i<36;i++){v=tone*1000+i*10+7;h+='<button type="button" class="'+(used[v]?'used':'')+'" title="'+esc((used[v]||[]).join(', '))+'" data-v="'+v+'" style="'+toneVars(v)+'" aria-label="'+L('Warna ','Color ')+(i+1)+'" aria-pressed="'+(v===cur0)+'"><span class="cdot"></span></button>';}
    var tn='';for(i=0;i<4;i++)tn+='<button class="btn sec" type="button" data-tn="'+i+'" aria-pressed="'+(i===tone)+'">'+(i+1)+(toneUsed[i]?' •':'')+'</button>';
    ov.innerHTML='<div class="modal cpick" role="dialog" aria-modal="true"><h3>'+esc(c)+'</h3><p>'+L('Nada','Tone')+'</p><div style="display:flex;gap:6px">'+tn+'</div><div class="cgrid">'+h+'</div><p>'+L('• = sudah dipakai kategori lain (tetap bisa dipilih).','• = already used by another category (you can still pick it).')+'</p><div class="col"><button class="btn sec" type="button" data-x>'+L('Batal','Cancel')+'</button></div></div>';
  }
  draw();
  ov.onclick=function(e){
    var b=e.target.closest('[data-v]'),t=e.target.closest('[data-tn]');
    if(t){tone=+t.dataset.tn;draw();}
    else if(b){ov.remove();setColor(c,+b.dataset.v);}
    else if(e.target===ov||e.target.closest('[data-x]'))ov.remove();
  };
  document.body.appendChild(ov);
}

/* ---------- nomor versi ---------- */
function renderVer(){
  var el=$('#verInfo');if(!el)return;
  var b=APP_BUILD,dt=new Date(+b.slice(0,4),+b.slice(4,6)-1,+b.slice(6,8)).toLocaleDateString(LANG==='en'?'en-GB':'id-ID',{day:'numeric',month:'short',year:'numeric'});
  el.textContent=L('Versi ','Version ')+APP_VERSION+' \u00b7 '+dt;
  if(!window.caches||!caches.keys)return;
  caches.keys().then(function(ks){
    var v=ks.filter(function(k){return k.indexOf('todo-harian-')===0;}).map(function(k){return k.slice(12);});
    if(v.length&&v.indexOf(APP_BUILD)<0)el.textContent+=' \u00b7 '+L('cache lama masih aktif: tutup lalu buka aplikasi lagi','old cache still active: close and reopen the app');
  }).catch(function(){});
}

/* ---------- tab bawah: turun saat scroll ---------- */
var scT;
document.addEventListener('scroll',function(e){
  if(e.target!==document)return;
  document.body.classList.add('nvh');clearTimeout(scT);
  scT=setTimeout(function(){document.body.classList.remove('nvh');},350);
},{passive:true,capture:true});

/* ---------- jeda per kegiatan ---------- */
function dmShort(d){return parse(d).toLocaleDateString(LANG==='en'?'en-GB':'id-ID',{day:'numeric',month:'short'});}
function pzText(p){
  if(p.from<=cur&&(p.to===null||cur<=p.to))return p.to===null?L('Dijeda sampai dilanjutkan','Paused until resumed'):L('Dijeda sampai ','Paused until ')+dmShort(p.to);
  return L('Jeda ','Pause ')+dmShort(p.from)+(p.to?' \u2013 '+dmShort(p.to):'+');
}
function pzTag(p,on){
  var ic='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>';
  if(!on)return '<button type="button" class="tag pz" data-act="pz">'+ic+L('Jeda','Pause')+'</button>';
  return '<button type="button" class="tag pz on" data-act="pz" aria-label="'+esc(pzText(p))+'">'+ic+esc(p.to===null?L('Dijeda','Paused'):dmShort(p.to))+'</button>';
}
function tpChanged(){persist();if(state.sync&&state.sync.token)schedule();renderDay();if(!$('#v-hist').hidden)renderHist();renderPzSec();}
function setTP(t,from,to){
  var p=tpFor(t,cur)||tpNext(t,cur);
  if(p){p.from=from;p.to=to;p.u=Date.now();}
  else state.tpauses=(state.tpauses||[]).concat([{id:uid(),tid:t.id,from:from,to:to,u:Date.now()}]);
  tpChanged();
}
function resumeTP(t,d){
  var now=Date.now();
  (state.tpauses||[]).forEach(function(p){
    if(p.del||p.tid!==t.id)return;
    if(!(p.to===null||p.to>=d))return;
    if(p.from>=d){p.del=true;p.u=now;}else{p.to=addDays(d,-1);p.u=now;}
  });
  tpChanged();
}
function tpPick(t,k){
  var p=tpFor(t,cur);
  if(k==='resume'){resumeTP(t,cur);toast(L('Jeda diakhiri','Pause ended'));return;}
  if(k==='dates'){openTpDates(t);return;}
  if(k==='until'){setTP(t,p?p.from:cur,null);toast(L('Dijeda sampai dilanjutkan','Paused until resumed'));return;}
  var e=k==='today'?cur:addDays(cur,k==='3'?2:6);setTP(t,cur,e);toast(L('Dijeda sampai ','Paused until ')+dmShort(e));
}
var tpMenu=null;
function closeTpMenu(){
  if(!tpMenu)return;tpMenu.remove();tpMenu=null;
  document.removeEventListener('pointerdown',tpOut,true);document.removeEventListener('keydown',tpKey,true);
  window.removeEventListener('scroll',closeTpMenu,true);window.removeEventListener('resize',closeTpMenu);
}
function tpOut(e){if(tpMenu&&!tpMenu.contains(e.target))closeTpMenu();}
function tpKey(e){if(e.key==='Escape')closeTpMenu();}
function openTpMenu(t,anchor){
  closeTpMenu();var p=tpFor(t,cur);
  var rows=p?[['resume',L('Lanjutkan','Resume'),1],['dates',L('Ubah tanggal\u2026','Change dates\u2026')],['--'],['until',L('Sampai saya lanjutkan','Until I resume')]]
    :[['today',L('Hari ini saja','Today only')],['3',L('3 hari','3 days')],['7',L('7 hari','7 days')],['dates',L('Pilih tanggal\u2026','Choose dates\u2026')],['--'],['until',L('Sampai saya lanjutkan','Until I resume')]];
  var el=document.createElement('div');el.className='pzmenu';el.setAttribute('role','menu');
  el.innerHTML='<div class="h">'+esc(p?pzText(p):L('Jeda \u201c','Pause \u201c')+t.text+'\u201d')+'</div>'+rows.map(function(r){return r[0]==='--'?'<hr>':'<button type="button" role="menuitem" data-q="'+r[0]+'"'+(r[2]?' class="a"':'')+'>'+r[1]+'</button>';}).join('');
  document.body.appendChild(el);tpMenu=el;
  var r=anchor.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight;
  var left=Math.max(8,Math.min(r.left,innerWidth-w-8)),top=r.bottom+6;if(top+h>innerHeight-8)top=Math.max(8,r.top-h-6);
  el.style.left=left+'px';el.style.top=top+'px';
  el.onclick=function(e){var b=e.target.closest('[data-q]');if(!b)return;closeTpMenu();tpPick(t,b.dataset.q);};
  document.addEventListener('pointerdown',tpOut,true);document.addEventListener('keydown',tpKey,true);
  window.addEventListener('scroll',closeTpMenu,true);window.addEventListener('resize',closeTpMenu);
  var f=el.querySelector('button');if(f)f.focus();
}
function openTpDates(t){
  var p=tpFor(t,cur)||tpNext(t,cur),ov=document.createElement('div');
  ov.className='ov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
  ov.innerHTML='<div class="modal"><h3>'+L('Jeda kegiatan','Pause task')+'</h3><p>'+esc(t.text)+'</p><div class="pzd"><label><small>'+L('Dari','From')+'</small><input type="date" id="dlFrom" value="'+(p?p.from:cur)+'"></label><label><small>'+L('Sampai (kosong = sampai dilanjutkan)','To (empty = until resumed)')+'</small><input type="date" id="dlTo" value="'+(p?(p.to||''):cur)+'"></label></div><div class="col" style="margin-top:14px"><button class="btn pri" type="button" data-s>'+L('Simpan','Save')+'</button><button class="btn sec" type="button" data-x>'+L('Batal','Cancel')+'</button></div></div>';
  function close(){document.removeEventListener('keydown',key);ov.remove();}
  function key(e){if(e.key==='Escape')close();}
  ov.onclick=function(e){
    if(e.target===ov||e.target.closest('[data-x]')){close();return;}
    if(!e.target.closest('[data-s]'))return;
    var f=$('#dlFrom').value,to=$('#dlTo').value;
    if(!isDate(f)){toast(L('Isi tanggal awal','Fill in the start date'));return;}
    if(to&&!isDate(to)){toast(L('Tanggal akhir tidak valid','Invalid end date'));return;}
    if(to&&to<f){toast(L('Tanggal akhir sebelum tanggal awal','End date is before start date'));return;}
    close();setTP(t,f,to||null);toast(to?L('Dijeda sampai ','Paused until ')+dmShort(to):L('Dijeda sampai dilanjutkan','Paused until resumed'));
  };
  document.addEventListener('keydown',key);document.body.appendChild(ov);
  var f0=$('#dlFrom');if(f0)f0.focus();
}
function renderPzSec(){
  var sec=$('#pzSec');if(!sec)return;
  var t=editing?findTask(editing):null;sec.hidden=!t;if(!t)return;
  $('#pzSecL').textContent=L('Jeda','Pause');
  $('#pzSecN').textContent=L('Tidak dihitung di statistik selama dijeda, tetapi tetap bisa dicentang. Perubahan di sini langsung berlaku.','Not counted in statistics while paused, but you can still tick it. Changes here apply immediately.');
  $('#pzFL').textContent=L('Dari','From');$('#pzTL').textContent=L('Sampai','To');
  var p=tpFor(t,cur)||tpNext(t,cur);
  $('#tpFrom').value=p?p.from:'';$('#tpTo').value=p&&p.to?p.to:'';
  $('#pzQuick').innerHTML=[['today',L('Hari ini saja','Today only')],['3',L('3 hari','3 days')],['7',L('7 hari','7 days')],['until',L('Sampai saya lanjutkan','Until I resume')]].map(function(c){return '<button type="button" class="pzc" data-q="'+c[0]+'">'+c[1]+'</button>';}).join('');
  var act=$('#pzActive');act.hidden=!p;
  if(p){$('#pzActT').textContent=pzText(p);$('#pzRes').textContent=L('Lanjutkan','Resume');}
}
function tpFormTask(){return editing?findTask(editing):null;}
$('#pzQuick').onclick=function(e){var b=e.target.closest('[data-q]'),t=tpFormTask();if(b&&t)tpPick(t,b.dataset.q);};
$('#pzRes').onclick=function(){var t=tpFormTask();if(t)resumeTP(t,cur);};
function tpInputs(){
  var t=tpFormTask();if(!t)return;var f=$('#tpFrom').value,e=$('#tpTo').value;
  if(!isDate(f)||!isDate(e))return;
  if(e<f){toast(L('Tanggal akhir sebelum tanggal awal','End date is before start date'));renderPzSec();return;}
  setTP(t,f,e);
}
$('#tpFrom').onchange=tpInputs;$('#tpTo').onchange=tpInputs;

/* ---------- jeda ---------- */
function renderPause(){
  $('#pzH').textContent=L('Jeda','Pause');
  $('#pzInfo').textContent=L('Hari dalam rentang jeda tidak dihitung dan tidak memutus rekor beruntun.','Days in a paused range are not counted and do not break your streak.');
  $('#pzFromL').textContent=L('Dari tanggal','From');
  $('#pzToL').textContent=L('Sampai tanggal','To');
  $('#pzAdd').textContent=pzEdit?L('Simpan perubahan','Save changes'):L('Tambah jeda','Add pause');
  $('#pzCancel').hidden=!pzEdit;$('#pzCancel').textContent=L('Batal edit','Cancel edit');
  function fmt(d,o){return parse(d).toLocaleDateString(LANG==='en'?'en-GB':'id-ID',o);}
  function range(a,b){
    var full={day:'numeric',month:'short',year:'numeric'};
    if(a===b)return fmt(a,full);
    if(a.slice(0,7)===b.slice(0,7))return parse(a).getDate()+'\u2013'+fmt(b,full);
    return fmt(a,a.slice(0,4)===b.slice(0,4)?{day:'numeric',month:'short'}:full)+' \u2013 '+fmt(b,full);
  }
  function row(p){
    var n=Math.round((parse(p.to)-parse(p.from))/864e5)+1,st=p.to<todayStr?'':p.from>todayStr?L('akan datang','upcoming'):L('berlangsung','ongoing');
    return '<div class="pzr"><div class="pzt"><b>'+range(p.from,p.to)+'</b><small>'+n+' '+L('hari',n===1?'day':'days')+(st?' \u00b7 '+st:'')+'</small></div><span class="pzb"><button class="btn sec" type="button" data-pe="'+esc(p.id)+'">Edit</button><button class="btn sec" type="button" data-pz="'+esc(p.id)+'">'+L('Hapus','Delete')+'</button></span></div>';
  }
  var l=pauseList().sort(function(a,b){return a.from<b.from?1:-1;}),old=l.filter(function(p){return p.to<todayStr;});
  $('#pzList').innerHTML=l.filter(function(p){return p.to>=todayStr;}).map(row).join('')+
    (old.length?'<details class="pzold"'+(pzOpen?' open':'')+'><summary>'+L('Jeda lampau','Past pauses')+' ('+old.length+')</summary>'+old.map(row).join('')+'</details>':'');
  var od=$('#pzList details');if(od)od.ontoggle=function(){pzOpen=od.open;};
}
function pauseChanged(){persist();if(state.sync&&state.sync.token)schedule();renderHist();}
$('#pzAdd').onclick=function(){
  var a=$('#pzFrom').value,b=$('#pzTo').value;
  if(!isDate(a)||!isDate(b)){toast(L('Isi kedua tanggal','Fill in both dates'));return;}
  if(a>b){toast(L('Tanggal akhir sebelum tanggal awal','End date is before start date'));return;}
  if(b>addDays(a,365)){toast(L('Maksimal 366 hari','366 days at most'));return;}
  var old=pzEdit&&pauseList().filter(function(p){return p.id===pzEdit;})[0];
  if(old){old.from=a;old.to=b;old.u=Date.now();}
  else state.pauses=(state.pauses||[]).concat([{id:uid(),from:a,to:b,u:Date.now()}]);
  var msg=old?L('Jeda diubah','Pause updated'):L('Jeda ditambahkan','Pause added');pzEdit=null;
  $('#pzFrom').value='';$('#pzTo').value='';pauseChanged();toast(msg);
};
function pzReset(){pzEdit=null;$('#pzFrom').value='';$('#pzTo').value='';renderPause();}
$('#pzCancel').onclick=pzReset;
$('#pzList').onclick=function(e){
  var ed=e.target.closest('[data-pe]');
  if(ed){var p0=pauseList().filter(function(p){return p.id===ed.dataset.pe;})[0];if(!p0)return;pzEdit=p0.id;$('#pzFrom').value=p0.from;$('#pzTo').value=p0.to;renderPause();var hd=$('#pzH');if(hd.scrollIntoView)hd.scrollIntoView();return;}
  var el=e.target.closest('[data-pz]');if(!el)return;
  var id=el.dataset.pz;
  modal(L('Hapus jeda?','Delete pause?'),L('Hari dalam rentang ini akan dihitung lagi.','Days in this range will be counted again.'),[
    {label:L('Hapus','Delete'),cls:'dng',fn:function(){(state.pauses||[]).forEach(function(p){if(p.id===id){p.del=true;p.u=Date.now();}});if(pzEdit===id)pzReset();pauseChanged();}},
    {label:L('Batal','Cancel')}
  ]);
};

/* ---------- list actions ---------- */
$('#chips').onclick=function(e){
  if(e.target.closest('[data-colors]')){closeDd();openColors();return;}
  var b=e.target.closest('[data-cat]');if(!b)return;
  filterCat=b.dataset.cat;renderDay();
};
$('#tools').onclick=function(e){
  var b=e.target.closest('[data-sort],[data-t]');if(!b)return;
  if(b.dataset.sort)state.sort=b.dataset.sort;
  else if(b.dataset.t==='compact')state.compact=!state.compact;
  else if(b.dataset.t==='lock'){state.lock=(state.lock===false);if(state.lock===false)armLock();}
  else if(b.dataset.t==='group')state.group=!state.group;
  else if(b.dataset.t==='select'){selMode=!selMode;sel={};closeDd();}
  else if(b.dataset.t==='hidemiss')state.hideMiss=!state.hideMiss;
  else state.hide=!state.hide;
  save();renderDay();
};
$('#list').onclick=function(e){
  if(selMode){var li0=e.target.closest('.item');if(li0){sel[li0.dataset.id]=!sel[li0.dataset.id];renderDay();}return;}
  var b=e.target.closest('[data-act]');if(!b)return;
  var act=b.dataset.act;
  if(act==='drag')return;
  var li=b.closest('[data-id]');
  var t=state.tasks.find(function(x){return x.id===li.dataset.id;});
  if(!t)return;
  if(act==='toggle'){
    if(!t.done)t.done={};
    if(t.done[cur])delete t.done[cur];else{t.done[cur]=true;if(t.ms)delete t.ms[cur];}
    save();renderDay();
  }else if(act==='miss'){
    t.ms=t.ms||{};
    if(t.ms[cur])delete t.ms[cur];else{t.ms[cur]=true;if(t.done)delete t.done[cur];}
    save();renderDay();
  }else if(act==='tgt'){
    t.done[cur]=(t.done[cur]===2)?true:2;save();renderDay();
  }else if(act==='sub'){
    openSubs[t.id]=!openSubs[t.id];renderDay();
  }else if(act==='tom'){
    moveTomorrow(t);
  }else if(act==='note'){
    openNotes[t.id]=!openNotes[t.id];renderDay();
  }else if(act==='pz'){
    openTpMenu(t,b);
  }else if(act==='edit'){
    editing=t.id;
    $('#fText').value=t.text;$('#fPri').value=String(t.pri);$('#fCat').value=t.cat||'';renderCatSug();$('#fNote').value=t.note||'';$('#fSub').value=(t.sub||[]).join('\n');
    $('#fRep').value=t.rec?(t.freq||'daily'):'none';
    fDays=t.rec&&(t.freq==='weekly')?weekDays(t).slice():[];
    updateRep();
    document.body.classList.add('sh');$('#fBtn').textContent='Simpan';segSync();$('#fCancel').hidden=false;
    $('#fText').focus();window.scrollTo(0,0);
  }else if(act==='del'){
    askDelete(t);
  }
};

/* ---------- drag to reorder ---------- */
var drag=null;
$('#list').addEventListener('pointerdown',function(e){
  var h=e.target.closest('.drag');if(!h)return;
  e.preventDefault();
  var li=h.closest('.item');
  var r=li.getBoundingClientRect();
  drag={el:li,grab:e.clientY-r.top};
  li.classList.add('dragging');
  try{h.setPointerCapture(e.pointerId);}catch(_){}
  document.addEventListener('pointermove',dragMove);
  document.addEventListener('pointerup',dragEnd);
  document.addEventListener('pointercancel',dragEnd);
});
function dragMove(e){
  if(!drag)return;
  var el=drag.el,list=el.parentNode;
  if(e.clientY<70)window.scrollBy(0,-14);
  else if(e.clientY>window.innerHeight-90)window.scrollBy(0,14);
  el.style.transform='';
  var r=el.getBoundingClientRect();
  var top=e.clientY-drag.grab;
  var center=top+r.height/2;
  var prev=el.previousElementSibling,next=el.nextElementSibling;
  while(prev&&center<prev.getBoundingClientRect().top+prev.offsetHeight/2){
    list.insertBefore(prev,el.nextSibling);
    prev=el.previousElementSibling;
  }
  while(next&&center>next.getBoundingClientRect().top+next.offsetHeight/2){
    list.insertBefore(next,el);
    next=el.nextElementSibling;
  }
  r=el.getBoundingClientRect();
  el.style.transform='translateY('+(top-r.top)+'px)';
}
function dragEnd(){
  if(!drag)return;
  var el=drag.el;
  el.style.transform='';el.classList.remove('dragging');
  document.removeEventListener('pointermove',dragMove);
  document.removeEventListener('pointerup',dragEnd);
  document.removeEventListener('pointercancel',dragEnd);
  var ids=Array.prototype.map.call($('#list').children,function(li){return li.dataset.id;}).filter(Boolean);
  drag=null;
  persistOrder(ids);
  renderDay();
}
$('#list').addEventListener('keydown',function(e){
  var h=e.target.closest('.drag');if(!h)return;
  if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
  e.preventDefault();
  var id=h.closest('.item').dataset.id;
  var ids=Array.prototype.map.call($('#list').children,function(li){return li.dataset.id;}).filter(Boolean);
  var i=ids.indexOf(id),j=e.key==='ArrowUp'?i-1:i+1;
  if(j<0||j>=ids.length)return;
  ids.splice(i,1);ids.splice(j,0,id);
  persistOrder(ids);renderDay();
  var nh=document.querySelector('#list [data-id="'+id+'"] .drag');
  if(nh)nh.focus();
});

/* ---------- modal & toast ---------- */
function modal(title,msg,buttons){
  var ov=document.createElement('div');ov.className='ov';
  ov.innerHTML='<div class="modal" role="dialog" aria-modal="true"><h3>'+esc(title)+'</h3><p>'+esc(msg)+'</p><div class="col"></div></div>';
  var col=ov.querySelector('.col');
  buttons.forEach(function(b){
    var el=document.createElement('button');
    el.className='btn '+(b.cls||'sec');el.textContent=b.label;
    el.onclick=function(){ov.remove();if(b.fn)b.fn();};
    col.appendChild(el);
  });
  ov.onclick=function(e){if(e.target===ov)ov.remove();};
  document.body.appendChild(ov);
  col.firstChild.focus();
}
var tt;
function toast(m){
  var old=document.querySelector('.toast');if(old)old.remove();
  var el=document.createElement('div');el.className='toast';el.textContent=m;
  document.body.appendChild(el);
  clearTimeout(tt);tt=setTimeout(function(){el.remove();},2000);
}
function removeTask(t){
  state.tasks=state.tasks.filter(function(x){return x.id!==t.id;});
  if(editing===t.id)resetForm();
  save();renderDay();
}
function askDelete(t){
  if(!t.rec){
    modal('Hapus kegiatan?','"'+t.text+'" akan dihapus.',[
      {label:'Hapus',cls:'dng',fn:function(){removeTask(t);}},
      {label:'Batal'}
    ]);
    return;
  }
  modal('Hapus kegiatan berulang?','"'+t.text+'" berulang ('+recLabel(t)+'). Pilih cara menghapusnya.',[
    {label:'Lewati hanya '+shortDate(cur),cls:'pri',fn:function(){t.skip=t.skip||{};t.skip[cur]=true;save();renderDay();}},
    {label:'Hentikan mulai '+shortDate(cur)+' (riwayat lama tetap)',cls:'sec',fn:function(){
      var prev=addDays(cur,-1);
      if(prev<t.start)removeTask(t);else{t.end=prev;save();renderDay();}
    }},
    {label:'Hapus permanen beserta riwayat',cls:'dng',fn:function(){removeTask(t);}},
    {label:'Batal'}
  ]);
}

/* ---------- export / import ---------- */
function dump(){
  return JSON.stringify({app:'todo-harian',v:3,exported:new Date().toISOString(),
    sort:state.sort,lock:state.lock!==false,group:!!state.group,compact:!!state.compact,hide:!!state.hide,hideMiss:!!state.hideMiss,cap:state.cap===20?20:10,
    tasks:state.tasks,tpls:state.tpls||[],order:state.order||null,catHue:state.catHue||{},dz:state.dz||{},pauses:pauseList(),tpauses:tpList(),
    prefs:{palette:palette(),theme:themeMode(),lang:LANG,loc:prLoc()}});
}
$('#exFile').onclick=function(){
  var blob=new Blob([dump()],{type:'application/json'});
  var a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='todo-harian-'+todayStr+'.json';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
  toast('Cadangan diunduh');markBackup();
};
$('#exCopy').onclick=function(){
  var txt=dump();
  function fallback(){
    $('#imText').value=txt;$('#imText').select();
    try{document.execCommand('copy');toast('Data disalin');markBackup();}
    catch(e){toast('Salin manual dari kolom impor');}
  }
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(function(){toast('Data disalin');markBackup();},fallback);
  }else fallback();
};
function doImport(txt){
  var p;
  try{p=JSON.parse(txt);}catch(e){toast('Format data tidak valid');return;}
  if(!p||!Array.isArray(p.tasks)){toast('Format data tidak valid');return;}
  var clean=[];
  p.tasks.forEach(function(t){
    if(!t||typeof t.text!=='string'||!t.text)return;
    var n={
      id:String(t.id||uid()),text:t.text.slice(0,200),
      pri:[1,2,3].indexOf(Number(t.pri))>=0?Number(t.pri):2,
      cat:typeof t.cat==='string'?t.cat.slice(0,120):'',
      note:typeof t.note==='string'?t.note.slice(0,1000):'',
      rec:!!t.rec,done:{}
    };
    if(t.done&&typeof t.done==='object')Object.keys(t.done).forEach(function(k){if(t.done[k]&&isDate(k))n.done[k]=t.done[k]===2?2:true;});
    if(t.skip&&typeof t.skip==='object'){n.skip={};Object.keys(t.skip).forEach(function(k){if(isDate(k))n.skip[k]=true;});}
    if(t.ms&&typeof t.ms==='object'){n.ms={};Object.keys(t.ms).forEach(function(k){if(isDate(k)&&t.ms[k])n.ms[k]=true;});}
    if(Array.isArray(t.sub))n.sub=t.sub.map(String).slice(0,30);
    if(t.sd&&typeof t.sd==='object'){n.sd={};Object.keys(t.sd).forEach(function(k){if(isDate(k)&&Array.isArray(t.sd[k]))n.sd[k]=t.sd[k].map(Number).filter(function(i){return i>=0;});});}
    if(n.rec){
      n.freq=['daily','weekly','monthly'].indexOf(t.freq)>=0?t.freq:'daily';
      n.start=isDate(t.start)?t.start:todayStr;
      n.end=isDate(t.end)?t.end:null;
      if(n.freq==='weekly'&&Array.isArray(t.days)){
        n.days=t.days.map(Number).filter(function(d){return d>=0&&d<=6;});
        if(!n.days.length)delete n.days;
      }
    }else{
      n.date=isDate(t.date)?t.date:todayStr;
      if(t.carried)n.carried=true;
      if(isDate(t.from))n.from=t.from;
    }
    clean.push(n);
  });
  var sort=p.sort==='manual'?'manual':'priority';
  var tplsI=Array.isArray(p.tpls)?p.tpls.filter(function(x){return x&&typeof x.name==='string'&&typeof x.text==='string';}).map(function(x){return{name:x.name.slice(0,24),text:x.text.slice(0,8000)};}).slice(0,50):null;
  var chmI=null;
  if(p.catHue&&typeof p.catHue==='object'){chmI={};Object.keys(p.catHue).forEach(function(k){var v=Number(p.catHue[k]);if(isFinite(v)&&v>=0&&v<4000)chmI[k.slice(0,24)]=Math.round(v);});}
  var dzI=null;
  if(p.dz&&typeof p.dz==='object'){
    dzI={};
    Object.keys(p.dz).forEach(function(d){
      var src=p.dz[d],o={};
      if(!isDate(d)||!src||typeof src!=='object')return;
      ['am','pm'].forEach(function(pp){
        if(src[pp]&&typeof src[pp]==='object'){
          o[pp]={};
          Object.keys(src[pp]).forEach(function(n){var c=Math.round(Number(src[pp][n]));if(isFinite(c)&&c>=0&&c<=500&&/^\d+$/.test(n))o[pp][n]=c;});
        }
        if(src['d_'+pp]===1||src['d_'+pp]===2)o['d_'+pp]=src['d_'+pp];
      });
      if(Object.keys(o).length)dzI[d]=o;
    });
  }
  var orderI=Array.isArray(p.order)?p.order.map(String):null;
  var prI=p.prefs&&typeof p.prefs==='object'?p.prefs:null;
  modal('Ganti semua data?',clean.length+' kegiatan akan menggantikan data di perangkat ini.',[
    {label:'Ganti data',cls:'pri',fn:function(){
      var tn=Date.now();
      state.tasks=clean;state.sort=sort;
      if(Array.isArray(p.tpauses)){var tpI=cleanTP(p.tpauses),tk={};tpI.forEach(function(x){x.u=tn;tk[x.id]=1;});state.tpauses=cleanTP(state.tpauses).filter(function(x){return !tk[x.id];}).map(function(x){return{id:x.id,tid:x.tid,from:x.from,to:x.to,u:tn,del:true};}).concat(tpI);}
      if(Array.isArray(p.pauses)){var pzI=cleanPauses(p.pauses),keep={};pzI.forEach(function(x){x.u=tn;keep[x.id]=1;});state.pauses=cleanPauses(state.pauses).filter(function(x){return !keep[x.id];}).map(function(x){return{id:x.id,from:x.from,to:x.to,u:tn,del:true};}).concat(pzI);}
      if(tplsI){state.tpls=tplsI;state.tplsU=tn;}
      if(chmI){state.catHue=Object.assign(state.catHue||{},chmI);state.catHueU=state.catHueU||{};Object.keys(chmI).forEach(function(k){state.catHueU[k]=tn;});}
      if(dzI){state.dz=dzI;state.dzU={};Object.keys(dzI).forEach(function(d){['am','pm'].forEach(function(pp){if(dzI[d][pp]||dzI[d]['d_'+pp])state.dzU[d+'|'+pp]=tn;});});}
      if(orderI){state.order=orderI;state.orderU=tn;}
      if(typeof p.group==='boolean')state.group=p.group;
      if(typeof p.compact==='boolean')state.compact=p.compact;
      if(typeof p.hide==='boolean')state.hide=p.hide;
      if(typeof p.hideMiss==='boolean')state.hideMiss=p.hideMiss;
      if(typeof p.lock==='boolean')state.lock=p.lock?true:false;
      if(p.cap===10||p.cap===20)state.cap=p.cap;
      if(prI){
        if(/^[abcvg]$/.test(prI.palette))setPalette(prI.palette);
        if(THEMES.indexOf(prI.theme)>=0){try{localStorage.setItem('todo-theme',prI.theme);}catch(e){}applyTheme();}
        var lc=prI.loc;
        if(lc&&isFinite(lc.lat)&&isFinite(lc.lon)&&Math.abs(lc.lat)<=90&&Math.abs(lc.lon)<=180)prSave({name:String(lc.name||'Kustom').slice(0,40),lat:+lc.lat,lon:+lc.lon,method:['kemenag','sing','mwl','ummq'].indexOf(lc.method)>=0?lc.method:'kemenag',asr:lc.asr==='hanafi'?'hanafi':'std'});
        if(prI.lang==='en'||prI.lang==='id')setLang(prI.lang);
      }
      save();persist();resetForm();$('#imText').value='';renderDay();
      if(state.sync&&state.sync.token)schedule();
      toast('Data diimpor');
    }},
    {label:'Batal'}
  ]);
}
$('#imTextBtn').onclick=function(){var v=$('#imText').value.trim();if(!v){toast('Tempel data dulu');return;}doImport(v);};
$('#imFileBtn').onclick=function(){$('#imFile').click();};
$('#imFile').onchange=function(){
  var f=this.files[0];if(!f)return;
  var r=new FileReader();
  r.onload=function(){doImport(String(r.result));};
  r.readAsText(f);
  this.value='';
};
$('#wipe').onclick=function(){
  modal('Hapus semua data?','Semua kegiatan dan riwayat di perangkat ini akan hilang dan tidak bisa dikembalikan.',[
    {label:'Hapus semua',cls:'dng',fn:function(){state.tasks=[];state.pauses=cleanPauses(state.pauses).map(function(x){x.del=true;x.u=Date.now();return x;});state.tpauses=cleanTP(state.tpauses).map(function(x){x.del=true;x.u=Date.now();return x;});save();if(state.sync&&state.sync.token)schedule();resetForm();renderDay();toast('Semua data dihapus');}},
    {label:'Batal'}
  ]);
};

/* ---------- rollover tengah malam ---------- */
document.addEventListener('visibilitychange',function(){
  if(document.hidden)return;
  var n=ymd(new Date());
  if(n!==todayStr){
    var wasToday=cur===todayStr;
    todayStr=n;
    if(wasToday)cur=n;
    if(!$('#v-hist').hidden)renderHist();else renderDay();
  }
});

load();
lastSnap=snap();
$('#warn').hidden=!memOnly;
renderDay();
renderSync();
initLang();
initPin();
(function(){var h0=(location.hash||'').slice(1);if(TABS.indexOf(h0)>0)tab(h0);})();
doSync();
})();
