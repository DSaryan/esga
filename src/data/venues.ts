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
