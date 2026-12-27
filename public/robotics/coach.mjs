// Phases 8 and 11: objectives, hints and rule-based feedback. No AI or network.
export const LEARN = Object.freeze({
  ridge: {goal:'Climb to the pass.', hints:['Head east along the ridge.', 'Compare the cost with legs and wheels.']},
  reef: {goal:'Steer through the reef.', hints:['Watch the current.', 'Try two moves east.']},
  pet: {goal:'Move the pet to its friend.', hints:['Count the squares.', 'Add Move twice, then try Beep.']},
  sort: {goal:'Sort the two loads before parking.', hints:['Use the arm on both green squares.', 'Move once and use the tool. Repeat, then park.']},
  first:  { goal: 'Put steps in order.', hints: ['Count the squares to the yellow spot.', 'Use one Move for each square.'] },
  corner: { goal: 'Combine moving and turning.', hints: ['A wall blocks the straight path.', 'Go part of the way, turn right, then move.'] },
  loop:   { goal: 'Shorten a program with a loop.', hints: ['Which step happens again and again?', 'Put Move inside a Repeat block.'] },
  ocean:  { goal: 'See how a current changes a path.', hints: ['Run it once and watch the drift.', 'The current moves you south while you head east.'] },
  sky:    { goal: 'Plan a route that allows for wind.', hints: ['The wind pushes east.', 'Try going south first, then east.'] },
  rescue: { goal: 'Make decisions with a sensor.', hints: ['Use If with “blocked ahead?”.', 'Turn right only when the way is blocked.'] },
  maze:   { goal: 'Plan a route before building it.', hints: ['Trace the path with your finger.', 'Turn right first and go down.'] },
  space:  { goal: 'Compare movement when grip is low.', hints: ['Watch how the rover slides.', 'Change one thing and compare.'] },
  farm:   { goal: 'Repeat an action at different places.', hints: ['Stop on a marker, then use your tool.', 'The first plant is one square ahead.'] },
  home:   { goal: 'Break a chore into steps.', hints: ['Go to the toy first.', 'Use the tool before you turn toward the goal.'] },
  city:   { goal: 'Collect data on the way to a goal.', hints: ['Go around the buildings.', 'Use your tool on the green marker.'] },
});
export function feedback(r, tries) {
  if (r.passed) return tries > 1 ? `You solved it on try ${tries}. Can you use fewer blocks?` : 'Solved on the first try. Can you explain how it works?';
  if (r.stopped && r.energy === 0) return 'Out of energy. Shorten your route or add a battery.';
  if (r.stopped) return 'A loop keeps going. Check how it can end.';
  if (r.bumps) return 'Your robot bumped into something. Step through and watch the block just before the bump.';
  if (r.left) return `Still to do: ${r.left} marker(s). Stop on each one and use your tool.`;
  if (r.missing) return `The goal needs ${r.missing}.`;
  return tries > 2 ? 'Press Hint, then change only one block and test again.' : 'Press Step and find where the path first goes wrong.';
}
