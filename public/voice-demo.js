const liveStart = document.querySelector('#live-start');
const noMicLink = document.querySelector('#no-mic-demo');
const walkthrough = document.querySelector('#text-demo');
const walkthroughLanguage = document.querySelector('#walkthrough-language');
const preferredTime = document.querySelector('#preferred-time');
const callbackNote = document.querySelector('#sample-callback');
const callbackPanel = callbackNote.parentElement;
const walkthroughNote = document.querySelector('#walkthrough-note');
const clinicWalkthrough = document.querySelector('#clinic-walkthrough');
const dentalConversation = document.querySelector('#dental-conversation');
const previewWhatsApp = document.querySelector('#preview-whatsapp');
const previewRecipient = document.querySelector('#preview-recipient');
const printNote = document.querySelector('#print-note');
const handoff = document.querySelector('#clinic-handoff');
const dentalControls = document.querySelectorAll('.clinic-next, #clinic-handoff, #print-note, #preferred-time, label[for="preferred-time"]');
const briefInput = document.querySelector('#business-brief');
const briefExample = document.querySelector('#brief-example');
const briefClear = document.querySelector('#brief-clear');
const standardScenarios = document.querySelector('#standard-scenarios');
const briefScenarios = document.querySelector('#brief-scenarios');
const scenarioPrompt = document.querySelector('#scenario-prompt');
const switchPrompt = document.querySelector('#switch-prompt');
const pestControlPrompts = {
  en: 'I found termites in my flat in Wakad. Can someone come tomorrow afternoon?',
  hi: 'मेरे वाकड़ के फ्लैट में दीमक है। क्या कोई कल दोपहर निरीक्षण के लिए आ सकता है?',
};
const pestControlExample = [
  'BrightHome Pest Control is a fictional business serving Pune and PCMC. The office is open from 8 AM to 8 PM.',
  'Our team handles termite, cockroach and bed bug enquiries.',
  'For an after-hours inspection request, take the locality, property type, pest issue, preferred day and a sample callback number.',
  'The team confirms visit times and prices during the callback.',
  'Use sample details only. Summarize the caller’s request and preferred time without confirming a booking or claiming the team was notified.',
].join('\n');
const dentalButton = document.querySelector('#brief-dental');
const dentalExample = [
  'You are Sam, the multilingual receptionist for a fictional Chandigarh dental clinic. The desk is closed. You have no calendar.',
  'Match the caller’s language on every turn. Ask one question at a time.',
  'Ask which day and preferred hours the caller wants for the visit if they have not already said. Preserve their exact preference, including “after”, and do not assume availability. Ask separately when the front desk should call back. Use only the sample number ending 0100. Never request real patient data or medical history.',
  'Read back the sample note. Only staff can check availability and confirm. Do not promise a callback, book, transfer, quote fees or claim anything was sent.',
  'No medical advice or triage. For urgent concerns stop the demo and direct the caller to seek immediate help from local emergency services.',
].join('\n');
const dentalLanguageRules = [
  'For Punjabi or Punjabi mixed with English, reply in natural spoken Punjabi, never Hindi. Stay in Punjabi unless asked to switch. Otherwise use English or Hindi.',
  'For Saturday after 4 say: ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਚਾਰ ਵਜੇ ਤੋਂ ਬਾਅਦ। ਸਮੇਂ ਦੀ ਪੁਸ਼ਟੀ ਰਿਸੈਪਸ਼ਨ ਕਰੇਗੀ। ਤੁਹਾਨੂੰ ਕਦੋਂ ਫ਼ੋਨ ਕਰੀਏ? Match the caller’s language.',
].join('\n');
const dentalPrompts = {
  en: 'Could I get a dental check-up on Saturday after 4 pm?',
  hi: 'क्या शनिवार को शाम चार बजे के बाद दाँतों के चेकअप के लिए समय मिल सकता है?',
  pa: 'ਕੀ ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਚਾਰ ਵਜੇ ਤੋਂ ਬਾਅਦ ਦੰਦਾਂ ਦੇ ਚੈੱਕਅੱਪ ਲਈ ਸਮਾਂ ਮਿਲ ਸਕਦਾ ਹੈ?',
};
const dentalCopy = new Map();
function dentalText(selector, text) {
  const element = document.querySelector(selector);
  dentalCopy.set(element, [element.textContent, text]);
}
dentalText('#live-title', 'After hours at a Chandigarh dental clinic');
dentalText('.live-intro p', 'Try a multilingual call. Ask for Saturday after 4 pm, then change your preferred time. Can Sam read it back correctly? Use fictional details only.');
dentalText('.story-caption', 'Try a multilingual dental appointment call. The front desk checks availability.');
dentalText('#walkthrough-language [value="en"]', 'Could I get a dental check-up?');
dentalText('#walkthrough-language [value="hi"]', 'क्या चेकअप के लिए समय मिल सकता है?');
dentalText('#brief-help', 'Edit the fictional clinic’s instructions or clear the brief to try another example.');
dentalText('#demo-heading', 'Dental appointment walkthrough');
dentalText('#no-mic-demo', 'For clinics · Read the dental call');
dentalText('#walkthrough-intro', 'The written walkthrough sends no audio or messages. Change the preferred time to update the conversation, note and WhatsApp preview.');
dentalText('#text-demo summary span', 'Read the dental call');
dentalText('#sample-callback h3', 'Sample note for the front desk');
dentalText('#sample-callback p', 'Fictional example · no appointment booked');
dentalText('#sample-callback > p:last-of-type', 'This demo keeps the note on this page. Nothing is sent to a clinic.');
const handoffFields = handoff.querySelectorAll('h4, h5, p, #message-recipient, strong');
const handoffCopy = {
  en: Array.from(handoffFields, field => field.textContent),
  hi: [
    'WhatsApp का उदाहरण · कोई संदेश नहीं भेजा गया',
    'इस उदाहरण में अनुरोध, पसंदीदा समय, वापस कॉल करने का समय और फ़ोन नंबर के आखिरी अंक काल्पनिक हैं। ये इसी पेज पर रहते हैं। WhatsApp या क्लिनिक को कुछ नहीं भेजा जाता।',
    'क्लिनिक को WhatsApp से जोड़ने पर सैम यह नोट रिसेप्शन टीम के WhatsApp नंबर पर भेज सकता है।',
    'प्राप्तकर्ता: क्लिनिक की रिसेप्शन टीम',
    'सैम · वापस कॉल करने का अनुरोध',
    '',
    'रिसेप्शन टीम क्या करेगी',
  ],
  pa: [
    'WhatsApp ਦੀ ਝਲਕ · ਕੋਈ ਸੁਨੇਹਾ ਨਹੀਂ ਭੇਜਿਆ ਗਿਆ',
    'ਇਸ ਉਦਾਹਰਨ ਵਿੱਚ ਬੇਨਤੀ, ਪਸੰਦੀਦਾ ਸਮਾਂ, ਵਾਪਸ ਫ਼ੋਨ ਕਰਨ ਦਾ ਸਮਾਂ ਅਤੇ ਫ਼ੋਨ ਨੰਬਰ ਦੇ ਆਖ਼ਰੀ ਅੰਕ ਕਾਲਪਨਿਕ ਹਨ। ਇਹ ਇਸੇ ਪੰਨੇ ’ਤੇ ਰਹਿੰਦੇ ਹਨ। WhatsApp ਜਾਂ ਕਲੀਨਿਕ ਨੂੰ ਕੁਝ ਨਹੀਂ ਭੇਜਿਆ ਜਾਂਦਾ।',
    'ਕਲੀਨਿਕ ਨੂੰ WhatsApp ਨਾਲ ਜੋੜਨ ’ਤੇ ਸੈਮ ਇਹ ਨੋਟ ਰਿਸੈਪਸ਼ਨ ਟੀਮ ਦੇ WhatsApp ਨੰਬਰ ’ਤੇ ਭੇਜ ਸਕਦਾ ਹੈ।',
    'ਪ੍ਰਾਪਤਕਰਤਾ: ਕਲੀਨਿਕ ਦੀ ਰਿਸੈਪਸ਼ਨ ਟੀਮ',
    'ਸੈਮ · ਵਾਪਸ ਫ਼ੋਨ ਕਰਨ ਦੀ ਬੇਨਤੀ',
    '',
    'ਰਿਸੈਪਸ਼ਨ ਟੀਮ ਕੀ ਕਰੇਗੀ',
  ],
};
const dentalNotes = {
  en: ['Routine dental check-up', 'Saturday after 4 pm', 'Friday, 10–11 am · sample number ending 0100', 'Front desk checks availability and offers a time by phone'],
  hi: ['दाँतों का चेकअप', 'शनिवार शाम चार बजे के बाद', 'शुक्रवार सुबह 10–11 बजे · काल्पनिक नंबर के आखिरी अंक 0100', 'रिसेप्शन उपलब्धता जाँचकर फ़ोन पर समय की पुष्टि करेगा'],
  pa: ['ਦੰਦਾਂ ਦਾ ਚੈੱਕਅੱਪ', 'ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਚਾਰ ਵਜੇ ਤੋਂ ਬਾਅਦ', 'ਸ਼ੁੱਕਰਵਾਰ ਸਵੇਰੇ 10–11 ਵਜੇ · ਕਾਲਪਨਿਕ ਨੰਬਰ ਦੇ ਆਖ਼ਰੀ ਅੰਕ 0100', 'ਰਿਸੈਪਸ਼ਨ ਸਮਾਂ ਦੇਖ ਕੇ ਫ਼ੋਨ ’ਤੇ ਪੁਸ਼ਟੀ ਕਰੇ'],
};
const laterTimes = {
  en: 'Saturday after 6 pm',
  hi: 'शनिवार शाम छह बजे के बाद',
  pa: 'ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਛੇ ਵਜੇ ਤੋਂ ਬਾਅਦ',
};
const messageLabels = {
  en: ['Request', 'WHEN STAFF CALLS THE PATIENT', 'WHEN THE PATIENT WANTS TO VISIT (not confirmed)', 'Next step'],
  hi: ['अनुरोध', 'स्टाफ़ मरीज़ को कब फ़ोन करे', 'मरीज़ कब आना चाहता है (पुष्टि बाकी)', 'अगला कदम'],
  pa: ['ਬੇਨਤੀ', 'ਸਟਾਫ਼ ਮਰੀਜ਼ ਨੂੰ ਕਦੋਂ ਫ਼ੋਨ ਕਰੇ', 'ਮਰੀਜ਼ ਕਦੋਂ ਆਉਣਾ ਚਾਹੁੰਦਾ ਹੈ (ਪੁਸ਼ਟੀ ਬਾਕੀ)', 'ਅਗਲਾ ਕਦਮ'],
};
const deskExamples = {
  en: {
    call: 'Call the patient on Friday between 10 and 11 am. Saturday after 4 pm is their preferred visit time, not a booking.',
    offer: 'If the calendar shows a free slot, ask “Would Saturday at 5 pm work for you?”',
    laterOffer: 'If the calendar shows a free slot, ask “Would Saturday at 7 pm work for you?”',
    confirm: 'Patient: “Yes, 5 pm works.” Staff: “Your check-up is confirmed for Saturday at 5 pm.” Only after this agreement, update the clinic’s appointment records. If the patient declines, offer another available time. Nothing is confirmed until they agree.',
    laterConfirm: 'Patient: “Yes, 7 pm works.” Staff: “Your check-up is confirmed for Saturday at 7 pm.” Only after this agreement, update the clinic’s appointment records. If the patient declines, offer another available time. Nothing is confirmed until they agree.',
  },
  hi: {
    call: 'मरीज़ को शुक्रवार सुबह 10 से 11 बजे के बीच फ़ोन करें। शनिवार शाम चार बजे के बाद आने की उनकी पसंद है, अपॉइंटमेंट अभी तय नहीं है।',
    offer: 'कैलेंडर में समय खाली हो तो पूछें “क्या शनिवार शाम पाँच बजे आना आपके लिए ठीक रहेगा?”',
    laterOffer: 'कैलेंडर में समय खाली हो तो पूछें “क्या शनिवार शाम सात बजे आना आपके लिए ठीक रहेगा?”',
    confirm: 'मरीज़: “हाँ, पाँच बजे ठीक है।” स्टाफ़: “आपका चेकअप शनिवार शाम पाँच बजे के लिए पक्का है।” सहमति के बाद ही क्लिनिक का अपॉइंटमेंट रिकॉर्ड अपडेट करें। मना करने पर दूसरा उपलब्ध समय पूछें। सहमति से पहले कोई पुष्टि नहीं होती।',
    laterConfirm: 'मरीज़: “हाँ, सात बजे ठीक है।” स्टाफ़: “आपका चेकअप शनिवार शाम सात बजे के लिए पक्का है।” सहमति के बाद ही क्लिनिक का अपॉइंटमेंट रिकॉर्ड अपडेट करें। मना करने पर दूसरा उपलब्ध समय पूछें। सहमति से पहले कोई पुष्टि नहीं होती।',
  },
  pa: {
    call: 'ਮਰੀਜ਼ ਨੂੰ ਸ਼ੁੱਕਰਵਾਰ ਸਵੇਰੇ 10 ਤੋਂ 11 ਵਜੇ ਵਿਚਕਾਰ ਫ਼ੋਨ ਕਰੋ। ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਚਾਰ ਵਜੇ ਤੋਂ ਬਾਅਦ ਆਉਣਾ ਉਨ੍ਹਾਂ ਦੀ ਪਸੰਦ ਹੈ। ਮੁਲਾਕਾਤ ਹਾਲੇ ਪੱਕੀ ਨਹੀਂ ਹੋਈ।',
    offer: 'ਜੇ ਕੈਲੰਡਰ ਵਿੱਚ ਸਮਾਂ ਖਾਲੀ ਹੈ ਤਾਂ ਪੁੱਛੋ “ਕੀ ਤੁਸੀਂ ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਪੰਜ ਵਜੇ ਆ ਸਕਦੇ ਹੋ?”',
    laterOffer: 'ਜੇ ਕੈਲੰਡਰ ਵਿੱਚ ਸਮਾਂ ਖਾਲੀ ਹੈ ਤਾਂ ਪੁੱਛੋ “ਕੀ ਤੁਸੀਂ ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਸੱਤ ਵਜੇ ਆ ਸਕਦੇ ਹੋ?”',
    confirm: 'ਮਰੀਜ਼: “ਹਾਂ, ਪੰਜ ਵਜੇ ਠੀਕ ਹੈ।” ਸਟਾਫ਼: “ਤੁਹਾਡਾ ਚੈੱਕਅੱਪ ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਪੰਜ ਵਜੇ ਪੱਕਾ ਹੈ।” ਸਹਿਮਤੀ ਤੋਂ ਬਾਅਦ ਹੀ ਕਲੀਨਿਕ ਦਾ ਮੁਲਾਕਾਤਾਂ ਦਾ ਰਿਕਾਰਡ ਅੱਪਡੇਟ ਕਰੋ। ਇਨਕਾਰ ਕਰਨ ’ਤੇ ਹੋਰ ਉਪਲਬਧ ਸਮਾਂ ਪੁੱਛੋ। ਸਹਿਮਤੀ ਤੋਂ ਪਹਿਲਾਂ ਕੁਝ ਵੀ ਪੱਕਾ ਨਹੀਂ ਹੁੰਦਾ।',
    laterConfirm: 'ਮਰੀਜ਼: “ਹਾਂ, ਸੱਤ ਵਜੇ ਠੀਕ ਹੈ।” ਸਟਾਫ਼: “ਤੁਹਾਡਾ ਚੈੱਕਅੱਪ ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਸੱਤ ਵਜੇ ਪੱਕਾ ਹੈ।” ਸਹਿਮਤੀ ਤੋਂ ਬਾਅਦ ਹੀ ਕਲੀਨਿਕ ਦਾ ਮੁਲਾਕਾਤਾਂ ਦਾ ਰਿਕਾਰਡ ਅੱਪਡੇਟ ਕਰੋ। ਇਨਕਾਰ ਕਰਨ ’ਤੇ ਹੋਰ ਉਪਲਬਧ ਸਮਾਂ ਪੁੱਛੋ। ਸਹਿਮਤੀ ਤੋਂ ਪਹਿਲਾਂ ਕੁਝ ਵੀ ਪੱਕਾ ਨਹੀਂ ਹੁੰਦਾ।',
  },
};
const timeClarity = {
  en: ['CALL BACK: Friday, 10–11 am — staff phones the patient.', 'VISIT PREFERENCE: Saturday after 4 pm — when the patient wants to come in. This is not a 4 pm appointment. No appointment is confirmed yet.', 'CONFIRM ONLY after a slot is available and the patient agrees.'],
  hi: ['वापस फ़ोन: शुक्रवार सुबह 10–11 बजे — स्टाफ़ मरीज़ को फ़ोन करेगा।', 'आने की पसंद: शनिवार शाम चार बजे के बाद — मरीज़ क्लिनिक आना चाहता है। यह चार बजे का अपॉइंटमेंट नहीं है। अभी कोई अपॉइंटमेंट पक्का नहीं है।', 'पुष्टि तभी करें जब समय उपलब्ध हो और मरीज़ सहमत हो।'],
  pa: ['ਵਾਪਸ ਫ਼ੋਨ: ਸ਼ੁੱਕਰਵਾਰ ਸਵੇਰੇ 10–11 ਵਜੇ — ਸਟਾਫ਼ ਮਰੀਜ਼ ਨੂੰ ਫ਼ੋਨ ਕਰੇਗਾ।', 'ਆਉਣ ਦੀ ਪਸੰਦ: ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਚਾਰ ਵਜੇ ਤੋਂ ਬਾਅਦ — ਮਰੀਜ਼ ਕਲੀਨਿਕ ਆਉਣਾ ਚਾਹੁੰਦਾ ਹੈ। ਇਹ ਚਾਰ ਵਜੇ ਦੀ ਮੁਲਾਕਾਤ ਨਹੀਂ ਹੈ। ਹਾਲੇ ਕੋਈ ਮੁਲਾਕਾਤ ਪੱਕੀ ਨਹੀਂ ਹੋਈ।', 'ਪੁਸ਼ਟੀ ਸਿਰਫ਼ ਸਮਾਂ ਉਪਲਬਧ ਹੋਣ ਅਤੇ ਮਰੀਜ਼ ਦੀ ਸਹਿਮਤੀ ਤੋਂ ਬਾਅਦ ਕਰੋ।'],
};
const laterPreference = {
  en: 'VISIT PREFERENCE: Saturday after 6 pm — when the patient wants to come in. This is not a 6 pm appointment. No appointment is confirmed yet.',
  hi: 'आने की पसंद: शनिवार शाम छह बजे के बाद — मरीज़ क्लिनिक आना चाहता है। यह छह बजे का अपॉइंटमेंट नहीं है। अभी कोई अपॉइंटमेंट पक्का नहीं है।',
  pa: 'ਆਉਣ ਦੀ ਪਸੰਦ: ਸ਼ਨੀਵਾਰ ਸ਼ਾਮ ਛੇ ਵਜੇ ਤੋਂ ਬਾਅਦ — ਮਰੀਜ਼ ਕਲੀਨਿਕ ਆਉਣਾ ਚਾਹੁੰਦਾ ਹੈ। ਇਹ ਛੇ ਵਜੇ ਦੀ ਮੁਲਾਕਾਤ ਨਹੀਂ ਹੈ। ਹਾਲੇ ਕੋਈ ਮੁਲਾਕਾਤ ਪੱਕੀ ਨਹੀਂ ਹੋਈ।',
};
const writtenNotice = document.querySelector('.written-notice');
const writtenNotices = {
  en: writtenNotice.textContent,
  hi: 'लिखित उदाहरण · माइक्रोफ़ोन की ज़रूरत नहीं है। कोई ऑडियो नहीं भेजा जाता।',
  pa: 'ਲਿਖਤੀ ਉਦਾਹਰਨ · ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਦੀ ਲੋੜ ਨਹੀਂ ਹੈ। ਕੋਈ ਆਡੀਓ ਨਹੀਂ ਭੇਜੀ ਜਾਂਦੀ।',
};
const noteFields = callbackNote.querySelectorAll('dd');
const standardNote = Array.from(noteFields, field => field.textContent);
const dentalDialogue = {
  pa: Array.from(document.querySelectorAll('[data-demo-language="pa"] p'), line => line.querySelector('strong').nextSibling.textContent.trim()),
  en: [dentalPrompts.en, 'Only the front desk can confirm a slot. When should they call you, and what sample number should they use?', 'Friday between 10 and 11 in the morning. Use the sample number ending 0100.', 'Check-up requested for Saturday after 4 pm. Call Friday between 10 and 11 am on the number ending 0100. The desk still needs to check availability.'],
  hi: [dentalPrompts.hi, 'समय की पुष्टि रिसेप्शन से होगी। आपको कब और किस काल्पनिक नंबर पर कॉल करें?', 'शुक्रवार सुबह दस से ग्यारह के बीच। मान लीजिए नंबर के आखिरी चार अंक 0100 हैं।', 'चेकअप के लिए शनिवार शाम चार बजे के बाद का अनुरोध है। शुक्रवार सुबह दस से ग्यारह के बीच 0100 वाले नंबर पर कॉल करना है। समय की पुष्टि अभी बाकी है।'],
};
for (const [lang, lines] of Object.entries(dentalDialogue)) {
  document.querySelectorAll('[data-demo-language="' + lang + '"] p').forEach((el, i) => {
    const line = el.querySelector('strong').nextSibling;
    dentalCopy.set(line, [line.textContent, ' ' + lines[i]]);
  });
}
const liveAudio = document.querySelector('#live-audio');
const liveEnd = document.querySelector('#live-end');
const liveStatus = document.querySelector('#live-status');
const voiceOutput = document.querySelector('#voice-output');
const speaker = document.querySelector('#voice-speaker');
const testSound = document.querySelector('#voice-tone');
const outputStatus = document.querySelector('#voice-output-status');
const consolePanel = document.querySelector('.voice-console');
const lineLabel = document.querySelector('#line-label');
const backupStart = document.querySelector('#backup-start');
const backupEnd = document.querySelector('#backup-end');
const backupStatus = document.querySelector('#backup-status');
let live = false;
let liveCall;
let currentAttempt;
let connectTimeout;
let backup;
let backupAttempt;
let backupTimeout;

async function request(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const error = new Error('The service is unavailable.');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function updateControls() {
  const busy = live || Boolean(backupAttempt);
  liveStart.disabled = busy;
  previewWhatsApp.disabled = busy;
  liveStart.hidden = live;
  briefInput.readOnly = live;
  standardScenarios.disabled = live;
  briefExample.disabled = live;
  dentalButton.disabled = live;
  briefClear.disabled = live;
  liveEnd.hidden = !live;
  backupStart.disabled = busy;
  backupEnd.hidden = !backupAttempt;
}

function selectedScenario() {
  return standardScenarios.querySelector('input:checked');
}

function updateBrief() {
  const brief = briefInput.value.trim();
  briefClear.hidden = briefInput.value === '';
  standardScenarios.hidden = Boolean(brief);
  briefScenarios.hidden = !brief;
  const dental = brief === dentalExample || (brief && document.body.dataset.example === 'dental' && brief !== pestControlExample);
  document.body.dataset.example = dental ? 'dental' : 'standard';
  clinicWalkthrough.hidden = dental || Boolean(brief);
  previewWhatsApp.hidden = !dental && Boolean(brief) && brief !== pestControlExample;
  previewRecipient.hidden = previewWhatsApp.hidden;
  dentalControls.forEach(control => { control.hidden = !dental; });
  if (!dental) preferredTime.value = '4';
  walkthroughLanguage.querySelector('[value="pa"]').hidden = !dental;
  if (!dental && walkthroughLanguage.value === 'pa') walkthroughLanguage.value = 'en';
  for (const [el, variants] of dentalCopy) el.textContent = variants[Number(dental)];
  updateTranscript();
}

function updatePrompt() {
  const brief = briefInput.value.trim();
  const dental = document.body.dataset.example === 'dental';
  const scenario = selectedScenario();
  const prompts = dental ? dentalPrompts : brief
    ? (brief === pestControlExample ? pestControlPrompts : { en: 'Can I arrange a visit for tomorrow?', hi: 'क्या कल के लिए मुलाक़ात का समय मिल सकता है?' })
    : (scenario.value === 'after-hours' ? pestControlPrompts : { en: scenario.dataset.prompt, hi: scenario.dataset.promptHi });
  scenarioPrompt.lang = walkthroughLanguage.value;
  scenarioPrompt.textContent = '“' + prompts[scenarioPrompt.lang] + '”';
}

briefInput.addEventListener('input', updateBrief);
function loadDentalExample() {
  briefInput.value = dentalExample;
  updateBrief();
}

dentalButton.addEventListener('click', () => {
  loadDentalExample();
  liveStart.focus();
});
briefExample.addEventListener('click', () => {
  briefInput.value = pestControlExample;
  updateBrief();
  briefInput.focus();
});
briefClear.addEventListener('click', () => {
  briefInput.value = '';
  updateBrief();
  briefInput.focus();
});
standardScenarios.addEventListener('change', updateBrief);

const example = new URLSearchParams(window.location.search).get('example');
if (example === 'dental') {
  briefInput.value = dentalExample;
} else if (example === 'pest-control' && !briefInput.value) {
  briefInput.value = pestControlExample;
}
updateBrief();

function focusWalkthrough(target) {
  walkthrough.open = true;
  positionNote();
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

noMicLink.addEventListener('click', event => {
  event.preventDefault();
  if (document.body.dataset.example === 'dental') {
    focusWalkthrough(dentalConversation);
    return;
  }
  walkthrough.open = true;
  walkthrough.scrollIntoView({ block: 'start' });
  document.querySelector('#demo-heading').focus({ preventScroll: true });
});
previewWhatsApp.addEventListener('click', () => {
  if (document.body.dataset.example !== 'dental') loadDentalExample();
  focusWalkthrough(handoff);
});
function openDentalConversation() {
  if (window.location.hash !== '#dental-conversation') return;
  if (document.body.dataset.example !== 'dental') loadDentalExample();
  focusWalkthrough(dentalConversation);
}
window.addEventListener('hashchange', openDentalConversation);
openDentalConversation();
if (window.location.hash === '#text-demo') walkthrough.open = true;
walkthroughLanguage.addEventListener('change', updateTranscript);
switchPrompt.addEventListener('click', () => {
  const options = Array.from(walkthroughLanguage.options).filter(option => !option.hidden);
  const index = options.indexOf(walkthroughLanguage.selectedOptions[0]);
  walkthroughLanguage.value = options[(index + 1) % options.length].value;
  updateTranscript();
});
preferredTime.addEventListener('change', updateTranscript);
printNote.addEventListener('click', () => window.print());
walkthrough.addEventListener('toggle', positionNote);

function positionNote() {
  const inline = document.body.dataset.example === 'dental' && walkthrough.open;
  const container = inline ? walkthroughNote : callbackPanel;
  if (callbackNote.parentElement !== container) container.append(handoff, callbackNote);
  document.querySelector('.walkthrough-result').hidden = inline;
}

function updateTranscript() {
  updatePrompt();
  const dental = document.body.dataset.example === 'dental';
  const language = walkthroughLanguage.value;
  writtenNotice.lang = language;
  writtenNotice.textContent = writtenNotices[language];
  const values = dental ? dentalNotes[language] : standardNote;
  if (dental) {
    handoff.lang = language;
    handoffFields.forEach((field, i) => { field.textContent = handoffCopy[language][i]; });
  }
  const later = dental && preferredTime.value === '6';
  const changeTime = text => later ? text.replace(dentalNotes[language][1], laterTimes[language]) : text;
  noteFields.forEach((field, i) => {
    field.textContent = changeTime(values[i]);
    if (dental) field.lang = language;
    else field.removeAttribute('lang');
  });
  if (dental) {
    document.querySelector('#message-body').textContent = [values[0], values[2], changeTime(values[1]), values[3]]
      .map((value, i) => messageLabels[language][i] + ': ' + value).join('\n');
    document.querySelectorAll('#time-clarity div').forEach((line, i) => {
      line.textContent = later && i === 1 ? laterPreference[language] : timeClarity[language][i];
    });
    const example = deskExamples[language];
    const steps = document.querySelectorAll('#desk-example li');
    steps[0].textContent = changeTime(example.call);
    steps[1].textContent = later ? example.laterOffer : example.offer;
    steps[2].textContent = later ? example.laterConfirm : example.confirm;
  }
  document.querySelectorAll('[data-demo-language]').forEach(transcript => {
    transcript.hidden = transcript.dataset.demoLanguage !== language;
    if (dental && !transcript.hidden) {
      transcript.querySelectorAll('p').forEach(line => {
        const text = line.querySelector('strong').nextSibling;
        text.textContent = changeTime(dentalCopy.get(text)[1]);
      });
    }
  });
  positionNote();
}

function setLiveState(state, label, message) {
  consolePanel.dataset.state = state;
  lineLabel.textContent = label;
  liveStatus.textContent = message;
}

function liveFinished(message, state = 'idle') {
  clearTimeout(connectTimeout);
  live = false;
  liveCall?.stop();
  liveCall = undefined;
  delete consolePanel.dataset.speaking;
  liveAudio.hidden = true;
  const failed = state === 'error';
  setLiveState(state, failed ? 'Call unavailable' : 'Ready to try',
    failed ? message + ' Select “' + noMicLink.textContent + '” to continue.' : message);
  const restoreFocus = [liveEnd, liveAudio].includes(document.activeElement);
  updateControls();
  if (restoreFocus) (failed ? noMicLink : liveStart).focus();
}

function showSoundControl() {
  if (!liveAudio.hidden) return;
  liveAudio.hidden = false;
  liveStatus.textContent = 'Select Enable sound to hear Sam.';
}

const AudioOutputContext = window.AudioContext || window.webkitAudioContext;
const speakerPreference = 'secondshift.voice.speaker';
let selectedSpeaker = '';
let usesMediaOutput = true;
try { selectedSpeaker = localStorage.getItem(speakerPreference) || ''; } catch (_) {}

async function updateSpeakers() {
  const outputPrototype = usesMediaOutput ? HTMLMediaElement.prototype : AudioOutputContext?.prototype;
  const supportsSpeakerSelection = typeof outputPrototype?.setSinkId === 'function';
  if (!supportsSpeakerSelection || !navigator.mediaDevices?.enumerateDevices) {
    outputStatus.textContent = 'This browser uses your system audio output.';
    return;
  }
  try {
    const outputs = (await navigator.mediaDevices.enumerateDevices())
      .filter(device => device.kind === 'audiooutput' && device.deviceId);
    const defaultDevice = outputs.find(device => device.deviceId === 'default');
    const alternatives = outputs.filter(device => !['default', 'communications'].includes(device.deviceId));
    speaker.replaceChildren(new Option(defaultDevice?.label || 'System default', ''),
      ...alternatives.map((device, index) => new Option(device.label || 'Output ' + (index + 2), device.deviceId)));
    speaker.disabled = alternatives.length === 0;
    speaker.value = alternatives.some(device => device.deviceId === selectedSpeaker) ? selectedSpeaker : '';
    if (speaker.value) {
      outputStatus.textContent = 'Saved output selected. Use Test sound to check it.';
    } else {
      outputStatus.textContent = /virtual audio|cable input|voicemeeter/i.test(defaultDevice?.label || '')
        ? 'Your default is a virtual audio device. Choose speakers or headphones for Sam.'
        : alternatives.length ? '' : 'Start a call to make more audio outputs available.';
    }
  } catch (_) {
    outputStatus.textContent = 'Audio devices are unavailable here. Check your system output.';
  }
}

voiceOutput.addEventListener('toggle', () => { if (voiceOutput.open) void updateSpeakers(); });
navigator.mediaDevices?.addEventListener('devicechange', () => { if (voiceOutput.open) void updateSpeakers(); });

speaker.addEventListener('change', async () => {
  const deviceId = speaker.value;
  speaker.disabled = true;
  try {
    await liveCall?.setOutput(deviceId);
    selectedSpeaker = deviceId;
    try { localStorage.setItem(speakerPreference, deviceId); } catch (_) {}
    outputStatus.textContent = 'Output selected. Use Test sound to check it.';
  } catch (_) {
    speaker.value = selectedSpeaker;
    outputStatus.textContent = 'The browser couldn’t switch to that output. Check your system audio settings.';
  } finally {
    speaker.disabled = speaker.options.length < 2;
  }
});

testSound.disabled = !AudioOutputContext;
testSound.addEventListener('click', async () => {
  testSound.disabled = true;
  let audio;
  let playback;
  try {
    audio = new AudioOutputContext();
    const started = audio.resume();
    const deviceId = speaker.value;
    let destination = audio.destination;
    if (usesMediaOutput) {
      destination = audio.createMediaStreamDestination();
      playback = new Audio();
      playback.srcObject = destination.stream;
      if (deviceId) await playback.setSinkId(deviceId);
      await Promise.all([started, playback.play()]);
    } else if (deviceId) {
      await Promise.all([started, audio.setSinkId(deviceId)]);
    } else {
      await started;
    }
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    tone.frequency.value = 520;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.04);
    gain.gain.linearRampToValueAtTime(0, now + 0.45);
    tone.connect(gain).connect(destination);
    await new Promise(resolve => {
      tone.onended = resolve;
      tone.start(now);
      tone.stop(now + 0.45);
    });
    outputStatus.textContent = 'If you didn’t hear the tone, try another output or check your volume.';
  } catch (_) {
    outputStatus.textContent = 'Couldn’t play the tone on that output. Try a different device.';
  } finally {
    playback?.pause();
    if (playback) playback.srcObject = null;
    await audio?.close().catch(() => {});
    testSound.disabled = false;
  }
});

liveAudio.addEventListener('click', async () => {
  const call = liveCall;
  try {
    if (await call?.enableSound() && liveCall === call) {
      liveEnd.focus();
      liveAudio.hidden = true;
      liveStatus.textContent = 'You’re connected. Try the sample prompt above.';
    } else if (liveCall === call) {
      liveStatus.textContent = 'Couldn’t start sound. Check Speakers and sound test below.';
    }
  } catch (_) {
    if (liveCall === call) liveStatus.textContent = 'Your browser couldn’t start audio. Try again or read the example.';
  }
});

liveStart.addEventListener('click', async () => {
  if (live || backupAttempt) return;
  const sample = briefInput.value.trim().slice(0, briefInput.maxLength);
  const brief = (document.body.dataset.example === 'dental' ? sample + '\n' + dentalLanguageRules : sample)
    || (selectedScenario().value === 'after-hours' ? pestControlExample : '');
  const attempt = Symbol();
  currentAttempt = attempt;
  live = true;
  liveEnd.textContent = 'Cancel';
  updateControls();
  liveEnd.focus();
  setLiveState('connecting', 'Checking line', 'Checking availability…');
  const current = () => live && currentAttempt === attempt;
  try {
    if (!navigator.mediaDevices?.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) {
      liveFinished('Microphone access is unavailable here.', 'error');
      return;
    }
    const events = {
      connected(soundOn) {
        if (!current()) return;
        clearTimeout(connectTimeout);
        liveEnd.textContent = 'Hang up';
        setLiveState('connected', 'On the line', soundOn === null
          ? 'Waiting for Sam’s audio…'
          : 'You’re connected. Try the sample prompt above.');
        if (soundOn === false) showSoundControl();
      },
      soundReady() {
        if (!current()) return;
        if (document.activeElement === liveAudio) liveEnd.focus();
        liveAudio.hidden = true;
        liveStatus.textContent = 'You’re connected. Try the sample prompt above.';
      },
      soundNeeded() {
        if (current()) showSoundControl();
      },
      speechActivity(speaking) {
        if (current()) consolePanel.toggleAttribute('data-speaking', speaking);
      },
      error(message) {
        if (current()) liveFinished(message, 'error');
      },
      closed(connected) {
        if (!current()) return;
        if (connected) liveFinished('Call ended.');
        else liveFinished('The audio connection could not open.', 'error');
      },
    };
    const localCall = new SecondShiftVoiceTransport(events);
    liveCall = localCall;
    const config = await request('/api/dograh/config');
    if (!current()) return;
    if (!config.configured) {
      liveFinished('Sam is offline right now.', 'error');
      return;
    }
    if (config.transport === 'dograh-cloud') {
      // Keep the audio context unlocked by the original call-button press.
      liveCall = new SecondShiftCloudVoiceTransport(events, localCall.context);
    }
    const call = liveCall;
    setLiveState('connecting', 'Connecting', 'Allow microphone access if your browser asks.');
    connectTimeout = setTimeout(() => {
      if (current()) liveFinished('Audio did not connect.', 'error');
    }, 35000);
    await call.start(config, brief, async (mediaOutput = false) => {
      usesMediaOutput = mediaOutput;
      if (selectedSpeaker) {
        try { await call.setOutput(selectedSpeaker); }
        catch (_) {
          voiceOutput.open = true;
          await updateSpeakers();
          outputStatus.textContent = 'Your saved output is unavailable. Sam is using the system output.';
          return;
        }
      }
      if (voiceOutput.open) void updateSpeakers();
    });
  } catch (error) {
    if (!current()) return;
    liveFinished(error?.name === 'NotAllowedError'
      ? 'Allow microphone access to retry the call.'
      : 'The live agent is unavailable right now.', 'error');
  }
});

liveEnd.addEventListener('click', () => liveFinished('Call ended.'));

function finishBackup(message, stop = false) {
  clearTimeout(backupTimeout);
  backupAttempt = undefined;
  const call = backup;
  backup = undefined;
  backupStatus.textContent = message;
  updateControls();
  if (stop) Promise.resolve().then(() => call?.stop()).catch(() => {});
}

backupStart.addEventListener('click', async () => {
  if (live || backupAttempt) return;
  const attempt = Symbol();
  backupAttempt = attempt;
  backupEnd.textContent = 'Cancel backup call';
  backupStatus.textContent = 'Checking the backup line…';
  updateControls();
  backupTimeout = setTimeout(() => finishBackup('The backup call timed out.', true), 30000);
  try {
    const config = await request('/api/vapi/config');
    if (backupAttempt !== attempt) return;
    if (!config.configured) {
      finishBackup('The backup line is unavailable. Try the after-hours walkthrough above.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      finishBackup('Microphone access is unavailable in this browser.');
      return;
    }
    // Keep the backup SDK off the page until someone chooses this line.
    const sdk = await import('https://cdn.jsdelivr.net/npm/@vapi-ai/web@2.7.1/+esm');
    const Vapi = [sdk.default?.default, sdk.default, sdk.Vapi].find(candidate => typeof candidate === 'function');
    if (backupAttempt !== attempt) return;
    if (!Vapi) throw new Error('Backup voice SDK is unavailable.');
    backup = new Vapi(config.publicKey);
    backup.on('call-start', () => {
      if (backupAttempt !== attempt) return;
      clearTimeout(backupTimeout);
      backupEnd.textContent = 'Hang up backup call';
      backupStatus.textContent = 'Connected to the sample receptionist.';
    });
    backup.on('call-end', () => {
      if (backupAttempt === attempt) finishBackup('Backup call ended.');
    });
    backup.on('error', () => {
      if (backupAttempt === attempt) finishBackup('The backup call could not connect. Try the after-hours walkthrough above.', true);
    });
    backupStatus.textContent = 'Connecting. Allow microphone access if asked.';
    await backup.start(config.assistantId);
  } catch (_) {
    if (backupAttempt === attempt) finishBackup('The backup line is unavailable right now.', true);
  }
});

backupEnd.addEventListener('click', () => finishBackup('Backup call ended.', true));
window.addEventListener('pagehide', () => {
  if (live) liveFinished('Call ended.');
  if (backupAttempt) finishBackup('Backup call ended.', true);
});
