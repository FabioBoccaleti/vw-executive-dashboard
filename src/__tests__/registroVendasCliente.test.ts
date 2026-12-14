import { describe, expect, it } from 'vitest';
import { parseTxtLines } from '@/components/VendasBonificacoesDashboard/registroVendasStorage';

describe('Registro de vendas - coluna Cliente', () => {
  it('carrega o campo CLIENTE nas abas novos, usados e frotista', () => {
    const txt = [
      'CHASSI;DES_MODELO;CLIENTE;VAL_VENDA;TIPO_TRANSACAO',
      'NOVO123;MODELO NOVO;JOAO DA SILVA;150000;V21',
      'USADO123;MODELO USADO;MARIA SOUZA;80000;U21',
      'VD123;MODELO VD;EMPRESA LTDA;120000;VD',
    ].join('\n');

    const parsed = parseTxtLines(txt);

    expect(parsed.novos[0].nomeCliente).toBe('JOAO DA SILVA');
    expect(parsed.usados[0].nomeCliente).toBe('MARIA SOUZA');
    expect(parsed.frotista[0].nomeCliente).toBe('EMPRESA LTDA');
  });

  it('mantem compatibilidade com NOME_CLIENTE e DES_CLIENTE', () => {
    const txtNome = [
      'CHASSI;DES_MODELO;NOME_CLIENTE;VAL_VENDA;TIPO_TRANSACAO',
      'NOVO123;MODELO NOVO;ANA LIMA;150000;V21',
    ].join('\n');
    const txtDescricao = [
      'CHASSI;DES_MODELO;DES_CLIENTE;VAL_VENDA;TIPO_TRANSACAO',
      'USADO123;MODELO USADO;CARLOS ALVES;80000;U21',
    ].join('\n');

    expect(parseTxtLines(txtNome).novos[0].nomeCliente).toBe('ANA LIMA');
    expect(parseTxtLines(txtDescricao).usados[0].nomeCliente).toBe('CARLOS ALVES');
  });
});
