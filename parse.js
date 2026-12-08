// Lector de la página Critical Terrain Scenario del OFP. Entrada: array de líneas de texto.
(function(root){
const RX={
  dp:/^(T\d+)\s+(\d{1,4})\s*NM\s+(AFTER|BEFORE)\s+([A-Z0-9]{2,7})\b/,
  sc:/^(DECOMPR|1ENG OUT|2ENG OUT)\s+(CONT TO|RETURN TO)\s+([A-Z]{4})\s+MAX TERRAIN\s+(\d+)\s+MIN CLRC AGL\s+(-?\d+)/,
  via:/^VIA\s+(T\d+)\s+\((T\d+)\)\s+(\d{4,5}[NS]\d{5,7}[EW])\s*-?\s*(\d+)\s*NM\s+(AFTER|BEFORE)\s+([A-Z0-9]{2,7})/,
  altn:/^([A-Z]{4})\s+(\d{1,4})\s+(\d{2,3})\s+(\d{3}\/\d{3})\s+(?:(-?\d{1,2})\s+)?(\d{3,6})(?:\s+(\d{3,6}))?\s+(\d{2,6})\s+(\d{1,2}[.:]\d{2})\s+(\d{4}-\d{4})/,
  num:/^(\d{3,6})$/,
  mx:/^MAX ELEV BTWN\s+(\S+)\s+(\d+)\s+AT\s+(\S+)\s+CLRC\s+(-?\d+)/,
  mn:/^MIN CLRC BTWN\s+(\S+)\s+(\d+)\s+AT\s+(\S+)\s+ELEV\s+(\d+)/,
  msa:/^MSA TO\s+([A-Z]{4})\s+FL\s*(\d{2,3})/,
  msao:/^MSA OUTSIDE\s+(\d+)\s*NM\s+FROM\s+([A-Z]{4})\s+FL\s*(\d{2,3})\s*\/\s*WITHIN\s+(\d+)\s*NM\s+FROM\s+([A-Z]{4})\s+FL\s*(\d{2,3})/,
  rmk:/^RMK\s+(.*)$/
};
function norm(l){return l.replace(/ /g,' ').replace(/[|\[\]_{}]/g,' ').replace(/\bMSATO\b/g,'MSA TO').replace(/(\d{4,5}[NS]\d{5,7})w\b/g,'$1W').replace(/\s+/g,' ').trim()}
function parseCTS(lines){
  const L=lines.map(norm).filter(Boolean),out={hdr:{},dps:[],warn:[]};
  const all=L.join('\n');
  if(!/CRITICAL TERRAIN SCENARIO/.test(all)){out.warn.push('No encuentro el título CRITICAL TERRAIN SCENARIO.');}
  const fl=all.match(/\b([A-Z]{3}\d{1,4}[A-Z]?)\s*\/\s*\d\b/);if(fl)out.hdr.flight=fl[1];
  const dt=all.match(/\b(\d{2}(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\d{2})\b/);if(dt)out.hdr.date=dt[1];
  const ap=[...all.matchAll(/\b([A-Z]{4})\/([A-Z]{3})\s+(\d{4})\b/g)];
  if(ap[0])out.hdr.orig={icao:ap[0][1],iata:ap[0][2],t:ap[0][3]};if(ap[1])out.hdr.dest={icao:ap[1][1],iata:ap[1][2],t:ap[1][3]};
  const rt=all.match(/(?:^|\n)([A-Z0-9]{4,6})\s+(\S{2,7})\s+[A-Z]{4}\/[A-Z]{3}\s+\d{4}/);if(rt){out.hdr.reg=rt[1];out.hdr.type=rt[2]}
  const vr=all.match(/VRNT\s*\d+\s*RTNG\s*\w+/);if(vr)out.hdr.vrnt=vr[0];
  let cur=null,pendRF=null,lastSc=null,ctx=null;
  for(const l of L){
    let m;
    if(m=l.match(RX.dp)){cur={id:m[1],nm:+m[2],rel:m[3],wp:m[4],sc:[],altn:[],rmk:[],msa:null};out.dps.push(cur);ctx='dp';continue}
    if(!cur)continue;
    if(m=l.match(RX.sc)){lastSc={sc:m[1],act:m[2],ap:m[3],maxT:+m[4],clrc:+m[5],via:null};cur.sc.push(lastSc);continue}
    if(m=l.match(RX.via)){const v={id:m[1],coord:m[3],nm:+m[4],rel:m[5],wp:m[6]};if(lastSc)lastSc.via=v;continue}
    if(/^ALTN\b/.test(l)){ctx='altn';pendRF=null;continue}
    if(ctx==='altn'&&(m=l.match(RX.num))){pendRF=+m[1];continue}
    if(m=l.match(RX.altn)){const two=m[7]!==undefined;const r={ap:m[1],gcd:+m[2],fl:+m[3],wind:m[4],tmp:m[5]!==undefined?+m[5]:null,rf:two?+m[6]:(pendRF??null),srp:two?+m[7]:+m[6],minf:+m[8],tme:m[9].replace(':','.'),wx:m[10]};
      if(!two&&pendRF){r.rf=pendRF;}
      cur.altn.push(r);pendRF=null;continue}
    if(m=l.match(RX.mx)){cur.maxElev={btwn:m[1],elev:+m[2],at:m[3],clrc:+m[4]};continue}
    if(m=l.match(RX.mn)){cur.minClrc={btwn:m[1],clrc:+m[2],at:m[3],elev:+m[4]};continue}
    if(m=l.match(RX.msa)){cur.msa={ap:m[1],fl:+m[2]};continue}
    if(m=l.match(RX.msao)){cur.msaOut={nm:+m[1],ap:m[2],fl:+m[3],nmIn:+m[4],apIn:m[5],flIn:+m[6]};continue}
    if(m=l.match(RX.rmk)){cur.rmk.push(m[1]);continue}
  }
  // RF/SRP: la 1ª cifra es el combustible en el DP y la 2ª el remanente al alternativo más limitativo
  for(const d of out.dps){
    const rf=d.altn.find(a=>a.rf!=null)?.rf ?? null;
    if(d.altn.length>1&&rf==null){ // formato T2/T3 del ejemplo: 1ª fila = RF en el DP, última = SRP
      d.rf=d.altn[0].srp;d.srp=d.altn[d.altn.length-1].srp;
    } else {d.rf=rf;d.srp=d.altn.length?d.altn[d.altn.length-1].srp:null}
    d.altn.forEach(a=>{a.arr=d.rf!=null?d.rf-a.minf:null});
  }
  out.scen=[...new Set(out.dps.flatMap(d=>d.sc.map(s=>s.sc)))];
  out.segs=buildSegs(out);
  if(!out.dps.length)out.warn.push('No encuentro decision points (líneas "T1 0xxNM AFTER ...").');
  return out;
}
function buildSegs(o){
  const S={};
  for(const sc of o.scen){
    const arr=[];const n=o.dps.length;
    for(let i=0;i<=n;i++){
      const prev=o.dps[i-1],next=o.dps[i];
      const c=prev?prev.sc.filter(s=>s.sc===sc&&s.act==='CONT TO'):[];
      const r=next?next.sc.filter(s=>s.sc===sc&&s.act==='RETURN TO'):[];
      if(!c.length&&!r.length){arr.push({i,from:prev?.id||null,to:next?.id||null,ap:null});continue}
      const aps=[...new Set([...c,...r].map(s=>s.ap))];
      arr.push({i,from:prev?.id||null,to:next?.id||null,ap:aps[0],conflict:aps.length>1?aps:null,cont:c[0]||null,ret:r[0]||null,
        msa:(prev&&prev.msa&&prev.msa.ap===aps[0]?prev.msa:null)||(next&&next.msa&&next.msa.ap===aps[0]?next.msa:null)||(prev?.msa)||null});
    }
    S[sc]=arr;
  }
  return S;
}
root.parseCTS=parseCTS;
})(typeof window!=='undefined'?window:globalThis);
