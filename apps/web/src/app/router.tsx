import { createBrowserRouter, Navigate } from 'react-router'
import { AttendanceRequestsPage } from '@/pages/AttendanceRequestsPage'
import { PromotionsPage } from '@/pages/PromotionsPage'
import { AttendancePage } from '@/pages/AttendancePage'
import { HomePage } from '@/pages/HomePage'
import { LoginPage } from '@/pages/LoginPage'
import { InviteCodePage } from '@/pages/InviteCodePage'
import { InviteInfoPage } from '@/pages/InviteInfoPage'
import { MePage } from '@/pages/MePage'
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
import { InvitesPage } from '@/pages/staff/InvitesPage'
import { PartsPage } from '@/pages/staff/PartsPage'
import { StaffMenuPage } from '@/pages/staff/StaffMenuPage'
import { BoardIndex, BoardScoresPage, PostFormPage, PostReadsPage, PostsPage } from '@/pages/BoardPages'
import { PrivacyPage } from '@/pages/PrivacyPage'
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
          { path: '/scores', element: <Navigate to="/board/scores" replace /> },
          { path: '/board', element: <BoardIndex /> },
          { path: '/board/posts', element: <PostsPage /> },
          { path: '/board/posts/new', element: <PostFormPage /> },
          { path: '/board/posts/:id', element: <PostsPage /> },
          { path: '/board/posts/:id/reads', element: <PostReadsPage /> },
          { path: '/board/posts/:id/edit', element: <PostFormPage /> },
          {
            element: <RequireRegular />,
            children: [{ path: '/board/scores', element: <BoardScoresPage /> }],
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
              { path: '/staff/members', element: <MembersPage /> },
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
