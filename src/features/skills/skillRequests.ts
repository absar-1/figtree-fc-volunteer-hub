import { supabase } from '@/lib/supabase'

export interface SkillBadge {
  badge_key: string
  name: string
  description: string
  is_active: boolean
}

export interface VolunteerRequest {
  id: string
  volunteer_id: string
  badge_key: string | null
  opportunity_id: string | null
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn'
  note: string
  decision_note: string | null
  submitted_at: string
}

export const requestStatus = {
  pending: 'Awaiting review',
  approved: 'Approved',
  rejected: 'Declined',
  withdrawn: 'Withdrawn',
} as const

export function skillsTable(table: 'skill_badges' | 'volunteer_requests' | 'coordinator_volunteer_requests') {
  return (supabase.from as any)(table)
}

export async function requestAction(
  action: 'submit_volunteer_request' | 'withdraw_volunteer_request' | 'review_volunteer_request',
  input: Record<string, string | boolean | null>,
) {
  const { error } = await (supabase.rpc as any)(action, input)
  if (error) throw new Error(error.message)
}
