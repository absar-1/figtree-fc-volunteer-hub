import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Claim } from '@/types'
import type { Database } from '@/types/database'

type AttendanceHistory = Database['public']['Views']['coordinator_volunteer_attendance']['Row']
type RosterRecord = Pick<Database['public']['Tables']['claims']['Row'],
  'id' | 'opportunity_id' | 'volunteer_id' | 'status' | 'attendance' | 'claimed_at' | 'cancelled_at'> & {
  volunteer: { full_name: string; email: string | null } | null
}

interface RosterClaim extends Claim {
  attendance: 'attended' | 'no_show' | 'legacy_credit' | null
  volunteer_name: string
  volunteer_email: string
}

export function useRoster(opportunityId?: string) {
  const [claims, setClaims] = useState<RosterClaim[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attendanceHistory, setAttendanceHistory] = useState<Record<string, AttendanceHistory>>({})
  const [historyUnavailable, setHistoryUnavailable] = useState(false)

  const fetch = useCallback(async () => {
    if (!opportunityId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    setHistoryUnavailable(false)

    if (!isSupabaseConfigured) {
      setClaims([])
      setLoading(false)
      return
    }

    const { data, error: err } = await supabase
      .from('claims')
      .select('id, opportunity_id, volunteer_id, status, attendance, claimed_at, cancelled_at, volunteer:profiles(full_name, email)')
      .eq('opportunity_id', opportunityId)
      .order('claimed_at', { ascending: true })

    if (err) {
      setError(err.message)
      setClaims([])
    } else if (data) {
      const rows = data as RosterRecord[]
      const ids = [...new Set(rows.filter((row) => row.status !== 'cancelled').map((row) => row.volunteer_id))]
      const history: Record<string, AttendanceHistory> = {}
      for (let start = 0; start < ids.length; start += 100) {
        const result = await supabase.from('coordinator_volunteer_attendance')
          .select('*').in('volunteer_id', ids.slice(start, start + 100))
        if (result.error) {
          setHistoryUnavailable(true)
          break
        }
        for (const row of result.data as AttendanceHistory[]) history[row.volunteer_id] = row
      }
      setAttendanceHistory(history)
      setClaims(
        rows.map((c) => ({
          id: c.id,
          opportunity_id: c.opportunity_id,
          volunteer_id: c.volunteer_id,
          status: c.status,
          attendance: c.attendance,
          claimed_at: c.claimed_at,
          cancelled_at: c.cancelled_at ?? undefined,
          volunteer_name: c.volunteer?.full_name || 'Unknown',
          volunteer_email: c.volunteer?.email || '',
        })),
      )
    }
    setLoading(false)
  }, [opportunityId])

  useEffect(() => {
    fetch()
  }, [fetch])

  const removeClaim = async (claimId: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured) return { success: false, error: 'Database not configured.' }
    const { data, error: err } = await (supabase.rpc as any)('unclaim_opportunity', { p_claim_id: claimId })
    if (err) return { success: false, error: err.message }
    if (!data?.success) return { success: false, error: data?.error || 'Unable to remove claim.' }
    await fetch()
    return { success: true }
  }

  const recordAttendance = async (claimId: string, attendance: 'attended' | 'no_show') => {
    const { data, error } = await (supabase.rpc as any)('record_roster_attendance', {
      p_claim_id: claimId, p_attendance: attendance,
    })
    const result = data as { success: boolean; error?: string } | null
    if (error || !result?.success) return result?.error || 'Could not save attendance. Please try again.'
    await fetch()
    return null
  }

  return { claims, loading, error, attendanceHistory, historyUnavailable, refresh: fetch, removeClaim, recordAttendance }
}
