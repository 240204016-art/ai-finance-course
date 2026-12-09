/*
 * Грамотей — голосовой помощник, который «ходит» рядом по краю экрана.
 * Подключение на любой сайт:  <script src="assistant.js"></script>
 * Настройки (необязательно, ДО подключения):
 *   window.GRAMOTEY_CONFIG = { name:"Грамотей", greeting:"Привет! Я Грамотей, помогу тебе в этом!", lang:"ru-RU" };
 *   window.GRAMOTEY_COMMANDS = [ { re:/словар/, run(match, text){ return "ответ" } } ];
 * Секции с атрибутом data-assistant="подсказка" — помощник подходит к ним при прокрутке.
 */
(function(){
  const CFG = Object.assign({
    name: "Грамотей",
    greeting: "Привет! Я Грамотей, помогу тебе в этом!",
    lang: "ru-RU",
    fallback: "Я пока не понял. Скажи, например: как пишется «вообще», или: что ты умеешь?"
  }, window.GRAMOTEY_CONFIG || {});

  /* ---------- styles ---------- */
  const css = `
  .gr-buddy{position:fixed;right:18px;top:60vh;z-index:9999;width:132px;display:flex;flex-direction:column;align-items:center;
    transition:top .9s cubic-bezier(.45,.05,.3,1),right .9s cubic-bezier(.45,.05,.3,1);font-family:Nunito,"Segoe UI",Arial,sans-serif;pointer-events:none}
  .gr-buddy *{box-sizing:border-box}
  .gr-body{width:112px;height:128px;pointer-events:auto;cursor:pointer;animation:gr-idle 3s ease-in-out infinite;filter:drop-shadow(0 10px 14px rgba(60,40,140,.28))}
  .gr-buddy.walking .gr-body{animation:gr-bounce .32s ease-in-out infinite}
  .gr-buddy.walking .gr-foot-l{animation:gr-step .32s ease-in-out infinite}
  .gr-buddy.walking .gr-foot-r{animation:gr-step .32s ease-in-out infinite reverse}
  .gr-buddy.walking .gr-wing-l{animation:gr-wave .32s ease-in-out infinite}
  .gr-buddy.walking .gr-wing-r{animation:gr-wave .32s ease-in-out infinite reverse}
  .gr-buddy.happy .gr-body{animation:gr-jump .5s ease 2}
  .gr-mouth{transform-origin:56px 77px;transform:scaleY(.25);transition:transform .08s}
  .gr-buddy.speaking .gr-mouth{animation:gr-talk .22s ease-in-out infinite alternate}
  .gr-lid{transform-origin:center;transform:scaleY(0);animation:gr-blink 4.5s infinite}
  .gr-wing-l{transform-origin:22px 70px}.gr-wing-r{transform-origin:90px 70px}
  .gr-buddy.speaking .gr-wing-r{animation:gr-wave .6s ease-in-out infinite}
  .gr-foot-l,.gr-foot-r{transform-origin:center top;transform-box:fill-box}
  @keyframes gr-idle{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-5px) rotate(-1.5deg)}}
  @keyframes gr-bounce{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-8px) rotate(4deg)}}
  @keyframes gr-jump{0%,100%{transform:translateY(0)}40%{transform:translateY(-22px) scale(1.04)}}
  @keyframes gr-step{0%,100%{transform:translateY(0) rotate(-14deg)}50%{transform:translateY(-4px) rotate(14deg)}}
  @keyframes gr-wave{0%,100%{transform:rotate(0)}50%{transform:rotate(-22deg)}}
  @keyframes gr-talk{from{transform:scaleY(.25)}to{transform:scaleY(1)}}
  @keyframes gr-blink{0%,92%,100%{transform:scaleY(0)}95%{transform:scaleY(1)}}
  .gr-bubble{pointer-events:auto;position:absolute;right:118px;top:6px;width:max-content;max-width:min(300px,calc(100vw - 170px));background:#fff;color:#221b3a;
    border:2px solid #e4defa;border-radius:18px 18px 4px 18px;padding:11px 14px;font-size:15.5px;line-height:1.4;font-weight:600;
    box-shadow:0 10px 30px -12px rgba(60,40,140,.4);opacity:0;transform:translateX(10px) scale(.96);transform-origin:right top;transition:opacity .25s,transform .25s}
  .gr-bubble.show{opacity:1;transform:none}
  .gr-bubble .gr-heard{display:block;color:#6c4cf5;font-size:13.5px;margin-bottom:4px;font-weight:800}
  .gr-bubble .gr-heard:empty{display:none}
  .gr-controls{pointer-events:auto;display:flex;gap:6px;margin-top:-4px}
  .gr-mic,.gr-kbd{border:0;cursor:pointer;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-size:20px;
    background:#6c4cf5;color:#fff;box-shadow:0 6px 16px -6px rgba(108,76,245,.8);transition:transform .15s,background .15s}
  .gr-kbd{width:36px;height:36px;font-size:15px;background:#fff;color:#6c4cf5;border:2px solid #e4defa;box-shadow:none;align-self:center}
  .gr-mic:hover,.gr-kbd:hover{transform:scale(1.08)}
  .gr-mic.on{background:#e04848;animation:gr-pulse 1.4s infinite}
  @keyframes gr-pulse{0%{box-shadow:0 0 0 0 rgba(224,72,72,.55)}100%{box-shadow:0 0 0 16px rgba(224,72,72,0)}}
  .gr-type{pointer-events:auto;display:none;margin-top:8px;position:absolute;right:118px;bottom:0;width:250px}
  .gr-type.show{display:flex}
  .gr-type input{flex:1;min-width:0;font:inherit;font-size:15px;padding:9px 12px;border-radius:12px 0 0 12px;border:2px solid #e4defa;border-right:0;outline:none}
  .gr-type button{font:inherit;font-weight:800;border:0;border-radius:0 12px 12px 0;background:#6c4cf5;color:#fff;padding:0 12px;cursor:pointer}
  .gr-name{pointer-events:none;font-size:12px;font-weight:900;color:#5235d6;background:#ece7ff;border-radius:99px;padding:1px 9px;margin-top:4px}
  @media (max-width:640px){
    .gr-buddy{right:6px;width:96px}
    .gr-body{width:80px;height:92px}
    .gr-bubble{right:88px;font-size:14.5px;max-width:calc(100vw - 110px)}
    .gr-type{right:88px;width:calc(100vw - 110px)}
    .gr-mic{width:42px;height:42px}
  }
  @media (prefers-reduced-motion:reduce){.gr-buddy,.gr-body{transition:none!important;animation:none!important}}
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  /* ---------- character (owl in glasses) ---------- */
  const svg = `
  <svg class="gr-body" viewBox="0 0 112 128" aria-hidden="true">
    <g class="gr-foot-l"><path d="M38 112 l-7 9 h16z" fill="#ffb938"/></g>
    <g class="gr-foot-r"><path d="M74 112 l-7 9 h16z" fill="#ffb938"/></g>
    <path class="gr-wing-l" d="M22 58 C6 70 8 92 24 100 C26 84 26 70 22 58z" fill="#5235d6"/>
    <path class="gr-wing-r" d="M90 58 C106 70 104 92 88 100 C86 84 86 70 90 58z" fill="#5235d6"/>
    <ellipse cx="56" cy="74" rx="38" ry="42" fill="#6c4cf5"/>
    <ellipse cx="56" cy="88" rx="24" ry="24" fill="#ece7ff"/>
    <path d="M44 86 q4 4 8 0 M56 92 q4 4 8 0 M46 100 q4 4 8 0" stroke="#c9bdfb" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M22 40 L30 22 L40 36z M90 40 L82 22 L72 36z" fill="#6c4cf5"/>
    <g class="gr-eyes">
      <circle cx="40" cy="56" r="14" fill="#fff"/><circle cx="72" cy="56" r="14" fill="#fff"/>
      <circle class="gr-pupil" cx="40" cy="57" r="6" fill="#221b3a"/><circle class="gr-pupil" cx="72" cy="57" r="6" fill="#221b3a"/>
      <circle cx="42" cy="54" r="2" fill="#fff"/><circle cx="74" cy="54" r="2" fill="#fff"/>
      <ellipse class="gr-lid" cx="40" cy="56" rx="15" ry="15" fill="#6c4cf5"/><ellipse class="gr-lid" cx="72" cy="56" rx="15" ry="15" fill="#6c4cf5"/>
      <circle cx="40" cy="56" r="16" fill="none" stroke="#221b3a" stroke-width="3"/>
      <circle cx="72" cy="56" r="16" fill="none" stroke="#221b3a" stroke-width="3"/>
      <path d="M56 54 h0" stroke="#221b3a" stroke-width="3"/><path d="M53 55 q3 -3 6 0" stroke="#221b3a" stroke-width="3" fill="none"/>
    </g>
    <path d="M51 66 L56 72 L61 66z" fill="#ffb938"/>
    <ellipse class="gr-mouth" cx="56" cy="77" rx="6" ry="4" fill="#a3122b"/>
    <path d="M24 26 L56 14 L88 26 L56 38z" fill="#221b3a"/>
    <rect x="44" y="28" width="24" height="9" rx="2" fill="#221b3a"/>
    <path d="M86 26 v14" stroke="#ffb938" stroke-width="2.5"/><circle cx="86" cy="42" r="3.5" fill="#ffb938"/>
  </svg>`;

  const root = document.createElement("div");
  root.className = "gr-buddy";
  root.innerHTML = `
    <div class="gr-bubble" role="status" aria-live="polite"><span class="gr-heard"></span><span class="gr-text"></span></div>
    ${svg}
    <div class="gr-controls">
      <button class="gr-mic" type="button" aria-label="Включить микрофон">🎤</button>
      <button class="gr-kbd" type="button" aria-label="Написать вопрос">⌨</button>
    </div>
    <span class="gr-name">${CFG.name}</span>
    <form class="gr-type"><input type="text" placeholder="Например: как пишется вообще" aria-label="Вопрос помощнику"><button type="submit">→</button></form>`;
  document.body.appendChild(root);

  const $ = s => root.querySelector(s);
  const bubble = $(".gr-bubble"), textEl = $(".gr-text"), heardEl = $(".gr-heard"), mic = $(".gr-mic");
  const typeForm = $(".gr-type"), typeInput = typeForm.querySelector("input");

  /* ---------- bubble ---------- */
  let hideT;
  function show(text, heard, ms){
    textEl.textContent = text; heardEl.textContent = heard ? "«" + heard + "»" : "";
    bubble.classList.add("show");
    clearTimeout(hideT);
    if (ms) hideT = setTimeout(()=>bubble.classList.remove("show"), ms);
  }

  /* ---------- walking along the screen ---------- */
  let curTop = null, walkT, lastSay = 0;
  function walkTo(px){
    const vh = window.innerHeight, h = root.offsetHeight || 190;
    const top = Math.max(76, Math.min(vh - h - 12, px));
    if (curTop !== null && Math.abs(top - curTop) < 6) return;
    if (curTop !== null){
      root.classList.add("walking");
      clearTimeout(walkT); walkT = setTimeout(()=>root.classList.remove("walking"), 950);
    }
    curTop = top; root.style.top = top + "px";
  }
  function walkToEl(el){
    if (!el) return;
    const r = el.getBoundingClientRect();
    walkTo(r.top + Math.min(r.height / 2, 120) - 60);
  }
  let lastSection = null, scrollT;
  function follow(){
    const secs = [...document.querySelectorAll("[data-assistant]")];
    const vh = window.innerHeight;
    let best = null, bestScore = -1;
    secs.forEach(s=>{
      const r = s.getBoundingClientRect();
      const vis = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      if (vis > bestScore){ bestScore = vis; best = s; }
    });
    if (best){
      walkToEl(best);
      if (best !== lastSection){
        lastSection = best;
        if (!speaking && !recActive && Date.now() - lastSay > 9000 && document.readyState === "complete") show(best.dataset.assistant, "", 5000);
      }
    } else walkTo(vh * 0.55);
  }
  window.addEventListener("scroll", ()=>{ clearTimeout(scrollT); scrollT = setTimeout(follow, 120); }, {passive:true});
  window.addEventListener("resize", follow);

  /* eyes follow the cursor */
  const pupils = root.querySelectorAll(".gr-pupil");
  window.addEventListener("pointermove", e=>{
    const r = root.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width/2), dy = e.clientY - (r.top + 50);
    const d = Math.hypot(dx, dy) || 1;
    pupils.forEach((p,i)=>{ p.setAttribute("cx", (i ? 72 : 40) + dx / d * 4 * Math.min(1, d/120)); p.setAttribute("cy", 57 + dy / d * 4 * Math.min(1, d/120)); });
  }, {passive:true});

  /* ---------- speech synthesis ---------- */
  const synth = window.speechSynthesis;
  let voice = null, speaking = false;
  function pickVoice(){
    if (!synth) return;
    const vs = synth.getVoices(), base = CFG.lang.slice(0,2);
    voice = vs.find(v=>v.lang === CFG.lang && /google|milena|yandex|natural|online/i.test(v.name))
         || vs.find(v=>v.lang === CFG.lang) || vs.find(v=>v.lang && v.lang.startsWith(base)) || null;
  }
  if (synth){ pickVoice(); synth.onvoiceschanged = pickVoice; }

  function say(text, opts){
    opts = opts || {}; lastSay = Date.now();
    if (opts.point){
      const el = typeof opts.point === "string" ? document.querySelector(opts.point) : opts.point;
      if (el){ el.scrollIntoView({behavior:"smooth", block:"center"}); setTimeout(()=>walkToEl(el), 650); }
    }
    if (opts.mood === "happy"){ root.classList.remove("happy"); void root.offsetWidth; root.classList.add("happy"); setTimeout(()=>root.classList.remove("happy"), 1100); }
    show(text, opts.heard);
    return new Promise(resolve=>{
      const done = ()=>{ speaking = false; root.classList.remove("speaking");
        clearTimeout(hideT); hideT = setTimeout(()=>{ if(!speaking) bubble.classList.remove("show"); }, 6000);
        resolve(); if (listening) listenSoon(); };
      if (!synth){ setTimeout(done, Math.min(8000, 900 + text.length * 55)); return; }
      stopRec();
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = CFG.lang; if (voice) u.voice = voice; u.rate = 1; u.pitch = 1.15;
      u.onstart = ()=>{ speaking = true; root.classList.add("speaking"); };
      u.onend = done; u.onerror = done;
      speaking = true; root.classList.add("speaking");
      synth.speak(u);
      // Some browsers never fire onend — safety net
      setTimeout(()=>{ if (speaking && !synth.speaking) done(); }, 1500 + text.length * 90);
    });
  }

  /* ---------- speech recognition ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, recActive = false, listening = false, listenT;
  function stopRec(){ if (rec && recActive){ try{ rec.abort(); }catch(e){} recActive = false; } }
  function listenSoon(){ clearTimeout(listenT); listenT = setTimeout(listen, 350); }
  function listen(){
    if (!SR || !listening || speaking || recActive) return;
    rec = new SR();
    rec.lang = CFG.lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let final = "";
    rec.onstart = ()=>{ recActive = true; show("Слушаю… 👂"); };
    rec.onresult = e=>{
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++){
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t; else interim += t;
      }
      show("Слушаю… 👂", (final || interim).trim());
    };
    rec.onerror = e=>{
      recActive = false;
      if (e.error === "not-allowed" || e.error === "service-not-allowed"){
        setListening(false);
        say("Мне нужен доступ к микрофону. Разреши его в браузере или напиши вопрос на клавиатуре.");
        typeForm.classList.add("show");
      }
    };
    rec.onend = ()=>{
      recActive = false;
      if (final.trim()) handle(final.trim());
      else if (listening && !speaking) listenSoon();
    };
    try { rec.start(); } catch(e){ recActive = false; }
  }
  function setListening(on){
    listening = on;
    mic.classList.toggle("on", on);
    mic.textContent = on ? "■" : "🎤";
    mic.setAttribute("aria-label", on ? "Выключить микрофон" : "Включить микрофон");
  }

  /* ---------- understanding ---------- */
  const norm = s => s.toLowerCase().replace(/ё/g,"е").replace(/[.,!?;:«»"]/g," ").replace(/\s+/g," ").trim();
  async function handle(text){
    const t = norm(text);
    if (/^(стоп|хватит|пока|выключи|замолчи|до свидания)/.test(t)){
      setListening(false); stopRec();
      return say("Хорошо, выключаю микрофон. Пока! Нажми на меня, если понадоблюсь.", {heard:text});
    }
    for (const c of (window.GRAMOTEY_COMMANDS || [])){
      const m = t.match(c.re);
      if (!m) continue;
      let r;
      try { r = c.run(m, text); } catch(e){ console.error(e); continue; }
      if (r == null){ if (listening) listenSoon(); return; }
      if (typeof r === "string") r = {text:r};
      return say(r.text, Object.assign({heard:text}, r));
    }
    return say(CFG.fallback, {heard:text});
  }

  /* ---------- public API ---------- */
  async function start(){
    if (listening) return;
    setListening(true);
    if (!SR){
      typeForm.classList.add("show");
      await say(CFG.greeting + " Твой браузер не распознаёт голос, поэтому напиши вопрос в поле рядом.", {mood:"happy"});
      setListening(false);
      typeInput.focus();
      return;
    }
    // ask for mic permission right away (click = user gesture)
    try { if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia){
      const s = await navigator.mediaDevices.getUserMedia({audio:true}); s.getTracks().forEach(t=>t.stop()); } }
    catch(e){
      setListening(false); typeForm.classList.add("show");
      return say("Привет! Я " + CFG.name + ". Микрофон не включился — разреши доступ в браузере или напиши вопрос.", {mood:"happy"});
    }
    say(CFG.greeting, {mood:"happy"});
  }
  function stop(){ setListening(false); stopRec(); clearTimeout(listenT); if (synth) synth.cancel(); show("Микрофон выключен. Нажми 🎤, чтобы поговорить.", "", 3500); }

  mic.addEventListener("click", ()=> listening ? stop() : start());
  $(".gr-body").addEventListener("click", ()=> listening ? null : start());
  $(".gr-kbd").addEventListener("click", ()=>{ typeForm.classList.toggle("show"); if (typeForm.classList.contains("show")) typeInput.focus(); });
  typeForm.addEventListener("submit", e=>{ e.preventDefault(); const v = typeInput.value.trim(); if (!v) return; typeInput.value = ""; handle(v); });

  window.Gramotey = { start, stop, say, handle, walkTo:walkToEl, get listening(){ return listening; } };

  window.addEventListener("load", ()=>{
    follow();
    setTimeout(()=>{ if (!speaking && !listening) show("Привет! Я " + CFG.name + ". Нажми на 🎤 — и поговорим!", "", 6000); }, 900);
  });
  follow();
})();
