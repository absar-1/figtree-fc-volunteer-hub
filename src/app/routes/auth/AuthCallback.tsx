import React, { useEffect, useState } from 'react'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { ErrorDialog } from '@/components/shared/ErrorDialog'
import { useNavigate, useSearchParams } from 'react-router'
import { supabase } from '@/lib/supabase'

export function AuthCallback() {
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const destination = next && next !== '/volunteer' && /^\/(volunteer|coordinator)(\/|$)/.test(next) ? next : '/'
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
        <ErrorDialog message={error} title="Sign-in link expired or invalid" buttonLabel="Return to sign in"
          onDismiss={() => navigate(signIn, { replace: true, state: { from: { pathname: destination } } })} />
      ) : (
        <div className="flex flex-col items-center space-y-3">
          <FootballLoader label="Validating your session…" />
        </div>
      )}
    </div>
  )
}
