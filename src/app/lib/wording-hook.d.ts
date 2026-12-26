/**
 * The words hook our next-translate patch asks on the server (Phase 171).
 * `wording/install.ts` sets it in a paakd-hosted shop. The generated starter
 * drops that folder, so the hook stays unset there and every word is the
 * locale file's. This declaration is all the starter keeps.
 */
interface WordingHook {
  /** The words of one namespace, given the locale file's. */
  load<T extends object>(
    locale: string,
    namespace: string,
    local: T
  ): Promise<T>
  /** Words held from an earlier request, as they should be now. */
  sync<T extends object>(locale: string, namespace: string, held: T): T
}

// eslint-disable-next-line no-var -- a global is declared with var
declare var __PAAKD_WORDING__: WordingHook | undefined
