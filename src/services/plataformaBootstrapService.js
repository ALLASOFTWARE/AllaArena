import { hashPassword } from '../utils/security.js';

export async function bootstrapPlatformUser(db, input) {
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!name || name.length > 200 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Nome ou e-mail inválido');
  const passwordHash = await hashPassword(input.password);
  return db.$transaction(async tx => {
    // Todas as execuções deste bootstrap compartilham a mesma trava transacional.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1095519297, 1)`;
    if (await tx.platformUser.count() !== 0) throw new Error('Bootstrap indisponível: já existe usuário de plataforma');
    const user = await tx.platformUser.create({ data: { name, email, passwordHash }, select: { id: true, name: true, email: true } });
    await tx.auditEvent.create({ data: { platformUserId: user.id, action: 'BOOTSTRAP', entity: 'PlatformUser', entityId: user.id } });
    return user;
  });
}
