
/* =========================================
   PAINEL ADMINISTRATIVO
========================================= */

const tabelaPedidos = document.querySelector("#lista-pedidos");
const botaoAtualizar = document.querySelector(".btn-atualizar");

const FUSO_HORARIO = "America/Sao_Paulo";


/* =========================================
   FORMATAÇÕES
========================================= */

function formatarMoeda(valor) {
    return Number(valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function traduzirEntrega(entrega) {
    return entrega === "delivery" ? "Entrega" : "Retirada";
}

function formatarData(data) {
    return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: FUSO_HORARIO
    }).format(new Date(data));
}

function formatarHorario(data) {
    return new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: FUSO_HORARIO
    }).format(new Date(data));
}


/* =========================================
   ORGANIZAR PEDIDOS POR DATA
========================================= */

function agruparPedidosPorData(pedidos) {

    const grupos = {};

    const pedidosOrdenados = [...pedidos].sort((a, b) => {
        const diferenca = new Date(b.data) - new Date(a.data);
        return diferenca || b.id - a.id;
    });

    pedidosOrdenados.forEach((pedido) => {

        const data = formatarData(pedido.data);

        if (!grupos[data]) {
            grupos[data] = [];
        }

        grupos[data].push(pedido);
    });

    return grupos;
}


/* =========================================
   MENSAGENS DA TABELA
========================================= */

function mostrarMensagemTabela(mensagem) {

    tabelaPedidos.replaceChildren();

    const linha = tabelaPedidos.insertRow();
    const celula = linha.insertCell();

    celula.colSpan = 7;
    celula.className = "mensagem-vazia";
    celula.textContent = mensagem;
}


/* =========================================
   EXIBIR PEDIDOS AGRUPADOS POR DATA
========================================= */

function exibirPedidos(pedidos) {

    tabelaPedidos.replaceChildren();

    if (pedidos.length === 0) {
        mostrarMensagemTabela("Nenhum pedido encontrado.");
        return;
    }

    const grupos = agruparPedidosPorData(pedidos);

    Object.entries(grupos).forEach(([data, pedidosDoDia]) => {

        // SEPARADOR DA DATA

        const linhaData = tabelaPedidos.insertRow();
        linhaData.className = "linha-data";

        const celulaData = linhaData.insertCell();
        celulaData.colSpan = 7;

        const tituloData = document.createElement("span");
        tituloData.className = "titulo-data";
        tituloData.textContent = data;

        const quantidade = document.createElement("span");
        quantidade.className = "quantidade-data";

        quantidade.textContent =
            `${pedidosDoDia.length} ${pedidosDoDia.length === 1 ? "pedido" : "pedidos"}`;

        celulaData.append(tituloData, quantidade);

        // PEDIDOS DA DATA

        pedidosDoDia.forEach((pedido) => {

            const linha = tabelaPedidos.insertRow();
            linha.className = "linha-pedido";

            const valores = [
                `#${pedido.id}`,
                formatarHorario(pedido.data),
                pedido.cliente,
                traduzirEntrega(pedido.entrega),
                formatarMoeda(pedido.valor),
                pedido.status
            ];

            // CRIA AS SEIS PRIMEIRAS CÉLULAS

            valores.forEach((valor, indice) => {

                const celula = linha.insertCell();

                celula.textContent = valor;

                // FORMATA O STATUS
                if (indice === 5) {

                    const status = document.createElement("span");

                    status.className =
                        `status-pedido status-${pedido.status}`;

                    status.textContent =
                        pedido.status.replaceAll("_", " ");

                    celula.replaceChildren(status);
                }
            });

            // CRIA A SÉTIMA CÉLULA: AÇÕES

            const celulaAcoes = linha.insertCell();

            const botaoVerPedido = document.createElement("button");

            botaoVerPedido.type = "button";
            botaoVerPedido.className = "btn-ver-pedido";
            botaoVerPedido.textContent = "Ver pedido";

            botaoVerPedido.addEventListener("click", () => {
                abrirVisualizacaoPedido(pedido.id);
            });

            celulaAcoes.appendChild(botaoVerPedido);

        }); // Fecha pedidosDoDia.forEach()

    }); // Fecha Object.entries(grupos).forEach()
}


/* =========================================
   CARREGAR PEDIDOS
========================================= */

async function carregarPedidos() {

    try {

        const resposta = await fetch("/admin/api/pedidos", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store"
        });

        if (resposta.redirected || resposta.status === 401) {
            window.location.replace("/admin/login");
            return;
        }

        if (!resposta.ok) {
            throw new Error("Erro ao consultar pedidos.");
        }

        const dados = await resposta.json();

        exibirPedidos(dados.pedidos);

    } catch (erro) {

        console.error("Erro ao carregar pedidos:", erro);

        mostrarMensagemTabela(
            "Não foi possível carregar os pedidos."
        );
    }
}


/* =========================================
   INDICADORES DO PAINEL
========================================= */

async function carregarIndicadores() {

    try {

        const resposta = await fetch("/admin/api/indicadores", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store"
        });

        if (resposta.redirected || resposta.status === 401) {
            window.location.replace("/admin/login");
            return;
        }

        if (!resposta.ok) {
            throw new Error("Erro ao carregar indicadores.");
        }

        const dados = await resposta.json();

        // INDICADORES OPERACIONAIS

        document.querySelector("#pedidos-hoje").textContent =
            dados.pedidos_hoje;

        document.querySelector("#pedidos-pendentes").textContent =
            dados.pendentes;

        document.querySelector("#pedidos-preparo").textContent =
            dados.em_preparo;

        // VALOR TOTAL DOS PEDIDOS DE HOJE

        document.querySelector("#faturamento-hoje").textContent =
            formatarMoeda(dados.faturamento_hoje);

        // INDICADORES FINANCEIROS

        document.querySelector("#vendas-finalizadas").textContent =
            formatarMoeda(dados.vendas_finalizadas);

        document.querySelector("#valor-andamento").textContent =
            formatarMoeda(dados.valor_em_andamento);

        document.querySelector("#valor-cancelado").textContent =
            formatarMoeda(dados.valor_cancelado);

    } catch (erro) {

        console.error("Erro ao carregar indicadores:", erro);

    }
}


/* =========================================
   ATUALIZAR PAINEL
========================================= */

let painelAtualizando = false;

async function atualizarPainel() {

    if (painelAtualizando) {
        return;
    }

    painelAtualizando = true;

    botaoAtualizar.disabled = true;
    botaoAtualizar.textContent = "Atualizando...";

    try {

        await Promise.all([
            carregarPedidos(),
            carregarIndicadores()
        ]);

    } finally {

        painelAtualizando = false;

        botaoAtualizar.disabled = false;
        botaoAtualizar.textContent = "Atualizar pedidos";
    }
}


// EVENTO DO BOTÃO ATUALIZAR

botaoAtualizar.addEventListener("click", atualizarPainel);


// CARREGA O PAINEL AO ABRIR

atualizarPainel();


/* =========================================
   VISUALIZAR PEDIDO NO PAINEL GERAL
========================================= */

const modalVisualizacao = document.querySelector(
    "#modal-visualizar-pedido"
);

const conteudoVisualizacao = document.querySelector(
    "#conteudo-visualizacao"
);

const tituloVisualizacao = document.querySelector(
    "#titulo-visualizacao"
);

const fecharVisualizacao = document.querySelector(
    "#fechar-visualizacao"
);

let versaoVisualizacao = 0;

function adicionarDetalhe(container, rotulo, valor) {

    const p = document.createElement("p");
    const strong = document.createElement("strong");

    strong.textContent = `${rotulo}: `;

    p.append(
        strong,
        document.createTextNode(String(valor ?? "Não informado"))
    );

    container.appendChild(p);
}

function fecharModalVisualizacao() {

    versaoVisualizacao++;

    modalVisualizacao.hidden = true;

    document.body.style.overflow = "";
}

async function abrirVisualizacaoPedido(pedidoId) {

    const minhaVersao = ++versaoVisualizacao;

    modalVisualizacao.hidden = false;
    document.body.style.overflow = "hidden";

    tituloVisualizacao.textContent = `Pedido #${pedidoId}`;
    conteudoVisualizacao.textContent = "Carregando detalhes...";

    fecharVisualizacao.focus();

    try {

        const resposta = await fetch(
            `/admin/api/pedidos/${pedidoId}`,
            {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store"
            }
        );

        if (minhaVersao !== versaoVisualizacao) {
            return;
        }

        if (resposta.redirected || resposta.status === 401) {
            window.location.replace("/admin/login");
            return;
        }

        if (!resposta.ok) {
            throw new Error("Não foi possível carregar o pedido.");
        }

        const dados = await resposta.json();

        if (minhaVersao !== versaoVisualizacao) {
            return;
        }

        const pedido = dados.pedido;

        conteudoVisualizacao.replaceChildren();

        // INFORMAÇÕES DO CLIENTE

        const informacoes = document.createElement("section");
        informacoes.className = "visualizacao-informacoes";

        adicionarDetalhe(informacoes, "Cliente", pedido.cliente);
        adicionarDetalhe(informacoes, "Telefone", pedido.telefone);
        adicionarDetalhe(informacoes, "Data", formatarData(pedido.data)
            + ", " + formatarHorario(pedido.data));

        adicionarDetalhe(
            informacoes,
            "Entrega",
            traduzirEntrega(pedido.entrega)
        );

        if (pedido.entrega === "delivery") {
            adicionarDetalhe(informacoes, "Rua", pedido.rua);
            adicionarDetalhe(informacoes, "Bairro", pedido.bairro);
            adicionarDetalhe(
                informacoes,
                "Complemento",
                pedido.complemento
            );
        }

        const pagamentos = {
            pix: "Pix",
            dinheiro: "Dinheiro",
            cartao: "Cartão"
        };

        adicionarDetalhe(
            informacoes,
            "Pagamento",
            pagamentos[pedido.pagamento] ?? pedido.pagamento
        );


        const statusPagamento = {
            aguardando: "Aguardando pagamento",
            pago: "Pago",
            estornado: "Estornado"
        };

        adicionarDetalhe(
            informacoes,
            "Status do pagamento",
            statusPagamento[pedido.status_pagamento] ??
            "Não informado"
        );


        adicionarDetalhe(
            informacoes,
            "Status",
            pedido.status.replaceAll("_", " ")
        );

        // PRODUTOS DO PEDIDO

        const tituloProdutos = document.createElement("h3");
        tituloProdutos.textContent = "Produtos do pedido";

        const listaProdutos = document.createElement("div");
        listaProdutos.className = "visualizacao-produtos";

        pedido.itens.forEach((item) => {

            const linha = document.createElement("div");
            linha.className = "visualizacao-item";

            const nome = document.createElement("span");
            nome.textContent = `${item.quantidade}x ${item.nome}`;

            const preco = document.createElement("strong");
            preco.textContent = formatarMoeda(item.subtotal);

            linha.append(nome, preco);
            listaProdutos.appendChild(linha);
        });

        // TOTAL DO PEDIDO

        const total = document.createElement("div");
        total.className = "visualizacao-total";

        const textoTotal = document.createElement("strong");
        textoTotal.textContent = "Total";

        const valorTotal = document.createElement("strong");
        valorTotal.textContent = formatarMoeda(pedido.valor);

        total.append(textoTotal, valorTotal);

        conteudoVisualizacao.append(
            informacoes,
            tituloProdutos,
            listaProdutos,
            total
        );

        // SOMENTE VISUALIZAÇÃO:
        // Nenhum botão de alteração de status ou cancelamento.

    } catch (erro) {

        if (minhaVersao !== versaoVisualizacao) {
            return;
        }

        console.error("Erro ao visualizar pedido:", erro);

        conteudoVisualizacao.textContent =
            "Não foi possível carregar os detalhes do pedido.";
    }
}


// FECHAR NO X

fecharVisualizacao.addEventListener(
    "click",
    fecharModalVisualizacao
);


// FECHAR CLICANDO FORA

modalVisualizacao.addEventListener("click", (evento) => {

    if (evento.target === modalVisualizacao) {
        fecharModalVisualizacao();
    }
});


// FECHAR COM ESC

document.addEventListener("keydown", (evento) => {

    if (
        evento.key === "Escape" &&
        !modalVisualizacao.hidden
    ) {
        fecharModalVisualizacao();
    }
});
