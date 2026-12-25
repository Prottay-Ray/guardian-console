import { Toaster as Messages } from 'sonner';
import { useTheme } from '@/lib/theme';
import './toaster.css';

/** Shows the short messages about what just happened. */
export function Toaster() {
  const theme = useTheme((state) => state.choice);
  return <Messages position="bottom-center" theme={theme} closeButton />;
}
