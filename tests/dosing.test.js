import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterSet, suggestReps, weekCount, isCompleted } from '../src/dosing.js';
import { exercises } from '../src/exercises.js';
import { buildReport } from '../src/report.js';

const ex = (id) => exercises.find((e) => e.id === id);
const sess = (t, id, feelings) => ({
  startedAt: t, endedAt: t + 1, check: { pain: 3, foot: 4, radiation: 'likt' },
  exercises: [{ id, sets: feelings.map((f) => ({ parts: [{ reps: 14 }], feeling: f })) }],
});

test('verre før siste vanlige set → foreslå stopp', () => {
  assert.equal(afterSet(ex('benloft'), 1, 'verre'), 'stop');
});
test('verre på set 2 → ferdig (ingen 3. set)', () => {
  assert.equal(afterSet(ex('benloft'), 2, 'verre'), 'done');
});
test('likt/bedre etter set 2 → spør om 3. set når dosering tillater', () => {
  assert.equal(afterSet(ex('benloft'), 2, 'likt'), 'extraSet');
  assert.equal(afterSet(ex('benloft'), 2, 'bedre'), 'extraSet');
});
test('ingen 3. set når maks er 2', () => {
  assert.equal(afterSet(ex('sideplanke'), 2, 'bedre'), 'done');
  assert.equal(afterSet(ex('svai'), 2, 'bedre'), 'done');
});
test('etter set 3 → ferdig', () => {
  assert.equal(afterSet(ex('taloft'), 3, 'bedre'), 'done');
});
test('set 1 likt → neste set', () => {
  assert.equal(afterSet(ex('taloft'), 1, 'likt'), 'next');
});

test('reps: foreslå maks bare etter to økter med bare «bedre»', () => {
  const e = ex('benloft');
  assert.equal(suggestReps(e, []), null);
  assert.equal(suggestReps(e, [sess(1, 'benloft', ['bedre', 'bedre'])]), null);
  assert.equal(suggestReps(e, [sess(1, 'benloft', ['bedre', 'bedre']), sess(2, 'benloft', ['bedre', 'bedre'])]), 16);
  assert.equal(suggestReps(e, [sess(1, 'benloft', ['bedre', 'bedre']), sess(2, 'benloft', ['bedre', 'likt'])]), null);
  // Bare de to siste teller
  assert.equal(suggestReps(e, [sess(1, 'benloft', ['verre']), sess(2, 'benloft', ['bedre']), sess(3, 'benloft', ['bedre'])]), 16);
});
test('reps: ingen forslag når min = maks', () => {
  assert.equal(suggestReps(ex('svai'), [sess(1, 'svai', ['bedre']), sess(2, 'svai', ['bedre'])]), null);
});

test('ukemål teller maks én økt per dag, og ikke røde flagg', () => {
  const now = new Date(2026, 11, 17, 20); // torsdag
  const mon = new Date(2026, 11, 14, 9).getTime();
  const tue = new Date(2026, 11, 15, 9).getTime();
  const lastWeek = new Date(2026, 11, 10, 9).getTime();
  const list = [sess(mon, 'svai', ['likt']), sess(mon + 3600e3, 'svai', ['likt']), sess(tue, 'svai', ['likt']),
    sess(lastWeek, 'svai', ['likt']), { ...sess(tue, 'svai', ['likt']), redFlag: 'numbness' }];
  assert.equal(weekCount(list, now), 2);
});
test('økt uten fullførte øvelser teller ikke', () => {
  assert.equal(isCompleted({ startedAt: 1, endedAt: 2, exercises: [{ id: 'svai', skipped: true, sets: [] }] }), false);
});

test('rapport inneholder nøkkeltall', () => {
  const now = Date.now();
  const txt = buildReport([sess(now - 864e5, 'benloft', ['bedre', 'verre'])], [{ date: now, text: 'Test' }], 2, now);
  assert.match(txt, /Økter fullført: 1/);
  assert.match(txt, /Sideliggende benløft: 1 gang,/);
  assert.match(txt, /Test/);
});
