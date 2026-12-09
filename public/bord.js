/* Hout & Hart: planken tekenen en laserbestanden maken.
   Gedeeld door de winkel (index.html) en de werkplaats (werkplaats/). Heeft shared.js (window.GH) nodig.
   Alles staat daarna op window.HB. */
(function(){
'use strict';
const GH=window.GH,{SHAPES,WOODS,FONTS,geo,outline}=GH;
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ICONS={
 boom:'M12 2l6 8h-3l5 7h-6v5h-4v-5H4l5-7H6z',
 ster:'M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.4 5.8 21.1l1.6-7L2 9.3l7.1-.7z',
 sneeuw:'M12 2v20M3.34 7l17.32 10M3.34 17l17.32-10M9 3.6l3 2.6 3-2.6M9 20.4l3-2.6 3 2.6M3.9 10.6l3.8-.8-1.2-3.7M20.1 13.4l-3.8.8 1.2 3.7M3.9 13.4l3.8.8-1.2 3.7M20.1 10.6l-3.8-.8 1.2-3.7',
 kerstbal:'M12 7.5a7.2 7.2 0 1 1 0 14.4 7.2 7.2 0 0 1 0-14.4zM10 4.6h4v3.2h-4zM12 1.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z',
 cadeau:'M3 9h8v4H3zM13 9h8v4h-8zM4 14h7v8H4zM13 14h7v8h-7zM12 8.5C10 4 6 3.5 6 6.2 6 8.3 9 8.5 12 8.5zm0 0c2-4.5 6-5 6-2.3 0 2.1-3 2.3-6 2.3z',
 hart:'M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.6 4.5c2.2 0 3.7 1.3 5.4 3.3 1.7-2 3.2-3.3 5.4-3.3 3.6 0 5.7 3.8 4.2 7.2C19.5 16.4 12 21 12 21z',
 blad:'M20 3C9 3 4 9 4 15c0 2 .6 3.6 1.4 4.6L3 22l1.4 1.4 2.5-2.5C8 21.6 9.6 22 11 22c6 0 10-6 9-19zM8 17c2-4 5-7 9-9-3 3-6 6-8 10z',
 huis:'M12 3l10 9h-3v9h-5v-6h-4v6H5v-9H2z',
 bestek:'M6 2h1.5v7h1V2H10v7h1V2h1.5v8a3 3 0 0 1-2.2 2.9V22H8.2v-9.1A3 3 0 0 1 6 10zM17 2c2 0 3 3 3 7s-1 5-2 5v8h-2V2z',
 anker:'M12 2a3 3 0 0 1 1 5.8V9h4v2h-4v8.9c3-.4 5.5-2.6 6-5.9h-2l3-4 3 4h-2c-.6 4.8-4.4 8-9 8s-8.4-3.2-9-8H1l3-4 3 4H5c.5 3.3 3 5.5 6 5.9V11H7V9h4V7.8A3 3 0 0 1 12 2zm0 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
 tarwe:'M11 22V11M11 11c-3 0-4-2-4-4 2 0 4 1 4 4zm0 0c3 0 4-2 4-4-2 0-4 1-4 4zm0-4c-3 0-4-2-4-4 2 0 4 1 4 4zm0 0c3 0 4-2 4-4-2 0-4 1-4 4zm0-3c0-2 .5-3 0-4-.5 1 0 2 0 4zm0 10c-3 0-4-2-4-4 2 0 4 1 4 4zm0 0c3 0 4-2 4-4-2 0-4 1-4 4z'};
/* icons drawn as lines: stroke width, and whether they are also filled */
const STROKED={tarwe:{w:1.2,fill:true},sneeuw:{w:1.8,fill:false}};
/* eigen lettertypen: id -> {name,ext,data,fam}; ze worden pas bij opslaan en bestellen aan het ontwerp gehangen */
const UF={};
const fam=f=>typeof f==='string'&&f.startsWith('u:')?'Eigen-'+f.slice(2):f;
const fontName=f=>typeof f==='string'&&f.startsWith('u:')?(UF[f.slice(2)]?.name||'eigen lettertype'):f;
const b64ToBuf=d=>{const b=atob(d.slice(d.indexOf(',')+1)),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u.buffer};
const bufToB64=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
async function addFont(f){if(UF[f.id])return UF[f.id].ready;
 const e={id:f.id,name:f.name,ext:f.ext,data:f.data,fam:'Eigen-'+f.id};
 e.ready=new FontFace(e.fam,b64ToBuf(f.data)).load().then(ff=>{document.fonts.add(ff);return true});UF[f.id]=e;
 try{return await e.ready}catch(er){delete UF[f.id];throw er}}
const regFonts=d=>Promise.all((d&&d.fonts||[]).map(f=>addFont(f).catch(()=>false)));
const usedFonts=items=>[...new Set(items.filter(i=>i.type==='text'&&String(i.font).startsWith('u:')).map(i=>i.font.slice(2)))].filter(id=>UF[id]).map(id=>{const{name,ext,data}=UF[id];return{id,name,ext,data}});
/* one item as SVG markup, used by preview, thumbnails and the vector file */
function itemSVG(it,cx,cy,fill,extra='',tid='p'){const t=`translate(${(cx+it.x).toFixed(2)} ${(cy+it.y).toFixed(2)}) rotate(${it.rot||0})`;
 if(it.type==='text')return`<g transform="${t}" ${extra}><text text-anchor="middle" dominant-baseline="central" font-family="${esc(fam(it.font))}" font-size="${it.size}" fill="${fill}">${esc(it.text)}</text></g>`;
 if(it.type==='icon')return`<g transform="${t}" ${extra}><path d="${ICONS[it.icon]||''}" transform="scale(${it.size/24}) translate(-12 -12)" fill="${STROKED[it.icon]?.fill===false?'none':fill}" ${STROKED[it.icon]?`stroke="${fill}" stroke-width="${STROKED[it.icon].w}" stroke-linecap="round" stroke-linejoin="round"`:''}/></g>`;
 const h=it.size*it.ar;return`<g transform="${t}" ${extra}><image href="${it.src}" x="${-it.size/2}" y="${-h/2}" width="${it.size}" height="${h}" preserveAspectRatio="none" ${fill==='#000'?'':`filter="url(#t${tid})"`}/></g>`}
function boardSVG(d,{preview=false,id='p',overlay=''}={}){const g=geo(d),o=outline(d),wd=WOODS.beuken,m=30;
 const safe=SHAPES[d.shape].round?`<ellipse cx="${g.cx}" cy="${g.cy}" rx="${g.w/2-GH.MARGE}" ry="${g.h/2-GH.MARGE}"/>`:`<rect x="${GH.MARGE}" y="${GH.MARGE}" width="${g.w-2*GH.MARGE}" height="${g.h-2*GH.MARGE}" rx="4"/>`;
 const items=d.items.map(it=>itemSVG(it,g.cx,g.cy,wd.e,preview?`class="it" data-id="${it.id}"`:'',id)).join('');
 return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-m} ${-m} ${g.W+2*m} ${g.H+2*m}" preserveAspectRatio="xMidYMid meet">
<defs><clipPath id="c${id}"><path d="${o.d}"/></clipPath>
<filter id="g${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.11" numOctaves="3" seed="42"/><feColorMatrix values="0 0 0 0 .2 0 0 0 0 .1 0 0 0 0 .03 0 0 0 1.9 -.85"/></filter>
<filter id="t${id}"><feFlood flood-color="${wd.e}"/><feComposite in2="SourceAlpha" operator="in"/></filter>
<linearGradient id="l${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${d.olie?.34:.22}"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs>
<path d="${o.d}" fill="#000" opacity=".14" transform="translate(5 8)"/>
<g clip-path="url(#c${id})"><rect x="-1" y="-1" width="${g.W+2}" height="${g.H+2}" fill="${d.olie?wd.co:wd.c}"/><rect x="-1" y="-1" width="${g.W+2}" height="${g.H+2}" filter="url(#g${id})"/><rect x="-1" y="-1" width="${g.W+2}" height="${g.H+2}" fill="url(#l${id})"/>
${preview?`<g class="safe" fill="none" stroke="${wd.e}" stroke-opacity=".35" stroke-dasharray="4 4" stroke-width="1">${safe}</g>`:''}
<g opacity=".88">${items}</g></g>
${o.hole?`<path d="${o.hole}" fill="var(--bg)" stroke="#0002"/>`:''}
<path d="${o.d}" fill="none" stroke="#0003" stroke-width="1"/>
${overlay}</svg>`}

/* laser files */
async function raster(d,S10=GH.LASER.dpi/25.4){const g=geo(d),o=outline(d),L=GH.LASER;
 await regFonts(d);
 await Promise.all([...FONTS.map(([f])=>f),...Object.values(UF).map(u=>u.fam)].map(f=>document.fonts.load(`40px "${f}"`).catch(()=>{})));
 const c=document.createElement('canvas');c.width=Math.round(g.W*S10);c.height=Math.round(g.H*S10);const x=c.getContext('2d');
 x.scale(S10,S10);if(L.spiegelen){x.translate(g.W,0);x.scale(-1,1)}x.save();x.clip(new Path2D(o.d));x.fillStyle='#000';
 for(const it of d.items){x.save();x.translate(g.cx+it.x,g.cy+it.y);x.rotate((it.rot||0)*Math.PI/180);
  if(it.type==='text'){x.font=`${it.font==='Playfair Display'||it.font==='Montserrat'||it.font==='Caveat'?600:400} ${it.size}px "${fam(it.font)}"`;x.textAlign='center';x.textBaseline='middle';x.fillText(it.text,0,0)}
  else if(it.type==='icon'){x.scale(it.size/24,it.size/24);x.translate(-12,-12);const p=new Path2D(ICONS[it.icon]);const st=STROKED[it.icon];if(!st||st.fill)x.fill(p);if(st){x.lineWidth=st.w;x.lineCap='round';x.lineJoin='round';x.stroke(p)}}
  else{const im=new Image();im.src=it.src;await im.decode().catch(()=>{});x.imageSmoothingEnabled=false;const h=it.size*it.ar;x.drawImage(im,-it.size/2,-h/2,it.size,h)}
  x.restore()}
 x.restore();
 /* alleen volle kleur of doorzichtig voor de laser, met de drempel en kleur uit de laserinstellingen */
 const id=x.getImageData(0,0,c.width,c.height),p=id.data,dr=L.drempel,kl=parseInt(L.gravureKleur.slice(1),16),R=kl>>16,G=kl>>8&255,B=kl&255;
 for(let i=3;i<p.length;i+=4){p[i]=p[i]>dr?255:0;p[i-3]=R;p[i-2]=G;p[i-1]=B}x.putImageData(id,0,0);return c}
/* snijlijnen volgens de laserinstellingen; spiegelen draait ze om de breedte van de plank */
function cutSVG(d,g,o){const L=GH.LASER;if(!L.snijlijn&&!(L.gat&&o.hole))return'';
 return`<g id="snijlijn" fill="none" stroke="${L.snijKleur}" stroke-width="${L.snijDikte}"${L.spiegelen?` transform="translate(${g.W} 0) scale(-1 1)"`:''}>${L.snijlijn?`<path d="${o.d}"/>`:''}${L.gat&&o.hole?`<path d="${o.hole}"/>`:''}</g>`}
/* voorbeeldfoto van de plank voor de bevestigingsmail: hout uit boardSVG, gravure uit raster (met de echte lettertypen) */
async function previewJPG(d,breed=640){const g=geo(d),m=30,k=breed/(g.W+2*m),W=Math.round((g.W+2*m)*k),H=Math.round((g.H+2*m)*k);
 const svg=boardSVG({...d,items:[]},{id:'mail'}).replace(/var\(--bg\)/g,'#f2f7f3').replace('<svg ',`<svg width="${W}" height="${H}" `);
 const img=new Image();img.src=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));await img.decode();
 const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#f2f7f3';x.fillRect(0,0,W,H);x.drawImage(img,0,0,W,H);URL.revokeObjectURL(img.src);
 const L=GH.LASER,keep={...L};Object.assign(L,{spiegelen:false,drempel:100,gravureKleur:'#000000'});let r;try{r=await raster(d,k)}finally{Object.assign(L,keep)}
 const t=document.createElement('canvas');t.width=r.width;t.height=r.height;const tx=t.getContext('2d');tx.drawImage(r,0,0);tx.globalCompositeOperation='source-in';tx.fillStyle=WOODS.beuken.e;tx.fillRect(0,0,t.width,t.height);
 x.globalAlpha=.88;x.drawImage(t,Math.round(m*k),Math.round(m*k));return c.toDataURL('image/jpeg',.86)}
async function laserSVG(d,ref){const g=geo(d),o=outline(d),png=(await raster(d)).toDataURL('image/png');
 return`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${g.W}mm" height="${g.H}mm" viewBox="0 0 ${g.W} ${g.H}">
<title>${esc(ref)} · ${SHAPES[d.shape].n} met handvat (totaal ${g.W/10}x${g.H/10} cm) · beuken${d.olie?' · extra in olie':''}</title>
<g id="gravure"><image x="0" y="0" width="${g.W}" height="${g.H}" xlink:href="${png}" style="image-rendering:pixelated"/></g>
${cutSVG(d,g,o)}
</svg>`}
function vectorSVG(d,ref){const g=geo(d),o=outline(d);
 return`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${g.W}mm" height="${g.H}mm" viewBox="0 0 ${g.W} ${g.H}">
<title>${esc(ref)} · bewerkbaar · lettertypen: ${[...new Set(d.items.filter(i=>i.type==='text').map(i=>{const u=String(i.font).startsWith('u:')&&(d.fonts||[]).find(f=>'u:'+f.id===i.font);return u?u.name+' (eigen, Eigen-'+u.id+')':i.font}))].map(esc).join(', ')||'geen'}</title>
${(d.fonts||[]).length?`<defs><style>${d.fonts.map(f=>`@font-face{font-family:"Eigen-${f.id}";src:url(${f.data})}`).join('')}</style></defs>`:''}
<g id="gravure"${GH.LASER.spiegelen?` transform="translate(${g.W} 0) scale(-1 1)"`:''}>${d.items.map(it=>itemSVG(it,g.cx,g.cy,GH.LASER.gravureKleur)).join('')}</g>
${cutSVG(d,g,o)}
</svg>`}

const toBlob=c=>new Promise(r=>c.toBlob(r,'image/png'));
/* zet de resolutie in de PNG (pHYs), zodat lasersoftware hem meteen op de echte maat inleest */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
async function metDpi(blob,dpi){const b=new Uint8Array(await blob.arrayBuffer()),ppm=Math.round(dpi/0.0254),ch=new Uint8Array(21),v=new DataView(ch.buffer);
 v.setUint32(0,9);ch.set([112,72,89,115],4);v.setUint32(8,ppm);v.setUint32(12,ppm);ch[16]=1;
 let c=0xffffffff;for(let i=4;i<17;i++)c=CRC[(c^ch[i])&255]^(c>>>8);v.setUint32(17,(c^0xffffffff)>>>0);
 return new Blob([b.slice(0,33),ch,b.slice(33)],{type:'image/png'})}
/* een laserbestand als {name,blob}: svg (gravure als PNG plus snijlijnen), png (met dpi) of vec (bewerkbare vector-SVG) */
async function maakBestand(kind,d,ref){if(kind==='svg')return{name:ref+'-laser.svg',blob:new Blob([await laserSVG(d,ref)],{type:'image/svg+xml'})};
 if(kind==='png')return{name:ref+'-gravure-'+GH.LASER.dpi+'dpi.png',blob:await metDpi(await toBlob(await raster(d)),GH.LASER.dpi)};
 return{name:ref+'-vector.svg',blob:new Blob([vectorSVG(d,ref)],{type:'image/svg+xml'})}}
const isBlob=v=>typeof v==='string'&&/^\/_blob\/[0-9a-f]{8,64}$/.test(v);
const dataToBlob=(u,type)=>new Blob([b64ToBuf(u)],{type:type||u.slice(5,u.indexOf(';'))});
const blobToData=async u=>{const r=await fetch(u);if(!r.ok)throw new Error('bestand '+r.status);const b=await r.blob();return await new Promise((ok,no)=>{const fr=new FileReader();fr.onload=()=>ok(fr.result);fr.onerror=no;fr.readAsDataURL(b)})};
/* haalt de losse bestanden van een bestelling weer op, zodat laserbestanden en lettertypen werken */
const HY=new Map();
function hydrate(o){const d=o&&o.design;if(!d||GH.validate(d,{blobs:true}))return Promise.reject(new Error('ongeldig ontwerp'));const key=o.ref+'|'+JSON.stringify(d).length;
 if(!HY.has(key))HY.set(key,(async()=>{const c=JSON.parse(JSON.stringify(d));
  for(const it of c.items||[])if(it.type==='image'&&isBlob(it.src)){const u=await blobToData(it.src);it.src=u.startsWith('data:image/png;base64,')?u:await toPngData(u)}
  for(const f of c.fonts||[])if(!f.data&&isBlob(f.url)){const u=await blobToData(f.url);f.data='data:application/octet-stream;base64,'+u.slice(u.indexOf(',')+1);delete f.url}
  return c})().catch(e=>{HY.delete(key);throw e}));
 return HY.get(key)}
async function toPngData(u){const im=new Image();im.src=u;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);return c.toDataURL('image/png')}
window.HB={ICONS,STROKED,UF,fam,fontName,b64ToBuf,bufToB64,addFont,regFonts,usedFonts,itemSVG,boardSVG,raster,cutSVG,previewJPG,laserSVG,vectorSVG,toBlob,metDpi,maakBestand,isBlob,dataToBlob,blobToData,hydrate,toPngData,esc};
})();
