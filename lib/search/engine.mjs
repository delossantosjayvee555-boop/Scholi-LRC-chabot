/**
 * Nexus skills, as an internal capability of the existing engine (no separate page, no separate chat).
 *
 * The homepage chatbot, Study Studio, Deep Research, the library tools and the Research Toolkit all call
 * these small functions from where they already work. Nothing here makes a network request except
 * `nexusSources`, and that is opt-in (SCHOLI_NEXUS_PROVIDERS=1) because the extra providers are written
 * from public documentation and have not been exercised against the live services.
 */
import { expand, route } from './query.mjs';
import { sanitizeRetrieved, UNTRUSTED_SYSTEM } from './passages.mjs';
import { trimHistory } from './budget.mjs';
import { federate, availability, diagnose } from './federated.mjs';
import { dedupe } from './hybrid.mjs';
import { metrics } from './metrics.mjs';

export { UNTRUSTED_SYSTEM, route, metrics };

// "pH level" is chemistry, not "Philippines".
const CHEMISTRY_PH = /\bph\b/i;
const CHEMISTRY_CONTEXT = /\b(?:level|scale|value|acid|acids|base|bases|soil|litmus|water|indicator|buffer|solution)\b/i;

/** Skill 1: understand a query (Filipino/Taglish, abbreviations, spelling repair, synonyms). Pure, offline. */
export function understand(text) {
  const raw = String(text ?? '');
  const none = { changed: false, language: 'english', terms: [], synonyms: [], corrections: [], translated: [], abbreviations: [] };
  if (CHEMISTRY_PH.test(raw) && CHEMISTRY_CONTEXT.test(raw)) return none;
  const x = expand(raw);
  const changed = x.translated.length > 0 || x.corrections.length > 0 || x.abbreviations.length > 0;
  return { changed, language: x.language, terms: x.terms, synonyms: x.synonyms, corrections: x.corrections, translated: x.translated, abbreviations: x.abbreviations };
}

/** The terms an index should see: English-language words for a Filipino/abbreviated/misspelt question, else nothing to add. */
export function searchTerms(text, max = 12) {
  const u = understand(text);
  return u.changed ? u.terms.slice(0, max) : [];
}

/** Skill 2: classify the question (twelve classes) and report what the router would do. Used for diagnostics and response metadata. */
export function classify(text, { history = [], mode = 'auto' } = {}) {
  const p = route(String(text ?? ''), { history, mode });
  return { class: p.class, modelTier: p.modelTier, needsEvidence: p.needsEvidence, language: p.expansion.language, flags: p.flags };
}

/** Skill 3: retrieved text is data. Drop passages that carry instructions to the model. */
export const passageIsSafe = (text) => sanitizeRetrieved(text).flagged.length === 0;

/** Skill 4: keep the most recent turns that fit a token budget. */
export const fitHistory = (history, maxTokens = 1500) => trimHistory(history, maxTokens);

/** Skill 5: extra scholarly providers (Semantic Scholar, PubMed, CORE with a key), merged into the normal retrieval. Opt-in. */
export const nexusProvidersEnabled = (env = process.env) => env.SCHOLI_NEXUS_PROVIDERS === '1';
const NEXUS_PROVIDERS = ['semanticscholar', 'pubmed', 'core'];

/** Convert a federated record to the shape the answer pipeline already uses. Only records with an abstract and authors qualify, like OpenAlex records. */
export function toSource(d) {
  const text = String(d.abstract || d.text || '');
  if (!d.title || text.length <= 150 || !d.authors?.length) return null;
  const doi = String(d.doi || '');
  const url = doi ? 'https://doi.org/' + doi : d.url;
  if (!url) return null;
  return {
    type: d.type === 'book' ? 'book' : 'article', provider: d.provider, title: d.title, authors: d.authors, year: d.year || null,
    journal: d.venue || '', doi, url, oaUrl: d.oaUrl || d.fullTextUrl || '', isOpenAccess: !!d.isOpenAccess,
    countryCode: d.phInstitution ? 'PH' : null, text, ...(d.retracted ? { retracted: true } : {}),
  };
}

export async function nexusSources(query, { fetchImpl, env = process.env, signal } = {}) {
  if (!nexusProvidersEnabled(env) || !query) return [];
  const r = await federate(NEXUS_PROVIDERS, query, { fetchImpl, env, signal, deadlineMs: 4500, perProviderMs: 4000 });
  if (r.partialFailure && !r.docs.length) throw new Error('Nexus providers returned nothing');
  return dedupe(r.docs).map(toSource).filter(Boolean).slice(0, 8);
}

/** What this engine can do right now, for `/api/ask` diagnostics. */
export function capabilities(env = process.env) {
  return {
    queryUnderstanding: true, injectionGuard: true, historyBudget: true,
    extraProviders: nexusProvidersEnabled(env) ? availability(env) : 'off (set SCHOLI_NEXUS_PROVIDERS=1)',
  };
}
export { diagnose };
