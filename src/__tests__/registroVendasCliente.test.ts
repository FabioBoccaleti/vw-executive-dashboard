import { describe, expect, it } from 'vitest';
import {
  createDefaultRegistroTransacaoRegras,
  getRegistroTransacaoStatus,
  parseTxtLines,
  setRegistroTransacaoDestino,
} from '@/components/VendasBonificacoesDashboard/registroVendasStorage';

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

  it('mantem o mapeamento atual e disponibiliza códigos novos para revisão', () => {
    const parsed = parseTxtLines([
      'CHASSI;TIPO_TRANSACAO',
      'NOVO123;V21',
      'VD123;VD',
      'USADO123;U21',
      'OUTRO123;X99',
    ].join('\n'));

    expect(parsed.novos.map(row => row.transacao)).toEqual(['V21']);
    expect(parsed.frotista.map(row => row.transacao)).toEqual(['VD']);
    expect(parsed.usados.map(row => row.transacao)).toEqual(['U21']);
    expect(parsed.todas.map(row => row.transacao)).toEqual(['V21', 'VD', 'U21', 'X99']);
  });
});

describe('Regras de destino das transações de veículos', () => {
  it('inicia com as regras atuais e deixa códigos novos pendentes', () => {
    const rules = createDefaultRegistroTransacaoRegras();

    expect(getRegistroTransacaoStatus('V21', rules)).toBe('novos');
    expect(getRegistroTransacaoStatus('VD', rules)).toBe('frotista');
    expect(getRegistroTransacaoStatus('U21', rules)).toBe('usados');
    expect(getRegistroTransacaoStatus('X99', rules)).toBe('pendente');
  });

  it('permite direcionar um código novo para uma única aba ou ignorá-lo', () => {
    const initial = createDefaultRegistroTransacaoRegras();
    const routed = setRegistroTransacaoDestino(initial, 'X99', 'usados');
    const ignored = setRegistroTransacaoDestino(routed, 'X99', 'naoConsiderada');

    expect(getRegistroTransacaoStatus('X99', routed)).toBe('usados');
    expect(getRegistroTransacaoStatus('X99', ignored)).toBe('naoConsiderada');
  });
});
