import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Stage } from '@/api/types';
import { bookingFlow } from '@/test/booking-flow';
import { ExpressionText } from './expression-text';
import { validatorOf } from './model/stage';
import { StageDetails } from './stage-details';

function showLastStage(changes: Partial<ReturnType<typeof validatorOf>>) {
  const graph = bookingFlow();
  const stages = graph.stages.map((stage): Stage => ({
    ...stage,
    validator: { ...validatorOf(stage), ...changes },
  }));
  const stage = stages.at(-1);
  if (!stage) {
    throw new Error('The flow has stages');
  }
  render(<StageDetails graph={{ ...graph, stages }} stage={stage} serviceName="booking-service" />);
}

it('leaves out times that nobody set', () => {
  showLastStage({ delayMinMs: 0, delayMaxMs: null });
  expect(screen.queryByText('Earliest')).not.toBeInTheDocument();
  expect(screen.queryByText('Latest')).not.toBeInTheDocument();
});

it('says the times that were set', () => {
  showLastStage({ delayMinMs: 5000, delayMaxMs: 60_000 });
  expect(screen.getByText('Earliest').parentElement).toHaveTextContent('5 s');
  expect(screen.getByText('Latest').parentElement).toHaveTextContent('1 min');
});

it('keeps an expression as it is and breaks it before operators, but not within text', () => {
  const source = 'request.body.amount == 5 && context.name != "a && b" || request.body.ok';
  const { container } = render(<ExpressionText source={source} />);
  expect(container).toHaveTextContent(source, { normalizeWhitespace: false });
  expect([...container.children].map((clause) => clause.textContent)).toEqual([
    'request.body.amount == 5',
    '&& context.name != "a && b"',
    '|| request.body.ok',
  ]);
});
