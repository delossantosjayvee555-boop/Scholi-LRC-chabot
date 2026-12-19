/** Curated research-methods library: questionnaires, interviews, scales, validity, sampling, literature reviews.
 *
 *  Each card is an authored explanation (our own words, not copied text) tied to published methodological references.
 *  The references are real, well-known works. Their bibliographic details were entered from the owner's build
 *  environment WITHOUT a live check; run `npm run verify:refs` (needs internet) to confirm every DOI against Crossref
 *  before relying on them. Nothing here is generated at request time, so nothing can be invented at request time.
 */
const INTEXT = {
  LIK1932: 'Likert, 1932', SUL2013: 'Sullivan & Artino, 2013', JOS2015: 'Joshi et al., 2015', BOA2018: 'Boateng et al., 2018',
  TAV2011: 'Tavakol & Dennick, 2011', CRO1951: 'Cronbach, 1951', LYN1986: 'Lynn, 1986', TAH2016: 'Taherdoost, 2016',
  DIL2014: 'Dillman et al., 2014', KRO2010: 'Krosnick & Presser, 2010', DIC2006: 'DiCicco-Bloom & Crabtree, 2006',
  KAL2016: 'Kallio et al., 2016', TUR2010: 'Turner, 2010', BRA2006: 'Braun & Clarke, 2006', TEJ2012: 'Tejada & Punzalan, 2012',
  ETI2016: 'Etikan et al., 2016', CRE2018: 'Creswell & Creswell, 2018', SNY2019: 'Snyder, 2019', WEB2002: 'Webster & Watson, 2002',
  GRA2009: 'Grant & Booth, 2009',
};
const ref = (id, authors, year, rest, doi = '', url = '') => ({
  id, text: authors + ' (' + year + '). ' + rest + (doi ? ' https://doi.org/' + doi : url ? ' ' + url : ''),
  intext: '(' + INTEXT[id] + ')', doi, url: doi ? 'https://doi.org/' + doi : url, kind: 'curated', year,
});

export const REFS = {
  likert1932: ref('LIK1932', 'Likert, R.', 1932, 'A technique for the measurement of attitudes. Archives of Psychology, 22(140), 5–55.'),
  sullivan2013: ref('SUL2013', 'Sullivan, G. M., & Artino, A. R., Jr.', 2013, 'Analyzing and interpreting data from Likert-type scales. Journal of Graduate Medical Education, 5(4), 541–542.', '10.4300/JGME-5-4-18'),
  joshi2015: ref('JOS2015', 'Joshi, A., Kale, S., Chandel, S., & Pal, D. K.', 2015, 'Likert scale: Explored and explained. British Journal of Applied Science & Technology, 7(4), 396–403.', '10.9734/BJAST/2015/14975'),
  boateng2018: ref('BOA2018', 'Boateng, G. O., Neilands, T. B., Frongillo, E. A., Melgar-Quiñonez, H. R., & Young, S. L.', 2018, 'Best practices for developing and validating scales for health, social, and behavioral research: A primer. Frontiers in Public Health, 6, Article 149.', '10.3389/fpubh.2018.00149'),
  tavakol2011: ref('TAV2011', 'Tavakol, M., & Dennick, R.', 2011, "Making sense of Cronbach's alpha. International Journal of Medical Education, 2, 53–55.", '10.5116/ijme.4dfb.8dfd'),
  cronbach1951: ref('CRO1951', 'Cronbach, L. J.', 1951, 'Coefficient alpha and the internal structure of tests. Psychometrika, 16(3), 297–334.', '10.1007/BF02310555'),
  lynn1986: ref('LYN1986', 'Lynn, M. R.', 1986, 'Determination and quantification of content validity. Nursing Research, 35(6), 382–385.', '10.1097/00006199-198611000-00017'),
  taherdoost2016: ref('TAH2016', 'Taherdoost, H.', 2016, 'Validity and reliability of the research instrument; how to test the validation of a questionnaire/survey in a research. International Journal of Academic Research in Management, 5(3), 28–36.', '10.2139/ssrn.3205040'),
  dillman2014: ref('DIL2014', 'Dillman, D. A., Smyth, J. D., & Christian, L. M.', 2014, 'Internet, phone, mail, and mixed-mode surveys: The tailored design method (4th ed.). Wiley.'),
  krosnick2010: ref('KRO2010', 'Krosnick, J. A., & Presser, S.', 2010, 'Question and questionnaire design. In P. V. Marsden & J. D. Wright (Eds.), Handbook of survey research (2nd ed., pp. 263–313). Emerald.'),
  dicicco2006: ref('DIC2006', 'DiCicco-Bloom, B., & Crabtree, B. F.', 2006, 'The qualitative research interview. Medical Education, 40(4), 314–321.', '10.1111/j.1365-2929.2006.02418.x'),
  kallio2016: ref('KAL2016', 'Kallio, H., Pietilä, A.-M., Johnson, M., & Kangasniemi, M.', 2016, 'Systematic methodological review: Developing a framework for a qualitative semi-structured interview guide. Journal of Advanced Nursing, 72(12), 2954–2965.', '10.1111/jan.13031'),
  turner2010: ref('TUR2010', 'Turner, D. W., III.', 2010, 'Qualitative interview design: A practical guide for novice investigators. The Qualitative Report, 15(3), 754–760.', '10.46743/2160-3715/2010.1178'),
  braun2006: ref('BRA2006', 'Braun, V., & Clarke, V.', 2006, 'Using thematic analysis in psychology. Qualitative Research in Psychology, 3(2), 77–101.', '10.1191/1478088706qp063oa'),
  tejada2012: ref('TEJ2012', 'Tejada, J. J., & Punzalan, J. R. B.', 2012, "On the misuse of Slovin's formula. The Philippine Statistician, 61(1), 129–136."),
  etikan2016: ref('ETI2016', 'Etikan, I., Musa, S. A., & Alkassim, R. S.', 2016, 'Comparison of convenience sampling and purposive sampling. American Journal of Theoretical and Applied Statistics, 5(1), 1–4.', '10.11648/j.ajtas.20160501.11'),
  creswell2018: ref('CRE2018', 'Creswell, J. W., & Creswell, J. D.', 2018, 'Research design: Qualitative, quantitative, and mixed methods approaches (5th ed.). SAGE.'),
  snyder2019: ref('SNY2019', 'Snyder, H.', 2019, 'Literature review as a research methodology: An overview and guidelines. Journal of Business Research, 104, 333–339.', '10.1016/j.jbusres.2019.07.039'),
  webster2002: ref('WEB2002', 'Webster, J., & Watson, R. T.', 2002, 'Analyzing the past to prepare for the future: Writing a literature review. MIS Quarterly, 26(2), xiii–xxiii.'),
  grant2009: ref('GRA2009', 'Grant, M. J., & Booth, A.', 2009, 'A typology of reviews: An analysis of 14 review types and associated methodologies. Health Information & Libraries Journal, 26(2), 91–108.', '10.1111/j.1471-1842.2009.00848.x'),
};

const cite = (...keys) => keys.map((k) => REFS[k].intext).join('; ');
const wrap = (...keys) => '(' + keys.map((k) => REFS[k].intext.slice(1, -1)).join('; ') + ')';

/** A card: summary (direct answer), sections[{title, body}], table (optional), examples[], synthesis, rrl keys, aliases. */
export const METHODS = [
  {
    id: 'questionnaire-types', title: 'Types of questionnaires',
    match: /\b(?:types?|kinds?|classification|categories|forms?)\b.{0,40}\bquestionnaires?\b|\bquestionnaires?\b.{0,30}\b(?:types?|kinds?|classification)\b|\btypes? of (?:survey )?(?:questions?|items?)\b|\bclosed[- ]ended (?:and|vs\.?|versus) open[- ]ended\b|\bopen[- ]ended (?:and|vs\.?|versus) closed[- ]ended\b|\bwhat is a questionnaire\b/i,
    summary: 'A questionnaire is a set of written questions that gathers data from respondents in a standard way. Questionnaires are usually classified by how the questions are answered (closed-ended or open-ended), how structured they are, and how they are delivered (self-administered or administered by an interviewer).',
    sections: [
      { title: 'By question format', body: '- **Dichotomous (yes/no):** two fixed answers; fast to answer and score, but gives little detail.\n- **Multiple choice:** one or more options from a fixed list; the options should be complete and not overlap.\n- **Rating scales (e.g., Likert):** the respondent places an opinion on an ordered scale, such as strongly disagree to strongly agree.\n- **Ranking:** items are put in order of preference or importance.\n- **Checklist:** the respondent ticks all items that apply.\n- **Open-ended:** the respondent writes an answer in their own words; richer detail, but harder and slower to analyze ' + wrap('krosnick2010', 'boateng2018') + '.' },
      { title: 'By structure and delivery', body: '- **Structured** questionnaires use the same fixed questions and options for everyone; **unstructured** ones leave most questions open.\n- **Self-administered** questionnaires (paper, online) are answered without an interviewer, which is cheaper and lets respondents answer privately; **interviewer-administered** ones (face-to-face, phone) allow clarification but can nudge answers ' + wrap('dillman2014') + '.' },
    ],
    table: { head: ['Feature', 'Closed-ended items', 'Open-ended items'], rows: [['Respondent answers with', 'A fixed option or scale point', 'Their own words'], ['Analysis', 'Counts, percentages, means', 'Coding and themes'], ['Strength', 'Fast, comparable, easy to score', 'Detail, unexpected answers'], ['Limit', 'May miss answers you did not list', 'Slow to analyze; answers vary in length']] },
    examples: ['Dichotomous: “Do you have a library card? Yes / No”', 'Multiple choice: “Where do you usually read? Home / School library / Public library / Online”', 'Likert: “I enjoy reading in my free time. 5 Strongly agree … 1 Strongly disagree”', 'Ranking: “Rank these places from most to least favorite for reading.”', 'Open-ended: “What would make our library more useful to you?”'],
    synthesis: 'The methodological literature agrees on a practical rule: use closed-ended items when you already know the possible answers and need numbers that can be compared, and add a few open-ended items to capture what you did not anticipate ' + wrap('krosnick2010', 'dillman2014') + '. Whatever the format, items must be tested before use ' + wrap('boateng2018') + '.',
    rrl: ['krosnick2010', 'dillman2014', 'boateng2018'],
  },
  {
    id: 'interview-types', title: 'Types of interviews in research',
    match: /\binterviews?\s+(?:types?|kinds?)\b|\b(?:types?|kinds?|classification|categories|forms?)\b.{0,40}\binterviews?\b|\b(?:structured|semi[- ]?structured|unstructured)\b.{0,40}\binterviews?\b|\binterviews?\b.{0,30}\b(?:structured|semi[- ]?structured|unstructured)\b|\bin[- ]depth interviews?\b|\bfocus group\b/i,
    summary: 'Research interviews are usually grouped by how fixed the questions are: structured (the same questions in the same order), semi-structured (prepared questions with room to probe), and unstructured (an open conversation around a topic). Focus groups interview several people together.',
    sections: [
      { title: 'How they differ', body: '- **Structured:** identical questions and order for every participant; answers are easy to compare, but there is no room to follow interesting leads.\n- **Semi-structured:** a prepared guide of main questions plus probes; the interviewer may reorder or add questions. This is the most common choice in qualitative studies ' + wrap('dicicco2006', 'kallio2016') + '.\n- **Unstructured / in-depth:** a guided conversation with few or no set questions; deep, but harder to compare and to analyze ' + wrap('dicicco2006', 'turner2010') + '.\n- **Focus group:** a facilitated discussion with several participants; shows how ideas are shared or challenged, but quieter members may say less.' },
      { title: 'Choosing a type', body: 'Choose structured interviews when you must compare many people on the same points; semi-structured when you want comparable topics but also the participant’s own explanations; unstructured when the topic is new and you are still discovering what matters ' + wrap('dicicco2006', 'turner2010') + '.' },
    ],
    table: { head: ['Type', 'Question set', 'Flexibility', 'Best for', 'Main limit'], rows: [['Structured', 'Fixed wording and order', 'Low', 'Comparing many respondents', 'Little depth'], ['Semi-structured', 'Guide with main questions and probes', 'Medium', 'Exploring experiences on set topics', 'Needs a skilled interviewer'], ['Unstructured', 'Topic only', 'High', 'New or sensitive topics', 'Hard to compare and analyze'], ['Focus group', 'Moderator guide', 'Medium', 'Group views and interaction', 'Dominant voices; privacy']] },
    examples: ['Structured: “How many books do you borrow each month?” asked the same way to all 40 pupils', 'Semi-structured: “Tell me about the last book you enjoyed.” Probe: “What made it enjoyable?”', 'Unstructured: “Tell me about reading in your life.” and follow where the participant leads', 'Focus group: six teachers discuss how they use the school library'],
    synthesis: 'Across the qualitative methods literature, semi-structured interviewing is favored because it balances consistency and depth, but its quality depends on a carefully developed and pilot-tested guide ' + wrap('kallio2016', 'dicicco2006') + '. Novice researchers are advised to write the guide from the research questions, test it with one or two people, and revise it before data collection ' + wrap('turner2010') + '.',
    rrl: ['dicicco2006', 'kallio2016', 'turner2010'],
  },
  {
    id: 'likert-scale', title: 'Likert scale',
    match: /\blikert\b/i,
    summary: 'A Likert scale is a set of statements that respondents rate on an ordered scale of agreement (for example, 1 = strongly disagree to 5 = strongly agree). The scale takes its name from Rensis Likert, who proposed the technique in 1932 ' + wrap('likert1932') + '.',
    sections: [
      { title: 'Key points', body: '- A single item is a **Likert-type item**; a **Likert scale** is formed by combining several related items into a total or mean score ' + wrap('sullivan2013') + '.\n- Five or seven points are most common. An odd number gives a neutral midpoint; an even number forces a lean ' + wrap('joshi2015') + '.\n- Keep the wording of the statements clear and balanced, with one idea per statement, and label every scale point ' + wrap('boateng2018') + '.' },
      { title: 'Analyzing responses', body: 'Responses are ordered categories, so for a single item the median or mode is the safest summary; a mean is generally used for the combined scale score ' + wrap('sullivan2013') + '. Many school studies use a verbal interpretation table, which divides the 1–5 range into five equal intervals of 0.80 (1.00–1.80, 1.81–2.60, 2.61–3.40, 3.41–4.20, 4.21–5.00).' },
    ],
    table: { head: ['Score', 'Label', 'Mean range (5-point)'], rows: [['5', 'Strongly agree', '4.21 – 5.00'], ['4', 'Agree', '3.41 – 4.20'], ['3', 'Neutral / undecided', '2.61 – 3.40'], ['2', 'Disagree', '1.81 – 2.60'], ['1', 'Strongly disagree', '1.00 – 1.80']] },
    examples: ['“I enjoy reading books in my free time.” (1–5 agreement)', '“The library staff are helpful.” (1–5 agreement)', 'Frequency version: Never – Rarely – Sometimes – Often – Always', 'Satisfaction version: Very dissatisfied … Very satisfied'],
    synthesis: 'The literature agrees that Likert items are ordinal, that a scale is more reliable than a single item, and that clear, balanced wording matters more than the number of points ' + wrap('sullivan2013', 'joshi2015', 'boateng2018') + '. Disagreement lies mainly in whether to treat summed scales as interval data; most guidance accepts this for multi-item scales while urging care with single items ' + wrap('sullivan2013') + '.',
    rrl: ['likert1932', 'sullivan2013', 'joshi2015', 'boateng2018'],
  },
  {
    id: 'validity-reliability', title: 'Validity and reliability of a research instrument',
    match: /\b(?:validity|reliability|valid and reliable|validate|validating|validation|cronbach|alpha coefficient|content validity|face validity|construct validity|pilot test|pilot testing|internal consistency|test[- ]retest|characteristics? of (?:a )?(?:good )?(?:research )?(?:instrument|questionnaire))\b/i,
    summary: 'Validity asks whether an instrument measures what it is supposed to measure; reliability asks whether it measures consistently. A questionnaire is usually checked by expert review (content validity), a pilot test, and an internal-consistency statistic such as Cronbach’s alpha ' + wrap('taherdoost2016', 'boateng2018') + '.',
    sections: [
      { title: 'Validity: are we measuring the right thing?', body: '- **Face validity:** does it look appropriate to respondents and experts?\n- **Content validity:** do the items cover the whole concept? Experts rate each item, and a content validity index (CVI) summarizes agreement ' + wrap('lynn1986') + '.\n- **Construct validity:** do the items behave like the theory predicts, often tested with factor analysis ' + wrap('boateng2018') + '.\n- **Criterion validity:** does the score agree with an established measure?' },
      { title: 'Reliability: are the results consistent?', body: '- **Internal consistency:** do items meant to measure the same concept agree? Cronbach’s alpha is the common statistic ' + wrap('cronbach1951') + '.\n- **Test–retest:** do the same people give similar answers on two occasions?\n- **Inter-rater:** do different observers or scorers agree?\n\nA frequently quoted guide is that alpha of about 0.70 or higher is acceptable, but very high values (above about 0.90) may mean items are redundant, and alpha also rises with the number of items, so it should be interpreted with the instrument’s purpose ' + wrap('tavakol2011') + '.' },
      { title: 'A practical validation sequence', body: '1. Write items from your research questions and objectives.\n2. Have 3–5 subject experts rate each item for relevance and clarity; revise or drop weak items.\n3. Pilot-test with a small group similar to your respondents (not your final sample).\n4. Compute reliability (Cronbach’s alpha) on the pilot data and revise.\n5. Report the procedure and the statistics in your methodology ' + wrap('boateng2018', 'taherdoost2016') + '.' },
    ],
    table: { head: ['Concept', 'Question it answers', 'Common check'], rows: [['Face validity', 'Does it look right?', 'Review by experts and sample respondents'], ['Content validity', 'Does it cover the concept?', 'Expert ratings, content validity index'], ['Construct validity', 'Does it behave as theory predicts?', 'Factor analysis, correlations'], ['Internal consistency', 'Do the items agree?', 'Cronbach’s alpha'], ['Test–retest', 'Is it stable over time?', 'Correlation between two administrations']] },
    examples: ['Five experts rate each item 1–4 for relevance; the proportion rating 3 or 4 gives the item-level index ' + wrap('lynn1986'), 'Pilot test with 30 pupils from a nearby section; compute alpha for each dimension', 'Rewrite an item that experts call “double-barreled” (“The library is clean and quiet”) into two items'],
    synthesis: 'Methodological guidance converges on three points: validity evidence should come from more than one source (experts, pilot data, statistics), reliability statistics describe a particular sample and instrument rather than a fixed property, and alpha thresholds are conventions that need judgment, not a pass-or-fail rule ' + wrap('tavakol2011', 'boateng2018', 'taherdoost2016') + '.',
    rrl: ['boateng2018', 'tavakol2011', 'cronbach1951', 'lynn1986', 'taherdoost2016'],
  },
  {
    id: 'questionnaire-design', title: 'Designing a questionnaire',
    match: /\b(?:how (?:to|do i|can i|should i) (?:make|create|design|write|prepare|construct|develop|build) (?:a |an |my )?(?:good )?(?:questionnaire|survey|research instrument)|designing (?:a )?(?:questionnaire|survey)|questionnaire (?:design|construction|development)|writing (?:good )?(?:survey|questionnaire) (?:questions|items)|good (?:survey )?questions?)\b/i,
    summary: 'Design a questionnaire backwards from your research questions: decide what you must know, turn each concept into a small set of clear items, order them from easy to sensitive, then test and revise before using it ' + wrap('boateng2018', 'dillman2014') + '.',
    sections: [
      { title: 'Steps', body: '1. **Define objectives:** list the research questions; every item must serve one of them.\n2. **Define the variables:** break each concept into dimensions (for reading habits: frequency, interest, access, comprehension).\n3. **Write items:** short, plain words, one idea per item, no leading or loaded wording, balanced response options ' + wrap('krosnick2010') + '.\n4. **Choose response formats:** use closed items for what you can count, a few open items for what you cannot predict.\n5. **Order and layout:** start with easy items, group by dimension, place demographic and sensitive items late, and keep it short enough to finish.\n6. **Validate and pilot:** expert review, pilot test, reliability analysis, then revise ' + wrap('boateng2018', 'taherdoost2016') + '.\n7. **Ethics:** include a clear consent or assent statement, explain voluntary participation and confidentiality, and follow your school’s research ethics and data-privacy rules.' },
      { title: 'Common item-writing mistakes', body: '- **Double-barreled:** asks two things at once (“The librarian is friendly and fast”).\n- **Leading:** hints at the “right” answer (“Don’t you agree that…”).\n- **Vague:** words such as “often” or “recently” without a time frame.\n- **Overlapping or incomplete options:** age ranges such as 10–12 and 12–14, or lists that omit a common answer.\n- **Too long:** fatigue lowers answer quality ' + wrap('krosnick2010', 'dillman2014') + '.' },
    ],
    table: { head: ['Weak item', 'Problem', 'Better item'], rows: [['The library is clean and quiet.', 'Two ideas', 'The library is clean. / The library is quiet.'], ['Don’t you agree reading is fun?', 'Leading', 'I find reading enjoyable.'], ['I read often.', 'Vague', 'In a usual week, I read for pleasure on ___ days.'], ['Age: 10–12, 12–14', 'Overlap', 'Age: 10–11, 12–13, 14–15']] },
    examples: ['Objective: describe Grade 6 reading habits → dimensions: frequency, interest, access, comprehension → 4–6 Likert items per dimension → 2 open-ended items'],
    synthesis: 'Guidance from survey methodology and scale-development research agrees that careful question wording, a clear link between items and objectives, and testing before use matter more than any particular format ' + wrap('krosnick2010', 'dillman2014', 'boateng2018') + '.',
    rrl: ['krosnick2010', 'dillman2014', 'boateng2018', 'taherdoost2016'],
  },
  {
    id: 'sampling', title: 'Sampling techniques',
    match: /\b(?:sampling|sample size|population and sample|probability sampling|non[- ]?probability|simple random|stratified|cluster sampling|purposive|convenience sampling|quota sampling|snowball)\b/i,
    summary: 'Sampling is choosing the people (or items) you will actually study from the larger population. Techniques are either probability sampling, where every member has a known chance of being chosen, or non-probability sampling, where selection depends on judgment or convenience.',
    sections: [
      { title: 'Probability sampling', body: '- **Simple random:** every member has an equal chance, like drawing names from a hat.\n- **Systematic:** choose every k-th member from a list after a random start.\n- **Stratified:** divide the population into groups (strata), such as grade levels, and sample within each.\n- **Cluster:** randomly choose whole groups, such as classes or schools, then study everyone in them.\n- **Multistage:** combine these steps ' + wrap('creswell2018') + '.' },
      { title: 'Non-probability sampling', body: '- **Convenience:** whoever is easy to reach; quick, but results cannot be generalized ' + wrap('etikan2016') + '.\n- **Purposive (judgment):** participants chosen because they have the experience the study needs; common in qualitative research ' + wrap('etikan2016') + '.\n- **Quota:** fill set numbers from groups without random selection.\n- **Snowball:** participants refer other participants; useful for hard-to-reach groups.' },
    ],
    table: { head: ['Technique', 'Type', 'How it works', 'Typical use'], rows: [['Simple random', 'Probability', 'Equal chance for all', 'Small, listed population'], ['Systematic', 'Probability', 'Every k-th name', 'Long enrolment list'], ['Stratified', 'Probability', 'Random within groups', 'Compare grade levels'], ['Cluster', 'Probability', 'Random whole groups', 'Classes or schools'], ['Convenience', 'Non-probability', 'Easy-to-reach people', 'Pilot tests'], ['Purposive', 'Non-probability', 'Chosen for expertise', 'Qualitative studies'], ['Quota', 'Non-probability', 'Fixed numbers per group', 'Balanced quick surveys'], ['Snowball', 'Non-probability', 'Referrals', 'Hard-to-reach groups']] },
    examples: ['Stratified: 40 randomly chosen pupils from each of Grades 4, 5 and 6', 'Cluster: randomly choose 3 sections out of 12 and survey every pupil in them', 'Purposive: interview the five teachers who have used the library for projects for 3+ years'],
    synthesis: 'The literature distinguishes sampling by what a study can claim: probability designs support generalizing to a population, while purposive and convenience samples support understanding particular cases but not population estimates ' + wrap('etikan2016', 'creswell2018') + '. A sample-size formula does not repair a poor sampling method.',
    rrl: ['creswell2018', 'etikan2016', 'tejada2012'],
  },
  {
    id: 'slovin', title: "Slovin's formula",
    match: /\bslovin/i,
    summary: "Slovin's formula estimates a sample size from the population size and an accepted margin of error: n = N / (1 + Ne²), where n is the sample size, N the population size and e the margin of error (for example, 0.05 for 5%).",
    sections: [
      { title: 'Worked example', body: 'Population N = 1,200 pupils and e = 0.05:\n\nn = 1,200 / (1 + 1,200 × 0.05²) = 1,200 / (1 + 3) = **300**.' },
      { title: 'Use it with care', body: "Slovin's formula assumes simple random sampling and does not take into account the variability of the answers or the confidence level, so critics warn that it is often applied where it does not belong. A Philippine statistical paper reviewing its use argues it should not be a default and that the sample size should depend on the research objective, the design and the precision wanted " + wrap('tejada2012') + '. If you use it, say why, state the margin of error, and consider a method based on your own variables (for example, a proportion or mean formula, or power analysis).' },
    ],
    table: { head: ['Symbol', 'Meaning', 'Example'], rows: [['n', 'Sample size', '300'], ['N', 'Population size', '1,200'], ['e', 'Margin of error', '0.05 (5%)']] },
    examples: ['N = 500, e = 0.05 → n = 500 / (1 + 500 × 0.0025) = 500 / 2.25 ≈ 222', 'N = 2,000, e = 0.05 → n = 2,000 / (1 + 5) ≈ 333'],
    synthesis: "The Philippine literature on sample size is cautionary: the formula is convenient but easy to misuse, and a defensible study justifies its sample size from its own design " + wrap('tejada2012') + '.',
    rrl: ['tejada2012', 'creswell2018'],
  },
  {
    id: 'qual-quant', title: 'Qualitative and quantitative research',
    match: /\b(?:qualitative|quantitative|mixed[- ]methods?)\b.{0,60}\b(?:qualitative|quantitative|mixed[- ]methods?|research|difference|compare|versus|vs)\b|\b(?:difference|compare|comparison|versus|vs\.?)\b.{0,50}\b(?:qualitative|quantitative)\b/i,
    summary: 'Quantitative research measures variables with numbers and tests relationships statistically; qualitative research explores meanings and experiences through words, observations and documents; mixed-methods research combines both in one study ' + wrap('creswell2018') + '.',
    sections: [
      { title: 'Main differences', body: 'Quantitative studies usually start with a hypothesis and a fixed instrument, collect data from larger samples and analyze it with statistics. Qualitative studies usually start with open questions, collect rich data from fewer participants (interviews, observation, documents) and analyze it by coding and themes, for example thematic analysis ' + wrap('braun2006', 'creswell2018') + '. Mixed-methods studies use each to answer what the other cannot.' },
    ],
    table: { head: ['Feature', 'Quantitative', 'Qualitative'], rows: [['Purpose', 'Measure, compare, test relationships', 'Understand experiences and meanings'], ['Data', 'Numbers (surveys, tests, counts)', 'Words, observations, documents'], ['Sample', 'Larger, often random', 'Smaller, often purposive'], ['Instrument', 'Questionnaire, test, scale', 'Interview guide, observation notes'], ['Analysis', 'Descriptive and inferential statistics', 'Coding and thematic analysis'], ['Result', 'Generalizable patterns (if sampled well)', 'Deep, context-rich understanding'], ['Typical question', '“How much? How many? Is there a relationship?”', '“How do people experience…? Why…?”']] },
    examples: ['Quantitative: “Is there a relationship between weekly reading time and reading comprehension scores?”', 'Qualitative: “How do Grade 5 pupils describe what makes a book enjoyable?”', 'Mixed: a reading-habits survey followed by interviews with pupils who read least'],
    synthesis: 'Research-design texts present the two approaches as complementary rather than rival: choose the approach that fits the question, and use mixed methods when numbers and explanations are both needed ' + wrap('creswell2018') + '.',
    rrl: ['creswell2018', 'braun2006'],
  },
  {
    id: 'thematic-analysis', title: 'Thematic analysis',
    match: /\bthematic analysis\b|\bcoding (?:interview|qualitative|data)\b|\banaly[sz]e interview (?:data|transcripts?)\b/i,
    summary: 'Thematic analysis is a method for identifying, analyzing and reporting patterns (themes) in qualitative data such as interview transcripts. Braun and Clarke describe six phases ' + wrap('braun2006') + '.',
    sections: [{ title: 'Six phases', body: '1. Familiarize yourself with the data (transcribe, read and re-read).\n2. Generate initial codes.\n3. Search for themes.\n4. Review the themes against the coded extracts and the whole data set.\n5. Define and name the themes.\n6. Produce the report, using vivid extracts to support each theme ' + wrap('braun2006') + '.' }],
    table: { head: ['Phase', 'What you do'], rows: [['1', 'Read and re-read the data'], ['2', 'Code interesting features systematically'], ['3', 'Collate codes into candidate themes'], ['4', 'Check themes against extracts and the whole data set'], ['5', 'Define and name each theme'], ['6', 'Write up with evidence extracts']] },
    examples: ['Codes: “no time”, “too tired”, “homework first” → Theme: Competing demands limit reading time'],
    synthesis: 'Thematic analysis is widely taught because it is flexible, but its quality depends on a clear, documented process rather than on the software used ' + wrap('braun2006') + '.',
    rrl: ['braun2006', 'creswell2018'],
  },
  {
    id: 'rrl-writing', title: 'Review of related literature (RRL) and synthesis',
    match: /\b(?:what is (?:an? )?(?:rrl|review of related literature|literature review|synthesis(?: of literature)?)|how (?:to|do i|can i) (?:write|make|do|synthesi[sz]e|organi[sz]e) (?:an? )?(?:rrl|review of related literature|literature review|synthesis)|difference between (?:summary|summari[sz]ing) and synthes|synthesis (?:vs|versus) summary)\b/i,
    summary: 'A review of related literature (RRL) is a critical discussion of existing studies relevant to your topic. A synthesis combines what several sources say into themes, showing where they agree, differ and leave gaps; a summary only restates one source at a time ' + wrap('snyder2019', 'webster2002') + '.',
    sections: [
      { title: 'How to synthesize', body: '1. Collect sources that answer your research questions, and record author, year, purpose, method, sample, findings and limits (a literature matrix).\n2. Group the sources by **theme**, not source by source.\n3. In each theme, state the shared finding, then the exceptions or conflicts, and why they might differ (sample, method, context).\n4. Identify the gap your study fills.\n5. Cite every claim in APA 7th edition and paraphrase in your own words ' + wrap('webster2002', 'snyder2019') + '.' },
      { title: 'Common organizing patterns', body: 'A review can be organized **thematically** (by concept), **chronologically** (by development over time) or **methodologically** (by research approach). Different review types have different rules, from narrative reviews to systematic reviews ' + wrap('grant2009') + '.' },
    ],
    table: { head: ['', 'Summary', 'Synthesis'], rows: [['Unit', 'One source at a time', 'Ideas across sources'], ['Structure', 'Source by source', 'Theme by theme'], ['Shows', 'What each author said', 'Patterns, conflicts and gaps'], ['Voice', 'Reports', 'Interprets and connects']] },
    examples: ['Summary (placeholders, not real studies): “Author A (Year) found X. Author B (Year) found Y.”', 'Synthesis (placeholders): “Both studies found X (Author A, Year; Author B, Year), although the effect was weaker where Z was scarce (Author B, Year).”'],
    synthesis: 'Guidance on literature reviews agrees that a strong review is organized around ideas, is explicit about how sources were found and judged, and ends by locating the gap the new study addresses ' + wrap('snyder2019', 'webster2002', 'grant2009') + '.',
    rrl: ['snyder2019', 'webster2002', 'grant2009'],
  },
];

export function methodCard(text) {
  const t = String(text || '');
  return METHODS.find((m) => m.match.test(t)) || null;
}

/** Markdown reply for a method card, shaped by the requested form. */
export function renderMethodCard(card, { shape = 'what', wantsTable = false, wantsExamples = false, wantsRRL = true, count = 0, simple = false } = {}) {
  const parts = [card.summary];
  if (shape === 'examples') parts.push('## Examples\n' + card.examples.slice(0, count || 6).map((e, i) => (i + 1) + '. ' + e).join('\n'));
  if (shape !== 'examples' || wantsTable) for (const s of card.sections) parts.push('## ' + s.title + '\n' + s.body);
  if (card.table && (['comparison', 'list', 'examples', 'what', 'definition', 'details', 'steps', 'synthesis'].includes(shape) || wantsTable)) {
    parts.push('## ' + (shape === 'comparison' ? 'Comparison' : 'At a glance') + '\n| ' + card.table.head.join(' | ') + ' |\n| ' + card.table.head.map(() => '---').join(' | ') + ' |\n' + card.table.rows.map((r) => '| ' + r.join(' | ') + ' |').join('\n'));
  }
  if ((wantsExamples || shape === 'details') && shape !== 'examples') parts.push('## Examples\n' + card.examples.map((e) => '- ' + e).join('\n'));
  if (wantsRRL) parts.push('## Synthesis of the literature\n' + card.synthesis);
  return parts.join('\n\n');
}

export function methodReferences(card) {
  return card.rrl.map((k) => REFS[k]).map((r) => ({ id: r.id, text: r.text, intext: r.intext, url: r.url, kind: 'curated' }));
}

/* ------------------------------------------------------------------------------------------------------------------
   Instrument builders (questionnaires, interview guides, rubrics, checklists). Deterministic templates: they write
   questions for the user to review, they do not state facts, so nothing can be fabricated.
------------------------------------------------------------------------------------------------------------------ */
const LIKERT = 'Scale: 5 – Strongly Agree · 4 – Agree · 3 – Neutral · 2 – Disagree · 1 – Strongly Disagree';
const DOMAINS = [
  { re: /\breading (?:habits?|interest|culture|attitude)|\bpagbabasa\b|\bread(?:ing)?\b/i, label: 'reading', dims: [
    ['Reading frequency and time', ['I read for pleasure on most days of the week.', 'I set aside time to read outside of homework.', 'I finish the books I start.', 'I read during free time at school.']],
    ['Interest and motivation', ['I enjoy reading books I choose myself.', 'Reading makes me curious to learn more.', 'I feel proud when I finish a book.', 'I like talking with others about what I read.']],
    ['Access and resources', ['I can easily find books I want to read at school.', 'I have books or other reading materials at home.', 'The library has books that match my interests.', 'I know how to find a book in the library.']],
    ['Comprehension and attitude', ['I understand most of what I read.', 'I can explain the main idea of a story or text in my own words.', 'I use clues in the text to understand new words.', 'Reading helps me do better in my subjects.']],
  ], open: ['What kind of books or reading materials do you enjoy most, and why?', 'What makes it hard for you to read more?', 'What can the school or library do to help you read more?'] },
  { re: /\blibrar(?:y|ies)\b.*\b(?:satisfaction|service|use|usage|quality)|\b(?:satisfaction|service|use|usage)\b.*\blibrar/i, label: 'library services', dims: [
    ['Collection', ['The library has books and materials that I need.', 'The collection has materials that match my interests.', 'New books and materials are added regularly.', 'I can find what I need on the shelves or in the catalog.']],
    ['Services and staff', ['The library staff are approachable and helpful.', 'Borrowing and returning materials is easy.', 'The library staff teach me how to find and evaluate information.', 'My questions are answered accurately.']],
    ['Space and facilities', ['The library is clean and orderly.', 'The library is a comfortable place to study or read.', 'The noise level is suitable for the activities in the library.', 'Computers or devices in the library work well.']],
    ['Overall satisfaction', ['I am satisfied with the library as a whole.', 'I would recommend the library to others.', 'The library helps me with my schoolwork.', 'I visit the library regularly.']],
  ], open: ['What do you like most about the library?', 'What one thing should the library improve?', 'Which books or services would you like the library to add?'] },
  { re: /\bsocial media|\bsocmed\b|\binternet use|\bgadget|\bscreen time|\bonline games?|\bgaming\b/i, label: 'technology use', dims: [
    ['Frequency and purpose of use', ['I use this technology every day.', 'I use it for schoolwork as well as for fun.', 'I can control how long I use it.', 'I use it to learn new things.']],
    ['Effects on study', ['It helps me find information for my lessons.', 'It sometimes keeps me from finishing homework.', 'It affects how well I concentrate in class.', 'I feel I am learning more because of it.']],
    ['Safety and responsible use', ['I know how to protect my personal information online.', 'I check whether information is reliable before I share it.', 'I know what to do if I see something harmful online.', 'My family guides how I use it.']],
  ], open: ['How does this technology help your learning?', 'What problems has it caused you, if any?', 'What rules or support would help you use it well?'] },
  { re: /\bstudy habits?|\bstudy (?:skills|strategies)|\bacademic performance|\bacademic achievement|\bgrades?\b|\bmotivation\b/i, label: 'study habits', dims: [
    ['Time management', ['I have a regular schedule for studying.', 'I finish assignments before the deadline.', 'I plan what to study before I begin.', 'I avoid distractions while studying.']],
    ['Study strategies', ['I take notes while reading or listening.', 'I review my lessons before a test.', 'I ask questions when I do not understand.', 'I test myself on what I have learned.']],
    ['Motivation and attitude', ['I believe that effort improves my grades.', 'I feel motivated to learn new things.', 'I keep trying when a task is difficult.', 'I set goals for my learning.']],
  ], open: ['What helps you study best?', 'What gets in the way of your studying?', 'What would help you learn better?'] },
  { re: /\bonline (?:learning|class(?:es)?)|\bblended learning|\bdistance learning|\be-?learning|\bdigital (?:learning|literacy)/i, label: 'online learning', dims: [
    ['Access and readiness', ['I have a reliable device for online learning.', 'I have a stable internet connection when I need it.', 'I know how to use the learning platform.', 'I have a quiet place to study.']],
    ['Learning experience', ['Online lessons are clear and easy to follow.', 'I stay engaged during online lessons.', 'I can ask for help when I need it.', 'Online learning helps me learn at my own pace.']],
    ['Outcomes and satisfaction', ['I learn as much online as in a classroom.', 'I complete my online tasks on time.', 'I am satisfied with my online learning.', 'I would like to continue some online learning.']],
  ], open: ['What do you like about online learning?', 'What is difficult about it?', 'What would improve it?'] },
  { re: /\bbully|\bbullying|\bschool climate|\bschool safety|\bsafe(?:ty)? (?:at|in) school/i, label: 'school climate', dims: [
    ['Sense of safety', ['I feel safe in my classroom.', 'I feel safe in the playground and hallways.', 'I know where to go if I feel unsafe.', 'Adults in school respond quickly when someone is unkind.']],
    ['Relationships', ['My classmates treat one another with respect.', 'I have friends I can talk to at school.', 'My teachers listen to me.', 'Students help one another.']],
    ['Reporting and support', ['I know the school rules on bullying.', 'I know how to report a problem.', 'I trust that a report will be handled fairly.', 'The school helps students who are being treated badly.']],
  ], open: ['What makes you feel safe at school?', 'What would make school safer or kinder?'], note: 'This topic can be sensitive for children: use anonymous responses, avoid asking respondents to name individuals, tell them they can skip any question, and arrange support (for example, the guidance counselor) before administering.' },
];
const GENERIC_DIMS = [
  ['Awareness and knowledge', ['Thinking about {t}, I am familiar with what it involves.', 'In relation to {t}, I understand why it matters.', 'I know where to find reliable information on {t}.', 'I can explain {t} to someone else.']],
  ['Practice and experience', ['I take part in activities related to {t} regularly.', 'I have had useful experiences related to {t}.', 'I apply what I know about {t} in my daily activities.', 'I feel confident about {t}.']],
  ['Attitude and perception', ['I find {t} valuable.', 'I enjoy learning about {t}.', 'I believe {t} benefits learners.', 'I would like more support related to {t}.']],
  ['Challenges and support', ['I have enough resources for {t}.', 'Time is not a barrier when it comes to {t}.', 'I receive enough guidance on {t}.', 'The school provides enough opportunities related to {t}.']],
];
const tidyTopic = (s) => String(s || '').replace(/\b(?:of|for|about|on|among|in|tungkol sa)\s+(?:the\s+)?(?:grade\s*\d+|grades?\s*\d+(?:\s*(?:and|to|-)\s*\d+)?|elementary|primary|intermediate|high school|senior high|junior high|college|undergraduate)(?:\s+(?:students?|pupils?|learners?|respondents?))?\s*$/i, '').replace(/^(?:a|an|the)\s+/i, '').replace(/\b(?:questionnaire|survey|interview(?: guide| questions?)?|instrument|likert|rubric|checklist)\b/gi, ' ').replace(/^\s*(?:about|on|for|regarding|tungkol sa|ukol sa)\s+/i, '').replace(/\s+/g, ' ').trim().replace(/[?!.]+$/, '');
const audienceOf = (text) => {
  const m = /\b(grade\s*\d+(?:\s*(?:and|to|-)\s*\d+)?|grades\s*\d+(?:\s*(?:and|to|-)\s*\d+)?|kinder(?:garten)?|pre-?kinder|senior high|junior high|high school|college|teachers?|parents?|librarians?|faculty|staff|elementary|primary|intermediate)(?:\s+(?:students?|pupils?|learners?|respondents?))?/i.exec(String(text || ''));
  return m ? m[0].replace(/\s+/g, ' ').trim() : '';
};
const plain = (arr) => arr.map((q, i) => (i + 1) + '. ' + q);
const stripAudience = (topic, audience) => audience ? topic.replace(new RegExp('\\s*(?:for|among|of|in|to|with)?\\s*(?:the\\s+)?' + audience.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i'), '').trim() : topic;

export function buildQuestionnaire(text, { itemsPerDimension = 4, language = 'english' } = {}) {
  const audience = audienceOf(text) || 'respondents';
  const topic = stripAudience(tidyTopic(String(text).replace(/^.*?\b(?:about|on|for|regarding|tungkol sa|ukol sa)\b\s*/i, '')) || tidyTopic(text) || 'the topic', audienceOf(text)) || 'the topic';
  if (language === 'filipino' || /\b(?:gawa|gumawa|tungkol sa|ukol sa|pagbabasa|mag-aaral|talatanungan)\b/i.test(text) && /\bpagbabasa\b/i.test(text)) return buildQuestionnaireFilipino(text, audience);
  const domain = DOMAINS.find((d) => d.re.test(topic) || d.re.test(text));
  const dims = domain ? domain.dims : GENERIC_DIMS.map(([n, items]) => [n, items.map((i) => i.replaceAll('{t}', topic))]);
  const open = domain ? domain.open : ['What do you think are the main benefits of ' + topic + '?', 'What challenges have you experienced with ' + topic + '?', 'What suggestions do you have to improve ' + topic + '?'];
  const per = Math.max(2, Math.min(6, itemsPerDimension));
  const alignment=[];
  let n = 0;
  const parts = ['**Title (draft):** Questionnaire on ' + topic + (audience !== 'respondents' ? ' among ' + audience : ''), '> Draft for your review. Revise the wording to fit your research questions, have experts validate it, and pilot-test it before use.'];
  parts.push('## Part I. Respondent profile\n_Include only what your objectives need._\n1. Grade level / year: ______\n2. Sex (optional): ☐ Male ☐ Female ☐ Prefer not to say\n3. Age: ______' + (audience !== 'respondents' ? '\n4. Section / class (optional): ______' : ''));
  parts.push('## Part II. ' + (topic.charAt(0).toUpperCase() + topic.slice(1)) + '\n**Directions:** Read each statement and choose the number that best shows how much you agree. There are no right or wrong answers.\n' + LIKERT);
  for (const [name, items] of dims) {
    alignment.push('| '+name+' | '+items[0].replaceAll('|','/')+' | '+(n+1)+'–'+(n+Math.min(items.length,per))+' |');
    const chosen = items.slice(0, per).map((q) => (++n) + '. ' + q + '   5 ☐  4 ☐  3 ☐  2 ☐  1 ☐');
    parts.push('**' + name + '**\n' + chosen.join('\n'));
  }
  parts.push('## Variable and indicator map\nStudy focus — '+topic+'\n\n| Dimension | Example indicator | Items |\n| --- | --- | --- |\n'+alignment.join('\n')+'\n\nCheck each indicator against the operational definition. Separate self-reported perceptions from measured outcomes. Pilot one item at a time and record confusing wording, missing responses and revisions.');
  parts.push('## Part III. Open-ended questions\n' + plain(open).join('\n'));
  parts.push('## Scoring and interpretation (5-point scale)\n| Mean | Verbal interpretation |\n| --- | --- |\n| 4.21 – 5.00 | Strongly Agree |\n| 3.41 – 4.20 | Agree |\n| 2.61 – 3.40 | Neutral |\n| 1.81 – 2.60 | Disagree |\n| 1.00 – 1.80 | Strongly Disagree |');
  parts.push('## Before you use it\n1. Match every item to a research question or objective; delete items that serve none.\n2. Ask 3–5 experts to rate each item for relevance and clarity, then revise ' + wrap('lynn1986') + '.\n3. Pilot-test with a small group like your respondents and compute Cronbach’s alpha for each dimension ' + wrap('tavakol2011', 'boateng2018') + '.\n4. Add a consent or assent statement, make participation voluntary and anonymous, and follow your school’s research ethics and data-privacy rules (in the Philippines, including the Data Privacy Act of 2012). Obtain parent or guardian consent for minors as your school requires.' + (domain?.note ? '\n5. ' + domain.note : ''));
  return { reply: parts.join('\n\n'), references: ['boateng2018', 'tavakol2011', 'lynn1986', 'krosnick2010'].map((k) => REFS[k]), topic, items: n };
}

function buildQuestionnaireFilipino(text, audience) {
  const dims = [
    ['Dalas at oras ng pagbabasa', ['Madalas akong magbasa para sa kasiyahan.', 'Naglalaan ako ng oras sa pagbabasa bukod sa takdang-aralin.', 'Natatapos ko ang mga aklat na sinisimulan ko.', 'Nagbabasa ako sa libreng oras ko sa paaralan.']],
    ['Interes at motibasyon', ['Nasisiyahan akong magbasa ng mga aklat na ako mismo ang pumili.', 'Nagiging mausisa ako at gusto kong matuto pa kapag nagbabasa.', 'Ipinagmamalaki ko ang sarili ko kapag natapos ko ang isang aklat.', 'Gusto kong pag-usapan sa iba ang mga nababasa ko.']],
    ['Access at mga kagamitan', ['Madali akong nakahahanap ng aklat na gusto kong basahin sa paaralan.', 'May mga aklat o babasahin ako sa bahay.', 'May mga aklat sa aklatan na tugma sa aking mga interes.', 'Alam ko kung paano maghanap ng aklat sa aklatan.']],
    ['Pag-unawa at saloobin', ['Naiintindihan ko ang karamihan sa aking nababasa.', 'Nasasabi ko sa sarili kong salita ang pangunahing ideya ng teksto.', 'Ginagamit ko ang mga pahiwatig sa teksto upang maunawaan ang mga bagong salita.', 'Nakatutulong ang pagbabasa upang gumanda ang aking marka sa mga asignatura.']],
  ];
  let n = 0;
  const who = audience !== 'respondents' ? ' ng ' + audience : '';
  const parts = ['**Pamagat (burador):** Talatanungan tungkol sa mga gawi sa pagbabasa' + who, '> Burador ito na kailangan mong repasuhin. Iangkop ang mga pahayag sa iyong mga tanong sa pananaliksik, ipasuri sa mga eksperto, at subukan muna sa maliit na pangkat bago gamitin.',
    '## Bahagi I. Profayl ng tumutugon\n1. Baitang / Antas: ______\n2. Kasarian (opsyonal): ☐ Lalaki ☐ Babae ☐ Mas gustong huwag sabihin\n3. Edad: ______',
    '## Bahagi II. Mga gawi sa pagbabasa\n**Panuto:** Basahin ang bawat pahayag at piliin ang bilang na pinakaangkop sa iyong sagot. Walang tama o maling sagot.\nPanukat: 5 – Lubos na Sumasang-ayon · 4 – Sumasang-ayon · 3 – Walang Pinapanigan · 2 – Hindi Sumasang-ayon · 1 – Lubos na Hindi Sumasang-ayon'];
  for (const [name, items] of dims) parts.push('**' + name + '**\n' + items.map((q) => (++n) + '. ' + q + '   5 ☐  4 ☐  3 ☐  2 ☐  1 ☐').join('\n'));
  parts.push('## Bahagi III. Mga bukás na tanong\n1. Anong uri ng aklat o babasahin ang pinakagusto mo, at bakit?\n2. Ano ang nagpapahirap sa iyo na magbasa nang higit pa?\n3. Ano ang maaaring gawin ng paaralan o aklatan upang matulungan kang magbasa nang higit pa?');
  parts.push('## Pagmamarka at interpretasyon (5 puntos)\n| Mean | Interpretasyon |\n| --- | --- |\n| 4.21 – 5.00 | Lubos na Sumasang-ayon |\n| 3.41 – 4.20 | Sumasang-ayon |\n| 2.61 – 3.40 | Walang Pinapanigan |\n| 1.81 – 2.60 | Hindi Sumasang-ayon |\n| 1.00 – 1.80 | Lubos na Hindi Sumasang-ayon |');
  parts.push('## Bago gamitin\n1. Iugnay ang bawat pahayag sa isang tanong o layunin ng pananaliksik; alisin ang mga hindi kailangan.\n2. Ipasuri ang bawat pahayag sa 3–5 eksperto para sa kaugnayan at kalinawan ' + wrap('lynn1986') + '.\n3. Subukan muna sa maliit na pangkat na kahawig ng mga tutugon at kalkulahin ang Cronbach alpha bawat dimensiyon ' + wrap('tavakol2011', 'boateng2018') + '.\n4. Maglagay ng pahintulot (o assent para sa menor de edad), gawing boluntaryo at hindi nakikilala ang pagsagot, at sundin ang mga tuntunin ng paaralan sa etika ng pananaliksik at ang Data Privacy Act of 2012.');
  return { reply: parts.join('\n\n'), references: ['boateng2018', 'tavakol2011', 'lynn1986', 'krosnick2010'].map((k) => REFS[k]), topic: 'pagbabasa', items: n };
}

const JOB_BANK = {
  librarian: { role: 'librarian', sections: [
    ['Motivation and fit', [['Why do you want to work as a librarian in a school library?', 'Commitment to learners and reading, understanding of the school’s mission.'], ['What does a good school library do for learning?', 'Links to curriculum, reading culture, information literacy.']]],
    ['Collection development and cataloging', [['How do you decide what to add to or remove from a collection?', 'Needs assessment, selection criteria, weeding policy, budget, user input.'], ['Explain how you would classify a book on Philippine history using the Dewey Decimal Classification.', 'Knows main classes (900 History), local adaptations, call-number logic, consistency.'], ['What cataloging standards and tools have you used?', 'MARC, RDA or AACR2, authority control, an ILS such as Follett Destiny.']]],
    ['Reference, instruction and information literacy', [['How would you teach Grade 5 pupils to evaluate a website?', 'Age-appropriate criteria, active learning, collaboration with teachers.'], ['A teacher needs sources on climate change in two days. What do you do?', 'Reference interview, curated resources, open-access and licensed databases, timeline management.']]],
    ['Situational questions', [['A learner returns a book with torn pages. What do you do?', 'Calm, fair, follows circulation policy, documents, educates on care of books.'], ['A student asks for a book you think is above their reading level. How do you respond?', 'Respects the learner’s choice, guides gently, offers alternatives.'], ['A teacher asks to keep a set of books for the whole term. What do you do?', 'Policy, fairness to other users, proposes a classroom collection or extended loan.']]],
    ['Technology, administration and ethics', [['How do you keep records of circulation and inventory?', 'Accuracy, reports, regular inventory, data privacy.'], ['How do you protect borrower privacy?', 'Confidentiality of records, limited access, Data Privacy Act awareness.'], ['How do you handle a request to purchase a book you consider inappropriate?', 'Selection policy, reconsideration procedure, professional ethics, stakeholder dialogue.']]],
    ['Closing', [['Where do you see our library in three years, and what would you contribute?', 'Vision, initiative, collaboration.'], ['What questions do you have for us?', 'Preparedness and genuine interest.']]],
  ] },
  teacher: { role: 'teacher', sections: [
    ['Motivation and philosophy', [['Why did you choose teaching, and what is your teaching philosophy?', 'Clear values, learner-centered approach.']]],
    ['Instruction and assessment', [['Plan a 50-minute lesson on a topic of your choice. How will you know that learners achieved the objective?', 'Aligned objectives, activities, formative assessment.'], ['How do you support learners who are behind and those who are ahead?', 'Differentiation, evidence of intervention.']]],
    ['Situational questions', [['A learner is repeatedly disruptive. What steps do you take?', 'Calm, private conversation, discipline policy, parent communication.'], ['A parent disagrees with a grade. How do you respond?', 'Listens, shows evidence and rubric, stays professional.']]],
    ['Closing', [['What would you like to learn or improve in your first year?', 'Reflection, growth mindset.']]],
  ] },
};
JOB_BANK.generic = { role: 'position', sections: [
  ['Motivation and fit', [['Why are you interested in this position and our organization?', 'Knowledge of the organization and role.'], ['What are your main strengths for this role?', 'Specific, relevant evidence.']]],
  ['Experience and skills', [['Describe a project you are proud of. What was your role and result?', 'Ownership, measurable result, teamwork.'], ['Tell me about a time you made a mistake at work. What did you do?', 'Honesty, correction, learning (STAR: Situation, Task, Action, Result).']]],
  ['Situational questions', [['A colleague disagrees with your approach. What do you do?', 'Listens, seeks common ground, escalates only if needed.'], ['You have two urgent tasks and not enough time. How do you decide?', 'Prioritization, communication, delegation.']]],
  ['Closing', [['Where do you see yourself in three years?', 'Realistic goals, fit with the organization.'], ['What questions do you have for us?', 'Preparedness.']]],
] };

export function buildInterviewGuide(text) {
  const t = String(text || '');
  const job = /\b(?:applicant|candidate|job|hiring|hire|recruit\w*|position|vacancy|employment|panayam sa trabaho|for a (?:librarian|teacher|library assistant))\b/i.test(t) && !/\b(?:research|study|participants?|respondents?|thesis|qualitative)\b/i.test(t);
  if (job) {
    const bank = /\blibrarian|library assistant|library staff|archivist\b/i.test(t) ? JOB_BANK.librarian : /\bteacher|instructor|faculty|educator\b/i.test(t) ? JOB_BANK.teacher : JOB_BANK.generic;
    let n = 0;
    const body = bank.sections.map(([name, qs]) => '## ' + name + '\n' + qs.map(([q, listen]) => (++n) + '. ' + q + '\n   _Listen for:_ ' + listen).join('\n')).join('\n\n');
    return { reply: 'Here is a job-interview guide for a ' + bank.role + ' applicant (' + n + ' questions). Ask every candidate the same core questions, take notes against the “listen for” points, and score with a common rubric so the comparison is fair.\n\n' + body + '\n\n## Tips for the panel\n- Use the same questions and scoring rubric for all candidates.\n- Ask behavioral questions as “Tell me about a time…” and look for the situation, task, action and result.\n- Avoid questions about age, marital or family status, religion or other personal matters unrelated to the job.\n- Leave time for the candidate’s questions and explain next steps.', references: [], topic: bank.role, items: n, job: true };
  }
  const audience = audienceOf(t) || 'participants';
  const topic = stripAudience(tidyTopic(String(t).replace(/^.*?\b(?:about|on|for|regarding|tungkol sa|ukol sa)\b\s*/i, '')) || tidyTopic(t) || 'the topic', audienceOf(t)) || 'the topic';
  const structured = /\bstructured\b/i.test(t) && !/semi/i.test(t);
  const lines = [
    ['Opening and rapport', ['Thank you for agreeing to talk with me. May I start with a few words about yourself?', 'Before we begin, do you have any questions about the purpose of this interview or how your answers will be used?']],
    ['Main questions', ['Can you tell me about your experience with ' + topic + '?', 'How would you describe what ' + topic + ' means to you?', 'Can you describe a recent time when ' + topic + ' was important for you?', 'What helps you when it comes to ' + topic + '?', 'What makes ' + topic + ' difficult for you?', 'How has your experience of ' + topic + ' changed over time?']],
    ['Closing', ['Is there anything about ' + topic + ' that we have not talked about and you would like to add?', 'Do you have suggestions for how ' + topic + ' could be improved?', 'Is there anyone else you think I should talk to?']],
  ];
  const probes = ['When you mentioned '+topic+', what happened most recently?', 'If the participant reports a change, ask what was different before and after it.', 'If experiences vary, ask when '+topic+' played a different role and what else was happening then.', 'Can you give me an example?', 'What was that like for you?', 'What do you mean by …?', 'Why do you think that happened?'];
  let n = 0;
  const body = lines.map(([name, qs]) => '## ' + name + '\n' + qs.map((q) => (++n) + '. ' + q).join('\n')).join('\n\n');
  return { reply: (structured ? 'Interview schedule (structured): ask these in the same order and wording for every participant.' : 'Semi-structured interview guide for ' + audience + ' on ' + topic + '. Keep the main questions, but follow the participant’s answers with probes and skip questions already answered.') + '\n\n> Draft for your review. Align every main question with a research question, pilot it with one or two people, and revise ' + wrap('kallio2016', 'turner2010') + '.\n\n' + body + '\n\n## Probes you can use\n' + probes.map((p) => '- ' + p).join('\n') + '\n\n## Before the interview\n1. Obtain informed consent (and assent and guardian permission for minors); explain that taking part is voluntary and may stop at any time.\n2. Ask permission before audio-recording; store recordings and transcripts securely and use codes instead of names.\n3. Use open questions that cannot be answered with a plain yes or no, avoid leading wording, and let silence work.\n4. After transcribing, analyze with a documented method such as thematic analysis ' + wrap('braun2006') + '.', references: ['kallio2016', 'turner2010', 'dicicco2006', 'braun2006'].map((k) => REFS[k]), topic, items: n };
}

export function buildRubric(text) {
  const topic = tidyTopic(String(text).replace(/^.*?\b(?:for|about|on|of)\b\s*/i, '')) || 'the task';
  const essay = /\bessay|paragraph|report|composition|sanaysay|writing|research paper|thesis\b/i.test(text);
  const crit = essay ? [['Content and ideas', 'Ideas are accurate, original and fully developed', 'Ideas are accurate and mostly developed', 'Ideas are partly accurate or thin', 'Ideas are unclear or inaccurate'], ['Organization', 'Clear introduction, logical body, strong conclusion', 'Mostly clear structure', 'Structure is uneven', 'No clear structure'], ['Evidence and sources', 'Strong, relevant evidence, properly cited', 'Relevant evidence, mostly cited', 'Limited evidence or citation', 'No evidence or citation'], ['Language and mechanics', 'Precise, correct, appropriate style', 'Few minor errors', 'Errors sometimes hinder meaning', 'Frequent errors hinder meaning']] : [['Content / accuracy', 'Complete and accurate', 'Mostly accurate', 'Partly accurate', 'Inaccurate or missing'], ['Organization / process', 'Highly organized, clear steps', 'Mostly organized', 'Somewhat organized', 'Disorganized'], ['Use of resources', 'Uses varied, reliable resources well', 'Uses reliable resources', 'Uses few resources', 'Uses no or unreliable resources'], ['Communication / presentation', 'Clear, engaging and polished', 'Clear', 'Sometimes unclear', 'Unclear']];
  return { reply: 'Analytic rubric (draft) for ' + topic + '. Adjust the criteria and weights to your learning objectives, and share it with learners before the task.\n\n| Criteria | 4 – Exemplary | 3 – Proficient | 2 – Developing | 1 – Beginning |\n| --- | --- | --- | --- | --- |\n' + crit.map((c) => '| **' + c[0] + '** | ' + c.slice(1).join(' | ') + ' |').join('\n') + '\n\n**Scoring:** add the scores (maximum ' + crit.length * 4 + '). Convert to the grading scale your school uses.', references: [], topic, items: crit.length };
}

export function buildChecklist(text) {
  const topic = tidyTopic(String(text).replace(/^.*?\b(?:for|about|on|of)\b\s*/i, '')) || 'the activity';
  const rows = ['The learner begins the task without needing repeated reminders.', 'The learner follows the agreed steps in order.', 'The learner uses materials and resources properly.', 'The learner works respectfully with others.', 'The learner asks for help or clarification when needed.', 'The learner completes the task within the time given.', 'The learner can explain what they did.'];
  return { reply: 'Observation checklist (draft) for ' + topic + '. Tick what you observe and add a short note; define each behavior clearly before you start so different observers record the same thing.\n\n| # | Behavior | Observed | Not observed | Notes |\n| --- | --- | --- | --- | --- |\n' + rows.map((r, i) => '| ' + (i + 1) + ' | ' + r + ' | ☐ | ☐ | |').join('\n'), references: [], topic, items: rows.length };
}

export function buildInstrument(kind, text, opts) {
  if (kind === 'interview') return buildInterviewGuide(text);
  if (kind === 'questionnaire') return buildQuestionnaire(text, opts);
  if (kind === 'rubric') return buildRubric(text);
  if (kind === 'checklist') return buildChecklist(text);
  return null;
}
export const instrumentLabel = { interview: 'Interview guide (draft template)', questionnaire: 'Questionnaire (draft template)', rubric: 'Rubric (draft template)', checklist: 'Observation checklist (draft template)' };
