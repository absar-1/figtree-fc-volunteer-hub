import React, { useState } from 'react'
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
  LogOut,
  ArrowLeftRight,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/features/auth/useAuth'
import { getInitials } from '@/lib/utils'

export function CoordinatorShell() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { profile, role, signOut } = useAuth()
  const navigate = useNavigate()

  const userName = profile?.full_name || 'Coordinator'
  const userEmail = profile?.email || 'coordinator@figtreefc.com.au'

  const mainNav = [
    { to: '/coordinator', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/coordinator/opportunities', label: 'Opportunities', icon: ClipboardList },
    { to: '/coordinator/volunteers', label: 'Volunteers', icon: UserCheck },
    { to: '/coordinator/heatmap', label: 'Coverage Heatmap', icon: Grid3x3 },
    { to: '/coordinator/templates', label: 'Recurring Templates', icon: Repeat },
    { to: '/coordinator/recognition', label: 'Recognition', icon: Trophy },
  ]

  const configNav = [
    { to: '/coordinator/locations', label: 'Locations', icon: MapPin },
    { to: '/coordinator/seasons', label: 'Seasons', icon: Calendar },
    { to: '/coordinator/categories', label: 'Categories', icon: Tag },
  ]

  const handleSignOut = async () => {
    await signOut()
    navigate('/auth/sign-in')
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
            <span>{item.label}</span>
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
            <span>{item.label}</span>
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
            <div className="w-8 h-8 rounded bg-brand-light flex items-center justify-center text-white font-display font-bold text-xl">
              FC
            </div>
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

        <div className="flex-1 p-3 overflow-y-auto">
          {renderNavLinks()}
        </div>

        <div className="p-3 border-t border-white/10 shrink-0">
          <div className="flex items-center justify-between px-2 py-1.5">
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
            <Link to="/volunteer" title="Switch to Volunteer View" className="text-white/60 hover:text-white p-1 shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Body */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 bg-surface border-b border-border h-14 flex items-center justify-between px-4 sm:px-6 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-foreground-muted hover:text-foreground hover:bg-surface-hover cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-brand-primary flex items-center justify-center text-white font-display font-bold text-lg">
                FC
              </div>
              <span className="font-display font-bold text-lg text-brand-deep tracking-wider uppercase">
                FIGTREE FC
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button asChild variant="outline" size="sm" className="text-xs h-8">
              <Link to="/volunteer">
                <ArrowLeftRight className="w-3.5 h-3.5 mr-1.5" />
                Volunteer View
              </Link>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 outline-none cursor-pointer" aria-label="Open account menu">
                  <Avatar className="w-8 h-8 border border-border">
                    <AvatarFallback className="bg-brand-primary text-white text-xs">
                      {getInitials(userName)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden sm:inline text-xs font-medium text-foreground">
                    {userName}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-xs font-semibold">{userName}</p>
                  <p className="text-[11px] text-foreground-muted capitalize">Role: {role}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/volunteer" className="w-full text-xs cursor-pointer">
                    <ArrowLeftRight className="w-3.5 h-3.5 mr-2" /> Switch to Volunteer View
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  className="w-full text-xs text-error cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 mr-2" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Mobile Slide-out Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative w-64 max-w-[80vw] bg-brand-deep text-white p-4 flex flex-col z-10 shadow-xl">
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded bg-brand-light flex items-center justify-center text-white font-display font-bold text-lg">
                    FC
                  </div>
                  <span className="font-display font-bold text-lg text-white uppercase tracking-wider">
                    Figtree FC
                  </span>
                </div>
                <button onClick={() => setMobileMenuOpen(false)} className="text-white/70 hover:text-white p-1 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto">
                {renderNavLinks(() => setMobileMenuOpen(false))}
              </div>
            </div>
          </div>
        )}

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
