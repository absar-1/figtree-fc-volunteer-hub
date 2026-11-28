import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/features/auth/useAuth'
import type { Location, Season } from '@/types'

export interface CategoryRow {
  id: string
  name: string
  description?: string | null
  is_active: boolean
  sort_order: number
}

// ── Active category names (for forms/filters) ──
export function useCategoryNames() {
  const [names, setNames] = useState<string[]>([])
  useEffect(() => {
    if (!isSupabaseConfigured) return
    supabase
      .from('categories')
      .select('name')
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data }) => {
        if (data) setNames((data as any[]).map((d) => d.name))
      })
  }, [])
  return names
}

// ── Locations ──
export function useAdminLocations() {
  const [locations, setLocations] = useState<Location[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { role } = useAuth()
  const canEdit = role === 'admin'

  const fetch = useCallback(async () => {
    setLoading(true)
    if (!isSupabaseConfigured) { setLoading(false); return }
    const { data, error: err } = await supabase.from('locations').select('*').order('name')
    if (err) setError(err.message)
    else setLocations((data as Location[]) || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const save = async (loc: Partial<Location> & { name: string }): Promise<{ success: boolean; error?: string }> => {
    if (!canEdit) return { success: false, error: 'Only admins can modify locations.' }
    if (loc.id) {
      const { error: err } = await (supabase.from('locations') as any).update(loc).eq('id', loc.id)
      if (err) return { success: false, error: err.message }
    } else {
      const { error: err } = await (supabase.from('locations') as any).insert(loc)
      if (err) return { success: false, error: err.message }
    }
    await fetch()
    return { success: true }
  }

  return { locations, loading, error, canEdit, refresh: fetch, save }
}

// ── Seasons ──
export function useAdminSeasons() {
  const [seasons, setSeasons] = useState<Season[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { role } = useAuth()
  const canEdit = role === 'admin'

  const fetch = useCallback(async () => {
    setLoading(true)
    if (!isSupabaseConfigured) { setLoading(false); return }
    const { data, error: err } = await supabase.from('seasons').select('*').order('start_date')
    if (err) setError(err.message)
    else setSeasons((data as Season[]) || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const save = async (s: Partial<Season> & { name: string; start_date: string; end_date: string }): Promise<{ success: boolean; error?: string }> => {
    if (!canEdit) return { success: false, error: 'Only admins can modify seasons.' }
    if (s.end_date < s.start_date) return { success: false, error: 'End date must be on or after start date.' }
    if (s.id) {
      const { error: err } = await (supabase.from('seasons') as any).update(s).eq('id', s.id)
      if (err) return { success: false, error: err.message }
    } else {
      const { error: err } = await (supabase.from('seasons') as any).insert(s)
      if (err) return { success: false, error: err.message }
    }
    await fetch()
    return { success: true }
  }

  return { seasons, loading, error, canEdit, refresh: fetch, save }
}

// ── Categories ──
export function useAdminCategories() {
  const [categories, setCategories] = useState<CategoryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { role } = useAuth()
  const canEdit = role === 'admin'

  const fetch = useCallback(async () => {
    setLoading(true)
    if (!isSupabaseConfigured) { setLoading(false); return }
    const { data, error: err } = await supabase.from('categories').select('*').order('sort_order')
    if (err) setError(err.message)
    else setCategories((data as CategoryRow[]) || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const save = async (c: Partial<CategoryRow> & { name: string }): Promise<{ success: boolean; error?: string }> => {
    if (!canEdit) return { success: false, error: 'Only admins can modify categories.' }
    if (c.id) {
      const { error: err } = await (supabase.from('categories') as any).update(c).eq('id', c.id)
      if (err) return { success: false, error: err.message }
    } else {
      const { error: err } = await (supabase.from('categories') as any).insert(c)
      if (err) return { success: false, error: err.message }
    }
    await fetch()
    return { success: true }
  }

  return { categories, loading, error, canEdit, refresh: fetch, save }
}