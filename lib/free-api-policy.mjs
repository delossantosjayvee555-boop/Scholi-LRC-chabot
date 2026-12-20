// Phase 9 uses configured Groq/NVIDIA routes only unless the operator explicitly opts in to paid routing.
// Existing deployments remain unchanged until the Phase 9 bridge is activated.
export const freeOnly=()=>process.env.SCHOLI_FREE_API_ONLY==='on'||(process.env.SCHOLI_PHASE9_PLATFORM==='on'&&process.env.SCHOLI_FREE_API_ONLY!=='off');
