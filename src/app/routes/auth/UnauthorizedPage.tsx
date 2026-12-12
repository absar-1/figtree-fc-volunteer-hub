import React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'
import { ErrorDialog } from '@/components/shared/ErrorDialog'

export function UnauthorizedPage() {
  const { role } = useAuth()

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <ErrorDialog title="Access restricted"
        message={`Your current role is ${role}. Ask a club administrator if you need access to this area.`} />
      <Card className="max-w-md w-full bg-surface border-border shadow-sm text-center">
        <CardHeader className="p-6 pb-2 space-y-2">
          <CardTitle className="text-xl font-bold text-foreground">Figtree FC Volunteer Hub</CardTitle>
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
