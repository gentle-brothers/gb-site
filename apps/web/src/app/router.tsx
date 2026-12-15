import { createBrowserRouter } from 'react-router'
import { HomePage } from '@/pages/HomePage'
import { LoginPage } from '@/pages/LoginPage'
import { MePage } from '@/pages/MePage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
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
              { path: '/staff', element: <PlaceholderPage title="관리" /> },
            ],
          },
        ],
      },
    ],
  },
])
