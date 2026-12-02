import { lazy, Suspense } from 'react'
import { createBrowserRouter, createHashRouter, useLocation, useSearchParams } from 'react-router-dom'
import { HomePage } from '@/pages/HomePage'
import { WorkspacePage } from '@/pages/WorkspacePage'
import { ConverterPage } from '@/pages/ConverterPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { ConvertHubPage } from '@/pages/ConvertHubPage'

const ImportPage = lazy(async () => ({ default: (await import('@/pages/ImportPage')).ImportPage }))

/** /converter is the conversion section: a card grid by default, one focused conversion (?source=pdf), or the Markdown export design view (?mode=export, or when arriving from the editor). */
function ConverterRoute() {
  const [params] = useSearchParams()
  const location = useLocation()
  if (params.get('mode') === 'export' || (location.state as { fromEditor?: boolean } | null)?.fromEditor) return <ConverterPage />
  if (params.get('source')) return <Suspense fallback={<PageSkeleton label="Opening conversion" />}><ImportPage /></Suspense>
  return <ConvertHubPage />
}

// Hash routes let static hosts refresh pages without server-side rewrites.
const createRouter = import.meta.env.PROD ? createHashRouter : createBrowserRouter
export const router = createRouter([
  { path: '/', element: <HomePage /> },
  { path: '/workspace', element: <WorkspacePage /> },
  { path: '/converter', element: <ConverterRoute /> },
  { path: '/import', hydrateFallbackElement: <PageSkeleton label="Opening import" />, lazy: async () => ({ Component: (await import('@/pages/ImportPage')).ImportPage }) },
  { path: '/settings', element: <SettingsPage /> },
])
