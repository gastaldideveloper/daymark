const DAY = 86400000;
const time = (iso) => Date.parse(`${iso}T00:00:00Z`);
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

/** Statistiche dell'anno alla data di oggi. Le medie considerano solo i giorni con un voto. */
export function yearStats(year, entries, todayIso) {
  const start = time(`${year}-01-01`);
  const end = time(`${year}-12-31`);
  const today = time(todayIso);
  const current = today >= start && today <= end;
  const last = current ? today : end;

  const list = Object.values(entries);
  const rated = list.filter((e) => e.score);
  const months = Array.from({ length: 12 }, (_, m) => mean(rated.filter((e) => Number(e.date.slice(5, 7)) === m + 1).map((e) => e.score)));
  const best = months.reduce((top, value, m) => (value !== null && (top === null || value > months[top]) ? m : top), null);

  return {
    current,
    average: mean(rated.map((e) => e.score)),
    last30: current ? mean(rated.filter((e) => time(e.date) > today - 30 * DAY && time(e.date) <= today).map((e) => e.score)) : null,
    recorded: list.length,
    // Giorni trascorsi finora; mai meno di quelli registrati.
    elapsed: Math.max(Math.round((last - start) / DAY) + 1, list.length),
    specials: list.filter((e) => e.is_special).length,
    bestMonth: best,
    counts: [1, 2, 3, 4, 5].map((s) => rated.filter((e) => e.score === s).length),
  };
}

/** Le quattro cifre mostrate sotto la griglia, nella pagina e nel PDF. */
export function yearFigures(year, stats, { t, formatDate, formatNumber }) {
  const decimal = (n) => (n === null ? "–" : formatNumber(n, 1));
  const bestMonth = () => (stats.bestMonth === null ? "–" : formatDate(new Date(year, stats.bestMonth, 1), { month: "long" }));
  return [
    { value: decimal(stats.average), label: t("average") },
    stats.current
      ? { value: decimal(stats.last30), label: t("last30") }
      : { value: bestMonth(), label: t("bestMonth") },
    { value: formatNumber(stats.recorded), label: t("days"), total: formatNumber(stats.elapsed) },
    { value: formatNumber(stats.specials), label: t("specials") },
  ];
}
