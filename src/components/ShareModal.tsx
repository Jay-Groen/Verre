import { useEffect, useState } from 'react'
import type { Trip } from '../types'
import { useStore } from '../store'
import { addMember, removeMember } from '../lib/sharing'
import { loadProfiles, useProfileCache, type Profile } from '../lib/profiles'
import { Avatar, PersonSearch, profileHref } from './People'
import { Modal } from './ui'

export function ShareModal({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const { user, access, deleteTrip, refresh } = useStore()
  const acc = access[trip.id]
  const isOwner = acc?.owner ?? true
  const ownerId = acc?.ownerId ?? user?.id ?? ''
  const members = acc?.members ?? []
  const byId = useProfileCache((s) => s.byId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    loadProfiles([ownerId, ...members])
  }, [ownerId, members.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(undefined)
    try {
      await fn()
      await refresh()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const Row = ({ id, owner }: { id: string; owner?: boolean }) => {
    const p: Profile | undefined = byId[id]
    return (
      <li>
        <a className="person" href={p ? profileHref(p) : undefined} onClick={onClose}>
          <Avatar profile={p} />
          <span className="grow">
            <strong>
              {p?.name ?? 'Laden…'}
              {id === user?.id && <small className="muted"> (jij)</small>}
            </strong>
            {p && <small className="muted">@{p.username}</small>}
          </span>
        </a>
        {owner ? (
          <span className="badge soft">eigenaar</span>
        ) : (
          isOwner && (
            <button
              className="icon-btn"
              disabled={busy}
              aria-label={`${p?.name ?? 'Deze persoon'} uit de reis halen`}
              onClick={() => confirm(`${p?.name ?? 'Deze persoon'} uit deze reis halen?`) && run(() => removeMember(trip.id, id))}
            >
              ✕
            </button>
          )
        )}
      </li>
    )
  }

  return (
    <Modal title="Reis delen" onClose={onClose}>
      <div className="share">
        <p className="muted">
          Medereizigers zien en bewerken dezelfde reis: planning, ideeën, route, boekingen en budget. Wijzigingen verschijnen
          bij de ander vanzelf.
        </p>

        <ul className="members person-list">
          <Row id={ownerId} owner />
          {members.map((id) => (
            <Row key={id} id={id} />
          ))}
        </ul>

        {isOwner ? (
          <div className="share-add-block">
            <strong>Iemand toevoegen</strong>
            <PersonSearch
              exclude={[ownerId, ...members]}
              pickLabel="Toevoegen"
              onPick={(p) => run(() => addMember(trip.id, p.id))}
            />
            <small className="muted">Zoek op naam of @gebruikersnaam. Op e-mailadres zoeken kan ook, maar alleen met het volledige adres.</small>
          </div>
        ) : (
          <button
            className="btn danger ghost"
            onClick={async () => {
              if (!confirm(`“${trip.name}” verlaten? Je ziet de reis daarna niet meer.`)) return
              onClose()
              await deleteTrip(trip.id)
            }}
          >
            Reis verlaten
          </button>
        )}
        {error && <p className="warn-text">{error}</p>}
      </div>
    </Modal>
  )
}
