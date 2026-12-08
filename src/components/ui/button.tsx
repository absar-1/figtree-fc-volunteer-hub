import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { FootballBall } from '@/components/shared/FootballLoader'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-brand-primary text-white shadow-sm hover:bg-brand-light',
        destructive: 'bg-error text-white shadow-sm hover:bg-error/90',
        outline: 'border border-border bg-surface shadow-sm hover:bg-surface-hover text-foreground',
        secondary: 'bg-surface-muted text-foreground shadow-sm hover:bg-surface-muted/80',
        ghost: 'hover:bg-surface-muted text-foreground',
        link: 'text-brand-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-md px-3 text-xs',
        lg: 'h-11 rounded-md px-8 text-base',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, className }))
    if (asChild) return <Slot className={classes} ref={ref} {...{ ...props, disabled }}>{children}</Slot>
    return (
      <button className={classes} ref={ref} {...props} disabled={disabled || loading}
        aria-busy={loading || props['aria-busy']}>
        {loading && <FootballBall className="size-4" />}
        {children}
      </button>
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }
