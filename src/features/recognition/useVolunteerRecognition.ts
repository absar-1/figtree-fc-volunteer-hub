import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'
import { supabase } from '@/lib/supabase'
import { myClaimsCompleted } from '@/lib/sample-data'

export interface VolunteerRecognition {
  completed_sessions: number
  latest_award_month: string | null
}

export type RecognitionState = {
  data: VolunteerRecognition | null
  error: boolean
}

export function useVolunteerRecognition(): RecognitionState {
  const { user, isConfigured } = useAuth()
  const { pathname } = useLocation()
  const [result, setResult] = useState<(RecognitionState & { userId: string }) | null>(null)
  const userId = user?.id

  useEffect(() => {
    if (!isConfigured || !userId) return
    let active = true
    void (supabase.rpc as any)('my_volunteer_recognition').then(({ data, error }: {
      data: VolunteerRecognition | null
      error: unknown
    }) => {
      if (active) setResult({ userId, data, error: Boolean(error) })
    })
    return () => { active = false }
  }, [userId, isConfigured, pathname])

  if (!isConfigured) {
    return { data: { completed_sessions: myClaimsCompleted.length, latest_award_month: null }, error: false }
  }
  return result?.userId === userId && result ? result : { data: null, error: false }
}
