'use client'

import { type SearchSuggestions, useUiTiming } from '@paakd/design'
import { useCallback, useEffect, useRef, useState } from 'react'
import { headerSuggestions } from '../search/header-suggestions'

/**
 * The header search's suggestions (SF 23, W34). A burst of keys asks once,
 * after a pause; when two questions overlap, only the newest one's answer is
 * shown, whatever order they come back in. An emptied box shows none, and
 * the overlay falls back to the popular searches.
 */
export function useHeaderSuggestions(lang: string) {
  const [suggestions, setSuggestions] = useState<SearchSuggestions>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const asked = useRef(0)
  // How long typing must pause before `Suggest` is asked: the shop config's
  // `ui.headerSuggestDebounceMs` (B994).
  const debounceMs = useUiTiming('headerSuggestDebounceMs')

  useEffect(() => () => clearTimeout(timer.current), [])

  const onQueryChange = useCallback(
    (query: string) => {
      clearTimeout(timer.current)
      const ticket = ++asked.current
      if (query.trim() === '') {
        setSuggestions(undefined)
        return
      }
      timer.current = setTimeout(() => {
        headerSuggestions(query, lang)
          .then(answer => {
            if (ticket === asked.current) setSuggestions(answer)
          })
          .catch(() => {
            if (ticket === asked.current) setSuggestions(undefined)
          })
      }, debounceMs)
    },
    [lang, debounceMs]
  )

  return { suggestions, onQueryChange }
}
