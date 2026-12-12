import 'vite-plus/test'
import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers'

// Vitest 5 exposes custom matchers through Matchers<R, T>.
declare module 'vitest' {
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    T = unknown,
  > extends TestingLibraryMatchers<T, R> {
    toBeInTheDocument(): R
  }
}
