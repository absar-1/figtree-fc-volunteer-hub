import { describe, it, expect } from 'vitest'
import {
  isEligibleSuggestion,
  selectSuggestions,
  buildRecognitionTiers,
  remainingGap,
  gapLevel,
  windowsOverlap,
  templateDatesInRange,
  weekdayOf,
  buildCsv,
} from '@/lib/business-rules'
import type { Opportunity } from '@/types'

function opp(partial: Partial<Opportunity>): Opportunity {
  return {
    id: 'o1',
    title: 'Test',
    type: 'duty',
    category: 'Marshalling',
    location_id: 'loc1',
    required_volunteers: 2,
    maximum_volunteers: 3,
    status: 'open',
    enable_waitlist: false,
    created_by: 'c1',
    created_at: '',
    updated_at: '',
    filled_count: 1,
    remaining_places: 2,
    is_understaffed: false,
    is_full: false,
    ...partial,
  }
}

const FUTURE = '2999-01-01T09:00:00Z'
const PAST = '2000-01-01T09:00:00Z'

describe('isEligibleSuggestion (Feature 2)', () => {
  const base = { interests: ['Marshalling'], claimedIds: [], dutyWindows: [] }

  it('accepts an open, available, interest-matched future duty', () => {
    const o = opp({ start_time: FUTURE, end_time: '2999-01-01T11:00:00Z' })
    expect(isEligibleSuggestion({ opportunity: o, ...base })).toBe(true)
  })

  it('rejects category mismatch', () => {
    expect(isEligibleSuggestion({ opportunity: opp({ start_time: FUTURE, end_time: '2999-01-01T11:00:00Z' }), ...base, interests: ['Canteen Assistance'] })).toBe(false)
  })

  it('rejects non-open status', () => {
    expect(isEligibleSuggestion({ opportunity: opp({ status: 'full', start_time: FUTURE, end_time: '2999-01-01T11:00:00Z' }), ...base })).toBe(false)
  })

  it('rejects full capacity (no remaining places)', () => {
    expect(isEligibleSuggestion({ opportunity: opp({ remaining_places: 0, start_time: FUTURE, end_time: '2999-01-01T11:00:00Z' }), ...base })).toBe(false)
  })

  it('rejects already-claimed opportunity', () => {
    expect(isEligibleSuggestion({ opportunity: opp({ id: 'o1', start_time: FUTURE, end_time: '2999-01-01T11:00:00Z' }), ...base, claimedIds: ['o1'] })).toBe(false)
  })

  it('rejects past opportunities', () => {
    expect(isEligibleSuggestion({ opportunity: opp({ start_time: PAST, end_time: '2000-01-01T11:00:00Z' }), ...base })).toBe(false)
  })

  it('rejects duty time conflict with existing commitment', () => {
    const o = opp({ start_time: '2999-01-01T09:00:00Z', end_time: '2999-01-01T11:00:00Z' })
    const dutyWindows = [{ start: new Date('2999-01-01T10:00:00Z').getTime(), end: new Date('2999-01-01T12:00:00Z').getTime() }]
    expect(isEligibleSuggestion({ opportunity: o, ...base, dutyWindows })).toBe(false)
  })

  it('allows non-overlapping duties', () => {
    const o = opp({ start_time: '2999-01-01T09:00:00Z', end_time: '2999-01-01T11:00:00Z' })
    const dutyWindows = [{ start: new Date('2999-01-01T13:00:00Z').getTime(), end: new Date('2999-01-01T15:00:00Z').getTime() }]
    expect(isEligibleSuggestion({ opportunity: o, ...base, dutyWindows })).toBe(true)
  })
})

describe('selectSuggestions limit', () => {
  it('caps results at the limit', () => {
    const opps = Array.from({ length: 6 }, (_, i) =>
      opp({ id: `o${i}`, start_time: FUTURE, end_time: '2999-01-01T11:00:00Z' })
    )
    const out = selectSuggestions({ opportunities: opps, interests: ['Marshalling'], claimedIds: [], dutyWindows: [], limit: 3 })
    expect(out).toHaveLength(3)
  })
})

describe('buildRecognitionTiers (Feature 3)', () => {
  it('groups ties together and sorts by count desc', () => {
    const tiers = buildRecognitionTiers([
      { full_name: 'Bea', completed_shifts_count: 5 },
      { full_name: 'Al', completed_shifts_count: 5 },
      { full_name: 'Cy', completed_shifts_count: 8 },
    ])
    expect(tiers[0]).toEqual({ count: 8, names: ['Cy'] })
    expect(tiers[1]).toEqual({ count: 5, names: ['Al', 'Bea'] })
  })

  it('excludes zero-completed volunteers', () => {
    const tiers = buildRecognitionTiers([{ full_name: 'Zed', completed_shifts_count: 0 }])
    expect(tiers).toHaveLength(0)
  })
})

describe('coverage gap helpers (Feature 4)', () => {
  it('computes remaining gap floored at zero', () => {
    expect(remainingGap(3, 1)).toBe(2)
    expect(remainingGap(3, 5)).toBe(0)
  })
  it('classifies gap level', () => {
    expect(gapLevel(3, 3)).toBe('full')
    expect(gapLevel(3, 2)).toBe('partial')
    expect(gapLevel(3, 0)).toBe('critical')
  })
})

describe('windowsOverlap', () => {
  it('detects partial and full overlaps', () => {
    const a = { start: 0, end: 100 }
    expect(windowsOverlap(a, { start: 50, end: 150 })).toBe(true)
    expect(windowsOverlap(a, { start: 100, end: 200 })).toBe(false)
    expect(windowsOverlap(a, { start: -50, end: 50 })).toBe(true)
  })
})

describe('templateDatesInRange (Feature 5 idempotency preview)', () => {
  it('returns only matching weekdays within the clipped validity range', () => {
    // 2026-11-28 is a Saturday (6)
    expect(weekdayOf('2026-11-28')).toBe(6)
    const dates = templateDatesInRange(6, '2026-11-01', '2026-12-31', '2026-11-01', '2026-11-30')
    // Saturdays in Nov 2026: 7,14,21,28
    expect(dates).toEqual(['2026-11-07', '2026-11-14', '2026-11-21', '2026-11-28'])
  })

  it('clips to template validity window', () => {
    const dates = templateDatesInRange(6, '2026-11-20', '2026-11-30', '2026-11-01', '2026-12-31')
    expect(dates).toEqual(['2026-11-21', '2026-11-28'])
  })

  it('returns empty when range does not overlap validity', () => {
    expect(templateDatesInRange(6, '2026-11-01', '2026-11-10', '2026-12-01', '2026-12-31')).toEqual([])
  })
})

describe('buildCsv (roster export)', () => {
  it('quotes fields and escapes embedded quotes', () => {
    const csv = buildCsv(['Title', 'Location'], [['Canteen "A"', 'Figtree Oval']])
    expect(csv).toBe('"Title","Location"\n"Canteen ""A""","Figtree Oval"')
  })

  it('neutralises spreadsheet formula injection', () => {
    const csv = buildCsv(['Title'], [['=cmd|calc']])
    expect(csv).toBe('"Title"\n"\'=cmd|calc"')
  })

  it('includes header row even with no data rows', () => {
    expect(buildCsv(['A', 'B'], [])).toBe('"A","B"')
  })
})