import psycopg
from flask import current_app


def obter_conexao():
    return psycopg.connect(
        current_app.config["DATABASE_URL"]
    )
