const botoesAdicionar = document.querySelectorAll(".btn-adicionar");
const notificacao = document.querySelector("#notificacao-carrinho");

const barraCarrinho = document.querySelector("#barra-carrinho");
const quantidadeItens = document.querySelector("#quantidade-itens");
const valorTotal = document.querySelector("#valor-total");

let carrinho = JSON.parse(sessionStorage.getItem("carrinho")) || [];
let temporizador;

function atualizarBarraCarrinho() {

    const totalQuantidade = carrinho.reduce(
        (total, produto) => total + produto.quantidade,
        0
    );

    const totalPreco = carrinho.reduce(
        (total, produto) => total + produto.preco * produto.quantidade,
        0
    );

    quantidadeItens.textContent = `${totalQuantidade} ${totalQuantidade === 1 ? "item" : "itens"}`;

    valorTotal.textContent = totalPreco.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });

    barraCarrinho.hidden = totalQuantidade === 0;
}

botoesAdicionar.forEach((botao) => {

    botao.addEventListener("click", () => {

        const id = botao.dataset.id;
        const nome = botao.dataset.nome;
        const preco = Number(botao.dataset.preco);
        const imagem = botao.dataset.imagem;

        const produtoExistente = carrinho.find(
            (produto) => produto.id === id
        );

        if (produtoExistente) {
            produtoExistente.quantidade++;
        } else {
            carrinho.push({
                id: id,
                nome: nome,
                preco: preco,
                imagem: imagem,
                quantidade: 1
            });
        }

            sessionStorage.setItem("carrinho", JSON.stringify(carrinho));

            notificacao.textContent = `${nome} adicionado ao carrinho!`;
            notificacao.classList.add("mostrar");

            clearTimeout(temporizador);

            temporizador = setTimeout(() => {
                notificacao.classList.remove("mostrar");
            }, 2500);

            atualizarBarraCarrinho();

        });

});

atualizarBarraCarrinho();