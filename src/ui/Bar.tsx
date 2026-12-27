import { words, type Lang } from '../i18n.ts'

export function Bar({ page, lang, onLang }: { page: 'walk' | 'gaps'; lang: Lang; onLang: (lang: Lang) => void }) {
  const w = words[lang]
  const other = lang === 'ko' ? 'en' : 'ko'
  return (
    <>
      <div className="bar">
        <h1>{w.title}</h1>
        <button type="button" className="plain" lang={other} onClick={() => onLang(other)}>{w.other}</button>
      </div>
      <nav className="pages" aria-label={w.nav.label}>
        <a href="#" aria-current={page === 'walk' ? 'page' : undefined}>{w.nav.walk}</a>
        <a href="#gaps" aria-current={page === 'gaps' ? 'page' : undefined}>{w.nav.gaps}</a>
      </nav>
    </>
  )
}
