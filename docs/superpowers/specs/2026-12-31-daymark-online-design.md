# DAYMARK online: design

**Stato:** approvato il 31/12/2026.

## Intento
Mettere online il diario annuale nato in locale. Il codice è pubblico e chiunque può installare la propria copia; i dati di ogni copia sono di una sola persona, dietro password.

## Obiettivi
- Correggere due bug: riempitivi fuori anno visibili, "Giorno speciale" su ogni giorno.
- Griglia desktop a tutta larghezza, con caselle che crescono con lo schermo.
- Statistiche sotto la griglia, le stesse del PDF.
- Mobile: dodici piccoli mesi su due colonne, "Registra oggi" fisso in basso, installabile sulla Home.
- Login curato, sessione di 90 giorni, tentativi limitati.
- Voto 3 in giallino `#F0D58A`; i giorni non registrati restano grigi `#E9E7E1`.
- Versione di prova locale (`npm run prova`): modifica libera di ogni giorno, senza login, su un database separato.
- Una foto facoltativa per giornata, ridotta nel browser (JPEG, circa 200 KB, senza dati EXIF) e salvata in D1 in base64: nessun servizio in più da attivare e un solo backup. R2 scartato perché richiede un'attivazione con checkout.
- Album nel PDF: tre colonne a incastro, foto mai tagliate, descrizioni lunghe che proseguono nella colonna dopo.
- PDF essenziale: l'anno in una pagina con media, ultimi 30 giorni, giorni registrati e speciali; poi solo le giornate con una descrizione.
- 35 lingue, con selettore accanto all'anno; la prima volta si usa quella del dispositivo.
- Installazione in pochi comandi, README con screenshot (dati inventati), licenza MIT.

## Fuori scope
Più utenti, registrazione, modifica delle giornate, uso offline, statistiche.

## Vincoli
- Animazioni e icona restano quelle originali.
- Nessuna password e nessun dato personale nel repo.
- Le giornate registrate sono immutabili.

## Approcci
1. **Workers + D1, interfaccia esistente (scelto).** Un solo servizio, facile da replicare; il piccolo backend va riscritto.
2. **Flask in un container.** Meno codice nuovo, ma il file SQLite non è persistente e l'installazione è più pesante.
3. **Cloudflare Access per il login.** Nessun codice, ma niente pagina di login curata.

## Scelte tecniche
- JavaScript senza framework. `wrangler` è l'unico strumento di sviluppo, `pdf-lib` l'unica libreria del frontend.
- **PDF nel browser**, non sul server: il piano gratuito concede 10 ms di CPU a richiesta. I dati passano comunque dall'API protetta.
- **Testo del PDF:** vero testo quando i font standard lo permettono; emoji e altri alfabeti sono disegnati dal browser come immagini.
- **Un solo segreto**, `APP_PASSWORD` (minimo 8 caratteri). Se manca, l'app resta chiusa.
- **Sessioni in D1.** Il cookie contiene un token casuale; il database conserva solo `HMAC(token, password)`. Cambiare password scollega tutti i dispositivi.
- **Tentativi:** 10 ogni 15 minuti per indirizzo IP.
- **D1 senza `database_id`** nel config: wrangler lo crea e lo ritrova per nome.
- La data di "oggi" è quella del dispositivo; il server accetta fino a 14 ore oltre UTC.
- Il progetto Flask originale resta in `legacy/`.
