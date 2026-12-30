import type { MessageKey } from './en.js';

/** Draft. A native Hindi speaker must check this before launch. */
export const hi: Record<MessageKey, string> = {
  'app.name': 'Pehlook',
  'app.tagline': 'पहले देखें, फिर ख़रीदें।',
  'app.continue': 'आगे बढ़ें',
  'app.tryAgain': 'फिर कोशिश करें',
  'home.title': 'होम',
  'home.empty': 'अभी यहाँ कुछ नहीं है',
  'service.checking': 'सेवा जाँची जा रही है',
  'service.ok': 'सेवा चल रही है',
  'service.down': 'सेवा से संपर्क नहीं हो पाया',
  'errors.INVALID_REQUEST': 'भेजी गई जानकारी अधूरी या ग़लत है',
  'errors.SIGN_IN_REQUIRED': 'कृपया साइन इन करें',
  'errors.FORBIDDEN': 'आप यह नहीं कर सकते',
  'errors.NOT_FOUND': 'यह हमें नहीं मिला',
  'errors.TOO_MANY_REQUESTS': 'बहुत बार कोशिश हुई। कृपया थोड़ा रुकें',
  'errors.SERVER_ERROR': 'कुछ गड़बड़ हुई। कृपया फिर कोशिश करें',
};
