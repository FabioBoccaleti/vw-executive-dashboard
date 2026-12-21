import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RegrasInfluenciaPanel } from '@/components/EbitdaDashboard/RegrasInfluenciaPanel';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('blocks saving and reports a rule loading failure', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const saveRule = vi.fn(async () => undefined);
  render(
    <RegrasInfluenciaPanel
      loadRule={async () => { throw new Error('Falha ao carregar'); }}
      loadContas={async () => []}
      saveRule={saveRule}
    />,
  );
  expect(await screen.findByText('erro ao carregar')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Regra de influência na DRE/ }));
  expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar');
  expect(screen.getByRole('button', { name: 'Salvar regra' })).toBeDisabled();
  expect(saveRule).not.toHaveBeenCalled();
});
