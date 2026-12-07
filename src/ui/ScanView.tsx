// "Real scan": a Gaussian splat trained from the venue's own photos
// (COLMAP camera poses + Brush training). Drag to orbit, scroll to zoom.
import { useEffect, useRef, useState } from 'react';
import type { Venue } from '../data/venues';

export function ScanView({ scan, onReady }: { scan: NonNullable<Venue['scan']>; onReady?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let live = true;
    let viewer: { dispose: () => Promise<void> | void; start: () => void; addSplatScene: (p: string, o: object) => Promise<void> } | null = null;
    (async () => {
      try {
        const GS = await import('@mkkellogg/gaussian-splats-3d');
        if (!live) return;
        viewer = new GS.Viewer({
          rootElement: el,
          cameraUp: scan.up,
          initialCameraPosition: scan.camera,
          initialCameraLookAt: scan.target,
          sharedMemoryForWorkers: false,
          gpuAcceleratedSort: false,
          sphericalHarmonicsDegree: 2,
          antialiased: true,
          sceneRevealMode: GS.SceneRevealMode.Instant,
        }) as unknown as typeof viewer;
        await viewer!.addSplatScene(scan.url, { showLoadingUI: false, progressiveLoad: false, splatAlphaRemovalThreshold: 8 });
        if (!live) return;
        viewer!.start();
        setState('ready');
        ready.current?.();
      } catch (e) {
        console.error(e);
        if (live) setState('error');
      }
    })();
    return () => {
      live = false;
      if (viewer) void Promise.resolve(viewer.dispose()).catch(() => {});
    };
  }, [scan]);

  return (
    <div className="scan-view" ref={host}>
      {state !== 'ready' && (
        <div className="scan-status">{state === 'error' ? 'This device could not open the scan.' : 'Loading the real scan…'}</div>
      )}
    </div>
  );
}
