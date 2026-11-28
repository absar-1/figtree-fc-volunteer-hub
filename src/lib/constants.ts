// ── Opportunity categories (will come from DB in Phase 2+) ──
export const CATEGORIES = [
  'Marshalling',
  'Canteen Assistance',
  'Ground Preparation',
  'Equipment Setup',
  'Event Support',
  'General Volunteering',
] as const

export type Category = (typeof CATEGORIES)[number]

// ── Opportunity statuses ──
export const OPPORTUNITY_STATUSES = ['open', 'full', 'cancelled', 'completed'] as const
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number]

// ── Opportunity types ──
export const OPPORTUNITY_TYPES = ['job', 'duty'] as const
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number]

// ── Claim statuses ──
export const CLAIM_STATUSES = ['active', 'cancelled', 'completed'] as const
export type ClaimStatus = (typeof CLAIM_STATUSES)[number]

// ── User roles ──
export const USER_ROLES = ['volunteer', 'coordinator', 'admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

// ── Status display config ──
export const STATUS_CONFIG: Record<
  OpportunityStatus | 'understaffed',
  { label: string; className: string }
> = {
  open: {
    label: 'Open',
    className: 'bg-success-bg text-success border-success-border',
  },
  understaffed: {
    label: 'Understaffed',
    className: 'bg-warning-bg text-warning border-warning-border',
  },
  full: {
    label: 'Full',
    className: 'bg-info-bg text-info border-info-border',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-error-bg text-error border-error-border',
  },
  completed: {
    label: 'Completed',
    className: 'bg-surface-muted text-foreground-muted border-border-muted',
  },
}

// ── Club timezone ──
export const CLUB_TIMEZONE = 'Australia/Sydney'
