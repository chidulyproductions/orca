import { useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { PortalContainerContext, TooltipProvider } from './orca'
import { nameWindow } from './own-windows'

const LOOKS = 'style, link[rel="stylesheet"]'

/** Gives `page` the main window's styles and its light or dark, and keeps them the same. */
function followLook(page: Document): () => void {
  const copyStyles = (): void => {
    page.head.replaceChildren(
      ...[...document.head.querySelectorAll(LOOKS)].map((each) => page.importNode(each, true))
    )
  }
  const copyRoot = (): void => {
    for (const { name, value } of document.documentElement.attributes) {
      page.documentElement.setAttribute(name, value)
    }
  }
  copyStyles()
  copyRoot()
  const styles = new MutationObserver(copyStyles)
  styles.observe(document.head, { childList: true, subtree: true, characterData: true })
  const root = new MutationObserver(copyRoot)
  root.observe(document.documentElement, { attributes: true })
  return () => {
    styles.disconnect()
    root.disconnect()
  }
}

/** Draws its children in another window. They stay part of this one: one chat, one memory. */
export function OwnWindow({
  into,
  title,
  children
}: {
  into: Window
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  const [room] = useState(() => {
    const made = into.document.createElement('div')
    made.className = 'flex h-screen w-screen bg-background text-foreground'
    return made
  })
  useLayoutEffect(() => {
    const stop = followLook(into.document)
    into.document.body.append(room)
    return () => {
      stop()
      room.remove()
    }
  }, [into, room])
  useEffect(() => nameWindow(into, title), [into, title])
  return createPortal(
    // Hover words belong in the window the mouse is in.
    <PortalContainerContext value={room}>
      <TooltipProvider>{children}</TooltipProvider>
    </PortalContainerContext>,
    room
  )
}
