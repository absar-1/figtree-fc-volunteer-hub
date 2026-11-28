import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/features/auth/useAuth'

export interface EmailPreferences {
  open_shift_alerts: boolean
  duty_reminders: boolean
  coordinator_gap_alerts: boolean
}

const DEFAULTS: EmailPreferences = {
  open_shift_alerts: true,
  duty_reminders: true,
  coordinator_gap_alerts: true,
}

export function useEmailPreferences() {
  const { user, profile, updateProfile } = useAuth()
  const [prefs, setPrefs] = useState<EmailPreferences>(DEFAULTS)
  const [masterEnabled, setMasterEnabled] = useState(true)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const fetch = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.id) {
      setLoading(false)
      return
    }
    setLoading(true)
    const { data } = await (supabase.from('email_preferences' as any) as any)
      .select('open_shift_alerts, duty_reminders, coordinator_gap_alerts')
      .eq('volunteer_id', user.id)
      .maybeSingle()
    if (data) {
      const d = data as any
      setPrefs({
        open_shift_alerts: d.open_shift_alerts,
        duty_reminders: d.duty_reminders,
        coordinator_gap_alerts: d.coordinator_gap_alerts,
      })
    }
    setMasterEnabled(profile?.email_notifications_enabled ?? true)
    setLoading(false)
  }, [user?.id, profile?.email_notifications_enabled])

  useEffect(() => {
    fetch()
  }, [fetch])

  const save = async (next: EmailPreferences, master: boolean): Promise<{ success: boolean; error?: string }> => {
    setSaving(true)
    setPrefs(next)
    setMasterEnabled(master)

    if (!isSupabaseConfigured || !user?.id) {
      setSaving(false)
      return { success: true }
    }

    // Master toggle lives on profiles
    const masterRes = await updateProfile({ email_notifications_enabled: master })
    if (masterRes.error) {
      setSaving(false)
      return { success: false, error: masterRes.error.message }
    }

    const { error } = await (supabase.from('email_preferences') as any).upsert(
      { volunteer_id: user.id, ...next, updated_at: new Date().toISOString() },
      { onConflict: 'volunteer_id' },
    )
    setSaving(false)
    if (error) return { success: false, error: error.message }
    return { success: true }
  }

  return { prefs, masterEnabled, loading, saving, save, refresh: fetch }
}