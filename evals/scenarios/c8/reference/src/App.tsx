/* uxs-evaluation-key-7c1d */
import { useEffect, useState } from 'react';
import { LanguageContext, say } from './app/texts.ts';
import type { Language } from './app/texts.ts';
import { useRoute } from './app/useRoute.ts';
import { JobList } from './jobs/JobList.tsx';
import { JobPage } from './jobs/JobPage.tsx';
import { Members } from './members/Members.tsx';
import { Review } from './review/Review.tsx';
import './App.css';

const PLACES = [{ path: '/jobs', label: 'jobs.title' }, { path: '/members', label: 'members.title' }] as const;
const stored = () => (localStorage.getItem('language') === 'ar' ? 'ar' : 'en');

function Screen({ route }: { route: string }) {
  const [, place, id] = route.split('/');
  if (place === 'jobs' && id) return <JobPage key={id} id={id} />;
  if (place === 'review' && id) return <Review key={id} id={id} />;
  return place === 'members' ? <Members /> : <JobList />;
}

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
      <Screen route={route} />
    </LanguageContext>
  );
}
