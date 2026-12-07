import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { maxCapacity, SeatingStyle, STYLE_LABEL, STYLE_NOTE, STYLE_ORDER, CHART_ORDER, Venue, ALL_VENUES, ORGS, type OrgId } from './data/venues';
import { buildLayout } from './layout/layout';
import { ProposalModal } from './ui/ProposalModal';
import { StyleIcon } from './ui/StyleIcon';
import { hotelTheme, isClassic, PHOTO_TIERS, photoFor, THEMED_STYLES, themeName, THEMES, type ThemeId, usePhotoIndex, VIEW_SPOTS, type ViewSpot } from './data/photos';
import { PhotoView } from './ui/PhotoView';
import { useHallPhotos } from './data/hallImage';

const ThreeDView = lazy(() => import('./ui/ThreeDView'));

const EVENT_TYPES = ['Wedding', 'Corporate meeting', 'Conference', 'Product launch', 'Social gathering', 'Other'];

const URL_STATE = (() => {
  const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  return { venue: q.get('venue'), style: q.get('style'), guests: q.get('guests'), theme: q.get('theme'), mode: q.get('mode'), spot: q.get('spot'), org: q.get('org') };
})();

/** One event of the enquiry: its details and chosen hall, setup and theme. */
interface EventPlan {
  details: EventDetails;
  venueId: string;
  style: SeatingStyle;
  theme: ThemeId;
}

/** The day after an ISO date (yyyy-mm-dd); empty stays empty. */
function nextDay(date: string): string {
  if (!date) return '';
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export interface EventDetails {
  eventType: string;
  date: string;
  slot: string;
  guests: number | '';
  rooms: number | '';
  budget: string;
}

export default function App() {
  const [details, setDetails] = useState<EventDetails>({ eventType: 'Corporate meeting', date: '', slot: 'Full day', guests: URL_STATE.guests && Number(URL_STATE.guests) > 0 ? Math.floor(Number(URL_STATE.guests)) : '', rooms: '', budget: '' });
  // Initial setup can come from the URL (?venue=br1&style=cluster&guests=60),
  // so a configured room can be shared as a link.
  // The venue owner whose rooms are shown (?org=demo for the Demo meeting room).
  const [orgId, setOrgId] = useState<OrgId>(() => (ORGS.some((o) => o.id === URL_STATE.org) ? (URL_STATE.org as OrgId) : 'itc'));
  const org = ORGS.find((o) => o.id === orgId)!;
  const VENUES = org.venues;
  const [venueId, setVenueId] = useState(() => (VENUES.some((v) => v.has3d && v.id === URL_STATE.venue) ? URL_STATE.venue! : VENUES[0].id));
  const [style, setStyle] = useState<SeatingStyle>(() => (STYLE_ORDER.includes(URL_STATE.style as SeatingStyle) ? (URL_STATE.style as SeatingStyle) : URL_STATE.org === 'demo' ? 'boardroom' : 'theatre'));
  // The theme the customer picked; until they pick one, the hotel's own dressing for the setup
  // (Classic Black for theatre and classroom, Classic White otherwise).
  const [themePick, setTheme] = useState<ThemeId | null>(() => THEMES.find((t) => t.id === URL_STATE.theme)?.id ?? null);
  // The Demo room's own look (as in its photos) is black mesh chairs for every setup.
  const houseTheme: ThemeId = orgId === 'demo' ? 'classic-black' : hotelTheme(style);
  const theme = themePick ?? houseTheme;
  const [mode, setMode] = useState<'photo' | '3d'>(URL_STATE.mode === '3d' ? '3d' : 'photo');
  // Where the customer stands (Entrance / Centre / Near the stage), kept across Photo and 3D.
  const [spot, setSpot] = useState<ViewSpot>(() => (VIEW_SPOTS.includes(URL_STATE.spot as ViewSpot) ? (URL_STATE.spot as ViewSpot) : 'entrance'));
  const [proposalOpen, setProposalOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => setReady(true), []);

  const venue = VENUES.find((v) => v.id === venueId) ?? VENUES[0];
  const guests = typeof details.guests === 'number' ? details.guests : 0;
  // Seat exactly the guests entered (never more than the chart allows).
  const layout = useMemo(() => buildLayout(venue, style, guests || undefined), [venue, style, guests]);

  const fits = (v: Venue, s?: SeatingStyle, n = guests) => (s ? v.capacity[s] >= n : maxCapacity(v) >= n);

  /** Update the guest count and, if needed, move to a layout / hall that can hold them. */
  const setGuests = (raw: string) => {
    const n = raw === '' ? '' : Math.max(0, Math.floor(Number(raw)));
    setDetails((d) => ({ ...d, guests: n }));
    const g = typeof n === 'number' ? n : 0;
    if (!g || fits(venue, style, g)) return;
    const sameHall = STYLE_ORDER.find((s) => fits(venue, s, g));
    if (sameHall) return setStyle(sameHall);
    const sameStyle = VENUES.filter((v) => v.has3d && fits(v, style, g)).sort((a, b) => a.capacity[style] - b.capacity[style])[0];
    if (sameStyle) return setVenueId(sameStyle.id);
    const any = VENUES.filter((v) => v.has3d && fits(v, undefined, g)).sort((a, b) => maxCapacity(a) - maxCapacity(b))[0];
    if (any) {
      setVenueId(any.id);
      setStyle(STYLE_ORDER.find((s) => fits(any, s, g))!);
    }
  };

  const pickVenue = (v: Venue) => {
    if (!v.has3d) return;
    setVenueId(v.id);
    if (!fits(v, style)) {
      const ok = STYLE_ORDER.find((s) => fits(v, s));
      if (ok) setStyle(ok);
    }
  };
  // The photo for this hall, setup and theme; when there is none the 3D model is shown instead,
  // so the customer always sees the hall.
  const photoIndex = usePhotoIndex();
  const basePhoto = photoIndex ? photoFor(photoIndex, venue.id, style, guests, theme) : undefined;
  const noPhoto = !!photoIndex && basePhoto === undefined;
  const view: 'photo' | '3d' = mode === 'photo' && noPhoto ? '3d' : mode;
  // Photos exist with themes for some setups; the 3D model can dress every setup in every theme.
  const themed = view === '3d' || THEMED_STYLES.includes(style);
  // The theme on screen: photos of the other setups come only in Classic White or Black.
  const shownTheme = themed || isClassic(theme) ? theme : houseTheme;
  // The representative photo for this hall, setup, guest count and theme.
  // Ballroom 1's photo, adapted to this hall's walls (mirrored for Ballroom 3); null while it is prepared.
  const hallPhoto = useHallPhotos(basePhoto, venue.id);
  // While Ballroom 2/3's version of a new photo is prepared, keep the last one on screen.
  const lastPhoto = useRef(hallPhoto);
  if (hallPhoto) lastPhoto.current = hallPhoto;
  const shownPhoto = hallPhoto === null ? lastPhoto.current : hallPhoto;
  const photo = basePhoto;
  const overCap = guests > layout.capacity;
  const decor = themeName(shownTheme);

  // ---- More than one event (e.g. a two-day event with a different theme each day) ----
  // The panel edits one event at a time; the others are kept as snapshots.
  const current: EventPlan = { details, venueId, style, theme };
  const [saved, setSaved] = useState<EventPlan[]>([]);
  const [active, setActive] = useState(0);
  const plans = saved.length ? saved.map((e, i) => (i === active ? current : e)) : [current];
  const load = (e: EventPlan) => {
    setDetails(e.details);
    setVenueId(e.venueId);
    setStyle(e.style);
    setTheme(e.theme);
  };
  const openEvent = (i: number) => {
    if (i === active) return;
    setSaved(plans);
    setActive(i);
    load(plans[i]);
  };
  const addEvent = () => {
    // Starts as a copy of this one, on the next day, so only what differs needs changing.
    const next: EventPlan = { ...current, details: { ...details, date: nextDay(details.date) } };
    setSaved([...plans, next]);
    setActive(plans.length);
    load(next);
  };
  const removeEvent = (i: number) => {
    const list = plans.filter((_, j) => j !== i);
    const a = i < active ? active - 1 : Math.min(active, list.length - 1);
    setSaved(list.length > 1 ? list : []);
    setActive(list.length > 1 ? a : 0);
    load(list[a]);
  };
  const summaries = plans.map((e) => {
    const v = ALL_VENUES.find((x) => x.id === e.venueId)!;
    const n = typeof e.details.guests === 'number' ? e.details.guests : 0;
    const isThemed = THEMED_STYLES.includes(e.style) || isClassic(e.theme);
    return {
      ...e.details,
      venue: v.name,
      style: STYLE_LABEL[e.style],
      capacity: buildLayout(v, e.style, n || undefined).target,
      theme: isThemed ? themeName(e.theme) : themeName(hotelTheme(e.style)),
    };
  });
  const photoCaption =
    photo &&
    [STYLE_LABEL[style], themed && themeName(photo.theme), `approx. ${photo.guests} guests`].filter(Boolean).join(' · ') +
      '';

  /** Show another organisation's rooms, starting fresh (its first room, its own look). */
  const switchOrg = (id: OrgId) => {
    if (id === orgId) return;
    const next = ORGS.find((o) => o.id === id)!;
    setOrgId(id);
    setVenueId(next.venues[0].id);
    setStyle(id === 'demo' ? 'boardroom' : 'theatre');
    setTheme(null);
    setSaved([]);
    setActive(0);
    setSpot('entrance');
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">{org.name}</span>
          <span className="brand-sub">Event Studio</span>
        </div>
        <div className="org-switch" role="tablist" aria-label="Organisation">
          {ORGS.map((o) => (
            <button key={o.id} className={`org-btn ${o.id === orgId ? 'active' : ''}`} aria-pressed={o.id === orgId} onClick={() => switchOrg(o.id)}>
              {o.id === 'itc' ? 'ITC Maratha' : o.id === 'demo' ? 'Demo' : 'Demo 2'}
            </button>
          ))}
        </div>
        <button className="btn-primary hide-mobile" onClick={() => setProposalOpen(true)}>
          Request a Proposal
        </button>
      </header>

      <main className="main">
        <section className="stage-area">
          {view === '3d' ? (
            <Suspense
              fallback={
                <div className="loading">
                  <span className="loading-mark">ITC MARATHA</span>
                  <span>Building the 3D ballroom…</span>
                </div>
              }
            >
              <ThreeDView layout={layout} venue={venue} style={style} theme={themed ? theme : 'standard'} spot={spot} onSpot={setSpot} onReady={markReady} />
            </Suspense>
          ) : shownPhoto ? (
            <PhotoView url={shownPhoto.url} views={shownPhoto.views} alt={`${venue.name}, ${photoCaption}`} spot={spot} onSpot={setSpot} onReady={markReady} />
          ) : null}
          {(!ready || (view === 'photo' && !shownPhoto)) && (

            <div className="loading">
              <span className="loading-mark">{org.name}</span>
              <span>Preparing the {venue.name.toLowerCase().includes('ballroom') ? 'ballroom' : 'hall'}…</span>
            </div>
          )}

          <div className="overlay-top">
            <div className="stage-switch">
              <div className="views" role="tablist" aria-label="View">
                <button
                  className={`view-btn ${view === 'photo' ? 'active' : ''}`}
                  onClick={() => setMode('photo')}
                  aria-pressed={view === 'photo'}
                  disabled={noPhoto}
                  title={noPhoto ? 'No photo of this setup yet: shown in 3D' : undefined}
                >
                  Photo
                </button>
                <button className={`view-btn ${view === '3d' ? 'active' : ''}`} onClick={() => setMode('3d')} aria-pressed={view === '3d'}>
                  3D
                </button>
              </div>
            </div>
            <div className="venue-card">
              <div className="venue-name">{venue.name}</div>
              <div className="venue-meta">
                {venue.chartSize} · {venue.areaSqFt.toLocaleString('en-IN')} sq ft · {venue.ceilingFt} ft ceiling
              </div>
              <div className={`count ${overCap ? 'bad' : 'ok'}`}>
                <span className="count-dot" />
                {overCap
                  ? `${STYLE_LABEL[style]} seats up to ${layout.capacity} here, choose a larger hall`
                  : view === '3d'
                    ? `3D · ${STYLE_LABEL[style]}${themed ? ` · ${themeName(theme)}` : ''} · ${style === 'reception' ? `${layout.target} standing guests` : `exactly ${layout.target} seats`}`
                    : photo
                      ? `${photoCaption}${guests > 0 && guests < photo.guests ? ` · your ${guests} fit with room to spare` : ''}`
                    : `${STYLE_LABEL[style]} · up to ${layout.capacity} guests`}
              </div>
            </div>
          </div>
        </section>

        <aside className="panel">
          <div className="events" role="tablist" aria-label="Your events">
            {plans.map((e, i) => (
              <div key={i} className={`event-tab ${i === active ? 'active' : ''}`}>
                <button role="tab" aria-selected={i === active} onClick={() => openEvent(i)}>
                  <span className="event-tab-name">Event {i + 1}</span>
                  <span className="event-tab-meta">
                    {[e.details.date ? shortDate(e.details.date) : null, ALL_VENUES.find((v) => v.id === e.venueId)!.name, THEMED_STYLES.includes(e.style) || isClassic(e.theme) ? themeName(e.theme) : STYLE_LABEL[e.style]]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
                {plans.length > 1 && (
                  <button className="event-remove" aria-label={`Remove event ${i + 1}`} onClick={() => removeEvent(i)}>
                    ×
                  </button>
                )}
              </div>
            ))}
            <button className="event-add" onClick={addEvent}>
              + Add another event
            </button>
          </div>
          {plans.length > 1 && <p className="hint events-hint">Editing event {active + 1}. Each event keeps its own date, hall, setup and theme.</p>}

          <div className="step">
            <div className="step-head">
              <span className="step-no">01</span>
              <h2>Event details</h2>
            </div>
            <div className="grid2">
              <label className="field">
                <span>Event type</span>
                <select
                  value={details.eventType}
                  onChange={(e) => {
                    setDetails({ ...details, eventType: e.target.value });
                  }}
                >
                  {EVENT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Guests</span>
                <input type="number" min={1} max={500} placeholder="e.g. 120" value={details.guests} onChange={(e) => setGuests(e.target.value)} />
              </label>
              <label className="field">
                <span>Date</span>
                <input type="date" value={details.date} onChange={(e) => setDetails({ ...details, date: e.target.value })} />
              </label>
              <label className="field">
                <span>Time slot</span>
                <select value={details.slot} onChange={(e) => setDetails({ ...details, slot: e.target.value })}>
                  {['Morning', 'Afternoon', 'Evening', 'Full day'].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Budget (₹)</span>
                <input inputMode="numeric" placeholder="Approximate" value={details.budget} onChange={(e) => setDetails({ ...details, budget: e.target.value })} />
              </label>
              <label className="field">
                <span>Guest rooms</span>
                <input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={details.rooms}
                  onChange={(e) => setDetails({ ...details, rooms: e.target.value === '' ? '' : Math.max(0, Number(e.target.value)) })}
                />
              </label>
            </div>
          </div>

          <div className="step">
            <div className="step-head">
              <span className="step-no">02</span>
              <h2>Choose a hall</h2>
            </div>
            {guests > 0 && <p className="hint">Showing halls that seat {guests} guests.</p>}
            <div className="halls">
              {VENUES.map((v) => {
                const ok = fits(v);
                return (
                  <button
                    key={v.id}
                    className={`hall ${venue.id === v.id ? 'active' : ''}`}
                    disabled={!v.has3d || !ok}
                    onClick={() => pickVenue(v)}
                    title={!v.has3d ? 'Floor plan awaited' : !ok ? `Seats up to ${maxCapacity(v)}` : undefined}
                  >
                    <span className="hall-name">{v.name}</span>
                    <span className="hall-meta">{!v.has3d ? `Up to ${maxCapacity(v)} guests · floor plan awaited` : `Up to ${maxCapacity(v)} guests`}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="step">
            <div className="step-head">
              <span className="step-no">03</span>
              <h2>Setup layout</h2>
            </div>
            <div className="styles">
              {CHART_ORDER.map((s) => {
                const ok = fits(venue, s);
                return (
                  <button key={s} className={`style ${style === s ? 'active' : ''}`} disabled={!ok} onClick={() => setStyle(s)} title={`${STYLE_LABEL[s]}: up to ${venue.capacity[s]} guests in ${venue.name} (capacity chart)`}>
                    <StyleIcon style={s} />
                    <span className="style-name">{STYLE_LABEL[s]}</span>
                    <span className="style-cap">{venue.capacity[s]}</span>
                    <span className="style-cap-note">{ok ? 'max seats' : `too small for ${guests}`}</span>
                  </button>
                );
              })}
            </div>
            <p className="hint">{STYLE_NOTE[style]}. {orgId === 'itc' ? ' Capacity is from the ITC Maratha capacity chart.' : ''}</p>
          </div>

          <div className="step">
            <div className="step-head">
              <span className="step-no">04</span>
              <h2>Decor theme</h2>
            </div>
            <div className="themes">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  className={`theme ${shownTheme === t.id ? 'active' : ''}`}
                  disabled={!themed && !isClassic(t.id)}
                  onClick={() => setTheme(t.id)}
                  aria-pressed={shownTheme === t.id}
                >
                  <span className="swatches">
                    {t.colors.map((c) => (
                      <span key={c} style={{ background: c }} />
                    ))}
                  </span>
                  <span className="theme-text">
                    <span className="theme-name">{t.name}</span>
                    <span className="theme-meta">{t.note}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="hint">
              {themed
                  ? `Shown in the ${view === '3d' ? '3D view' : 'photo'} above. Final decor is agreed with the events team.`
                  : `In photos, ${STYLE_LABEL[style]} comes in Classic White or Classic Black. Switch to 3D to see every theme.`}
            </p>
          </div>

          <div className="step muted">
            <div className="step-head">
              <span className="step-no">05</span>
              <h2>Choose your vendor</h2>
            </div>
            <p className="hint">Coming in the next phase.</p>
          </div>

          <button className="btn-primary block" onClick={() => setProposalOpen(true)}>
            Request a Proposal
          </button>
        </aside>
      </main>

      {proposalOpen && (
        <ProposalModal
          onClose={() => setProposalOpen(false)}
          summaries={summaries}
        />
      )}
    </div>
  );
}
