import { useState } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'

export function useClaims() {
  const [loading, setLoading] = useState(false)

  // Transactional Claim via atomic database function public.claim_opportunity(uuid)
  const claim = async (opportunityId: string): Promise<{ success: boolean; claimId?: string; error?: string }> => {
    setLoading(true)

    if (!isSupabaseConfigured) {
      setLoading(false)
      return { success: true, claimId: `mock-${Date.now()}` }
    }

    try {
      const { data, error } = await (supabase.rpc as any)('claim_opportunity', {
        p_opportunity_id: opportunityId,
      })

      setLoading(false)

      if (error) {
        return { success: false, error: error.message }
      }

      const res = data as any
      if (!res.success) {
        return { success: false, error: res.error || 'Unable to claim this opportunity.' }
      }

      return { success: true, claimId: res.claim_id }
    } catch (err: any) {
      setLoading(false)
      return { success: false, error: err.message || 'An unexpected error occurred.' }
    }
  }

  // Transactional Unclaim via database function public.unclaim_opportunity(uuid)
  const unclaim = async (claimId: string): Promise<{ success: boolean; error?: string }> => {
    setLoading(true)

    if (!isSupabaseConfigured) {
      setLoading(false)
      return { success: true }
    }

    try {
      const { data, error } = await (supabase.rpc as any)('unclaim_opportunity', {
        p_claim_id: claimId,
      })

      setLoading(false)

      if (error) {
        return { success: false, error: error.message }
      }

      const res = data as any
      if (!res.success) {
        return { success: false, error: res.error || 'Unable to withdraw this claim.' }
      }

      return { success: true }
    } catch (err: any) {
      setLoading(false)
      return { success: false, error: err.message || 'An unexpected error occurred.' }
    }
  }

  // Join FIFO waitlist via database function public.join_waitlist(uuid)
  const joinWaitlist = async (opportunityId: string): Promise<{ success: boolean; position?: number; error?: string }> => {
    setLoading(true)

    if (!isSupabaseConfigured) {
      setLoading(false)
      return { success: true, position: 1 }
    }

    try {
      const { data, error } = await (supabase.rpc as any)('join_waitlist', {
        p_opportunity_id: opportunityId,
      })

      setLoading(false)

      if (error) {
        return { success: false, error: error.message }
      }

      const res = data as any
      if (!res.success) {
        return { success: false, error: res.error || 'Unable to join waitlist.' }
      }

      return { success: true, position: res.position }
    } catch (err: any) {
      setLoading(false)
      return { success: false, error: err.message || 'An unexpected error occurred.' }
    }
  }

  const callWaitlistRpc = async (
    fn: 'accept_waitlist_offer' | 'decline_waitlist_offer' | 'leave_waitlist',
    entryId: string
  ): Promise<{ success: boolean; message?: string; error?: string }> => {
    setLoading(true)

    if (!isSupabaseConfigured) {
      setLoading(false)
      return { success: true }
    }

    try {
      const { data, error } = await (supabase.rpc as any)(fn, { p_entry_id: entryId })

      setLoading(false)

      if (error) {
        return { success: false, error: error.message }
      }

      const res = data as any
      if (!res.success) {
        return { success: false, error: res.error || 'Unable to update waitlist.' }
      }

      return { success: true, message: res.message }
    } catch (err: any) {
      setLoading(false)
      return { success: false, error: err.message || 'An unexpected error occurred.' }
    }
  }

  const acceptOffer = (entryId: string) => callWaitlistRpc('accept_waitlist_offer', entryId)
  const declineOffer = (entryId: string) => callWaitlistRpc('decline_waitlist_offer', entryId)
  const leaveWaitlist = (entryId: string) => callWaitlistRpc('leave_waitlist', entryId)

  return {
    claim,
    unclaim,
    joinWaitlist,
    acceptOffer,
    declineOffer,
    leaveWaitlist,
    loading,
  }
}
