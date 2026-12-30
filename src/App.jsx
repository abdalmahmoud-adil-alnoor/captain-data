import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  POS, availabilityAlerts, computeStandings, consensusSquad, countdownParts,
  enrichPlayers, fixtureState, fmtInt, formatRiyadhDay, formatRiyadhStamp,
  formatRiyadhTime, gameweeks, num, priceRadar, riyadhDayKey, signed, statusLabel,
} from './lib.js';
import { formatPrice } from './model.js';
import { Empty, Fdr, PlayerRow, SectionTitle, badgeUrl } from './ui.jsx';

const API = 'https://fpl-proxy.sokar8893.workers.dev';
const CACHE_MS = 10 * 60 * 1000;
const LIVE_REFRESH_MS = 5 * 60 * 1000;

// Single cached data layer: bootstrap + fixtures are fetched once, kept in
// memory for 10 minutes, and shared by every tab. Manual refresh forces a
// reload; while a match is live only fixtures are refetched every 5 minutes.
let cache = null;
let inflight = null;

async function fetchJson(path) {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function loadAll(force = false) {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = (async () => {
    const [bootstrap, fixtures] = await Promise.all([fetchJson('/api/bootstrap'), fetchJson('/api/fixtures')]);
    cache = { bootstrap, fixtures: Array.isArray(fixtures) ? fixtures : [], at: Date.now() };
    return cache;
  })();
  return inflight.finally(() => { inflight = null; });
}

const Pitch = lazy(() => import('./pages.jsx').then(m => ({ default: m.Pitch })));
const Tools = lazy(() => import('./pages.jsx').then(m => ({ default: m.Tools })));
const Fixtures = lazy(() => import('./pages.jsx').then(m => ({ default: m.Fixtures })));
const Radar = lazy(() => import('./pages.jsx').then(m => ({ default: m.Radar })));
const League = lazy(() => import('./pages.jsx').then(m => ({ default: m.League })));
const Sim = lazy(() => import('./pages.jsx').then(m => ({ default: m.Sim })));
const About = lazy(() => import('./pages.jsx').then(m => ({ default: m.About })));

const TABS = [
  { id: 'home', label: 'الرئيسية', icon: 'home' },
  { id: 'fixtures', label: 'المباريات', icon: 'calendar' },
  { id: 'tools', label: 'الكابتن', icon: 'target' },
  { id: 'pitch', label: 'فريقي', icon: 'pitch' },
  { id: 'radar', label: 'الأسعار', icon: 'radar' },
  { id: 'league', label: 'الدوريات', icon: 'trophy' },
  { id: 'sim', label: 'المحاكي', icon: 'swap' },
  { id: 'about', label: 'عن الموقع', icon: 'info' },
];
const ALIASES = {
  '': 'home', leagues: 'league', decisions: 'pitch', simulator: 'sim',
  prices: 'radar', xpts: 'tools', captain: 'tools', hit: 'sim', privacy: 'about',
};
const MORE_TABS = ['radar', 'league', 'sim', 'about'];
const YEAR = new Date().getFullYear();

function tabFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0].toLowerCase();
  if (TABS.some(t => t.id === raw)) return raw;
  return ALIASES[raw] || 'home';
}

function Icon({ name }) {
  const paths = {
    home: <><path d="M4 11 12 4l8 7" /><path d="M6 9.5V20h12V9.5" /><path d="M10 20v-5h4v5" /></>,
    calendar: <><rect x="4" y="5.5" width="16" height="15" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
    target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
    pitch: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M12 5v14" /><circle cx="12" cy="12" r="2.6" /></>,
    radar: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12 18 6" /><circle cx="15.5" cy="15" r="1" fill="currentColor" /></>,
    trophy: <><path d="M7 4h10v5a5 5 0 0 1-10 0Z" /><path d="M7 5H4a3 3 0 0 0 3.2 4M17 5h3a3 3 0 0 1-3.2 4M12 14v3M8.5 20h7M10 17h4l.6 3H9.4Z" /></>,
    swap: <><path d="M4 8h13M14 4.5 17.5 8 14 11.5M20 16H7M10 12.5 6.5 16l3.5 3.5" /></>,
    info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5" /><circle cx="12" cy="8" r="1" fill="currentColor" /></>,
    more: <><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" /></>,
    refresh: <><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 3.5V8h-4.5" /></>,
    chevron: <path d="m6 9.5 6 6 6-6" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
  };
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
  );
}

function Skeleton() {
  return (
    <div className="skeleton-wrap" aria-busy="true" aria-label="جار التحميل">
      <div className="sk sk-hero" /><div className="sk sk-line" /><div className="sk sk-card" /><div className="sk sk-card" />
    </div>
  );
}

function MatchRow({ f, teamById }) {
  const h = teamById.get(f.team_h), a = teamById.get(f.team_a), st = fixtureState(f);
  return (
    <article className="match">
      <div className="match-team"><span className="match-team-main"><img src={badgeUrl(h?.code)} alt="" width="26" height="26" loading="lazy" /><span className="match-team-name">{h?.name}</span></span><Fdr value={f.team_h_difficulty} /></div>
      <div className="match-mid">
        {st === 'upcoming'
          ? <><b dir="ltr">{formatRiyadhTime(f.kickoff_time)}</b><small>الرياض</small></>
          : <><b dir="ltr">{f.team_h_score ?? 0} - {f.team_a_score ?? 0}</b>
            <small className={st === 'live' ? 'live' : ''}>{st === 'live' ? `مباشر ${f.minutes}'` : 'منتهية'}</small></>}
      </div>
      <div className="match-team away"><span className="match-team-main"><span className="match-team-name">{a?.name}</span><img src={badgeUrl(a?.code)} alt="" width="26" height="26" loading="lazy" /></span><Fdr value={f.team_a_difficulty} /></div>
    </article>
  );
}

function Home({ data, go }) {
  const [now, setNow] = useState(() => Date.now());
  const [market, setMarket] = useState('in');
  const [squadOpen, setSquadOpen] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const { current, next, players, fixtures, teams } = data;
  const teamById = useMemo(() => new Map(teams.map(t => [t.id, t])), [teams]);
  const liveCount = fixtures.filter(f => fixtureState(f, now) === 'live').length;
  const cd = next?.deadline_time ? countdownParts(next.deadline_time, now) : null;
  const mostCaptained = players.find(p => p.id === current?.most_captained);

  const todayKey = riyadhDayKey(new Date(now).toISOString());
  const today = fixtures.filter(f => riyadhDayKey(f.kickoff_time) === todayKey)
    .sort((a, b) => new Date(a.kickoff_time) - new Date(b.kickoff_time));
  const remaining = fixtures.filter(f => f.event === current?.id && fixtureState(f, now) !== 'finished')
    .sort((a, b) => new Date(a.kickoff_time || 0) - new Date(b.kickoff_time || 0));
  const shownMatches = today.length ? today : remaining;

  const captains = useMemo(() => [...players].filter(p => p.status === 'a').sort((a, b) => b.xp - a.xp).slice(0, 5), [players]);
  const marketRows = useMemo(() => [...players]
    .sort((a, b) => market === 'in' ? b.transfers_in_event - a.transfers_in_event : b.transfers_out_event - a.transfers_out_event)
    .slice(0, 5), [players, market]);
  const radar = useMemo(() => priceRadar(players), [players]);
  const injuries = useMemo(() => availabilityAlerts(players).slice(0, 5), [players]);
  const consensus = useMemo(() => consensusSquad(players), [players]);
  const standings = useMemo(() => computeStandings(teams, fixtures), [teams, fixtures]);
  const priceCell = p => (
    <span className={p.cost_change_event > 0 ? 'up' : 'down'}>
      <b dir="ltr">{p.cost_change_event > 0 ? '+' : ''}{(p.cost_change_event / 10).toFixed(1)}</b>
      <small>تغير الجولة</small>
    </span>
  );

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-top">
          <div>
            <p className="hero-kicker">Captain Data · قرارات الفانتسي بالأرقام</p>
            <h1>{current ? `الجولة ${current.id} ${current.finished ? 'انتهت' : 'جارية الآن'}` : 'موسم الفانتسي'}</h1>
            <p className="hero-sub">
              {liveCount > 0
                ? <span className="live-badge"><i />{liveCount === 1 ? 'مباراة مباشرة الآن' : `${liveCount} مباريات مباشرة الآن`}</span>
                : next ? `الموعد النهائي للجولة ${next.id}: ${formatRiyadhStamp(next.deadline_time)}` : 'لا جولة قادمة مجدولة'}
            </p>
          </div>
          {cd && (
            <div className="countdown" dir="ltr" aria-label="العد التنازلي للموعد النهائي">
              {[['يوم', cd.days], ['ساعة', cd.hours], ['دقيقة', cd.minutes]].map(([label, v]) => (
                <span className="cd-box" key={label}><b>{String(v).padStart(2, '0')}</b><small>{label}</small></span>
              ))}
              <span className="cd-box cd-sec"><b key={cd.seconds}>{String(cd.seconds).padStart(2, '0')}</b><small>ثانية</small></span>
            </div>
          )}
        </div>
        <div className="hero-stats">
          <div><span>تبديلات الجولة</span><strong dir="ltr">{fmtInt(current?.transfers_made)}</strong></div>
          <div><span>متوسط النقاط</span><strong dir="ltr">{current?.average_entry_score ?? '-'}</strong></div>
          <div><span>أعلى نقاط</span><strong dir="ltr">{current?.highest_score ?? '-'}</strong></div>
          <div><span>الأكثر كابتنة</span><strong>{mostCaptained?.web_name || '-'}</strong></div>
        </div>
      </section>

      <div className="dash-grid">
        <section className="card">
          <SectionTitle title={today.length ? 'مباريات اليوم' : 'المتبقي من الجولة الحالية'}
            hint={today.length ? `${formatRiyadhDay(new Date(now).toISOString())} · بتوقيت الرياض` : 'بتوقيت الرياض'}
            action={<button className="link-btn" onClick={() => go('fixtures')}>كل المباريات</button>} />
          <div className="list-card flat">
            {shownMatches.map(f => <MatchRow key={f.id} f={f} teamById={teamById} />)}
            {!shownMatches.length && <Empty text="لا مباريات متبقية في الجولة الحالية." />}
          </div>
        </section>

        <section className="card">
          <SectionTitle title="أفضل كابتن للجولة القادمة" hint={next ? `حسب النقاط المتوقعة في الجولة ${next.id}` : 'حسب النقاط المتوقعة'}
            action={<button className="link-btn" onClick={() => go('tools')}>كل اللاعبين</button>} />
          <div className="list-card flat">
            {captains.map((p, i) => (
              <div key={p.id} className={i === 0 ? 'captain-top' : ''}>
                <PlayerRow p={p} sub={<span className="nowrap">ضد <bdi dir="ltr">{p.opponentShort}</bdi> {p.home ? '(داخل الأرض)' : '(خارج الأرض)'}</span>}
                  right={<span className="xp"><b dir="ltr">{p.xp}</b><small>{i === 0 ? 'الخيار الأول' : 'نقطة متوقعة'}</small></span>} />
                <span className="xp-bar home-xp"><i style={{ width: `${Math.min(100, p.xp * 11)}%` }} /></span>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <SectionTitle title="حركة السوق في الجولة" hint="الأكثر دخولاً وخروجاً من تشكيلات المدربين" />
          <div className="chips toggle" role="tablist" aria-label="اتجاه السوق">
            <button role="tab" aria-selected={market === 'in'} className={market === 'in' ? 'on' : ''} onClick={() => setMarket('in')}>الأكثر شراء</button>
            <button role="tab" aria-selected={market === 'out'} className={market === 'out' ? 'on' : ''} onClick={() => setMarket('out')}>الأكثر بيعاً</button>
          </div>
          <div className="list-card flat">
            {marketRows.map(p => (
              <PlayerRow key={p.id} p={p} sub={<>صافي <bdi dir="ltr">{signed(p.netTransfers)}</bdi></>}
                right={<span className={market === 'in' ? 'up' : 'down'}><b dir="ltr">{fmtInt(market === 'in' ? p.transfers_in_event : p.transfers_out_event)}</b><small>{market === 'in' ? 'عملية شراء' : 'عملية بيع'}</small></span>} />
            ))}
          </div>
        </section>

        <section className="card">
          <SectionTitle title="الأسعار في الجولة" hint="من صعد ومن هبط سعره فعلياً"
            action={<button className="link-btn" onClick={() => go('radar')}>رادار الأسعار</button>} />
          <div className="two-col tight">
            <div><h3 className="mini-title up">صاعدون</h3><div className="list-card flat">
              {radar.risers.slice(0, 5).map(p => <PlayerRow key={p.id} p={p} right={priceCell(p)} />)}
              {!radar.risers.length && <Empty text="لا صعود بعد." />}
            </div></div>
            <div><h3 className="mini-title down">هابطون</h3><div className="list-card flat">
              {radar.fallers.slice(0, 5).map(p => <PlayerRow key={p.id} p={p} right={priceCell(p)} />)}
              {!radar.fallers.length && <Empty text="لا هبوط بعد." />}
            </div></div>
          </div>
        </section>

        <section className="card">
          <SectionTitle title="تنبيهات الإصابات والتوفر" hint="الأعلى ملكية بين المشكوك فيهم والمصابين والموقوفين" />
          <div className="list-card flat">
            {injuries.map(p => (
              <PlayerRow key={p.id} p={p} sub={p.news || statusLabel(p)}
                right={<span className="warn-chip"><span>{statusLabel(p)}</span><small dir="ltr">{num(p.selected_by_percent).toFixed(1)}%</small></span>} />
            ))}
            {!injuries.length && <Empty text="لا تنبيهات توفر حالياً." />}
          </div>
        </section>

        <section className="card">
          <SectionTitle title="تشكيلة الإجماع" hint="الأعلى ملكية ضمن ميزانية 100.0 وحد 3 لاعبين من النادي" />
          <div className="squad-summary">
            <div><span>التكلفة</span><strong dir="ltr">£{consensus.cost.toFixed(1)}m</strong></div>
            <div><span>في البنك</span><strong dir="ltr">£{consensus.bank.toFixed(1)}m</strong></div>
            <div><span>الكابتن</span><strong>{consensus.captain?.web_name || '-'}</strong></div>
          </div>
          <button className="ghost wide" aria-expanded={squadOpen} onClick={() => setSquadOpen(o => !o)}>
            {squadOpen ? 'إخفاء التشكيلة' : 'عرض التشكيلة كاملة'}
            <span className={squadOpen ? 'chev open' : 'chev'}><Icon name="chevron" /></span>
          </button>
          {squadOpen && (
            <div className="squad-body">
              {[1, 2, 3, 4].map(pos => (
                <div className="pos-group" key={pos}>
                  <h3 className="mini-title">{POS[pos]}</h3>
                  <div className="squad-chips">
                    {consensus.squad.filter(p => p.element_type === pos)
                      .sort((a, b) => num(b.selected_by_percent) - num(a.selected_by_percent))
                      .map(p => (
                        <span className={consensus.captain?.id === p.id ? 'squad-chip captain-chip' : 'squad-chip'} key={p.id}>
                          {p.web_name}{consensus.captain?.id === p.id ? ' · كابتن' : ''}
                          <bdi dir="ltr">{formatPrice(p.now_cost)}</bdi>
                          <small dir="ltr">{num(p.selected_by_percent).toFixed(1)}%</small>
                        </span>
                      ))}
                  </div>
                </div>
              ))}
              <p className="method">تشكيلة مرجعية من ملكية المدربين، وليست توصية شراء مباشرة. راجع الإصابات والموعد النهائي قبل أي تبديل.</p>
            </div>
          )}
        </section>
      </div>

      <section className="card standings-card">
        <SectionTitle title="ترتيب الدوري الإنجليزي" hint="محسوب من نتائج المباريات المنتهية" />
        <table className="standings">
          <thead><tr>
            <th scope="col">#</th><th scope="col" className="team-col">الفريق</th>
            <th scope="col">لعب</th><th scope="col" className="col-hide">فاز</th>
            <th scope="col" className="col-hide">تعادل</th><th scope="col" className="col-hide">خسر</th>
            <th scope="col">الفارق</th><th scope="col">النقاط</th>
          </tr></thead>
          <tbody>
            {standings.map(r => (
              <tr key={r.id} className={r.position <= 4 ? 'zone-top' : r.position >= 18 ? 'zone-rel' : ''}>
                <td dir="ltr">{r.position}</td>
                <td className="team-col"><span className="team-cell"><img src={badgeUrl(r.code)} alt="" width="22" height="22" loading="lazy" /><span className="team-name-full">{r.name}</span><span className="team-name-short" dir="ltr">{r.short}</span></span></td>
                <td dir="ltr">{r.played}</td>
                <td className="col-hide" dir="ltr">{r.won}</td>
                <td className="col-hide" dir="ltr">{r.drawn}</td>
                <td className="col-hide" dir="ltr">{r.lost}</td>
                <td dir="ltr">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                <td dir="ltr"><strong>{r.points}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState(tabFromHash);
  const [raw, setRaw] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const rawRef = useRef(null);
  useEffect(() => { rawRef.current = raw; }, [raw]);

  const go = useCallback(id => {
    setSheetOpen(false);
    if (tabFromHash() === id && window.location.hash) {
      setTab(id);
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } else {
      window.location.hash = `/${id}`;
    }
  }, []);

  useEffect(() => {
    const onHash = () => {
      setTab(tabFromHash());
      setSheetOpen(false);
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const label = TABS.find(t => t.id === tab)?.label;
    document.title = tab === 'home' ? 'Captain Data | قرارات الفانتسي بالأرقام' : `Captain Data | ${label}`;
  }, [tab]);

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const result = await loadAll(force);
      setRaw(result);
      setUpdatedAt(result.at);
      setError('');
    } catch {
      setError(rawRef.current
        ? 'تعذر تحديث البيانات، وما زالت النسخة الأخيرة معروضة.'
        : 'تعذر جلب بيانات الفانتسي. تحقق من الاتصال وحاول مجدداً.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(false); }, [load]);

  // Fixtures-only refresh every 5 minutes, and only around live matches:
  // a fixture counts when fixtureState says live, or its kickoff has passed
  // within the live window but the started flag has not caught up yet.
  useEffect(() => {
    const t = setInterval(async () => {
      const current = rawRef.current;
      if (!current) return;
      const now = Date.now();
      const nearLive = current.fixtures.some(f => {
        if (fixtureState(f, now) === 'live') return true;
        const kickoff = f.kickoff_time ? new Date(f.kickoff_time).getTime() : Infinity;
        return !f.finished && kickoff <= now && now - kickoff < 3.5 * 3600000;
      });
      if (!nearLive) return;
      try {
        const fixtures = await fetchJson('/api/fixtures');
        if (Array.isArray(fixtures)) {
          if (cache) cache = { ...cache, fixtures };
          setRaw(r => (r ? { ...r, fixtures } : r));
          setUpdatedAt(Date.now());
        }
      } catch { /* keep showing the last fixtures */ }
    }, LIVE_REFRESH_MS);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onKey = e => { if (e.key === 'Escape') setSheetOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  const data = useMemo(() => {
    if (!raw) return null;
    const events = raw.bootstrap?.events || [];
    const teams = raw.bootstrap?.teams || [];
    const { current, next, previous } = gameweeks(events);
    const players = enrichPlayers(raw.bootstrap?.elements || [], teams, raw.fixtures, next?.id ?? current?.id);
    return { players, teams, fixtures: raw.fixtures, events, current, next, previous };
  }, [raw]);

  const liveNow = data?.fixtures.some(f => fixtureState(f) === 'live');

  const page = () => {
    if (tab === 'league') return <League />;
    if (!data) return null;
    switch (tab) {
      case 'fixtures': return <Fixtures data={data} />;
      case 'tools': return <Tools data={data} />;
      case 'pitch': return <Pitch data={data} />;
      case 'radar': return <Radar data={data} />;
      case 'sim': return <Sim data={data} />;
      case 'about': return <About data={data} />;
      default: return <Home data={data} go={go} />;
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => go('home')} aria-label="Captain Data، الرئيسية">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14" /><circle cx="12" cy="12" r="2.8" />
            </svg>
          </span>
          <span className="brand-text"><strong dir="ltr">Captain Data</strong><small>قرارات الفانتسي بالأرقام</small></span>
        </button>
        <nav className="nav" aria-label="التنقل الرئيسي">
          {TABS.map(t => (
            <button key={t.id} className={tab === t.id ? 'nav-link on' : 'nav-link'}
              aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>{t.label}</button>
          ))}
        </nav>
        <div className="topbar-actions">
          {data?.current && (
            <span className="gw-pill">{liveNow && <i className="live-dot" aria-hidden="true" />}الجولة <b dir="ltr">{data.current.id}</b></span>
          )}
          <button className={refreshing ? 'icon-btn spinning' : 'icon-btn'} onClick={() => load(true)}
            disabled={refreshing || loading} aria-label="تحديث البيانات" title="تحديث البيانات">
            <Icon name="refresh" />
          </button>
        </div>
      </header>

      <main className="main">
        {error && (
          <p className="alert" role="alert">{error}
            {!raw && <button className="link-btn alert-retry" onClick={() => load(true)}>إعادة المحاولة</button>}
          </p>
        )}
        {loading && !raw && tab !== 'league' ? <Skeleton /> : (
          <div className="page-wrap" key={tab}>
            <Suspense fallback={<Skeleton />}>{page()}</Suspense>
          </div>
        )}
      </main>

      <footer className="footer">
        <div className="footer-grid">
          <div className="footer-about">
            <strong dir="ltr">Captain Data</strong>
            <p>منصة عربية مستقلة لقرارات Fantasy Premier League: الموعد النهائي والعد التنازلي، النقاط المتوقعة واختيار الكابتن، حركة السوق والأسعار، الإصابات، المباريات بتوقيت الرياض، وتخطيط التبديلات. ليست تابعة رسمياً لـ Fantasy Premier League أو Premier League.</p>
            <p className="footer-source">المصدر: بيانات Fantasy Premier League الرسمية عبر وسيط بيانات. آخر تحديث: {updatedAt ? formatRiyadhStamp(new Date(updatedAt).toISOString()) : 'جار التحميل'}.</p>
          </div>
          <nav className="footer-links" aria-label="أدوات الموقع">
            <h2>الأدوات</h2>
            {TABS.filter(t => t.id !== 'home').map(t => (
              <button key={t.id} onClick={() => go(t.id)}>{t.label}</button>
            ))}
          </nav>
          <div className="footer-links">
            <h2>المطور</h2>
            <p className="footer-dev">Abdalmahmoud Adil Alnoor</p>
            <a href="https://abdalmahmoud-adil.pages.dev" target="_blank" rel="noreferrer">الموقع الشخصي</a>
            <a href="https://www.linkedin.com/in/abdalmahmoud-adil-data" target="_blank" rel="noreferrer">LinkedIn</a>
            <a href="https://github.com/abdalmahmoud-adil-alnoor/captain-data" target="_blank" rel="noreferrer">مستودع GitHub</a>
          </div>
        </div>
        <p className="footer-bottom">© <span dir="ltr">{YEAR}</span> Abdalmahmoud Adil Alnoor · Captain Data. النقاط المتوقعة ومؤشرات الأسعار تقديرات للمساعدة على القرار، وليست ضماناً.</p>
      </footer>

      <nav className="bottom-nav" aria-label="التنقل السفلي">
        {TABS.slice(0, 4).map(t => (
          <button key={t.id} className={tab === t.id ? 'bn-item on' : 'bn-item'}
            aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
            <Icon name={t.icon} /><span>{t.label}</span>
          </button>
        ))}
        <button className={MORE_TABS.includes(tab) || sheetOpen ? 'bn-item on' : 'bn-item'}
          aria-expanded={sheetOpen} aria-haspopup="dialog" onClick={() => setSheetOpen(o => !o)}>
          <Icon name="more" /><span>المزيد</span>
        </button>
      </nav>

      {sheetOpen && (
        <div className="sheet-overlay" onClick={() => setSheetOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="أقسام إضافية" onClick={e => e.stopPropagation()}>
            <div className="sheet-head">
              <strong>أقسام إضافية</strong>
              <button className="icon-btn sheet-close" onClick={() => setSheetOpen(false)} aria-label="إغلاق"><Icon name="close" /></button>
            </div>
            {TABS.filter(t => MORE_TABS.includes(t.id)).map(t => (
              <button key={t.id} className={tab === t.id ? 'sheet-item on' : 'sheet-item'} onClick={() => go(t.id)}>
                <Icon name={t.icon} /><span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
