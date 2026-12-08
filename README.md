# Hout & Hart

Webwinkel voor kerstrelatiegeschenken: klanten ontwerpen een beukenhouten plank met handvat en lasergravure. Een schoolproject van ROC Twente.

## Hoe het in elkaar zit

- `public/`: de website zelf (`index.html`) en `shared.js` (vormen, prijzen en controles, gedeeld met de server).
- `netlify/functions/api.mjs`: de server. Bestellingen komen binnen op `/api/orders` en worden opgeslagen in Netlify Blobs.
- `netlify.toml`: instellingen voor Netlify.

Elke wijziging in de branch `main` zet Netlify automatisch online.

## Werkplaats

Ga naar `/#werkplaats` en log in met het wachtwoord uit de Netlify-omgevingsvariabele `WERKPLAATS_WACHTWOORD` (minimaal 8 tekens). Zonder die variabele is de werkplaats dicht.

In de werkplaats zie je alle bestellingen, download je de laserbestanden en zet je een bestelling op betaald of gegraveerd.

## Betalen

Online betalen staat nog uit: klanten bestellen en betalen daarna via een betaalverzoek of bij het afhalen. iDEAL via Mollie kan later worden toegevoegd.
