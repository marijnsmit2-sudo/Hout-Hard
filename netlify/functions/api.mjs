/* Server van Hout & Hart op Netlify.
   Alle adressen onder /api/ komen hier binnen. Bestellingen en instellingen staan in Netlify Blobs.

   Openbaar:
     GET  /api/health                       → { ok, betalen }
     POST /api/orders                       → nieuwe bestelling of offerteaanvraag
     GET  /api/adres?postcode=&huisnummer=  → straat en plaats (PDOK)
     POST /api/bezoek                       → anonieme bezoekersteller (geen cookies, geen IP)
   Werkplaats (wachtwoord in de omgevingsvariabele WERKPLAATS_WACHTWOORD):
     GET  /api/admin/orders                 → alle bestellingen
     POST /api/admin/orders/:ref/werk       → { werk: 'nieuw' | 'productie' | 'klaar' | 'afgeleverd' }
     POST /api/admin/orders/:ref/betaald    → { betaald: true | false }
     GET  /api/admin/settings               → voorraad { ingekocht, inkoop, artikelen? }
     POST /api/admin/settings {artikelen}   → voorraad per artikel (planken per soort en materialen)
     POST /api/admin/settings               → { ingekocht, inkoop }
     GET  /api/admin/config                 → { prijzen, kosten, laser }
     POST /api/admin/config                 → zelfde vorm; de inkoop gaat ook naar de voorraad
     GET  /api/admin/mail                   → staat het Gmail-app-wachtwoord klaar
     POST /api/admin/mail/test              → stuurt een testmail naar het eigen adres
     DELETE /api/admin/orders/:ref          → bestelling verwijderen
     POST /api/admin/orders/:ref/mail       → { onderwerp, tekst, factuur? } bericht aan de klant, eventueel met factuur als PDF
     POST /api/admin/orders/:ref/factuur    → factuurnummer toekennen
     GET  /api/admin/orders/:ref/factuur.pdf → de factuur als PDF
     GET/POST /api/admin/bedrijf            → bedrijfsgegevens voor de factuur
     GET  /api/admin/docs                   → documenten (posters, flyers, ...)
     PUT/GET /api/admin/docs/:id/deel/:n    → een stuk van een bestand (max 3 MB)
     POST/DELETE /api/admin/docs/:id        → beschrijving opslaan of bestand verwijderen
     POST/DELETE /api/admin/docs/mappen     → eigen map maken, hernoemen ({ naam, van }) of verwijderen
     GET  /api/admin/bezoek?dagen=30        → bezoekers per dag, pagina's, bronnen, apparaten
     GET  /api/admin/projecten              → projecten, het actieve project en cijfers per project
     POST /api/admin/projecten              → { naam, start?, kopieVan?, actief? } nieuw project
     POST /api/admin/projecten/:id          → { naam?, status?: 'open' | 'afgesloten', actief?: true }
     DELETE /api/admin/projecten/:id        → leeg project verwijderen
     POST /api/admin/orders/:ref/project    → { project } bestelling naar een ander project verplaatsen
     settings en config nemen ?project=<id>; zonder project geldt het actieve project
*/
import { getStore } from '@netlify/blobs';
import { timingSafeEqual, randomBytes } from 'node:crypto';
import GH from '../../public/shared.js';
import { factuurPDF, schoonBedrijf, STD_BEDRIJF } from '../lib/factuur.mjs';
import { verstuurMails, mailStatus, testMail, laatsteMails, klantBericht } from '../lib/mail.mjs';

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });
const fout = (msg, status = 400) => json({ error: msg }, status);

const orders = () => getStore({ name: 'orders', consistency: 'strong' });
const documenten = () => getStore({ name: 'documenten', consistency: 'strong' });
const instellingen = () => getStore({ name: 'instellingen', consistency: 'strong' });
const bezoekStore = () => getStore({ name: 'bezoek', consistency: 'strong' });

/* projecten (bijvoorbeeld Kerstmarkt 2026): elk project heeft eigen bestellingen, prijzen, kosten en voorraad.
   Het actieve project bepaalt de prijzen in de winkel en krijgt de nieuwe bestellingen.
   Het eerste project gebruikt de oude sleutels 'config' en 'voorraad', zodat bestaande gegevens blijven werken. */
const EERSTE = { id: 'kerst-2026', naam: 'Kerstmarkt 2026', start: '2026-11-01', status: 'open' };
const PROJECT_ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
async function projecten() {
  const p = await instellingen().get('projecten', { type: 'json' }).catch(() => null);
  if (p && Array.isArray(p.lijst) && p.lijst.length) return { lijst: p.lijst, actief: p.lijst.some(x => x.id === p.actief) ? p.actief : p.lijst[0].id };
  return { lijst: [EERSTE], actief: EERSTE.id };
}
const sleutel = (naam, pid) => (pid === EERSTE.id ? naam : `project/${pid}/${naam}`);
const projectVan = o => o.project || EERSTE.id;

/* instellingen van een project (prijzen, kosten, laser); de laserinstellingen gelden voor alle projecten.
   De inkoopprijs komt uit de voorraad als die nog niet in de kostenlijst is opgeslagen (oude opslag) */
async function laadConfig(pid) {
  const st = instellingen(), P = await projecten();
  if (!pid || !P.lijst.some(x => x.id === pid)) pid = P.actief;
  const [c, v, lz] = await Promise.all([st.get(sleutel('config', pid), { type: 'json' }), st.get(sleutel('voorraad', pid), { type: 'json' }), st.get('laser', { type: 'json' })]);
  const r = GH.schoon(lz ? { ...(c || {}), laser: lz } : (c || {}));
  const cfg = r.config || GH.schoon(c || {}).config || GH.standaard();
  if (!c && v && typeof v.inkoop === 'number') { const k = cfg.kosten.find(x => x.id === 'inkoop'); if (k) k.bedrag = v.inkoop; }
  GH.configure(cfg);
  GH.inkoopVorm(inkoopMap(v));
  return { cfg, voorraad: v || {}, pid };
}

/* voorraad per artikel: planken per soort en materialen om te maken en te versturen.
   ingekocht = alles wat binnen is (totaal), besteld = onderweg bij de leverancier.
   Wat al gemaakt of gereserveerd is rekent de werkplaats uit de bestellingen. */
const VERBRUIK = ['plank', 'olie', 'bestelling', 'verzonden', 'los'];
const getal = (x, max) => { const n = Math.round(+x * 100) / 100; return Number.isFinite(n) && n >= 0 && n <= max ? n : null; };
function inkoopMap(v) {
  const m = {};
  for (const a of (v && Array.isArray(v.artikelen) ? v.artikelen : [])) if (a.soort === 'plank' && a.prijs > 0) m[a.vorm] = a.prijs;
  return m;
}
function schoonArtikelen(l) {
  if (!Array.isArray(l) || l.length > 60) return { fout: 'Ongeldige voorraadlijst' };
  const uit = [], ids = new Set(), vormen = new Set();
  for (const a of l) {
    if (!a || typeof a !== 'object') return { fout: 'Ongeldige voorraadregel' };
    const id = String(a.id || ''); if (!/^[a-z0-9-]{1,40}$/.test(id) || ids.has(id)) return { fout: 'Ongeldige voorraadregel' }; ids.add(id);
    const soort = a.soort === 'plank' ? 'plank' : 'materiaal';
    const naam = tekst(a.naam, 40); if (!naam) return { fout: 'Elke voorraadregel heeft een naam nodig' };
    const r = { id, naam, soort, eenheid: tekst(a.eenheid, 12) || 'stuks', ingekocht: getal(a.ingekocht, 1e6), besteld: getal(a.besteld ?? 0, 1e6), prijs: getal(a.prijs ?? 0, 10000), min: getal(a.min ?? 0, 1e6) };
    if (soort === 'plank') {
      if (!GH.SHAPES[a.vorm] || GH.SHAPES[a.vorm].oud || vormen.has(a.vorm)) return { fout: 'Onbekende of dubbele plank in de voorraad' };
      vormen.add(a.vorm); r.vorm = a.vorm; r.verbruik = 'plank'; r.per = 1;
    } else { r.verbruik = VERBRUIK.includes(a.verbruik) ? a.verbruik : 'los'; r.per = getal(a.per ?? 0, 1000); }
    if ([r.ingekocht, r.besteld, r.prijs, r.min, r.per].some(x => x == null)) return { fout: `Ongeldig getal bij ${naam}` };
    uit.push(r);
  }
  return { artikelen: uit };
}

/* cijfers per project voor het overzicht: telt bestellingen, planken, omzet en winst met de kosten van dat project */
async function projectCijfers(lijst, P) {
  const uit = {};
  for (const p of P.lijst) {
    const eigen = lijst.filter(o => projectVan(o) === p.id), best = eigen.filter(o => o.status !== 'offerte' && o.offerte !== true);
    const { voorraad } = await laadConfig(p.id);
    let omzet = 0, winst = 0, planken = 0, betaald = 0;
    for (const o of best) { const w = GH.winst(o); omzet += +o.prijs || 0; winst += w.winst; planken += o.aantal || 1; if (o.status === 'betaald') betaald += +o.prijs || 0; }
    uit[p.id] = { bestellingen: best.length, offertes: eigen.length - best.length, planken, omzet: Math.round(omzet * 100) / 100, winst: Math.round(winst * 100) / 100, betaald: Math.round(betaald * 100) / 100, ingekocht: voorraad.ingekocht ?? null };
  }
  await laadConfig();
  return uit;
}
async function projectRoute(a, m, req) {
  const st = instellingen(), P = await projecten();
  const bewaar = () => st.setJSON('projecten', { lijst: P.lijst, actief: P.actief });
  if (a === 'projecten' && m === 'GET') {
    const lijst = await bestellingenLijst();
    return json({ ...P, eerste: EERSTE.id, cijfers: await projectCijfers(lijst, P) });
  }
  if (a === 'projecten' && m === 'POST') { // nieuw project; prijzen en kosten komen van het project 'kopieVan' (of het actieve)
    const b = await req.json().catch(() => ({}));
    const naam = tekst(b.naam, 60);
    if (!naam) return fout('Geef het project een naam');
    if (P.lijst.length >= 50) return fout('Maximaal 50 projecten');
    if (P.lijst.some(x => x.naam.toLowerCase() === naam.toLowerCase())) return fout('Er is al een project met deze naam');
    const basis = (naam.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project').slice(0, 30);
    let id = basis; for (let i = 2; P.lijst.some(x => x.id === id) || id.length < 2; i++) id = `${basis}-${i}`;
    const start = /^\d{4}-\d{2}-\d{2}$/.test(b.start || '') ? b.start : new Date().toISOString().slice(0, 10);
    const { cfg } = await laadConfig(P.lijst.some(x => x.id === b.kopieVan) ? b.kopieVan : P.actief);
    await st.setJSON(sleutel('config', id), cfg);
    await st.setJSON(sleutel('voorraad', id), { ingekocht: 0, inkoop: cfg.kosten.find(x => x.id === 'inkoop').bedrag });
    const p = { id, naam, start, status: 'open' };
    P.lijst.push(p);
    if (b.actief === true) P.actief = id;
    await bewaar(); await laadConfig();
    return json({ ok: true, project: p, ...P });
  }
  const x = a.match(/^projecten\/([a-z0-9-]{2,41})$/);
  if (!x) return null;
  const p = P.lijst.find(q => q.id === x[1]);
  if (!p) return fout('Project niet gevonden', 404);
  if (m === 'POST') { // naam, open/afgesloten of actief maken
    const b = await req.json().catch(() => ({}));
    if (b.naam != null) {
      const naam = tekst(b.naam, 60); if (!naam) return fout('Geef het project een naam');
      if (P.lijst.some(q => q !== p && q.naam.toLowerCase() === naam.toLowerCase())) return fout('Er is al een project met deze naam');
      p.naam = naam;
    }
    if (b.status != null) { if (!['open', 'afgesloten'].includes(b.status)) return fout('Ongeldige status'); p.status = b.status; }
    if (b.actief === true) { P.actief = p.id; p.status = 'open'; }
    if (p.id === P.actief && p.status === 'afgesloten') return fout('Het actieve project kun je niet afsluiten. Maak eerst een ander project actief.');
    await bewaar(); await laadConfig();
    return json({ ok: true, project: p, ...P });
  }
  if (m === 'DELETE') {
    if (p.id === P.actief) return fout('Het actieve project kun je niet verwijderen');
    if ((await bestellingenLijst()).some(o => projectVan(o) === p.id)) return fout('Dit project heeft bestellingen. Verplaats of verwijder die eerst.');
    P.lijst = P.lijst.filter(q => q !== p);
    if (p.id !== EERSTE.id) await Promise.all(['config', 'voorraad'].map(k => st.delete(sleutel(k, p.id)).catch(() => {})));
    await bewaar();
    return json({ ok: true, ...P });
  }
  return null;
}

/* facturen: doorlopend nummer per jaar (2026-001, 2026-002, ...) */
async function bedrijf() { return { ...STD_BEDRIJF, ...((await instellingen().get('bedrijf', { type: 'json' })) || {}) }; }
async function maakFactuur(o) {
  if (o.factuur && o.factuur.nummer) return o.factuur;
  const st = instellingen(), jaar = new Date().getFullYear();
  const t = (await st.get('factuurteller', { type: 'json' })) || {};
  const n = (t.jaar === jaar ? t.n : 0) + 1;
  await st.setJSON('factuurteller', { jaar, n });
  o.factuur = { nummer: `${jaar}-${String(n).padStart(3, '0')}`, datum: new Date().toISOString() };
  await orders().setJSON(o.ref, o);
  return o.factuur;
}

/* documenten in de werkplaats: per bestand een beschrijving (meta/<id>) en de inhoud in stukken
   van maximaal 3 MB (data/<id>/<n>), omdat Netlify per verzoek ongeveer 6 MB doorlaat */
const DOC_ID = /^d[a-z0-9]{10,20}$/, MAX_DELEN = 34; // 34 × 3 MB ≈ 100 MB
const MAPPEN = ['Posters', 'Flyers', 'Kraam en markt', "Foto's", 'Administratie', 'Overig'];
async function alleDocumenten() {
  const s = documenten();
  const { blobs } = await s.list({ prefix: 'meta/' });
  const l = (await Promise.all(blobs.map(b => s.get(b.key, { type: 'json' })))).filter(Boolean);
  return l.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
/* eigen mappen staan naast de vaste mappen in 'mappen' (lijst met namen) */
async function alleMappen(s) {
  const eigen = (await s.get('mappen', { type: 'json' }).catch(() => null)) || [];
  return { eigen, alle: [...MAPPEN, ...eigen.filter(n => !MAPPEN.includes(n))] };
}
async function documentRoute(a, m, req) {
  const s = documenten();
  if (a === 'docs' && m === 'GET') { const { alle, eigen } = await alleMappen(s); return json({ mappen: alle, eigen, vast: MAPPEN, docs: await alleDocumenten() }); }
  if (a === 'docs/mappen' && (m === 'POST' || m === 'DELETE')) {
    const b = await req.json().catch(() => ({}));
    const naam = tekst(b.naam, 40).replace(/[\/<>]/g, '').trim();
    if (!naam) return fout('Geef de map een naam');
    const { eigen, alle } = await alleMappen(s);
    if (m === 'POST' && b.van != null) { // eigen map hernoemen, bestanden verhuizen mee
      const i = eigen.indexOf(b.van); if (i < 0) return fout('Alleen eigen mappen kun je hernoemen', 404);
      if (alle.some(n => n !== b.van && n.toLowerCase() === naam.toLowerCase())) return fout('Deze map bestaat al');
      eigen[i] = naam;
      for (const d of await alleDocumenten()) if (d.map === b.van) await s.setJSON('meta/' + d.id, { ...d, map: naam });
    } else if (m === 'POST') {
      if (alle.some(n => n.toLowerCase() === naam.toLowerCase())) return fout('Deze map bestaat al');
      if (eigen.length >= 30) return fout('Maximaal 30 eigen mappen');
      eigen.push(naam);
    } else {
      if (MAPPEN.includes(naam)) return fout('Een vaste map kun je niet verwijderen');
      if ((await alleDocumenten()).some(d => d.map === naam)) return fout('De map is niet leeg. Verplaats of verwijder eerst de bestanden.');
      const i = eigen.indexOf(naam); if (i < 0) return fout('Map niet gevonden', 404);
      eigen.splice(i, 1);
    }
    await s.setJSON('mappen', eigen);
    return json({ ok: true, mappen: [...MAPPEN, ...eigen], eigen });
  }
  let x = a.match(/^docs\/(d[a-z0-9]{10,20})\/deel\/(\d{1,2})$/);
  if (x && m === 'PUT') {
    const n = +x[2]; if (n >= MAX_DELEN) return fout('Bestand te groot (maximaal 100 MB)');
    const buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 3_200_000) return fout('Ongeldig deel');
    await s.set(`data/${x[1]}/${n}`, buf);
    return json({ ok: true });
  }
  if (x && m === 'GET') {
    const buf = await s.get(`data/${x[1]}/${+x[2]}`, { type: 'arrayBuffer' });
    if (!buf) return fout('Niet gevonden', 404);
    return new Response(buf, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
  }
  x = a.match(/^docs\/(d[a-z0-9]{10,20})$/);
  if (x && m === 'POST') { // beschrijving opslaan of wijzigen (naam, map, notitie)
    const b = await req.json().catch(() => ({}));
    const oud = await s.get('meta/' + x[1], { type: 'json' });
    const naam = tekst(b.naam, 150) || (oud && oud.naam);
    if (!naam) return fout('Geef het bestand een naam');
    const map = (await alleMappen(s)).alle.includes(b.map) ? b.map : (oud && oud.map) || 'Overig';
    const d = oud ? { ...oud, naam, map, notitie: b.notitie != null ? tekst(b.notitie, 300) : oud.notitie } : (() => {
      const delen = Math.round(+b.delen), grootte = Math.round(+b.grootte);
      if (!(delen >= 1 && delen <= MAX_DELEN) || !(grootte > 0 && grootte <= MAX_DELEN * 3_000_000)) return null;
      const duim = typeof b.duim === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.duim) && b.duim.length < 60000 ? b.duim : '';
      return { id: x[1], naam, map, notitie: tekst(b.notitie, 300), type: tekst(b.type, 100), grootte, delen, duim, at: new Date().toISOString() };
    })();
    if (!d) return fout('Ongeldig bestand');
    if (!oud) { for (let i = 0; i < d.delen; i++) if (!(await s.getMetadata(`data/${x[1]}/${i}`).catch(() => null))) return fout('Het uploaden is niet compleet. Probeer het opnieuw.'); }
    await s.setJSON('meta/' + x[1], d);
    return json({ ok: true, doc: d });
  }
  if (x && m === 'DELETE') {
    const d = await s.get('meta/' + x[1], { type: 'json' });
    const { blobs } = await s.list({ prefix: `data/${x[1]}/` });
    await Promise.all([...blobs.map(b => s.delete(b.key)), s.delete('meta/' + x[1])]);
    return d || blobs.length ? json({ ok: true }) : fout('Niet gevonden', 404);
  }
  return null;
}

const MAX_BODY = 5_000_000; // Netlify accepteert tot ongeveer 6 MB per verzoek

/* geeft null als het wachtwoord klopt, anders de reden */
function adminFout(req) {
  const ww = (process.env.WERKPLAATS_WACHTWOORD || '').trim();
  if (!ww) return 'geen-wachtwoord'; // de variabele ontbreekt of de server ziet hem (nog) niet
  if (ww.length < 8) return 'te-kort';
  const h = req.headers.get('authorization') || '';
  const gegeven = (h.startsWith('Bearer ') ? h.slice(7) : '').trim();
  const a = Buffer.from(gegeven), b = Buffer.from(ww);
  return a.length === b.length && timingSafeEqual(a, b) ? null : 'fout';
}

const tekst = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const normPC = v => { const m = String(v || '').toUpperCase().replace(/\s+/g, '').match(/^([1-9][0-9]{3})([A-Z]{2})$/); return m ? m[1] + ' ' + m[2] : ''; };

function nu() {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Amsterdam' }));
  const p = v => String(v).padStart(2, '0');
  return { dag: `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`, at: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` };
}

async function nieuweBestelling(req) {
  const lengte = +(req.headers.get('content-length') || 0);
  if (lengte > MAX_BODY) return fout('Je ontwerp is te groot om te versturen. Gebruik een kleinere afbeelding.', 413);
  let b;
  try { const raw = await req.text(); if (raw.length > MAX_BODY) throw 0; b = JSON.parse(raw); }
  catch { return fout('Je ontwerp is te groot of onleesbaar. Probeer het opnieuw.'); }

  const d = b && b.design;
  const ongeldig = GH.validate(d);
  if (ongeldig) return fout(ongeldig);
  if (GH.SHAPES[d.shape].oud) return fout('Deze plankmaat is niet meer leverbaar. Kies een andere plank.');
  const aantal = Math.round(+b.aantal);
  if (!(aantal >= 1 && aantal <= GH.MAX_AANTAL)) return fout(`Kies een aantal tussen 1 en ${GH.MAX_AANTAL}.`);
  if (b.akkoord !== true) return fout('Ga akkoord met de algemene voorwaarden om te bestellen.');
  const levering = b.levering === 'afhalen' ? 'afhalen' : 'verzenden';
  const naam = tekst(b.naam, 100), mail = tekst(b.mail, 120), opm = tekst(b.opm, 500);
  if (!naam) return fout('Vul je naam of bedrijf in.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return fout('Vul een geldig e-mailadres in.');
  let adres = '';
  if (levering === 'verzenden') {
    adres = tekst(b.adres, 200);
    const m = adres.match(/([1-9][0-9]{3} ?[A-Za-z]{2})/);
    if (!adres || !m || !normPC(m[1])) return fout('Vul een volledig bezorgadres in.');
  }

  const { pid } = await laadConfig();
  // de prijs rekent de server zelf uit, zodat een klant die niet kan aanpassen
  const t = GH.totaal(d, aantal, levering);
  const { dag, at } = nu();
  const ref = 'GR-' + dag + '-' + randomBytes(3).toString('hex').toUpperCase();
  const o = {
    ref, at, levering, aantal, naam, mail, adres, opm,
    prijsStuk: t.stuk, korting: t.korting, verzendkosten: t.verzend, prijs: t.totaal, offerte: t.offerte,
    status: t.offerte ? 'offerte' : 'onbetaald',
    werk: 'nieuw',
    project: pid,
    akkoord: { voorwaarden: '2026-12-08', at },
    design: d,
  };
  await orders().setJSON(ref, o);
  // voorbeeldfoto van de plank voor in de mail (alleen JPG, niet bewaard bij de bestelling)
  const vb = typeof b.voorbeeld === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.voorbeeld) && b.voorbeeld.length < 900_000
    ? Buffer.from(b.voorbeeld.slice(23), 'base64') : null;
  const bevestigd = await verstuurMails(o, new URL(req.url).origin, vb);
  return json({ ok: true, ref, offerte: t.offerte, prijs: t.totaal, bevestigd });
}

/* bezoekersteller: anoniem en zonder cookies. Per bezoek bewaren we alleen pagina, soort gebeurtenis,
   uur, soort apparaat en de site waar iemand vandaan kwam (alleen de domeinnaam). Geen IP-adres, geen browsergegevens.
   Elk bezoek is een los klein bestand (hit/<dag>/...); oude dagen worden samengevat in dag/<dag>. */
const BOTS = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|node-fetch/i;
const SOORT = ['view', 'start', 'form', 'bestel'];
async function telBezoek(req) {
  if (BOTS.test(req.headers.get('user-agent') || '')) return new Response(null, { status: 204 });
  let b; try { const t = await req.text(); if (t.length > 600) throw 0; b = JSON.parse(t); } catch { return new Response(null, { status: 204 }); }
  const soort = SOORT.includes(b.t) ? b.t : null;
  if (!soort) return new Response(null, { status: 204 });
  const pagina = /^[a-z-]{1,24}$/.test(b.p || '') ? b.p : 'home';
  const bron = typeof b.r === 'string' ? b.r.toLowerCase().replace(/^www\./, '').slice(0, 60) : '';
  const hit = {
    t: soort, p: pagina, n: b.n === true ? 1 : 0,
    r: /^[a-z0-9.-]+\.[a-z]{2,}$/.test(bron) ? bron : '',
    b: /^[a-z0-9_-]{1,30}$/i.test(b.b || '') ? String(b.b).toLowerCase() : '',
    d: ['mobiel', 'tablet', 'computer'].includes(b.d) ? b.d : 'computer',
  };
  const { dag, at } = nu();
  hit.u = +at.slice(11, 13);
  await bezoekStore().setJSON(`hit/${dag}/${randomBytes(6).toString('hex')}`, hit);
  return new Response(null, { status: 204 });
}
const leegDag = () => ({ bezoeken: 0, weergaven: 0, start: 0, form: 0, bestel: 0, paginas: {}, bronnen: {}, apparaten: {}, uren: Array(24).fill(0) });
function telOp(s, h) {
  const plus = (o, k) => { o[k] = (o[k] || 0) + 1; };
  if (h.t === 'view') { s.weergaven++; plus(s.paginas, h.p); if (h.n) { s.bezoeken++; plus(s.bronnen, h.b ? 'campagne: ' + h.b : h.r || 'direct'); plus(s.apparaten, h.d); s.uren[h.u] = (s.uren[h.u] || 0) + 1; } }
  else s[h.t]++;
}
async function bezoekDag(st, dag, vandaag) {
  if (dag !== vandaag) { const s = await st.get(`dag/${dag}`, { type: 'json' }).catch(() => null); if (s) return s; }
  const { blobs } = await st.list({ prefix: `hit/${dag}/` });
  const s = leegDag();
  for (const h of await Promise.all(blobs.map(x => st.get(x.key, { type: 'json' }).catch(() => null)))) if (h) telOp(s, h);
  if (dag < vandaag && blobs.length) { await st.setJSON(`dag/${dag}`, s); await Promise.all(blobs.map(x => st.delete(x.key).catch(() => {}))); }
  return s;
}
async function bezoekOverzicht(url) {
  const n = Math.min(366, Math.max(1, Math.round(+url.searchParams.get('dagen') || 30)));
  const st = bezoekStore(), { dag: vandaag } = nu(), dagen = [];
  const d0 = new Date(Date.UTC(+vandaag.slice(0, 4), +vandaag.slice(4, 6) - 1, +vandaag.slice(6, 8)));
  for (let i = n - 1; i >= 0; i--) { const d = new Date(d0 - i * 864e5); dagen.push(d.toISOString().slice(0, 10).replace(/-/g, '')); }
  const per = await Promise.all(dagen.map(d => bezoekDag(st, d, vandaag)));
  const tot = leegDag();
  per.forEach(s => {
    for (const k of ['bezoeken', 'weergaven', 'start', 'form', 'bestel']) tot[k] += s[k] || 0;
    for (const k of ['paginas', 'bronnen', 'apparaten']) for (const [a, v] of Object.entries(s[k] || {})) tot[k][a] = (tot[k][a] || 0) + v;
    (s.uren || []).forEach((v, i) => { tot.uren[i] += v || 0; });
  });
  return json({ dagen: dagen.map((d, i) => ({ dag: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, bezoeken: per[i].bezoeken, weergaven: per[i].weergaven, start: per[i].start, form: per[i].form, bestel: per[i].bestel })), totaal: tot });
}

async function zoekAdres(url) {
  const pc = String(url.searchParams.get('postcode') || '').toUpperCase().replace(/\s+/g, '');
  const nr = String(url.searchParams.get('huisnummer') || '');
  if (!/^[1-9][0-9]{3}[A-Z]{2}$/.test(pc) || !/^[1-9][0-9]{0,4}$/.test(nr)) return fout('Ongeldige postcode of huisnummer');
  const q = `postcode:${pc} and huisnummer:${nr}`;
  try {
    const r = await fetch('https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?fq=type:adres&rows=1&fl=straatnaam,woonplaatsnaam&q=' + encodeURIComponent(q));
    if (!r.ok) return fout('Adres zoeken lukt nu niet', 502);
    const j = await r.json();
    const doc = j && j.response && j.response.docs && j.response.docs[0];
    if (!doc) return fout('Niet gevonden', 404);
    return json({ straat: doc.straatnaam || '', plaats: doc.woonplaatsnaam || '' }, 200, { 'Cache-Control': 'public, max-age=86400' });
  } catch { return fout('Adres zoeken lukt nu niet', 502); }
}

async function bestellingenLijst() {
  const s = orders();
  const { blobs } = await s.list();
  const lijst = (await Promise.all(blobs.map(x => s.get(x.key, { type: 'json' })))).filter(Boolean);
  lijst.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  for (const o of lijst) o.project = projectVan(o);
  return lijst;
}
async function alleBestellingen() { return json(await bestellingenLijst()); }

/* werkstatus: nieuw → in productie → klaar → afgeleverd (opgehaald of verzonden); 'gegraveerd' was de oude naam voor klaar */
const WERK = ['nieuw', 'productie', 'klaar', 'afgeleverd'];
async function wijzig(ref, fn) {
  const s = orders();
  const o = await s.get(ref, { type: 'json' });
  if (!o) return fout('Bestelling niet gevonden', 404);
  const uit = fn(o);
  if (uit instanceof Response) return uit;
  await s.setJSON(ref, o);
  return json({ ref, werk: o.werk, werkOp: o.werkOp || {}, status: o.status, betaalwijze: o.betaalwijze || '', betaaldOp: o.betaaldOp || '' });
}

export default async (req) => {
  const url = new URL(req.url);
  const pad = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
  const m = req.method;

  try {
    if (pad === 'health' && m === 'GET') { const { cfg } = await laadConfig(); return json({ ok: true, betalen: false, prijzen: cfg.prijzen }); }
    if (pad === 'orders' && m === 'POST') return await nieuweBestelling(req);
    if (pad === 'adres' && m === 'GET') return await zoekAdres(url);
    if (pad === 'bezoek' && m === 'POST') return await telBezoek(req);

    if (pad.startsWith('admin/')) {
      const af = adminFout(req);
      if (af) return json({ error: 'Wachtwoord nodig', reden: af }, 401);
      const a = pad.slice(6);
      if (a === 'orders' && m === 'GET') return await alleBestellingen();
      const pq = url.searchParams.get('project') || '';
      if (a === 'bezoek' && m === 'GET') return await bezoekOverzicht(url);
      if (a.startsWith('projecten')) { const r = await projectRoute(a, m, req); if (r) return r; }
      const px = a.match(/^orders\/(GR-[0-9]{8}-[0-9A-Z]{4,8})\/project$/);
      if (px && m === 'POST') {
        const b = await req.json().catch(() => ({}));
        if (!(await projecten()).lijst.some(q => q.id === b.project)) return fout('Project niet gevonden', 404);
        return await wijzig(px[1], o => { o.project = b.project; });
      }
      if (a === 'settings' && m === 'GET') {
        const { voorraad } = await laadConfig(pq);
        const inkoop = GH.KOSTEN.inkoop; await laadConfig();
        return json({ ...voorraad, inkoop });
      }
      if (a === 'settings' && m === 'POST') {
        const b = await req.json().catch(() => ({}));
        if (b.artikelen !== undefined) { // voorraad per artikel; het totaal aan planken blijft ook bewaard voor het projectoverzicht
          const r = schoonArtikelen(b.artikelen); if (r.fout) return fout(r.fout);
          const { voorraad, pid } = await laadConfig(pq);
          const ingekocht = Math.round(r.artikelen.filter(a => a.soort === 'plank').reduce((s, a) => s + a.ingekocht, 0));
          await instellingen().setJSON(sleutel('voorraad', pid), { ...voorraad, ingekocht, artikelen: r.artikelen });
          await laadConfig();
          return json({ ok: true, artikelen: r.artikelen, ingekocht });
        }
        const n = Math.round(+b.ingekocht), p = Math.round(+b.inkoop * 100) / 100;
        if (!(n >= 0 && n <= 100000) || !(p >= 0 && p <= 1000)) return fout('Ongeldige voorraad');
        const { cfg, pid } = await laadConfig(pq);
        cfg.kosten.find(x => x.id === 'inkoop').bedrag = p;
        await instellingen().setJSON(sleutel('config', pid), cfg);
        const { voorraad: oud } = await laadConfig(pq);
        await instellingen().setJSON(sleutel('voorraad', pid), { ...oud, ingekocht: n, inkoop: p });
        await laadConfig();
        return json({ ok: true });
      }
      if (a === 'config' && m === 'GET') { const { cfg } = await laadConfig(pq); await laadConfig(); return json({ ...cfg, standaard: GH.standaard() }); }
      if (a === 'config' && m === 'POST') {
        const b = await req.json().catch(() => null);
        const r = GH.schoon(b);
        if (r.fout) return fout(r.fout);
        const { voorraad, pid } = await laadConfig(pq);
        await instellingen().setJSON(sleutel('config', pid), r.config);
        await instellingen().setJSON('laser', r.config.laser);
        const p = r.config.kosten.find(x => x.id === 'inkoop').bedrag;
        await instellingen().setJSON(sleutel('voorraad', pid), { ...voorraad, ingekocht: Number.isInteger(voorraad.ingekocht) ? voorraad.ingekocht : (pid === EERSTE.id ? GH.VOORRAAD.ingekocht : 0), inkoop: p });
        await laadConfig();
        return json({ ok: true, config: r.config });
      }
      if (a === 'mail' && m === 'GET') return json({ ...mailStatus(), log: await laatsteMails().catch(() => []) });
      if (a === 'mail/test' && m === 'POST') return json(await testMail());
      const del = a.match(/^orders\/(GR-[0-9]{8}-[0-9A-Z]{4,8})$/);
      if (del && m === 'DELETE') {
        const s = orders();
        if (!(await s.get(del[1], { type: 'json' }))) return fout('Bestelling niet gevonden', 404);
        await s.delete(del[1]);
        return json({ ok: true });
      }
      const fx = a.match(/^orders\/(GR-[0-9]{8}-[0-9A-Z]{4,8})\/(factuur|factuur\.pdf)$/);
      if (fx) {
        const o = await orders().get(fx[1], { type: 'json' });
        if (!o) return fout('Bestelling niet gevonden', 404);
        if (o.status === 'offerte') return fout('Voor een offerteaanvraag kun je nog geen factuur maken.');
        if (fx[2] === 'factuur' && m === 'POST') return json({ ok: true, factuur: await maakFactuur(o) });
        if (fx[2] === 'factuur.pdf' && m === 'GET') {
          if (!o.factuur) return fout('Maak eerst de factuur.', 404);
          const pdf = await factuurPDF(o, await bedrijf());
          return new Response(pdf, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="Factuur-${o.factuur.nummer}.pdf"`, 'Cache-Control': 'no-store' } });
        }
      }
      if (a.startsWith('docs')) { const r = await documentRoute(a, m, req); if (r) return r; }
      if (a === 'bedrijf' && m === 'GET') return json(await bedrijf());
      if (a === 'bedrijf' && m === 'POST') {
        const r = schoonBedrijf(await req.json().catch(() => null));
        if (r.fout) return fout(r.fout);
        await instellingen().setJSON('bedrijf', r.bedrijf);
        return json({ ok: true, bedrijf: r.bedrijf });
      }
      const mx = a.match(/^orders\/(GR-[0-9]{8}-[0-9A-Z]{4,8})\/mail$/);
      if (mx && m === 'POST') {
        const b = await req.json().catch(() => ({}));
        const onderwerp = tekst(b.onderwerp, 150), inhoud = typeof b.tekst === 'string' ? b.tekst.trim().slice(0, 5000) : '';
        if (!onderwerp || !inhoud) return fout('Vul een onderwerp en een bericht in.');
        const o = await orders().get(mx[1], { type: 'json' });
        if (!o) return fout('Bestelling niet gevonden', 404);
        if (!b.factuur) return json(await klantBericht(o, onderwerp, inhoud, new URL(req.url).origin));
        if (o.status === 'offerte') return fout('Voor een offerteaanvraag kun je nog geen factuur maken.');
        const f = await maakFactuur(o);
        const pdf = await factuurPDF(o, await bedrijf());
        const r = await klantBericht(o, onderwerp, inhoud, new URL(req.url).origin, [{ filename: `Factuur-${f.nummer}.pdf`, content: pdf, contentType: 'application/pdf' }]);
        if (r.ok) { o.factuur.verzondenOp = new Date().toISOString(); o.factuur.verzondenAan = o.mail; await orders().setJSON(o.ref, o); }
        return json({ ...r, factuur: o.factuur });
      }
      let x = a.match(/^orders\/(GR-[0-9]{8}-[0-9A-Z]{4,8})\/(werk|betaald)$/);
      if (x && m === 'POST') {
        const b = await req.json().catch(() => ({}));
        if (x[2] === 'werk') return await wijzig(x[1], o => {
          const w = b.werk === 'gegraveerd' ? 'klaar' : b.werk;
          if (!WERK.includes(w)) return fout('Ongeldige status');
          o.werk = w; o.werkOp = { ...(o.werkOp || {}), [w]: new Date().toISOString() };
        });
        const WIJZEN = ['contant', 'pin', 'overboeking', 'betaalverzoek'];
        return await wijzig(x[1], o => {
          if (o.status === 'offerte') return fout('Een offerteaanvraag heeft nog geen betaling.');
          const wasBetaald = o.status === 'betaald';
          o.status = b.betaald ? 'betaald' : 'onbetaald';
          o.betaalwijze = b.betaald ? (WIJZEN.includes(b.wijze) ? b.wijze : o.betaalwijze || '') : '';
          o.betaaldOp = b.betaald ? (wasBetaald && o.betaaldOp ? o.betaaldOp : new Date().toISOString()) : '';
        });
      }
    }
    return fout('Niet gevonden', 404);
  } catch (e) {
    console.error(e);
    return fout('Er ging iets mis op de server. Probeer het later opnieuw.', 500);
  }
};

export const config = { path: '/api/*' };
