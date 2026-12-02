import type { Theme } from '../shared/theme'
import type {
  GetDisplaysOutput,
  GetSourcesInput,
  GetSourcesOutput,
  PickFolderOutput,
  Settings,
  SetSettingsInput,
  RecordingSelectSourceInput,
  RecordingStartInput,
  RecordingStartOutput,
  RecordingChunkInput,
  RecordingChunkOutput,
  RecordingStopInput,
  RecordingStopOutput,
  RecordingDiskSpace,
  OverlaySetInteractiveInput,
  OverlaySetInteractiveOutput,
  OverlayRequestStopOutput,
  OverlayCommand,
  OverlayCursor,
  OverlayClick,
  OverlayHistoryState,
  OverlayRenderState,
  OverlaySaveScreenshotOutput,
  MicCommand,
  MicState,
  PanelLayout,
  PanelSetLayoutInput,
  DiagnosticsInfo,
  DiagnosticsProbeFileOutput,
  AbandonedPart,
  RecentRecording,
  ShortcutActionEvent,
  ShortcutsConfig,
  ShortcutsResult
} from '../shared/ipc-schemas'

interface RecorderApi {
  initialTheme: Theme
  onThemeChanged(callback: (theme: Theme) => void): () => void
  getSources(input: GetSourcesInput): Promise<GetSourcesOutput>
  getDisplays(): Promise<GetDisplaysOutput>
  pickFolder(): Promise<PickFolderOutput>
  getSettings(): Promise<Settings>
  setSettings(settings: SetSettingsInput): Promise<Settings>
  recordingSelectSource(input: RecordingSelectSourceInput): Promise<boolean>
  recordingStart(input: RecordingStartInput): Promise<RecordingStartOutput>
  recordingChunk(input: RecordingChunkInput): Promise<RecordingChunkOutput>
  recordingStop(input: RecordingStopInput): Promise<RecordingStopOutput>
  onRecordingStopRequested(callback: () => void): () => void
  onRecordingDiskSpace(callback: (status: RecordingDiskSpace) => void): () => void
  overlaySetInteractive(input: OverlaySetInteractiveInput): Promise<OverlaySetInteractiveOutput>
  overlayRequestStop(): Promise<OverlayRequestStopOutput>
  overlaySendCommand(command: OverlayCommand): Promise<boolean>
  onOverlayCommand(callback: (command: OverlayCommand) => void): () => void
  overlayReportHistory(state: OverlayHistoryState): Promise<boolean>
  overlayReportRenderState(state: OverlayRenderState): Promise<boolean>
  onOverlayRenderRequested(callback: (requestId: number) => void): () => void
  onOverlayHistoryChanged(callback: (state: OverlayHistoryState) => void): () => void
  overlaySaveScreenshot(): Promise<OverlaySaveScreenshotOutput>
  panelSendMicCommand(command: MicCommand): Promise<boolean>
  onRecordingMicCommand(callback: (command: MicCommand) => void): () => void
  recordingPublishMicState(state: MicState): Promise<boolean>
  onPanelMicState(callback: (state: MicState) => void): () => void
  panelGetLayout(): Promise<PanelLayout>
  panelSetLayout(input: PanelSetLayoutInput): Promise<PanelLayout>
  diagnosticsLog(line: string): Promise<boolean>
  diagnosticsGetInfo(): Promise<DiagnosticsInfo>
  diagnosticsShowLog(): Promise<boolean>
  diagnosticsProbeFile(filePath: string): Promise<DiagnosticsProbeFileOutput>
  shortcutsGet(): Promise<ShortcutsResult>
  shortcutsSet(shortcuts: ShortcutsConfig): Promise<ShortcutsResult>
  shortcutsSuspend(suspended: boolean): Promise<boolean>
  onShortcutAction(callback: (action: ShortcutActionEvent) => void): () => void
  recentList(): Promise<RecentRecording[]>
  recentAdd(filePath: string, durationMs: number): Promise<RecentRecording[]>
  recentOpen(filePath: string): Promise<boolean>
  recentShow(filePath: string): Promise<boolean>
  recoveryList(): Promise<AbandonedPart[]>
  recoveryRecover(partPath: string): Promise<{ filePath: string }>
  recoveryShow(partPath: string): Promise<boolean>
  recoveryDiscard(partPath: string): Promise<boolean>
  onOverlayCursor(callback: (cursor: OverlayCursor) => void): () => void
  onOverlayClick(callback: (click: OverlayClick) => void): () => void
  onOverlayInteractiveChanged(callback: (interactive: boolean) => void): () => void
}

declare global {
  interface Window {
    api: RecorderApi
  }
}
