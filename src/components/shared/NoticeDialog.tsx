import React from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { CheckCircle, AlertCircle, Info } from 'lucide-react'

type NoticeVariant = 'success' | 'error' | 'info'

interface NoticeDialogProps {
  open: boolean
  onClose: () => void
  title?: string
  message: React.ReactNode
  variant?: NoticeVariant
  buttonLabel?: string
  retry?: () => void
}

const CONFIG: Record<NoticeVariant, { icon: typeof CheckCircle; ring: string; iconColor: string; defaultTitle: string }> = {
  success: { icon: CheckCircle, ring: 'border-success-border bg-success-bg', iconColor: 'text-success', defaultTitle: 'Success' },
  error: { icon: AlertCircle, ring: 'border-error-border bg-error-bg', iconColor: 'text-error', defaultTitle: 'Something went wrong' },
  info: { icon: Info, ring: 'border-info-border bg-info-bg', iconColor: 'text-info', defaultTitle: 'Notice' },
}

export function NoticeDialog({
  open,
  onClose,
  title,
  message,
  variant = 'success',
  buttonLabel = 'Got it',
  retry,
}: NoticeDialogProps) {
  const cfg = CONFIG[variant]
  const Icon = cfg.icon
  const previousFocus = React.useRef<HTMLElement | null>(null)
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="sm:max-w-md"
        onOpenAutoFocus={() => {
          previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        }}
        onCloseAutoFocus={(event) => {
          if (previousFocus.current?.isConnected) {
            event.preventDefault()
            previousFocus.current.focus()
          }
        }}
      >
        <DialogHeader className="space-y-3">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${cfg.ring}`}>
              <Icon className={`h-5 w-5 ${cfg.iconColor}`} />
            </div>
            <DialogTitle className="text-base">{title || cfg.defaultTitle}</DialogTitle>
          </div>
          <DialogDescription className="whitespace-pre-line break-words text-sm text-foreground leading-relaxed">
            {message}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" onClick={onClose} className="w-full sm:w-auto cursor-pointer">
            {buttonLabel}
          </Button>
          {retry && (
            <Button type="button" variant="outline" onClick={() => { onClose(); retry() }}>
              Try again
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
