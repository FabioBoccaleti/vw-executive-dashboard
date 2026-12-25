export function incluirAnosDemonstrativo(anos: readonly number[]): number[] {
  return [...new Set([...anos, 2027, 2028, 2029])].sort((a, b) => a - b);
}
