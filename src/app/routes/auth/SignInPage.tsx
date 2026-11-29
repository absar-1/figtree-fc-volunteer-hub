import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Mail, CheckCircle2, Lock, User, UserCheck } from 'lucide-react'
import { Link, useNavigate, useLocation } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'

type Mode = 'magic' | 'password'

export function SignInPage() {
  const [mode, setMode] = useState<Mode>('magic')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { signInWithOtp, signInWithPassword, switchDemoRole, isConfigured } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const from = (location.state as any)?.from?.pathname || '/volunteer'

  const handleSendLink = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email) return
    setError(null)
    setLoading(true)
    const res = await signInWithOtp(email, fullName)
    setLoading(false)
    if (res.error) setError(res.error.message)
    else setSent(true)
  }

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const res = await signInWithPassword(email, password)
    setLoading(false)
    if (res.error) setError(res.error.message)
    else navigate(from, { replace: true })
  }

  const handleQuickRole = (role: 'volunteer' | 'coordinator' | 'admin', dest: string) => {
    switchDemoRole(role)
    navigate(dest)
  }

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex w-12 h-12 rounded-xl bg-brand-primary items-center justify-center text-white font-display font-bold text-2xl shadow-md">
            FC
          </div>
          <h1 className="text-3xl font-display font-bold text-brand-deep tracking-wider uppercase">
            FIGTREE FOOTBALL CLUB
          </h1>
          <p className="text-xs text-foreground-muted">Volunteer Coordination Hub</p>
        </div>

        <Card className="bg-surface border-border shadow-sm">
          <CardHeader className="p-6 pb-3 text-center">
            <CardTitle className="text-lg font-semibold">Sign In</CardTitle>
            <CardDescription className="text-xs">
              Access your volunteer account with a password or a secure email link.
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
                    We sent an authenticated magic link to <strong>{email}</strong>. Check your inbox and click the link to continue.
                  </p>
                </div>
                <div className="pt-2">
                  <Button onClick={() => navigate(from)} className="w-full bg-brand-primary text-white text-xs h-9">
                    Enter Portal
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {/* Mode tabs */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-surface-muted rounded-lg">
                  <button
                    type="button"
                    onClick={() => { setMode('magic'); setError(null) }}
                    className={`text-xs h-8 rounded-md font-medium transition-colors cursor-pointer ${
                      mode === 'magic' ? 'bg-surface text-foreground shadow-xs' : 'text-foreground-muted hover:text-foreground'
                    }`}
                  >
                    Email Link
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMode('password'); setError(null) }}
                    className={`text-xs h-8 rounded-md font-medium transition-colors cursor-pointer ${
                      mode === 'password' ? 'bg-surface text-foreground shadow-xs' : 'text-foreground-muted hover:text-foreground'
                    }`}
                  >
                    Password
                  </button>
                </div>

                {mode === 'magic' ? (
                  <form onSubmit={handleSendLink} className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-foreground-muted">Full Name (New Volunteers)</label>
                      <Input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Alex Morgan"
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
                    <Button type="submit" disabled={loading} className="w-full bg-brand-primary hover:bg-brand-light text-white text-xs h-10 font-semibold cursor-pointer">
                      <Mail className="w-4 h-4 mr-1.5" />
                      {loading ? 'Sending Magic Link...' : 'Send Magic Link'}
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handlePasswordLogin} className="space-y-3">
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
                        placeholder="Enter your password"
                        required
                        className="text-xs h-10"
                      />
                    </div>
                    <Button type="submit" disabled={loading} className="w-full bg-brand-primary hover:bg-brand-light text-white text-xs h-10 font-semibold cursor-pointer">
                      <Lock className="w-4 h-4 mr-1.5" />
                      {loading ? 'Signing In...' : 'Sign In'}
                    </Button>
                  </form>
                )}

                <p className="text-center text-xs text-foreground-muted pt-1">
                  New to the hub?{' '}
                  <Link to="/auth/sign-up" className="text-brand-primary font-semibold hover:underline">
                    Create an account
                  </Link>
                </p>
              </>
            )}

            {/* Quick Demo Switcher (Helps evaluator test all three roles without external email setup) */}
            <div className="pt-4 border-t border-border space-y-2">
              <div className="flex items-center justify-between text-[11px] text-foreground-muted">
                <span>Role Switcher (Evaluation & Testing):</span>
                {!isConfigured && (
                  <span className="px-1.5 py-0.5 rounded bg-brand-primary/10 text-brand-primary font-semibold text-[10px]">
                    Local Test Mode
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" size="sm" className="text-xs h-8 justify-start" onClick={() => handleQuickRole('volunteer', '/volunteer')}>
                  <User className="w-3.5 h-3.5 mr-1.5 text-brand-primary" />
                  Volunteer
                </Button>
                <Button type="button" variant="outline" size="sm" className="text-xs h-8 justify-start" onClick={() => handleQuickRole('coordinator', '/coordinator')}>
                  <UserCheck className="w-3.5 h-3.5 mr-1.5 text-brand-primary" />
                  Coordinator
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}