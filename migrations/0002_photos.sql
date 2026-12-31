-- Una foto per giornata, in una tabella a parte: così caricare l'anno resta veloce.
-- data è un JPEG in base64: D1 lo gestisce molto più in fretta di un BLOB.
CREATE TABLE photos (
  entry_date TEXT PRIMARY KEY REFERENCES day_entries (entry_date) ON DELETE CASCADE,
  data TEXT NOT NULL
);
