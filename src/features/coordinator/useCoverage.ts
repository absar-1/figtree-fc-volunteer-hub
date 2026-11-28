import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'

export interface CoverageCell {
  duty_date: string
  hour_slot: number
  category: string
  location_id: string | null
  location_name: string | null
  season_id: string | null
  total_duties: number
  required_count: number
  staffing_count: number
  remaining_gap: number
  is_upcoming: boolean
}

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
      let query = supabase.from('coverage_heatmap').select('*')
      if (filters?.seasonId) query = query.eq('season_id', filters.seasonId)
      if (filters?.locationId && filters.locationId !== 'all') query = query.eq('location_id', filters.locationId)
      if (filters?.category) query = query.eq('category', filters.category)
      if (filters?.dateFrom) query = query.gte('duty_date', filters.dateFrom)
      if (filters?.dateTo) query = query.lte('duty_date', filters.dateTo)

      const { data, error: err } = await query.order('duty_date', { ascending: true }).order('hour_slot', { ascending: true })

      if (err) {
        setError(err.message)
        setCells([])
      } else if (data) {
        setCells(
          (data as any[]).map((d) => ({
            duty_date: d.duty_date,
            hour_slot: Number(d.hour_slot),
            category: d.category,
            location_id: d.location_id,
            location_name: d.location_name,
            season_id: d.season_id,
            total_duties: Number(d.total_duties || 0),
            required_count: Number(d.required_count || 0),
            staffing_count: Number(d.staffing_count || 0),
            remaining_gap: Number(d.remaining_gap || 0),
            is_upcoming: Boolean(d.is_upcoming),
          }))
        )
      }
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