// SCHOLI Robotics Lab: grade bands and curriculum mapping (data only, no DOM).
// Source: DepEd MATATAG EPP/TLE CG (Grades 4-10), dated August 2023. Summaries are paraphrased.
// Re-check against the current DepEd release before school-wide use.
export const BANDS = Object.freeze({
  beginner:     { grades: [1, 2], blocks: ['move', 'turn', 'sequence', 'light', 'sound'] },
  intermediate: { grades: [3, 4], blocks: ['move', 'turn', 'sequence', 'light', 'sound', 'repeat'] },
  advanced:     { grades: [5, 6], blocks: ['move', 'turn', 'sequence', 'light', 'sound', 'repeat', 'if', 'sensor', 'variable', 'operator'] },
});

// Grades 1-3 have no EPP subject in the guide, so those activities are supplementary.
export const COMPETENCIES = Object.freeze([
  { id: 'EPP4-Q1-10', grade: 4, summary: 'Make algorithms for everyday tasks', lab: 'Order robot steps for a daily chore' },
  { id: 'EPP4-Q1-11', grade: 4, summary: 'Make a basic process flowchart', lab: 'Flowchart a mission before building it' },
  { id: 'EPP5-Q1-9',  grade: 5, summary: 'Identify the block coding user interface', lab: 'Programming studio tour' },
  { id: 'EPP5-Q1-10', grade: 5, summary: 'Use events, motion, sound, looks and backdrop blocks', lab: 'Drive, light and sound missions in different arenas' },
  { id: 'TLE6-Q1-8',  grade: 6, summary: 'Use block codes (sensing, operators, variables) to create animations, games or digital stories', lab: 'Sensor-driven robot story or game' },
]);

export function bandFor(grade) {
  const found = Object.entries(BANDS).find(([, b]) => b.grades.includes(grade));
  if (!found) throw new RangeError('Grade must be a whole number from 1 to 6');
  return found[0];
}
export const competenciesFor = (grade) => (bandFor(grade), COMPETENCIES.filter((c) => c.grade === grade));
