/**
 * Методист·ИИ — Gemini API-ге арналған дәнекер (прокси).
 *
 * Не үшін: Gemini кілті осы скрипттің жасырын баптауларында (Script properties) сақталады.
 * Сайтты ашқан адам кілт енгізбейді, кілт сайттың кодында да көрінбейді.
 *
 * ОРНАТУ (бір рет, 5 минут):
 *  1. https://script.google.com → «Новый проект». Осы файлдың бүкіл мәтінін Code.gs ішіне қойыңыз, сақтаңыз.
 *  2. Сол жақтағы ⚙ «Настройки проекта» → төменде «Свойства скрипта» → «Добавить свойство»:
 *       GEMINI_API_KEY = сіздің кілтіңіз (AIza…)
 *     Қаласаңыз (міндетті емес):
 *       DAILY_LIMIT = 300      — сайт арқылы тәулігіне неше сұраныс жіберуге болады (әдепкі 300)
 *       ACCESS_CODE = 1234     — қойсаңыз, сайт бұл кодты бір рет сұрайды (бөгде адамдардан қорғау)
 *       OPENROUTER_API_KEY = sk-or-…  — қосалқы ИИ (openrouter.ai → Keys). Gemini жүктелсе немесе
 *                                       лимиті бітсе, сайт тегін модельдерге (openrouter/free) өзі ауысады.
 *  3. «Развернуть» → «Новое развертывание» → түрі: «Веб-приложение».
 *       Выполнять как: «Я»;   У кого есть доступ: «Все».
 *     «Развернуть» басып, Google сұраған рұқсаттарды беріңіз.
 *  4. Берілген «URL веб-приложения» (…/exec) мекенжайын metodist/config.js ішіндегі proxyUrl-ға жазыңыз.
 *
 * Кодты өзгертсеңіз: «Развернуть» → «Управление развертываниями» → ✎ → «Новая версия».
 */

var BASE = 'https://generativelanguage.googleapis.com/v1beta';
var OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions';

function doGet() {
  return out_(200, { ok: true, service: 'metodist-proxy', hasKey: !!prop_('GEMINI_API_KEY'), hasOpenRouter: !!prop_('OPENROUTER_API_KEY') });
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var code = prop_('ACCESS_CODE');
    if (code && String(req.code || '') !== String(code)) return out_(401, err_('ACCESS_CODE: неверный код доступа к сайту.'));

    if (req.action === 'openrouter') return openRouter_(req.body || {});

    var key = prop_('GEMINI_API_KEY');
    if (!key) return out_(500, err_('В прокси не задан GEMINI_API_KEY (Настройки проекта → Свойства скрипта).'));

    var url, opts = { muteHttpExceptions: true, headers: { 'x-goog-api-key': key } };
    if (req.action === 'models') {
      url = BASE + '/models?pageSize=200';
      opts.method = 'get';
    } else {
      if (!/^[a-z0-9.\-]+$/i.test(String(req.model || ''))) return out_(400, err_('Неверное имя модели.'));
      if (!takeQuota_()) return out_(429, err_('Дневной лимит сайта исчерпан (DAILY_LIMIT). Попробуйте завтра.'));
      url = BASE + '/models/' + req.model + ':generateContent';
      opts.method = 'post';
      opts.contentType = 'application/json';
      opts.payload = JSON.stringify(req.body || {});
    }
    var r = UrlFetchApp.fetch(url, opts);
    return out_(r.getResponseCode(), r.getContentText());
  } catch (x) {
    return out_(500, err_('Ошибка прокси: ' + x));
  }
}

/* Қосалқы ИИ: тек тегін модельдер (openrouter/free немесе атауы :free-мен аяқталатындар) */
function openRouter_(body) {
  var key = prop_('OPENROUTER_API_KEY');
  if (!key) return out_(503, err_('NO_FALLBACK: в прокси не задан OPENROUTER_API_KEY.'));
  var free = function (m) { return m === 'openrouter/free' || /:free$/.test(String(m)); };
  if (!free(body.model || 'openrouter/free')) return out_(400, err_('Разрешены только бесплатные модели.'));
  if (body.models && !body.models.every(free)) return out_(400, err_('Разрешены только бесплатные модели.'));
  if (!takeQuota_()) return out_(429, err_('Дневной лимит сайта исчерпан (DAILY_LIMIT). Попробуйте завтра.'));
  var r = UrlFetchApp.fetch(OPENROUTER, {
    method: 'post', muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + key, 'X-Title': 'Metodist AI' },
    payload: JSON.stringify(body),
  });
  return out_(r.getResponseCode(), r.getContentText());
}

/* Тәуліктік есептегіш (Google аккаунтының уақыт белдеуі бойынша) */
function takeQuota_() {
  var limit = parseInt(prop_('DAILY_LIMIT') || '300', 10);
  var lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    var p = PropertiesService.getScriptProperties();
    var day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    var n = p.getProperty('COUNT_' + day);
    n = n ? parseInt(n, 10) : 0;
    if (n >= limit) return false;
    p.setProperty('COUNT_' + day, String(n + 1));
    // ескі күндердің есептегіштерін тазалау
    p.getKeys().forEach(function (k) { if (k.indexOf('COUNT_') === 0 && k !== 'COUNT_' + day) p.deleteProperty(k); });
    return true;
  } finally {
    lock.releaseLock();
  }
}

function prop_(name) { return PropertiesService.getScriptProperties().getProperty(name); }
function err_(msg) { return { error: { message: msg } }; }
function out_(status, body) {
  return ContentService
    .createTextOutput(JSON.stringify({ status: status, body: typeof body === 'string' ? body : JSON.stringify(body) }))
    .setMimeType(ContentService.MimeType.JSON);
}
