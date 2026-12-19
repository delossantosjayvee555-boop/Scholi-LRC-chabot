const error=(status,message)=>Object.assign(new Error(message),{status});
export function isbnForms(value) {
  const s = String(value ?? '')
    .replace(/[\s-]/g, '')
    .toUpperCase();
  if (!s && !String(value ?? '').trim()) return [];
  const digit = (body, ten = false) => {
    const modulus = ten ? 11 : 10;
    const sum = [...body].reduce((n, d, i) => n + Number(d) * (ten ? 10 - i : i % 2 ? 3 : 1), 0);
    return (modulus - (sum % modulus)) % modulus;
  };
  const check = (body) => String(digit(body, true)).replace('10', 'X');
  const body = s.length === 10 ? '978' + s.slice(0, 9) : s.slice(0, 12);
  if (!/^97[89]\d{9}$/.test(body)) throw error(400, 'Invalid ISBN format.');
  const forms = [body + digit(body)];
  if (body.startsWith('978')) forms.push(body.slice(3) + check(body.slice(3)));
  if (!forms.includes(s)) throw error(400, 'Invalid ISBN checksum.');
  return forms;
}

export const teaching = {
  lesson:
    'Build a timed lesson with measurable objectives, modeling, guided practice, independent work, exit ticket and remediation.',
  worksheet:
    'Produce a printable learner worksheet with worked example, numbered tasks, writing space and separate teacher key.',
  activity:
    'Write an activity sheet with materials, safety, grouping, timing, steps, observation table, reflection and teacher notes.',
  assessment:
    'Number each item and label difficulty Easy, Moderate or Challenging by cognitive demand. Separate the answer key with matching numbers, rationales and scoring.',
  rubric:
    'Make an analytic rubric with weighted criteria totaling 100%, four distinct observable performance indicators per criterion, thresholds and scoring example.',
  management:
    'Use class size, setting and behavior context. Provide preventive routines, teacher scripts, non-punitive interventions and a monitoring plan.',
  differentiate:
    'Adapt the supplied material to stated learner needs. Give scaffolded, core and extension versions, accessible response options and common success criteria.',
  slides:
    'Write a Marp deck. Start each slide with # Title, use up to four short bullets and separate slides with a line containing only ---. Include practice and exit check.',
  map: 'Map each supplied competency verbatim to objective, lesson content, activity, assessment evidence, mastery threshold and gaps.',
};
function requireMarc(ok) {
  if (!ok) throw error(422, 'Invalid or oversized MARC record. Check fields, indicators and record length.');
}
function value(text) {
  requireMarc(typeof text === 'string' && !/[\x00\x1d-\x1f]/u.test(text));
  return text;
}
// ISO 2709 directory offsets and lengths are octets, including field terminators.
function encode(leader, fields) {
  requireMarc(typeof leader === 'string' && /^[ -~]{24}$/.test(leader));
  requireMarc(fields.some(([tag]) => tag === '245'));
  let offset = 0,
    directory = '';
  const data = [];
  for (const [tag, body] of fields) {
    requireMarc(/^\d{3}$/.test(tag) && tag !== '000');
    const bytes = Buffer.from(body + '\x1e', 'utf8');
    requireMarc(bytes.length <= 9999);
    directory += tag + String(bytes.length).padStart(4, '0') + String(offset).padStart(5, '0');
    offset += bytes.length;
    data.push(bytes);
  }
  const base = 25 + directory.length,
    size = base + offset + 1;
  requireMarc(size <= 99999);
  const header =
    String(size).padStart(5, '0') +
    leader.slice(5, 9) +
    'a22' +
    String(base).padStart(5, '0') +
    leader.slice(17, 20) +
    '4500';
  return Buffer.concat([Buffer.from(header + directory + '\x1e'), ...data, Buffer.from([29])]).toString(
    'base64',
  );
}

export function draftMarc(r) {
  const m = r.metadata || {};
  const today = new Date().toISOString().slice(2, 10).replaceAll('-', '');
  const fixed = today + 'n' + 'uuuu' + 'uuuu' + 'xx ' + '|'.repeat(17) + 'und' + '||';
  const fields = [['008', fixed]];
  function add(tag, ind, pairs) {
    const body = pairs
      .filter(([, v]) => v)
      .map(([k, v]) => '\x1f' + k + value(v))
      .join('');
    if (body) fields.push([tag, ind + body]);
  }
  requireMarc(r.title?.trim());
  add('020', '  ', [['a', r.isbn]]);
  add('090', '  ', [['a', r.call_number]]);
  add('245', '00', [
    ['a', r.title],
    ['c', r.author],
  ]);
  add('250', '  ', [['a', m.edition]]);
  add('264', ' 1', [
    ['b', m.publisher],
    ['c', m.date],
  ]);
  if (m.source) add('500', '  ', [['a', 'Metadata source: ' + m.source + ' ' + (m.identifier || '')]]);
  for (const term of (r.subject || '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean))
    add('653', '  ', [['a', term]]);
  for (const name of (r.author || '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean))
    add('720', '  ', [['a', name]]);
  add('856', '42', [['u', m.url]]);
  return encode('00000nam a22000005  4500', fields);
}
