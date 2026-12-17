// A concept needs both a recognizable question and a matching catalog description.
// Each inner group requires one term. Single ambiguous words like "water" never
// trigger expansion by themselves. Keep this local so no question leaves Scholi.
const concepts = [
  [/\b(water cycle|hydrologic(al)? cycle|evaporation|condensation|siklo ng tubig)\b/,
    [['siklo ikot pagikot paginog cycle hydrologic hydrological', 'tubig water ulan rain'],
     ['puddle puddles water tubig hamog', 'evaporate evaporates evaporation sumingaw pagsingaw disappear disappears matuyo natutuyo nawawala'],
     ['puddle puddles', 'dry dries drying'], ['cloud clouds ulap', 'rain ulan form nabubuo']]],
  [/\b(tap water|water supply|water get to your house|drinking water)\b/,
    [['tap faucet faucets gripo pipes tubo plumbing', 'water tubig home house bahay supply daloy']]],
  [/\b(rocky planets?|inner planets?|terrestrial planets?)\b/,
    [['planet planets planeta', 'rock rockier rocky rocks bato mabato terrestrial inner panloob']]],
  [/\b(gas giants?|outer planets?)\b/,
    [['planet planets planeta', 'gas gases gaseous higante outer panlabas']]],
  [/\b(solar system|sistemang solar)\b/,
    [['solar', 'system sistema sistemang'], ['planet planets planeta', 'orbit revolve umiikot araw sun model modelo']]],
  [/\b(fractions?|numerator|denominator)\b/,
    [['fraction fractions praksiyon praksyon numerator denominator kalahati sangkapat'],
     ['parts part pieces equal halves quarters hati bahagi pantay magkakapantay', 'whole buo kabuuan']]],
  [/\b(mdas|order of operations|pemdas)\b/,
    [['mdas pemdas'], ['order first una uunahin mauuna pagkakasunod', 'operations multiply divide add subtract division multiplication operasyon imultiply paghahati']]],
  [/\b(decimal place value|tenths|hundredths)\b/,
    [['decimal decimals desimal', 'digit digits value place halaga posisyon'], ['tenths hundredths thousandths']]],
  [/\b(decimal arithmetic|adding decimals|subtracting decimals)\b/,
    [['decimal decimals desimal', 'add adding subtract multiply divide addition subtraction arithmetic magdagdag pagdaragdag pagbabawas']]],
  [/\b(pandiwa|salitang kilos|action words?)\b/,
    [['pandiwa verb verbs'], ['action doing kilos galaw', 'word words salita salitang nagpapakita nagsasaad']]],
  [/\b(pangnagdaan|past tense)\b/, [['pandiwa verb verbs kilos', 'past happened naganap nakaraan tapos pangnagdaan']]],
  [/\b(pangkasalukuyan|present tense)\b/, [['pandiwa verb verbs kilos', 'present now ngayon nagaganap pangkasalukuyan']]],
  [/\b(proper nouns?|pangngalang pantangi)\b/,
    [['proper specific particular tiyak pantangi', 'noun nouns names name pangngalan pangngalang ngalan pangalan']]],
  [/\b(personal pronouns?|panghalip)\b/,
    [['pronoun pronouns panghalip'], ['replace replaces replacing pamalit kapalit', 'noun nouns name names pangngalan']]],
  [/\b(bayanihan|pagtutulungan)\b/,
    [['bayanihan pagtutulungan magtulungan tulungan'], ['community neighbors neighbours kapitbahay pamayanan komunidad', 'help helping cooperation cooperate tulong tumulong nagtutulungan']]],
  [/\b(entrepreneurship|entrepreneur|negosyo)\b/,
    [['negosyo business tindahan store', 'small start starting open own build maliit magsimula magtayo magbukas sariling'], ['entrepreneur entrepreneurs entrepreneurship pagnenegosyo']]],
  [/\b(savings|pag-iimpok|pagtitipid)\b/,
    [['save saving budget spend spending magtipid magipon ipon', 'money income allowance cash pera baon kita']]],
  [/\b(loops?|repeating commands)\b/,
    [['repeat repeating repeated repeats ulit ulitin paulit loop loops', 'program code coding commands instructions programming sequence utos hakbang']]],
  [/\b(misleading graphs?|misleading charts?|data literacy)\b/,
    [['graphs graph chart charts data statistics grap tsart', 'lie lies misleading mislead fool deceptive deceive distorted trick bias biased mali mapanlinlang nakalilinlang linlang']]],
  [/\b(sinaunang filipino|sinaunang pilipino)\b/,
    [['early ancient sinaunang precolonial', 'filipinos filipino pilipino philippines pilipinas']]],
  [/\b(kalusugan|malusog)\b/, [['health healthy hygiene kalusugan malusog', 'song songs sing kanta awit musika']]],
];

export function conceptMatchers(question) {
  const tokens = new Set(question.toLowerCase().replace(/(pag|mag)-/g, '$1').match(/[\p{L}]+/gu));
  return concepts.filter(([, alternatives]) => alternatives.some(groups =>
    groups.every(group => group.split(' ').some(term => tokens.has(term)))
  )).map(([pattern]) => pattern);
}

export function conceptScore(patterns, video) {
  if (!patterns.length) return 0;
  const text = [video.title, video.about, video.curriculum, ...video.keywords, ...video.tags, ...video.objectives].join(' | ').toLowerCase();
  return patterns.filter(pattern => pattern.test(text)).length;
}
