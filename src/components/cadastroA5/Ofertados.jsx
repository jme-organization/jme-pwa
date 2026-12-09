// src/components/cadastroA5/Ofertados.jsx — abas "Vencimentos" e "Fidelidades" de
// Cadastro · Configurações (fatia A5, item 43 do plano).
//
// GET/PUT /api/cadastro/vencimentos           dias que o cadastro novo oferece (PUT manda o conjunto)
// GET     /api/cadastro/fidelidades?todas=1   modelos de fidelidade
// POST    /api/cadastro/fidelidades           criar (chave)
// PUT     /api/cadastro/fidelidades/:id       so o que mudou + versao (chave)
// Escrita = `plano.editar`. O que muda aqui vale para CADASTRO NOVO: contrato que ja
// existe continua com o dia e a fidelidade que tem.
import React, { useEffect, useRef, useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import { api } from '../../api/client';
import { useLeitura } from '../../hooks/useLeitura';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import {
  diasOfertados, textoDias, validarDias, formFidelidade, validarFidelidade, corpoFidelidade, textoFidelidade,
  textoErroA5, novaChaveA5,
} from '../../utils/cadastroA5';
import { fmtCentavos } from '../../utils/efi';
import { avisar } from '../../utils/toast';
import { Campo } from '../novoCliente/Campos';
import { Spinner } from '../Spinner';

const DIAS = Array.from({ length: 31 }, (_, i) => i + 1);

function ErroLeitura({ texto, erro, onTentar }) {
  return (
    <div className="aviso aviso-erro mb-3">
      <span className="aviso-corpo">{texto}<span className="aviso-detalhe">{erro}</span></span>
      <button type="button" className="btn btn-fantasma btn-pequeno" onClick={onTentar}>Tentar de novo</button>
    </div>
  );
}

export function Vencimentos({ podeEditar }) {
  const { data, error, loading, refetch } = useLeitura('/api/cadastro/vencimentos', 30000);
  const atuais = diasOfertados(data) || [];
  const [marcados, setMarcados] = useState(null); // null = sem edicao aberta
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(null);

  const alternar = (d) => {
    chave.current = null;
    setErro('');
    setMarcados((m) => (m.includes(d) ? m.filter((x) => x !== d) : [...m, d].sort((a, b) => a - b)));
  };
  const salvar = async () => {
    const e = validarDias(marcados);
    if (e) { setErro(e); return; }
    if (!chave.current) chave.current = novaChaveA5('venc');
    setEnviando(true);
    setErro('');
    try {
      const r = await api.put('/api/cadastro/vencimentos', { dias: marcados, chave: chave.current }, 30000);
      avisar(`Dias oferecidos: ${textoDias(r?.dias || marcados)}.`, 'ok');
      setMarcados(null);
      chave.current = null;
      refetch();
    } catch (err) {
      if (!ehRecusaDePermissao(err)) setErro(textoErroA5(err));
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') chave.current = null;
    }
    setEnviando(false);
  };

  if (loading && !data) return <Spinner />;
  if (error && !data) return <ErroLeitura texto="Não consegui ler os dias de vencimento." erro={error} onTentar={refetch} />;
  return (
    <section className="card card-pad a5-cfg" aria-labelledby="a5-venc-titulo">
      <div className="ed-bloco-cab">
        <h2 className="ed-bloco-titulo" id="a5-venc-titulo">Dias de vencimento oferecidos</h2>
        {podeEditar && marcados === null && (
          <button type="button" className="btn btn-fantasma ed-editar" onClick={() => setMarcados(atuais)}>Editar</button>
        )}
      </div>
      <p className="a5-dias-atuais">{textoDias(atuais)}{data?.padrao ? <span className="ed-etiqueta a5-etiqueta">padrão</span> : null}</p>
      <p className="cli-nota">
        É a lista que o cadastro novo mostra. A cobrança (bot) só sabe cobrar 10, 20, 30 e os dias das listas de cobrança: outro dia, o servidor recusa.
        Contrato que já vence num dia retirado continua igual.
      </p>
      {marcados !== null && (
        <div className="ed-form" data-edicao-aberta="true">
          <div className="a5-dias" role="group" aria-label="Dias oferecidos">
            {DIAS.map((d) => (
              <button key={d} type="button" className="cli-chip a5-dia" aria-pressed={marcados.includes(d)} onClick={() => alternar(d)} disabled={enviando}>
                {d}
              </button>
            ))}
          </div>
          <p className="cli-nota" role="status">Marcados: {textoDias(marcados)}.</p>
          {erro && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{erro}</span></div>}
          <div className="ed-pe">
            <button type="button" className="btn btn-fantasma ed-btn" onClick={() => { setMarcados(null); setErro(''); }} disabled={enviando}>Cancelar</button>
            <button type="button" className="btn btn-primario ed-btn" onClick={salvar} disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar dias'}</button>
          </div>
        </div>
      )}
    </section>
  );
}

function FormFidelidade({ base, comMulta, onFeito, onFechar }) {
  const [f, setF] = useState(() => formFidelidade(base));
  const [erros, setErros] = useState({});
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(null);
  const mudar = (k) => (v) => { chave.current = null; setF((x) => ({ ...x, [k]: v })); };
  const idBase = base ? `a5-fid-${base.id}` : 'a5-fid-novo';

  const salvar = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const locais = validarFidelidade(f);
    setErros(locais);
    if (Object.keys(locais).length) return;
    const corpo = corpoFidelidade(f, base);
    if (base && !Object.keys(corpo).length) { setErro('Nada mudou.'); return; }
    if (!comMulta) delete corpo.multa_centavos; // sem financeiro.ver o campo nem aparece: nao mexe
    if (!chave.current) chave.current = novaChaveA5('fid');
    setEnviando(true);
    setErro('');
    try {
      if (base) await api.put(`/api/cadastro/fidelidades/${encodeURIComponent(base.id)}`, { ...corpo, chave: chave.current }, 30000);
      else await api.post('/api/cadastro/fidelidades', { ...corpo, chave: chave.current }, 30000);
      avisar(base ? 'Fidelidade salva. Contrato que já tem fidelidade não muda.' : 'Fidelidade criada.', 'ok');
      onFeito();
    } catch (err) {
      setEnviando(false);
      if (ehRecusaDePermissao(err)) return;
      if (err?.status === 409 && err?.corpo?.codigo === 'versao') { onFeito('Alguém mudou este modelo agora. Recarreguei: confira e edite de novo.'); return; }
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') chave.current = null;
      setErro(textoErroA5(err));
    }
  };

  return (
    <form className="ed-form a5-fid-form" onSubmit={salvar} noValidate aria-label={base ? `Editar ${base.nome}` : 'Nova fidelidade'} data-edicao-aberta="true">
      <fieldset className="ed-campos" disabled={enviando}>
        <div className="wiz-grade">
          <Campo campo={`${idBase}.nome`} rotulo="Nome" valor={f.nome} onMudar={mudar('nome')} erro={erros.nome} maxLength={60} placeholder="ex.: Fidelidade 12 meses" />
          <Campo campo={`${idBase}.meses`} rotulo="Meses" valor={f.meses} onMudar={mudar('meses')} erro={erros.meses} inputMode="numeric" maxLength={2} />
        </div>
        {comMulta && (
          <Campo campo={`${idBase}.multa`} rotulo="Multa por quebra (R$)" opcional valor={f.multa} onMudar={mudar('multa')} erro={erros.multa}
            inputMode="decimal" placeholder="300,00" dica="Só guardada no contrato: cobrar a multa é outra fase." />
        )}
        <label className="marcavel wiz-marcavel">
          <input type="checkbox" checked={f.ativo} onChange={(e) => mudar('ativo')(e.target.checked)} />
          <span>Oferecer no cadastro novo</span>
        </label>
      </fieldset>
      {erro && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      <div className="ed-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={enviando}>Cancelar</button>
        <button type="submit" className="btn btn-primario ed-btn" disabled={enviando}>{enviando ? 'Salvando…' : base ? 'Salvar' : 'Criar fidelidade'}</button>
      </div>
    </form>
  );
}

export function Fidelidades({ podeEditar, comMulta }) {
  const { data, error, loading, refetch } = useLeitura('/api/cadastro/fidelidades?todas=1', 30000);
  const itens = Array.isArray(data?.itens) ? data.itens : [];
  const [editando, setEditando] = useState(null); // null | 'novo' | id
  const [aviso, setAviso] = useState('');
  useEffect(() => { if (!podeEditar) setEditando(null); }, [podeEditar]);
  const feito = (texto) => { setEditando(null); setAviso(typeof texto === 'string' ? texto : ''); refetch(); };
  const ativos = itens.filter((f) => f.ativo !== false);

  if (loading && !data) return <Spinner />;
  if (error && !data) return <ErroLeitura texto="Não consegui ler as fidelidades." erro={error} onTentar={refetch} />;
  return (
    <section className="card card-pad a5-cfg" aria-labelledby="a5-fid-titulo">
      <div className="ed-bloco-cab">
        <h2 className="ed-bloco-titulo" id="a5-fid-titulo">Fidelidades oferecidas</h2>
        {podeEditar && editando === null && (
          <button type="button" className="btn btn-fantasma ed-editar" onClick={() => { setAviso(''); setEditando('novo'); }}>
            <FiPlus aria-hidden="true" /> Nova fidelidade
          </button>
        )}
      </div>
      <p className="cli-nota">
        {ativos.length
          ? `O cadastro novo só aceita estes prazos: ${textoDias(ativos.map((f) => f.meses))} meses.`
          : 'Nenhum modelo ativo: o cadastro novo aceita fidelidade livre (0 a 36 meses).'}
        {' '}Mudar um modelo não mexe em contrato que já tem fidelidade.
      </p>
      {aviso && <div className="aviso aviso-alerta" role="alert"><span className="aviso-corpo">{aviso}</span></div>}
      {editando === 'novo' && <FormFidelidade comMulta={comMulta} onFeito={feito} onFechar={() => setEditando(null)} />}
      {!itens.length && editando !== 'novo' && <p className="cli-indisponivel">Nenhuma fidelidade cadastrada.</p>}
      {itens.length > 0 && (
        <ul className="a5-lista" aria-label="Modelos de fidelidade">
          {itens.map((f) => (
            <li key={f.id} className="a5-item">
              {editando === f.id
                ? <FormFidelidade base={f} comMulta={comMulta} onFeito={feito} onFechar={() => setEditando(null)} />
                : (
                  <div className="a5-item-cab">
                    <div className="a5-item-texto">
                      <span className="a5-item-titulo">{f.nome}</span>
                      <span className="a5-item-meta">
                        {textoFidelidade({ meses: f.meses })}
                        {comMulta && Number.isInteger(f.multa_centavos) && f.multa_centavos > 0 && <> · multa <span className="din">{fmtCentavos(f.multa_centavos)}</span></>}
                        {f.ativo === false && <span className="ed-etiqueta a5-etiqueta">não oferecida</span>}
                      </span>
                    </div>
                    {podeEditar && editando === null && (
                      <div className="a5-item-acoes">
                        <button type="button" className="btn btn-fantasma ed-editar" onClick={() => { setAviso(''); setEditando(f.id); }} aria-label={`Editar ${f.nome}`}>Editar</button>
                      </div>
                    )}
                  </div>
                )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
