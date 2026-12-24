import * as stock from '../src/services/produtoService.js';
import {getCharge} from '../src/services/cobrancaService.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase} from '../src/config/database.js';
import {loadConfig} from '../src/config/env.js';
import {createArena} from '../src/services/plataformaArenaService.js';
import {createPlan} from '../src/services/planoService.js';
import {assignSubscription} from '../src/services/assinaturaService.js';
import {createCashRegister,openCashSession} from '../src/services/caixaService.js';
import {todayBrazil} from '../src/utils/mensalidade.js';
import * as agenda from '../src/services/agendaService.js';
import * as sale from '../src/services/comandaService.js';

test('reserva e comanda: vínculo, saldo atualizado, isolamento e duplicidade',async()=>{
  assert.equal(process.env.NODE_ENV,'test');
  const database=createDatabase(loadConfig().databaseUrl);
  const rollback=new Error('Rollback sintético');

  try {
    const [dest]=await database.$queryRaw`
      SELECT current_database() AS db,current_user AS username
    `;
    assert.equal(dest.db,'alla_arena_test');
    assert.equal(dest.username,'arena_test');

    await assert.rejects(database.$transaction(async tx=>{
      const db=new Proxy(tx,{get(target,key){
        if(key==='$transaction') return fn=>fn(tx);
        const value=target[key];
        return typeof value==='function'?value.bind(target):value;
      }});

      const suffix=randomUUID();
      const platform=await tx.platformUser.create({
        data:{
          name:'Teste reservas',
          email:suffix+'@example.invalid',
          passwordHash:'sintetico',
        },
      });

      const plan=await createPlan(db,platform.id,{
        name:'Plano '+suffix,amount:'100.00',
        trialDays:0,toleranceDays:0,userLimit:10,courtLimit:5,
      });

      async function makeArena(n){
        const result=await createArena(db,platform.id,{
          name:'Arena '+n,slug:'link-'+n+'-'+suffix,
          ownerName:'Dono',
          ownerEmail:n+'-'+suffix+'@example.invalid',
          ownerPassword:'Senha sintética exclusiva de teste',
        });
        await assignSubscription(db,platform.id,result.arena.id,{
          versionId:plan.versions[0].id,status:'ACTIVE',
        });

        return {
          arenaId:result.arena.id,userId:result.owner.id,
        };
      }

      const actor=await makeArena('a');
      const other=await makeArena('b');

      const client=await tx.client.create({
        data:{
          arenaId:actor.arenaId,
          name:'Cliente da reserva',
          creditLimit:'200.00',
        },
      });

      const court=await tx.court.create({
        data:{
          arenaId:actor.arenaId,
          name:'Quadra teste',
          modalities:['Beach Tennis'],
          hourlyRate:'60.00',
        },
      });

      const date=todayBrazil().toISOString().slice(0,10);

      const [reservation]=await agenda.createReservation(db,actor,{
        courtId:court.id,clientId:client.id,date,
        startMinute:1080,endMinute:1140,
        weeks:1,operationKey:randomUUID(),
      });

      const input={
        kind:'TAB',
        reservationId:reservation.id,
        expectedReservationVersion:reservation.version,
        operationKey:randomUUID(),
      };

      await assert.rejects(sale.openOrder(db,other,input),
        /Reserva não encontrada/);

      const order=await sale.openOrder(db,actor,input);

      assert.equal(order.reservationId,reservation.id);
      assert.equal(order.openingClientId,client.id);
      assert.equal(order.rental.outstandingAmount,'60.00');
      assert.equal(order.rental.paidAmount,'0.00');

      assert.equal((await sale.openOrder(db,actor,input)).id,order.id);

      await assert.rejects(sale.openOrder(db,actor,{
        ...input,operationKey:randomUUID(),
      }),/já possui comanda/);

      const listed=await agenda.listAgenda(db,actor,{
        from:date,to:date,
      });

      assert.equal(
        listed.events.find(e=>e.id===reservation.id).salesOrder.id,
        order.id
      );

      assert.equal(await tx.charge.count({
        where:{arenaId:actor.arenaId},
      }),0);

      await assert.rejects(agenda.cancelReservation(
        db,actor,reservation.id,{
          expectedVersion:reservation.version,
        }
      ),/comanda vinculada/);

      const register=await createCashRegister(db,actor,{
        name:'Caixa teste',
      });

      await openCashSession(db,actor,{
        cashRegisterId:register.id,
        openingAmount:'0.00',
        openingKey:randomUUID(),
      });

      const billing=await agenda.billReservation(
        db,actor,reservation.id,{
          expectedVersion:reservation.version,
          fiado:true,
          payment:{
            method:'PIX',
            amount:'20.00',
          },
        }
      );

      const updated=await sale.getOrder(db,actor,order.id);

      assert.equal(updated.rental.amount,'60.00');
      assert.equal(updated.rental.paidAmount,'20.00');
      assert.equal(updated.rental.outstandingAmount,'40.00');

      assert.notEqual(
        updated.rental.fingerprint,
        order.rental.fingerprint
      );

      await sale.cancelOrder(db,actor,order.id,{
        expectedVersion:updated.version,
        operationKey:randomUUID(),
      });

      const replacement=await sale.openOrder(db,actor,{
        ...input,
        expectedReservationVersion:billing.version,
        operationKey:randomUUID(),
      });

      assert.notEqual(replacement.id,order.id);
      assert.equal(replacement.rental.outstandingAmount,'40.00');


      const category = await stock.createCategory(db,actor,{
        name:'Bebidas',
      });

      const product = await stock.createProduct(db,actor,{
        name:'Água',
        categoryId:category.id,
        unit:'UN',
        salePrice:'5.00',
        minimumStock:'1',
        initialStock:'10',
        operationKey:randomUUID(),
      });

      const withItems = await sale.addItem(db,actor,replacement.id,{
        productId:product.id,
        quantity:'6',
        expectedVersion:replacement.version,
        operationKey:randomUUID(),
      });

      const checkout = {
        expectedVersion:withItems.version,
        operationKey:randomUUID(),
        shares:[{
          clientId:client.id,
          amount:'30.00',
          payments:[{method:'PIX',amount:'30.00'}],
        }],
        rental:{
          fingerprint:withItems.rental.fingerprint,
          payment:{method:'PIX',amount:'40.00'},
        },
      };

      // Uma prévia antiga não pode fechar a comanda.
      await assert.rejects(sale.closeOrder(
        db,actor,withItems.id,{
          ...checkout,
          rental:{
            ...checkout.rental,
            fingerprint:order.rental.fingerprint,
          },
        }
      ),/Saldo da reserva alterado/);

      const closed = await sale.closeOrder(
        db,actor,withItems.id,checkout
      );

      assert.equal(closed.status,'CLOSED');
      assert.equal(closed.total,'30.00');
      assert.equal(closed.rentalBalanceAtClose,'40.00');
      assert.equal(closed.rentalPaidAtClose,'40.00');
      assert.equal(closed.rentalChargeId,billing.charge.id);

      assert.equal(
        (await getCharge(db,actor,billing.charge.id)).outstandingAmount,
        '0.00'
      );

      assert.equal(
        (await stock.getProduct(db,actor,product.id)).stockQuantity,
        '4.000'
      );

      // Repetir a confirmação não pode duplicar pagamentos.
      assert.equal(
        (await sale.closeOrder(db,actor,withItems.id,checkout)).id,
        closed.id
      );

      assert.equal(await tx.payment.count({
        where:{arenaId:actor.arenaId},
      }),3);

      assert.equal(await tx.chargeOrigin.count({
        where:{
          arenaId:actor.arenaId,
          reservationId:reservation.id,
        },
      }),1);

      // Aluguel sem consumo de produtos, lançado no fiado.
      const [emptyReservation] = await agenda.createReservation(
        db,actor,{
          courtId:court.id,
          clientId:client.id,
          date,
          startMinute:1140,
          endMinute:1200,
          weeks:1,
          operationKey:randomUUID(),
        }
      );

      const emptyOrder = await sale.openOrder(db,actor,{
        kind:'TAB',
        reservationId:emptyReservation.id,
        expectedReservationVersion:emptyReservation.version,
        operationKey:randomUUID(),
      });

      const emptyClosed = await sale.closeOrder(
        db,actor,emptyOrder.id,{
          expectedVersion:emptyOrder.version,
          operationKey:randomUUID(),
          shares:[],
          rental:{
            fingerprint:emptyOrder.rental.fingerprint,
            fiado:true,
          },
        }
      );

      assert.equal(emptyClosed.status,'CLOSED');
      assert.equal(emptyClosed.total,'0.00');
      assert.equal(emptyClosed.rentalBalanceAtClose,'60.00');
      assert.equal(emptyClosed.rentalPaidAtClose,'0.00');

      assert.equal(
        (await getCharge(db,actor,emptyClosed.rentalChargeId)).outstandingAmount,
        '60.00'
      );


      const preview = await sale.getCorrectionPreview(
        db,actor,closed.id
      );

      assert.equal(preview.refundedAmount,'70.00');
      assert.equal(preview.rentalRefundedAmount,'40.00');
      assert.equal(preview.consumptionRefundedAmount,'30.00');

      const correctionInput = {
        kind:'REOPEN',
        expectedVersion:preview.expectedVersion,
        expectedRefundHash:preview.refundHash,
        sessionId:preview.session.id,
        keepTable:false,
        operationKey:randomUUID(),
      };

      const reopenedRental = await sale.correctOrder(
        db,actor,closed.id,correctionInput
      );

      assert.equal(reopenedRental.status,'OPEN');
      assert.equal(reopenedRental.reservationId,reservation.id);
      assert.equal(reopenedRental.openingClientId,client.id);
      assert.equal(reopenedRental.total,'30.00');
      assert.equal(reopenedRental.rental.paidAmount,'20.00');
      assert.equal(reopenedRental.rental.outstandingAmount,'40.00');

      const original = await sale.getOrder(db,actor,closed.id);

      assert.equal(original.correction.refundedAmount,'70.00');
      assert.equal(original.correction.rentalRefundedAmount,'40.00');
      assert.equal(original.correction.consumptionRefundedAmount,'30.00');

      assert.equal(
        (await stock.getProduct(db,actor,product.id)).stockQuantity,
        '10.000'
      );

      // Reenvio não duplica estornos.
      assert.equal(
        (await sale.correctOrder(
          db,actor,closed.id,correctionInput
        )).id,
        reopenedRental.id
      );

      assert.equal(await tx.paymentReversal.count({
        where:{arenaId:actor.arenaId},
      }),2);

      const calendar = await agenda.listAgenda(db,actor,{
        from:date,to:date,
      });

      assert.equal(
        calendar.events.find(e=>e.id===reservation.id).salesOrder.id,
        reopenedRental.id
      );

      // Reabrir uma comanda só com aluguel fiado não cria
      // estorno de dinheiro nem cancela a cobrança da quadra.
      const emptyPreview = await sale.getCorrectionPreview(
        db,actor,emptyClosed.id
      );

      assert.equal(emptyPreview.refundedAmount,'0.00');

      const emptyReopened = await sale.correctOrder(
        db,actor,emptyClosed.id,{
          kind:'REOPEN',
          expectedVersion:emptyPreview.expectedVersion,
          expectedRefundHash:emptyPreview.refundHash,
          keepTable:false,
          operationKey:randomUUID(),
        }
      );

      assert.equal(emptyReopened.status,'OPEN');
      assert.equal(emptyReopened.items.length,0);
      assert.equal(emptyReopened.total,'0.00');
      assert.equal(emptyReopened.rental.outstandingAmount,'60.00');

      assert.equal(await tx.paymentReversal.count({
        where:{arenaId:actor.arenaId},
      }),2);

      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');

      throw rollback;

    },{isolationLevel:'ReadCommitted',timeout:60000}),
      error=>error===rollback);

  } finally {
    await database.$disconnect();
  }
});
