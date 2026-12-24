import {
  shell,
  type HandlerDetails,
  type WebContents,
  type WindowOpenHandlerResponse
} from 'electron'
import { normalizeExternalBrowserUrl } from '../../../shared/browser/navigation/browser-url'
import { isRendererDocumentNavigation } from './renderer-document-navigation'

// Allow only Orca's plain support address (no query string, headers, or other recipients).
const ALLOWED_PRIVILEGED_MAILTO_URLS = new Set(['mailto:help@stably.ai'])

export function normalizePrivilegedExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim()
  if (ALLOWED_PRIVILEGED_MAILTO_URLS.has(trimmed.toLowerCase())) {
    return trimmed
  }
  return normalizeExternalBrowserUrl(rawUrl)
}

/** Keep remote documents from inheriting an Orca window's privileged preload. */
export function installPrivilegedWindowNavigationPolicy(
  contents: WebContents,
  /** Fork (simple shell): a window of our own, or null to leave the request to the policy. */
  openOwn?: (details: HandlerDetails) => WindowOpenHandlerResponse | null
): void {
  contents.setWindowOpenHandler((details) => {
    const own = openOwn?.(details)
    if (own) {
      return own
    }
    const { url } = details
    const externalUrl = normalizePrivilegedExternalUrl(url)
    if (externalUrl) {
      void shell.openExternal(externalUrl)
    }
    return { action: 'deny' }
  })

  contents.on('will-navigate', (event, url) => {
    // Allow own-document reloads or lazy-chunk recovery silently fails without an unload-prevented signal.
    if (isRendererDocumentNavigation(contents.getURL(), url)) {
      return
    }
    const externalUrl = normalizePrivilegedExternalUrl(url)
    if (externalUrl) {
      void shell.openExternal(externalUrl)
    }
    event.preventDefault()
  })
}
