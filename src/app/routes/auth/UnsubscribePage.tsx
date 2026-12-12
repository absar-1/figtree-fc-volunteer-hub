import React, { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { CheckCircle } from 'lucide-react'
import { ErrorDialog } from '@/components/shared/ErrorDialog'
import { FootballBall } from '@/components/shared/FootballLoader'

export function UnsubscribePage() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('loading')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!token || !isSupabaseConfigured) {
      setState('error')
      setMessage('This unsubscribe link is invalid or incomplete.')
      return
    }
    ;(supabase.rpc as any)('unsubscribe_by_token', { p_token: token }).then(({ data, error }: any) => {
      if (error || !data?.success) {
        setState('error')
        setMessage(data?.error || error?.message || 'Unable to process unsubscribe.')
      } else {
        setState('done')
        setMessage(data.message)
      }
    })
  }, [token])

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <ErrorDialog message={state === 'error' ? message : null} title="Could not unsubscribe" />
      <Card className="max-w-md w-full bg-surface border-border shadow-sm text-center">
        <CardHeader className="p-6 pb-2 space-y-2">
          {state !== 'error' && (
            <div className="w-12 h-12 rounded-full bg-surface-muted text-brand-primary flex items-center justify-center mx-auto">
              {state === 'done' ? <CheckCircle className="w-6 h-6 text-success" /> : <FootballBall className="size-8" />}
            </div>
          )}
          <CardTitle className="text-lg font-semibold" role={state === 'loading' ? 'status' : undefined}>
            {state === 'done' ? 'Unsubscribed' : state === 'error' ? 'Email preferences' : 'Processing...'}
          </CardTitle>
          {state === 'done' && <CardDescription className="text-xs leading-relaxed">{message}</CardDescription>}
        </CardHeader>
        <CardContent className="p-6 pt-4">
          <Button asChild className="bg-brand-primary text-white text-xs h-9 w-full">
            <Link to="/volunteer">Return to Volunteer Hub</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
