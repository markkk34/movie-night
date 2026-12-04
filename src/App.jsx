import { useEffect, useMemo, useRef, useState } from "react";
import { getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from "firebase/auth";
import {
  addDoc, collection, deleteDoc, deleteField, doc, onSnapshot,
  orderBy, query, serverTimestamp, setDoc, updateDoc,
} from "firebase/firestore";
import { auth, db, provider } from "./firebase";
import { posterUrl, searchTmdb, tvSeasons } from "./tmdb";

const STATUSES = [["want", "Хотим посмотреть"], ["watching", "Смотрим"], ["done", "Посмотрели"]];

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [denied, setDenied] = useState(false);
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState({});
  const [tab, setTab] = useState("want");
  const [filter, setFilter] = useState("all");
  const [pickId, setPickId] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loginError, setLoginError] = useState("");
  const [toast, setToast] = useState("");
  const timer = useRef(0);
  const toastTimer = useRef(0);
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(toastTimer.current); }, []);

  const notify = (text) => {
    clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(""), 5000);
  };
  // Сообщение о сбое записи; silent: для фоновых записей, о которых пользователь не просил
  const saveFailed = (e, silent) => {
    if (silent) return;
    notify(e?.code === "permission-denied"
      ? "Нет прав на запись. Проверь, что вошёл нужным аккаунтом."
      : "Не удалось сохранить. Проверь соединение и попробуй ещё раз.");
  };

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setReady(true); }), []);
  useEffect(() => {
    getRedirectResult(auth).catch(() => setLoginError("Не удалось войти. Попробуй ещё раз."));
  }, []);

  useEffect(() => {
    if (!user) return;
    setDenied(false);
    setLoadError(false);
    // «Нет доступа» только когда правила Firestore отказали; остальное (сеть, сбой сервера) показываем баннером
    const fail = (e) => (e?.code === "permission-denied" ? setDenied(true) : setLoadError(true));
    setDoc(doc(db, "users", user.uid), { name: user.displayName || user.email }, { merge: true }).catch(fail);
    const offItems = onSnapshot(
      query(collection(db, "items"), orderBy("createdAt", "desc")),
      (s) => { setLoadError(false); setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))); }, fail);
    const offUsers = onSnapshot(collection(db, "users"),
      (s) => setUsers(Object.fromEntries(s.docs.map((d) => [d.id, d.data().name]))), fail);
    return () => { offItems(); offUsers(); };
  }, [user, attempt]);

  const me = user?.uid;
  const partner = Object.keys(users).find((id) => id !== me);
  const partnerName = users[partner] || "Партнёр";

  const shown = useMemo(() => items.filter((it) => {
    if ((it.status || "want") !== tab) return false;
    const a = !!it.wants?.[me], b = !!it.wants?.[partner];
    if (filter === "both") return a && b;
    if (filter === "me") return a && !b;
    if (filter === "partner") return b && !a;
    return true;
  }), [items, tab, filter, me, partner]);

  const bothWant = useMemo(() => items.filter((it) =>
    (it.status || "want") === "want" && it.wants?.[me] && it.wants?.[partner]), [items, me, partner]);

  // Вход всплывающим окном; если браузер его не даёт (часто на телефонах), переходим на вход с переадресацией
  const login = async () => {
    setLoginError("");
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
        signInWithRedirect(auth, provider).catch(() => setLoginError("Не удалось войти. Попробуй ещё раз."));
      } else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
        setLoginError("Не удалось войти. Попробуй ещё раз.");
      }
    }
  };

  if (!ready) return <main className="shell" />;

  if (!user) return (
    <main className="shell center">
      <h1>Вечер кино</h1>
      <p className="muted">Список фильмов и сериалов на двоих.</p>
      <button className="primary" onClick={login}>Войти через Google</button>
      {loginError && <p className="warn small" role="alert">{loginError}</p>}
    </main>
  );

  if (denied) return (
    <main className="shell center">
      <h1>Нет доступа</h1>
      <p className="muted">Аккаунт {user.email} не добавлен в правила Firestore. Войди другим аккаунтом.</p>
      <button onClick={() => signOut(auth)}>Выйти</button>
    </main>
  );

  const add = ({ wantIt = true, ...data }) => addDoc(collection(db, "items"), {
    ...data, status: "want", wants: wantIt ? { [me]: true } : {},
    addedBy: me, createdAt: serverTimestamp(),
  }).catch(saveFailed);
  const upd = (id, data, silent) => updateDoc(doc(db, "items", id), data).catch((e) => saveFailed(e, silent));
  const remove = (id) => deleteDoc(doc(db, "items", id)).catch(saveFailed);
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const closePick = () => { clearTimeout(timer.current); setSpinning(false); setPickId(null); };
  // «Слоты»: перебираем фильмы, шаг за шагом замедляясь, и останавливаемся на выбранном
  const pick = () => {
    clearTimeout(timer.current);
    const pool = bothWant.length > 1 ? bothWant.filter((it) => it.id !== pickId) : bothWant;
    const final = rand(pool);
    if (!final) return;
    const calm = bothWant.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) { setSpinning(false); setPickId(final.id); return; }
    const steps = 22;
    setSpinning(true);
    let prev = pickId;
    const tick = (i) => {
      if (i === steps - 1) { setPickId(final.id); setSpinning(false); return; }
      const next = rand(bothWant.filter((it) => it.id !== prev)).id;
      prev = next;
      setPickId(next);
      timer.current = setTimeout(() => tick(i + 1), 60 + i * i * 0.6);
    };
    tick(0);
  };
  const picked = bothWant.find((it) => it.id === pickId);

  return (
    <main className="shell">
      <header>
        <h1>Вечер кино</h1>
        <span className="muted">{user.displayName || user.email}</span>
        <button className="link" onClick={() => signOut(auth)}>Выйти</button>
      </header>

      {loadError && (
        <p className="banner" role="alert">
          Не удалось загрузить данные.{" "}
          <button className="link" onClick={() => setAttempt((n) => n + 1)}>Повторить</button>
        </p>
      )}

      <AddForm onAdd={add} items={items} />

      <section className="tonight">
        {picked ? (
          <div className={`pick ${spinning ? "spinning" : "landed"}`}>
            {picked.poster && <img key={picked.id} className="reel" src={posterUrl(picked.poster, "w154")} alt="" />}
            <div className="grow">
              <p className="muted small">{spinning ? "Крутим…" : "Сегодня смотрим"}</p>
              <h2 key={picked.id} className="reel">{picked.title}</h2>
              <span className="kind">{picked.type === "series" ? "сериал" : "фильм"}{picked.year ? `, ${picked.year}` : ""}</span>
              {!spinning && (
                <>
                  {picked.originalTitle && picked.originalTitle !== picked.title && <p className="muted small">{picked.originalTitle}</p>}
                  {picked.tags?.length > 0 && <div className="tags">{picked.tags.map((t) => <span key={t}>{t}</span>)}</div>}
                  {picked.overview && <p className="overview">{picked.overview}</p>}
                  {picked.note && <p className="note">{picked.note}</p>}
                  <div className="row wrap">
                    <button className="primary" onClick={() => { upd(picked.id, { status: "watching" }); closePick(); setTab("watching"); }}>Начинаем</button>
                    {bothWant.length > 1 && <button onClick={pick}>Крутить ещё</button>}
                    <button className="link" onClick={closePick}>Закрыть</button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="row">
            <span className="muted">
              {bothWant.length > 0 ? `Хотим оба: ${bothWant.length}` : "Пока нет фильмов, которые хотите оба"}
            </span>
            <button className="primary" disabled={bothWant.length === 0} onClick={pick}>Что смотрим сегодня?</button>
          </div>
        )}
      </section>

      <nav className="tabs">
        {STATUSES.map(([k, label]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      <nav className="chips">
        {[["all", "Все"], ["both", "Хотим оба"], ["me", "Только я"], ["partner", `Только ${partnerName}`]].map(([k, label]) => (
          <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </nav>

      {shown.length === 0 && <p className="muted empty">Здесь пусто. Добавь первый фильм выше.</p>}
      {shown.map((it) => (
        <Item key={it.id} it={it} me={me} partner={partner} users={users}
          onUpdate={(d, silent) => upd(it.id, d, silent)} onDelete={() => remove(it.id)} />
      ))}
      {toast && <div className="toast" role="alert">{toast}</div>}
      <footer className="muted small">
        Данные о фильмах: <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB</a>.
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </main>
  );
}

const norm = (s = "") => s.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const statusLabel = (it) => STATUSES.find(([k]) => k === (it.status || "want"))?.[1] || "";

// exact: тот же фильм из TMDB; иначе совпадение по названию (мягкое, ремейки бывают)
function findDup(items, r) {
  if (r.tmdbId) {
    const e = items.find((it) => it.tmdbId === r.tmdbId && it.type === r.type);
    if (e) return { item: e, exact: true };
  }
  const names = [r.title, r.originalTitle].filter(Boolean).map(norm);
  const s = items.find((it) => (!r.tmdbId || !it.tmdbId) &&
    [it.title, it.originalTitle].filter(Boolean).map(norm).some((n) => names.includes(n)));
  return s ? { item: s, exact: false } : null;
}

function AddForm({ onAdd, items }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [failed, setFailed] = useState(false);
  const [shownCount, setShownCount] = useState(6);
  const [draft, setDraft] = useState(null);
  const [tags, setTags] = useState("");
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

  const allTags = useMemo(() => [...new Set(items.flatMap((i) => i.tags || []))].sort(), [items]);
  const curTags = tags.split(",").map((t) => t.trim()).filter(Boolean);
  const toggleTag = (t) => setTags((curTags.includes(t) ? curTags.filter((x) => x !== t) : [...curTags, t]).join(", "));
  const reset = () => { setQ(""); setDraft(null); setTags(""); setNote(""); setWantIt(true); setResults([]); };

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
                    <span className="muted small"> {r.type === "series" ? "сериал" : "фильм"}{r.year && `, ${r.year}`}</span>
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
    onAdd({ ...draft, title: draft.title.trim(), note: note.trim(), tags: curTags, wantIt });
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
              <span className="muted small"> {draft.type === "series" ? "сериал" : "фильм"}{draft.year && `, ${draft.year}`}</span>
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
      <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Категории через запятую" />
      {allTags.length > 0 && (
        <div className="taglist">
          {allTags.map((t) => (
            <button type="button" key={t} className={curTags.includes(t) ? "on" : ""} onClick={() => toggleTag(t)}>{t}</button>
          ))}
        </div>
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

function Score({ label, field, it, me, partner, users, onUpdate }) {
  const mine = it[field]?.[me], theirs = it[field]?.[partner];
  return (
    <div className="score">
      <span className="muted">{label}</span>
      <span className="who me" title="Моя оценка" />
      <select value={mine || ""} onChange={(e) =>
        onUpdate({ [`${field}.${me}`]: e.target.value ? Number(e.target.value) : deleteField() })}>
        <option value="">—</option>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n}>{n}</option>)}
      </select>
      <span className="who partner" title={users[partner] || "Партнёр"} />
      <b>{theirs || "—"}</b>
    </div>
  );
}

const ROW = 36; // высота строки барабана, px (должна совпадать с --row в styles.css)

// Барабан: прокрутка с привязкой к значениям. Значение фиксируется, когда прокрутка остановилась.
function Drum({ label, values, value, onChange }) {
  const ref = useRef(null);
  const timer = useRef(0);
  const mounted = useRef(false);
  const index = Math.max(0, values.indexOf(value));

  useEffect(() => {
    const el = ref.current, top = index * ROW;
    if (Math.abs(el.scrollTop - top) > 1) el.scrollTo({ top, behavior: mounted.current ? "smooth" : "auto" });
    mounted.current = true;
  }, [index, values.length]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const settle = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const i = Math.min(values.length - 1, Math.max(0, Math.round(ref.current.scrollTop / ROW)));
      if (values[i] !== value) onChange(values[i]);
    }, 140);
  };
  const key = (e) => {
    const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    const v = values[Math.min(values.length - 1, Math.max(0, index + d))];
    if (v !== value) onChange(v);
  };

  return (
    <div className="drum">
      <span className="drum-label">{label}</span>
      <div className="drum-wrap">
        <div className="drum-view" ref={ref} tabIndex={0} role="spinbutton" aria-label={label}
          aria-valuenow={value} aria-valuemin={values[0]} aria-valuemax={values[values.length - 1]}
          onScroll={settle} onKeyDown={key}>
          {values.map((v) => <div key={v} className={v === value ? "on" : ""} onClick={() => onChange(v)}>{v}</div>)}
        </div>
      </div>
    </div>
  );
}

// Прогресс сериала: один на двоих, менять может каждый. Число серий берём из TMDB.
function Progress({ it, onUpdate }) {
  const [seasons, setSeasons] = useState(it.seasons || null);
  useEffect(() => {
    if (!it.tmdbId) return;
    const ctrl = new AbortController();
    tvSeasons(it.tmdbId, ctrl.signal).then((r) => {
      if (!r.length) return;
      setSeasons(r);
      if (JSON.stringify(r) !== JSON.stringify(it.seasons)) onUpdate({ seasons: r }, true);
    }).catch(() => {});
    return () => ctrl.abort();
  }, [it.tmdbId]);

  const cur = it.progress || { s: 1, e: 0 };
  const seasonCount = seasons ? seasons.length : Math.max(20, cur.s);
  const epCount = seasons?.[cur.s - 1] ?? Math.max(50, cur.e);
  const sValues = Array.from({ length: seasonCount }, (_, i) => i + 1);
  const eValues = Array.from({ length: epCount + 1 }, (_, i) => i);
  const left = seasons ? epCount - cur.e + seasons.slice(cur.s).reduce((a, b) => a + b, 0) : null;

  const next = () => {
    if (cur.e < epCount) onUpdate({ progress: { s: cur.s, e: cur.e + 1 } });
    else if (cur.s < seasonCount) onUpdate({ progress: { s: cur.s + 1, e: 1 } });
  };

  return (
    <div className="progress">
      <Drum label="S" values={sValues} value={cur.s} onChange={(s) => s !== cur.s && onUpdate({ progress: { s, e: 0 } })} />
      <Drum label="E" values={eValues} value={cur.e} onChange={(e) => e !== cur.e && onUpdate({ progress: { s: cur.s, e } })} />
      <div className="progress-side">
        <button onClick={next} disabled={left === 0}>+1 серия</button>
        {left !== null && <span className="muted small">{left > 0 ? `Осталось серий: ${left}` : "Все серии просмотрены"}</span>}
      </div>
    </div>
  );
}

function Item({ it, me, partner, users, onUpdate, onDelete }) {
  const status = it.status || "want";
  const wantMine = !!it.wants?.[me], wantTheirs = !!it.wants?.[partner];
  const toggleWant = () => onUpdate({ [`wants.${me}`]: wantMine ? deleteField() : true });
  const sc = { it, me, partner, users, onUpdate };
  return (
    <article className={`card ${it.poster ? "has-poster" : ""}`}>
      {it.poster && <img className="poster" src={posterUrl(it.poster)} alt="" loading="lazy" />}
      <div className="main">
      <div className="row">
        <h2>{it.title}</h2>
        <span className="kind">{it.type === "series" ? "сериал" : "фильм"}{it.year ? `, ${it.year}` : ""}</span>
      </div>
      {it.tags?.length > 0 && <div className="tags">{it.tags.map((t) => <span key={t}>{t}</span>)}</div>}
      {it.originalTitle && it.originalTitle !== it.title && <p className="muted small">{it.originalTitle}</p>}
      {it.overview && <details className="muted small"><summary>Описание</summary>{it.overview}</details>}
      {it.note && <p className="note">{it.note}</p>}
      <p className="muted small">
        Добавил(а): <span className={`who ${it.addedBy === me ? "me" : "partner"}`} /> {users[it.addedBy] || "—"}
      </p>
      <div className="row wrap">
        <button className={`want ${wantMine ? "on" : ""}`} onClick={toggleWant}>
          <span className="who me" /> {wantMine ? "Я хочу" : "Не отмечено"}
        </button>
        <span className={`want ro ${wantTheirs ? "on" : ""}`}>
          <span className="who partner" /> {wantTheirs ? `${users[partner] || "Партнёр"} хочет` : "Не отмечено"}
        </span>
        <select value={status} onChange={(e) => onUpdate({ status: e.target.value })}>
          {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {it.type === "series" && status === "watching" && <Progress it={it} onUpdate={onUpdate} />}
      <Score label="Ожидание" field="expect" {...sc} />
      {status === "done" && <Score label="Впечатление" field="rating" {...sc} />}
      <button className="link danger" onClick={() => confirm(`Удалить «${it.title}»?`) && onDelete()}>Удалить</button>
    </div>
    </article>
  );
}
