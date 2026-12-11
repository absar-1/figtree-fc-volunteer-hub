import React from 'react'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from './useAuth'
import type { UserRole } from '@/types'

interface RoleGuardProps {
  children: React.ReactNode
  allowedRoles: UserRole[]
  redirectTo?: string
}

export function RoleGuard({ children, allowedRoles, redirectTo }: RoleGuardProps) {
  const { role, isLoading, session, isConfigured, sessionExpired } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <FootballLoader label="Verifying authorization…" />
      </div>
    )
  }

  // If live Supabase auth is configured, enforce active session
  if (isConfigured && !session) {
    const signInPath = location.pathname.startsWith('/coordinator')
      ? '/auth/coordinator/sign-in'
      : '/auth/sign-in'
    return <Navigate to={signInPath} state={{ from: location, sessionExpired }} replace />
  }

  // Enforce role-based access
  if (!allowedRoles.includes(role)) {
    // If coordinator/admin route accessed by volunteer, redirect to unauthorized warning or default view
    const fallbackPath = redirectTo || (role === 'volunteer' ? '/volunteer' : '/coordinator')
    return <Navigate to={fallbackPath} replace />
  }

  return <>{children}</>
}
