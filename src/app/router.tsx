import { createBrowserRouter, createHashRouter } from 'react-router-dom'
import { HomePage } from '@/pages/HomePage'
import { WorkspacePage } from '@/pages/WorkspacePage'
import { ConverterPage } from '@/pages/ConverterPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { PageSkeleton } from '@/components/common/PageSkeleton'

// Hash routes let static hosts refresh pages without server-side rewrites.
const createRouter = import.meta.env.PROD ? createHashRouter : createBrowserRouter
export const router = createRouter([
  { path: '/', element: <HomePage /> },
  { path: '/workspace', element: <WorkspacePage /> },
  { path: '/converter', element: <ConverterPage /> },
  { path: '/import', hydrateFallbackElement: <PageSkeleton label="Opening import" />, lazy: async () => ({ Component: (await import('@/pages/ImportPage')).ImportPage }) },
  { path: '/settings', element: <SettingsPage /> },
])
