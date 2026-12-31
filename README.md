<div align="center">

<img src="public/favicon.svg" width="96" alt="Icona di DAYMARK">

# DAYMARK

**Un anno, una casella al giorno.**

Diario annuale minimale, da installare sul proprio account Cloudflare.

[![Licenza MIT](https://img.shields.io/badge/licenza-MIT-387A50)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-527FAF)](https://developers.cloudflare.com/workers/)
[![35 lingue](https://img.shields.io/badge/lingue-35-C95D57)](public/js/locales.js)

**Italiano** · [English](README.en.md)

<img src="docs/screenshots/desktop.png" width="860" alt="La griglia dell'anno su desktop, con le statistiche sotto">

</div>

Ogni giorno scegli un colore da 1 a 5, aggiungi due righe se ti va e guardi l'anno prendere forma. Ogni installazione è di una sola persona, protetta da password, con i dati nel proprio database.

## Cosa fa

- **Griglia annuale:** tutto l'anno in una riga di settimane su desktop, dodici piccoli mesi su telefono.
- **Cinque colori e i giorni speciali:** dal rosso (1) al verde scuro (5), più il blu per i giorni da ricordare. Un pallino segnala che c'è una descrizione o una foto.
- **Una foto al giorno:** viene ridotta prima dell'invio e perde la posizione GPS e gli altri dati nascosti.
- **Statistiche:** media, ultimi 30 giorni, giorni registrati e giorni speciali.
- **PDF:** l'anno in una pagina, seguito da un album con le foto e le descrizioni.
- **35 lingue:** comprese arabo, ebraico e persiano, da destra a sinistra.
- **Web app:** si aggiunge alla schermata Home del telefono.

<div align="center">
<img src="docs/screenshots/mobile.png" width="30%" alt="I dodici mesi su telefono">
<img src="docs/screenshots/mobile-statistiche.png" width="30%" alt="Le statistiche su telefono">
<img src="docs/screenshots/mobile-registra.png" width="30%" alt="La registrazione di una giornata">

<img src="docs/screenshots/album.png" width="760" alt="Una pagina dell'album nel PDF">

<sub>Giornate e immagini negli screenshot sono inventate.</sub>
</div>

## Installazione

Servono un account [Cloudflare](https://dash.cloudflare.com/sign-up) e [Node.js](https://nodejs.org) 22 o successivo.

**1. Scarica il progetto**

```bash
git clone https://github.com/gastaldideveloper/daymark.git
cd daymark
npm install
```

**2. Collega Cloudflare e pubblica**

```bash
npx wrangler login
npm run deploy
```

Il comando crea il database, pubblica l'app e mostra il suo indirizzo.

**3. Scegli la password**

```bash
npx wrangler secret put APP_PASSWORD
```

> [!IMPORTANT]
> Servono almeno 8 caratteri, meglio una frase lunga. Finché non imposti la password, l'app resta chiusa.

**4. Aggiungila al telefono**

Apri l'indirizzo, poi **Condividi → Aggiungi alla schermata Home** su iPhone oppure **Menu → Installa app** su Android.

<details>
<summary><b>Installare dal browser, senza terminale</b></summary>
<br>

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/gastaldideveloper/daymark)

Cloudflare copia il progetto nel tuo account GitHub, crea il database e ti chiede la password.

</details>

## Gestione

| Per | Comando |
|---|---|
| Aggiornare | `git pull && npm install && npm run deploy` |
| Cambiare password | `npx wrangler secret put APP_PASSWORD` |
| Fare un backup | `npx wrangler d1 export daymark --remote --output backup.sql` |

Cambiare password scollega tutti i dispositivi.

> [!WARNING]
> `backup.sql` contiene il tuo diario, foto comprese: non caricarlo su GitHub.

## Sviluppo

```bash
cp .dev.vars.example .dev.vars   # password locale
npm run dev                      # http://localhost:8787
npm run prova                    # http://localhost:8788
npm test
```

`npm run prova` avvia una versione senza login e con un database separato, dove puoi modificare qualsiasi giorno e riempire o svuotare un anno intero. Funziona solo in locale.

| Cartella | Contenuto |
|---|---|
| `src/` | Worker: accesso, sessioni e API |
| `public/` | Interfaccia, traduzioni e PDF, in JavaScript senza framework |
| `migrations/` | Struttura del database D1 |
| `test/` | Test automatici |
| `legacy/` | La prima versione, in Python e Flask |

### Sicurezza

- L'accesso dura 90 giorni e si rinnova con l'uso. Dopo 10 tentativi sbagliati si aspetta fino a 15 minuti.
- Nel database non ci sono né la password né i token di accesso.
- Le foto stanno nel database D1, circa 200 KB l'una: con il piano gratuito (500 MB) bastano per almeno 5 anni.
- Descrizioni e foto non sono cifrate: chi ha accesso all'account Cloudflare può leggerle.

## Contribuire

Le correzioni alle traduzioni sono le più utili: molte lingue non sono state ancora rilette da un madrelingua. I testi sono in [`public/js/locales.js`](public/js/locales.js). Per aggiungere una lingua copia un blocco, traducilo e usa il suo codice; date e mesi arrivano dal browser. Prima di aprire una pull request esegui `npm test`.

## Licenza

[MIT](LICENSE). Il PDF usa [pdf-lib](https://github.com/Hopding/pdf-lib), anch'essa MIT.
