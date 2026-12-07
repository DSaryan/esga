// The venue's inventory of 3D pieces (made once from a photo, reused for every
// customer) and its saved designs, kept by the dev server in generated/models/.
import { useEffect, useState } from 'react';
import type { CustomModel, SceneEdits } from '../scene/edits';

export type PieceKind = 'chair' | 'table' | 'decor';
export interface Piece {
  id: string;
  name: string;
  kind: PieceKind;
  url: string;
  thumb: string | null;
  created: number;
}
export interface Design {
  id: string;
  name: string;
  layoutKey: string;
  edits: SceneEdits;
  created: number;
}

export const KIND_NAME: Record<PieceKind, string> = { chair: 'Chairs', table: 'Tables', decor: 'Decor & other' };
/** Real height (ft) a piece of each kind is shown at when first placed. */
export const KIND_SIZE: Record<PieceKind, number> = { chair: 3, table: 2.5, decor: 2 };

/** Models built from a photo face the camera (+z); our furniture faces the stage (-z). */
export const pieceModel = (p: Piece): CustomModel => ({ url: p.url, name: p.name, rotY: p.thumb ? Math.PI : 0 });

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `The server answered ${res.status}`);
  return body;
}

/** The inventory, refreshed whenever a piece is added, renamed or removed. */
export function useLibrary(): Piece[] | null {
  const [lib, setLib] = useState<Piece[] | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch('/api/library')
        .then((r) => json<Piece[]>(r))
        .then((l) => live && setLib(l))
        .catch(() => live && setLib([]));
    load();
    listeners.add(load);
    return () => {
      live = false;
      listeners.delete(load);
    };
  }, []);
  return lib;
}

export async function uploadPiece(file: File, kind: PieceKind): Promise<Piece> {
  const q = new URLSearchParams({ name: file.name, kind });
  const p = await fetch(`/api/to3d?${q}`, { method: 'POST', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } }).then((r) => json<Piece>(r));
  changed();
  return p;
}
export async function updatePiece(id: string, patch: Partial<Pick<Piece, 'name' | 'kind'>>) {
  await fetch(`/api/library/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((r) => json(r));
  changed();
}
export async function removePiece(id: string) {
  await fetch(`/api/library/${id}`, { method: 'DELETE' }).then((r) => json(r));
  changed();
}

const designListeners = new Set<() => void>();
export function useDesigns(): Design[] | null {
  const [list, setList] = useState<Design[] | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch('/api/designs')
        .then((r) => json<Design[]>(r))
        .then((l) => live && setList(l))
        .catch(() => live && setList([]));
    load();
    designListeners.add(load);
    return () => {
      live = false;
      designListeners.delete(load);
    };
  }, []);
  return list;
}
export async function saveDesign(name: string, layoutKey: string, edits: SceneEdits) {
  const d = await fetch('/api/designs', { method: 'POST', body: JSON.stringify({ name, layoutKey, edits }) }).then((r) => json<Design>(r));
  designListeners.forEach((f) => f());
  return d;
}
export async function removeDesign(id: string) {
  await fetch(`/api/designs/${id}`, { method: 'DELETE' }).then((r) => json(r));
  designListeners.forEach((f) => f());
}
