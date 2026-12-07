const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');

const {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} = require('@firebase/rules-unit-testing');
const { clearFirestoreCollections } = require('./test_environment');

const projectId = 'demo-lanske-rules';
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
  });
});

beforeEach(async () => {
  await clearFirestoreCollections(testEnv);
});

after(async () => {
  if (testEnv != null) {
    await testEnv.cleanup();
  }
});

function anonymousDb(uid) {
  return testEnv
    .authenticatedContext(uid, {
      provider_id: 'anonymous',
      firebase: {
        sign_in_provider: 'anonymous',
        identities: {},
      },
    })
    .firestore();
}

function registeredDb(uid, customClaims = {}) {
  const email = `${uid}@example.test`;
  return testEnv
    .authenticatedContext(uid, {
      ...customClaims,
      email,
      email_verified: true,
      firebase: {
        sign_in_provider: 'password',
        identities: { email: [email] },
      },
    })
    .firestore();
}

function writeOrigin(tag = 'initial') {
  return {
    environment: 'local',
    host: `${tag}.example.test`,
    firebaseProjectId: projectId,
    appVersion: '0.2.0',
  };
}

function createdProvenance() {
  const origin = writeOrigin();
  return {
    createdFrom: { ...origin },
    lastWrittenFrom: { ...origin },
  };
}

function eventData(publicId, ownerUid) {
  const now = '2026-09-27T00:00:00.000Z';
  const eventId = `event-${publicId}`;
  return {
    schemaVersion: 2,
    event: {
      id: eventId,
      publicId,
      ownerUid,
      title: 'Event',
      memo: '',
      eventDate: null,
      startTime: null,
      endTime: null,
      location: null,
      courtCount: 1,
      sourceType: 'manual',
      sourceUrl: null,
      status: 'draft',
      currentGeneratedScheduleId: null,
      adoptedGeneratedScheduleId: null,
      adoptedAt: null,
      visibility: 'unlisted',
      visibleUntilRoundNo: null,
      statisticsEligible: false,
      expiresAt: '2026-10-07T00:00:00.000Z',
      revision: 1,
      createdAt: now,
      updatedAt: now,
    },
    players: [
      {
        id: 'player-1',
        eventId,
        initialDisplayName: 'Player 1',
        displayName: 'Player 1',
        orderNo: 1,
        status: 'active',
        sourceText: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    share: {
      publicId,
      eventId,
      createdAt: now,
      updatedAt: now,
    },
    importRecord: null,
    revisions: {
      display: 1,
      courtSettings: 1,
    },
    courtSettings: [
      {
        courtNumber: 1,
        displayLabel: '1',
      },
    ],
    provenance: createdProvenance(),
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function setUpdatedProvenance(data, tag) {
  const previous = data.provenance;
  data.provenance = previous == null
    ? { lastWrittenFrom: writeOrigin(tag) }
    : {
        ...previous,
        lastWrittenFrom: writeOrigin(tag),
      };
}

function displayUpdate(current, title = 'Updated Event') {
  const next = clone(current);
  next.event.title = title;
  next.event.memo = 'Updated memo';
  next.event.revision += 1;
  next.event.updatedAt = '2026-09-27T00:01:00.000Z';
  next.players[0].displayName = 'Updated Player';
  next.players[0].updatedAt = next.event.updatedAt;
  next.revisions.display += 1;
  setUpdatedProvenance(next, 'display');
  return next;
}

function courtUpdate(current, label = 'A') {
  const next = clone(current);
  next.event.revision += 1;
  next.event.updatedAt = '2026-09-27T00:02:00.000Z';
  next.revisions.courtSettings += 1;
  next.courtSettings[0].displayLabel = label;
  setUpdatedProvenance(next, 'court');
  return next;
}

function promoteOperationalMetadata(next, current) {
  next.schemaVersion = 2;
  if (current.revisions == null) {
    next.revisions = {
      display: current.event.revision,
      courtSettings: current.event.revision,
    };
  }
}

function generateUpdate(current, generatedScheduleId = 'generated-1') {
  const next = clone(current);
  promoteOperationalMetadata(next, current);
  next.event.status = 'generated';
  next.event.currentGeneratedScheduleId = generatedScheduleId;
  next.event.revision = current.event.revision + 1;
  next.event.updatedAt = '2026-09-27T00:03:00.000Z';
  setUpdatedProvenance(next, 'generate');
  return next;
}

function adoptUpdate(current, { statisticsEligible } = {}) {
  const next = clone(current);
  promoteOperationalMetadata(next, current);
  const generatedScheduleId = current.event.currentGeneratedScheduleId;
  next.event.status = 'adopted';
  next.event.currentGeneratedScheduleId = generatedScheduleId;
  next.event.adoptedGeneratedScheduleId = generatedScheduleId;
  next.event.adoptedAt = '2026-09-27T00:04:00.000Z';
  if (statisticsEligible !== undefined) {
    next.event.statisticsEligible = statisticsEligible;
  }
  next.event.revision = current.event.revision + 1;
  next.event.updatedAt = next.event.adoptedAt;
  setUpdatedProvenance(next, 'adopt');
  return next;
}

async function seedWithoutRules(path, data) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await context.firestore().doc(path).set(data);
  });
}

function legacyEventData(publicId) {
  const data = eventData(publicId, 'legacy-owner-placeholder');
  data.schemaVersion = 1;
  delete data.event.ownerUid;
  delete data.event.statisticsEligible;
  delete data.revisions;
  delete data.provenance;
  return data;
}

function progressData(generatedScheduleId) {
  return {
    schema_version: 1,
    schedule_type: 'doubles',
    generated_schedule_id: generatedScheduleId,
    total_match_count: 10,
    completed_match_count: 0,
    in_progress_match_count: 0,
    created_at: '2026-09-27T00:10:00.000Z',
    updated_at: '2026-09-27T00:10:00.000Z',
    revision: 1,
    provenance: createdProvenance(),
  };
}

function matchData(generatedScheduleId) {
  return {
    schema_version: 1,
    schedule_type: 'doubles',
    generated_schedule_id: generatedScheduleId,
    round_no: 1,
    court_no: 1,
    match_no: 1,
    status: 'scheduled',
    result: null,
    note: '',
    started_at: null,
    finished_at: null,
    created_at: '2026-09-27T00:10:00.000Z',
    updated_at: '2026-09-27T00:10:00.000Z',
    revision: 1,
    provenance: createdProvenance(),
  };
}

test('event create requires authenticated UID to match ownerUid', async () => {
  const alice = anonymousDb('alice');
  await assertSucceeds(
    alice.doc('events/PUBLIC01').set(eventData('PUBLIC01', 'alice')),
  );

  const unauthenticated = testEnv.unauthenticatedContext().firestore();
  await assertFails(
    unauthenticated
      .doc('events/PUBLIC02')
      .set(eventData('PUBLIC02', 'alice')),
  );

  await assertFails(
    alice.doc('events/PUBLIC03').set(eventData('PUBLIC03', 'bob')),
  );

  const eligibleAtCreate = eventData('PUBLIC04', 'alice');
  eligibleAtCreate.event.statisticsEligible = true;
  await assertFails(
    alice.doc('events/PUBLIC04').set(eligibleAtCreate),
  );

  const legacyCreate = eventData('PUBLIC05', 'alice');
  delete legacyCreate.event.statisticsEligible;
  await assertSucceeds(
    alice.doc('events/PUBLIC05').set(legacyCreate),
  );
});

test('known public ID is readable while collection queries are owner-scoped', async () => {
  const alice = anonymousDb('alice');
  const bob = anonymousDb('bob');
  await assertSucceeds(
    alice.doc('events/ALICE001').set(eventData('ALICE001', 'alice')),
  );
  await assertSucceeds(
    bob.doc('events/BOB00001').set(eventData('BOB00001', 'bob')),
  );

  const unauthenticated = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(unauthenticated.doc('events/ALICE001').get());
  await assertFails(unauthenticated.collection('events').get());

  const owned = await assertSucceeds(
    alice
      .collection('events')
      .where('event.ownerUid', '==', 'alice')
      .get(),
  );
  assert.equal(owned.docs.length, 1);
  assert.equal(owned.docs[0].id, 'ALICE001');

  await assertFails(alice.collection('events').get());
  await assertFails(
    alice
      .collection('events')
      .where('event.ownerUid', '==', 'bob')
      .get(),
  );

  const admin = registeredDb('admin-user', { admin: true });
  await assertSucceeds(admin.doc('events/ALICE001').get());
  await assertFails(
    admin
      .collection('events')
      .where('event.ownerUid', '==', 'alice')
      .get(),
  );
});

test('only owner can update display and court settings', async () => {
  const alice = anonymousDb('alice');
  const bob = anonymousDb('bob');
  const eventRef = alice.doc('events/PUBLIC01');
  await assertSucceeds(eventRef.set(eventData('PUBLIC01', 'alice')));

  const created = (await eventRef.get()).data();
  const displayed = displayUpdate(created);
  await assertSucceeds(eventRef.set(displayed));

  const afterDisplay = (await eventRef.get()).data();
  await assertFails(
    bob.doc('events/PUBLIC01').set(displayUpdate(afterDisplay, 'Bob edit')),
  );

  const admin = registeredDb('admin-user', { admin: true });
  await assertFails(
    admin.doc('events/PUBLIC01').set(displayUpdate(afterDisplay, 'Admin edit')),
  );

  const courted = courtUpdate(afterDisplay);
  await assertSucceeds(eventRef.set(courted));

  const afterCourt = (await eventRef.get()).data();
  await assertFails(
    bob.doc('events/PUBLIC01').set(courtUpdate(afterCourt, 'B')),
  );
});

test('ownerUid and provenance createdFrom remain immutable', async () => {
  const alice = anonymousDb('alice');
  const eventRef = alice.doc('events/PUBLIC01');
  await assertSucceeds(eventRef.set(eventData('PUBLIC01', 'alice')));

  const created = (await eventRef.get()).data();

  const ownerChanged = displayUpdate(created);
  ownerChanged.event.ownerUid = 'bob';
  await assertFails(eventRef.set(ownerChanged));

  const provenanceChanged = displayUpdate(created);
  provenanceChanged.provenance.createdFrom = writeOrigin('forged');
  await assertFails(eventRef.set(provenanceChanged));
});

test('shared user can regenerate and adopt without structural edit permission', async () => {
  const alice = anonymousDb('alice');
  const eventRef = alice.doc('events/PUBLIC01');
  await assertSucceeds(eventRef.set(eventData('PUBLIC01', 'alice')));

  const shared = testEnv.unauthenticatedContext().firestore();
  const sharedRef = shared.doc('events/PUBLIC01');
  const created = (await sharedRef.get()).data();

  const generated = generateUpdate(created);
  await assertSucceeds(sharedRef.set(generated));

  const afterGenerate = (await sharedRef.get()).data();
  const forgedDisplay = generateUpdate(afterGenerate, 'generated-2');
  forgedDisplay.event.title = 'Shared structural edit';
  await assertFails(sharedRef.set(forgedDisplay));

  const forgedOwner = generateUpdate(afterGenerate, 'generated-2');
  forgedOwner.event.ownerUid = 'shared-user';
  await assertFails(sharedRef.set(forgedOwner));

  const forgedEligible = adoptUpdate(afterGenerate, {
    statisticsEligible: true,
  });
  await assertFails(sharedRef.set(forgedEligible));

  const adopted = adoptUpdate(afterGenerate);
  await assertSucceeds(sharedRef.set(adopted));
});

test('owner can promote statistics eligibility only as part of adopt', async () => {
  const alice = anonymousDb('alice');
  const eventRef = alice.doc('events/PUBLIC04');
  await assertSucceeds(eventRef.set(eventData('PUBLIC04', 'alice')));

  const created = (await eventRef.get()).data();
  const generated = generateUpdate(created);
  await assertSucceeds(eventRef.set(generated));

  const afterGenerate = (await eventRef.get()).data();
  const promoted = adoptUpdate(afterGenerate, {
    statisticsEligible: true,
  });
  await assertSucceeds(eventRef.set(promoted));

  const stored = (await eventRef.get()).data();
  assert.equal(stored.event.statisticsEligible, true);
});

test('owner cannot promote statistics eligibility through display update', async () => {
  const alice = anonymousDb('alice');
  const eventRef = alice.doc('events/PUBLIC06');
  await assertSucceeds(eventRef.set(eventData('PUBLIC06', 'alice')));

  const created = (await eventRef.get()).data();
  const forged = displayUpdate(created);
  forged.event.statisticsEligible = true;
  await assertFails(eventRef.set(forged));
});

test('legacy event keeps shared operations but cannot gain owner edits', async () => {
  const publicId = 'LEGACY01';
  await seedWithoutRules(
    `events/${publicId}`,
    legacyEventData(publicId),
  );

  const shared = testEnv.unauthenticatedContext().firestore();
  const sharedRef = shared.doc(`events/${publicId}`);
  const legacy = (await sharedRef.get()).data();

  const structuralEdit = clone(legacy);
  structuralEdit.event.title = 'Legacy structural edit';
  structuralEdit.event.revision += 1;
  structuralEdit.event.updatedAt = '2026-09-27T00:01:00.000Z';
  setUpdatedProvenance(structuralEdit, 'legacy-structural');

  await assertFails(
    anonymousDb('alice')
      .doc(`events/${publicId}`)
      .set(structuralEdit),
  );

  await assertSucceeds(sharedRef.set(generateUpdate(legacy)));

  const promoted = (await sharedRef.get()).data();
  assert.equal(promoted.schemaVersion, 2);
  assert.equal(promoted.event.ownerUid, undefined);
  assert.equal(promoted.event.statisticsEligible, undefined);
  assert.deepEqual(promoted.revisions, {
    display: 1,
    courtSettings: 1,
  });

  await assertSucceeds(sharedRef.set(adoptUpdate(promoted)));
  const adopted = (await sharedRef.get()).data();
  assert.equal(adopted.event.statisticsEligible, undefined);
});

test('shared progress and match writes preserve identity fields', async () => {
  const alice = anonymousDb('alice');
  await assertSucceeds(
    alice.doc('events/PUBLIC01').set(eventData('PUBLIC01', 'alice')),
  );

  const shared = testEnv.unauthenticatedContext().firestore();
  const progressRef = shared.doc(
    'events/PUBLIC01/schedule_progress/generated-1',
  );
  await assertSucceeds(progressRef.set(progressData('generated-1')));

  const invalidProgress = progressData('wrong-generated-id');
  await assertFails(
    shared
      .doc('events/PUBLIC01/schedule_progress/generated-2')
      .set(invalidProgress),
  );

  const progress = (await progressRef.get()).data();
  const nextProgress = clone(progress);
  nextProgress.in_progress_match_count = 1;
  nextProgress.updated_at = '2026-09-27T00:11:00.000Z';
  nextProgress.revision += 1;
  setUpdatedProvenance(nextProgress, 'progress');
  await assertSucceeds(progressRef.set(nextProgress));

  const changedTotal = clone(nextProgress);
  changedTotal.total_match_count = 11;
  changedTotal.revision += 1;
  changedTotal.updated_at = '2026-09-27T00:12:00.000Z';
  setUpdatedProvenance(changedTotal, 'progress-total');
  await assertFails(progressRef.set(changedTotal));

  const matchRef = shared.doc(
    'events/PUBLIC01/schedule_progress/generated-1/matches/r1_c1',
  );
  await assertSucceeds(matchRef.set(matchData('generated-1')));

  const match = (await matchRef.get()).data();
  const nextMatch = clone(match);
  nextMatch.status = 'in_progress';
  nextMatch.note = 'playing';
  nextMatch.started_at = '2026-09-27T00:13:00.000Z';
  nextMatch.updated_at = nextMatch.started_at;
  nextMatch.revision += 1;
  setUpdatedProvenance(nextMatch, 'match');
  await assertSucceeds(matchRef.set(nextMatch));

  const forgedIdentity = clone(nextMatch);
  forgedIdentity.round_no = 2;
  forgedIdentity.revision += 1;
  forgedIdentity.updated_at = '2026-09-27T00:14:00.000Z';
  setUpdatedProvenance(forgedIdentity, 'match-forged');
  await assertFails(matchRef.set(forgedIdentity));
});

function teamData(shareId = 'TEAM0001') {
  return {
    schema_version: 1,
    share_id: shareId,
    status: 'active',
    schedule_type: 'team',
    created_at: '2026-10-27T00:00:00.000Z',
    updated_at: '2026-10-27T00:00:00.000Z',
    setup: {
      concurrent_match_count: 1,
      participant_count: 4,
      preferred_team_size: 2,
      teams_per_match: 2,
      round_count: 1,
    },
    display: {
      event_title: 'Team event',
      team_names: { '1': 'Team A', '2': 'Team B' },
      member_names: { '1': 'Player A' },
      memo: '',
    },
    snapshot: {
      schedule_type: 'team',
      generated_schedule_id: 'generated-team-1',
      rounds: [],
    },
    scores: {},
    provenance: createdProvenance(),
  };
}

function teamProgressData(generatedScheduleId = 'generated-team-1') {
  const data = progressData(generatedScheduleId);
  data.schedule_type = 'team';
  return data;
}

function teamMatchData(generatedScheduleId = 'generated-team-1') {
  const data = matchData(generatedScheduleId);
  data.schedule_type = 'team';
  return data;
}

test('team share creation is schema checked and listing is denied', async () => {
  const shared = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(shared.doc('team_schedules/TEAM0001').set(teamData()));
  await assertSucceeds(shared.doc('team_schedules/TEAM0001').get());
  await assertFails(shared.collection('team_schedules').get());
  await assertFails(shared.doc('team_schedules/BAD').set(teamData('BAD')));
  await assertFails(shared.doc('team_schedules/TEAM0002').set({ title: 'forged' }));
  const invalid = teamData('TEAM0003');
  invalid.snapshot = { schedule_type: 'doubles' };
  await assertFails(shared.doc('team_schedules/TEAM0003').set(invalid));
});

test('team shared edits keep schedule structure immutable', async () => {
  const shared = testEnv.unauthenticatedContext().firestore();
  const ref = shared.doc('team_schedules/TEAM0001');
  await assertSucceeds(ref.set(teamData()));
  const updated = (await ref.get()).data();
  updated.display.event_title = 'Updated event';
  updated.scores = { r1: { winner: 1 } };
  updated.updated_at = '2026-10-27T00:10:00.000Z';
  updated.provenance.lastWrittenFrom = writeOrigin('team-update');
  await assertSucceeds(ref.set(updated));

  const tampered = (await ref.get()).data();
  tampered.setup.participant_count = 500;
  tampered.provenance.lastWrittenFrom = writeOrigin('tamper');
  await assertFails(ref.set(tampered));

  const forged = (await ref.get()).data();
  forged.snapshot.rounds = [{ malicious: true }];
  forged.provenance.lastWrittenFrom = writeOrigin('tamper-snapshot');
  await assertFails(ref.set(forged));

  await assertFails(shared.doc('team_schedules/TEAM0001').delete());
});

test('team progress requires parent and validates identities and revisions', async () => {
  const shared = testEnv.unauthenticatedContext().firestore();
  const missing = shared.doc(
    'team_schedules/TEAM9999/schedule_progress/generated-team-1',
  );
  await assertFails(missing.set(teamProgressData()));

  await assertSucceeds(shared.doc('team_schedules/TEAM0001').set(teamData()));
  const progressRef = shared.doc(
    'team_schedules/TEAM0001/schedule_progress/generated-team-1',
  );
  await assertSucceeds(progressRef.set(teamProgressData()));
  const wrong = teamProgressData('generated-team-1');
  await assertFails(shared.doc(
    'team_schedules/TEAM0001/schedule_progress/generated-team-2',
  ).set(wrong));

  // A self-consistent progress document still cannot target a different
  // generated schedule from the one saved in the parent team share.
  await assertFails(shared.doc(
    'team_schedules/TEAM0001/schedule_progress/generated-team-2',
  ).set(teamProgressData('generated-team-2')));
  await assertFails(shared.doc(
    'team_schedules/TEAM0001/schedule_progress/generated-team-2/matches/r1_c1',
  ).set(teamMatchData('generated-team-2')));
  const progress = (await progressRef.get()).data();
  progress.completed_match_count = 1;
  progress.revision = 2;
  progress.provenance.lastWrittenFrom = writeOrigin('progress-update');
  await assertSucceeds(progressRef.set(progress));

  const tampered = (await progressRef.get()).data();
  tampered.total_match_count = 100;
  tampered.revision = 3;
  tampered.provenance.lastWrittenFrom = writeOrigin('tamper');
  await assertFails(progressRef.set(tampered));

  const matchRef = shared.doc(
    'team_schedules/TEAM0001/schedule_progress/generated-team-1/matches/r1_c1',
  );
  await assertSucceeds(matchRef.set(teamMatchData()));
  const match = (await matchRef.get()).data();
  match.status = 'completed';
  match.revision = 2;
  match.provenance.lastWrittenFrom = writeOrigin('match-update');
  await assertSucceeds(matchRef.set(match));

  const forgedMatch = (await matchRef.get()).data();
  forgedMatch.round_no = 9;
  forgedMatch.revision = 3;
  forgedMatch.provenance.lastWrittenFrom = writeOrigin('tamper');
  await assertFails(matchRef.set(forgedMatch));
});
