/**
 * Channels the Scholi librarian can start curating from. Links are YouTube channel searches, which always resolve.
 * No video is pre-approved here: every video a learner sees was added and approved by the librarian.
 */
const yt = (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&sp=EgIQAg%253D%253D';
const C = (name, about, subjects, grades, lang) => ({ name, about, subjects, grades, lang, url: yt(name) });
export const CHANNELS = [
  C('Knowledge Channel', 'Philippine educational TV: DepEd-aligned lessons, kapwa-based stories.', ['Science', 'Mathematics', 'English', 'Filipino', 'Araling Panlipunan', 'GMRC / Values'], '1-6', 'fil'),
  C('iQuestion PH', 'Philippine science and everyday-question explainers.', ['Science', 'STEM / Robotics'], '4-6', 'fil'),
  C('DepEd TV', 'Official Department of Education lessons and learning episodes.', ['English', 'Filipino', 'Mathematics', 'Science', 'Araling Panlipunan'], '1-6', 'fil'),
  C('Khan Academy', 'Free lessons in math and more; also Khan Academy Kids.', ['Mathematics', 'Science', 'Computer'], '1-6', 'en'),
  C('Math Antics', 'Clear, friendly math tutorials: fractions, decimals, geometry.', ['Mathematics'], '3-6', 'en'),
  C('SciShow Kids', 'Short science videos for curious children.', ['Science', 'STEM / Robotics'], '1-4', 'en'),
  C('National Geographic Kids', 'Animals, places and science for children.', ['Science', 'Araling Panlipunan'], '1-6', 'en'),
  C('TED-Ed', 'Animated lessons; best for Grades 5-6 and enrichment.', ['Science', 'English', 'Research'], '5-6', 'en'),
  C('Storyline Online', 'Actors read children\'s picture books aloud.', ['Stories & Read-Aloud', 'English', 'GMRC / Values'], '1-4', 'en'),
  C('Crash Course Kids', 'Science lessons for upper grade school.', ['Science'], '3-6', 'en'),
  C('Code.org', 'Computer science, coding and online safety for children.', ['Computer', 'STEM / Robotics'], '1-6', 'en'),
  C('NASA', 'Space and Earth science from the agency itself.', ['Science', 'STEM / Robotics'], '4-6', 'en'),
];

/**
 * Videos the librarian (Claude, on the school's behalf) checked and approved before launch. They are loaded once,
 * the first time the library is saved; after that the stored copy is the truth, so hiding or removing one sticks.
 */
export const SEED_VIDEOS = [
  { id: 'I1u3pM9g9o8', title: 'What Are Fractions?', channel: 'Math Antics', about: 'Introduces key concepts for understanding fractions.',
    subject: 'Mathematics', gradeMin: 3, gradeMax: 5, lang: 'en', kind: 'lesson', audience: 'learner', status: 'approved',
    keywords: ['fractions', 'fraction', 'numerator', 'denominator', 'parts of a whole'],
    objectives: ['Understand the key ideas behind fractions'], tags: ['Mathematics', 'Fractions'] },
];
