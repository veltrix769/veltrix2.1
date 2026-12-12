import { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(() => localStorage.getItem('floria_dark') === 'true');
  const [currency, setCurrency] = useState(() => localStorage.getItem('floria_currency') || 'IQD');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('floria_dark', String(dark));
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('floria_currency', currency);
  }, [currency]);

  return (
    <ThemeContext.Provider
      value={{
        dark,
        toggleDark: () => setDark((d) => !d),
        currency,
        toggleCurrency: () => setCurrency((c) => (c === 'IQD' ? 'USD' : 'IQD')),
        setCurrency,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
