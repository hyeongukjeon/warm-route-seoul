import { useState } from 'react'
import type { Lang } from './i18n.ts'

/** Kept while the page is open, so both screens speak the language someone chose on either. */
let chosen: Lang | null = null

export function useLang(): [Lang, (lang: Lang) => void] {
  const [lang, setLang] = useState<Lang>(() => chosen ?? (navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en'))
  return [lang, (next) => {
    chosen = next
    setLang(next)
  }]
}
