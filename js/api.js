/**
 * api.js - Gemini API integration layer
 */

const API = (() => {
  const MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'];
  const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
  const REQUEST_TIMEOUT = 25000;

  function getKey() {
    return localStorage.getItem('ling_api_key') || '';
  }

  function setKey(key) {
    localStorage.setItem('ling_api_key', key.trim());
    window.dispatchEvent(new CustomEvent('ling:api-key-updated'));
  }

  function removeKey() {
    localStorage.removeItem('ling_api_key');
    window.dispatchEvent(new CustomEvent('ling:api-key-updated'));
  }

  function sanitizePromptValue(value, maxLength = 5000) {
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
  }

  function parseJSON(raw) {
    const cleaned = String(raw || '{}').replace(/```json|```/g, '').trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
      throw new Error('The AI returned an unreadable response. Please try again.');
    }
  }

  async function call(prompt, options = {}) {
    const key = getKey();
    if (!key) throw new Error('NO_KEY');

    let lastError = null;

    for (const model of MODELS) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), options.timeout || REQUEST_TIMEOUT);

      try {
        const res = await fetch(`${BASE}/${model}:generateContent?key=${key}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: options.temperature ?? 0.3,
              maxOutputTokens: options.maxOutputTokens ?? 2048,
              responseMimeType: 'application/json'
            }
          })
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg = err?.error?.message || `HTTP ${res.status}`;
          if (res.status === 400 && (msg.includes('API_KEY') || msg.toLowerCase().includes('api key'))) {
            throw new Error('Invalid Gemini API key. Open Translator and save a valid key from Google AI Studio.');
          }
          if (res.status === 429) throw new Error('You have reached the free API rate limit. Please wait about 60 seconds before trying again.');
          if (res.status === 503 || msg.includes('high demand')) throw new Error(`HIGH_DEMAND_${model}`);
          throw new Error(msg);
        }

        const data = await res.json();
        return parseJSON(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
      } catch (err) {
        if (err.name === 'AbortError' || err.message.startsWith('HIGH_DEMAND')) {
          lastError = err;
          console.warn(`${model} did not respond, trying next model...`);
          continue;
        }
        throw err;
      } finally {
        clearTimeout(timeout);
      }
    }

    if (lastError?.message?.startsWith('HIGH_DEMAND') || lastError?.name === 'AbortError') {
      throw new Error('Gemini is not responding right now. Check your API key, quota, and network, then try again.');
    }
    throw lastError || new Error('All models are currently busy. Please try again later.');
  }

  async function translate(text, fromLang, toLang, tone = 'neutral') {
    if (!navigator.onLine) {
      if (window.translation && window.translation.createTranslator) {
        try {
          const sourceLang = fromLang === 'auto' ? 'en' : fromLang;
          const translator = await window.translation.createTranslator({ sourceLanguage: sourceLang, targetLanguage: toLang });
          const result = await translator.translate(text);
          return {
            translation: result,
            englishExplanation: "(Offline mode: On-device translation used)",
            detectedLanguage: sourceLang,
            emotion: "neutral"
          };
        } catch (e) {
          throw new Error('Offline translation model not ready. Please connect to the internet.');
        }
      }
      throw new Error('You are offline. Please connect to the internet.');
    }

    const prompt = `You are an expert AI translator. Translate this text.
Text: """${sanitizePromptValue(text)}"""
Source language: ${fromLang === 'auto' ? 'auto-detect' : fromLang}
Target language: ${toLang}
Tone preference: ${tone}

Return ONLY valid JSON:
{
  "translation": "translated text",
  "englishExplanation": "brief English explanation of meaning",
  "detectedLanguage": "ISO 639-1 code of source",
  "emotion": "happy/sad/angry/neutral/excited",
  "appliedTone": "formal/casual/professional/neutral",
  "pronunciation": "simple pronunciation guide for the translation",
  "formalityNote": "short note about politeness or register",
  "culturalTip": "brief practical usage tip",
  "alternatives": ["natural alternative 1", "natural alternative 2", "natural alternative 3"],
  "difficultWords": [
    {
      "word": "word",
      "meaning": "meaning in English",
      "synonyms": ["syn1"],
      "example": "example usage"
    }
  ]
}`;
    try {
      return await call(prompt);
    } catch (err) {
      if (err.message.includes('Failed to fetch') && window.translation && window.translation.createTranslator) {
        try {
          const sourceLang = fromLang === 'auto' ? 'en' : fromLang;
          const translator = await window.translation.createTranslator({ sourceLanguage: sourceLang, targetLanguage: toLang });
          const result = await translator.translate(text);
          return {
            translation: result,
            englishExplanation: "(Offline mode: On-device translation used due to network issue)",
            detectedLanguage: sourceLang,
            emotion: "neutral"
          };
        } catch (e) {
          throw err;
        }
      }
      throw err;
    }
  }

  async function getWordDetails(word, context, targetLang) {
    const prompt = `Provide linguistic details for: "${sanitizePromptValue(word, 120)}"
Context: "${sanitizePromptValue(context, 1000)}"
Language: ${targetLang}
Return ONLY valid JSON with keys: word, partOfSpeech, meaning, synonyms (array), examples (array).`;
    return call(prompt);
  }

  async function detectLanguage(text) {
    const prompt = `Detect language: "${sanitizePromptValue(text, 200)}"
Return ONLY valid JSON: {"code": "ISO code", "name": "Language name"}`;
    return call(prompt);
  }

  async function translateConversation(text, fromLang, toLang, conversationHistory) {
    const recent = (conversationHistory || []).slice(-6).map(item => `${item.speaker}: ${item.text}`).join('\n');
    const prompt = `Translate a live conversation message.
From: ${fromLang}
To: ${toLang}
Recent context:
${recent || 'No earlier context.'}
Message: "${sanitizePromptValue(text, 1000)}"
Return ONLY valid JSON: {"translation": "translated message", "intent": "brief intent", "replySuggestion": "short helpful reply in ${toLang}"}`;
    return call(prompt);
  }

  async function enhanceText(text, lang) {
    const prompt = `You are a native speaker and grammar expert. Fix typos, grammar errors, and make this text sound natural in its current language (${lang === 'auto' ? 'auto-detect' : lang}). Do not translate it.
Text: "${sanitizePromptValue(text)}"
Return ONLY valid JSON: {"polishedText": "the improved text"}`;
    return call(prompt);
  }

  async function generateMnemonic(word, lang) {
    const prompt = `You are an expert language teacher. The user wants to memorize "${sanitizePromptValue(word, 160)}" in ${lang}.
Provide a vivid English mnemonic, three example sentences, and a tiny quiz.
Return ONLY valid JSON:
{
  "mnemonic": "Memory trick here",
  "examples": [
    {"sentence": "Example 1 in target language", "translation": "English translation"},
    {"sentence": "Example 2", "translation": "English translation"},
    {"sentence": "Example 3", "translation": "English translation"}
  ],
  "quiz": {"question": "quick quiz", "answer": "answer"}
}`;
    return call(prompt);
  }

  async function analyzeLearning(historyItems) {
    const historyText = historyItems.slice(0, 20).map(i => `${i.source} -> ${i.target} (${i.toLang})`).join('\n');
    const prompt = `Analyze this user's recent translation history and provide insights.
History:
${historyText}

Return ONLY valid JSON:
{
  "summary": "A friendly 1-2 sentence summary of what they are focusing on learning.",
  "suggestedPhrases": [
    {"phrase": "Useful phrase in target language", "meaning": "English meaning", "reason": "Why it is useful based on their history"}
  ]
}`;
    return call(prompt);
  }

  async function suggestPractice(historyItems, vocabItems) {
    const history = (historyItems || []).slice(0, 12).map(i => `${i.source} -> ${i.target}`).join('\n');
    const vocab = (vocabItems || []).slice(0, 12).map(i => `${i.source} -> ${i.target}`).join('\n');
    const prompt = `Create a short personalized language practice set.
Recent translations:
${history || 'None'}
Saved vocabulary:
${vocab || 'None'}
Return ONLY valid JSON:
{
  "drillTitle": "short title",
  "cards": [
    {"prompt": "practice prompt", "answer": "model answer", "hint": "small hint"}
  ]
}`;
    return call(prompt, { temperature: 0.45 });
  }

  async function testConnection() {
    return detectLanguage('hello');
  }

  return {
    translate,
    getWordDetails,
    detectLanguage,
    translateConversation,
    getKey,
    setKey,
    removeKey,
    enhanceText,
    generateMnemonic,
    analyzeLearning,
    suggestPractice,
    testConnection
  };
})();

window.API = API;
