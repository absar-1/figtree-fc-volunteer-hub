import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Profile } from '@/types'

export interface VolunteerWithMeta extends Profile {
  interests: string[]
  completed_shifts: number
}

export function useCoordinatorVolunteers() {
  const [volunteers, setVolunteers] = useState<VolunteerWithMeta[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (!isSupabaseConfigured) {
      setVolunteers([])
      setLoading(false)
      return
    }

    const [{ data: profiles, error: pErr }, { data: interests, error: iErr }, { data: counts, error: cErr }] =
      await Promise.all([
        supabase.from('profiles').select('*').order('full_name'),
        supabase.from('volunteer_interests').select('volunteer_id, interest'),
        supabase.from('claims').select('volunteer_id, status'),
      ])

    if (pErr) {
      setError(pErr.message)
      setVolunteers([])
      setLoading(false)
      return
    }
    if (iErr || cErr) {
      setError((iErr || cErr)!.message)
    }

    const interestsByVol = new Map<string, string[]>()
    ;((interests as any[]) || []).forEach((i) => {
      const arr = interestsByVol.get(i.volunteer_id) || []
      arr.push(i.interest)
      interestsByVol.set(i.volunteer_id, arr)
    })

    const completedByVol = new Map<string, number>()
    ;((counts as any[]) || []).forEach((c) => {
      if (c.status === 'completed') {
        completedByVol.set(c.volunteer_id, (completedByVol.get(c.volunteer_id) || 0) + 1)
      }
    })

    setVolunteers(
      ((profiles as any[]) || []).map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        role: p.role,
        show_on_leaderboard: p.show_on_leaderboard,
        email_notifications_enabled: p.email_notifications_enabled,
        phone: p.phone ?? undefined,
        created_at: p.created_at,
        updated_at: p.updated_at,
        interests: interestsByVol.get(p.id) || [],
        completed_shifts: completedByVol.get(p.id) || 0,
      })),
    )
    setLoading(false)
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch])

  return { volunteers, loading, error, refresh: fetch }
}