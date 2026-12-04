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
      <Drum label="S" values={sValues} value={draft.s} onChange={(s) => s !== draft.s && setDraft({ s, e: 0 })} />
      <Drum label="E" values={eValues} value={draft.e} onChange={(e) => e !== draft.e && setDraft({ ...draft, e })} />
      <div className="progress-side">
        {dirty ? (
          <>
            <button className="primary" onClick={() => apply(draft)}>Применить</button>
            <button className="link" onClick={() => setDraft(saved)}>Сбросить</button>
          </>
        ) : (
          <button onClick={next} disabled={left === 0}>+1 серия</button>
        )}
        {left !== null && <span className="muted small">{left > 0 ? `Осталось серий: ${left}` : "Все серии просмотрены"}</span>}
      </div>
    </div>
  );
}
