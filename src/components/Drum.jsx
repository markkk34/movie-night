import { useEffect, useRef } from "react";

const ROW = 36; // высота строки барабана, px (должна совпадать с --row в styles.css)

// Барабан: прокрутка с привязкой к значениям. Значение фиксируется, когда прокрутка остановилась.
export default function Drum({ label, values, value, onChange }) {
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
