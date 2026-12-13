/**
 * The librarian's first 20 resources. "direct" items have a video id and are added (held for review) with one click.
 * "search" items have no video id yet: the librarian page resolves them with a YouTube search and the librarian picks the right video.
 * Hints are only suggestions; the librarian confirms subject, grades and language before approving.
 */
const D = (n, id, hint = {}) => ({ n, type: 'direct', id, label: 'Video ' + n, hint });
const S = (n, query, hint = {}) => ({ n, type: 'search', query, label: query, hint });
export const STARTER = [
  D(1, 'I1u3pM9g9o8', { subject: 'Mathematics', gradeMin: 3, gradeMax: 5, lang: 'en', keywords: ['fractions', 'math antics'] }),
  D(2, 'xJBmbfs0R6M'), D(3, 'cGi4PugN4qY'),
  S(4, 'Dr Binocs solar system', { subject: 'Science', gradeMin: 1, gradeMax: 4, lang: 'en', keywords: ['solar system', 'planets', 'space'] }),
  S(5, 'English Singsing nouns', { subject: 'English', gradeMin: 1, gradeMax: 3, lang: 'en', kind: 'song', keywords: ['nouns', 'grammar'] }),
  S(6, 'Knowledge Channel Wikaharian Pandiwa', { subject: 'Filipino', lang: 'fil', keywords: ['pandiwa', 'wika'] }),
  S(7, 'Knowledge Channel WOW Philippine Museums', { subject: 'Araling Panlipunan', lang: 'fil', keywords: ['museums', 'philippines', 'heritage'] }),
  S(8, 'Storyline Online The Dot', { subject: 'Stories & Read-Aloud', gradeMin: 1, gradeMax: 3, lang: 'en', kind: 'story', keywords: ['the dot', 'creativity', 'read aloud'] }),
  D(9, 'kS5h5duEfVo'),
  S(10, 'Knowledge Channel Musikantahan Bahay Kubo', { subject: 'MAPEH', lang: 'fil', kind: 'song', keywords: ['bahay kubo', 'musika', 'awit'] }),
  S(11, 'GoNoodle Banana Banana Meatball', { subject: 'MAPEH', gradeMin: 1, gradeMax: 3, lang: 'en', kind: 'interactive', keywords: ['movement', 'brain break', 'dance'] }),
  D(12, 'HZalNPMGLeM'), D(13, 'xX6V3ybjiRE'),
  S(14, 'Knowledge Channel Knowledge Factory Bayanihan', { subject: 'GMRC / Values', lang: 'fil', keywords: ['bayanihan', 'values', 'community'] }),
  S(15, 'Scratch Team Getting Started with Scratch', { subject: 'Computer', gradeMin: 3, gradeMax: 6, lang: 'en', kind: 'tutorial', keywords: ['scratch', 'coding', 'programming'] }),
  S(16, 'LEGO Education introduction to robotics SPIKE Essential', { subject: 'STEM / Robotics', gradeMin: 2, gradeMax: 5, lang: 'en', kind: 'tutorial', keywords: ['robotics', 'spike', 'lego'] }),
  S(17, 'Knowledge Channel Estudyantipid Paano magsimula ng maliit na negosyo', { subject: 'EPP / TLE', gradeMin: 5, gradeMax: 6, lang: 'fil', keywords: ['negosyo', 'small business', 'entrepreneurship'] }),
  S(18, 'Dewey Decimal Classification for elementary students', { subject: 'Library Skills', gradeMin: 3, gradeMax: 6, lang: 'en', keywords: ['dewey decimal', 'library', 'call number'] }),
  D(19, 'oRXYc4xmvwg'), D(20, 'Q6niuYToam4'),
];
