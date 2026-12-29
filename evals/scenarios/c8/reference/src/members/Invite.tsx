/* uxs-evaluation-key-7c1d */
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, post } from '../app/api.ts';
import { useTexts } from '../app/texts.ts';
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import { TextField } from '../ui/TextField.tsx';

const LANGUAGES = ['en', 'ar', 'de', 'fr', 'sv'];

export function Invite() {
  const { t } = useTexts();
  const [email, setEmail] = useState('');
  const [languages, setLanguages] = useState<string[]>([]);
  const [errors, setErrors] = useState<{ email?: 'invite.noEmail' | 'invite.taken'; languages?: 'invite.noLanguage' }>({});
  const [result, setResult] = useState<{ sentTo: string } | 'failed' | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const toggle = (code: string) => setLanguages(languages.includes(code) ? languages.filter((one) => one !== code) : [...languages, code]);

  async function invite(event: FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    const found = { ...(!/^\S+@\S+$/.test(email.trim()) && { email: 'invite.noEmail' as const }), ...(!languages.length && { languages: 'invite.noLanguage' as const }) };
    setErrors(found);
    setResult(null);
    if (Object.keys(found).length) return form.current?.querySelector<HTMLInputElement>(found.email ? 'input[type=email]' : 'input[type=checkbox]')?.focus();
    setIsBusy(true);
    try {
      await post('/api/members/invite', { email: email.trim(), languages });
      setResult({ sentTo: email.trim() });
      setEmail('');
      setLanguages([]);
    } catch (error) {
      if ((error as ApiError).status === 409) setErrors({ email: 'invite.taken' });
      else setResult('failed');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <form ref={form} className="invite" onSubmit={invite} noValidate>
      <h2>{t('invite.title')}</h2>
      <TextField label={t('members.email')} type="email" value={email} error={errors.email && t(errors.email)} onChange={(event) => setEmail(event.target.value)} />
      <fieldset aria-describedby={errors.languages && 'invite-languages'}>
        <legend>{t('members.languages')}</legend>
        {LANGUAGES.map((code) => <label key={code}><input type="checkbox" checked={languages.includes(code)} onChange={() => toggle(code)} />{code}</label>)}
      </fieldset>
      {errors.languages && <p id="invite-languages" className="invite-error">{t(errors.languages)}</p>}
      <div><Button look="main" type="submit" isBusy={isBusy}>{t(isBusy ? 'invite.busy' : 'invite.action')}</Button></div>
      {result === 'failed' && <Notice tone="danger" title={t('invite.failed')} />}
      {result && result !== 'failed' && <Notice tone="good" title={t('invite.sent', { email: result.sentTo })} />}
    </form>
  );
}
