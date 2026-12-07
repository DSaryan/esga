// Representative photos of each setup, made with Gemini from the hotel's own
// Ballroom photos (see generated/gemini-prompts.md). They live in
// generated/360/ as  ballroom-1-<setup>-<guests>-<theme>.jpg  and are served
// at /photos/ by the vite plugin in vite.config.ts. Each setup has a few guest
// tiers; the customer's count picks the smallest tier that seats everyone.
// When a photo is missing the app shows the 3D model instead.
import { useEffect, useState } from 'react';
import type { SeatingStyle } from './venues';

export type ThemeId = 'standard' | 'classic-black' | 'ivory-gold' | 'royal-maroon' | 'pastel-floral' | 'marigold-festive';

export interface Theme {
  id: ThemeId;
  name: string;
  note: string;
  colors: string[];
}

export const THEMES: Theme[] = [
  { id: 'standard', name: 'Classic White', note: 'White covers and linen, yellow posies', colors: ['#ffffff', '#f2d65c'] },
  { id: 'classic-black', name: 'Classic Black', note: 'Black covers, the hotel standard for talks', colors: ['#2b2b2e', '#c9c3b6'] },
  { id: 'ivory-gold', name: 'Ivory & Gold', note: 'Gold stands, white roses', colors: ['#f4ecd8', '#c9a14a'] },
  { id: 'royal-maroon', name: 'Royal Maroon', note: 'Maroon linen, crimson roses', colors: ['#6b1424', '#c9a14a'] },
  { id: 'pastel-floral', name: 'Pastel Floral', note: 'Blush linen, pastel roses', colors: ['#f2c9cf', '#f6d7c3'] },
  { id: 'marigold-festive', name: 'Marigold Festive', note: 'Saffron linen, marigolds, diyas', colors: ['#e8891c', '#f4c430'] },
];

export const themeName = (id: ThemeId) => THEMES.find((t) => t.id === id)!.name;

/** The two plain looks; every other theme is a decor theme. */
export const isClassic = (id: ThemeId) => id === 'standard' || id === 'classic-black';

/** The hotel's own dressing for a setup: black covers for rows (theatre, classroom), white otherwise. */
export const hotelTheme = (style: SeatingStyle): ThemeId => (style === 'theatre' || style === 'classroom' ? 'classic-black' : 'standard');

/**
 * The theme part of a photo or tour file name. The hotel's dressing was made
 * first and is named "standard" on disk: black for theatre and classroom, so
 * their white photos are "-white".
 */
export function assetTheme(style: SeatingStyle, theme: ThemeId): string {
  if (!isClassic(theme)) return theme;
  if (hotelTheme(style) === theme) return 'standard';
  return theme === 'standard' ? 'white' : 'black';
}

/** Only these setups are dressed in a decor theme; the rest use the hotel's standard dressing. */
export const THEMED_STYLES: SeatingStyle[] = ['theatre', 'cluster', 'reception'];

/** Guest counts there is a photo for, per setup (Ballroom 1/2/3). */
export const PHOTO_TIERS: Record<SeatingStyle, number[]> = {
  theatre: [40, 80, 120],
  classroom: [28, 56],
  cluster: [30, 60],
  ushape: [35],
  boardroom: [40],
  reception: [40, 80],
};

const SLUG: Record<SeatingStyle, string> = {
  theatre: 'theatre',
  classroom: 'classroom',
  cluster: 'cluster',
  ushape: 'u-shape',
  boardroom: 'board-room',
  reception: 'reception',
};

/** Ballrooms 1, 2 and 3 are identical, so one set of photos serves all three. */
const HALL: Record<string, string> = { br1: 'ballroom-1', br2: 'ballroom-1', br3: 'ballroom-1', 'demo-room': 'demo-room' };
/** Guest counts there is a photo for, where a hall differs from PHOTO_TIERS (the Demo room seats 10). */
const HALL_TIERS: Record<string, Partial<Record<SeatingStyle, number[]>>> = { 'demo-room': { boardroom: [10] } };

/** Photo name without extension → URL (with a version so a replaced photo is not cached). */
export type PhotoIndex = Map<string, string>;

export interface PhotoChoice {
  url: string;
  guests: number;
  theme: ThemeId;
  /** The theme the customer asked for; differs from `theme` while that photo is not made yet. */
  wantedTheme: ThemeId;
  /** Photos taken from other spots in the hall, when they exist (…-entrance / -centre / -stage). */
  views: Partial<Record<ViewSpot, string>>;
}

export type ViewSpot = 'entrance' | 'centre' | 'stage';
export const VIEW_SPOTS: ViewSpot[] = ['entrance', 'centre', 'stage'];

export function photoFor(index: PhotoIndex, venueId: string, style: SeatingStyle, guests: number, theme: ThemeId): PhotoChoice | undefined {
  const hall = HALL[venueId];
  if (!hall) return undefined;
  const tiers = HALL_TIERS[venueId]?.[style] ?? PHOTO_TIERS[style];
  const want = guests > 0 ? (tiers.find((t) => t >= guests) ?? tiers[tiers.length - 1]) : tiers[tiers.length - 1];
  // The tier that seats everyone first, then larger ones, then smaller ones.
  const order = [want, ...tiers.filter((t) => t > want), ...tiers.filter((t) => t < want).reverse()];
  const wantedTheme = THEMED_STYLES.includes(style) || isClassic(theme) ? theme : hotelTheme(style);
  // Only a photo in the chosen theme; without one the app shows the 3D model in that theme.
  const themes: ThemeId[] = [wantedTheme];
  for (const th of themes)
    for (const t of order) {
      const key = `${hall}-${SLUG[style]}-${t}-${assetTheme(style, th)}`;
      const views: PhotoChoice['views'] = {};
      for (const v of VIEW_SPOTS) {
        const u = index.get(`${key}-${v}`);
        if (u) views[v] = u;
      }
      // The main photo; a set made only of viewpoint photos opens on the first one.
      const url = index.get(key) ?? views.entrance ?? views.centre ?? views.stage;
      if (url) return { url, guests: t, theme: th, wantedTheme, views };
    }
  return undefined;
}

// In dev the plugin tells the page when a photo is added, so it shows up without a reload.
const listeners = new Set<() => void>();
import.meta.hot?.on('photos:changed', () => listeners.forEach((l) => l()));

/** The photos available right now; null until the list has loaded. */
export function usePhotoIndex(): PhotoIndex | null {
  const [index, setIndex] = useState<PhotoIndex | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch('/photos/index.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}))
        .then((list: Record<string, number>) => {
          if (!live) return;
          const m: PhotoIndex = new Map();
          for (const [file, version] of Object.entries(list)) m.set(file.replace(/\.[^.]+$/, ''), `/photos/${encodeURIComponent(file)}?v=${version}`);
          setIndex(m);
        });
    load();
    listeners.add(load);
    return () => {
      live = false;
      listeners.delete(load);
    };
  }, []);
  return index;
}
