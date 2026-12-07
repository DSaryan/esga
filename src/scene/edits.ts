// What the customer changed on top of the theme, item by item: per table the
// tablecloth, the bouquets on it (each one swappable on its own) and the place
// settings; per chair or table a replacement 3D model made from their photo.
// Everything is keyed by the item's index in the current layout, so it stays
// exactly where it was put while the camera moves around the room.
import type { Theme } from './themes';

/** A 3D model made from a reference photo (or uploaded as .glb). */
export interface CustomModel {
  url: string;
  name: string;
  /** Turn about the vertical axis, so the model faces the way the layout expects. */
  rotY: number;
}

export type BouquetKind = 'red-roses' | 'white-roses' | 'blush-roses' | 'ivory-tall' | 'red-tall' | 'marigold-urli' | 'marigold-posy';

export const BOUQUETS: Record<BouquetKind, { name: string; flowers: string[]; form: 'low' | 'tall' | 'urli'; marigold?: boolean }> = {
  'red-roses': { name: 'Red roses', flowers: ['#8e1520', '#a51d29', '#7a111b'], form: 'low' },
  'white-roses': { name: 'White roses', flowers: ['#ffffff', '#f7f2e8', '#f3ede4'], form: 'low' },
  'blush-roses': { name: 'Blush roses', flowers: ['#f2c4c8', '#eeb3ba', '#f7dadc'], form: 'low' },
  'ivory-tall': { name: 'Tall ivory', flowers: ['#ffffff', '#f7f2e8', '#efe6d6'], form: 'tall' },
  'red-tall': { name: 'Tall red', flowers: ['#8e1520', '#a51d29', '#c23a3f'], form: 'tall' },
  'marigold-urli': { name: 'Marigold urli', flowers: ['#f08a12', '#f6b21c', '#e8650c'], form: 'urli', marigold: true },
  'marigold-posy': { name: 'Marigold posy', flowers: ['#f08a12', '#f6b21c', '#e8650c'], form: 'low', marigold: true },
};
export const BOUQUET_KINDS = Object.keys(BOUQUETS) as BouquetKind[];

/** Tablecloth: the theme's linen, a colour, or a bare wooden table. */
export type Cloth = 'theme' | 'none' | string;
export const CLOTHS: { id: Cloth; name: string; color?: string }[] = [
  { id: 'theme', name: 'Theme' },
  { id: '#f6f2ea', name: 'Ivory', color: '#f6f2ea' },
  { id: '#ffffff', name: 'White', color: '#ffffff' },
  { id: '#6e1423', name: 'Maroon', color: '#6e1423' },
  { id: '#c9a24a', name: 'Gold', color: '#c9a24a' },
  { id: '#efd3d0', name: 'Blush', color: '#efd3d0' },
  { id: '#1d1d20', name: 'Black', color: '#1d1d20' },
  { id: 'none', name: 'No cloth' },
];

/** A bouquet spot on a table: one of our arrangements, or a piece from the inventory. */
export type BouquetSlot = BouquetKind | { model: CustomModel };
export const slotName = (b: BouquetSlot) => (typeof b === 'string' ? BOUQUETS[b].name : b.model.name);

/** A piece from the inventory put anywhere: on the floor, a table or the stage. */
export interface PlacedItem {
  model: CustomModel;
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical axis (radians). */
  rotY: number;
  /** Height (ft). */
  size: number;
}

export interface TableEdit {
  cloth?: Cloth;
  /** When set, replaces the theme's centrepiece. Order = slot on the table. */
  bouquets?: BouquetSlot[];
  /** Plates, cutlery and glasses at every seat of this table. */
  settings?: boolean;
  model?: CustomModel;
}

export interface SceneEdits {
  tables: Record<number, TableEdit>;
  chairs: Record<number, CustomModel>;
  placed?: PlacedItem[];
}
export const NO_EDITS: SceneEdits = { tables: {}, chairs: {}, placed: [] };
export const hasEdits = (e: SceneEdits) => Object.keys(e.tables).length > 0 || Object.keys(e.chairs).length > 0 || (e.placed?.length ?? 0) > 0;

export type Selection =
  | { kind: 'chair'; index: number }
  | { kind: 'table'; index: number }
  | { kind: 'bouquet'; table: number; slot: number }
  | { kind: 'placed'; index: number }
  | null;

/** The theme's own centrepiece, as bouquets the customer can then change one by one. */
export function themeBouquets(theme: Theme): BouquetKind[] {
  const red = theme.flowers.some((c) => {
    const n = parseInt(c.slice(1, 7), 16);
    const [r, g] = [(n >> 16) & 255, (n >> 8) & 255];
    return r > 90 && r > g * 2; // a deep red / maroon flower
  });
  if (theme.centrepiece === 'marigold') return ['marigold-urli'];
  if (theme.centrepiece === 'tall') return [red ? 'red-tall' : 'ivory-tall'];
  return [red ? 'red-roses' : 'white-roses'];
}

/** Where each of n bouquets sits on a table (offsets from its centre, ft). */
export function bouquetSlots(n: number, kind: 'round' | 'rect', w: number, d: number): [number, number][] {
  if (n <= 1) return [[0, 0]];
  if (kind === 'rect') {
    const alongX = w >= d;
    const len = Math.max(w, d) * 0.62;
    return [...Array(n).keys()].map((i) => {
      const o = (i - (n - 1) / 2) * (len / Math.max(1, n - 1));
      return alongX ? [o, 0] : [0, o];
    });
  }
  // Round table: a ring inside the place settings (radius w), first one at the front.
  const ring = Math.min(1.05, w * 0.36);
  return [...Array(n).keys()].map((i) => {
    const a = (i / n) * Math.PI * 2 + Math.PI / 2;
    return [Math.cos(a) * ring, Math.sin(a) * ring];
  });
}
