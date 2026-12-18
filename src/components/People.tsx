import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import {
  USERNAME_RE,
  changePassword,
  deleteMyAccount,
  getProfileByUsername,
  loadProfiles,
  removeAvatar,
  searchProfiles,
  updateMyProfile,
  uploadAvatar,
  useProfileCache,
  type Profile,
} from '../lib/profiles'
import { addMember } from '../lib/sharing'
import { fmtDay } from '../lib/dates'
import { Empty, Field } from './ui'

// ---- Eenvoudige navigatie via het #-deel van het adres ----

export type Route = { name: 'home' } | { name: 'login' } | { name: 'signup' } | { name: 'account' } | { name: 'people' } | { name: 'profile'; username: string }

function parse(hash: string): Route {
  const h = hash.replace(/^#\/?/, '')
  if (h === 'account') return { name: 'account' }
  if (h === 'inloggen') return { name: 'login' }
  if (h === 'aanmelden') return { name: 'signup' }
  if (h === 'mensen') return { name: 'people' }
  const m = h.match(/^u\/([a-z0-9_.]+)$/i)
  if (m) return { name: 'profile', username: m[1].toLowerCase() }
  return { name: 'home' }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash))
  useEffect(() => {
    const on = () => setRoute(parse(window.location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export const navigate = (to: string) => {
  window.location.hash = to
}
export const profileHref = (p: Pick<Profile, 'username'>) => `#/u/${p.username}`

// ---- Profielfoto ----

export function Avatar({ profile, size = 36, fallback = '?' }: { profile?: Profile | null; size?: number; fallback?: string }) {
  const style = { width: size, height: size, fontSize: size * 0.42 }
  if (profile?.avatar_url) return <img className="avatar img" src={profile.avatar_url} alt="" style={style} />
  return (
    <span className="avatar" style={style} aria-hidden>
      {(profile?.name ?? fallback).charAt(0).toUpperCase()}
    </span>
  )
}

/** Profiel van de ingelogde gebruiker, uit de cache. */
export function useMyProfile() {
  const id = useStore((s) => s.user?.id)
  const me = useProfileCache((s) => (id ? s.byId[id] : undefined))
  useEffect(() => {
    if (id) loadProfiles([id])
  }, [id])
  return me
}

// ---- Zoeken naar accounts ----

export function PersonSearch({
  exclude = [],
  onPick,
  pickLabel,
  autoFocus,
}: {
  exclude?: string[]
  onPick?: (p: Profile) => void
  pickLabel?: string
  autoFocus?: boolean
}) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Profile[] | null>(null)
  const [error, setError] = useState<string>()
  const seq = useRef(0)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setResults(null)
      return
    }
    const n = ++seq.current
    const t = setTimeout(() => {
      searchProfiles(term)
        .then((r) => n === seq.current && (setResults(r), setError(undefined)))
        .catch((e: Error) => n === seq.current && setError(e.message))
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  const shown = results?.filter((p) => !exclude.includes(p.id))
  return (
    <div className="person-search">
      <input
        type="search"
        autoFocus={autoFocus}
        value={q}
        placeholder="Zoek op naam, @gebruikersnaam of e-mailadres"
        onChange={(e) => setQ(e.target.value)}
        aria-label="Zoek accounts"
      />
      {error && <small className="warn-text">{error}</small>}
      {shown && (
        <ul className="person-list">
          {shown.length === 0 && (
            <li className="muted">
              Niemand gevonden. Een e-mailadres werkt alleen als je het volledig intypt.
            </li>
          )}
          {shown.map((p) => (
            <li key={p.id}>
              <a className="person" href={profileHref(p)}>
                <Avatar profile={p} />
                <span className="grow">
                  <strong>{p.name}</strong>
                  <small className="muted">
                    @{p.username}
                    {p.home_city ? ` · ${p.home_city}` : ''}
                  </small>
                </span>
              </a>
              {onPick && (
                <button className="btn small primary" onClick={() => onPick(p)}>
                  {pickLabel ?? 'Kiezen'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function PeoplePage() {
  return (
    <div className="people-page">
      <div className="section-head">
        <h1>Mensen zoeken</h1>
        <a className="btn ghost" href="#/account">
          Mijn account
        </a>
      </div>
      <p className="muted">Vind medereizigers om je reis mee te delen. Klik op iemand om het profiel te bekijken.</p>
      <PersonSearch autoFocus />
    </div>
  )
}

// ---- Mijn account ----

export function AccountPage() {
  const user = useStore((s) => s.user)
  const signOut = useStore((s) => s.signOut)
  const me = useMyProfile()
  const [form, setForm] = useState({ name: '', username: '', bio: '', home_city: '' })
  const [saved, setSaved] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [pw, setPw] = useState('')
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string }>()
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (me) setForm({ name: me.name, username: me.username, bio: me.bio ?? '', home_city: me.home_city ?? '' })
  }, [me])

  if (!user) return null
  if (!me) return <div className="loading">Profiel laden…</div>

  const dirty =
    form.name !== me.name || form.username !== me.username || form.bio !== (me.bio ?? '') || form.home_city !== (me.home_city ?? '')
  const usernameOk = USERNAME_RE.test(form.username)

  return (
    <div className="account-page">
      <div className="section-head">
        <h1>Mijn account</h1>
        <div className="row">
          <a className="btn ghost" href={profileHref(me)}>
            Bekijk mijn profiel
          </a>
          <a className="btn ghost" href="#/mensen">
            Mensen zoeken
          </a>
        </div>
      </div>

      <section className="card account-card">
        <div className="account-photo">
          <Avatar profile={me} size={96} />
          <div className="stack">
            <button className="btn small" disabled={busy} onClick={() => file.current?.click()}>
              {me.avatar_url ? 'Andere foto' : 'Foto kiezen'}
            </button>
            {me.avatar_url && (
              <button
                className="link muted"
                onClick={async () => {
                  setBusy(true)
                  try {
                    await removeAvatar(me.id, me.avatar_url)
                  } catch (e) {
                    setError((e as Error).message)
                  }
                  setBusy(false)
                }}
              >
                Foto verwijderen
              </button>
            )}
          </div>
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              setBusy(true)
              setError(undefined)
              try {
                await uploadAvatar(me.id, f, me.avatar_url)
              } catch (err) {
                setError((err as Error).message)
              }
              setBusy(false)
            }}
          />
        </div>

        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!usernameOk || !form.name.trim()) return
            setBusy(true)
            setError(undefined)
            try {
              await updateMyProfile(me.id, {
                name: form.name.trim(),
                username: form.username,
                bio: form.bio.trim() || null,
                home_city: form.home_city.trim() || null,
              })
              setSaved('Opgeslagen')
              setTimeout(() => setSaved(undefined), 2000)
            } catch (err) {
              setError((err as Error).message)
            }
            setBusy(false)
          }}
        >
          <Field label="Naam">
            <input required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Gebruikersnaam">
            <div className="input-prefix">
              <span>@</span>
              <input
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '') })}
              />
            </div>
            {!usernameOk && <small className="warn-text">3–24 tekens: letters, cijfers, punt of _</small>}
          </Field>
          <Field label="E-mailadres">
            <input value={user.email ?? ''} disabled />
          </Field>
          <Field label="Thuisstad">
            <input maxLength={60} value={form.home_city} placeholder="Bijv. Utrecht" onChange={(e) => setForm({ ...form, home_city: e.target.value })} />
          </Field>
          <Field label="Over mij" wide>
            <textarea
              rows={3}
              maxLength={280}
              value={form.bio}
              placeholder="Waar droom je van? Welke landen heb je al gezien?"
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </Field>
          <div className="row wide-note">
            <small className="muted">Lid sinds {fmtDay(me.created_at.slice(0, 10))}</small>
            <span className="spacer" />
            {saved && <small className="ok">{saved}</small>}
            <button className="btn primary" disabled={busy || !dirty || !usernameOk}>
              Opslaan
            </button>
          </div>
        </form>
        {error && <p className="warn-text">{error}</p>}
      </section>

      <section className="card">
        <h3>Wachtwoord wijzigen</h3>
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              await changePassword(pw)
              setPw('')
              setPwMsg({ ok: true, text: 'Wachtwoord gewijzigd.' })
            } catch (err) {
              setPwMsg({ ok: false, text: (err as Error).message })
            }
          }}
        >
          <input type="password" minLength={8} required autoComplete="new-password" placeholder="Nieuw wachtwoord (minstens 8 tekens)" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="btn">Wijzigen</button>
        </form>
        {pwMsg && <small className={pwMsg.ok ? 'ok' : 'warn-text'}>{pwMsg.text}</small>}
      </section>

      <section className="card danger-zone">
        <h3>Uitloggen of account verwijderen</h3>
        <div className="row">
          <button className="btn" onClick={signOut}>
            Uitloggen
          </button>
          <span className="spacer" />
          <button
            className="btn danger ghost"
            onClick={async () => {
              const ok = prompt('Je account, je profiel en alle reizen die van jou zijn worden definitief verwijderd. Gedeelde reizen van anderen blijven bestaan. Typ VERWIJDER om door te gaan.')
              if (ok?.trim().toUpperCase() !== 'VERWIJDER') return
              try {
                await deleteMyAccount()
                await signOut()
              } catch (err) {
                setError((err as Error).message)
              }
            }}
          >
            Account verwijderen
          </button>
        </div>
      </section>
    </div>
  )
}

// ---- Profiel van iemand (of jezelf) ----

export function ProfilePage({ username }: { username: string }) {
  const user = useStore((s) => s.user)
  const trips = useStore((s) => s.trips)
  const access = useStore((s) => s.access)
  const refresh = useStore((s) => s.refresh)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()

  useEffect(() => {
    setProfile(undefined)
    getProfileByUsername(username)
      .then(setProfile)
      .catch(() => setProfile(null))
  }, [username])

  if (profile === undefined) return <div className="loading">Profiel laden…</div>
  if (profile === null)
    return (
      <Empty title="Dit profiel bestaat niet">
        Misschien is de gebruikersnaam veranderd. <a href="#/mensen">Zoek opnieuw</a>.
      </Empty>
    )

  const isMe = profile.id === user?.id
  const inTrip = (id: string) => access[id]?.ownerId === profile.id || access[id]?.members?.includes(profile.id)
  const together = isMe ? [] : trips.filter((t) => inTrip(t.id))
  const canAdd = isMe ? [] : trips.filter((t) => access[t.id]?.owner && !inTrip(t.id))

  return (
    <div className="profile-page">
      <section className="card profile-head">
        <Avatar profile={profile} size={112} />
        <div className="profile-text">
          <h1>{profile.name}</h1>
          <p className="muted">
            @{profile.username}
            {profile.home_city && ` · 🏠 ${profile.home_city}`}
          </p>
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          <small className="muted">Lid sinds {fmtDay(profile.created_at.slice(0, 10))}</small>
        </div>
        {isMe && (
          <a className="btn ghost" href="#/account">
            Profiel bewerken
          </a>
        )}
      </section>

      {!isMe && (
        <section className="card">
          <h3>Samen op reis</h3>
          {together.length ? (
            <ul className="profile-trips">
              {together.map((t) => (
                <li key={t.id}>
                  <button
                    className="link"
                    onClick={() => {
                      useStore.getState().select(t.id)
                      navigate('')
                    }}
                  >
                    {t.name}
                  </button>
                  <small className="muted">
                    {' '}
                    · {fmtDay(t.startDate)} – {fmtDay(t.endDate)}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Jullie delen nog geen reis.</p>
          )}
          {canAdd.length > 0 && (
            <form
              className="row"
              onSubmit={async (e) => {
                e.preventDefault()
                const id = new FormData(e.currentTarget).get('trip') as string
                if (!id) return
                try {
                  await addMember(id, profile.id)
                  await refresh()
                  setMsg({ ok: true, text: `${profile.name} doet nu mee met ${trips.find((t) => t.id === id)?.name}.` })
                } catch (err) {
                  setMsg({ ok: false, text: (err as Error).message })
                }
              }}
            >
              <select name="trip" defaultValue="">
                <option value="" disabled>
                  Kies een van je reizen…
                </option>
                {canAdd.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button className="btn primary">Toevoegen aan reis</button>
            </form>
          )}
          {msg && <small className={msg.ok ? 'ok' : 'warn-text'}>{msg.text}</small>}
        </section>
      )}
    </div>
  )
}
