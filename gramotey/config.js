/* Грамотей: адрес ИИ-прокси (тот же Google Apps Script, что у Методиста; см. metodist/proxy/apps-script.gs).
   Ключ Gemini хранится в прокси, а не здесь. НЕ пишите сюда ключи — файл публикуется вместе с сайтом. */
window.GRAMOTEY_AI_CONFIG = {
  proxyUrl: 'https://script.google.com/macros/s/AKfycbyjAbLDUgFYW6x0PpqFeRqiXGGGW72lWdl8vDeYUtt49E9nLziSqRTEgOyjAjw2H2jUvg/exec',
  models: ['gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-3.5-flash'],
  /* Для «Разбора текста» сначала более точная модель (lite иногда ошибается в правилах). */
  checkModels: ['gemini-3-flash-preview', 'gemini-3.5-flash'],
};
