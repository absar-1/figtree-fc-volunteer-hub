import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/features/auth/useAuth'
import type { Opportunity } from '@/types'
import { sampleOpportunities } from '@/lib/sample-data'
import type { Database } from '@/types/database'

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
  required_badge?: string | null
}

function opportunitySaveError(error: { code: string; message: string }, fallback: string) {
  if (error.code === '23514' && error.message.includes('opportunity_duty_times')) {
    return 'Choose a duty end time after the start time.'
  }
  if (error.code === '42501') return 'You need coordinator or administrator access to save opportunities.'
  return fallback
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
    required_badge: d.required_badge,
    required_badge_name: d.required_badge_name,
    coverage_group_id: d.coverage_group_id,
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

type AttendanceSummary = Database['public']['Views']['coordinator_opportunity_attendance']['Row']

export function useCoordinatorOpportunities(includeAttendance = false) {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attendance, setAttendance] = useState<Record<string, AttendanceSummary>>({})
  const [attendanceUnavailable, setAttendanceUnavailable] = useState(false)
  const { profile } = useAuth()

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    setAttendanceUnavailable(false)

    if (!isSupabaseConfigured) {
      setOpportunities(sampleOpportunities)
      setLoading(false)
      return
    }

    const query = supabase
      .from('opportunity_with_counts')
      .select('*')
      .order('start_time', { ascending: true, nullsFirst: false })
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('id')

    const pageSize = 500
    const rows: Opportunity[] = []
    for (let offset = 0; ; offset += pageSize) {
      const { data, error: err } = await query.range(offset, offset + pageSize - 1)
      if (err) {
        setError(err.message)
        setOpportunities([])
        setLoading(false)
        return
      }
      rows.push(...data.map(mapRow))
      if (data.length < pageSize) break
    }
    if (includeAttendance) {
      const completedIds = rows.filter((opportunity) => opportunity.status === 'completed').map(({ id }) => id)
      const summaries: Record<string, AttendanceSummary> = {}
      for (let start = 0; start < completedIds.length; start += 100) {
        const { data, error } = await supabase.from('coordinator_opportunity_attendance')
          .select('*').in('opportunity_id', completedIds.slice(start, start + 100))
        if (error) {
          setAttendanceUnavailable(true)
          break
        }
        for (const row of data as AttendanceSummary[]) summaries[row.opportunity_id] = row
      }
      setAttendance(summaries)
    }
    setOpportunities(rows)
    setLoading(false)
  }, [includeAttendance])

  useEffect(() => {
    fetch()
  }, [fetch])

  const create = async (input: OpportunityInput, attemptId: string, flexible = false): Promise<{ success: boolean; id?: string; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    const payload = { ...input, created_by: profile?.id ?? null }
    let rows: (typeof payload & { id?: string; coverage_group_id?: string })[] = [{ ...payload, id: attemptId }]
    if (flexible) {
      const start = Date.parse(input.start_time ?? '')
      const end = Date.parse(input.end_time ?? '')
      const hour = 60 * 60 * 1000
      const slotCount = (end - start) / hour
      if (input.type !== 'duty' || start <= Date.now() || start % hour !== 0 ||
          !Number.isInteger(slotCount) || slotCount < 1 || slotCount > 24) {
        return { success: false, error: 'Choose a future start and end time on the hour, up to 24 hours apart.' }
      }
      rows = Array.from({ length: slotCount }, (_, index) => ({
        ...payload,
        coverage_group_id: attemptId,
        enable_waitlist: false,
        start_time: new Date(start + index * hour).toISOString(),
        end_time: new Date(start + (index + 1) * hour).toISOString(),
      }))
    }
    const { data, error: err } = await (supabase.from('opportunities') as any)
      .insert(rows)
      .select('id,start_time')
    if (err && (!err.code || err.code === '23505')) {
      // A dropped response can hide a successful insert. The same form retry
      // uses the same ID, so it cannot publish a second opportunity or window.
      const lookup = supabase.from('opportunity_with_counts').select('id')
        .eq(flexible ? 'coverage_group_id' : 'id', attemptId).order('start_time')
      const { data: existing } = await lookup
      const saved = existing as { id: string }[] | null
      if (saved?.length === rows.length && saved[0]) return { success: true, id: saved[0].id }
      if (!err.code) {
        return { success: false, error: 'Could not confirm publishing. Check your connection and try again. Retrying this form won’t create a duplicate.' }
      }
    }
    if (err) return { success: false, error: opportunitySaveError(err, 'Could not publish this opportunity. Please try again.') }
    const first = (data as { id: string; start_time: string }[]).sort((a, b) =>
      (a.start_time ?? '').localeCompare(b.start_time ?? '')
    )[0]
    return { success: true, id: first.id }
  }

  const update = async (id: string, input: Partial<OpportunityInput>): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    const { error: err } = await (supabase.from('opportunities') as any)
      .update({ ...input, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (err) return { success: false, error: opportunitySaveError(err, 'Could not save this opportunity. Please try again.') }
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

  return { opportunities, loading, error, attendance, attendanceUnavailable, refresh: fetch, create, update, setStatus }
}
