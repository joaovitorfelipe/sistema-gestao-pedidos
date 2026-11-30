
const formulario2FA = document.querySelector("#form-2fa");
const campoCodigo = document.querySelector("#codigo");
const mensagem2FA = document.querySelector("#mensagem-2fa");
const botaoVerificar = document.querySelector(".btn-verificar");

formulario2FA.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    mensagem2FA.style.color = "#C0392B";

    const codigo = campoCodigo.value.trim();

    if (!/^[0-9]{6}$/.test(codigo)) {
        mensagem2FA.textContent = "Digite um código válido de 6 dígitos.";
        return;
    }

    botaoVerificar.disabled = true;
    botaoVerificar.textContent = "Verificando...";
    mensagem2FA.textContent = "";

    try {
        const resposta = await fetch("/admin/verificar-2fa", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ codigo })
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {
            mensagem2FA.textContent =
                resultado.erro || "Não foi possível verificar o código.";
            return;
        }

        if (resultado.autenticado === true) {
            mensagem2FA.style.color = "#27864D";
            mensagem2FA.textContent = "Código verificado com sucesso!";

            window.location.replace("/admin/painel");
            return;
        }

        mensagem2FA.textContent = "Resposta inesperada do servidor.";

        // O redirecionamento será adicionado após
        // implementarmos a sessão autenticada.

    } catch (erro) {
        mensagem2FA.textContent =
            "Não foi possível verificar o código. Tente novamente.";
    } finally {
        botaoVerificar.disabled = false;
        botaoVerificar.textContent = "Verificar código";
        campoCodigo.value = "";
    }
});
