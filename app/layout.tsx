import type { ReactNode } from 'react'
import './style.css'

export const metadata = {
  title: 'Arrival Window · Mumbai simulator',
  description: 'Synthetic emergency transport coordination exercise',
  referrer: 'no-referrer',
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23123B3A'/%3E%3Cpath stroke='white' stroke-width='3' d='M16 6v20M6 16h20'/%3E%3C/svg%3E"
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
