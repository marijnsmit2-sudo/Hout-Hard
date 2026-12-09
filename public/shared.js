/* Gedeeld door de webpagina en de server: vormen, houtsoorten, maten en prijs.
   De server rekent de prijs zelf opnieuw uit, zodat een klant die niet kan aanpassen. */
(function(root){
/* Alle planken zijn van Nederlands beukenhout en hebben een handvat.
   w = lengte van de plank zonder handvat, h = breedte, handle = lengte van het handvat (mm).
   p = verkoopprijs van de plank met gravure, incl. btw. */
const SHAPES={
 rond:{n:'Rond Ø 30 cm',kort:'Rond Ø 30',w:300,h:300,handle:100,round:true,p:22.95},
 r20:{n:'Rechthoek 30 × 20 cm',kort:'30 × 20',w:300,h:200,handle:100,p:19.95},
 r17:{n:'Rechthoek 39 × 17 cm',kort:'39 × 17',w:390,h:170,handle:100,p:19.95},
 /* oude maten: niet meer te kiezen, alleen nog nodig om eerdere bestellingen te tonen */
 r19:{n:'Rechthoek 19 × 30 cm (oud)',kort:'19 × 30',w:300,h:190,handle:100,p:19.95,oud:'r17'},
 r23:{n:'Rechthoek 23 × 30 cm (oud)',kort:'23 × 30',w:300,h:230,handle:100,p:19.95,oud:'r20'}};
/* veilige graveerzone: zoveel mm vanaf de buitenrand van de plank */
const MARGE=15;
const WOODS={beuken:{n:'Beuken',c:'#e6c59f',co:'#d39a63',e:'#4b2a14'}};
/* afwerking: extra in olie, meerprijs per plank incl. btw (P.olie);
   levering: verzenden kost P.verzend per bestelling (incl. btw), afhalen op school is gratis.
   De werkplaats kan deze prijzen en de verkoopprijzen in SHAPES aanpassen (zie configure). */
const P={olie:4,verzend:6.95};
const SCHOOL='ROC Twente';
/* kostenposten ex btw voor de winstberekening in de werkplaats; aan te vullen in de werkplaats.
   per: plank = per plank, olie = per plank met olie, bestelling = per bestelling, verzonden = per verzonden bestelling.
   'inkoop' is altijd aanwezig: die is al betaald bij het inkopen van de voorraad. */
const PER={plank:'per plank',olie:'per plank met olie',bestelling:'per bestelling',verzonden:'per verzonden bestelling',project:'per project (eenmalig)'};
/* kosten per project (bijv. standhuur) horen bij geen enkele bestelling: ze tellen niet in de winst per bestelling,
   maar gaan één keer van het resultaat van het project af (projectKosten) */
const projectKosten=()=>Math.round(KOSTEN_LIJST.filter(k=>k.per==='project').reduce((a,k)=>a+k.bedrag,0)*100)/100;
const STD_KOSTEN=[{id:'inkoop',naam:'Inkoop plank',bedrag:5,per:'plank'},{id:'graveren',naam:'Graveren en overhead',bedrag:5,per:'plank'},{id:'olie',naam:'Olie',bedrag:1.5,per:'olie'}];
const KOSTEN_LIJST=STD_KOSTEN.map(k=>({...k}));
/* KOSTEN.inkoop enz.: verkorte toegang tot de bedragen in KOSTEN_LIJST */
const KOSTEN={};
for(const id of['inkoop','graveren','olie'])Object.defineProperty(KOSTEN,id,{enumerable:true,
 get(){const k=KOSTEN_LIJST.find(x=>x.id===id);return k?k.bedrag:0},set(v){const k=KOSTEN_LIJST.find(x=>x.id===id);if(k)k.bedrag=v}});
/* laserinstellingen voor de bestanden in de werkplaats */
const STD_LASER={dpi:254,drempel:100,gravureKleur:'#000000',snijlijn:true,gat:true,snijKleur:'#ff0000',snijDikte:0.1,spiegelen:false};
const LASER={...STD_LASER};
const BTW=0.21;
/* voorraad: aantal ingekochte planken (alle vormen samen), elk KOSTEN.inkoop ex btw */
const VOORRAAD={ingekocht:45};
/* kosten uit de voorraad van de werkplaats. Zodra de voorraad per artikel is ingevuld (VOORRAAD_KOSTEN.aan):
   - de inkoop van een plank is de inkoopprijs van die soort (INKOOP_VORM);
   - elk materiaal kost prijs × verbruik (bijv. € 30 per fles × 0,05 fles per plank met olie);
   - de kostenposten 'inkoop' en 'olie' tellen dan niet meer mee: die staan in de voorraad.
   Zonder voorraad per artikel rekent alles zoals vroeger met de kostenposten. Oude maten tellen als hun opvolger. */
const INKOOP_VORM={},MATERIALEN=[],VOORRAAD_KOSTEN={aan:false};
const UIT_VOORRAAD=['inkoop','olie'];
const vormVan=k=>(SHAPES[k]&&SHAPES[k].oud)||k;
function voorraadKosten(artikelen){for(const k of Object.keys(INKOOP_VORM))delete INKOOP_VORM[k];MATERIALEN.length=0;
 VOORRAAD_KOSTEN.aan=Array.isArray(artikelen);if(!VOORRAAD_KOSTEN.aan)return;
 const getal=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:0;
 for(const a of artikelen){if(!a||typeof a!=='object')continue;
  if(a.soort==='plank'){if(SHAPES[a.vorm]&&!SHAPES[a.vorm].oud)INKOOP_VORM[a.vorm]=getal(a.prijs)}
  else if(['plank','olie','bestelling','verzonden'].includes(a.verbruik)&&getal(a.prijs)*getal(a.per)>0)
   MATERIALEN.push({id:'mat:'+a.id,naam:String(a.naam||'Materiaal'),per:a.verbruik,bedrag:ct(getal(a.prijs)*getal(a.per))})}}
const MAX_AANTAL=500;
/* staffel: vanaf KORTING_VANAF planken met hetzelfde ontwerp KORTING korting,
   vanaf OVERLEG_VANAF planken in overleg (offerteaanvraag, geen directe betaling) */
const KORTING_VANAF=10,KORTING=0.10,OVERLEG_VANAF=30;
/* eigen lettertypen: maximaal 3 per ontwerp, elk maximaal 1,5 MB */
const MAX_FONTS=3,MAX_FONT_BYTES=1.5e6;
const FONTS=[['Great Vibes','Sierlijk'],['Playfair Display','Klassiek'],['Bebas Neue','Stoer'],['Caveat','Handschrift'],['Montserrat','Modern']];
const ICON_NAMES=['boom','ster','sneeuw','kerstbal','cadeau','hart','blad','huis','bestek','anker','tarwe'];

function geo(d){const sh=SHAPES[d.shape]||SHAPES.r20,w=sh.w,h=sh.h,hl=sh.handle;return{w,h,hl,W:w+hl,H:h,cx:w/2,cy:h/2}}
/* omtrek met handvat rechts; het gat in het handvat is een tweede snijlijn */
function outline(d){const g=geo(d),{w,h,hl}=g,cy=h/2,t=22,e=w+hl-t,hole=`M${e+8} ${cy}a8 8 0 1 0 -16 0a8 8 0 1 0 16 0Z`;
 if((SHAPES[d.shape]||{}).round){const R=w/2,x=R+Math.sqrt(R*R-(t+8)**2),y1=cy-t-8,y2=cy+t+8;
  return{d:`M${x.toFixed(2)} ${y1}Q${x+8} ${cy-t} ${x+16} ${cy-t}H${e}A${t} ${t} 0 0 1 ${e} ${cy+t}H${x+16}Q${x+8} ${cy+t} ${x.toFixed(2)} ${y2}A${R} ${R} 0 1 1 ${x.toFixed(2)} ${y1}Z`,hole}}
 const a=cy-t,b=cy+t,r=10;
 return{d:`M${r} 0H${w-r}Q${w} 0 ${w} ${r}V${a-8}Q${w} ${a} ${w+8} ${a}H${e}A${t} ${t} 0 0 1 ${e} ${b}H${w+8}Q${w} ${b} ${w} ${b+8}V${h-r}Q${w} ${h} ${w-r} ${h}H${r}Q0 ${h} 0 ${h-r}V${r}Q0 0 ${r} 0Z`,hole}}
const ct=v=>Math.round(v*100)/100;
/* prijs per plank incl. btw: plank met gravure, plus olie als gekozen */
function price(d){return ct(SHAPES[d.shape].p+(d.olie?P.olie:0))}

/* totaal voor een aantal planken; bedragen in euro's met centen */
function totaal(d,aantal,levering='verzenden'){const stuk=price(d),bruto=ct(stuk*aantal),offerte=aantal>=OVERLEG_VANAF,
 korting=!offerte&&aantal>=KORTING_VANAF?ct(bruto*KORTING):0,verzend=levering==='afhalen'?0:P.verzend;
 return{stuk,aantal,bruto,korting,verzend,totaal:ct(bruto-korting+verzend),offerte}}
const euro=v=>(+v<0?'− ':'')+'€ '+Math.abs(+v).toFixed(2).replace('.',',');

/* winstberekening voor één bestelling (of een voorstelprijs per plank bij een offerte).
   Omzet is incl. btw; winst = omzet ex btw - kosten ex btw. Verzendkosten worden doorberekend. */
function winst(o,stukOverride){const d=o.design||{},n=o.aantal||1,olie=d.olie===true;
 const stuk=stukOverride!=null?stukOverride:(o.prijsStuk!=null?o.prijsStuk:price(d));
 const korting=stukOverride!=null?0:(o.korting||0),verzend=o.levering==='afhalen'?0:(o.verzendkosten!=null?o.verzendkosten:(o.levering?P.verzend:0));
 const planken=ct(stuk*n-korting),btw=ct(planken-planken/(1+BTW)),ex=ct(planken-btw);
 const verzonden=o.levering!=null?o.levering!=='afhalen':false;
 const vk=VOORRAAD_KOSTEN.aan,vi=INKOOP_VORM[vormVan(d.shape)];
 const lijst=vk?[{id:'inkoop',naam:'Inkoop plank',per:'plank',bedrag:vi!=null?vi:0,voorraad:true},...MATERIALEN.map(x=>({...x,voorraad:true})),...KOSTEN_LIJST.filter(k=>!UIT_VOORRAAD.includes(k.id))]:KOSTEN_LIJST;
 const regels=lijst.map(k=>{const bedrag=k.bedrag,m=k.per==='project'?0:k.per==='plank'?n:k.per==='olie'?(olie?n:0):k.per==='verzonden'?(verzonden?1:0):1;
  return{id:k.id,naam:k.naam,per:k.per,bedrag,m,totaal:ct(m*bedrag),voorraad:!!k.voorraad||k.id==='inkoop'}});
 const kosten=ct(regels.reduce((a,r)=>a+r.totaal,0)),inkoop=ct(regels.filter(r=>r.voorraad).reduce((a,r)=>a+r.totaal,0)),w=ct(ex-kosten);
 return{n,stuk,korting,planken,btw,ex,regels,inkoop,kosten,winst:w,perStuk:ct(w/n),marge:ex?Math.round(w/ex*100):0,verzend}}

/* controle van een ontwerp dat van buiten komt; geeft een foutmelding of null */
function validate(d,opt){const blobs=!!(opt&&opt.blobs),BLOB=/^\/_blob\/[0-9a-f]{8,64}$/;
 if(!d||typeof d!=='object')return'Ontwerp ontbreekt';
 if(!SHAPES[d.shape])return'Onbekende vorm';
 if(d.olie!=null&&typeof d.olie!=='boolean')return'Ongeldige afwerking';
 if(!Array.isArray(d.items)||d.items.length<1||d.items.length>40)return'Zet 1 tot 40 elementen op de plank';
 if(d.fonts!=null){if(!Array.isArray(d.fonts)||d.fonts.length>MAX_FONTS)return'Te veel eigen lettertypen';
  for(const f of d.fonts)if(!f||typeof f.id!=='string'||!/^f[a-z0-9]{4,12}$/.test(f.id)||typeof f.name!=='string'||f.name.length>60||!['ttf','otf','woff','woff2'].includes(f.ext)
   ||(blobs&&f.data==null?(typeof f.url!=='string'||!BLOB.test(f.url)):(typeof f.data!=='string'||!f.data.startsWith('data:application/octet-stream;base64,')||f.data.length>MAX_FONT_BYTES*1.4)))return'Ongeldig lettertype'}
 const fonts=FONTS.map(f=>f[0]).concat((d.fonts||[]).map(f=>'u:'+f.id));
 for(const it of d.items){
  if(!it||!['text','icon','image'].includes(it.type))return'Onbekend element';
  for(const k of['x','y','size'])if(typeof it[k]!=='number'||!isFinite(it[k])||Math.abs(it[k])>2000)return'Ongeldige positie of maat';
  if(it.rot!=null&&(typeof it.rot!=='number'||!isFinite(it.rot)))return'Ongeldige draaiing';
  if(it.type==='text'&&(typeof it.text!=='string'||it.text.length>60||!fonts.includes(it.font)))return'Ongeldige tekst';
  if(it.type==='icon'&&!ICON_NAMES.includes(it.icon))return'Onbekend icoon';
  if(it.type==='image'&&(typeof it.src!=='string'||!(it.src.startsWith('data:image/png;base64,')||(blobs&&BLOB.test(it.src)))||it.src.length>3e6||typeof it.ar!=='number'||!isFinite(it.ar)||it.ar<=0||it.ar>20))return'Ongeldige afbeelding'}
 return null}

/* bijdrage van een bestelling aan het terugverdienen van de voorraad: omzet ex btw min alle kosten behalve
   de inkoop (die is al betaald bij het inkopen van de voorraad) */
function bijdrage(o,stuk){const w=winst(o,stuk);return ct(w.ex-(w.kosten-w.inkoop))}

/* instellingen uit de werkplaats: verkoopprijzen, kostenposten en laser.
   schoon() controleert een opgegeven instelling en vult wat ontbreekt aan met de standaard;
   geeft {fout} of {config}. configure() past een instelling toe op deze module. */
const KLEUR=/^#[0-9a-f]{6}$/i,bedragOk=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const NIEUWE=Object.keys(SHAPES).filter(k=>!SHAPES[k].oud);
const STD_PRIJZEN={...Object.fromEntries(NIEUWE.map(k=>[k,SHAPES[k].p])),olie:P.olie,verzend:P.verzend};
function standaard(){return{prijzen:{...STD_PRIJZEN},kosten:STD_KOSTEN.map(k=>({...k})),laser:{...STD_LASER}}}
function schoon(c){const out=standaard();if(c==null)return{config:out};if(typeof c!=='object')return{fout:'Ongeldige instellingen'};
 if(c.prijzen!=null){if(typeof c.prijzen!=='object')return{fout:'Ongeldige prijzen'};
  for(const k of Object.keys(out.prijzen))if(c.prijzen[k]!=null){const v=c.prijzen[k];
   if(!bedragOk(v,k==='olie'||k==='verzend'?100:1000)||(NIEUWE.includes(k)&&v<0.5))return{fout:'Ongeldige prijs voor '+(SHAPES[k]?SHAPES[k].n:k)};out.prijzen[k]=ct(v)}}
 if(c.kosten!=null){if(!Array.isArray(c.kosten)||c.kosten.length>30)return{fout:'Maximaal 30 kostenposten'};const ids=new Set(),l=[];
  for(const k of c.kosten){if(!k||typeof k!=='object'||typeof k.id!=='string'||!/^[a-z0-9]{1,20}$/.test(k.id)||ids.has(k.id))return{fout:'Ongeldige kostenpost'};
   const naam=typeof k.naam==='string'?k.naam.trim().slice(0,40):'';if(!naam)return{fout:'Geef elke kostenpost een naam'};
   const max=k.per==='project'?100000:1000;if(!bedragOk(k.bedrag,max))return{fout:'Bedrag van "'+naam+'" moet tussen € 0 en € '+max+' liggen'};
   if(!PER[k.per])return{fout:'Ongeldige soort bij "'+naam+'"'};
   ids.add(k.id);l.push({id:k.id,naam,bedrag:ct(k.bedrag),per:k.id==='inkoop'?'plank':k.per})}
  if(!ids.has('inkoop'))l.unshift({...STD_KOSTEN[0]});out.kosten=l}
 if(c.laser!=null){const L=c.laser,o=out.laser;if(typeof L!=='object')return{fout:'Ongeldige laserinstellingen'};
  if(L.dpi!=null){if(!Number.isInteger(L.dpi)||L.dpi<50||L.dpi>600)return{fout:'Resolutie moet tussen 50 en 600 dpi liggen'};o.dpi=L.dpi}
  if(L.drempel!=null){if(!Number.isInteger(L.drempel)||L.drempel<1||L.drempel>254)return{fout:'Drempel moet tussen 1 en 254 liggen'};o.drempel=L.drempel}
  for(const k of['gravureKleur','snijKleur'])if(L[k]!=null){if(typeof L[k]!=='string'||!KLEUR.test(L[k]))return{fout:'Ongeldige kleur'};o[k]=L[k].toLowerCase()}
  if(L.snijDikte!=null){if(!bedragOk(L.snijDikte,5)||L.snijDikte<0.001)return{fout:'Lijndikte moet tussen 0,001 en 5 mm liggen'};o.snijDikte=Math.round(L.snijDikte*1000)/1000}
  for(const k of['snijlijn','gat','spiegelen'])if(L[k]!=null){if(typeof L[k]!=='boolean')return{fout:'Ongeldige laserinstelling'};o[k]=L[k]}}
 return{config:out}}
function configure(c){const r=schoon(c);if(r.fout)return r.fout;const{prijzen,kosten,laser}=r.config;
 for(const k of Object.keys(SHAPES)){const v=prijzen[SHAPES[k].oud||k];if(v!=null)SHAPES[k].p=v}
 P.olie=prijzen.olie;P.verzend=prijzen.verzend;
 KOSTEN_LIJST.splice(0,KOSTEN_LIJST.length,...kosten.map(k=>({...k})));Object.assign(LASER,laser);return null}
function huidig(){return{prijzen:{...Object.fromEntries(NIEUWE.map(k=>[k,SHAPES[k].p])),olie:P.olie,verzend:P.verzend},kosten:KOSTEN_LIJST.map(k=>({...k})),laser:{...LASER}}}
const GH={SHAPES,MARGE,WOODS,SCHOOL,KOSTEN_LIJST,PER,LASER,schoon,configure,huidig,standaard,KOSTEN,BTW,winst,bijdrage,VOORRAAD,projectKosten,INKOOP_VORM,MATERIALEN,VOORRAAD_KOSTEN,UIT_VOORRAAD,voorraadKosten,vormVan,MAX_AANTAL,KORTING_VANAF,KORTING,OVERLEG_VANAF,MAX_FONTS,MAX_FONT_BYTES,totaal,euro,FONTS,ICON_NAMES,geo,outline,price,validate};
Object.defineProperty(GH,'OLIE',{enumerable:true,get:()=>P.olie});Object.defineProperty(GH,'VERZEND',{enumerable:true,get:()=>P.verzend});
if(typeof module!=='undefined'&&module.exports)module.exports=GH;else root.GH=GH;
})(typeof globalThis!=='undefined'?globalThis:this);
