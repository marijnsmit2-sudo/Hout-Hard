/* E-mails bij een nieuwe bestelling, verstuurd via Gmail.
   1. een melding naar Hout & Hart
   2. een bevestiging naar de klant, in de stijl van de website

   Nodig bij Netlify (Environment variables):
     GMAIL_APP_PASSWORD  het app-wachtwoord van het Gmail-account (16 letters)
     GMAIL_USER          optioneel, standaard houtenhart.info@gmail.com
   Zonder app-wachtwoord worden er geen mails verstuurd; de bestelling gaat altijd door. */
import nodemailer from 'nodemailer';
import { getStore } from '@netlify/blobs';
import GH from '../../public/shared.js';

const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GROEN = '#123826', ROOD = '#c4162a', GOUD = '#d8a537', INKT = '#13231a', MUT = '#526257', LICHT = '#f2f7f3', LIJN = '#d3e0d7';
const FONT = "Inter,'Segoe UI',Helvetica,Arial,sans-serif";
const KOP = "'Helvetica Neue',Helvetica,Arial,sans-serif";
const SITE = 'https://houtenhart.netlify.app';

/* de basis van elke mail: groene kop met logo, witte kaart, rustige voet met contactgegevens */
function opmaak({ titel, intro, inhoud, voorvertoning, kenmerk = '', site = SITE }) {
  return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${h(titel)}</title></head>
<body style="margin:0;padding:0;background:${LICHT};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${h(voorvertoning || intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${LICHT}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="background:${GROEN};border-radius:16px 16px 0 0;padding:24px 32px;border-bottom:3px solid ${GOUD}">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td style="font:700 22px ${KOP};color:#ffffff;letter-spacing:-.01em;white-space:nowrap;padding-right:12px"><span style="color:${GOUD}">&#9733;</span>&nbsp;Hout &amp; Hart</td>
  ${kenmerk ? `<td align="right" style="font:13px ${FONT};color:#cfe0d4">${kenmerk}</td>` : ''}
 </tr></table>
</td></tr>
<tr><td style="background:#ffffff;padding:36px 32px 32px;border-left:1px solid ${LIJN};border-right:1px solid ${LIJN}">
 <h1 style="margin:0 0 12px;font:700 26px/1.25 ${KOP};color:${INKT};letter-spacing:-.01em">${titel}</h1>
 <p style="margin:0 0 28px;font:16px/1.6 ${FONT};color:${MUT}">${intro}</p>
 ${inhoud}
</td></tr>
<tr><td style="background:#ffffff;border:1px solid ${LIJN};border-top:0;border-radius:0 0 16px 16px;padding:0 32px 26px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid ${LIJN};padding-top:20px;font:13px/1.7 ${FONT};color:${MUT}">
  <b style="color:${INKT}">Hout &amp; Hart</b> · Kerstrelatiegeschenken van Nederlands beukenhout<br>
  Een schoolproject van studenten van ROC Twente<br>
  <a href="mailto:houtenhart.info@gmail.com" style="color:${GROEN}">houtenhart.info@gmail.com</a> · <a href="tel:+31644807356" style="color:${GROEN}">06 44 80 73 56</a> · <a href="${h(site)}" style="color:${GROEN}">houtenhart.netlify.app</a>
 </td></tr></table>
</td></tr>
</table></td></tr></table></body></html>`;
}

const kopje = t => `<div style="margin:30px 0 10px;font:700 13px ${FONT};color:${MUT};text-transform:uppercase;letter-spacing:.08em">${t}</div>`;
const rij = (a, b, extra = '') => `<tr><td style="padding:10px 0;border-top:1px solid ${LIJN};font:15px/1.5 ${FONT};color:${MUT};vertical-align:top;width:42%">${a}</td><td style="padding:10px 0;border-top:1px solid ${LIJN};font:15px/1.5 ${FONT};color:${INKT};text-align:right;vertical-align:top${extra}">${b}</td></tr>`;
const knop = (href, tekst) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 4px"><tr><td style="background:${ROOD};border-radius:10px"><a href="${h(href)}" style="display:inline-block;padding:13px 24px;font:700 15px ${FONT};color:#ffffff;text-decoration:none">${tekst}</a></td></tr></table>`;
const kader = (kop, tekst) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px"><tr><td style="background:${LICHT};border-radius:12px;padding:16px 20px;border-left:4px solid ${GOUD}"><div style="font:700 15px ${FONT};color:${INKT};margin-bottom:4px">${kop}</div><div style="font:15px/1.6 ${FONT};color:${MUT}">${tekst}</div></td></tr></table>`;
/* genummerde stappen: wat er na de bestelling gebeurt */
const stappen = l => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${l.map(([kop, tekst], i) => `<tr>
 <td style="width:40px;padding:0 0 16px;vertical-align:top"><div style="width:28px;height:28px;line-height:28px;border-radius:14px;background:${GROEN};color:#ffffff;text-align:center;font:700 14px/28px ${FONT}">${i + 1}</div></td>
 <td style="padding:3px 0 16px;vertical-align:top;font:15px/1.6 ${FONT};color:${MUT}"><b style="color:${INKT}">${kop}</b><br>${tekst}</td></tr>`).join('')}</table>`;

function overzicht(o) {
  const sh = GH.SHAPES[o.design.shape], E = GH.euro;
  const teksten = o.design.items.filter(i => i.type === 'text').map(i => h(i.text)).join('<br>');
  const logo = o.design.items.some(i => i.type === 'image');
  const btw = Math.round((o.prijs - o.prijs / (1 + GH.BTW)) * 100) / 100;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${rij('Plank', `${h(sh.n)} met handvat<br><span style="color:${MUT};font-size:14px">Nederlands beukenhout${o.design.olie ? ', extra in olie' : ''}</span>`)}
${teksten ? rij('Tekst op de plank', teksten) : ''}
${logo ? rij('Logo of afbeelding', 'Ja') : ''}
${rij('Levering', o.levering === 'afhalen' ? 'Afhalen op school (ROC Twente)' : h(o.adres))}
${o.offerte ? rij('Aantal', `${o.aantal} planken`) + rij('Prijs', 'In overleg') :
  rij(`${o.aantal} × ${E(o.prijsStuk)}`, E(Math.round(o.aantal * o.prijsStuk * 100) / 100))
  + (o.korting ? rij('Staffelkorting', '− ' + E(o.korting), `;color:${ROOD}`) : '')
  + rij('Verzendkosten', o.verzendkosten ? E(o.verzendkosten) : 'Gratis')}
${o.offerte ? '' : `<tr><td style="padding:14px 0 0;border-top:2px solid ${INKT};font:700 16px ${FONT};color:${INKT}">Totaal</td><td style="padding:14px 0 0;border-top:2px solid ${INKT};font:700 22px ${KOP};color:${INKT};text-align:right">${E(o.prijs)}</td></tr>
<tr><td></td><td style="padding:4px 0 0;font:13px ${FONT};color:${MUT};text-align:right">inclusief ${E(btw)} btw (21%)</td></tr>`}
</table>`;
}

const datum = at => { const m = String(at || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'][+m[2] - 1]} ${m[1]}` : ''; };

/* foto van de bestelde plank, als ingebedde bijlage (cid) */
const foto = (o, kop) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px"><tr><td align="center" style="background:${LICHT};border-radius:14px;padding:22px 18px 16px">
 <img src="cid:plank@houtenhart" width="460" alt="${h(kop)}" style="display:block;width:100%;max-width:460px;height:auto;border:0;margin:0 auto">
 <div style="margin-top:10px;font:13px ${FONT};color:${MUT}">${h(kop)}</div></td></tr></table>`;

export function klantMail(o, origin = SITE, metFoto = false) {
  const eerste = h(String(o.naam).split(' ')[0]), afh = o.levering === 'afhalen';
  const volgende = o.offerte
    ? [['Offerte', 'Bij 30 of meer planken maken we samen een prijsafspraak. Binnen twee werkdagen sturen we je een voorstel met prijs en levertijd.'],
       ['Akkoord', 'Pas als je akkoord gaat, gaan we graveren. Je betaalt nu nog niets.'],
       ['Graveren en ' + (afh ? 'ophalen' : 'verzenden'), afh ? 'Je haalt je planken op bij ROC Twente.' : 'We versturen je planken naar het adres hierboven.']]
    : [['Betalen', 'Je hebt nog niets betaald. We sturen je binnenkort een betaalverzoek' + (afh ? ', of je betaalt bij het afhalen op school.' : '.')],
       ['Graveren', 'We graveren je ontwerp met de laser in Nederlands beukenhout.'],
       [afh ? 'Ophalen' : 'Verzenden', afh ? 'Je haalt je planken gratis op bij ROC Twente, bijvoorbeeld op de kerstmarkt van donderdag 10 december. We laten je weten wanneer ze klaar zijn.' : 'We versturen je planken binnen 5 werkdagen naar het adres hierboven.']];
  return {
    subject: o.offerte ? `Je offerteaanvraag ${o.ref} bij Hout & Hart` : `Bevestiging van je bestelling ${o.ref} bij Hout & Hart`,
    html: opmaak({
      site: origin,
      kenmerk: `${o.offerte ? 'Offerteaanvraag' : 'Bestelling'}<br><b style="color:#ffffff;white-space:nowrap">${h(o.ref)}</b><br>${h(datum(o.at))}`,
      titel: o.offerte ? `Bedankt voor je aanvraag, ${eerste}` : `Bedankt voor je bestelling, ${eerste}`,
      intro: o.offerte ? 'We hebben je offerteaanvraag goed ontvangen. Hieronder vind je een overzicht van je aanvraag.' : 'We hebben je bestelling goed ontvangen. Hieronder vind je een overzicht; bewaar deze e-mail als bevestiging.',
      voorvertoning: o.offerte ? `Offerteaanvraag ${o.ref} ontvangen` : `Bestelling ${o.ref} ontvangen: ${o.aantal} × ${GH.SHAPES[o.design.shape].kort}, ${GH.euro(o.prijs)}`,
      inhoud: (metFoto ? foto(o, 'Jouw ontwerp op ' + GH.SHAPES[o.design.shape].n.replace(/^R/, 'r') + (o.design.olie ? ', extra in olie' : '')) : '') + kopje('Je ' + (o.offerte ? 'aanvraag' : 'bestelling')) + overzicht(o) + kopje('Wat gebeurt er nu?') + stappen(volgende)
        + kader('Geen bedenktijd, wel annuleren', 'Je plank wordt gemaakt met jouw eigen gravure. Daarom geldt er geen herroepingsrecht van 14 dagen (artikel 6:230p Burgerlijk Wetboek). Zolang we nog niet zijn begonnen met graveren, kun je kosteloos annuleren: beantwoord dan deze e-mail.')
        + `<p style="margin:18px 0 0;font:14px/1.6 ${FONT};color:${MUT}">Op je bestelling zijn onze <a href="${h(origin)}/#voorwaarden" style="color:${GROEN}">algemene voorwaarden</a> van toepassing. Lees ook onze <a href="${h(origin)}/#privacy" style="color:${GROEN}">privacyverklaring</a>.</p>`
        + `<p style="margin:12px 0 0;font:15px/1.6 ${FONT};color:${MUT}">Vragen of iets aanpassen? Beantwoord deze e-mail en vermeld je bestelnummer.</p>
<p style="margin:22px 0 0;font:15px/1.6 ${FONT};color:${MUT}">Met vriendelijke groet en fijne feestdagen,<br><b style="color:${INKT}">Team Hout &amp; Hart</b></p>`,
    }),
  };
}

export function teamMail(o, origin, metFoto = false) {
  return {
    subject: `${o.offerte ? 'Offerteaanvraag' : 'Nieuwe bestelling'} ${o.ref}: ${o.aantal} × ${GH.SHAPES[o.design.shape].kort} voor ${o.naam}`,
    html: opmaak({
      site: origin,
      kenmerk: `<b style="color:#ffffff;white-space:nowrap">${h(o.ref)}</b><br>${h(o.at)}`,
      titel: o.offerte ? 'Nieuwe offerteaanvraag' : 'Nieuwe bestelling',
      intro: `${h(o.naam)} · <a href="mailto:${h(o.mail)}" style="color:${ROOD}">${h(o.mail)}</a>`,
      inhoud: (metFoto ? foto(o, 'Ontwerp van ' + o.naam) : '') + overzicht(o) + (o.opm ? kader('Opmerking van de klant', h(o.opm)) : '') + knop(origin + '/#werkplaats', 'Open de werkplaats') +
        `<p style="margin:10px 0 0;font:13px ${FONT};color:${MUT}">In de werkplaats zie je het ontwerp en download je het laserbestand. Beantwoord deze e-mail om de klant te mailen.</p>`,
    }),
  };
}

/* logboek van verstuurde mails voor de werkplaats (zonder de inhoud van de mail) */
const logboek = () => getStore({ name: 'maillog', consistency: 'strong' });
async function log(soort, aan, onderwerp, ref, fout) {
  try {
    const at = new Date().toISOString();
    await logboek().setJSON(at.replace(/[^0-9]/g, '') + '-' + Math.random().toString(36).slice(2, 6), { at, soort, aan, onderwerp, ref: ref || '', ok: !fout, fout: fout ? String(fout).slice(0, 200) : '' });
  } catch (e) { console.error('Mail-logboek schrijven mislukt', e && e.message); }
}
export async function laatsteMails(n = 25) {
  const s = logboek();
  const { blobs } = await s.list();
  const keys = blobs.map(b => b.key).sort().reverse().slice(0, n);
  return (await Promise.all(keys.map(k => s.get(k, { type: 'json' })))).filter(Boolean);
}
function transport() {
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  if (!pass) return null;
  const user = (process.env.GMAIL_USER || 'houtenhart.info@gmail.com').trim();
  return { user, t: nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 7000 }) };
}

/* verstuurt beide mails; geeft terug of de klant een bevestiging kreeg */
export async function verstuurMails(o, origin, voorbeeld = null) {
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  if (!pass) return false;
  const user = (process.env.GMAIL_USER || 'houtenhart.info@gmail.com').trim();
  const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 7000 });
  const van = { name: 'Hout & Hart', address: user };
  const k = klantMail(o, origin, !!voorbeeld), w = teamMail(o, origin, !!voorbeeld);
  const bijlage = voorbeeld ? [{ filename: `plank-${o.ref}.jpg`, content: voorbeeld, contentType: 'image/jpeg', cid: 'plank@houtenhart' }] : [];
  const alles = Promise.allSettled([
    t.sendMail({ from: van, to: o.mail, replyTo: user, subject: k.subject, html: k.html, attachments: bijlage }),
    t.sendMail({ from: van, to: user, replyTo: o.mail, subject: w.subject, html: w.html, attachments: bijlage }),
  ]);
  const uit = await Promise.race([alles, new Promise(r => setTimeout(() => r(null), 8000))]);
  if (!uit) { console.error('E-mail versturen duurde te lang'); await Promise.all([log('Bevestiging', o.mail, k.subject, o.ref, 'Duurde te lang'), log('Melding team', user, w.subject, o.ref, 'Duurde te lang')]); return false; }
  uit.forEach((x, i) => { if (x.status === 'rejected') console.error('E-mail versturen mislukt', i ? 'team' : 'klant', x.reason && x.reason.message); });
  await Promise.all([log('Bevestiging', o.mail, k.subject, o.ref, uit[0].status === 'rejected' && (uit[0].reason && uit[0].reason.message || 'mislukt')),
    log('Melding team', user, w.subject, o.ref, uit[1].status === 'rejected' && (uit[1].reason && uit[1].reason.message || 'mislukt'))]);
  return uit[0].status === 'fulfilled';
}

/* status voor de werkplaats: is het wachtwoord ingesteld (zonder het te tonen) */
export function mailStatus() {
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  return { ingesteld: !!pass, lengteOk: pass.length === 16, account: (process.env.GMAIL_USER || 'houtenhart.info@gmail.com').trim() };
}

/* stuurt een testmail naar het eigen Gmail-adres; geeft { ok } of { ok:false, uitleg } in gewone taal */
export async function testMail() {
  const st = mailStatus();
  if (!st.ingesteld) return { ok: false, uitleg: 'GMAIL_APP_PASSWORD staat niet bij Netlify, of er is daarna nog geen nieuwe deploy gedaan. Zet de variabele bij Site configuration > Environment variables (scope Functions of All scopes) en kies daarna Deploys > Trigger deploy.' };
  if (!st.lengteOk) return { ok: false, uitleg: 'Het app-wachtwoord bij Netlify is niet 16 tekens lang. Een Gmail-app-wachtwoord bestaat uit 16 letters (spaties mogen). Gebruik niet je gewone Gmail-wachtwoord.' };
  const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: st.account, pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '') }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 7000 });
  try {
    await Promise.race([
      t.sendMail({ from: { name: 'Hout & Hart', address: st.account }, to: st.account, subject: 'Testmail van de webwinkel', html: opmaak({ titel: 'De e-mail werkt', intro: 'Deze testmail komt uit de werkplaats.', inhoud: '<p>Klanten krijgen nu een bevestiging en jullie een melding bij elke bestelling.</p>', voorvertoning: 'De e-mail van de webwinkel werkt' }) }),
      new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 9000)),
    ]);
    await log('Testmail', st.account, 'Testmail van de webwinkel', '', null);
    return { ok: true };
  } catch (e) {
    const m = String((e && (e.response || e.message)) || e);
    console.error('Testmail mislukt', m);
    await log('Testmail', st.account, 'Testmail van de webwinkel', '', m);
    if (/535|534|Username and Password not accepted|BadCredentials|Application-specific password/i.test(m))
      return { ok: false, uitleg: `Gmail weigert de inlog voor ${st.account}. Controleer: 1) tweestapsverificatie staat aan op dit Google-account, 2) het app-wachtwoord is gemaakt op myaccount.google.com/apppasswords terwijl je met ${st.account} was ingelogd, 3) het staat precies zo in GMAIL_APP_PASSWORD. Maak bij twijfel een nieuw app-wachtwoord, zet het bij Netlify en doe een nieuwe deploy.`, fout: m.slice(0, 200) };
    if (/timeout|ETIMEDOUT|ECONNREFUSED|ENOTFOUND/i.test(m)) return { ok: false, uitleg: 'De server kon Gmail niet op tijd bereiken. Probeer het over een minuut nog eens.', fout: m.slice(0, 200) };
    return { ok: false, uitleg: 'Versturen lukte niet. Zie de foutmelding hieronder.', fout: m.slice(0, 200) };
  }
}

/* een eigen bericht aan de klant vanuit de werkplaats, in de huisstijl */
export async function klantBericht(o, onderwerp, tekst, origin = SITE, bijlagen = []) {
  const soort = bijlagen.length ? 'Factuur' : 'Bericht aan klant';
  const tr = transport();
  if (!tr) return { ok: false, uitleg: 'GMAIL_APP_PASSWORD ontbreekt bij Netlify; mailen kan nu niet.' };
  const alinea = tekst.split(/\n{2,}/).map(a => `<p style="margin:0 0 14px;font:16px/1.65 ${FONT};color:${INKT}">${h(a).replace(/\n/g, '<br>')}</p>`).join('');
  const html = opmaak({
    site: origin,
    kenmerk: `${o.offerte ? 'Offerteaanvraag' : 'Bestelling'}<br><b style="color:#ffffff;white-space:nowrap">${h(o.ref)}</b>`,
    titel: h(onderwerp), intro: '', voorvertoning: tekst.slice(0, 120),
    inhoud: alinea + `<p style="margin:22px 0 0;font:14px/1.6 ${FONT};color:${MUT}">Je kunt deze e-mail gewoon beantwoorden. Vermeld je bestelnummer ${h(o.ref)}.</p>`,
  }).replace('<p style="margin:0 0 28px;font:16px/1.6 ' + FONT + ';color:' + MUT + '"></p>', '');
  try {
    await Promise.race([
      tr.t.sendMail({ from: { name: 'Hout & Hart', address: tr.user }, to: o.mail, replyTo: tr.user, subject: onderwerp, html, text: tekst, attachments: bijlagen }),
      new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 9000)),
    ]);
    await log(soort, o.mail, onderwerp, o.ref, null);
    return { ok: true };
  } catch (e) {
    const m = String((e && (e.response || e.message)) || e);
    await log(soort, o.mail, onderwerp, o.ref, m);
    return { ok: false, uitleg: 'Versturen lukte niet: ' + m.slice(0, 160) };
  }
}
