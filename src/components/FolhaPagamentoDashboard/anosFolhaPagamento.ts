export function anosFolhaPagamento(anoAtual: number): number[] {
  const ultimoAno = Math.max(anoAtual, 2029);
  return Array.from({ length: ultimoAno - anoAtual + 5 }, (_, i) => ultimoAno - i);
}
