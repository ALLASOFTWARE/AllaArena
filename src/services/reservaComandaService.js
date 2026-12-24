export function linkedOrderFilter(arenaId, reservationId) {
  return {
    arenaId,
    reservationId,
    status: {in: ['OPEN','CLOSED']},
    correction: {is: null},
  };
}

export async function findLinkedOrder(tx, actor, reservationId) {
  return tx.salesOrder.findFirst({
    where: linkedOrderFilter(actor.arenaId, reservationId),
    select: {id:true,number:true,status:true},
  });
}

export async function reservationForOpening(
  tx, actor, context, data, fail
) {
  if (!data.reservationId) return null;

  if (!['reservations.read','courts.read'].every(
    p => context.permissions.includes(p)
  )) {
    fail(403, 'Acesso negado');
  }

  const reservation = await tx.courtReservation.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: data.reservationId,
      },
    },
  });

  if (!reservation)
    fail(404, 'Reserva não encontrada');

  if (reservation.canceledAt)
    fail(409, 'Reserva cancelada');

  if (reservation.version !== data.expectedReservationVersion)
    fail(409, 'Reserva alterada. Atualize os dados');

  if (await findLinkedOrder(tx, actor, reservation.id))
    fail(409, 'Reserva já possui comanda vinculada');

  return reservation;
}
