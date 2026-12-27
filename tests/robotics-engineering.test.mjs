import test from 'node:test';
import assert from 'node:assert/strict';
import { JOBS, solve, estimate } from '../public/robotics/engineering.mjs';
import { TEMPLATES } from '../public/robotics/design.mjs';

const fix = { 'Repair: the motor is silent':[[], ['battery.->motor.-']], 'Repair: the motor runs backward':[['switch.B>motor.-','battery.->motor.+'], ['switch.B>motor.+','battery.->motor.-']], 'Repair: short circuit':[['switch.B>battery.-'], []],
  'Build: sensor to controller':[[], ['switch.B>sensor.VCC','battery.->sensor.GND','sensor.OUT>board.IN']], 'Build: controlled light':[[], ['board.OUT>led.+','battery.->led.-']] };
test('robotics: every job starts unsolved and has a working solution', () => {
  for (const [name, [drop, add]] of Object.entries(fix)) {
    const job = JOBS[name], wires = [...job.start.filter((x) => !drop.includes(x.join('>'))), ...add.map((x) => x.split('>'))];
    assert.equal(job.done(solve(job.start), job.start), false, name);
    assert.equal(job.done(solve(wires), wires), true, name);
  }
});
test('robotics: an open switch stops the motor', () => {
  const wires = [['battery.+','switch.A'],['switch.B','motor.+'],['motor.-','battery.-']];
  assert.equal(solve(wires, false).motor, 'off');
  assert.equal(solve(wires, true).motor, 'forward');
});
test('robotics: a heavier design is slower', () => {
  const rover = TEMPLATES['Land rover'](), heavy = rover.map((p) => p.type === 'body' ? { ...p, sx: 2.5 } : p);
  assert.ok(estimate(heavy).speed < estimate(rover).speed);
  assert.equal(estimate([]).minutes, 0);
});
