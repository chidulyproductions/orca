import { useRef } from 'react'
import { BotIcon } from './BotIcon'
import {
  BOT_AVATAR_ACCEPT,
  avatarPngFromBlob,
  botRefKey,
  cn,
  updateBot,
  uploadBotAvatar,
  type Bot
} from './orca'
import { savePicture, usePictureSave } from './picture-saves'
import { BOT_SHAPES, setBotShape } from './simple-prefs'
import { updateSimplePrefs } from './simple-prefs-store'
import { hasPicture, useBotFace } from './use-bot-face'
import { useOffline } from './use-computers'

const LINK = 'rounded-full border px-3 py-1.5 text-sm hover:bg-accent disabled:opacity-50'

/** The bot's shape and picture, on its card. */
export function BotLookSection({ bot, color }: { bot: Bot; color: string }): React.JSX.Element {
  const { shape } = useBotFace(bot)
  const chooser = useRef<HTMLInputElement>(null)
  const key = botRefKey(bot)
  const { busy, problem } = usePictureSave(key)
  // Orca shows a removed picture as gone before the server has heard of it.
  const offline = useOffline(bot) !== null
  return (
    <>
      <div className="mt-2 text-xs text-muted-foreground">Shape</div>
      <div className="flex gap-2">
        {BOT_SHAPES.map((s) => (
          <button
            key={s}
            type="button"
            aria-label={`Shape ${s}`}
            aria-pressed={s === shape}
            onClick={() => updateSimplePrefs((p) => setBotShape(p, key, s))}
            className={cn(
              'flex rounded-xl p-1.5 hover:bg-accent',
              s === shape && 'ring-2 ring-ring'
            )}
          >
            <BotIcon color={color} size={32} shape={s} still />
          </button>
        ))}
      </div>
      <div className="mt-2 text-xs text-muted-foreground">Picture</div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={LINK}
          disabled={busy || offline}
          onClick={() => chooser.current?.click()}
        >
          {busy ? 'Saving…' : hasPicture(bot) ? 'Change picture…' : 'Choose a picture…'}
        </button>
        {hasPicture(bot) && (
          <button
            type="button"
            className={LINK}
            disabled={busy || offline}
            onClick={() => void savePicture(key, () => updateBot(bot, { avatar: null }))}
          >
            Remove picture
          </button>
        )}
        <input
          ref={chooser}
          type="file"
          accept={BOT_AVATAR_ACCEPT}
          aria-label="Picture file"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Emptied, so picking the same file again still counts as a change.
            event.target.value = ''
            if (file) {
              void savePicture(key, async () => uploadBotAvatar(bot, await avatarPngFromBlob(file)))
            }
          }}
        />
      </div>
      {problem && (
        <div role="alert" className="text-xs text-destructive">
          {problem}
        </div>
      )}
    </>
  )
}
