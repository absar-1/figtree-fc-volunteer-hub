import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/features/auth/useAuth'

export function useVolunteerInterests() {
  const [interests, setInterests] = useState<string[]>(['Marshalling', 'Ground Preparation'])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { user } = useAuth()

  const fetchInterests = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.id) {
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      const { data, error: err } = await (supabase.from('volunteer_interests') as any)
        .select('interest')
        .eq('volunteer_id', user.id)

      if (err) {
        console.error('Error fetching volunteer interests:', err)
        setError(err.message)
      } else if (data) {
        setInterests((data as any[]).map((d) => d.interest))
      }
    } catch (exc: any) {
      console.error('Exception fetching volunteer interests:', exc)
      setError(exc.message)
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    fetchInterests()
  }, [fetchInterests])

  const saveInterests = async (newInterests: string[]): Promise<{ success: boolean; error?: string }> => {
    setSaving(true)
    setInterests(newInterests)

    if (!isSupabaseConfigured || !user?.id) {
      setSaving(false)
      return { success: true }
    }

    try {
      // 1. Delete previous interests for this volunteer
      await (supabase.from('volunteer_interests') as any)
        .delete()
        .eq('volunteer_id', user.id)

      // 2. Insert new interests
      if (newInterests.length > 0) {
        const rows = newInterests.map((interest) => ({
          volunteer_id: user.id,
          interest,
        }))

        const { error: insertErr } = await (supabase.from('volunteer_interests') as any)
          .insert(rows)

        if (insertErr) {
          setSaving(false)
          return { success: false, error: insertErr.message }
        }
      }

      setSaving(false)
      return { success: true }
    } catch (exc: any) {
      setSaving(false)
      return { success: false, error: exc.message }
    }
  }

  return {
    interests,
    loading,
    saving,
    error,
    saveInterests,
    refresh: fetchInterests,
  }
}
