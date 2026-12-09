// src/pages/logs.jsx — registros do sistema.
//
// Duas coisas estavam quebradas aqui: o seletor "tipo" nao filtrava nada (o
// valor era guardado e nunca usado), e a data saia como "Invalid Date" porque
// o `dbLog` grava Timestamp do Firestore, que chega como objeto no JSON — agora
// a conversao passa por `paraData` (utils/formatadores.js).
//
// Paginacao por cursor: a tela mandava `offset`, o backend ignorava e a pagina 2
// repetia a 1. Agora cada pagina pede `cursor=<id do ultimo da anterior>` e a
// tela guarda a pilha de cursores pra poder voltar. Backend antigo (sem
// `proximoCursor`) mostra so a primeira pagina, que era o que ele entregava.
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card } from '../components/Card';
import { Spinner } from '../components/Spinner';
import { fmtDate } from '../utils/formatadores';
import { api } from '../api/client';

const TAMANHO_PAGINA = 50;

export function urlLogsBot({ cursor, numero }) {
    let url = `/api/logs/bot?limit=${TAMANHO_PAGINA}`;
    if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
    if (numero) url += `&numero=${encodeURIComponent(numero)}`;
    return url;
}

const BADGE_DIRECAO = {
  entrada: 'badge-pendente',
  saida: 'badge-pago',
  decisao: 'badge-info',
};

export function PageLogs() {
    const [tipo, setTipo] = useState('');
    const [numero, setNumero] = useState('');
    const [numeroAplicado, setNumeroAplicado] = useState('');
    const [aberto, setAberto] = useState(null);

    // cursores[i] = cursor que abre a pagina i (a primeira abre sem cursor).
    const [cursores, setCursores] = useState([null]);
    const [pagina, setPagina] = useState(0);
    const [logs, setLogs] = useState([]);
    const [proximo, setProximo] = useState(null);
    const [loading, setLoading] = useState(true);
    const [erro, setErro] = useState(null);

    const cursorAtual = cursores[pagina];

    // So a ultima requisicao disparada pode escrever no estado: resposta lenta
    // de um filtro/pagina antigo nao sobrescreve a atual.
    const reqId = useRef(0);
    const carregar = useCallback(async () => {
        const meu = ++reqId.current;
        setLoading(true);
        try {
            const json = await api.get(urlLogsBot({ cursor: cursorAtual, numero: numeroAplicado }));
            if (meu !== reqId.current) return;
            setLogs(json.rows || []);
            setProximo(json.proximoCursor || null);
            setErro(null);
        } catch (e) {
            if (meu !== reqId.current) return;
            setErro(e.message);
        } finally {
            if (meu === reqId.current) setLoading(false);
        }
    }, [cursorAtual, numeroAplicado]);

    useEffect(() => { carregar(); }, [carregar]);

    const avancar = () => {
        if (!proximo) return;
        setCursores(c => [...c.slice(0, pagina + 1), proximo]);
        setPagina(p => p + 1);
    };
    const voltar = () => setPagina(p => Math.max(0, p - 1));

    // O tipo filtra a pagina ja carregada: o backend nao aceita esse parametro.
    const visiveis = (logs || []).filter(l => !tipo || l.tipo === tipo || l.direcao === tipo);

    const aplicar = (e) => {
        e.preventDefault();
        setNumeroAplicado(numero.trim());
        setCursores([null]);
        setPagina(0);
        // Mesmo filtro na pagina 1: nada muda no estado, entao rebusca na mao.
        if (numero.trim() === numeroAplicado && pagina === 0) carregar();
    };

    return (
        <div className="page">
            <div className="page-topo">
                <div>
                    <h1 className="page-title">Registros</h1>
                    <div className="page-sub">Decisões do sistema, disparos e erros. Uma linha por evento.</div>
                </div>
            </div>

            <form className="linha mb-3" onSubmit={aplicar}>
                <input
                    className="entrada campo-largo"
                    placeholder="Filtrar por número…"
                    value={numero}
                    onChange={e => setNumero(e.target.value)}
                />
                <select
                    className="entrada entrada-auto"
                    value={tipo}
                    onChange={e => setTipo(e.target.value)}
                    aria-label="Filtrar por tipo"
                >
                    <option value="">Todos os tipos</option>
                    <option value="entrada">Entrada</option>
                    <option value="saida">Saída</option>
                    <option value="decisao">Decisão</option>
                    <option value="disparo_manual">Disparo manual</option>
                    <option value="erro">Erro</option>
                </select>
                <button type="submit" className="btn btn-primario">🔍 Filtrar</button>
            </form>

            {erro && <div className="aviso aviso-erro mb-3">{erro}</div>}

            <Card>
                {loading ? (
                    <Spinner />
                ) : visiveis.length === 0 ? (
                    <div className="vazio">
                        <span className="vazio-emoji">📄</span>
                        Nenhum registro nesta página
                        <span className="vazio-dica">Limpe o filtro de tipo ou avance de página.</span>
                    </div>
                ) : (
                    <>
                        <div className="tabela-scroll">
                            <table className="tabela">
                                <thead>
                                    <tr><th>Quando</th><th>Número</th><th>Direção</th><th>Tipo</th><th>Conteúdo</th></tr>
                                </thead>
                                <tbody>
                                    {visiveis.map(log => {
                                        const conteudo = log.conteudo || '';
                                        const longo = conteudo.length > 70;
                                        const expandido = aberto === log.id;
                                        return (
                                            <tr
                                                key={log.id}
                                                className={longo ? 'linha-clicavel' : ''}
                                                onClick={() => longo && setAberto(expandido ? null : log.id)}
                                            >
                                                <td className="td-muted">{fmtDate(log.criado_em)}</td>
                                                <td className="td-mono">{log.numero || '—'}</td>
                                                <td>
                                                    <span className={`badge ${BADGE_DIRECAO[log.direcao] || 'badge-neutro'}`}>
                                                        {log.direcao || '—'}
                                                    </span>
                                                </td>
                                                <td>{log.tipo || '—'}</td>
                                                <td className={expandido ? 'td-mensagem' : 'td-corta'}>
                                                    {expandido || !longo ? conteudo : `${conteudo.slice(0, 70)}…`}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
                {!loading && (pagina > 0 || proximo) && (
                    <nav className="paginacao" aria-label="Paginação">
                        <button type="button" className="pag-btn" onClick={voltar} disabled={pagina === 0}>
                            ← Anterior
                        </button>
                        <span className="pag-info">Página {pagina + 1}</span>
                        <button type="button" className="pag-btn" onClick={avancar} disabled={!proximo}>
                            Próxima →
                        </button>
                    </nav>
                )}
            </Card>
        </div>
    );
}
