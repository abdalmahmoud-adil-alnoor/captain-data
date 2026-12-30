import { POS } from './lib.js';
import { formatPrice } from './model.js';

export const WORKER_URL = 'https://fpl-proxy.sokar8893.workers.dev';
export const shirtUrl = p => `https://fantasy.premierleague.com/dist/img/shirts/standard/shirt_${p.team_code}${p.element_type === 1 ? '_1' : ''}-66.webp`;
export const badgeUrl = code => `https://resources.premierleague.com/premierleague/badges/50/t${code}.png`;

export function PlayerRow({ p, right, sub }) {
  return (
    <div className="player-row">
      <img className="shirt" src={shirtUrl(p)} alt="" width="34" height="44" loading="lazy" />
      <div className="player-main">
        <strong>{p.web_name}</strong>
        <span className="player-meta">{p.teamInfo?.short_name || ''} · {POS[p.element_type]} · <bdi dir="ltr">{formatPrice(p.now_cost)}</bdi></span>
        {sub ? <span className="player-sub">{sub}</span> : null}
      </div>
      <div className="player-right">{right}</div>
    </div>
  );
}

export function SectionTitle({ title, hint, action }) {
  return (
    <div className="section-head">
      <div><h2>{title}</h2>{hint && <p>{hint}</p>}</div>
      {action}
    </div>
  );
}

export function Empty({ text }) { return <p className="empty">{text}</p>; }

export function Fdr({ value }) {
  if (!value) return null;
  return <span className={`fdr fdr-${value}`} title="صعوبة المباراة" aria-label={`صعوبة المباراة ${value}`}>صعوبة <bdi dir="ltr">{value}</bdi></span>;
}

export function IdForm({ label, value, onChange, onSubmit, loading, help }) {
  return (
    <form className="id-form" onSubmit={e => { e.preventDefault(); onSubmit(); }}>
      <label>{label}
        <input inputMode="numeric" pattern="[0-9]*" value={value} onChange={e => onChange(e.target.value.replace(/\D/g, ''))} placeholder="مثال: 1234567" aria-label={label} />
      </label>
      <button type="submit" disabled={loading || !value}>{loading ? 'جار التحميل' : 'عرض'}</button>
      {help && <p className="help">{help}</p>}
    </form>
  );
}
