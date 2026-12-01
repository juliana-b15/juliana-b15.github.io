const { app } = require('@azure/functions');
const { TableClient } = require('@azure/data-tables');

const TABLE_NAME = process.env.APPOINTMENTS_TABLE_NAME || 'ClinicAppointments';
const CLINIC_ID = process.env.CLINIC_ID;
const SLOT_TIMES = new Set(
  Array.from({ length: 8 }, (_, index) => `${String(index + 9).padStart(2, '0')}:00`),
);
const MAX_RESULTS = 100;

let tableClient;

function getTableClient() {
  if (tableClient) return tableClient;

  const connectionString = process.env.TABLE_STORAGE_CONNECTION_STRING;
  if (!connectionString) {
    throw new Error('TABLE_STORAGE_CONNECTION_STRING is not configured.');
  }

  tableClient = TableClient.fromConnectionString(connectionString, TABLE_NAME);
  return tableClient;
}

function json(status, body) {
  return { status, jsonBody: body, headers: { 'cache-control': 'no-store' } };
}

function getPrincipal(request) {
  const encoded = request.headers.get('x-ms-client-principal');
  if (!encoded) return null;

  try {
    const principal = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
    if (!principal.userId || !Array.isArray(principal.userRoles)) return null;
    return principal;
  } catch {
    return null;
  }
}

function getRole(principal) {
  if (principal.userRoles.includes('admin')) return 'admin';
  if (principal.userRoles.includes('staff')) return 'staff';
  if (principal.userRoles.includes('patient')) return 'patient';
  return null;
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function isValidSlot(date, time) {
  return isValidDate(date) && SLOT_TIMES.has(time);
}

function toAppointment(entity, role, userId) {
  const appointment = {
    id: entity.rowKey,
    date: entity.date,
    time: entity.time,
    status: entity.status,
    createdAt: entity.createdAt,
  };
  if (role !== 'patient' || entity.patientId === userId) {
    appointment.patientId = entity.patientId;
  }
  return appointment;
}

function canAccess(entity, role, userId) {
  return role === 'admin' || role === 'staff' || entity.patientId === userId;
}

function escapeOData(value) {
  return String(value).replace(/'/g, "''");
}

app.http('appointments', {
  route: 'appointments/{id?}',
  methods: ['GET', 'POST', 'PATCH'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    const principal = getPrincipal(request);
    if (!principal) return json(401, { error: 'Sign in is required.' });

    const role = getRole(principal);
    if (!role) return json(403, { error: 'An assigned patient, staff, or admin role is required.' });
    if (!CLINIC_ID) return json(503, { error: 'The clinic has not been configured.' });

    try {
      const client = getTableClient();
      await client.createTable();

      if (request.method === 'GET') {
        const date = request.query.get('date');
        if (date && !isValidDate(date)) return json(400, { error: 'date must use YYYY-MM-DD format.' });

        let filter = `PartitionKey eq '${escapeOData(CLINIC_ID)}'`;
        if (date) {
          filter += ` and RowKey ge '${date}_' and RowKey lt '${date}_z'`;
        }

        const appointments = [];
        const iterator = client.listEntities({ queryOptions: { filter } });
        for await (const entity of iterator) {
          if (role === 'patient' && entity.patientId !== principal.userId) continue;
          appointments.push(toAppointment(entity, role, principal.userId));
          if (appointments.length >= MAX_RESULTS) break;
        }
        return json(200, { appointments });
      }

      if (request.method === 'POST') {
        if (role !== 'patient') return json(403, { error: 'Only patients can book appointments.' });
        const body = await request.json().catch(() => null);
        if (!body || !isValidSlot(body.date, body.time)) {
          return json(400, { error: 'Provide a valid date and an available time from 09:00 through 16:00.' });
        }

        // The date/time row key is the unique slot reservation within this clinic.
        const rowKey = `${body.date}_${body.time}`;
        const entity = {
          partitionKey: CLINIC_ID,
          rowKey,
          date: body.date,
          time: body.time,
          status: 'booked',
          patientId: principal.userId,
          createdAt: new Date().toISOString(),
        };

        try {
          await client.createEntity(entity);
        } catch (error) {
          if (error.statusCode === 409) return json(409, { error: 'That appointment slot is already booked.' });
          throw error;
        }
        return json(201, { appointment: toAppointment(entity, role, principal.userId) });
      }

      const id = request.params.id;
      if (!id || id.includes('/') || id.includes('\\')) return json(400, { error: 'A valid appointment id is required.' });
      let entity;
      try {
        entity = await client.getEntity(CLINIC_ID, id);
      } catch (error) {
        if (error.statusCode === 404) return json(404, { error: 'Appointment not found.' });
        throw error;
      }
      if (!canAccess(entity, role, principal.userId)) return json(403, { error: 'You cannot access this appointment.' });
      if (entity.status !== 'booked') return json(409, { error: 'Only booked appointments can be changed.' });

      const body = await request.json().catch(() => null);
      if (!body || body.action !== 'cancel') {
        return json(400, { error: 'For now, the supported action is { "action": "cancel" }.' });
      }

      entity.status = 'canceled';
      await client.updateEntity(entity, 'Merge', { etag: entity.etag, ifMatch: entity.etag });
      return json(200, { appointment: toAppointment(entity, role, principal.userId) });
    } catch (error) {
      context.error('Appointments API request failed.', error);
      if (error.statusCode === 412) return json(409, { error: 'The appointment changed. Refresh and try again.' });
      return json(500, { error: 'The appointments service is temporarily unavailable.' });
    }
  },
});
