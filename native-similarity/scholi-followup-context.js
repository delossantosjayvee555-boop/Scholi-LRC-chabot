/* Generated from shared follow-up rules. */
(function(root){
/** Explicit contextual requests, not standalone questions about a new subject. */
function contextualFollowUp(text){
 const q=String(text||'').trim().replace(/[.!?]+$/,'');
 return /^(?:why|how|examples?|more|tell me more|elaborate|continue|references?|sources?|citations?|rrl|supporting evidence|bakit|paano|halimbawa|sanggunian)$/i.test(q)
 || /^(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:give|show|provide|add|make|draw|create|list|explain|cite)\s+(?:me\s+)?(?:some\s+|a\s+|an\s+|the\s+)?(?:more\s+|simple\s+|supporting\s+|related\s+|practical\s+)*(?:examples?|references?|sources?|citations?|research studies|evidence|diagram|concept map|mind map|flowchart|summary table|table|photos?|photographs?|pictures?|images?|maps?|charts?)(?:\s+(?:of|for|about|on)\s+(?:it|this|that|them|the topic))?$/i.test(q)
 || /^(?:please\s+)?(?:explain|describe|summari[sz]e|simplify|elaborate on|tell me more about)\s+(?:it|this|that|them|the topic)\b/i.test(q)
 || /^(?:what|why|how|when|where|which|who)\s+(?:(?:is|are|was|were|do|does|did|can|could|would|should|has|have|will)\s+)?(?:it|this|that|they|them|its|their|these|those|the two)\b/i.test(q)
 || /^(?:bakit|paano|ano ang|ipaliwanag)\s+(?:ito|iyon|nito|niyon|iyan|mga halimbawa nito)\b/i.test(q)
 || /^(?:in simpler terms|simpler|simplify|in more detail|mas simple|sa madaling salita)$/i.test(q);
}
function contextualMessages(messages,reviewedTopic,question){
 // Only a public reviewed lesson title is carried from the local session.
 // Never send the local answer, saved metadata or private documents.
 return reviewedTopic
  ? [...(contextualFollowUp(question)?[{role:'user',content:String(reviewedTopic).slice(0,140)}]:[]),...messages.slice(-1)]
  : messages.slice(-8);
}

root.ScholiFollowupContext={contextualFollowUp,contextualMessages};
})(typeof window==="undefined"?globalThis:window);
