
import os
import tempfile
import getpass

import pyotp
import qrcode

from app import criar_app
from app.db import obter_conexao
from app.admin.seguranca import criptografar_segredo


def ativar_2fa():
    app = criar_app()

    with app.app_context():
        usuario = input("Usuário do administrador: ").strip()
        senha = getpass.getpass("Senha do administrador: ")

        # Confirma a identidade antes de configurar o 2FA
        from argon2 import PasswordHasher
        from argon2.exceptions import VerificationError

        ph = PasswordHasher()

        with obter_conexao() as conexao:
            with conexao.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT id, senha_hash, ativo, totp_ativo
                    FROM administradores
                    WHERE usuario = %s
                    """,
                    (usuario,)
                )
                admin = cursor.fetchone()

        if not admin or not admin[2]:
            print("Credenciais inválidas.")
            return

        admin_id, senha_hash, _, totp_ativo = admin

        try:
            ph.verify(senha_hash, senha)
        except VerificationError:
            print("Credenciais inválidas.")
            return

        if totp_ativo:
            print("Este administrador já possui 2FA ativo.")
            return

        # Gera um segredo exclusivo para este administrador
        segredo = pyotp.random_base32()
        totp = pyotp.TOTP(segredo)

        uri = totp.provisioning_uri(
            name=usuario,
            issuer_name="Hamburgueria e Pizzaria"
        )

        # QR Code temporário, fora da pasta do projeto
        with tempfile.TemporaryDirectory() as pasta:
            caminho = os.path.join(pasta, "ativacao_2fa.png")

            imagem = qrcode.make(uri)
            imagem.save(caminho)

            print("\nO QR Code será aberto no computador.")
            print("Escaneie com seu aplicativo autenticador.")

            os.startfile(caminho)

            input(
                "\nDepois de escanear, feche a imagem "
                "e pressione ENTER..."
            )

            codigo = input("Digite o código de 6 dígitos: ").strip()

            if not (
                len(codigo) == 6
                and codigo.isascii()
                and codigo.isdigit()
                and totp.verify(codigo, valid_window=1)
            ):
                print("Código inválido. O 2FA não foi ativado.")
                return

            segredo_criptografado = criptografar_segredo(segredo)

            with obter_conexao() as conexao:
                with conexao.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE administradores
                        SET totp_segredo = %s,
                            totp_ativo = TRUE
                        WHERE id = %s
                          AND totp_ativo = FALSE
                        """,
                        (segredo_criptografado, admin_id)
                    )

                    if cursor.rowcount != 1:
                        print("O 2FA já foi ativado ou a conta mudou.")
                        return

        print("\n2FA ativado com sucesso!")


if __name__ == "__main__":
    ativar_2fa()
