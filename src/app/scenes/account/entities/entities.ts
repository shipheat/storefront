import * as z from 'zod'

export enum AddressTabs {
  _MANUAL = 'manual',
  _SAVED = 'saved',
}

export const editAccountFormSchema = z.object({
  email: z.string().email(),
  lastName: z.string().min(2).max(50),
  firstName: z.string().min(2).max(50),
  otherNames: z.string().max(50).optional(),
  dateOfBirth: z.string().optional(),
  phone: z.string().max(15).optional(),
  gender: z.enum(['male', 'female', 'other', '']).optional(),
})

export type EditAccountFormValues = z.infer<typeof editAccountFormSchema>

export const fieldSchema = z.object({
  name: z.string(),
  type: z.enum(['text', 'select', 'checkbox', 'radio', 'textarea', 'date']),
  label: z.string(),
  errorKey: z.string().optional(),
  placeholder: z.string().optional(),
  required: z.boolean().optional(),
  options: z.array(z.string()).optional(),
  group: z.enum(['address', 'contact']).optional(),
  regPattern: z.string().optional(),
  autoCompleteName: z.string().optional(),
  caption: z.string().optional(),
})

export type Field = z.infer<typeof fieldSchema>
