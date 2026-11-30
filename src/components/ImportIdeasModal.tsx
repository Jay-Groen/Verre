import { useRef, useState } from 'react'
import type { Trip } from '../types'
import { useStore } from '../store'
import { fmtHours, fmtMoney } from '../lib/plan'
import { parseIdeasImport, type ImportRow } from '../lib/importIdeas'
import { Modal } from './ui'

export function ImportIdeasModal({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const update = useStore((s) => s.update)
  const input = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string>()
  const [fileName, setFileName] = useState<string>()

  const load = (text: string) => {
    const r = parseIdeasImport(text, trip)
    setError(r.error)
    setRows(r.rows.length ? r.rows : null)
    // Dubbele ideeën staan standaard uit.
    setPicked(new Set(r.rows.filter((x) => !x.duplicate).map((x) => x.idea.id)))
  }

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const chosen = rows?.filter((r) => picked.has(r.idea.id)) ?? []

  return (
    <Modal
      title="Ideeën importeren"
      onClose={onClose}
      footer={
        <>
          {rows && (
            <button className="btn ghost" onClick={() => (setRows(null), setFileName(undefined))}>
              Ander bestand
            </button>
          )}
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>
            Annuleren
          </button>
          <button
            className="btn primary"
            disabled={chosen.length === 0}
            onClick={() => {
              update((t) => void t.ideas.push(...chosen.map((r) => r.idea)))
              onClose()
            }}
          >
            {chosen.length ? `${chosen.length} ${chosen.length === 1 ? 'idee' : 'ideeën'} toevoegen` : 'Toevoegen'}
          </button>
        </>
      }
    >
      {!rows ? (
        <div className="import-pick">
          <p className="muted">
            Kies een importbestand (.json) met ideeën, of plak de inhoud hieronder. Je ziet eerst wat er wordt toegevoegd.
          </p>
          <div className="row">
            <button className="btn primary" onClick={() => input.current?.click()}>
              Bestand kiezen…
            </button>
            {fileName && <small className="muted">{fileName}</small>}
          </div>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              setFileName(f.name)
              load(await f.text())
              e.target.value = ''
            }}
          />
          <textarea
            rows={5}
            placeholder='Of plak hier de inhoud, bijv. {"ideas": [{"title": "…"}]}'
            onChange={(e) => e.target.value.trim() && load(e.target.value)}
          />
          {error && <p className="warn-text">{error}</p>}
        </div>
      ) : (
        <div className="import-preview">
          <div className="row">
            <small className="muted">
              {rows.length} gevonden · {chosen.length} geselecteerd
            </small>
            <span className="spacer" />
            <button className="link" onClick={() => setPicked(new Set(rows.map((r) => r.idea.id)))}>
              alles
            </button>
            <button className="link" onClick={() => setPicked(new Set())}>
              niets
            </button>
          </div>
          <ul className="import-list">
            {rows.map(({ idea: i, duplicate, warnings }) => (
              <li key={i.id} className={picked.has(i.id) ? '' : 'off'}>
                <label className="check">
                  <input type="checkbox" checked={picked.has(i.id)} onChange={() => toggle(i.id)} />
                  <span className="import-main">
                    <strong>
                      <span className="stars">{'★'.repeat(4 - i.priority)}</span> {i.title}
                    </strong>
                    <small className="muted">
                      {[i.city ?? 'geen stad', i.category, fmtHours(i.durationH), i.cost ? fmtMoney(i.cost, i.currency) : undefined, i.place?.lat !== undefined ? '📍' : undefined, i.place?.hours ? '🕑' : undefined]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                    {i.notes && <small className="import-notes">{i.notes}</small>}
                    {(duplicate || warnings.length > 0) && (
                      <small className="warn-text">
                        {[duplicate && 'staat al in je ideeën', ...warnings].filter(Boolean).join(' · ')}
                      </small>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  )
}
