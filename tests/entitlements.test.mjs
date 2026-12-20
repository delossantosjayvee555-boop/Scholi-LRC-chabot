import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveEntitlement,can,planFor,createInvite,verifyInvite,PLANS,FEATURES} from '../lib/entitlements.mjs';

const secret = 'x'.repeat(40);
test('unknown or missing plan falls back to free with a limit', () => {
  const e = resolveEntitlement({});
  assert.equal(e.plan, 'free'); assert.equal(e.dailyLimit, 30);
  assert.ok(can(e, 'chat')); assert.ok(!can(e, 'deep_research'));
});
test('expired subscription drops to free', () => {
  const e = resolveEntitlement({plan: 'campus', planUntil: 1000}, 2000);
  assert.equal(e.plan, 'free'); assert.equal(e.expired, true);
});
test('active school plan unlocks its features; per-account limit overrides plan', () => {
  const e = resolveEntitlement({plan: 'campus', planUntil: 5000, limit: 7}, 1000);
  assert.ok(can(e, 'librarian_dashboard')); assert.equal(e.dailyLimit, 7);
});
test('network plan covers every feature', () => {
  assert.deepEqual([...PLANS.network.features].sort(), Object.keys(FEATURES).sort());
});
test('planFor names the lowest plan with a feature', () => assert.equal(planFor('deep_research'), 'individual'));
test('invite round trip, expiry and tamper detection', () => {
  const t = createInvite({plan: 'starter', tenant: 'ssam', seats: 500, until: 9e12, secret, now: 0});
  assert.equal(verifyInvite(t, {secret, now: 1}).tenant, 'ssam');
  assert.equal(verifyInvite(t, {secret, now: 31 * 864e5}), null);
  const [b, m] = t.split('.');
  const forged = Buffer.from(JSON.stringify({v: 1, p: 'network', t: '', s: 0, e: 9e15, n: 'a'})).toString('base64url') + '.' + m;
  assert.equal(verifyInvite(forged, {secret, now: 1}), null);
  assert.equal(verifyInvite(t, {secret: 'y'.repeat(40), now: 1}), null);
});
test('weak secret is refused', () => assert.throws(() => createInvite({plan: 'free', secret: 'short'})));
import {effectiveRecord} from '../lib/entitlements.mjs';
test('school links require a school and a future subscription end', () => {
  assert.throws(() => createInvite({plan: 'campus', secret, now: 0}));
  assert.throws(() => createInvite({plan: 'campus', tenant: 'ssam', until: 0, secret, now: 5}));
  const t = createInvite({plan: 'campus', tenant: 'ssam', seats: 100, until: 9e12, secret, now: 0});
  assert.equal(verifyInvite(t, {secret, now: 1}).until, 9e12);
});
test('school membership ends with the subscription, then falls back to free', () => {
  const school = {plan: 'campus', until: 1000};
  const user = {tenant: 'ssam'};
  assert.equal(resolveEntitlement(effectiveRecord(user, school, 500), 500).plan, 'campus');
  assert.equal(resolveEntitlement(effectiveRecord(user, school, 1500), 1500).plan, 'free');
  assert.equal(resolveEntitlement(effectiveRecord(user, null, 500), 500).plan, 'free');
});

test('expiry discards paid and custom overrides at the exact boundary',()=>{
 const e=resolveEntitlement({plan:'individual',planUntil:5000,limit:99,features:['deep_research']},5000);
 assert.equal(e.dailyLimit,30);assert.equal(e.plan,'free');assert.equal(can(e,'deep_research'),false);
 assert.equal(resolveEntitlement({plan:'network',planUntil:'invalid'}).plan,'free');
 assert.equal(resolveEntitlement({plan:'__proto__'}).plan,'free');
});
test('school feature selections are restrictive rather than additive',()=>{
 const e=resolveEntitlement({plan:'campus',features:['chat']});
 assert.deepEqual(e.features,['chat']);assert.equal(can(e,'teacher_toolkit'),false);
 const retired=effectiveRecord({tenant:'ssam',plan:'network',limit:1000},{plan:'campus',until:1},1);
 assert.equal(resolveEntitlement(retired,1).dailyLimit,30);
});
