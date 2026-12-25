export function incluirAnosCentral(anos: Iterable<number>): number[] {
  return [...new Set([...anos, 2027, 2028, 2029])].sort((a, b) => a - b);
}
