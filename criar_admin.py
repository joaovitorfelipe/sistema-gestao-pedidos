
import getpass

from argon2 import PasswordHasher
from app import criar_app
from app.db import obter_conexao


def cadastrar_administrador():
    app = criar_app()

    with app.app_context():

        usuario = input("Usuário do administrador: ").strip()
        senha = getpass.getpass("Senha do administrador: ")
        confirmacao = getpass.getpass("Confirme a senha: ")

        if not usuario or len(usuario) > 50:
            print("Usuário inválido.")
            return

        if len(senha) < 12:
            print("A senha deve ter pelo menos 12 caracteres.")
            return

        if senha != confirmacao:
            print("As senhas não coincidem.")
            return

        ph = PasswordHasher()
        senha_hash = ph.hash(senha)

        with obter_conexao() as conexao:
            with conexao.cursor() as cursor:

                cursor.execute(
                    "SELECT id FROM administradores WHERE usuario = %s",
                    (usuario,)
                )

                if cursor.fetchone():
                    print("Esse usuário já existe.")
                    return

                cursor.execute(
                    """
                    INSERT INTO administradores (usuario, senha_hash)
                    VALUES (%s, %s)
                    """,
                    (usuario, senha_hash)
                )

        print("Administrador cadastrado com sucesso!")


if __name__ == "__main__":
    cadastrar_administrador()
