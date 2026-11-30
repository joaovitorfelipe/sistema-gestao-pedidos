
from cryptography.fernet import Fernet
from flask import current_app


def obter_criptografador():
    chave = current_app.config.get("TOTP_ENCRYPTION_KEY")

    if not chave:
        raise RuntimeError(
            "A chave de criptografia do 2FA não está configurada."
        )

    return Fernet(chave.encode("utf-8"))


def criptografar_segredo(segredo):
    criptografador = obter_criptografador()

    return criptografador.encrypt(
        segredo.encode("utf-8")
    ).decode("utf-8")


def descriptografar_segredo(segredo_criptografado):
    criptografador = obter_criptografador()

    return criptografador.decrypt(
        segredo_criptografado.encode("utf-8")
    ).decode("utf-8")
