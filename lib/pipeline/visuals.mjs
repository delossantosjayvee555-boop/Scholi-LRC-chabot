/** Unified pipeline steps 8: decide, retrieve, verify, select, or offer an original labelled diagram. */
import { classroomDiagram } from './classroom.mjs';
import { generationStatus } from '../images/capability.mjs';
import { detectIntent, planVisual, resolveFollowUp } from './intent.mjs';
import { PROVIDERS, providersFor } from '../images/providers.mjs';
import { selectVisuals } from '../images/select.mjs';
import { createHash } from 'node:crypto';
import * as store from '../images/store.mjs';

const cacheKey = (plan) => 'scholi:img:search:' + createHash('sha256').update(plan.queries.join('|') + '|' + plan.provider).digest('hex').slice(0, 24);

export function generationPrompt(plan, text) {
  return `Educational diagram for learners: ${plan.label}. Question context: ${String(text).slice(0, 300)}. Show only well-established facts, keep labels short and few, and do not invent numbers or names.`;
}

export async function buildVisuals({ text, history = [], fetchImpl = globalThis.fetch, now = new Date(), audience = 'learner', generationStatusFn = generationStatus, noAI = false, preferOpen = false }) {
  const intent = detectIntent(text, history);
  const follow = resolveFollowUp(text, history);
  const plan = planVisual(text, history, intent);
  const base = { intent: intent.type, followup: follow.resolved, topic: follow.topic || '', needed: plan.needed, visuals: [], generate: null, notice: '' };
  if (!plan.needed) return { ...base, reason: plan.reason };
  const settings = await store.getSettings();

  // Original-diagram offer (used when open repositories rarely hold a suitable image, or retrieval fails).
  const genAvailable = async () => !noAI && (await generationStatusFn(settings)).available;
  const offerGeneration = async (reason) => (await genAvailable()) ? { available: true, auto: settings.autoGenerate && audience==='teacher', reason, prompt: generationPrompt(plan, follow.text), label: plan.label } : null;

  const young = audience !== 'teacher' || /\bgrade\s*[1-6]\b|\b(simple|kid|child|elementary)\b/i.test(text);
  const diagram = young && !preferOpen && !/\b(?:photos?|photographs?|open[- ]access images?|Wikimedia|archival images?)\b/i.test(text) && settings.retrievalEnabled ? classroomDiagram(plan.topicId) : null;
  if (diagram) return {...base,diagram,plan:{topicId:plan.topicId,subject:plan.subject},generate:plan.explicit?await offerGeneration('alternate-illustration'):null};
  if (plan.preferGenerated && !preferOpen || !settings.retrievalEnabled) return { ...base, plan: { topicId: plan.topicId, subject: plan.subject }, generate: await offerGeneration(plan.preferGenerated ? 'diagram-topic' : 'retrieval-disabled') };

  // Cached search results (metadata only; image bytes are never stored).
  let candidates; const ids = providersFor(plan, settings).filter(id=>id!=='nasa'); const key = cacheKey({...plan,provider:plan.provider+'|'+ids.join(',')});
  try { const c = await store.kvGet(key); if (c) candidates = JSON.parse(c); } catch { /* ignore */ }
  const errors = [];
  if (!candidates) {
    const jobs = [];
    for (const id of ids) for (const q of plan.queries.slice(0, 2)) jobs.push(PROVIDERS[id].search(q, { fetchImpl }).then((r) => r, (e) => { errors.push(`${id}:${e.status || e.name}`); return []; }));
    candidates = (await Promise.all(jobs)).flat();
    if (candidates.length) await store.kvSet(key, JSON.stringify(candidates), 7 * 86400).catch(() => {});
    if (errors.length && !candidates.length) await store.countError().catch(() => {});
  }
  const hidden = await store.flaggedIds(); const rejected = await store.rejectedIds();
  const max = settings.maxImagesPerAnswer;
  const picked = selectVisuals(candidates, {...plan,young}, { max, minRelevance: settings.minRelevance, flagged: hidden, rejected, now });
  await store.countRetrieval(picked.visuals.length > 0).catch(() => {});
  for (const v of picked.visuals) await store.rememberRecord(v).catch(() => {});
  const out = { ...base, visuals: picked.visuals, plan: { topicId: plan.topicId, subject: plan.subject }, stats: picked.stats, providerErrors: errors };
  if (!picked.visuals.length) { out.generate = await offerGeneration('no-verified-image'); out.notice = 'No age-appropriate, openly licensed image matched well enough.'; }
  return out;
}
