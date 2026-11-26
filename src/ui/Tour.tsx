// 360° walk-through of a ballroom setup: equirectangular panoramas per
// viewpoint, linked with floor arrows. Switching setup or guest tier swaps the
// tour in place, keeping the viewpoint and the direction being looked at.
import { Viewer } from '@photo-sphere-viewer/core';
import '@photo-sphere-viewer/core/index.css';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import '@photo-sphere-viewer/markers-plugin/index.css';
import { VirtualTourPlugin, type VirtualTourNode } from '@photo-sphere-viewer/virtual-tour-plugin';
import '@photo-sphere-viewer/virtual-tour-plugin/index.css';
import { useEffect, useRef, useState } from 'react';
import { linkPosition, NODE_NAME, type TourMeta } from '../data/tours';
import { hallImage, type HallVariant } from '../data/hallImage';

function nodesFor(meta: TourMeta, caption: string, urls: Record<string, string>): VirtualTourNode[] {
  return meta.nodes.map((n) => ({
    id: n.id,
    name: NODE_NAME[n.id] ?? n.id,
    caption: `${caption} · ${NODE_NAME[n.id] ?? n.id}`,
    panorama: urls[n.id],
    links: meta.nodes.filter((o) => o.id !== n.id).map((o) => ({ nodeId: o.id, position: linkPosition(n, o, meta.eyeHeight) })),
  }));
}

type Status = 'loading' | 'ready' | 'missing';

export function TourView({ tourId, caption, variant = 'as-built', onReady }: { tourId: string; caption: string; variant?: HallVariant; onReady?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [meta, setMeta] = useState<TourMeta | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [node, setNode] = useState('back');

  // Load the tour's viewpoints.
  useEffect(() => {
    let live = true;
    setStatus('loading');
    fetch(`/tour/${tourId}/tour.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((m: TourMeta) => live && setMeta(m))
      .catch(() => {
        if (!live) return;
        setMeta(null);
        setStatus('missing');
        onReady?.();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourId]);

  // Create the viewer once, on the next tick: React's dev double-mount would
  // otherwise destroy a viewer whose plugins are still initialising.
  const hasMeta = !!meta;
  useEffect(() => {
    if (!hasMeta || viewer.current) return;
    let v: Viewer | null = null;
    const timer = setTimeout(() => {
      v = new Viewer({
        container: box.current!,
        defaultZoomLvl: 0,
        navbar: ['zoom', 'move', 'caption', 'fullscreen'],
        loadingTxt: 'Loading the ballroom…',
        touchmoveTwoFingers: false,
        plugins: [
          MarkersPlugin,
          [
            VirtualTourPlugin,
            {
              positionMode: 'manual',
              renderMode: '3d',
              preload: true,
              transitionOptions: { showLoader: false, speed: '20rpm', effect: 'fade', rotation: true },
            },
          ],
        ],
      });
      const plugin = v.getPlugin<VirtualTourPlugin>(VirtualTourPlugin);
      plugin.addEventListener('node-changed', ({ node: n }) => setNode(n.id));
      v.addEventListener(
        'ready',
        () => {
          setStatus('ready');
          onReady?.();
        },
        { once: true },
      );
      viewer.current = v;
      setMeta((m) => (m ? { ...m } : m)); // trigger the first load below
    });
    return () => {
      clearTimeout(timer);
      viewer.current = null;
      v?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMeta]);

  // Load (or swap to) the current tour, keeping viewpoint and view direction.
  useEffect(() => {
    const v = viewer.current;
    if (!v || !meta) return;
    const plugin = v.getPlugin<VirtualTourPlugin>(VirtualTourPlugin);
    const current = plugin.getCurrentNode()?.id;
    const start = meta.nodes.some((n) => n.id === current) ? current! : meta.nodes[0].id;
    const keep = current ? { pos: v.getPosition(), zoom: v.getZoomLevel() } : null;
    let live = true;
    // Ballroom 2/3: adapt each panorama. A node looking towards the stage (yaw π)
    // has Ballroom 1's right wall in the right half of its image.
    Promise.all(meta.nodes.map((n) => hallImage(`/tour/${meta.id}/${n.id}.jpg`, variant, Math.abs(Math.abs(n.yaw) - Math.PI) < 0.1))).then((list) => {
      if (!live || viewer.current !== v) return;
      plugin.setNodes(nodesFor(meta, caption, Object.fromEntries(meta.nodes.map((n, i) => [n.id, list[i]]))), start);
      setStatus('ready');
      if (keep)
        v.addEventListener(
          'panorama-loaded',
          () => {
            v.rotate(keep.pos);
            v.zoom(keep.zoom);
          },
          { once: true },
        );
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  const go = (id: string) => viewer.current?.getPlugin<VirtualTourPlugin>(VirtualTourPlugin).setCurrentNode(id);

  return (
    <div className="tour">
      <div ref={box} className="tour-viewer" />
      {status === 'missing' && (
        <div className="tour-missing">
          <span className="loading-mark">ITC MARATHA</span>
          <span>The 360° view for this setup is being rendered.</span>
          <span>Please check back in a little while.</span>
        </div>
      )}
      {meta && status !== 'missing' && (
        <div className="tour-points" role="tablist" aria-label="Viewpoints">
          {meta.nodes.map((n) => (
            <button key={n.id} className={`view-btn ${node === n.id ? 'active' : ''}`} onClick={() => go(n.id)}>
              {NODE_NAME[n.id] ?? n.id}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
