'use strict';

const replySpeech = (() => {
  const synth = window.speechSynthesis;
  let active = null;

  function stop() {
    if (!active) return;
    const button = active.button;
    active = null;
    synth.cancel();
    button.textContent = 'Read aloud';
  }

  function controls(text) {
    const row = document.createElement('div');
    row.className = 'reply-speech row';
    if (!synth || !window.SpeechSynthesisUtterance) return row;
    const label = document.createElement('label');
    label.textContent = 'Voice';
    const tone = document.createElement('select');
    for (const [value,name] of [['neutral','Neutral'],['bright','Bright and gentle']]) {
      tone.add(new Option(name,value));
    }
    label.append(tone);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ghost';
    button.textContent = 'Read aloud';
    const status = document.createElement('span');
    status.setAttribute('role','status');
    button.addEventListener('click', () => {
      const wasPlaying = active?.button === button;
      stop();
      status.textContent = '';
      if (wasPlaying) return;
      const locales = synth.getVoices().filter(voice => voice.localService && /^en[-_]/i.test(voice.lang));
      const language = (navigator.language || 'en').split('-')[0];
      const voice = locales.find(item => item.lang === navigator.language) ||
        locales.find(item => item.default) || locales.find(item => item.lang.startsWith(language)) || locales[0];
      const chunks = text.match(/[^.!?\n]+[.!?]*|[.!?]+/g)?.flatMap(sentence => sentence.match(/.{1,220}(?:\s|$)|.{1,220}/g) || []) || [text];
      const session = {button};
      active = session;
      button.textContent = 'Stop reading';
      function next(index) {
        if (active !== session) return;
        if (index >= chunks.length) {stop();return;}
        const utterance = new SpeechSynthesisUtterance(chunks[index].trim());
        session.utterance = utterance;
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang || 'en';
        utterance.rate = tone.value === 'bright' ? .92 : .98;
        utterance.pitch = tone.value === 'bright' ? 1.14 : 1;
        utterance.onend = () => next(index + 1);
        utterance.onerror = () => {
          if (active !== session) return;
          stop();
          status.textContent = 'Read-aloud could not start. Check the speech voices available on this device.';
        };
        synth.speak(utterance);
      }
      next(0);
    });
    row.append(label,button,status);
    return row;
  }

  window.addEventListener('pagehide',stop);
  return {controls,stop};
})();
