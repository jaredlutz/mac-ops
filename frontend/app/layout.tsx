import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'mac-ops Dashboard',
  description: 'Mac Performance Monitor and Optimizer',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}

