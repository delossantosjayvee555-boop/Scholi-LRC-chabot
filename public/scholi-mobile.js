/* Adapts the homepage to the device: shorter search hint on phones and a lighter mode on weaker devices. */
(function () {
  'use strict';
  const root = document.documentElement, mq = matchMedia('(max-width:560px)');
  const q = document.getElementById('q');
  const full = q && q.getAttribute('placeholder');
  const hint = () => { if (q && full) q.setAttribute('placeholder', mq.matches ? 'Ask or search…' : full); };
  hint(); (mq.addEventListener ? mq.addEventListener('change', hint) : mq.addListener(hint));
  const c = navigator.connection || {};
  const weak = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) || c.saveData === true || /(^|-)2g$/.test(c.effectiveType || '');
  if (weak) root.classList.add('lite');
})();
