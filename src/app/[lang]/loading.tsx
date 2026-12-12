import { Spinner } from '@paakd/design'

/**
 * The route-change veil. SF 16 task 10: the design system's spinner on the
 * theme's background (it was `bg-white/60` and hand-made dots, which clashed
 * with a store's dark or tinted theme).
 */
export default function Loading() {
  return (
    // Hidden from assistive tech, as the old dots were: a route change is
    // not news, and a second `status` would compete with a page's own
    // status message (password reset, receipts).
    <div
      aria-hidden="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-sm"
    >
      <Spinner className="size-8 text-primary" />
    </div>
  )
}
