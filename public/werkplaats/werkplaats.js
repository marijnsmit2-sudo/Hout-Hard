/* Werkplaats van Hout & Hart: bestellingen, winst, voorraad, administratie, documenten en e-mail.
   Losse pagina, onafhankelijk van de stijl van de winkel. Gebruikt shared.js (GH) en bord.js (HB) uit de winkelmap. */
{
const $=s=>document.querySelector(s);
const {SHAPES,geo}=window.GH;
const {esc,boardSVG,hydrate,regFonts,b64ToBuf,maakBestand}=window.HB;
const WW='gh-werkplaats';const authH=()=>{let w='';try{w=sessionStorage.getItem(WW)||''}catch(e){}return w?{Authorization:'Bearer '+w}:{}};
async function postJSON(url,body){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...authH()},body:JSON.stringify(body)});let j={};try{j=await r.json()}catch(e){}if(!r.ok)throw new Error(j.error||'Er ging iets mis ('+r.status+')');return j}
async function saveFile(name,data){const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
async function getFile(kind,d,ref){const f=await maakBestand(kind,d,ref);return saveFile(f.name,f.blob)}
function showMsg(t){const o=$('#orders');const m=document.createElement('p');m.className='msg';m.textContent=t;o.prepend(m);setTimeout(()=>m.remove(),6000)}
/* projecten: PROJ is het project dat je bekijkt; de winkel gebruikt het actieve project */
let PROJ='',PROJ_LIJST=[],PROJ_ACTIEF='',PROJ_EERSTE='',PROJ_CIJFERS={};
const PQ=()=>PROJ?'?project='+encodeURIComponent(PROJ):'';
/* werkplaats */
let orders=[],ALLE=[];const srvMode=true;
/* werkplaats op eigen hosting: wachtwoord vragen; het blijft bewaard tot het tabblad sluit */
const WWREDEN={'uit':'Je bent uitgelogd.','geen-wachtwoord':'De server heeft geen wachtwoord. Zet WERKPLAATS_WACHTWOORD bij Netlify (Environment variables, met scope Functions of All scopes) en start daarna een nieuwe deploy.','te-kort':'Het wachtwoord bij Netlify is korter dan 8 tekens. Maak het langer en start daarna een nieuwe deploy.'};
document.addEventListener('click',e=>{const a=e.target.closest('.kplink');if(!a)return;e.preventDefault();const d=$('#kpdet');d.open=true;d.scrollIntoView({behavior:'smooth',block:'start'})});
$('#wsuit').onclick=()=>{try{sessionStorage.removeItem(WW)}catch(e){}ALLE=[];orders=[];document.body.classList.add('locked');wwForm($('#login'),'uit')};
function wwForm(box,reden){let had='';try{had=sessionStorage.getItem(WW)||''}catch(e){}
 box.innerHTML=`<form class="vr" id="wwf"><label for="ww_in">Werkplaats-wachtwoord</label><input type="password" id="ww_in" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required><button class="btn sm go">Inloggen</button><span class="note" role="status">${esc(WWREDEN[reden]||(had?'Dit wachtwoord klopt niet. Let op hoofdletters en spaties.':'Alleen voor de werkplaats.'))}</span></form>`;
 $('#wwf').onsubmit=e=>{e.preventDefault();try{sessionStorage.setItem(WW,$('#ww_in').value)}catch(er){}start()};$('#ww_in').focus()}
const WIJZEN=['contant','pin','overboeking','betaalverzoek'];
const payOpts=o=>{const cur=o.status==='betaald'?(o.betaalwijze||'onbekend'):'',l=[['','Nog niet betaald'],...WIJZEN.map(w=>[w,'Betaald: '+w]),...(cur==='onbekend'?[['onbekend','Betaald (wijze onbekend)']]:[])];
 return l.map(([v,t])=>`<option value="${v}" ${v===cur?'selected':''}>${t}</option>`).join('')};
const PAYTAG={offerte:'Offerteaanvraag',betaald:'Betaald',onbetaald:'Nog niet betaald',open:'Wacht op betaling',mislukt:'Betaling mislukt',geannuleerd:'Geannuleerd',verlopen:'Verlopen'};
const isOff=o=>o.status==='offerte'||o.offerte===true;
function calcTable(o,stuk){const w=GH.winst(o,stuk),E=GH.euro,tr=(a,b,c='')=>`<tr class="${c}"><td>${a}</td><td>${b}</td></tr>`;
 return`<table class="calc">${tr(`${w.n} × ${E(w.stuk)}${w.korting?' min '+E(w.korting)+' staffelkorting':''}`,E(w.planken))}${tr('Btw 21%','− '+E(w.btw))}${tr('Omzet ex btw',E(w.ex))}
 ${w.regels.filter(r=>r.m&&r.bedrag).map(r=>tr(`${esc(r.naam)} (${r.m>1||r.per==='plank'||r.per==='olie'?r.m+' × ':''}${E(r.bedrag)})`,'− '+E(r.totaal))).join('')}
 ${tr(`Winst (${w.marge}% van de omzet ex btw, ${E(w.perStuk)} per plank)`,`<span class="${w.winst>=0?'pos':'neg'}">${E(w.winst)}</span>`,'w')}
 ${tr(w.verzend?'Verzendkosten, doorberekend aan de klant':'Afhalen op school, geen verzendkosten',w.verzend?E(w.verzend):'€ 0,00','n')}</table>`}
function drawKpi(){const E=GH.euro,paid=orders.filter(o=>!isOff(o)),offs=orders.filter(isOff);
 /* omzet en winst tellen alle bestellingen; betaald en open apart, op basis van het totaalbedrag (incl. verzendkosten) */
 const ontv=paid.filter(o=>o.status==='betaald').reduce((a,o)=>a+(+o.prijs||0),0),onb=paid.filter(o=>o.status!=='betaald'),open=onb.reduce((a,o)=>a+(+o.prijs||0),0);
 const sum=f=>paid.reduce((a,o)=>a+f(GH.winst(o)),0),n=paid.reduce((a,o)=>a+(o.aantal||1),0);
 drawStock(paid,offs);drawAdmin(paid);if(!$('#vrsec').hidden)document.querySelectorAll('#vr_box .vrx[data-v]').forEach(vulRij);
 $('#kosttxt').textContent=(GH.VOORRAAD_KOSTEN.aan?'de inkoop per soort plank en de materialen uit de voorraad (prijs × verbruik), plus ':'')+GH.KOSTEN_LIJST.filter(k=>!GH.VOORRAAD_KOSTEN.aan||!GH.UIT_VOORRAAD.includes(k.id)).map(k=>`${k.naam.toLowerCase()} ${E(k.bedrag)} ${GH.PER[k.per]}`).join(', ')+' (ex btw)';
 {const{V,invest,planken}=plankInvest();$('#vr_uitleg').textContent=VR?`Jullie hebben ${V} planken ingekocht voor ${E(planken)}, en materialen voor ${E(r2(invest-planken))} (ex btw). Elke verkochte plank brengt de omzet ex btw op, min de kosten die niet uit de voorraad komen (die is al betaald). Zodra dat samen meer is dan de inkoop van de voorraad, maken jullie winst.`:`Jullie hebben ${V} planken ingekocht voor ${E(GH.KOSTEN.inkoop)} per stuk ex btw. Vul de voorraad per soort in bij Voorraad beheren. Elke verkochte plank brengt de omzet ex btw op, min alle kosten behalve de inkoop (die is al betaald). Zodra dat samen meer is dan de inkoop van de hele voorraad, maken jullie winst.`}
 const KL=l=>l.map(([a,b,c=''])=>`<dt>${a}</dt><dd class="${c}">${b}</dd>`).join(''),w=sum(w=>w.winst);
 $('#kpiV').innerHTML=KL([['Bestellingen',paid.length],['Planken verkocht',n],['Omzet ex btw',E(sum(w=>w.ex))],['Kosten',E(sum(w=>w.kosten))],['Winst op verkochte planken',E(w),w<0?'neg':''],...(GH.projectKosten()?[['Vaste projectkosten','− '+E(GH.projectKosten())],['Winst na vaste kosten',E(r2(w-GH.projectKosten())),w-GH.projectKosten()<0?'neg':'']]:[]),['Offerteaanvragen',offs.length]]);
 const st=STOCK||{},vt=vrTotaal(VR||[]);
 $('#kpi').innerHTML=[['Resultaat tot nu toe',E(st.res||0),(st.res||0)>=0?'pos':'neg'],['Omzet incl. btw',`${E(sum(w=>w.planken))}`],['Nog te ontvangen',`${E(open)} <small>${onb.length} best.</small>`,open>0?'neg':''],['Voorraadwaarde',VR?`${E(vt.waarde)}${vt.onderweg?` <small>+ ${E(vt.onderweg)} onderweg</small>`:''}`:'<small style="margin:0">nog per soort invullen</small>']]
  .map(([a,b,c=''],i)=>`<div${i==0?' class="hl"':''}><span>${a}</span><b class="${i==0?'':c}">${b}</b></div>`).join('');
 drawDash(paid,offs,onb,ontv,open)}
/* dashboard: wat moet er gebeuren, hoe ver is de productie, wat staat er nog open en hoe staat de voorraad */
const WKLEUR={nieuw:'var(--d1)',productie:'var(--d2)',klaar:'var(--d3)',afgeleverd:'var(--d4)'};
function drawDash(paid,offs,onb,ontv,open){const E=GH.euro,todo=[],tel=w=>paid.filter(o=>werkVan(o)===w),pl=l=>l.reduce((a,o)=>a+(o.aantal||1),0);
 const nw=tel('nieuw'),pr=tel('productie'),kl=tel('klaar'),af=tel('afgeleverd'),dagen=o=>Math.max(0,Math.floor((Date.now()-new Date(String(o.at).replace(' ','T')))/864e5)||0);
 const item=(n,t,go,f,ernst='')=>todo.push(`<li class="${ernst}"><button type="button" class="linkbtn" data-go="${go}" data-f="${f||''}"><b>${n}</b> ${t}</button></li>`);
 if(nw.length)item(nw.length,`bestelling${nw.length>1?'en':''} nog niet gestart (${pl(nw)} planken)`,'#ws-best','todo');
 if(pr.length)item(pr.length,`in productie (${pl(pr)} planken)`,'#ws-best','todo');
 const kOp=kl.filter(o=>o.levering==='afhalen').length,kVz=kl.length-kOp;
 if(kVz)item(kVz,`klaar om te verzenden`,'#ws-best','klaar','let');if(kOp)item(kOp,`klaar om op te halen: klant al gemaild?`,'#ws-best','klaar');
 const laat=onb.filter(o=>dagen(o)>=7);if(laat.length)item(laat.length,`langer dan een week niet betaald (${E(laat.reduce((a,o)=>a+(+o.prijs||0),0))})`,'#ws-best','open','let');
 const zf=onb.filter(o=>!o.factuur);if(zf.length)item(zf.length,`niet betaald en nog geen factuur`,'#ws-adm','');
 if(offs.length)item(offs.length,`offerteaanvra${offs.length>1?'gen':'ag'} om te beantwoorden`,'#ws-best','off');
 for(const a of VR||[]){const s=stand(a),eh=a.soort==='plank'?'planken':a.eenheid;
  if(s.tekort)item(nl(-s.vrij),`${eh} ${a.naam} tekort${a.besteld?` (${nl(a.besteld)} onderweg)`:''}`,'#ws-voorraad','','let');
  else if(s.laag&&!a.besteld)item(a.naam,`bijna op: nog ${nl(s.vrij)} ${eh} vrij`,'#ws-voorraad','')}
 if(!VR)item('!','Voorraad nog per soort invullen','#ws-voorraad','');
 for(const a of VR||[])if(!(a.prijs>0)&&(a.soort==='plank'||a.verbruik!=='los'))item(a.naam,'heeft nog geen inkoopprijs: de winst rekent er nu niets voor','#ws-voorraad','let');
 $('#d_todo').innerHTML=todo.length?todo.join(''):'<li class="klaar">Niets te doen. Alles is bijgewerkt.</li>';
 // productie: planken per stap, één balk in volgorde van de stappen
 const st=[['nieuw','Nieuw',nw],['productie','In productie',pr],['klaar','Klaar',kl],['afgeleverd','Afgeleverd',af]].map(([k,t,l])=>[k,t,pl(l)]),tot=st.reduce((a,x)=>a+x[2],0);
 const nogMaken={};for(const o of [...nw,...pr]){const k=GH.vormVan((o.design||{}).shape);nogMaken[k]=(nogMaken[k]||0)+(o.aantal||1)}
 $('#d_prod').innerHTML=tot?`<div class="pbar" role="img" aria-label="${st.map(x=>x[1]+' '+x[2]).join(', ')} planken">${st.filter(x=>x[2]).map(([k,t,v])=>`<i style="flex:${v};background:${WKLEUR[k]}" title="${t}: ${v} planken"></i>`).join('')}</div>
  <ul class="plg">${st.map(([k,t,v])=>`<li><i style="background:${WKLEUR[k]}"></i>${t}<b>${v}</b></li>`).join('')}</ul>
  <p class="note" style="margin:10px 0 0">${Object.keys(nogMaken).length?'Nog te maken: '+Object.entries(nogMaken).map(([k,v])=>`${esc((SHAPES[k]||{}).kort||k)}: ${v}`).join(' · ')+'.':'Alles is gemaakt.'} ${tot?`<b>${Math.round((pl(kl)+pl(af))/tot*100)}%</b> klaar.`:''}</p>`:'<p class="note" style="margin:0">Nog geen bestellingen.</p>';
 // geld
 const oud=[...onb].sort((a,b)=>String(a.at).localeCompare(String(b.at))).slice(0,3);
 $('#d_geld').innerHTML=`<dl class="kl"><dt>Ontvangen</dt><dd>${E(ontv)}</dd><dt>Nog te ontvangen</dt><dd class="${open>0?'neg':''}">${E(open)}</dd><dt>Facturen verstuurd, niet betaald</dt><dd>${onb.filter(o=>o.factuur&&o.factuur.verzondenOp).length}</dd></dl>`+
  (oud.length?`<h4>Langst open</h4><ul class="dlist">${oud.map(o=>`<li><span>${esc(o.naam||o.ref)}<small>${dagen(o)} dag${dagen(o)==1?'':'en'} · ${esc(o.ref)}</small></span><b>${E(+o.prijs||0)}</b></li>`).join('')}</ul>`:'');
 // voorraad: per soort plank wat vrij is
 const vp=(VR||[]).filter(a=>a.soort==='plank'),vm=(VR||[]).filter(a=>a.soort!=='plank'&&(stand(a).tekort||stand(a).laag));
 $('#d_vr').innerHTML=!VR?'<p class="note" style="margin:0 0 6px">De voorraad is nog niet per soort ingevuld.</p><p style="margin:0"><button type="button" class="linkbtn" data-go="#ws-voorraad">Voorraad beheren →</button></p>':`<table class="dvr"><thead><tr><th>Plank</th><th class="r">Ingekocht</th><th class="r">Verkocht</th><th class="r">Vrij</th><th class="r">Onderweg</th></tr></thead><tbody>${vp.map(a=>{const s=stand(a);
   return`<tr><td>${esc((SHAPES[a.vorm]||{}).kort||a.naam)}</td><td class="r">${nl(a.ingekocht)}</td><td class="r">${nl(s.verkocht)}</td><td class="r"><b class="${s.tekort?'neg':s.laag?'laag':''}">${nl(s.vrij)}</b></td><td class="r">${a.besteld?nl(a.besteld):'—'}</td></tr>`}).join('')}</tbody></table>`+
  (vm.length?`<p class="note" style="margin:8px 0 0">Bijna op: ${vm.map(a=>esc(a.naam)).join(', ')}</p>`:'')+`<p style="margin:10px 0 0"><button type="button" class="linkbtn" data-go="#ws-voorraad">Voorraad beheren →</button></p>`}
$('#ws-dashkaart').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;if(b.dataset.go==='#ws-best'){ORD_F=b.dataset.f||'';ORD_Q='';ORD_ALL=false;const q=$('#ord_q');if(q)q.value='';drawOrders()}
 if(b.dataset.go==='#ws-voorraad'){toonVoorraad(true);return}$(b.dataset.go).scrollIntoView({behavior:'smooth'})});
/* ---------- voorraad per artikel ----------
   Planken per soort en materialen om te maken en te versturen. Op de server staat per artikel: ingekocht (alles wat binnen is),
   besteld (onderweg bij de leverancier) en de prijs per stuk ex btw. Gemaakt en gereserveerd volgen uit de bestellingen:
   klaar of afgeleverd = gemaakt (van de voorraad af), nieuw of in productie = gereserveerd voor een klant. */
let voorraad=GH.VOORRAAD.ingekocht,VR_OUD={ingekocht:0,inkoop:GH.KOSTEN.inkoop},VR=null,VR_EDIT=[],VR_DIRTY=false;
const VERBRUIK={plank:'per plank',olie:'per plank met olie',bestelling:'per bestelling',verzonden:'per verzonden bestelling',los:'niet automatisch'};
const r2=v=>Math.round(v*100)/100,nl=v=>String(r2(v)).replace('.',',');
function stdArtikelen(inkoop){return[...Object.entries(SHAPES).filter(([k,v])=>!v.oud).map(([k,v])=>({id:'plank-'+k,naam:v.n,soort:'plank',vorm:k,eenheid:'stuks',ingekocht:0,besteld:0,prijs:inkoop,min:5})),
 {id:'olie',naam:'Olie',soort:'materiaal',eenheid:'fles',verbruik:'olie',per:0.05,ingekocht:0,besteld:0,prijs:r2(((GH.KOSTEN_LIJST.find(k=>k.id==='olie')||{}).bedrag||0)/0.05),min:1},
 {id:'doos',naam:'Verzenddoos',soort:'materiaal',eenheid:'stuks',verbruik:'verzonden',per:1,ingekocht:0,besteld:0,prijs:0,min:5}]}
function gebruik(a){let gemaakt=0,gereserveerd=0;
 for(const o of orders){if(isOff(o))continue;const n=o.aantal||1,d=o.design||{};
  const q=a.soort==='plank'?(GH.vormVan(d.shape)===a.vorm?n:0):(({plank:n,olie:d.olie===true?n:0,bestelling:1,verzonden:o.levering==='afhalen'?0:1})[a.verbruik]||0)*(a.per||0);
  if(['klaar','afgeleverd'].includes(werkVan(o)))gemaakt+=q;else gereserveerd+=q}
 return{gemaakt:r2(gemaakt),gereserveerd:r2(gereserveerd)}}
/* ingekocht min alle bestellingen (gemaakt én nog te maken) = vrij; ingekocht min wat al gemaakt is = wat er nu nog ligt */
function stand(a){const g=gebruik(a),op=r2(a.ingekocht-g.gemaakt),verkocht=r2(g.gemaakt+g.gereserveerd),vrij=r2(a.ingekocht-verkocht);
 return{...g,op,verkocht,vrij,waarde:r2(Math.max(0,op)*(a.prijs||0)),onderweg:a.besteld||0,tekort:vrij<0,laag:vrij>=0&&vrij<=(a.min||0)}}
function vrTotaal(l){let waarde=0,onderweg=0;for(const a of l){const s=stand(a);waarde+=s.waarde;onderweg+=(a.besteld||0)*(a.prijs||0)}return{waarde:r2(waarde),onderweg:r2(onderweg)}}
/* investering in planken voor het terugverdienen: per soort als de voorraad per artikel is ingevuld, anders het oude totaal */
/* investering voor het terugverdienen: alles wat ingekocht is (planken en materialen) als de voorraad per artikel is ingevuld, anders het oude totaal */
function plankInvest(){if(!VR){const i=r2(voorraad*GH.KOSTEN.inkoop);return{V:voorraad,invest:i,planken:i}}const p=VR.filter(a=>a.soort==='plank'),som=l=>r2(l.reduce((s,a)=>s+a.ingekocht*(a.prijs||0),0));
 return{V:Math.round(p.reduce((s,a)=>s+a.ingekocht,0)),planken:som(p),invest:som(VR)}}
function zetVoorraad(lijst){VR=lijst;VR_EDIT=lijst?kopie(lijst):stdArtikelen(VR_OUD.inkoop);VR_DIRTY=false;
 GH.voorraadKosten(lijst||null);voorraad=plankInvest().V}
const VR_OPEN=new Set();
const invoer=(i,f,v,l,ex='')=>`<label class="vf"><span>${l}</span><input type="number" data-i="${i}" data-vf="${f}" min="0" step="${f==='prijs'?'0.01':'any'}" value="${v}" ${ex}></label>`;
const lees=(l,c)=>`<div class="vf"><span>${l}</span><b data-c="${c}"></b></div>`;
/* klein plaatje: de omtrek van de plank, of een doosje voor materialen */
function vrIcoon(a){if(a.soort!=='plank')return`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l9-4 9 4v9l-9 4-9-4z M3 8l9 4 9-4 M12 12v9" fill="none" stroke="var(--mut)" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
 const g=geo({shape:a.vorm}),o=GH.outline({shape:a.vorm});return`<svg viewBox="-4 -4 ${g.W+8} ${g.H+8}" aria-hidden="true"><path d="${o.d}" fill="var(--wal2)" stroke="var(--mut)" stroke-width="6"/></svg>`}
function vulRij(el){const a=VR_EDIT[+el.dataset.v],s=stand(a),E=GH.euro,eh=a.soort==='plank'?'':' '+a.eenheid,q=c=>el.querySelector(`[data-c="${c}"]`);
 q('nm').textContent=a.naam;
 const vk=a.soort==='plank'?'verkocht':'verbruikt';q('sub').textContent=`${nl(a.ingekocht)}${eh} ingekocht · ${nl(s.verkocht)} ${vk}${a.besteld?` · ${nl(a.besteld)} onderweg`:''}`;
 q('vrij').innerHTML=`<b class="${s.tekort?'neg':s.laag?'laag':''}">${nl(s.vrij)}</b> <small>vrij</small>`;
 q('tag').innerHTML=s.tekort?'<span class="tag neg">tekort</span>':s.laag?'<span class="tag laag">bijna op</span>':'';
 q('verk').textContent=nl(s.verkocht)+eh;q('res').textContent=nl(s.gereserveerd)+eh;q('op').textContent=nl(s.op)+eh;const kpk=q('kpk');if(kpk)kpk.textContent=a.verbruik==='los'?'niet automatisch':`${GH.euro(r2((a.prijs||0)*(a.per||0)))} ${VERBRUIK[a.verbruik]}`;q('vr').innerHTML=`<span class="${s.tekort?'neg':''}">${nl(s.vrij)+eh}</span>`;q('waarde').textContent=E(s.waarde);
 const bt=el.querySelector('[data-va=binnen]');if(bt)bt.hidden=!(a.besteld>0)}
function vrRegel(a,i){const s=stand(a),m=a.soort!=='plank';
 return`<details class="ordx vrx" data-v="${i}" ${VR_OPEN.has(a.id)?'open':''}><summary><span class="om">${vrIcoon(a)}</span><span class="ow"><b data-c="nm"></b><span class="note" data-c="sub"></span></span><span class="op"><span data-c="vrij"></span><span data-c="tag"></span></span></summary>
 <div class="vrbody">${m?`<label class="vf wide"><span>Naam</span><input data-i="${i}" data-vf="naam" value="${esc(a.naam)}" maxlength="40"></label><label class="vf"><span>Eenheid</span><input data-i="${i}" data-vf="eenheid" value="${esc(a.eenheid)}" maxlength="12"></label>
  <div class="vf wide"><span>Verbruik</span><div class="vb"><input type="number" data-i="${i}" data-vf="per" min="0" step="any" value="${a.per}" aria-label="Hoeveel ${esc(a.naam)}" ${a.verbruik==='los'?'disabled':''}><select data-i="${i}" data-vf="verbruik" aria-label="Verbruik ${esc(a.naam)}">${Object.entries(VERBRUIK).map(([k,t])=>`<option value="${k}" ${k===a.verbruik?'selected':''}>${t}</option>`).join('')}</select></div></div>`:''}
  ${invoer(i,'ingekocht',a.ingekocht,'Ingekocht (totaal)')}${invoer(i,'besteld',a.besteld,'Onderweg (besteld)')}${invoer(i,'prijs',a.prijs,'Inkoop per stuk (ex btw)')}${invoer(i,'min',a.min,'Waarschuw bij vrij')}
  ${lees(m?'Verbruikt (alle bestellingen)':'Verkocht (alle bestellingen)','verk')}${m?lees('Kosten per keer','kpk'):''}${lees('Waarvan nog te maken','res')}${lees('Ligt er nu','op')}${lees('Vrij om te verkopen','vr')}${lees('Waarde van wat er ligt','waarde')}
  <div class="acts"><button type="button" class="btn sm" data-va="binnen" data-i="${i}">Levering binnen</button>${m?`<button type="button" class="btn sm danger" data-va="del" data-i="${i}">Verwijderen</button>`:''}</div></div></details>`}
function drawVoorraad(){const pl=[],mt=[];VR_EDIT.forEach((a,i)=>(a.soort==='plank'?pl:mt).push(vrRegel(a,i)));
 $('#vr_pl').innerHTML=pl.join('');$('#vr_mat').innerHTML=mt.join('')||'<p class="note">Nog geen materialen.</p>';
 document.querySelectorAll('#vr_box .vrx[data-v]').forEach(vulRij);vrSom();
 const oud=$('#vr_oud');oud.hidden=!!VR;if(!VR)oud.innerHTML=`De voorraad stond nog als één totaal: <b>${VR_OUD.ingekocht} planken</b>. Vul per soort in hoeveel er is ingekocht en klik Opslaan. Tot dan rekent de winst met het oude totaal.`}
$('#vr_box').addEventListener('toggle',e=>{const d=e.target.closest&&e.target.closest('.vrx');if(!d)return;const a=VR_EDIT[+d.dataset.v];if(a)d.open?VR_OPEN.add(a.id):VR_OPEN.delete(a.id)},true);
function toonVoorraad(open){$('#vrsec').hidden=!open;if(open){drawVoorraad();$('#ws-voorraad').scrollIntoView({behavior:'smooth'})}}
$('#vr_dicht').onclick=()=>{toonVoorraad(false);$('#ws-dash').scrollIntoView({behavior:'smooth'})};
function vrSom(){const t=vrTotaal(VR_EDIT),E=GH.euro,pi=r2(VR_EDIT.reduce((s,a)=>s+a.ingekocht*(a.prijs||0),0));$('#vr_som').innerHTML=`Inkoop voorraad: <b>${E(pi)}</b> · waarde van wat er ligt: <b>${E(t.waarde)}</b>${t.onderweg?` · onderweg: <b>${E(t.onderweg)}</b>`:''} <span class="note">(inkoopprijs ex btw)</span>`;
 $('#vr_msg').innerHTML=VR_DIRTY?'<span class="dirty">Niet opgeslagen</span>':''}
$('#vr_box').addEventListener('input',e=>{const el=e.target.closest('[data-vf]');if(!el)return;const a=VR_EDIT[+el.dataset.i],f=el.dataset.vf;
 if(f==='naam'||f==='eenheid')a[f]=el.value;else if(f==='verbruik'){a.verbruik=el.value;el.parentNode.querySelector('[data-vf=per]').disabled=el.value==='los'}
 else{const v=Math.max(0,+String(el.value).replace(',','.')||0);a[f]=v}
 VR_DIRTY=true;const tr=el.closest('.vrx[data-v]');if(tr)vulRij(tr);vrSom()});
$('#vr_box').addEventListener('click',async e=>{const b=e.target.closest('[data-va]');if(!b)return;const i=+b.dataset.i,a=VR_EDIT[i];
 if(b.dataset.va==='binnen'){if(!confirm(`${nl(a.besteld)} ${a.soort==='plank'?'planken':esc(a.eenheid)} ${a.naam} binnengekomen? Dit gaat van onderweg naar de voorraad en wordt meteen opgeslagen.`))return;a.ingekocht=r2(a.ingekocht+a.besteld);a.besteld=0;VR_DIRTY=true;drawVoorraad();await saveVoorraad();return}
 if(b.dataset.va==='del'){if(!confirm(`${a.naam} uit de voorraadlijst halen?`))return;VR_EDIT.splice(i,1);VR_DIRTY=true;drawVoorraad()}});
$('#vr_add').onclick=()=>{let n=1;while(VR_EDIT.some(a=>a.id==='mat-'+n))n++;VR_OPEN.add('mat-'+n);VR_EDIT.push({id:'mat-'+n,naam:'Nieuw materiaal',soort:'materiaal',eenheid:'stuks',verbruik:'los',per:0,ingekocht:0,besteld:0,prijs:0,min:0});VR_DIRTY=true;drawVoorraad();
 const r=$('#vr_mat').querySelector('.vrx:last-child [data-vf=naam]');if(r){r.focus();r.select()}};
$('#vr_undo').onclick=()=>{zetVoorraad(VR);drawVoorraad()};
async function saveVoorraad(){const msg=$('#vr_msg'),bt=$('#vr_save');if(VR_EDIT.some(a=>!a.naam.trim())){msg.textContent='Elk materiaal heeft een naam nodig.';return}
 bt.disabled=true;msg.textContent='Opslaan…';
 try{const j=await postJSON('/api/admin/settings'+PQ(),{artikelen:VR_EDIT});zetVoorraad(j.artikelen);drawVoorraad();drawOpbouw();buildCfg();drawOrders();$('#vr_msg').textContent='Opgeslagen.'}
 catch(er){msg.textContent=er.message||'Opslaan lukte niet.'}bt.disabled=false}
$('#vr_save').onclick=saveVoorraad;
let beData=null,STOCK=null;
function drawStock(paid,offs){const E=GH.euro,{V,invest:inv}=plankInvest(),vast=GH.projectKosten(),invest=r2(inv+vast);
 const sorted=[...paid].sort((a,b)=>String(a.at).localeCompare(String(b.at)));
 let n=0,bij=0;const pts=[[0,-invest]];for(const o of sorted){n+=o.aantal||1;bij+=GH.bijdrage(o);pts.push([n,Math.round((bij-invest)*100)/100])}
 const res=Math.round((bij-invest)*100)/100,over=V-n,inOff=offs.reduce((a,o)=>a+(o.aantal||1),0);
 const per=n?bij/n:GH.bijdrage({design:{shape:'r20',items:[]},aantal:1});
 const nodig=res>=0?0:Math.ceil(-res/per);
 STOCK={res,over};$('#stock').innerHTML=[['Planken ingekocht',`${V} planken`],['Inkoop voorraad (planken en materialen)',E(inv)],...(vast?[['Vaste projectkosten',E(vast)]]:[]),['Opbrengst na overige kosten',E(bij)],['Resultaat',E(res),res<0?'neg':'pos'],['In offertes',`${inOff} planken`]]
  .map(([a,b,c=''])=>`<dt>${a}</dt><dd class="${c}">${b}</dd>`).join('');
 $('#bebar').style.width=(invest>0?Math.min(100,bij/invest*100):0).toFixed(1)+'%';
 $('#benote').textContent=!invest?'Nog geen ingekochte planken voor dit project. Vul de voorraad per soort in bij Voorraad.':res>=0?`${vast?'De inkoop en vaste kosten':'De inkoop'} van ${E(invest)} ${vast?'zijn':'is'} terugverdiend. Alles wat jullie nu nog verkopen is winst: ${E(res)} tot nu toe.`
  :`${Math.round(bij/invest*100)}% van de inkoop${vast?' en vaste kosten':''} is terugverdiend. Nog ongeveer ${nodig} plank${nodig>1?'en':''} verkopen${n?' (bij een gemiddelde opbrengst van '+E(per)+' per plank)':' (rechthoek, zonder olie)'} en jullie maken winst.`+
   
   (inOff>Math.max(over,0)?` De offertes (${inOff} planken) zijn meer dan de voorraad.`:'');
 beData={pts,invest,V,n};drawBE()}
function drawBE(){const sv=$('#be');if(!beData||!sv.clientWidth)return;const W=sv.clientWidth,H=sv.clientHeight,E=GH.euro,{pts,invest,V,n}=beData;
 const lines=[['Rechthoek',GH.bijdrage({design:{shape:'r20',items:[]},aantal:1}),'#2f7a4f'],['Rond',GH.bijdrage({design:{shape:'rond',items:[]},aantal:1}),'#d8a537']];
 const xmax=Math.max(V,n,10),ymax=Math.max(...lines.map(l=>xmax*l[1]-invest),...pts.map(p=>p[1]),50),ymin=-invest;
 const L=64,Rm=W<520?16:96,T=18,B=34,x=v=>L+v/xmax*(W-L-Rm),y=v=>T+(ymax-v)/(ymax-ymin)*(H-T-B);
 const xs=W<520?10:5,ystep=ymax-ymin>600?200:100;let g='';
 for(let v=Math.ceil(ymin/ystep)*ystep;v<=ymax;v+=ystep)g+=`<line x1="${L}" x2="${W-Rm}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${v<0?'−':''}€ ${Math.abs(v)}</text>`;
 for(let v=0;v<=xmax;v+=xs)g+=`<text x="${x(v)}" y="${H-12}" text-anchor="middle">${v}</text>`;
 g+=`<line x1="${L}" x2="${W-Rm}" y1="${y(0)}" y2="${y(0)}" stroke="var(--ink)" stroke-dasharray="5 4"/><text x="${L+6}" y="${y(0)-7}" class="k">Break-even</text>`;
 g+=`<line x1="${x(V)}" x2="${x(V)}" y1="${T}" y2="${H-B}" stroke="var(--mut)" stroke-dasharray="2 4"/><text x="${x(V)-6}" y="${H-B-8}" text-anchor="end">Voorraad: ${V}</text>`;
 for(const [nm,b,c] of lines){const be=invest/b;g+=`<line x1="${x(0)}" y1="${y(-invest)}" x2="${x(xmax)}" y2="${y(xmax*b-invest)}" stroke="${c}" stroke-width="2.5"/>`+
  `<circle cx="${x(be)}" cy="${y(0)}" r="4.5" fill="${c}"/>`+(W<520?'':`<text x="${x(xmax)+6}" y="${y(xmax*b-invest)+4}" fill="${c}" class="k" style="fill:${c}">${nm}</text>`)}
 g+=`<polyline points="${pts.map(p=>x(p[0])+','+y(p[1])).join(' ')}" fill="none" stroke="var(--red)" stroke-width="3.5" stroke-linejoin="round"/>`;
 const last=pts[pts.length-1];g+=`<circle cx="${x(last[0])}" cy="${y(last[1])}" r="6" fill="var(--red)"/><text x="${x(last[0])+10}" y="${y(last[1])-10}" class="k" style="fill:var(--red)">Nu: ${E(last[1])}</text>`;
 sv.innerHTML=g+`<text x="${L-8}" y="${H-12}" text-anchor="end">planken</text>`}
const beRO=new ResizeObserver(drawBE);beRO.observe($('#be'));
function drawOpbouw(){const E=GH.euro,rows=[];
 for(const [k,v] of Object.entries(SHAPES).filter(([k,v])=>!v.oud))for(const olie of [false,true]){const d={shape:k,olie,items:[]},a=GH.winst({design:d,aantal:1,levering:'afhalen'}),
  t=GH.totaal(d,GH.KORTING_VANAF),b=GH.winst({design:d,aantal:GH.KORTING_VANAF,prijsStuk:t.stuk,korting:t.korting,levering:'afhalen'});
  rows.push(`<tr><td>${v.n}${olie?', extra in olie':''}</td><td>${E(a.stuk)}</td><td>${E(a.ex)}</td><td>${E(a.kosten)}</td><td class="${a.winst>=0?'pos':'neg'}">${E(a.winst)}</td><td>${a.marge}%</td><td class="${b.perStuk>=0?'pos':'neg'}">${E(b.perStuk)}</td></tr>`)}
 $('#opbouw').innerHTML=`<tr><th>Plank</th><th>Verkoop incl. btw</th><th>Ex btw</th><th>Kosten</th><th>Winst</th><th>Marge</th><th>Winst bij 10% korting</th></tr>`+rows.join('')}
drawOpbouw();
/* werkplaats: kosten, verkoopprijzen en laser instellen. cfgSaved = wat op de server staat,
   cfgEdit = waar je mee speelt; elke wijziging rekent meteen door in winst, voorraad en bestellingen */
let cfgSaved=GH.huidig(),cfgEdit=GH.huidig(),cfgStd=GH.standaard();
const kopie=c=>JSON.parse(JSON.stringify(c)),gelijk=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const SHOP=Object.entries(SHAPES).filter(([k,v])=>!v.oud);
const advies=(kost,m)=>{const v=kost/(1-m/100)*(1+GH.BTW);return Math.max(0.95,Math.ceil(v+0.05)-0.05)};
function applyCfg(c){const f=GH.configure(c);if(f)return f;
 drawOpbouw();drawOrders();return null}
function buildCfg(){const c=cfgEdit,kv=$('#kostVr');kv.hidden=!GH.VOORRAAD_KOSTEN.aan;
 kv.innerHTML='De inkoop van planken en materialen (zoals olie en dozen) komt uit <button type="button" class="linkbtn" id="naarVr">Voorraad beheren</button>: inkoopprijs per soort plank, en per materiaal prijs × verbruik. Hier staan alleen kosten die niet op voorraad liggen, zoals graveren.';
 $('#kostTab').innerHTML=`<tr><th>Kostenpost</th><th class="r">Bedrag</th><th>Soort</th><th></th></tr>`+c.kosten.map((k,i)=>GH.VOORRAAD_KOSTEN.aan&&GH.UIT_VOORRAAD.includes(k.id)?'':`<tr data-i="${i}">
  <td><input data-f="naam" value="${esc(k.naam)}" maxlength="40" aria-label="Naam kostenpost"></td>
  <td class="r"><input type="number" data-f="bedrag" min="0" max="${k.per==='project'?100000:1000}" step="0.01" value="${k.bedrag}" aria-label="Bedrag ${esc(k.naam)}">${k.id==='inkoop'?'<div class="note" style="margin:2px 0 0;font-size:12px">tot de voorraad per soort is ingevuld</div>':''}</td>
  <td><select data-f="per" aria-label="Soort ${esc(k.naam)}" ${k.id==='inkoop'?'disabled':''}>${Object.entries(GH.PER).map(([v,t])=>`<option value="${v}" ${v===k.per?'selected':''}>${t}</option>`).join('')}</select></td>
  <td>${k.id==='inkoop'?'':`<button type="button" class="x" data-del="${i}" title="Verwijder ${esc(k.naam)}" aria-label="Verwijder ${esc(k.naam)}">×</button>`}</td></tr>`).join('');
 const rij=(id,naam,extra='')=>`<tr data-p="${id}"><td>${naam}</td><td class="r"><input type="number" data-p="${id}" min="0" max="1000" step="0.05" value="${c.prijzen[id]}" aria-label="Prijs ${naam}"></td>${extra}</tr>`;
 $('#prijsTab').innerHTML=`<tr><th>Plank</th><th class="r">Jouw prijs</th><th class="r">Kostprijs</th><th class="r">Advies</th><th class="r">Winst</th><th class="r">Marge</th></tr>`+
  SHOP.map(([k,v])=>rij(k,v.n,`<td class="r" data-c="kost"></td><td class="r" data-c="adv"></td><td class="r" data-c="w"></td><td class="r" data-c="m"></td>`)).join('')+
  rij('olie','Meerprijs olie',`<td class="r" data-c="kost"></td><td class="r" data-c="adv"></td><td class="r" data-c="w"></td><td class="r" data-c="m"></td>`)+
  rij('verzend','Verzendkosten per bestelling',`<td class="r" data-c="kost"></td><td colspan="3" class="note">doorberekend aan de klant</td>`);
 calcCfg()}
function calcCfg(){const E=GH.euro,m=Math.min(90,Math.max(0,+$('#doel').value||0));
 for(const tr of document.querySelectorAll('#prijsTab tr[data-p]')){const id=tr.dataset.p,q=s=>tr.querySelector(`[data-c="${s}"]`);
  if(id==='verzend'){const d={design:{shape:'r20',items:[]},aantal:1},k=r2(GH.winst({...d,levering:'verzenden'}).kosten-GH.winst({...d,levering:'afhalen'}).kosten);q('kost').textContent=k?E(k):'—';continue}
  let kost,w,ex;
  if(id==='olie'){const a=GH.winst({design:{shape:'r20',olie:true,items:[]},aantal:1,levering:'afhalen'}),b=GH.winst({design:{shape:'r20',olie:false,items:[]},aantal:1,levering:'afhalen'});
   kost=a.kosten-b.kosten;ex=a.ex-b.ex;w=a.winst-b.winst}
  else{const a=GH.winst({design:{shape:id,items:[]},aantal:1,levering:'afhalen'});kost=a.kosten;ex=a.ex;w=a.winst}
  const adv=advies(kost,m);q('kost').textContent=E(kost);
  /* alleen vervangen als het verandert, anders verdwijnt de knop onder de muis tijdens een klik */
  const h=(el,v)=>{if(el.innerHTML!==v)el.innerHTML=v};
  h(q('adv'),`${E(adv)}${Math.abs(adv-cfgEdit.prijzen[id])>0.001?`<button type="button" class="use" data-use="${id}" data-v="${adv}">Gebruik</button>`:''}`);
  h(q('w'),`<span class="${w>=0?'pos':'neg'}">${E(w)}</span>`);q('m').textContent=ex>0?Math.round(w/ex*100)+'%':'—'}
 const r=GH.winst({design:{shape:'r20',items:[]},aantal:1,levering:'afhalen'});
 $('#kostSom').textContent=`Kostprijs van één rechthoekige plank zonder olie, afgehaald: ${E(r.kosten)} ex btw. Kosten per bestelling tellen hierin één keer mee.`+(GH.projectKosten()?` Kosten per project (${E(GH.projectKosten())}) tellen niet per plank: die gaan één keer van het resultaat af.`:'')+(GH.VOORRAAD_KOSTEN.aan?` Daarvan uit de voorraad: ${E(r.inkoop)} (inkoop plank en materialen).`:'');
 $('#cfgMsg').innerHTML=gelijk(cfgEdit.kosten,cfgSaved.kosten)?'':'<span class="dirty">Niet opgeslagen</span>: je ziet nu de nieuwe berekening.';
 $('#prijsMsg').innerHTML=gelijk(cfgEdit.prijzen,cfgSaved.prijzen)?'':'<span class="dirty">Niet opgeslagen</span>: je ziet nu de nieuwe berekening, de winkel nog de oude prijzen.'}
function leesCfg(){const c=cfgEdit;
 document.querySelectorAll('#kostTab tr[data-i]').forEach(tr=>{const k=c.kosten[+tr.dataset.i],f=n=>tr.querySelector(`[data-f="${n}"]`);
  k.naam=f('naam').value;k.bedrag=Math.round((+f('bedrag').value||0)*100)/100;k.per=f('per').value});
 document.querySelectorAll('#prijsTab input[data-p]').forEach(i=>{c.prijzen[i.dataset.p]=Math.round((+i.value||0)*100)/100})}
function cfgChanged(){leesCfg();const f=applyCfg(cfgEdit);if(f){$('#cfgMsg').innerHTML=`<span class="dirty">${esc(f)}</span>`;return}calcCfg()}
$('#kostTab').addEventListener('input',cfgChanged);$('#kostTab').addEventListener('change',e=>{if(e.target.tagName==='SELECT')cfgChanged()});
$('#prijsTab').addEventListener('input',cfgChanged);$('#doel').addEventListener('input',calcCfg);
$('#kostTab').addEventListener('click',e=>{const b=e.target.closest('[data-del]');if(!b)return;leesCfg();cfgEdit.kosten.splice(+b.dataset.del,1);buildCfg();cfgChanged()});
$('#prijsTab').addEventListener('click',e=>{const b=e.target.closest('[data-use]');if(!b)return;const i=$(`#prijsTab input[data-p="${b.dataset.use}"]`);i.value=(+b.dataset.v).toFixed(2);cfgChanged()});
$('#kostAdd').onclick=()=>{leesCfg();if(cfgEdit.kosten.length>=30)return;cfgEdit.kosten.push({id:'k'+Math.random().toString(36).slice(2,9),naam:'Nieuwe kostenpost',bedrag:0,per:'plank'});
 buildCfg();cfgChanged();const l=[...document.querySelectorAll('#kostTab input[data-f="naam"]')].pop();l.focus();l.select()};
$('#cfgUndo').onclick=()=>{leesCfg();cfgEdit.kosten=kopie(cfgSaved.kosten);applyCfg(cfgEdit);buildCfg()};
$('#cfgStd').onclick=()=>{leesCfg();cfgEdit.kosten=kopie(cfgStd.kosten);const ik=cfgSaved.kosten.find(k=>k.id==='inkoop'),nk=cfgEdit.kosten.find(k=>k.id==='inkoop');if(ik&&nk)nk.bedrag=ik.bedrag;applyCfg(cfgEdit);buildCfg()};
async function saveCfg(c,msg,btn){if(!srvMode){msg.textContent='Opslaan kan alleen op de website zelf. Hier geldt het tot je de pagina sluit.';return false}
 btn.disabled=true;msg.textContent='Opslaan…';
 try{const r=await fetch('/api/admin/config'+PQ(),{method:'POST',headers:{'Content-Type':'application/json',...authH()},body:JSON.stringify(c)}),j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error||'Opslaan lukte niet.');cfgSaved=j.config;btn.disabled=false;return true}
 catch(e){msg.textContent=e.message||'Opslaan lukte niet.';btn.disabled=false;return false}}
/* overheadkosten en verkoopprijzen worden apart opgeslagen: elk deel neemt het andere deel over zoals het op de server staat */
async function bewaarDeel(deel,msg,btn,klaar){leesCfg();const f=GH.schoon(cfgEdit).fout;if(f){msg.textContent=f;return}const ander=deel==='kosten'?'prijzen':'kosten',houd=kopie(cfgEdit[ander]);
 if(await saveCfg({...cfgSaved,[deel]:cfgEdit[deel]},msg,btn)){cfgEdit={...kopie(cfgSaved),laser:cfgEdit.laser,[ander]:houd};applyCfg(cfgEdit);buildCfg();msg.textContent=klaar}}
$('#cfgSave').onclick=()=>bewaarDeel('kosten',$('#cfgMsg'),$('#cfgSave'),'Opgeslagen.');
$('#prijsSave').onclick=()=>bewaarDeel('prijzen',$('#prijsMsg'),$('#prijsSave'),'Opgeslagen. De winkel gebruikt nu deze prijzen.');
$('#prijsUndo').onclick=()=>{leesCfg();cfgEdit.prijzen=kopie(cfgSaved.prijzen);applyCfg(cfgEdit);buildCfg()};
document.addEventListener('click',e=>{if(e.target.closest('[data-open-vr]'))toonVoorraad(true)});
/* laser */
const LZ={dpi:'#lz_dpi',drempel:'#lz_dr',gravureKleur:'#lz_gk',snijlijn:'#lz_sl',gat:'#lz_gat',snijKleur:'#lz_sk',snijDikte:'#lz_sd',spiegelen:'#lz_sp'};
function fillLaser(L){for(const[k,s]of Object.entries(LZ)){const el=$(s);if(el.type==='checkbox')el.checked=L[k];else el.value=L[k]}lzInfo()}
function readLaser(){const L={};for(const[k,s]of Object.entries(LZ)){const el=$(s);L[k]=el.type==='checkbox'?el.checked:el.type==='number'||el.type==='range'?+el.value:el.value}
 L.dpi=Math.round(L.dpi);L.drempel=Math.round(L.drempel);return L}
function lzInfo(){const dpi=+$('#lz_dpi').value||0,big=SHOP.map(([k])=>geo({shape:k})).sort((a,b)=>b.W*b.H-a.W*a.H)[0],w=Math.round(big.W*dpi/25.4),h=Math.round(big.H*dpi/25.4);
 $('#lz_drv').textContent=$('#lz_dr').value;$('#lz_px').textContent=dpi?`grootste plank: ${w} × ${h} px${w*h>16.7e6?' (te groot voor iPhone/iPad, gebruik een computer)':''}`:''}
$('#laserf').addEventListener('input',()=>{lzInfo();$('#lz_msg').innerHTML='<span class="dirty">Niet opgeslagen</span>'});
$('#lz_std').onclick=()=>{fillLaser(cfgStd.laser);$('#lz_msg').innerHTML='<span class="dirty">Niet opgeslagen</span>: standaardwaarden ingevuld.'};
$('#laserf').addEventListener('submit',async e=>{e.preventDefault();const L=readLaser(),c={...cfgSaved,laser:L},f=GH.schoon(c).fout,msg=$('#lz_msg');if(f){msg.textContent=f;return}
 const ok=await saveCfg(c,msg,$('#lz_save'));Object.assign(GH.LASER,ok?cfgSaved.laser:L);cfgEdit.laser=kopie(GH.LASER);drawOrders();if(ok)msg.textContent='Opgeslagen. Nieuwe downloads gebruiken deze instellingen.'});
async function loadCfg(){try{const r=await fetch('/api/admin/config'+PQ(),{cache:'no-store',headers:authH()});if(!r.ok)return;const j=await r.json();
 if(j.standaard){cfgStd=j.standaard;delete j.standaard}cfgSaved=j;cfgEdit=kopie(j);applyCfg(cfgEdit);buildCfg();fillLaser(GH.LASER)}catch(e){}}
buildCfg();fillLaser(GH.LASER);
/* administratie: per bestelling factuur en betaling, met totalen en export */
const dkort=a=>{const d=new Date(a);return isNaN(d)?'':d.toLocaleDateString('nl-NL',{day:'numeric',month:'short',timeZone:'Europe/Amsterdam'})};
function admRows(paid){return paid.map(o=>({o,datum:String(o.at||'').slice(0,10),ref:o.ref,klant:o.naam||'',bedrag:+o.prijs||0,
 factuur:o.factuur?o.factuur.nummer:'',fverz:o.factuur&&o.factuur.verzondenOp?o.factuur.verzondenOp:'',betaald:o.status==='betaald',wijze:o.status==='betaald'?(o.betaalwijze||'onbekend'):'',betaaldOp:o.betaaldOp||''}))}
function drawAdmin(paid){if(!$('#adm'))return;const E=GH.euro,r=admRows(paid),som=f=>r.filter(f).reduce((a,x)=>a+x.bedrag,0);
 $('#adm_kpi').innerHTML=[['Totaal besteld',E(som(()=>true))],['Betaald contant',E(som(x=>x.wijze==='contant'))],['Betaald pin of bank',E(som(x=>x.betaald&&x.wijze!=='contant'))],['Nog te ontvangen',E(som(x=>!x.betaald)),som(x=>!x.betaald)?'neg':''],
  ['Facturen gemaakt',`${r.filter(x=>x.factuur).length} van ${r.length}`],['Facturen niet verzonden',r.filter(x=>x.factuur&&!x.fverz).length]]
  .map(([a,b,c=''])=>`<div><span>${a}</span><b class="${c}">${b}</b></div>`).join('');
 $('#adm').innerHTML=`<tr><th>Datum</th><th>Bestelling</th><th>Klant</th><th>Bedrag</th><th>Factuur</th><th>Factuur verzonden</th><th>Betaald</th></tr>`+(r.length?r.slice(0,ADM_ALL?r.length:MAXR).map(x=>`<tr><td><span class="lang">${esc(x.datum)}</span><span class="kort">${esc(dkort(x.o.at))}</span></td><td>${esc(x.ref)}</td><td>${esc(x.klant)}</td><td>${E(x.bedrag)}</td>
  <td class="${x.factuur?'':'mut'}">${x.factuur?esc(x.factuur):'nog niet'}</td><td class="${x.fverz?'ok':x.factuur?'open':'mut'}">${x.fverz?esc(dkort(x.fverz)):x.factuur?'nee':'—'}</td>
  <td class="${x.betaald?'ok':'open'}">${x.betaald?esc(x.wijze)+(x.betaaldOp?`<span class="lang">, ${esc(dkort(x.betaaldOp))}</span>`:''):'open'}</td></tr>`).join(''):'<tr><td colspan="7" class="mut" style="text-align:left">Nog geen bestellingen.</td></tr>');$('#adm_meer').innerHTML=meer('adm',r.length,ADM_ALL,'regels')}
$('#adm_csv').onclick=()=>{const r=admRows(orders.filter(o=>!isOff(o))),q=v=>{v=String(v??'');return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v},nl=v=>v.toFixed(2).replace('.',',');
 const rows=[['Datum','Bestelnummer','Klant','E-mail','Aantal','Bedrag incl. btw','Btw 21%','Bedrag ex btw','Factuurnummer','Factuur verzonden','Betaald','Betaalwijze','Betaald op','Status'],
  ...r.map(x=>{const ex=Math.round(x.bedrag/(1+GH.BTW)*100)/100;return[x.datum,x.ref,x.klant,x.o.mail,x.o.aantal||1,nl(x.bedrag),nl(x.bedrag-ex),nl(ex),x.factuur,x.fverz.slice(0,10),x.betaald?'ja':'nee',x.wijze,x.betaaldOp.slice(0,10),werkNaam(werkVan(x.o),x.o)]})];
 saveFile('administratie-hout-en-hart.csv',new Blob(['\ufeff'+rows.map(l=>l.map(q).join(';')).join('\r\n')],{type:'text/csv'}))};
/* factuur bekijken, maken en mailen */
const fdlg=$('#fdlg');let fOrder=null,fUrl=null;
async function openFactuur(o){fOrder=o;$('#f_msg').hidden=true;$('#f_t').textContent=o.factuur?'Factuur '+o.factuur.nummer:'Factuur maken';
 $('#f_info').textContent=`${o.naam} · bestelling ${o.ref} · ${GH.euro(+o.prijs||0)}`+(o.factuur?(o.factuur.verzondenOp?` · verzonden op ${dkort(o.factuur.verzondenOp)}`:' · nog niet verzonden'):'');
 $('#f_dl').hidden=!o.factuur;$('#f_go').textContent=o.factuur?'Factuur mailen':'Factuur maken';
 const body=$('#f_body');if(fUrl){URL.revokeObjectURL(fUrl);fUrl=null}
 if(!o.factuur){body.innerHTML='<p class="note" style="margin:0">Deze bestelling krijgt dan het volgende factuurnummer. Daarna kun je de factuur bekijken, downloaden en mailen. Controleer eerst of de factuurgegevens onder Administratie kloppen.</p>'}
 else{body.innerHTML='<p class="note">Factuur laden…</p>';try{const r=await fetch('/api/admin/orders/'+encodeURIComponent(o.ref)+'/factuur.pdf',{headers:authH(),cache:'no-store'});if(!r.ok)throw 0;fUrl=URL.createObjectURL(await r.blob());body.innerHTML=`<iframe src="${fUrl}" title="Factuur ${esc(o.factuur.nummer)}"></iframe>`}catch(e){body.innerHTML='<p class="msg">De factuur laden lukte niet.</p>'}}
 if(!fdlg.open)fdlg.showModal()}
$('#f_close').onclick=()=>fdlg.close();
$('#f_dl').onclick=async()=>{const o=fOrder;if(!fUrl)return;const b=await (await fetch(fUrl)).blob();saveFile(`Factuur-${o.factuur.nummer}-${o.ref}.pdf`,b)};
$('#f_go').onclick=async()=>{const o=fOrder,m=$('#f_msg');
 if(o.factuur){fdlg.close();openMail(o);$('#m_sj').value='factuur';$('#m_sj').onchange();return}
 $('#f_go').disabled=true;try{const j=await postJSON('/api/admin/orders/'+encodeURIComponent(o.ref)+'/factuur',{});o.factuur=j.factuur;drawOrders();await openFactuur(o)}catch(e){m.hidden=false;m.textContent=e.message}$('#f_go').disabled=false};
/* factuurgegevens */
const BD={naam:'#bd_naam',regel:'#bd_regel',adres:'#bd_adres',postcodePlaats:'#bd_pc',mail:'#bd_mail',telefoon:'#bd_tel',kvk:'#bd_kvk',btw:'#bd_btw',iban:'#bd_iban',tnv:'#bd_tnv',termijn:'#bd_term'};
async function loadBedrijf(){try{const r=await fetch('/api/admin/bedrijf',{headers:authH(),cache:'no-store'});if(!r.ok)return;const j=await r.json();for(const[k,s]of Object.entries(BD))$(s).value=j[k]??'';
 if(!j.adres)$('#bdet').open=true}catch(e){}}
$('#bedrf').addEventListener('submit',async e=>{e.preventDefault();const b={};for(const[k,s]of Object.entries(BD))b[k]=k==='termijn'?+$(s).value:$(s).value;const m=$('#bd_msg');
 try{await postJSON('/api/admin/bedrijf',b);m.textContent='Opgeslagen. Nieuwe en bestaande facturen gebruiken deze gegevens.'}catch(er){m.textContent=er.message}});
/* documenten: uploaden in stukken van 3 MB, lijst met mappen, downloaden, bekijken en verwijderen */
let docs=[],docMappen=[],docEigen=[],docFilter='',docWeerg='lijst';try{docWeerg=localStorage.getItem('hh-docweergave')||'lijst'}catch(e){}
function vulMapSel(){const sel=$('#doc_map'),v=sel.value;sel.innerHTML=docMappen.map(m=>`<option>${esc(m)}</option>`).join('');if(docMappen.includes(v))sel.value=v}
const DEEL=3e6,mb=n=>n<1e6?Math.max(1,Math.round(n/1e3))+' kB':(n/1e6).toFixed(n<1e7?1:0).replace('.',',')+' MB';
const ext=n=>(String(n).match(/\.([a-z0-9]{1,5})$/i)||[])[1]||'bestand';
async function loadDocs(){try{const r=await fetch('/api/admin/docs',{headers:authH(),cache:'no-store'});if(!r.ok)throw 0;const j=await r.json();docs=j.docs;docMappen=j.mappen;docEigen=j.eigen||[];vulMapSel();drawDocs()}catch(e){$('#docs').innerHTML='<p class="msg">Documenten laden lukte niet.</p>'}}
function drawDocs(){const telt=m=>docs.filter(d=>d.map===m).length,box=$('#docs'),pad=$('#doc_filter');
 if(docFilter&&!docMappen.includes(docFilter))docFilter='';
 if(!docFilter){pad.innerHTML=`<span class="note" style="margin:0">${docs.length} bestand${docs.length==1?'':'en'} in ${docMappen.filter(telt).length} map${docMappen.filter(telt).length==1?'':'pen'}</span>`;
  box.className='mappen';box.innerHTML=docMappen.map(m=>{const n=telt(m),f=docs.find(d=>d.map===m&&d.duim);
   return`<button type="button" class="map${n?'':' leeg'}" data-f="${esc(m)}"><span class="mi">${f?`<img src="${f.duim}" alt="">`:''}</span><b>${esc(m)}</b><span class="note">${n?n+' bestand'+(n==1?'':'en'):'leeg'}</span></button>`}).join('')+`<button type="button" class="map nieuw" id="doc_nieuw"><span class="mi"><span>+</span></span><b>Nieuwe map</b><span class="note">zelf een map maken</span></button>`;return}
 const l=docs.filter(d=>d.map===docFilter);
 pad.innerHTML=`<button type="button" class="btn sm" data-f="">← Alle mappen</button><b class="dpt">${esc(docFilter)}</b><span class="note" style="margin:0">${l.length} bestand${l.length==1?'':'en'}</span><span class="weerg" role="group" aria-label="Weergave"><button type="button" data-w="lijst" aria-pressed="${docWeerg!=='blok'}">Lijst</button><button type="button" data-w="blok" aria-pressed="${docWeerg==='blok'}">Blokken</button></span>${docEigen.includes(docFilter)?`<span style="display:flex;gap:6px"><button type="button" class="btn sm" id="doc_mren">Naam wijzigen</button>${l.length?'':'<button type="button" class="btn sm del" id="doc_mdel">Map verwijderen</button>'}</span>`:''}`;
 box.className='docs '+(docWeerg==='blok'?'blok':'lijst');box.innerHTML=l.length?l.map(d=>`<div class="dcard"><div class="th">${d.duim?`<img src="${d.duim}" alt="">`:`<b>${esc(ext(d.naam).toUpperCase())}</b>`}</div><div class="in2">
  <div class="nm">${esc(d.naam)}</div><div class="mt">${esc(mb(d.grootte))} · ${esc(dkort(d.at))}</div>
  <select data-dmap="${d.id}" aria-label="Map van ${esc(d.naam)}">${docMappen.map(m=>`<option ${m===d.map?'selected':''}>${esc(m)}</option>`).join('')}</select>
  <div class="acts"><button class="btn sm" data-d="${d.id}" data-a="dl">Download</button>${/^(image\/|application\/pdf)/.test(d.type)?`<button class="btn sm" data-d="${d.id}" data-a="open">Bekijken</button>`:''}<button class="btn sm" data-d="${d.id}" data-a="ren">Naam</button><button class="btn sm del" data-d="${d.id}" data-a="del">Verwijderen</button></div></div></div>`).join(''):'<p class="msg">Deze map is nog leeg. Voeg hierboven bestanden toe; ze komen dan in deze map.</p>'}
async function duimVan(f){if(!/^image\/(png|jpeg|webp|gif)/.test(f.type)||f.size>25e6)return'';try{const b=await createImageBitmap(f),k=Math.min(1,320/Math.max(b.width,b.height)),c=document.createElement('canvas');
 c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);const u=c.toDataURL('image/jpeg',.7);return u.length<60000?u:''}catch(e){return''}}
async function uploadDocs(files){const msg=$('#doc_msg'),map=$('#doc_map').value;
 for(const f of files){if(f.size>100e6){msg.textContent=`${f.name} is groter dan 100 MB en is overgeslagen.`;continue}if(!f.size)continue;
  const id='d'+Array.from(crypto.getRandomValues(new Uint8Array(14)),b=>'abcdefghijklmnopqrstuvwxyz0123456789'[b%36]).join(''),n=Math.ceil(f.size/DEEL);
  try{for(let i=0;i<n;i++){msg.textContent=`${f.name}: uploaden ${Math.round(i/n*100)}%…`;
    const r=await fetch(`/api/admin/docs/${id}/deel/${i}`,{method:'PUT',headers:{...authH(),'Content-Type':'application/octet-stream'},body:f.slice(i*DEEL,(i+1)*DEEL)});if(!r.ok)throw new Error('deel')}
   const j=await postJSON('/api/admin/docs/'+id,{naam:f.name,map,type:f.type,grootte:f.size,delen:n,duim:await duimVan(f)});docs.unshift(j.doc);drawDocs();msg.textContent=`${f.name} is opgeslagen in ${map}.`}
  catch(e){msg.textContent=`Uploaden van ${f.name} lukte niet. Probeer het opnieuw.`}}}
async function docBlob(d){const delen=[];for(let i=0;i<d.delen;i++){$('#doc_msg').textContent=`${d.naam}: ophalen ${Math.round(i/d.delen*100)}%…`;const r=await fetch(`/api/admin/docs/${d.id}/deel/${i}`,{headers:authH(),cache:'no-store'});if(!r.ok)throw 0;delen.push(await r.arrayBuffer())}
 $('#doc_msg').textContent='';return new Blob(delen,{type:d.type||'application/octet-stream'})}
$('#doc_kies').onclick=()=>$('#doc_in').click();$('#doc_in').onchange=e=>{uploadDocs([...e.target.files]);e.target.value=''};
{const z=$('#docdrop');['dragenter','dragover'].forEach(t=>z.addEventListener(t,e=>{e.preventDefault();z.classList.add('over')}));['dragleave','drop'].forEach(t=>z.addEventListener(t,e=>{e.preventDefault();z.classList.remove('over')}));
 z.addEventListener('drop',e=>{if(e.dataTransfer.files.length)uploadDocs([...e.dataTransfer.files])})}
const openMap=m=>{docFilter=m;if(m)$('#doc_map').value=m;drawDocs();$('#ws-docs').scrollIntoView({behavior:'smooth'})};
$('#doc_filter').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(b)openMap(b.dataset.f)});
$('#docs').addEventListener('click',async e=>{const b=e.target.closest('button.map');if(!b)return;
 if(b.id!=='doc_nieuw'){openMap(b.dataset.f);return}
 const n=(prompt('Naam van de nieuwe map','')||'').trim();if(!n)return;
 try{const j=await postJSON('/api/admin/docs/mappen',{naam:n});docMappen=j.mappen;docEigen=j.eigen;vulMapSel();openMap(docMappen.find(m=>m.toLowerCase()===n.toLowerCase())||'');$('#doc_msg').textContent=`Map ${n} is gemaakt.`}catch(er){$('#doc_msg').textContent=er.message}});
$('#doc_filter').addEventListener('click',async e=>{const msg=$('#doc_msg'),oud=docFilter;const wb=e.target.closest('[data-w]');if(wb){docWeerg=wb.dataset.w;try{localStorage.setItem('hh-docweergave',docWeerg)}catch(er){}drawDocs();return}
 if(e.target.id==='doc_mdel'){if(!confirm(`Map ${oud} verwijderen?`))return;
  try{const r=await fetch('/api/admin/docs/mappen',{method:'DELETE',headers:{...authH(),'Content-Type':'application/json'},body:JSON.stringify({naam:oud})});const j=await r.json();if(!r.ok)throw new Error(j.error||'Verwijderen lukte niet.');
   docMappen=j.mappen;docEigen=j.eigen;vulMapSel();openMap('');msg.textContent=`Map ${oud} is verwijderd.`}catch(er){msg.textContent=er.message}}
 if(e.target.id==='doc_mren'){const n=(prompt('Nieuwe naam voor de map',oud)||'').trim();if(!n||n===oud)return;
  try{const j=await postJSON('/api/admin/docs/mappen',{naam:n,van:oud});docMappen=j.mappen;docEigen=j.eigen;docs.forEach(d=>{if(d.map===oud)d.map=n});vulMapSel();openMap(n);msg.textContent=`De map heet nu ${n}.`}catch(er){msg.textContent=er.message}}});
$('#docs').addEventListener('change',async e=>{const s=e.target.closest('[data-dmap]');if(!s)return;const d=docs.find(x=>x.id===s.dataset.dmap);
 try{const j=await postJSON('/api/admin/docs/'+d.id,{map:s.value});Object.assign(d,j.doc);drawDocs()}catch(er){$('#doc_msg').textContent='Verplaatsen lukte niet.'}});
$('#docs').addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b)return;const d=docs.find(x=>x.id===b.dataset.d);if(!d)return;const msg=$('#doc_msg');
 if(b.dataset.a==='del'){if(!confirm(`${d.naam} definitief verwijderen?`))return;try{const r=await fetch('/api/admin/docs/'+d.id,{method:'DELETE',headers:authH()});if(!r.ok)throw 0;docs=docs.filter(x=>x!==d);drawDocs();msg.textContent=d.naam+' is verwijderd.'}catch(er){msg.textContent='Verwijderen lukte niet.'}return}
 if(b.dataset.a==='ren'){const n=prompt('Nieuwe naam',d.naam);if(!n||n.trim()===d.naam)return;try{const j=await postJSON('/api/admin/docs/'+d.id,{naam:n.trim()});Object.assign(d,j.doc);drawDocs()}catch(er){msg.textContent=er.message}return}
 const w=b.dataset.a==='open'?window.open('','_blank'):null;
 try{const blob=await docBlob(d);if(w){w.location=URL.createObjectURL(blob)}else saveFile(d.naam,blob)}catch(er){if(w)w.close();msg.textContent='Ophalen lukte niet.'}});
/* klant mailen vanuit de werkplaats, met kant-en-klare berichten */
const mdlg=$('#mdlg');let mOrder=null;
function sjablonen(o){const voor=String(o.naam||'').split(' ')[0]||'',E=GH.euro,groet='\n\nMet vriendelijke groet,\nTeam Hout & Hart',aan=`Hallo ${voor},\n\n`,n=`${o.aantal||1} plank${(o.aantal||1)>1?'en':''}`;
 return[['klaar','Klaar om op te halen',`Je bestelling ${o.ref} is klaar om op te halen`,`${aan}Goed nieuws: je ${n} met gravure ${(o.aantal||1)>1?'zijn':'is'} klaar! Je kunt je bestelling ophalen bij ROC Twente, bijvoorbeeld op de kerstmarkt van donderdag 10 december.\n\nNeem je bestelnummer ${o.ref} mee.${groet}`],
  ['verzonden','Verzonden',`Je bestelling ${o.ref} is verzonden`,`${aan}Je ${n} met gravure ${(o.aantal||1)>1?'zijn':'is'} vandaag verzonden naar:\n${o.adres||''}\n\nMeestal heb je het pakket binnen 1 tot 2 werkdagen in huis.${groet}`],
  ['betalen','Betaalverzoek',`Betaalverzoek voor bestelling ${o.ref}`,`${aan}Bedankt voor je bestelling ${o.ref}. Het totaalbedrag is ${E(+o.prijs||0)}.\n\nJe kunt betalen via deze betaallink: [plak hier de betaallink]\n\nWil je binnen 14 dagen betalen? Vermeld je bestelnummer bij de betaling.${groet}`],
  ['vraag','Vraag over het ontwerp',`Vraag over je ontwerp (${o.ref})`,`${aan}We gaan bijna aan de slag met je bestelling ${o.ref}. We hebben nog een vraag over je ontwerp:\n\n[schrijf hier je vraag]${groet}`],
  ['offerte','Offerte',`Offerte voor ${n} met gravure (${o.ref})`,`${aan}Bedankt voor je aanvraag ${o.ref} voor ${n}. Graag doen we je het volgende voorstel:\n\nPrijs per plank: € [bedrag] incl. btw\nLevertijd: [aantal] werkdagen\n\nLaat je weten of je akkoord bent? Dan gaan we meteen voor je aan de slag.${groet}`],
  ...(isOff(o)?[]:[['factuur','Factuur (PDF als bijlage)',`Factuur ${o.factuur?o.factuur.nummer+' ':''}voor bestelling ${o.ref}`,`${aan}Bedankt voor je bestelling ${o.ref}. In de bijlage vind je de factuur${o.status==='betaald'?'. Deze is al betaald, dus je hoeft niets meer te doen.':` van ${E(+o.prijs||0)}. Op de factuur staat hoe je kunt betalen.`}${groet}`]]),
  ['eigen','Eigen bericht',`Je bestelling ${o.ref} bij Hout & Hart`,`${aan}${groet.slice(2)}`]]}
function openMail(o){if(!o){showMsg('Er zijn nog geen bestellingen om op te mailen.');return}
 $('#m_kl').innerHTML=orders.map((x,i)=>`<option value="${i}" ${x===o?'selected':''}>${esc(x.naam)} · ${esc(x.ref)}${isOff(x)?' (offerte)':''}</option>`).join('');
 $('#m_kl').onchange=()=>vulMail(orders[+$('#m_kl').value]);vulMail(o);$('#m_msg').hidden=true;$('#m_send').disabled=false;mdlg.showModal()}
function vulMail(o){mOrder=o;$('#m_bij').hidden=true;const l=sjablonen(o),def=isOff(o)?'offerte':o.status!=='betaald'?'betalen':o.levering==='afhalen'?'klaar':'verzonden';
 $('#m_aan').textContent=`Aan ${o.naam} <${o.mail}> · bestelling ${o.ref}`;$('#m_sj').innerHTML=l.map(([k,t])=>`<option value="${k}" ${k===def?'selected':''}>${esc(t)}</option>`).join('');
 const zet=()=>{const x=l.find(y=>y[0]===$('#m_sj').value);$('#m_ond').value=x[2];$('#m_txt').value=x[3];$('#m_bij').hidden=x[0]!=='factuur'};$('#m_sj').onchange=zet;zet()}
$('#mailKlant').onclick=()=>{const r=$('#mailRes');r.textContent='';if(!srvMode){r.textContent='Klant mailen kan alleen op de website zelf.';return}if(!orders.length){r.textContent='Er zijn nog geen bestellingen om op te mailen.';return}openMail(orders[0])};
$('#m_cancel').onclick=()=>mdlg.close();
$('#m_send').onclick=async()=>{const o=mOrder,m=$('#m_msg'),ond=$('#m_ond').value.trim(),txt=$('#m_txt').value.trim();m.hidden=false;
 if(!ond||!txt){m.textContent='Vul een onderwerp en een bericht in.';return}
 if(/\[(plak|schrijf|bedrag|aantal)[^\]]*\]/.test(txt)&&!confirm('Er staat nog een stuk tussen [ ] dat je moet invullen. Toch versturen?'))return;
 $('#m_send').disabled=true;m.textContent='Versturen…';
 try{const fact=$('#m_sj').value==='factuur';const j=await postJSON('/api/admin/orders/'+encodeURIComponent(o.ref)+'/mail',{onderwerp:ond,tekst:txt,factuur:fact});loadMail();if(j.factuur){o.factuur=j.factuur;drawOrders()}
  if(j.ok){m.textContent='Verstuurd naar '+o.mail+'.';setTimeout(()=>mdlg.close(),1200)}else{m.textContent=j.uitleg||'Versturen lukte niet.';$('#m_send').disabled=false}}
 catch(e){m.textContent=e.message;$('#m_send').disabled=false}};
/* e-mail */
function drawMlog(l){const box=$('#mlog');if(!l||!l.length){box.innerHTML='<li><span>Nog geen e-mails verstuurd.</span></li>';return}
 const tijd=a=>{const d=new Date(a);return isNaN(d)?'':d.toLocaleString('nl-NL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Amsterdam'})};
 box.innerHTML=l.map(m=>`<li class="${m.ok?'':'f'}" title="${esc(m.fout||'')}"><i>${m.ok?'✓':'!'}</i><b>${esc(m.onderwerp)}</b><span>${esc(tijd(m.at))} · ${esc(m.soort)} · aan ${esc(m.aan)}${m.ok?'':' · mislukt'}</span></li>`).join('')}
async function loadMail(){try{const r=await fetch('/api/admin/mail',{cache:'no-store',headers:authH()});if(!r.ok)return;const j=await r.json();drawMlog(j.log);
 $('#mailSt').textContent=j.ingesteld?`Ingesteld voor ${j.account}${j.lengteOk?'':' (maar het app-wachtwoord is geen 16 tekens)'}. Mails gaan vanaf dit adres naar klanten.`
  :`Nog niet ingesteld: GMAIL_APP_PASSWORD ontbreekt bij Netlify. Zonder dat gaan er geen mails uit; bestellingen komen wel gewoon binnen.`}catch(e){}}
$('#mailTest').onclick=async()=>{const b=$('#mailTest'),out=$('#mailRes');if(!srvMode){out.textContent='Dit kan alleen op de website zelf.';return}
 b.disabled=true;out.textContent='Versturen…';
 try{const r=await fetch('/api/admin/mail/test',{method:'POST',headers:authH()}),j=await r.json();
  loadMail();out.innerHTML=j.ok?'<b class="pos" style="color:#1d7a43">Gelukt.</b> Kijk in de inbox van het winkeladres.':`<b style="color:var(--red)">Niet gelukt.</b> ${esc(j.uitleg||'')}${j.fout?`<code>${esc(j.fout)}</code>`:''}`}
 catch(e){out.textContent='De server gaf geen antwoord. Probeer het opnieuw.'}
 b.disabled=false};
$('#orders').addEventListener('change',async e=>{const sel=e.target.closest('[data-k=paysel]');if(!sel)return;const o=orders[+sel.dataset.o];if(!o||sel.value==='onbekend')return;
 try{const j=await postJSON('/api/admin/orders/'+encodeURIComponent(o.ref)+'/betaald',{betaald:!!sel.value,wijze:sel.value});Object.assign(o,{status:j.status,betaalwijze:j.betaalwijze,betaaldOp:j.betaaldOp});drawOrders()}catch(er){showMsg('Betaalstatus wijzigen lukte niet.');drawOrders()}});
$('#orders').addEventListener('input',e=>{const k=e.target.dataset.calc;if(k==null)return;const o=orders[+k],v=+e.target.value;if(o&&v>=0)$('#calc'+k).innerHTML=calcTable(o,v)});
const ORD_OPEN=new Set(),MAXR=7;let ORD_ALL=false,ADM_ALL=false,KL_ALL=false;
/* werkstatus van een bestelling: nieuw → in productie → klaar → opgehaald of verzonden ('gegraveerd' is de oude naam voor klaar) */
const WERK=['nieuw','productie','klaar','afgeleverd'];
const werkVan=o=>o.werk==='gegraveerd'?'klaar':WERK.includes(o.werk)?o.werk:'nieuw';
const werkNaam=(w,o)=>({nieuw:'Nieuw',productie:'In productie',klaar:o&&o.levering==='afhalen'?'Klaar om op te halen':'Klaar om te verzenden',afgeleverd:o&&o.levering==='afhalen'?'Opgehaald':'Verzonden'})[w];
const werkKort=(w,o)=>({nieuw:'Nieuw',productie:'In productie',klaar:'Klaar',afgeleverd:o&&o.levering==='afhalen'?'Opgehaald':'Verzonden'})[w];
/* zoeken en filteren */
let ORD_Q='',ORD_F='',ORD_KLANT='';
const klantSleutel=o=>String(o.mail||o.naam||'').trim().toLowerCase();
const FILTERS=[['','Alles',()=>true],['todo','Te doen',o=>!isOff(o)&&['nieuw','productie'].includes(werkVan(o))],['klaar','Klaar',o=>!isOff(o)&&werkVan(o)==='klaar'],['af','Afgeleverd',o=>!isOff(o)&&werkVan(o)==='afgeleverd'],['open','Niet betaald',o=>!isOff(o)&&o.status!=='betaald'],['off','Offertes',isOff]];
const zoekTekst=o=>[o.naam,o.mail,o.ref,o.adres,o.opm,o.factuur&&o.factuur.nummer].join(' ').toLowerCase();
function gefilterd(){const f=(FILTERS.find(x=>x[0]===ORD_F)||FILTERS[0])[2],q=ORD_Q.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return orders.filter(o=>f(o)&&(!ORD_KLANT||klantSleutel(o)===ORD_KLANT)&&q.every(w=>zoekTekst(o).includes(w)))}
const ordVis=()=>gefilterd().slice(0,ORD_ALL?1e9:MAXR);
const meer=(w,n,al,wat)=>n>MAXR?`<button type="button" class="btn sm meer" data-meer="${w}">${al?'Toon alleen de laatste '+MAXR:`Toon alle ${n} ${wat} (nog ${n-MAXR})`}</button>`:'';
document.addEventListener('click',e=>{const b=e.target.closest('[data-meer]');if(!b)return;const top=b.getBoundingClientRect().top;
 if(b.dataset.meer==='ord'){ORD_ALL=!ORD_ALL;drawOrders();if(!ORD_ALL)$('#ws-best').scrollIntoView()}else if(b.dataset.meer==='kl'){KL_ALL=!KL_ALL;drawKlanten();if(!KL_ALL)$('#ws-klant').scrollIntoView()}else{ADM_ALL=!ADM_ALL;drawAdmin(orders.filter(o=>!isOff(o)));if(!ADM_ALL)$('#ws-adm').scrollIntoView()}});
function drawOrders(){const box=$('#orders');drawKpi();drawKlanten();const off=orders.filter(isOff).length,best=orders.length-off,te=orders.filter(FILTERS[1][2]).length,kl=orders.filter(FILTERS[2][2]).length;
 $('#ord_f').innerHTML=FILTERS.map(([v,t,f])=>`<button type="button" class="chip" data-f="${v}" aria-pressed="${v===ORD_F}">${t} <span>${orders.filter(f).length}</span></button>`).join('')+(ORD_KLANT?`<button type="button" class="chip klf" data-klant="" aria-pressed="true">Klant: ${esc((orders.find(o=>klantSleutel(o)===ORD_KLANT)||ALLE.find(o=>klantSleutel(o)===ORD_KLANT)||{}).naam||ORD_KLANT)} ✕</button>`:'');
 const lijst=gefilterd();
 $('#ord_n').hidden=!orders.length;$('#ord_n').textContent=best+(off?' + '+off+' offerte'+(off>1?'s':''):'');$('#ord_n').title=`${best} bestelling${best==1?'':'en'}${off?`, ${off} offerteaanvra${off>1?'gen':'ag'}`:''}`;
 $('#ord_bar').hidden=!orders.length;$('#ord_sub').textContent=`${te} te doen · ${kl} klaar om te leveren`+(lijst.length!==orders.length?` · ${lijst.length} gevonden`:'');$('#ord_tools').hidden=!orders.length;$('#ord_all').textContent=orders.length&&ordVis().every(o=>ORD_OPEN.has(o.ref))?'Alles inklappen':'Alles uitklappen';
 if(!orders.length){box.innerHTML='<p class="msg">Nog geen bestellingen in dit project.</p>';return}
 if(!lijst.length){box.innerHTML='<p class="msg">Geen bestellingen gevonden met deze zoekopdracht of dit filter.</p>';return}
 orders.forEach(o=>hydrate(o).then(regFonts).catch(()=>{}));
 box.innerHTML=lijst.slice(0,ORD_ALL?lijst.length:MAXR).map(o=>{const k=orders.indexOf(o),d=o.design||{};let pic='',pic2='';if(!GH.validate(d,{blobs:true}))try{const bd={shape:d.shape,olie:d.olie===true,items:d.items||[]};pic=boardSVG(bd,{id:'o'+k});pic2=boardSVG(bd,{id:'q'+k})}catch(e){}
  const g=SHAPES[d.shape]?geo(d):{W:0,H:0},werk=werkVan(o),r=encodeURIComponent(o.ref);
  const files=`<button class="btn sm" data-o="${k}" data-k="svg">Laser-SVG</button><button class="btn sm" data-o="${k}" data-k="png">PNG ${GH.LASER.dpi} dpi</button><button class="btn sm" data-o="${k}" data-k="vec">Vector-SVG</button>${(d.fonts||[]).map((f,fi)=>`<button class="btn sm" data-o="${k}" data-k="font" data-f="${fi}">Lettertype ${esc(f.name)}</button>`).join('')}`;
  const tg=srvMode?`<span class="tag ${o.status==='betaald'?'nieuw':''}">${esc(PAYTAG[o.status]||o.status)}</span>`:(o.offerte?'<span class="tag nieuw">Offerteaanvraag</span>':'');
  return`<details class="ordx" data-ref="${esc(o.ref)}" ${ORD_OPEN.has(o.ref)?'open':''}><summary><span class="om">${pic}</span><span class="ow"><b>${esc(o.naam||'Onbekende klant')}</b><span class="note">${esc(dkort(o.at))} · ${esc(o.aantal||1)} × ${esc(SHAPES[d.shape]?.n||'onbekend')}${d.olie?' · olie':''}</span></span><span class="op">${o.status==='offerte'||o.offerte?'in overleg':esc(GH.euro(+o.prijs||0))}</span><span class="ot">${tg}<span class="tag w-${werk}">${esc(werkKort(werk,o))}</span></span></summary><div class="ord"><div>${pic2}</div><div><b>${esc(o.ref)}</b> ${srvMode?`<span class="tag ${o.status==='betaald'?'nieuw':''}">${esc(PAYTAG[o.status]||o.status)}</span> `:''}<span class="tag w-${werk}">${esc(werkNaam(werk,o))}</span><br>
  <span class="note">${esc(o.at)} · ${esc(o.aantal||1)} × ${esc(SHAPES[d.shape]?.n||'onbekende vorm')} met handvat · ${o.status==='offerte'||o.offerte?'prijs in overleg':esc(GH.euro(+o.prijs||0))+(o.korting?' (na '+esc(GH.euro(+o.korting))+' staffelkorting)':'')}</span>${!srvMode&&o.offerte?' <span class="tag nieuw">Offerteaanvraag</span>':''}${d.olie?' <span class="tag tagolie">Extra in olie</span>':''}${o.factuur?` <span class="tag">Factuur ${esc(o.factuur.nummer)}${o.factuur.verzondenOp?' verzonden':' nog niet verzonden'}</span>`:''}<br>
  ${esc(o.naam)} · ${esc(o.mail)}<br><span class="tag">${o.levering==='afhalen'?'Afhalen op school':o.levering?'Verzenden':'Levering onbekend'}</span> <span class="note">${esc(o.adres||'')}</span>${o.opm?`<br><i>${esc(o.opm)}</i>`:''}
  ${isOff(o)?`<details open><summary>Winstberekening bij een voorstelprijs</summary><label class="f" style="margin-top:6px">Prijs per plank incl. btw<input type="number" step="0.05" min="0" value="${GH.totaal(d,o.aantal||1).stuk*(1-GH.KORTING)}" data-calc="${k}" style="font:16px Inter,sans-serif;padding:8px 10px;border-radius:9px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);width:9em"></label><div id="calc${k}">${calcTable(o,+(GH.totaal(d,o.aantal||1).stuk*(1-GH.KORTING)).toFixed(2))}</div></details>`
   :`<details><summary>Winstberekening: ${GH.euro(GH.winst(o).winst)} winst</summary>${calcTable(o)}</details>`}
  ${isOff(o)?'':`<div class="stap" role="group" aria-label="Status van ${esc(o.ref)}">${WERK.map((w,i)=>`<button type="button" data-o="${k}" data-k="st" data-w="${w}" class="${w===werk?'nu':WERK.indexOf(werk)>i?'gedaan':''}" aria-pressed="${w===werk}"><span>${i+1}</span>${esc(werkKort(w,o))}</button>`).join('')}</div>${o.werkOp&&o.werkOp[werk]&&werk!=='nieuw'?`<p class="note" style="margin:4px 0 0">${esc(werkNaam(werk,o))} sinds ${esc(dkort(o.werkOp[werk]))}</p>`:''}`}
  <div class="acts">${files}${srvMode&&o.status!=='offerte'?`<select class="paysel" data-o="${k}" data-k="paysel" aria-label="Betaalstatus ${esc(o.ref)}">${payOpts(o)}</select><button class="btn sm" data-o="${k}" data-k="fact">${o.factuur?'Factuur '+esc(o.factuur.nummer):'Factuur maken'}</button>`:''}<button class="btn sm" data-o="${k}" data-k="load">Open in ontwerper</button>${PROJ_LIJST.length>1?`<select class="paysel" data-o="${k}" data-k="proj" aria-label="Project van ${esc(o.ref)}">${PROJ_LIJST.map(p=>`<option value="${esc(p.id)}" ${p.id===o.project?'selected':''}>Project: ${esc(p.naam)}</option>`).join('')}</select>`:''}${srvMode?`<button class="btn sm" data-o="${k}" data-k="mail">Klant mailen</button><button class="btn sm del" data-o="${k}" data-k="del">Verwijderen</button>`:''}</div></div></div></details>`}).join('')+meer('ord',lijst.length,ORD_ALL,'bestellingen')}
$('#orders').addEventListener('toggle',e=>{const d=e.target;if(!d.classList||!d.classList.contains('ordx'))return;d.open?ORD_OPEN.add(d.dataset.ref):ORD_OPEN.delete(d.dataset.ref);
 $('#ord_all').textContent=ordVis().every(o=>ORD_OPEN.has(o.ref))?'Alles inklappen':'Alles uitklappen'},true);
$('#ord_all').onclick=()=>{const all=ordVis().every(o=>ORD_OPEN.has(o.ref));document.querySelectorAll('#orders .ordx').forEach(d=>d.open=!all)};
$('#orders').addEventListener('click',async e=>{const b=e.target.closest('[data-o]');if(!b)return;const o=orders[+b.dataset.o];if(!o)return;
 if(b.dataset.k==='paysel'||b.dataset.k==='proj')return;
 if(b.dataset.k==='fact'){openFactuur(o);return}
 if(b.dataset.k==='pay'){try{const j=await postJSON('/api/admin/orders/'+encodeURIComponent(o.ref)+'/betaald',{betaald:o.status!=='betaald'});o.status=j.status;drawOrders()}catch(er){showMsg('Betaalstatus wijzigen lukte niet.')}return}
 if(b.dataset.k==='st'){
  const w=b.dataset.w;if(!w||w===werkVan(o))return;
  try{const j=await postJSON('/api/admin/orders/'+encodeURIComponent(o.ref)+'/werk',{werk:w});o.werk=j.werk;o.werkOp=j.werkOp;drawOrders()}catch(er){showMsg('Status wijzigen lukte niet.');return}
  const sj=w==='klaar'&&o.levering==='afhalen'?'klaar':w==='afgeleverd'&&o.levering!=='afhalen'?'verzonden':'';
  if(sj&&confirm(sj==='klaar'?`${o.naam} een mail sturen dat de bestelling klaar is om op te halen?`:`${o.naam} een mail sturen dat de bestelling verzonden is?`)){openMail(o);$('#m_sj').value=sj;$('#m_sj').onchange()}
  return}
 if(b.dataset.k==='mail'){openMail(o);return}
 if(b.dataset.k==='del'){if(!confirm(`Bestelling ${o.ref} van ${o.naam} definitief verwijderen? Dit kun je niet ongedaan maken.`))return;
  try{const r=await fetch('/api/admin/orders/'+encodeURIComponent(o.ref),{method:'DELETE',headers:authH()});if(!r.ok)throw 0;ALLE=ALLE.filter(x=>x!==o);kiesOrders()}catch(er){showMsg('Verwijderen lukte niet.')}return}
 let d;try{d=await hydrate(o)}catch(er){showMsg('De afbeeldingen of lettertypen van deze bestelling konden niet worden geladen.');return}
 if(b.dataset.k==='load'){try{localStorage.setItem('graveer-ontwerp-v2',JSON.stringify(d))}catch(er){showMsg('Het ontwerp is te groot om in de winkel te openen.');return}window.open('/#maker','_blank');return}
 if(b.dataset.k==='font'){const f=(d.fonts||[])[+b.dataset.f];if(f)saveFile(`${o.ref}-${f.name}.${f.ext}`,new Blob([b64ToBuf(f.data)],{type:'application/octet-stream'}));return}
 getFile(b.dataset.k,d,o.ref)});

/* ---------- klanten: per e-mailadres, in dit project of in alle projecten ---------- */
let KL_Q='',KL_OVERAL=false;
function drawKlanten(){const E=GH.euro,bron=(KL_OVERAL?ALLE:orders),m=new Map();
 for(const o of bron){const k=klantSleutel(o);if(!k)continue;const c=m.get(k)||{k,naam:o.naam,mail:o.mail,n:0,planken:0,tot:0,open:0,laatst:'',proj:new Set(),off:0};
  if(isOff(o))c.off++;else{c.n++;c.planken+=o.aantal||1;c.tot+=+o.prijs||0;if(o.status!=='betaald')c.open+=+o.prijs||0}
  if(String(o.at)>c.laatst){c.laatst=String(o.at);c.naam=o.naam||c.naam}c.proj.add(o.project);m.set(k,c)}
 const q=KL_Q.trim().toLowerCase(),l=[...m.values()].filter(c=>!q||(c.naam+' '+c.mail).toLowerCase().includes(q)).sort((a,b)=>b.laatst.localeCompare(a.laatst));
 $('#kl_n').textContent=m.size;$('#kl_n').hidden=!m.size;
 $('#klanten').innerHTML=`<tr><th>Klant</th><th class="r">Bestellingen</th><th class="r">Planken</th><th class="r">Totaal</th><th class="r">Nog te betalen</th><th>Laatste</th>${KL_OVERAL?'<th>Projecten</th>':''}<th></th></tr>`+
  (l.length?l.slice(0,KL_ALL?1e9:MAXR).map(c=>`<tr><td><b>${esc(c.naam||'')}</b><br><span class="note" style="margin:0">${esc(c.mail||'')}</span></td><td class="r" data-n="${c.n}">${c.n}${c.off?` <span class="note">+${c.off} off.</span>`:''}</td><td class="r">${c.planken}</td><td class="r">${E(c.tot)}</td><td class="r ${c.open>0?'neg':''}">${c.open>0?E(c.open):'—'}</td><td>${esc(dkort(c.laatst.replace(' ','T')))}</td>${KL_OVERAL?`<td>${[...c.proj].map(p=>esc(projNaam(p))).join(', ')}</td>`:''}
  <td><div class="pacts"><button type="button" class="btn sm" data-klant="${esc(c.k)}">Bestellingen</button></div></td></tr>`).join(''):`<tr><td colspan="8" class="mut" style="text-align:left">${m.size?'Geen klant gevonden.':'Nog geen klanten.'}</td></tr>`);
 $('#kl_meer').innerHTML=meer('kl',l.length,KL_ALL,'klanten')}
$('#kl_q').oninput=e=>{KL_Q=e.target.value;drawKlanten()};
$('#kl_alle').onchange=e=>{KL_OVERAL=e.target.checked;drawKlanten()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-klant]');if(!b)return;ORD_KLANT=b.dataset.klant;ORD_ALL=false;
 if(ORD_KLANT&&!orders.some(o=>klantSleutel(o)===ORD_KLANT)){showMsg('Deze klant heeft geen bestellingen in dit project. Kies bovenaan een ander project.')}
 drawOrders();if(ORD_KLANT)$('#ws-best').scrollIntoView({behavior:'smooth'})});
$('#ord_f').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;ORD_F=b.dataset.f;ORD_ALL=false;drawOrders()});
$('#ord_q').oninput=e=>{ORD_Q=e.target.value;ORD_ALL=false;drawOrders()};

/* ---------- bezoekers ---------- */
let BZ=null,BZ_DAGEN=30;
const BZ_PER=[[7,'7 dagen'],[30,'30 dagen'],[90,'90 dagen'],[365,'1 jaar']];
const PAGNAAM={home:'Winkel',['over-ons']:'Over ons',bedankt:'Bedankpagina',voorwaarden:'Voorwaarden',privacy:'Privacy'};
async function loadBezoek(){$('#bz_msg').textContent='Laden…';try{const r=await fetch('/api/admin/bezoek?dagen='+BZ_DAGEN,{cache:'no-store',headers:authH()});if(!r.ok)throw 0;BZ=await r.json();$('#bz_msg').textContent='';drawBezoek()}catch(e){$('#bz_msg').textContent='Bezoekers laden lukte niet.'}}
const pct=(a,b)=>b?Math.round(a/b*100)+'%':'—';
function balken(l,tot,naam=x=>x){if(!l.length)return'<p class="note" style="margin:0">Nog geen gegevens.</p>';const max=Math.max(...l.map(x=>x[1]));
 return`<div class="hbar">${l.map(([k,v])=>`<div class="hb"><span class="hbl">${esc(naam(k))}</span><span class="ht"><i style="width:${v?Math.max(2,v/max*100).toFixed(1):0}%"></i></span><b>${v}</b><span class="hp">${pct(v,tot)}</span></div>`).join('')}</div>`}
function drawBezoek(){if(!BZ)return;const T=BZ.totaal,D=BZ.dagen,van=D[0].dag,tot=D[D.length-1].dag;
 $('#bz_per').innerHTML=BZ_PER.map(([n,t])=>`<button type="button" class="chip" data-bz="${n}" aria-pressed="${n===BZ_DAGEN}">${t}</button>`).join('');
 const best=ALLE.filter(o=>!isOff(o)&&String(o.at).slice(0,10)>=van&&String(o.at).slice(0,10)<=tot),perDag={};best.forEach(o=>{const d=String(o.at).slice(0,10);perDag[d]=(perDag[d]||0)+1});
 $('#bz_kpi').innerHTML=[['Bezoeken',T.bezoeken],["Pagina's bekeken",T.weergaven],['Ontwerp gestart',`${T.start} <small>${pct(T.start,T.bezoeken)}</small>`],['Bestellingen',`${best.length} <small>${pct(best.length,T.bezoeken)}</small>`]]
  .map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join('');
 // staafjes per dag (één reeks, één kleur)
 const sv=$('#bz_chart'),W=sv.clientWidth||800,H=sv.clientHeight||220,L=36,R=8,Tp=10,B=24,n=D.length,max=Math.max(4,...D.map(d=>d.bezoeken)),
  stap=max<=8?2:max<=20?5:max<=50?10:max<=200?50:Math.ceil(max/4/100)*100,top=Math.ceil(max/stap)*stap,bw=(W-L-R)/n,y=v=>Tp+(1-v/top)*(H-Tp-B);
 let g='';for(let v=0;v<=top;v+=stap)g+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
 const lab=n<=10?1:n<=31?7:n<=93?14:61,fmt=d=>new Date(d+'T12:00:00').toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
 D.forEach((d,i)=>{const x=L+i*bw,w=Math.max(1,bw-2),h=y(0)-y(d.bezoeken);
  if(d.bezoeken)g+=`<path class="bar" d="M${x+1} ${y(0)}V${y(d.bezoeken)+Math.min(4,h,w/2)}q0 -${Math.min(4,h,w/2)} ${Math.min(4,h,w/2)} -${Math.min(4,h,w/2)}H${x+1+w-Math.min(4,h,w/2)}q${Math.min(4,h,w/2)} 0 ${Math.min(4,h,w/2)} ${Math.min(4,h,w/2)}V${y(0)}Z"/>`;
  g+=`<rect class="hit" x="${x}" y="${Tp}" width="${bw}" height="${H-Tp-B}" data-i="${i}"/>`;
  if((n-1-i)%lab===0)g+=`<text x="${x+bw/2}" y="${H-6}" text-anchor="middle">${fmt(d.dag)}</text>`});
 g+=`<line x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}" class="as"/>`;sv.innerHTML=g;
 sv.onmousemove=e=>{const r=e.target.closest('.hit'),tip=$('#bz_tip');if(!r){tip.hidden=true;return}const d=D[+r.dataset.i];
  tip.innerHTML=`<b>${new Date(d.dag+'T12:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'long'})}</b><br>${d.bezoeken} bezoeken · ${d.weergaven} pagina's<br>${d.start} ontwerp gestart · ${perDag[d.dag]||0} besteld`;
  tip.hidden=false;const bx=sv.getBoundingClientRect(),rx=r.getBoundingClientRect();tip.style.left=Math.min(bx.width-tip.offsetWidth,Math.max(0,rx.left-bx.left+rx.width/2-tip.offsetWidth/2))+'px';tip.style.top='0px';
  sv.querySelectorAll('.hit.on').forEach(x=>x.classList.remove('on'));r.classList.add('on')};
 sv.onmouseleave=()=>{$('#bz_tip').hidden=true;sv.querySelectorAll('.hit.on').forEach(x=>x.classList.remove('on'))};
 $('#bz_trechter').innerHTML=balken([['Bezoek',T.bezoeken],['Ontwerp gestart',T.start],['Formulier geopend',T.form],['Besteld',best.length]],T.bezoeken);
 const srt=o=>Object.entries(o||{}).sort((a,b)=>b[1]-a[1]);
 $('#bz_bron').innerHTML=balken(srt(T.bronnen).slice(0,8),T.bezoeken,k=>k==='direct'?'Direct':k.startsWith('campagne: ')?'Link: '+k.slice(10):k);
 $('#bz_app').innerHTML=balken(srt(T.apparaten),T.bezoeken,k=>({mobiel:'Telefoon',tablet:'Tablet',computer:'Computer'})[k]||k);
}
$('#bz_per').addEventListener('click',e=>{const b=e.target.closest('[data-bz]');if(!b)return;BZ_DAGEN=+b.dataset.bz;loadBezoek()});
new ResizeObserver(()=>drawBezoek()).observe($('#bz_chart'));

/* ---------- projecten ---------- */
function kiesOrders(){orders=ALLE.filter(o=>(o.project||'')===PROJ);drawOrders()}
const datumNL=d=>{const x=new Date((d||'')+'T12:00:00');return isNaN(x)?(d||''):x.toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric'})};
const projNaam=id=>(PROJ_LIJST.find(p=>p.id===id)||{}).naam||id;
async function loadProjecten(){const r=await fetch('/api/admin/projecten',{cache:'no-store',headers:authH()});if(!r.ok)throw new Error('projecten');const j=await r.json();
 PROJ_LIJST=j.lijst;PROJ_ACTIEF=j.actief;PROJ_EERSTE=j.eerste;PROJ_CIJFERS=j.cijfers||{};
 let w='';try{w=localStorage.getItem('hh-ws-project')||''}catch(e){}
 if(!PROJ||!PROJ_LIJST.some(p=>p.id===PROJ))PROJ=PROJ_LIJST.some(p=>p.id===w)?w:PROJ_ACTIEF;drawProjecten()}
function drawProjecten(){const E=GH.euro,sel=$('#proj');
 sel.innerHTML=PROJ_LIJST.map(p=>`<option value="${esc(p.id)}" ${p.id===PROJ?'selected':''}>${esc(p.naam)}${p.status==='afgesloten'?' (afgesloten)':''}</option>`).join('');
 const p=PROJ_LIJST.find(x=>x.id===PROJ)||{};
 $('#projtag').textContent=PROJ===PROJ_ACTIEF?'In de winkel':p.status==='afgesloten'?'Afgesloten':'Niet in de winkel';$('#projtag').className='ptag '+(PROJ===PROJ_ACTIEF?'on':p.status==='afgesloten'?'dicht':'');
 document.title=`Werkplaats · ${p.naam||''}`;
 $('#projlist').innerHTML=PROJ_LIJST.map(p=>{const c=PROJ_CIJFERS[p.id]||{},act=p.id===PROJ_ACTIEF,heeft=(c.bestellingen||0)+(c.offertes||0);
  return`<tr class="${p.id===PROJ?'cur':''}"><td><button type="button" class="linkbtn" data-p="${esc(p.id)}" data-pa="open"><b>${esc(p.naam)}</b></button><br><span class="note" style="margin:0">vanaf ${esc(datumNL(p.start))}</span></td>
  <td>${act?'<span class="ptag on">In de winkel</span>':p.status==='afgesloten'?'<span class="ptag dicht">Afgesloten</span>':'<span class="ptag">Open</span>'}</td>
  <td class="r" data-l="Bestellingen">${c.bestellingen||0}${c.offertes?` <span class="note">+${c.offertes} off.</span>`:''}</td><td class="r" data-l="Planken">${c.planken||0}</td><td class="r" data-l="Omzet">${E(c.omzet||0)}</td><td class="r ${(c.winst||0)<0?'neg':'pos'}" data-l="Winst">${E(c.winst||0)}</td>
  <td><div class="pacts">${act?'':`<button type="button" class="btn sm" data-p="${esc(p.id)}" data-pa="actief">Zet in winkel</button>`}<button type="button" class="btn sm" data-p="${esc(p.id)}" data-pa="naam">Naam</button>${act?'':p.status==='afgesloten'?`<button type="button" class="btn sm" data-p="${esc(p.id)}" data-pa="open2">Heropenen</button>`:`<button type="button" class="btn sm" data-p="${esc(p.id)}" data-pa="dicht">Afsluiten</button>`}${!act&&!heeft?`<button type="button" class="btn sm del" data-p="${esc(p.id)}" data-pa="del">Verwijderen</button>`:''}</div></td></tr>`}).join('');
 const tot=Object.values(PROJ_CIJFERS).reduce((a,c)=>({b:a.b+(c.bestellingen||0),o:a.o+(c.omzet||0),w:a.w+(c.winst||0),p:a.p+(c.planken||0)}),{b:0,o:0,w:0,p:0});
 $('#projtot').innerHTML=PROJ_LIJST.length>1?`<tr><td><b>Alle projecten</b></td><td></td><td class="r" data-l="Bestellingen"><b>${tot.b}</b></td><td class="r" data-l="Planken"><b>${tot.p}</b></td><td class="r" data-l="Omzet"><b>${E(tot.o)}</b></td><td class="r" data-l="Winst"><b>${E(tot.w)}</b></td><td></td></tr>`:'';
 $('#np_van').innerHTML=PROJ_LIJST.map(p=>`<option value="${esc(p.id)}" ${p.id===PROJ?'selected':''}>${esc(p.naam)}</option>`).join('')}
async function wisselProject(id){PROJ=id;try{localStorage.setItem('hh-ws-project',id)}catch(e){}ORD_OPEN.clear();ORD_ALL=false;ADM_ALL=false;KL_ALL=false;ORD_KLANT='';
 drawProjecten();await loadCfg();await laadVoorraad();kiesOrders()}
async function laadVoorraad(){try{const r=await fetch('/api/admin/settings'+PQ(),{cache:'no-store',headers:authH()});if(r.ok){const j=await r.json();
 if(typeof j.inkoop==='number'&&j.inkoop>=0)GH.KOSTEN.inkoop=j.inkoop;VR_OUD={ingekocht:Number.isInteger(j.ingekocht)?j.ingekocht:(PROJ===PROJ_EERSTE?GH.VOORRAAD.ingekocht:0),inkoop:GH.KOSTEN.inkoop};voorraad=VR_OUD.ingekocht;
 zetVoorraad(Array.isArray(j.artikelen)?j.artikelen:null);drawVoorraad();drawOpbouw();buildCfg();drawOrders()}}catch(e){}}
$('#proj').onchange=e=>wisselProject(e.target.value);
$('#projlist').addEventListener('click',async e=>{const b=e.target.closest('[data-pa]');if(!b)return;const id=b.dataset.p,a=b.dataset.pa,p=PROJ_LIJST.find(x=>x.id===id),msg=$('#np_msg');msg.textContent='';
 try{if(a==='open'){await wisselProject(id);$('#ws-winst').scrollIntoView({behavior:'smooth'});return}
  if(a==='actief'){if(!confirm(`${p.naam} in de winkel zetten? Nieuwe bestellingen komen dan in dit project en de winkel gebruikt de prijzen van dit project.`))return;await postJSON('/api/admin/projecten/'+id,{actief:true});msg.textContent=`${p.naam} staat nu in de winkel.`}
  if(a==='naam'){const n=(prompt('Nieuwe naam voor het project',p.naam)||'').trim();if(!n||n===p.naam)return;await postJSON('/api/admin/projecten/'+id,{naam:n})}
  if(a==='dicht')await postJSON('/api/admin/projecten/'+id,{status:'afgesloten'});
  if(a==='open2')await postJSON('/api/admin/projecten/'+id,{status:'open'});
  if(a==='del'){if(!confirm(`Project ${p.naam} verwijderen?`))return;const r=await fetch('/api/admin/projecten/'+id,{method:'DELETE',headers:authH()});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Verwijderen lukte niet.');if(PROJ===id)PROJ=''}
  await loadProjecten();if(a==='del'||a==='actief')await wisselProject(PROJ)}catch(er){msg.textContent=er.message}});
$('#npf').addEventListener('submit',async e=>{e.preventDefault();const msg=$('#np_msg'),naam=$('#np_naam').value.trim();if(!naam)return;
 try{const j=await postJSON('/api/admin/projecten',{naam,kopieVan:$('#np_van').value,start:$('#np_start').value||undefined});$('#np_naam').value='';msg.textContent=`Project ${j.project.naam} is gemaakt, met de prijzen en kosten van ${projNaam($('#np_van').value)}. Zet het in de winkel als nieuwe bestellingen erin moeten komen.`;
  await loadProjecten();await wisselProject(j.project.id)}catch(er){msg.textContent=er.message}});
$('#orders').addEventListener('change',async e=>{const s=e.target.closest('[data-k=proj]');if(!s)return;const o=orders[+s.dataset.o];if(!o)return;
 try{await postJSON('/api/admin/orders/'+encodeURIComponent(o.ref)+'/project',{project:s.value});o.project=s.value;showMsg(`Bestelling ${o.ref} staat nu bij ${projNaam(s.value)}.`);await loadProjecten();kiesOrders()}catch(er){showMsg(er.message)}});

/* ---------- start ---------- */
async function start(){const box=$('#orders');
 try{const r=await fetch('/api/admin/orders',{cache:'no-store',headers:authH()});
  if(r.status===401){const j=await r.json().catch(()=>({}));document.body.classList.add('locked');wwForm($('#login'),j.reden);return}
  if(!r.ok)throw new Error('server');
  ALLE=await r.json();document.body.classList.remove('locked');$('#login').innerHTML='';
  await loadProjecten();await loadCfg();await laadVoorraad();loadMail();loadBedrijf();loadDocs();kiesOrders();loadBezoek()}
 catch(e){document.body.classList.remove('locked');box.innerHTML='<p class="msg">De werkplaats laden lukte niet. Controleer je internetverbinding en ververs de pagina.</p>'}}
$('.wsnav').addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;e.preventDefault();$(a.getAttribute('href')).scrollIntoView({behavior:'smooth'})});
start();
}

document.addEventListener('click',e=>{if(e.target.id==='naarVr')toonVoorraad(true)});
