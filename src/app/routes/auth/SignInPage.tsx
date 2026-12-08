import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Mail, CheckCircle2, Lock } from 'lucide-react'
import { Link, useNavigate, useLocation } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { BoldText } from '@/components/shared/BoldText'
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
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Logo className="w-20 h-20 mx-auto" />
          <h1 className="text-3xl font-display font-bold text-brand-deep tracking-wider uppercase">
            FIGTREE FOOTBALL CLUB
          </h1>
          <p className="text-xs text-foreground-muted">Volunteer Coordination Hub</p>
        </div>

        <Card className="bg-surface border-border shadow-sm">
          <CardHeader className="p-6 pb-3 text-center">
            <CardTitle className="text-lg font-semibold">{coordinator ? 'Coordinator Sign In' : 'Volunteer Sign In'}</CardTitle>
            <CardDescription className="text-xs">
              {coordinator ? 'Use your club-issued Coordinator or Administrator account.' : 'Enter your email and password, or request a secure email link.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 pt-2 space-y-4">
            {error && (
              <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium">
                {error}
              </div>
            )}

            {sent ? (
              <div className="space-y-4 text-center">
                <div className="p-4 bg-success-bg border border-success-border rounded-lg text-success text-xs font-medium space-y-1">
                  <CheckCircle2 className="w-6 h-6 mx-auto mb-1 text-success" />
                  <p className="font-semibold">Magic Link Dispatched!</p>
                  <p className="text-foreground-muted leading-relaxed">
                    We sent a secure sign-in link to <strong>{email}</strong>. Check your inbox and click it to continue.
                  </p>
                </div>
                <div className="pt-2 grid grid-cols-1 gap-2">
                  <Button onClick={() => navigate(from)} className="w-full bg-brand-primary text-white text-xs h-9">
                    Enter Portal
                  </Button>
                  <Button variant="outline" onClick={() => setSent(false)} className="w-full text-xs h-9">
                    Use a different method
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePasswordLogin} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground-muted">Email address</label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                    required
                    className="text-xs h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground-muted">Password</label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    className="text-xs h-10"
                  />
                </div>
                <Button type="submit" loading={pending === 'password'} disabled={pending !== null} className="w-full bg-brand-primary hover:bg-brand-light text-white text-xs h-10 font-semibold cursor-pointer">
                  {pending !== 'password' && <Lock className="w-4 h-4 mr-1.5" />}
                  {pending === 'password' ? 'Signing in…' : 'Sign In'}
                </Button>
                <Button type="button" variant="outline" loading={pending === 'link'} disabled={pending !== null} onClick={handleMagicLink} className="w-full text-xs h-10 font-semibold cursor-pointer">
                  {pending !== 'link' && <Mail className="w-4 h-4 mr-1.5" />}
                  {pending === 'link' ? 'Sending link…' : 'Email me a magic link'}
                </Button>
                <p className="text-center text-xs text-foreground-muted pt-1">
                  {!coordinator && <>New to the hub? <Link to="/auth/sign-up" className="text-brand-primary font-semibold hover:underline">Create an account</Link><br /></>}
                  <Link to={coordinator ? '/auth/sign-in' : '/auth/coordinator/sign-in'} className="text-brand-primary font-semibold hover:underline">
                    {coordinator ? 'Volunteer sign in' : 'Coordinator sign in'}
                  </Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={showSignUp} onOpenChange={setShowSignUp}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Account Not Found</DialogTitle>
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
    </div>
  )
}
