
let carrinho = JSON.parse(sessionStorage.getItem("carrinho")) || [];

const listaCarrinho = document.querySelector("#lista-carrinho");
const totalCarrinho = document.querySelector("#total-carrinho");
const subtotalCarrinho = document.querySelector("#subtotal-carrinho");
const botaoContinuar = document.querySelector(".btn-continuar");

function formatarPreco(valor) {
    return valor.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function escaparHTML(texto) {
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

function salvarCarrinho() {
    sessionStorage.setItem("carrinho", JSON.stringify(carrinho));
}

function renderizarCarrinho() {

    if (carrinho.length === 0) {
        listaCarrinho.innerHTML = "<p>Seu carrinho está vazio.</p>";

        subtotalCarrinho.textContent = formatarPreco(0);
        totalCarrinho.textContent = formatarPreco(0);

        botaoContinuar.disabled = true;

        return;
    }

    listaCarrinho.innerHTML = carrinho.map((produto) => {

        const subtotal = produto.preco * produto.quantidade;

        return `
            <article class="item-carrinho">

                <div class="produto-detalhes">

                    ${produto.imagem ? `
                        <img
                            src="${escaparHTML(produto.imagem)}"
                            alt="${escaparHTML(produto.nome)}"
                            class="imagem-carrinho"
                        >
                    ` : ""}

                    <div>
                        <h3>${escaparHTML(produto.nome)}</h3>
                        <p>${formatarPreco(produto.preco)}</p>
                    </div>

                </div>

                <div class="controles-quantidade">

                    <button data-acao="diminuir" data-id="${escaparHTML(produto.id)}">
                        −
                    </button>

                    <span>${produto.quantidade}</span>

                    <button data-acao="aumentar" data-id="${escaparHTML(produto.id)}">
                        +
                    </button>

                    <button data-acao="remover" data-id="${escaparHTML(produto.id)}">
                        Remover
                    </button>

                </div>

                <strong>${formatarPreco(subtotal)}</strong>

            </article>
        `;

    }).join("");

    const total = carrinho.reduce(
        (soma, produto) => soma + produto.preco * produto.quantidade,
        0
    );

    subtotalCarrinho.textContent = formatarPreco(total);
    totalCarrinho.textContent = formatarPreco(total);

    botaoContinuar.disabled = false;
}

listaCarrinho.addEventListener("click", (evento) => {

    const botao = evento.target.closest("button[data-acao]");

    if (!botao) return;

    const id = botao.dataset.id;
    const acao = botao.dataset.acao;

    const produto = carrinho.find(
        (item) => item.id === id
    );

    if (acao === "aumentar" && produto) {
        produto.quantidade++;
    }

    if (acao === "diminuir" && produto) {
        produto.quantidade--;

        if (produto.quantidade <= 0) {
            carrinho = carrinho.filter((item) => item.id !== id);
        }
    }

    if (acao === "remover") {
        carrinho = carrinho.filter((item) => item.id !== id);
    }

    salvarCarrinho();
    renderizarCarrinho();

});

// =========================
// CONTINUAR PEDIDO
// =========================

botaoContinuar.addEventListener("click", () => {

    if (carrinho.length === 0) {
        return;
    }

    window.location.href = "/checkout";

});

renderizarCarrinho();
