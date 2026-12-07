// Side panels over the 3D view:
//  - the picked item: dress a table (tablecloth, bouquets, place settings), change one
//    bouquet on its own, swap a chair or table, or adjust a piece placed anywhere;
//  - "Add item": put any inventory piece on the floor, a table or the stage;
//  - "Designs": save the whole dressed room for the next customer, or load one.
// Inventory pieces are made once from a photo and kept by the server (see inventory.ts).
import { useEffect, useRef, useState } from 'react';
import type { Layout } from '../layout/layout';
import {
  BOUQUET_KINDS,
  BOUQUETS,
  CLOTHS,
  hasEdits,
  slotName,
  themeBouquets,
  type BouquetSlot,
  type CustomModel,
  type SceneEdits,
  type Selection,
  type TableEdit,
} from '../scene/edits';
import { chairTables, defaultBouquetCount } from '../scene/Furniture';
import type { Theme } from '../scene/themes';
import { KIND_NAME, pieceModel, removeDesign, removePiece, saveDesign, updatePiece, uploadPiece, useDesigns, useLibrary, type Piece, type PieceKind } from './inventory';

const MAX_BOUQUETS = 4;

interface Props {
  selection: NonNullable<Selection>;
  layout: Layout;
  theme: Theme;
  edits: SceneEdits;
  onEdits: (e: SceneEdits) => void;
  onSelect: (s: Selection) => void;
  /** Start placing a piece (or moving placed piece `move`): the next click in the hall puts it there. */
  onPlace: (model: CustomModel, move?: number) => void;
}

function Close({ onClose }: { onClose: () => void }) {
  return (
    <button className="edit-close" aria-label="Close" onClick={onClose}>
      ✕
    </button>
  );
}

export function EditPanel({ selection, layout, theme, edits, onEdits, onSelect, onPlace }: Props) {
  const close = <Close onClose={() => onSelect(null)} />;

  if (selection.kind === 'placed') {
    const i = selection.index;
    const p = edits.placed?.[i];
    if (!p) return null;
    const set = (patch: Partial<typeof p>) => onEdits({ ...edits, placed: (edits.placed ?? []).map((q, k) => (k === i ? { ...q, ...patch } : q)) });
    return (
      <aside className="edit-panel">
        {close}
        <div className="edit-kicker">Placed piece</div>
        <h3>{p.model.name}</h3>
        <label className="edit-label">
          Height: {p.size.toFixed(1)} ft
          <input type="range" min={0.3} max={12} step={0.1} value={p.size} onChange={(e) => set({ size: Number(e.target.value) })} />
        </label>
        <div className="edit-row">
          <button className="btn-ghost" onClick={() => set({ rotY: p.rotY - Math.PI / 8 })}>
            ↺ Turn
          </button>
          <button className="btn-ghost" onClick={() => set({ rotY: p.rotY + Math.PI / 8 })}>
            ↻ Turn
          </button>
          <button className="btn-ghost" onClick={() => onPlace(p.model, i)}>
            ✥ Move
          </button>
        </div>
        <div className="edit-row">
          <button className="btn-ghost" onClick={() => onPlace(p.model)}>
            + Place another
          </button>
          <button
            className="btn-ghost"
            onClick={() => {
              onEdits({ ...edits, placed: (edits.placed ?? []).filter((_, k) => k !== i) });
              onSelect(null);
            }}
          >
            Remove
          </button>
        </div>
      </aside>
    );
  }

  const tableIndex = selection.kind === 'chair' ? -1 : selection.kind === 'table' ? selection.index : selection.table;
  const te: TableEdit = tableIndex >= 0 ? (edits.tables[tableIndex] ?? {}) : {};
  const bouquets: BouquetSlot[] = te.bouquets ?? Array(defaultBouquetCount(layout, tableIndex, theme)).fill(themeBouquets(theme)[0]);
  const setTable = (patch: Partial<TableEdit>) => onEdits({ ...edits, tables: { ...edits.tables, [tableIndex]: { ...te, ...patch } } });
  const setBouquets = (list: BouquetSlot[]) => setTable({ bouquets: list });

  if (selection.kind === 'bouquet') {
    const slot = selection.slot;
    const current = bouquets[slot];
    const setSlot = (b: BouquetSlot) => setBouquets(bouquets.map((x, k) => (k === slot ? b : x)));
    return (
      <aside className="edit-panel">
        {close}
        <div className="edit-kicker">Table {tableIndex + 1}</div>
        <h3>Bouquet {slot + 1}</h3>
        <p className="edit-note">Only this bouquet changes; the others on the table stay as they are.</p>
        <div className="bouquet-grid">
          {BOUQUET_KINDS.map((k) => (
            <button key={k} className={`bouquet-opt ${k === current ? 'active' : ''}`} onClick={() => setSlot(k)}>
              <Dots colors={BOUQUETS[k].flowers} />
              {BOUQUETS[k].name}
            </button>
          ))}
        </div>
        <PieceSource what="decor" title="Or a piece from your inventory" current={typeof current === 'string' ? undefined : current?.model} onModel={(m) => m && setSlot({ model: m })} />
        <div className="edit-row">
          <button className="btn-ghost" onClick={() => onSelect({ kind: 'table', index: tableIndex })}>
            ← Whole table
          </button>
          <button
            className="btn-ghost"
            onClick={() => {
              setBouquets(bouquets.filter((_, k) => k !== slot));
              onSelect({ kind: 'table', index: tableIndex });
            }}
          >
            Remove bouquet
          </button>
        </div>
      </aside>
    );
  }

  if (selection.kind === 'table') {
    const settingsOn = te.settings ?? theme.setting === 'charger';
    return (
      <aside className="edit-panel">
        {close}
        <div className="edit-kicker">Selected</div>
        <h3>Table {tableIndex + 1}</h3>

        {!te.model && (
          <>
            <div className="edit-label">Tablecloth</div>
            <div className="swatches">
              {CLOTHS.map((c) => (
                <button
                  key={c.id}
                  className={`swatch ${(te.cloth ?? 'theme') === c.id ? 'active' : ''}`}
                  title={c.name}
                  onClick={() => setTable({ cloth: c.id })}
                  style={c.color ? { background: c.color } : c.id === 'theme' ? { background: theme.linen } : undefined}
                >
                  {c.id === 'none' ? 'Bare' : c.id === 'theme' ? 'Theme' : ''}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="edit-label">Bouquets on this table</div>
        <ol className="bouquet-list">
          {bouquets.map((b, i) => (
            <li key={i}>
              <button className="bouquet-row" onClick={() => onSelect({ kind: 'bouquet', table: tableIndex, slot: i })}>
                {typeof b === 'string' ? <Dots colors={BOUQUETS[b].flowers} /> : <span className="dots">🧊</span>}
                <span>
                  {i + 1}. {slotName(b)}
                </span>
                <span className="edit-change">Change</span>
              </button>
            </li>
          ))}
          {!bouquets.length && <li className="edit-note">No bouquets.</li>}
        </ol>
        {bouquets.length < MAX_BOUQUETS && (
          <button className="btn-ghost" onClick={() => setBouquets([...bouquets, bouquets[bouquets.length - 1] ?? themeBouquets(theme)[0]])}>
            + Add a bouquet
          </button>
        )}

        <label className="edit-check">
          <input type="checkbox" checked={settingsOn} onChange={(e) => setTable({ settings: e.target.checked })} />
          Place settings: plates, cutlery and glasses
        </label>

        <PieceSource what="table" title="Replace this table" current={te.model} onModel={(model) => setTable({ model })} />
      </aside>
    );
  }

  // Chair
  const ci = selection.index;
  const model = edits.chairs[ci];
  const owners = chairTables(layout);
  const setChairs = (indices: number[], m: CustomModel | undefined) => {
    const chairs = { ...edits.chairs };
    for (const i of indices) {
      if (m) chairs[i] = m;
      else delete chairs[i];
    }
    onEdits({ ...edits, chairs });
  };
  const sameTable = layout.chairs.map((_, i) => i).filter((i) => owners[ci] >= 0 && owners[i] === owners[ci]);
  return (
    <aside className="edit-panel">
      {close}
      <div className="edit-kicker">Selected</div>
      <h3>Chair {ci + 1}</h3>
      <PieceSource what="chair" title="Replace this chair" current={model} onModel={(m) => setChairs([ci], m)} />
      {model && (
        <div className="edit-col">
          {sameTable.length > 1 && (
            <button className="btn-ghost" onClick={() => setChairs(sameTable, model)}>
              Use it for all {sameTable.length} chairs at this table
            </button>
          )}
          <button className="btn-ghost" onClick={() => setChairs(layout.chairs.map((_, i) => i), model)}>
            Use it for every chair ({layout.chairs.length})
          </button>
        </div>
      )}
    </aside>
  );
}

/** "Add item": pick any inventory piece (or make a new one), then click where it goes. */
export function AddPanel({ onClose, onPlace }: { onClose: () => void; onPlace: (m: CustomModel) => void }) {
  return (
    <aside className="edit-panel">
      <Close onClose={onClose} />
      <div className="edit-kicker">Add to the room</div>
      <h3>Add an item</h3>
      <p className="edit-note">Choose a piece, then click the floor or a table where it should go.</p>
      <PieceSource what="decor" title="Your inventory" anyKind onModel={(m) => m && onPlace(m)} />
    </aside>
  );
}

/** "Designs": the whole dressed room, saved by name for this hall and setup. */
export function DesignsPanel({ layoutKey, edits, onLoad, onClose }: { layoutKey: string; edits: SceneEdits; onLoad: (e: SceneEdits) => void; onClose: () => void }) {
  const designs = useDesigns();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const mine = (designs ?? []).filter((d) => d.layoutKey === layoutKey);
  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await saveDesign(name.trim(), layoutKey, edits);
      setMsg(`Saved “${name.trim()}”.`);
      setName('');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  return (
    <aside className="edit-panel">
      <Close onClose={onClose} />
      <div className="edit-kicker">This hall and setup</div>
      <h3>Designs</h3>
      <div className="edit-label">Save the room as it is now</div>
      {hasEdits(edits) ? (
        <div className="edit-row">
          <input className="edit-input" placeholder="e.g. Sharma wedding, red & gold" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <button className="btn-primary" disabled={busy || !name.trim()} onClick={save}>
            Save
          </button>
        </div>
      ) : (
        <div className="edit-note">Dress a table or swap a piece first; then save it here.</div>
      )}
      {msg && <div className="edit-note">{msg}</div>}
      <div className="edit-label">Saved designs</div>
      {designs === null ? (
        <div className="edit-note">Loading…</div>
      ) : mine.length ? (
        <ul className="design-list">
          {mine.map((d) => (
            <li key={d.id}>
              <div>
                <strong>{d.name}</strong>
                <div className="edit-note">{new Date(d.created).toLocaleString()}</div>
              </div>
              <button className="btn-ghost" onClick={() => onLoad(d.edits)}>
                Load
              </button>
              <button className="btn-ghost" title="Delete this design" onClick={() => confirm(`Delete the design “${d.name}”?`) && removeDesign(d.id)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="edit-note">No designs saved for this setup yet.</div>
      )}
      {hasEdits(edits) && (
        <button className="btn-ghost" onClick={() => confirm('Clear every change in this room?') && onLoad({ tables: {}, chairs: {}, placed: [] })}>
          Start again (clear all changes)
        </button>
      )}
    </aside>
  );
}

function Dots({ colors }: { colors: string[] }) {
  return (
    <span className="dots">
      {colors.map((c) => (
        <i key={c} style={{ background: c }} />
      ))}
    </span>
  );
}

type Job = { status: 'idle' } | { status: 'working'; preview: string; started: number } | { status: 'error'; message: string };

/**
 * Where a piece comes from: the inventory (made once, reused for every customer) or a new
 * reference photo / .glb, which is built in 3D, added to the inventory and used straight away.
 */
function PieceSource({ what, title, current, onModel, anyKind }: { what: PieceKind; title: string; current?: CustomModel; onModel: (m: CustomModel | undefined) => void; anyKind?: boolean }) {
  const lib = useLibrary();
  const [filter, setFilter] = useState<PieceKind | 'all'>(anyKind ? 'all' : what);
  const [newKind, setNewKind] = useState<PieceKind>(what);
  const input = useRef<HTMLInputElement>(null);
  const [job, setJob] = useState<Job>({ status: 'idle' });
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (job.status !== 'working') return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [job.status]);

  const upload = async (file: File) => {
    const isGlb = /\.glb$/i.test(file.name);
    const preview = isGlb ? '' : URL.createObjectURL(file);
    setJob({ status: 'working', preview, started: Date.now() });
    try {
      const piece = await uploadPiece(file, newKind);
      onModel(pieceModel(piece));
      setJob({ status: 'idle' });
    } catch (e) {
      setJob({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };
  const shown = (lib ?? []).filter((p) => filter === 'all' || p.kind === filter);

  return (
    <div className="replace">
      <div className="edit-label">{title}</div>
      <div className="inv-tabs">
        {(['all', 'chair', 'table', 'decor'] as const).map((k) => (
          <button key={k} className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>
            {k === 'all' ? 'All' : KIND_NAME[k]}
          </button>
        ))}
      </div>
      {lib === null ? (
        <div className="edit-note">Loading the inventory…</div>
      ) : shown.length ? (
        <div className="inv-grid">
          {shown.map((p) => (
            <InventoryCard key={p.id} piece={p} active={current?.url === p.url} onUse={() => onModel(pieceModel(p))} />
          ))}
        </div>
      ) : (
        <div className="edit-note">Nothing here yet. Add one from a photo below.</div>
      )}

      <div className="edit-label">Add a new piece from a photo</div>
      {job.status === 'working' ? (
        <div className="replace-job">
          {job.preview && <img src={job.preview} alt="Reference" />}
          <div>
            Building it in 3D from your photo… {Math.round((now - job.started) / 1000)}s
            <div className="edit-note">Usually 20–60 seconds. It is saved to the inventory for next time.</div>
          </div>
        </div>
      ) : (
        <div className="edit-row">
          <select className="edit-input" value={newKind} onChange={(e) => setNewKind(e.target.value as PieceKind)} aria-label="Kind of piece">
            <option value="chair">Chair</option>
            <option value="table">Table</option>
            <option value="decor">Decor / other</option>
          </select>
          <button className="btn-primary" onClick={() => input.current?.click()}>
            Upload photo
          </button>
        </div>
      )}
      {job.status === 'error' && <div className="edit-error">{job.message}</div>}
      {current && job.status !== 'working' && (
        <div className="edit-row">
          <span className="edit-note">Now: {current.name}</span>
          <button className="btn-ghost" onClick={() => onModel({ ...current, rotY: current.rotY + Math.PI / 2 })} title="Turn the model a quarter turn">
            ↻ Turn
          </button>
          <button className="btn-ghost" onClick={() => onModel(undefined)}>
            Back to original
          </button>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*,.glb"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) upload(f);
        }}
      />
    </div>
  );
}

function InventoryCard({ piece, active, onUse }: { piece: Piece; active: boolean; onUse: () => void }) {
  return (
    <div className={`inv-card ${active ? 'active' : ''}`}>
      <button className="inv-use" onClick={onUse} title={`Use “${piece.name}”`}>
        {piece.thumb ? <img src={piece.thumb} alt="" /> : <span className="inv-noimg">3D</span>}
        <span className="inv-name">{piece.name}</span>
      </button>
      <div className="inv-actions">
        <button
          title="Rename / change kind"
          onClick={() => {
            const name = prompt('Name of this piece', piece.name);
            if (name === null) return;
            const kind = prompt('Kind: chair, table or decor', piece.kind);
            updatePiece(piece.id, { name: name.trim() || piece.name, ...(kind && ['chair', 'table', 'decor'].includes(kind.trim()) ? { kind: kind.trim() as PieceKind } : {}) });
          }}
        >
          ✎
        </button>
        <button title="Remove from the inventory" onClick={() => confirm(`Remove “${piece.name}” from the inventory?`) && removePiece(piece.id)}>
          ✕
        </button>
      </div>
    </div>
  );
}
