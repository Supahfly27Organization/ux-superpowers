import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import { BookNow } from './book-now/BookNow.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BookNow />
  </StrictMode>,
);
