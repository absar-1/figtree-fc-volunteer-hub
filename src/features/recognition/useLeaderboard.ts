import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'

export interface LeaderboardEntry {
  volunteer_id: string
  full_name: string
  completed_shifts_count: number
  last_active_at: string | null
}

export function useLeaderboard() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (!isSupabaseConfigured) {
      setEntries([])
      setLoading(false)
      return
    }

    try {
      const { data, error: err } = await supabase
        .from('leaderboard_view')
        .select('*')
        .order('completed_shifts_count', { ascending: false })
        .order('full_name', { ascending: true })

      if (err) {
        setError(err.message)
        setEntries([])
      } else if (data) {
        setEntries(
          (data as any[]).map((d) => ({
            volunteer_id: d.volunteer_id,
            full_name: d.full_name,
            completed_shifts_count: Number(d.completed_shifts_count || 0),
            last_active_at: d.last_active_at ?? null,
          }))
        )
      }
    } catch (exc: any) {
      setError(exc.message)
      setEntries([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch])

  return { entries, loading, error, refresh: fetch }
}