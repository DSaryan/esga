// Ballrooms 1, 2 and 3 are the same room except for the side walls, so their
// photos and 360° tours are made once (in Ballroom 1) and adapted here:
//  - Ballroom 3 is Ballroom 1 mirrored: the image is flipped left to right.
//  - Ballroom 2 has Ballroom 1's right wall (seen from the entrance) on both
//    sides: the half of the image showing that wall is mirrored onto the other.
// Every photo and panorama is taken from the centre aisle, so the centre
// column of the image is the hall's centre line.

import { useEffect, useState } from 'react';

export type HallVariant = 'as-built' | 'mirror' | 'right-both';

export const HALL_VARIANT: Record<string, HallVariant> = { br1: 'as-built', br2: 'right-both', br3: 'mirror' };

const cache = new Map<string, Promise<string>>();

/**
 * The image adapted for the hall, as an object URL (the original URL for Ballroom 1).
 * `keepRight`: for Ballroom 2, whether the right half of the image shows Ballroom 1's
 * right wall, i.e. the camera faces the stage.
 */
export function hallImage(url: string, variant: HallVariant, keepRight = true): Promise<string> {
  if (variant === 'as-built') return Promise.resolve(url);
  const key = `${variant}|${keepRight}|${url}`;
  let p = cache.get(key);
  if (!p) {
    p = new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d')!;
        if (variant === 'mirror') {
          g.setTransform(-1, 0, 0, 1, w, 0);
          g.drawImage(img, 0, 0);
        } else {
          const half = Math.floor(w / 2);
          // The kept half as it is…
          const sx = keepRight ? w - half : 0;
          g.drawImage(img, sx, 0, half, h, sx, 0, half, h);
          // …and mirrored onto the other half.
          g.setTransform(-1, 0, 0, 1, w, 0);
          // (with the flip, drawing at x = sx lands at w - x: the exact reflection about the centre)
          g.drawImage(img, sx, 0, half, h, sx, 0, half, h);
        }
        c.toBlob((b) => (b ? resolve(URL.createObjectURL(b)) : reject(new Error('image'))), 'image/jpeg', 0.92);
      };
      img.onerror = () => reject(new Error(`could not load ${url}`));
      img.src = url;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** A setup photo and its viewpoint photos, adapted for the hall; null while being prepared. */
export function useHallPhotos<T extends { url: string; views: Partial<Record<string, string>> }>(photo: T | undefined, venueId: string): T | null | undefined {
  const variant = HALL_VARIANT[venueId] ?? 'as-built';
  const key = photo ? `${variant}|${photo.url}|${Object.values(photo.views).join('|')}` : '';
  const [out, setOut] = useState<{ key: string; photo: T } | null>(null);
  useEffect(() => {
    if (!photo) return;
    let live = true;
    const entries = Object.entries(photo.views) as [string, string][];
    Promise.all([hallImage(photo.url, variant), ...entries.map(([, u]) => hallImage(u, variant))])
      .then(([url, ...views]) => {
        if (live) setOut({ key, photo: { ...photo, url, views: Object.fromEntries(entries.map(([k], i) => [k, views[i]])) } });
      })
      .catch(() => live && setOut({ key, photo }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!photo) return undefined;
  if (variant === 'as-built') return photo;
  return out?.key === key ? out.photo : null;
}
