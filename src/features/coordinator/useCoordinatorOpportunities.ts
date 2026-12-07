import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/features/auth/useAuth'
import type { Opportunity } from '@/types'
import { sampleOpportunities } from '@/lib/sample-data'

export interface OpportunityInput {
  title: string
  description?: string
  type: 'job' | 'duty'
  category: string
  location_id: string
  season_id?: string
  required_volunteers: number
  maximum_volunteers: number
  due_date?: string | null
  start_time?: string | null
  end_time?: string | null
  estimated_minutes?: number | null
  enable_waitlist: boolean
  requires_approval?: boolean
}

function mapRow(d: any): Opportunity {
  return {
    id: d.id,
    title: d.title,
    description: d.description,
    type: d.type,
    category: d.category,
    location_id: d.location_id,
    location: d.location_id ? { id: d.location_id, name: d.location_name || 'Unknown venue', is_active: true } : undefined,
    season_id: d.season_id,
    required_volunteers: d.required_volunteers,
    maximum_volunteers: d.maximum_volunteers,
    due_date: d.due_date,
    start_time: d.start_time,
    end_time: d.end_time,
    estimated_minutes: d.estimated_minutes,
    status: d.status,
    cancellation_deadline: d.cancellation_deadline,
    enable_waitlist: d.enable_waitlist,
    requires_approval: d.requires_approval,
    template_id: d.template_id,
    template_date: d.template_date,
    created_by: d.created_by,
    created_at: d.created_at,
    updated_at: d.updated_at,
    filled_count: Number(d.filled_count || 0),
    remaining_places: Number(d.remaining_places || 0),
    is_understaffed: Boolean(d.is_understaffed),
    is_full: Boolean(d.is_full),
  }
}

export function useCoordinatorOpportunities() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { profile } = useAuth()

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (!isSupabaseConfigured) {
      setOpportunities(sampleOpportunities)
      setLoading(false)
      return
    }

    const { data, error: err } = await supabase
      .from('opportunity_with_counts')
      .select('*')
      .order('start_time', { ascending: true, nullsFirst: false })
      .order('due_date', { ascending: true, nullsFirst: false })

    if (err) {
      setError(err.message)
      setOpportunities([])
    } else if (data) {
      setOpportunities((data as any[]).map(mapRow))
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch])

  const create = async (input: OpportunityInput): Promise<{ success: boolean; id?: string; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    const { data, error: err } = await (supabase.from('opportunities') as any)
      .insert({ ...input, created_by: profile?.id ?? null })
      .select('id')
      .single()
    if (err) return { success: false, error: err.message }
    await fetch()
    return { success: true, id: data.id }
  }

  const update = async (id: string, input: Partial<OpportunityInput>): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    const { error: err } = await (supabase.from('opportunities') as any)
      .update({ ...input, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (err) return { success: false, error: err.message }
    await fetch()
    return { success: true }
  }

  const setStatus = async (id: string, status: Opportunity['status']): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    // Completion must bulk-complete active claims atomically via RPC.
    if (status === 'completed') {
      const { data, error: err } = await (supabase.rpc as any)('complete_opportunity', { p_opportunity_id: id })
      if (err) return { success: false, error: err.message }
      if (!data?.success) return { success: false, error: data?.error || 'Unable to complete opportunity.' }
      await fetch()
      return { success: true }
    }
    const { error: err } = await (supabase.from('opportunities') as any)
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (err) return { success: false, error: err.message }
    await fetch()
    return { success: true }
  }

  return { opportunities, loading, error, refresh: fetch, create, update, setStatus }
}
