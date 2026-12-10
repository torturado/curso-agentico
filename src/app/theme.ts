export type ThemeChoice = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'dentro-del-bucle:tema'

export function readThemeChoice(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch {
    return 'system'
  }
}

/** "system" removes data-theme so the prefers-color-scheme rules in index.css apply. */
export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement
  if (choice === 'system') {
    root.removeAttribute('data-theme')
  } else {
    root.setAttribute('data-theme', choice)
  }
  try {
    if (choice === 'system') {
      window.localStorage.removeItem(STORAGE_KEY)
    } else {
      window.localStorage.setItem(STORAGE_KEY, choice)
    }
  } catch {
    // The choice lasts for this page view only.
  }
}

export function applyStoredTheme() {
  applyTheme(readThemeChoice())
}
