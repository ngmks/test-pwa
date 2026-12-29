'use strict';
// ================= Position et mouvement =================
const P = 'Position et mouvement';
const geoErr = e => new Error(['', 'autorisation refusée', 'position indisponible', 'délai dépassé'][e.code] + '. ' + e.message);
// Lance le suivi. En cas de refus, relève les faits utiles et affiche les réglages iOS à vérifier.
function watchGeo(x, onPos, onFail) {
  const t0 = performance.now(); let id, help;
  x.geoHelp?.remove();
  const state = async () => { try { return (await nav.permissions.query({ name: 'geolocation' })).state; } catch { return 'illisible'; } };
  const before = state();
  id = nav.geolocation.watchPosition(onPos, async e => {
    const ms = Math.round(performance.now() - t0);
    nav.geolocation.clearWatch(id); onFail();
    if (e.code !== 1) return x.fail(geoErr(e));
    const err = geoErr(e); err.message += ` Réponse en ${ms} ms, état avant : ${await before}, après : ${await state()}.`;
    if (!x.alive) return;
    x.fail(err);
    x.geoHelp = help = el('div', { className: 'verdict' }, el('b', { textContent: "Aucune demande ne s'est affichée ?" }),
      el('p', { textContent: "L'app a bien demandé la position, mais iOS ou Safari a répondu non. Vérifie ces réglages, puis ferme et rouvre l'app :" }),
      el('ol', {}, ...[
        'Réglages, Confidentialité et sécurité, Service de localisation : activé.',
        'Au même endroit, Sites web Safari (« Safari Websites ») : autre choix que « Jamais ».',
        'Réglages, Apps, Safari, Position : « Demander » ou « Autoriser ».',
      ].map(t => el('li', { textContent: t }))),
      el('p', { className: 'sub', textContent: installed
        ? "Toujours refusé ? Ouvre la même adresse dans un onglet Safari et refais le test : si cela marche là-bas, le refus est propre à l'app installée."
        : "Toujours refusé ? Dans Safari, ouvre le menu de la page, puis les réglages du site web, et vérifie Position." }));
    x.add(help);
  }, { enableHighAccuracy: true });
  x.leave(() => nav.geolocation.clearWatch(id));
}

demo(P, 'gps', 'GPS en direct', 'Position, vitesse, altitude et tracé du trajet.', x => {
  need(nav.geolocation, 'geolocation');
  const [go] = x.buttons(['Démarrer le suivi', () => {
    go.hidden = true;
    watchGeo(x, p => {
      const c = p.coords; pts.push([c.longitude * Math.cos(c.latitude * Math.PI / 180), c.latitude]);
      v({ Latitude: c.latitude.toFixed(6), Longitude: c.longitude.toFixed(6), Précision: Math.round(c.accuracy) + ' m',
        Altitude: c.altitude == null ? 'absente' : Math.round(c.altitude) + ' m',
        Vitesse: c.speed == null ? 'absente' : (c.speed * 3.6).toFixed(1) + ' km/h', Direction: c.heading == null || isNaN(c.heading) ? 'absente' : Math.round(c.heading) + '°' });
      map.href = `https://maps.apple.com/?ll=${c.latitude},${c.longitude}&q=Ma+position`; map.hidden = false;
      draw(); x.ok(`Position reçue, précision ${Math.round(c.accuracy)} m.`);
    }, () => { go.hidden = false; });
  }]);
  const v = x.vals('Latitude', 'Longitude', 'Précision', 'Altitude', 'Vitesse', 'Direction'), pts = [];
  const [g, w, h] = x.ctx2d(x.canvas(0.6));
  const map = x.add(el('a', { className: 'btn', textContent: 'Ouvrir dans Plans', hidden: true, target: '_blank', rel: 'noopener' }));
  x.note("Marche quelques mètres : le tracé se dessine à l'échelle. Ouvrir Plans transmet ta position à Apple.");
  const draw = () => {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
    const s = Math.min((w - 40) / Math.max(b - a, 2e-4), (h - 40) / Math.max(d - c, 2e-4));
    const X = p => w / 2 + (p[0] - (a + b) / 2) * s, Y = p => h / 2 - (p[1] - (c + d) / 2) * s;
    g.clearRect(0, 0, w, h); g.strokeStyle = g.fillStyle = color('link'); g.lineWidth = 3; g.beginPath();
    pts.forEach(p => g.lineTo(X(p), Y(p))); g.stroke();
    const l = pts.at(-1); g.beginPath(); g.arc(X(l), Y(l), 7, 0, 7); g.fill();
  };
});

demo(P, 'gps-fond', 'GPS en arrière-plan', "Mesure si le suivi continue quand l'iPhone est verrouillé.", x => {
  need(nav.geolocation, 'geolocation');
  x.note("Appuie sur Démarrer, accepte la demande, verrouille l'iPhone 30 secondes, puis reviens ici.");
  const v = x.vals('Page masquée', 'Positions à ce moment', 'Minuterie active', 'Positions au total');
  const [go] = x.buttons(['Démarrer', () => {
    go.hidden = true;
    let hid = 0, all = 0, ticks = 0, at = 0, refused = false;
    watchGeo(x, () => { all++; if (document.hidden) hid++; }, () => { refused = true; go.hidden = false; });
    x.every(1000, () => { if (document.hidden) ticks++; });
    x.on(document, 'visibilitychange', () => {
      if (document.hidden) { at = Date.now(); hid = ticks = 0; return; }
      if (!at || refused) return;
      const s = Math.round((Date.now() - at) / 1000);
      v({ 'Page masquée': s + ' s', 'Positions à ce moment': hid, 'Minuterie active': ticks + ' s', 'Positions au total': all });
      const d = `Masquée ${s} s, ${hid} position(s) pendant ce temps, minuterie ${ticks} s.`;
      s < 15 ? x.set('warn', d + ' Trop court, vise 30 secondes.') : !all ? x.set('warn', d + " Aucune position, même à l'écran.")
        : hid ? x.ok(d) : x.set('ko', 'Suivi interrompu. ' + d);
    });
  }]);
});

async function motion(Type) {
  need(window[Type], Type);
  if (window[Type].requestPermission) {
    const p = await window[Type].requestPermission();
    if (p !== 'granted') throw new Error('autorisation : ' + p);
  }
}
// Sans mesure sous 3 s, le capteur est déclaré muet.
function sensorDemo(x, Type, evt, valid, onData, label) {
  need(window[Type], Type);
  const [go] = x.buttons([label || 'Activer le capteur', async () => {
    await motion(Type); let n = 0; const t0 = performance.now();
    x.on(window, evt, e => { if (valid(e)) { n++; onData(e, n / ((performance.now() - t0) / 1000)); } });
    go.hidden = true;
    await wait(3000);
    n ? x.ok(`Environ ${Math.round(n / 3)} mesures par seconde.`) : (go.hidden = false, x.fail(new Error('aucune mesure en 3 secondes')));
  }]);
}
demo(P, 'accelero', 'Accéléromètre', 'Courbe des trois axes et compteur de secousses.', x => {
  let shakes = 0, last = 0; const hist = [];
  sensorDemo(x, 'DeviceMotionEvent', 'devicemotion', e => e.accelerationIncludingGravity?.x != null, e => {
    const a = e.accelerationIncludingGravity, m = Math.hypot(a.x, a.y, a.z);
    if (m > 22 && Date.now() - last > 400) { shakes++; last = Date.now(); }
    hist.push([a.x, a.y, a.z]); if (hist.length > 150) hist.shift();
    v({ 'Axe X': n2(a.x), 'Axe Y': n2(a.y), 'Axe Z': n2(a.z), Secousses: shakes });
  });
  const v = x.vals('Axe X', 'Axe Y', 'Axe Z', 'Secousses'), [g, w, h] = x.ctx2d(x.canvas(0.5));
  x.note('Valeurs en m/s², gravité comprise. X, Y et Z : bleu, vert, rouge.');
  x.frames(() => {
    g.clearRect(0, 0, w, h); g.lineWidth = 2;
    ['link', 'ok', 'ko'].forEach((c, i) => { g.strokeStyle = color(c); g.beginPath();
      hist.forEach((p, j) => g.lineTo(j * w / 150, h / 2 - Math.max(-25, Math.min(25, p[i])) * h / 52)); g.stroke(); });
  });
});
demo(P, 'gyro', 'Gyroscope', 'Un cube 3D qui suit la rotation du téléphone.', x => {
  let o = { alpha: 20, beta: 30, gamma: 20 };
  sensorDemo(x, 'DeviceOrientationEvent', 'deviceorientation', e => e.beta != null, e => {
    o = e; v({ 'Alpha': n2(e.alpha, 1) + '°', 'Bêta': n2(e.beta, 1) + '°', 'Gamma': n2(e.gamma, 1) + '°' });
  });
  const c = x.canvas(0.7), v = x.vals('Alpha', 'Bêta', 'Gamma'), draw = cube(c), r = Math.PI / 180;
  x.frames(() => draw(o.beta * r, o.gamma * r, (o.alpha || 0) * r));
});
demo(P, 'niveau', 'Niveau à bulle', "Pose l'iPhone à plat : la bulle se centre.", x => {
  let b = 0, c = 0;
  sensorDemo(x, 'DeviceOrientationEvent', 'deviceorientation', e => e.beta != null, e => { b = e.beta; c = e.gamma; v({ 'Avant / arrière': n2(b, 1) + '°', 'Gauche / droite': n2(c, 1) + '°' }); });
  const [g, w, h] = x.ctx2d(x.canvas(0.8)), v = x.vals('Avant / arrière', 'Gauche / droite'), lim = q => Math.max(-30, Math.min(30, q)) / 30;
  x.frames(() => {
    const R = h * 0.42, flat = Math.hypot(b, c) < 1; g.clearRect(0, 0, w, h); g.lineWidth = 2; g.strokeStyle = color('mute');
    for (const r of [R, 30]) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); }
    let dx = -lim(c), dy = -lim(b); const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    g.fillStyle = color(flat ? 'ok' : 'link'); g.beginPath(); g.arc(w / 2 + dx * (R - 24), h / 2 + dy * (R - 24), 24, 0, 7); g.fill();
  });
});
demo(P, 'boussole', 'Boussole', 'Cap magnétique fourni par Safari.', x => {
  let cap = null;
  sensorDemo(x, 'DeviceOrientationEvent', 'deviceorientation', e => e.webkitCompassHeading != null, e => {
    cap = e.webkitCompassHeading; v({ Cap: Math.round(cap) + '° ' + ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(cap / 45) % 8], Précision: '± ' + Math.round(e.webkitCompassAccuracy) + '°' });
  });
  const [g, w, h] = x.ctx2d(x.canvas(0.8)), v = x.vals('Cap', 'Précision');
  x.frames(() => {
    g.clearRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.rotate(-(cap || 0) * Math.PI / 180);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 22px -apple-system,sans-serif';
    ['N', 'E', 'S', 'O'].forEach((t, i) => { g.save(); g.rotate(i * Math.PI / 2); g.fillStyle = color(i ? 'ink' : 'ko'); g.fillText(t, 0, -h * 0.4); g.restore(); });
    g.fillStyle = color('ko'); g.beginPath(); g.moveTo(0, -h * 0.3); g.lineTo(14, 0); g.lineTo(-14, 0); g.fill();
    g.fillStyle = color('mute'); g.beginPath(); g.moveTo(0, h * 0.3); g.lineTo(14, 0); g.lineTo(-14, 0); g.fill(); g.restore();
  });
});
demo(P, 'tactile', 'Écran multipoint', 'Dessine avec plusieurs doigts à la fois.', x => {
  need('ontouchstart' in window, "L'écran tactile");
  const c = x.canvas(1, 'touch'), [g, w, h] = x.ctx2d(c), v = x.vals('Doigts posés', 'Maximum atteint'), prev = {}; let max = 0;
  const pos = t => { const r = c.getBoundingClientRect(); return [(t.clientX - r.left) * w / r.width, (t.clientY - r.top) * h / r.height]; };
  for (const evt of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) x.on(c, evt, e => {
    e.preventDefault(); max = Math.max(max, e.touches.length);
    for (const t of e.changedTouches) {
      const p = pos(t), q = prev[t.identifier] || p;
      if (evt === 'touchend' || evt === 'touchcancel') { delete prev[t.identifier]; continue; }
      g.strokeStyle = `hsl(${Math.abs(t.identifier) * 67 % 360} 75% 50%)`; g.lineWidth = Math.max(6, (t.radiusX || 4) / 2); g.lineCap = 'round';
      g.beginPath(); g.moveTo(...q); g.lineTo(...p); g.stroke(); prev[t.identifier] = p;
    }
    v({ 'Doigts posés': e.touches.length, 'Maximum atteint': max }); x.ok(`Jusqu'à ${max} doigt(s) suivis en même temps.`);
  }, { passive: false });
  x.buttons(['Effacer', () => g.clearRect(0, 0, w, h), true]);
});

// ================= Caméra et fichiers =================
const C = 'Caméra et fichiers';
const media = c => { need(nav.mediaDevices?.getUserMedia, 'getUserMedia'); return nav.mediaDevices.getUserMedia(c); };
const player = x => x.add(el('video', { muted: true, playsInline: true, autoplay: true }));
async function live(x, video, s) {
  x.stream(s); video.srcObject = s; await video.play();
  for (let i = 0; i < 30 && !video.videoWidth; i++) await wait(100);
  if (!video.videoWidth) throw new Error('flux ouvert mais aucune image reçue');
}
demo(C, 'photo', 'Appareil photo', 'Aperçu en direct, photo, changement de caméra, lampe et zoom.', x => {
  let s, face = 'environment', torch = false; const video = player(x);
  const open = async () => {
    s?.getTracks().forEach(t => t.stop()); torch = false;
    s = await media({ video: { facingMode: face, width: { ideal: 1920 } } });
    await live(x, video, s);
    const cap = s.getVideoTracks()[0].getCapabilities?.() || {};
    lamp.hidden = !cap.torch; zoomBox.hidden = !cap.zoom;
    if (cap.zoom) { zoom.min = cap.zoom.min; zoom.max = Math.min(cap.zoom.max, 10); zoom.step = 0.1; zoom.value = 1; }
    shot.hidden = flip.hidden = false; start.hidden = true;
    x.ok(`Image ${video.videoWidth} × ${video.videoHeight}. Lampe ${cap.torch ? 'proposée' : 'non proposée'}, zoom ${cap.zoom ? 'proposé' : 'non proposé'}.`);
  };
  const [start, shot, flip, lamp] = x.buttons(['Ouvrir la caméra', open], ['Prendre une photo', () => {
    const c = el('canvas', { width: video.videoWidth, height: video.videoHeight }); c.getContext('2d').drawImage(video, 0, 0);
    pic.src = c.toDataURL('image/jpeg', 0.9); pic.hidden = false;
  }], ['Changer de caméra', () => { face = face === 'user' ? 'environment' : 'user'; return open(); }, true],
  ['Lampe', async () => { await s.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: !torch }] }); torch = !torch; }, true]);
  shot.hidden = flip.hidden = lamp.hidden = true;
  const zoom = el('input', { type: 'range' }), zoomBox = x.add(el('label', { hidden: true }, 'Zoom', zoom));
  zoom.oninput = () => s.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: +zoom.value }] }).catch(e => x.fail(e));
  const pic = x.add(el('img', { className: 'media', alt: 'Photo prise', hidden: true }));
  x.note("La photo reste dans la page et disparaît quand tu la quittes.");
});
// Mesure la luminosité (0 à 255) et le mouvement moyen entre deux images d'une vidéo.
function sampler(v) {
  const g = el('canvas', { width: 32, height: 32 }).getContext('2d', { willReadFrequently: true }), lum = [], move = []; let old;
  return {
    take() {
      if (!v.videoWidth) return;
      g.drawImage(v, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data, y = [];
      for (let i = 0; i < d.length; i += 4) y.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
      lum.push(y.reduce((a, b) => a + b) / y.length);
      if (old) move.push(y.reduce((a, b, i) => a + Math.abs(b - old[i]), 0) / y.length);
      old = y;
    },
    get n() { return lum.length; },
    get lum() { return lum.length ? Math.max(...lum) : null; },
    get move() { return move.length ? Math.max(...move) : null; },
  };
}
async function audioPeak(blob) {
  const a = new OfflineAudioContext(1, 1, 44100);
  try { const b = await a.decodeAudioData(await blob.arrayBuffer()); let p = 0; for (const y of b.getChannelData(0)) p = Math.max(p, Math.abs(y)); return p; } catch { return null; }
}
// Durée et image réellement relisibles d'un enregistrement.
async function readBack(url) {
  const v = el('video', { muted: true, playsInline: true, preload: 'auto' });
  const evt = (name, ms) => Promise.race([new Promise(ok => v.addEventListener(name, () => ok(true), { once: true })), wait(ms)]);
  const loaded = evt('loadeddata', 5000); v.src = url; v.load();
  if (!await loaded) return { width: v.videoWidth, duration: null, error: v.error?.message || 'aucune image décodée' };
  if (v.duration === Infinity) { const c = evt('durationchange', 3000); v.currentTime = 1e7; await c; }
  const res = { width: v.videoWidth, height: v.videoHeight, duration: Number.isFinite(v.duration) ? v.duration : null };
  v.currentTime = 0; const sm = sampler(v); // relit deux secondes pour mesurer l'image
  try { await Promise.race([v.play(), wait(3000)]); for (let i = 0; i < 8; i++) { await wait(250); sm.take(); } } catch (e) { res.error = 'relecture refusée, ' + e.name; }
  res.lum = sm.lum; res.move = sm.move;
  v.pause(); v.removeAttribute('src'); v.load(); return res;
}
demo(C, 'video', 'Enregistrement vidéo', 'Filme avec le son, puis relit la séquence.', x => {
  need(window.MediaRecorder, 'MediaRecorder');
  const video = player(x);
  x.buttons(['Filmer 5 secondes', async b => {
    const s = await media({ video: { facingMode: 'environment' }, audio: true });
    video.controls = false; video.removeAttribute('src'); video.muted = true;
    await live(x, video, s);
    const r = new MediaRecorder(s), parts = [], events = []; r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    r.onerror = e => events.push('erreur ' + (e.error?.name || 'inconnue'));
    for (const t of s.getTracks()) { t.onmute = () => events.push(t.kind + ' coupé'); t.onended = () => events.push(t.kind + ' arrêté'); }
    const end = new Promise(ok => r.onstop = ok); r.start(1000); b.textContent = 'Enregistrement…';
    const cam = sampler(video);
    for (let i = 0; i < 20; i++) { await wait(250); cam.take(); }
    if (r.state !== 'inactive') r.stop(); await Promise.race([end, wait(5000)]);
    s.getTracks().forEach(t => { t.onmute = t.onended = null; t.stop(); }); b.textContent = 'Refilmer 5 secondes';
    const blob = new Blob(parts, { type: r.mimeType }), url = x.file(blob);
    if (!x.alive) return;
    video.srcObject = null; video.muted = false; video.controls = true; video.src = url; b.textContent = 'Vérification…';
    const [q, peak] = blob.size ? await Promise.all([readBack(url), audioPeak(blob)]) : [{ error: 'fichier vide' }, null];
    const d = `Fichier de ${(blob.size / 1e3).toFixed(0)} ko en ${parts.length} morceau(x), format ${r.mimeType}. Relecture : ${q.width ? `${q.width} × ${q.height}, ` : ''}${q.duration == null ? 'durée illisible' : q.duration.toFixed(1) + ' s'}${q.error ? ', ' + q.error : ''}.${events.length ? ' Événements : ' + events.join(', ') + '.' : ''}`;
    b.textContent = 'Refilmer 5 secondes';
    const m = v => v == null ? 'illisible' : v.toFixed(1);
    const full = `${d} Luminosité caméra ${m(cam.lum)}, fichier ${m(q.lum)}. Mouvement caméra ${m(cam.move)}, fichier ${m(q.move)}. Son maximal ${peak == null ? 'illisible' : (peak * 100).toFixed(1) + ' %'}.`;
    const why = !(q.width && q.duration >= 4) ? 'Enregistrement incomplet. '
      : q.lum == null ? 'Image du fichier non vérifiable. '
      : q.lum < 3 ? (cam.lum < 3 ? 'Image noire dès la caméra. ' : 'Image noire dans le fichier seulement. ')
      : cam.move > 2 && q.move < 0.2 ? 'Image figée dans le fichier. ' : '';
    if (why) x.set(q.lum == null && q.width ? 'warn' : 'ko', why + full); else x.ok(full);
  }]);
  x.note("Vise une scène éclairée, bouge l'iPhone et parle : la démo vérifie ensuite l'image et le son du fichier.");
  x.note("La vidéo n'est ni envoyée ni enregistrée dans Photos.");
});
demo(C, 'ecran', "Capture de l'écran", "Partage d'écran vers la page, ajouté à Safari iOS 27 selon MDN.", x => {
  need(nav.mediaDevices?.getDisplayMedia, 'getDisplayMedia');
  const video = player(x); let s;
  x.buttons(['Capturer', async () => { s = await nav.mediaDevices.getDisplayMedia({ video: true }); await live(x, video, s); x.ok(`Image ${video.videoWidth} × ${video.videoHeight}.`); }],
    ['Arrêter', () => { s?.getTracks().forEach(t => t.stop()); video.srcObject = null; }, true]);
});
demo(C, 'pip', 'Image dans l\'image', 'La caméra continue dans une fenêtre flottante.', x => {
  need(el('video').requestPictureInPicture || el('video').webkitSetPresentationMode, 'Picture-in-Picture');
  const video = player(x);
  const [, pip] = x.buttons(['Ouvrir la caméra', async () => { await live(x, video, await media({ video: true })); pip.hidden = false; }],
    ['Détacher la vidéo', async () => {
      if (video.webkitSupportsPresentationMode && !video.webkitSupportsPresentationMode('picture-in-picture')) return x.set('ko', installed
        ? "Safari le refuse dans l'app installée : bug WebKit 303885, ouvert au 29 décembre 2026. À essayer dans un onglet Safari."
        : 'Safari indique que cette vidéo ne peut pas être détachée.');
      video.requestPictureInPicture ? await video.requestPictureInPicture() : video.webkitSetPresentationMode('picture-in-picture'); x.ask('La vidéo flotte-t-elle au-dessus de la page ?'); }]);
  pip.hidden = true;
});
demo(C, 'fichiers', 'Photos et fichiers', 'Choisis des éléments dans Photos ou Fichiers.', x => {
  const list = el('div');
  const pick = (label, props) => {
    const i = el('input', { type: 'file', ...props });
    i.onchange = () => {
      list.replaceChildren();
      for (const f of i.files) {
        list.append(el('p', { className: 'sub', textContent: `${f.name}, ${(f.size / 1e3).toFixed(0)} ko, ${f.type || 'type inconnu'}` }));
        if (f.type.startsWith('image/')) list.append(el('img', { className: 'media', alt: '', src: x.file(f) }));
      }
      if (i.files.length) x.ok(`${i.files.length} élément(s) lisible(s) par la page.`);
    };
    x.add(el('label', {}, label, i));
  };
  pick('Photos', { accept: 'image/*', multiple: true });
  pick('Tous les fichiers', { multiple: true });
  pick("Appareil photo d'iOS", { accept: 'image/*', capture: 'environment' });
  x.add(list); x.note('La page ne voit que ce que tu choisis.');
});

// ================= Son et voix =================
const S = 'Son et voix';
const audio = x => { const a = new (window.AudioContext || window.webkitAudioContext)(); x.leave(() => a.close()); return a; };
demo(S, 'micro', 'Micro', 'Spectre sonore en direct.', x => {
  const [g, w, h] = x.ctx2d(x.canvas(0.5)), v = x.vals('Niveau', 'Note dominante');
  const [go] = x.buttons(['Écouter', async () => {
    const a = audio(x), res = a.resume(), s = x.stream(await media({ audio: true })); await res;
    const an = a.createAnalyser(); an.fftSize = 4096; a.createMediaStreamSource(s).connect(an); go.hidden = true;
    const f = new Uint8Array(an.frequencyBinCount), t = new Float32Array(an.fftSize); let heard = false;
    x.frames(() => {
      an.getByteFrequencyData(f); an.getFloatTimeDomainData(t);
      const rms = Math.sqrt(t.reduce((q, y) => q + y * y, 0) / t.length); let top = 0; f.forEach((y, i) => { if (y > f[top]) top = i; });
      v({ Niveau: rms ? (20 * Math.log10(rms)).toFixed(0) + ' dBFS' : 'silence', 'Note dominante': Math.round(top * a.sampleRate / an.fftSize) + ' Hz' });
      g.clearRect(0, 0, w, h); g.fillStyle = color('link'); for (let i = 0; i < 64; i++) { const y = f[i * 6] / 255 * h; g.fillRect(i * w / 64, h - y, w / 64 - 1, y); }
      if (rms && !heard) { heard = true; x.ok('Son capté.'); }
    });
  }]);
});
demo(S, 'dictaphone', 'Dictaphone', 'Enregistre ta voix, puis la relit.', x => {
  need(window.MediaRecorder, 'MediaRecorder');
  const out = el('audio', { controls: true, hidden: true });
  x.buttons(['Enregistrer 5 secondes', async b => {
    const s = x.stream(await media({ audio: true })), r = new MediaRecorder(s), parts = [];
    r.ondataavailable = e => parts.push(e.data); const end = new Promise(ok => r.onstop = ok); r.start(); b.textContent = 'Parle…';
    await wait(5000); if (r.state !== 'inactive') r.stop(); await end; s.getTracks().forEach(t => t.stop()); b.textContent = 'Recommencer';
    const blob = new Blob(parts, { type: r.mimeType }); if (!blob.size) throw new Error('fichier vide');
    out.src = x.file(blob); out.hidden = false; x.ok(`Fichier de ${(blob.size / 1e3).toFixed(0)} ko, format ${r.mimeType}.`);
  }]);
  x.add(out);
});
demo(S, 'dictee', 'Reconnaissance vocale', 'Transforme ta voix en texte.', x => {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; need(R, 'SpeechRecognition');
  const box = el('p', { textContent: 'Le texte apparaîtra ici.' });
  x.buttons(['Dicter', () => new Promise((ok, ko) => {
    const r = new R(); r.lang = 'fr-FR'; r.interimResults = true; let got = false;
    const t = setTimeout(() => r.stop(), 15000); x.leave(() => r.abort());
    r.onresult = e => { got = true; box.textContent = [...e.results].map(q => q[0].transcript).join(' '); };
    r.onerror = e => { clearTimeout(t); ko(new Error(e.error + (e.error !== 'service-not-allowed' ? '' : installed
      ? ". WebKit a indiqué que cette API n'est pas disponible dans une app de l'écran d'accueil (bug 225298). À essayer dans un onglet Safari."
      : '. Vérifie que Dictée est activée dans Réglages, Général, Clavier.'))); };
    r.onend = () => { clearTimeout(t); got ? (x.ok('Parole transcrite.'), ok()) : ko(new Error('aucun texte reconnu')); };
    r.start();
  })]);
  x.add(box); x.note("Selon le navigateur, l'audio peut être envoyé à un service de reconnaissance externe.");
});
demo(S, 'voix', 'Synthèse vocale', "L'iPhone lit ton texte à voix haute.", x => {
  need(window.speechSynthesis, 'speechSynthesis');
  const t = el('textarea', { value: 'Bonjour, je suis une application web installée sur ton iPhone.' }); x.add(el('label', {}, 'Texte', t));
  x.buttons(['Lire', () => new Promise((ok, ko) => {
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.value); u.lang = 'fr-FR';
    u.voice = speechSynthesis.getVoices().find(q => q.lang.startsWith('fr')) || null;
    const lim = setTimeout(() => ko(new Error('lecture non démarrée')), 5000);
    u.onstart = () => clearTimeout(lim); u.onend = () => { clearTimeout(lim); x.ask('As-tu entendu la voix ?'); ok(); }; u.onerror = e => { clearTimeout(lim); ko(new Error(e.error)); };
    speechSynthesis.speak(u);
  })]);
  x.leave(() => speechSynthesis.cancel());
});
demo(S, 'synthe', 'Synthétiseur', 'Un petit clavier qui génère des sons.', x => {
  let a; const box = x.add(el('div', { className: 'actions' }));
  ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do'].forEach((name, i) => box.append(el('button', { textContent: name, onclick: async () => {
    try {
      a ||= audio(x); await a.resume(); const o = a.createOscillator(), v = a.createGain(), n = a.currentTime; o.type = 'triangle';
      o.frequency.value = 261.63 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][i] / 12); v.gain.setValueAtTime(0.4, n); v.gain.exponentialRampToValueAtTime(0.001, n + 0.8);
      o.connect(v).connect(a.destination); o.start(); o.stop(n + 0.8); if (results.synthe?.[0] !== 'ok') x.ask('As-tu entendu la note ?');
    } catch (e) { x.fail(e); }
  } })));
  x.note("Pas de son ? Vérifie le mode silencieux et le volume.");
});
demo(S, 'lecteur', "Lecteur sur l'écran verrouillé", "Titre et commandes affichés par iOS pendant la lecture.", x => {
  need(nav.mediaSession, 'mediaSession');
  const rate = 8000, n = rate * 30, b = new DataView(new ArrayBuffer(44 + n)), str = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); b.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); str(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) { const t = i / rate, f = [262, 330, 392, 523][Math.floor(t * 2) % 4]; b.setUint8(44 + i, 128 + 45 * Math.sin(6.283 * f * t) * Math.exp(-3 * (t * 2 % 1))); }
  const p = x.add(el('audio', { controls: true, loop: true, src: x.file(new Blob([b], { type: 'audio/wav' })) })); x.leave(() => { p.pause(); nav.mediaSession.metadata = null; });
  x.buttons(['Lancer la musique', async () => {
    nav.mediaSession.metadata = new MediaMetadata({ title: 'Musique de démo', artist: 'Démo PWA', artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
    nav.mediaSession.setActionHandler('play', () => p.play()); nav.mediaSession.setActionHandler('pause', () => p.pause());
    await p.play(); x.ask("Verrouille l'iPhone : la musique continue-t-elle, avec le titre affiché ?");
  }]);
});

// ================= Système iOS =================
const Y = 'Système iOS';
const swReady = async () => { need(nav.serviceWorker, 'serviceWorker'); const r = await Promise.race([nav.serviceWorker.ready, wait(8000)]); if (!r) throw new Error('service worker non démarré'); return r; };
async function notif() {
  need(window.Notification, installed ? 'Notification' : "Hors de l'écran d'accueil, Notification");
  const p = await Notification.requestPermission(); if (p !== 'granted') throw new Error('autorisation : ' + p);
}
demo(Y, 'notif', 'Notifications', "Notification immédiate, seulement depuis l'écran d'accueil.", x => {
  const t = el('input', { type: 'text', value: 'Bonjour depuis la PWA' }); x.add(el('label', {}, 'Message', t));
  x.buttons(['Envoyer la notification', async () => { await notif(); await (await swReady()).showNotification('Démo PWA', { body: t.value }); x.ask('As-tu vu la notification ?'); }]);
});
demo(Y, 'push', 'Abonnement push', "Obtient d'Apple une adresse d'envoi, puis la supprime.", x => {
  x.buttons(["Tester l'abonnement", async () => {
    await notif(); const r = await swReady(); need(r.pushManager, 'pushManager'); await (await r.pushManager.getSubscription())?.unsubscribe();
    const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) });
    const host = new URL(s.endpoint).host; await s.unsubscribe(); x.ok(`Abonnement accordé par ${host}, puis supprimé.`);
  }]);
  x.note("L'envoi quand l'app est fermée demande un serveur, que GitHub Pages ne fournit pas. Il n'est donc pas testé ici.");
});
demo(Y, 'pastille', "Pastille sur l'icône", "Affiche un nombre sur l'icône de l'app.", x => {
  need(nav.setAppBadge, 'setAppBadge');
  let n = 0; const v = x.vals('Pastille');
  x.buttons(['Ajouter 1', async () => { if (window.Notification) await notif(); await nav.setAppBadge(++n); v({ Pastille: n }); x.ask("Sur l'écran d'accueil, vois-tu le nombre ?"); }],
    ['Effacer', async () => { await nav.clearAppBadge(); n = 0; v({ Pastille: 0 }); }, true]);
});
demo(Y, 'partage', 'Partage', "Envoie un texte ou une image vers d'autres apps.", x => {
  need(nav.share, 'share');
  x.buttons(['Partager un texte', async () => { await nav.share({ title: 'Démo PWA', text: 'Envoyé depuis une PWA' }); x.ok('Feuille de partage utilisée.'); }],
    ['Partager une image', async () => { await nav.share({ files: [img] }); x.ok('Image transmise à la feuille de partage.'); }, true]);
  let img; fetch('icon-192.png').then(r => r.blob()).then(b => { img = new File([b], 'demo.png', { type: 'image/png' }); });
});
demo(Y, 'copier', 'Presse-papiers', 'Copie et colle du texte.', x => {
  need(nav.clipboard, 'clipboard');
  const t = el('input', { type: 'text', value: 'Texte de démo' }); x.add(el('label', {}, 'Texte', t));
  x.buttons(['Copier', async () => { await nav.clipboard.writeText(t.value); x.ok('Écriture réussie.'); }],
    ['Coller', async () => { t.value = await nav.clipboard.readText(); x.ok(`Lecture réussie, ${t.value.length} caractère(s).`); }, true]);
});
demo(Y, 'faceid', 'Face ID ou Touch ID', "Crée une clé d'accès, puis te reconnaît.", x => {
  need(window.PublicKeyCredential, 'PublicKeyCredential');
  const rnd = n => crypto.getRandomValues(new Uint8Array(n)); let id;
  const [, login] = x.buttons(["Créer une clé d'accès", async () => {
    const c = await nav.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Démo PWA' }, user: { id: rnd(16), name: 'demo-pwa', displayName: 'Démo PWA' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' } } });
    id = c.rawId; login.hidden = false; x.set('warn', 'Clé créée. Appuie sur « Me reconnaître » pour finir.');
  }], ['Me reconnaître', async () => {
    const c = await nav.credentials.get({ publicKey: { challenge: rnd(32), userVerification: 'required', allowCredentials: [{ type: 'public-key', id }] } });
    if (!(new Uint8Array(c.response.authenticatorData)[32] & 4)) throw new Error("identité non vérifiée par l'appareil");
    x.ok("Identité vérifiée par l'appareil.");
  }]);
  login.hidden = true; x.note("La clé « demo-pwa » reste dans ton app Mots de passe : supprime-la après l'essai. La page ne reçoit ni visage ni empreinte.");
});
demo(Y, 'eveil', "Écran toujours allumé", "Empêche la mise en veille tant que la démo est ouverte.", x => {
  need(nav.wakeLock, 'wakeLock'); let l;
  x.buttons(['Activer', async () => { l = await nav.wakeLock.request('screen'); x.leave(() => l.release()); await wait(1500); if (l.released) throw new Error('verrou retiré'); x.ok('Verrou accordé et conservé.'); }],
    ['Désactiver', () => l?.release(), true]);
});
demo(Y, 'vibration', 'Vibration', "API de vibration et interrupteur natif d'iOS.", x => {
  x.add(el('label', {}, 'Interrupteur natif ', el('input', { type: 'checkbox', switch: '' })));
  x.note("Touche l'interrupteur : ressens-tu un retour haptique ? Ce retour ne serait pas pilotable par l'app.");
  x.buttons(["Vibrer par l'API", () => { need(nav.vibrate, 'vibrate'); if (!nav.vibrate([200, 100, 200])) throw new Error('demande refusée'); x.ask('As-tu senti la vibration ?'); }]);
});
demo(Y, 'contacts', 'Contacts', 'Ouvre le sélecteur de contacts, si Safari le propose.', x => {
  const out = el('p');
  x.buttons(['Choisir un contact', async () => { need(nav.contacts?.select, 'Le sélecteur de contacts'); const c = await nav.contacts.select(['name'], { multiple: false }); if (c.length) { out.textContent = c[0].name?.[0] || ''; x.ok('Un contact transmis.'); } }]);
  x.add(out);
});
demo(Y, 'liens', "Liens vers d'autres apps", 'Ouvre Téléphone, Messages, Mail et Plans.', x => {
  const box = x.add(el('div', { className: 'actions' }));
  for (const [t, h] of [['Téléphone', 'tel:+33100000000'], ['Messages', 'sms:&body=Bonjour'], ['Mail', 'mailto:?subject=Démo%20PWA'], ['Plans', 'https://maps.apple.com/?q=Tour+Eiffel']])
    box.append(el('a', { className: 'btn', href: h, textContent: t, onclick: () => x.ask("L'app s'est-elle ouverte ?") }));
  x.note("Rien n'est envoyé ni appelé sans ta confirmation dans l'app ouverte. Le numéro est fictif, n'appelle pas.");
});

// ================= Stockage et réseau =================
const N = 'Stockage et réseau';
demo(N, 'notes', 'Notes conservées', "Écris, ferme l'app, reviens : le texte est toujours là.", x => {
  need(window.indexedDB, 'indexedDB');
  const open = new Promise((ok, ko) => { const q = indexedDB.open('demo-pwa', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
  open.then(db => x.leave(() => db.close()), () => {});
  const op = async (mode, f) => { const t = (await open).transaction('s', mode), r = f(t.objectStore('s')); return new Promise((ok, ko) => { t.oncomplete = () => ok(r.result); t.onerror = () => ko(t.error); }); };
  const t = el('textarea', { placeholder: 'Ta note' }); x.add(el('label', {}, 'Note', t));
  x.buttons(['Enregistrer', async () => { await op('readwrite', s => s.put(t.value, 'note')); if (await op('readonly', s => s.get('note')) !== t.value) throw new Error('valeur relue différente'); x.ok('Note enregistrée et relue.'); }]);
  op('readonly', s => s.get('note')).then(v => { if (v && !t.value) t.value = v; }, e => x.fail(e));
});
demo(N, 'espace', 'Espace disponible', "Quota accordé et test d'un fichier privé de 5 Mo.", x => {
  need(nav.storage?.estimate, 'storage.estimate'); const v = x.vals('Utilisé', 'Quota', 'Persistant');
  const upd = async () => { const e = await nav.storage.estimate(); v({ Utilisé: (e.usage / 1e6).toFixed(1) + ' Mo', Quota: (e.quota / 1e9).toFixed(1) + ' Go', Persistant: await nav.storage.persisted() ? 'oui' : 'non' }); return e; };
  x.buttons(['Écrire et relire 5 Mo', async () => {
    const d = await nav.storage.getDirectory(), f = await d.getFileHandle('test.bin', { create: true }); need(f.createWritable, 'createWritable');
    const w = await f.createWritable(); await w.write(new Uint8Array(5e6)); await w.close(); const size = (await f.getFile()).size; await d.removeEntry('test.bin');
    if (size !== 5e6) throw new Error('taille relue incorrecte'); x.ok(`5 Mo écrits et relus. Quota ${((await upd()).quota / 1e9).toFixed(1)} Go.`);
  }], ['Demander la persistance', async () => { await nav.storage.persist(); await upd(); }, true]);
  upd().catch(e => x.fail(e));
});
demo(N, 'horsligne', 'Mode hors ligne', "L'app s'ouvre sans réseau.", x => {
  need(window.caches, 'caches'); const v = x.vals('Réseau annoncé', 'Copie locale');
  const upd = async () => {
    const keys = (await caches.keys()).filter(k => k.startsWith('demo-pwa-')); const n = keys.length ? (await (await caches.open(keys[0])).keys()).length : 0;
    v({ 'Réseau annoncé': nav.onLine ? 'en ligne' : 'hors ligne', 'Copie locale': n + ' fichiers' });
  };
  upd().catch(e => x.fail(e)); x.on(window, 'online', upd); x.on(window, 'offline', upd);
  x.note("Active le mode Avion, ferme complètement l'app, puis rouvre-la ici.");
  x.buttons(["Je l'ai fait", () => x.ask("L'app s'est-elle rouverte sans réseau ?")]);
});

// ================= Affichage et calcul =================
const A = 'Affichage et calcul';
function cube(c) {
  const g = c.getContext('webgl'); if (!g) throw new Absent("WebGL n'est pas disponible.");
  const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return o; }, p = g.createProgram();
  g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec3 a,k;uniform mat3 m;uniform float r;varying vec3 v;void main(){vec3 q=m*a;v=k;gl_Position=vec4(q.x*r,q.y,q.z*.3,2.6+q.z*.5);}'));
  g.attachShader(p, sh(g.FRAGMENT_SHADER, 'precision mediump float;varying vec3 v;void main(){gl_FragColor=vec4(v,1.);}'));
  g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('programme graphique refusé'); g.useProgram(p);
  const d = [], cols = [[.12, .31, .85], [.24, .56, .95], [.07, .44, .23], [.38, .81, .55], [.7, .15, .12], [.95, .7, .33]];
  for (let f = 0; f < 6; f++) { const ax = f >> 1, s = f & 1 ? 1 : -1;
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const q = []; q[ax] = s; q[(ax + 1) % 3] = u; q[(ax + 2) % 3] = w; d.push(...q, ...cols[f]); } }
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array(d), g.STATIC_DRAW);
  ['a', 'k'].forEach((n, i) => { const l = g.getAttribLocation(p, n); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 3, g.FLOAT, false, 24, i * 12); });
  g.enable(g.DEPTH_TEST); g.viewport(0, 0, c.width, c.height); g.uniform1f(g.getUniformLocation(p, 'r'), c.height / c.width);
  return (X, Y, Z) => {
    const [a, b, e, f, h, i] = [Math.cos(X), Math.sin(X), Math.cos(Y), Math.sin(Y), Math.cos(Z), Math.sin(Z)];
    g.uniformMatrix3fv(g.getUniformLocation(p, 'm'), false, [e * h, a * i + b * f * h, b * i - a * f * h, -e * i, a * h - b * f * i, b * h + a * f * i, f, -b * e, a * e]);
    g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 36);
  };
}
demo(A, 'webgl', '3D avec WebGL', "Cube animé et nombre d'images par seconde.", x => {
  const draw = cube(x.canvas(0.8)), v = x.vals('Images par seconde'); let n = 0, t0 = performance.now();
  x.frames(t => { draw(t / 1300, t / 1700, 0); n++; if (t - t0 > 1000) { const f = Math.round(n * 1000 / (t - t0)); v({ 'Images par seconde': f }); n = 0; t0 = t; x.ok('Rendu 3D actif.'); } });
});
// Même lien pour nos deux objets : seul le fichier change, ce qui isole la cause d'un échec.
const AR_CHOICES = [
  ["Objet posé dans la pièce", 'ok', "Objet vu en réalité augmentée."],
  ["Objet vu, mais pas dans la pièce", 'ko', "La visionneuse affiche l'objet, mais pas dans la pièce."],
  ["Visionneuse ouverte sans objet", 'ko', "La visionneuse s'ouvre, mais sans objet ou avec une erreur."],
  ["Rien ne s'est ouvert", 'ko', "Rien ne s'est ouvert."],
];
function arDemo(x, href, img, alt) {
  if (!AR) throw new Absent("AR Quick Look n'est pas annoncé par ce navigateur.");
  const question = "Qu'as-tu vu après avoir touché l'image ?";
  // WebKit exige que l'image soit le premier élément du lien.
  x.add(el('a', { rel: 'ar', href, onclick: () => setTimeout(() => x.ask(question, AR_CHOICES), 1000) },
    el('img', { className: 'media', src: img, alt, style: 'height:36vh;object-fit:contain;padding:12px' })));
  x.note("Touche l'image, accepte si iOS demande confirmation, puis choisis l'onglet AR en haut et bouge l'iPhone.");
  x.note("Si l'écran reste bloqué, ferme l'app et rouvre cette démo pour répondre.");
  if (results[x.d.id]?.[0] === 'warn') x.ask(question, AR_CHOICES);
}
demo(A, 'ar', 'Réalité augmentée', "Pose notre robot 3D de 34 cm dans la pièce avec AR Quick Look, la visionneuse d'Apple.",
  x => arDemo(x, 'robot.usdz', 'robot.svg', 'Robot 3D : ouvrir en réalité augmentée'));
demo(A, 'ar-temoin', 'Réalité augmentée, modèle Apple', "Même test avec la théière de la galerie d'Apple, pour comparer.", x => {
  arDemo(x, 'https://developer.apple.com/quick-look-gallery/models/teapot/teapot.usdz', 'theiere.svg', "Théière d'Apple : ouvrir en réalité augmentée");
  x.note("Télécharge environ 9 Mo depuis le site d'Apple.");
  x.add(el('a', { href: 'https://developer.apple.com/quick-look-gallery/', target: '_blank', rel: 'noopener', textContent: "Ouvrir la galerie d'Apple" }));
});
demo(A, 'modele', 'Modèle 3D dans la page', "Affiche le robot avec l'élément model, ajouté à Safari iOS 27.", async x => {
  need(window.HTMLModelElement && 'ready' in HTMLModelElement.prototype, "L'élément model");
  const m = el('model', { src: 'robot.usdz', stagemode: 'orbit', className: 'media', style: 'height:46vh' });
  x.add(m); x.note('Fais glisser le doigt sur le robot pour le tourner.');
  try {
    const ok = await Promise.race([m.ready, wait(15000)]);
    if (!ok) throw new Error('modèle non chargé en 15 secondes');
    const b = m.boundingBoxExtents; x.ok(`Fichier USDZ lu par Safari${b ? `, dimensions ${[b.x, b.y, b.z].map(v => n2(v)).join(' × ')}` : ''}.`);
  } catch (e) { x.fail(e); }
});
demo(A, 'webgpu', 'WebGPU', 'Calcul sur la puce graphique.', x => {
  need(nav.gpu, 'WebGPU');
  x.buttons(['Calculer un million de carrés', async () => {
    const ad = await nav.gpu.requestAdapter(); if (!ad) throw new Error('aucune puce graphique proposée'); const d = await ad.requestDevice(); x.leave(() => d.destroy());
    const n = 1e6, U = GPUBufferUsage, b = d.createBuffer({ size: n * 4, usage: U.STORAGE | U.COPY_SRC }), r = d.createBuffer({ size: n * 4, usage: U.MAP_READ | U.COPY_DST });
    const p = d.createComputePipeline({ layout: 'auto', compute: { module: d.createShaderModule({ code: '@group(0) @binding(0) var<storage,read_write> o:array<u32>;@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) i:vec3u){if(i.x<1000000u){let k=i.x%1000u;o[i.x]=k*k;}}' }), entryPoint: 'main' } });
    const t = performance.now(), e = d.createCommandEncoder(), q = e.beginComputePass(); q.setPipeline(p);
    q.setBindGroup(0, d.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: b } }] })); q.dispatchWorkgroups(Math.ceil(n / 64)); q.end();
    e.copyBufferToBuffer(b, 0, r, 0, n * 4); d.queue.submit([e.finish()]); await r.mapAsync(GPUMapMode.READ); const o = new Uint32Array(r.getMappedRange());
    if (o[999] !== 998001 || o[999999] !== 998001) throw new Error('résultat incorrect'); x.ok(`Calcul exact en ${(performance.now() - t).toFixed(0)} ms.`);
  }]);
});
demo(A, 'manette', 'Manette de jeu', 'Boutons et sticks d\'une manette Bluetooth.', x => {
  need(nav.getGamepads, 'getGamepads'); x.note("Associe la manette dans les Réglages, puis appuie sur un de ses boutons."); const v = x.vals('Manette', 'Boutons pressés', 'Sticks');
  x.frames(() => { const p = [...nav.getGamepads()].find(Boolean); if (!p) return;
    v({ Manette: p.id, 'Boutons pressés': p.buttons.map((b, i) => b.pressed ? i : '').filter(q => q !== '').join(', ') || 'aucun', Sticks: p.axes.map(a => a.toFixed(1)).join(' / ') }); x.ok('Manette détectée.'); });
});
demo(A, 'plein', 'Plein écran', "Selon MDN, réservé à l'iPad et absent sur iPhone.", x => {
  x.buttons(['Passer en plein écran', async () => { need(document.documentElement.requestFullscreen, 'requestFullscreen'); await document.documentElement.requestFullscreen(); x.ok('Plein écran accordé.'); }],
    ['Quitter', () => document.fullscreenElement && document.exitFullscreen(), true]);
});
demo(A, 'appareil', "Informations sur l'appareil", 'Ce que la page peut lire sans autorisation.', x => {
  const v = x.vals('Écran', 'Densité', 'Orientation', 'Cœurs annoncés', 'Langue', 'Fuseau horaire', 'Thème', 'Animations réduites', 'Contraste élevé', 'Points tactiles', 'Couleurs P3', 'Mode');
  const q = s => matchMedia(s).matches;
  const upd = () => v({ Écran: `${screen.width} × ${screen.height}`, Densité: devicePixelRatio, Orientation: q('(orientation: portrait)') ? 'portrait' : 'paysage', 'Cœurs annoncés': nav.hardwareConcurrency ?? 'absent',
    Langue: nav.language, 'Fuseau horaire': Intl.DateTimeFormat().resolvedOptions().timeZone, Thème: q('(prefers-color-scheme: dark)') ? 'sombre' : 'clair', 'Animations réduites': q('(prefers-reduced-motion: reduce)') ? 'oui' : 'non',
    'Contraste élevé': q('(prefers-contrast: more)') ? 'oui' : 'non', 'Points tactiles': nav.maxTouchPoints, 'Couleurs P3': q('(color-gamut: p3)') ? 'oui' : 'non', Mode: installed ? 'app' : 'onglet' });
  upd(); x.on(window, 'resize', upd); x.ok('Informations lues.');
  x.note('Safari limite volontairement le nombre de cœurs annoncé, selon MDN.');
});

// [nom, présent ici, attendu selon MDN 8.1.14 pour Safari iOS 27.3]
// AR Quick Look n'a pas de fiche dans ces données : aucun écart n'est calculé.
const AR = !!el('a').relList.supports?.('ar');
const APIS = [
  ['NFC', 'NDEFReader' in window, false], ['Bluetooth', 'bluetooth' in nav, false], ['USB', 'usb' in nav, false], ['Port série', 'serial' in nav, false],
  ['Périphériques HID', 'hid' in nav, false], ['MIDI', 'requestMIDIAccess' in nav, false], ['Batterie', 'getBattery' in nav, false], ['Vibration', 'vibrate' in nav, false],
  ['Contacts', 'contacts' in nav, false], ['Capteur de lumière', 'AmbientLightSensor' in window, false], ['Type de connexion réseau', 'connection' in nav, false],
  ['Synchronisation en arrière-plan', 'SyncManager' in window, false], ['Synchronisation périodique', 'PeriodicSyncManager' in window, false],
  ['Téléchargement en arrière-plan', 'BackgroundFetchManager' in window, false], ['Lecture de codes-barres', 'BarcodeDetector' in window, false],
  ['Accès direct aux fichiers', 'showOpenFilePicker' in window, false], ['Réalité augmentée (WebXR)', 'xr' in nav, false], ['Traduction intégrée', 'Translator' in window, false],
  ["Capture de l'écran", !!nav.mediaDevices?.getDisplayMedia, true], ["Clés d'accès", 'PublicKeyCredential' in window, true], ['Paiement (Payment Request)', 'PaymentRequest' in window, true],
  ['Pièces d\'identité (Digital Credentials)', 'DigitalCredential' in window, true], ['Modèles 3D (élément model)', 'HTMLModelElement' in window, true],
  ['Appels vidéo (WebRTC)', 'RTCPeerConnection' in window, true], ['Encodage vidéo (WebCodecs)', 'VideoDecoder' in window, true], ['WebTransport', 'WebTransport' in window, true],
  ['Réalité augmentée (AR Quick Look)', AR, AR], ['WebGPU', 'gpu' in nav, true], ['Notifications', 'Notification' in window, installed],
];
