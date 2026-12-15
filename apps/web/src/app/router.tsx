import { createBrowserRouter } from 'react-router'
import { HomePage } from '@/pages/HomePage'
import { LoginPage } from '@/pages/LoginPage'
import { MePage } from '@/pages/MePage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { PartsPage } from '@/pages/staff/PartsPage'
import { StaffMenuPage } from '@/pages/staff/StaffMenuPage'
import { SignupPage } from '@/pages/SignupPage'
import { AppShell } from './AppShell'
import { RequireAuth } from './RequireAuth'
import { RequireStaff } from './RequireStaff'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/signup', element: <SignupPage /> },
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/schedule', element: <PlaceholderPage title="일정" /> },
          { path: '/attendance', element: <PlaceholderPage title="출석" /> },
          { path: '/scores', element: <PlaceholderPage title="악보" /> },
          { path: '/me', element: <MePage /> },
          {
            element: <RequireStaff />,
            children: [
              { path: '/staff', element: <StaffMenuPage /> },
              { path: '/staff/approvals', element: <PlaceholderPage title="가입 승인" /> },
              { path: '/staff/members', element: <PlaceholderPage title="단원 목록" /> },
              { path: '/staff/members/new', element: <PlaceholderPage title="단원 등록" /> },
              { path: '/staff/parts', element: <PartsPage /> },
              { path: '/staff/rules', element: <PlaceholderPage title="출석 규칙" /> },
            ],
          },
        ],
      },
    ],
  },
])
