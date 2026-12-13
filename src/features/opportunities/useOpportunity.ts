import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Opportunity, Claim, WaitlistEntry } from '@/types'
import { sampleOpportunities } from '@/lib/sample-data'
import { useAuth } from '@/features/auth/useAuth'
import { skillsTable, type VolunteerRequest } from '@/features/skills/skillRequests'

export function useOpportunity(opportunityId?: string) {
  const [opportunity, setOpportunity] = useState<Opportunity | null>(null)
  const [userClaim, setUserClaim] = useState<Claim | null>(null)
  const [userWaitlist, setUserWaitlist] = useState<WaitlistEntry | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [application, setApplication] = useState<VolunteerRequest | null>(null)
  const [approved, setApproved] = useState(false)
  const { user } = useAuth()

  const fetchOpportunity = useCallback(async () => {
    if (!opportunityId) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    setApplication(null)
    setApproved(false)

    if (!isSupabaseConfigured) {
      const match = sampleOpportunities.find((o) => o.id === opportunityId)
      setOpportunity(match ?? null)
      if (match?.id === 'opp-1') {
        setUserClaim({
          id: 'claim-1',
          opportunity_id: match.id,
          volunteer_id: user?.id || 'v-1',
          status: 'active',
          claimed_at: new Date().toISOString(),
        })
      } else {
        setUserClaim(null)
      }
      setLoading(false)
      return
    }

    try {
      // 1. Fetch opportunity from view
      const { data, error: err } = await supabase
        .from('opportunity_with_counts')
        .select('*')
        .eq('id', opportunityId)
        .single()

      if (err) {
        console.error('Error fetching opportunity detail:', err)
        setError(err.message)
        setOpportunity(null)
      } else if (data) {
        const d: any = data
        setOpportunity({
          id: d.id,
          title: d.title,
          description: d.description,
          type: d.type,
          category: d.category,
          location_id: d.location_id,
          location: d.location_id ? { id: d.location_id, name: d.location_name || 'Location to be confirmed', is_active: true } : undefined,
          season_id: d.season_id,
          season: d.season_id ? { id: d.season_id, name: d.season_name || 'Winter 2026', start_date: '2026-04-01', end_date: '2026-09-30', status: 'active' } : undefined,
          required_volunteers: d.required_volunteers,
          maximum_volunteers: d.maximum_volunteers,
          due_date: d.due_date,
          start_time: d.start_time,
          end_time: d.end_time,
          estimated_minutes: d.estimated_minutes,
          status: d.status,
          cancellation_deadline: d.cancellation_deadline,
          enable_waitlist: d.enable_waitlist,
          requires_approval: d.requires_approval,
          required_badge: d.required_badge,
          required_badge_name: d.required_badge_name,
          coverage_group_id: d.coverage_group_id,
          template_id: d.template_id,
          template_date: d.template_date,
          created_by: d.created_by,
          created_at: d.created_at,
          updated_at: d.updated_at,
          filled_count: Number(d.filled_count || 0),
          remaining_places: Number(d.remaining_places || 0),
          is_understaffed: Boolean(d.is_understaffed),
          is_full: Boolean(d.is_full),
        })
      }

      // 2. Fetch user's claim if signed in
      if (user?.id) {
        const { data: claimData } = await supabase
          .from('claims')
          .select('*')
          .eq('opportunity_id', opportunityId)
          .eq('volunteer_id', user.id)
          .eq('status', 'active')
          .maybeSingle()

        setUserClaim(claimData as Claim | null)

        // 3. Fetch user's waitlist entry if applicable
        const { data: waitlistData } = await supabase
          .from('waitlist_entries')
          .select('*')
          .eq('opportunity_id', opportunityId)
          .eq('volunteer_id', user.id)
          .maybeSingle()

        setUserWaitlist(waitlistData as WaitlistEntry | null)
        if ((data as { requires_approval?: boolean } | null)?.requires_approval) {
          const [request, eligibility] = await Promise.all([
            skillsTable('volunteer_requests').select('*').eq('opportunity_id', opportunityId).eq('volunteer_id', user.id).maybeSingle(),
            supabase.from('duty_eligibility').select('opportunity_id').eq('opportunity_id', opportunityId).eq('volunteer_id', user.id).maybeSingle(),
          ])
          if (request.error || eligibility.error) throw new Error('Could not load your approval status.')
          setApplication(request.data as VolunteerRequest | null)
          setApproved(Boolean(eligibility.data))
        }
      }
    } catch (exc: any) {
      console.error('Exception loading opportunity detail:', exc)
      setError(exc.message)
    } finally {
      setLoading(false)
    }
  }, [opportunityId, user?.id])

  useEffect(() => {
    fetchOpportunity()
  }, [fetchOpportunity])

  return {
    opportunity,
    userClaim,
    userWaitlist,
    application,
    approved,
    isClaimed: Boolean(userClaim && userClaim.status === 'active'),
    isOnWaitlist: Boolean(userWaitlist && (userWaitlist.status === 'waiting' || userWaitlist.status === 'offered')),
    loading,
    error,
    refresh: fetchOpportunity,
  }
}
