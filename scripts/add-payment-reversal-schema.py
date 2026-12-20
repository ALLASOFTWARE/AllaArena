from pathlib import Path
import re

path = Path("prisma/schema.prisma")
schema = path.read_text()

if re.search(r"^model (PaymentReversal|PaymentReversalAllocation)\s*\{", schema, re.M):
    raise SystemExit("Modelos de estorno já existem. Nenhuma alteração aplicada.")

fields = {
    "Arena": "  paymentReversals PaymentReversal[]",
    "User": "  paymentReversals PaymentReversal[] @relation(\"PaymentReversalActor\")",
    "CashSession": "  paymentReversals PaymentReversal[]",
    "CashMovement": "  paymentReversal PaymentReversal?",
    "Payment": "  reversals PaymentReversal[]",
    "PaymentAllocation": "  reversals PaymentReversalAllocation[]",
}

for name, field in fields.items():
    pattern = rf"(^model {name} \{{\n)(.*?)(^\}})"
    matches = list(re.finditer(pattern, schema, re.M | re.S))
    if len(matches) != 1:
        raise SystemExit(f"Modelo {name} não identificado de forma única. Nenhuma alteração aplicada.")
    match = matches[0]
    body = match.group(2)
    if field.strip().split(" ")[0] in [line.strip().split(" ")[0] for line in body.splitlines() if line.strip()]:
        raise SystemExit(f"Campo já existente em {name}. Nenhuma alteração aplicada.")
    # Insert before the first model-level attribute, if present.
    attr = re.search(r"^\s*@@", body, re.M)
    if attr:
        body = body[:attr.start()].rstrip() + "\n\n" + field + "\n\n" + body[attr.start():].lstrip("\n")
    else:
        body = body.rstrip() + "\n\n" + field + "\n"
    schema = schema[:match.start()] + match.group(1) + body + match.group(3) + schema[match.end():]

schema = schema.rstrip() + """


// ============================================================
// MÓDULO 02.4 — ESTORNOS DE RECEBIMENTOS
// ============================================================

model PaymentReversal {
  id             String           @id @default(uuid()) @db.Uuid
  arenaId        String           @db.Uuid
  paymentId      String           @db.Uuid
  sessionId      String           @db.Uuid
  actorId        String           @db.Uuid
  cashMovementId String           @db.Uuid
  movementType   CashMovementType @default(REVERSAL_OUT)
  method         PaymentMethod
  amount         Decimal          @db.Decimal(18, 2)
  reason         String           @db.VarChar(1000)
  operationKey   String           @db.VarChar(120)
  createdAt      DateTime         @default(now()) @db.Timestamptz(3)

  arena Arena @relation(fields: [arenaId], references: [id], onDelete: Restrict, map: "PaymentReversal_arena_fkey")
  payment Payment @relation(fields: [arenaId, paymentId], references: [arenaId, id], onDelete: Restrict, map: "PaymentReversal_payment_fkey")
  session CashSession @relation(fields: [arenaId, sessionId], references: [arenaId, id], onDelete: Restrict, map: "PaymentReversal_session_fkey")
  actor User @relation("PaymentReversalActor", fields: [arenaId, actorId], references: [arenaId, id], onDelete: Restrict, map: "PaymentReversal_actor_fkey")
  cashMovement CashMovement @relation(fields: [arenaId, cashMovementId, sessionId, actorId, method, amount, movementType], references: [arenaId, id, sessionId, actorId, method, amount, type], onDelete: Restrict, map: "PaymentReversal_cash_fkey")
  allocations PaymentReversalAllocation[]

  @@unique([arenaId, id])
  @@unique([arenaId, id, paymentId], map: "PaymentReversal_payment_identity_key")
  @@unique([arenaId, operationKey])
  @@unique([arenaId, cashMovementId, sessionId, actorId, method, amount, movementType], map: "PaymentReversal_cash_identity_key")
  @@index([arenaId, paymentId, createdAt], map: "PaymentReversal_payment_date_idx")
  @@index([arenaId, sessionId, createdAt], map: "PaymentReversal_session_date_idx")
}

model PaymentReversalAllocation {
  id         String   @id @default(uuid()) @db.Uuid
  arenaId    String   @db.Uuid
  reversalId String   @db.Uuid
  paymentId  String   @db.Uuid
  chargeId   String   @db.Uuid
  amount     Decimal  @db.Decimal(18, 2)
  createdAt  DateTime @default(now()) @db.Timestamptz(3)

  reversal PaymentReversal @relation(fields: [arenaId, reversalId, paymentId], references: [arenaId, id, paymentId], onDelete: Restrict, map: "PaymentReversalAllocation_reversal_fkey")
  originalAllocation PaymentAllocation @relation(fields: [arenaId, paymentId, chargeId], references: [arenaId, paymentId, chargeId], onDelete: Restrict, map: "PaymentReversalAllocation_original_fkey")

  @@unique([arenaId, reversalId, chargeId], map: "PaymentReversalAllocation_charge_key")
  @@index([arenaId, paymentId, chargeId], map: "PaymentReversalAllocation_original_idx")
}
"""
path.write_text(schema)
print("Schema preparado para estornos. Nenhuma migration foi executada.")
