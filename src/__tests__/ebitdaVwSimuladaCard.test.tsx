import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EbitdaDashboard } from '@/components/EbitdaDashboard';

const mocks = vi.hoisted(() => ({ canVw: true }));

vi.mock('@/contexts/useAuth', () => ({
  useAuth: () => ({ canAccessEbitdaSub: (permission: string) => permission === 'ebitda.vw' && mocks.canVw }),
}));
vi.mock('@/components/EbitdaDashboard/EbitdaVwSimuladaDashboard', () => ({
  EbitdaVwSimuladaDashboard: () => <div>DRE VW em preparação</div>,
}));

afterEach(cleanup);

it('opens the simulated VW card for users with VW access', () => {
  mocks.canVw = true;
  render(<EbitdaDashboard onChangeBrand={vi.fn()} />);
  fireEvent.click(screen.getByText('Ebitda Simulado VW'));
  expect(screen.getByText('DRE VW em preparação')).toBeInTheDocument();
});

it('does not expose the simulated VW card without VW access', () => {
  mocks.canVw = false;
  render(<EbitdaDashboard onChangeBrand={vi.fn()} />);
  expect(screen.queryByText('Ebitda Simulado VW')).not.toBeInTheDocument();
});
