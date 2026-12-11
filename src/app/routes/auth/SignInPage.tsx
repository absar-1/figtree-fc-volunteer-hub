import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Mail, CheckCircle2, Lock, ShieldCheck, UserRound } from 'lucide-react'
import { Link, useNavigate, useLocation } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'
import { Logo } from '@/components/shared/Logo'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function SignInPage({ coordinator = false }: { coordinator?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<'password' | 'link' | null>(null)

  const { signInWithOtp, signInWithPassword } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const from = location.state?.from?.pathname || (coordinator ? '/coordinator' : '/volunteer')

  const validEmail = () => {
    if (!EMAIL_RE.test(email.trim())) {
      setError('Please enter a valid email address.')
      return false
    }
    return true
  }

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!validEmail()) return
    if (!password) return setError('Please enter your password.')

    setPending('password')
    const res = await signInWithPassword(email.trim(), password)
    setPending(null)

    if (res.error) {
      setError('We couldn’t sign you in. Check your details and try again.')
    } else {
      navigate(from, { replace: true })
    }
  }

  const handleMagicLink = async () => {
    setError(null)
    if (!validEmail()) return

    setPending('link')
    const res = await signInWithOtp(email.trim(), undefined, false, from)
    setPending(null)

    if (res.error) {
      setError('We couldn’t send a sign-in link. Check your email address and try again.')
    } else {
      setSent(true)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-4 sm:py-6 [@media(max-height:640px)]:py-2">
      <div className="w-full max-w-md space-y-4 [@media(max-height:640px)]:space-y-2.5">
        <header className="space-y-2 text-center">
          <Logo className="mx-auto size-14 [@media(max-height:640px)]:size-10" alt="" />
          <div>
            <p className="font-display text-xl font-bold sm:text-2xl leading-none tracking-wider text-brand-deep">
              FIGTREE FOOTBALL CLUB
            </p>
            <p className="mt-1 text-sm text-foreground-muted">Volunteer Hub</p>
          </div>
        </header>

        <Card className="rounded-2xl border-border bg-surface shadow-sm">
          <CardHeader className="space-y-0 gap-0 px-5 pt-4 pb-0 sm:px-7 [@media(max-height:640px)]:pt-2.5">
            <nav aria-label="Choose sign-in portal" className="mx-auto grid w-full max-w-52 grid-cols-2 gap-0.5 rounded-lg border border-border-muted bg-surface-muted p-0.5">
              <Link to="/auth/sign-in" aria-current={!coordinator ? 'page' : undefined}
                className="signin-portal-link">
                <UserRound className="size-3 shrink-0" aria-hidden="true" />
                Volunteer
              </Link>
              <Link to="/auth/coordinator/sign-in" aria-current={coordinator ? 'page' : undefined}
                className="signin-portal-link">
                <ShieldCheck className="size-3 shrink-0" aria-hidden="true" />
                Coordinator
              </Link>
            </nav>
            <h1 className="mt-3 text-[1.375rem] font-bold leading-tight tracking-tight text-brand-deep sm:text-2xl">
              {coordinator ? 'Coordinator sign in' : 'Volunteer sign in'}
            </h1>
            <CardDescription className="mt-1 text-sm leading-snug">
              {coordinator ? 'For club coordinators and administrators.' : 'Find opportunities and manage your shifts.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="px-5 py-4 sm:px-7 [@media(max-height:640px)]:py-2.5">
            {location.state?.sessionExpired && !sent && (
              <p role="status" className="mb-3 rounded-md border border-border bg-surface-muted px-3 py-2 text-sm">
                Your session has ended. Please sign in again to continue.
              </p>
            )}
            {error && (
              <p role="alert" className="mb-3 rounded-md border border-error-border bg-error-bg px-3 py-2 text-sm leading-snug text-error">
                {error}
              </p>
            )}

            {sent ? (
              <div className="space-y-4 text-center">
                <div role="status" className="space-y-2 rounded-lg border border-success-border bg-success-bg p-4 text-sm">
                  <CheckCircle2 className="mx-auto size-6 text-success" aria-hidden="true" />
                  <p className="font-semibold text-green-800">Sign-in link sent</p>
                  <p className="leading-relaxed text-foreground-muted">Check your inbox and open the link to continue.</p>
                  <p className="break-words font-semibold">{email.trim()}</p>
                </div>
                <Button variant="outline" onClick={() => setSent(false)} className="w-full">
                  Use a different sign-in method
                </Button>
              </div>
            ) : (
              <form onSubmit={handlePasswordLogin} className="space-y-3 [@media(max-height:640px)]:space-y-2">
                <div className="space-y-1">
                  <label htmlFor="sign-in-email" className="block text-[13px] font-semibold leading-5 text-brand-deep">Email address</label>
                  <Input id="sign-in-email" name="email" type="email" value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com"
                    autoComplete="username" required className="h-10 rounded-lg" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sign-in-password" className="block text-[13px] font-semibold leading-5 text-brand-deep">Password</label>
                  <Input id="sign-in-password" name="password" type="password" value={password}
                    onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password"
                    autoComplete="current-password" required className="h-10 rounded-lg" />
                </div>
                <div className="space-y-2">
                  <Button type="submit" loading={pending === 'password'} disabled={pending !== null} className="h-10 w-full rounded-lg font-semibold">
                    {pending !== 'password' && <Lock aria-hidden="true" />}
                    {pending === 'password' ? 'Signing in…' : 'Sign in'}
                  </Button>
                  <Button type="button" variant="outline" loading={pending === 'link'} disabled={pending !== null}
                    onClick={handleMagicLink} className="h-10 w-full rounded-lg font-semibold">
                    {pending !== 'link' && <Mail aria-hidden="true" />}
                    {pending === 'link' ? 'Sending link…' : 'Email me a sign-in link'}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
          {!coordinator && !sent && (
            <div className="rounded-b-2xl border-t border-border-muted bg-surface-hover px-5 py-3 text-center text-[13px] leading-5 text-foreground-muted [@media(max-height:640px)]:py-2">
              New to the hub?{' '}
              <Link to="/auth/sign-up" className="font-semibold text-brand-primary underline underline-offset-4">Create an account</Link>
            </div>
          )}
        </Card>
      </div>

    </main>
  )
}
