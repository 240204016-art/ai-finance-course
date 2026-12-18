/* Сызбалар (SVG). Барлық жазу қазақша, сурет сыртқы файлсыз. */
window.FIGURES = {

  plant: `<svg viewBox="0 0 520 330" role="img" aria-label="Фотосинтез сызбасы: күн жарығы, тамырдан су, ауадан көмірқышқыл газы жапыраққа келеді, глюкоза мен оттек түзіледі">
  <defs>
    <marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker>
  </defs>
  <rect x="0" y="262" width="520" height="68" fill="#e9dcc7"/>
  <circle cx="70" cy="62" r="34" fill="#f8c23a"/>
  <g stroke="#f8c23a" stroke-width="4" stroke-linecap="round">
    <path d="M70 12v-8M70 120v-8M20 62h-8M128 62h-8M35 27l-6-6M111 103l-6-6M105 27l6-6M35 97l-6 6"/>
  </g>
  <path d="M260 262 C258 210 262 170 258 120" stroke="#3f7d3a" stroke-width="8" fill="none"/>
  <path d="M258 170 C210 150 180 110 196 78 C236 92 258 128 258 170z" fill="#4caf50" stroke="#2e7d32" stroke-width="2"/>
  <path d="M259 140 C300 120 336 86 330 52 C292 62 262 98 259 140z" fill="#5cbf60" stroke="#2e7d32" stroke-width="2"/>
  <path d="M258 262 c-20 20 -40 26 -64 30 M258 262 c10 26 30 40 60 46 M258 262 v50" stroke="#8d6e63" stroke-width="4" fill="none"/>
  <g color="#e0a800"><path d="M110 80 L190 112" stroke="#e0a800" stroke-width="3" stroke-dasharray="7 5" marker-end="url(#ar)"/></g>
  <text x="96" y="128" class="fl" fill="#9a6b00">☀️ жарық</text>
  <g color="#1e88e5"><path d="M300 300 C330 250 330 200 300 170" stroke="#1e88e5" stroke-width="3" fill="none" marker-end="url(#ar)"/></g>
  <text x="330" y="292" class="fl" fill="#1565c0">💧 су (H₂O) тамырдан</text>
  <g color="#607d8b"><path d="M470 120 L345 100" stroke="#607d8b" stroke-width="3" marker-end="url(#ar)"/></g>
  <text x="372" y="140" class="fl" fill="#455a64">💨 CO₂ ауадан</text>
  <g color="#43a047"><path d="M200 70 L130 200" stroke="#43a047" stroke-width="3" marker-end="url(#ar)"/></g>
  <text x="22" y="226" class="fl" fill="#2e7d32">🫁 O₂ ауаға</text>
  <rect x="352" y="22" width="156" height="44" rx="10" fill="#fff" stroke="#c8b98f"/>
  <text x="430" y="50" text-anchor="middle" class="fl" fill="#6d4c41">🍬 глюкоза түзіледі</text>
  <text x="150" y="160" class="fs" fill="#2e7d32">жапырақ →</text>
</svg>`,

  leaf: `<svg viewBox="0 0 560 300" role="img" aria-label="Жапырақтың көлденең кесіндісі: эпидермис, бағаналы ұлпа, борпылдақ ұлпа, лептесік, жүйке">
  <rect x="40" y="30" width="330" height="20" fill="#e3f2fd" stroke="#90a4ae"/>
  <g fill="#81c784" stroke="#388e3c">${Array.from({length:11},(_,i)=>`<rect x="${44+i*30}" y="54" width="24" height="70" rx="10"/>`).join('')}</g>
  <g fill="#2e7d32">${Array.from({length:11},(_,i)=>`<circle cx="${56+i*30}" cy="${70+(i%2)*18}" r="3"/><circle cx="${52+i*30}" cy="${100}" r="3"/><circle cx="${60+i*30}" cy="${112-(i%2)*24}" r="3"/>`).join('')}</g>
  <g fill="#c5e1a5" stroke="#7cb342">${[[70,150],[120,165],[170,148],[225,170],[285,152],[335,168],[95,195],[200,200],[310,198]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="24" ry="16"/>`).join('')}</g>
  <circle cx="250" cy="196" r="20" fill="#ffe0b2" stroke="#e65100"/>
  <rect x="40" y="222" width="150" height="20" fill="#e3f2fd" stroke="#90a4ae"/>
  <rect x="222" y="222" width="148" height="20" fill="#e3f2fd" stroke="#90a4ae"/>
  <path d="M190 222 q16 20 32 0" fill="#a5d6a7" stroke="#388e3c"/>
  <path d="M190 242 q16 -20 32 0" fill="#a5d6a7" stroke="#388e3c"/>
  <path d="M206 290 L206 250" stroke="#607d8b" stroke-width="3"/><path d="M200 258 L206 246 L212 258z" fill="#607d8b"/>
  <text x="216" y="290" class="fs" fill="#455a64">CO₂ кіреді, O₂ шығады</text>
  <g class="fs" fill="#263238">
    <path d="M370 40 H392" stroke="#90a4ae"/><text x="396" y="44">жоғарғы эпидермис</text>
    <path d="M370 90 H392" stroke="#388e3c"/><text x="396" y="94">бағаналы ұлпа</text>
    <path d="M370 168 H392" stroke="#7cb342"/><text x="396" y="172">борпылдақ ұлпа</text>
    <path d="M270 196 C330 210 360 206 392 204" stroke="#e65100" fill="none"/><text x="396" y="208">жүйке (өткізгіш шоқ)</text>
    <path d="M370 232 H392" stroke="#90a4ae"/><text x="396" y="236">төменгі эпидермис</text>
    <text x="150" y="268">лептесік</text>
  </g>
</svg>`,

  chloro: `<svg viewBox="0 0 560 300" role="img" aria-label="Хлоропласт: тилакоидтарда жарық фазасы, стромада Кальвин циклі">
  <ellipse cx="220" cy="150" rx="200" ry="112" fill="#dcedc8" stroke="#558b2f" stroke-width="4"/>
  <ellipse cx="220" cy="150" rx="188" ry="100" fill="#f1f8e9" stroke="#7cb342" stroke-width="2"/>
  <g fill="#66bb6a" stroke="#2e7d32">${[[90,110],[150,170],[210,105],[270,175],[320,115]].map(([x,y])=>Array.from({length:5},(_,k)=>`<rect x="${x}" y="${y+k*10}" width="44" height="8" rx="4"/>`).join('')).join('')}</g>
  <path d="M134 130 H150 M194 182 H210 M254 128 H270 M314 190 H320" stroke="#2e7d32" stroke-width="3"/>
  <circle cx="190" cy="78" r="26" fill="none" stroke="#f9a825" stroke-width="3" stroke-dasharray="6 4"/>
  <text x="190" y="83" text-anchor="middle" class="fs" fill="#8d6e00">Кальвин</text>
  <g class="fs" fill="#263238">
    <path d="M354 135 L440 70" stroke="#2e7d32"/><text x="444" y="66">тилакоид</text><text x="444" y="82">(грана)</text>
    <text x="444" y="98" fill="#2e7d32">жарық фазасы</text>
    <path d="M300 230 L440 250" stroke="#7cb342"/><text x="444" y="246">строма</text>
    <text x="444" y="262" fill="#8d6e00">Кальвин циклі</text>
  </g>
  <g class="fs" fill="#1565c0"><text x="40" y="290">H₂O → O₂ + АТФ, НАДФ·Н   │   CO₂ + АТФ, НАДФ·Н → глюкоза</text></g>
</svg>`,

  graph: `<svg viewBox="0 0 520 300" role="img" aria-label="Фотосинтез жылдамдығының жарық қарқындылығына тәуелділігі: CO₂ 0,04 пайыз кезінде қисық B нүктесінен кейін тұрақтанады, CO₂ 0,1 пайыз кезінде жоғарырақ деңгейде тұрақтанады">
  <path d="M60 250 H490 M60 250 V30" stroke="#37474f" stroke-width="2"/>
  <path d="M484 244 L496 250 L484 256z M54 36 L60 24 L66 36z" fill="#37474f"/>
  <g stroke="#e0e0e0">${[90,130,170,210].map(y=>`<path d="M60 ${y} H480"/>`).join('')}</g>
  <path d="M60 250 C120 190 170 120 230 105 C270 98 330 98 480 98" stroke="#1e88e5" stroke-width="4" fill="none"/>
  <path d="M60 250 C110 200 150 160 200 160 C240 158 300 158 480 158" stroke="#e53935" stroke-width="4" fill="none"/>
  <circle cx="125" cy="196" r="6" fill="#e53935"/><text x="108" y="222" class="fs" font-weight="700">A</text>
  <circle cx="215" cy="159" r="6" fill="#e53935"/><text x="210" y="186" class="fs" font-weight="700">B</text>
  <text x="300" y="90" class="fs" fill="#1565c0">CO₂ = 0,1%</text>
  <text x="300" y="150" class="fs" fill="#c62828">CO₂ = 0,04%</text>
  <text x="275" y="284" text-anchor="middle" class="fs">жарық қарқындылығы →</text>
  <text x="22" y="140" class="fs" transform="rotate(-90 22 140)" text-anchor="middle">фотосинтез жылдамдығы →</text>
</svg>`
};
