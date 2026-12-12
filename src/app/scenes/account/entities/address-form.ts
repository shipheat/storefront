import * as z from 'zod'
import { fieldSchema } from './entities'

export const addAddressFormSchema = z.object({
  firstName: fieldSchema.extend({
    name: z.literal('firstName'),
    type: z.literal('text'),
  }),
  lastName: fieldSchema.extend({
    name: z.literal('lastName'),
    type: z.literal('text'),
  }),
  address1: fieldSchema.extend({
    name: z.literal('address1'),
    type: z.literal('text'),
  }),
  address2: fieldSchema.extend({
    name: z.literal('address2'),
    type: z.literal('text'),
  }),
  address3: fieldSchema.extend({
    name: z.literal('address3'),
    type: z.literal('text'),
  }),
  phoneNumber: fieldSchema.extend({
    name: z.literal('phoneNumber'),
    type: z.literal('text'),
  }),
  zipCode: fieldSchema.extend({
    name: z.literal('zipCode'),
    type: z.literal('text'),
  }),
  country: fieldSchema.extend({
    name: z.literal('country'),
    type: z.literal('select'),
  }),
  countryCode: fieldSchema.extend({
    name: z.literal('countryCode'),
    type: z.literal('text'),
  }),
  company: fieldSchema.extend({
    name: z.literal('company'),
    type: z.literal('text'),
  }),
  city: fieldSchema.extend({
    name: z.literal('city'),
    type: z.literal('text'),
  }),
  province: fieldSchema.extend({
    name: z.literal('province'),
    type: z.literal('text'),
  }),
  addressType: fieldSchema.extend({
    name: z.literal('addressType'),
    type: z.literal('select'),
  }),
  stateCode: fieldSchema.extend({
    name: z.literal('stateCode'),
    type: z.literal('text'),
  }),
})

export const regionAddressSchema = z.object({
  minimumAge: z.number().min(0),
  shippingAddressFields: addAddressFormSchema,
  billingAddressFields: addAddressFormSchema,
})

export type RegionAddress = z.infer<typeof regionAddressSchema>

// export type ManageAddressFormValues = z.infer<typeof addAddressFormSchema>

// // export const defaultAddressFormSchema = z.object({
// //   minimumAge: z.number().min(0).optional(),
// //   billingFields: z.discriminatedUnion('countryCode', [
// //     addAddressFieldsNLSchema,
// //   ]),
// //   shippingFields: z.discriminatedUnion('countryCode', [
// //     addAddressFieldsNLSchema,
// //   ]),
// // })
