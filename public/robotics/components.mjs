// Reusable component library (data and assembly rules). pos = place on the demo robot.
const c = (id, name, pos, needs, what, does) => Object.freeze({ id, name, pos, needs, what, does });
export const PARTS = Object.freeze([
  c('chassis', 'Chassis', [0,0,0], [], 'The frame of the robot.', 'It holds the other parts in place.'),
  c('battery', 'Battery', [0,-0.25,-0.7], ['chassis'], 'A store of energy.', 'It gives electric power to the robot.'),
  c('board', 'Microcontroller', [0,0.15,0.6], ['chassis','battery'], 'A very small computer on a board.', 'It follows your program and tells parts what to do.'),
  c('motorL', 'Left motor', [-0.95,-0.45,0], ['chassis'], 'A machine that uses electricity to spin.', 'It turns the left wheel.'),
  c('motorR', 'Right motor', [0.95,-0.45,0], ['chassis'], 'A machine that uses electricity to spin.', 'It turns the right wheel.'),
  c('wheelL', 'Left wheel', [-1.4,-0.45,0], ['motorL'], 'A round part that rolls.', 'It moves the left side of the robot.'),
  c('wheelR', 'Right wheel', [1.4,-0.45,0], ['motorR'], 'A round part that rolls.', 'It moves the right side of the robot.'),
  c('gears', 'Gears', [0,-0.85,0.6], ['chassis'], 'Wheels with teeth that fit together.', 'They pass motion on. A gear with half as many teeth turns twice as fast, the opposite way.'),
  c('sensor', 'Distance sensor', [0,0.95,0.35], ['chassis','board'], 'A part that notices things around the robot.', 'It measures how near an object is and tells the microcontroller.'),
  c('arm', 'Mechanical arm', [1.05,0.55,0], ['chassis'], 'Links joined by a moving joint.', 'It reaches, lifts and places objects.'),
  c('propeller', 'Propeller', [0,1.6,-0.2], ['chassis'], 'Angled blades on a spinning shaft.', 'It pushes air or water to make thrust.'),
]);
export const byId = (id) => PARTS.find((p) => p.id === id);
/** Why a part cannot be added or removed right now; empty string when it can. */
export function blocker(id, fitted) {
  if (fitted.has(id)) {
    const on = PARTS.filter((p) => fitted.has(p.id) && p.needs.includes(id));
    return on.length ? `Remove first: ${on.map((p) => p.name).join(', ')}.` : '';
  }
  const missing = byId(id).needs.filter((n) => !fitted.has(n));
  return missing.length ? `Add first: ${missing.map((n) => byId(n).name).join(', ')}.` : '';
}
export const gearSpeed = (driverSpeed, driverTeeth, drivenTeeth) => -driverSpeed * driverTeeth / drivenTeeth;
