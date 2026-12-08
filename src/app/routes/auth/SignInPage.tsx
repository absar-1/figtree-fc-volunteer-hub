import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Mail, CheckCircle2, Lock, ShieldCheck, UserRound } from 'lucide-react'
import { Link, useNavigate, useLocation } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Logo } from '@/components/shared/Logo'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function SignInPage({ coordinator = false }: { coordinator?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<'password' | 'link' | null>(null)
  const [showSignUp, setShowSignUp] = useState(false)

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

    if (res.error && coordinator) {
      setError('Sign-in failed. Check your details or contact your club administrator.')
    } else if (res.error) {
      // Supabase returns the same error for unknown email and wrong password.
      setShowSignUp(true)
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
      const msg = res.error.message.toLowerCase()
      if (coordinator) {
        setError('The sign-in link could not be sent. Check your email address or contact your club administrator.')
      } else if (msg.includes('not found') || msg.includes('not allowed') || msg.includes('signup')) {
        setShowSignUp(true)
      } else {
        setError(res.error.message)
      }
    } else {
      setSent(true)
    }
  }

  return (
    <main className="grid min-h-screen items-start justify-items-center bg-background px-4 py-6 sm:items-center sm:py-10">
      <div className="w-full max-w-md space-y-5">
        <header className="flex items-center justify-center gap-3">
          <Logo className="size-14" alt="" />
          <div>
            <p className="font-display text-2xl font-bold leading-none tracking-wider text-brand-deep">
              FIGTREE FOOTBALL CLUB
            </p>
            <p className="mt-1 text-sm text-foreground-muted">Volunteer Hub</p>
          </div>
        </header>

        <Card className="gap-0 rounded-2xl border-border bg-surface py-0 shadow-sm">
          <CardHeader className="gap-0 p-5 pb-0 sm:p-7 sm:pb-0">
            <nav aria-label="Choose sign-in portal" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-muted p-1">
              <Link to="/auth/sign-in" aria-current={!coordinator ? 'page' : undefined}
                className="signin-portal-link">
                <UserRound className="size-4 shrink-0" aria-hidden="true" />
                Volunteer
              </Link>
              <Link to="/auth/coordinator/sign-in" aria-current={coordinator ? 'page' : undefined}
                className="signin-portal-link">
                <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                Coordinator
              </Link>
            </nav>
            <h1 className="mt-5 text-2xl font-bold tracking-tight text-brand-deep">
              {coordinator ? 'Coordinator sign in' : 'Volunteer sign in'}
            </h1>
            <CardDescription className="mt-1.5 text-sm leading-relaxed">
              {coordinator ? 'For club coordinators and administrators.' : 'Find volunteer opportunities and manage your shifts.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 pt-5 sm:p-7 sm:pt-5">
            {error && (
              <p role="alert" className="mb-4 rounded-lg border border-error-border bg-error-bg p-3 text-sm text-error">
                {error}
              </p>
            )}

            {sent ? (
              <div className="space-y-4">
                <div role="status" className="rounded-lg border border-success-border bg-success-bg p-4 text-sm">
                  <CheckCircle2 className="mb-2 size-5 text-success" aria-hidden="true" />
                  <p className="font-semibold">Check your inbox</p>
                  <p className="mt-1 text-foreground-muted">We sent a secure sign-in link to <strong className="break-all">{email}</strong>.</p>
                </div>
                <Button variant="outline" onClick={() => setSent(false)} className="w-full">
                  Use a different sign-in method
                </Button>
              </div>
            ) : (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="sign-in-email" className="block text-sm font-semibold">Email address</label>
                  <Input id="sign-in-email" name="email" type="email" value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com"
                    autoComplete="username" required className="h-11 rounded-lg" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="sign-in-password" className="block text-sm font-semibold">Password</label>
                  <Input id="sign-in-password" name="password" type="password" value={password}
                    onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password"
                    autoComplete="current-password" required className="h-11 rounded-lg" />
                </div>
                <div className="space-y-2.5 pt-1">
                  <Button type="submit" loading={pending === 'password'} disabled={pending !== null} className="h-11 w-full rounded-lg font-semibold">
                    {pending !== 'password' && <Lock aria-hidden="true" />}
                    {pending === 'password' ? 'Signing in…' : 'Sign in'}
                  </Button>
                  <Button type="button" variant="outline" loading={pending === 'link'} disabled={pending !== null}
                    onClick={handleMagicLink} className="h-11 w-full rounded-lg font-semibold">
                    {pending !== 'link' && <Mail aria-hidden="true" />}
                    {pending === 'link' ? 'Sending link…' : 'Email me a sign-in link'}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
          {!coordinator && !sent && (
            <div className="border-t border-border px-5 py-4 text-center text-sm text-foreground-muted">
              New to the hub?{' '}
              <Link to="/auth/sign-up" className="font-semibold text-brand-primary underline underline-offset-4">Create an account</Link>
            </div>
          )}
        </Card>
      </div>

      <Dialog open={showSignUp} onOpenChange={setShowSignUp}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Couldn’t sign in</DialogTitle>
            <DialogDescription className="text-sm text-foreground leading-relaxed">
              No account exists for <strong>{email}</strong>, or the password is incorrect.
              <br />
              Try signing in with a magic link, or create an account if you're new.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSignUp(false)} className="cursor-pointer">
              Try Again
            </Button>
            <Button onClick={() => navigate('/auth/sign-up')} className="cursor-pointer">
              Create Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
