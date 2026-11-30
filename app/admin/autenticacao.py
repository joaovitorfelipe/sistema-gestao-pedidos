
from functools import wraps
from datetime import datetime, timezone

from flask import session, redirect, url_for

from app.db import obter_conexao


def admin_requerido(funcao):
    @wraps(funcao)
    def verificar_acesso(*args, **kwargs):

        admin_id = session.get("admin_id")
        autenticado = session.get("admin_autenticado")
        autenticado_em = session.get("admin_autenticado_em")

        if (
            type(admin_id) is not int
            or autenticado is not True
            or not isinstance(autenticado_em, (int, float))
        ):
            session.clear()
            return redirect(url_for("admin.login"))

        agora = datetime.now(timezone.utc).timestamp()

        # Prazo máximo de 1 hora desde a autenticação
        if agora < autenticado_em or agora - autenticado_em >= 3600:
            session.clear()
            return redirect(url_for("admin.login"))

        # Confirma que o administrador continua ativo
        # e com o 2FA habilitado no banco
        with obter_conexao() as conexao:
            with conexao.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT ativo, totp_ativo
                    FROM administradores
                    WHERE id = %s
                    """,
                    (admin_id,)
                )
                administrador = cursor.fetchone()

        if not administrador or not all(administrador):
            session.clear()
            return redirect(url_for("admin.login"))

        return funcao(*args, **kwargs)

    return verificar_acesso
