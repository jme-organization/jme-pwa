// src/components/os/FolhaAvisoCliente.jsx — aviso MANUAL ao cliente (plano §6).
//
// O unico envio de WhatsApp da fase E, sempre pelo toque de uma pessoa. A folha
// pede a previa (`GET /os/:id/aviso?modelo=`) e mostra SO os modelos que o
// servidor diz que valem para a OS agora (`modelos`): agendada so em OS
// agendada, a caminho so a caminho, concluida so concluida; "Texto livre" so
// para quem despacha. A pessoa le (e pode editar) o texto e o telefone antes de
// enviar. A `chave` nasce para cada (modelo, texto): toque repetido ou falha de
// envio mandam a mesma (o servidor nao duplica); texto novo = chave nova.
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { Folha } from '../cadastro/Folha';
import { Segmentado } from '../novoCliente/Campos';
import { Spinner } from '../Spinner';
import { criarGuardaChave } from '../../utils/acoesRede';
import { ErroFolha, TIMEOUT_OS_MS, baseOs } from './comum';
import { AVISO_MAX, rotuloModelo, textoErroOs } from '../../utils/os';
import { avisar } from '../../utils/toast';

export function FolhaAvisoCliente({ os, modelo: modeloInicial, fixa = false, onEnviado, onFechar }) {
  const [modelo, setModelo] = useState(modeloInicial);
  const [previa, setPrevia] = useState({ modelo: null, dados: null, erro: null });
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState(null);
  const [modelos, setModelos] = useState([modeloInicial]);
  const guarda = useRef(criarGuardaChave());

  useEffect(() => {
    let vivo = true;
    api.get(`${baseOs(os.id)}/aviso?modelo=${encodeURIComponent(modelo)}`)
      .then((r) => {
        if (!vivo) return;
        setPrevia({ modelo, dados: r, erro: null });
        setTexto(r?.texto || '');
        if (Array.isArray(r?.modelos) && r.modelos.length) setModelos(r.modelos);
      })
      .catch((e) => {
        if (!vivo) return;
        // Modelo que nao vale mais (o status mudou): volta para o primeiro permitido.
        const permitidos = e?.corpo?.permitidos;
        if (e?.corpo?.codigo === 'modelo_fora_do_status' && Array.isArray(permitidos) && permitidos.length && !permitidos.includes(modelo)) {
          setModelos(permitidos);
          setModelo(permitidos[0]);
          return;
        }
        setPrevia({ modelo, dados: null, erro: e });
      });
    return () => { vivo = false; };
  }, [os.id, modelo]);

  const carregando = previa.modelo !== modelo;
  const telefone = previa.dados?.telefone || null;
  const pronto = !carregando && previa.dados && telefone && texto.trim() && texto.length <= AVISO_MAX;

  const enviar = async () => {
    if (!pronto || enviando) return;
    const t = texto.trim();
    const chave = guarda.current.para(`${modelo}|${t}`);
    setEnviando(true);
    setMsg(null);
    try {
      await api.post(`${baseOs(os.id)}/avisar`, { chave, modelo, texto: t }, TIMEOUT_OS_MS);
      guarda.current.renovar();
      avisar('Aviso enviado ao cliente');
      onEnviado?.();
      onFechar();
    } catch (e) {
      const codigo = e?.corpo?.codigo;
      if (codigo === 'chave_reusada') guarda.current.renovar();
      if (codigo === 'modelo_fora_do_status' && Array.isArray(e.corpo.permitidos) && e.corpo.permitidos.length) {
        setModelos(e.corpo.permitidos);
        if (!e.corpo.permitidos.includes(modelo)) setModelo(e.corpo.permitidos[0]);
      }
      setMsg({ tom: codigo === 'avisos_demais' || codigo === 'aviso_em_andamento' ? 'alerta' : 'erro', texto: textoErroOs(e) });
    } finally {
      setEnviando(false);
    }
  };

  const opcoes = modelos.map((m) => ({ valor: m, rotulo: rotuloModelo(m) }));
  return (
    <Folha titulo="Avisar cliente" frase="Vai pelo WhatsApp do bot e cai na conversa do cliente. Confira antes de enviar." ocupado={enviando} onFechar={onFechar} id="os-aviso" fixa={fixa}>
      {opcoes.length > 1 && (
        <div className="wiz-campo">
          <span className="wiz-rotulo" id="os-aviso-modelo-rotulo">Modelo</span>
          <Segmentado rotuloId="os-aviso-modelo-rotulo" opcoes={opcoes} valor={modelo} onEscolher={(v) => { setMsg(null); setModelo(v); }} id="os-aviso-modelo" />
        </div>
      )}
      {opcoes.length === 1 && <p className="acao-alvo">Modelo: <b>{rotuloModelo(modelo)}</b> (o único que vale para esta OS agora).</p>}
      {carregando && <Spinner />}
      {!carregando && previa.erro && <ErroFolha texto={`Não consegui montar a prévia. ${textoErroOs(previa.erro)}`} />}
      {!carregando && previa.dados && (
        <>
          <p className="acao-alvo">
            Para: {telefone ? <span className="cli-mono">{telefone}</span> : 'ninguém — esta OS não tem telefone do cliente.'}
          </p>
          <div className="wiz-campo" {...(texto.trim() ? { 'data-edicao-aberta': '' } : {})}>
            <label className="wiz-rotulo" htmlFor="os-aviso-texto">Texto (prévia)</label>
            <textarea id="os-aviso-texto" className="entrada" rows={5} maxLength={AVISO_MAX} value={texto}
              onChange={(e) => { setTexto(e.target.value); setMsg(null); }} aria-describedby="os-aviso-dica" />
            <div className="wiz-dica" id="os-aviso-dica">{texto.length}/{AVISO_MAX}. O que estiver aqui é o que o cliente recebe.</div>
          </div>
        </>
      )}
      <ErroFolha texto={msg?.texto} tom={msg?.tom} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={enviando}>Voltar</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={!pronto || enviando} onClick={enviar}>
          {enviando ? 'Enviando…' : 'Enviar aviso'}
        </button>
      </div>
    </Folha>
  );
}
