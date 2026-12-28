'use strict';
// Portada, carga del juego, nombre y clasificación. Godot habla con window.huida.
(() => {
  const API = ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '8445' ? 'http://127.0.0.1:3190' : 'https://huida.pmalave.com';
  const JUEGO = 'https://timscram.com/';
  const $ = (id) => document.getElementById(id);
  const canvas = $('canvas'), portada = $('portada'), tabla = $('tabla'), jugar = $('jugar'), aviso = $('aviso');
  const leer = (k, d) => { try { return JSON.parse(localStorage.getItem('huida.' + k)) ?? d; } catch { return d; } };
  const poner = (k, v) => { try { localStorage.setItem('huida.' + k, JSON.stringify(v)); } catch { /* modo privado */ } };
  // La diaria cambia para todos a la vez, con la hora universal. En la clasificación su número es la fecha.
  const hoyU = () => +new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const clave = (p) => (p === 5 ? hoyU() : p);
  const modo = (p) => (p > 99 ? 5 : p);
  // La 4 es la infinita desde antes de haber cuarta pantalla con meta: esa es la 6.
  const NIVELES = { 1: 'Temple', 2: 'Labyrinth', 3: 'Station', 6: 'Last Day' }, sinMeta = (p) => !NIVELES[p];
  const cifra = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
  // Marcas traídas de la dirección antigua. Solo si aquí no hay nada, y solo lo que se reconoce.
  if (location.hash.startsWith('#m=')) {
    try {
      const m = JSON.parse(decodeURIComponent(location.hash.slice(3)));
      if (!leer('jugador', '') && /^"[0-9a-f]{32}"$/.test(m.jugador)) {
        for (const [k, v] of Object.entries(m)) if (/^(jugador|nombre|dia|primero|nocontar|marca([1-46]|\d{8}))$/.test(k) && typeof v === 'string' && v.length < 600) { JSON.parse(v); localStorage.setItem('huida.' + k, v); }
      }
    } catch { /* enlace roto: se empieza de cero */ }
    history.replaceState(null, '', location.pathname + location.search);
  }
  let jugador = leer('jugador', '');
  if (!/^[0-9a-f]{32}$/.test(jugador)) {
    jugador = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    poner('jugador', jugador);
  }
  let pausar = null, desdePortada = true, actual = 1, ficha = '', vez = 0;

  async function pedir(ruta, datos) {
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 9000);
    try {
      const r = await fetch(API + ruta, { signal: corte.signal, ...(datos && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(d.error || 'The leaderboard is not answering. Try again later.'), { rechazo: r.status === 400 });
      return d;
    } catch (e) {
      throw e.rechazo !== undefined ? e : new Error('No connection to the leaderboard. Your best is saved here.');
    } finally { clearTimeout(reloj); }
  }
  const contar = (n) => { if (n > 0) { $('jugadores').textContent = n === 1 ? '1 player so far' : `${cifra(n)} players so far`; $('jugadores').hidden = false; } };
  const pedirFicha = () => pedir('/partida').then((d) => { ficha = d.ficha; contar(d.jugadores); }).catch(() => {});
  pedirFicha();

  // Visitas: cada paso suma uno por navegador y día. No se envía quién es, solo de dónde viene y si es un móvil.
  // Abrir una vez con ?yo deja de contar ese navegador.
  const busca = new URLSearchParams(location.search);
  if (busca.has('yo')) poner('nocontar', true);
  const SITIOS = { directo: /^$/, friend: /^$/, x: /^(t\.co|(.+\.)?(x|twitter)\.com)$/, google: /(^|\.)google\./, github: /(^|\.)github\.com$/, instagram: /(^|\.)instagram\.com$/, facebook: /(^|\.)facebook\.com$/, whatsapp: /(^|\.)whatsapp\.com$/, linkedin: /(^|\.)(linkedin\.com|lnkd\.in)$/, reddit: /(^|\.)reddit\.com$/, itch: /(^|\.)itch\.(io|zone)$/ };
  const origen = (() => {
    if (SITIOS.itch.test(location.hostname)) return 'itch';  // jugado dentro de itch.io
    if (Object.hasOwn(SITIOS, busca.get('de') || '')) return busca.get('de');
    let h = ''; try { h = new URL(document.referrer).hostname; } catch { /* sin procedencia */ }
    if (!h || h === location.hostname) return 'directo';
    return Object.keys(SITIOS).find((k) => SITIOS[k].test(h)) || 'otro';
  })();
  const pasos = new Set();
  const movil = () => matchMedia('(hover:none) and (pointer:coarse)').matches;
  function paso(que, porSesion = false) {
    if (pasos.has(que) || leer('nocontar', false)) return;
    pasos.add(que);
    if (porSesion) { pedir('/visita', { que, de: origen, movil: movil() }).catch(() => {}); return; }
    const hoy = new Date().toDateString(), d = leer('dia', {}), hechos = d.hoy === hoy ? d.hechos : [];
    if (hechos.includes(que)) return;
    poner('dia', { hoy, hechos: [...hechos, que] });
    pedir('/visita', { que, de: origen, movil: movil() }).catch(() => {});
  }
  paso('visita');
  // ¿Vuelve otro día? Se calcula aquí con la fecha de la primera vez; al servidor solo va una suma.
  const diaN = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5), primero = leer('primero', 0);
  if (!primero) poner('primero', diaN);
  else if (diaN - primero === 1) paso('vuelve1');
  else if (diaN - primero > 1) paso('vuelve');
  // Las marcas diarias de otros días ya no sirven.
  try { Object.keys(localStorage).filter((k) => /^huida\.marca\d{8}$/.test(k) && k !== 'huida.marca' + hoyU()).forEach((k) => localStorage.removeItem(k)); } catch { /* modo privado */ }
  let partidas = 0;
  function terminada(m) {
    partidas++;
    if ([1, 2, 3, 5, 10, 20, 50].includes(partidas)) paso('s' + partidas, true);
    paso('pantalla' + modo(m.pantalla)); if (m.meta) paso('meta' + m.pantalla);
    if (!leer('nocontar', false)) pedir('/carrera', { modo: modo(m.pantalla), segundos: m.tiempo, metros: m.metros, movil: movil() }).catch(() => {});
  }

  // Se guarda aquí la mejor marca y se envía cuando hay nombre.
  async function enviar(p) {
    const m = leer('marca' + p, null), nombre = leer('nombre', '');
    if (!m || m.enviada || !nombre) return null;
    const d = await pedir('/puntos', { ...m, ficha: m.ficha || ficha, jugador, nombre });
    const ahora = leer('marca' + p, null);
    if (ahora && ahora.puntos === m.puntos) poner('marca' + p, { ...ahora, enviada: true });
    return d;
  }

  function pintar(d) {
    const lista = $('lista');
    lista.replaceChildren(...d.filas.map((f, i) => {
      const li = document.createElement('li');
      if (f.yo) li.className = 'yo';
      for (const t of [i + 1, f.nombre + (f.meta ? ' 🏁' : ''), cifra(f.puntos)]) { const s = document.createElement('span'); s.textContent = t; li.append(s); }
      if (sinMeta(actual) && f.metros) { const s = document.createElement('small'); s.textContent = cifra(f.metros) + ' m'; li.children[1].append(s); }
      return li;
    }));
    aviso.textContent = d.puesto ? `You are #${d.puesto} of ${d.total}` : d.total ? '' : 'Nobody yet. Be the first!';
  }

  async function mostrar(p) {
    actual = p; const esta = ++vez;
    document.querySelectorAll('.pestanas button').forEach((b) => b.classList.toggle('activa', +b.dataset.p === modo(p)));
    const m = leer('marca' + p, null), nombre = leer('nombre', '');
    $('ficha').hidden = !m || !!nombre;
    $('compartir').hidden = !m;
    if (m) $('logro').textContent = sinMeta(m.pantalla) ? `${cifra(m.metros)} m, ${cifra(m.puntos)} points` : `You scored ${cifra(m.puntos)} points`;
    $('lista').replaceChildren(); aviso.textContent = 'Loading…';
    let pega = '';
    try {
      let d = null;
      try { d = await enviar(p); } catch (e) { if (!e.rechazo) throw e; pega = e.message; }
      d = d || await pedir(`/top?pantalla=${p}&jugador=${jugador}`);
      if (esta === vez) { pintar(d); if (pega) aviso.textContent = pega; }
    } catch (e) { if (esta === vez) aviso.textContent = e.message; }
  }

  function abrir(p) { tabla.hidden = false; if (pausar) pausar(true); mostrar(p); }
  function volver() { tabla.hidden = true; if (!desdePortada) { canvas.focus(); if (pausar) pausar(false); } }
  // Cada nivel a partir del segundo va en su paquete y se baja mientras se juega el anterior.
  let paquete = '', motor = null, siguiente = 1;
  const bajadas = {};
  // Con mala cobertura una descarga puede quedarse colgada: 8 s sin recibir nada y se corta.
  async function descargar(url) {
    const corte = new AbortController(); let reloj;
    const vigilar = () => { clearTimeout(reloj); reloj = setTimeout(() => corte.abort(), 8000); };
    try {
      vigilar();
      const r = await fetch(url, { signal: corte.signal });
      if (!r.ok) throw new Error(r.status);
      const trozos = [], lector = r.body.getReader(); let total = 0;
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        vigilar(); trozos.push(value); total += value.length;
      }
      const todo = new Uint8Array(total); let i = 0;
      for (const t of trozos) { todo.set(t, i); i += t.length; }
      return todo.buffer;
    } finally { clearTimeout(reloj); }
  }
  const bajar = (n) => (bajadas[n] ??= (async () => {
    for (let i = 0; ; i++) {
      try {
        return await descargar(`${paquete}-${n + 1}.pck?v=${window.VERSION}`);
      } catch (e) {
        if (i === 2) { delete bajadas[n]; throw e; }
        await new Promise((s) => setTimeout(s, 1000));
      }
    }
  })());
  const adelantar = (n) => { if (n >= 1 && n <= 3) bajar(n).catch(() => {}); };
  function empezar(cual) {
    desdePortada = false; portada.hidden = true; canvas.focus();
    if (pausar) pausar(false, cual);
    if (cual === null) adelantar(siguiente);
    paso('juega'); pedir('/jugar', { jugador }).then((d) => contar(d.jugadores)).catch(() => {});
  }

  const frase = (m) => m.meta ? `I beat the ${NIVELES[m.pantalla]} in Timscram with ${cifra(m.puntos)} points. Beat me:`
    : `I made it ${cifra(m.metros)} m in ${m.pantalla > 99 ? "today's Timscram daily run" : 'Timscram'}. Beat me:`;
  async function compartir(m, boton) {
    const texto = frase(m), url = JUEGO + '?de=friend', antes = boton.textContent;
    paso('comparte');
    if (movil() && navigator.share) { try { await navigator.share({ text: texto, url }); } catch { /* lo ha cerrado */ } return; }
    try { await navigator.clipboard.writeText(texto + ' ' + url); boton.textContent = 'Copied!'; }
    catch { window.open('https://x.com/intent/post?text=' + encodeURIComponent(texto) + '&url=' + encodeURIComponent(url), '_blank', 'noopener'); }
    setTimeout(() => { boton.textContent = antes; }, 1600);
  }

  $('ficha').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = $('nombre').value.trim(), p = actual;
    if (nombre.length < 2) { aviso.textContent = 'Name: 2 to 14 letters or numbers'; return; }
    const antes = leer('nombre', ''); poner('nombre', nombre); aviso.textContent = 'Submitting…';
    try { const d = await enviar(p); $('nombre').blur(); $('ficha').hidden = true; if (d) pintar(d); }
    catch (err) { poner('nombre', antes); aviso.textContent = err.message; }
  });
  document.querySelectorAll('.pestanas button').forEach((b) => b.addEventListener('click', () => mostrar(clave(+b.dataset.p))));
  $('volver').addEventListener('click', volver);
  $('ver').addEventListener('click', () => abrir(1));
  let ultima = null;
  $('compartir').addEventListener('click', () => { const m = leer('marca' + actual, null); if (m) compartir(m, $('compartir')); });
  $('reto').addEventListener('click', () => { if (ultima) compartir(ultima, $('reto')); canvas.focus(); });
  jugar.addEventListener('click', () => empezar(null));
  $('infinito').addEventListener('click', () => empezar(4));
  $('diario').addEventListener('click', () => empezar(5));

  window.huida = {
    // Godot pide un nivel (1 es el segundo) y se le contesta dónde lo tiene, o vacío si no hay red.
    traer(n, listo) {
      bajar(n).then((datos) => {
        const ruta = `/nivel${n + 1}.pck`;
        motor.copyToFS(ruta, datos);
        bajadas[n] = Promise.resolve(null); siguiente = n + 1;
        listo(ruta);
        if (!desdePortada) adelantar(siguiente);
      }).catch(() => listo(''));
    },
    conectar(f) {
      pausar = f; f(true); paso('carga');
      jugar.disabled = false; $('diario').disabled = false; $('infinito').disabled = false; jugar.textContent = 'Play'; document.querySelector('.carga').classList.add('lista');
    },
    abrir,
    muerte(texto) {
      const m = JSON.parse(texto); ultima = m; terminada(m);
      $('llegada').textContent = cifra(m.metros) + ' m';
      $('mejor').textContent = m.nuevo ? 'New best!' : `Best ${cifra(m.mejor)} m`; $('mejor').className = m.nuevo ? 'nuevo' : '';
      $('seguir').textContent = movil() ? 'Tap to run again' : 'Press any key to run again';
      $('caida').hidden = false;
    },
    viva() { $('caida').hidden = true; },
    corrida(texto) { terminada(JSON.parse(texto)); },
    record(texto) {
      const m = JSON.parse(texto), antes = leer('marca' + m.pantalla, null);
      if (antes && antes.puntos >= m.puntos) return;
      poner('marca' + m.pantalla, { ...m, ficha });
      if (!ficha) pedirFicha();
      enviar(m.pantalla).catch(() => {});
    },
  };

  // Un paquete por tipo de gráfica: así se baja la mitad.
  const falla = (t) => { jugar.textContent = 'Cannot open'; document.querySelector('.lema').textContent = t; };
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) { falla('This browser has no WebGL 2. Try an up-to-date Safari or Chrome.'); return; }
  paquete = gl.getExtension('WEBGL_compressed_texture_s3tc') ? 'index' : 'movil';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  // La descarga ocupa el 80 % de la barra; montar el juego, el resto.
  const mover = (f) => { $('barra').style.transform = `scaleX(${f})`; $('corredor').style.transform = `translateX(${f * 100}%)`; };
  let montando = false;
  const bajando = (f) => {
    if (montando) return;
    if (f < 0.995) { mover(f * 0.8); jugar.textContent = 'Loading'; return; }
    montando = true; $('carga').classList.add('montando'); mover(0.97); jugar.textContent = 'Building the temple';
  };
  const peso = { ...GODOT_CONFIG.fileSizes, ...window.PESOS };
  motor = new Engine({ ...GODOT_CONFIG, fileSizes: peso });
  motor.startGame({
    mainPack: paquete + '.pck',
    onProgress: (a, b) => { if (b > 0) bajando(Math.min(1, a / b)); },
  }).catch((e) => { console.error(e); falla('Something failed while loading. Reload the page.'); });
})();
