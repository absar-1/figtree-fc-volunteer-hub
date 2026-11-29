import React from 'react'
import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
  alt?: string
}

/** Official Figtree FC logo. Sized via className (e.g. "w-12 h-12"). */
export function Logo({ className, alt = 'Figtree FC' }: LogoProps) {
  return (
    <img
      src="/figtree_fc_logo.png"
      alt={alt}
      className={cn('object-contain', className)}
      draggable={false}
    />
  )
}