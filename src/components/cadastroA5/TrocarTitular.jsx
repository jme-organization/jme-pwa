// src/components/cadastroA5/TrocarTitular.jsx — bloco "Titular" e a folha "Trocar titular" (fatia A5).
//
// POST /api/cadastro/contratos/:id/titular/simular   previa (sem chave/versao)
// POST /api/cadastro/contratos/:id/titular           troca (versao + chave; contrato.financeiro)
// Pessoa nova tambem pede `cliente.cadastrar` (cria cadastro). A lista de cobranca
// SEGUE o contrato: o mesmo registro passa a ter o novo pagador. Divida em aberto
// (mes atual ou meses do historico) so passa com a caixa marcada, listando os meses.
// Mudou qualquer campo depois da previa: a previa some (nunca confirmar o que nao
// foi simulado).
import React, { useEffect, useRef, useState } from 'react';
import { FiUsers } from 'react-icons/fi';
import { api } from '../../api/client';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import {
  formPessoaNova, validarPessoaNova, quemDaPessoaNova, corpoTitular, debitoDoTitular, textoDebito, avisosTitular,
  lerDocumento, erroMotivo, textoErroA5, novaChaveA5, documentoFormatado, PERM_TITULAR, PERM_CADASTRAR,
} from '../../utils/cadastroA5';
import { fmtQuando } from '../../utils/acesso';
import { avisar } from '../../utils/toast';
import { Folha } from '../cadastro/Folha';
import { Campo, Segmentado } from '../novoCliente/Campos';
import { Spinner } from '../Spinner';
import { ListaAvisos } from './ListaAvisos';

const TIMEOUT_MS = 30000;
const TIPOS = [{ valor: 'PF', rotulo: 'Pessoa física' }, { valor: 'PJ', rotulo: 'Pessoa jurídica' }];

/** Busca de pessoa ja cadastrada: CPF/CNPJ (com `cliente.cadastrar`) ou numero do cliente. */
function BuscarPessoa({ podeBuscarDoc, escolhido, onEscolher, onMudou }) {
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState(null); // { estado, itens, erro, doc }
  // Revisao do PR #52: so a resposta da ULTIMA busca vale (digitar ou buscar de novo descarta a anterior).
  const rodada = useRef(0);
  useEffect(() => () => { rodada.current += 1; }, []);
  const buscar = async () => {
    onMudou();
    const minha = ++rodada.current;
    const t = texto.trim();
    const doc = lerDocumento(t);
    if (!doc) {
      if (/^[A-Za-z0-9_-]{1,64}$/.test(t)) { setBusca(null); onEscolher({ cliente_id: t, nome: null, doc: null }); return; }
      setBusca({ estado: 'erro', itens: [], erro: 'Digite um CPF/CNPJ válido ou o número do cliente.' });
      return;
    }
    if (!podeBuscarDoc) {
      setBusca({ estado: 'erro', itens: [], erro: 'Buscar por CPF/CNPJ pede “cadastrar cliente”. Digite o número do cliente (está na ficha dele).' });
      return;
    }
    setBusca({ estado: 'buscando', itens: [], erro: '' });
    try {
      const r = await api.get(`/api/cadastro/clientes/verificar?doc=${encodeURIComponent(doc.digitos)}`);
      if (minha !== rodada.current) return;
      const itens = Array.isArray(r?.existentes) ? r.existentes : [];
      setBusca({ estado: 'ok', itens, erro: '', ocultos: Number(r?.ocultos) || 0, doc: doc.digitos });
    } catch (e) {
      if (minha !== rodada.current) return;
      setBusca({ estado: 'erro', itens: [], erro: textoErroA5(e) });
    }
  };
  const mudarTexto = (v) => {
    rodada.current += 1; // a busca no ar fica velha
    setTexto(v);
    setBusca(null);
    onEscolher(null);
    onMudou(); // a previa era de outra pessoa
  };
  return (
    <div className="a5-busca">
      <div className="a5-busca-linha">
        <Campo campo="a5-tit.busca" rotulo="CPF/CNPJ ou número do cliente" valor={texto} onMudar={mudarTexto}
          autoComplete="off" dica={escolhido ? `Escolhido: ${escolhido.nome ? `${escolhido.nome} · ` : ''}cliente ${escolhido.cliente_id}` : undefined} />
        <button type="button" className="btn btn-fantasma cad-btn a5-busca-btn" onClick={buscar} disabled={!texto.trim() || busca?.estado === 'buscando'}>
          {busca?.estado === 'buscando' ? 'Buscando…' : 'Buscar'}
        </button>
      </div>
      {busca?.estado === 'erro' && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{busca.erro}</span></div>}
      {busca?.estado === 'ok' && !busca.itens.length && (
        <p className="cli-indisponivel">{busca.ocultos ? 'Existe cadastro com este documento, mas em POP fora do seu acesso.' : 'Nenhum cadastro com este documento. Use “Pessoa nova”.'}</p>
      )}
      {busca?.estado === 'ok' && busca.itens.length > 0 && (
        <ul className="a5-lista" aria-label="Cadastros encontrados">
          {busca.itens.map((e, i) => {
            const id = e.cliente_id ? String(e.cliente_id) : null;
            const marcado = escolhido && id && String(escolhido.cliente_id) === id;
            return (
              <li key={id || `sgp-${i}`} className="a5-item">
                <div className="a5-item-cab">
                  <div className="a5-item-texto">
                    <span className="a5-item-titulo">{e.nome || 'Sem nome'}</span>
                    <span className="a5-item-meta">
                      {id ? `cliente ${id}` : 'só na cópia do SGP: importe antes de usar'}
                      {e.bloqueado_cadastro && <span className="badge badge-st-cancelado">bloqueado</span>}
                    </span>
                  </div>
                  {id && !e.bloqueado_cadastro && (
                    <button type="button" className="btn btn-fantasma cad-btn" aria-pressed={Boolean(marcado)} onClick={() => { onMudou(); onEscolher({ cliente_id: id, nome: e.nome || null, doc: busca.doc || null }); }}>
                      {marcado ? 'Escolhido' : 'Escolher'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FormPessoaNova({ f, set, erros }) {
  return (
    <>
      <div className="wiz-campo">
        <span className="wiz-rotulo" id="a5-tit-tipo">Tipo</span>
        <Segmentado rotuloId="a5-tit-tipo" opcoes={TIPOS} valor={f.tipo} onEscolher={(v) => set('tipo', v)} />
      </div>
      <Campo campo="a5-tit.nome" rotulo="Nome" valor={f.nome} onMudar={(v) => set('nome', v)} erro={erros.nome} autoComplete="off" />
      <div className="wiz-grade">
        <Campo campo="a5-tit.cpfcnpj" rotulo={f.tipo === 'PJ' ? 'CNPJ' : 'CPF'} valor={f.cpfcnpj} onMudar={(v) => set('cpfcnpj', v)} erro={erros.cpfcnpj}
          inputMode={f.tipo === 'PJ' ? 'text' : 'numeric'} autoCapitalize="characters" />
        <Campo campo="a5-tit.celular" rotulo="Celular com DDD" valor={f.celular} onMudar={(v) => set('celular', v)} erro={erros.celular}
          tipo="tel" inputMode="tel" dica="O bot cobra neste número, se o contrato for cobrado pelo painel." />
      </div>
      <Campo campo="a5-tit.email" rotulo="E-mail" opcional valor={f.email} onMudar={(v) => set('email', v)} erro={erros.email} tipo="email" inputMode="email" />
      <p className="cli-nota">O cadastro novo nasce com o endereço de instalação do contrato. O resto dos dados se completa depois, na ficha.</p>
    </>
  );
}

export function FolhaTitular({ contrato, titularAtual, podeNova, podeBuscarDoc, onFechar, onFeito, onConflito }) {
  const [modo, setModo] = useState('existente');
  const [escolhido, setEscolhido] = useState(null);
  const [pessoa, setPessoa] = useState(formPessoaNova);
  const [errosPessoa, setErrosPessoa] = useState({});
  const [motivo, setMotivo] = useState('');
  const [erroMot, setErroMot] = useState('');
  const [sim, setSim] = useState(null); // { estado: 'carregando'|'ok'|'recusa'|'erro', dados, texto }
  const [debito, setDebito] = useState({ pede: false, status: null, meses: [] });
  const [assume, setAssume] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const chave = useRef(null);
  const rodadaSim = useRef(0);
  useEffect(() => () => { rodadaSim.current += 1; }, []);
  const url = `/api/cadastro/contratos/${encodeURIComponent(contrato.id)}/titular`;

  // Qualquer mudanca depois da previa a invalida (e a chave: o pedido e outro). A
  // previa que ainda estiver no ar tambem: a resposta dela e descartada.
  // Revisao 2 do PR #52: enquanto a troca e enviada nada muda (os campos travam e isto nao faz nada).
  const enviandoRef = useRef(false);
  const mudou = () => {
    if (enviandoRef.current) return;
    rodadaSim.current += 1;
    setSim(null); setDebito({ pede: false, status: null, meses: [] }); setAssume(false); setErro(''); chave.current = null;
  };
  const setP = (k, v) => { mudou(); setPessoa((p) => ({ ...p, [k]: v })); };

  const destino = () => (modo === 'nova' ? { quem: quemDaPessoaNova(pessoa) } : (escolhido ? { cliente_id: String(escolhido.cliente_id) } : null));

  const simular = async () => {
    const m = erroMotivo(motivo);
    setErroMot(m || '');
    let ok = !m;
    if (modo === 'nova') {
      const e = validarPessoaNova(pessoa);
      setErrosPessoa(e);
      if (Object.keys(e).length) ok = false;
    } else if (!escolhido) {
      setErro('Busque e escolha a pessoa que vai ser a titular.');
      ok = false;
    }
    if (!ok) return;
    setErro('');
    // Revisao do PR #52: o destino e o motivo ficam CONGELADOS na previa; trocar manda
    // exatamente o que foi simulado. So a resposta da ultima previa vale.
    const minha = ++rodadaSim.current;
    const atual = () => minha === rodadaSim.current;
    const alvo = {
      destino: destino(), motivo,
      doc: modo === 'nova' ? quemDaPessoaNova(pessoa).cpfcnpj : (escolhido?.doc || null),
    };
    setSim({ estado: 'carregando' });
    try {
      const r = await api.post(`${url}/simular`, corpoTitular({ destino: alvo.destino, motivo: alvo.motivo }), TIMEOUT_MS);
      if (!atual()) return;
      if (r?.pode_trocar) {
        const para = r?.previa?.para || {};
        let doc = alvo.doc;
        let semPermissao = false;
        // Escolhido pelo numero: o documento vem do cadastro da pessoa (a previa nao manda).
        if (!doc && alvo.destino?.cliente_id) {
          try {
            const c = await api.get(`/api/cadastro/clientes/${encodeURIComponent(alvo.destino.cliente_id)}`);
            if (String(c?.cliente?.id ?? '') === String(alvo.destino.cliente_id)) doc = c.cliente.cpfcnpj || null;
          } catch (e) {
            // Sem o documento a troca fica travada (abaixo). 403 sem `cliente.cadastrar`: nem a
            // busca por CPF resolve, entao a frase manda pedir a quem tem acesso.
            semPermissao = e?.status === 403 && !podeBuscarDoc;
          }
          if (!atual()) return;
        }
        setSim({ estado: 'ok', dados: r, alvo: { ...alvo, nome: para.nome || null, doc, clienteId: para.cliente_id ?? null, semPermissao } });
        setDebito(debitoDoTitular({ simulacao: r }));
      } else {
        setSim({ estado: 'recusa', texto: textoErroA5({ status: 409, corpo: r?.recusa || {} }) });
      }
    } catch (err) {
      if (!atual()) return;
      if (ehRecusaDePermissao(err)) { setSim(null); return; }
      setSim({ estado: 'erro', texto: textoErroA5(err) });
    }
  };

  // Sem saber QUEM (nome + documento) vai virar titular, nao se troca.
  const alvoConhecido = Boolean(sim?.alvo?.nome && sim?.alvo?.doc);
  const pronto = sim?.estado === 'ok' && alvoConhecido && (!debito.pede || assume) && !enviando;

  const trocar = async () => {
    if (!pronto) return;
    if (!chave.current) chave.current = novaChaveA5('tit');
    enviandoRef.current = true;
    setEnviando(true);
    setErro('');
    const versao = Number.isInteger(sim.dados?.versao) ? sim.dados.versao : (Number(contrato.versao) || 0);
    try {
      const r = await api.post(url, { ...corpoTitular({ destino: sim.alvo.destino, motivo: sim.alvo.motivo, confirmarDebito: debito.pede && assume }), versao, chave: chave.current }, TIMEOUT_MS);
      enviandoRef.current = false;
      onFeito(r);
    } catch (err) {
      enviandoRef.current = false;
      setEnviando(false);
      if (ehRecusaDePermissao(err)) return;
      const c = err?.corpo?.codigo;
      if (err?.status === 409 && c === 'confirmar_debito_titular') {
        setDebito(debitoDoTitular({ erro: err }));
        setAssume(false);
        setErro('Há dívida em aberto que passa para o novo titular: confira os meses e marque a caixa para confirmar.');
        return;
      }
      if (err?.status === 409 && c === 'versao') { onConflito('Alguém mudou este contrato agora. Recarreguei: confira e abra a troca de novo.'); return; }
      if (err?.status === 409 && c === 'chave_reusada') {
        chave.current = null; // a proxima tentativa e um pedido novo (nada foi relido)
        setErro('Este pedido já tinha chegado ao servidor com outros dados (a resposta se perdeu). Confira na ficha se a troca já aconteceu antes de tocar de novo.');
        return;
      }
      setErro(textoErroA5(err));
    }
  };

  const avisosPrevia = sim?.estado === 'ok' ? avisosTitular(sim.dados?.previa, { previa: true }) : [];
  return (
    <Folha titulo="Trocar titular" frase={`A conta do contrato ${contrato.id} passa para outra pessoa. Hoje: ${titularAtual || 'titular sem nome no cadastro'}.`} ocupado={enviando} onFechar={onFechar} id="a5-titular">
      <div data-edicao-aberta="true">
        <fieldset className="ed-campos" disabled={enviando}>
        {podeNova ? (
          <div className="wiz-campo">
            <span className="wiz-rotulo" id="a5-tit-modo">Quem vai ser a titular</span>
            <Segmentado rotuloId="a5-tit-modo" opcoes={[{ valor: 'existente', rotulo: 'Pessoa já cadastrada' }, { valor: 'nova', rotulo: 'Pessoa nova' }]}
              valor={modo} onEscolher={(v) => { mudou(); setModo(v); }} />
          </div>
        ) : <p className="cli-nota">Cadastrar pessoa nova pede “cadastrar cliente”: aqui só dá para escolher alguém já cadastrado.</p>}

        {modo === 'existente'
          ? <BuscarPessoa podeBuscarDoc={podeBuscarDoc} escolhido={escolhido} onEscolher={setEscolhido} onMudou={mudou} />
          : <FormPessoaNova f={pessoa} set={setP} erros={errosPessoa} />}

        <Campo campo="a5-tit.motivo" rotulo="Motivo da troca" valor={motivo} onMudar={(v) => { mudou(); setMotivo(v); }} erro={erroMot} maxLength={300}
          placeholder="ex.: venda do imóvel, falecimento, separação" />

        {sim?.estado === 'carregando' && <Spinner />}
        {(sim?.estado === 'recusa' || sim?.estado === 'erro') && (
          <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{sim.estado === 'recusa' ? 'Não dá para trocar: ' : ''}{sim.texto}</span></div>
        )}
        {sim?.estado === 'ok' && (
          <div className="a5-previa">
            <h4 className="cli-sub">O que vai acontecer</h4>
            <p className="a5-novo-titular" aria-label="Novo titular">
              <span className="a5-novo-titular-rotulo">Novo titular</span>
              <span className="a5-novo-titular-nome">{sim.alvo?.nome || 'nome não confirmado'}</span>
              <span className="cli-mono">{sim.alvo?.doc ? documentoFormatado(sim.alvo.doc) : 'documento não confirmado'}</span>
            </p>
            {!alvoConhecido && (
              <div className="aviso aviso-erro" role="alert">
                <span className="aviso-corpo">
                  {sim.alvo?.semPermissao
                    ? 'Sem permissão para conferir o titular — peça a quem tem acesso.'
                    : 'Não consegui confirmar o nome e o CPF/CNPJ de quem vai ser a titular: a troca fica travada. Busque a pessoa pelo CPF/CNPJ.'}
                </span>
              </div>
            )}
            <ListaAvisos avisos={avisosPrevia} />
          </div>
        )}
        {debito.pede && (
          <div className="aviso aviso-alerta a5-debito" role="group" aria-label="Dívida em aberto">
            <span className="aviso-corpo">
              <span className="a5-debito-titulo">Dívida em aberto passa para o novo titular</span>
              {textoDebito(debito)}
              {debito.meses.length > 0 && (
                <ul className="a5-meses">{debito.meses.map((m) => <li key={m} className="cli-mono">{m}</li>)}</ul>
              )}
            </span>
            <label className="marcavel wiz-marcavel a5-debito-marca">
              <input type="checkbox" checked={assume} onChange={(e) => setAssume(e.target.checked)} />
              <span>Confirmo: o novo titular assume estes meses em aberto</span>
            </label>
          </div>
        )}
        {erro && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{erro}</span></div>}
        </fieldset>
        <div className="acao-folha-pe">
          <button type="button" className="btn acao-folha-cancelar" onClick={onFechar} disabled={enviando}>Voltar</button>
          {sim?.estado === 'ok'
            ? <button type="button" className="acao-btn acao-btn--reversivel" onClick={trocar} disabled={!pronto}>{enviando ? 'Trocando…' : 'Trocar titular'}</button>
            : <button type="button" className="btn btn-primario ed-btn" onClick={simular} disabled={sim?.estado === 'carregando'}>Ver o que muda</button>}
        </div>
      </div>
    </Folha>
  );
}

/** Bloco "Titular" da aba Contrato. `cad` = useCadastroFicha. */
export function BlocoTitular({ cad, pode, onMudou }) {
  const [aberta, setAberta] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [aviso, setAviso] = useState('');
  const contrato = cad.contrato;
  const nosso = contrato.autoridade_registro === 'nosso';
  const podeTrocar = nosso && contrato.status !== 'cancelado' && pode(PERM_TITULAR);
  const hist = Array.isArray(contrato.titulares_hist) ? [...contrato.titulares_hist].reverse().slice(0, 3) : [];
  const atual = cad.cliente?.nome || null;
  if (!podeTrocar && !hist.length) return null;

  return (
    <section className="ed-bloco" aria-labelledby="a5-tit-titulo">
      <div className="ed-bloco-cab">
        <h4 className="ed-bloco-titulo" id="a5-tit-titulo">Titular</h4>
        {podeTrocar && (
          <button type="button" className="btn btn-fantasma ed-editar" onClick={() => { setAviso(''); setResultado(null); setAberta(true); }}>
            <FiUsers aria-hidden="true" /> Trocar titular
          </button>
        )}
      </div>
      <p className="a5-titular-atual">
        {atual || 'Sem nome no cadastro'}
        {cad.cliente?.cpfcnpj && <span className="cli-mono"> · {documentoFormatado(cad.cliente.cpfcnpj)}</span>}
      </p>
      {aviso && <div className="aviso aviso-alerta" role="alert"><span className="aviso-corpo">{aviso}</span></div>}
      {resultado && (
        <>
          <ListaAvisos avisos={avisosTitular(resultado)} papel="status" />
          <button type="button" className="btn btn-fantasma cad-resultado-ok" onClick={() => setResultado(null)}>Entendi</button>
        </>
      )}
      {hist.length > 0 && (
        <>
          <h5 className="cli-sub">Trocas anteriores</h5>
          <ul className="a5-lista">
            {hist.map((h, i) => (
              <li key={`${h.em}-${i}`} className="a5-item">
                <span className="a5-item-titulo">{h.de_nome || 'sem nome'} → {h.para_nome || 'sem nome'}</span>
                {h.motivo && <span className="a5-item-desc">{h.motivo}</span>}
                <span className="a5-item-meta">{[h.por ? `por ${h.por}` : null, h.em ? fmtQuando(h.em) : null].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {aberta && (
        <FolhaTitular
          contrato={contrato} titularAtual={atual}
          podeNova={pode(PERM_CADASTRAR)} podeBuscarDoc={pode(PERM_CADASTRAR)}
          onFechar={() => setAberta(false)}
          onFeito={(r) => {
            setAberta(false);
            setResultado(r);
            avisar(r?.repetido ? 'Esta troca já tinha sido feita.' : `Titular trocado para ${r?.para?.nome || 'a nova pessoa'}.`, 'ok');
            cad.recarregar();
            onMudou?.();
          }}
          onConflito={(t) => { setAberta(false); setAviso(t); cad.recarregar(); onMudou?.(); }}
        />
      )}
    </section>
  );
}
