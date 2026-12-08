import React from 'react'
import { cn } from '@/lib/utils'

export function FootballBall({ className = '' }: { className?: string }) {
  return (
    <span className={`football-ball ${className}`} aria-hidden="true">
      <span className="football-ball-panel" />
    </span>
  )
}

export function FootballLoader({ label = 'Loading…', className = '' }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex flex-col items-center justify-center gap-3 py-10 text-sm text-foreground-muted', className)}>
      <FootballBall className="size-9" />
      <span>{label}</span>
    </div>
  )
}
