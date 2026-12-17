-- Adiciona o perfil de estoque previsto na SPEC sem alterar valores existentes.
ALTER TYPE "RoleKind" ADD VALUE IF NOT EXISTS 'STOCK';
