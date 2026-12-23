/**
 * browser-words.ts — each provider sends the browser only the words its code
 * can ask for (B979).
 *
 * next-translate's segment wrapper renders an `AppDirI18nProvider` with the
 * route's whole namespaces and its whole config, and React encodes those
 * props into every page's data: about 34 KiB of words on the home page, and
 * the i18n.json route table three times over. The browser needs only the
 * keys its own components read; server components translate on the server.
 *
 * `scripts/browser-words.mjs` writes those keys after `next build`
 * (`.next/browser-words.json`). `installBrowserWords`, called at boot by
 * `instrumentation.ts`, hands the wrapper (our next-translate-plugin patch)
 * `globalThis.__NEXT_TRANSLATE_BROWSER__`, which trims the provider's props.
 * B1000: the list is per segment (`segments`), so each provider sends the
 * words of the code under it that no provider above it sent, and our
 * next-translate patch merges a language's words key by key in the browser.
 * The provider then marks itself `browserOnly`, and on the server our
 * next-translate patch leaves the request's words as the wrapper set them,
 * all of them. With no list (development, a build without the script) the
 * wrapper sends everything, as before.
 */

type Dictionary = Record<string, unknown>
export type KeepTree = { [key: string]: true | KeepTree }
type Props = { namespaces: Record<string, Dictionary>; config: Dictionary }

const KEY = '__NEXT_TRANSLATE_BROWSER__'

function pick(dict: Dictionary, tree: KeepTree): Dictionary {
  const out: Dictionary = {}
  for (const [key, keep] of Object.entries(tree)) {
    const value = dict[key]
    if (value === undefined) continue
    if (keep === true) out[key] = value
    else if (value && typeof value === 'object' && !Array.isArray(value))
      out[key] = pick(value as Dictionary, keep)
  }
  return out
}

/**
 * The trim: the listed keys of each namespace, the config without `pages`.
 *
 * B1000: a segment the build lists (`segments`, by the provider's
 * `loaderName` and `pathname`, as `server /layout /[lang]`) sends only its
 * own list: the words of the browser code under it that no provider above it
 * has sent. A namespace its list does not name is not sent at all. Any other
 * segment sends B979's build-wide list.
 */
export function browserWords(
  keep: Record<string, KeepTree>,
  segments: Record<string, Record<string, KeepTree>> = {}
): (props: Props) => Props {
  // A language's dictionary is one object for the worker's life, so each
  // list trims it once.
  const trimmed = new Map<string, WeakMap<Dictionary, Dictionary>>()
  const trim = (list: string, dict: Dictionary, tree: KeepTree) => {
    let byDict = trimmed.get(list)
    if (!byDict) trimmed.set(list, (byDict = new WeakMap()))
    let words = byDict.get(dict)
    if (!words) byDict.set(dict, (words = pick(dict, tree)))
    return words
  }
  return ({ namespaces, config }) => {
    const id = `${String(config.loaderName)} ${String(config.pathname)}`
    const segment = Object.hasOwn(segments, id) ? segments[id] : undefined
    const sent: Record<string, Dictionary> = {}
    for (const [ns, dict] of Object.entries(namespaces)) {
      const tree = segment ? segment[ns] : keep[ns]
      if (!tree || !dict || typeof dict !== 'object') {
        // With no list for it, B979 sent a namespace whole; a segment's list
        // that does not name it sends none of it.
        if (!segment) sent[ns] = dict
        continue
      }
      sent[ns] = trim(segment ? id : '', dict, tree)
    }
    const { pages: _pages, ...browserConfig } = config
    return { namespaces: sent, config: browserConfig }
  }
}

const isTree = (value: unknown): value is KeepTree =>
  !!value && typeof value === 'object' && !Array.isArray(value)

/**
 * Installs the trim from the build's list. False, and nothing installed, when
 * there is no list or it is not one: then every word is sent.
 */
export function installBrowserWords(
  file: string,
  read: (file: string, encoding: 'utf8') => string
): boolean {
  let lists: { keep?: unknown; segments?: unknown }
  try {
    lists = JSON.parse(read(file, 'utf8')) as typeof lists
  } catch {
    return false
  }
  const { keep, segments = {} } = lists
  const isLists = (value: unknown) =>
    isTree(value) && Object.values(value).every(isTree)
  if (!isLists(keep)) return false
  if (!isTree(segments) || !Object.values(segments).every(isLists)) return false
  ;(globalThis as Record<string, unknown>)[KEY] = browserWords(
    keep as Record<string, KeepTree>,
    segments as Record<string, Record<string, KeepTree>>
  )
  return true
}
