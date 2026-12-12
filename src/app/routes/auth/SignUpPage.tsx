import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CheckCircle2, UserPlus } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'
import { NoticeDialog } from '@/components/shared/NoticeDialog'
import { BoldText } from '@/components/shared/BoldText'
import { Logo } from '@/components/shared/Logo'

export function SignUpPage() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  const [showExists, setShowExists] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { signUp } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!fullName.trim()) return setError('Please enter your full name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Please enter a valid email address.')
    if (password.length < 8) return setError('Password must be at least 8 characters.')
    if (password !== confirm) return setError('Passwords do not match.')

    setLoading(true)
    const res = await signUp(email.trim(), password, fullName.trim())
    setLoading(false)

    if (res.error) {
      setError(res.error.message)
      return
    }
    if (res.status === 'existing') {
      setShowExists(true)
    } else if (res.status === 'confirmation') {
      setDone(true)
    } else {
      // Auto-confirmed (confirmation disabled) — go straight in.
      navigate('/volunteer', { replace: true })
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
            <CardTitle className="text-lg font-semibold">Create Your Account</CardTitle>
            <CardDescription className="text-xs">
              Register once, then sign in anytime with your email and password.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 pt-2 space-y-4">
            <ErrorDialog message={error} title="Check your sign-up details" onDismiss={() => setError(null)} />

            {done ? (
              <div className="space-y-4 text-center">
                <div className="p-4 bg-success-bg border border-success-border rounded-lg text-success text-xs font-medium space-y-1">
                  <CheckCircle2 className="w-6 h-6 mx-auto mb-1 text-success" />
                  <p className="font-semibold">Check Your Inbox!</p>
                  <p className="text-foreground-muted leading-relaxed">
                    We've sent a confirmation link to <strong>{email}</strong>. Click it to activate your account, then sign in.
                  </p>
                </div>
                <div className="pt-2 grid grid-cols-1 gap-2">
                  <Button onClick={() => navigate('/auth/sign-in')} className="w-full bg-brand-primary text-white text-xs h-9">
                    Go to Sign In
                  </Button>
                  <Button variant="outline" onClick={() => setDone(false)} className="w-full text-xs h-9">
                    Use a different email
                  </Button>
                </div>
              </div>
            ) : (
              <form noValidate onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground-muted">Full Name</label>
                  <Input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Alex Morgan"
                    required
                    className="text-xs h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground-muted">Email address</label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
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
                    placeholder="At least 8 characters"
                    required
                    className="text-xs h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground-muted">Confirm Password</label>
                  <Input
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="Re-enter your password"
                    required
                    className="text-xs h-10"
                  />
                </div>
                <Button type="submit" loading={loading} className="w-full bg-brand-primary hover:bg-brand-light text-white text-xs h-10 font-semibold cursor-pointer">
                  <UserPlus className="w-4 h-4 mr-1.5" />
                  {loading ? 'Creating Account...' : 'Create Account'}
                </Button>
                <p className="text-center text-xs text-foreground-muted pt-1">
                  Already have an account?{' '}
                  <Link to="/auth/sign-in" className="text-brand-primary font-semibold hover:underline">
                    Sign in
                  </Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      <NoticeDialog
        open={showExists}
        onClose={() => { setShowExists(false); navigate('/auth/sign-in') }}
        variant="info"
        title="Account Already Exists"
        message={<BoldText>An account for <strong>{email}</strong> is already registered. Please sign in with your password or use a magic link instead.</BoldText>}
        buttonLabel="Go to Sign In"
      />
    </div>
  )
}
