import { Toaster } from '@/components/ui/sonner'
import { Dashboard } from '@/pages/Dashboard'

export default function App(): React.JSX.Element {
  return (
    <div className="h-full bg-background text-foreground">
      <Dashboard />
      <Toaster position="bottom-right" />
    </div>
  )
}
