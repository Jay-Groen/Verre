import { useState } from 'react'
import type { Trip } from '../types'
import { useStore } from '../store'
import { Field, Modal } from './ui'

/** Venster om de naam van een reis te wijzigen. */
export function RenameTrip({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const updateTrip = useStore((s) => s.updateTrip)
  const [name, setName] = useState(trip.name)
  const clean = name.trim()
  return (
    <Modal
      title="Naam wijzigen"
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>Annuleren</button>
          <button type="submit" form="rename-trip" className="btn primary" disabled={!clean}>
            Opslaan
          </button>
        </>
      }
    >
      <form
        id="rename-trip"
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault()
          if (!clean) return
          if (clean !== trip.name) updateTrip(trip.id, (t) => void (t.name = clean))
          onClose()
        }}
      >
        <Field label="Naam van je reis" wide>
          <input autoFocus maxLength={80} value={name} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}
