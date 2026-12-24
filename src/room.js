// Photobooth rooms: create a room, share the code or invite link, and
// everyone shoots together on one shared background.
//
// How it works:
// - PeerJS (public broker) only introduces the browsers to each other;
//   photos travel peer-to-peer over WebRTC data channels. No photo is
//   uploaded to a server.
// - The host picks the shared background (a preset, or an uploaded image)
//   and it is sent to every guest, replacing each person's own background.
// - When the host presses shoot, everyone gets the same 10-second
//   countdown. At zero, each browser cuts its own person out of the camera
//   frame with MediaPipe selfie segmentation (full body, feathered edges)
//   and sends the cut-out to the host, who composes everyone onto the
//   shared background and sends the finished photo back to the room.

import { FilesetResolver, ImageSegmenter } from '../vendor/mediapipe/vision_bundle.js';
import { BOOTH_FRAMES, boothFrame, drawBoothFrame } from './photobooth.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
const peerIdFor = (code) => `unwrap-me-room-${code.toLowerCase()}`;

// ---- shared backgrounds -------------------------------------------------------
export const ROOM_BACKGROUNDS = [
  { id: 'christmas', name: 'christmas room' },
  { id: 'nordic', name: 'nordic night' },
  { id: 'candy', name: 'candy pink' },
  { id: 'cream', name: 'cream studio' },
  { id: 'gingham', name: 'red gingham' },
  { id: 'starry', name: 'starry night' },
];

function seededRand(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
function snow(c, w, h, n, seed, alpha = 0.9) {
  const rnd = seededRand(seed);
  c.fillStyle = `rgba(255,252,245,${alpha})`;
  for (let i = 0; i < n; i++) {
    const r = 1.5 + rnd() * 4;
    c.beginPath(); c.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2); c.fill();
  }
}
function pine(c, x, y, s, color) {
  c.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const w = s * (1 - i * 0.24), yy = y - i * s * 0.42;
    c.beginPath();
    c.moveTo(x - w / 2, yy); c.lineTo(x + w / 2, yy); c.lineTo(x, yy - s * 0.62);
    c.closePath(); c.fill();
  }
  c.fillStyle = '#5a3d26';
  c.fillRect(x - s * 0.05, y, s * 0.1, s * 0.22);
}
function garland(c, w, y, sag, colors, seed) {
  const rnd = seededRand(seed);
  c.strokeStyle = 'rgba(30,70,40,.85)';
  c.lineWidth = Math.max(3, w / 480);
  c.beginPath();
  c.moveTo(-20, y);
  c.quadraticCurveTo(w / 2, y + sag * 2, w + 20, y);
  c.stroke();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = -20 + (w + 40) * t;
    const yy = y + 2 * sag * 2 * t * (1 - t);
    c.fillStyle = colors[i % colors.length];
    c.beginPath(); c.arc(x, yy + 8, 7 + rnd() * 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)';
    c.beginPath(); c.arc(x - 2, yy + 5, 2.4, 0, Math.PI * 2); c.fill();
  }
}

export function drawRoomBackground(c, w, h, bg, customImg = null) {
  if (bg?.kind === 'custom' && customImg) {
    const s = Math.max(w / customImg.width, h / customImg.height);
    c.drawImage(customImg, (w - customImg.width * s) / 2, (h - customImg.height * s) / 2, customImg.width * s, customImg.height * s);
    return;
  }
  const id = bg?.id ?? 'christmas';
  const grad = (stops) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    stops.forEach(([t, col]) => g.addColorStop(t, col));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  };
  if (id === 'christmas') {
    grad([[0, '#7a1f28'], [0.72, '#9c2b33'], [1, '#5e1a20']]);
    c.fillStyle = '#f3e7d3';
    c.fillRect(0, h * 0.82, w, h * 0.18);
    garland(c, w, h * 0.04, h * 0.07, ['#e8b64c', '#c3303a', '#2e6b3e', '#fbf6ec'], 11);
    pine(c, w * 0.09, h * 0.86, h * 0.52, '#1e4d2e');
    pine(c, w * 0.92, h * 0.88, h * 0.62, '#265c38');
    pine(c, w * 0.82, h * 0.84, h * 0.36, '#1e4d2e');
    snow(c, w, h * 0.8, 90, 7, 0.55);
  } else if (id === 'nordic') {
    grad([[0, '#10243a'], [0.7, '#1d3d5c'], [1, '#2c5878']]);
    c.fillStyle = '#f7f3e8';
    c.beginPath(); c.arc(w * 0.84, h * 0.16, h * 0.07, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#eef3f6';
    c.beginPath();
    c.moveTo(0, h * 0.84);
    c.quadraticCurveTo(w * 0.3, h * 0.74, w * 0.55, h * 0.83);
    c.quadraticCurveTo(w * 0.8, h * 0.9, w, h * 0.82);
    c.lineTo(w, h); c.lineTo(0, h);
    c.fill();
    for (let i = 0; i < 7; i++) pine(c, w * (0.05 + i * 0.15), h * (0.86 + (i % 2) * 0.03), h * (0.3 + (i % 3) * 0.09), '#14301f');
    snow(c, w, h, 170, 23);
  } else if (id === 'candy') {
    grad([[0, '#ffd9e4'], [0.75, '#ffb7cd'], [1, '#ff9dbd']]);
    const rnd = seededRand(31);
    for (let i = 0; i < 46; i++) {
      c.fillStyle = ['rgba(255,255,255,.5)', 'rgba(195,48,58,.28)', 'rgba(255,250,240,.65)'][i % 3];
      c.beginPath(); c.arc(rnd() * w, rnd() * h * 0.85, 8 + rnd() * 30, 0, Math.PI * 2); c.fill();
    }
    garland(c, w, h * 0.03, h * 0.06, ['#c3303a', '#ffffff', '#ff7fa5', '#e8b64c'], 41);
    c.fillStyle = '#fff0f4';
    c.fillRect(0, h * 0.86, w, h * 0.14);
  } else if (id === 'cream') {
    grad([[0, '#fbf6ec'], [0.78, '#f3e7d3'], [1, '#e8d5b5']]);
    c.fillStyle = 'rgba(195,48,58,.16)';
    const step = w / 22;
    for (let y = step / 2; y < h * 0.84; y += step)
      for (let x = step / 2; x < w; x += step) { c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.fill(); }
    garland(c, w, h * 0.03, h * 0.055, ['#2e6b3e', '#c3303a', '#e8b64c'], 53);
    c.fillStyle = '#e2c9a4';
    c.fillRect(0, h * 0.86, w, h * 0.14);
  } else if (id === 'gingham') {
    c.fillStyle = '#fdf6ee';
    c.fillRect(0, 0, w, h);
    const cell = w / 14;
    c.fillStyle = 'rgba(195,48,58,.34)';
    for (let x = 0; x < w; x += cell * 2) c.fillRect(x, 0, cell, h);
    for (let y = 0; y < h; y += cell * 2) c.fillRect(0, y, w, cell);
    c.fillStyle = 'rgba(255,250,240,.88)';
    c.fillRect(0, h * 0.86, w, h * 0.14);
    garland(c, w, h * 0.03, h * 0.06, ['#2e6b3e', '#ffffff', '#e8b64c'], 67);
  } else { // starry
    grad([[0, '#141b3d'], [0.7, '#24306b'], [1, '#3a3f7d']]);
    const rnd = seededRand(71);
    for (let i = 0; i < 240; i++) {
      c.fillStyle = `rgba(255,250,230,${0.35 + rnd() * 0.65})`;
      const r = rnd() * 2.6 + 0.6;
      c.beginPath(); c.arc(rnd() * w, rnd() * h * 0.88, r, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = '#f7ecc8';
    c.beginPath(); c.arc(w * 0.14, h * 0.17, h * 0.075, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1b2450';
    c.beginPath(); c.arc(w * 0.165, h * 0.145, h * 0.065, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#20265a';
    c.fillRect(0, h * 0.87, w, h * 0.13);
  }
}

// ---- person cut-out (selfie segmentation) -------------------------------------
let segmenterPromise = null;
function loadSegmenter() {
  segmenterPromise ??= (async () => {
    const files = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite', delegate },
      runningMode: 'IMAGE',
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
    // CPU first: this tiny model runs fine there, and the GPU delegate
    // stalls the whole page each time the mask is read back
    return ImageSegmenter.createFromOptions(files, opts('CPU'))
      .catch(() => ImageSegmenter.createFromOptions(files, opts('GPU')));
  })();
  return segmenterPromise;
}

function frameCanvas(video, w = 1280, h = 720) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  const vw = video.videoWidth || w, vh = video.videoHeight || h;
  const s = Math.max(w / vw, h / vh);
  c.save();
  c.translate(w, 0);
  c.scale(-1, 1); // mirror, like the stage
  c.drawImage(video, (w - vw * s) / 2, (h - vh * s) / 2, vw * s, vh * s);
  c.restore();
  return cv;
}

// Cut the person out of a frame. The mask threshold is kept low and the
// mask is slightly dilated + feathered, so hair, hands and the whole body
// stay in — nothing of the person is clipped away.
export async function segmentMask(video, w = 1280, h = 720, lo = 0.3, hi = 0.62) {
  const segmenter = await loadSegmenter();
  const frame = frameCanvas(video, w, h);
  const result = segmenter.segment(frame);
  const mask = result.confidenceMasks?.[0];
  if (!mask) throw new Error('segmentation returned no mask');
  const conf = mask.getAsFloat32Array();
  const mw = mask.width, mh = mask.height;
  const maskCv = document.createElement('canvas');
  maskCv.width = mw; maskCv.height = mh;
  const mctx = maskCv.getContext('2d');
  const img = mctx.createImageData(mw, mh);
  let covered = 0;
  let mMinX = mw, mMinY = mh, mMaxX = -1, mMaxY = -1;
  for (let i = 0; i < conf.length; i++) {
    const a = clamp((conf[i] - lo) / (hi - lo)); // soft edge
    if (conf[i] > 0.5) covered++;
    if (conf[i] > 0.35) {
      const x = i % mw, y = (i / mw) | 0;
      if (x < mMinX) mMinX = x;
      if (x > mMaxX) mMaxX = x;
      if (y < mMinY) mMinY = y;
      if (y > mMaxY) mMaxY = y;
    }
    img.data[i * 4] = 255; img.data[i * 4 + 1] = 255; img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = Math.round(a * 255);
  }
  mctx.putImageData(img, 0, 0);
  result.close?.();
  const coverage = covered / conf.length;
  return { frame, maskCv, mw, mh, mMinX, mMinY, mMaxX, mMaxY, coverage, found: coverage > 0.02 && coverage < 0.97 && mMaxX >= 0 };
}

export async function cutOutPerson(video, w = 1280, h = 720) {
  const { frame, maskCv, mw, mh, mMinX, mMinY, mMaxX, mMaxY, coverage } = await segmentMask(video, w, h);
  const person = document.createElement('canvas');
  person.width = w; person.height = h;
  const pctx = person.getContext('2d');
  pctx.drawImage(frame, 0, 0);
  pctx.globalCompositeOperation = 'destination-in';
  pctx.filter = 'blur(2px)';
  // dilate a touch (draw the mask nudged in each direction) so edges,
  // hair and fingertips are never eaten into
  const d = Math.max(2, w / 480);
  for (const [dx, dy] of [[0, 0], [-d, 0], [d, 0], [0, -d], [0, d]])
    pctx.drawImage(maskCv, dx, dy, w, h);
  pctx.filter = 'none';

  // trim to the person's bounding box (from the mask, with a little padding)
  if (mMaxX < 0) return { canvas: person, coverage, found: false };
  let minX = Math.floor((mMinX / mw) * w), maxX = Math.ceil(((mMaxX + 1) / mw) * w);
  let minY = Math.floor((mMinY / mh) * h), maxY = Math.ceil(((mMaxY + 1) / mh) * h);
  const pad = 14;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
  const cut = document.createElement('canvas');
  cut.width = maxX - minX + 1;
  cut.height = maxY - minY + 1;
  cut.getContext('2d').drawImage(person, minX, minY, cut.width, cut.height, 0, 0, cut.width, cut.height);
  return { canvas: cut, coverage, found: coverage > 0.02 && coverage < 0.97 };
}

// compose everyone onto the shared background, side by side, full body
export function composeRoomPhoto(people, bg, customImg, frameId) {
  const W = 1920, H = 1080;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  drawRoomBackground(c, W, H, bg, customImg);
  const n = Math.max(1, people.length);
  const slotW = W / n;
  people.forEach((person, i) => {
    const img = person.img;
    const maxH = H * 0.94;
    const maxW = slotW * (n === 1 ? 0.86 : 1.18); // a slight overlap reads as a group
    const s = Math.min(maxH / img.height, maxW / img.width);
    const dw = img.width * s, dh = img.height * s;
    const cx = slotW * (i + 0.5);
    // soft shadow so nobody floats
    c.save();
    c.fillStyle = 'rgba(20,12,8,.28)';
    c.beginPath();
    c.ellipse(cx, H - 34, dw * 0.34, 26, 0, 0, Math.PI * 2);
    c.filter = 'blur(10px)';
    c.fill();
    c.restore();
    c.drawImage(img, cx - dw / 2, H - dh - 18, dw, dh);
  });
  drawBoothFrame(c, W, H, boothFrame(frameId), performance.now() / 1000);
  return cv;
}

const loadImg = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// ---- the room itself ------------------------------------------------------------
export function initRoom(deps) {
  const { video, toast, startCountdown, cancelCountdown, showPhotoResult, mediaStamp, putAwayStickers } = deps;
  const room = {
    role: null, // 'host' | 'guest'
    code: null,
    peer: null,
    conns: new Map(), // peerId -> { conn, name }
    hostConn: null,
    name: '',
    background: { kind: 'preset', id: 'christmas' },
    customImg: null,
    frameId: 'christmas',
    participants: [],
    shoot: null, // { id, cutouts: Map, timer }
    previewTimer: null,
    previewBusy: false,
    previewMask: null,
    previewShot: null,
    previewFrameTimer: null,
    previewPerson: null,
  };
  let peerJsPromise = null;
  const loadPeerJs = () => {
    peerJsPromise ??= new Promise((resolve, reject) => {
      if (window.Peer) return resolve(window.Peer);
      const script = document.createElement('script');
      script.src = 'vendor/peerjs.min.js';
      script.onload = () => resolve(window.Peer);
      script.onerror = () => reject(new Error('peerjs failed to load'));
      document.head.append(script);
    });
    return peerJsPromise;
  };

  const myName = () => $('#roomName').value.trim() || (room.role === 'host' ? 'host' : 'guest');
  const inviteLink = () => `${location.origin}${location.pathname}?room=${room.code}`;

  function setStatus(text) { $('#roomStatus').textContent = text; }
  function syncUi() {
    const inRoom = !!room.role;
    $('#roomSetup').hidden = inRoom;
    $('#roomMain').hidden = !inRoom;
    if (!inRoom) return;
    $('#roomCode').textContent = room.code;
    $('#roomRole').textContent = room.role === 'host' ? 'you are the host' : 'you joined as a guest';
    // participant names arrive from other people's browsers: render them
    // as text, never as HTML, so a crafted name cannot run script here
    $('#roomPeople').replaceChildren(...room.participants.map((p) => {
      const li = document.createElement('li');
      li.textContent = `${String(p.name ?? 'guest').slice(0, 40)}${p.host ? ' · host' : ''}${p.me ? ' · you' : ''}`;
      return li;
    }));
    $('#roomShoot').hidden = room.role !== 'host';
    $('#roomGuestNote').hidden = room.role === 'host';
    $('#bgGrid').classList.toggle('locked', room.role !== 'host');
    $('#roomBgUploadLabel').hidden = room.role !== 'host';
    for (const btn of $('#bgGrid').children)
      btn.classList.toggle('selected', room.background.kind === 'preset' && btn.dataset.bg === room.background.id);
    $('#roomFrame').value = room.frameId;
    $('#roomFrame').disabled = room.role !== 'host';
  }
  function broadcast(msg) {
    for (const { conn } of room.conns.values()) if (conn.open) conn.send(msg);
  }
  function roomStateMsg() {
    return {
      type: 'state',
      participants: room.participants.map(({ name, host }) => ({ name, host })),
      background: room.background,
      frameId: room.frameId,
    };
  }
  function refreshParticipants() {
    if (room.role !== 'host') return;
    room.participants = [
      { name: myName(), host: true, me: true },
      ...[...room.conns.values()].map(({ name }) => ({ name, host: false })),
    ];
    syncUi();
    broadcast(roomStateMsg());
  }

  async function applyBackground(bg) {
    room.background = bg;
    room.customImg = bg.kind === 'custom' ? await loadImg(bg.dataUrl).catch(() => null) : null;
    syncUi();
    drawPreview();
  }

  // live preview: you, cut out, on the shared background. Each preview is
  // one coherent snapshot — the person and their mask come from the same
  // instant, so moving never leaves a white patch of your real room inside
  // a stale mask. Snapshots refresh about twice a second on the CPU
  // delegate, which keeps the panel responsive; the final photo is cut
  // fresh at full size when the countdown ends.
  function drawPreview() {
    const cv = $('#roomPreview');
    if (!cv || $('#roomView').hidden || document.hidden) return;
    const c = cv.getContext('2d');
    drawRoomBackground(c, cv.width, cv.height, room.background, room.customImg);
    if (!video.videoWidth) {
      c.fillStyle = 'rgba(42,28,20,.75)';
      c.font = '600 22px Caveat, cursive';
      c.textAlign = 'center';
      c.fillText('turn on the camera to see yourself here', cv.width / 2, cv.height / 2);
      return;
    }
    if (room.previewShot) c.drawImage(room.previewShot, 0, 0, cv.width, cv.height);
  }
  async function updatePreviewShot() {
    if ($('#roomView').hidden || document.hidden || !video.videoWidth || room.previewBusy) return;
    room.previewBusy = true;
    try {
      const { frame, maskCv, found } = await segmentMask(video, 480, 270, 0.42, 0.7);
      if (found) {
        const shot = document.createElement('canvas');
        shot.width = frame.width;
        shot.height = frame.height;
        const sctx = shot.getContext('2d');
        sctx.drawImage(frame, 0, 0);
        sctx.globalCompositeOperation = 'destination-in';
        sctx.filter = 'blur(1px)';
        sctx.drawImage(maskCv, 0, 0, shot.width, shot.height);
        room.previewShot = shot;
        drawPreview();
      }
    } catch { /* segmenter still loading */ }
    room.previewBusy = false;
  }
  function startPreview() {
    stopPreview();
    drawPreview();
    const tick = async () => {
      await updatePreviewShot();
      if (!$('#roomView').hidden) room.previewTimer = setTimeout(tick, 450);
    };
    tick();
  }
  function stopPreview() {
    if (room.previewTimer) clearTimeout(room.previewTimer);
    room.previewTimer = null;
  }

  function openRoom() {
    buildBgGrid();
    $('#roomView').hidden = false;
    deps.onPanel?.(true);
    deps.setState('card');
    syncUi();
    startPreview();
    loadSegmenter().catch(() => toast('the person cut-out model could not load', 3200));
  }
  function closeRoom() {
    $('#roomView').hidden = true;
    deps.onPanel?.(false);
    stopPreview();
    deps.setState('live');
  }
  function buildBgGrid() {
    const grid = $('#bgGrid');
    if (grid.children.length) return;
    for (const bg of ROOM_BACKGROUNDS) {
      const btn = document.createElement('button');
      btn.className = 'bg-choice';
      btn.dataset.bg = bg.id;
      const cv = document.createElement('canvas');
      cv.width = 320; cv.height = 180;
      drawRoomBackground(cv.getContext('2d'), 320, 180, { kind: 'preset', id: bg.id });
      const name = document.createElement('span');
      name.className = 'fname';
      name.textContent = bg.name;
      btn.append(cv, name);
      btn.addEventListener('click', async () => {
        if (room.role !== 'host') { toast('only the host picks the background', 2200); return; }
        await applyBackground({ kind: 'preset', id: bg.id });
        broadcast(roomStateMsg());
      });
      grid.append(btn);
    }
    const frameSel = $('#roomFrame');
    frameSel.innerHTML = BOOTH_FRAMES.map((f) => `<option value="${f.id}">${f.name}</option>`).join('');
    frameSel.value = room.frameId;
    frameSel.addEventListener('change', () => {
      if (room.role !== 'host') return;
      room.frameId = frameSel.value;
      broadcast(roomStateMsg());
    });
  }

  async function createRoom(attempt = 0) {
    const Peer = await loadPeerJs().catch(() => null);
    if (!Peer) { toast('could not load the room connection library', 3200); return; }
    room.code = makeCode();
    setStatus('creating your room…');
    const peer = new Peer(peerIdFor(room.code));
    room.peer = peer;
    peer.on('open', () => {
      room.role = 'host';
      room.name = myName();
      setStatus('room ready — share the code or invite link');
      refreshParticipants();
      toast(`room ${room.code} is open ♡`, 3000);
    });
    peer.on('connection', (conn) => {
      conn.on('open', () => {
        room.conns.set(conn.peer, { conn, name: 'guest' });
      });
      conn.on('data', (msg) => onGuestMessage(conn, msg));
      conn.on('close', () => {
        const who = room.conns.get(conn.peer)?.name;
        room.conns.delete(conn.peer);
        refreshParticipants();
        if (who) toast(`${who} left the room`, 2400);
      });
    });
    peer.on('error', (err) => {
      if (err.type === 'unavailable-id' && attempt < 4) { peer.destroy(); createRoom(attempt + 1); return; }
      setStatus(`room connection trouble: ${err.type ?? err.message}`);
    });
  }

  async function joinRoom(code) {
    const Peer = await loadPeerJs().catch(() => null);
    if (!Peer) { toast('could not load the room connection library', 3200); return; }
    room.code = code.toUpperCase().trim();
    if (!room.code) { toast('type the room code first', 2200); return; }
    setStatus('joining the room…');
    const peer = new Peer();
    room.peer = peer;
    peer.on('open', () => {
      const conn = peer.connect(peerIdFor(room.code), { reliable: true });
      room.hostConn = conn;
      conn.on('open', () => {
        room.role = 'guest';
        room.name = myName();
        conn.send({ type: 'hello', name: room.name });
        setStatus('you are in — the host picks the background and presses shoot');
        syncUi();
        toast(`joined room ${room.code} ♡`, 3000);
      });
      conn.on('data', onHostMessage);
      conn.on('close', () => {
        toast('the host closed the room', 3000);
        leaveRoom();
      });
      setTimeout(() => {
        if (room.role !== 'guest') setStatus('could not reach that room — check the code, and that the host still has it open');
      }, 9000);
    });
    peer.on('error', (err) => {
      if (err.type === 'peer-unavailable') setStatus('no room with that code — check it and try again');
      else setStatus(`room connection trouble: ${err.type ?? err.message}`);
    });
  }

  function leaveRoom() {
    broadcast({ type: 'room-closed' });
    room.peer?.destroy();
    room.role = null;
    room.code = null;
    room.peer = null;
    room.conns.clear();
    room.hostConn = null;
    room.participants = [];
    room.shoot = null;
    setStatus('');
    syncUi();
  }

  async function onGuestMessage(conn, msg) {
    if (msg.type === 'hello') {
      const entry = room.conns.get(conn.peer);
      const guestName = typeof msg.name === 'string' && msg.name.trim()
        ? msg.name.trim().slice(0, 40) : 'guest';
      if (entry) entry.name = guestName;
      refreshParticipants();
      toast(`${guestName} joined the room ♡`, 2600);
    } else if (msg.type === 'cutout' && room.shoot && msg.shootId === room.shoot.id) {
      room.shoot.cutouts.set(conn.peer, msg);
      toast(`got ${msg.name}'s photo (${room.shoot.cutouts.size + 1} of ${room.participants.length})`, 2000);
      maybeCompose();
    }
  }

  async function onHostMessage(msg) {
    if (msg.type === 'state') {
      room.participants = (Array.isArray(msg.participants) ? msg.participants : [])
        .map((p) => {
          const name = typeof p?.name === 'string' && p.name.trim()
            ? p.name.trim().slice(0, 40) : 'guest';
          return { name, host: !!p?.host, me: !p?.host && name === room.name };
        });
      room.frameId = msg.frameId ?? room.frameId;
      await applyBackground(msg.background);
      syncUi();
    } else if (msg.type === 'shoot') {
      beginCountdown(msg.shootId);
    } else if (msg.type === 'cancel-shoot') {
      cancelCountdown(false);
      toast('the host cancelled the shoot', 2400);
    } else if (msg.type === 'result') {
      const img = await loadImg(msg.dataUrl);
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      showPhotoResult(cv, msg.name, 'your room photo ♡');
    } else if (msg.type === 'room-closed') {
      toast('the host closed the room', 3000);
      leaveRoom();
    }
  }

  function beginCountdown(shootId) {
    closeRoomPanelOnly();
    putAwayStickers?.();
    deps.setState('live');
    startCountdown(10, 'room photo — strike a pose, full body in frame', () => captureAndSend(shootId), {
      kind: 'room',
      cancelLabel: room.role === 'host' ? 'cancel shoot' : 'skip this one',
      onCancel: () => {
        if (room.role === 'host') {
          broadcast({ type: 'cancel-shoot' });
          room.shoot = null;
          toast('shoot cancelled', 2000);
        }
      },
    });
  }
  function closeRoomPanelOnly() {
    $('#roomView').hidden = true;
    deps.onPanel?.(false);
    stopPreview();
  }

  async function captureAndSend(shootId) {
    toast('cutting you out of your background…', 2200);
    let cut = null;
    for (let attempt = 0; attempt < 3 && !cut?.found; attempt++) {
      try { cut = await cutOutPerson(video, 1280, 720); } catch { /* retry */ }
      if (!cut?.found) await new Promise((r) => setTimeout(r, 250));
    }
    if (!cut?.found) toast('I could not find you in frame — sending what I have', 3000);
    const dataUrl = cut.canvas.toDataURL('image/png');
    if (room.role === 'host') {
      if (room.shoot && room.shoot.id === shootId) {
        room.shoot.cutouts.set('host', { name: myName(), dataUrl });
        maybeCompose();
      }
    } else if (room.hostConn?.open) {
      room.hostConn.send({ type: 'cutout', shootId, name: myName(), dataUrl });
      toast('sent to the host — composing the group photo…', 3000);
    }
  }

  async function maybeCompose() {
    const shoot = room.shoot;
    if (!shoot || shoot.composing) return;
    if (shoot.cutouts.size < room.participants.length) return;
    shoot.composing = true;
    clearTimeout(shoot.timer);
    await composeAndShare(shoot);
  }
  async function composeAndShare(shoot) {
    if (!shoot.cutouts.size) { room.shoot = null; return; }
    toast('composing everyone onto the shared background…', 2600);
    const ordered = [...shoot.cutouts.entries()]
      .sort(([a], [b]) => (a === 'host' ? -1 : b === 'host' ? 1 : 0));
    const people = [];
    for (const [, cut] of ordered) people.push({ name: cut.name, img: await loadImg(cut.dataUrl) });
    const photo = composeRoomPhoto(people, room.background, room.customImg, room.frameId);
    const name = `photobooth-room-${room.code}-${mediaStamp()}.jpg`;
    showPhotoResult(photo, name, 'your room photo ♡');
    broadcast({ type: 'result', name, dataUrl: photo.toDataURL('image/jpeg', 0.9) });
    room.shoot = null;
  }

  function hostShoot() {
    if (room.role !== 'host') return;
    if (!video.videoWidth) { toast('turn on the camera first', 2600); return; }
    const shootId = `${Date.now()}`;
    room.shoot = { id: shootId, cutouts: new Map(), composing: false, timer: null };
    broadcast({ type: 'shoot', shootId });
    beginCountdown(shootId);
    // compose with whoever sent a photo if someone drops out
    room.shoot.timer = setTimeout(() => {
      if (room.shoot && room.shoot.id === shootId && !room.shoot.composing) {
        room.shoot.composing = true;
        composeAndShare(room.shoot);
      }
    }, 45000);
  }

  // ---- wiring ------------------------------------------------------------------
  $('#roomBtn').addEventListener('click', openRoom);
  $('#roomClose').addEventListener('click', closeRoom);
  $('#roomCreate').addEventListener('click', () => createRoom());
  $('#roomJoin').addEventListener('click', () => joinRoom($('#roomJoinCode').value));
  $('#roomLeave').addEventListener('click', leaveRoom);
  $('#roomShoot').addEventListener('click', hostShoot);
  $('#roomCopyLink').addEventListener('click', async () => {
    const link = inviteLink();
    try {
      await navigator.clipboard.writeText(link);
      toast('invite link copied ♡', 2400);
    } catch {
      prompt('copy your invite link:', link);
    }
  });
  $('#roomCopyCode').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      toast('room code copied ♡', 2000);
    } catch {
      prompt('your room code:', room.code);
    }
  });
  $('#roomBgUpload').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || room.role !== 'host') return;
    const img = await loadImg(URL.createObjectURL(file));
    const cv = document.createElement('canvas');
    const s = Math.min(1, 1600 / img.width);
    cv.width = Math.round(img.width * s);
    cv.height = Math.round(img.height * s);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    await applyBackground({ kind: 'custom', dataUrl: cv.toDataURL('image/jpeg', 0.85) });
    broadcast(roomStateMsg());
    toast('your photo is now the shared background ♡', 2800);
  });

  // arriving from an invite link: prefill the code and open the panel
  const invited = new URLSearchParams(location.search).get('room');
  if (invited) {
    $('#roomJoinCode').value = invited.toUpperCase();
    setStatus(`you were invited to room ${invited.toUpperCase()} — turn on the camera, then join`);
    buildBgGrid();
    $('#roomView').hidden = false;
    deps.onPanel?.(true);
    startPreview();
  }
  return room;
}
