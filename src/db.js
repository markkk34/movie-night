// Всё общение с Firestore. Остальной код не знает про точечные пути и deleteField().
import {
  addDoc, collection, deleteDoc, deleteField, doc, onSnapshot,
  orderBy, query, serverTimestamp, setDoc, updateDoc,
} from "firebase/firestore";
import { db } from "./firebase";

const item = (id) => doc(db, "items", id);

export const saveUser = (uid, name) => setDoc(doc(db, "users", uid), { name }, { merge: true });

// status в старых записях может отсутствовать: приводим к "want" один раз здесь
export const watchItems = (onData, onError) => onSnapshot(
  query(collection(db, "items"), orderBy("createdAt", "desc")),
  (s) => onData(s.docs.map((d) => {
    const data = d.data();
    return { id: d.id, ...data, status: data.status || "want" };
  })),
  onError);

export const watchUsers = (onData, onError) => onSnapshot(
  collection(db, "users"),
  (s) => onData(Object.fromEntries(s.docs.map((d) => [d.id, d.data().name]))),
  onError);

export const addItem = (uid, { wantIt = true, ...data }) => addDoc(collection(db, "items"), {
  ...data, status: "want", wants: wantIt ? { [uid]: true } : {},
  addedBy: uid, createdAt: serverTimestamp(),
});
export const removeItem = (id) => deleteDoc(item(id));
export const setStatus = (id, status) => updateDoc(item(id), { status });
export const setWant = (id, uid, on) => updateDoc(item(id), { [`wants.${uid}`]: on ? true : deleteField() });
// field: "expect" | "rating"; value: число или null (убрать оценку)
export const setScore = (id, field, uid, value) => updateDoc(item(id), { [`${field}.${uid}`]: value ?? deleteField() });
export const setProgress = (id, progress) => updateDoc(item(id), { progress });
export const setSeasons = (id, seasons) => updateDoc(item(id), { seasons });
