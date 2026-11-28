# Development Plan --- Figtree FC Volunteer Hub

## Working method

Build in small phases. Before each phase, inspect the current code and
relevant documentation. At the end, run the build, type checks and
tests. Do not proceed while critical errors remain.

## Phase 0 --- Repository inspection and planning

Tasks: - Inspect the repository and existing files. - Read all Markdown
documentation. - Identify contradictions, missing decisions and
technical risks. - Propose source structure and implementation
sequence. - Do not start feature coding until the plan is approved.

Acceptance: - Agreed architecture and route map. - No unresolved
critical requirement conflicts.

## Phase 1 --- Project foundation and visual prototypes

Tasks: - Set up React, TypeScript and Vite if not already present. -
Configure Tailwind and shadcn/ui. - Establish design tokens, fonts and
Lucide icons. - Create responsive app shells. - Build a volunteer
Explore prototype and coordinator Dashboard prototype using fictional
sample data. - Review at mobile and desktop widths.

Acceptance: - Both experiences look distinct but share one design
system. - No generic uncustomised template appearance. - Navigation and
key interactions are demonstrable.

## Phase 2 --- Supabase and authentication

Tasks: - Configure Supabase client and environment variables. - Create
migrations for core tables. - Configure email sign-in. - Create profile
provisioning flow. - Implement role-aware routing. - Add and test RLS
policies.

Acceptance: - Volunteer can sign in and sign out. - Public registration
cannot grant elevated roles. - Unauthorised users cannot access
coordinator actions. - No secret key appears in browser code.

## Phase 3 --- Opportunity browsing and details

Tasks: - Build opportunity list, search and filters. - Build opportunity
details. - Support Job and Duty presentation differences. - Add loading,
empty and error states.

Acceptance: - Volunteers can find and understand an opportunity. - Job
due dates and Duty time windows display correctly. - Filters work on
mobile.

## Phase 4 --- Claiming and My Shifts

Tasks: - Implement transactional claim and unclaim operations. - Enforce
capacity, duplicate-claim and Duty overlap rules. - Build My Shifts. -
Add confirmation and error feedback.

Acceptance: - Capacity cannot be exceeded, including concurrent
claims. - Duplicate claims are prevented. - Overlapping Duties are
rejected. - Volunteer can see and manage their own commitments.

## Phase 5 --- Coordinator opportunity management

Tasks: - Create/edit/cancel/complete opportunities. - Build roster
details and volunteer assignment view. - Show understaffed, full and
open states. - Add filters and search.

Acceptance: - Coordinator can manage opportunities. - Volunteer cannot
access coordinator management. - Dashboard identifies staffing gaps
accurately.

## Phase 6 --- Club configuration and recurring templates

Tasks: - Manage locations and seasons. - Create recurring templates. -
Generate dated opportunities idempotently. - Allow individual generated
instances to be edited or cancelled.

Acceptance: - Re-running generation does not duplicate opportunities. -
Existing claims are not silently overwritten. - Timezone handling is
documented and tested.

## Phase 7 --- Finishing features

Tasks: - Add volunteer interests (not qualification badges). - Add CSV
roster export. - Add reliable email notifications only if provider
configuration is available. - Improve empty, error and loading states. -
Add accessibility refinements.

Acceptance: - Interests are clearly described as preferences. - Exports
contain only necessary fields. - Optional notifications fail gracefully
if not configured.

## Phase 8 --- Testing, security and polish

Tasks: - Run the complete testing checklist. - Test RLS policies with
different roles. - Test claim concurrency and boundary cases. - Test
mobile, tablet and desktop layouts. - Check keyboard navigation and
contrast. - Remove debug code and unused dependencies.

Acceptance: - Critical workflows pass. - No known critical security
issue. - Build and tests pass.

## Phase 9 --- Deployment and handover

Tasks: - Configure production environment. - Apply migrations to
production. - Deploy frontend. - Verify authentication redirect URLs and
email configuration. - Prepare demo accounts/data. - Complete README and
deployment documentation. - Document costs, limitations, backup and data
export.

Acceptance: - Live demo works. - A fresh developer can run the
project. - Club handover steps are clear.
