/* ============================================================
   САЙТТЫҢ БАРЛЫҚ БАПТАУЫ ОСЫ ФАЙЛДА.
   Мұнда дұрыс жауап пен құпия сөз ЖАЗБАҢЫЗ: бұл файл бәріне ашық.
   ============================================================ */
window.CONFIG = {
  // Сайт аты: тек осы жолды ауыстырыңыз
  siteName: "Онлайн тест",

  // Firebase Console → Project settings → Your apps → Web app.
  // Бос тұрғанда сайт компьютердегі Firebase Emulator-мен жұмыс істейді.
  firebase: {
    apiKey: "AIzaSyAr1jp75tx0cq3ZWMk4MgmBbXepGl7ty1I",
    authDomain: "online-test-93657.firebaseapp.com",
    projectId: "online-test-93657",
    appId: "1:580807290436:web:fd8e83483e057b7fefd611",
  },

  // Сабақтар. id: slides/<id>/ папкасы мен тест JSON-ындағы id бірдей болуы керек.
  // slides: слайд саны (slides/<id>/1.webp, 2.webp, ...). sample: true болса, «ҮЛГІ» белгісі тұрады.
  lessons: [
    { id: "ulgi-1", title: "Жеке бюджет негіздері", about: "Табыс, шығыс және жинақ", slides: 3, sample: true },
  ],

  defaultMinutes: 40,      // жаңа тесттің уақыты (кейін кабинеттен өзгереді)
  defaultShowNow: true,    // жаңа тестте «Жауаптарды бірден көрсету» қосулы тұра ма
  warnMinutes: 5,          // соңғы неше минутта таймер қызарады
  lateGraceSeconds: 60,    // уақыт біткен соң осынша секунд ішінде жетсе, «кеш» саналмайды (желі кідірісі)

  emulator: { projectId: "demo-online-test", authPort: 9099, firestorePort: 8080 },
};
