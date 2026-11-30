import { supabase } from './supabase'

const need = () => {
  if (!supabase) throw new Error('Delen kan alleen met een account')
  return supabase
}

/** Vertaalt databasefouten naar iets wat je kunt begrijpen. */
function explain(e: { message: string; code?: string }) {
  if (e.code === '23505') return new Error('Deze persoon doet al mee')
  if (e.code === '42P01' || e.code === '42703')
    return new Error('Delen is nog niet ingesteld: draai supabase/schema.sql opnieuw in Supabase')
  if (e.code === '42501') return new Error('Alleen de eigenaar van de reis kan mensen toevoegen')
  return new Error(e.message)
}

/** Alle leden (account-id's) per reis waar je bij kunt. */
export async function loadMemberships(): Promise<Record<string, string[]>> {
  const { data, error } = await need().from('trip_members').select('trip_id, user_id').order('created_at')
  if (error) throw explain(error)
  const out: Record<string, string[]> = {}
  for (const r of data ?? []) (out[r.trip_id as string] ??= []).push(r.user_id as string)
  return out
}

export async function addMember(tripId: string, userId: string) {
  const { error } = await need().from('trip_members').insert({ trip_id: tripId, user_id: userId })
  if (error) throw explain(error)
}

export async function removeMember(tripId: string, userId: string) {
  const { error } = await need().from('trip_members').delete().eq('trip_id', tripId).eq('user_id', userId)
  if (error) throw explain(error)
}
