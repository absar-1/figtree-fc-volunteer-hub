import React from 'react'
import { Button } from '@/components/ui/button'
import { RefreshCw } from 'lucide-react'

interface RefreshButtonProps {
  onClick: () => void | Promise<void>
  disabled?: boolean
  variant?: 'default' | 'outline' | 'ghost'
  size?: 'sm' | 'default'
  className?: string
  'aria-label'?: string
}

/** Refresh button with built-in loading spinner and short debounce for better UX. */
export function RefreshButton({
  onClick,
  disabled = false,
  variant = 'outline',
  size = 'sm',
  className = '',
  'aria-label': ariaLabel = 'Refresh data',
}: RefreshButtonProps) {
  const [loading, setLoading] = React.useState(false)

  const handleClick = async () => {
    if (loading || disabled) return
    setLoading(true)
    try {
      await onClick()
    } finally {
      // Brief minimum spinner time (200ms) so user sees feedback even for fast responses
      setTimeout(() => setLoading(false), 200)
    }
  }

  return (
    <Button
      variant={variant}
      size={size}
      onClick={handleClick}
      disabled={disabled}
      loading={loading}
      className={`flex items-center gap-1.5 cursor-pointer transition-all ${loading ? 'opacity-70' : ''} ${className}`}
      aria-label={ariaLabel}
    >
      {!loading && <RefreshCw aria-hidden="true" />}
      Refresh
    </Button>
  )
}
