# Supplementary RRL and synthesis supporting the Scholi 4.8.0 design

Purpose: show what published work supports each design claim in `docs/CHECKUP-4.8.0.md`, and where the support is weak.
**Verification status:** these entries were written from knowledge, not looked up. Run `npm run verify:refs` (checks the DOIs against Crossref) and open each link before citing any of them in a paper, a PAASCU document or a proposal. Statements below are paraphrases kept deliberately general; check the exact wording and figures in the source.

## A. Question form is a real, classifiable thing (supports `question-shape.mjs`)
Research on question asking in tutoring shows that questions can be classified into systematic categories and that learners ask relatively few questions of the deeper kinds, so a tutoring system gains from recognising the form of the question and prompting for fuller ones (Graesser & Person, 1994). Survey methodology reaches the parallel conclusion for instruments: the format of an item (closed, open, rating, ranking) determines what can be analysed and what can be missed (Krosnick & Presser, 2010; Dillman et al., 2014).
*Synthesis:* both literatures treat the *form* of a question as a design variable, not decoration. *Gap:* neither tests a school-library chatbot; the shape taxonomy here is a practical adaptation, not a validated instrument.

## B. Questionnaires and interviews (supports the method cards and instrument builders)
Guidance on instrument development converges on the same sequence: define constructs, write clear single-idea items, review with experts, pilot, compute reliability, revise (Boateng et al., 2018; Taherdoost, 2016; Lynn, 1986; Tavakol & Dennick, 2011). For interviews, semi-structured designs are the most common qualitative choice and depend on a guide that is developed from the research questions and pilot-tested (DiCicco-Bloom & Crabtree, 2006; Kallio et al., 2016; Turner, 2010). Likert-type data are ordinal; a scale score is more defensible than a single item (Sullivan & Artino, 2013). On sample size, a Philippine statistical paper cautions against defaulting to Slovin's formula (Tejada & Punzalan, 2012).
*Synthesis:* the builders therefore ship drafts with explicit "validate and pilot-test" steps rather than finished instruments. *Gap:* the item banks themselves (reading, library, technology…) are the author's wording and have no validity evidence yet.

## C. Why answers are copied from sources and cited (supports extractive composers and citation verification)
Surveys of natural-language generation document that generated text can contain statements unsupported by the input (hallucination) (Ji et al., 2023). Retrieval-augmented generation, which conditions a model on retrieved documents, was proposed and reported to improve factual specificity on knowledge-intensive tasks (Lewis et al., 2020), but it does not remove the need to check that each claim is in the retrieved text.
*Synthesis:* Scholi's rule that every shown sentence must be found verbatim in a cited source, and that yes/no verdicts are not produced from keywords, follows the cautious end of this literature. *Gap:* these studies do not evaluate keyword-based extractive composers; the heuristics here (advantage/disadvantage words, order words) are untested against human judgement. A small labelled test set from your own library questions would be the next step.

## D. Open-concept (exploratory) search (supports facet expansion, full-article reading and "more like this")
Work on information seeking distinguishes simple lookup from exploratory search, where users learn and investigate over several steps and benefit from systems that broaden and relate results (Marchionini, 2006). Facet queries (types, examples, advantages, history) and related-article hops are a simple way to support that style without a model.
*Gap:* no evidence here that these particular facets improve answers for pupils; measure with the question battery before making claims.

## E. Source quality and access (supports labelling and open-access preference)
A comparison of science entries in Wikipedia and Encyclopaedia Britannica reported a similar number of errors per article, although the study was disputed (Giles, 2005), which supports using encyclopedic sources for orientation while still showing revision links and encouraging a second source. Large-scale analyses estimate that only a minority, though a growing share, of the scholarly literature is freely readable (Piwowar et al., 2018), which is why Scholi labels access and never presents a paywalled abstract as full text.

## F. Literature review and synthesis (supports `composeSynthesis` and the RRL card)
Guides to literature reviews distinguish summary from synthesis, recommend organising by concept, and recommend recording sources in a matrix (Webster & Watson, 2002; Snyder, 2019; Grant & Booth, 2009). `composeSynthesis` produces that matrix from abstracts and flags its limits.
*Gap:* abstracts are not studies. The synthesis is a starting point for reading, not a review.

## G. Legal context
Questionnaire and interview templates remind users to follow research-ethics procedures and the Data Privacy Act of 2012 (Republic Act No. 10173).

## References (verify before use)
- Boateng, G. O., Neilands, T. B., Frongillo, E. A., Melgar-Quiñonez, H. R., & Young, S. L. (2018). Best practices for developing and validating scales for health, social, and behavioral research: A primer. *Frontiers in Public Health, 6*, Article 149. https://doi.org/10.3389/fpubh.2018.00149
- DiCicco-Bloom, B., & Crabtree, B. F. (2006). The qualitative research interview. *Medical Education, 40*(4), 314–321. https://doi.org/10.1111/j.1365-2929.2006.02418.x
- Dillman, D. A., Smyth, J. D., & Christian, L. M. (2014). *Internet, phone, mail, and mixed-mode surveys: The tailored design method* (4th ed.). Wiley.
- Giles, J. (2005). Internet encyclopaedias go head to head. *Nature, 438*, 900–901. https://doi.org/10.1038/438900a
- Grant, M. J., & Booth, A. (2009). A typology of reviews: An analysis of 14 review types and associated methodologies. *Health Information & Libraries Journal, 26*(2), 91–108. https://doi.org/10.1111/j.1471-1842.2009.00848.x
- Graesser, A. C., & Person, N. K. (1994). Question asking during tutoring. *American Educational Research Journal, 31*(1), 104–137. https://doi.org/10.3102/00028312031001104
- Ji, Z., Lee, N., Frieske, R., Yu, T., Su, D., Xu, Y., Ishii, E., Bang, Y. J., Madotto, A., & Fung, P. (2023). Survey of hallucination in natural language generation. *ACM Computing Surveys, 55*(12), Article 248. https://doi.org/10.1145/3571730
- Kallio, H., Pietilä, A.-M., Johnson, M., & Kangasniemi, M. (2016). Systematic methodological review: Developing a framework for a qualitative semi-structured interview guide. *Journal of Advanced Nursing, 72*(12), 2954–2965. https://doi.org/10.1111/jan.13031
- Krosnick, J. A., & Presser, S. (2010). Question and questionnaire design. In P. V. Marsden & J. D. Wright (Eds.), *Handbook of survey research* (2nd ed., pp. 263–313). Emerald.
- Lewis, P., Perez, E., Piktus, A., Petroni, F., Karpukhin, V., Goyal, N., Küttler, H., Lewis, M., Yih, W., Rocktäschel, T., Riedel, S., & Kiela, D. (2020). Retrieval-augmented generation for knowledge-intensive NLP tasks. *Advances in Neural Information Processing Systems, 33*, 9459–9474. https://arxiv.org/abs/2005.11401
- Lynn, M. R. (1986). Determination and quantification of content validity. *Nursing Research, 35*(6), 382–385. https://doi.org/10.1097/00006199-198611000-00017
- Marchionini, G. (2006). Exploratory search: From finding to understanding. *Communications of the ACM, 49*(4), 41–46. https://doi.org/10.1145/1121949.1121979
- Piwowar, H., Priem, J., Larivière, V., Alperin, J. P., Matthias, L., Norlander, B., Farley, A., West, J., & Haustein, S. (2018). The state of OA: A large-scale analysis of the prevalence and impact of Open Access articles. *PeerJ, 6*, e4375. https://doi.org/10.7717/peerj.4375
- Snyder, H. (2019). Literature review as a research methodology: An overview and guidelines. *Journal of Business Research, 104*, 333–339. https://doi.org/10.1016/j.jbusres.2019.07.039
- Sullivan, G. M., & Artino, A. R., Jr. (2013). Analyzing and interpreting data from Likert-type scales. *Journal of Graduate Medical Education, 5*(4), 541–542. https://doi.org/10.4300/JGME-5-4-18
- Taherdoost, H. (2016). Validity and reliability of the research instrument; how to test the validation of a questionnaire/survey in a research. *International Journal of Academic Research in Management, 5*(3), 28–36. https://doi.org/10.2139/ssrn.3205040
- Tavakol, M., & Dennick, R. (2011). Making sense of Cronbach's alpha. *International Journal of Medical Education, 2*, 53–55. https://doi.org/10.5116/ijme.4dfb.8dfd
- Tejada, J. J., & Punzalan, J. R. B. (2012). On the misuse of Slovin's formula. *The Philippine Statistician, 61*(1), 129–136.
- Turner, D. W., III. (2010). Qualitative interview design: A practical guide for novice investigators. *The Qualitative Report, 15*(3), 754–760. https://doi.org/10.46743/2160-3715/2010.1178
- Webster, J., & Watson, R. T. (2002). Analyzing the past to prepare for the future: Writing a literature review. *MIS Quarterly, 26*(2), xiii–xxiii.
- Data Privacy Act of 2012, Republic Act No. 10173 (Philippines).
(Likert, Cronbach, Braun & Clarke, Etikan et al., and Creswell & Creswell are listed with the method cards in `lib/pipeline/method-library.mjs`.)
