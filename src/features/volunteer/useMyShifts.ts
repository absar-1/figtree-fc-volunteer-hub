import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/features/auth/useAuth'
import { myClaimsActive, myClaimsCompleted } from '@/lib/sample-data'
import type { Claim } from '@/types'

export function useMyShifts() {
  const [activeClaims, setActiveClaims] = useState<Claim[]>([])
  const [completedClaims, setCompletedClaims] = useState<Claim[]>([])
  const [cancelledClaims, setCancelledClaims] = useState<Claim[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { user } = useAuth()

  const fetchShifts = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (!isSupabaseConfigured) {
      setActiveClaims(myClaimsActive)
      setCompletedClaims(myClaimsCompleted)
      setLoading(false)
      return
    }

    if (!user?.id) {
      setLoading(false)
      return
    }

    try {
      const { data, error: err } = await supabase
        .from('my_shifts_view')
        .select('*')
        .eq('volunteer_id', user.id)
        .order('claimed_at', { ascending: false })

      if (err) {
        console.error('Error loading shifts from my_shifts_view:', err)
        setError(err.message)
        setActiveClaims([])
        setCompletedClaims([])
        setCancelledClaims([])
      } else if (data) {
        const active: Claim[] = []
        const completed: Claim[] = []
        const cancelled: Claim[] = []

        data.forEach((row: any) => {
          const claim: Claim = {
            id: row.claim_id,
            opportunity_id: row.opportunity_id,
            volunteer_id: row.volunteer_id,
            status: row.claim_status,
            claimed_at: row.claimed_at,
            cancelled_at: row.cancelled_at,
            opportunity: {
              id: row.opportunity_id,
              title: row.title,
              description: row.description,
              type: row.type,
              category: row.category,
              location_id: row.location_id,
              location: {
                id: row.location_id || 'loc-1',
                name: row.location_name || 'Location to be confirmed',
                is_active: true,
              },
              required_volunteers: row.required_volunteers ?? 1,
              maximum_volunteers: row.maximum_volunteers ?? 1,
              start_time: row.start_time,
              end_time: row.end_time,
              due_date: row.due_date,
              estimated_minutes: row.estimated_minutes,
              status: row.opportunity_status,
              enable_waitlist: false,
              created_by: '',
              created_at: '',
              updated_at: '',
              filled_count: 1,
              remaining_places: 0,
              is_understaffed: false,
              is_full: false,
            },
          }

          if (row.claim_status === 'active') active.push(claim)
          else if (row.claim_status === 'completed') completed.push(claim)
          else if (row.claim_status === 'cancelled') cancelled.push(claim)
        })

        setActiveClaims(active)
        setCompletedClaims(completed)
        setCancelledClaims(cancelled)
      }
    } catch (exc: any) {
      console.error('Exception loading shifts:', exc)
      setError(exc.message)
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    fetchShifts()
  }, [fetchShifts])

  return {
    activeClaims,
    completedClaims,
    cancelledClaims,
    loading,
    error,
    refresh: fetchShifts,
  }
}
