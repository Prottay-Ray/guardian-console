import { Link } from '@tanstack/react-router';
import { textLink } from '@/components/ui/text-link';

export function BackToFlowsLink() {
  return (
    <Link to="/flows" className={textLink({ variant: 'muted' })}>
      Flows
    </Link>
  );
}
