import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router'
import { AuthProvider } from '@/features/auth/AuthContext'
import { RoleGuard } from '@/features/auth/RoleGuard'

// Layouts
import { VolunteerShell } from '@/components/layout/VolunteerShell'
import { CoordinatorShell } from '@/components/layout/CoordinatorShell'

// Volunteer Pages
import { ExplorePage } from '@/app/routes/volunteer/ExplorePage'
import { OpportunityDetailPage } from '@/app/routes/volunteer/OpportunityDetailPage'
import { MyShiftsPage } from '@/app/routes/volunteer/MyShiftsPage'
import { InterestsPage } from '@/app/routes/volunteer/InterestsPage'
import { ProfilePage } from '@/app/routes/volunteer/ProfilePage'

// Coordinator Pages
import { DashboardPage } from '@/app/routes/coordinator/DashboardPage'
import { OpportunityListPage } from '@/app/routes/coordinator/OpportunityListPage'
import { CoordinatorOpportunityDetailPage } from '@/app/routes/coordinator/OpportunityDetailPage'
import { OpportunityCreatePage } from '@/app/routes/coordinator/OpportunityCreatePage'
import { OpportunityEditPage } from '@/app/routes/coordinator/OpportunityEditPage'
import { VolunteerListPage } from '@/app/routes/coordinator/VolunteerListPage'
import { HeatmapPage } from '@/app/routes/coordinator/HeatmapPage'
import { TemplatesPage } from '@/app/routes/coordinator/TemplatesPage'
import { RecognitionPage } from '@/app/routes/coordinator/RecognitionPage'
import { LocationsPage } from '@/app/routes/coordinator/LocationsPage'
import { SeasonsPage } from '@/app/routes/coordinator/SeasonsPage'
import { CategoriesPage } from '@/app/routes/coordinator/CategoriesPage'

// Auth Pages
import { SignInPage } from '@/app/routes/auth/SignInPage'
import { SignUpPage } from '@/app/routes/auth/SignUpPage'
import { AuthCallback } from '@/app/routes/auth/AuthCallback'
import { UnauthorizedPage } from '@/app/routes/auth/UnauthorizedPage'
import { UnsubscribePage } from '@/app/routes/auth/UnsubscribePage'

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Authentication routes */}
          <Route path="/auth/sign-in" element={<SignInPage />} />
          <Route path="/auth/coordinator/sign-in" element={<SignInPage coordinator />} />
          <Route path="/auth/sign-up" element={<SignUpPage />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/auth/unauthorized" element={<UnauthorizedPage />} />
          <Route path="/auth/unsubscribe" element={<UnsubscribePage />} />

          {/* Volunteer portal routes - Protected for Volunteers, Coordinators, and Admins */}
          <Route
            path="/volunteer"
            element={
              <RoleGuard allowedRoles={['volunteer', 'coordinator', 'admin']}>
                <VolunteerShell />
              </RoleGuard>
            }
          >
            <Route index element={<ExplorePage />} />
            <Route path="opportunity/:id" element={<OpportunityDetailPage />} />
            <Route path="my-shifts" element={<MyShiftsPage />} />
            <Route path="interests" element={<InterestsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          {/* Coordinator console routes - Protected strictly for Coordinators and Admins */}
          <Route
            path="/coordinator"
            element={
              <RoleGuard
                allowedRoles={['coordinator', 'admin']}
                redirectTo="/auth/unauthorized"
              >
                <CoordinatorShell />
              </RoleGuard>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="opportunities" element={<OpportunityListPage />} />
            <Route path="opportunities/new" element={<OpportunityCreatePage />} />
            <Route path="opportunities/:id" element={<CoordinatorOpportunityDetailPage />} />
            <Route path="opportunities/:id/edit" element={<OpportunityEditPage />} />
            <Route path="volunteers" element={<VolunteerListPage />} />
            <Route path="heatmap" element={<HeatmapPage />} />
            <Route path="templates" element={<TemplatesPage />} />
            <Route path="recognition" element={<RecognitionPage />} />
            <Route path="locations" element={<LocationsPage />} />
            <Route path="seasons" element={<SeasonsPage />} />
            <Route path="categories" element={<CategoriesPage />} />
          </Route>

          {/* Root redirect to volunteer portal */}
          <Route path="/" element={<Navigate to="/volunteer" replace />} />
          <Route path="*" element={<Navigate to="/volunteer" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
