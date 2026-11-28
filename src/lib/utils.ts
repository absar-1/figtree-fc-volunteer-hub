import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { CLUB_TIMEZONE } from './constants'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: CLUB_TIMEZONE,
  })
}

export function formatTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleTimeString('en-AU', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: CLUB_TIMEZONE,
  })
}

export function formatTimeRange(start: Date | string, end: Date | string): string {
  return `${formatTime(start)} – ${formatTime(end)}`
}

// --- IANA timezone <-> wall-clock helpers (no external deps) ---
// The form uses <input type="datetime-local"> whose value is a bare wall-clock
// string like "2026-11-28T09:00" with NO offset. We must interpret that wall
// clock in the CLUB timezone (not the browser's), and convert stored UTC ISO
// back to club wall-clock when editing.

function partsInZone(date: Date, timeZone: string) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const map: Record<string, number> = {}
  for (const p of dtf.formatToParts(date)) {
    if (p.type !== 'literal') map[p.type] = Number(p.value)
  }
  // Intl can emit hour "24" for midnight in some runtimes.
  if (map.hour === 24) map.hour = 0
  return map
}

function offsetMsAt(date: Date, timeZone: string): number {
  const p = partsInZone(date, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - date.getTime()
}

/** Convert a club-local wall-clock string ("YYYY-MM-DDTHH:mm") to a UTC Date. */
export function clubWallClockToUtc(local: string, timeZone: string = CLUB_TIMEZONE): Date | null {
  if (!local) return null
  // Interpret the wall clock as if it were UTC to get a starting instant.
  const naive = new Date(`${local}Z`)
  if (isNaN(naive.getTime())) return null
  let offset = offsetMsAt(naive, timeZone)
  let utc = new Date(naive.getTime() - offset)
  // Refine once to handle DST boundaries correctly.
  offset = offsetMsAt(utc, timeZone)
  utc = new Date(naive.getTime() - offset)
  return utc
}

/** Convert a stored UTC ISO string to a club-local "YYYY-MM-DDTHH:mm" input value. */
export function utcToClubInput(iso?: string | null, timeZone: string = CLUB_TIMEZONE): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const p = partsInZone(d, timeZone)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}
