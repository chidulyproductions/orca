import { useEffect, useState } from 'react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  favorsAccurateSpeechModel,
  getDefaultVoiceSettings,
  handleVoiceDictationToggle,
  isSpeechModelDownloading,
  isSpeechModelReady,
  loadSpeechCatalog,
  startSpeechModelDownload,
  suggestSpeechModel,
  useAppStore,
  voiceDictationPermissionToasts,
  type SpeechModelManifest
} from '../orca'

/** The one thing speaking needs first: a download, and the Mac's own question about the microphone.
 *  Nothing starts before Chi presses the button. */
export function DictationSetup({
  microphoneOff,
  onClose
}: {
  microphoneOff: boolean
  onClose: () => void
}): React.JSX.Element {
  const [blocked, setBlocked] = useState(microphoneOff)
  const [catalog, setCatalog] = useState<SpeechModelManifest[] | null>(null)
  const [asking, setAsking] = useState(false)
  const voice = useAppStore((s) => s.settings?.voice)
  const states = useAppStore((s) => s.modelStates)
  const refresh = useAppStore((s) => s.refreshModelStates)
  useEffect(() => {
    void loadSpeechCatalog().then(setCatalog)
    void refresh()
    return window.api.speech.onDownloadProgress(() => void refresh())
  }, [refresh])

  const model =
    catalog === null
      ? undefined
      : suggestSpeechModel(catalog, 'en', {
          selectedModelId: voice?.sttModel,
          favorAccuracy: favorsAccurateSpeechModel(window.api.platform?.get(), voice?.speechGpu)
        })
  const state = states.find((s) => s.id === model?.id)
  const fetching = isSpeechModelDownloading(state)
  const downloaded = isSpeechModelReady(state)
  // The setup may have picked another model than the one saved, so both must fit.
  const allowed = voice?.enabled === true && voice.sttModel === model?.id && !blocked
  const ready = downloaded && allowed

  const start = (): void => {
    if (!model) {
      return
    }
    const { settings, updateSettings, markFeatureTipsSeen } = useAppStore.getState()
    const save = (change: { enabled?: boolean }): void => {
      const now = useAppStore.getState().settings?.voice ?? settings?.voice
      void updateSettings({
        voice: { ...(now ?? getDefaultVoiceSettings()), sttModel: model.id, ...change }
      })
    }
    if (!downloaded && !fetching) {
      startSpeechModelDownload(model.id, () => void refresh())
    }
    if (voice?.enabled && !blocked) {
      save({})
      return
    }
    void handleVoiceDictationToggle({
      voiceEnabled: false,
      markFeatureTipsSeen,
      // Called only once the Mac has said yes.
      updateVoiceSettings: (change) => {
        setBlocked(false)
        save(change)
      },
      requestMicrophonePermission: () =>
        window.api.developerPermissions.request({ id: 'microphone' }),
      setPermissionPending: setAsking,
      ...voiceDictationPermissionToasts
    })
  }

  const size = model?.sizeBytes ? `about ${Math.round(model.sizeBytes / 1e7) * 10} MB` : 'large'
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[420px]" data-simple-dictation-setup>
        <DialogHeader>
          <DialogTitle>Speak instead of typing</DialogTitle>
          <DialogDescription>
            Your words are turned into text on this Mac; your voice isn’t sent anywhere. It lands in
            the message box, and you send it yourself.
          </DialogDescription>
        </DialogHeader>
        <p role="status" className="text-sm">
          {catalog === null
            ? 'One moment…'
            : model === undefined
              ? 'This can’t be set up on this Mac right now.'
              : ready
                ? 'Ready. Close this, press the microphone and speak.'
                : fetching
                  ? `Downloading… ${Math.round((state?.progress ?? 0) * 100)}%${allowed ? '' : ' The microphone isn’t allowed yet.'}`
                  : downloaded
                    ? 'Your Mac will ask if the microphone may be used.'
                    : `It needs one download (${size}), and your Mac will ask if the microphone may be used.`}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {ready || fetching ? 'Close' : 'Not now'}
          </Button>
          {model && !ready && !(fetching && allowed) && (
            <Button disabled={asking} onClick={start}>
              {downloaded || fetching ? 'Allow the microphone' : 'Set it up'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
