import type { Trip } from '../types'
import { normalizeTrip } from './migrate'
import { supabase } from './supabase'
import { loadMemberships } from './sharing'

const LOCAL_KEY = 'reisplanner.trips.v1'

export function loadLocal(): Trip[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    return raw ? (JSON.parse(raw) as Trip[]).map(normalizeTrip) : []
  } catch {
    return []
  }
}

export function saveLocal(trips: Trip[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(trips))
  } catch {
    /* opslag vol of geblokkeerd */
  }
}

export function clearLocal() {
  try {
    localStorage.removeItem(LOCAL_KEY)
  } catch {
    /* ignore */
  }
}

/** Wie een reis bezit en wie er meedoen (alleen met account). */
export interface Access {
  owner: boolean
  ownerId?: string
  /** Account-id's van de medereizigers. */
  members?: string[]
}

export async function loadRemote(userId: string): Promise<{ trips: Trip[]; access: Record<string, Access> }> {
  if (!supabase) return { trips: [], access: {} }
  const { data, error } = await supabase.from('trips').select('id, data, owner').order('updated_at', { ascending: false })
  if (error) throw error
  const members = await loadMemberships().catch(() => ({}) as Record<string, string[]>)
  const rows = (data ?? []) as unknown as { id: string; data: Trip; owner: string }[]
  const access: Record<string, Access> = {}
  const trips = rows.map((r) => {
    access[r.id] = { owner: r.owner === userId, ownerId: r.owner, members: members[r.id] ?? [] }
    return normalizeTrip({ ...r.data, id: r.id })
  })
  return { trips, access }
}

export async function saveRemote(trip: Trip, isOwner = true) {
  if (!supabase) return
  const row = { name: trip.name, data: trip, updated_at: trip.updatedAt }
  // Medereizigers mogen alleen bijwerken, niet aanmaken.
  const { error } = isOwner
    ? await supabase.from('trips').upsert({ id: trip.id, ...row })
    : await supabase.from('trips').update(row).eq('id', trip.id)
  if (error) throw error
}

export async function deleteRemote(id: string) {
  if (!supabase) return
  const { error } = await supabase.from('trips').delete().eq('id', id)
  if (error) throw error
}

// ---- Offline kopie van je account-reizen ----

interface Cache {
  trips: Trip[]
  access: Record<string, Access>
  /** Reizen met wijzigingen die nog niet naar Supabase zijn gestuurd. */
  pending: string[]
}

const cacheKey = (userId: string) => `verre.cache.${userId}`

export function loadCache(userId: string): Cache | null {
  try {
    const raw = localStorage.getItem(cacheKey(userId))
    if (!raw) return null
    const c = JSON.parse(raw) as Cache
    return { ...c, trips: c.trips.map(normalizeTrip), pending: c.pending ?? [] }
  } catch {
    return null
  }
}

export function saveCache(userId: string, c: Cache) {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(c))
  } catch {
    /* opslag vol */
  }
}

export function clearCache(userId: string) {
  try {
    localStorage.removeItem(cacheKey(userId))
  } catch {
    /* ignore */
  }
}

/** Lijkt deze fout op 'geen internet' (in plaats van bijv. geen rechten)? */
export const isNetworkError = (e: unknown) =>
  !navigator.onLine || e instanceof TypeError || /fetch|network|Failed to fetch|Load failed/i.test(String((e as Error)?.message ?? e))
