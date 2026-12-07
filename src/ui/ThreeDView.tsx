// Live 3D view of the hall: the exact layout for the guest count (built by the
// layout engine), dressed in the chosen decor theme. Camera presets, a
// first-person walk, and "Realistic photo", which path traces the current view
// (soft shadows, bounced light, real glass) for a photo-like still.
// Loaded on demand so the photo view stays light.
import { ScanView } from './ScanView';
import { useEffect, useState } from 'react';
import type { SeatingStyle, Venue } from '../data/venues';
import { ORGS, STYLE_LABEL, venueSections } from '../data/venues';
import { assetTheme, PHOTO_TIERS, themeName, VIEW_SPOTS, type ThemeId, type ViewSpot } from '../data/photos';
import type { Layout } from '../layout/layout';
import { walkInput, type ViewId } from '../scene/CameraRig';
import type { PhotoProgress } from '../scene/PhotoMode';
import { Scene } from '../scene/Scene';
import { TourView } from './Tour';
import { AddPanel, DesignsPanel, EditPanel } from './EditPanel';
import { hasEdits, NO_EDITS, type CustomModel, type SceneEdits, type Selection } from '../scene/edits';
import { KIND_SIZE, useLibrary } from './inventory';
import { HALL_VARIANT } from '../data/hallImage';
import { THEMES as SCENE_THEMES, type Theme } from '../scene/themes';

/**
 * The 3D look for each decor theme, matched to the Gemini photos of that theme:
 * fitted covers with a coloured sash, the hotel's own carpet and black stage
 * drape, flowers in the theme's colours on stands along the aisle and stage.
 */
function sceneTheme(theme: ThemeId, style: SeatingStyle): Theme {
  const byId = (id: string) => SCENE_THEMES.find((t) => t.id === id)!;
  const house = byId('ivory');
  if (theme === 'standard') return byId('ivory');
  if (theme === 'classic-black') return byId('charcoal');
  const common = { carpet: house.carpet, uplight: null, drape: '#18181a', stageFlorals: true };
  const cover = (sash: string) => ({ type: 'cover' as const, color: '#f5f2ec', sash });
  switch (theme) {
    case 'ivory-gold':
      return { ...byId('champagne'), ...common, chair: cover('#c9a24a'), linen: '#f3ece0', linenTop: '#fbf8f2',
        flowers: ['#ffffff', '#f7f2e8', '#eef2e4'], centrepiece: 'tall', aisle: 'none' };
    case 'royal-maroon':
      return { ...byId('royal-maroon'), ...common, chair: cover('#6e1424'), drape: '#5e1222',
        flowers: ['#b3122a', '#8e0f1f', '#d4213a'], aisle: '#4f0c18' };
    case 'pastel-floral':
      return { ...byId('blush-garden'), ...common, chair: cover('#efc3c6'), linen: '#efd3d0', linenTop: '#f7e6e4',
        flowers: ['#f2c4c8', '#f6c9a8', '#fbeee4'], aisle: 'none' };
    case 'marigold-festive':
      return { ...byId('marigold-mehendi'), ...common, chair: cover('#e0761a'), aisle: 'none' };
  }
}

const VIEWS: { id: ViewId; name: string }[] = [
  { id: 'entrance', name: 'Entrance' },
  { id: 'centre', name: 'Centre' },
  { id: 'stage', name: 'Near the stage' },
  { id: 'corner', name: 'Corner' },
  { id: 'overview', name: 'Top view' },
  { id: 'walk', name: 'Walk' },
];

export default function ThreeDView({
  layout,
  venue,
  style,
  theme,
  spot = 'entrance',
  onSpot,
  onReady,
}: {
  layout: Layout;
  venue: Venue;
  style: SeatingStyle;
  theme: ThemeId;
  /** The spot the customer was at in the photo; 3D opens there too. */
  spot?: ViewSpot;
  onSpot?: (s: ViewSpot) => void;
  onReady?: () => void;
}) {
  const [view, setView] = useState<ViewId>(spot);
  const [nonce, setNonce] = useState(0);
  const [realistic, setRealistic] = useState(false);
  const [progress, setProgress] = useState<PhotoProgress | null>(null);
  const [snap, setSnap] = useState(0);
  const look = sceneTheme(theme, style);
  // Rendered 360° tour (Blender) for this setup, guest tier and theme.
  // Ballrooms 1-3 are identical, so they share Ballroom 1's renders.
  const [tour360, setTour360] = useState(false);
  const [scanOn, setScanOn] = useState(false);
  // The Real scan button only shows when the scan file is on the server.
  const [scanReady, setScanReady] = useState<string | null>(null);
  useEffect(() => {
    const url = venue.scan?.url;
    if (!url) return;
    let live = true;
    // Read the first bytes: the dev server answers a missing file with index.html (200).
    fetch(url, { headers: { Range: 'bytes=0-15' } })
      .then((r) => (r.ok ? r.text() : ''))
      .then((t) => live && t.startsWith('ply') && setScanReady(url))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [venue.scan?.url]);
  const hasScan = !!venue.scan && scanReady === venue.scan.url;
  const tiers = PHOTO_TIERS[style];
  const tier = tiers.find((t) => t >= layout.target) ?? tiers[tiers.length - 1];
  const tourId = ['br1', 'br2', 'br3'].includes(venue.id) ? `br1-${style}-${tier}-${assetTheme(style, theme)}` : null;
  const key = `${venue.id}-${style}-${layout.target}-${theme}`;
  // Item-by-item changes (Demo 2's real hall): reset when the layout or theme changes,
  // since they are keyed by each chair's and table's place in the layout.
  const editable = !!venue.hdri;
  // Saved in the browser per setup, so a refresh keeps the dressed tables and swapped furniture.
  const storeKey = `esga-edits:${key}`;
  const loadEdits = (k: string): SceneEdits => {
    try {
      return { ...NO_EDITS, ...(JSON.parse(localStorage.getItem(k) ?? 'null') ?? {}) };
    } catch {
      return NO_EDITS;
    }
  };
  const [edits, setEdits] = useState<SceneEdits>(() => loadEdits(storeKey));
  const [selection, setSelection] = useState<Selection>(null);
  const [editsKey, setEditsKey] = useState(storeKey);
  if (editsKey !== storeKey) {
    setEditsKey(storeKey);
    setEdits(loadEdits(storeKey));
    setSelection(null);
  }
  useEffect(() => {
    if (editsKey !== storeKey) return;
    if (!hasEdits(edits)) localStorage.removeItem(storeKey);
    else localStorage.setItem(storeKey, JSON.stringify(edits));
  }, [edits, storeKey, editsKey]);
  // Designs are saved per hall and setup (any theme: positions do not depend on it).
  const designKey = `${venue.id}-${style}-${layout.target}`;
  const [panel, setPanel] = useState<'add' | 'designs' | null>(null);
  /** A piece waiting to be put down (or a placed piece being moved): the next click in the hall places it. */
  const [placing, setPlacing] = useState<{ model: CustomModel; move?: number } | null>(null);
  const library = useLibrary();
  useEffect(() => {
    if (!placing) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPlacing(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [placing]);
  const place = (pt: { x: number; y: number; z: number }) => {
    if (!placing) return;
    const list = [...(edits.placed ?? [])];
    let index: number;
    if (placing.move != null && list[placing.move]) {
      list[placing.move] = { ...list[placing.move], ...pt };
      index = placing.move;
    } else {
      const kind = library?.find((p) => p.url === placing.model.url)?.kind ?? 'decor';
      list.push({ model: placing.model, ...pt, rotY: 0, size: KIND_SIZE[kind] });
      index = list.length - 1;
    }
    setEdits({ ...edits, placed: list });
    setPlacing(null);
    setPanel(null);
    setSelection({ kind: 'placed', index });
  };
  const startPlacing = (model: CustomModel, move?: number) => {
    setSelection(null);
    setPanel(null);
    setPlacing({ model, move });
  };
  // The 360° Tour button only shows when that tour has been rendered.
  const [tourReady, setTourReady] = useState<string | null>(null);
  useEffect(() => {
    if (!tourId) return;
    let live = true;
    fetch(`/tour/${tourId}/tour.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(() => live && setTourReady(tourId))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [tourId]);
  const hasTour = !!tourId && tourReady === tourId;

  const go = (v: ViewId) => {
    // Arrow keys must walk, not change a focused form field.
    (document.activeElement as HTMLElement | null)?.blur?.();
    setRealistic(false);
    setView(v);
    setNonce((n) => n + 1);
    if ((VIEW_SPOTS as string[]).includes(v)) onSpot?.(v as ViewSpot);
  };
  const stopRealistic = () => {
    setRealistic(false);
    setProgress(null);
  };
  const download = (url: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(ORGS.find((o) => o.venues.includes(venue))?.name ?? 'venue').toLowerCase().replace(/\W+/g, '-')}-${venue.name.toLowerCase().replace(/\W+/g, '-')}-${style}-${layout.target}-${theme}.jpg`;
    a.click();
  };
  const pct = progress ? Math.round((100 * progress.samples) / progress.target) : 0;

  if (scanOn && hasScan && venue.scan)
    return (
      <div className="tour">
        <ScanView scan={venue.scan} onReady={onReady} />
        <div className="photo-badge">Real scan · built from {venue.name} photos · drag to look around</div>
        <div className="tour-back">
          <button className="view-btn" onClick={() => setScanOn(false)}>
            ← Back to 3D model
          </button>
        </div>
      </div>
    );

  if (tour360 && hasTour && tourId)
    return (
      <div className="tour">
        <TourView tourId={tourId} variant={HALL_VARIANT[venue.id]} caption={`${venue.name} · ${STYLE_LABEL[style]} · ${themeName(theme)} · ${tier} guests`} onReady={onReady} />
        <div className="photo-badge">360° tour · rendered for {tier} guests</div>
        <div className="tour-back">
          <button className="view-btn" onClick={() => setTour360(false)}>
            ← Back to 3D model
          </button>
        </div>
      </div>
    );

  return (
    <div className="tour">
      <div className="tour-viewer">
        <Scene
          layout={layout}
          sections={venueSections(venue)}
          theme={look}
          view={view}
          viewNonce={nonce}
          layoutKey={key}
          photo={realistic}
          onPhotoProgress={setProgress}
          snapshotNonce={snap}
          onSnapshot={download}
          onReady={onReady}
          room={venue.room}
          hdri={venue.hdri}
          edits={edits}
          selection={selection}
          onPick={
            editable && !realistic
              ? (s) => {
                  setPanel(null);
                  setSelection(s);
                }
              : undefined
          }
          onPlace={placing ? place : undefined}
        />
      </div>
      {editable && selection && !placing && (
        <EditPanel selection={selection} layout={layout} theme={look} edits={edits} onEdits={setEdits} onSelect={setSelection} onPlace={startPlacing} />
      )}
      {editable && !selection && !placing && panel === 'add' && <AddPanel onClose={() => setPanel(null)} onPlace={(m) => startPlacing(m)} />}
      {editable && !selection && !placing && panel === 'designs' && (
        <DesignsPanel
          layoutKey={designKey}
          edits={edits}
          onClose={() => setPanel(null)}
          onLoad={(e) => {
            setEdits({ ...NO_EDITS, ...e });
            setPanel(null);
          }}
        />
      )}
      {editable && !realistic && (
        <div className="edit-tools">
          <button className={`view-btn ${panel === 'add' ? 'active' : ''}`} onClick={() => (setSelection(null), setPlacing(null), setPanel(panel === 'add' ? null : 'add'))}>
            + Add item
          </button>
          <button className={`view-btn ${panel === 'designs' ? 'active' : ''}`} onClick={() => (setSelection(null), setPlacing(null), setPanel(panel === 'designs' ? null : 'designs'))}>
            Designs
          </button>
        </div>
      )}
      {placing && (
        <div className="photo-hint place-hint">
          Click the floor or a table to put “{placing.model.name}” there ·{' '}
          <button className="link-btn" onClick={() => setPlacing(null)}>
            Cancel
          </button>
        </div>
      )}

      {realistic ? (
        <div className="photo-bar">
          <div className="photo-status">
            {progress?.status === 'error'
              ? `This device could not render the realistic photo (${progress.message ?? 'GPU error'}).`
              : progress?.status === 'done'
                ? 'Realistic photo ready.'
                : progress?.status === 'rendering'
                  ? `Rendering a realistic photo… ${pct}%`
                  : 'Preparing the realistic photo…'}
            {progress?.status !== 'error' && (
              <div className="photo-track">
                <div className="photo-fill" style={{ width: `${progress?.status === 'done' ? 100 : pct}%` }} />
              </div>
            )}
          </div>
          {progress?.status === 'done' && (
            <button className="btn-ghost" onClick={() => setSnap((n) => n + 1)}>
              Download
            </button>
          )}
          <button className="btn-ghost" onClick={stopRealistic}>
            Back to 3D
          </button>
        </div>
      ) : (
        <>
          <div className="photo-badge">3D model · exact layout for {layout.target} guests</div>
          {editable && !selection && !placing && !panel && view !== 'walk' && <div className="photo-hint edit-hint">Click a table, chair or bouquet to change it</div>}
          {view === 'walk' && (
            <>
              <div className="photo-hint walk">Click the floor to walk there · drag to look · scroll or arrow keys to move</div>
              <div className="walkpad" aria-label="Walk controls">
                {(
                  [
                    ['▲', 'Forward', { forward: 1, turn: 0 }],
                    ['◀', 'Turn left', { forward: 0, turn: -1 }],
                    ['▼', 'Back', { forward: -1, turn: 0 }],
                    ['▶', 'Turn right', { forward: 0, turn: 1 }],
                  ] as const
                ).map(([icon, label, v]) => (
                  <button
                    key={label}
                    className={`pad-btn pad-${label.split(' ').pop()!.toLowerCase()}`}
                    aria-label={label}
                    onPointerDown={(e) => {
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        /* capture is optional */
                      }
                      walkInput.forward = v.forward;
                      walkInput.turn = v.turn;
                    }}
                    onPointerUp={() => {
                      walkInput.forward = 0;
                      walkInput.turn = 0;
                    }}
                    onPointerCancel={() => {
                      walkInput.forward = 0;
                      walkInput.turn = 0;
                    }}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="tour-points" role="tablist" aria-label="Viewpoints">
            {VIEWS.map((v) => (
              <button key={v.id} className={`view-btn ${view === v.id ? 'active' : ''}`} onClick={() => go(v.id)}>
                {venue.room && v.id === 'stage' ? 'Near the screen' : v.name}
              </button>
            ))}
            {hasTour && (
              <button className="view-btn photo-btn" onClick={() => setTour360(true)} title="Look all around: rendered 360° views">
                360° Tour
              </button>
            )}
            {hasScan && (
              <button className="view-btn photo-btn" onClick={() => setScanOn(true)} title="Photo-real 3D scan made from the room's photos">
                Real scan
              </button>
            )}
            {!venue.hdri && (
            <button className="view-btn photo-btn" onClick={() => setRealistic(true)} title="Render this view as a realistic photo">
              Realistic photo
            </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
