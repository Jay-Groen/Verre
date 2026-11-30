import { create } from 'zustand'
import { supabase } from './supabase'

/** Openbaar profiel van een account. Het e-mailadres staat hier bewust niet in. */
export interface Profile {
  id: string
  name: string
  username: string
  avatar_url?: string | null
  bio?: string | null
  home_city?: string | null
  created_at: string
}

const COLS = 'id, name, username, avatar_url, bio, home_city, created_at'
export const USERNAME_RE = /^[a-z0-9_.]{3,24}$/

const need = () => {
  if (!supabase) throw new Error('Accounts werken alleen met Supabase')
  return supabase
}

/** Vertaalt databasefouten naar begrijpelijke taal. */
function explain(e: { message: string; code?: string }) {
  if (e.code === '23505') return new Error('Deze gebruikersnaam is al bezet')
  if (e.code === '23514') return new Error('Een van de velden voldoet niet (te lang, of ongeldige tekens)')
  if (e.code === '42P01') return new Error('De database is nog niet bijgewerkt: draai supabase/schema.sql in Supabase')
  return new Error(e.message)
}

// ---- Cache van profielen, zodat namen en foto's overal snel beschikbaar zijn ----

interface ProfileState {
  byId: Record<string, Profile>
  put: (ps: Profile[]) => void
}

export const useProfileCache = create<ProfileState>((set, get) => ({
  byId: {},
  put: (ps) => set({ byId: { ...get().byId, ...Object.fromEntries(ps.map((p) => [p.id, p])) } }),
}))

const pending = new Set<string>()

/** Haalt profielen op die nog niet in de cache staan. */
export async function loadProfiles(ids: string[]) {
  const have = useProfileCache.getState().byId
  const missing = [...new Set(ids)].filter((id) => id && !have[id] && !pending.has(id) && /^[0-9a-f-]{36}$/.test(id))
  if (!missing.length || !supabase) return
  missing.forEach((id) => pending.add(id))
  try {
    const { data, error } = await supabase.from('profiles').select(COLS).in('id', missing)
    if (!error && data) useProfileCache.getState().put(data as Profile[])
  } finally {
    missing.forEach((id) => pending.delete(id))
  }
}

export async function getProfile(id: string): Promise<Profile | null> {
  const { data, error } = await need().from('profiles').select(COLS).eq('id', id).maybeSingle()
  if (error) throw explain(error)
  if (data) useProfileCache.getState().put([data as Profile])
  return (data as Profile) ?? null
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const { data, error } = await need().from('profiles').select(COLS).eq('username', username.toLowerCase()).maybeSingle()
  if (error) throw explain(error)
  if (data) useProfileCache.getState().put([data as Profile])
  return (data as Profile) ?? null
}

/** Zoeken op naam of @gebruikersnaam; een volledig e-mailadres zoekt exact. */
export async function searchProfiles(q: string): Promise<Profile[]> {
  const term = q.trim()
  if (term.length < 2) return []
  const sb = need()
  let rows: Profile[]
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(term)) {
    const { data, error } = await sb.rpc('find_profile_by_email', { q: term })
    if (error) throw explain(error)
    rows = (data ?? []) as Profile[]
  } else {
    const safe = term.replace(/^@/, '').replace(/[%_,()]/g, ' ').trim()
    if (safe.length < 2) return []
    const { data, error } = await sb
      .from('profiles')
      .select(COLS)
      .or(`name.ilike.%${safe}%,username.ilike.%${safe.toLowerCase()}%`)
      .order('name')
      .limit(20)
    if (error) throw explain(error)
    rows = (data ?? []) as Profile[]
  }
  useProfileCache.getState().put(rows)
  return rows
}

export async function updateMyProfile(id: string, patch: Partial<Pick<Profile, 'name' | 'username' | 'bio' | 'home_city' | 'avatar_url'>>) {
  const { data, error } = await need()
    .from('profiles')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(COLS)
    .single()
  if (error) throw explain(error)
  useProfileCache.getState().put([data as Profile])
  return data as Profile
}

/** Maakt van een gekozen foto een vierkante JPEG van 320×320 (klein en snel). */
async function squareJpeg(file: File, size = 320): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const side = Math.min(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Foto omzetten mislukt'))), 'image/jpeg', 0.86))
}

export async function uploadAvatar(userId: string, file: File, oldUrl?: string | null): Promise<Profile> {
  if (!file.type.startsWith('image/')) throw new Error('Kies een afbeelding')
  const sb = need()
  const blob = await squareJpeg(file)
  const path = `${userId}/avatar-${Date.now()}.jpg`
  const { error } = await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
  if (error) throw explain(error)
  const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl
  const profile = await updateMyProfile(userId, { avatar_url: url })
  // Oude foto opruimen (best effort).
  const old = oldUrl?.split('/avatars/')[1]
  if (old) sb.storage.from('avatars').remove([decodeURIComponent(old)]).catch(() => undefined)
  return profile
}

export async function removeAvatar(userId: string, oldUrl?: string | null) {
  const profile = await updateMyProfile(userId, { avatar_url: null })
  const old = oldUrl?.split('/avatars/')[1]
  if (old) need().storage.from('avatars').remove([decodeURIComponent(old)]).catch(() => undefined)
  return profile
}

export async function changePassword(password: string) {
  const { error } = await need().auth.updateUser({ password })
  if (error) throw new Error(error.message)
}

export async function deleteMyAccount() {
  const { error } = await need().rpc('delete_my_account')
  if (error) throw explain(error)
}

/** Naam om te tonen voor een stem/lid: profielnaam, anders deel van e-mail, anders de tekst zelf. */
export function displayName(key: string, byId: Record<string, Profile>) {
  return byId[key]?.name ?? (key.includes('@') ? key.split('@')[0] : key)
}
