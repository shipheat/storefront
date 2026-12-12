import { StoreProvider, type AppStoreSeed } from '@paakd/store'
import { render, type RenderOptions } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { testSeed } from './test-seed'
import {
  useStorefrontStoreApi,
  type StorefrontStoreApi,
} from './use-storefront-store'

/** For specs: the store of the last `renderWithStore` tree. */
let current: StorefrontStoreApi | undefined

function Grab() {
  current = useStorefrontStoreApi()
  return null
}

/**
 * RTL's `render` inside a `StoreProvider` (SF 4): a scene that reads or writes
 * `@paakd/store` needs one, as it has under the locale layout. `rerender`
 * keeps the provider (RTL reuses the wrapper).
 */
export function renderWithStore(
  ui: ReactElement,
  options: Omit<RenderOptions, 'wrapper'> & {
    seed?: Partial<AppStoreSeed>
  } = {}
) {
  const { seed, ...rest } = options
  const value = testSeed(seed)
  return render(ui, {
    ...rest,
    wrapper: ({ children }: { children: ReactNode }) => (
      <StoreProvider seed={value}>
        <Grab />
        {children}
      </StoreProvider>
    ),
  })
}

export function renderedStore(): StorefrontStoreApi {
  if (!current) throw new Error('renderWithStore has not rendered yet')
  return current
}
