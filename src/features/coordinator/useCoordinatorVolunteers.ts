import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Profile } from '@/types'

export interface VolunteerWithMeta extends Profile {
  interests: string[]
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

    const [{ data: profiles, error: pErr }, { data: interests, error: iErr }] =
      await Promise.all([
        supabase.from('profiles').select('*').order('full_name'),
        supabase.from('volunteer_interests').select('volunteer_id, interest'),
      ])

    if (pErr) {
      setError(pErr.message)
      setVolunteers([])
      setLoading(false)
      return
    }
    if (iErr) {
      setError(iErr.message)
    }

    const interestsByVol = new Map<string, string[]>()
    ;((interests as any[]) || []).forEach((i) => {
      const arr = interestsByVol.get(i.volunteer_id) || []
      arr.push(i.interest)
      interestsByVol.set(i.volunteer_id, arr)
    })

    setVolunteers(
      ((profiles as any[]) || []).map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        role: p.role,
        email_notifications_enabled: p.email_notifications_enabled,
        phone: p.phone ?? undefined,
        created_at: p.created_at,
        updated_at: p.updated_at,
        interests: interestsByVol.get(p.id) || [],
      })),
    )
    setLoading(false)
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch])

  return { volunteers, loading, error, refresh: fetch }
}