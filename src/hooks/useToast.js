import { useEffect, useRef, useState } from "react";

// Короткое сообщение внизу экрана (исчезает через 5 секунд)
export function useToast() {
  const [toast, setToast] = useState("");
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const notify = (text) => {
    clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(""), 5000);
  };
  return { toast, notify };
}
