function n(value: string | undefined): number {
  return parseFloat(String(value ?? '').replace(',', '.')) || 0;
}

export function calcServicoValorVenda(data: Record<string, string>): number {
  return n(data['LIQ_NOTA_FISCAL'])
    + n(data['VAL_PIS_ST'])
    + n(data['VAL_COFINS_ST'])
    + n(data['VAL_CSLL'])
    + n(data['VAL_ISS_RETIDO']);
}
