import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'

import type { Database } from '@/types/database'

export type CoverageCell = Database['public']['Views']['coverage_hour_slots']['Row']

export interface CoverageFilters {
  seasonId?: string
  locationId?: string
  category?: string
  dateFrom?: string
  dateTo?: string
}

export function useCoverage(filters?: CoverageFilters) {
  const [cells, setCells] = useState<CoverageCell[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (!isSupabaseConfigured) {
      setCells([])
      setLoading(false)
      return
    }

    try {
      let query = supabase.from('coverage_hour_slots').select('*')
      if (filters?.seasonId) query = query.eq('season_id', filters.seasonId)
      if (filters?.locationId && filters.locationId !== 'all') query = query.eq('location_id', filters.locationId)
      if (filters?.category) query = query.eq('category', filters.category)
      if (filters?.dateFrom) query = query.gte('duty_date', filters.dateFrom)
      if (filters?.dateTo) query = query.lte('duty_date', filters.dateTo)

      const rows: CoverageCell[] = []
      const pageSize = 500
      query = query.order('slot_at').order('category').order('location_id').order('season_id')
      for (let offset = 0; ; offset += pageSize) {
        const { data, error: err } = await query.range(offset, offset + pageSize - 1)
        if (err) throw err
        rows.push(...data)
        if (data.length < pageSize) break
      }
      setCells(rows)
    } catch (exc: any) {
      setError(exc.message)
      setCells([])
    } finally {
      setLoading(false)
    }
  }, [filters?.seasonId, filters?.locationId, filters?.category, filters?.dateFrom, filters?.dateTo])

  useEffect(() => {
    fetch()
  }, [fetch])

  return { cells, loading, error, refresh: fetch }
}
