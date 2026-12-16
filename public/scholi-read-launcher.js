// Adds a "SCHOLI READ" entry point to the Scholi chatbot page. Include with:
//   <script src="/scholi-read-launcher.js" defer></script>
(() => {
  if (document.getElementById('scholi-read-launch')) return;
  const a = document.createElement('a');
  a.id = 'scholi-read-launch'; a.href = '/scholi-read.html'; a.textContent = 'SCHOLI READ';
  a.setAttribute('aria-label', 'Open SCHOLI READ, the digital reading studio');
  a.style.cssText = 'position:fixed;right:16px;bottom:188px;z-index:100;border-radius:20px;padding:10px 16px;background:#0d1a38;color:#f1dca6;border:1px solid #d6b46a;font:600 14px system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.35)';
  document.body.appendChild(a);
})();
