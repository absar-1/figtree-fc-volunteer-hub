import { useState } from 'react'
import { NoticeDialog } from './NoticeDialog'

interface ErrorDialogProps {
  message: string
  title?: string
  onDismiss?: () => void
  retry?: () => void
  buttonLabel?: string
}

export function ErrorDialog({ message, ...props }: Omit<ErrorDialogProps, 'message'> & {
  message: string | null | undefined
}) {
  return message ? <DismissibleError key={message} message={message} {...props} /> : null
}

function DismissibleError({ message, onDismiss, ...props }: ErrorDialogProps) {
  const [open, setOpen] = useState(true)

  return <NoticeDialog {...props} open={open} variant="error" message={message} onClose={() => {
    setOpen(false)
    onDismiss?.()
  }} />
}
