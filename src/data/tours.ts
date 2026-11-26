// 360° tours: one per hall, setup and guest tier (steps of 25 up to the chart
// capacity). Each is a few equirectangular panoramas linked into a walk-through,
// rendered by scripts/blender/render_tour.py from the same layout engine as
// the 3D planner, furnished the way the hotel's photos show each setup.
// When real 360 photos are shot they replace the files in public/tour/<id>/.
import type { SeatingStyle } from './venues';
import INDEX from './tourIndex.json';

export interface TourNode {
  id: string;
  /** Viewpoint on the floor plan, feet (Blender room frame: y = -app z). */
  x: number;
  y: number;
  /** Direction the panorama centre looks in, radians (0 = towards -y, the entrance). */
  yaw: number;
}

export interface TourMeta {
  id: string;
  guests: number;
  eyeHeight: number;
  nodes: TourNode[];
}

export const NODE_NAME: Record<string, string> = { back: 'Entrance', mid: 'Centre', front: 'Near the stage' };

/** Halls rendered once stand in for identical ones (Ballrooms 1, 2 and 3). */
const SAME_AS: Record<string, string> = { br1: 'br1', br2: 'br1', br3: 'br1' };
const index = INDEX as Record<string, Partial<Record<SeatingStyle, number[]>>>;

/** The tour for this hall, setup and guest count: the smallest tier that seats everyone. */
export function tourFor(venueId: string, style: SeatingStyle, guests: number): { id: string; guests: number } | undefined {
  const key = SAME_AS[venueId] ?? venueId;
  const tiers = index[key]?.[style];
  if (!tiers?.length) return undefined;
  const n = guests > 0 ? (tiers.find((t) => t >= guests) ?? tiers[tiers.length - 1]) : tiers[tiers.length - 1];
  return { id: `${key}-${style}-${n}`, guests: n };
}

/** Where `to` appears in the panorama shot at `from`: viewer yaw/pitch (radians). */
export function linkPosition(from: TourNode, to: TourNode, eyeHeight: number) {
  const vx = to.x - from.x;
  const vy = to.y - from.y;
  // panorama centre direction and its right-hand side, in the room frame
  const dx = Math.sin(from.yaw);
  const dy = -Math.cos(from.yaw);
  const forward = vx * dx + vy * dy;
  const right = vx * dy - vy * dx;
  const dist = Math.hypot(vx, vy);
  return { yaw: Math.atan2(right, forward), pitch: -Math.atan2(eyeHeight, dist) };
}
