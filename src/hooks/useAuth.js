import { useEffect, useState } from "react";
import { getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from "firebase/auth";
import { auth, provider } from "../firebase";

const LOGIN_FAILED = "Не удалось войти. Попробуй ещё раз.";

export function useAuth() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [loginError, setLoginError] = useState("");

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setReady(true); }), []);
  useEffect(() => { getRedirectResult(auth).catch(() => setLoginError(LOGIN_FAILED)); }, []);

  // Вход всплывающим окном; если браузер его не даёт (часто на телефонах), переходим на вход с переадресацией
  const login = async () => {
    setLoginError("");
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
        signInWithRedirect(auth, provider).catch(() => setLoginError(LOGIN_FAILED));
      } else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
        setLoginError(LOGIN_FAILED);
      }
    }
  };

  return { user, ready, loginError, login, logout: () => signOut(auth) };
}
