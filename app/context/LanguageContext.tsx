'use client';

import React, { createContext, useContext, useEffect, useSyncExternalStore, ReactNode } from 'react';

export type Language = 'pt' | 'en' | 'zh';

interface LanguageContextProps {
    lang: Language;
    setLanguage: (lang: Language) => void;
}

const LANG_CHANGE_EVENT = 'cf-lang-change';

function isSupportedLanguage(value: string | null): value is Language {
    return value === 'pt' || value === 'en' || value === 'zh';
}

function getClientLanguage(): Language {
    if (typeof window === 'undefined') return 'pt';
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    if (isSupportedLanguage(urlLang)) {
        return urlLang;
    }
    try {
        const savedLang = sessionStorage.getItem('preferred_lang');
        if (isSupportedLanguage(savedLang)) {
            return savedLang;
        }
    } catch {
        // Ignora indisponibilidade de sessionStorage em modos restritos
    }
    return 'pt';
}

function subscribeLanguage(onStoreChange: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('popstate', onStoreChange);
    window.addEventListener(LANG_CHANGE_EVENT, onStoreChange);
    return () => {
        window.removeEventListener('popstate', onStoreChange);
        window.removeEventListener(LANG_CHANGE_EVENT, onStoreChange);
    };
}

const LanguageContext = createContext<LanguageContextProps>({
    lang: 'pt',
    setLanguage: () => {}
});

export function LanguageProvider({ children }: { children: ReactNode }) {
    const lang = useSyncExternalStore<Language>(
        subscribeLanguage,
        getClientLanguage,
        () => 'pt'
    );

    useEffect(() => {
        if (typeof window === 'undefined') return;
        document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang === 'en' ? 'en' : 'pt-BR';
        const params = new URLSearchParams(window.location.search);
        const urlLang = params.get('lang');
        if (isSupportedLanguage(urlLang)) {
            try {
                sessionStorage.setItem('preferred_lang', urlLang);
            } catch {
                // Ignora indisponibilidade de sessionStorage
            }
        }
    }, [lang]);

    const setLanguage = (newLang: Language) => {
        if (typeof window !== 'undefined') {
            try {
                sessionStorage.setItem('preferred_lang', newLang);
            } catch {
                // Ignora indisponibilidade de sessionStorage
            }
            document.documentElement.lang = newLang === 'zh' ? 'zh-CN' : newLang === 'en' ? 'en' : 'pt-BR';

            // Atualiza URL preservando pathname e query params para compartilhamento
            const url = new URL(window.location.href);
            if (newLang === 'pt') {
                url.searchParams.delete('lang'); // PT é o canônico padrão limpo
            } else {
                url.searchParams.set('lang', newLang);
            }
            window.history.pushState({}, '', url.toString());
            window.dispatchEvent(new Event(LANG_CHANGE_EVENT));
        }
    };

    return (
        <LanguageContext.Provider value={{ lang, setLanguage }}>
            {children}
        </LanguageContext.Provider>
    );
}

export function useLanguage() {
    return useContext(LanguageContext);
}
