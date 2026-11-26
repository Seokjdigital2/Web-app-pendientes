'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PEOPLE_CAPACITY, weekRange, monthRange, businessHoursInRange, computeTimeSummary, weeklyHoursByClient, formatHours } from '@/lib/gantt';

const WEEKS_AHEAD = 6;

const PEOPLE = Object.entries(PEOPLE_CAPACITY).map(([id, p]) => ({ id, ...p }));

function fmtHours(h) {
  const n = Math.round(h * 100) / 100;
  return (Number.isInteger(n) ? n : n.toFixed(2)).toString();
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export default function TimeTab({ items, clients, tasks, profile }) {
  const [personId, setPersonId] = useState(PEOPLE[0]?.id || '');
  const [period, setPeriod] = useState('semana'); // 'semana' | 'mes'

  // Por default muestra la jornada del perfil activo; admin puede seguir
  // cambiando de chip para ver a cualquiera, igual que antes.
  const appliedProfileRef = useRef(null);
  useEffect(() => {
    if (!profile || !profile.personId) return;
    if (appliedProfileRef.current === profile.personId) return;
    appliedProfileRef.current = profile.personId;
    if (PEOPLE.some((p) => p.id === profile.personId)) setPersonId(profile.personId);
  }, [profile]);

  const person = PEOPLE.find((p) => p.id === personId);
  const range = useMemo(() => (period === 'semana' ? weekRange() : monthRange()), [period]);
  const capacity = useMemo(() => {
    if (!person) return 0;
    return period === 'semana' ? person.hoursPerWeek : businessHoursInRange(range.start, range.end, person.hoursPerDay);
  }, [person, period, range]);

  const summary = useMemo(() => {
    if (!person) return { fijo: 0, proyecto: 0, total: 0, clientBreakdown: [] };
    return computeTimeSummary(person.id, range.start, range.end, clients, items, tasks);
  }, [person, range, clients, items, tasks]);

  const pctUsed = capacity ? Math.round((summary.total / capacity) * 100) : 0;
  const level = pctUsed >= 100 ? 'over' : pctUsed >= 80 ? 'warn' : 'ok';
  const freeHours = Math.max(0, capacity - summary.total);

  const weekly = useMemo(() => weeklyHoursByClient(clients, items, tasks, WEEKS_AHEAD), [clients, items, tasks]);
  const weeklyCapacity = person?.hoursPerWeek || 0;

  if (!person) {
    return (
      <section className="panel active">
        <div id="gx">
          <div className="section-head">
            <div><h2>Tiempo</h2><p>Todavía no hay ninguna persona con jornada de referencia definida.</p></div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel active">
      <div id="gx">
        <div className="section-head">
          <div>
            <h2>Tiempo</h2>
            <p>Cuánto tiempo se está yendo en qué, para saber si hay margen para proyectos nuevos.</p>
          </div>
        </div>

        <div className="controls" style={{ marginBottom: 16 }}>
          <div className="chips">
            {PEOPLE.map((p) => (
              <button key={p.id} className="chip" aria-pressed={p.id === personId} onClick={() => setPersonId(p.id)}>{p.label}</button>
            ))}
          </div>
          <div className="chips">
            <button className="chip" aria-pressed={period === 'semana'} onClick={() => setPeriod('semana')}>Semana</button>
            <button className="chip" aria-pressed={period === 'mes'} onClick={() => setPeriod('mes')}>Mes</button>
          </div>
        </div>

        <p className="time-range">{fmtDate(range.start)} – {fmtDate(range.end)}</p>

        <div className={`time-headline time-${level}`}>
          <div className="time-headline-num">
            <b>{fmtHours(summary.total)}h</b> comprometidas de <b>{fmtHours(capacity)}h</b> disponibles
          </div>
          <div className="time-bar">
            <div className="time-bar-fill" style={{ width: `${Math.min(100, pctUsed)}%` }}></div>
          </div>
          <div className="time-headline-sub">
            {level === 'over'
              ? `Sin margen — ${fmtHours(summary.total - capacity)}h por encima de la jornada de ${person.label}.`
              : `${fmtHours(freeHours)}h libres (${100 - pctUsed}% de la jornada).`}
          </div>
        </div>

        <div className="time-split">
          <div className="time-card">
            <span className="time-card-label">Fijo (diario / semanal / mensual)</span>
            <span className="time-card-num">{fmtHours(summary.fijo)}h</span>
            <span className="time-card-pct">{summary.total ? Math.round((summary.fijo / summary.total) * 100) : 0}% de lo comprometido</span>
          </div>
          <div className="time-card">
            <span className="time-card-label">Proyectos (one-shot)</span>
            <span className="time-card-num">{fmtHours(summary.proyecto)}h</span>
            <span className="time-card-pct">{summary.total ? Math.round((summary.proyecto / summary.total) * 100) : 0}% de lo comprometido</span>
          </div>
        </div>

        <h3 className="time-section-title">Por cliente</h3>
        {summary.clientBreakdown.length === 0 ? (
          <div className="empty"><b>Sin horas registradas</b>Llena la columna &quot;Horas&quot; en el Gantt para que aparezca aquí.</div>
        ) : (
          <div className="time-clients">
            {summary.clientBreakdown.map((c) => (
              <div key={c.name} className="time-client-row">
                <span className="time-client-name">{c.name}</span>
                <div className="time-client-bar"><div style={{ width: `${c.pct}%` }}></div></div>
                <span className="time-client-num">{fmtHours(c.hours)}h · {c.pct}%</span>
              </div>
            ))}
          </div>
        )}

        <h3 className="time-section-title">Por cliente — próximas {WEEKS_AHEAD} semanas</h3>
        {weekly.perClient.length === 0 ? (
          <div className="empty"><b>Sin actividades programadas</b>No hay horas comprometidas en las próximas {WEEKS_AHEAD} semanas.</div>
        ) : (
          <>
            <div className="time-weekly-grid">
              {weekly.perClient.map((c) => (
                <div key={c.id} className="time-weekly-card">
                  <div className="time-weekly-head">
                    <span className="dot" style={{ background: c.color }}></span>
                    <span className="time-weekly-name">{c.name}</span>
                    <span className="time-weekly-total">{formatHours(c.total) || '—'}</span>
                  </div>
                  <div className="time-weekly-chips">
                    {c.weeks.map((h, i) => (
                      <div key={i} className="time-weekly-chip">
                        <span className="wk-label">{weekly.weekRanges[i].label}</span>
                        <span className="wk-range">{weekly.weekRanges[i].range}</span>
                        <span className={`wk-hours${h ? '' : ' empty'}`}>{h ? formatHours(h) : '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <div className="time-weekly-card time-weekly-total-card">
                <div className="time-weekly-head">
                  <span className="time-weekly-name">Total general</span>
                  <span className="time-weekly-total">{formatHours(weekly.grandTotal) || '—'}</span>
                </div>
                <div className="time-weekly-chips">
                  {weekly.weekTotals.map((h, i) => (
                    <div key={i} className="time-weekly-chip">
                      <span className="wk-label">{weekly.weekRanges[i].label}</span>
                      <span className="wk-range">{weekly.weekRanges[i].range}</span>
                      <span className={`wk-hours${h ? '' : ' empty'}`}>{h ? formatHours(h) : '—'}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {weeklyCapacity > 0 && (
              <>
                <h3 className="time-section-title">Jornada de {person.label} ({weeklyCapacity}h/semana)</h3>
                <div className="time-weekly-grid">
                  {weekly.weekTotals.map((h, i) => {
                    const pct = Math.round((h / weeklyCapacity) * 100);
                    const free = Math.max(0, weeklyCapacity - h);
                    return (
                      <div key={i} className="time-weekly-cap-card">
                        <span className="wk-label">{weekly.weekRanges[i].label}</span>
                        <span className="wk-range">{weekly.weekRanges[i].range}</span>
                        <div className="time-weekly-cap-row"><span>Comprometidas</span><b>{formatHours(h) || '—'}</b></div>
                        <div className="time-weekly-cap-row free"><span>Libres</span><b>{formatHours(free) || '—'}</b></div>
                        <div className="time-bar" style={{ margin: '6px 0 2px' }}>
                          <div className={`time-bar-fill${pct >= 80 ? ' warn' : ''}`} style={{ width: `${Math.min(100, pct)}%` }}></div>
                        </div>
                        <span className="time-weekly-pct">{pct}% ocupado</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
