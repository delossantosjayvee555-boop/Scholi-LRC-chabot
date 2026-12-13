/**
 * Channels the Scholi librarian can start curating from. Links are YouTube channel searches, which always resolve.
 * Channel suggestions do not automatically approve uploads. Only individual vetted IDs are seeded.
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
 * Librarian-authorized selections from the curated starter list. They are loaded once,
 * the first time the library is saved; after that the stored copy is the truth, so hiding or removing one sticks.
 */
export const SEED_VIDEOS = [
  { id: 'I1u3pM9g9o8', title: 'What Are Fractions?', channel: 'Math Antics', about: 'Introduces key concepts for understanding fractions.',
    subject: 'Mathematics', gradeMin: 3, gradeMax: 5, lang: 'en', kind: 'lesson', audience: 'learner', status: 'approved',
    keywords: ['fractions', 'fraction', 'numerator', 'denominator', 'parts of a whole'],
    objectives: ['Understand the key ideas behind fractions'], tags: ['Mathematics', 'Fractions'] },
  // Starter items 2 and 3, plus matched lessons for topics 6 and 14.
  { id: 'xJBmbfs0R6M', title: 'Order of Operations - MDAS | MathDali | Grade 4 Math', channel: 'Knowledge Channel',
    subject: 'Mathematics', gradeMin: 4, gradeMax: 4, lang: 'fil', kind: 'lesson', audience: 'learner', status: 'approved',
    about: 'Practice the order of operations with MathDali.', keywords: ['MDAS', 'multiplication', 'division', 'addition', 'subtraction'] },
  { id: 'cGi4PugN4qY', title: 'How Does Water Get to Your House?', channel: 'SciShow Kids',
    subject: 'Science', gradeMin: 1, gradeMax: 4, lang: 'en', kind: 'lesson', audience: 'learner', status: 'approved',
    about: 'Follow the journey of water to your home.', keywords: ['water supply', 'tap water', 'pipes', 'drinking water'] },
  { id: '7PDsjaIZmpI', title: 'Bayanihan | Knowledge Factory', channel: 'Knowledge Channel',
    subject: 'GMRC / Values', gradeMin: 1, gradeMax: 6, lang: 'fil', kind: 'lesson', audience: 'learner', status: 'approved',
    about: 'Alamin ang kahulugan ng bayanihan sa pamayanan.', keywords: ['bayanihan', 'pagtutulungan', 'cooperation', 'community'] },
  ...[
    ['Mme3TG_5IG8', 'Pandiwa (Salitang Kilos) | Wikaharian', 'Kilalanin ang mga salitang nagsasaad ng kilos.', 1],
    ['QAVXmzU8FjM', 'Ano nga ba ang pandiwa o salitang kilos?', 'Ano ang kahulugan ng pandiwa?', 1],
    ['LqbW0Vd3rv0', 'Aspekto ng Pandiwa: Pangnagdaan | Ang Paglangoy ni Ryza', 'Tukuyin ang kilos na naganap na.', 3],
    ['vEEN7YX6lcQ', 'Aspekto ng Pandiwa: Pangkasalukuyan | Ang Maingay na Kaibigan', 'Tukuyin ang kilos na nagaganap ngayon.', 3],
  ].map(([id, title, about, gradeMin]) => ({
    id, title, about, channel: 'Knowledge Channel', subject: 'Filipino', gradeMin, gradeMax: 6,
    lang: 'fil', kind: 'lesson', audience: 'learner', status: 'approved', keywords: ['pandiwa', 'salitang kilos', 'Wikaharian'],
  })),
];
