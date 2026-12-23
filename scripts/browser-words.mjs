// browser-words.mjs — the words the storefront's browser code can ask for (B979).
//
// Every segment's next-translate provider hands the browser its route's whole
// namespaces, and React encodes them into each page's data. Most of those
// words are read only by server components, which have them on the server
// anyway. Run after `next build`, this reads the browser code the build
// shipped (`.next/static/chunks`) and keeps a key when that code names it:
//
// - whole, as a string (`t('cart.title')`), plurals (`_one`, `_other`, …)
//   included; or
// - by a group prefix a string ends with (`` t(`return.ineligible.${code}`) ``,
//   `'return.ineligible.' + code`), which keeps the whole group; or
// - through ALWAYS_SENT below, for a call that builds its key another way.
//
// A `ns:` before a key or prefix counts for that namespace only. It writes
// `.next/browser-words.json` (and the standalone copy the image runs), and
// `src/app/lib/browser-words.ts` trims each provider's words to it. Missing,
// the providers send everything, as before. `browser-words.spec.mjs` fails a
// browser translation call whose key this scan cannot see.
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import vm from 'node:vm'

import { sourceGraph } from './browser-source.mjs'

/**
 * Browser translation calls that build their key from a variable, with the
 * groups they can produce. Each is checked by `browser-words.spec.mjs`: a
 * call listed here that no longer exists fails it, and so does a new one
 * that is not listed.
 */
export const ALWAYS_SENT = [
  {
    file: 'src/app/scenes/account/address-book/address-book.tsx',
    calls: [
      "refusalKey(answer, 'errors.default')",
      "refusalKey(answer, 'errors.delete')",
      "refusalKey(answer, 'errors.save')",
    ],
    sends: ['address-book:errors.'],
  },
  {
    file: 'src/app/scenes/checkout/checkout-labels.ts',
    calls: ['noticeKeys[notice]'],
    sends: ['payments:checkout.notice.'],
  },
  {
    file: 'src/app/scenes/checkout/contact-signin.tsx',
    calls: [
      "mode === 'login-code'\n        ? key.replace('checkout.memberSignIn.', 'login.emailCode.')\n        : key",
    ],
    sends: ['payments:checkout.memberSignIn.', 'register:login.emailCode.'],
  },
  {
    file: 'src/app/scenes/checkout/pay-at-collection.tsx',
    calls: [
      "k('addCard')",
      "k('failed')",
      "k('feeFixed')",
      "k('feePercentage')",
      "k('intro')",
      "k('noFee')",
      "k('review')",
      "k('saveCard')",
    ],
    sends: ['payments:collect.'],
  },
  {
    file: 'src/app/scenes/mail-links/download-link-scene.tsx',
    calls: ['emailProblem', 'problem'],
    sends: ['mail-links:download.'],
  },
  {
    file: 'src/app/scenes/payment/transfer-payment.ts',
    calls: [
      "k('accountHolder')",
      "k('amount')",
      "k('bankName')",
      "k('bic')",
      "k('copied')",
      "k('copy')",
      "k('dueBy')",
      "k('heading')",
      "k('iban')",
      "k('intro')",
      "k('paid')",
      "k('payOnline')",
      "k('reference')",
      "k('useReference')",
    ],
    sends: ['payments:transfer.'],
  },
  {
    file: 'src/app/scenes/product/product-page-labels.ts',
    calls: ['`${key}.one`', '`${key}.other`', 'key'],
    sends: ['common:productPage.'],
  },
]

/**
 * B1000: a route whose browser code reaches a file that translates with a
 * namespace the route does not load, where the part of the file that does
 * is not what the route renders. The route check (`checkRoutes`) counts a
 * file's namespaces for every route that imports the file, so each is named
 * here with why; an entry that no longer matches a miss fails the build.
 */
export const NAMESPACE_EXCEPTIONS = [
  {
    segment: 'server /page /[lang]/account/claims/[claimId]',
    namespace: 'payments',
    file: 'src/app/scenes/account/blocks/case-detail.tsx',
    why: 'only ExchangeDetail reads payments; the claim page renders ClaimDetail',
  },
  {
    segment: 'server /page /[lang]/account/returns/[returnId]',
    namespace: 'payments',
    file: 'src/app/scenes/account/blocks/case-detail.tsx',
    why: 'return-detail imports only its status labels, which read returns',
  },
]

/** The strings in browser code: whole ones, and those ending at a group's dot. */
export function browserStrings(text) {
  const full = new Set()
  const prefixes = new Set()
  for (const m of text.matchAll(/(["'`])([A-Za-z0-9_:.-]+)(["'`]|\$\{)/g)) {
    const run = m[2]
    if (run.endsWith('.')) prefixes.add(run)
    else full.add(run)
  }
  return { full, prefixes }
}

const PLURAL = /_(zero|one|two|few|many|other|\d+)$/

/**
 * `{ namespace: tree }` of the keys to send, a tree of `true` leaves, over
 * every language's dictionaries (`{ namespace: [dictionary, …] }`).
 */
export function keepTree(dictionaries, { full, prefixes }, sends = []) {
  const groups = new Set([...prefixes, ...sends])
  const keep = {}
  for (const [ns, dicts] of Object.entries(dictionaries)) {
    const named = key => full.has(key) || full.has(`${ns}:${key}`)
    const kept = keys => {
      const key = keys.join('.')
      if (named(key) || named(key.replace(PLURAL, ''))) return true
      for (let i = 1; i < keys.length; i++) {
        const group = keys.slice(0, i).join('.') + '.'
        if (groups.has(group) || groups.has(`${ns}:${group}`)) return true
      }
      return false
    }
    const tree = {}
    const walk = (dict, keys, into) => {
      for (const [k, v] of Object.entries(dict)) {
        const at = [...keys, k]
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          const sub = (into[k] && typeof into[k] === 'object' && into[k]) || {}
          walk(v, at, sub)
          if (Object.keys(sub).length) into[k] = sub
        } else if (kept(at)) into[k] = true
      }
    }
    for (const dict of dicts) walk(dict, [], tree)
    keep[ns] = tree
  }
  return keep
}

function files(dir, test, out = []) {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name)
    if (statSync(file).isDirectory()) files(file, test, out)
    else if (test(name)) out.push(file)
  }
  return out
}

// ---------------------------------------------------------------------------
// B1000: a list per segment, and the guard that proves every route gets its
// words.
//
// next-translate wraps each layout, page, `loading` and `not-found` in its own
// provider, and each provider hands the browser words. B979 gave every one of
// them the whole build-wide list, so the product page carried the header's
// words, the cart's and the payment forms' in each provider that had those
// namespaces. Now each segment sends what the browser code under it can ask
// for (its chunks in the build's client-reference manifests, and every chunk
// those name), less what a provider above it has already sent in the same
// language. The browser keeps a language's words as its providers render (our
// next-translate patch merges them key by key), so a layout's words, sent
// once, stay for every page under it.
//
// A layout outlives a client-side navigation, so a layout's list holds the
// words of its own code and of the boundaries (`loading`, `error`,
// `not-found`) that render inside it. The root layout is rendered without a
// language and does not render again when the language changes, so the first
// segment under `[lang]` repeats the root's words.
// ---------------------------------------------------------------------------

/** next-translate wraps these in a provider; the others render inside one. */
const WRAPPED = new Set(['layout', 'page', 'loading', 'not-found'])

/** `[project]/…/src/app/[lang]/cart/page` → its provider's id, kind and path. */
export function segmentOf(entryKey) {
  const m = entryKey.match(/\/src\/app((?:\/[^/]+)*)\/([^/]+)$/)
  if (!m) return undefined
  const dir = m[1] || '/'
  const kind = m[2]
  return { id: `server /${kind} ${dir}`, kind, dir }
}

const within = (ancestor, dir) =>
  ancestor === '/' || dir === ancestor || dir.startsWith(ancestor + '/')
const bearsLang = dir => dir.split('/').includes('[lang]')
const depth = dir => (dir === '/' ? 0 : dir.split('/').length - 1)

const isTree = v => !!v && typeof v === 'object' && !Array.isArray(v)

/** The union of keep trees. */
export function treeUnion(...trees) {
  const out = {}
  const add = (into, tree) => {
    for (const [k, v] of Object.entries(tree)) {
      if (v === true || into[k] === true) into[k] = true
      else add((into[k] = isTree(into[k]) ? into[k] : {}), v)
    }
  }
  for (const tree of trees) if (tree) add(out, tree)
  return out
}

/** The keys of `tree` that `minus` does not hold. */
export function treeMinus(tree, minus) {
  const out = {}
  for (const [k, v] of Object.entries(tree)) {
    const m = minus?.[k]
    if (m === true) continue
    if (v === true) out[k] = true
    else {
      const rest = treeMinus(v, m)
      if (Object.keys(rest).length) out[k] = rest
    }
  }
  return out
}

/** The leaf keys of a namespace's tree, `a.b.c`. */
export function treeLeaves(tree, at = []) {
  return Object.entries(tree).flatMap(([k, v]) =>
    v === true ? [[...at, k].join('.')] : treeLeaves(v, [...at, k])
  )
}

const hasKey = (dict, key) => {
  let node = dict
  for (const part of key.split('.')) {
    if (!isTree(node) || !(part in node)) return false
    node = node[part]
  }
  return node !== undefined && !isTree(node)
}

/**
 * `{ [segment id]: { namespace: tree } }`: the words each provider sends.
 *
 * `segments` are `{ id, kind, dir, keys }`, `keys` the keep tree of the
 * browser code under the segment; `namespacesAt(dir)` the namespaces
 * next-translate loads for a segment at `dir` (i18n.json `pages`).
 */
export function segmentLists(segments, namespacesAt) {
  const layouts = segments
    .filter(s => s.kind === 'layout')
    .sort((a, b) => depth(a.dir) - depth(b.dir))
  const layoutFor = dir => layouts.filter(l => within(l.dir, dir)).at(-1)
  const own = new Map(segments.map(s => [s, s.keys]))
  for (const s of segments)
    if (s.kind !== 'layout' && s.kind !== 'page') {
      const layout = layoutFor(s.dir)
      if (layout) own.set(layout, treeUnion(own.get(layout), s.keys))
    }
  const ancestors = s => layouts.filter(l => l !== s && within(l.dir, s.dir))
  // A segment can only send namespaces next-translate loads for it. Words its
  // code reads from a namespace only a layout above it loads go in the list
  // of the nearest such layout, which is rendered whenever it is.
  for (const s of segments) {
    const loads = namespacesAt(s.dir)
    for (const [ns, tree] of Object.entries(s.keys)) {
      if (loads.has(ns) || !Object.keys(tree).length) continue
      const holder = ancestors(s)
        .filter(a => namespacesAt(a.dir).has(ns))
        .at(-1)
      if (holder) own.set(holder, treeUnion(own.get(holder), { [ns]: tree }))
    }
  }
  const only = (tree, namespaces) =>
    Object.fromEntries(
      Object.entries(tree).filter(([ns]) => namespaces.has(ns))
    )
  const shipped = new Map()
  const order = [...segments].sort(
    (a, b) =>
      depth(a.dir) - depth(b.dir) ||
      (a.kind === 'layout' ? 0 : 1) - (b.kind === 'layout' ? 0 : 1)
  )
  const lists = {}
  for (const s of order) {
    if (!WRAPPED.has(s.kind)) continue
    const above = ancestors(s)
    const words = treeUnion(...above.map(a => own.get(a)), own.get(s))
    const sent = treeUnion(
      ...above.filter(a => bearsLang(a.dir)).map(a => shipped.get(a))
    )
    const namespaces = namespacesAt(s.dir)
    const list = only(
      Object.fromEntries(
        Object.entries(words).map(([ns, tree]) => [
          ns,
          treeMinus(tree, sent[ns]),
        ])
      ),
      namespaces
    )
    for (const ns of Object.keys(list))
      if (!Object.keys(list[ns]).length) delete list[ns]
    shipped.set(s, list)
    lists[s.id] = list
  }
  return lists
}

/**
 * Every word a route's browser code can ask for that its providers do not
 * leave in the browser, as `route language namespace:key` lines; and every
 * namespace that code translates with that the route does not load.
 *
 * It renders, for each page and each language, the providers above the page
 * as the browser does: with the real trim (`trim`, from browser-words.ts)
 * and the real provider (`Provider`, next-translate's, with our patch), once
 * from a fresh load and once after the language changes (the root layout
 * does not render again then). A client-side navigation only adds words to
 * what one of these leaves: the providers it renders are the same, with the
 * same lists, and the browser keeps a language's words. Each boundary
 * (`loading`, `error`, `not-found`) is checked under the layouts it renders
 * in; `global-error` replaces the root layout and keeps whatever words were
 * there, so it is not.
 */
export function checkRoutes({
  segments,
  trim,
  Provider,
  locales,
  defaultLocale,
  dictionary,
  namespacesAt,
  needs = () => [],
}) {
  const layouts = segments
    .filter(s => s.kind === 'layout')
    .sort((a, b) => depth(a.dir) - depth(b.dir))
  const misses = []
  const saved = globalThis.__NEXT_TRANSLATE__
  const render = (s, lang) => {
    const segLang = bearsLang(s.dir) ? lang : defaultLocale
    const namespaces = {}
    for (const ns of namespacesAt(s.dir)) {
      const dict = dictionary(segLang, ns)
      if (dict) namespaces[ns] = dict
    }
    const config = {
      locales,
      defaultLocale,
      locale: segLang,
      loaderName: `server /${s.kind}`,
      pathname: s.dir,
    }
    const sent = trim({ namespaces, config })
    Provider({
      lang: segLang,
      namespaces: sent.namespaces,
      config: sent.config,
      fallback: s.kind !== 'page' && !(s.kind === 'layout' && bearsLang(s.dir)),
      browserOnly: false,
      children: null,
    })
  }
  try {
    for (const target of segments) {
      if (target.kind === 'layout' || target.kind === 'global-error') continue
      const chain = layouts.filter(l => within(l.dir, target.dir))
      if (WRAPPED.has(target.kind)) chain.push(target)
      const loaded = new Set(chain.flatMap(s => [...namespacesAt(s.dir)]))
      const where = `${target.dir} (${target.kind})`
      for (const ns of needs(target))
        if (!loaded.has(ns))
          misses.push(`${where}: namespace ${ns} is not loaded on this route`)
      for (const lang of locales) {
        for (const start of ['load', 'switch']) {
          if (start === 'load') globalThis.__NEXT_TRANSLATE__ = undefined
          else {
            const other = locales.find(l => l !== lang)
            globalThis.__NEXT_TRANSLATE__ = {
              lang: other,
              namespaces: {},
              config: { locales, defaultLocale },
            }
          }
          for (const s of chain)
            if (start === 'load' || bearsLang(s.dir)) render(s, lang)
          const words = globalThis.__NEXT_TRANSLATE__?.namespaces ?? {}
          for (const [ns, tree] of Object.entries(target.keys)) {
            if (!loaded.has(ns)) continue
            const dict = dictionary(lang, ns)
            for (const key of treeLeaves(tree))
              if (hasKey(dict, key) && !hasKey(words[ns], key))
                misses.push(`${where} ${lang} after ${start}: ${ns}:${key}`)
          }
        }
      }
    }
  } finally {
    globalThis.__NEXT_TRANSLATE__ = saved
  }
  return [...new Set(misses)]
}

/** The client-reference manifests of a build's pages, `[route, manifest]`. */
function pageManifests(nextDir) {
  const app = path.join(nextDir, 'server/app')
  return files(app, n => n === 'page_client-reference-manifest.js').flatMap(
    file => {
      const context = {}
      context.globalThis = context
      context.self = context
      vm.runInNewContext(readFileSync(file, 'utf8'), context)
      return Object.entries(context.__RSC_MANIFEST ?? {})
    }
  )
}

// Turbopack lists segment JS in each manifest. Webpack lists the merged
// client modules there, with alternating IDs and URL-encoded chunk paths.
// Its original per-segment file lists come from BrowserEntriesPlugin.
export function browserEntries(appDir, manifests, readWebpack) {
  if (!manifests.length)
    throw new Error(
      'browser-words: no client-reference manifests under ' + appDir
    )
  const webpack = manifests.every(m => !m.entryJSFiles)
  const prefix = webpack
    ? appDir + path.sep
    : '[project]/'
  const chunkOf = file => file.replace(/^.*static\/chunks\//, '')
  const entries = new Map()
  const boundaries = new Map()
  const addEntries = files => {
    for (const [key, list] of Object.entries(files)) {
      const set = entries.get(key) ?? new Set()
      for (const c of list) set.add(chunkOf(c))
      entries.set(key, set)
    }
  }
  if (webpack) addEntries(readWebpack())
  for (const manifest of manifests) {
    if (!webpack) addEntries(manifest.entryJSFiles ?? {})
    for (const [key, mod] of Object.entries(manifest.clientModules ?? {})) {
      if (!key.startsWith(prefix) || (!webpack && key.includes(' '))) continue
      const file = path.join(appDir, key.slice(prefix.length).split('#')[0])
      const chunks = webpack
        ? (mod.chunks ?? []).filter((_, i) => i % 2).map(decodeURIComponent)
        : (mod.chunks ?? [])
      if (!chunks.length || !existsSync(file)) continue
      // A boundary can be emitted in different chunk groups on different
      // pages. Keep every distinct group, even when the file is identical.
      const group = chunks.map(chunkOf)
      boundaries.set(JSON.stringify([file, group]), [file, group])
    }
  }
  if (
    ![...entries].some(
      ([key, files]) => segmentOf(key)?.kind === 'page' && files.size
    )
  )
    throw new Error('browser-words: no JavaScript page entries under ' + appDir)
  return { entries, boundaries: [...boundaries.values()] }
}

/**
 * What the build in `appDir` shows of each segment: the keep tree of the
 * browser code under it, the namespaces next-translate loads for it, the
 * namespaces its code translates with, and the trim and provider the browser
 * runs.
 */
export async function routeWords(appDir, dictionaries) {
  const nextDir = path.join(appDir, '.next')
  const chunkDir = path.join(nextDir, 'static/chunks')
  const chunkNames = files(chunkDir, n => n.endsWith('.js')).map(f =>
    path.relative(chunkDir, f)
  )
  const chunkText = new Map(
    chunkNames.map(n => [n, readFileSync(path.join(chunkDir, n), 'utf8')])
  )
  /** The chunks `seeds` load, and every chunk those name. */
  const closure = seeds => {
    const out = new Set(seeds)
    const queue = [...out]
    while (queue.length) {
      const text = chunkText.get(queue.pop())
      if (!text) continue
      for (const n of chunkNames)
        if (!out.has(n) && text.includes(path.basename(n))) {
          out.add(n)
          queue.push(n)
        }
    }
    return out
  }

  const { entries, boundaries } = browserEntries(
    appDir,
    pageManifests(nextDir).map(([, manifest]) => manifest),
    () =>
      JSON.parse(
        readFileSync(path.join(nextDir, 'server/browser-entries.json'), 'utf8')
      )
  )

  const graph = sourceGraph(appDir)
  const sends = files =>
    ALWAYS_SENT.filter(entry =>
      files.has(path.join(appDir, entry.file))
    ).flatMap(entry => entry.sends)
  const qualified = ({ full, prefixes }) => ({
    full: new Set([...full].filter(s => s.includes(':'))),
    prefixes: new Set([...prefixes].filter(s => s.includes(':'))),
  })

  const segments = []
  for (const [key, seeds] of entries) {
    const at = segmentOf(key)
    if (!at) continue
    const loaded = closure(seeds)
    const text = [...loaded].map(c => chunkText.get(c) ?? '').join('\n')
    const strings = browserStrings(text)
    const reached = graph.reach(
      boundaries
        .filter(([, cs]) => cs.every(c => loaded.has(c)))
        .map(([file]) => file)
    )
    // namespace → what names it: a file's translator, or a `ns:key` string
    const named = new Map()
    const name = (ns, by) =>
      (named.get(ns) ?? named.set(ns, new Set()).get(ns)).add(by)
    for (const file of reached)
      for (const ns of graph.namespaces(file)) name(ns, file)
    for (const [ns, tree] of Object.entries(
      keepTree(dictionaries, qualified(strings))
    ))
      if (Object.keys(tree).length) name(ns, 'a namespace-qualified key')
    segments.push({
      ...at,
      keys: keepTree(dictionaries, strings, sends(reached)),
      named,
    })
  }

  const require = createRequire(path.join(appDir, 'package.json'))
  const i18n = JSON.parse(readFileSync(path.join(appDir, 'i18n.json'), 'utf8'))
  const nextTranslate = path.dirname(
    require.resolve('next-translate/package.json')
  )
  const getPageNamespaces = require(
    path.join(nextTranslate, 'lib/cjs/getPageNamespaces.js')
  ).default
  const namespaceMap = new Map()
  for (const s of segments)
    if (!namespaceMap.has(s.dir))
      namespaceMap.set(s.dir, new Set(await getPageNamespaces(i18n, s.dir, {})))
  const namespacesAt = dir => namespaceMap.get(dir) ?? new Set()

  // The trim the server runs (src/app/lib/browser-words.ts, which imports
  // nothing), so the check runs the same code the browser's words come from.
  const source = readFileSync(
    path.join(appDir, 'src/app/lib/browser-words.ts'),
    'utf8'
  )
  const js = graph.ts.transpileModule(source, {
    compilerOptions: {
      module: graph.ts.ModuleKind.ESNext,
      target: graph.ts.ScriptTarget.ES2022,
    },
  }).outputText
  const { browserWords } = await import(
    `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
  )

  const excepted = (id, ns, by) =>
    NAMESPACE_EXCEPTIONS.some(
      e =>
        e.segment === id &&
        e.namespace === ns &&
        path.join(appDir, e.file) === by
    )
  return {
    segments,
    namespacesAt,
    needs: s =>
      [...s.named]
        .filter(([ns, by]) => [...by].some(b => !excepted(s.id, ns, b)))
        .map(([ns]) => ns),
    /** The exceptions that no longer match a miss. */
    stale: () =>
      NAMESPACE_EXCEPTIONS.filter(e => {
        const s = segments.find(x => x.id === e.segment)
        return (
          !s ||
          namespacesAt(s.dir).has(e.namespace) ||
          !s.named.get(e.namespace)?.has(path.join(appDir, e.file))
        )
      }),
    i18n,
    browserWords,
    Provider: require('next-translate/AppDirI18nProvider').default,
  }
}

/** Writes `.next/browser-words.json` for the build in `appDir`. */
export async function main(appDir = process.cwd()) {
  const chunks = path.join(appDir, '.next/static/chunks')
  const code = existsSync(chunks) ? files(chunks, n => n.endsWith('.js')) : []
  if (!code.length)
    throw new Error(
      `browser-words: no browser code under ${chunks}; run after next build`
    )
  const text = code.map(f => readFileSync(f, 'utf8')).join('\n')
  const dictionaries = {}
  const byLanguage = {}
  const locales = path.join(appDir, 'locales')
  for (const lang of readdirSync(locales)) {
    for (const file of files(path.join(locales, lang), n =>
      n.endsWith('.json')
    )) {
      const ns = path.basename(file, '.json')
      const dict = JSON.parse(readFileSync(file, 'utf8'))
      ;(dictionaries[ns] ??= []).push(dict)
      ;(byLanguage[lang] ??= {})[ns] = dict
    }
  }
  const keep = keepTree(
    dictionaries,
    browserStrings(text),
    ALWAYS_SENT.flatMap(entry => entry.sends)
  )
  const routes = await routeWords(appDir, dictionaries)
  const segments = segmentLists(routes.segments, routes.namespacesAt)
  const misses = checkRoutes({
    segments: routes.segments,
    trim: routes.browserWords(keep, segments),
    Provider: routes.Provider,
    locales: routes.i18n.locales,
    defaultLocale: routes.i18n.defaultLocale,
    dictionary: (lang, ns) => byLanguage[lang]?.[ns],
    namespacesAt: routes.namespacesAt,
    needs: routes.needs,
  })
  for (const e of routes.stale())
    misses.push(
      `NAMESPACE_EXCEPTIONS: ${e.segment} ${e.namespace} (${e.file}) no longer matches a miss: remove it`
    )
  if (misses.length)
    throw new Error(
      `browser-words: ${misses.length} words or namespaces a route's browser ` +
        'code asks for and its providers do not send (B1000):\n  ' +
        misses.slice(0, 40).join('\n  ') +
        (misses.length > 40 ? `\n  … and ${misses.length - 40} more` : '') +
        '\nLoad the namespace on the route (i18n.json `pages`), or fix the ' +
        'list in scripts/browser-words.mjs.'
    )
  const out = JSON.stringify({ keep, segments })
  const targets = [path.join(appDir, '.next')]
  const standalone = path.join(appDir, '.next/standalone')
  if (existsSync(standalone)) {
    const app = path.join(
      standalone,
      
      '.next'
    )
    if (!existsSync(app))
      throw new Error(`browser-words: no ${app} in the standalone output`)
    targets.push(app)
  }
  for (const dir of targets)
    writeFileSync(path.join(dir, 'browser-words.json'), out)
  const count = t =>
    Object.values(t).reduce((n, v) => n + (v === true ? 1 : count(v)), 0)
  const all = Object.values(dictionaries).flat()
  // eslint-disable-next-line no-console -- the build log's one line
  console.log(
    `browser-words: ${Object.values(keep).reduce((n, t) => n + count(t), 0)} keys for the browser, from ${code.length} chunks (${all.length} dictionaries); ${Object.keys(segments).length} segment lists, every route checked`
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(error => {
    // eslint-disable-next-line no-console -- the build log says why it stopped
    console.error(error.message)
    process.exitCode = 1
  })
