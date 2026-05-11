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

  function languageCode(language) {
    const value = String(language || '').toLowerCase();
    if (value === 'auto' || value.includes('detect')) return 'en';
    if (value.includes('spanish') || value === 'es') return 'es';
    if (value.includes('french') || value === 'fr') return 'fr';
    if (value.includes('german') || value === 'de') return 'de';
    if (value.includes('italian') || value === 'it') return 'it';
    if (value.includes('japanese') || value === 'ja') return 'ja';
    if (value.includes('korean') || value === 'ko') return 'ko';
    if (value.includes('chinese') || value === 'zh') return 'zh';
    if (value.includes('hindi') || value === 'hi') return 'hi';
    if (value.includes('telugu') || value === 'te') return 'te';
    if (value.includes('tamil') || value === 'ta') return 'ta';
    if (value.includes('malayalam') || value === 'ml') return 'ml';
    if (value.includes('kannada') || value === 'kn') return 'kn';
    if (value.includes('bengali') || value === 'bn') return 'bn';
    if (value.includes('marathi') || value === 'mr') return 'mr';
    if (value.includes('gujarati') || value === 'gu') return 'gu';
    if (value.includes('punjabi') || value === 'pa') return 'pa';
    if (value.includes('urdu') || value === 'ur') return 'ur';
    if (value.includes('english') || value === 'en') return 'en';
    return value.slice(0, 2) || 'en';
  }

  const OFFLINE_WORDS = {
    hello: { es: 'hola', fr: 'bonjour', de: 'hallo', it: 'ciao', ja: 'こんにちは', ko: '안녕하세요', zh: '你好', hi: 'नमस्ते', te: 'నమస్తే', ta: 'வணக்கம்', ml: 'നമസ്കാരം', kn: 'ನಮಸ್ಕಾರ', bn: 'নমস্কার', mr: 'नमस्कार', gu: 'નમસ્તે', pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', ur: 'ہیلو' },
    hi: { es: 'hola', fr: 'salut', de: 'hallo', it: 'ciao', ja: 'やあ', ko: '안녕', zh: '嗨', hi: 'नमस्ते', te: 'హాయ్', ta: 'ஹாய்', ml: 'ഹായ്', kn: 'ಹಾಯ್', bn: 'হাই', mr: 'हाय', gu: 'હાય', pa: 'ਹੈਲੋ', ur: 'ہائے' },
    thanks: { es: 'gracias', fr: 'merci', de: 'danke', it: 'grazie', ja: 'ありがとう', ko: '감사합니다', zh: '谢谢', hi: 'धन्यवाद', te: 'ధన్యవాదాలు', ta: 'நன்றி', ml: 'നന്ദി', kn: 'ಧನ್ಯವಾದಗಳು', bn: 'ধন্যবাদ', mr: 'धन्यवाद', gu: 'આભાર', pa: 'ਧੰਨਵਾਦ', ur: 'شکریہ' },
    goodbye: { es: 'adiós', fr: 'au revoir', de: 'auf wiedersehen', it: 'arrivederci', ja: 'さようなら', ko: '안녕히 가세요', zh: '再见', hi: 'अलविदा', te: 'వీడ్కోలు', ta: 'பிரியாவிடை', ml: 'വിട', kn: 'ವಿದಾಯ', bn: 'বিদায়', mr: 'निरोप', gu: 'આવજો', pa: 'ਅਲਵਿਦਾ', ur: 'خدا حافظ' },
    yes: { es: 'sí', fr: 'oui', de: 'ja', it: 'sì', ja: 'はい', ko: '네', zh: '是', hi: 'हाँ', te: 'అవును', ta: 'ஆம்', ml: 'അതെ', kn: 'ಹೌದು', bn: 'হ্যাঁ', mr: 'होय', gu: 'હા', pa: 'ਹਾਂ', ur: 'ہاں' },
    no: { es: 'no', fr: 'non', de: 'nein', it: 'no', ja: 'いいえ', ko: '아니요', zh: '不', hi: 'नहीं', te: 'లేదు', ta: 'இல்லை', ml: 'ഇല്ല', kn: 'ಇಲ್ಲ', bn: 'না', mr: 'नाही', gu: 'ના', pa: 'ਨਹੀਂ', ur: 'نہیں' },
    please: { es: 'por favor', fr: "s'il vous plaît", de: 'bitte', it: 'per favore', ja: 'お願いします', ko: '부탁합니다', zh: '请', hi: 'कृपया', te: 'దయచేసి', ta: 'தயவு செய்து', ml: 'ദയവായി', kn: 'ದಯವಿಟ್ಟು', bn: 'অনুগ্রহ করে', mr: 'कृपया', gu: 'કૃપા કરીને', pa: 'ਕਿਰਪਾ ਕਰਕੇ', ur: 'براہ کرم' },
    sorry: { es: 'lo siento', fr: 'désolé', de: 'entschuldigung', it: 'mi dispiace', ja: 'ごめんなさい', ko: '죄송합니다', zh: '对不起', hi: 'माफ़ कीजिए', te: 'క్షమించండి', ta: 'மன்னிக்கவும்', ml: 'ക്ഷമിക്കണം', kn: 'ಕ್ಷಮಿಸಿ', bn: 'দুঃখিত', mr: 'माफ करा', gu: 'માફ કરશો', pa: 'ਮਾਫ਼ ਕਰਨਾ', ur: 'معاف کیجیے' },
    water: { es: 'agua', fr: 'eau', de: 'wasser', it: 'acqua', ja: '水', ko: '물', zh: '水', hi: 'पानी', te: 'నీరు', ta: 'தண்ணீர்', ml: 'വെള്ളം', kn: 'ನೀರು', bn: 'পানি', mr: 'पाणी', gu: 'પાણી', pa: 'ਪਾਣੀ', ur: 'پانی' },
    food: { es: 'comida', fr: 'nourriture', de: 'essen', it: 'cibo', ja: '食べ物', ko: '음식', zh: '食物', hi: 'भोजन', te: 'ఆహారం', ta: 'உணவு', ml: 'ഭക്ഷണം', kn: 'ಆಹಾರ', bn: 'খাবার', mr: 'अन्न', gu: 'ખોરાક', pa: 'ਭੋਜਨ', ur: 'کھانا' }
  };

  function makeNameTranslation(name, target) {
    const templates = {
      es: `hola, mi nombre es ${name}`,
      fr: `bonjour, je m'appelle ${name}`,
      de: `hallo, mein name ist ${name}`,
      it: `ciao, mi chiamo ${name}`,
      ja: `こんにちは、私の名前は${name}です`,
      ko: `안녕하세요, 제 이름은 ${name}입니다`,
      zh: `你好，我的名字是${name}`,
      hi: `नमस्ते, मेरा नाम ${name} है`,
      te: `నమస్తే, నా పేరు ${name}`,
      ta: `வணக்கம், என் பெயர் ${name}`,
      ml: `നമസ്കാരം, എന്റെ പേര് ${name}`,
      kn: `ನಮಸ್ಕಾರ, ನನ್ನ ಹೆಸರು ${name}`,
      bn: `নমস্কার, আমার নাম ${name}`,
      mr: `नमस्कार, माझे नाव ${name} आहे`,
      gu: `નમસ્તે, મારું નામ ${name} છે`,
      pa: `ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੇਰਾ ਨਾਮ ${name} ਹੈ`,
      ur: `ہیلو، میرا نام ${name} ہے`,
      en: `hello, my name is ${name}`
    };
    return templates[target] || `hello, my name is ${name}`;
  }

  function offlineTranslate(text, fromLang, toLang, reason = 'offline fallback') {
    const target = languageCode(toLang);
    const source = languageCode(fromLang);
    const original = sanitizePromptValue(text, 1000);
    const normalized = original.toLowerCase().replace(/[.,!?]/g, '').trim();

    let translation = '';
    const nameMatch = normalized.match(/^(hello|hi)?\s*[,]?\s*my name is\s+(.+)$/i);
    if (nameMatch) {
      translation = makeNameTranslation(nameMatch[2].trim(), target);
    } else if (OFFLINE_WORDS[normalized]?.[target]) {
      translation = OFFLINE_WORDS[normalized][target];
    } else {
      const words = normalized.split(/\s+/).filter(Boolean);
      const translatedWords = words.map(word => OFFLINE_WORDS[word]?.[target] || word);
      translation = translatedWords.join(' ');
    }

    return {
      translation,
      englishExplanation: `Offline mode used because ${reason}. This is a basic local translation for common words and phrases.`,
      detectedLanguage: source,
      emotion: 'neutral',
      appliedTone: 'offline',
      pronunciation: '',
      formalityNote: 'Offline mode supports common phrases. Use Gemini when quota is available for full translation.',
      culturalTip: '',
      alternatives: []
    };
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
    if (!getKey()) return offlineTranslate(text, fromLang, toLang, 'no API key is saved');
    if (!navigator.onLine) return offlineTranslate(text, fromLang, toLang, 'your browser is offline');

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
      return offlineTranslate(text, fromLang, toLang, err.message || 'the API is unavailable');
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
    if (!getKey() || !navigator.onLine) {
      const result = offlineTranslate(text, fromLang, toLang, !getKey() ? 'no API key is saved' : 'your browser is offline');
      return {
        translation: result.translation,
        intent: 'offline translation',
        replySuggestion: ''
      };
    }

    const recent = (conversationHistory || []).slice(-6).map(item => `${item.speaker}: ${item.text}`).join('\n');
    const prompt = `Translate a live conversation message.
From: ${fromLang}
To: ${toLang}
Recent context:
${recent || 'No earlier context.'}
Message: "${sanitizePromptValue(text, 1000)}"
Return ONLY valid JSON: {"translation": "translated message", "intent": "brief intent", "replySuggestion": "short helpful reply in ${toLang}"}`;
    try {
      return await call(prompt);
    } catch (err) {
      const result = offlineTranslate(text, fromLang, toLang, err.message || 'the API is unavailable');
      return {
        translation: result.translation,
        intent: 'offline translation',
        replySuggestion: ''
      };
    }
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
