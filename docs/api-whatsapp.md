# Alla Arena — API do WhatsApp

## Situação

Backend do Módulo 08 implementado e validado com testes
automatizados e provedor simulado.

A homologação com uma instalação real da Evolution API,
o provisionamento das instâncias e o frontend permanecem pendentes.

O modo previsto é WHATSAPP-BUSINESS (WhatsApp Business
Platform/Meta Cloud), com adaptação candidata à Evolution API 2.4.0.
Não utilizar Baileys como alternativa automática.

## Autenticação e permissões

As rotas administrativas utilizam a sessão da arena e a proteção
CSRF existente no Alla Arena.

A administração do WhatsApp é restrita a OWNER e ADMIN,
respeitando as permissões efetivas:

- whatsapp.read: consultas.
- whatsapp.manage: operações de configuração e gerenciamento.
- clients.read: histórico e operações relacionadas aos clientes.

As verificações de acesso específicas estão em whatsappService.js.
O frontend não substitui a autorização do servidor.

Todas as operações administrativas são isoladas por arena.
Não enviar arenaId no corpo para escolher outra empresa.

## Rotas

| Método | Caminho | Retorno |
|---|---|---|
| GET | /whatsapp/settings | { settings } |
| PATCH | /whatsapp/settings | { settings } |
| POST | /whatsapp/settings/check | Resultado da verificação, incluindo settings |
| PATCH | /whatsapp/settings/monthly-reminders | { settings } |
| PATCH | /whatsapp/settings/notifications | { settings } |
| PATCH | /whatsapp/settings/activation | { settings } |
| GET | /whatsapp/templates | { templates } |
| PATCH | /whatsapp/templates/:kind | { template } |
| GET | /whatsapp/clients/:id/preference | { preference } |
| PATCH | /whatsapp/clients/:id/preference | { preference } |
| GET | /whatsapp/messages | { page, hasMore, messages } |
| POST | /whatsapp/messages/:id/retry | { message } |

A rota de webhook é exclusiva da comunicação servidor a servidor,
não devendo ser utilizada pelo frontend.

## Configuração da conexão

GET /whatsapp/settings retorna:

- instanceName: nome atribuído pelo servidor, alla-UUID.
- baseUrl: URL da Evolution ou null.
- hasApiKey: indica existência da credencial.
- providerVersion: versão identificada ou null.
- status: situação da conexão.
- active: integração ativa.
- automationEnabled: automação habilitada.
- automationStartedAt: início da automação ou null.
- windowStartMinute: início da janela diária.
- windowEndMinute: fim exclusivo da janela.
- defaultSendMinute: horário padrão de envio.
- monthlyBeforeDays: antecedência das mensalidades.
- monthlyAfterDays: intervalo após vencimento.
- creditWeekDay: dia semanal de cobrança de fiado.
- reservationReminderDays: antecedência da reserva.
- lastCheckedAt: última verificação.
- version: versão para controle de concorrência.

Situações:

- NOT_CONFIGURED
- CONNECTING
- CONNECTED
- DISCONNECTED
- ERROR

A ausência de configuração retorna version 0.

PATCH /whatsapp/settings:

{
  "expectedVersion": 0,
  "baseUrl": "https://evolution.example.invalid",
  "apiKey": "CREDENCIAL_FORNECIDA_PELO_OPERADOR",
  "windowStartMinute": 480,
  "windowEndMinute": 1080,
  "defaultSendMinute": 540
}

A URL deve pertencer à lista autorizada do servidor.
HTTPS é obrigatório, exceto HTTP local em desenvolvimento/testes.

A credencial é obrigatória na primeira configuração e na troca
da URL. Para preservar a credencial existente, omitir apiKey.

Nunca enviar senha vazia como forma de preservar a credencial.
Nunca armazenar a chave em localStorage ou exibi-la no histórico.
A resposta retorna somente hasApiKey.

A alteração de credenciais desativa a conexão e a automação.

Horários são minutos desde meia-noite em America/Sao_Paulo.
480 = 08:00; 540 = 09:00; 1080 = 18:00; 1440 = fim do dia.

POST /whatsapp/settings/check:

{
  "expectedVersion": 1
}

Verifica versão, instância, modalidade oficial e conectividade.
A verificação tem limitação de frequência e proteção contra
respostas desatualizadas.

Após operações de edição ou verificação, utilizar a version
retornada. Em conflito 409, atualizar os dados antes de repetir.

## Ativação

PATCH /whatsapp/settings/activation:

{
  "expectedVersion": 2,
  "active": true,
  "automationEnabled": true
}

A ativação exige:

- Assinatura operacional.
- Servidor e credenciais válidos.
- Conexão verificada recentemente.
- Versão homologada pelo adaptador.
- Autorização global de envio.

Automação habilitada exige integração ativa.

Desativar a automação cancela mensagens PENDING e RETRY_WAIT.
Mensagens já em processamento não são reenviadas automaticamente.

CONNECTED não significa que o envio real esteja autorizado.

## Política de mensalidades

PATCH /whatsapp/settings/monthly-reminders:

{
  "expectedVersion": 3,
  "monthlyBeforeDays": 3,
  "monthlyAfterDays": 3
}

Os parâmetros são dias inteiros de 1 a 30.
Existem três tipos independentes de lembrete:

- Antes do vencimento.
- No vencimento.
- Após o vencimento.

Cada tipo pode ser habilitado ou desabilitado em seu modelo.
São consideradas mensalidades de associação e de alunos,
excluindo aulas avulsas.

O saldo é calculado sobre as cobranças efetivas e os recebimentos
líquidos. Cobranças quitadas ou canceladas não são reenviadas.

## Outras notificações

PATCH /whatsapp/settings/notifications:

{
  "expectedVersion": 4,
  "creditWeekDay": 1,
  "reservationReminderDays": 1
}

creditWeekDay: 0 domingo, 1 segunda-feira, até 6 sábado.
reservationReminderDays: 0 a 7 dias.

Fiado: lembrete semanal do saldo não mensal, sem duplicação
pela simples troca do dia semanal.

Reservas: confirmação e lembrete, respeitando cancelamentos,
horários e recorrências.

Recebimentos: confirmação de pagamento identificado e efetivo,
considerando estornos.

Confirmações antigas não são disparadas indiscriminadamente
quando a automação é ativada.

## Modelos

GET /whatsapp/templates retorna os oito tipos disponíveis,
inclusive os ainda não configurados.

Campos de cada modelo:

- id
- kind
- providerName
- language
- bodyParameters
- supportedParameters
- enabled
- version
- providerApproval

Modelos não configurados possuem id null e version 0.

PATCH /whatsapp/templates/MONTHLY_DUE:

{
  "expectedVersion": 0,
  "providerName": "mensalidade_vencimento",
  "language": "pt_BR",
  "bodyParameters": [
    "CLIENT_NAME",
    "AMOUNT_DUE",
    "DUE_DATE"
  ],
  "enabled": true
}

providerName aceita letras minúsculas, números e underscore,
com até 120 caracteres.

A ordem dos parâmetros deve corresponder à ordem das variáveis
do modelo aprovado no provedor. São permitidos até 12 parâmetros,
inclusive nenhum, conforme o modelo.

Todos os tipos permitem CLIENT_NAME e ARENA_NAME.

| Tipo | Parâmetros adicionais |
|---|---|
| MONTHLY_BEFORE_DUE | DUE_DATE, AMOUNT_DUE |
| MONTHLY_DUE | DUE_DATE, AMOUNT_DUE |
| MONTHLY_OVERDUE | DUE_DATE, AMOUNT_DUE |
| CREDIT_REMINDER | CREDIT_BALANCE |
| RESERVATION_CONFIRMATION | RESERVATION_DATE, RESERVATION_START, RESERVATION_END, COURT_NAME |
| RESERVATION_REMINDER | RESERVATION_DATE, RESERVATION_START, RESERVATION_END, COURT_NAME |
| PAYMENT_CONFIRMATION | PAYMENT_AMOUNT, PAYMENT_DATE |
| BIRTHDAY | Nenhum adicional |

O cadastro local não cria nem aprova modelos na Meta.
providerApproval é NOT_VERIFIED.

O adaptador verifica aprovação antes de cada envio:
UTILITY para notificações operacionais e MARKETING para aniversário.

Nesta fase são suportados modelos com corpo posicional,
sem cabeçalhos, botões ou outros componentes dinâmicos.
Rodapé estático é admitido pelo adaptador.

## Preferências e consentimento

GET /whatsapp/clients/:id/preference

Campos retornados:

- clientId
- phone
- enabled
- consentStatus
- consentPhone
- consentRecordedAt
- consentSource
- eligible
- birthdayConsentStatus
- birthdayConsentRecordedAt
- birthdayConsentSource
- birthdayEligible
- needsReconsent
- version

Consentimento:

- NOT_RECORDED
- GRANTED
- REVOKED

PATCH /whatsapp/clients/:id/preference

Registrar autorização:

{
  "expectedVersion": 0,
  "action": "GRANT",
  "consentPhone": "+5583999991234",
  "consentSource": "Autorização registrada no atendimento"
}

Habilitar notificações:

{
  "expectedVersion": 1,
  "action": "ENABLE"
}

Revogar autorização:

{
  "expectedVersion": 2,
  "action": "REVOKE",
  "consentSource": "Solicitação do cliente"
}

Ações disponíveis:

- GRANT: registrar consentimento.
- REVOKE: revogar consentimento.
- ENABLE: habilitar notificações.
- DISABLE: desabilitar notificações.
- BIRTHDAY_GRANT: registrar autorização específica para aniversário.
- BIRTHDAY_REVOKE: revogar autorização específica.

GRANT e BIRTHDAY_GRANT exigem consentPhone normalizado.
As ações de autorização e revogação exigem consentSource,
com até 200 caracteres.

ENABLE e DISABLE não aceitam esses campos adicionais.

O telefone autorizado precisa corresponder ao telefone cadastrado.
Somente números brasileiros são suportados nesta fase.

A alteração do telefone revoga as autorizações anteriores,
desabilita notificações e exige novo consentimento.

Aniversários dependem de consentimento específico adicional,
preferência geral habilitada e modelo BIRTHDAY ativo.

O frontend não deve registrar consentimento presumido nem
habilitar aniversários automaticamente.

## Histórico

GET /whatsapp/messages?page=1

Filtros opcionais:

- page: inteiro positivo, até 9999.
- status: situação.
- kind: tipo do modelo.
- clientId: UUID do cliente.

Paginação de 50 mensagens, com hasMore.
Ordenação do mais recente ao mais antigo.

Campos de cada mensagem:

- id
- kind
- status
- sourceId
- clientId
- client: { id, name }
- recipientPhoneMasked
- templateName
- language
- occurrenceDate
- scheduledAt
- nextAttemptAt
- attemptCount
- lastErrorCode
- acceptedAt
- deliveredAt
- readAt
- createdAt
- retryCandidate

Não são retornados API Key, conteúdo sensível do provedor
ou identificador externo da mensagem.

Situações e rótulos recomendados:

| Situação | Rótulo |
|---|---|
| PENDING | Aguardando envio |
| PROCESSING | Em processamento |
| RETRY_WAIT | Nova tentativa agendada |
| ACCEPTED | Aceita pelo provedor |
| DELIVERED | Entregue |
| READ | Lida |
| FAILED | Falha |
| UNKNOWN | Resultado desconhecido |
| CANCELED | Cancelada |

ACCEPTED não significa entregue.
UNKNOWN não autoriza um novo envio.

## Reenvio manual

POST /whatsapp/messages/:id/retry

{
  "expectedAttemptCount": 3,
  "reason": "Falha temporária corrigida"
}

O motivo precisa ter de 5 a 300 caracteres.

Somente apresentar a ação quando retryCandidate for true.
Esse campo é um candidato estrutural; o servidor ainda verifica
a configuração atual, o período de envio e o consentimento.

Retorno:

{
  "message": {
    "id": "UUID",
    "status": "RETRY_WAIT",
    "attemptCount": 3,
    "nextAttemptAt": "DATA_ISO"
  }
}

O limite automático é de três tentativas, com possibilidade
de solicitação manual até o limite total de quatro.

O reenvio apenas recoloca na fila.
Não chama diretamente a Evolution API.

Somente falhas comprovadamente anteriores ao envio podem ser
reenfileiradas. Resultados desconhecidos e falhas posteriores
ao aceite do provedor ficam bloqueados.

A operação é auditada.

## Processamento assíncrono

O worker executa ciclos de 60 segundos, com processamento
limitado a cinco mensagens por arena em cada ciclo.

A geração financeira não depende da disponibilidade do WhatsApp.
Falhas de notificações não desfazem pagamentos ou reservas.

Antes de enviar, o worker revalida:

- Assinatura e arena.
- Conexão e automação.
- Horário e data.
- Consentimento e telefone.
- Modelo e aprovação no provedor.
- Situação atual da cobrança, reserva ou pagamento.

A fila tem identificação única de ocorrências, reserva de
processamento e recuperação de tentativas expiradas.

Resultado desconhecido após comunicação externa não é reenviado
automaticamente.

## Webhooks — integração de infraestrutura

POST /whatsapp/webhooks/:arenaId

Esta rota não utiliza sessão do frontend.
Exige o cabeçalho X-Alla-Webhook-Secret.

O token por arena é derivado no servidor através da função
deriveWhatsAppWebhookToken em src/utils/whatsappWebhook.js.

O formato candidato é o evento messages.update do modo oficial.

São tratados recibos de entrega, leitura e falha.
Eventos duplicados são deduplicados.
A confirmação de leitura não é rebaixada por eventos posteriores.
Recibos recebidos antes da confirmação do envio são reconciliados.

Somente identificadores externos correspondentes à arena,
à conexão e ao destinatário são utilizados.

O recibo guarda metadados mínimos e hash do telefone,
não o payload integral. O hash não constitui anonimização.

A rota exige homologação específica e permanece desabilitada
até a configuração do ambiente.

Status HTTP:

- 204: recebido, inclusive duplicado ou evento ignorado.
- 400: evento inválido.
- 401: autenticação inválida.
- 404: rota operacionalmente desabilitada.
- 503: falha interna temporária.

Não expor segredos no frontend.

## Variáveis de ambiente

Configuração exclusiva do servidor:

EVOLUTION_ALLOWED_BASE_URLS
WHATSAPP_ENCRYPTION_KEY
WHATSAPP_WEBHOOK_SECRET

Chaves de criptografia e webhook devem ser independentes,
aleatórias e de 32 bytes codificados em Base64.

Bloqueios globais, manter desativados até homologação:

WHATSAPP_DELIVERY_ENABLED=false
EVOLUTION_DELIVERY_HOMOLOGATED=false
WHATSAPP_WEBHOOK_ENABLED=false
EVOLUTION_WEBHOOK_HOMOLOGATED=false

Não utilizar credenciais reais nos testes.
Não versionar segredos.
Não habilitar envios durante desenvolvimento do frontend.

## Orientações para o frontend

Seguir a identidade visual e os componentes existentes,
priorizando operação em celulares.

Organizar a interface em:

1. Configuração e situação da conexão.
2. Políticas de notificações.
3. Modelos de mensagens.
4. Histórico, filtros e reenvio autorizado.
5. Preferências e consentimento na ficha do cliente.

Apresentar de forma clara a diferença entre configuração local,
conexão verificada e envio autorizado.

Tratar respostas 400, 403, 404, 409, 429 quando aplicável e 503.
Conservar os dados do formulário quando uma operação falhar.
Em conflito de versão, recarregar e solicitar revisão dos dados.

Não inventar estados de aprovação da Meta, QR Code, endpoints
ou métricas não fornecidas pelo backend.

Não modificar regras financeiras, migrations ou serviços
para adaptar a aparência das telas.

## Pendências de homologação

- Provisionamento da infraestrutura Evolution API.
- Confirmação da versão e modalidade oficial instaladas.
- Verificação da licença aplicável.
- Homologação dos modelos, envio e formato real dos webhooks.
- Testes reais de concorrência e reconciliação externa.
- Configuração de limites de requisição e monitoramento.
- Política de retenção dos registros e recibos.
- Interface e homologação responsiva pela Laura.

Até essas validações, nenhuma entrega externa é garantida.
