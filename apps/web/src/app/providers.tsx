import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useThemeSync } from '@/features/theme/useTheme'

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  useThemeSync()
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}
