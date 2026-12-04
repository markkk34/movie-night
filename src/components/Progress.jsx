import { useEffect, useState } from "react";
import { tvSeasons } from "../tmdb";
import Drum from "./Drum";

// Прогресс сериала: один на двоих, менять может каждый. Число серий берём из TMDB.
export default function Progress({ it, actions }) {
  const [seasons, setSeasons] = useState(it.seasons || null);
  useEffect(() => {
    if (!it.tmdbId) return;
    const ctrl = new AbortController();
    tvSeasons(it.tmdbId, ctrl.signal).then((r) => {
      if (!r.length) return;
      setSeasons(r);
      if (JSON.stringify(r) !== JSON.stringify(it.seasons)) actions.setSeasons(it.id, r);
    }).catch(() => {});
    return () => ctrl.abort();
  }, [it.tmdbId]);

  const saved = it.progress || { s: 1, e: 0 };
  // Выбор на барабанах держим здесь и записываем кнопкой «Применить»: случайная прокрутка ничего не меняет
  const [draft, setDraft] = useState(saved);
  useEffect(() => { setDraft(saved); }, [saved.s, saved.e]); // сохранённое изменилось (в том числе партнёром)
  const dirty = draft.s !== saved.s || draft.e !== saved.e;

  const seasonCount = seasons ? seasons.length : Math.max(20, draft.s);
  const epCount = seasons?.[draft.s - 1] ?? Math.max(50, draft.e);
  const sValues = Array.from({ length: seasonCount }, (_, i) => i + 1);
  const eValues = Array.from({ length: epCount + 1 }, (_, i) => i);
  const left = seasons ? epCount - draft.e + seasons.slice(draft.s).reduce((a, b) => a + b, 0) : null;

  const apply = (p) => { setDraft(p); actions.setProgress(it.id, p); };
  const next = () => {
    if (draft.e < epCount) apply({ s: draft.s, e: draft.e + 1 });
    else if (draft.s < seasonCount) apply({ s: draft.s + 1, e: 1 });
  };

  return (
    <div className="progress">
      <div className="progress-row">
        <Drum label="S" values={sValues} value={draft.s} onChange={(s) => s !== draft.s && setDraft({ s, e: 0 })} />
        <Drum label="E" values={eValues} value={draft.e} onChange={(e) => e !== draft.e && setDraft({ ...draft, e })} />
        <div className="progress-side">
          {dirty ? (
            <>
              <button className="icon primary" aria-label="Применить" title="Применить" onClick={() => apply(draft)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              </button>
              <button className="icon" aria-label="Вернуть как было" title="Вернуть как было" onClick={() => setDraft(saved)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
              </button>
            </>
          ) : (
            <button className="icon" aria-label="+1 серия" title="+1 серия" disabled={left === 0} onClick={next}>+1</button>
          )}
        </div>
      </div>
      {left !== null && <p className="muted small progress-note">{left > 0 ? `Осталось серий: ${left}` : "Все серии просмотрены"}</p>}
    </div>
  );
}
