import { posterUrl } from "../tmdb";
import { STATUSES, kindLabel } from "../items";
import Progress from "./Progress";

// Оценка 1–10: своя (выбор) и партнёра (только показ)
function Score({ label, value, partnerValue, partnerName, onChange }) {
  return (
    <div className="score">
      <span className="muted">{label}</span>
      <span className="who me" title="Моя оценка" />
      <select value={value || ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">—</option>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n}>{n}</option>)}
      </select>
      <span className="who partner" title={partnerName} />
      <b>{partnerValue || "—"}</b>
    </div>
  );
}

// pair: { me, partner, partnerName, users }; actions: из useItems
export default function Item({ it, pair, actions }) {
  const { me, partner, partnerName, users } = pair;
  const wantMine = !!it.wants?.[me], wantTheirs = !!it.wants?.[partner];
  const score = (label, field) => (
    <Score label={label} value={it[field]?.[me]} partnerValue={it[field]?.[partner]} partnerName={partnerName}
      onChange={(v) => actions.setScore(it.id, field, v)} />
  );
  return (
    <article className={`card ${it.poster ? "has-poster" : ""}`}>
      {it.poster && <img className="poster" src={posterUrl(it.poster)} alt="" loading="lazy" />}
      <div className="main">
        <div className="row">
          <h2>{it.title}</h2>
          <span className="kind">{kindLabel(it)}</span>
        </div>
        {it.tags?.length > 0 && <div className="tags">{it.tags.map((t) => <span key={t}>{t}</span>)}</div>}
        {it.originalTitle && it.originalTitle !== it.title && <p className="muted small">{it.originalTitle}</p>}
        {it.overview && <details className="muted small"><summary>Описание</summary>{it.overview}</details>}
        {it.note && <p className="note">{it.note}</p>}
        <p className="muted small">
          Добавил(а): <span className={`who ${it.addedBy === me ? "me" : "partner"}`} /> {users[it.addedBy] || "—"}
        </p>
        <div className="row wrap">
          <button className={`want ${wantMine ? "on" : ""}`} onClick={() => actions.setWant(it.id, !wantMine)}>
            <span className="who me" /> {wantMine ? "Я хочу" : "Не отмечено"}
          </button>
          <span className={`want ro ${wantTheirs ? "on" : ""}`}>
            <span className="who partner" /> {wantTheirs ? `${partnerName} хочет` : "Не отмечено"}
          </span>
          <select value={it.status} onChange={(e) => actions.setStatus(it.id, e.target.value)}>
            {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        {it.type === "series" && it.status === "watching" && <Progress it={it} actions={actions} />}
        {score("Ожидание", "expect")}
        {it.status === "done" && score("Впечатление", "rating")}
        <button className="link danger" onClick={() => confirm(`Удалить «${it.title}»?`) && actions.remove(it.id)}>Удалить</button>
      </div>
    </article>
  );
}
