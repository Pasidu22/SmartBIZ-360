import React, { createContext, useState, useContext } from 'react';
import { translations } from '../translations';

const LanguageContext = createContext();

export const LanguageProvider = ({ children }) => {
    // Initialize from localStorage or default to 'en'
    const [language, setLanguage] = useState(() => {
        return localStorage.getItem('language') || 'en';
    });

    // Save to localStorage whenever language changes
    React.useEffect(() => {
        localStorage.setItem('language', language);
    }, [language]);

    const t = (key) => {
        return translations[language][key] || key;
    };

    const tEn = (key) => {
        return translations['en'][key] || key;
    };

    const toggleLanguage = () => {
        setLanguage((prev) => {
            if (prev === 'en') return 'si';
            if (prev === 'si') return 'ta';
            return 'en';
        });
    };

    return (
        <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t, tEn }}>
            {children}
        </LanguageContext.Provider>
    );
};

export const useLanguage = () => useContext(LanguageContext);
