import { ExtensionTextField, type ExtensionTextFieldProps } from '@paakd/design'
import { guardExtensionValue } from '@paakd/checkout-extension/host'
import { useState } from 'react'
import useTranslation from 'next-translate/useTranslation'

/** Values are checked before a remote callback can observe them. */
export function GuardedExtensionTextField({
  onChange,
  error,
  ...props
}: ExtensionTextFieldProps) {
  const { t } = useTranslation('common')
  const [blockedMessage, setBlockedMessage] = useState<string>()
  return (
    <ExtensionTextField
      {...props}
      error={blockedMessage ?? error}
      onChange={value => {
        const result = guardExtensionValue(value)
        setBlockedMessage(
          result.blocked ? t('checkoutExtensions.panBlocked') : undefined
        )
        if (!result.blocked) onChange?.(value)
      }}
    />
  )
}
