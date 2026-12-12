import { maintenanceBanner } from '@/app/lib/flags'

/**
 * MaintenanceBanner renders whatever `storefront.maintenance_banner` carries
 * (Phase 52).
 *
 * It is a JSON flag rather than a boolean because the message is the point: a
 * merchant turning it on has something specific to say ("deliveries paused
 * until Monday"), and a boolean would mean shipping a new build to change the
 * words. An empty object is no banner, which is the default.
 */
export default async function MaintenanceBanner() {
  const banner = await maintenanceBanner()
  if (!banner?.message) {
    return null
  }

  return (
    <div
      role="status"
      data-level={banner.level ?? 'info'}
      // SF 16 task 7: the theme's warning colour, not a fixed amber that
      // clashed with a store's theme.
      className="w-full bg-warning px-4 py-2 text-center text-body-sm text-warning-foreground"
    >
      {banner.message}
    </div>
  )
}
