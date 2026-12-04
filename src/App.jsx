import { useMemo, useState } from "react";
import { useAuth } from "./hooks/useAuth";
import { useItems } from "./hooks/useItems";
import { useToast } from "./hooks/useToast";
import { STATUSES } from "./items";
import AddForm from "./components/AddForm";
import Item from "./components/Item";
import TonightPicker from "./components/TonightPicker";

export default function App() {
  const { toast, notify } = useToast();
  const { user, ready, loginError, login, logout } = useAuth();
  const { items, users, denied, loadError, loaded, retry, actions } = useItems(user, notify);
  const [tab, setTab] = useState("want");
  const [filter, setFilter] = useState("all");

  // Нас двое: партнёр — другой пользователь из users
  const me = user?.uid;
  const partner = Object.keys(users).find((id) => id !== me);
  const partnerName = users[partner] || "Партнёр";
  const pair = { me, partner, partnerName, users };

  const shown = useMemo(() => items.filter((it) => {
    if (it.status !== tab) return false;
    const a = !!it.wants?.[me], b = !!it.wants?.[partner];
    if (filter === "both") return a && b;
    if (filter === "me") return a && !b;
    if (filter === "partner") return b && !a;
    return true;
  }), [items, tab, filter, me, partner]);

  const bothWant = useMemo(() => items.filter((it) =>
    it.status === "want" && it.wants?.[me] && it.wants?.[partner]), [items, me, partner]);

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
      <button onClick={logout}>Выйти</button>
    </main>
  );

  if (!loaded) return (
    <main className="shell center">
      <p className="muted">Загрузка…</p>
    </main>
  );

  return (
    <main className="shell">
      <header>
        <h1>Вечер кино</h1>
        <span className="muted">{user.displayName || user.email}</span>
        <button className="link" onClick={logout}>Выйти</button>
      </header>

      {loadError && (
        <p className="banner" role="alert">
          Не удалось загрузить данные.{" "}
          <button className="link" onClick={retry}>Повторить</button>
        </p>
      )}

      <AddForm onAdd={actions.add} items={items} />

      <TonightPicker pool={bothWant} onStart={(it) => { actions.setStatus(it.id, "watching"); setTab("watching"); }} />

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
      {shown.map((it) => <Item key={it.id} it={it} pair={pair} actions={actions} />)}

      {toast && <div className="toast" role="alert">{toast}</div>}
      <footer className="muted small">
        Данные о фильмах: <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB</a>.
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </main>
  );
}
