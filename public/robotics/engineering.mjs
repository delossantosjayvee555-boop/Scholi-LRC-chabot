// Simplified classroom models: a wiring solver and design estimates. Not engineering-grade.
export const DEVICES = Object.freeze({
  battery: { name:'Battery', pins:['+','-'], at:[20,110] }, switch: { name:'Switch', pins:['A','B'], at:[140,20] },
  board: { name:'Controller', pins:['VCC','GND','IN','OUT'], at:[140,110] }, sensor: { name:'Sensor', pins:['VCC','GND','OUT'], at:[140,210] },
  motor: { name:'Motor', pins:['+','-'], at:[270,20] }, led: { name:'LED', pins:['+','-'], at:[270,110] },
});
export function solve(wires, closed = true) {
  const parent = new Map(), find = (x) => (parent.has(x) && parent.get(x) !== x ? find(parent.get(x)) : x);
  const join = (a, b) => parent.set(find(a), find(b));
  for (const [a, b] of wires) join(a, b);
  if (closed) join('switch.A', 'switch.B');
  const same = (a, b) => find(a) === find(b), P = 'battery.+', N = 'battery.-';
  const short = same(P, N);
  const fed = (d, hi = 'VCC', lo = 'GND') => !short && same(`${d}.${hi}`, P) && same(`${d}.${lo}`, N);
  const board = fed('board'), sensor = fed('sensor');
  const motor = fed('motor', '+', '-') ? 'forward' : !short && same('motor.+', N) && same('motor.-', P) ? 'backward' : 'off';
  const led = !short && same('led.-', N) && (same('led.+', P) || (board && same('led.+', 'board.OUT')));
  return { short, board, sensor, motor, led, reading: board && sensor && same('sensor.OUT', 'board.IN') };
}
const w = (s) => s.split(' ').map((x) => x.split('>'));
const POWER = 'battery.+>switch.A switch.B>board.VCC battery.->board.GND';
const DRIVE = POWER + ' switch.B>motor.+ battery.->motor.-';
export const JOBS = Object.freeze({
  'Free wiring': { start:[], goal:'Experiment with any connections.', done: () => false },
  'Repair: the motor is silent': { start: w(POWER + ' switch.B>motor.+'), goal:'Make the motor spin forward.', done: (r) => r.motor === 'forward' },
  'Repair: the motor runs backward': { start: w(POWER + ' switch.B>motor.- battery.->motor.+'), goal:'Make the motor spin forward.', done: (r) => r.motor === 'forward' },
  'Repair: short circuit': { start: w(DRIVE + ' switch.B>battery.-'), goal:'Remove the short, then spin the motor.', done: (r) => !r.short && r.motor === 'forward' },
  'Build: sensor to controller': { start: w(POWER), goal:'Power the sensor and send its signal to the controller.', done: (r) => r.reading },
  'Build: controlled light': { start: w(POWER), goal:'Light the LED from the controller output.', done: (r, wires) => r.led && !solve(wires.filter((x) => !x.includes('board.OUT'))).led },
});
const MASS = { body:300, head:150, eye:10, arm:120, leg:100, wheel:60, wing:80, propeller:30, motor:90, battery:200, board:40, sensor:30, light:10 };
const DRAW = { motor:2, board:0.5, sensor:0.2, light:0.1 };
export function estimate(parts) {
  const size = (p) => (p.sx ?? 1) * (p.sy ?? 1) * (p.sz ?? 1);
  const mass = parts.reduce((s, p) => s + MASS[p.type] * size(p), 0);
  const count = (t) => parts.filter((p) => p.type === t).length;
  const power = parts.reduce((s, p) => s + (DRAW[p.type] ?? 0), 0);
  const drive = Math.min(count('wheel'), count('motor'));
  const minutes = count('battery') && power ? Math.round(count('battery') * 120 / power) : 0;
  const speed = drive && count('battery') ? Math.round(Math.min(100, drive * 30000 / mass)) : 0;
  let stability = 'no parts yet';
  if (mass) {
    const height = parts.reduce((s, p) => s + p.y * MASS[p.type] * size(p), 0) / mass - Math.min(...parts.map((p) => p.y));
    const width = Math.max(...parts.map((p) => p.x)) - Math.min(...parts.map((p) => p.x));
    stability = width >= height * 1.5 ? 'steady' : width >= height * 0.8 ? 'may wobble' : 'likely to tip';
  }
  return { grams: Math.round(mass), minutes, speed, stability };
}
