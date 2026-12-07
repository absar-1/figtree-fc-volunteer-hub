import type { Opportunity, Profile, Claim, Location, Season } from '@/types'

// ── Locations ──
export const sampleLocations: Location[] = [
  { id: 'loc-1', name: 'Figtree Oval', description: 'Main ground – Thomas Gibson Park', is_active: true },
  { id: 'loc-2', name: 'Fred Finch Park', description: 'Auxiliary ground', is_active: true },
  { id: 'loc-3', name: 'Figtree Clubhouse', description: 'Club facilities and canteen', is_active: true },
]

// ── Seasons ──
export const sampleSeasons: Season[] = [
  { id: 'season-1', name: 'Winter 2026', start_date: '2026-04-01', end_date: '2026-09-30', status: 'active' },
  { id: 'season-2', name: 'Summer 2026-27', start_date: '2026-10-01', end_date: '2027-03-31', status: 'upcoming' },
]

// ── Volunteers ──
export const sampleVolunteers: Profile[] = [
  { id: 'v-1', full_name: 'Sarah Mitchell', email: 'sarah@example.com', role: 'volunteer', show_on_leaderboard: true, email_notifications_enabled: true, created_at: '2026-03-15T10:00:00Z', updated_at: '2026-03-15T10:00:00Z' },
  { id: 'v-2', full_name: 'James Cooper', email: 'james@example.com', role: 'volunteer', show_on_leaderboard: true, email_notifications_enabled: true, created_at: '2026-03-16T10:00:00Z', updated_at: '2026-03-16T10:00:00Z' },
  { id: 'v-3', full_name: 'Emily Chen', email: 'emily@example.com', role: 'volunteer', show_on_leaderboard: false, email_notifications_enabled: true, created_at: '2026-04-01T10:00:00Z', updated_at: '2026-04-01T10:00:00Z' },
  { id: 'v-4', full_name: 'Michael Torres', email: 'michael@example.com', role: 'volunteer', show_on_leaderboard: true, email_notifications_enabled: false, created_at: '2026-04-05T10:00:00Z', updated_at: '2026-04-05T10:00:00Z' },
  { id: 'v-5', full_name: 'Olivia Patel', email: 'olivia@example.com', role: 'volunteer', show_on_leaderboard: true, email_notifications_enabled: true, created_at: '2026-04-10T10:00:00Z', updated_at: '2026-04-10T10:00:00Z' },
  { id: 'v-6', full_name: 'Daniel Kim', email: 'daniel@example.com', role: 'volunteer', show_on_leaderboard: false, email_notifications_enabled: true, created_at: '2026-04-12T10:00:00Z', updated_at: '2026-04-12T10:00:00Z' },
  { id: 'v-7', full_name: 'Liam O\'Brien', email: 'liam@example.com', role: 'volunteer', show_on_leaderboard: true, email_notifications_enabled: true, created_at: '2026-04-15T10:00:00Z', updated_at: '2026-04-15T10:00:00Z' },
  { id: 'v-8', full_name: 'Ava Johnson', email: 'ava@example.com', role: 'volunteer', show_on_leaderboard: true, email_notifications_enabled: true, created_at: '2026-04-18T10:00:00Z', updated_at: '2026-04-18T10:00:00Z' },
]

// ── Coordinators ──
export const sampleCoordinators: Profile[] = [
  { id: 'c-1', full_name: 'Rachel Ward', email: 'rachel@example.com', role: 'coordinator', show_on_leaderboard: false, email_notifications_enabled: true, created_at: '2026-02-01T10:00:00Z', updated_at: '2026-02-01T10:00:00Z' },
]

// ── Opportunities ──
const opportunities: Opportunity[] = [
  {
    id: 'opp-1',
    title: 'Saturday Morning Marshalling',
    description: 'Help keep things running smoothly on the sideline during U12 and U14 matches. No prior experience needed — a briefing will be provided before the game.',
    type: 'duty',
    category: 'Marshalling',
    location_id: 'loc-1',
    location: sampleLocations[0],
    season_id: 'season-1',
    required_volunteers: 3,
    maximum_volunteers: 4,
    start_time: '2026-11-29T08:00:00+11:00',
    end_time: '2026-11-29T10:00:00+11:00',
    status: 'open',
    enable_waitlist: true,
    created_by: 'c-1',
    created_at: '2026-11-20T10:00:00Z',
    updated_at: '2026-11-20T10:00:00Z',
    filled_count: 1,
    remaining_places: 3,
    is_understaffed: true,
    is_full: false,
  },
  {
    id: 'opp-2',
    title: 'Canteen Duty — Saturday',
    description: 'Serve food and drinks in the clubhouse canteen during Saturday fixtures. Great for a social morning — you will be working with a small team.',
    type: 'duty',
    category: 'Canteen Assistance',
    location_id: 'loc-3',
    location: sampleLocations[2],
    season_id: 'season-1',
    required_volunteers: 2,
    maximum_volunteers: 3,
    start_time: '2026-11-29T09:00:00+11:00',
    end_time: '2026-11-29T12:00:00+11:00',
    status: 'open',
    enable_waitlist: false,
    created_by: 'c-1',
    created_at: '2026-11-20T10:00:00Z',
    updated_at: '2026-11-20T10:00:00Z',
    filled_count: 2,
    remaining_places: 1,
    is_understaffed: false,
    is_full: false,
  },
  {
    id: 'opp-3',
    title: 'Ground Preparation',
    description: 'Help prepare the main oval for Saturday games — line marking, goal nets and corner flags. Usually takes about an hour.',
    type: 'job',
    category: 'Ground Preparation',
    location_id: 'loc-1',
    location: sampleLocations[0],
    season_id: 'season-1',
    required_volunteers: 2,
    maximum_volunteers: 3,
    due_date: '2026-11-28T16:00:00+11:00',
    estimated_minutes: 60,
    status: 'open',
    enable_waitlist: false,
    created_by: 'c-1',
    created_at: '2026-11-18T10:00:00Z',
    updated_at: '2026-11-18T10:00:00Z',
    filled_count: 0,
    remaining_places: 3,
    is_understaffed: true,
    is_full: false,
  },
  {
    id: 'opp-4',
    title: 'Equipment Setup',
    description: 'Set up training equipment at Fred Finch Park for the weeknight sessions. Involves carrying and placing cones, poles and goals.',
    type: 'job',
    category: 'Equipment Setup',
    location_id: 'loc-2',
    location: sampleLocations[1],
    season_id: 'season-1',
    required_volunteers: 1,
    maximum_volunteers: 2,
    due_date: '2026-12-01T17:00:00+11:00',
    estimated_minutes: 45,
    status: 'open',
    enable_waitlist: false,
    created_by: 'c-1',
    created_at: '2026-11-22T10:00:00Z',
    updated_at: '2026-11-22T10:00:00Z',
    filled_count: 1,
    remaining_places: 1,
    is_understaffed: false,
    is_full: false,
  },
  {
    id: 'opp-5',
    title: 'Sunday Afternoon Marshalling',
    description: 'Sideline support for U16 and senior matches on Sunday afternoon.',
    type: 'duty',
    category: 'Marshalling',
    location_id: 'loc-1',
    location: sampleLocations[0],
    season_id: 'season-1',
    required_volunteers: 2,
    maximum_volunteers: 3,
    start_time: '2026-11-30T13:00:00+11:00',
    end_time: '2026-11-30T15:30:00+11:00',
    status: 'open',
    enable_waitlist: true,
    created_by: 'c-1',
    created_at: '2026-11-21T10:00:00Z',
    updated_at: '2026-11-21T10:00:00Z',
    filled_count: 2,
    remaining_places: 1,
    is_understaffed: false,
    is_full: false,
  },
  {
    id: 'opp-6',
    title: 'BBQ Duty — Gala Day',
    description: 'Cook sausages and burgers at the annual gala day event. Food handling experience is helpful but not required.',
    type: 'duty',
    category: 'Event Support',
    location_id: 'loc-1',
    location: sampleLocations[0],
    season_id: 'season-1',
    required_volunteers: 4,
    maximum_volunteers: 5,
    start_time: '2026-12-06T10:00:00+11:00',
    end_time: '2026-12-06T14:00:00+11:00',
    status: 'open',
    enable_waitlist: true,
    created_by: 'c-1',
    created_at: '2026-11-25T10:00:00Z',
    updated_at: '2026-11-25T10:00:00Z',
    filled_count: 1,
    remaining_places: 4,
    is_understaffed: true,
    is_full: false,
  },
  {
    id: 'opp-7',
    title: 'Marshalling — Last Saturday',
    description: 'Marshalling for last week\'s round (sample completed data).',
    type: 'duty',
    category: 'Marshalling',
    location_id: 'loc-1',
    location: sampleLocations[0],
    season_id: 'season-1',
    required_volunteers: 3,
    maximum_volunteers: 3,
    start_time: '2026-11-22T08:00:00+11:00',
    end_time: '2026-11-22T10:00:00+11:00',
    status: 'completed',
    enable_waitlist: false,
    created_by: 'c-1',
    created_at: '2026-11-15T10:00:00Z',
    updated_at: '2026-11-22T10:30:00Z',
    filled_count: 3,
    remaining_places: 0,
    is_understaffed: false,
    is_full: true,
  },
  {
    id: 'opp-8',
    title: 'Canteen Duty — Cancelled',
    description: 'This duty was cancelled due to wet weather.',
    type: 'duty',
    category: 'Canteen Assistance',
    location_id: 'loc-3',
    location: sampleLocations[2],
    season_id: 'season-1',
    required_volunteers: 2,
    maximum_volunteers: 2,
    start_time: '2026-11-22T09:00:00+11:00',
    end_time: '2026-11-22T12:00:00+11:00',
    status: 'cancelled',
    enable_waitlist: false,
    created_by: 'c-1',
    created_at: '2026-11-15T10:00:00Z',
    updated_at: '2026-11-21T08:00:00Z',
    filled_count: 0,
    remaining_places: 2,
    is_understaffed: true,
    is_full: false,
  },
]

// Keep demo commitments usable independently of the calendar date.
const demoNow = Date.now()
const dayMs = 86_400_000
export const sampleOpportunities: Opportunity[] = opportunities.map((opportunity) => {
  const historical = opportunity.status === 'completed' || opportunity.status === 'cancelled'
  const originalAnchor = Date.parse(historical ? '2026-11-22T00:00:00Z' : '2026-11-28T00:00:00Z')
  const offset = demoNow + (historical ? -7 : 2) * dayMs - originalAnchor
  const move = (value?: string) => value ? new Date(Date.parse(value) + offset).toISOString() : undefined
  return {
    ...opportunity,
    start_time: move(opportunity.start_time),
    end_time: move(opportunity.end_time),
    due_date: move(opportunity.due_date),
  }
})

// ── Sample claims (for My Shifts and roster) ──
export const sampleClaims: Claim[] = [
  { id: 'claim-1', opportunity_id: 'opp-1', opportunity: sampleOpportunities[0], volunteer_id: 'v-1', volunteer: sampleVolunteers[0], status: 'active', claimed_at: '2026-11-21T14:00:00Z' },
  { id: 'claim-2', opportunity_id: 'opp-2', opportunity: sampleOpportunities[1], volunteer_id: 'v-1', volunteer: sampleVolunteers[0], status: 'active', claimed_at: '2026-11-21T14:30:00Z' },
  { id: 'claim-3', opportunity_id: 'opp-2', opportunity: sampleOpportunities[1], volunteer_id: 'v-2', volunteer: sampleVolunteers[1], status: 'active', claimed_at: '2026-11-21T15:00:00Z' },
  { id: 'claim-4', opportunity_id: 'opp-4', opportunity: sampleOpportunities[3], volunteer_id: 'v-3', volunteer: sampleVolunteers[2], status: 'active', claimed_at: '2026-11-23T10:00:00Z' },
  { id: 'claim-5', opportunity_id: 'opp-5', opportunity: sampleOpportunities[4], volunteer_id: 'v-4', volunteer: sampleVolunteers[3], status: 'active', claimed_at: '2026-11-22T09:00:00Z' },
  { id: 'claim-6', opportunity_id: 'opp-5', opportunity: sampleOpportunities[4], volunteer_id: 'v-5', volunteer: sampleVolunteers[4], status: 'active', claimed_at: '2026-11-22T09:15:00Z' },
  { id: 'claim-7', opportunity_id: 'opp-6', opportunity: sampleOpportunities[5], volunteer_id: 'v-6', volunteer: sampleVolunteers[5], status: 'active', claimed_at: '2026-11-26T08:00:00Z' },
  { id: 'claim-8', opportunity_id: 'opp-7', opportunity: sampleOpportunities[6], volunteer_id: 'v-1', volunteer: sampleVolunteers[0], status: 'completed', claimed_at: '2026-11-16T10:00:00Z' },
  { id: 'claim-9', opportunity_id: 'opp-7', opportunity: sampleOpportunities[6], volunteer_id: 'v-2', volunteer: sampleVolunteers[1], status: 'completed', claimed_at: '2026-11-16T10:00:00Z' },
  { id: 'claim-10', opportunity_id: 'opp-7', opportunity: sampleOpportunities[6], volunteer_id: 'v-7', volunteer: sampleVolunteers[6], status: 'completed', claimed_at: '2026-11-16T10:30:00Z' },
]

// Current user for the volunteer portal demo
export const currentVolunteer: Profile = sampleVolunteers[0]!

// Claims belonging to the current volunteer
export const myClaimsActive = sampleClaims.filter((c) => c.volunteer_id === currentVolunteer.id && c.status === 'active')
export const myClaimsCompleted = sampleClaims.filter((c) => c.volunteer_id === currentVolunteer.id && c.status === 'completed')
