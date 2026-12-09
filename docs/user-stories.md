# Histórias de usuário — jme-pwa

Formato: **Como** papel, **quero** ação, **para que** benefício. Cada história tem critérios de aceite em Gherkin,
que viram os testes de aceitação. O papel de todas as histórias é o administrador do painel, salvo quando indicado.
O painel tem uma senha de administrador; não há perfis de acesso.

## US01 — entrar no painel

**Como** administrador, **quero** entrar com a senha, **para que** só quem tem a senha opere o painel.

Requisitos: RF01

```gherkin
Cenário: entrada com a senha certa
  Dado que estou na tela de login
  Quando informo a senha certa
  Então o painel abre e as chamadas seguintes seguem com o token da sessão

Cenário: sessão expirada devolve ao login
  Dado que estou usando o painel com a sessão aberta
  Quando uma chamada volta com 401
  Então o painel volta para a tela de login
```

## US02 — ver o painel atualizado

**Como** administrador, **quero** ver o dashboard e o estado do bot se atualizarem sozinhos, **para que** eu não recarregue a página para saber o que mudou.

Requisitos: RF02, RF03, RF13, RF14

```gherkin
Cenário: mudança do backend aparece sem recarregar
  Dado que o dashboard está aberto
  Quando o backend muda um dado relevante
  Então o dashboard mostra o dado novo sem recarregar a página

Cenário: tema escuro e claro
  Dado que estou no painel
  Quando eu alterno o tema
  Então a interface muda de tema e continua legível
```

## US03 — cobrar com confirmação

**Como** administrador, **quero** disparar uma cobrança escolhendo dia e tipo, com confirmação antes do envio, **para que** nenhuma cobrança saia por um clique sem querer.

Requisitos: RF06, RN01, RN02

```gherkin
Cenário: disparo confirmado
  Dado que escolhi o dia 10 e o tipo "atraso"
  Quando eu confirmo no modal
  Então a cobrança é enviada e o painel mostra o resultado

Cenário: cobrança já saiu no dia
  Dado que a cobrança do dia já foi disparada hoje
  Quando eu escolho disparar de novo
  Então o modal avisa que já foi disparada
  E só reenvio se eu marcar o disparo forçado

Cenário: cancelar não dispara nada
  Dado que o modal de confirmação está aberto
  Quando eu cancelo
  Então nenhuma cobrança é enviada
```

## US04 — acompanhar a carteira

**Como** administrador, **quero** ver inadimplentes, promessas, carnês, cancelamentos e novos clientes, **para que** eu cobre quem precisa e acompanhe os acordos.

Requisitos: RF07

```gherkin
Cenário: lista de inadimplentes
  Dado que há clientes em atraso
  Quando abro a tela de inadimplentes
  Então vejo esses clientes com o que devem

Cenário: promessas e carnês
  Dado que há promessas e carnês cadastrados
  Quando abro as telas de promessas e carnês
  Então vejo o estado de cada um
```

## US05 — cadastrar e buscar cliente

**Como** administrador, **quero** cadastrar e buscar clientes, com CPF, e-mail e telefone validados, **para que** o cadastro entre limpo no sistema.

Requisitos: RF04, RF05, RF15, RN03

```gherkin
Cenário: CPF inválido é recusado
  Dado que estou cadastrando um cliente
  Quando informo um CPF com dígito verificador errado
  Então o cadastro não é aceito

Cenário: telefone aparece sem sufixo do WhatsApp
  Dado um cliente com telefone do WhatsApp
  Quando vejo o telefone na tela
  Então o sufixo do WhatsApp e o 55 inicial não aparecem

Cenário: busca global encontra o cliente
  Dado que o cliente está cadastrado
  Quando busco pelo nome na busca global
  Então o cliente aparece no resultado
```

## US06 — atender conversa e ver anexo

**Como** administrador, **quero** ler e responder as conversas e abrir o comprovante ou o áudio do cliente, **para que** eu atenda sem sair do painel.

Requisitos: RF08, RF09

```gherkin
Cenário: resposta manual
  Dado uma conversa aberta
  Quando eu escrevo e envio uma resposta
  Então a resposta sai pelo bot e aparece na conversa

Cenário: abrir anexo
  Dado uma conversa com imagem ou áudio
  Quando eu abro o anexo
  Então o arquivo abre no painel com a sessão autenticada
```

## US07 — conferir pagamentos com o SGP

**Como** administrador, **quero** ver a sincronização com o SGP e as divergências, **para que** eu confira a baixa antes de cobrar.

Requisitos: RF10

```gherkin
Cenário: lista de divergências
  Dado que há divergência entre o painel e o SGP
  Quando abro a tela do SGP
  Então vejo a divergência na lista de conferência

Cenário: baixa manual
  Dado um pagamento feito fora do SGP
  Quando eu dou a baixa manual pela tela do SGP
  Então o cliente aparece como pago
```

## US08 — operar ONUs do FTTH

**Como** técnico ou administrador, **quero** ver as ONUs, o diagnóstico e autorizar uma ONU, **para que** eu resolva o problema do cliente sem abrir a OLT.

Requisitos: RF11

```gherkin
Cenário: diagnóstico de uma ONU
  Dado uma ONU com problema de sinal
  Quando abro o diagnóstico
  Então vejo a causa e a recomendação

Cenário: autorização com acompanhamento de job
  Dado uma ONU não autorizada
  Quando eu autorizo a ONU
  Então o job aparece na fila e mostra o resultado
```

## US09 — conectar e reconectar o WhatsApp do bot

**Como** administrador, **quero** ver o QR, desconectar e resetar a sessão do bot, **para que** eu recupere o envio quando o WhatsApp cair.

Requisitos: RF12, RN01, RN04

```gherkin
Cenário: reset avisa que o QR será pedido de novo
  Dado que o WhatsApp está desconectado
  Quando eu clico em resetar sessão
  Então um modal avisa que será preciso escanear o QR de novo
  E só executo ao confirmar

Cenário: cancelar não reseta
  Dado o modal de reset aberto
  Quando eu cancelo
  Então a sessão não é apagada

Cenário: queda com motivo e tempo
  Dado que o bot caiu há 90 minutos por um motivo conhecido
  Quando vejo o estado da conexão
  Então vejo o motivo e o tempo fora

Cenário: sem informação de conexão
  Dado que o backend não mandou o campo de conexão
  Quando vejo o estado da conexão
  Então nenhuma queda é mostrada
```
