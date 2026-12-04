import { useEffect, useRef, useState } from "react";
import { posterUrl } from "../tmdb";
import { kindLabel } from "../items";

const STEPS = 22;
const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
// не повторять предыдущий выбор, если есть из чего выбирать
const without = (list, id) => (list.length > 1 ? list.filter((it) => it.id !== id) : list);

// «Что смотрим сегодня?»: слоты среди записей из pool (хотим оба). Выбранную запись отдаёт в onStart.
export default function TonightPicker({ pool, onStart }) {
  const [pickId, setPickId] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef(0);
  const poolRef = useRef(pool); // актуальный pool для таймера: за время прокрутки список может измениться
  useEffect(() => { poolRef.current = pool; }, [pool]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const close = () => { clearTimeout(timer.current); setSpinning(false); setPickId(null); };

  // Перебираем записи, шаг за шагом замедляясь, и останавливаемся на выбранной
  const spin = () => {
    clearTimeout(timer.current);
    const final = rand(without(pool, pickId));
    if (!final) return;
    if (pool.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSpinning(false);
      setPickId(final.id);
      return;
    }
    setSpinning(true);
    let prev = pickId;
    const tick = (i) => {
      const list = poolRef.current;
      if (!list.length) { close(); return; } // подходящие записи закончились во время прокрутки
      if (i === STEPS - 1) {
        setPickId((list.find((it) => it.id === final.id) || rand(list)).id);
        setSpinning(false);
        return;
      }
      prev = rand(without(list, prev)).id;
      setPickId(prev);
      timer.current = setTimeout(() => tick(i + 1), 60 + i * i * 0.6);
    };
    tick(0);
  };

  const picked = pool.find((it) => it.id === pickId);

  return (
    <section className="tonight">
      {picked ? (
        <div className={`pick ${spinning ? "spinning" : "landed"}`}>
          {picked.poster && <img key={picked.id} className="reel" src={posterUrl(picked.poster, "w154")} alt="" />}
          <div className="grow">
            <p className="muted small">{spinning ? "Крутим…" : "Сегодня смотрим"}</p>
            <h2 key={picked.id} className="reel">{picked.title}</h2>
            <span className="kind">{kindLabel(picked)}</span>
            {!spinning && (
              <>
                {picked.originalTitle && picked.originalTitle !== picked.title && <p className="muted small">{picked.originalTitle}</p>}
                {picked.tags?.length > 0 && <div className="tags">{picked.tags.map((t) => <span key={t}>{t}</span>)}</div>}
                {picked.overview && <p className="overview">{picked.overview}</p>}
                {picked.note && <p className="note">{picked.note}</p>}
                <div className="row wrap">
                  <button className="primary" onClick={() => { onStart(picked); close(); }}>Начинаем</button>
                  {pool.length > 1 && <button onClick={spin}>Крутить ещё</button>}
                  <button className="link" onClick={close}>Закрыть</button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="row">
          <span className="muted">
            {pool.length > 0 ? `Хотим оба: ${pool.length}` : "Пока нет фильмов, которые хотите оба"}
          </span>
          <button className="primary" disabled={pool.length === 0} onClick={spin}>Что смотрим сегодня?</button>
        </div>
      )}
    </section>
  );
}
