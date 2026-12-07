// Source of truth:
//   - Capacities: assets/ITC-Maratha-capacity-chart.pdf
//   - Ballroom 1/2/3 geometry: assets/Ballroom 123 - Layout_reference stage & sitting.jpg
// All distances are in feet.

export type SeatingStyle = 'theatre' | 'classroom' | 'cluster' | 'ushape' | 'boardroom' | 'reception';

export const STYLE_ORDER: SeatingStyle[] = ['theatre', 'classroom', 'cluster', 'ushape', 'boardroom', 'reception'];
/** The order of the hotel's capacity chart, used for the setup cards. */
export const CHART_ORDER: SeatingStyle[] = ['cluster', 'theatre', 'ushape', 'boardroom', 'classroom', 'reception'];

export const STYLE_LABEL: Record<SeatingStyle, string> = {
  theatre: 'Theatre',
  classroom: 'Classroom',
  cluster: 'Cluster',
  ushape: 'U-Shape',
  boardroom: 'Board Room',
  reception: 'Reception',
};

export const STYLE_NOTE: Record<SeatingStyle, string> = {
  theatre: 'Rows facing the stage',
  classroom: 'Tables of three, facing the stage',
  cluster: 'Round tables around the room',
  ushape: 'Tables in a U, open towards the screen',
  boardroom: 'One table, everyone around it',
  reception: 'Standing, with cocktail tables',
};

export type Capacity = Record<SeatingStyle, number>;

/** One physical, divisible section of the ballroom wing. */
export interface HallSection {
  id: 'br1' | 'br2' | 'br3';
  name: string;
  /** Width along the long (113 ft) wall, from the floor plan. */
  width: number;
}

export const BALLROOM_DEPTH = 65; // ft, from floor plan (20 m / 65 ft)
export const CLEAR_HEIGHT = 13; // ft, clear height (floor plan + chart)
export const FULL_HEIGHT = 16.7; // ft, height to the top of the ceiling trays (floor plan)

export const SECTIONS: HallSection[] = [
  { id: 'br1', name: 'Ballroom 1', width: 38.25 },
  { id: 'br2', name: 'Ballroom 2', width: 37.25 },
  { id: 'br3', name: 'Ballroom 3', width: 37.25 },
];

export interface Venue {
  id: string;
  name: string;
  /** Sections that make up this venue, left to right. Empty = no 3D model yet. */
  sections: HallSection['id'][];
  /** Size as printed on the capacity chart. */
  chartSize: string;
  areaSqFt: number;
  ceilingFt: number;
  capacity: Capacity;
  has3d: boolean;
  /** A single room (not part of the ballroom wing): its inside size in feet. */
  /** A single meeting room; `plain` drops the Demo room's own fittings from the 3D model. */
  room?: { width: number; depth: number; height: number; plain?: boolean };
  /** A real empty hall from a 360° HDRI capture: background photo, lighting HDR, camera height
   *  at capture (ft), rotation (degrees) that turns its stage end to -z, and the hall's inside
   *  size (ft) with its centre's z offset from the capture point, for projecting the photo. */
  hdri?: {
    background: string;
    env: string;
    height: number;
    rotation: number;
    envIntensity: number;
    exposure: number;
    box: { width: number; depth: number; height: number; centerZ: number };
    /** Sharp floor: a seamless tile cut from the photo, its repeat (ft), tilt (degrees) and
     *  where its corner sits on the floor (x, z in ft), so it lines up with the photo. */
    floor: { tile: string; period: number; angle: number; origin: [number, number]; gloss?: number };
    /** Rooms opening off the back (+z) wall, full height at the wall: x/y/z ranges in ft. */
    recesses: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }[];
    /** Solid blocks standing in the hall (e.g. the stage platform): centre x/z, size w/h/d. */
    blocks: { x: number; z: number; w: number; h: number; d: number }[];
    /** The real stage deck, for stage decoration: centre x, front/back edge z, width and height (ft). */
    stage?: { x: number; front: number; back: number; w: number; h: number };
  };
  /** Gaussian-splat scan trained from the venue's photos, with a starting camera (scan coordinates). */
  scan?: { url: string; camera: number[]; target: number[]; up: number[] };
}

const cap = (cluster: number, theatre: number, ushape: number, boardroom: number, classroom: number, reception: number): Capacity => ({
  cluster,
  theatre,
  ushape,
  boardroom,
  classroom,
  reception,
});

export const VENUES: Venue[] = [
  { id: 'br1', name: 'Ballroom 1', sections: ['br1'], chartSize: '65 × 37.5 ft', areaSqFt: 2437, ceilingFt: 13, capacity: cap(60, 120, 35, 40, 56, 80), has3d: true },
  { id: 'br2', name: 'Ballroom 2', sections: ['br2'], chartSize: '65 × 38.5 ft', areaSqFt: 2502, ceilingFt: 13, capacity: cap(60, 120, 35, 40, 56, 80), has3d: true },
  { id: 'br3', name: 'Ballroom 3', sections: ['br3'], chartSize: '65 × 37.5 ft', areaSqFt: 2437, ceilingFt: 13, capacity: cap(60, 120, 35, 40, 56, 80), has3d: true },
  { id: 'br12', name: 'Ballroom 1 & 2', sections: ['br1', 'br2'], chartSize: '65 × 76 ft', areaSqFt: 4939, ceilingFt: 13, capacity: cap(120, 240, 54, 66, 96, 200), has3d: true },
  { id: 'br23', name: 'Ballroom 2 & 3', sections: ['br2', 'br3'], chartSize: '65 × 76 ft', areaSqFt: 4939, ceilingFt: 13, capacity: cap(120, 240, 54, 66, 96, 200), has3d: true },
  { id: 'br123', name: 'Ballroom 1, 2 & 3', sections: ['br1', 'br2', 'br3'], chartSize: '65 × 113.5 ft', areaSqFt: 7378, ceilingFt: 13, capacity: cap(224, 500, 120, 120, 210, 500), has3d: true },
  // Chart data only: no floor plan / photos received yet.
  { id: 'br4', name: 'Ballroom 4', sections: [], chartSize: '45 × 59 ft', areaSqFt: 2655, ceilingFt: 14, capacity: cap(64, 100, 45, 45, 64, 100), has3d: false },
  { id: 'br5', name: 'Ballroom 5', sections: [], chartSize: '45 × 51 ft', areaSqFt: 2295, ceilingFt: 14, capacity: cap(50, 70, 35, 30, 56, 70), has3d: false },
  { id: 'dynasty', name: 'Dynasty', sections: [], chartSize: '49.3 × 41.11 ft', areaSqFt: 2026, ceilingFt: 8.4, capacity: cap(30, 50, 30, 30, 30, 50), has3d: false },
];

export function venueSections(v: Venue): HallSection[] {
  return v.sections.map((id) => SECTIONS.find((s) => s.id === id)!);
}

export function venueWidth(v: Venue): number {
  return venueSections(v).reduce((sum, s) => sum + s.width, 0);
}

export function maxCapacity(v: Venue): number {
  return Math.max(...STYLE_ORDER.map((s) => v.capacity[s]));
}

// ---------------- Organisations ----------------
// The app serves more than one venue owner. Each organisation has its own
// name and rooms; everything else (setups, themes, photos, 3D, proposal) is shared.

/** Demo: a 10-seat meeting room, built from the client's photos (Dec 2026).
 *  Size estimated from the photos: a 10-seat table (about 10 × 4 ft) with room to walk around. */
export const DEMO_VENUES: Venue[] = [
  {
    id: 'demo-room',
    name: 'Board Room',
    sections: [],
    chartSize: '20 × 14 ft',
    areaSqFt: 280,
    ceilingFt: 10,
    capacity: cap(8, 16, 8, 10, 8, 16),
    has3d: true,
    room: { width: 14, depth: 20, height: 10 },
    // Starts at the wide photo (03) camera; COLMAP frame, so up is -y.
    scan: { url: '/splat/demo-room.ply', camera: [0.56, 0.3, -7.44], target: [1.43, 0.43, -2.5], up: [0, -1, 0] },
  },
];

/** Demo 2: a real, empty banquet hall from a 360° HDRI capture ("Dancing Hall" by
 *  Sergej Majboroda, Poly Haven, CC0), furnished with our themed 3D furniture.
 *  Layout uses Ballroom 1's floor plan (65 × 38 ft) in the middle of the hall. */
export const DEMO2_VENUES: Venue[] = [
  {
    id: 'demo2-hall',
    name: 'Grand Hall',
    sections: ['br1'],
    chartSize: '65 × 38 ft setup area',
    areaSqFt: 2437,
    ceilingFt: 20,
    capacity: cap(60, 120, 35, 40, 56, 80),
    has3d: true,
    // Hall size from where walls meet the floor in the panorama (camera ~5.25 ft up):
    // side walls 7.34° below the horizon (40.8 ft), stage-end wall 6.15° (48.7 ft),
    // mezzanine front 5.9° (50.5 ft), cornice 16.7° above (about 20 ft high).
    // Mezzanine (u 0.327–0.486): balcony floor 3.1° above at the front (8 ft up), room
    // under it back to 3.96° (74 ft), balcony's back wall top 14.3° above (57 ft).
    // Stage platform: front 7.03° (42.6 ft), top edge 3.3° (2.8 ft high), 40° wide (31 ft).
    hdri: {
      background: '/hdri/dancing-hall-8k.jpg',
      env: '/hdri/dancing-hall-1k.hdr',
      height: 5.25,
      rotation: -133.5,
      envIntensity: 0.78,
      exposure: 1,
      box: { width: 81.6, depth: 99.2, height: 19.9, centerZ: 0.9 },
      // Under the mezzanine: an open room on the right (as seen from the stage) back to
      // 74 ft; a shallower bay (60 ft) behind the partition panels.
      recesses: [
        { x0: -0.4, x1: 17.3, y0: 0, y1: 8, z0: 50.5, z1: 74 },
        { x0: -39.6, x1: -0.4, y0: 0, y1: 8, z0: 50.5, z1: 60 },
        { x0: -39.6, x1: 17.3, y0: 8, y1: 19.9, z0: 50.5, z1: 57 },
      ],
      blocks: [
        { x: 0, z: -45.65, w: 31.2, h: 2.8, d: 6.1 },
        // Wall stub and the white partition panels standing under the mezzanine front.
        { x: -3.6, z: 50.75, w: 6.4, h: 8, d: 0.5 },
        { x: -14.65, z: 50.75, w: 15.7, h: 8, d: 0.5 },
      ],
      // Basket-weave repeat found by autocorrelation of the top-down floor: 7.66 ft, tilted 0.6°.
      floor: { tile: '/hdri/dancing-hall-floor.jpg', period: 7.6604, angle: -0.598, origin: [-4, -13] },
      // Stage deck (the platform block above): decoration stands on it.
      stage: { x: 0, front: -42.6, back: -48.7, w: 31.2, h: 2.8 },
    },
  },
];

export type OrgId = 'itc' | 'demo' | 'demo2';

export interface Org {
  id: OrgId;
  /** Shown as the brand in the top bar. */
  name: string;
  venues: Venue[];
}

export const ORGS: Org[] = [
  { id: 'itc', name: 'ITC MARATHA', venues: VENUES },
  { id: 'demo', name: 'DEMO', venues: DEMO_VENUES },
  { id: 'demo2', name: 'DEMO 2', venues: DEMO2_VENUES },
];

/** Every venue of every organisation, for lookups by id. */
export const ALL_VENUES: Venue[] = ORGS.flatMap((o) => o.venues);
