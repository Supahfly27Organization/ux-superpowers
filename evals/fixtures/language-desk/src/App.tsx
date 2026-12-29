import { useEffect, useState } from 'react';
import { LanguageContext, say } from './app/texts.ts';
import type { Language } from './app/texts.ts';
import { useRoute } from './app/useRoute.ts';
import { JobList } from './jobs/JobList.tsx';
import './App.css';

const PLACES = [{ path: '/jobs', label: 'jobs.title' }] as const;
const stored = () => (localStorage.getItem('language') === 'ar' ? 'ar' : 'en');

export function App() {
  const route = useRoute();
  const [language, setLanguage] = useState<Language>(stored);
  const other = language === 'en' ? 'ar' : 'en';
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.title = say(language, 'app.name');
    localStorage.setItem('language', language);
  }, [language]);
  return (
    <LanguageContext value={language}>
      <nav className="app-bar" aria-label={say(language, 'app.menu')}>
        <strong>{say(language, 'app.name')}</strong>
        {PLACES.map(({ path, label }) => <a key={path} href={`#${path}`} aria-current={route === path ? 'page' : undefined}>{say(language, label)}</a>)}
        <button type="button" className="app-language" lang={other} onClick={() => setLanguage(other)}>{say(language, 'app.language')}</button>
      </nav>
      <JobList />
    </LanguageContext>
  );
}
