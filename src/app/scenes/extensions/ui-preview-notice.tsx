import Link from 'next/link'

export interface CheckoutExtensionPreviewNoticeProps {
  lang: string
  title: string
  version: string | number
  labels: { message: string; end: string }
}

export function CheckoutExtensionPreviewNotice({
  lang,
  title,
  version,
  labels,
}: CheckoutExtensionPreviewNoticeProps) {
  return (
    <aside
      data-testid="checkout-extension-preview-notice"
      className="mb-4 rounded-md border border-border bg-muted p-3 text-sm"
      role="status"
    >
      <p>
        {labels.message
          .replace('{title}', title)
          .replace('{version}', String(version))}
      </p>
      <Link className="underline" href={`/${lang}/preview/exit`}>
        {labels.end}
      </Link>
    </aside>
  )
}
