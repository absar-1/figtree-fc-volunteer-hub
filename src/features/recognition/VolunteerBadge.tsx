import React from 'react'
import { Award, Gem, Medal } from 'lucide-react'
import { getVolunteerBadge } from '@/lib/business-rules'

const styles = {
  Silver: { icon: Medal, colors: 'border-slate-300 bg-slate-100 text-slate-800', emblem: 'bg-slate-200 text-slate-700' },
  Gold: { icon: Award, colors: 'border-amber-300 bg-amber-50 text-amber-950', emblem: 'bg-amber-200 text-amber-900' },
  Platinum: { icon: Gem, colors: 'border-indigo-300 bg-indigo-50 text-indigo-950', emblem: 'bg-indigo-200 text-indigo-900' },
}

export function VolunteerBadge({ sessions }: { sessions: number }) {
  const badge = getVolunteerBadge(sessions)
  if (!badge) return null
  const { icon: Icon, colors, emblem } = styles[badge]
  return (
    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-xs font-semibold ${colors}`}>
      <span className={`grid size-5 shrink-0 place-items-center rounded-full ${emblem}`}>
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
      {badge}
    </span>
  )
}
