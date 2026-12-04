import { useEffect, useState } from "react";
import { posterUrl, searchTmdb } from "../tmdb";
import { findDup, kindLabel, statusLabel } from "../items";

// Поиск по TMDB (или ручной ввод), затем форма: заметка и «я хочу». onAdd получает данные новой записи.
export default function AddForm({ onAdd, items }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [failed, setFailed] = useState(false);
  const [shownCount, setShownCount] = useState(6);
  const [draft, setDraft] = useState(null);
  const [note, setNote] = useState("");
  const [wantIt, setWantIt] = useState(true);

  useEffect(() => {
    const text = q.trim();
    if (draft || text.length < 2) { setResults([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchTmdb(text, ctrl.signal)
        .then((r) => { setResults(r); setShownCount(6); setFailed(false); })
        .catch((e) => { if (e.name !== "AbortError") setFailed(true); });
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, draft]);

  const reset = () => { setQ(""); setDraft(null); setNote(""); setWantIt(true); setResults([]); };

  if (!draft) return (
    <section className="add">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Название фильма или сериала, можно с годом: Дюна 2021" />
      {failed && <p className="muted small">Поиск недоступен. Проверь ключ TMDB, а пока можно добавить вручную.</p>}
      {results.length > 0 && (
        <ul className="results">
          {results.slice(0, shownCount).map((r) => {
            const d = findDup(items, r);
            return (
              <li key={`${r.type}${r.tmdbId}`}>
                <button type="button" disabled={d?.exact} onClick={() => setDraft(r)}>
                  {r.poster ? <img src={posterUrl(r.poster, "w92")} alt="" /> : <span className="noimg" />}
                  <span>
                    <b>{r.title}</b>
                    <span className="muted small"> {kindLabel(r)}</span>
                    {r.originalTitle && r.originalTitle !== r.title && <span className="muted small block">{r.originalTitle}</span>}
                    {d?.exact && <span className="warn small block">Уже в списке: {statusLabel(d.item)}</span>}
                    {d && !d.exact && <span className="warn small block">Возможно, уже есть: «{d.item.title}»</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {results.length > shownCount && (
        <button type="button" onClick={() => setShownCount((n) => n + 6)}>Показать ещё ({results.length - shownCount})</button>
      )}
      {q.trim().length > 1 && (
        <button type="button" onClick={() => setDraft({ title: q.trim(), type: "movie" })}>Добавить вручную «{q.trim()}»</button>
      )}
    </section>
  );

  const dup = findDup(items, draft);
  const submit = (e) => {
    e.preventDefault();
    if (!draft.title.trim() || dup?.exact) return;
    onAdd({ ...draft, title: draft.title.trim(), note: note.trim(), wantIt });
    reset();
  };

  return (
    <form className="add" onSubmit={submit}>
      <div className="draft-head">
        {draft.poster && <img src={posterUrl(draft.poster, "w92")} alt="" />}
        <div className="grow">
          {draft.tmdbId ? (
            <>
              <b>{draft.title}</b>
              <span className="muted small"> {kindLabel(draft)}</span>
              {draft.originalTitle && draft.originalTitle !== draft.title && <span className="muted small block">{draft.originalTitle}</span>}
            </>
          ) : (
            <div className="row wrap">
              <input className="grow" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })}>
                <option value="movie">Фильм</option><option value="series">Сериал</option>
              </select>
            </div>
          )}
        </div>
      </div>
      {dup && (
        <p className="warn small">
          {dup.exact ? "Этот фильм уже в списке" : "Похожая запись уже есть"}: «{dup.item.title}» ({statusLabel(dup.item)}).
          {!dup.exact && " Если это другой фильм (например, ремейк), можно добавить."}
        </p>
      )}
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Заметка" />
      <label className="check">
        <input type="checkbox" checked={wantIt} onChange={(e) => setWantIt(e.target.checked)} /> Я хочу это посмотреть
      </label>
      <div className="row wrap">
        <button className="primary" disabled={dup?.exact}>Добавить</button>
        <button type="button" onClick={reset}>Отмена</button>
      </div>
    </form>
  );
}
