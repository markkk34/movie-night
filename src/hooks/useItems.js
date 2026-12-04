import { useEffect, useState } from "react";
import * as db from "../db";

// Записи и пользователи из Firestore плюс действия над записями.
// Ошибки записи показываем через notify; silent — для фоновых записей, о которых пользователь не просил.
export function useItems(user, notify) {
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState({});
  const [denied, setDenied] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loaded, setLoaded] = useState(false); // пришёл первый ответ (данные или отказ)
  const [attempt, setAttempt] = useState(0);
  const me = user?.uid;

  useEffect(() => {
    // данные прошлого аккаунта не показываем: при выходе и новом входе список начинается с нуля
    setItems([]);
    setUsers({});
    setLoaded(false);
    if (!user) return;
    setDenied(false);
    setLoadError(false);
    // Если ответа нет долго (например, нет сети при первом открытии), показываем баннер вместо вечной загрузки
    const wait = setTimeout(() => { setLoadError(true); setLoaded(true); }, 8000);
    // «Нет доступа» только когда правила Firestore отказали; остальное (сеть, сбой сервера) показываем баннером
    const fail = (e) => {
      clearTimeout(wait);
      if (e?.code === "permission-denied") setDenied(true); else setLoadError(true);
      setLoaded(true);
    };
    db.saveUser(user.uid, user.displayName || user.email).catch(fail);
    const offItems = db.watchItems((list) => { clearTimeout(wait); setLoadError(false); setItems(list); setLoaded(true); }, fail);
    const offUsers = db.watchUsers(setUsers, fail);
    return () => { clearTimeout(wait); offItems(); offUsers(); };
  }, [user, attempt]);

  const run = (promise, silent) => promise.catch((e) => {
    if (silent) return;
    notify(e?.code === "permission-denied"
      ? "Нет прав на запись. Проверь, что вошёл нужным аккаунтом."
      : "Не удалось сохранить. Проверь соединение и попробуй ещё раз.");
  });

  const actions = {
    add: (data) => run(db.addItem(me, data)),
    remove: (id) => run(db.removeItem(id)),
    setStatus: (id, status) => run(db.setStatus(id, status)),
    setWant: (id, on) => run(db.setWant(id, me, on)),
    setScore: (id, field, value) => run(db.setScore(id, field, me, value)),
    setProgress: (id, progress) => run(db.setProgress(id, progress)),
    setSeasons: (id, seasons) => run(db.setSeasons(id, seasons), true),
  };

  return { items, users, denied, loadError, loaded, retry: () => setAttempt((n) => n + 1), actions };
}
