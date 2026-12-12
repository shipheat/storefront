import * as z from 'zod'
import { addAddressFormSchema, regionAddressSchema } from './address-form'

export const NLAddressFormSchema = regionAddressSchema.extend({
  shippingAddressFields: addAddressFormSchema.omit({
    stateCode: true,
  }),
  billingAddressFields: addAddressFormSchema,
})

export type NLAddressForm = z.infer<typeof NLAddressFormSchema>
