import React from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ShieldAlert, ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'

export function UnauthorizedPage() {
  const { role } = useAuth()

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <Card className="max-w-md w-full bg-surface border-border shadow-sm text-center">
        <CardHeader className="p-6 pb-2 space-y-2">
          <div className="w-12 h-12 rounded-full bg-error-bg text-error flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <CardTitle className="text-xl font-bold text-foreground">Access Restricted</CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            You do not have permission to access this area. Your current role is <strong>{role}</strong>.
            Coordinator and Administrator actions require elevated privileges assigned by club admins.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 pt-4 flex flex-col gap-2">
          <Button asChild className="bg-brand-primary text-white text-xs h-9">
            <Link to="/volunteer">
              <ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Return to Volunteer Portal
            </Link>
          </Button>
          <Button asChild variant="outline" className="text-xs h-9">
            <Link to="/auth/sign-in">Switch Account / Sign In</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
