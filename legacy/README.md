> Questa è la versione originale di DAYMARK, in Flask, conservata com'era.
> La versione attuale è nella cartella principale. Per avviare questa:
> `cd legacy && pip install -r requirements.txt && python app.py`

# DAYMARK

Un anno, una casella al giorno. Diario annuale minimale con estetica Apple-inspired.

## Avvio

```bash
pip install -r requirements.txt
python app.py
```

L'app è disponibile su `http://127.0.0.1:5001`.
Il database SQLite viene creato automaticamente in `instance/daymark.db`.

## Stack

- **Backend**: Python 3 · Flask · Flask-SQLAlchemy · SQLite
- **PDF**: ReportLab (export annuale minimalista, `/export/<anno>`)
- **Frontend**: HTML5 · CSS3 · JavaScript moderno · Jinja2 — nessun React, nessun Node.js, nessun Cloudflare

## Struttura

```
app.py               Backend Flask: API, modelli, generazione PDF
 templates/index.html   Unica pagina: griglia, CTA, dettaglio, sheet
 static/css/style.css   Direzione artistica completa
 static/js/app.js       Griglia 52 settimane, animazioni, interazioni
instance/daymark.db   Database locale (creato al primo avvio)
```

## Modello dati

`day_entries`: `id` · `entry_date` (unica) · `score` (1–5, opzionale) · `note` · `is_special` (boolean) · `created_at`

Le giornate registrate sono immutabili: una casella colorata non si modifica più.
Il sesto stato — **giorno speciale** in blu `#527FAF` con punto bianco — è immediatamente riconoscibile nella griglia, nell'PDF e nel dettaglio.

## Design

- Palette: bianco caldo `#FAF8F5`, inchiostro `#1D1D1F`, grigi delicati
- Valutazioni: `#C95D57` · `#E9A29A` · `#E9E7E1` · `#A7C9A6` · `#387A50`
- Tipografia di sistema Apple (SF Pro / -apple-system) con fallback moderno
- Microinterazioni fluide, griglia animata all'ingresso, CTA unica e predominante
- Mobile: bottom-sheet iOS, safe area, scorrimento orizzontale controllato della griglia
- `prefers-reduced-motion` rispettato
