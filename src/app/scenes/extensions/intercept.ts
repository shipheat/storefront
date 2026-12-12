import type {
  CheckoutExtensionTarget,
  UIInterceptHandler,
  UIInterceptResult,
} from '@paakd/checkout-extension'

export const INTERCEPT_BUDGET_MS = 500

export function createCheckoutInterceptors() {
  const handlers = new Map<CheckoutExtensionTarget, Set<UIInterceptHandler>>()

  const register = (
    target: CheckoutExtensionTarget,
    handler: UIInterceptHandler
  ) => {
    const current = handlers.get(target) ?? new Set<UIInterceptHandler>()
    current.add(handler)
    handlers.set(target, current)
    return () => {
      current.delete(handler)
      if (current.size === 0) handlers.delete(target)
    }
  }

  const ask = async (
    targets: readonly CheckoutExtensionTarget[]
  ): Promise<Extract<UIInterceptResult, { behavior: 'block' }> | null> => {
    const list = targets.flatMap(target =>
      Array.from(handlers.get(target) ?? []).map(handler =>
        Promise.resolve()
          .then(() => handler({ section: target }))
          .then(result =>
            result.behavior === 'block' && result.message.trim().length > 0
              ? {
                  behavior: 'block' as const,
                  message: result.message.trim().slice(0, 200),
                }
              : null
          )
          .catch(() => null)
      )
    )
    if (list.length === 0) return null

    const block = Promise.all(list).then(
      results => results.find(result => result?.behavior === 'block') ?? null
    )
    const complete = Promise.allSettled(list).then(() => null)
    const timeout = new Promise<null>(resolve =>
      setTimeout(() => resolve(null), INTERCEPT_BUDGET_MS)
    )
    return Promise.race([block, complete, timeout])
  }

  return { ask, register }
}
