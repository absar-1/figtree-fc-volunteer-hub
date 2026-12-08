import React from 'react'
import { Medal } from 'lucide-react'
import { getVolunteerBadge } from '@/lib/business-rules'

const styles = {
  Silver: 'border-slate-300 bg-slate-100 text-slate-700',
  Gold: 'border-amber-300 bg-amber-50 text-amber-900',
  Platinum: 'border-indigo-300 bg-indigo-50 text-indigo-900',
}

export function VolunteerBadge({ sessions }: { sessions: number }) {
  const badge = getVolunteerBadge(sessions)
  if (!badge) return null
  return (
    <span className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-1 text-xs font-semibold ${styles[badge]}`}>
      <Medal className="size-3.5" aria-hidden="true" /> {badge}
    </span>
  )
}
