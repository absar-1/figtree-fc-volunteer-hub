import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { skillsTable, type SkillBadge } from './skillRequests'

export interface VerifiedSkill {
  badge: string
  badge_key: string
  verified_at: string
}

export function useSkillBadges(volunteerId?: string) {
  const [catalogue, setCatalogue] = useState<SkillBadge[]>([])
  const [verified, setVerified] = useState<VerifiedSkill[]>([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState(false)

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) return
    setLoading(true)
    setError(false)
    try {
      const [badges, earned] = await Promise.all([
        skillsTable('skill_badges').select('badge_key,name,description,is_active').order('name'),
        volunteerId
          ? supabase.from('volunteer_training_badges').select('badge,badge_key,verified_at').eq('volunteer_id', volunteerId)
          : Promise.resolve({ data: [], error: null }),
      ])
      if (badges.error || earned.error) throw new Error('Skill badges could not be loaded.')
      setCatalogue(badges.data as SkillBadge[])
      setVerified((earned.data ?? []) as VerifiedSkill[])
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [volunteerId])

  useEffect(() => { void refresh() }, [refresh])
  return { catalogue, verified, loading, error, refresh }
}
