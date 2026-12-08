import type { Opportunity } from '@/types'

export interface DutyWindow {
  start: number
  end: number
}

export function toWindow(start?: string | null, end?: string | null): DutyWindow | null {
  if (!start || !end) return null
  const s = new Date(start).getTime()
  const e = new Date(end).getTime()
  if (isNaN(s) || isNaN(e)) return null
  return { start: s, end: e }
}

export function windowsOverlap(a: DutyWindow, b: DutyWindow): boolean {
  return a.start < b.end && a.end > b.start
}

export function activeDutyWindows(claims: { opportunity?: Opportunity; status: string }[]): DutyWindow[] {
  return claims
    .filter((c) => c.status === 'active' && c.opportunity?.type === 'duty')
    .map((c) => toWindow(c.opportunity!.start_time, c.opportunity!.end_time))
    .filter((w): w is DutyWindow => w !== null)
}

export interface SuggestionInput {
  opportunity: Opportunity
  interests: string[]
  claimedIds: string[]
  dutyWindows: DutyWindow[]
  now?: number
}

export function isEligibleSuggestion(input: SuggestionInput): boolean {
  const { opportunity: opp, interests, claimedIds, dutyWindows } = input
  const now = input.now ?? Date.now()

  if (!interests.includes(opp.category)) return false
  if (opp.status !== 'open') return false
  if (claimedIds.includes(opp.id)) return false
  if (opp.remaining_places <= 0) return false

  const effective = opp.start_time || opp.due_date
  if (effective && new Date(effective).getTime() < now) return false

  const w = toWindow(opp.start_time, opp.end_time)
  if (w && dutyWindows.some((dw) => windowsOverlap(w, dw))) return false

  return true
}

export function selectSuggestions(input: {
  opportunities: Opportunity[]
  interests: string[]
  claimedIds: string[]
  dutyWindows: DutyWindow[]
  now?: number
  limit?: number
}): Opportunity[] {
  const limit = input.limit ?? 3
  const coverageGroups = new Set<string>()
  return input.opportunities
    .filter((opp) =>
      isEligibleSuggestion({
        opportunity: opp,
        interests: input.interests,
        claimedIds: input.claimedIds,
        dutyWindows: input.dutyWindows,
        now: input.now,
      })
    )
    .filter(({ coverage_group_id: group }) => {
      if (!group) return true
      if (coverageGroups.has(group)) return false
      coverageGroups.add(group)
      return true
    })
    .slice(0, limit)
}

export interface RecognitionTier {
  count: number
  names: string[]
}

export function buildRecognitionTiers(entries: { full_name: string; completed_shifts_count: number }[]): RecognitionTier[] {
  const map = new Map<number, string[]>()
  for (const e of entries) {
    if (e.completed_shifts_count <= 0) continue
    const list = map.get(e.completed_shifts_count) || []
    list.push(e.full_name)
    map.set(e.completed_shifts_count, list)
  }
  return Array.from(map.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([count, names]) => ({ count, names: names.sort((x, y) => x.localeCompare(y)) }))
}

export function remainingGap(required: number, staffing: number): number {
  return Math.max(0, required - staffing)
}

export function gapLevel(required: number, staffing: number): 'full' | 'partial' | 'critical' {
  const gap = remainingGap(required, staffing)
  if (gap <= 0) return 'full'
  if (gap === 1) return 'partial'
  return 'critical'
}

// Resolve which weekday (0=Sun..6=Sat) a given date falls on, in a stable way
// for template generation previews (mirrors EXTRACT(DOW ...)).
export function weekdayOf(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00`).getDay()
}

export function templateDatesInRange(
  weekday: number,
  validFrom: string,
  validUntil: string,
  rangeStart: string,
  rangeEnd: string
): string[] {
  const start = rangeStart > validFrom ? rangeStart : validFrom
  const end = rangeEnd < validUntil ? rangeEnd : validUntil
  const out: string[] = []
  if (start > end) return out
  const cur = new Date(`${start}T00:00:00`)
  const last = new Date(`${end}T00:00:00`)
  while (cur <= last) {
    if (cur.getDay() === weekday) {
      const pad = (n: number) => String(n).padStart(2, '0')
      out.push(`${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`)
    }
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

// ── CSV export (coordinator roster/opportunity export) ──
// Quote-escapes fields and neutralises spreadsheet formula injection by
// prefixing values that start with = + - @ with a single quote.
function csvField(value: string | number): string {
  let s = String(value ?? '')
  if (/^[=+\-@]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

export function buildCsv(headers: string[], rows: (string | number)[][]): string {
  const lines = [headers.map(csvField).join(',')]
  for (const row of rows) lines.push(row.map(csvField).join(','))
  return lines.join('\n')
}
