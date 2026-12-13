export type { OpportunityStatus, OpportunityType, Category, ClaimStatus, UserRole } from '@/lib/constants'
import type { OpportunityStatus, OpportunityType, Category, ClaimStatus, UserRole } from '@/lib/constants'

export interface Profile {
  id: string
  full_name: string
  email: string
  role: UserRole
  email_notifications_enabled: boolean
  phone?: string
  created_at: string
  updated_at: string
}

export interface Location {
  id: string
  name: string
  description?: string
  is_active: boolean
}

export interface Season {
  id: string
  name: string
  start_date: string
  end_date: string
  status: 'upcoming' | 'active' | 'archived'
}

export interface Opportunity {
  id: string
  title: string
  description?: string
  type: OpportunityType
  category: Category
  location_id: string
  location?: Location
  season_id?: string
  season?: Season
  required_volunteers: number
  maximum_volunteers: number
  due_date?: string
  start_time?: string
  end_time?: string
  estimated_minutes?: number
  status: OpportunityStatus
  cancellation_deadline?: string
  enable_waitlist: boolean
  requires_approval?: boolean
  required_badge?: string | null
  coverage_group_id?: string | null
  priority_team?: string | null
  team_match_start?: string | null
  team_match_end?: string | null
  template_id?: string
  template_date?: string
  created_by: string
  created_at: string
  updated_at: string
  // Derived
  filled_count: number
  remaining_places: number
  is_understaffed: boolean
  is_full: boolean
}

export interface Claim {
  id: string
  opportunity_id: string
  opportunity?: Opportunity
  volunteer_id: string
  volunteer?: Profile
  status: ClaimStatus
  claimed_at: string
  cancelled_at?: string
}

export interface VolunteerInterest {
  id: string
  volunteer_id: string
  interest: Category
}

export interface RecurringTemplate {
  id: string
  title: string
  description?: string
  type: OpportunityType
  category: Category
  location_id: string
  location?: Location
  season_id?: string
  weekday: number
  flexible_coverage?: boolean
  start_time?: string
  end_time?: string
  due_time?: string
  required_volunteers: number
  maximum_volunteers: number
  valid_from: string
  valid_until: string
  is_active: boolean
  created_by: string
}

export interface WaitlistEntry {
  id: string
  opportunity_id: string
  volunteer_id: string
  position: number
  status: 'waiting' | 'offered' | 'accepted' | 'expired' | 'declined'
  offered_at?: string
  offer_expires_at?: string
  responded_at?: string
  created_at: string
}
