import { FormEvent, useEffect, useState } from 'react';
import type { EventDetails } from '../App';

interface Summary extends EventDetails {
  venue: string;
  style: string;
  capacity: number;
  theme: string;
}

// MVP: no backend yet. The lead payload is assembled here; where it is sent
// (sales inbox / CRM) is still to be confirmed with ITC.
export function ProposalModal({ summaries, onClose }: { summaries: Summary[]; onClose: () => void }) {
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', notes: '' });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const lead = { events: summaries, ...form, createdAt: new Date().toISOString() };
    console.info('[lead]', lead);
    setSent(true);
  };

  const rowsFor = (summary: Summary): [string, string][] => [
    ['Hall', summary.venue],
    ['Layout', `${summary.style} · up to ${summary.capacity}`],
    ['Theme', summary.theme],
    ['Event', summary.eventType],
    ['Guests', summary.guests ? String(summary.guests) : '—'],
    ['Date', summary.date ? `${summary.date} · ${summary.slot}` : '—'],
    ['Budget', summary.budget ? `₹${summary.budget}` : '—'],
    ['Guest rooms', summary.rooms ? String(summary.rooms) : '—'],
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="proposal-title">
        <button className="modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        {sent ? (
          <div className="sent">
            <h2 id="proposal-title">Thank you</h2>
            <p>Our events team will reach out within one working day with a tailored proposal.</p>
            <button className="btn-primary" onClick={onClose}>
              Back to the ballroom
            </button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <h2 id="proposal-title">Request a Proposal</h2>
            {summaries.map((summary, i) => (
              <div key={i}>
                {summaries.length > 1 && <h3 className="summary-title">Event {i + 1}</h3>}
                <dl className="summary">
                  {rowsFor(summary).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
            <div className="grid2">
              <label className="field">
                <span>Full name</span>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="field">
                <span>Company</span>
                <input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
              </label>
              <label className="field">
                <span>Email</span>
                <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </label>
              <label className="field">
                <span>Phone</span>
                <input required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </label>
            </div>
            <label className="field">
              <span>Anything else we should know?</span>
              <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            <button className="btn-primary block" type="submit">
              Send request
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
