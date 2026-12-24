import { AgendaError } from '../services/agendaAvailability.js';
import * as lessons from '../services/aulaService.js';
import { Router } from 'express';

import { createArenaAdminAccess } from '../middlewares/arenaAdminAccess.js';
import { permitirPermissao } from '../middlewares/permitirPermissao.js';
import * as teachers from '../services/professorService.js';

export function createLessonsRouter({ config, database }) {
  const router = Router();

  router.use(createArenaAdminAccess({ config, database }));
  router.use(permitirPermissao('lessons.read'));

  const manage = permitirPermissao('lessons.manage');

  function handle(action, key = null, status = 200) {
    return async (req, res, next) => {
      try {
        const result = await action(req);

        return res.status(status).json(
          key ? { [key]: result } : result
        );
      } catch (error) {
        if (error instanceof teachers.TeacherError ||
            error instanceof lessons.LessonError ||
            error instanceof AgendaError) {
          return res.status(error.status).json({
            error: error.message,
          });
        }

        if (error.message === 'Acesso negado') {
          return res.status(403).json({
            error: error.message,
          });
        }

        if (error.message === 'Assinatura vigente necessária') {
          return res.status(409).json({
            error: error.message,
          });
        }

        return next(error);
      }
    };
  }

  router.get('/teachers', handle(r =>
    teachers.listTeachers(database, r.actor, r.query)
  ));

  router.get('/teachers/:id', handle(r =>
    teachers.getTeacher(database, r.actor, r.params.id),
    'teacher'
  ));

  router.post('/teachers', manage, handle(r =>
    teachers.createTeacher(database, r.actor, r.body),
    'teacher', 201
  ));

  router.patch('/teachers/:id', manage, handle(r =>
    teachers.updateTeacher(
      database, r.actor, r.params.id, r.body
    ),
    'teacher'
  ));

  router.get('/plans', handle(r =>
    lessons.listPlans(database, r.actor, r.query)
  ));

  router.post('/plans', manage, handle(r =>
    lessons.createPlan(database, r.actor, r.body),
    'plan', 201
  ));

  router.patch('/plans/:id', manage, handle(r =>
    lessons.updatePlan(database, r.actor, r.params.id, r.body),
    'plan'
  ));

  router.get('/classes', handle(r =>
    lessons.listClasses(database, r.actor, r.query)
  ));

  router.post('/classes', manage, handle(r =>
    lessons.createClass(database, r.actor, r.body),
    'class', 201
  ));

  router.patch('/classes/:id', manage, handle(r =>
    lessons.updateClass(database, r.actor, r.params.id, r.body),
    'class'
  ));

  // HORÁRIOS

  router.get('/classes/:id/schedules', handle(r =>
    lessons.listLessonSchedules(
      database, r.actor, r.params.id, r.query
    )
  ));

  router.post('/classes/:id/schedules', manage, handle(r =>
    lessons.createLessonSchedule(
      database, r.actor, r.params.id, r.body
    ),
    'schedule', 201
  ));

  router.patch(
    '/classes/:id/schedules/:scheduleId/end',
    manage,
    handle(r => lessons.endLessonSchedule(
      database, r.actor,
      r.params.id, r.params.scheduleId, r.body
    ), 'schedule')
  );

  router.patch(
    '/classes/:id/schedules/:scheduleId/occurrence',
    manage,
    handle(r => lessons.releaseLessonOccurrence(
      database, r.actor,
      r.params.id, r.params.scheduleId, r.body
    ), 'release')
  );

  // MATRÍCULAS

  router.get('/enrollments', handle(r =>
    lessons.listEnrollments(database, r.actor, r.query)
  ));

  router.get('/enrollments/:id', handle(r =>
    lessons.getEnrollment(database, r.actor, r.params.id),
    'enrollment'
  ));

  router.post('/enrollments', manage, handle(r =>
    lessons.createEnrollment(database, r.actor, r.body),
    'enrollment', 201
  ));

  router.patch('/enrollments/:id/end', manage, handle(r =>
    lessons.endEnrollment(
      database, r.actor, r.params.id, r.body
    ),
    'enrollment'
  ));

  router.post(
    '/enrollments/:id/charges',
    manage,
    handle(r =>
      lessons.createLessonSessionCharge(
        database, r.actor, r.params.id, r.body
      ),
      'charge', 201
    )
  );

  router.get('/enrollments/:id/charges', handle(r =>
    lessons.listEnrollmentCharges(
      database, r.actor, r.params.id, r.query
    )
  ));

  router.patch(
    '/enrollments/:id/charges/:chargeId/cancel',
    manage,
    handle(r =>
      lessons.cancelLessonCharge(
        database,
        r.actor,
        r.params.id,
        r.params.chargeId,
        r.body
      ),
      'charge'
    )
  );

  return router;
}
