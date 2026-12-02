import { memo, useEffect } from 'react'
import { Header } from './app/Header'
import { CaptureModePicker } from './app/CaptureModePicker'
import { SourceList } from './app/SourceList'
import { ResolutionFpsPicker } from './app/ResolutionFpsPicker'
import { AudioSelect } from './app/AudioSelect'
import { NoiseToggle } from './app/NoiseToggle'
import { SaveLocation } from './app/SaveLocation'
import { SettingsView } from './app/SettingsView'
import { RecentRecordings } from './app/RecentRecordings'
import { RecoveryBanner } from './app/RecoveryBanner'
import { StartButton } from './app/StartButton'
import { useRecorderStore } from './app/store'
import { applyDocumentTheme } from './theme'

const App = memo(function App(): React.JSX.Element {
  const loadSettings = useRecorderStore((state) => state.loadSettings)
  const view = useRecorderStore((state) => state.view)
  const theme = useRecorderStore((state) => state.theme)
  const loaded = useRecorderStore((state) => state.loaded)

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  // A change in Settings shows at once; before the stored theme is read the startup theme stays.
  useEffect(() => {
    if (loaded) applyDocumentTheme(theme)
  }, [loaded, theme])

  return (
    <main className="h-full overflow-hidden bg-[var(--background)] text-[var(--text)]">
      <div className="flex h-full min-h-0 w-full flex-col px-6 py-4">
        <Header />
        {view === 'settings' && <SettingsView />}
        {/* Stays mounted while Settings is open, so a running recording is not interrupted. */}
        <div
          className={`mt-4 min-h-0 flex-1 grid-cols-[minmax(240px,320px)_1fr] gap-5 ${view === 'settings' ? 'hidden' : 'grid'}`}
        >
          <section className="flex min-h-0 flex-col gap-4">
            <CaptureModePicker />
            <SourceList />
          </section>
          <section className="flex min-h-0 flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)] shadow-[var(--shadow)]">
            {/* Settings scroll inside the column, so the Start/Stop footer always stays visible. */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-1">
              <ResolutionFpsPicker />
              <div className="my-4 h-px bg-[var(--border)]" />
              <AudioSelect />
              <div className="my-4 h-px bg-[var(--border)]" />
              <NoiseToggle />
              <div className="my-4 h-px bg-[var(--border)]" />
              <RecoveryBanner />
              <RecentRecordings />
              <SaveLocation />
            </div>
            <div className="flex max-h-[60%] shrink-0 flex-col border-t border-[var(--border)] p-4 pt-3">
              <StartButton />
            </div>
          </section>
        </div>
      </div>
    </main>
  )
})

export default App
