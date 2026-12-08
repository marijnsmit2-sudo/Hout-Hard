/* Facturen van Hout & Hart als PDF (A4), in de huisstijl van de site.
   De bedrijfsgegevens (adres, KvK, btw-nummer, IBAN) komen uit de werkplaats. */
import PDFDocument from 'pdfkit';
import GH from '../../public/shared.js';

export const STD_BEDRIJF = {
  naam: 'Hout & Hart', regel: 'Leerbedrijf van studenten van ROC Twente',
  adres: '', postcodePlaats: '', mail: 'houtenhart.info@gmail.com', telefoon: '06 44 80 73 56',
  kvk: '', btw: '', iban: '', tnv: 'Hout & Hart', termijn: 14,
};

/* controleert de bedrijfsgegevens uit de werkplaats; geeft { fout } of { bedrijf } */
export function schoonBedrijf(b) {
  if (!b || typeof b !== 'object') return { fout: 'Ongeldige gegevens' };
  const uit = { ...STD_BEDRIJF };
  for (const k of ['naam', 'regel', 'adres', 'postcodePlaats', 'mail', 'telefoon', 'kvk', 'btw', 'iban', 'tnv']) {
    if (b[k] == null) continue;
    if (typeof b[k] !== 'string') return { fout: 'Ongeldige gegevens' };
    uit[k] = b[k].trim().replace(/\s+/g, ' ').slice(0, 100);
  }
  if (b.termijn != null) {
    const t = Math.round(+b.termijn);
    if (!(t >= 0 && t <= 90)) return { fout: 'Betaaltermijn moet tussen 0 en 90 dagen liggen' };
    uit.termijn = t;
  }
  if (!uit.naam) uit.naam = STD_BEDRIJF.naam;
  return { bedrijf: uit };
}

const GROEN = '#123826', ROOD = '#c4162a', GOUD = '#d8a537', INKT = '#13231a', MUT = '#526257', LIJN = '#d3e0d7', LICHT = '#f2f7f3';
const E = v => (v < 0 ? '- ' : '') + '€ ' + Math.abs(v).toFixed(2).replace('.', ',');
const ct = v => Math.round(v * 100) / 100;
export const datumNL = d => d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' });

/* regels van de factuur: planken, korting en verzendkosten, alles incl. btw */
export function factuurRegels(o) {
  const sh = GH.SHAPES[o.design && o.design.shape] || { n: 'Plank' };
  const n = o.aantal || 1, stuk = +o.prijsStuk || 0;
  const r = [{ oms: `${sh.n} met handvat en lasergravure`, sub: `Nederlands beukenhout${o.design && o.design.olie ? ', extra in olie' : ''}`, n, stuk, bedrag: ct(n * stuk) }];
  if (o.korting) r.push({ oms: 'Staffelkorting 10%', n: 1, stuk: -o.korting, bedrag: -o.korting });
  if (o.verzendkosten) r.push({ oms: 'Verzendkosten', n: 1, stuk: o.verzendkosten, bedrag: o.verzendkosten });
  const totaal = ct(r.reduce((a, x) => a + x.bedrag, 0)), ex = ct(totaal / (1 + GH.BTW)), btw = ct(totaal - ex);
  return { regels: r, totaal, ex, btw };
}

export function factuurPDF(o, bedrijf) {
  const B = { ...STD_BEDRIJF, ...bedrijf }, f = o.factuur || {};
  const datum = f.datum ? new Date(f.datum) : new Date();
  const verval = new Date(datum.getTime() + (B.termijn || 0) * 864e5);
  const { regels, totaal, ex, btw } = factuurRegels(o);
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `Factuur ${f.nummer || ''} ${B.naam}`, Author: B.naam } });
  const delen = [];
  doc.on('data', c => delen.push(c));
  const klaar = new Promise(r => doc.on('end', () => r(Buffer.concat(delen))));
  const W = doc.page.width, L = 56, R = W - 56;

  // kop: groene balk met logo en gouden lijn
  doc.rect(0, 0, W, 96).fill(GROEN);
  doc.rect(0, 96, W, 3).fill(GOUD);
  const ster = [];
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 4.6 : 11, a = -Math.PI / 2 + i * Math.PI / 5; ster.push([L + 10 + r * Math.cos(a), 47 + r * Math.sin(a)]); }
  doc.polygon(...ster).fill(GOUD);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(24).text(B.naam, L + 26, 36, { lineBreak: false });
  doc.fillColor('#cfe0d4').font('Helvetica').fontSize(9.5).text(B.regel, L + 26, 64, { lineBreak: false });
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(26).text('FACTUUR', L, 38, { width: R - L, align: 'right' });

  // afzender rechts, klant links
  let y = 130;
  const afz = [B.naam, B.adres, B.postcodePlaats, B.mail, B.telefoon, B.kvk && 'KvK ' + B.kvk, B.btw && 'Btw ' + B.btw].filter(Boolean);
  doc.fillColor(MUT).font('Helvetica').fontSize(9.5).text(afz.join('\n'), L, y, { width: R - L, align: 'right', lineGap: 2 });
  doc.fillColor(MUT).fontSize(9).text('FACTUUR AAN', L, y);
  const adres = String(o.adres || '').split(/,\s*/);
  doc.fillColor(INKT).font('Helvetica-Bold').fontSize(11.5).text(o.naam || '', L, y + 15, { width: 260 });
  doc.font('Helvetica').fontSize(10.5).fillColor(INKT).text([...(o.levering === 'afhalen' ? [] : adres), o.mail].filter(Boolean).join('\n'), { width: 260, lineGap: 2 });

  // factuurgegevens
  y = Math.max(doc.y, 130 + afz.length * 14) + 26;
  const vak = [['Factuurnummer', f.nummer || 'concept'], ['Factuurdatum', datumNL(datum)], ['Vervaldatum', datumNL(verval)], ['Bestelnummer', o.ref]];
  doc.roundedRect(L, y, R - L, 54, 8).fill(LICHT);
  const kw = (R - L) / 4;
  vak.forEach(([k, v], i) => {
    doc.fillColor(MUT).font('Helvetica').fontSize(8.5).text(k.toUpperCase(), L + 14 + i * kw, y + 13, { width: kw - 18, characterSpacing: .4 });
    doc.fillColor(INKT).font('Helvetica-Bold').fontSize(i === 3 ? 9 : 10.5).text(v, L + 14 + i * kw, y + 28, { width: kw - 10, lineBreak: false });
  });

  // tabel
  y += 82;
  const kol = [L, L + 285, L + 335, R];
  const kop = (t, x, w, al) => doc.text(t, x, y, { width: w, align: al });
  doc.fillColor(MUT).font('Helvetica-Bold').fontSize(8.5);
  kop('OMSCHRIJVING', kol[0], 270, 'left'); kop('AANTAL', kol[1], 45, 'right'); kop('PRIJS INCL. BTW', kol[2], 85, 'right'); kop('BEDRAG', R - 80, 80, 'right');
  y += 16; doc.moveTo(L, y).lineTo(R, y).lineWidth(1).strokeColor(INKT).stroke(); y += 10;
  for (const r of regels) {
    doc.fillColor(INKT).font('Helvetica').fontSize(10.5).text(r.oms, kol[0], y, { width: 270 });
    let h = doc.y;
    if (r.sub) { doc.fillColor(MUT).fontSize(9).text(r.sub, kol[0], h + 1, { width: 270 }); h = doc.y; }
    doc.fillColor(INKT).fontSize(10.5).text(String(r.n), kol[1], y, { width: 45, align: 'right' });
    doc.text(E(r.stuk), kol[2], y, { width: 85, align: 'right' });
    doc.fillColor(r.bedrag < 0 ? ROOD : INKT).text(E(r.bedrag), R - 80, y, { width: 80, align: 'right' });
    y = h + 10; doc.moveTo(L, y).lineTo(R, y).lineWidth(.6).strokeColor(LIJN).stroke(); y += 10;
  }

  // totalen
  const tot = (k, v, vet) => {
    doc.fillColor(vet ? INKT : MUT).font(vet ? 'Helvetica-Bold' : 'Helvetica').fontSize(vet ? 13 : 10.5).text(k, L + 250, y, { width: 150, align: 'right' });
    doc.fillColor(INKT).text(v, R - 110, y, { width: 110, align: 'right' }); y += vet ? 24 : 18;
  };
  tot('Totaal excl. btw', E(ex)); tot('Btw 21%', E(btw));
  doc.moveTo(L + 250, y - 2).lineTo(R, y - 2).lineWidth(1).strokeColor(INKT).stroke(); y += 6;
  tot('Totaal', E(totaal), true);

  // betaling
  y += 18;
  const betaald = o.status === 'betaald';
  doc.roundedRect(L, y, R - L, betaald ? 46 : 70, 8).fill(betaald ? '#e7f3ec' : LICHT);
  doc.rect(L, y, 4, betaald ? 46 : 70).fill(betaald ? '#1d7a43' : GOUD);
  if (betaald) {
    doc.fillColor('#1d7a43').font('Helvetica-Bold').fontSize(11).text('Betaald', L + 18, y + 12);
    doc.fillColor(MUT).font('Helvetica').fontSize(10).text(`Deze factuur is voldaan${o.betaalwijze ? ' (' + o.betaalwijze + ')' : ''}${o.betaaldOp ? ' op ' + datumNL(new Date(o.betaaldOp)) : ''}. Dank je wel!`, L + 18, y + 27, { width: R - L - 36 });
  } else {
    doc.fillColor(INKT).font('Helvetica-Bold').fontSize(11).text('Betalen', L + 18, y + 12);
    const reg = B.iban
      ? `Maak ${E(totaal)} vóór ${datumNL(verval)} over naar ${B.iban} ten name van ${B.tnv || B.naam}, onder vermelding van factuurnummer ${f.nummer || o.ref}.`
      : `Betaal ${E(totaal)} vóór ${datumNL(verval)} via het betaalverzoek dat je van ons krijgt, of contant bij het afhalen. Vermeld factuurnummer ${f.nummer || o.ref}.`;
    doc.fillColor(MUT).font('Helvetica').fontSize(10).text(reg, L + 18, y + 28, { width: R - L - 36, lineGap: 2 });
  }

  // voet
  const H = doc.page.height;
  doc.moveTo(L, H - 70).lineTo(R, H - 70).lineWidth(.6).strokeColor(LIJN).stroke();
  doc.fillColor(MUT).font('Helvetica').fontSize(8.5).text(
    `${B.naam} · ${B.regel} · ${B.mail} · ${B.telefoon}${B.iban ? ' · ' + B.iban : ''}\nOp al onze leveringen zijn onze algemene voorwaarden van toepassing. Bedankt voor je bestelling en fijne feestdagen!`,
    L, H - 58, { width: R - L, align: 'center', lineGap: 2 });
  doc.end();
  return klaar;
}
