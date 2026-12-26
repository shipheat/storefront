// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const css = readFileSync(resolve(here, 'globals.css'), 'utf8')

it('scans only folders that exist, so the design blocks get their layout classes', () => {
  const sources = [...css.matchAll(/^@source\s+'([^']+)'/gm)].map(m => m[1])
  expect(sources.length).toBeGreaterThan(0)
  for (const source of sources) {
    expect(
      existsSync(resolve(here, source)),
      `@source '${source}' is missing`
    ).toBe(true)
  }
})
