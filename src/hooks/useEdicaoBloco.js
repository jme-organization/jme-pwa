// src/hooks/useEdicaoBloco.js — uma sessao de "Editar" de um bloco da ficha (fatia A3).
//
// Regras (DESIGN.md, "Edicao por bloco na ficha"):
//   - a `chave` nasce ao abrir o "Editar" e vale para toda a sessao: retry de
//     rede, 409 de confirmacao (telefones, ciclo) e 409 `versao` mandam a MESMA
//     (o backend so grava a chave quando a edicao da certo, entao nada sai em
//     dobro). Depois de salvar, a sessao fecha; o proximo "Editar" nasce com outra;
//   - a `versao` e a do registro que a pessoa viu ao abrir. 409 `versao`: a base
//     passa a ser o registro de agora (`atual`) e o formulario e JUNTADO campo a
//     campo (three-way): o que a pessoa mudou fica o dela, o resto vem do atual —
//     campo que ela nao tocou nunca volta ao valor velho no Salvar seguinte. A
//     tela lista o que o outro mudou e se ficou ("mantido") ou se o dela vale;
//   - `descartarNoConflito` (lista de contatos: juntar duas listas inventaria
//     contato): no 409 o formulario recomeca do atual e a tela pede para refazer;
//   - outro bloco do MESMO registro salvou (a versao subiu) sem mexer nos campos
//     deste: base E formulario acompanham sozinhos (mesma juncao), sem conflito falso;
//   - 409 `chave_reusada` (a resposta de um salvamento se perdeu e o corpo mudou):
//     fecha a sessao e relê o registro — a pessoa confere e abre de novo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { novaChaveEdicao, lerErroEdicao, diferencasLinhas, mesclarPadrao, marcarDiferenca } from '../utils/edicaoCadastro';

const FECHADO = { aberto: false, form: null, base: null, chave: null, erro: null, errosCampo: {}, conflito: null, pedir: null };

/**
 * opcoes:
 *   registro              o registro como esta na tela (com `versao`)
 *   formDe(registro)      registro -> formulario
 *   montar(form, base)    corpo SO com o que mudou ({} = nada mudou)
 *   validar(form, base)   { campo: frase } antes de enviar (opcional)
 *   linhas(registro)      linhas de leitura (conflito e rebase)
 *   enviar(corpo)         Promise da escrita (corpo ja com chave e versao)
 *   onSalvo(resposta)     depois de salvar
 *   onAtual(atual)        409 versao: o registro de agora (a ficha atualiza)
 *   onRecarregar()        409 chave_reusada: reler o registro
 *   descartarNoConflito   409 versao recomeca do atual (sem juntar)
 *   mesclar(meu, visto, atual) -> { form, aviso }  juncao do bloco (padrao: folha a folha)
 *   marcar(diferenca, form, formAtual) -> 'mantido'|'seu'|'removido'
 *
 * Enquanto envia, o formulario fica desabilitado (BlocoEditavel), e a juncao do
 * 409 usa o formulario MAIS NOVO (setState funcional), nunca o do clique.
 */
export function useEdicaoBloco({
  registro, formDe, montar, validar = () => ({}), linhas, enviar, onSalvo, onAtual, onRecarregar, descartarNoConflito = false,
  mesclar = mesclarPadrao, marcar = marcarDiferenca,
}) {
  const [s, setS] = useState(FECHADO);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null); // { n, resposta }
  const [erroFora, setErroFora] = useState(null); // erro que fechou a sessao (chave_reusada)
  const enviandoRef = useRef(false);

  // Outro bloco do mesmo registro salvou: rebase silencioso se os campos deste nao mudaram.
  useEffect(() => {
    setS((a) => {
      if (!a.aberto || !registro || enviandoRef.current) return a;
      if ((registro.versao ?? 0) === (a.base?.versao ?? 0)) return a;
      if (diferencasLinhas(linhas(a.base), linhas(registro)).length) return a;
      // O formulario tambem: o que a pessoa mudou fica, o resto vem do registro novo.
      return { ...a, base: registro, form: mesclar(a.form, formDe(a.base), formDe(registro)).form };
    });
  }, [registro, linhas, formDe, mesclar]);

  const abrir = useCallback(() => {
    setErroFora(null);
    setResultado(null);
    setS({ ...FECHADO, aberto: true, form: formDe(registro || {}), base: registro || {}, chave: novaChaveEdicao() });
  }, [formDe, registro]);

  const cancelar = useCallback(() => setS(FECHADO), []);

  const mudarForm = useCallback((f) => setS((a) => ({ ...a, form: typeof f === 'function' ? f(a.form) : f })), []);

  const salvar = useCallback(async (extras = {}) => {
    if (!s.aberto || enviandoRef.current) return;
    const errosLocais = validar(s.form, s.base) || {};
    if (Object.keys(errosLocais).length) {
      setS((a) => ({ ...a, errosCampo: errosLocais, erro: { tipo: 'campos', texto: `Falta corrigir ${Object.keys(errosLocais).length === 1 ? '1 campo' : `${Object.keys(errosLocais).length} campos`}.` } }));
      return;
    }
    const corpo = montar(s.form, s.base);
    if (!Object.keys(corpo).length) {
      setS((a) => ({ ...a, errosCampo: {}, erro: { tipo: 'erro', texto: 'Nada mudou: os valores já são estes.' } }));
      return;
    }
    enviandoRef.current = true;
    setEnviando(true);
    setS((a) => ({ ...a, erro: null, errosCampo: {}, pedir: null }));
    try {
      const r = await enviar({ ...corpo, ...extras, chave: s.chave, versao: Number(s.base?.versao ?? 0) });
      setS(FECHADO);
      setResultado((a) => ({ n: (a?.n || 0) + 1, resposta: r }));
      onSalvo?.(r);
    } catch (err) {
      const e = lerErroEdicao(err);
      if (e.tipo === 'versao') {
        setS((a) => {
          const atual = e.atual ? { ...a.base, ...e.atual } : a.base;
          const formAtual = formDe(atual);
          const diferencas = diferencasLinhas(linhas(a.base), linhas(atual));
          if (descartarNoConflito) return { ...a, base: atual, form: formAtual, conflito: { diferencas, descartado: true } };
          const { form, aviso } = mesclar(a.form, formDe(a.base), formAtual);
          return {
            ...a, base: atual, form,
            conflito: { aviso, diferencas: diferencas.map((d) => ({ ...d, estado: marcar(d, form, formAtual) })) },
          };
        });
        if (e.atual) onAtual?.(e.atual);
      } else if (e.tipo === 'telefones' || e.tipo === 'ciclo' || e.tipo === 'retroativo') {
        setS((a) => ({ ...a, pedir: e }));
      } else if (e.tipo === 'chave') {
        setS(FECHADO);
        setErroFora(e);
        onRecarregar?.();
      } else {
        setS((a) => ({ ...a, erro: e, errosCampo: e.erros || {} }));
      }
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }, [s, validar, montar, enviar, linhas, formDe, descartarNoConflito, mesclar, marcar, onSalvo, onAtual, onRecarregar]);

  const fecharPedido = useCallback(() => setS((a) => ({ ...a, pedir: null })), []);
  const fecharConflito = useCallback(() => setS((a) => ({ ...a, conflito: null })), []);
  const fecharResultado = useCallback(() => { setResultado(null); setErroFora(null); }, []);

  return {
    ...s, enviando, resultado, erroFora,
    abrir, cancelar, mudarForm, salvar, fecharPedido, fecharConflito, fecharResultado,
  };
}
