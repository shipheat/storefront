const prompts = {
  en: ['Continue on', 'Cancel'],
  nl: ['Ga verder op', 'Annuleren'],
  de: ['Weiter auf', 'Abbrechen'],
} as const

// Start from a click, even when fetching the challenge took longer than
// transient user activation. The main tab keeps its challenge ID and cookies.
export function passkeyWindow(
  rpId: string,
  action: 'create' | 'get',
  publicKey: unknown
): Promise<unknown> {
  const origin = 'https://' + rpId
  if (new URL(origin).hostname !== rpId) throw new Error('Invalid passkey host')
  const lang = document.documentElement.lang
  const [label, cancelLabel] =
    prompts[lang === 'de' || lang === 'nl' ? lang : 'en']
  return new Promise((resolve, reject) => {
    const dialog = document.createElement('dialog')
    const open = document.createElement('button')
    const cancel = document.createElement('button')
    open.textContent = label + ' ' + rpId
    cancel.textContent = cancelLabel
    dialog.setAttribute('aria-label', open.textContent)
    dialog.className =
      'm-auto rounded-lg bg-background p-6 text-foreground shadow-lg backdrop:bg-black/50'
    open.className = 'rounded-md bg-primary px-4 py-2 text-primary-foreground'
    cancel.className = 'px-4 py-2'
    dialog.append(open, cancel)
    let popup: Window | null = null
    const channel = new MessageChannel()
    function cleanup() {
      window.removeEventListener('message', ready)
      window.removeEventListener('pagehide', abort)
      channel.port1.close()
      popup?.close()
      dialog.remove()
    }
    function abort() {
      cleanup()
      reject(new DOMException('Passkey window closed', 'NotAllowedError'))
    }
    function ready(event: MessageEvent) {
      if (
        !popup ||
        event.origin !== origin ||
        event.source !== popup ||
        event.data !== 'paakd-passkey-ready'
      )
        return
      window.removeEventListener('message', ready)
      channel.port1.onmessage = ({ data }) => {
        cleanup()
        if (data?.credential) resolve(data.credential)
        else
          reject(
            new DOMException('Passkey failed', data?.error ?? 'NotAllowedError')
          )
      }
      popup.postMessage({ action, publicKey, lang }, origin, [channel.port2])
    }
    open.onclick = () => {
      popup = window.open(
        origin + '/.well-known/paakd-staff-passkey',
        '_blank',
        'popup'
      )
      if (!popup) {
        cleanup()
        reject(new Error('Passkey window blocked'))
        return
      }
      open.disabled = true
    }
    cancel.onclick = abort
    dialog.oncancel = abort
    document.body.append(dialog)
    dialog.showModal()
    window.addEventListener('message', ready)
    window.addEventListener('pagehide', abort)
  })
}
