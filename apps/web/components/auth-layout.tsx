import type { ReactNode } from "react"
import { ThemeProvider } from "@/components/theme-provider"

interface AuthLayoutProps {
  children: ReactNode
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <div className="min-h-screen relative bg-gradient-to-b from-background to-muted/30 flex flex-col">
        <main className="flex-1 flex items-center justify-center p-4">
          {children}
        </main>
        {/* Footer removed - will be shown only after authentication */}
      </div>
    </ThemeProvider>
  )
}

