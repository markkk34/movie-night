// Общие функции про записи списка: статусы, подписи, поиск дублей.
export const STATUSES = [["want", "Хотим посмотреть"], ["watching", "Смотрим"], ["done", "Посмотрели"]];

export const statusLabel = (it) => STATUSES.find(([k]) => k === it.status)?.[1] || "";

// «сериал, 2021» (подходит и записи списка, и результату поиска TMDB)
export const kindLabel = (x) => `${x.type === "series" ? "сериал" : "фильм"}${x.year ? `, ${x.year}` : ""}`;

const norm = (s = "") => s.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// exact: тот же фильм из TMDB; иначе совпадение по названию (мягкое, ремейки бывают)
export function findDup(items, r) {
  if (r.tmdbId) {
    const e = items.find((it) => it.tmdbId === r.tmdbId && it.type === r.type);
    if (e) return { item: e, exact: true };
  }
  const names = [r.title, r.originalTitle].filter(Boolean).map(norm);
  const s = items.find((it) => (!r.tmdbId || !it.tmdbId) &&
    [it.title, it.originalTitle].filter(Boolean).map(norm).some((n) => names.includes(n)));
  return s ? { item: s, exact: false } : null;
}
