/* Quote of the day: one quote per local calendar day, with live motion. Attributions follow common usage. */
(function () {
  'use strict';
  const Q = [
    ['The more that you read, the more things you will know. The more that you learn, the more places you\u2019ll go.', 'Dr. Seuss'],
    ['The beautiful thing about learning is that no one can take it away from you.', 'B. B. King'],
    ['Today a reader, tomorrow a leader.', 'Margaret Fuller'],
    ['I have always imagined that Paradise will be a kind of library.', 'Jorge Luis Borges'],
    ['Books are a uniquely portable magic.', 'Stephen King'],
    ['There is no friend as loyal as a book.', 'Ernest Hemingway'],
    ['The expert in anything was once a beginner.', 'Helen Hayes'],
    ['Genius is one percent inspiration and ninety-nine percent perspiration.', 'Thomas Edison'],
    ['The only way to do great work is to love what you do.', 'Steve Jobs'],
    ['Success is the sum of small efforts, repeated day in and day out.', 'Robert Collier'],
    ['The journey of a thousand miles begins with a single step.', 'Lao Tzu'],
    ['Education is the passport to the future, for tomorrow belongs to those who prepare for it today.', 'Malcolm X'],
    ['Education is the most powerful weapon which you can use to change the world.', 'Nelson Mandela'],
    ['An investment in knowledge pays the best interest.', 'Benjamin Franklin'],
    ['Knowledge is power.', 'Francis Bacon'],
    ['Nothing in life is to be feared, it is only to be understood.', 'Marie Curie'],
    ['Be less curious about people and more curious about ideas.', 'Marie Curie'],
    ['If I have seen further, it is by standing on the shoulders of giants.', 'Isaac Newton'],
    ['The important thing is not to stop questioning.', 'Albert Einstein'],
    ['Imagination is more important than knowledge.', 'Albert Einstein'],
    ['It does not matter how slowly you go as long as you do not stop.', 'Confucius'],
    ['The youth is the hope of our future.', 'Jos\u00e9 Rizal'],
    ['Reading is to the mind what exercise is to the body.', 'Joseph Addison'],
    ['A room without books is like a body without a soul.', 'Cicero'],
    ['Libraries were full of ideas \u2014 perhaps the most dangerous and powerful of all weapons.', 'Sarah J. Maas'],
    ['The mind is not a vessel to be filled, but a fire to be kindled.', 'Plutarch'],
    ['Wisdom begins in wonder.', 'Socrates'],
    ['We are what we repeatedly do. Excellence, then, is not an act, but a habit.', 'Will Durant'],
    ['Start where you are. Use what you have. Do what you can.', 'Arthur Ashe'],
    ['Reading gives us someplace to go when we have to stay where we are.', 'Mason Cooley'],
    ['Once you learn to read, you will be forever free.', 'Frederick Douglass'],
    ['Curiosity is, in great and generous minds, the first passion and the last.', 'Samuel Johnson'],
    ['Learning never exhausts the mind.', 'Leonardo da Vinci'],
    ['Do what you can, with what you have, where you are.', 'Theodore Roosevelt'],
    ['The pen is mightier than the sword.', 'Edward Bulwer-Lytton'],
    ['Dream big and dare to fail.', 'Norman Vaughan'],
    ['The roots of education are bitter, but the fruit is sweet.', 'Aristotle'],
    ['It always seems impossible until it is done.', 'Nelson Mandela'],
    ['Fall seven times, stand up eight.', 'Japanese proverb'],
    ['I am still learning.', 'Michelangelo'],
    ['So many books, so little time.', 'Frank Zappa'],
    ['Whether you think you can, or you think you can\u2019t, you\u2019re right.', 'Henry Ford']
  ];
  const gcd = (a, b) => (b ? gcd(b, a % b) : a), STRIDE = [7, 11, 13, 17, 19].find((s) => gcd(s, Q.length) === 1) || 1;
  const dayNo = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const pick = (d) => Q[(dayNo(d) * STRIDE) % Q.length];
  if (typeof module !== 'undefined') module.exports = { Q, pick, dayNo };
  if (typeof document === 'undefined') return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function build() {
    const slot = document.getElementById('dqSlot'), hero = document.getElementById('hero'); if (!(slot || hero) || document.getElementById('dailyquote')) return;
    const s = document.createElement('section'); s.id = 'dailyquote'; s.className = 'dq'; s.setAttribute('aria-label', 'Quote of the day');
    s.innerHTML = '<canvas class="dq-cv" aria-hidden="true"></canvas><div class="dq-in"><p class="dq-kicker">\u2726 Quote of the day \u00b7 <span id="dqDate"></span></p><blockquote class="dq-q"><span class="dq-mark" aria-hidden="true">\u201c</span><span id="dqText"></span><i class="dq-caret" aria-hidden="true"></i></blockquote><p class="dq-by" id="dqBy"></p><div class="dq-foot"><svg class="dq-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/><circle id="dqArc" cx="18" cy="18" r="15"/></svg><span id="dqNext"></span></div></div>';
    slot ? slot.appendChild(s) : hero.insertAdjacentElement('afterend', s); return s;
  }
  let typing = 0;
  function render() {
    const s = build() || document.getElementById('dailyquote'); if (!s) return;
    const d = new Date(), q = pick(d), el = document.getElementById('dqText'), by = document.getElementById('dqBy');
    document.getElementById('dqDate').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    clearInterval(typing); by.textContent = '\u2014 ' + q[1]; by.classList.remove('on'); el.textContent = '';
    s.setAttribute('aria-label', 'Quote of the day: ' + q[0] + ' by ' + q[1]);
    if (reduce) { el.textContent = q[0]; by.classList.add('on'); return; }
    let i = 0; typing = setInterval(() => { el.textContent = q[0].slice(0, ++i); if (i >= q[0].length) { clearInterval(typing); by.classList.add('on'); } }, 26);
  }
  function tick() {
    const d = new Date(), mid = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), start = new Date(d.getFullYear(), d.getMonth(), d.getDate()), left = mid - d;
    const arc = document.getElementById('dqArc'), nx = document.getElementById('dqNext'); if (!arc) return;
    arc.style.strokeDashoffset = String(94.2 * (1 - (d - start) / 864e5));
    nx.textContent = 'New quote in ' + Math.floor(left / 36e5) + 'h ' + Math.floor(left % 36e5 / 6e4) + 'm';
    if (left < 1500 && !tick.done) { tick.done = true; setTimeout(() => { tick.done = false; render(); }, left + 300); }
  }
  function art() {
    const c = document.querySelector('.dq-cv'); if (!c) return; const g = c.getContext('2d'); let W, H; const orbs = Array.from({ length: 26 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3, v: .0002 + Math.random() * .0004, g: i % 4 === 0 }));
    const size = () => { const r = c.getBoundingClientRect(); W = c.width = r.width; H = c.height = r.height; }; size(); addEventListener('resize', size);
    function draw(t) {
      g.clearRect(0, 0, W, H);
      for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 0; x <= W; x += 8) { const y = H * (.55 + k * .12) + Math.sin(x / 90 + t / 1800 + k * 2) * 22 + Math.sin(x / 40 - t / 1100) * 6; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.strokeStyle = k === 1 ? 'rgba(242,183,5,.35)' : 'rgba(120,200,255,.25)'; g.lineWidth = 2; g.stroke(); }
      for (const o of orbs) { o.y -= o.v * 16; if (o.y < -.05) { o.y = 1.05; o.x = Math.random(); } const x = o.x * W + Math.sin(t / 1500 + o.x * 9) * 14, y = o.y * H; g.fillStyle = o.g ? 'rgba(255,217,102,.9)' : 'rgba(190,225,255,.7)'; g.shadowColor = g.fillStyle; g.shadowBlur = 12; g.beginPath(); g.arc(x, y, o.r, 0, 7); g.fill(); }
      g.shadowBlur = 0;
    }
    let last = 0; (function loop(ts) { if (!document.hidden && ts - last > 33) { last = ts; draw(ts); } requestAnimationFrame(loop); })(0);
    if (reduce) draw(0);
  }
  function init() { render(); tick(); setInterval(tick, 30000); if (!reduce) art(); else { art(); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
