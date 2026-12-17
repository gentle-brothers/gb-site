import { createBrowserRouter } from 'react-router'
import { AttendanceRequestsPage } from '@/pages/AttendanceRequestsPage'
import { PromotionsPage } from '@/pages/PromotionsPage'
import { AttendancePage } from '@/pages/AttendancePage'
import { HomePage } from '@/pages/HomePage'
import { LoginPage } from '@/pages/LoginPage'
import { InviteCodePage } from '@/pages/InviteCodePage'
import { InviteInfoPage } from '@/pages/InviteInfoPage'
import { MePage } from '@/pages/MePage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { ApprovalsPage } from '@/pages/staff/ApprovalsPage'
import { ConcertsPage } from '@/pages/staff/ConcertsPage'
import { VenuesPage } from '@/pages/staff/VenuesPage'
import { PartGroupsPage } from '@/pages/staff/PartGroupsPage'
import { BulkEventPage } from '@/pages/BulkEventPage'
import { EventAttendancePage } from '@/pages/EventAttendancePage'
import { EventDetailPage } from '@/pages/EventDetailPage'
import { EventFormPage } from '@/pages/EventFormPage'
import { SchedulePage } from '@/pages/SchedulePage'
import { RulesPage } from '@/pages/staff/RulesPage'
import { MembersPage } from '@/pages/staff/MembersPage'
import { MemberNewPage } from '@/pages/staff/MemberNewPage'
import { InvitesPage } from '@/pages/staff/InvitesPage'
import { PartsPage } from '@/pages/staff/PartsPage'
import { StaffMenuPage } from '@/pages/staff/StaffMenuPage'
import { PrivacyPage } from '@/pages/PrivacyPage'
import { SignupPage } from '@/pages/SignupPage'
import { SignupStatusPage } from '@/pages/SignupStatusPage'
import { AppShell } from './AppShell'
import { RequireAuth } from './RequireAuth'
import { RequireRegular } from './RequireRegular'
import { RequireStaff } from './RequireStaff'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/privacy', element: <PrivacyPage /> },
  { path: '/invite', element: <InviteCodePage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/invite/info', element: <InviteInfoPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/signup/status', element: <SignupStatusPage /> },
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/schedule', element: <SchedulePage /> },
          { path: '/schedule/new', element: <EventFormPage /> },
          { path: '/schedule/bulk', element: <BulkEventPage /> },
          { path: '/schedule/:id', element: <EventDetailPage /> },
          { path: '/schedule/:id/edit', element: <EventFormPage /> },
          { path: '/schedule/:id/attendance', element: <EventAttendancePage /> },
          { path: '/attendance', element: <AttendancePage /> },
          {
            element: <RequireRegular />,
            children: [{ path: '/scores', element: <PlaceholderPage title="악보" /> }],
          },
          { path: '/me', element: <MePage /> },
          // 운영진과 파트장. 권한은 API가 검사한다.
          { path: '/attendance-requests', element: <AttendanceRequestsPage /> },
          {
            element: <RequireStaff />,
            children: [
              { path: '/staff', element: <StaffMenuPage /> },
              { path: '/staff/invites', element: <InvitesPage /> },
              { path: '/staff/promotions', element: <PromotionsPage /> },
              { path: '/staff/approvals', element: <ApprovalsPage /> },
              { path: '/staff/approvals/:id', element: <ApprovalsPage /> },
              { path: '/staff/members', element: <MembersPage /> },
              { path: '/staff/members/new', element: <MemberNewPage /> },
              { path: '/staff/members/:id', element: <MembersPage /> },
              { path: '/staff/parts', element: <PartsPage /> },
              { path: '/staff/rules', element: <RulesPage /> },
              { path: '/staff/venues', element: <VenuesPage /> },
              { path: '/staff/part-groups', element: <PartGroupsPage /> },
              { path: '/staff/concerts', element: <ConcertsPage /> },
            ],
          },
        ],
      },
    ],
  },
])
