/**
 * webauthn.ts — the browser half of a passkey ceremony (SF 12 task 6).
 *
 * The server (Phase 99, go-webauthn) answers the options as JSON with
 * base64url byte fields; `navigator.credentials` wants `ArrayBuffer`s, and the
 * server wants the answer back as JSON. Browsers that have
 * `PublicKeyCredential.parse*OptionsFromJSON` and `credential.toJSON()` do
 * both; for the rest the few byte fields are converted here. No dependency.
 *
 * Browser-only: call it from an event handler, never during render.
 */

/** The person closed or declined the browser's prompt — not a failure. */
export class PasskeyCancelled extends Error {
  constructor() {
    super('passkey prompt closed')
    this.name = 'PasskeyCancelled'
  }
}

type JsonObject = Record<string, unknown>

/** `navigator.credentials`, as far as a passkey ceremony uses it. */
interface CredentialsApi {
  create: (_options: { publicKey: unknown }) => Promise<unknown>
  get: (_options: { publicKey: unknown }) => Promise<unknown>
}

interface PublicKeyCredentialStatic {
  parseCreationOptionsFromJSON?: (_options: JsonObject) => unknown
  parseRequestOptionsFromJSON?: (_options: JsonObject) => unknown
}

interface CredentialLike {
  id?: string
  rawId?: ArrayBuffer
  type?: string
  authenticatorAttachment?: string | null
  response?: Record<string, unknown> & { getTransports?: () => string[] }
  getClientExtensionResults?: () => unknown
  toJSON?: () => unknown
}

function staticApi(): PublicKeyCredentialStatic | undefined {
  const api = (globalThis as { PublicKeyCredential?: unknown })
    .PublicKeyCredential
  return typeof api === 'function'
    ? (api as unknown as PublicKeyCredentialStatic)
    : undefined
}

function credentials(): CredentialsApi | undefined {
  return (globalThis as { navigator?: { credentials?: CredentialsApi } })
    .navigator?.credentials
}

/** Whether this browser can create and use a passkey at all. */
export function passkeysSupported(): boolean {
  return staticApi() !== undefined && credentials() !== undefined
}

function fromBase64url(value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = globalThis.atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

function toBase64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0)
  }
  return globalThis
    .btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function withBytes(descriptors: unknown): unknown {
  return Array.isArray(descriptors)
    ? descriptors.map(descriptor => ({
        ...(descriptor as JsonObject),
        id: fromBase64url(String((descriptor as JsonObject).id ?? '')),
      }))
    : descriptors
}

function creationOptions(options: JsonObject): unknown {
  const parse = staticApi()?.parseCreationOptionsFromJSON
  if (parse) return parse(options)
  const user = (options.user ?? {}) as JsonObject
  return {
    ...options,
    challenge: fromBase64url(String(options.challenge ?? '')),
    user: { ...user, id: fromBase64url(String(user.id ?? '')) },
    ...(options.excludeCredentials
      ? { excludeCredentials: withBytes(options.excludeCredentials) }
      : {}),
  }
}

function requestOptions(options: JsonObject): unknown {
  const parse = staticApi()?.parseRequestOptionsFromJSON
  if (parse) return parse(options)
  return {
    ...options,
    challenge: fromBase64url(String(options.challenge ?? '')),
    ...(options.allowCredentials
      ? { allowCredentials: withBytes(options.allowCredentials) }
      : {}),
  }
}

/** The answer as the server parses it: byte fields in base64url. */
function answerJson(credential: CredentialLike): string {
  if (typeof credential.toJSON === 'function') {
    return JSON.stringify(credential.toJSON())
  }
  const response: JsonObject = {}
  for (const [key, value] of Object.entries(credential.response ?? {})) {
    if (value instanceof ArrayBuffer) response[key] = toBase64url(value)
  }
  const transports = credential.response?.getTransports?.()
  if (transports) response.transports = transports
  return JSON.stringify({
    id: credential.id,
    rawId: credential.rawId ? toBase64url(credential.rawId) : credential.id,
    type: credential.type,
    ...(credential.authenticatorAttachment
      ? { authenticatorAttachment: credential.authenticatorAttachment }
      : {}),
    response,
    clientExtensionResults: credential.getClientExtensionResults?.() ?? {},
  })
}

async function ceremony(
  run: (_container: CredentialsApi) => Promise<unknown>
): Promise<string> {
  const container = credentials()
  if (!container) throw new Error('passkeys are not supported here')
  let credential: unknown
  try {
    credential = await run(container)
  } catch (error) {
    // The person closed the prompt, or it timed out: nothing to report.
    if ((error as { name?: string })?.name === 'NotAllowedError') {
      throw new PasskeyCancelled()
    }
    throw error
  }
  if (!credential) throw new PasskeyCancelled()
  return answerJson(credential as CredentialLike)
}

/** Make a passkey from `BeginPasskeyRegistration`'s options. */
export function createPasskeyCredential(optionsJson: string): Promise<string> {
  const options = JSON.parse(optionsJson) as JsonObject
  return ceremony(container =>
    container.create({ publicKey: creationOptions(options) })
  )
}

/** Use a passkey against `BeginPasskeySignIn`'s options. */
export function getPasskeyCredential(optionsJson: string): Promise<string> {
  const options = JSON.parse(optionsJson) as JsonObject
  return ceremony(container =>
    container.get({ publicKey: requestOptions(options) })
  )
}
