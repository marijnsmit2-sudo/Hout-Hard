/* Gedeeld door de webpagina en de server: vormen, houtsoorten, maten en prijs.
   De server rekent de prijs zelf opnieuw uit, zodat een klant die niet kan aanpassen. */
(function(root){
/* Alle planken zijn van Nederlands beukenhout en hebben een handvat.
   w = lengte van de plank zonder handvat, h = breedte, handle = lengte van het handvat (mm).
   p = verkoopprijs van de plank met gravure, incl. btw. */
const SHAPES={
 rond:{n:'Rond Ø 30 cm',kort:'Rond Ø 30',w:300,h:300,handle:100,round:true,p:23.95},
 r20:{n:'Rechthoek 30 × 20 cm',kort:'30 × 20',w:300,h:200,handle:100,p:19.95},
 r17:{n:'Rechthoek 39 × 17 cm',kort:'39 × 17',w:390,h:170,handle:100,p:19.95},
 /* oude maten: niet meer te kiezen, alleen nog nodig om eerdere bestellingen te tonen */
 r19:{n:'Rechthoek 19 × 30 cm (oud)',kort:'19 × 30',w:300,h:190,handle:100,p:19.95,oud:'r17'},
 r23:{n:'Rechthoek 23 × 30 cm (oud)',kort:'23 × 30',w:300,h:230,handle:100,p:19.95,oud:'r20'}};
/* veilige graveerzone: zoveel mm vanaf de buitenrand van de plank */
const MARGE=15;
const WOODS={beuken:{n:'Beuken',c:'#e6c59f',co:'#d39a63',e:'#4b2a14'}};
/* afwerking: extra in olie, meerprijs per plank incl. btw */
const OLIE=4;
/* levering: verzenden kost VERZEND per bestelling (incl. btw), afhalen op school is gratis */
const VERZEND=6.95;
const SCHOOL='ROC Twente';
/* kosten per plank, ex btw, voor de winstberekening in de werkplaats */
const KOSTEN={inkoop:5,graveren:5,olie:1.5};
const BTW=0.21;
/* voorraad: aantal ingekochte planken (alle vormen samen), elk KOSTEN.inkoop ex btw */
const VOORRAAD={ingekocht:45};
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
function price(d){return ct(SHAPES[d.shape].p+(d.olie?OLIE:0))}

/* totaal voor een aantal planken; bedragen in euro's met centen */
function totaal(d,aantal,levering='verzenden'){const stuk=price(d),bruto=ct(stuk*aantal),offerte=aantal>=OVERLEG_VANAF,
 korting=!offerte&&aantal>=KORTING_VANAF?ct(bruto*KORTING):0,verzend=levering==='afhalen'?0:VERZEND;
 return{stuk,aantal,bruto,korting,verzend,totaal:ct(bruto-korting+verzend),offerte}}
const euro=v=>(+v<0?'− ':'')+'€ '+Math.abs(+v).toFixed(2).replace('.',',');

/* winstberekening voor één bestelling (of een voorstelprijs per plank bij een offerte).
   Omzet is incl. btw; winst = omzet ex btw - kosten ex btw. Verzendkosten worden doorberekend. */
function winst(o,stukOverride){const d=o.design||{},n=o.aantal||1,olie=d.olie===true;
 const stuk=stukOverride!=null?stukOverride:(o.prijsStuk!=null?o.prijsStuk:price(d));
 const korting=stukOverride!=null?0:(o.korting||0),verzend=o.levering==='afhalen'?0:(o.verzendkosten!=null?o.verzendkosten:(o.levering?VERZEND:0));
 const planken=ct(stuk*n-korting),btw=ct(planken-planken/(1+BTW)),ex=ct(planken-btw);
 const k={inkoop:ct(n*KOSTEN.inkoop),graveren:ct(n*KOSTEN.graveren),olie:olie?ct(n*KOSTEN.olie):0};
 const kosten=ct(k.inkoop+k.graveren+k.olie),w=ct(ex-kosten);
 return{n,stuk,korting,planken,btw,ex,...k,kosten,winst:w,perStuk:ct(w/n),marge:ex?Math.round(w/ex*100):0,verzend}}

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

/* bijdrage van een bestelling aan het terugverdienen van de voorraad: omzet ex btw min graveren en olie
   (de inkoop is al betaald bij het inkopen van de voorraad) */
function bijdrage(o,stuk){const w=winst(o,stuk);return ct(w.ex-w.graveren-w.olie)}
const GH={SHAPES,MARGE,WOODS,OLIE,VERZEND,SCHOOL,KOSTEN,BTW,winst,bijdrage,VOORRAAD,MAX_AANTAL,KORTING_VANAF,KORTING,OVERLEG_VANAF,MAX_FONTS,MAX_FONT_BYTES,totaal,euro,FONTS,ICON_NAMES,geo,outline,price,validate};
if(typeof module!=='undefined'&&module.exports)module.exports=GH;else root.GH=GH;
})(typeof globalThis!=='undefined'?globalThis:this);
