import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { RealtimeChannel } from '@supabase/supabase-js'

export type CloudAuction = {
  id: string
  state: Record<string, unknown>
  owner_id: string
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const cloudConfigured = Boolean(supabaseUrl && supabaseKey)

let client: SupabaseClient | null = null
let channel: RealtimeChannel | null = null

function getClient() {
  if (!supabaseUrl || !supabaseKey) throw new Error('Supabase is not configured. Add the project URL and anon key to .env.local.')
  if (!client) client = createClient(supabaseUrl, supabaseKey)
  return client
}

export async function getCloudSession(): Promise<Session | null> {
  if (!cloudConfigured) return null
  const { data, error } = await getClient().auth.getSession()
  if (error) throw error
  return data.session
}

export async function signIn(email: string, password: string): Promise<Session> {
  const { data, error } = await getClient().auth.signInWithPassword({ email, password })
  if (error) throw error
  if (!data.session) throw new Error('The sign-in did not create an active session.')
  return data.session
}

export async function signUp(email: string, password: string): Promise<{ session: Session | null; email: string | null }> {
  const { data, error } = await getClient().auth.signUp({ email, password })
  if (error) throw error
  return { session: data.session, email: data.user?.email ?? null }
}

export async function signOut() {
  if (!cloudConfigured) return
  const { error } = await getClient().auth.signOut()
  if (error) throw error
}

export async function createCloudAuction(state: Record<string, unknown>): Promise<CloudAuction> {
  const session = await getCloudSession()
  if (!session) throw new Error('Sign in before publishing an auction.')
  const { data, error } = await getClient()
    .from('auctions')
    .insert({ owner_id: session.user.id, state, is_public: true })
    .select('id,state,owner_id')
    .single()
  if (error) throw error
  return { id: data.id as string, state: data.state as Record<string, unknown>, owner_id: data.owner_id as string }
}

export async function getCloudAuction(id: string): Promise<CloudAuction | null> {
  const { data, error } = await getClient().from('auctions').select('id,state,owner_id').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) return null
  return { id: data.id as string, state: data.state as Record<string, unknown>, owner_id: data.owner_id as string }
}

export async function updateCloudAuction(id: string, state: Record<string, unknown>) {
  const session = await getCloudSession()
  if (!session) throw new Error('Your owner session has expired. Sign in again to sync changes.')
  const { error } = await getClient().from('auctions').update({ state }).eq('id', id)
  if (error) throw error
}

export function listenToAuction(id: string, onUpdate: (state: Record<string, unknown>) => void) {
  if (!cloudConfigured) return () => undefined
  channel = getClient().channel(`auction-${id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'auctions', filter: `id=eq.${id}` }, (payload) => {
      const state = (payload.new as CloudAuction).state
      if (state) onUpdate(state)
    })
    .subscribe()
  return () => {
    if (channel) void getClient().removeChannel(channel)
    channel = null
  }
}
