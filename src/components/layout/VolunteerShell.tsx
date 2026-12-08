import React from 'react'
import { AccountMenu, AccountMenuLink } from '@/components/shared/AccountMenu'
import { Logo } from '@/components/shared/Logo'
import { NavLink, Outlet, Link, useNavigate } from 'react-router'
import { Compass, Calendar, Heart, User, ArrowLeftRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/features/auth/useAuth'
import { useVolunteerRecognition } from '@/features/recognition/useVolunteerRecognition'

export function VolunteerShell() {
  const { profile, role, signOut } = useAuth()
  const navigate = useNavigate()
  const recognition = useVolunteerRecognition()

  const userName = profile?.full_name || 'Volunteer'
  const userEmail = profile?.email || 'volunteer@figtreefc.com.au'
  const isElevated = role === 'coordinator' || role === 'admin'

  const navItems = [
    { to: '/volunteer', label: 'Explore', icon: Compass, end: true },
    { to: '/volunteer/my-shifts', label: 'My Shifts', icon: Calendar },
    { to: '/volunteer/interests', label: 'Interests', icon: Heart },
    { to: '/volunteer/profile', label: 'Profile', icon: User },
  ]

  const handleSignOut = async () => {
    await signOut()
    navigate('/auth/sign-in')
  }

  return (
    <div className="min-h-screen bg-background flex flex-col font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-surface border-b border-border shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link to="/volunteer" className="flex items-center gap-2">
              <Logo className="w-11 h-11" />
              <div>
                <span className="font-display font-bold text-xl text-brand-deep tracking-wider uppercase block leading-none">
                  FIGTREE FC
                </span>
                <span className="text-[10px] uppercase font-semibold tracking-widest text-brand-muted block">
                  Volunteer Hub
                </span>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1 ml-4">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      isActive
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-foreground-muted hover:text-foreground hover:bg-surface-hover'
                    }`
                  }
                >
                  <item.icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Right Header items */}
          <div className="flex items-center gap-3">
            {isElevated ? (
              <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex text-xs h-8 border-border">
                <Link to="/coordinator">
                  <ArrowLeftRight className="w-3 h-3 mr-1.5" />
                  Coordinator Console
                </Link>
              </Button>
            ) : (
              <Badge variant="outline" className="hidden sm:inline-flex text-[10px] text-foreground-muted font-normal">
                Volunteer Access
              </Badge>
            )}

            <AccountMenu name={userName} email={userEmail} role={role}
              sessions={recognition.data?.completed_sessions} onSignOut={handleSignOut}>
              <AccountMenuLink to="/volunteer/profile">
                <User aria-hidden="true" /> Profile & Settings
              </AccountMenuLink>
              {isElevated && (
                <AccountMenuLink to="/coordinator">
                  <ArrowLeftRight aria-hidden="true" /> Coordinator Console
                </AccountMenuLink>
              )}
            </AccountMenu>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12">
        <Outlet context={recognition} />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-border min-h-[4rem] pb-[env(safe-area-inset-bottom)] px-2 flex items-center justify-around shadow-lg">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center flex-1 py-1 text-[11px] font-medium transition-colors ${
                isActive ? 'text-brand-primary font-semibold' : 'text-foreground-muted'
              }`
            }
          >
            <item.icon className="w-5 h-5 mb-0.5" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
