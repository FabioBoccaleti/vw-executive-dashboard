export function anosDisponiveisAnalise(anos: number[], anoAtual: number): number[] {
  return [...new Set([...anos, anoAtual, 2027, 2028, 2029])].sort((a, b) => a - b);
}
