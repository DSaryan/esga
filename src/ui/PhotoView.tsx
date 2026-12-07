// The setup photo shown as a 360-style view: the wide photo is wrapped onto
// part of a sphere, so the customer drags to look around and zooms to "walk"
// towards the stage (Entrance → Centre → Near the stage), like a Matterport
// view. The photos are AI images of one direction only, so looking is limited
// to the photo's edges; switching setup or theme keeps the view and fades in.
import { Viewer, type PanoData, type Position } from '@photo-sphere-viewer/core';
import '@photo-sphere-viewer/core/index.css';
import { useEffect, useRef, useState } from 'react';
import type { ViewSpot } from '../data/photos';

/** How many degrees across the photo is spread (wider = more to look around, more stretch). */
const SPREAD = 120;
const DEG = Math.PI / 180;

const WALK = [
  { id: 'entrance', name: 'Entrance', zoom: 0 },
  { id: 'centre', name: 'Centre', zoom: 45 },
  { id: 'stage', name: 'Near the stage', zoom: 80 },
] as const;

export function PhotoView({
  url: mainUrl,
  views = {},
  alt,
  spot: startSpot = 'entrance',
  onSpot,
  onReady,
}: {
  url: string;
  /** Photos from other spots in the hall; a walk button with one switches photo instead of zooming. */
  views?: Partial<Record<ViewSpot, string>>;
  alt: string;
  /** The spot to open at (kept when switching between the photo and 3D). */
  spot?: ViewSpot;
  onSpot?: (s: ViewSpot) => void;
  onReady?: () => void;
}) {
  // A viewpoint photo the customer stepped to; cleared when the setup or theme changes.
  const [spotUrl, setSpotUrl] = useState<string | null>(null);
  useEffect(() => setSpotUrl(null), [mainUrl]);
  const url = spotUrl ?? mainUrl;
  // While a viewpoint photo is shown, zooming does not change the highlighted spot.
  const onSpotPhoto = useRef(false);
  onSpotPhoto.current = !!spotUrl;
  // After a walk button, its photo switch / zoom animation must not move the highlight.
  const lockSpotUntil = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const shown = useRef<string | null>(null);
  /** Vertical extent of the current photo on the sphere, degrees. */
  const vExtent = useRef(60);
  /** Horizontal extent of the current photo on the sphere, degrees (narrower for upright phone photos). */
  const hExtent = useRef(SPREAD);
  const [spot, setSpotState] = useState<ViewSpot>(startSpot);
  const setSpot = (s: ViewSpot) => {
    setSpotState(s);
    onSpot?.(s);
  };
  // Opening at another spot than the entrance: its photo, or the photo zoomed in.
  const startPhoto = startSpot !== 'entrance' ? views[startSpot] : undefined;
  const startZoom = startPhoto ? 0 : WALK.find((w) => w.id === startSpot)!.zoom;
  const [moved, setMoved] = useState(false);

  // Place the photo in the middle of the sphere, SPREAD degrees wide.
  const panoData = (img: HTMLImageElement): PanoData => {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    // An upright phone photo covers about 64° across; a wide AI photo is spread over SPREAD.
    hExtent.current = w >= h ? SPREAD : 64;
    const fullWidth = Math.round((w * 360) / hExtent.current);
    const fullHeight = Math.round(fullWidth / 2);
    vExtent.current = (h / fullHeight) * 180;
    return {
      isEquirectangular: true,
      fullWidth,
      fullHeight,
      croppedWidth: w,
      croppedHeight: h,
      croppedX: Math.round((fullWidth - w) / 2),
      croppedY: Math.round((fullHeight - h) / 2),
    };
  };

  /** Keep the view inside the photo, so no empty sphere shows past its edges. */
  const clamp = (v: Viewer, p: Position): Position => {
    const hFov = v.state.hFov;
    const vFov = v.state.vFov;
    const maxYaw = Math.max(0, (hExtent.current - hFov) / 2) * DEG;
    const maxPitch = Math.max(0, (vExtent.current - vFov) / 2) * DEG;
    const yaw = p.yaw > Math.PI ? p.yaw - 2 * Math.PI : p.yaw;
    const y = Math.min(maxYaw, Math.max(-maxYaw, yaw));
    return { yaw: y < 0 ? y + 2 * Math.PI : y, pitch: Math.min(maxPitch, Math.max(-maxPitch, p.pitch)) };
  };

  // Create the viewer once, on the next tick (React's dev double-mount).
  useEffect(() => {
    let v: Viewer | null = null;
    const timer = setTimeout(() => {
      v = new Viewer({
        container: box.current!,
        panorama: startPhoto ?? url,
        panoData,
        defaultYaw: 0,
        defaultPitch: 0,
        defaultZoomLvl: startZoom,
        minFov: 20,
        maxFov: 56,
        moveInertia: true,
        mousewheelCtrlKey: false,
        touchmoveTwoFingers: false,
        navbar: ['zoom', 'move', 'fullscreen'],
        loadingTxt: 'Loading the ballroom…',
      });
      shown.current = startPhoto ?? url;
      if (startPhoto) setSpotUrl(startPhoto);
      lockSpotUntil.current = Date.now() + 2500;
      v.addEventListener('before-rotate', (e) => {
        e.position = clamp(v!, e.position);
      });
      v.addEventListener('position-updated', ({ position }) => {
        const c = clamp(v!, position);
        if (Math.abs(c.yaw - position.yaw) > 1e-4 || Math.abs(c.pitch - position.pitch) > 1e-4) v!.rotate(c);
        if (Math.abs(position.yaw) > 0.02 && Math.abs(position.yaw - 2 * Math.PI) > 0.02) setMoved(true);
      });
      v.addEventListener('zoom-updated', ({ zoomLevel }) => {
        v!.rotate(v!.getPosition()); // re-clamp: zooming out widens the view
        const near = WALK.reduce((a, b) => (Math.abs(b.zoom - zoomLevel) < Math.abs(a.zoom - zoomLevel) ? b : a));
        if (!onSpotPhoto.current && Date.now() > lockSpotUntil.current) setSpot(near.id);
      });
      v.addEventListener('panorama-loaded', () => {
        // Never zoom out past the photo's top and bottom.
        // …nor wider than its sides (an upright photo in a wide viewer shows a band you pan up and down).
        const el = box.current;
        const aspect = el && el.clientHeight ? el.clientWidth / el.clientHeight : 16 / 9;
        const fitSides = (2 * Math.atan(Math.tan((hExtent.current * DEG) / 2) / aspect)) / DEG - 1;
        v!.setOption('maxFov', Math.max(20, Math.floor(Math.min(vExtent.current - 2, fitSides))));
        v!.rotate(v!.getPosition());
      });
      v.addEventListener('ready', () => onReady?.(), { once: true });
      viewer.current = v;
    });
    return () => {
      clearTimeout(timer);
      viewer.current = null;
      shown.current = null;
      v?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap the photo, keeping where the customer is looking.
  useEffect(() => {
    const v = viewer.current;
    if (!v || shown.current === url) return;
    shown.current = url;
    v.setPanorama(url, {
      panoData,
      position: v.getPosition(),
      zoom: v.getZoomLevel(),
      showLoader: false,
      transition: { speed: 600, effect: 'fade', rotation: false },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const walk = (id: ViewSpot, zoom: number) => {
    const photo = views[id];
    setSpot(id);
    lockSpotUntil.current = Date.now() + 2500;
    if (photo) {
      // A real photo from that spot: show it from its own starting view.
      if (photo !== url) {
        setSpotUrl(photo);
        viewer.current?.zoom(0);
        viewer.current?.rotate({ yaw: 0, pitch: 0 });
      }
      return;
    }
    // No photo from there: walk in by zooming the current photo.
    if (spotUrl && spotUrl !== mainUrl) setSpotUrl(null);
    viewer.current?.animate({ yaw: 0, pitch: 0, zoom, speed: '3rpm' });
  };

  return (
    <div className="tour" aria-label={alt}>
      <div ref={box} className="tour-viewer" />
      <div className="photo-badge">Representative image · actual setup may vary</div>
      {!moved && <div className="photo-hint">Drag to look around · scroll to walk in</div>}
      <div className="tour-points" role="tablist" aria-label="Viewpoints">
        {WALK.map((w) => (
          <button key={w.id} className={`view-btn ${spot === w.id ? 'active' : ''}`} onClick={() => walk(w.id, w.zoom)}>
            {w.name}
          </button>
        ))}
      </div>
    </div>
  );
}
