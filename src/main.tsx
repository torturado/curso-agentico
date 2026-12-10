import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { HomePage } from '@/app/HomePage'
import { Layout } from '@/app/Layout'
import { ModulePage } from '@/app/ModulePage'
import { NotFoundPage } from '@/app/NotFoundPage'
import { TooltipProvider } from '@/components/ui/tooltip'
import { applyStoredTheme } from '@/app/theme'
import './index.css'

applyStoredTheme()

// Hash routing keeps every URL working on any static host without rewrite rules.
const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'modulo/:slug', element: <ModulePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

const root = document.getElementById('root')
if (!root) {
  throw new Error('index.html no tiene un elemento #root.')
}

createRoot(root).render(
  <StrictMode>
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>
  </StrictMode>,
)
