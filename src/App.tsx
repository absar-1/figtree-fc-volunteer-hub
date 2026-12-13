import React, { lazy, Suspense } from 'react'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router'
import { AuthProvider } from '@/features/auth/AuthContext'
import { useAuth } from '@/features/auth/useAuth'
import { RoleGuard } from '@/features/auth/RoleGuard'

// Layouts
import { VolunteerShell } from '@/components/layout/VolunteerShell'
import { CoordinatorShell } from '@/components/layout/CoordinatorShell'

// Volunteer Pages
const ExplorePage = lazy(() => import('@/app/routes/volunteer/ExplorePage').then((module) => ({ default: module.ExplorePage })))
const OpportunityDetailPage = lazy(() => import('@/app/routes/volunteer/OpportunityDetailPage').then((module) => ({ default: module.OpportunityDetailPage })))
const MyShiftsPage = lazy(() => import('@/app/routes/volunteer/MyShiftsPage').then((module) => ({ default: module.MyShiftsPage })))
const InterestsPage = lazy(() => import('@/app/routes/volunteer/InterestsPage').then((module) => ({ default: module.InterestsPage })))
const ProfilePage = lazy(() => import('@/app/routes/volunteer/ProfilePage').then((module) => ({ default: module.ProfilePage })))
const SkillBadgesPage = lazy(() => import('@/app/routes/volunteer/SkillBadgesPage').then((module) => ({ default: module.SkillBadgesPage })))

// Coordinator Pages
const DashboardPage = lazy(() => import('@/app/routes/coordinator/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const OpportunityListPage = lazy(() => import('@/app/routes/coordinator/OpportunityListPage').then((module) => ({ default: module.OpportunityListPage })))
const CoordinatorOpportunityDetailPage = lazy(() => import('@/app/routes/coordinator/OpportunityDetailPage').then((module) => ({ default: module.CoordinatorOpportunityDetailPage })))
const OpportunityCreatePage = lazy(() => import('@/app/routes/coordinator/OpportunityCreatePage').then((module) => ({ default: module.OpportunityCreatePage })))
const OpportunityEditPage = lazy(() => import('@/app/routes/coordinator/OpportunityEditPage').then((module) => ({ default: module.OpportunityEditPage })))
const VolunteerListPage = lazy(() => import('@/app/routes/coordinator/VolunteerListPage').then((module) => ({ default: module.VolunteerListPage })))
const HeatmapPage = lazy(() => import('@/app/routes/coordinator/HeatmapPage').then((module) => ({ default: module.HeatmapPage })))
const TemplatesPage = lazy(() => import('@/app/routes/coordinator/TemplatesPage').then((module) => ({ default: module.TemplatesPage })))
const RecognitionPage = lazy(() => import('@/app/routes/coordinator/RecognitionPage').then((module) => ({ default: module.RecognitionPage })))
const LocationsPage = lazy(() => import('@/app/routes/coordinator/LocationsPage').then((module) => ({ default: module.LocationsPage })))
const SeasonsPage = lazy(() => import('@/app/routes/coordinator/SeasonsPage').then((module) => ({ default: module.SeasonsPage })))
const CategoriesPage = lazy(() => import('@/app/routes/coordinator/CategoriesPage').then((module) => ({ default: module.CategoriesPage })))
const StaffAccessPage = lazy(() => import('@/app/routes/coordinator/StaffAccessPage').then((module) => ({ default: module.StaffAccessPage })))
const CoordinatorSkillBadgesPage = lazy(() => import('@/app/routes/coordinator/SkillBadgesPage').then((module) => ({ default: module.CoordinatorSkillBadgesPage })))

// Auth Pages
const SignInPage = lazy(() => import('@/app/routes/auth/SignInPage').then((module) => ({ default: module.SignInPage })))
const SignUpPage = lazy(() => import('@/app/routes/auth/SignUpPage').then((module) => ({ default: module.SignUpPage })))
const AuthCallback = lazy(() => import('@/app/routes/auth/AuthCallback').then((module) => ({ default: module.AuthCallback })))
const UnauthorizedPage = lazy(() => import('@/app/routes/auth/UnauthorizedPage').then((module) => ({ default: module.UnauthorizedPage })))
const UnsubscribePage = lazy(() => import('@/app/routes/auth/UnsubscribePage').then((module) => ({ default: module.UnsubscribePage })))

function PortalHome() {
  const { isConfigured, isLoading, session, role } = useAuth()
  if (isLoading) return <FootballLoader label="Opening your portal…" className="min-h-screen" />
  if (isConfigured && !session) return <Navigate to="/auth/sign-in" replace />
  return <Navigate to={role === 'volunteer' ? '/volunteer' : '/coordinator'} replace />
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<FootballLoader label="Loading page…" className="min-h-screen" />}>
          <Routes>
            {/* Public Authentication routes */}
            <Route path="/auth/sign-in" element={<SignInPage key="volunteer" />} />
            <Route path="/auth/coordinator/sign-in" element={<SignInPage key="coordinator" coordinator />} />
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
              <Route path="skill-badges" element={<SkillBadgesPage />} />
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
              <Route path="skill-badges" element={<CoordinatorSkillBadgesPage />} />
              <Route path="staff-access" element={
                <RoleGuard allowedRoles={['admin']} redirectTo="/auth/unauthorized">
                  <StaffAccessPage />
                </RoleGuard>
              } />
            </Route>

            <Route path="/" element={<PortalHome />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
