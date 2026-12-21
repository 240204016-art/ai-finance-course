/*
 * Грамотей — голосовой помощник (мультяшный мальчик), который «ходит» рядом по краю экрана.
 * Подключение на любой сайт:  <script src="assistant.js"></script>
 * Настройки (необязательно, ДО подключения):
 *   window.GRAMOTEY_CONFIG = { name:"Грамотей", greeting:"Привет! Я Грамотей, помогу тебе в этом!", lang:"ru-RU" };
 *   window.GRAMOTEY_COMMANDS = [ { re:/словар/, run(match, text){ return "ответ" } } ];
 * Секции с атрибутом data-assistant="подсказка" — помощник подходит к ним при прокрутке.
 */
(function(){
  const CFG = Object.assign({
    name: "Грамотей",
    greeting: "Привет! Я Грамотей, помогу тебе в этом! Не бойся ошибаться — вместе у нас всё получится.",
    lang: "ru-RU",
    fallback: "Сейчас я не могу связаться с ИИ, но кое-что знаю сам! Спроси, например: как пишется «вообще», расскажи правило про тся или начать тест."
  }, window.GRAMOTEY_CONFIG || {});

  /* ---------- styles ---------- */
  const css = `
  .gr-buddy{position:fixed;right:18px;top:60vh;z-index:9999;width:132px;display:flex;flex-direction:column;align-items:center;
    transition:top .9s cubic-bezier(.45,.05,.3,1),right .9s cubic-bezier(.45,.05,.3,1);font-family:"PT Serif",Georgia,serif;pointer-events:none}
  .gr-buddy *{box-sizing:border-box}
  .gr-body{width:112px;height:128px;pointer-events:auto;cursor:pointer;animation:gr-idle 3s ease-in-out infinite;filter:drop-shadow(0 10px 14px rgba(60,20,10,.28))}
  .gr-buddy.walking .gr-body{animation:gr-bounce .32s ease-in-out infinite}
  .gr-buddy.walking .gr-foot-l{animation:gr-step .32s ease-in-out infinite}
  .gr-buddy.walking .gr-foot-r{animation:gr-step .32s ease-in-out infinite reverse}
  .gr-buddy.walking .gr-wing-l{animation:gr-wave .32s ease-in-out infinite}
  .gr-buddy.walking .gr-wing-r{animation:gr-wave .32s ease-in-out infinite reverse}
  .gr-buddy.happy .gr-body{animation:gr-jump .5s ease 2}
  .gr-mouth{transform-origin:56px 61px;transform:scaleY(0);transition:transform .08s}
  .gr-buddy.speaking .gr-smile{opacity:0}
  .gr-buddy.speaking .gr-mouth{animation:gr-talk .22s ease-in-out infinite alternate}
  .gr-lid{transform-origin:center;transform:scaleY(0);animation:gr-blink 4.5s infinite}
  .gr-wing-l{transform-origin:28px 76px}.gr-wing-r{transform-origin:84px 76px}
  .gr-buddy.speaking .gr-wing-r{animation:gr-wave .6s ease-in-out infinite}
  .gr-foot-l,.gr-foot-r{transform-origin:center top;transform-box:fill-box}
  @keyframes gr-idle{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-5px) rotate(-1.5deg)}}
  @keyframes gr-bounce{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-8px) rotate(4deg)}}
  @keyframes gr-jump{0%,100%{transform:translateY(0)}40%{transform:translateY(-22px) scale(1.04)}}
  @keyframes gr-step{0%,100%{transform:translateY(0) rotate(-14deg)}50%{transform:translateY(-4px) rotate(14deg)}}
  @keyframes gr-wave{0%,100%{transform:rotate(0)}50%{transform:rotate(-22deg)}}
  @keyframes gr-talk{from{transform:scaleY(.3)}to{transform:scaleY(1)}}
  @keyframes gr-blink{0%,92%,100%{transform:scaleY(0)}95%{transform:scaleY(1)}}
  .gr-bubble{pointer-events:auto;position:absolute;right:118px;top:6px;width:max-content;max-width:min(300px,calc(100vw - 170px));background:#fff;color:#2b1d14;
    border:2px solid #e2d3b3;border-radius:18px 18px 4px 18px;padding:11px 14px;font-size:15.5px;line-height:1.4;font-weight:600;
    box-shadow:0 10px 30px -12px rgba(60,20,10,.4);opacity:0;transform:translateX(10px) scale(.96);transform-origin:right top;transition:opacity .25s,transform .25s}
  .gr-bubble.show{opacity:1;transform:none}
  .gr-bubble .gr-heard{display:block;color:#7a1c26;font-size:13.5px;margin-bottom:4px;font-weight:800}
  .gr-bubble .gr-heard:empty{display:none}
  .gr-controls{pointer-events:auto;display:flex;gap:6px;margin-top:-4px}
  .gr-mic,.gr-kbd{border:0;cursor:pointer;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-size:20px;
    background:#7a1c26;color:#fff;box-shadow:0 6px 16px -6px rgba(92,17,27,.7);transition:transform .15s,background .15s}
  .gr-kbd{width:36px;height:36px;font-size:15px;background:#fff;color:#7a1c26;border:2px solid #e2d3b3;box-shadow:none;align-self:center}
  .gr-mic:hover,.gr-kbd:hover{transform:scale(1.08)}
  .gr-mic.on{background:#c39a45;animation:gr-pulse 1.4s infinite}
  @keyframes gr-pulse{0%{box-shadow:0 0 0 0 rgba(195,154,69,.55)}100%{box-shadow:0 0 0 16px rgba(195,154,69,0)}}
  .gr-type{pointer-events:auto;display:none;margin-top:8px;position:absolute;right:118px;bottom:0;width:250px}
  .gr-type.show{display:flex}
  .gr-type input{flex:1;min-width:0;font:inherit;font-size:15px;padding:9px 12px;border-radius:12px 0 0 12px;border:2px solid #e2d3b3;border-right:0;outline:none}
  .gr-type button{font:inherit;font-weight:800;border:0;border-radius:0 12px 12px 0;background:#7a1c26;color:#fff;padding:0 12px;cursor:pointer}
  .gr-name{pointer-events:none;font-size:12px;font-weight:900;color:#5c111b;background:#f3e6c8;border-radius:99px;padding:1px 9px;margin-top:4px}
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
    <!-- legs + shoes -->
    <rect x="42" y="100" width="11" height="16" rx="4" fill="#2f3a56"/><rect x="59" y="100" width="11" height="16" rx="4" fill="#2f3a56"/>
    <g class="gr-foot-l"><ellipse cx="46" cy="118" rx="9" ry="5" fill="#3b2418"/></g>
    <g class="gr-foot-r"><ellipse cx="66" cy="118" rx="9" ry="5" fill="#3b2418"/></g>
    <!-- arms -->
    <g class="gr-wing-l"><rect x="22" y="74" width="12" height="26" rx="6" fill="#7a1c26"/><circle cx="28" cy="101" r="5.5" fill="#f6cfa8"/>
      <rect x="14" y="94" width="18" height="14" rx="2" fill="#1f4b37" transform="rotate(-12 23 101)"/><rect x="16" y="96" width="2" height="10" fill="#c39a45" transform="rotate(-12 23 101)"/></g>
    <g class="gr-wing-r"><rect x="78" y="74" width="12" height="26" rx="6" fill="#7a1c26"/><circle cx="84" cy="101" r="5.5" fill="#f6cfa8"/></g>
    <!-- body: sweater with collar -->
    <path d="M34 80 Q34 70 46 70 H66 Q78 70 78 80 V104 H34z" fill="#7a1c26"/>
    <path d="M47 70 L56 80 L65 70z" fill="#fff"/><path d="M54 78 L56 92 L58 78z" fill="#c39a45"/>
    <circle cx="56" cy="96" r="1.6" fill="#c39a45"/>
    <!-- neck + head -->
    <rect x="51" y="62" width="10" height="10" fill="#f0c39a"/>
    <circle cx="25" cy="46" r="6" fill="#f6cfa8"/><circle cx="87" cy="46" r="6" fill="#f6cfa8"/>
    <circle cx="56" cy="42" r="30" fill="#f6cfa8"/>
    <!-- hair -->
    <path d="M26 40 C24 16 44 8 58 10 C74 10 90 20 86 40 C80 30 70 24 58 26 C50 22 40 24 34 32 C31 36 28 38 26 40z" fill="#5a3420"/>
    <path d="M52 12 C50 4 58 2 62 6 C58 6 56 9 56 12z" fill="#5a3420"/>
    <!-- eyes -->
    <g class="gr-eyes">
      <ellipse cx="46" cy="45" rx="6.5" ry="7.5" fill="#fff"/><ellipse cx="66" cy="45" rx="6.5" ry="7.5" fill="#fff"/>
      <circle class="gr-pupil" cx="46" cy="46" r="4" fill="#2b1d14"/><circle class="gr-pupil" cx="66" cy="46" r="4" fill="#2b1d14"/>
      <circle cx="47.5" cy="44" r="1.4" fill="#fff"/><circle cx="67.5" cy="44" r="1.4" fill="#fff"/>
      <ellipse class="gr-lid" cx="46" cy="45" rx="7.5" ry="8.5" fill="#f6cfa8"/><ellipse class="gr-lid" cx="66" cy="45" rx="7.5" ry="8.5" fill="#f6cfa8"/>
      <circle cx="46" cy="45" r="10" fill="none" stroke="#2b1d14" stroke-width="2"/><circle cx="66" cy="45" r="10" fill="none" stroke="#2b1d14" stroke-width="2"/>
      <path d="M53.5 44 q2.5 -2 5 0" stroke="#2b1d14" stroke-width="2" fill="none"/>
      <path d="M38 32 q7 -4 13 0 M61 32 q7 -4 13 0" stroke="#5a3420" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </g>
    <ellipse cx="38" cy="57" rx="5" ry="3" fill="#f29a8f" opacity=".55"/><ellipse cx="74" cy="57" rx="5" ry="3" fill="#f29a8f" opacity=".55"/>
    <path d="M54 52 q2 3 4 0" stroke="#d99a72" stroke-width="1.6" fill="none"/>
    <path d="M49 58 Q56 65 63 58" stroke="#8a2b2b" stroke-width="2" fill="none" stroke-linecap="round" class="gr-smile"/>
    <ellipse class="gr-mouth" cx="56" cy="61" rx="5" ry="4" fill="#8a2b2b"/>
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
    pupils.forEach((p,i)=>{ p.setAttribute("cx", (i ? 66 : 46) + dx / d * 2.5 * Math.min(1, d/120)); p.setAttribute("cy", 46 + dy / d * 2.5 * Math.min(1, d/120)); });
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
      if (el && window.GRAMOTEY_REVEAL) window.GRAMOTEY_REVEAL(el);
      if (el){ el.scrollIntoView({behavior:"smooth", block:"center"}); setTimeout(()=>walkToEl(el), 650); }
    }
    if (opts.mood === "happy"){ root.classList.remove("happy"); void root.offsetWidth; root.classList.add("happy"); setTimeout(()=>root.classList.remove("happy"), 1100); }
    show(opts.bubble || text, opts.bubble ? "" : opts.heard);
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
  /* Local commands first (actions), then AI (window.GRAMOTEY_AI), then soft local answers.
     Resolves to {text, point, mood} or null (command already did its job). */
  function matchLocal(text){
    const t = norm(text);
    for (const c of (window.GRAMOTEY_COMMANDS || [])){
      const m = t.match(c.re);
      if (!m) continue;
      let r;
      try { r = c.run(m, text); } catch(e){ console.error(e); continue; }
      if (r == null) return {done:true};
      if (typeof r === "string") r = {text:r};
      if (c.soft) r.soft = true;
      return r;
    }
    return null;
  }
  async function respond(text, onThinking){
    const local = matchLocal(text);
    if (local && local.done) return null;
    if (local && !local.soft) return local;
    if (window.GRAMOTEY_AI){
      try {
        if (onThinking) onThinking();
        const a = await window.GRAMOTEY_AI(text);
        if (a) return {text:a, ai:true};
      } catch(e){ console.warn("AI:", e); }
    }
    return (local && local.text) ? local : {text:CFG.fallback};
  }
  const plain = s => String(s).replace(/\*+|__|`|#+\s/g, "").replace(/^\s*[-*•]\s+/gm, "");

  async function handle(text){
    const t = norm(text);
    if (/^(стоп|хватит|пока|выключи|замолчи|до свидания)/.test(t)){
      setListening(false); stopRec();
      return say("Хорошо, выключаю микрофон. Пока! Нажми на меня, если понадоблюсь.", {heard:text});
    }
    stopRec();
    const r = await respond(text, ()=>show("Думаю… 🤔", text));
    if (!r){ if (listening) listenSoon(); return; }
    return say(plain(r.text), Object.assign({heard:text}, r));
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

  window.Gramotey = { start, stop, say, handle, respond, plain, walkTo:walkToEl, get listening(){ return listening; } };

  window.addEventListener("load", ()=>{
    follow();
    setTimeout(()=>{ if (!speaking && !listening) show("Привет! Я " + CFG.name + ". Нажми на 🎤 — и поговорим!", "", 6000); }, 900);
  });
  follow();
})();
