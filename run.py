
from app import criar_app
from app.config import Config

app = criar_app()
app.config.from_object(Config)

if __name__ == "__main__":
    print("Chave secreta carregada:", bool(app.config["SECRET_KEY"]))
    print("Endereço do banco carregado:", bool(app.config["DATABASE_URL"]))
    app.run(debug=True)
