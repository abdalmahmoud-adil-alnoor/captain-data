import { useMemo, useState } from 'react';
import { POS, fixtureState, formatRiyadhDay, formatRiyadhTime, riyadhDayKey, priceRadar, availabilityAlerts, statusLabel, fmtInt, signed, num } from './lib.js';
import { formatPrice } from './model.js';
import { PlayerRow, SectionTitle, Empty, Fdr, IdForm, WORKER_URL, badgeUrl, shirtUrl } from './ui.jsx';

const stored = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const store = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };

export function Pitch({ data }) {
  const [teamId, setTeamId] = useState(() => stored('captaindata_teamId'));
  const [state, setState] = useState({ loading: false, error: '', team: null, ai: '', aiLoading: false });
  const [selected, setSelected] = useState(null);
  const load = async () => {
    if (!/^\d+$/.test(teamId)) return;
    store('captaindata_teamId', teamId);
    setState(s => ({ ...s, loading: true, error: '', ai: '' }));
    try {
      const res = await fetch(`${WORKER_URL}/api/team-picks/${teamId}`);
      if (!res.ok) throw new Error('bad');
      const team = await res.json();
      if (!team.picks?.length) throw new Error('bad');
      setState(s => ({ ...s, loading: false, team }));
    } catch { setState(s => ({ ...s, loading: false, error: 'تعذر جلب الفريق. تأكد من رقم الفريق وحاول مجدداً.' })); }
  };
  const picks = useMemo(() => {
    if (!state.team) return [];
    return state.team.picks.map(pick => ({ pick, p: data.players.find(x => x.id === pick.element) })).filter(x => x.p);
  }, [state.team, data.players]);
  const analyze = async () => {
    setState(s => ({ ...s, aiLoading: true }));
    const names = picks.slice(0, 11).map(x => `${x.p.web_name}${x.pick.is_captain ? ' (كابتن)' : ''}`).join('، ');
    const prompt = `أنت محلل فانتسي بريميرليج. الجولة الحالية ${data.current?.id} والقادمة ${data.next?.id}. تشكيلة المستخدم الأساسية: ${names}. اكتب تحليلاً عربياً موجزاً بعناوين قصيرة: نقاط القوة، المخاطر، أولوية تبديل واحدة، وبديل كابتن. لا تخترع إصابات أو أسعاراً غير مذكورة.`;
    try {
      const ai = await fetch(`${WORKER_URL}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) }).then(r => r.json());
      setState(s => ({ ...s, aiLoading: false, ai: ai.ai_text || 'تعذر إنشاء التحليل الآن.' }));
    } catch { setState(s => ({ ...s, aiLoading: false, ai: 'تعذر إنشاء التحليل الآن. بيانات تشكيلتك أعلاه ما زالت متاحة.' })); }
  };
  return (
    <section className="page">
      <SectionTitle title="فريقي" hint="تشكيلتك الحالية، نقاط الجولة، والتنبيهات قبل الموعد النهائي." />
      <IdForm label="رقم الفريق Team ID" value={teamId} onChange={setTeamId} onSubmit={load} loading={state.loading}
        help="تجده في رابط صفحة Points في موقع الفانتسي الرسمي، بين entry و event. يحفظ على جهازك فقط." />
      {state.error && <p className="alert" role="alert">{state.error}</p>}
      {state.team && <>
        <div className="stat-strip">
          <div><span>الفريق</span><strong>{state.team.name || 'فريقك'}</strong></div>
          <div><span>نقاط الجولة</span><strong dir="ltr">{state.team.summary_event_points ?? 0}</strong></div>
          <div><span>المجموع</span><strong dir="ltr">{fmtInt(state.team.summary_overall_points)}</strong></div>
          <div><span>الترتيب</span><strong dir="ltr">{fmtInt(state.team.summary_overall_rank)}</strong></div>
        </div>
        <div className="pitch" aria-label="تشكيلة الفريق">
          {[1, 2, 3, 4].map(pos => (
            <div className="pitch-row" key={pos}>
              {picks.slice(0, 11).filter(x => x.p.element_type === pos).map(({ pick, p }) => (
                <button key={p.id} className={`pitch-player ${selected?.id === p.id ? 'active' : ''}`} onClick={() => setSelected(p)}>
                  <img src={shirtUrl(p)} alt="" width="40" height="52" loading="lazy" />
                  {pick.is_captain && <em>C</em>}{pick.is_vice_captain && <em className="vice">V</em>}
                  <strong>{p.web_name}</strong>
                  <span dir="ltr">{p.event_points * (pick.multiplier || 1)} pts</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        {selected && <div className="detail-card" role="status">
          <strong>{selected.web_name}</strong>
          <span>{selected.teamInfo?.name} · {POS[selected.element_type]} · <bdi dir="ltr">{formatPrice(selected.now_cost)}</bdi></span>
          <span>المباراة القادمة: {selected.opponentShort} {selected.home ? '(داخل الأرض)' : '(خارج الأرض)'} · نقاط متوقعة <b dir="ltr">{selected.xp}</b> · {selected.reason}</span>
          {selected.news && <span className="warn-text">{selected.news}</span>}
        </div>}
        <h3>الدكة</h3>
        <div className="list-card">{picks.slice(11).map(({ p }) => <PlayerRow key={p.id} p={p} right={<b dir="ltr">{p.event_points}</b>} />)}</div>
        <button className="primary" onClick={analyze} disabled={state.aiLoading}>{state.aiLoading ? 'جار التحليل' : 'تحليل التشكيلة'}</button>
        {state.ai && <article className="ai-card">{state.ai.split('\n').filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}</article>}
      </>}
    </section>
  );
}

export function Tools({ data }) {
  const [pos, setPos] = useState(0);
  const [query, setQuery] = useState('');
  const [compare, setCompare] = useState([]);
  const rows = useMemo(() => data.players
    .filter(p => (!pos || p.element_type === pos) && p.web_name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.xp - a.xp).slice(0, 30), [data.players, pos, query]);
  const toggle = p => setCompare(c => c.some(x => x.id === p.id) ? c.filter(x => x.id !== p.id) : [...c.slice(-1), p]);
  return (
    <section className="page">
      <SectionTitle title="النقاط المتوقعة والكابتن" hint={`للجولة ${data.next?.id ?? ''}، مع الخصم وصعوبة المباراة وسبب الرقم.`} />
      <div className="filters">
        <input type="search" placeholder="ابحث عن لاعب" value={query} onChange={e => setQuery(e.target.value)} aria-label="ابحث عن لاعب" />
        <div className="chips" role="tablist" aria-label="المركز">
          {[0, 1, 2, 3, 4].map(v => <button key={v} className={pos === v ? 'on' : ''} onClick={() => setPos(v)}>{v ? POS[v] : 'الكل'}</button>)}
        </div>
      </div>
      {compare.length === 2 && <div className="compare">
        {compare.map(p => <div key={p.id}><strong>{p.web_name}</strong><span>متوقع <b dir="ltr">{p.xp}</b></span><span>ضد {p.opponentShort}</span><span>ملكية <bdi dir="ltr">{num(p.selected_by_percent).toFixed(1)}%</bdi></span><span><bdi dir="ltr">{formatPrice(p.now_cost)}</bdi></span></div>)}
      </div>}
      <div className="list-card">
        {rows.map((p, i) => (
          <button key={p.id} className={`tool-row ${compare.some(x => x.id === p.id) ? 'picked' : ''}`} onClick={() => toggle(p)} aria-pressed={compare.some(x => x.id === p.id)}>
            <span className="rank" dir="ltr">{i + 1}</span>
            <img className="shirt" src={shirtUrl(p)} alt="" width="34" height="44" loading="lazy" />
            <span className="player-main">
              <strong>{p.web_name} {i === 0 && !pos && !query && <mark>كابتن</mark>}</strong>
              <span>{p.teamInfo?.short_name} ضد {p.opponentShort} {p.home ? '(داخل)' : '(خارج)'} <Fdr value={p.difficulty} /></span>
              <span className="reason">{p.reason}</span>
              <span className="xp-bar"><i style={{ width: `${Math.min(100, p.xp * 11)}%` }} /></span>
            </span>
            <span className="xp"><b dir="ltr">{p.xp}</b><small>نقطة متوقعة</small><small dir="ltr">{p.haulPct}% haul</small></span>
          </button>
        ))}
        {!rows.length && <Empty text="لا لاعب مطابق للبحث." />}
      </div>
      <p className="method">المنهجية: نقاط الموقع المتوقعة والفورمة ومتوسط النقاط، معدلة بصعوبة المباراة واحتمال اللعب والدقائق. الاحتمالات مقيدة بسقوف واقعية، فلا لاعب مضمون.</p>
    </section>
  );
}

export function Fixtures({ data }) {
  const [gw, setGw] = useState(data.current?.id || 1);
  const teamById = useMemo(() => new Map(data.teams.map(t => [t.id, t])), [data.teams]);
  const playerById = useMemo(() => new Map(data.players.map(p => [p.id, p])), [data.players]);
  const matches = data.fixtures.filter(f => f.event === gw).sort((a, b) => new Date(a.kickoff_time || 0) - new Date(b.kickoff_time || 0));
  const groups = useMemo(() => {
    const g = new Map();
    for (const f of matches) { const k = riyadhDayKey(f.kickoff_time); if (!g.has(k)) g.set(k, []); g.get(k).push(f); }
    return [...g.entries()];
  }, [matches]);
  const statList = (f, id) => {
    const s = (f.stats || []).find(x => x.identifier === id);
    if (!s) return [];
    return [...(s.h || []), ...(s.a || [])]
      .map(x => ({ name: playerById.get(x.element)?.web_name || '', value: x.value }))
      .filter(x => x.name)
      .sort((a, b) => b.value - a.value);
  };
  return (
    <section className="page">
      <SectionTitle title="المباريات" hint="كل الأوقات بتوقيت الرياض. المنتهية تعني انتهت فعلياً حتى لو لم يعتمد البونص بعد." />
      <div className="gw-nav">
        <button onClick={() => setGw(g => Math.max(1, g - 1))} disabled={gw <= 1} aria-label="الجولة السابقة">السابقة</button>
        <strong>الجولة <span dir="ltr">{gw}</span>{gw === data.current?.id ? ' · الحالية' : gw === data.next?.id ? ' · القادمة' : ''}</strong>
        <button onClick={() => setGw(g => Math.min(38, g + 1))} disabled={gw >= 38} aria-label="الجولة التالية">التالية</button>
      </div>
      {groups.map(([day, list]) => (
        <div key={day}>
          <h3 className="day-title">{formatRiyadhDay(list[0].kickoff_time)}</h3>
          <div className="list-card">
            {list.map(f => {
              const h = teamById.get(f.team_h), a = teamById.get(f.team_a), st = fixtureState(f);
              return (
                <article className="match" key={f.id}>
                  <div className="match-team"><span className="match-team-main"><img src={badgeUrl(h?.code)} alt="" width="28" height="28" loading="lazy" /><span className="match-team-name">{h?.name}</span></span><Fdr value={f.team_h_difficulty} /></div>
                  <div className="match-mid">
                    {st === 'upcoming'
                      ? <><b dir="ltr">{formatRiyadhTime(f.kickoff_time)}</b><small>الرياض</small></>
                      : <><b dir="ltr">{f.team_h_score ?? 0} - {f.team_a_score ?? 0}</b><small className={st === 'live' ? 'live' : ''}>{st === 'live' ? `مباشر ${f.minutes}'` : 'منتهية'}</small></>}
                  </div>
                  <div className="match-team away"><span className="match-team-main"><span className="match-team-name">{a?.name}</span><img src={badgeUrl(a?.code)} alt="" width="28" height="28" loading="lazy" /></span><Fdr value={f.team_a_difficulty} /></div>
                  {st !== 'upcoming' && (statList(f, 'goals_scored').length > 0 || statList(f, 'bonus').length > 0) && (
                    <div className="match-notes">
                      {statList(f, 'goals_scored').length > 0 && <>
                        <span className="note-label">الأهداف</span>
                        {statList(f, 'goals_scored').map((x, i) => <span className="note-chip" key={`g${i}`}>{x.name}{x.value > 1 ? <bdi dir="ltr"> ×{x.value}</bdi> : null}</span>)}
                      </>}
                      {statList(f, 'bonus').length > 0 && <>
                        <span className="note-label">البونص</span>
                        {statList(f, 'bonus').map((x, i) => <span className="note-chip bonus-chip" key={`b${i}`}>{x.name} <bdi dir="ltr">+{x.value}</bdi></span>)}
                      </>}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ))}
      {!matches.length && <Empty text="لا مباريات مجدولة في هذه الجولة بعد." />}
    </section>
  );
}

export function Radar({ data }) {
  const [pos, setPos] = useState(0);
  const [query, setQuery] = useState('');
  const filtered = data.players.filter(p => (!pos || p.element_type === pos) && p.web_name.toLowerCase().includes(query.toLowerCase()));
  const r = priceRadar(filtered);
  const block = (title, list, tone) => (
    <div>
      <h3>{title}</h3>
      <div className="list-card">
        {list.slice(0, 10).map(p => (
          <PlayerRow key={p.id} p={p} sub={<>صافي تبديلات <bdi dir="ltr">{signed(p.netTransfers)}</bdi></>}
            right={<span className={tone}><b dir="ltr">{num(p.cost_change_event) ? `${p.cost_change_event > 0 ? '+' : ''}${(p.cost_change_event / 10).toFixed(1)}` : `${num(p.price_change_percent).toFixed(1)}%`}</b><small>{num(p.cost_change_event) ? 'تغير الجولة' : 'مؤشر القرب'}</small></span>} />
        ))}
        {!list.length && <Empty text="لا لاعب في هذه القائمة حالياً." />}
      </div>
    </div>
  );
  return (
    <section className="page">
      <SectionTitle title="رادار الأسعار" hint="تغير السعر الفعلي في الجولة، ومن يقترب من التغير حسب مؤشر الموقع الرسمي وصافي التبديلات." />
      <div className="filters">
        <input type="search" placeholder="ابحث عن لاعب" value={query} onChange={e => setQuery(e.target.value)} aria-label="ابحث عن لاعب" />
        <div className="chips">{[0, 1, 2, 3, 4].map(v => <button key={v} className={pos === v ? 'on' : ''} onClick={() => setPos(v)}>{v ? POS[v] : 'الكل'}</button>)}</div>
      </div>
      <div className="two-col">
        {block('صعد سعرهم في الجولة', r.risers, 'up')}
        {block('هبط سعرهم في الجولة', r.fallers, 'down')}
        {block('قريبون من الصعود', r.nearRise, 'up')}
        {block('قريبون من الهبوط', r.nearFall, 'down')}
      </div>
      <p className="method">مؤشر القرب تقدير من بيانات الموقع، وليس وعداً بتغير السعر. الأسعار تتغير مرة يومياً عادة.</p>
    </section>
  );
}

export function League() {
  const [leagueId, setLeagueId] = useState(() => stored('captaindata_leagueId'));
  const [state, setState] = useState({ loading: false, error: '', name: '', rows: [], shown: 20 });
  const [query, setQuery] = useState('');
  const load = async () => {
    if (!/^\d+$/.test(leagueId)) return;
    store('captaindata_leagueId', leagueId);
    setState(s => ({ ...s, loading: true, error: '' }));
    try {
      const res = await fetch(`${WORKER_URL}/api/league/${leagueId}`);
      if (!res.ok) throw new Error('bad');
      const json = await res.json();
      setState({ loading: false, error: '', name: json.league?.name || 'الدوري', rows: json.standings?.results || [], shown: 20 });
    } catch { setState(s => ({ ...s, loading: false, error: 'تعذر جلب الدوري. تأكد من رقم الدوري وحاول مجدداً.' })); }
  };
  const rows = state.rows.filter(r => `${r.player_name} ${r.entry_name}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <section className="page">
      <SectionTitle title="الدوريات الخاصة" hint="ترتيب دوريك وحركة المراكز ونقاط الجولة." />
      <IdForm label="رقم الدوري League ID" value={leagueId} onChange={setLeagueId} onSubmit={load} loading={state.loading}
        help="تجده في رابط صفحة الدوري في موقع الفانتسي الرسمي. يحفظ على جهازك فقط." />
      {state.error && <p className="alert" role="alert">{state.error}</p>}
      {state.rows.length > 0 && <>
        <h3>{state.name}</h3>
        <input type="search" className="search" placeholder="ابحث عن مدرب أو فريق" value={query} onChange={e => setQuery(e.target.value)} aria-label="ابحث في الدوري" />
        <div className="list-card">
          {rows.slice(0, state.shown).map(r => {
            const move = (r.last_rank || r.rank) - r.rank;
            return (
              <div className="league-row" key={r.entry}>
                <span className="rank" dir="ltr">{r.rank}</span>
                <span className="player-main"><strong>{r.entry_name}</strong><span>{r.player_name}</span></span>
                <span className={move > 0 ? 'up' : move < 0 ? 'down' : 'muted'} dir="ltr">{move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '—'}</span>
                <span className="league-pts"><b dir="ltr">{fmtInt(r.total)}</b><small>جولة <span dir="ltr">{r.event_total}</span></small></span>
              </div>
            );
          })}
          {!rows.length && <Empty text="لا نتيجة مطابقة." />}
        </div>
        {rows.length > state.shown && <button className="ghost" onClick={() => setState(s => ({ ...s, shown: s.shown + 20 }))}>عرض المزيد</button>}
      </>}
    </section>
  );
}

export function Sim({ data }) {
  const [teamId, setTeamId] = useState(() => stored('captaindata_simTeamId'));
  const [squad, setSquad] = useState([]);
  const [bank, setBank] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState(0);
  const [freeTransfers, setFreeTransfers] = useState(1);
  const [moves, setMoves] = useState([]);
  const load = async () => {
    if (!/^\d+$/.test(teamId)) return;
    store('captaindata_simTeamId', teamId);
    setLoading(true); setError('');
    try {
      const res = await fetch(`${WORKER_URL}/api/team-picks/${teamId}`);
      if (!res.ok) throw new Error('bad');
      const team = await res.json();
      const loaded = team.picks.map(pick => data.players.find(p => p.id === pick.element)).filter(Boolean);
      if (loaded.length !== 15) throw new Error('bad');
      setSquad(loaded);
      setBank(team.entry_history?.bank != null ? team.entry_history.bank / 10 : 0);
      setMoves([]);
    } catch { setError('تعذر جلب الفريق. تأكد من رقم الفريق وحاول مجدداً.'); }
    setLoading(false);
  };
  const sell = p => { setSquad(s => s.filter(x => x.id !== p.id)); setBank(b => +(b + p.now_cost / 10).toFixed(1)); setMoves(m => [...m, { out: p }]); };
  const buy = p => {
    const quotas = { 1: 2, 2: 5, 3: 5, 4: 3 };
    if (squad.filter(x => x.element_type === p.element_type).length >= quotas[p.element_type]) return setError('هذا المركز ممتلئ في تشكيلتك.');
    if (squad.filter(x => x.team === p.team).length >= 3) return setError('الحد الأقصى 3 لاعبين من النادي نفسه.');
    if (bank < p.now_cost / 10) return setError('الميزانية المتاحة لا تكفي لهذا اللاعب.');
    setError(''); setSquad(s => [...s, p]); setBank(b => +(b - p.now_cost / 10).toFixed(1));
    setMoves(m => { const open = m.findIndex(x => x.out && !x.in); if (open >= 0) { const copy = [...m]; copy[open] = { ...copy[open], in: p }; return copy; } return [...m, { in: p }]; });
  };
  const market = data.players.filter(p => !squad.some(x => x.id === p.id) && (!pos || p.element_type === pos) && p.web_name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.xp - a.xp).slice(0, 30);
  const completed = moves.filter(m => m.out && m.in);
  const hit = Math.max(0, completed.length - freeTransfers) * 4;
  const gain = completed.reduce((s, m) => s + m.in.xp - m.out.xp, 0);
  return (
    <section className="page">
      <SectionTitle title="محاكي التبديلات" hint="بع واشتر باللمس، مع الميزانية وحد الأندية وحساب السالب داخل المحاكي." />
      <IdForm label="رقم الفريق Team ID" value={teamId} onChange={setTeamId} onSubmit={load} loading={loading} help="يحفظ على جهازك فقط." />
      {error && <p className="alert" role="alert">{error}</p>}
      {bank != null && <>
        <div className="stat-strip">
          <div><span>في البنك</span><strong dir="ltr">£{bank.toFixed(1)}m</strong></div>
          <div><span>اللاعبون</span><strong dir="ltr">{squad.length}/15</strong></div>
          <div><span>تبديلات مخططة</span><strong dir="ltr">{completed.length}</strong></div>
          <div><span>السالب</span><strong dir="ltr">-{hit}</strong></div>
        </div>
        <label className="inline-label">تبديلات مجانية متاحة
          <input type="number" min="0" max="5" value={freeTransfers} onChange={e => setFreeTransfers(Math.max(0, Math.min(5, +e.target.value || 0)))} />
        </label>
        {completed.length > 0 && <p className={gain - hit >= 0 ? 'verdict good' : 'verdict bad'}>
          الفرق المتوقع في الجولة القادمة <b dir="ltr">{gain >= 0 ? '+' : ''}{gain.toFixed(1)}</b> نقطة، وبعد خصم السالب <b dir="ltr">{gain - hit >= 0 ? '+' : ''}{(gain - hit).toFixed(1)}</b>. قرار أطول من جولة قد يبرر السالب.
        </p>}
        {[1, 2, 3, 4].map(p => (
          <div key={p}><h3>{POS[p]}</h3><div className="list-card">
            {squad.filter(x => x.element_type === p).map(x => (
              <div className="sim-row" key={x.id}><PlayerRow p={x} right={<b dir="ltr">{x.xp}</b>} /><button className="sell" onClick={() => sell(x)}>بيع</button></div>
            ))}
            {!squad.some(x => x.element_type === p) && <Empty text="مكان فارغ، اختر من السوق أسفل." />}
          </div></div>
        ))}
        <h3>السوق</h3>
        <div className="filters">
          <input type="search" placeholder="ابحث عن لاعب" value={query} onChange={e => setQuery(e.target.value)} aria-label="ابحث في السوق" />
          <div className="chips">{[0, 1, 2, 3, 4].map(v => <button key={v} className={pos === v ? 'on' : ''} onClick={() => setPos(v)}>{v ? POS[v] : 'الكل'}</button>)}</div>
        </div>
        <div className="list-card">
          {market.map(p => (
            <div className="sim-row" key={p.id}><PlayerRow p={p} sub={<span className="nowrap">ضد <bdi dir="ltr">{p.opponentShort}</bdi></span>} right={<b dir="ltr">{p.xp}</b>} /><button className="buy" onClick={() => buy(p)}>ضم</button></div>
          ))}
        </div>
      </>}
    </section>
  );
}

export function About({ data }) {
  const clear = () => { ['captaindata_teamId', 'captaindata_leagueId', 'captaindata_simTeamId'].forEach(k => store(k, '')); };
  const alerts = availabilityAlerts(data.players).slice(0, 5);
  return (
    <section className="page prose">
      <SectionTitle title="عن Captain Data والخصوصية" />
      <p>Captain Data منصة عربية مستقلة لقرارات Fantasy Premier League: حالة الجولة والموعد النهائي، السوق والأسعار، النقاط المتوقعة والكابتن، المباريات، الإصابات، وتخطيط التبديلات. ليست تابعة رسمياً لـ Fantasy Premier League أو Premier League.</p>
      <h3>مصدر البيانات والمنهجية</h3>
      <p>الأرقام من بيانات Fantasy Premier League الرسمية عبر وسيط بيانات، وتحدث عند فتح الموقع أو الضغط على تحديث. النقاط المتوقعة تقدير يجمع توقع الموقع والفورمة ومتوسط النقاط وصعوبة المباراة واحتمال اللعب، وليست ضماناً. مؤشر قرب تغير السعر تقدير أيضاً.</p>
      <h3>الخصوصية</h3>
      <p>أرقام الفريق والدوري التي تدخلها تحفظ في متصفحك على جهازك فقط لتوفير إعادة كتابتها، ولا ترسل إلا لجلب بيانات الفريق أو الدوري عند طلبك. عند استخدام تحليل التشكيلة ترسل أسماء لاعبيك إلى خدمة تحليل خارجية. صور القمصان والشعارات تأتي من نطاقات Premier League.</p>
      <button className="ghost" onClick={clear}>مسح الأرقام المحفوظة على هذا الجهاز</button>
      <h3>تنبيهات توفر حالية</h3>
      <div className="list-card">{alerts.map(p => <PlayerRow key={p.id} p={p} sub={p.news || statusLabel(p)} right={<b>{statusLabel(p)}</b>} />)}</div>
    </section>
  );
}
