import React from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from './useAuth'
import type { UserRole } from '@/types'

interface RoleGuardProps {
  children: React.ReactNode
  allowedRoles: UserRole[]
  redirectTo?: string
}

export function RoleGuard({ children, allowedRoles, redirectTo }: RoleGuardProps) {
  const { role, isLoading, session, isConfigured } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="w-8 h-8 rounded-full border-2 border-brand-primary border-t-transparent animate-spin mb-3" />
        <p className="text-xs text-foreground-muted font-medium">Verifying authorization...</p>
      </div>
    )
  }

  // If live Supabase auth is configured, enforce active session
  if (isConfigured && !session) {
    const signInPath = location.pathname.startsWith('/coordinator')
      ? '/auth/coordinator/sign-in'
      : '/auth/sign-in'
    return <Navigate to={signInPath} state={{ from: location }} replace />
  }

  // Enforce role-based access
  if (!allowedRoles.includes(role)) {
    // If coordinator/admin route accessed by volunteer, redirect to unauthorized warning or default view
    const fallbackPath = redirectTo || (role === 'volunteer' ? '/volunteer' : '/coordinator')
    return <Navigate to={fallbackPath} replace />
  }

  return <>{children}</>
}
