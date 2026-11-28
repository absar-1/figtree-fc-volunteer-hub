import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { supabase } from '@/lib/supabase'

export function AuthCallback() {
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session }, error: sessionError }) => {
      if (sessionError) {
        setError(sessionError.message)
        return
      }

      if (session) {
        navigate('/volunteer', { replace: true })
      } else {
        // Listen for token hash in URL
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'SIGNED_IN' && session) {
            navigate('/volunteer', { replace: true })
          }
        })

        return () => {
          subscription.unsubscribe()
        }
      }
    })
  }, [navigate])

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      {error ? (
        <div className="max-w-md p-6 bg-surface border border-error-border rounded-xl text-center space-y-3">
          <p className="text-sm font-semibold text-error">Authentication Error</p>
          <p className="text-xs text-foreground-muted">{error}</p>
          <a href="/auth/sign-in" className="text-xs text-brand-primary font-semibold hover:underline block pt-2">
            Return to sign in
          </a>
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
