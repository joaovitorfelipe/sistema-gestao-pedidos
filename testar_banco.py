import psycopg
from app.config import Config

try:
    with psycopg.connect(Config.DATABASE_URL) as conexao:
        with conexao.cursor() as cursor:
            cursor.execute("SELECT current_database()")
            banco = cursor.fetchone()

            print("Conexão realizada com sucesso!")
            print("Banco conectado:", banco[0])

except psycopg.Error as erro:
    print("Não foi possível conectar ao banco.")
    print("Erro:", erro)
