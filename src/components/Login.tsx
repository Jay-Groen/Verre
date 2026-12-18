import { useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useStore } from '../store'
import { Wordmark } from './ui'

type Mode = 'login' | 'signup' | 'forgot'

/** Vertaalt de meest voorkomende foutmeldingen van Supabase. */
function nl(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'E-mailadres of wachtwoord klopt niet.'
  if (/email not confirmed/i.test(msg)) return 'Bevestig eerst je e-mailadres via de mail die je hebt gekregen.'
  if (/already registered|already been registered|user already exists/i.test(msg)) return 'Er bestaat al een account met dit e-mailadres. Log in, of kies "Wachtwoord vergeten".'
  if (/password should be at least/i.test(msg)) return 'Kies een wachtwoord van minstens 8 tekens.'
  if (/rate limit/i.test(msg)) return 'Te veel pogingen achter elkaar. Probeer het over een paar minuten opnieuw.'
  if (/weak password|pwned/i.test(msg)) return 'Dit wachtwoord is te zwak of komt voor in gelekte lijsten. Kies een ander.'
  return msg
}

export function Login({ themeButton, start = 'login' }: { themeButton: ReactNode; start?: 'login' | 'signup' }) {
  const [mode, setMode] = useState<Mode>(start)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const go = (m: Mode) => {
    setMode(m)
    setMsg(null)
    // Adres bijwerken zonder te herladen, zodat terug en verversen kloppen.
    if (m !== 'forgot') history.replaceState(null, '', m === 'signup' ? '#/aanmelden' : '#/inloggen')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMsg(null)
    const back = window.location.origin + window.location.pathname
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim() }, emailRedirectTo: back },
        })
        if (error) throw error
        // Bestaat het adres al, dan geeft Supabase een 'lege' gebruiker terug zonder identiteit.
        if (data.user && data.user.identities?.length === 0) throw new Error('already registered')
        if (!data.session)
          setMsg({ ok: true, text: 'Account aangemaakt! Bevestig je e-mailadres via de mail die we je stuurden, en log daarna in.' })
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: back })
        if (error) throw error
        setMsg({ ok: true, text: 'Als er een account bij dit adres hoort, krijg je een mail om een nieuw wachtwoord te kiezen.' })
      }
    } catch (err) {
      setMsg({ ok: false, text: nl((err as Error).message) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <div className="login-corner">{themeButton}</div>
      <div className="login-card">
        <a href="#/" className="brand big" aria-label="Verre, terug naar de homepage">
          <img className="logo" src="/favicon.svg" alt="" />
          <Wordmark />
        </a>
        <p className="muted">Plan je reis overzichtelijk: ideeën, dagen, verblijven, kaart en budget op één plek.</p>
        {mode !== 'forgot' ? (
          <div className={'seg slide' + (mode === 'signup' ? ' rechts' : '')}>
            <button className={mode === 'login' ? 'on' : ''} aria-pressed={mode === 'login'} onClick={() => go('login')}>
              Inloggen
            </button>
            <button className={mode === 'signup' ? 'on' : ''} aria-pressed={mode === 'signup'} onClick={() => go('signup')}>
              Account maken
            </button>
          </div>
        ) : (
          <h2 className="login-title">Wachtwoord vergeten</h2>
        )}
        <form onSubmit={submit} className="stack">
          <div className={'unfold' + (mode === 'signup' ? ' open' : '')}>
            <div>
              <label className="field">
                <span>Naam</span>
                <input
                  required={mode === 'signup'}
                  tabIndex={mode === 'signup' ? 0 : -1}
                  maxLength={60}
                  autoComplete="name"
                  placeholder="Hoe mogen anderen je zien?"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            </div>
          </div>
          <label className="field">
            <span>E-mailadres</span>
            <input type="email" required autoComplete="email" placeholder="jij@voorbeeld.nl" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode !== 'forgot' && (
            <label className="field">
              <span>Wachtwoord{mode === 'signup' ? ' (minstens 8 tekens)' : ''}</span>
              <div className="row nowrap">
                <input
                  type={show ? 'text' : 'password'}
                  required
                  minLength={mode === 'signup' ? 8 : 6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="btn ghost small" onClick={() => setShow(!show)} aria-label={show ? 'Wachtwoord verbergen' : 'Wachtwoord tonen'}>
                  {show ? 'Verberg' : 'Toon'}
                </button>
              </div>
            </label>
          )}
          <button className="btn primary" disabled={busy}>
            {busy ? 'Even geduld…' : mode === 'login' ? 'Inloggen' : mode === 'signup' ? 'Account maken' : 'Stuur herstelmail'}
          </button>
        </form>
        {mode === 'login' && (
          <button className="link muted" onClick={() => go('forgot')}>
            Wachtwoord vergeten?
          </button>
        )}
        {mode === 'forgot' && (
          <button className="link muted" onClick={() => go('login')}>
            ← Terug naar inloggen
          </button>
        )}
        {msg && <p className={msg.ok ? 'ok' : 'warn-text'}>{msg.text}</p>}
      </div>
    </div>
  )
}

/** Na 'wachtwoord vergeten': kies een nieuw wachtwoord. */
export function NewPassword({ themeButton }: { themeButton: ReactNode }) {
  const setRecovering = useStore((s) => s.setRecovering)
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<string>()
  const [busy, setBusy] = useState(false)
  return (
    <div className="login">
      <div className="login-corner">{themeButton}</div>
      <div className="login-card">
        <div className="brand big">
          <img className="logo" src="/favicon.svg" alt="" />
          <Wordmark />
        </div>
        <h2 className="login-title">Kies een nieuw wachtwoord</h2>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!supabase) return
            setBusy(true)
            const { error } = await supabase.auth.updateUser({ password })
            setBusy(false)
            if (error) setMsg(nl(error.message))
            else setRecovering(false)
          }}
        >
          <input type="password" required minLength={8} autoComplete="new-password" placeholder="Nieuw wachtwoord (minstens 8 tekens)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn primary" disabled={busy}>
            {busy ? 'Opslaan…' : 'Wachtwoord opslaan'}
          </button>
        </form>
        {msg && <p className="warn-text">{msg}</p>}
      </div>
    </div>
  )
}
