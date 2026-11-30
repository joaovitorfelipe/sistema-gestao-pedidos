
# 🍔 Sistema de Gestão de Pedidos — Hamburgueria & Pizzaria

Aplicação web Full Stack desenvolvida para simular o gerenciamento de pedidos de uma hamburgueria e pizzaria.

O sistema permite que clientes consultem um cardápio digital, adicionem produtos ao carrinho e realizem pedidos. Os administradores possuem acesso a um painel privado para acompanhar pedidos, gerenciar o preparo e controlar pagamentos.

## 🚀 Tecnologias utilizadas

### Backend
- Python
- Flask
- PostgreSQL
- Psycopg 3
- Jinja2

### Frontend
- HTML5
- CSS3
- JavaScript

### Segurança
- Hash de senhas com Argon2id
- Autenticação em duas etapas (2FA/TOTP)
- Proteção CSRF
- Gerenciamento de sessões
- Consultas SQL parametrizadas

## ✨ Funcionalidades

### Área do cliente
- Cardápio digital com produtos e preços
- Carrinho de compras
- Controle de quantidades e valores
- Checkout com validações
- Entrega ou retirada no estabelecimento
- Pagamento por Pix, dinheiro ou cartão (simulado)
- Registro de pedidos no banco de dados

### Painel administrativo
- Login com autenticação em duas etapas
- Indicadores operacionais e financeiros
- Visualização dos pedidos recentes
- Pesquisa por número ou nome do cliente
- Filtros por status
- Paginação dos pedidos
- Atualização automática da listagem
- Notificações visuais de novos pedidos
- Consulta detalhada de cada pedido
- Gerenciamento do preparo
- Cancelamento de pedidos
- Confirmação manual de pagamentos

## 📋 Fluxo de pedidos

1. O cliente seleciona os produtos.
2. O carrinho calcula o total.
3. O cliente informa os dados no checkout.
4. O Flask valida e registra o pedido no PostgreSQL.
5. O administrador visualiza o pedido no painel.
6. O pedido passa pelos estados:
   Pendente → Em preparo → Pronto → Finalizado.
7. O administrador pode confirmar o recebimento do pagamento separadamente.

## 🛠️ Como executar localmente

### Pré-requisitos

- Python 3
- PostgreSQL
- Git

### 1. Clonar o repositório

```bash
git clone https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
cd SEU-REPOSITORIO
```

### 2. Criar o ambiente virtual

```bash
python -m venv venv
```

No Windows (PowerShell):

```powershell
.\venv\Scripts\Activate.ps1
```

### 3. Instalar as dependências

```bash
python -m pip install -r requirements.txt
```

### 4. Configurar o ambiente

Copie `.env.example` para `.env` e configure as variáveis necessárias.

### 5. Preparar o banco de dados

Crie o banco `hamburgueria_pizzaria` no PostgreSQL e configure as tabelas e os dados necessários para executar a aplicação.

### 6. Iniciar a aplicação

```bash
python run.py
```

Acesse o endereço local exibido pelo Flask.

## 🔐 Segurança

O projeto utiliza autenticação administrativa, verificação em duas etapas, proteção CSRF e consultas SQL parametrizadas.

As credenciais e as chaves de segurança ficam em variáveis de ambiente, fora do controle de versão.

A confirmação de pagamentos é manual e simulada. O sistema não realiza transações bancárias reais.

## 📌 Sobre o projeto

Projeto desenvolvido com finalidade educacional e de portfólio, aplicando conhecimentos de desenvolvimento Full Stack, banco de dados relacional, APIs REST, validação de dados e segurança de aplicações web.

O sistema representa um protótipo funcional e ainda exige testes, configuração de produção e revisão de segurança antes de utilização comercial.
