# DAYMARK online: piano

**Goal:** pubblicare DAYMARK su Cloudflare con login, griglia grande e layout mobile verticale.
**Architecture:** un Worker serve API e pagine protette, D1 conserva i dati, il frontend è statico.
**Tech Stack:** Cloudflare Workers, D1, JavaScript, pdf-lib, `node --test`.
**Spec:** `docs/superpowers/specs/2026-12-31-daymark-online-design.md`
**Esecuzione:** nativa, nella stessa sessione. Commit, push e deploy sono dell'autore.

## Review Focus
1. App lasciata aperta oltre la mezzanotte: deve registrare il giorno nuovo.
2. 1° gennaio in Italia mentre in UTC è ancora l'anno prima: la data va accettata.
3. Emoji nelle note: il PDF non deve fallire.
4. Doppio clic su Salva o cambio anno rapido: nessun duplicato, nessun anno sbagliato.
5. Password assente o troppo corta: app chiusa, non aperta.

## Task
- [x] **1. Backend.** `migrations/0001_init.sql`, `src/index.js` (rotte), `src/auth.js` (sessioni, limiti), `src/entries.js` (validazione). Test: `test/api.test.js`.
- [x] **2. Interfaccia.** `public/index.html`, `public/css/style.css`, `public/js/app.js`: bug, colori, griglia, mobile. Verifica manuale in Chrome.
- [x] **3. Login e web app.** `public/login.html`, `css/login.css`, `js/login.js`, `manifest.webmanifest`, icone.
- [x] **4. PDF.** `public/js/pdf.js` esporta `buildYearPdf(PDFLib, options)`, con le statistiche in `stats.js`. Test: `test/pdf.test.js`.
- [x] **5. Lingue.** `public/js/i18n.js` e `locales.js`. Test: `test/i18n.test.js`.
- [x] **6. Dati.** Esportazione delle giornate esistenti in un file SQL ignorato da git.
- [x] **7. README, screenshot, licenza.**
- [ ] **8. Deploy**, solo dopo conferma dell'autore.
