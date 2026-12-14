import React, { useCallback, useEffect, useState } from 'react'
import { AccountMenu, AccountMenuLink } from '@/components/shared/AccountMenu'
import { Logo } from '@/components/shared/Logo'
import { NavLink, Outlet, Link, useNavigate } from 'react-router'
import {
  LayoutDashboard,
  ClipboardList,
  UserCheck,
  Grid3x3,
  Repeat,
  Trophy,
  MapPin,
  Calendar,
  Tag,
  Menu,
  X,
  ArrowLeftRight,
  ShieldCheck,
  Award,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useAuth } from '@/features/auth/useAuth'
import { getInitials } from '@/lib/utils'
import { skillsTable } from '@/features/skills/skillRequests'

export function CoordinatorShell() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { profile, role, signOut, isConfigured } = useAuth()
  const [pendingReviews, setPendingReviews] = useState(0)
  const navigate = useNavigate()

  const refreshPendingReviews = useCallback(async (signal?: AbortSignal) => {
    if (!isConfigured || (role !== 'admin' && role !== 'coordinator')) return
    let query = skillsTable('coordinator_volunteer_requests')
      .select('id', { count: 'exact', head: true }).eq('status', 'pending')
    if (signal) query = query.abortSignal(signal)
    const { count, error } = await query
    if (!error && !signal?.aborted) setPendingReviews(count ?? 0)
  }, [isConfigured, role])

  useEffect(() => {
    const controller = new AbortController()
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshPendingReviews(controller.signal)
    }
    refresh()
    const timer = window.setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [refreshPendingReviews])

  const reviewCountLabel = `${pendingReviews} ${pendingReviews === 1 ? 'application' : 'applications'} awaiting review`

  const userName = profile?.full_name || 'Coordinator'
  const userEmail = profile?.email || 'coordinator@figtreefc.com.au'

  const mainNav = [
    { to: '/coordinator', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/coordinator/opportunities', label: 'Opportunities', icon: ClipboardList },
    { to: '/coordinator/volunteers', label: 'Volunteers', icon: UserCheck },
    { to: '/coordinator/skill-badges', label: 'Skills & Approvals', icon: Award, count: pendingReviews },
    { to: '/coordinator/heatmap', label: 'Coverage Heatmap', icon: Grid3x3 },
    { to: '/coordinator/templates', label: 'Recurring Templates', icon: Repeat },
    { to: '/coordinator/recognition', label: 'Volunteer of the Month', icon: Trophy },
  ]

  const configNav = [
    { to: '/coordinator/locations', label: 'Locations', icon: MapPin },
    { to: '/coordinator/seasons', label: 'Seasons', icon: Calendar },
    { to: '/coordinator/categories', label: 'Categories', icon: Tag },
    ...(role === 'admin' ? [{ to: '/coordinator/staff-access', label: 'Staff Access', icon: ShieldCheck }] : []),
  ]

  const handleSignOut = async () => {
    await signOut()
    navigate('/auth/coordinator/sign-in')
  }

  const renderNavLinks = (onClick?: () => void) => (
    <div className="space-y-4">
      <div className="space-y-1">
        <span className="text-[10px] uppercase font-bold text-brand-muted tracking-wider px-3 block mb-1">
          Operations
        </span>
        {mainNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onClick}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-md transition-colors ${
                isActive
                  ? 'bg-white/15 text-white font-semibold'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`
            }
          >
            <item.icon className="w-4 h-4 shrink-0" />
            <span className="min-w-0">{item.label}</span>
            {!!item.count && (
              <span className="ml-auto shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-brand-deep" title={reviewCountLabel}>
                <span aria-hidden="true">{item.count}</span>
                <span className="sr-only">{reviewCountLabel}</span>
              </span>
            )}
          </NavLink>
        ))}
      </div>

      <div className="space-y-1 pt-2 border-t border-white/10">
        <span className="text-[10px] uppercase font-bold text-brand-muted tracking-wider px-3 block mb-1">
          Club Setup
        </span>
        {configNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onClick}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-md transition-colors ${
                isActive
                  ? 'bg-white/15 text-white font-semibold'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`
            }
          >
            <item.icon className="w-4 h-4 shrink-0" />
            <span className="min-w-0">{item.label}</span>
          </NavLink>
        ))}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-background flex font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-brand-deep text-white flex-col shrink-0 border-r border-brand-primary/30 h-screen sticky top-0">
        <div className="p-5 border-b border-white/10 flex items-center justify-between shrink-0">
          <Link to="/coordinator" className="flex items-center gap-2.5">
            <Logo className="w-11 h-11" />
            <div>
              <span className="font-display font-bold text-xl text-white tracking-wider uppercase block leading-none">
                FIGTREE FC
              </span>
              <span className="text-[10px] uppercase font-bold tracking-widest text-brand-muted block">
                Coordinator Console
              </span>
            </div>
          </Link>
        </div>

        <div className="coordinator-nav-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-3">
          {renderNavLinks()}
        </div>

        <div className="p-3 border-t border-white/10 shrink-0">
          <div className="px-2 py-1.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar className="w-7 h-7 border border-white/20 shrink-0">
                <AvatarFallback className="bg-brand-light text-white text-[10px]">
                  {getInitials(userName)}
                </AvatarFallback>
              </Avatar>
              <div className="truncate">
                <p className="text-xs font-medium text-white truncate">{userName}</p>
                <p className="text-[10px] text-white/50 capitalize truncate">{role}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Body */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-border bg-surface px-3 shadow-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              aria-label="Open coordinator navigation"
              aria-expanded={mobileMenuOpen}
              aria-controls={mobileMenuOpen ? 'coordinator-navigation' : undefined}
              onClick={() => setMobileMenuOpen(true)}
              className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-md text-foreground-muted hover:bg-surface-hover hover:text-foreground lg:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <Logo className="size-9 shrink-0" />
              <span className="truncate font-display text-base font-bold uppercase tracking-wider text-brand-deep sm:text-lg">
                FIGTREE FC
              </span>
            </div>
          </div>

          <div className="shrink-0">
            <AccountMenu name={userName} email={userEmail} role={role} onSignOut={handleSignOut}>
              <AccountMenuLink to="/volunteer">
                <ArrowLeftRight aria-hidden="true" /> Switch to Volunteer View
              </AccountMenuLink>
            </AccountMenu>
          </div>
        </header>

        {/* Mobile Slide-out Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
            <nav id="coordinator-navigation" aria-label="Coordinator navigation" className="relative z-10 flex w-64 max-w-[80vw] flex-col bg-brand-deep p-4 text-white shadow-xl">
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
                <div className="flex items-center gap-2">
              <Logo className="w-9 h-9" />
                  <span className="font-display font-bold text-lg text-white uppercase tracking-wider">
                    Figtree FC
                  </span>
                </div>
                <button type="button" aria-label="Close coordinator navigation" onClick={() => setMobileMenuOpen(false)} className="text-white/70 hover:text-white p-1 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="coordinator-nav-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
                {renderNavLinks(() => setMobileMenuOpen(false))}
              </div>
            </nav>
          </div>
        )}

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet context={{ refreshPendingReviews }} />
        </main>
      </div>
    </div>
  )
}
