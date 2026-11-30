
import secrets
from datetime import datetime, timedelta, timezone
from flask import redirect, url_for

import pyotp
from flask import request, jsonify, render_template, session
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError

from app.admin import admin_bp
from app.admin.seguranca import descriptografar_segredo
from app.db import obter_conexao
from app.admin.autenticacao import admin_requerido


ph = PasswordHasher()

MAX_TENTATIVAS = 3
TEMPO_BLOQUEIO = timedelta(minutes=2)
VALIDADE_PRE_2FA = 300


def verificar_pre_autenticacao():
    admin_id = session.get("admin_pre_2fa_id")
    momento_login = session.get("admin_pre_2fa_at")

    if (
        type(admin_id) is not int
        or not isinstance(momento_login, (int, float))
    ):
        session.clear()
        return None

    agora = datetime.now(timezone.utc).timestamp()
    tempo_decorrido = agora - momento_login

    if tempo_decorrido < 0 or tempo_decorrido > VALIDADE_PRE_2FA:
        session.clear()
        return None

    return admin_id


@admin_bp.route("/login", methods=["GET", "POST"])
def login():

    if request.method == "GET":
        return render_template("admin/login.html")

    dados = request.get_json(silent=True)

    if not isinstance(dados, dict):
        return jsonify({
            "erro": "Dados de login inválidos."
        }), 400

    usuario = dados.get("usuario")
    senha = dados.get("senha")

    if (
        not isinstance(usuario, str)
        or not isinstance(senha, str)
        or not usuario.strip()
        or not senha
        or len(usuario) > 50
        or len(senha) > 1024
    ):
        return jsonify({
            "erro": "Usuário ou senha incorretos."
        }), 401

    with obter_conexao() as conexao:
        with conexao.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    senha_hash,
                    ativo,
                    tentativas_falhas,
                    bloqueado_ate,
                    totp_ativo
                FROM administradores
                WHERE usuario = %s
                FOR UPDATE
                """,
                (usuario.strip(),)
            )

            administrador = cursor.fetchone()

            if administrador is None:
                return jsonify({
                    "erro": "Usuário ou senha incorretos."
                }), 401

            (
                admin_id,
                senha_hash,
                ativo,
                tentativas,
                bloqueado_ate,
                totp_ativo
            ) = administrador

            if not ativo:
                return jsonify({
                    "erro": "Usuário ou senha incorretos."
                }), 401

            agora = datetime.now(timezone.utc)

            if bloqueado_ate and agora < bloqueado_ate:
                segundos = int(
                    (bloqueado_ate - agora).total_seconds()
                ) + 1

                return jsonify({
                    "erro": "Muitas tentativas. Aguarde para tentar novamente.",
                    "segundos_restantes": segundos
                }), 429

            try:
                senha_correta = ph.verify(senha_hash, senha)
            except VerificationError:
                senha_correta = False

            if not senha_correta:

                tentativas += 1

                if tentativas >= MAX_TENTATIVAS:
                    novo_bloqueio = agora + TEMPO_BLOQUEIO

                    cursor.execute(
                        """
                        UPDATE administradores
                        SET tentativas_falhas = 0,
                            bloqueado_ate = %s
                        WHERE id = %s
                        """,
                        (novo_bloqueio, admin_id)
                    )

                    return jsonify({
                        "erro": "Conta bloqueada por 2 minutos.",
                        "segundos_restantes": 120
                    }), 429

                cursor.execute(
                    """
                    UPDATE administradores
                    SET tentativas_falhas = %s,
                        bloqueado_ate = NULL
                    WHERE id = %s
                    """,
                    (tentativas, admin_id)
                )

                return jsonify({
                    "erro": "Usuário ou senha incorretos."
                }), 401

            cursor.execute(
                """
                UPDATE administradores
                SET tentativas_falhas = 0,
                    bloqueado_ate = NULL
                WHERE id = %s
                """,
                (admin_id,)
            )

            if not totp_ativo:
                return jsonify({
                    "erro": "O 2FA desta conta não está configurado."
                }), 403

    session.clear()

    session["admin_pre_2fa_id"] = admin_id
    session["admin_pre_2fa_at"] = datetime.now(
        timezone.utc
    ).timestamp()

    session.permanent = False

    return jsonify({
        "mensagem": "Senha verificada. Informe o código 2FA.",
        "requer_2fa": True
    }), 200


@admin_bp.route("/verificar-2fa", methods=["GET", "POST"])
def verificar_2fa():
    

    admin_id = verificar_pre_autenticacao()

    if admin_id is None:
        return jsonify({
            "erro": "Verificação expirada. Faça login novamente."
        }), 401

    if request.method == "GET":
        return render_template("admin/verificar_2fa.html")

    dados = request.get_json(silent=True)

    if not isinstance(dados, dict):
        return jsonify({
            "erro": "Dados inválidos."
        }), 400

    codigo = dados.get("codigo")

    if (
        not isinstance(codigo, str)
        or len(codigo) != 6
        or not codigo.isascii()
        or not codigo.isdigit()
    ):
        return jsonify({
            "erro": "Informe um código de 6 dígitos."
        }), 400

    with obter_conexao() as conexao:
        with conexao.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    ativo,
                    totp_ativo,
                    totp_segredo,
                    tentativas_2fa,
                    bloqueado_2fa_ate,
                    totp_ultimo_passo
                FROM administradores
                WHERE id = %s
                FOR UPDATE
                """,
                (admin_id,)
            )

            administrador = cursor.fetchone()

            if administrador is None:
                session.clear()
                return jsonify({
                    "erro": "Acesso não autorizado."
                }), 401

            (
                ativo,
                totp_ativo,
                segredo_criptografado,
                tentativas,
                bloqueado_ate,
                ultimo_passo
            ) = administrador

            if not ativo or not totp_ativo or not segredo_criptografado:
                session.clear()
                return jsonify({
                    "erro": "Acesso não autorizado."
                }), 401

            agora = datetime.now(timezone.utc)

            if bloqueado_ate and agora < bloqueado_ate:
                segundos = int(
                    (bloqueado_ate - agora).total_seconds()
                ) + 1

                return jsonify({
                    "erro": "Muitas tentativas de código. Aguarde.",
                    "segundos_restantes": segundos
                }), 429

            segredo = descriptografar_segredo(
                segredo_criptografado
            )

            totp = pyotp.TOTP(segredo)
            passo_atual = int(agora.timestamp()) // totp.interval

            passo_validado = None

            # Aceita uma pequena margem de sincronização.
            for passo in range(passo_atual - 1, passo_atual + 2):

                if passo < 0:
                    continue

                if ultimo_passo is not None and passo <= ultimo_passo:
                    continue

                codigo_esperado = totp.at(
                    passo * totp.interval
                )

                if secrets.compare_digest(codigo_esperado, codigo):
                    passo_validado = passo
                    break

            if passo_validado is None:

                tentativas += 1

                if tentativas >= MAX_TENTATIVAS:
                    cursor.execute(
                        """
                        UPDATE administradores
                        SET tentativas_2fa = 0,
                            bloqueado_2fa_ate = %s
                        WHERE id = %s
                        """,
                        (agora + TEMPO_BLOQUEIO, admin_id)
                    )

                    return jsonify({
                        "erro": "Verificação bloqueada por 2 minutos.",
                        "segundos_restantes": 120
                    }), 429

                cursor.execute(
                    """
                    UPDATE administradores
                    SET tentativas_2fa = %s,
                        bloqueado_2fa_ate = NULL
                    WHERE id = %s
                    """,
                    (tentativas, admin_id)
                )

                return jsonify({
                    "erro": "Código incorreto ou já utilizado."
                }), 401

            cursor.execute(
                """
                UPDATE administradores
                SET tentativas_2fa = 0,
                    bloqueado_2fa_ate = NULL,
                    totp_ultimo_passo = %s,
                    ultimo_login = %s
                WHERE id = %s
                """,
                (passo_validado, agora, admin_id)
            )

    # Somente após o sucesso das duas etapas
    session.clear()

    session["admin_id"] = admin_id
    session["admin_autenticado"] = True
    session["admin_autenticado_em"] = datetime.now(
        timezone.utc
    ).timestamp()

    session.permanent = True

    return jsonify({
        "mensagem": "Autenticação concluída com sucesso.",
        "autenticado": True
    }), 200

@admin_bp.route("/painel", methods=["GET"])
@admin_requerido
def painel():

    token_csrf = session.get("admin_csrf_token")

    if not token_csrf:
        token_csrf = secrets.token_urlsafe(32)
        session["admin_csrf_token"] = token_csrf

    return render_template(
        "admin/painel.html",
        token_csrf=token_csrf
    )

@admin_bp.route("/logout", methods=["POST"])
@admin_requerido
def logout():

    token_enviado = request.form.get("csrf_token", "")
    token_esperado = session.get("admin_csrf_token", "")

    if (
        not isinstance(token_enviado, str)
        or not isinstance(token_esperado, str)
        or not token_esperado
        or not secrets.compare_digest(
            token_enviado,
            token_esperado
        )
    ):
        return jsonify({
            "erro": "Token de segurança inválido."
        }), 403

    session.clear()

    resposta = redirect(url_for("admin.login"))
    resposta.headers["Cache-Control"] = "no-store"

    return resposta


@admin_bp.route("/api/pedidos", methods=["GET"])
@admin_requerido
def listar_pedidos_admin():

    with obter_conexao() as conexao:
        with conexao.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    id,
                    nome_cliente,
                    tipo_entrega,
                    valor_total,
                    status,
                    data_pedido
                FROM pedidos
                ORDER BY data_pedido DESC, id DESC
                LIMIT 50
                """
            )

            registros = cursor.fetchall()

    pedidos = []

    for registro in registros:
        pedidos.append({
            "id": registro[0],
            "cliente": registro[1],
            "entrega": registro[2],
            "valor": float(registro[3]),
            "status": registro[4],
            "data": registro[5].isoformat()
        })

    resposta = jsonify({"pedidos": pedidos})
    resposta.headers["Cache-Control"] = "no-store"

    return resposta


@admin_bp.route("/api/indicadores", methods=["GET"])
@admin_requerido
def indicadores_admin():

    with obter_conexao() as conexao:
        with conexao.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    COUNT(*) FILTER (
                        WHERE data_pedido::date = CURRENT_DATE
                    ) AS pedidos_hoje,

                    COUNT(*) FILTER (
                        WHERE status = 'pendente'
                    ) AS pendentes,

                    COUNT(*) FILTER (
                        WHERE status = 'em_preparo'
                    ) AS em_preparo,

                    COALESCE(
                        SUM(valor_total) FILTER (
                            WHERE data_pedido::date = CURRENT_DATE
                        ), 0
                    ) AS faturamento_hoje,

                    COALESCE(
                        SUM(valor_total) FILTER (
                            WHERE data_pedido::date = CURRENT_DATE
                            AND status = 'finalizado'
                        ), 0
                    ) AS vendas_finalizadas,

                    COALESCE(
                        SUM(valor_total) FILTER (
                            WHERE data_pedido::date = CURRENT_DATE
                            AND status IN (
                                'pendente',
                                'em_preparo',
                                'pronto'
                            )
                        ), 0
                    ) AS valor_em_andamento,

                    COALESCE(
                        SUM(valor_total) FILTER (
                            WHERE data_pedido::date = CURRENT_DATE
                            AND status = 'cancelado'
                        ), 0
                    ) AS valor_cancelado

                FROM pedidos
                """
            )

            resultado = cursor.fetchone()

    resposta = jsonify({
        "pedidos_hoje": resultado[0],
        "pendentes": resultado[1],
        "em_preparo": resultado[2],
        "faturamento_hoje": float(resultado[3]),
        "vendas_finalizadas": float(resultado[4]),
        "valor_em_andamento": float(resultado[5]),
        "valor_cancelado": float(resultado[6])
    })

    resposta.headers["Cache-Control"] = "no-store"

    return resposta


@admin_bp.route("/pedidos", methods=["GET"])
@admin_requerido
def pagina_pedidos():
    token_csrf = session.get("admin_csrf_token")

    if not token_csrf:
        token_csrf = secrets.token_urlsafe(32)
        session["admin_csrf_token"] = token_csrf

    resposta = render_template(
        "admin/pedidos.html",
        token_csrf=token_csrf
    )

    return resposta, 200, {"Cache-Control": "no-store"}


@admin_bp.route("/api/pedidos/<int:pedido_id>", methods=["GET"])
@admin_requerido
def detalhes_pedido_admin(pedido_id):

    with obter_conexao() as conexao:
        with conexao.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    nome_cliente,
                    telefone,
                    tipo_entrega,
                    rua,
                    bairro,
                    complemento,
                    forma_pagamento,
                    valor_total,
                    status,
                    data_pedido,
                    status_pagamento
                FROM pedidos
                WHERE id = %s
                """,
                (pedido_id,)
            )

            pedido = cursor.fetchone()

            if pedido is None:
                return jsonify({
                    "erro": "Pedido não encontrado."
                }), 404

            cursor.execute(
                """
                SELECT
                    p.nome,
                    i.quantidade,
                    i.preco_unitario
                FROM itens_pedido AS i
                JOIN produtos AS p
                    ON p.id = i.produto_id
                WHERE i.pedido_id = %s
                ORDER BY i.id
                """,
                (pedido_id,)
            )

            registros_itens = cursor.fetchall()

    itens = []

    for nome, quantidade, preco_unitario in registros_itens:
        itens.append({
            "nome": nome,
            "quantidade": quantidade,
            "preco_unitario": float(preco_unitario),
            "subtotal": float(preco_unitario * quantidade)
        })

    resposta = jsonify({
        "pedido": {
            "id": pedido[0],
            "cliente": pedido[1],
            "telefone": pedido[2],
            "entrega": pedido[3],
            "rua": pedido[4],
            "bairro": pedido[5],
            "complemento": pedido[6],
            "pagamento": pedido[7],
            "valor": float(pedido[8]),
            "status": pedido[9],
            "data": pedido[10].isoformat(),
            "status_pagamento": pedido[11],
            "itens": itens
        }
    })

    resposta.headers["Cache-Control"] = "no-store"

    return resposta

@admin_bp.route("/api/pedidos/<int:pedido_id>/status", methods=["POST"])
@admin_requerido
def atualizar_status_pedido(pedido_id):

    # Proteção CSRF
    token_enviado = request.headers.get("X-CSRF-Token", "")
    token_esperado = session.get("admin_csrf_token", "")

    if (
        not isinstance(token_esperado, str)
        or not token_esperado
        or not secrets.compare_digest(token_enviado, token_esperado)
    ):
        return jsonify({
            "erro": "Token de segurança inválido."
        }), 403

    dados = request.get_json(silent=True)

    if not isinstance(dados, dict):
        return jsonify({
            "erro": "Dados inválidos."
        }), 400

    novo_status = dados.get("status")

    transicoes_permitidas = {
    "pendente": ["em_preparo", "cancelado"],
    "em_preparo": ["pronto"],
    "pronto": ["finalizado"],
    "finalizado": [],
    "cancelado": []
    }

    if (
        not isinstance(novo_status, str)
        or novo_status not in transicoes_permitidas
    ):
        return jsonify({
            "erro": "Status inválido."
        }), 400

    with obter_conexao() as conexao:
        with conexao.cursor() as cursor:

            # Bloqueia o registro enquanto o status é atualizado
            cursor.execute(
                """
                SELECT status
                FROM pedidos
                WHERE id = %s
                FOR UPDATE
                """,
                (pedido_id,)
            )

            resultado = cursor.fetchone()

            if resultado is None:
                return jsonify({
                    "erro": "Pedido não encontrado."
                }), 404

            status_atual = resultado[0]

            permitidos = transicoes_permitidas.get(
                status_atual, []
            )

            if novo_status not in permitidos:
                return jsonify({
                    "erro": "Transição de status não permitida.",
                    "status_atual": status_atual
                }), 409

            cursor.execute(
                """
                UPDATE pedidos
                SET status = %s
                WHERE id = %s
                """,
                (novo_status, pedido_id)
            )

    resposta = jsonify({
        "mensagem": "Status atualizado com sucesso.",
        "pedido_id": pedido_id,
        "status": novo_status
    })

    resposta.headers["Cache-Control"] = "no-store"

    return resposta, 200


# =========================================
# CONFIRMAR PAGAMENTO DO PEDIDO
# =========================================

@admin_bp.route(
    "/api/pedidos/<int:pedido_id>/confirmar-pagamento",
    methods=["POST"]
)
@admin_requerido
def confirmar_pagamento_pedido(pedido_id):

    # PROTEÇÃO CSRF
    token_enviado = request.headers.get("X-CSRF-Token", "")
    token_esperado = session.get("admin_csrf_token", "")

    if (
        not isinstance(token_enviado, str)
        or not isinstance(token_esperado, str)
        or not token_esperado
        or not secrets.compare_digest(
            token_enviado,
            token_esperado
        )
    ):
        return jsonify({
            "erro": "Token de segurança inválido."
        }), 403

    with obter_conexao() as conexao:
        with conexao.cursor() as cursor:

            # Bloqueia o pedido durante a operação
            cursor.execute(
                """
                SELECT
                    status,
                    status_pagamento
                FROM pedidos
                WHERE id = %s
                FOR UPDATE
                """,
                (pedido_id,)
            )

            resultado = cursor.fetchone()

            if resultado is None:
                return jsonify({
                    "erro": "Pedido não encontrado."
                }), 404

            status_pedido = resultado[0]
            status_pagamento = resultado[1]

            # Não confirma pagamentos de pedidos cancelados
            if status_pedido == "cancelado":
                return jsonify({
                    "erro": (
                        "Não é possível confirmar o pagamento "
                        "de um pedido cancelado."
                    )
                }), 409

            # Impede confirmar novamente
            if status_pagamento == "pago":
                return jsonify({
                    "erro": "O pagamento já está confirmado."
                }), 409

            # Impede alterar pagamentos estornados
            if status_pagamento != "aguardando":
                return jsonify({
                    "erro": (
                        "O pagamento não está aguardando "
                        "confirmação."
                    )
                }), 409

            # Atualiza somente o pagamento
            cursor.execute(
                """
                UPDATE pedidos
                SET status_pagamento = 'pago'
                WHERE id = %s
                """,
                (pedido_id,)
            )

    resposta = jsonify({
        "mensagem": "Pagamento confirmado com sucesso.",
        "pedido_id": pedido_id,
        "status_pagamento": "pago"
    })

    resposta.headers["Cache-Control"] = "no-store"

    return resposta, 200


@admin_bp.route("/api/pedidos-paginados", methods=["GET"])
@admin_requerido
def listar_pedidos_paginados():

    busca = request.args.get("busca", "").strip()
    status = request.args.get("status", "todos")

    STATUS_PERMITIDOS = {
        "pendente",
        "em_preparo",
        "pronto",
        "finalizado",
        "cancelado"
    }

    # Validação da página
    try:
        pagina = int(request.args.get("pagina", "1"))
    except (ValueError, TypeError):
        return jsonify({
            "erro": "Número de página inválido."
        }), 400

    if pagina < 1 or pagina > 10000:
        return jsonify({
            "erro": "Número de página inválido."
        }), 400

    if status != "todos" and status not in STATUS_PERMITIDOS:
        return jsonify({
            "erro": "Filtro de status inválido."
        }), 400

    if len(busca) > 100:
        return jsonify({
            "erro": "A pesquisa deve ter até 100 caracteres."
        }), 400

    POR_PAGINA = 20

    # Monta as condições da pesquisa
    condicoes = []
    parametros = []

    if status != "todos":
        condicoes.append("status = %s")
        parametros.append(status)

    if busca:
        if busca.isascii() and busca.isdecimal():
            condicoes.append("id = %s")
            parametros.append(int(busca))
        else:
            condicoes.append("nome_cliente ILIKE %s")
            parametros.append(f"%{busca}%")

    where_sql = (
        "WHERE " + " AND ".join(condicoes)
        if condicoes else ""
    )

    deslocamento = (pagina - 1) * POR_PAGINA

    with obter_conexao() as conexao:
        with conexao.cursor() as cursor:

            # Conta os pedidos que correspondem à pesquisa
            cursor.execute(
                f"""
                SELECT COUNT(*)
                FROM pedidos
                {where_sql}
                """,
                tuple(parametros)
            )

            total_pedidos = cursor.fetchone()[0]

            # Busca apenas os pedidos da página atual
            cursor.execute(
                f"""
                SELECT
                    id,
                    nome_cliente,
                    tipo_entrega,
                    valor_total,
                    status,
                    data_pedido
                FROM pedidos
                {where_sql}
                ORDER BY data_pedido DESC, id DESC
                LIMIT %s OFFSET %s
                """,
                tuple(parametros) + (POR_PAGINA, deslocamento)
            )

            registros = cursor.fetchall()

    pedidos = []

    for registro in registros:
        pedidos.append({
            "id": registro[0],
            "cliente": registro[1],
            "entrega": registro[2],
            "valor": float(registro[3]),
            "status": registro[4],
            "data": registro[5].isoformat()
        })

    total_paginas = max(
        1,
        (total_pedidos + POR_PAGINA - 1) // POR_PAGINA
    )

    resposta = jsonify({
        "pedidos": pedidos,
        "paginacao": {
            "pagina_atual": pagina,
            "por_pagina": POR_PAGINA,
            "total_pedidos": total_pedidos,
            "total_paginas": total_paginas,
            "tem_anterior": pagina > 1,
            "tem_proxima": pagina < total_paginas
        }
    })

    resposta.headers["Cache-Control"] = "no-store"

    return resposta
