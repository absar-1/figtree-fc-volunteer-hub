import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { supabase } from '@/lib/supabase'

export function AuthCallback() {
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const destination = next && /^\/(volunteer|coordinator)(\/|$)/.test(next) ? next : '/volunteer'
  const signIn = destination.startsWith('/coordinator') ? '/auth/coordinator/sign-in' : '/auth/sign-in'

  useEffect(() => {
    let active = true
    const finish = () => {
      if (active) navigate(destination, { replace: true })
    }
    const timeout = window.setTimeout(() => {
      if (active) setError('This sign-in link is invalid or expired. Request a new link to try again.')
    }, 5000)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) finish()
    })
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) finish()
      else if (active) setError('This sign-in link is invalid or expired. Request a new link to try again.')
    })
    return () => {
      active = false
      window.clearTimeout(timeout)
      subscription.unsubscribe()
    }
  }, [destination, navigate])

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      {error ? (
        <div className="max-w-md p-6 bg-surface border border-error-border rounded-xl text-center space-y-3">
          <p className="text-sm font-semibold text-error">Authentication Error</p>
          <p className="text-xs text-foreground-muted">{error}</p>
          <Link to={signIn} state={{ from: { pathname: destination } }} className="text-xs text-brand-primary font-semibold hover:underline block pt-2">
            Return to sign in
          </Link>
        </div>
      ) : (
        <div className="flex flex-col items-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-brand-primary border-t-transparent animate-spin" />
          <p className="text-xs text-foreground-muted font-medium">Validating your session...</p>
        </div>
      )}
    </div>
  )
}
