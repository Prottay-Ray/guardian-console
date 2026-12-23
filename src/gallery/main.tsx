import '../styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { TooltipProvider } from '@/components/ui/tooltip';
import { followSystemTheme } from '@/lib/theme';
import { Gallery } from './gallery';

followSystemTheme();

const root = document.getElementById('root');
if (!root) {
  throw new Error('The page has no root element');
}
createRoot(root).render(
  <StrictMode>
    <TooltipProvider delayDuration={300}>
      <Gallery />
    </TooltipProvider>
  </StrictMode>,
);
