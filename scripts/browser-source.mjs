// browser-source.mjs — the storefront's browser source as an import graph.
//
// `browser-words.spec.mjs` (B979) reads it to check every translation call in
// browser code names its key. `browser-words.mjs` (B1000) reads it to know a
// route's browser files: the client boundaries the build lists for the route
// (its client-reference manifest's `clientModules`) and every file they
// import, statically or with `import()`. From those it takes the namespaces
// the route's components translate with and the ALWAYS_SENT groups that
// apply to it.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const skip = /\.(spec|test|stories)\.[jt]sx?$|__fixtures__|\.d\.ts$/

/** The graph of the app in `appDir`. */
export function sourceGraph(appDir) {
  const ts = createRequire(path.join(appDir, 'package.json'))('typescript')
  const SOURCE = path.join(appDir, 'src')

  const walk = (dir, out = []) => {
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name)
      if (statSync(file).isDirectory()) walk(file, out)
      else if (/\.(ts|tsx)$/.test(name) && !skip.test(file)) out.push(file)
    }
    return out
  }

  const aliases = [
    ['@routes/', path.join(SOURCE, 'app/[lang]/')],
    ['@app/', path.join(SOURCE, 'app/')],
    ['@/', SOURCE + '/'],
    ['~/', appDir + '/'],
  ]

  const resolve = (from, spec) => {
    let base
    if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec)
    else {
      const alias = aliases.find(([prefix]) => spec.startsWith(prefix))
      if (!alias) return undefined
      base = alias[1] + spec.slice(alias[0].length)
    }
    for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
      const file = base + ext
      if (existsSync(file) && statSync(file).isFile()) return file
    }
    return undefined
  }

  const parsed = new Map()
  const parse = file => {
    if (!parsed.has(file)) {
      const text = readFileSync(file, 'utf8')
      parsed.set(
        file,
        ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
      )
    }
    return parsed.get(file)
  }

  const isClient = source =>
    source.statements.some(
      s =>
        ts.isExpressionStatement(s) &&
        ts.isStringLiteral(s.expression) &&
        s.expression.text === 'use client'
    )

  /** The files `file` imports by value: declarations, re-exports, `import()`. */
  const imports = file => {
    const out = []
    const add = spec => {
      if (!spec || !ts.isStringLiteral(spec)) return
      const target = resolve(file, spec.text)
      if (target && !skip.test(target)) out.push(target)
    }
    const source = parse(file)
    for (const s of source.statements)
      if (
        (ts.isImportDeclaration(s) && !s.importClause?.isTypeOnly) ||
        (ts.isExportDeclaration(s) && !s.isTypeOnly)
      )
        add(s.moduleSpecifier)
    const visit = node => {
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword
      )
        add(node.arguments[0])
      ts.forEachChild(node, visit)
    }
    visit(source)
    return out
  }

  /** Every file the given files reach by value imports, themselves included. */
  const reach = files => {
    const queue = [...files]
    const seen = new Set(queue)
    while (queue.length) {
      const file = queue.pop()
      for (const target of imports(file))
        if (!seen.has(target)) {
          seen.add(target)
          queue.push(target)
        }
    }
    return seen
  }

  const TRANSLATORS = /^(useTranslation|createTranslation|getT)$/

  /**
   * The namespaces a file names as a translator's default: the string given
   * to `useTranslation('cart')`, `createTranslation('cart')` or
   * `getT(lang, 'cart')`.
   */
  const namespaces = file => {
    const out = new Set()
    const visit = node => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        TRANSLATORS.test(node.expression.text)
      ) {
        const at = node.expression.text === 'getT' ? 1 : 0
        const arg = node.arguments[at]
        if (arg && ts.isStringLiteral(arg)) out.add(arg.text)
      }
      ts.forEachChild(node, visit)
    }
    visit(parse(file))
    return out
  }

  return {
    ts,
    SOURCE,
    walk,
    resolve,
    parse,
    isClient,
    imports,
    reach,
    namespaces,
  }
}
