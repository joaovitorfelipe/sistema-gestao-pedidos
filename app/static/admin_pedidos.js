
/* =========================================
   GERENCIAMENTO DE PEDIDOS
========================================= */

const botoesFiltro = document.querySelectorAll(".filtro");
const conteudoPedidos = document.querySelector("#conteudo-pedidos");

let todosPedidos = [];
let filtroAtual = "todos";

const campoBusca = document.querySelector("#busca-pedidos");

let buscaAtual = "";
let temporizadorBusca = null;

// CONTROLE DA PAGINAÇÃO
let paginaAtual = 1;
let totalPaginas = 1;

const botaoAnterior = document.querySelector("#pagina-anterior");
const botaoProxima = document.querySelector("#proxima-pagina");
const informacaoPagina = document.querySelector("#informacao-pagina");

const statusFiltros = {
    "Todos": "todos",
    "Pendentes": "pendente",
    "Em preparo": "em_preparo",
    "Prontos": "pronto",
    "Finalizados": "finalizado",
    "Cancelados": "cancelado"
};

/* FORMATAÇÕES */

function formatarMoeda(valor) {
    return Number(valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function formatarSomenteData(data) {
    return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "America/Sao_Paulo"
    }).format(new Date(data));
}

function obterChaveData(data) {
    return new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "America/Sao_Paulo"
    }).format(new Date(data));
}

function formatarData(data) {
    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo"
    }).format(new Date(data));
}

function atualizarPaginacao(paginacao) {

    paginaAtual = paginacao.pagina_atual;
    totalPaginas = paginacao.total_paginas;

    informacaoPagina.textContent =
        `Página ${paginaAtual} de ${totalPaginas}`;

    botaoAnterior.disabled = !paginacao.tem_anterior;
    botaoProxima.disabled = !paginacao.tem_proxima;
}

/* EXIBIR PEDIDOS */


/* =========================================
   EXIBIR PEDIDOS AGRUPADOS POR DATA
========================================= */

function exibirPedidos() {

    conteudoPedidos.replaceChildren();

    // Aplica o filtro selecionado
    const pedidosFiltrados = todosPedidos.filter((pedido) => {
        return filtroAtual === "todos" || pedido.status === filtroAtual;
    });

    if (pedidosFiltrados.length === 0) {

        const mensagem = document.createElement("p");
        mensagem.className = "mensagem-vazia";
        mensagem.textContent = "Nenhum pedido encontrado neste filtro.";

        conteudoPedidos.appendChild(mensagem);
        return;
    }

    // Organiza dos pedidos mais recentes para os mais antigos
    pedidosFiltrados.sort((a, b) => {
        const diferenca = new Date(b.data) - new Date(a.data);
        return diferenca || b.id - a.id;
    });

    // Agrupa os pedidos por data
    const grupos = new Map();

    pedidosFiltrados.forEach((pedido) => {

        const chave = obterChaveData(pedido.data);

        if (!grupos.has(chave)) {
            grupos.set(chave, []);
        }

        grupos.get(chave).push(pedido);
    });

    // Percorre cada grupo de data
    grupos.forEach((pedidosDoDia) => {

        // Cria o separador da data
        const separador = document.createElement("div");
        separador.className = "separador-data";

        const data = document.createElement("strong");
        data.textContent = formatarSomenteData(pedidosDoDia[0].data);

        const quantidade = document.createElement("span");

        quantidade.textContent =
            `${pedidosDoDia.length} ${pedidosDoDia.length === 1 ? "pedido" : "pedidos"}`;

        separador.append(data, quantidade);

        conteudoPedidos.appendChild(separador);

        // Cria os cartões dos pedidos desta data
        pedidosDoDia.forEach((pedido) => {

            const cartao = document.createElement("article");
            cartao.className = "cartao-pedido";

            // Cabeçalho
            const cabecalho = document.createElement("div");
            cabecalho.className = "cabecalho-cartao";

            const numero = document.createElement("span");
            numero.className = "numero-pedido";
            numero.textContent = `Pedido #${pedido.id}`;

            const status = document.createElement("span");
            status.className = `status-pedido status-${pedido.status}`;
            status.textContent = pedido.status.replaceAll("_", " ");

            cabecalho.append(numero, status);

            // Informações do pedido
            const informacoes = document.createElement("div");
            informacoes.className = "informacoes-pedido";

            const linhas = [
                `Cliente: ${pedido.cliente}`,
                `Data: ${formatarData(pedido.data)}`,
                `Entrega: ${pedido.entrega === "delivery" ? "Entrega" : "Retirada"}`,
                `Valor: ${formatarMoeda(pedido.valor)}`
            ];

            linhas.forEach((texto) => {

                const paragrafo = document.createElement("p");
                paragrafo.textContent = texto;

                informacoes.appendChild(paragrafo);
            });

            // Botão Ver detalhes
            const botaoDetalhes = document.createElement("button");

            botaoDetalhes.type = "button";
            botaoDetalhes.className = "btn-detalhes";
            botaoDetalhes.textContent = "Ver detalhes";

            botaoDetalhes.addEventListener("click", () => {
                abrirDetalhes(pedido.id);
            });

            // Adiciona o cartão à página
            cartao.append(
                cabecalho,
                informacoes,
                botaoDetalhes
            );

            conteudoPedidos.appendChild(cartao);

        }); // Fecha pedidosDoDia.forEach()

    }); // Fecha grupos.forEach()

} // Fecha exibirPedidos()


/* CARREGAR PEDIDOS DO SERVIDOR */


/* =========================================
   CARREGAR PEDIDOS COM PAGINAÇÃO
========================================= */

let carregamentoEmAndamento = false;

let versaoConsulta = 0;


/* =========================================
   CONSULTA PAGINADA E SINCRONIZAÇÃO
========================================= */

async function carregarPedidos() {

    // Cada consulta recebe um identificador próprio
    const minhaVersao = ++versaoConsulta;

    carregamentoEmAndamento = true;

    // Guarda o filtro e a página desta consulta
    const paginaSolicitada = paginaAtual;
    const filtroSolicitado = filtroAtual;

    try {

        const parametros = new URLSearchParams({
            pagina: String(paginaSolicitada),
            status: filtroSolicitado,
            busca: buscaAtual
        });

        const resposta = await fetch(
            `/admin/api/pedidos-paginados?${parametros}`,
            {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store"
            }
        );

        // Ignora respostas de consultas ultrapassadas
        if (minhaVersao !== versaoConsulta) {
            return;
        }

        if (resposta.redirected || resposta.status === 401) {
            window.location.replace("/admin/login");
            return;
        }

        if (!resposta.ok) {
            throw new Error("Erro ao carregar pedidos.");
        }

        const dados = await resposta.json();

        if (minhaVersao !== versaoConsulta) {
            return;
        }

        // Se a página não existir mais, consulta a última válida
        if (paginaSolicitada > dados.paginacao.total_paginas) {

            paginaAtual = dados.paginacao.total_paginas;

            await carregarPaginaAtual(minhaVersao);
            return;
        }

        todosPedidos = dados.pedidos;

        atualizarPaginacao(dados.paginacao);
        exibirPedidos();

        // Consulta separada para detectar novos pedidos
        const respostaRecentes = await fetch(
            "/admin/api/pedidos",
            {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store"
            }
        );

        if (minhaVersao !== versaoConsulta) {
            return;
        }

        if (respostaRecentes.redirected ||
            respostaRecentes.status === 401) {
            window.location.replace("/admin/login");
            return;
        }

        if (respostaRecentes.ok) {

            const recentes = await respostaRecentes.json();

            if (minhaVersao !== versaoConsulta) {
                return;
            }

            verificarNovosPedidos(recentes.pedidos);
        }

    } catch (erro) {

        if (minhaVersao !== versaoConsulta) {
            return;
        }

        console.error("Erro ao carregar pedidos:", erro);

        conteudoPedidos.replaceChildren();

        const mensagem = document.createElement("p");
        mensagem.className = "mensagem-vazia";
        mensagem.textContent = "Não foi possível carregar os pedidos.";

        conteudoPedidos.appendChild(mensagem);

    } finally {

        // Só a consulta mais recente libera o controle
        if (minhaVersao === versaoConsulta) {
            carregamentoEmAndamento = false;
        }
    }
}


/* =========================================
   RECUPERAR ÚLTIMA PÁGINA VÁLIDA
========================================= */

async function carregarPaginaAtual(versaoEsperada) {

    const parametros = new URLSearchParams({
        pagina: String(paginaAtual),
        status: filtroAtual,
        busca: buscaAtual
    });

    const resposta = await fetch(
        `/admin/api/pedidos-paginados?${parametros}`,
        {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store"
        }
    );

    if (versaoEsperada !== versaoConsulta) {
        return;
    }

    if (resposta.redirected || resposta.status === 401) {
        window.location.replace("/admin/login");
        return;
    }

    if (!resposta.ok) {
        throw new Error("Erro ao consultar a página.");
    }

    const dados = await resposta.json();

    if (versaoEsperada !== versaoConsulta) {
        return;
    }

    todosPedidos = dados.pedidos;

    atualizarPaginacao(dados.paginacao);
    exibirPedidos();
}



/* EVENTOS DOS FILTROS */

botoesFiltro.forEach((botao) => {

    botao.addEventListener("click", () => {

        botoesFiltro.forEach((outro) => {
            outro.classList.remove("ativo");
        });

        botao.classList.add("ativo");

        filtroAtual = statusFiltros[botao.textContent.trim()];

        // Ao trocar de filtro, volta para a primeira página
        paginaAtual = 1;

        carregarPedidos();
    });
});

/* INICIALIZAÇÃO */

carregarPedidos();


/* =========================================
   DETALHES COMPLETOS DOS PEDIDOS
========================================= */

const modalPedido = document.querySelector("#modal-pedido");
const detalhesPedido = document.querySelector("#detalhes-pedido");
const tituloModal = document.querySelector("#titulo-modal");
const botaoFecharModal = document.querySelector("#fechar-modal");

function adicionarInformacao(container, rotulo, valor) {
    const paragrafo = document.createElement("p");

    const destaque = document.createElement("strong");
    destaque.textContent = `${rotulo}: `;

    paragrafo.append(
        destaque,
        document.createTextNode(valor ?? "Não informado")
    );

    container.appendChild(paragrafo);
}

function fecharDetalhes() {
    modalPedido.hidden = true;
    document.body.style.overflow = "";
}

async function abrirDetalhes(pedidoId) {

    modalPedido.hidden = false;
    document.body.style.overflow = "hidden";

    tituloModal.textContent = `Pedido #${pedidoId}`;
    detalhesPedido.replaceChildren();

    const carregando = document.createElement("p");
    carregando.textContent = "Carregando detalhes...";
    detalhesPedido.appendChild(carregando);

    try {
        const resposta = await fetch(
            `/admin/api/pedidos/${pedidoId}`,
            {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store"
            }
        );

        if (resposta.redirected || resposta.status === 401) {
            window.location.replace("/admin/login");
            return;
        }

        if (!resposta.ok) {
            throw new Error("Erro ao carregar detalhes.");
        }

        const dados = await resposta.json();
        const pedido = dados.pedido;

        detalhesPedido.replaceChildren();

        const informacoes = document.createElement("section");
        informacoes.className = "modal-informacoes";

        adicionarInformacao(informacoes, "Cliente", pedido.cliente);
        adicionarInformacao(informacoes, "Telefone", pedido.telefone);
        adicionarInformacao(informacoes, "Data", formatarData(pedido.data));

        adicionarInformacao(
            informacoes,
            "Entrega",
            pedido.entrega === "delivery" ? "Entrega" : "Retirada"
        );

        if (pedido.entrega === "delivery") {
            adicionarInformacao(informacoes, "Rua", pedido.rua);
            adicionarInformacao(informacoes, "Bairro", pedido.bairro);
            adicionarInformacao(informacoes, "Complemento", pedido.complemento);
        }

        const pagamentos = {
            pix: "Pix",
            dinheiro: "Dinheiro",
            cartao: "Cartão"
        };

        adicionarInformacao(
            informacoes,
            "Pagamento",
            pagamentos[pedido.pagamento] ?? pedido.pagamento
        );


        const statusPagamento = {
            aguardando: "Aguardando pagamento",
            pago: "Pago",
            estornado: "Estornado"
        };

        adicionarInformacao(
            informacoes,
            "Status do pagamento",
            statusPagamento[pedido.status_pagamento] ??
            "Não informado"
        );


        adicionarInformacao(
            informacoes,
            "Status",
            pedido.status.replaceAll("_", " ")
        );

        const tituloItens = document.createElement("h3");
        tituloItens.textContent = "Produtos do pedido";

        const listaItens = document.createElement("div");
        listaItens.className = "lista-itens-modal";

        pedido.itens.forEach((item) => {
            const linha = document.createElement("div");
            linha.className = "item-modal";

            const nome = document.createElement("span");
            nome.textContent = `${item.quantidade}x ${item.nome}`;

            const subtotal = document.createElement("strong");
            subtotal.textContent = formatarMoeda(item.subtotal);

            linha.append(nome, subtotal);
            listaItens.appendChild(linha);
        });

        const total = document.createElement("div");
        total.className = "total-modal";

        const rotuloTotal = document.createElement("strong");
        rotuloTotal.textContent = "Total";

        const valorTotal = document.createElement("strong");
        valorTotal.textContent = formatarMoeda(pedido.valor);

        total.append(rotuloTotal, valorTotal);

        detalhesPedido.append(
            informacoes,
            tituloItens,
            listaItens,
            total
        );

        // BOTÕES DE ATUALIZAÇÃO DO STATUS

        const proximosStatus = {
            pendente: "em_preparo",
            em_preparo: "pronto",
            pronto: "finalizado"
        };

        const nomesStatus = {
            em_preparo: "Iniciar preparo",
            pronto: "Marcar como pronto",
            finalizado: "Finalizar pedido"
        };

        const proximoStatus = proximosStatus[pedido.status];

        if (proximoStatus) {

            const botaoStatus = document.createElement("button");

            botaoStatus.type = "button";
            botaoStatus.className = "btn-atualizar-status";
            botaoStatus.textContent = nomesStatus[proximoStatus];

            botaoStatus.addEventListener("click", () => {
                atualizarStatusPedido(
                    pedido.id,
                    proximoStatus,
                    botaoStatus
                );
            });

            detalhesPedido.appendChild(botaoStatus);
        }

        // Cancelamento permitido somente para pedidos pendentes
        if (pedido.status === "pendente") {

            const botaoCancelar = document.createElement("button");

            botaoCancelar.type = "button";
            botaoCancelar.className = "btn-cancelar-pedido";
            botaoCancelar.textContent = "Cancelar pedido";

            botaoCancelar.addEventListener("click", () => {
                abrirConfirmacaoCancelamento(pedido.id);
            });

            detalhesPedido.appendChild(botaoCancelar);
        }


        // =========================================
        // BOTÃO CONFIRMAR PAGAMENTO
        // =========================================

        if (
            pedido.status_pagamento === "aguardando" &&
            pedido.status !== "cancelado"
        ) {

            const botaoPagamento = document.createElement("button");

            botaoPagamento.type = "button";
            botaoPagamento.className = "btn-confirmar-pagamento";
            botaoPagamento.textContent = "Confirmar pagamento";

            botaoPagamento.addEventListener("click", () => {
                confirmarPagamentoPedido(pedido.id, botaoPagamento);
            });

            detalhesPedido.appendChild(botaoPagamento);
        }


    } catch (erro) {
        console.error("Erro ao abrir detalhes:", erro);
        detalhesPedido.textContent =
            "Não foi possível carregar os detalhes do pedido.";
    }
}

botaoFecharModal.addEventListener("click", fecharDetalhes);

modalPedido.addEventListener("click", (evento) => {
    if (evento.target === modalPedido) {
        fecharDetalhes();
    }
});

document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && !modalPedido.hidden) {
        fecharDetalhes();
    }
});


/* =========================================
   ATUALIZAR STATUS DO PEDIDO
========================================= */

async function atualizarStatusPedido(pedidoId, novoStatus, botao) {

    // Token CSRF criado pelo Flask
    const tokenCSRF = document.querySelector(
        '.form-logout input[name="csrf_token"]'
    )?.value;

    if (!tokenCSRF) {
        alert("Token de segurança não encontrado.");
        return false;
    }

    botao.disabled = true;
    botao.textContent = "Atualizando...";

    try {

        const resposta = await fetch(
            `/admin/api/pedidos/${pedidoId}/status`,
            {
                method: "POST",
                credentials: "same-origin",
                cache: "no-store",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-Token": tokenCSRF
                },
                body: JSON.stringify({
                    status: novoStatus
                })
            }
        );

        if (resposta.redirected || resposta.status === 401) {
            window.location.replace("/admin/login");
            return;
        }

        const resultado = await resposta.json();

        if (!resposta.ok) {
            throw new Error(
                resultado.erro || "Erro ao atualizar o status."
            );
        }

        // Atualiza o pedido na lista local
        const pedidoLocal = todosPedidos.find(
            (pedido) => pedido.id === pedidoId
        );

        if (pedidoLocal) {
            pedidoLocal.status = resultado.status;
        }

        // Atualiza os cartões e filtros
        exibirPedidos();

        if (novoStatus === "cancelado") {

            // Fecha a janela de detalhes
            fecharDetalhes();

            // Mostra a notificação
            mostrarNotificacaoPedido(
                `Pedido #${pedidoId} cancelado com sucesso!`
            );

        } else {

            // Mantém o comportamento normal
            await abrirDetalhes(pedidoId);

        }

    } catch (erro) {

        console.error("Erro ao atualizar status:", erro);
        alert(erro.message);
        return false;

    } finally {

        botao.disabled = false;
        botao.textContent = "Atualizar status";
        return true;
    }
}

/* NOTIFICAÇÃO DE PEDIDOS */

const notificacaoPedido = document.querySelector("#notificacao-pedido");

let tempoNotificacao;

function mostrarNotificacaoPedido(mensagem) {

    clearTimeout(tempoNotificacao);

    notificacaoPedido.textContent = mensagem;
    notificacaoPedido.classList.add("visivel");

    tempoNotificacao = setTimeout(() => {
        notificacaoPedido.classList.remove("visivel");
    }, 3000);
}


/* =========================================
   CONFIRMAÇÃO PERSONALIZADA DE CANCELAMENTO
========================================= */

const modalCancelamento = document.querySelector("#modal-cancelamento");
const descricaoCancelamento = document.querySelector("#descricao-cancelamento");
const botaoVoltarCancelamento = document.querySelector("#voltar-cancelamento");
const botaoConfirmarCancelamento = document.querySelector("#confirmar-cancelamento");

let pedidoParaCancelar = null;

function abrirConfirmacaoCancelamento(pedidoId) {
    pedidoParaCancelar = pedidoId;

    descricaoCancelamento.textContent =
        `Tem certeza de que deseja cancelar o pedido #${pedidoId}?`;

    modalCancelamento.hidden = false;
    botaoVoltarCancelamento.focus();
}

function fecharConfirmacaoCancelamento() {
    if (botaoConfirmarCancelamento.disabled) {
        return;
    }

    modalCancelamento.hidden = true;
    pedidoParaCancelar = null;
}

botaoVoltarCancelamento.addEventListener(
    "click",
    fecharConfirmacaoCancelamento
);

modalCancelamento.addEventListener("click", (evento) => {
    if (evento.target === modalCancelamento) {
        fecharConfirmacaoCancelamento();
    }
});

document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && !modalCancelamento.hidden) {
        evento.stopImmediatePropagation();
        fecharConfirmacaoCancelamento();
    }
});

botaoConfirmarCancelamento.addEventListener("click", async () => {

    if (pedidoParaCancelar === null) {
        return;
    }

    const pedidoId = pedidoParaCancelar;

    botaoConfirmarCancelamento.disabled = true;
    botaoVoltarCancelamento.disabled = true;

    try {
        // A função existente envia a alteração ao Flask.
        // Vamos verificar seu retorno para saber se funcionou.
        const sucesso = await atualizarStatusPedido(
            pedidoId,
            "cancelado",
            botaoConfirmarCancelamento
        );

        if (sucesso === false) {
            return;
        }

        modalCancelamento.hidden = true;
        pedidoParaCancelar = null;

    } finally {
        botaoConfirmarCancelamento.disabled = false;
        botaoConfirmarCancelamento.textContent = "Sim, cancelar";
        botaoVoltarCancelamento.disabled = false;
    }
});


/* =========================================
   ATUALIZAÇÃO AUTOMÁTICA DOS PEDIDOS
========================================= */

const INTERVALO_ATUALIZACAO = 10000; // 10 segundos

let atualizacaoEmAndamento = false;

async function atualizarPedidosAutomaticamente() {

    // Evita consultas enquanto a aba está em segundo plano
    if (document.hidden) {
        return;
    }

    // Evita consultas simultâneas
    if (atualizacaoEmAndamento) {
        return;
    }

    atualizacaoEmAndamento = true;

    try {
        await carregarPedidos();
    } finally {
        atualizacaoEmAndamento = false;
    }
}

// Atualiza a lista a cada 10 segundos
setInterval(
    atualizarPedidosAutomaticamente,
    INTERVALO_ATUALIZACAO
);

// Atualiza quando o administrador volta para a aba
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        atualizarPedidosAutomaticamente();
    }
});

// Atualiza quando a janela recupera o foco
window.addEventListener("focus", () => {
    atualizarPedidosAutomaticamente();
});


/* =========================================
   NOTIFICAÇÃO VISUAL DE NOVOS PEDIDOS
========================================= */

const popupNovoPedido = document.querySelector("#popup-novo-pedido");
const popupDescricao = document.querySelector("#popup-descricao");
const popupValor = document.querySelector("#popup-valor");
const popupVisualizar = document.querySelector("#popup-visualizar");
const fecharPopupNovo = document.querySelector("#fechar-popup-novo");

let maiorPedidoConhecido = null;
let pedidoNotificadoId = null;
let temporizadorPopup = null;

function fecharPopupNovoPedido() {
    clearTimeout(temporizadorPopup);
    popupNovoPedido.classList.remove("visivel");

    setTimeout(() => {
        if (!popupNovoPedido.classList.contains("visivel")) {
            popupNovoPedido.hidden = true;
        }
    }, 300);
}

function mostrarPopupNovoPedido(pedidosNovos) {

    if (pedidosNovos.length === 0) {
        return;
    }

    // Mostra o pedido de maior ID
    const pedido = [...pedidosNovos].sort(
        (a, b) => b.id - a.id
    )[0];

    pedidoNotificadoId = pedido.id;

    const horario = new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo"
    }).format(new Date(pedido.data));

    popupDescricao.textContent =
        pedidosNovos.length === 1
            ? `Pedido #${pedido.id} recebido às ${horario}`
            : `${pedidosNovos.length} novos pedidos recebidos`;

    popupValor.textContent =
        formatarMoeda(pedido.valor);

    popupNovoPedido.hidden = false;

    clearTimeout(temporizadorPopup);

    requestAnimationFrame(() => {
        popupNovoPedido.classList.add("visivel");
    });

    temporizadorPopup = setTimeout(() => {
        fecharPopupNovoPedido();
    }, 5000);
}

function verificarNovosPedidos(pedidos) {

    const maiorIdAtual = pedidos.reduce(
        (maior, pedido) => Math.max(maior, pedido.id),
        0
    );

    // Primeiro carregamento: registra os pedidos existentes
    // sem mostrar notificações antigas.
    if (maiorPedidoConhecido === null) {
        maiorPedidoConhecido = maiorIdAtual;
        return;
    }

    const pedidosNovos = pedidos.filter(
        pedido => pedido.id > maiorPedidoConhecido
    );

    maiorPedidoConhecido = Math.max(
        maiorPedidoConhecido,
        maiorIdAtual
    );

    if (pedidosNovos.length > 0) {
        console.log("Novos pedidos detectados:", pedidosNovos);
        mostrarPopupNovoPedido(pedidosNovos);
    }
}

fecharPopupNovo.addEventListener(
    "click",
    fecharPopupNovoPedido
);

popupVisualizar.addEventListener("click", () => {

    if (pedidoNotificadoId === null) {
        return;
    }

    fecharPopupNovoPedido();

    // Reutiliza a janela de detalhes já existente
    abrirDetalhes(pedidoNotificadoId);
});


/* =========================================
   NAVEGAÇÃO ENTRE PÁGINAS
========================================= */

botaoAnterior.addEventListener("click", async () => {

    if (paginaAtual <= 1 || carregamentoEmAndamento) {
        return;
    }

    paginaAtual--;

    await carregarPedidos();

    document.querySelector(".secao-pedidos")
        .scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
});

botaoProxima.addEventListener("click", async () => {

    if (
        paginaAtual >= totalPaginas ||
        carregamentoEmAndamento
    ) {
        return;
    }

    paginaAtual++;

    await carregarPedidos();

    document.querySelector(".secao-pedidos")
        .scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
});


/* =========================================
   PESQUISA DE PEDIDOS
========================================= */

campoBusca.addEventListener("input", () => {

    clearTimeout(temporizadorBusca);

    temporizadorBusca = setTimeout(() => {

        buscaAtual = campoBusca.value.trim();

        // Toda pesquisa começa na primeira página
        paginaAtual = 1;

        carregarPedidos();

    }, 350);

});


/* =========================================
   CONFIRMAR PAGAMENTO MANUALMENTE
========================================= */

async function confirmarPagamentoPedido(pedidoId, botao) {

    const confirmou = await solicitarConfirmacaoPagamento(pedidoId);

    if (!confirmou) {
        return;
    }

    const tokenCSRF = document.querySelector(
        '.form-logout input[name="csrf_token"]'
    )?.value;

    if (!tokenCSRF) {
        alert("Token de segurança não encontrado.");
        return;
    }

    const textoOriginal = botao.textContent;

    botao.disabled = true;
    botao.textContent = "Confirmando...";

    try {

        const resposta = await fetch(
            `/admin/api/pedidos/${pedidoId}/confirmar-pagamento`,
            {
                method: "POST",
                credentials: "same-origin",
                cache: "no-store",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-Token": tokenCSRF
                },
                body: JSON.stringify({})
            }
        );

        if (resposta.redirected || resposta.status === 401) {
            window.location.replace("/admin/login");
            return;
        }

        const resultado = await resposta.json();

        if (!resposta.ok) {
            throw new Error(
                resultado.erro || "Erro ao confirmar pagamento."
            );
        }

        // Atualiza os detalhes do pedido
        await abrirDetalhes(pedidoId);

        // Atualiza os pedidos exibidos na página
        await carregarPedidos();

        mostrarNotificacaoPedido(
            `Pagamento do pedido #${pedidoId} confirmado!`
        );

    } catch (erro) {

        console.error("Erro ao confirmar pagamento:", erro);
        alert(erro.message);

    } finally {

        botao.disabled = false;
        botao.textContent = textoOriginal;
    }
}


/* =========================================
   CONFIRMAÇÃO PERSONALIZADA DE PAGAMENTO
========================================= */

let confirmacaoPagamentoAberta = false;

function solicitarConfirmacaoPagamento(pedidoId) {

    if (confirmacaoPagamentoAberta) {
        return Promise.resolve(false);
    }

    confirmacaoPagamentoAberta = true;

    const modal = document.querySelector(
        "#modal-confirmar-pagamento"
    );

    const descricao = document.querySelector(
        "#descricao-confirmar-pagamento"
    );

    const botaoVoltar = document.querySelector(
        "#voltar-confirmar-pagamento"
    );

    const botaoConfirmar = document.querySelector(
        "#aceitar-confirmar-pagamento"
    );

    const focoAnterior = document.activeElement;

    descricao.textContent =
        `Deseja confirmar o recebimento do pagamento do pedido #${pedidoId}?`;

    modal.hidden = false;
    botaoVoltar.focus();

    return new Promise((resolve) => {

        function finalizar(confirmou) {

            modal.hidden = true;
            confirmacaoPagamentoAberta = false;

            botaoVoltar.removeEventListener(
                "click", cancelar
            );

            botaoConfirmar.removeEventListener(
                "click", confirmar
            );

            modal.removeEventListener(
                "click", clicarFora
            );

            document.removeEventListener(
                "keydown", pressionarTecla, true
            );

            focoAnterior?.focus?.();

            resolve(confirmou);
        }

        function cancelar() {
            finalizar(false);
        }

        function confirmar() {
            finalizar(true);
        }

        function clicarFora(evento) {
            if (evento.target === modal) {
                cancelar();
            }
        }

        function pressionarTecla(evento) {

            if (evento.key === "Escape") {
                evento.preventDefault();
                evento.stopImmediatePropagation();
                cancelar();
            }

            // Mantém o foco nos botões do modal
            if (evento.key === "Tab") {
                const proximoFoco =
                    document.activeElement === botaoVoltar
                        ? botaoConfirmar
                        : botaoVoltar;

                evento.preventDefault();
                proximoFoco.focus();
            }
        }

        botaoVoltar.addEventListener(
            "click", cancelar
        );

        botaoConfirmar.addEventListener(
            "click", confirmar
        );

        modal.addEventListener(
            "click", clicarFora
        );

        document.addEventListener(
            "keydown", pressionarTecla, true
        );
    });
}
