
/* =========================
   LOGIN ADMINISTRATIVO
========================= */

const formularioLogin = document.querySelector("#form-login");
const campoUsuario = document.querySelector("#usuario");
const campoSenha = document.querySelector("#senha");
const mensagemLogin = document.querySelector("#mensagem-login");
const botaoEntrar = document.querySelector(".btn-entrar");

let bloqueadoAte = 0;
let intervaloBloqueio = null;

// Exibe mensagens de erro
function mostrarErro(mensagem) {
    mensagemLogin.textContent = mensagem;
}

// Atualiza o tempo de bloqueio
function atualizarBloqueio() {

    const segundos = Math.max(
        0,
        Math.ceil((bloqueadoAte - Date.now()) / 1000)
    );

    if (segundos > 0) {

        const minutos = Math.floor(segundos / 60);
        const restante = segundos % 60;

        botaoEntrar.disabled = true;

        mensagemLogin.textContent =
            `Muitas tentativas. Tente novamente em ${minutos}:${String(restante).padStart(2, "0")}.`;

    } else {

        clearInterval(intervaloBloqueio);
        intervaloBloqueio = null;

        botaoEntrar.disabled = false;
        botaoEntrar.textContent = "Entrar";

        mensagemLogin.textContent = "";
    }
}

// Envia o formulário
formularioLogin.addEventListener("submit", async (evento) => {

    evento.preventDefault();

    if (Date.now() < bloqueadoAte) {
        return;
    }

    botaoEntrar.disabled = true;
    botaoEntrar.textContent = "Verificando...";

    mensagemLogin.textContent = "";

    try {

        const resposta = await fetch("/admin/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                usuario: campoUsuario.value.trim(),
                senha: campoSenha.value
            })
        });

        const resultado = await resposta.json();

        if (resposta.status === 429) {

            const segundos = resultado.segundos_restantes ?? 120;

            bloqueadoAte = Date.now() + segundos * 1000;

            clearInterval(intervaloBloqueio);

            intervaloBloqueio = setInterval(
                atualizarBloqueio,
                1000
            );

            atualizarBloqueio();
            return;
        }

        if (!resposta.ok) {
            mostrarErro(
                resultado.erro || "Não foi possível realizar o login."
            );

            campoSenha.value = "";
            return;
        }

        campoSenha.value = "";

        if (resultado.requer_2fa === true) {
            window.location.href = "/admin/verificar-2fa";
            return;
        }

        mostrarErro("Resposta inesperada do servidor.");

        // Futuramente: redirecionar para a verificação 2FA

    } catch (erro) {

        console.error("Falha na comunicação com o servidor.");

        mostrarErro(
            "Não foi possível conectar ao servidor. Tente novamente."
        );

    } finally {

        if (Date.now() >= bloqueadoAte) {
            botaoEntrar.disabled = false;
            botaoEntrar.textContent = "Entrar";
        }
    }
});
