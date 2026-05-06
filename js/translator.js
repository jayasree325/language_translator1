/**
 * translator.js - dashboard translation logic
 */

document.addEventListener('DOMContentLoaded', () => {
  if (typeof Auth !== 'undefined') Auth.requireAuth();
  if (typeof UI !== 'undefined') UI.initUserShell();

  const sourceLang = document.getElementById('source-lang');
  const targetLang = document.getElementById('target-lang');
  const sourceText = document.getElementById('source-text');
  const targetText = document.getElementById('target-text');
  const translateBtn = document.getElementById('translate-btn');
  const swapBtn = document.getElementById('swap-btn');
  const voiceBtn = document.getElementById('voice-input-btn');
  const speakBtn = document.getElementById('speak-btn');
  const copyBtn = document.getElementById('copy-btn');
  const explainBox = document.getElementById('explanation-box');
  const emotionBadge = document.getElementById('emotion-badge');
  const toneSelect = document.getElementById('tone-select');
  const magicPolishBtn = document.getElementById('magic-polish-btn');
  const clearSourceBtn = document.getElementById('clear-source-btn');
  const saveVocabBtn = document.getElementById('save-vocab-btn');
  const charCount = document.querySelector('.char-count');
  const liveToggle = document.getElementById('live-translate-toggle');
  const apiStatus = document.getElementById('api-status');
  const detectedLang = document.getElementById('detected-lang');
  const keyOverlay = document.getElementById('api-key-overlay');
  const keyInput = document.getElementById('api-key-input');
  const saveKeyBtn = document.getElementById('save-key-btn');

  let latestResult = null;
  let translateTimer = null;
  let activeRequest = 0;

  function getSelectedName(select, fallback = 'auto') {
    if (!select) return fallback;
    return select.value === 'auto' ? 'auto' : select.options[select.selectedIndex].text;
  }

  function setApiStatus() {
    if (!apiStatus) return;
    const hasKey = !!window.API.getKey();
    apiStatus.className = `badge ${hasKey ? 'badge-success' : 'badge-warning'}`;
    apiStatus.textContent = hasKey ? 'API ready' : 'API key needed';
  }

  function updateCharCount() {
    if (!charCount || !sourceText) return;
    charCount.textContent = `${sourceText.value.length} / 5000`;
    charCount.classList.toggle('limit-warning', sourceText.value.length > 4500);
  }

  function resetOutput() {
    latestResult = null;
    targetText.innerHTML = '<span class="output-placeholder">Translation will appear here...</span>';
    explainBox.classList.remove('active');
    explainBox.innerHTML = '';
    if (emotionBadge) emotionBadge.style.display = 'none';
    if (detectedLang) detectedLang.textContent = 'Live detection ready';
  }

  function renderInsights(result) {
    const rows = [];
    if (result.englishExplanation) rows.push(`<div><strong>Meaning:</strong> ${UI.escapeHTML(result.englishExplanation)}</div>`);
    if (result.pronunciation) rows.push(`<div><strong>Pronunciation:</strong> ${UI.escapeHTML(result.pronunciation)}</div>`);
    if (result.formalityNote) rows.push(`<div><strong>Tone:</strong> ${UI.escapeHTML(result.formalityNote)}</div>`);
    if (result.culturalTip) rows.push(`<div><strong>Usage tip:</strong> ${UI.escapeHTML(result.culturalTip)}</div>`);
    if (Array.isArray(result.alternatives) && result.alternatives.length) {
      rows.push(`<div class="alternative-list"><strong>Alternatives:</strong> ${result.alternatives.slice(0, 3).map(item => `<button class="alt-chip" type="button">${UI.escapeHTML(item)}</button>`).join('')}</div>`);
    }

    if (!rows.length) return;
    explainBox.innerHTML = rows.join('');
    explainBox.classList.add('active');

    explainBox.querySelectorAll('.alt-chip').forEach(button => {
      button.addEventListener('click', () => {
        targetText.textContent = button.textContent;
        latestResult = { ...latestResult, translation: button.textContent };
      });
    });
  }

  function saveHistory(text, result, sourceName, targetName) {
    const history = UI.readStore('ling_history', []);
    history.unshift({
      source: text,
      target: result.translation,
      fromLang: sourceName,
      toLang: targetName,
      detectedLanguage: result.detectedLanguage || '',
      date: new Date().toISOString()
    });
    UI.writeStore('ling_history', history.slice(0, 80));
  }

  async function doTranslation(isLive = false) {
    const text = sourceText.value.trim();
    if (!text) {
      resetOutput();
      return;
    }

    if (!window.API.getKey()) {
      UI.showToast('Please set your Gemini API key', 'warning');
      if (keyOverlay) keyOverlay.style.display = 'flex';
      setApiStatus();
      return;
    }

    const requestId = ++activeRequest;
    translateBtn.disabled = true;
    translateBtn.innerHTML = '<i class="ph ph-spinner animate-spin"></i> Translating...';
    targetText.innerHTML = '<div class="skeleton" style="height: 20px; width: 80%; margin-bottom: 10px;"></div><div class="skeleton" style="height: 20px; width: 60%;"></div>';
    explainBox.classList.remove('active');
    if (emotionBadge) emotionBadge.style.display = 'none';

    try {
      const sourceName = getSelectedName(sourceLang);
      const targetName = getSelectedName(targetLang, 'English');
      const result = await window.API.translate(text, sourceName, targetName, toneSelect ? toneSelect.value : 'neutral');
      if (requestId !== activeRequest) return;

      latestResult = result;
      targetText.textContent = result.translation || '';
      renderInsights(result);

      if (detectedLang) {
        detectedLang.textContent = result.detectedLanguage ? `Detected: ${result.detectedLanguage}` : 'Detected language ready';
      }

      if (result.emotion && emotionBadge) {
        emotionBadge.textContent = result.emotion;
        emotionBadge.style.display = 'inline-flex';
      }

      saveHistory(text, result, sourceName, targetName);
      if (!isLive) UI.showToast('Translation ready', 'success');
    } catch (err) {
      if (requestId !== activeRequest) return;
      console.error(err);
      targetText.innerHTML = `<span style="color: var(--error)">Error: ${UI.escapeHTML(err.message)}</span>`;
      UI.showToast(err.message === 'NO_KEY' ? 'Please set your Gemini API key' : 'Translation failed', 'error');
    } finally {
      if (requestId === activeRequest) {
        translateBtn.disabled = false;
        translateBtn.innerHTML = '<i class="ph-bold ph-translate"></i> Translate';
      }
    }
  }

  if (keyOverlay && saveKeyBtn) {
    if (!window.API.getKey()) keyOverlay.style.display = 'flex';
    saveKeyBtn.addEventListener('click', () => {
      if (!keyInput.value.trim()) return;
      window.API.setKey(keyInput.value.trim());
      keyOverlay.style.display = 'none';
      setApiStatus();
      UI.showToast('API key saved', 'success');
    });
  }

  if (swapBtn) {
    swapBtn.addEventListener('click', () => {
      const temp = sourceLang.value;
      if (temp !== 'auto') {
        sourceLang.value = targetLang.value;
        targetLang.value = temp;
      }
      sourceText.value = latestResult?.translation || targetText.textContent || '';
      resetOutput();
      updateCharCount();
      doTranslation();
    });
  }

  let isRecording = false;
  if (voiceBtn && Voice.supported) {
    voiceBtn.addEventListener('click', () => {
      if (isRecording) {
        Voice.stopRecording();
        return;
      }

      isRecording = true;
      voiceBtn.classList.add('recording');
      sourceText.placeholder = 'Listening...';
      Voice.startRecording(
        sourceLang.value,
        (text, isFinal) => {
          sourceText.value = text;
          updateCharCount();
          if (isFinal) doTranslation();
        },
        () => {
          isRecording = false;
          voiceBtn.classList.remove('recording');
          sourceText.placeholder = 'Type, paste, or speak text here...';
        },
        err => {
          console.error(err);
          UI.showToast('Voice recognition error', 'error');
          isRecording = false;
          voiceBtn.classList.remove('recording');
        }
      );
    });
  } else if (voiceBtn) {
    voiceBtn.style.display = 'none';
  }

  if (speakBtn) {
    speakBtn.addEventListener('click', () => {
      const text = targetText.textContent.trim();
      if (text && !text.includes('Translation will appear here')) Voice.speak(text, targetLang.value);
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const text = targetText.textContent.trim();
      if (!text || text.includes('Translation will appear here')) return;
      await navigator.clipboard.writeText(text);
      UI.showToast('Copied to clipboard', 'success');
    });
  }

  if (clearSourceBtn) {
    clearSourceBtn.addEventListener('click', () => {
      sourceText.value = '';
      updateCharCount();
      resetOutput();
    });
  }

  if (magicPolishBtn) {
    magicPolishBtn.addEventListener('click', async () => {
      const text = sourceText.value.trim();
      if (!text) return;
      if (!window.API.getKey()) {
        UI.showToast('Please set your Gemini API key', 'warning');
        return;
      }

      const originalHtml = magicPolishBtn.innerHTML;
      magicPolishBtn.innerHTML = '<i class="ph ph-spinner animate-spin"></i> Polishing';
      magicPolishBtn.disabled = true;

      try {
        const res = await window.API.enhanceText(text, getSelectedName(sourceLang));
        sourceText.value = res.polishedText || text;
        updateCharCount();
        UI.showToast('Text polished', 'success');
        doTranslation();
      } catch (err) {
        console.error(err);
        UI.showToast('Failed to polish text', 'error');
      } finally {
        magicPolishBtn.innerHTML = originalHtml;
        magicPolishBtn.disabled = false;
      }
    });
  }

  if (saveVocabBtn) {
    saveVocabBtn.addEventListener('click', () => {
      const original = sourceText.value.trim();
      const translation = latestResult?.translation || targetText.textContent.trim();
      if (!original || !translation || translation.includes('Translation will appear here')) {
        UI.showToast('Nothing to save yet', 'warning');
        return;
      }

      const vocab = UI.readStore('ling_vocab', []);
      const exists = vocab.some(item => item.source === original && item.target === translation);
      if (!exists) {
        vocab.push({
          source: original,
          target: translation,
          toLang: getSelectedName(targetLang, 'English'),
          pronunciation: latestResult?.pronunciation || '',
          date: new Date().toISOString()
        });
        UI.writeStore('ling_vocab', vocab);
      }
      UI.showToast(exists ? 'Already in vocabulary' : 'Saved to vocabulary', 'success');
    });
  }

  if (translateBtn) translateBtn.addEventListener('click', () => doTranslation());

  if (sourceText) {
    sourceText.addEventListener('input', () => {
      updateCharCount();
      clearTimeout(translateTimer);
      if (!liveToggle?.checked || sourceText.value.trim().length < 2) return;
      translateTimer = setTimeout(() => doTranslation(true), 900);
    });

    sourceText.addEventListener('keydown', e => {
      if (e.ctrlKey && e.key === 'Enter') doTranslation();
    });
  }

  [sourceLang, targetLang, toneSelect].forEach(el => {
    if (!el) return;
    el.addEventListener('change', () => {
      if (sourceText.value.trim()) doTranslation(true);
    });
  });

  window.addEventListener('ling:api-key-updated', setApiStatus);
  updateCharCount();
  setApiStatus();
});
