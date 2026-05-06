/**
 * conversation.js - two-person live conversation mode
 */

document.addEventListener('DOMContentLoaded', () => {
  if (typeof Auth !== 'undefined') Auth.requireAuth();
  if (typeof UI !== 'undefined') UI.initUserShell();

  const p1Lang = document.getElementById('p1-lang');
  const p2Lang = document.getElementById('p2-lang');
  const p1Chat = document.getElementById('p1-chat');
  const p2Chat = document.getElementById('p2-chat');
  const p1Input = document.getElementById('p1-input');
  const p2Input = document.getElementById('p2-input');
  const p1Send = document.getElementById('p1-send');
  const p2Send = document.getElementById('p2-send');
  const p1Mic = document.getElementById('p1-mic');
  const p2Mic = document.getElementById('p2-mic');
  const transcriptBtn = document.getElementById('save-transcript-btn');
  const clearBtn = document.getElementById('clear-conversation-btn');
  const apiCheckBtn = document.getElementById('api-check-btn');

  const conversationHistory = UI.readStore('ling_conversation_draft', []);

  function langName(select) {
    return select.options[select.selectedIndex].text.replace(/ \(.*\)/, '');
  }

  function scrollToBottom(el) {
    el.scrollTop = el.scrollHeight;
  }

  function createMessageEl(text, type, meta = '') {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    div.innerHTML = `
      <div>${UI.escapeHTML(text)}</div>
      ${meta ? `<small>${UI.escapeHTML(meta)}</small>` : ''}
    `;
    return div;
  }

  function persistDraft() {
    UI.writeStore('ling_conversation_draft', conversationHistory.slice(-40));
  }

  function restoreConversation() {
    conversationHistory.forEach(item => {
      const isP1 = item.speaker === 'Person 1';
      const ownChat = isP1 ? p1Chat : p2Chat;
      const otherChat = isP1 ? p2Chat : p1Chat;
      ownChat.appendChild(createMessageEl(item.text, 'msg-mine', item.lang));
      otherChat.appendChild(createMessageEl(item.translation, 'msg-theirs', item.targetLang));
    });
    scrollToBottom(p1Chat);
    scrollToBottom(p2Chat);
  }

  async function sendMessage(senderId, text) {
    const message = text.trim();
    if (!message) return;

    if (!window.API.getKey()) {
      UI.showToast('Please set your Gemini API key in the Translator page', 'warning');
      return;
    }

    const isP1 = senderId === 'p1';
    const sourceLangEl = isP1 ? p1Lang : p2Lang;
    const targetLangEl = isP1 ? p2Lang : p1Lang;
    const sourceChat = isP1 ? p1Chat : p2Chat;
    const targetChat = isP1 ? p2Chat : p1Chat;
    const sourceInput = isP1 ? p1Input : p2Input;

    const sourceLangName = langName(sourceLangEl);
    const targetLangName = langName(targetLangEl);

    sourceChat.appendChild(createMessageEl(message, 'msg-mine', sourceLangName));
    sourceInput.value = '';
    scrollToBottom(sourceChat);

    const loadingEl = createMessageEl('Translating...', 'msg-theirs');
    loadingEl.style.opacity = '0.65';
    targetChat.appendChild(loadingEl);
    scrollToBottom(targetChat);

    p1Input.disabled = true;
    p2Input.disabled = true;

    try {
      const result = await window.API.translateConversation(message, sourceLangName, targetLangName, conversationHistory);
      const translated = result.translation || message;

      conversationHistory.push({
        speaker: isP1 ? 'Person 1' : 'Person 2',
        text: message,
        translation: translated,
        lang: sourceLangName,
        targetLang: targetLangName,
        intent: result.intent || '',
        date: new Date().toISOString()
      });
      persistDraft();

      targetChat.removeChild(loadingEl);
      targetChat.appendChild(createMessageEl(translated, 'msg-theirs', result.intent || targetLangName));
      scrollToBottom(targetChat);
      Voice.speak(translated, targetLangEl.value);

      if (result.replySuggestion) {
        const nextInput = isP1 ? p2Input : p1Input;
        nextInput.placeholder = `Suggested: ${result.replySuggestion}`;
      }
    } catch (err) {
      console.error(err);
      targetChat.removeChild(loadingEl);
      targetChat.appendChild(createMessageEl('Translation failed', 'msg-error', err.message || 'API error'));
      scrollToBottom(targetChat);
      UI.showToast(err.message || 'Translation failed', 'error');
    } finally {
      p1Input.disabled = false;
      p2Input.disabled = false;
      (isP1 ? p2Input : p1Input).focus();
    }
  }

  function setupVoice(micBtn, langEl, inputEl, senderId) {
    if (!micBtn) return;
    if (!Voice.supported) {
      micBtn.style.display = 'none';
      return;
    }

    let isRecording = false;
    micBtn.addEventListener('click', () => {
      if (isRecording) {
        Voice.stopRecording();
        return;
      }

      isRecording = true;
      micBtn.classList.add('recording');
      inputEl.placeholder = 'Listening...';

      Voice.startRecording(
        langEl.value,
        (text, isFinal) => {
          inputEl.value = text;
          if (isFinal) {
            Voice.stopRecording();
            sendMessage(senderId, text);
          }
        },
        () => {
          isRecording = false;
          micBtn.classList.remove('recording');
          inputEl.placeholder = 'Type a message...';
        },
        err => {
          console.error(err);
          isRecording = false;
          micBtn.classList.remove('recording');
          inputEl.placeholder = 'Type a message...';
        }
      );
    });
  }

  p1Send.addEventListener('click', () => sendMessage('p1', p1Input.value));
  p2Send.addEventListener('click', () => sendMessage('p2', p2Input.value));

  p1Input.addEventListener('keydown', e => {
    if (e.key === 'Enter') sendMessage('p1', p1Input.value);
  });
  p2Input.addEventListener('keydown', e => {
    if (e.key === 'Enter') sendMessage('p2', p2Input.value);
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      p1Chat.innerHTML = '';
      p2Chat.innerHTML = '';
      conversationHistory.splice(0);
      UI.writeStore('ling_conversation_draft', []);
    });
  }

  if (transcriptBtn) {
    transcriptBtn.addEventListener('click', () => {
      if (!conversationHistory.length) {
        UI.showToast('No conversation to save yet', 'warning');
        return;
      }

      const history = UI.readStore('ling_history', []);
      history.unshift({
        source: conversationHistory.map(item => `${item.speaker}: ${item.text}`).join('\n'),
        target: conversationHistory.map(item => `${item.speaker}: ${item.translation}`).join('\n'),
        fromLang: 'Conversation',
        toLang: `${langName(p1Lang)} / ${langName(p2Lang)}`,
        date: new Date().toISOString()
      });
      UI.writeStore('ling_history', history.slice(0, 80));
      UI.showToast('Transcript saved to history', 'success');
    });
  }

  if (apiCheckBtn) {
    apiCheckBtn.addEventListener('click', async () => {
      if (!window.API.getKey()) {
        UI.showToast('No API key saved. Open Translator and save your Gemini key.', 'warning');
        return;
      }

      const originalHtml = apiCheckBtn.innerHTML;
      apiCheckBtn.innerHTML = '<i class="ph ph-spinner animate-spin"></i> Checking';
      apiCheckBtn.disabled = true;

      try {
        await window.API.testConnection();
        UI.showToast('Gemini API connection is working', 'success');
      } catch (err) {
        console.error(err);
        UI.showToast(err.message || 'API check failed', 'error');
      } finally {
        apiCheckBtn.innerHTML = originalHtml;
        apiCheckBtn.disabled = false;
      }
    });
  }

  setupVoice(p1Mic, p1Lang, p1Input, 'p1');
  setupVoice(p2Mic, p2Lang, p2Input, 'p2');
  restoreConversation();
});
