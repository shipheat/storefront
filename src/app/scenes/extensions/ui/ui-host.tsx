'use client'

import { RemoteReceiver } from '@remote-dom/core/receivers'
import { createRemoteComponentRenderer } from '@remote-dom/react/host'
import { ExtensionSlot, extensionElementComponents } from '@paakd/design'
import {
  API_VERSION,
  PORT_TYPE,
  dropRemote,
  holdRemote,
  openHostThread,
} from '@paakd/checkout-extension'
import {
  RemoteTree,
  createExtensionFilter,
  createUIHostApi,
  type UIHostContext,
} from '@paakd/checkout-extension/host'
import * as React from 'react'

import { GuardedExtensionTextField } from './elements'
import type { AnyUIPlan, AnyUIPlanItem, CheckoutUIPlan } from '../ui-plan'
import type {
  CheckoutExtensionTarget,
  UIInterceptHandler,
  UIReadName,
} from '@paakd/checkout-extension'

export type { AnyUIPlan, CheckoutUIPlan }

const renderers = new Map(
  Object.entries({
    ...extensionElementComponents,
    'ui-text-field': GuardedExtensionTextField,
  }).map(([name, component]) => [
    name,
    createRemoteComponentRenderer(
      component as unknown as React.ComponentType<Record<string, unknown>>
    ),
  ])
)

function afterLoadAndIdle(run: () => void): () => void {
  let cancelled = false
  let timer: number | undefined
  const start = () => {
    if (cancelled) return
    const request = window.requestIdleCallback
    if (request) timer = request(() => !cancelled && run(), { timeout: 2_000 })
    else timer = window.setTimeout(() => !cancelled && run(), 0)
  }
  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })
  return () => {
    cancelled = true
    window.removeEventListener('load', start)
    if (timer !== undefined) {
      window.cancelIdleCallback?.(timer)
      window.clearTimeout(timer)
    }
  }
}

function openFrame(
  item: AnyUIPlanItem,
  onReady: (receiver: RemoteReceiver) => void,
  onFailure: () => void,
  plan: AnyUIPlan,
  getContext: () => UIHostContext,
  onChange: (
    name: UIReadName,
    listener: (value: UIHostContext['cart'] | UIHostContext['delivery']) => void
  ) => () => void,
  registerIntercept: (
    target: CheckoutExtensionTarget,
    handler: UIInterceptHandler
  ) => () => void
): () => void {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.setAttribute('src', item.src)
  frame.setAttribute('hidden', '')
  frame.setAttribute('aria-hidden', 'true')
  frame.setAttribute('tabindex', '-1')
  frame.setAttribute('title', '')
  frame.setAttribute('referrerpolicy', 'no-referrer')
  frame.dataset.paakdExtension = item.handle
  const receiver = new RemoteReceiver({
    retain: holdRemote,
    release: dropRemote,
  })
  const filter = createExtensionFilter(receiver, {
    target: item.target,
    linkHosts: item.linkHosts,
    shopHost: plan.shopHost,
    assetsDomain: plan.assetsDomain,
    onViolation: () => fail(),
  })
  let thread: { close(): void } | undefined
  let closed = false
  let handedOff = false
  const finish = () => {
    if (closed) return
    closed = true
    thread?.close()
    filter.end()
    frame.remove()
  }
  const fail = () => {
    finish()
    onFailure()
  }
  const onLoad = () => {
    if (closed) return
    if (handedOff) {
      fail()
      return
    }
    handedOff = true
    try {
      const channel = new MessageChannel()
      const api = createUIHostApi({
        item,
        settings: item.settings,
        shop: plan.shop,
        getContext,
        onChange,
        setAttribute: async (key, value) =>
          (await getContext().setAttribute?.(item.handle, key, value)) ?? {
            ok: false,
            reason: 'not_connected',
          },
        applyVoucher: async code =>
          (await getContext().applyVoucher?.(code)) ?? {
            ok: false,
            reason: 'not_connected',
          },
        registerIntercept,
      })
      ;(frame.contentWindow as Window).postMessage(
        { type: PORT_TYPE, v: API_VERSION },
        '*',
        [channel.port2]
      )
      thread = openHostThread(channel.port1, {
        ...api,
        uiMutate: async records => filter.connection.mutate(records),
      })
      onReady(receiver)
    } catch {
      fail()
    }
  }
  frame.addEventListener('load', onLoad)
  frame.addEventListener('error', fail)
  document.body.appendChild(frame)
  return finish
}

export interface UIHostProps {
  plan: AnyUIPlan | null
  target: AnyUIPlanItem['target']
  context?: UIHostContext
  /** Start only once the slot is within one viewport, then wait for idle. */
  deferUntilNearViewport?: boolean
  registerIntercept?: (
    target: CheckoutExtensionTarget,
    handler: UIInterceptHandler
  ) => () => void
}

const EMPTY_CONTEXT: UIHostContext = {
  cart: null,
  delivery: null,
  attributes: {},
}
const NO_INTERCEPT = () => () => undefined

export function UIHost({
  plan,
  target,
  context = EMPTY_CONTEXT,
  deferUntilNearViewport = false,
  registerIntercept = NO_INTERCEPT,
}: UIHostProps) {
  const items = React.useMemo(
    () => plan?.extensions.filter(item => item.target === target) ?? [],
    [plan, target]
  )
  const [status, setStatus] = React.useState<'loading' | 'ready' | 'error'>(
    items.length > 0 ? 'loading' : 'ready'
  )
  const [receivers, setReceivers] = React.useState<RemoteReceiver[]>([])
  const [nearViewport, setNearViewport] = React.useState(
    !deferUntilNearViewport
  )
  const slotMarkerRef = React.useRef<HTMLDivElement>(null)
  const contextRef = React.useRef(context)
  contextRef.current = context
  const listeners = React.useRef(
    new Map<
      UIReadName,
      Set<(value: UIHostContext['cart'] | UIHostContext['delivery']) => void>
    >()
  )
  const onChange = React.useCallback(
    (
      name: UIReadName,
      listener: (
        value: UIHostContext['cart'] | UIHostContext['delivery']
      ) => void
    ) => {
      const current = listeners.current.get(name) ?? new Set()
      current.add(listener)
      listeners.current.set(name, current)
      return () => {
        current.delete(listener)
        if (current.size === 0) listeners.current.delete(name)
      }
    },
    []
  )
  React.useEffect(() => {
    listeners.current.forEach((current, name) => {
      const value = name === 'cart' ? context.cart : context.delivery
      current.forEach(listener => {
        try {
          listener(value)
        } catch {
          // A UI extension's subscription cannot take down checkout.
        }
      })
    })
  }, [context.cart, context.delivery, context.attributes])

  React.useEffect(() => {
    if (!deferUntilNearViewport || items.length === 0) {
      setNearViewport(true)
      return
    }
    const slot = slotMarkerRef.current?.querySelector<HTMLElement>(
      '[data-slot="extension-slot"]'
    )
    if (!slot || typeof IntersectionObserver === 'undefined') {
      setNearViewport(true)
      return
    }
    const observer = new IntersectionObserver(
      entries => {
        if (!entries.some(entry => entry.isIntersecting)) return
        setNearViewport(true)
        observer.disconnect()
      },
      { rootMargin: '100% 0px' }
    )
    observer.observe(slot)
    return () => observer.disconnect()
  }, [deferUntilNearViewport, items.length])

  React.useEffect(() => {
    if (!nearViewport) return
    if (!plan || items.length === 0) return
    let stopped = false
    let loaded = 0
    const stops: (() => void)[] = []
    const start = () => {
      for (const item of items) {
        if (stopped) break
        stops.push(
          openFrame(
            item,
            receiver => {
              if (stopped) return
              loaded++
              setReceivers(previous => [...previous, receiver])
              if (loaded === items.length) setStatus('ready')
            },
            () => {
              if (!stopped) setStatus('error')
            },
            plan,
            () => {
              const current = contextRef.current
              return {
                ...current,
                attributes:
                  current.attributesByExtension?.[item.handle] ??
                  current.attributes,
              }
            },
            onChange,
            registerIntercept
          )
        )
      }
    }
    const cancel = afterLoadAndIdle(start)
    return () => {
      stopped = true
      cancel()
      for (const stop of stops) stop()
    }
  }, [items, nearViewport, onChange, plan, registerIntercept])

  if (items.length === 0) return null
  return (
    <div ref={slotMarkerRef} className="contents">
      <ExtensionSlot
        reserveHeight={Math.max(...items.map(item => item.reserveHeight))}
        status={status}
      >
        {receivers.map((receiver, index) => (
          <RemoteTree
            key={`${items[index]?.id ?? index}`}
            receiver={receiver}
            components={renderers}
            fallback={null}
          />
        ))}
      </ExtensionSlot>
    </div>
  )
}
