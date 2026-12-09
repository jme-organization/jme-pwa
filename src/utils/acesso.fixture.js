// Fixture dos testes de acesso (nao e teste: o vitest so roda *.test.*).
// Recorte do catalogo real do backend (config/papeis.js -> catalogo()).
export const CATALOGO = {
  permissoes: [
    { id: 'painel.ver', grupo: 'leitura', descricao: 'Ver o painel', filtra_pop: false, pedivel: true, reservada: null, limites: [] },
    { id: 'clientes.ver', grupo: 'leitura', descricao: 'Ver clientes e a ficha', filtra_pop: true, pedivel: true, reservada: null, limites: [] },
    { id: 'rede.ver', grupo: 'leitura', descricao: 'Ver rede, ONUs, sinal e quedas', filtra_pop: true, pedivel: true, reservada: null, limites: [] },
    { id: 'atendimento.ver', grupo: 'leitura', descricao: 'Ver conversas', filtra_pop: false, pedivel: true, reservada: null, limites: [] },
    { id: 'cliente.cadastrar', grupo: 'escrita', descricao: 'Cadastrar cliente novo', filtra_pop: false, pedivel: true, reservada: null, limites: [] },
    { id: 'baixar', grupo: 'dinheiro', descricao: 'Dar baixa em mensalidade', filtra_pop: false, pedivel: true, reservada: null, limites: ['retroativo_dias'] },
    { id: 'rede.derrubar_sessao', grupo: 'rede', descricao: 'Derrubar sessao PPPoE', filtra_pop: true, pedivel: true, reservada: 'fase D', limites: [] },
    { id: 'rede.reset_onu', grupo: 'rede', descricao: 'Reiniciar ONU', filtra_pop: true, pedivel: true, reservada: null, limites: [] },
    { id: 'usuarios.gerenciar', grupo: 'sistema', descricao: 'Criar e editar usuarios', filtra_pop: false, pedivel: false, reservada: null, limites: [] },
  ],
  papeis: [
    { id: 'administrador', nome: 'Administrador (acesso total)', descricao: 'Tudo', acesso_total: true, permissoes: ['*'], limites: null, pops_padrao: ['*'] },
    { id: 'tecnico_campo', nome: 'Tecnico de campo', descricao: 'No celular', acesso_total: false,
      permissoes: ['painel.ver', 'clientes.ver', 'rede.ver', 'baixar', 'cliente.cadastrar', 'rede.derrubar_sessao', 'rede.reset_onu'],
      limites: { 'baixar.retroativo_dias': 0 }, pops_padrao: ['*'] },
    { id: 'socio_pop', nome: 'Socio de POP', descricao: 'So leitura', acesso_total: false,
      permissoes: ['painel.ver', 'clientes.ver', 'rede.ver'], limites: {}, pops_padrao: ['*'] },
  ],
  limites_padrao: { 'baixar.retroativo_dias': 0, 'desconto.max_pct': 0, 'prorrogar.max_dias': 0, 'prorrogar.max_vezes': 0 },
};
