import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/features/auth/useAuth'
import type { RecurringTemplate, Location } from '@/types'

export interface TemplateInput {
  title: string
  description?: string
  type: 'job' | 'duty'
  category: string
  location_id: string
  season_id?: string | null
  weekday: number
  flexible_coverage?: boolean
  start_time?: string | null
  end_time?: string | null
  due_time?: string | null
  required_volunteers: number
  maximum_volunteers: number
  valid_from: string
  valid_until: string
  is_active: boolean
}

export interface PreviewInstance {
  date: string
  start_time: string | null
  end_time: string | null
  due_date: string | null
  already_exists: boolean
}

function mapRow(d: any): RecurringTemplate {
  return {
    id: d.id,
    title: d.title,
    description: d.description,
    type: d.type,
    category: d.category,
    location_id: d.location_id,
    location: d.location_id ? { id: d.location_id, name: d.location_name || 'Venue', is_active: true } : undefined,
    season_id: d.season_id,
    weekday: d.weekday,
    flexible_coverage: d.flexible_coverage,
    start_time: d.start_time,
    end_time: d.end_time,
    due_time: d.due_time,
    required_volunteers: d.required_volunteers,
    maximum_volunteers: d.maximum_volunteers,
    valid_from: d.valid_from,
    valid_until: d.valid_until,
    is_active: d.is_active,
    created_by: d.created_by,
  }
}

export function useTemplates() {
  const [templates, setTemplates] = useState<RecurringTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { profile } = useAuth()

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    if (!isSupabaseConfigured) { setTemplates([]); setLoading(false); return }
    const { data, error: err } = await (supabase.from('recurring_templates') as any)
      .select('*')
      .order('created_at', { ascending: false })
    if (err) { setError(err.message); setTemplates([]) }
    else if (data) setTemplates((data as any[]).map(mapRow))
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const save = async (input: TemplateInput, id?: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    // Server-side CHECK constraints enforce capacity + duty time validity.
    if (input.maximum_volunteers < input.required_volunteers) {
      return { success: false, error: 'Maximum volunteers must be ≥ required volunteers.' }
    }
    if (input.type === 'duty' && (!input.start_time || !input.end_time || input.end_time <= input.start_time)) {
      return { success: false, error: 'Duties require a valid start and end time (end after start).' }
    }
    if (input.valid_until < input.valid_from) {
      return { success: false, error: 'Valid-until date must be on or after valid-from date.' }
    }
    const flexibleCoverage = input.type === 'duty' && Boolean(input.flexible_coverage)
    const halfHour = /^(?:[01]\d|2[0-3]):(?:00|30)(?::00)?$/
    if (flexibleCoverage && (!halfHour.test(input.start_time ?? '') || !halfHour.test(input.end_time ?? ''))) {
      return { success: false, error: 'Flexible coverage needs start and end times on half-hour boundaries.' }
    }
    const payload = {
      ...input, flexible_coverage: flexibleCoverage,
      created_by: id ? undefined : profile?.id ?? null, updated_at: new Date().toISOString(),
    }
    if (id) {
      const { error: err } = await (supabase.from('recurring_templates') as any).update(payload).eq('id', id)
      if (err) return { success: false, error: err.message }
    } else {
      const { error: err } = await (supabase.from('recurring_templates') as any).insert(payload)
      if (err) return { success: false, error: err.message }
    }
    await fetch()
    return { success: true }
  }

  const preview = async (id: string, start: string, end: string): Promise<{ success: boolean; instances?: PreviewInstance[]; to_generate?: number; already_exists?: number; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    const { data, error: err } = await (supabase.rpc as any)('preview_template_generation', {
      p_template_id: id, p_start_date: start, p_end_date: end,
    })
    if (err) return { success: false, error: err.message }
    if (!data?.success) return { success: false, error: data?.error || 'Preview failed.' }
    return { success: true, instances: data.instances, to_generate: data.to_generate, already_exists: data.already_exists }
  }

  const generate = async (id: string, start: string, end: string): Promise<{ success: boolean; generated?: number; skipped?: number; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    const { data, error: err } = await (supabase.rpc as any)('generate_from_template', {
      p_template_id: id, p_start_date: start, p_end_date: end,
    })
    if (err) return { success: false, error: err.message }
    if (!data?.success) return { success: false, error: data?.error || 'Generation failed.' }
    return { success: true, generated: data.generated_count, skipped: data.skipped_count }
  }

  return { templates, loading, error, refresh: fetch, save, preview, generate }
}

export type { Location }
