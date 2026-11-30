
from flask import Flask, render_template, redirect, url_for, request
from app.config import Config
from app.db import obter_conexao
from uuid import UUID
import re
import hashlib
import json


def criar_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    from app.admin import admin_bp

    app.register_blueprint(admin_bp)

    @app.route("/")
    def inicio():
        return redirect(url_for("cardapio"))

    @app.route("/teste-banco")
    def teste_banco():
        try:
            with obter_conexao() as conexao:
                with conexao.cursor() as cursor:
                    cursor.execute("SELECT current_database()")
                    banco = cursor.fetchone()

            return f"Conectado ao banco: {banco[0]}"

        except Exception as erro:
            return f"Erro ao conectar ao banco: {erro}", 500

    @app.route("/cardapio")
    def cardapio():
        with obter_conexao() as conexao:
            with conexao.cursor() as cursor:
                cursor.execute("SELECT * FROM produtos")
                produtos = cursor.fetchall()

        return render_template("cardapio.html", produtos=produtos)

    @app.route("/carrinho")
    def carrinho():
        return render_template("carrinho.html")

    @app.route("/checkout")
    def checkout():
        return render_template("checkout.html")

    @app.route("/pedido-confirmado")
    def pedido_confirmado():
        return render_template("pedido_confirmado.html")

    @app.route("/api/pedidos", methods=["POST"])
    def criar_pedido():

        dados = request.get_json(silent=True)

        if not isinstance(dados, dict):
            return {
                "erro": "Envie os dados do pedido em JSON."
            }, 400

        nome = dados.get("nome")
        telefone = dados.get("telefone")
        entrega = dados.get("entrega")
        endereco = dados.get("endereco")
        pagamento = dados.get("pagamento")
        produtos = dados.get("produtos")

        # =========================
        # VALIDAR CHAVE DO PEDIDO
        # =========================

        chave_recebida = dados.get("chave_idempotencia")

        if not isinstance(chave_recebida, str):
            return {
                "erro": "Identificador do pedido inválido."
        }, 400

        try:
            chave_pedido = UUID(chave_recebida)
        except (ValueError, AttributeError):
            return {
                "erro": "Identificador do pedido inválido."
            }, 400

        # =========================
        # VALIDAÇÃO DOS DADOS
        # =========================

        # Nome do cliente
        if not isinstance(nome, str):
            return {"erro": "Nome inválido."}, 400

        nome = nome.strip()

        if (
            len(nome) < 2
            or len(nome) > 150
            or not re.fullmatch(
                r"[^\W\d_]+(?:[ '\u2019-][^\W\d_]+)*",
                nome,
                re.UNICODE
            )
        ):
            return {
                "erro": "O nome deve conter apenas letras."
            }, 400

        # Telefone
        if not isinstance(telefone, str):
            return {"erro": "Telefone inválido."}, 400

        telefone_numeros = re.sub(r"\D", "", telefone)

        if len(telefone_numeros) not in (10, 11):
            return {
                "erro": "Informe um telefone válido com DDD."
            }, 400

        # Tipo de entrega
        if entrega not in ("retirada", "delivery"):
            return {
                "erro": "Tipo de entrega inválido."
            }, 400

        # Forma de pagamento
        if pagamento not in ("pix", "dinheiro", "cartao"):
            return {
                "erro": "Forma de pagamento inválida."
            }, 400

        # Produtos
        if not isinstance(produtos, list) or len(produtos) == 0:
            return {
                "erro": "O pedido precisa conter produtos."
            }, 400

        for produto in produtos:

            if not isinstance(produto, dict):
                return {"erro": "Produto inválido."}, 400

            try:
                id_recebido = produto.get("id")
                quantidade_recebida = produto.get("quantidade")

                if (
                    not isinstance(id_recebido, (str, int))
                    or isinstance(id_recebido, bool)
                    or not isinstance(quantidade_recebida, int)
                    or isinstance(quantidade_recebida, bool)
                ):
                    return {
                        "erro": "ID ou quantidade inválidos."
                    }, 400

                produto_id = int(id_recebido)
                quantidade = quantidade_recebida

            except (TypeError, ValueError, OverflowError):
                return {
                    "erro": "ID ou quantidade inválidos."
                }, 400

            if (
                produto_id <= 0
                or quantidade <= 0
                or quantidade > 100
            ):
                return {
                    "erro": "Quantidade ou produto inválido."
                }, 400

        # Endereço para delivery
        if entrega == "delivery":

            if not isinstance(endereco, dict):
                return {
                    "erro": "Informe o endereço de entrega."
                }, 400

            rua = endereco.get("rua")
            bairro = endereco.get("bairro")
            complemento = endereco.get("complemento", "")

            if (
                not isinstance(rua, str)
                or not isinstance(bairro, str)
                or not isinstance(complemento, str)
                or not rua.strip()
                or not bairro.strip()
                or len(rua) > 200
                or len(bairro) > 100
                or len(complemento) > 200
            ):
                return {
                    "erro": "Endereço de entrega inválido."
                }, 400

        
        # =========================
        # PREPARAR ENDEREÇO
        # =========================

        if entrega == "delivery":
            rua = endereco["rua"].strip()
            bairro = endereco["bairro"].strip()
            complemento = endereco["complemento"].strip()
        else:
            rua = None
            bairro = None
            complemento = None

        
        # =========================
        # IDENTIFICAR A COMPRA
        # =========================

        produtos_normalizados = []
        ids_utilizados = set()

        for produto in produtos:
            produto_id = int(produto["id"])
            quantidade = produto["quantidade"]

            if produto_id in ids_utilizados:
                return {
                    "erro": "Produto repetido no pedido."
                }, 400

            ids_utilizados.add(produto_id)

            produtos_normalizados.append({
                "id": produto_id,
                "quantidade": quantidade
            })

        if (
            len(produtos_normalizados) > 50
            or sum(p["quantidade"] for p in produtos_normalizados) > 100
        ):
            return {
                "erro": "O pedido excede o limite de produtos."
            }, 400

        produtos_normalizados.sort(key=lambda p: p["id"])

        conteudo_pedido = {
            "nome": nome,
            "telefone": telefone_numeros,
            "entrega": entrega,
            "rua": rua,
            "bairro": bairro,
            "complemento": complemento,
            "pagamento": pagamento,
            "produtos": produtos_normalizados
        }

        conteudo_json = json.dumps(
            conteudo_pedido,
            sort_keys=True,
            ensure_ascii=False
        )

        resumo_hash = hashlib.sha256(
            conteudo_json.encode("utf-8")
        ).hexdigest()

        # =========================
        # TRANSAÇÃO DO PEDIDO
        # =========================

        total = 0
        itens_validados = []

        with obter_conexao() as conexao:
            with conexao.cursor() as cursor:

                # Consultar produtos e preços
                for produto in produtos_normalizados:

                    produto_id = produto["id"]
                    quantidade = produto["quantidade"]

                    cursor.execute(
                        """
                        SELECT id, nome, preco, disponivel
                        FROM produtos
                        WHERE id = %s
                        FOR SHARE
                        """,
                        (produto_id,)
                    )

                    produto_banco = cursor.fetchone()

                    if produto_banco is None:
                        return {
                            "erro": "Produto não encontrado."
                        }, 400

                    if not produto_banco[3]:
                        return {
                            "erro": "Produto indisponível."
                        }, 400

                    preco = produto_banco[2]
                    subtotal = preco * quantidade
                    total += subtotal

                    itens_validados.append({
                        "id": produto_banco[0],
                        "quantidade": quantidade,
                        "preco_unitario": preco
                    })

                # Tentar registrar um novo pedido
                cursor.execute(
                    """
                    INSERT INTO pedidos (
                        nome_cliente,
                        telefone,
                        tipo_entrega,
                        rua,
                        bairro,
                        complemento,
                        forma_pagamento,
                        valor_total,
                        chave_idempotencia,
                        resumo_hash
                    )
                    VALUES (
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s
                    )
                    ON CONFLICT (chave_idempotencia)
                    DO NOTHING
                    RETURNING id
                    """,
                    (
                        nome,
                        telefone,
                        entrega,
                        rua,
                        bairro,
                        complemento,
                        pagamento,
                        total,
                        chave_pedido,
                        resumo_hash
                    )
                )

                resultado_insert = cursor.fetchone()

                # Pedido já registrado anteriormente
                if resultado_insert is None:

                    cursor.execute(
                        """
                        SELECT id, valor_total, resumo_hash
                        FROM pedidos
                        WHERE chave_idempotencia = %s
                        """,
                        (chave_pedido,)
                    )

                    pedido_existente = cursor.fetchone()

                    if pedido_existente is None:
                        return {
                            "erro": "Não foi possível verificar o pedido."
                        }, 409

                    if pedido_existente[2] != resumo_hash:
                        return {
                            "erro": "Identificador já usado em outra compra."
                        }, 409

                    return {
                        "mensagem": "Pedido já registrado anteriormente.",
                        "pedido_id": pedido_existente[0],
                        "total": float(pedido_existente[1])
                    }, 200

                # Pedido novo
                pedido_id = resultado_insert[0]

                for item in itens_validados:
                    cursor.execute(
                        """
                        INSERT INTO itens_pedido (
                            pedido_id,
                            produto_id,
                            quantidade,
                            preco_unitario
                        )
                        VALUES (%s, %s, %s, %s)
                        """,
                        (
                            pedido_id,
                            item["id"],
                            item["quantidade"],
                            item["preco_unitario"]
                        )
                    )

        return {
            "mensagem": "Pedido registrado com sucesso!",
            "pedido_id": pedido_id,
            "total": float(total)
        }, 201

    return app
