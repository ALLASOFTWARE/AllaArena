import { api } from './api.js';

const base = '/lessons';

const query = params => new URLSearchParams(
  Object.entries(params ?? {}).filter(([,v]) =>
    v !== '' && v != null
  )
).toString();

function request(path, method, data, csrf) {
  return api(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
    },
    body: JSON.stringify(data),
  });
}

export default {
  teachers: params =>
    api(base + '/teachers?' + query(params)),

  createTeacher: (data, csrf) =>
    request('/teachers', 'POST', data, csrf),

  updateTeacher: (id, data, csrf) =>
    request(
      '/teachers/' + encodeURIComponent(id),
      'PATCH', data, csrf
    ),

  plans: params =>
    api(base + '/plans?' + query(params)),

  createPlan: (data, csrf) =>
    request('/plans', 'POST', data, csrf),

  updatePlan: (id, data, csrf) =>
    request(
      '/plans/' + encodeURIComponent(id),
      'PATCH', data, csrf
    ),

  classes: params =>
    api(base + '/classes?' + query(params)),

  createClass: (data, csrf) =>
    request('/classes', 'POST', data, csrf),

  updateClass: (id, data, csrf) =>
    request(
      '/classes/' + encodeURIComponent(id),
      'PATCH', data, csrf
    ),

  schedules: (classId, params) =>
    api(
      base + '/classes/' +
      encodeURIComponent(classId) +
      '/schedules?' + query(params)
    ),

  createSchedule: (classId, data, csrf) =>
    request(
      '/classes/' +
      encodeURIComponent(classId) +
      '/schedules',
      'POST', data, csrf
    ),

  endSchedule: (classId, scheduleId, data, csrf) =>
    request(
      '/classes/' +
      encodeURIComponent(classId) +
      '/schedules/' +
      encodeURIComponent(scheduleId) +
      '/end',
      'PATCH', data, csrf
    ),

  releaseOccurrence: (classId, scheduleId, data, csrf) =>
    request(
      '/classes/' +
      encodeURIComponent(classId) +
      '/schedules/' +
      encodeURIComponent(scheduleId) +
      '/occurrence',
      'PATCH', data, csrf
    ),

  enrollments: params =>
    api(base + '/enrollments?' + query(params)),

  getEnrollment: id =>
    api(base + '/enrollments/' + encodeURIComponent(id)),

  createEnrollment: (data, csrf) =>
    request('/enrollments', 'POST', data, csrf),

  endEnrollment: (id, data, csrf) =>
    request(
      '/enrollments/' + encodeURIComponent(id) + '/end',
      'PATCH', data, csrf
    ),

  createSessionCharge: (id, data, csrf) =>
    request(
      '/enrollments/' +
      encodeURIComponent(id) +
      '/charges',
      'POST', data, csrf
    ),

  enrollmentCharges: (id, params) =>
    api(
      base + '/enrollments/' +
      encodeURIComponent(id) +
      '/charges?' + query(params)
    ),

  cancelEnrollmentCharge: (id, chargeId, data, csrf) =>
    request(
      '/enrollments/' +
      encodeURIComponent(id) +
      '/charges/' +
      encodeURIComponent(chargeId) +
      '/cancel',
      'PATCH', data, csrf
    ),
};
