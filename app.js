{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f0=n=>n==null||isNaN(n)?'·':String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
const coord=c=>{const m=/^(\d{2})(\d{2,3})([NS])(\d{3})(\d{2,3})([EW])$/.exec(c||'');if(!m)return c||'';const mm=x=>(x.length===3?x.slice(0,2)+','+x[2]:x);return `${m[1]}°${mm(m[2])}′${m[3]} ${m[4]}°${mm(m[5])}′${m[6]}`};
const PAL=['#1f5fc4','#d9580f','#a3127c','#1d7a46','#7a4fd1','#8a6a12'];
const PKEY='cts.o2profile.v1',GKEY='cts.gen.v1';
let prof={};try{prof=JSON.parse(localStorage.getItem(PKEY)||'{}')}catch(e){prof={}}
const parseProf=t=>(t||'').split('\n').map(l=>l.trim().replace(',','.').split(/\s+/).map(Number)).filter(p=>p.length>=2&&!isNaN(p[0])&&!isNaN(p[1])).map(p=>[p[0],p[1]]).sort((x,y)=>x[0]-y[0]);
const env=()=>{const p=parseProf(prof[gen]);return p.length>=2?p:null};
let flights=[],cur=null,sc=null,seg=0,gen=22;try{gen=+localStorage.getItem(GKEY)||22}catch(e){}
// ---------- storage
const KEY='cts.flights.v1';
function load(){try{flights=JSON.parse(localStorage.getItem(KEY)||'[]')}catch(e){flights=[]}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(flights))}catch(e){}}
function fillSaved(){$('saved').innerHTML='<option value="">Vuelos guardados</option>'+flights.map((f,i)=>`<option value="${i}">${esc(f.label)}</option>`).join('')}
// ---------- views
function show(v){['vEmpty','vRev','vView'].forEach(x=>$(x).classList.toggle('hide',x!==v))}
function review(title,note,text){$('revT').textContent=title;$('revN').textContent=note;$('raw').value=text||'';$('prog').classList.add('hide');show('vRev')}
// ---------- PDF
async function pdfLines(file){
  const lib=window.pdfjsLib;lib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js';
  const doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;const pages=[];
  for(let p=1;p<=doc.numPages;p++){const pg=await doc.getPage(p);const tc=await pg.getTextContent();const rows=[];
    for(const it of tc.items){const t=it.transform;if(Math.abs(t[1])>0.01||Math.abs(t[2])>0.01||!it.str.trim())continue;const y=Math.round(t[5]);let r=rows.find(r=>Math.abs(r.y-y)<=2);if(!r){r={y,its:[]};rows.push(r)}r.its.push({x:t[4],s:it.str})}
    rows.sort((a,b)=>b.y-a.y);pages.push({n:p,pg,lines:rows.map(r=>r.its.sort((a,b)=>a.x-b.x).map(i=>i.s).join(' '))})}
  return pages;
}
async function onPDF(file){
  review('Leyendo el PDF…','',''); 
  try{
    const pages=await pdfLines(file);
    let hit=pages.filter(p=>p.lines.some(l=>/CRITICAL TERRAIN SCENARIO/.test(l)));
    if(!pages.some(p=>p.lines.length>5)){ // PDF escaneado: sin texto
      const pg=pages[0].pg,vp=pg.getViewport({scale:2.5}),cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
      return ocr(cv,'El PDF no tiene texto: se ha reconocido como imagen.');}
    if(!hit.length){review('No encuentro la página CTS','Este PDF no contiene "CRITICAL TERRAIN SCENARIO". Puede que el vuelo no tenga CTS.','');return}
    process(hit.flatMap(p=>p.lines).join('\n'),'pdf');
  }catch(e){review('No he podido leer el PDF',String(e.message||e),'')}
}
// ---------- OCR
async function prep(file){
  const img=await createImageBitmap(file);const s=Math.min(1,2600/Math.max(img.width,img.height));const cv=document.createElement('canvas');cv.width=Math.round(img.width*s);cv.height=Math.round(img.height*s);
  const c=cv.getContext('2d');c.filter='grayscale(1) contrast(1.4)';c.drawImage(img,0,0,cv.width,cv.height);return cv;
}
async function ocr(src,note){
  review('Reconociendo texto…',note||'La primera vez tarda algo más: carga el motor de reconocimiento en el dispositivo.','');
  const pb=$('prog');pb.classList.remove('hide');const bar=pb.firstElementChild;
  try{
    const w=await Tesseract.createWorker('eng',1,{workerPath:'vendor/tesseract-worker.min.js',corePath:'vendor',langPath:'vendor/lang',gzip:true,
      logger:m=>{if(m.status==='recognizing text')bar.style.width=Math.round(m.progress*100)+'%'}});
    await w.setParameters({preserve_interword_spaces:'1'});
    const r=await w.recognize(src);await w.terminate();
    const p=parseCTS(r.data.text.split('\n'));
    review('Revisa el texto reconocido',`Encontrados ${p.dps.length} decision points. Compara cada número con el papel y corrige aquí antes de procesar: el reconocimiento de fotos puede confundir cifras.`,r.data.text);
  }catch(e){review('No he podido reconocer la foto',String(e.message||e),'')}
}
// ---------- process
function process(text,src){
  const p=parseCTS(text.split('\n'));
  if(!p.dps.length){review('No encuentro decision points','Revisa el texto: necesito líneas como "T1 014NM AFTER KIKAS" y "DECOMPR CONT TO SKBO MAX TERRAIN …".',text);return}
  const label=[p.hdr.flight,p.hdr.date,p.hdr.orig?.iata&&p.hdr.dest?.iata?p.hdr.orig.iata+'-'+p.hdr.dest.iata:''].filter(Boolean).join(' ')||('CTS '+new Date().toLocaleString('es-ES'));
  const f={label,raw:text,src,saved:Date.now()};
  const i=flights.findIndex(x=>x.label===label);if(i>=0)flights[i]=f;else flights.unshift(f);save();fillSaved();open(flights.indexOf(f));
}
function open(i){
  const f=flights[i];if(!f)return;cur={f,p:parseCTS(f.raw.split('\n'))};const p=cur.p,h=p.hdr;
  const order=['DECOMPR','1ENG OUT','2ENG OUT'];p.scen.sort((a,b)=>order.indexOf(a)-order.indexOf(b));sc=p.scen[0];
  $('title').textContent=`CTS ${h.flight||''} ${h.orig?.iata||''}${h.dest?' – '+h.dest.iata:''}`.trim();
  $('meta').innerHTML=[h.date&&`<b>${esc(h.date)}</b>`,h.reg&&esc(h.reg),h.type&&esc(h.type),h.vrnt&&esc(h.vrnt)].filter(Boolean).join(' · ');
  $('warns').textContent=p.warn.join(' ');
  $('scSeg').innerHTML=p.scen.map(s=>`<button data-s="${esc(s)}" aria-pressed="${s===sc}">${esc(s)}</button>`).join('');
  $('rawv').textContent=f.raw;$('saved').value=String(i);
  const segs=p.segs[sc];seg=Math.max(0,segs.findIndex(s=>s.ap));
  show('vView');render();
}
// ---------- render
function colorOf(ap){const aps=[...new Set(Object.values(cur.p.segs).flat().map(s=>s.ap).filter(Boolean))];const i=aps.indexOf(ap);return i<0?'var(--c0)':PAL[i%PAL.length]}
const dpById=id=>cur.p.dps.find(d=>d.id===id);
function render(){
  $('g22').setAttribute('aria-pressed',gen===22);$('g15').setAttribute('aria-pressed',gen===15);
  [...$('scSeg').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===sc));
  const segs=cur.p.segs[sc];if(seg>=segs.length)seg=0;
  $('strip').innerHTML=segs.map((s,i)=>{const d=s.from&&dpById(s.from);return `<button class="sg ${i===seg?'on':''}" data-i="${i}" style="background:${s.ap?colorOf(s.ap):'var(--c0)'}">${s.ap?esc(s.ap):'Sin CTS'}<span class="tick"></span><span class="dp">${d?esc(d.id)+`<small>${d.nm} NM ${d.rel==='AFTER'?'tras':'antes de'} ${esc(d.wp)}</small>`:''}</span>${i===0?'<span class="ends" style="left:0">Antes de '+esc(segs[1]?.from||'')+'</span>':''}${i===segs.length-1&&s.ap?'<span class="ends" style="right:0">'+esc(cur.p.hdr.dest?.icao===s.ap?'Destino':'')+'</span>':''}</button>`}).join('');
  drawAct();drawO2();drawTbl();
}
function envAt(t){const P=env();if(!P)return 999;for(let i=1;i<P.length;i++)if(t<=P[i][0]){const[a,fa]=P[i-1],[b,fb]=P[i];return fa+(fb-fa)*(t-a)/(b-a)}return P[P.length-1][1]}
function msaConflict(msa){if(!msa||!env())return null;for(let t=0;t<=60;t+=.1)if(envAt(t)<msa)return t;return null}
function drawAct(){
  const segs=cur.p.segs[sc],s=segs[seg],h=cur.p.hdr;
  if(!s.ap){$('act').innerHTML=`<span class="tag" style="background:var(--c0)">${esc(sc)}</span><h2>Sin escenario crítico en este tramo</h2><p>${s.to?'El CTS empieza en '+esc(s.to)+'. ':''}Aquí se aplica el procedimiento normal.</p>`;return}
  const isDest=h.dest&&h.dest.icao===s.ap,col=colorOf(s.ap);
  const lines=[];
  if(s.cont)lines.push(`Pasado <b>${esc(s.from)}</b> (CONT TO): ${isDest?'seguir la ruta planificada a destino':'directo a '+esc(s.ap)}.`);
  if(s.ret)lines.push(`Antes de <b>${esc(s.to)}</b> (RETURN TO): invertir el curso hacia ${esc(s.ap)}`+(s.ret.via?`, <b>VIA ${esc(s.ret.via.id)}</b> (${esc(coord(s.ret.via.coord))}, ${s.ret.via.nm} NM ${s.ret.via.rel==='AFTER'?'tras':'antes de'} ${esc(s.ret.via.wp)}).`:'.'));
  const msa=s.msa&&s.msa.ap===s.ap?s.msa.fl:null,tc=msaConflict(msa);
  let steps=[...lines];
  if(msa)steps.push(`MSA hacia ${esc(s.ap)}: <b>FL${msa}</b>.`+(sc==='DECOMPR'&&tc!=null?` Queda por encima de tu perfil de oxígeno desde el minuto ${Math.round(tc)}.`:''));
  if(sc==='DECOMPR')steps.push(`Generadores de oxígeno de pasaje: <b>${gen} min</b> desde la caída de máscaras.`);
  steps.push('Aplica el procedimiento de tu operador.');
  const v=[s.cont,s.ret].filter(Boolean),maxT=Math.max(...v.map(x=>x.maxT)),minC=Math.min(...v.map(x=>x.clrc));
  const dps=[s.from,s.to].map(dpById).filter(Boolean),alt=dps.map(d=>({d,a:d.altn.find(a=>a.ap===s.ap)})).filter(x=>x.a);
  const mc=dps.map(d=>d.minClrc).find(m=>m&&m.btwn.includes(s.ap));
  const nextI=segs.findIndex((q,i)=>i>seg&&q.from);
  $('act').innerHTML=`<span class="tag" style="background:${col}">${esc(s.from||'Inicio')}${s.to?' – '+esc(s.to):' en adelante'} · ${esc(sc)}</span>
   <h2>${isDest?'Continuar a':'Desvío a'} ${esc(s.ap)}</h2>
   ${s.conflict?`<div class="alert">Los datos no coinciden: ${esc(s.conflict.join(' / '))}. Revisa la página CTS.</div>`:''}
   <ol>${steps.map(x=>`<li>${x}</li>`).join('')}</ol>
   ${mc?`<div class="alert">Margen mínimo del tramo: <b>${f0(mc.clrc)} ft</b> sobre terreno de ${f0(mc.elev)} ft en ${esc(coord(mc.at))}.</div>`:''}
   <div class="kv">
    <div>MAX TERRAIN<b>${f0(maxT)} ft</b></div>
    <div>MIN CLRC AGL<b>${f0(minC)} ft</b></div>
    <div>MSA TO<b>${msa?'FL'+msa:'·'}</b></div>
    ${alt.map(x=>`<div>Desde ${esc(x.d.id)} (GCD · TME)<b>${x.a.gcd} NM · ${esc(x.a.tme)}</b></div>`).join('')}
    ${alt.map(x=>`<div>Combustible llegada desde ${esc(x.d.id)}<b>${f0(x.a.arr)}</b></div>`).join('')}
   </div>`;
}
function drawO2(){
  const sv=$('o2'),W=sv.clientWidth,H=sv.clientHeight;if(!W||!cur)return;
  const segs=cur.p.segs[sc],s=segs[seg],P=env(),L=W<520?48:58,R=12,Tp=12,B=28,X=t=>L+(W-L-R)*t/60,Y=f=>Tp+(H-Tp-B)*(1-f/450);let h='';
  [0,100,200,300,400].forEach(f=>h+=`<line x1="${L}" x2="${W-R}" y1="${Y(f)}" y2="${Y(f)}" stroke="var(--grid)"/><text x="${L-6}" y="${Y(f)+5}" text-anchor="end" font-size="13" fill="var(--mut)">FL${f}</text>`);
  [0,10,20,30,40,50,60].forEach(t=>h+=`<text x="${X(t)}" y="${H-8}" text-anchor="middle" font-size="13" fill="var(--mut)">${t}′</text>`);
  if(P){const pl=P.map(([t,f])=>X(Math.min(t,60))+','+Y(f)).join(' ');
    h+=`<polygon points="${X(0)},${Y(450)} ${pl} ${X(60)},${Y(450)}" fill="var(--warn)" opacity=".08"/><polyline points="${pl}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>`;}
  h+=`<line x1="${X(gen)}" x2="${X(gen)}" y1="${Tp}" y2="${H-B}" stroke="var(--warn)" stroke-width="2"/><text x="${X(gen)+5}" y="${Tp+16}" font-size="13" fill="var(--warn)">${gen}′${W<520?'':' fin generadores'}</text>`;
  const msa=s.ap&&s.msa&&s.msa.ap===s.ap?s.msa.fl:null,tc=msaConflict(msa);let msg='';
  if(msa){const c=colorOf(s.ap);h+=`<line x1="${L}" x2="${W-R}" y1="${Y(msa)}" y2="${Y(msa)}" stroke="${c}" stroke-width="2" stroke-dasharray="7 4"/><text x="${L+6}" y="${Y(msa)-6}" font-size="13" fill="${c}" font-weight="700">MSA TO ${esc(s.ap)} FL${msa}</text>`;
    if(tc!=null){h+=`<line x1="${X(tc)}" x2="${X(60)}" y1="${Y(msa)}" y2="${Y(msa)}" stroke="var(--warn)" stroke-width="5" opacity=".5"/><circle cx="${X(tc)}" cy="${Y(msa)}" r="6" fill="var(--warn)"/>`;
      msg=`La MSA hacia ${s.ap} (FL${msa}) queda por encima de tu perfil desde el minuto ${Math.round(tc)}. `}}
  if(!P)h+=`<text x="${(L+W-R)/2}" y="${Y(300)}" text-anchor="middle" font-size="14" fill="var(--mut)">Sin perfil de oxígeno cargado</text>`;
  sv.innerHTML=h;$('o2t').textContent=`Oxígeno de pasaje: ${gen} min`;
  $('o2n').textContent=msg+'Tiempo desde la caída de máscaras.'+(P?' La línea es tu perfil máximo por oxígeno.':' Puedes cargar tu perfil en "Perfil de oxígeno", más abajo.');
}
function drawTbl(){
  const rows=cur.p.dps.flatMap(d=>d.altn.map(a=>[d,a]));
  $('tbl').innerHTML=`<thead><tr><th>DP</th><th>ALTN</th><th>GCD</th><th>FL</th><th>Viento</th><th>TMP</th><th>RF</th><th>MINF</th><th>Llegada</th><th>TME</th><th>WX</th></tr></thead><tbody>`+
   rows.map(([d,a])=>`<tr><td>${esc(d.id)}</td><td>${esc(a.ap)}</td><td>${a.gcd}</td><td>${a.fl}</td><td>${esc(a.wind)}</td><td>${a.tmp??'·'}</td><td>${f0(d.rf)}</td><td>${f0(a.minf)}</td><td>${f0(a.arr)}</td><td>${esc(a.tme)}</td><td>${esc(a.wx)}</td></tr>`).join('')+'</tbody>'+
   cur.p.dps.filter(d=>d.msa||d.msaOut).map(d=>`<tr><td>${esc(d.id)}</td><td colspan="10" style="text-align:left">${d.msa?'MSA TO '+esc(d.msa.ap)+' FL'+d.msa.fl:''}${d.msaOut?` MSA OUTSIDE ${d.msaOut.nm} NM FROM ${esc(d.msaOut.ap)} FL${d.msaOut.fl} / WITHIN FL${d.msaOut.flIn}`:''}</td></tr>`).join('');
}
// ---------- events
$('fpdf').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)onPDF(f)});
$('fimg').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(f){try{ocr(await prep(f))}catch(err){review('No he podido abrir la imagen',String(err),'')}}});
$('bpaste').addEventListener('click',()=>review('Pega el texto de la página CTS','Copia la página "CRITICAL TERRAIN SCENARIO" completa y pégala aquí.',''));
$('bgo').addEventListener('click',()=>process($('raw').value,'texto'));
$('bcancel').addEventListener('click',()=>cur?show('vView'):show('vEmpty'));
$('saved').addEventListener('change',e=>{if(e.target.value!=='')open(+e.target.value)});
$('scSeg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;sc=b.dataset.s;const segs=cur.p.segs[sc];if(!segs[seg]||!segs[seg].ap)seg=Math.max(0,segs.findIndex(s=>s.ap));render()});
$('strip').addEventListener('click',e=>{const b=e.target.closest('.sg');if(!b)return;seg=+b.dataset.i;render()});
const setGen=g=>{gen=g;try{localStorage.setItem(GKEY,g)}catch(e){}render()};$('g22').addEventListener('click',()=>setGen(22));$('g15').addEventListener('click',()=>setGen(15));
const fillProf=()=>{$('p15').value=prof[15]||'';$('p22').value=prof[22]||''};fillProf();
const saveProf=()=>{try{localStorage.setItem(PKEY,JSON.stringify(prof))}catch(e){}if(cur)render()};
$('bprof').addEventListener('click',()=>{prof={15:$('p15').value,22:$('p22').value};saveProf();$('pmsg').textContent='Perfil guardado en este dispositivo.'});
$('bexp').addEventListener('click',()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({o2profile:{15:$('p15').value,22:$('p22').value}},null,1)],{type:'application/json'}));const l=document.createElement('a');l.href=u;l.download='perfil-cts.json';document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)});
$('fprof').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const j=JSON.parse(await f.text());const o=j.o2profile||{};prof={15:String(o[15]||''),22:String(o[22]||'')};saveProf();fillProf();$('pmsg').textContent='Perfil importado.'}catch(err){$('pmsg').textContent='Ese archivo no es un perfil válido.'}});
$('bdel').addEventListener('click',()=>{const i=flights.indexOf(cur.f);if(i>=0){flights.splice(i,1);save();fillSaved()}cur=null;show('vEmpty')});
const ro=new ResizeObserver(()=>{if(cur)drawO2()});ro.observe($('o2'));
load();fillSaved();if(flights.length)open(0);
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
// test hook
window.__cts={process,open};
}
