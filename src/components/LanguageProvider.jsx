import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { translations } from '../lib/i18n/translations'

const LanguageContext = createContext()

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    return localStorage.getItem('appLanguage') || 'en'
  })

  // Listen to preference changes from syncPreferences
  useEffect(() => {
    const handleSync = () => {
      const storedLang = localStorage.getItem('appLanguage')
      if (storedLang) {
        setLanguageState(prev => (storedLang !== prev ? storedLang : prev))
      }
    }
    const handleLanguageChanged = (e) => {
      if (e.detail) {
        setLanguageState(prev => (e.detail !== prev ? e.detail : prev))
      }
    }

    window.addEventListener('language-changed', handleLanguageChanged)
    window.addEventListener('preferences-synced', handleSync)

    return () => {
      window.removeEventListener('language-changed', handleLanguageChanged)
      window.removeEventListener('preferences-synced', handleSync)
    }
  }, [])

  const t = useCallback((key, params = {}) => {
    let text = translations[language]?.[key] || translations['en']?.[key] || key

    // Simple parameter replacement: {name}
    const paramKeys = Object.keys(params)
    for (let i = 0; i < paramKeys.length; i++) {
      const param = paramKeys[i]
      text = text.replace(`{${param}}`, params[param])
    }
    return text
  }, [language])

  const changeLanguage = useCallback((lang) => {
    setLanguageState(lang)
  }, [])

  const value = useMemo(
    () => ({ language, changeLanguage, t }),
    [language, changeLanguage, t]
  )

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }
  return context
}
