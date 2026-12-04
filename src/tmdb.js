// Ключ TMDB: themoviedb.org → Settings → API → "API Key" (v3 auth).
// Он виден в браузере, это нормально для бесплатного ключа только для чтения.
const TMDB_KEY = "d0c80ac9b14e5e8b63b1e491d184e4ff";

async function searchMulti(query, signal) {
  const url =
    `https://api.themoviedb.org/3/search/multi?api_key=${TMDB_KEY}` +
    `&language=ru-RU&include_adult=false&query=${encodeURIComponent(query)}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error("tmdb " + r.status);
  const data = await r.json();
  return data.results
    .filter((x) => x.media_type === "movie" || x.media_type === "tv")
    .map((x) => ({
      tmdbId: x.id,
      type: x.media_type === "tv" ? "series" : "movie",
      title: x.title || x.name,
      originalTitle: x.original_title || x.original_name || "",
      year: (x.release_date || x.first_air_date || "").slice(0, 4),
      poster: x.poster_path || "",
      overview: x.overview || "",
    }));
}

// Год или его начало («2021», «202», «20») в крайнем слове запроса. Одна цифра и любые другие
// числа остаются частью названия («Рокки 4», «Оушен 11», «300»).
export function splitYear(q) {
  const words = q.trim().split(/\s+/);
  const isYear = (w) => /^(19|20)\d{2}$/.test(w) ? Number(w) <= new Date().getFullYear() + 1 : /^(19|20)\d?$/.test(w);
  const clean = (w) => w.replace(/^\(|\)$/g, "");
  for (const at of [words.length - 1, 0]) {
    const w = clean(words[at]);
    const rest = words.filter((_, k) => k !== at).join(" ");
    if (words.length > 1 && isYear(w) && rest.length >= 2) return { text: rest, year: w };
  }
  return { text: q.trim(), year: null };
}

// Когда меняются только цифры года, текст для TMDB прежний: берём прошлый ответ, не повторяя запрос.
let last = { query: "", results: [] };
async function cachedSearch(query, signal) {
  if (last.query !== query) last = { query, results: await searchMulti(query, signal) };
  return [...last.results];
}

// Возвращает всю страницу результатов (до 20): показ «по шесть» делает форма.
// Год в запросе используется только для порядка, ничего не отбрасывается (год бывает частью
// названия): выше идут фильмы, у которых год начинается с введённого, и те, где цифры есть в названии.
export async function searchTmdb(q, signal) {
  const { text, year } = splitYear(q);
  let results = await cachedSearch(text, signal);
  if (year && !results.length) results = await cachedSearch(q.trim(), signal);
  if (year) {
    const score = (r) => (r.year.startsWith(year) ? 1 : 0) +
      ([r.title, r.originalTitle].some((t) => t.includes(year)) ? 1 : 0);
    results.sort((a, b) => score(b) - score(a)); // sort в JS стабильный: при равенстве порядок TMDB
  }
  return results;
}

export const posterUrl = (path, size = "w154") => `https://image.tmdb.org/t/p/${size}${path}`;

// Сезоны сериала: массив с числом серий в каждом (спецвыпуски, сезон 0, пропускаем)
export async function tvSeasons(id, signal) {
  const r = await fetch(`https://api.themoviedb.org/3/tv/${id}?api_key=${TMDB_KEY}&language=ru-RU`, { signal });
  if (!r.ok) throw new Error("tmdb " + r.status);
  const data = await r.json();
  return (data.seasons || [])
    .filter((x) => x.season_number > 0 && x.episode_count > 0)
    .sort((a, b) => a.season_number - b.season_number)
    .map((x) => x.episode_count);
}
