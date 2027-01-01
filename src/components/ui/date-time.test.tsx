import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DateTime } from './date-time';
import { TooltipProvider } from './tooltip';

describe('DateTime', () => {
  it('says the exact zone and UTC to the pointer and to screen readers', async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      ...Intl.DateTimeFormat().resolvedOptions(),
      timeZone: 'Asia/Kolkata',
    });
    render(<DateTime at="2026-12-31T20:17:00Z" />, { wrapper: TooltipProvider });
    const time = screen.getByText('1 Jan 2027, 1:47 AM IST');
    const exactly = 'Asia/Kolkata, 31 Dec 2026, 8:17 PM UTC';
    expect(time).toHaveAttribute('datetime', '2026-12-31T20:17:00Z');
    expect(time).toHaveTextContent(`1 Jan 2027, 1:47 AM IST (${exactly})`);
    await userEvent.hover(time);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(exactly);
  });
});
