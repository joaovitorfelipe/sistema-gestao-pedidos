// Seleciona os elementos
const opcoesEntrega = document.querySelectorAll('input[name="entrega"]');
const camposEndereco = document.querySelector("#campos-endereco");

const rua = document.querySelector("#rua");
const bairro = document.querySelector("#bairro");

// Identifica a opção escolhida
opcoesEntrega.forEach((opcao) => {

    opcao.addEventListener("change", () => {

        const delivery = opcao.value === "delivery" && opcao.checked;

        camposEndereco.hidden = !delivery;

        rua.required = delivery;
        bairro.required = delivery;

    });

});


/* =========================
   MÁSCARA DE TELEFONE
========================= */

const campoTelefone = document.querySelector("#telefone");

campoTelefone.addEventListener("input", () => {

    let numero = campoTelefone.value.replace(/\D/g, "");

    numero = numero.slice(0, 11);

    if (numero.length > 2) {
        numero = `(${numero.slice(0, 2)}) ${numero.slice(2)}`;
    }

    if (numero.length > 10) {
        numero = `${numero.slice(0, 10)}-${numero.slice(10)}`;
    }

    campoTelefone.value = numero;

});


/* =========================
   RESUMO DO PEDIDO
========================= */

const carrinhoCheckout = JSON.parse(
    sessionStorage.getItem("carrinho")
) || [];

// Identificador único do pedido
let chavePedido = sessionStorage.getItem("chave_pedido");

if (!chavePedido) {
    chavePedido = crypto.randomUUID();

    sessionStorage.setItem("chave_pedido", chavePedido);
}

const produtosCheckout = document.querySelector("#produtos-checkout");
const valorTotalCheckout = document.querySelector("#valor-total-checkout");

// Formata valores em reais
function formatarPrecoCheckout(valor) {
    return valor.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

// Protege o HTML ao exibir nomes dos produtos
function escaparHTMLCheckout(texto) {
    return String(texto).replace(/[&<>"']/g, (caractere) => {
        const caracteres = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return caracteres[caractere];
    });
}

function renderizarResumoCheckout() {

    if (carrinhoCheckout.length === 0) {
        produtosCheckout.textContent = "Seu carrinho está vazio.";
        valorTotalCheckout.textContent = formatarPrecoCheckout(0);
        return;
    }

    produtosCheckout.innerHTML = carrinhoCheckout.map((produto) => {

        const subtotal = produto.preco * produto.quantidade;

        return `
            <div class="item-resumo">
                <span>
                    ${produto.quantidade}x ${escaparHTMLCheckout(produto.nome)}
                </span>

                <strong>${formatarPrecoCheckout(subtotal)}</strong>
            </div>
        `;

    }).join("");

    const total = carrinhoCheckout.reduce(
        (soma, produto) => soma + produto.preco * produto.quantidade,
        0
    );

    valorTotalCheckout.textContent = formatarPrecoCheckout(total);
}

renderizarResumoCheckout();


/* =========================
   VALIDAÇÃO DO CHECKOUT
========================= */

const formularioCheckout = document.querySelector("#form-checkout");
const campoNome = document.querySelector("#nome");
const campoPagamento = document.querySelector("#pagamento");

// Aceita letras, acentos e separadores comuns em nomes
const regexNome = /^[\p{L}]+(?:[ '\u2019-][\p{L}]+)*$/u;

// Impede números e símbolos inadequados durante a digitação
campoNome.addEventListener("input", () => {

    campoNome.value = campoNome.value
        .replace(/[^\p{L} '\u2019-]/gu, "")
        .replace(/\s{2,}/g, " ");

    campoNome.setCustomValidity("");

});

// Verifica se os dados estão corretos
function validarCheckout() {

    const nome = campoNome.value.trim();
    const telefone = campoTelefone.value.replace(/\D/g, "");

    campoNome.setCustomValidity("");
    campoTelefone.setCustomValidity("");

    // Validação do nome
    if (!regexNome.test(nome) || nome.length < 2) {
        campoNome.setCustomValidity(
            "Digite um nome válido, usando apenas letras."
        );

        campoNome.reportValidity();
        return false;
    }

    campoNome.value = nome;

    // Validação do telefone
    if (telefone.length !== 10 && telefone.length !== 11) {
        campoTelefone.setCustomValidity(
            "Digite um telefone completo com DDD."
        );

        campoTelefone.reportValidity();
        return false;
    }

    // Validação do carrinho
    if (
        carrinhoCheckout.length === 0 ||
        carrinhoCheckout.some(
            produto =>
                !Number.isInteger(produto.quantidade) ||
                produto.quantidade <= 0 ||
                !Number.isFinite(produto.preco) ||
                produto.preco < 0
        )
    ) {
        alert("Seu carrinho está vazio ou contém produtos inválidos.");
        return false;
    }

    // Validação da entrega
    const entregaSelecionada = document.querySelector(
        'input[name="entrega"]:checked'
    );

    if (!entregaSelecionada) {
        alert("Selecione o tipo de entrega.");
        return false;
    }

    if (entregaSelecionada.value === "delivery") {

        if (!rua.value.trim()) {
            rua.setCustomValidity("Informe a rua e o número.");
            rua.reportValidity();
            return false;
        }

        if (!bairro.value.trim()) {
            bairro.setCustomValidity("Informe o bairro.");
            bairro.reportValidity();
            return false;
        }
    }

    rua.setCustomValidity("");
    bairro.setCustomValidity("");

    // Validação do pagamento
    if (!campoPagamento.value) {
        campoPagamento.setCustomValidity(
            "Selecione uma forma de pagamento."
        );

        campoPagamento.reportValidity();
        return false;
    }

    campoPagamento.setCustomValidity("");

    return true;
}


formularioCheckout.addEventListener("submit", async (evento) => {

    evento.preventDefault();

    if (!validarCheckout()) {
        return;
    }

    const botaoConfirmar = formularioCheckout.querySelector(
        ".btn-confirmar"
    );

    botaoConfirmar.disabled = true;
    botaoConfirmar.textContent = "Enviando pedido...";

    const entrega = document.querySelector(
        'input[name="entrega"]:checked'
    ).value;

    const dadosPedido = {
        chave_idempotencia: chavePedido,
        nome: campoNome.value.trim(),
        telefone: campoTelefone.value,
        entrega: entrega,

        endereco: entrega === "delivery" ? {
            rua: rua.value.trim(),
            bairro: bairro.value.trim(),
            complemento: document.querySelector("#complemento").value.trim()
        } : null,

        pagamento: campoPagamento.value,

        produtos: carrinhoCheckout.map((produto) => ({
            id: produto.id,
            quantidade: produto.quantidade
        }))
    };

    try {
        const resposta = await fetch("/api/pedidos", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(dadosPedido)
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {
            alert(resultado.erro || "Erro ao registrar pedido.");
            return;
        }

        sessionStorage.setItem(
            "pedido_confirmado",
            String(resultado.pedido_id)
        );

        sessionStorage.removeItem("carrinho");
        sessionStorage.removeItem("chave_pedido");

        window.location.href = "/pedido-confirmado";

    } catch (erro) {
        console.error("Erro ao enviar pedido:", erro);

        alert(
            "Não foi possível confirmar o pedido. Verifique sua conexão."
        );

    } finally {
        botaoConfirmar.disabled = false;
        botaoConfirmar.textContent = "Confirmar pedido";
    }

});


// Limpa mensagens de erro ao corrigir os campos
[campoTelefone, rua, bairro, campoPagamento].forEach((campo) => {
    campo.addEventListener("input", () => {
        campo.setCustomValidity("");
    });

    campo.addEventListener("change", () => {
        campo.setCustomValidity("");
    });
});

