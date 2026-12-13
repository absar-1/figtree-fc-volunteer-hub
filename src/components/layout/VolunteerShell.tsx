import React from 'react'
import { AccountMenu, AccountMenuLink } from '@/components/shared/AccountMenu'
import { Logo } from '@/components/shared/Logo'
import { NavLink, Outlet, Link, useNavigate } from 'react-router'
import { Compass, Calendar, Heart, User, ArrowLeftRight, Award } from 'lucide-react'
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
    { to: '/volunteer/skill-badges', label: 'Skill Badges', icon: Award },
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
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-x-3 px-4 sm:px-6 lg:flex-nowrap">
            <Link to="/volunteer" className="flex h-14 min-w-0 items-center gap-2 lg:shrink-0">
              <Logo className="size-10 shrink-0 lg:size-11" />
              <div>
                <span className="font-display font-bold text-xl text-brand-deep tracking-wider uppercase block leading-none">
                  FIGTREE FC
                </span>
                <span className="text-[10px] uppercase font-semibold tracking-widest text-brand-muted block">
                  Volunteer Hub
                </span>
              </div>
            </Link>

            <nav aria-label="Volunteer navigation" className="order-last hidden min-w-0 basis-full grid-cols-5 gap-1 border-t border-border py-1.5 md:grid lg:order-none lg:mr-auto lg:ml-2 lg:flex lg:basis-auto lg:border-0 lg:py-0">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex min-h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-2 text-xs font-semibold transition-colors lg:px-3 ${
                      isActive
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-foreground-muted hover:text-foreground hover:bg-surface-hover'
                    }`
                  }
                >
                  <item.icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>

          {/* Right Header items */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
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
      <nav aria-label="Volunteer navigation" className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-border min-h-[4rem] pb-[env(safe-area-inset-bottom)] px-2 flex items-center justify-around shadow-lg">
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
