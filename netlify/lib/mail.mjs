/* E-mails bij een nieuwe bestelling, verstuurd via Gmail.
   1. een melding naar Hout & Hart
   2. een bevestiging naar de klant, in de stijl van de website

   Nodig bij Netlify (Environment variables):
     GMAIL_APP_PASSWORD  het app-wachtwoord van het Gmail-account (16 letters)
     GMAIL_USER          optioneel, standaard houtenhart.info@gmail.com
   Zonder app-wachtwoord worden er geen mails verstuurd; de bestelling gaat altijd door. */
import nodemailer from 'nodemailer';
import GH from '../../public/shared.js';

const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GROEN = '#123826', ROOD = '#c4162a', GOUD = '#d8a537', INKT = '#13231a', MUT = '#526257', LICHT = '#f2f7f3', LIJN = '#d3e0d7';
const FONT = "Inter,'Segoe UI',Helvetica,Arial,sans-serif";
const KOP = "Archivo,'Arial Black',Helvetica,Arial,sans-serif";

/* de basis van elke mail: groene kop met logo en kerstballen, witte kaart, groene voet */
function opmaak({ titel, intro, inhoud, voorvertoning }) {
  const bal = c => `<td style="padding:0 7px"><div style="width:14px;height:14px;border-radius:50%;background:${c};box-shadow:0 0 6px ${c}"></div></td>`;
  return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(titel)}</title></head>
<body style="margin:0;padding:0;background:${LICHT}">
<div style="display:none;max-height:0;overflow:hidden">${h(voorvertoning || intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${LICHT}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="background:${GROEN};border-radius:20px 20px 0 0;padding:26px 32px 18px">
 <div style="font:800 24px ${KOP};color:#ffffff;letter-spacing:-.02em"><span style="color:${GOUD}">&#9733;</span> Hout &amp; Hart</div>
 <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px"><tr>${[ROOD, GOUD, ROOD, ROOD, GOUD, ROOD, ROOD, GOUD].map(bal).join('')}</tr></table>
</td></tr>
<tr><td style="background:#ffffff;padding:32px;border-left:1px solid ${LIJN};border-right:1px solid ${LIJN}">
 <h1 style="margin:0 0 10px;font:800 28px/1.15 ${KOP};color:${INKT};letter-spacing:-.02em">${titel}</h1>
 <p style="margin:0 0 24px;font:16px/1.6 ${FONT};color:${MUT}">${intro}</p>
 ${inhoud}
</td></tr>
<tr><td style="background:${GROEN};border-radius:0 0 20px 20px;padding:22px 32px;font:14px/1.6 ${FONT};color:#cfe0d4">
 <b style="color:#ffffff">Hout &amp; Hart</b> · Kerstrelatiegeschenken van Nederlands beukenhout<br>
 Een schoolproject van studenten van ROC Twente<br>
 <a href="mailto:houtenhart.info@gmail.com" style="color:#ffffff">houtenhart.info@gmail.com</a> · <a href="tel:+31644807356" style="color:#ffffff">06 44 80 73 56</a>
</td></tr>
</table></td></tr></table></body></html>`;
}

const rij = (a, b, extra = '') => `<tr><td style="padding:10px 0;border-top:1px solid ${LIJN};font:15px ${FONT};color:${MUT};vertical-align:top;width:40%">${a}</td><td style="padding:10px 0;border-top:1px solid ${LIJN};font:600 15px ${FONT};color:${INKT};text-align:right${extra}">${b}</td></tr>`;
const knop = (href, tekst) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 4px"><tr><td style="background:${ROOD};border-radius:12px"><a href="${h(href)}" style="display:inline-block;padding:14px 24px;font:700 16px ${FONT};color:#ffffff;text-decoration:none">${tekst}</a></td></tr></table>`;
const kader = (kop, tekst) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px"><tr><td style="background:${LICHT};border-radius:14px;padding:18px 20px;border-left:4px solid ${GOUD}"><div style="font:700 16px ${FONT};color:${INKT};margin-bottom:4px">${kop}</div><div style="font:15px/1.6 ${FONT};color:${MUT}">${tekst}</div></td></tr></table>`;

function overzicht(o) {
  const sh = GH.SHAPES[o.design.shape], E = GH.euro;
  const teksten = o.design.items.filter(i => i.type === 'text').map(i => h(i.text)).join(' · ');
  const logo = o.design.items.some(i => i.type === 'image');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${rij('Bestelnummer', h(o.ref))}
${rij('Plank', `${o.aantal} × ${h(sh.n)} met handvat`)}
${rij('Afwerking', o.design.olie ? 'Extra in olie' : 'Standaard')}
${teksten ? rij('Tekst op de plank', teksten) : ''}
${logo ? rij('Logo of foto', 'Ja') : ''}
${rij('Levering', o.levering === 'afhalen' ? 'Afhalen op school (ROC Twente)' : 'Verzenden naar<br>' + h(o.adres))}
${o.offerte ? rij('Prijs', 'In overleg') : (o.korting ? rij('Staffelkorting', '− ' + E(o.korting), `;color:${ROOD}`) : '') + (o.verzendkosten ? rij('Verzendkosten', E(o.verzendkosten)) : '')}
${o.offerte ? '' : `<tr><td style="padding:14px 0 0;border-top:2px solid ${INKT};font:700 17px ${FONT};color:${INKT}">Totaal incl. btw</td><td style="padding:14px 0 0;border-top:2px solid ${INKT};font:800 22px ${KOP};color:${INKT};text-align:right">${E(o.prijs)}</td></tr>`}
</table>`;
}

export function klantMail(o) {
  const eerste = h(String(o.naam).split(' ')[0]);
  const vervolg = o.offerte
    ? kader('Wat gebeurt er nu?', 'Bij 30 of meer planken maken we samen een prijsafspraak. We nemen binnen twee werkdagen contact met je op met een offerte. Je betaalt nu nog niets.')
    : kader('Betalen', 'Je hebt nog niets betaald. We sturen je binnenkort een betaalverzoek per e-mail' + (o.levering === 'afhalen' ? ', of je betaalt bij het afhalen op school.' : '.'))
      + kader(o.levering === 'afhalen' ? 'Afhalen' : 'Verzenden', o.levering === 'afhalen'
        ? 'Je haalt je planken gratis op bij ROC Twente, bijvoorbeeld op de kerstmarkt van donderdag 10 december. We laten je weten wanneer ze klaar zijn.'
        : 'We graveren je planken en versturen ze binnen 5 werkdagen naar het adres hierboven.');
  return {
    subject: o.offerte ? `Je offerteaanvraag ${o.ref} bij Hout & Hart` : `Bedankt voor je bestelling ${o.ref} bij Hout & Hart`,
    html: opmaak({
      titel: o.offerte ? `Bedankt voor je aanvraag, ${eerste}!` : `Bedankt voor je bestelling, ${eerste}!`,
      intro: o.offerte ? 'We hebben je offerteaanvraag goed ontvangen. Hieronder zie je wat je hebt aangevraagd.' : 'We hebben je bestelling goed ontvangen en gaan er met de lasergraveerder mee aan de slag. Hieronder zie je wat je hebt besteld.',
      voorvertoning: o.offerte ? `Offerteaanvraag ${o.ref} ontvangen` : `Bestelling ${o.ref} ontvangen: ${o.aantal} × ${GH.SHAPES[o.design.shape].kort}`,
      inhoud: overzicht(o) + vervolg + `<p style="margin:24px 0 0;font:15px/1.6 ${FONT};color:${MUT}">Vragen of iets aanpassen? Beantwoord gewoon deze e-mail.<br><br>Fijne feestdagen!<br><b style="color:${INKT}">Team Hout &amp; Hart</b></p>`,
    }),
  };
}

export function teamMail(o, origin) {
  return {
    subject: `${o.offerte ? 'Offerteaanvraag' : 'Nieuwe bestelling'} ${o.ref}: ${o.aantal} × ${GH.SHAPES[o.design.shape].kort} voor ${o.naam}`,
    html: opmaak({
      titel: o.offerte ? 'Nieuwe offerteaanvraag' : 'Nieuwe bestelling',
      intro: `${h(o.at)} · ${h(o.naam)} · <a href="mailto:${h(o.mail)}" style="color:${ROOD}">${h(o.mail)}</a>`,
      inhoud: overzicht(o) + (o.opm ? kader('Opmerking van de klant', h(o.opm)) : '') + knop(origin + '/#werkplaats', 'Open de werkplaats') +
        `<p style="margin:10px 0 0;font:13px ${FONT};color:${MUT}">In de werkplaats zie je het ontwerp en download je het laserbestand. Beantwoord deze e-mail om de klant te mailen.</p>`,
    }),
  };
}

/* verstuurt beide mails; geeft terug of de klant een bevestiging kreeg */
export async function verstuurMails(o, origin) {
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  if (!pass) return false;
  const user = (process.env.GMAIL_USER || 'houtenhart.info@gmail.com').trim();
  const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 7000 });
  const van = { name: 'Hout & Hart', address: user };
  const k = klantMail(o), w = teamMail(o, origin);
  const alles = Promise.allSettled([
    t.sendMail({ from: van, to: o.mail, replyTo: user, subject: k.subject, html: k.html }),
    t.sendMail({ from: van, to: user, replyTo: o.mail, subject: w.subject, html: w.html }),
  ]);
  const uit = await Promise.race([alles, new Promise(r => setTimeout(() => r(null), 8000))]);
  if (!uit) { console.error('E-mail versturen duurde te lang'); return false; }
  uit.forEach((x, i) => { if (x.status === 'rejected') console.error('E-mail versturen mislukt', i ? 'team' : 'klant', x.reason && x.reason.message); });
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
    return { ok: true };
  } catch (e) {
    const m = String((e && (e.response || e.message)) || e);
    console.error('Testmail mislukt', m);
    if (/535|534|Username and Password not accepted|BadCredentials|Application-specific password/i.test(m))
      return { ok: false, uitleg: `Gmail weigert de inlog voor ${st.account}. Controleer: 1) tweestapsverificatie staat aan op dit Google-account, 2) het app-wachtwoord is gemaakt op myaccount.google.com/apppasswords terwijl je met ${st.account} was ingelogd, 3) het staat precies zo in GMAIL_APP_PASSWORD. Maak bij twijfel een nieuw app-wachtwoord, zet het bij Netlify en doe een nieuwe deploy.`, fout: m.slice(0, 200) };
    if (/timeout|ETIMEDOUT|ECONNREFUSED|ENOTFOUND/i.test(m)) return { ok: false, uitleg: 'De server kon Gmail niet op tijd bereiken. Probeer het over een minuut nog eens.', fout: m.slice(0, 200) };
    return { ok: false, uitleg: 'Versturen lukte niet. Zie de foutmelding hieronder.', fout: m.slice(0, 200) };
  }
}
