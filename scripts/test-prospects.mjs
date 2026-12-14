// Run only against a disposable local API seeded with a test admin.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const spec = await SwaggerParser.validate(
  fileURLToPath(new URL('../openapi/campanas.openapi.yaml', import.meta.url)),
);
const ajv = new Ajv({ strict: false });
addFormats(ajv);
if (process.argv.includes('--contract-only')) {
  assert.equal(Object.keys(spec.paths).length, 10);
  console.log('Contrato externo de Campañas válido');
  process.exit(0);
}
function checkResponse(path, method, status, payload) {
  const contractPath = path
    .split('?')[0]
    .replace(/\/referrals\/[a-f0-9-]{36}(?=\/|$)/, '/referrals/{id}');
  const schema =
    spec.paths[contractPath]?.[method.toLowerCase()]?.responses[status]
      ?.content?.['application/json']?.schema;
  assert.ok(
    schema,
    'Respuesta ausente del contrato para ' +
      method +
      ' ' +
      contractPath +
      ' ' +
      status,
  );
  const validate = ajv.compile(schema);
  assert.ok(
    validate(payload),
    method + ' ' + contractPath + ' ' + ajv.errorsText(validate.errors),
  );
}
const base = process.env.TEST_SEPA_URL;
assert.match(base ?? '', /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const external = '/api/v1/integrations/campaigns';
let token;
async function request(
  path,
  body,
  method = body ? 'POST' : 'GET',
  status,
  auth = path.startsWith(external) ? process.env.CAMPAIGNS_API_TOKEN : token,
) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + auth,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  assert.ok(
    status ? res.status === status : res.ok,
    path + ' ' + res.status + ' ' + JSON.stringify(data),
  );
  if (path.startsWith(external))
    checkResponse(path.slice(external.length), method, res.status, data);
  return data;
}
const login = await request('/auth/login', {
  email: process.env.SEED_ADMIN_EMAIL,
  password: process.env.SEED_ADMIN_PASSWORD,
});
token = login.accessToken;
await request(external + '/health', undefined, 'GET', 401, 'wrong');
await request(external + '/health');
await request(external + '/catalogs');
await request(external + '/referrals/changes?cursor=9223372036854775807');
await request(
  external + '/referrals/changes?cursor=9223372036854775808',
  undefined,
  'GET',
  400,
);

const ref = external + '/referrals';
const input = {
  externalReferralId: randomUUID(),
  participant: {
    id: randomUUID(),
    phone: '999999999',
    fullName: 'Prueba SEPA',
  },
  campaign: { id: '1', name: 'Lima' },
  screening: {
    type: 'TEST',
    result: 'TEST',
    performedAt: '2026-01-01T23:00:00-05:00',
  },
  consent: {
    granted: true,
    signedAt: '2026-01-01T00:00:00Z',
    version: '1',
    evidenceId: 'test',
  },
  referredBy: { id: 'test' },
  referredAt: '2026-01-02T00:00:00Z',
};
await request(ref + '/validate', input);
const batch = await request(ref + '/batch', { items: [{}, input] });
assert.equal(batch.results[0].code, 'VALIDATION_ERROR');
const first = await request(ref, input);
assert.equal(first.referralId, batch.results[1].referralId);
assert.equal(first.result, 'CREATED');
await request(
  ref,
  { ...input, screening: { ...input.screening, result: 'other' } },
  'POST',
  409,
);
const other = {
  ...input,
  externalReferralId: randomUUID(),
  campaign: { id: '2', name: 'Callao' },
};
const [second, retry] = await Promise.all([
  request(ref, other),
  request(ref, other),
]);
assert.deepEqual(second, retry);
assert.equal(second.prospectId, first.prospectId);
assert.notEqual(second.referralId, first.referralId);
const path = '/prospects/' + first.prospectId;
const url = ref + '/' + first.referralId;
const detail = () => request(path);
const act = async (data) =>
  request(path + '/actions', {
    version: (await detail()).version,
    referralId: first.referralId,
    ...data,
  });
const call = {
  action: 'INTERACTION',
  prospectContactId: (await detail()).contacts[0].id,
  direction: 'OUTBOUND',
  channel: 'CALL',
  notes: 'Private test note',
  occurredAt: new Date().toISOString(),
  outcome: 'NO_ANSWER',
};
await act(call);
await act({ action: 'CLOSE', reason: 'INVALID_DATA' });
const closed = await request(url);
assert.equal(closed.contactAttempts, 1);
assert.equal(closed.status, 'NOT_ENROLLED');
assert.ok(!JSON.stringify(closed).includes(call.notes));
const change = {
  actorId: 'test',
  revision: closed.revision,
  reason: 'Corregido',
};
await request(url + '/reopen', change, 'POST', 409);
const corrected = await request(
  url + '/contact',
  { actorId: 'test', revision: closed.revision, phone: '999999998' },
  'PATCH',
);
await request(url + '/reopen', { ...change, revision: corrected.revision });
await act({ ...call, outcome: 'DO_NOT_CALL' });
await act({
  ...call,
  direction: 'INBOUND',
  outcome: 'ORIENTATION',
  guidance: 'Información',
});
assert.equal((await request(url)).status, 'NOT_ENROLLED');
const current = await detail();
await request(
  path + '/actions',
  { ...call, version: current.version, referralId: second.referralId },
  'POST',
  409,
);
const secondUrl = ref + '/' + second.referralId;
await request(secondUrl + '/cancel', {
  ...change,
  revision: (await request(secondUrl)).revision,
});
assert.equal((await request(secondUrl)).status, 'CANCELLED');
assert.ok(
  (await request(ref + '/changes?cursor=' + closed.revision)).items.some(
    (i) => i.referralId === first.referralId,
  ),
);
const manual = await request('/prospects', {
  entryDate: '2026-01-01',
  source: 'WhatsApp',
  fullName: 'Contacto local',
  phone: '999111222',
  scheduledAt: new Date().toISOString(),
  notes: 'Ingreso',
});
assert.equal(
  (await request('/prospects/' + manual.id)).referrals[0].notes,
  'Ingreso',
);
assert.ok((await request('/prospects?pending=all')).total > 0);
console.log('Prospect and campaign integration checks passed');
const agents = await request('/agents');
if (agents.length) {
  const participant = {
    ...input.participant,
    id: randomUUID(),
    documentType: 'DNI',
    documentNumber: String(Math.floor(10000000 + Math.random() * 89999999)),
  };
  const a = await request(ref, {
    ...input,
    participant,
    externalReferralId: randomUUID(),
  });
  const b = await request(ref, {
    ...input,
    participant,
    externalReferralId: randomUUID(),
  });
  await request('/enrollments', {
    prospectReferralId: a.referralId,
    patient: {
      fullName: participant.fullName,
      primaryPhone: participant.phone,
      birthDate: '1998-05-02',
      dni: participant.documentNumber,
      documentType: 'DNI',
    },
    followUp: {
      type: 'CALL',
      agentId: agents[0].id,
      completedAt: new Date().toISOString(),
    },
    affiliationType: 'SELF',
    healthPhase: 'SIGNS_AND_SYMPTOMS',
    contacts: [{ role: 'PRIMARY', source: 'PATIENT' }],
    symptomReport: {
      hasDiscomfort: false,
      checkupMotivation: 'Control',
      hasMedicalConsultation: false,
      noMedicalConsultationReason: 'Pendiente',
    },
  });
  assert.equal((await request(ref + '/' + a.referralId)).status, 'ENROLLED');
  assert.equal(
    (await request(ref + '/' + b.referralId)).status,
    'ALREADY_ENROLLED',
  );
  assert.equal(
    (
      await request(ref, {
        ...input,
        participant,
        externalReferralId: randomUUID(),
      })
    ).result,
    'ALREADY_ENROLLED',
  );
  console.log('enrollment passed');
}
const now = new Date(Date.now() - 5 * 3600000);
const report = await request(
  '/dashboard/indicators/monitoring?period=month&year=' +
    now.getUTCFullYear() +
    '&month=' +
    (now.getUTCMonth() + 1),
);
assert.ok(report.orientationCalls >= 1);
