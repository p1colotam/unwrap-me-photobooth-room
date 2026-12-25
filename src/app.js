import { HandLandmarker, FaceLandmarker, FilesetResolver } from '../vendor/mediapipe/vision_bundle.js';
import { Renderer } from './render.js';
import { PAPERS, makePaper, makeCrinkle, drawSeam, Cover, scrapShape, ripShape } from './paper.js';
import { Ribbon, bowSprite } from './ribbon.js';
import { FX, Flaps, makeScrap, makeBubbleBall } from './fx.js';
import { Bubbles } from './bubbles.js';
import { Stickers, stickerSprite } from './stickers.js';
import { Puffy } from './puffy.js';
import { PeekBooth } from './booth.js';
import { GestureEngine } from './hands.js';
import { makeHand } from './synth.js';
import { Sound, BlowDetector } from './audio.js';
import { startRecorder, extFor } from './recorder.js';
import { fakeCamera } from './fakecam.js';
import { F } from './fonts.js';
import { BOOTH_FRAMES, boothFrame, drawBoothFrame, drawFramePreview, composeBoothPhoto, BOOTH_COUNTS, layoutsForCount, boothLayout, drawLayoutPreview, composeLayoutPhoto, layoutCells } from './photobooth.js';
import { addToGallery, listGallery, countGallery, deleteFromGallery, makeThumb, zipStore, galleryPersistent } from './gallery.js';
import { initRoom } from './room.js';

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const FAKE = params.has('fake');
const NOMIC = params.has('nomic');
// ?tick: drive the loop with a timer (for hidden previews, where rAF stalls)
const schedule = params.has('tick') ? (f) => setTimeout(() => f(performance.now()), 16) : (f) => requestAnimationFrame(f);

// how things feel
const TUNE = {
  tearR: 16, // fingertip tear radius, stage px at 1080: a moderate patch at a time
  ripMs: 950, // ripping it open: the halves fly off
  wrapMs: 1050, // the new paper sliding in
  revealPaper: 0.2, // paper left (share of the sheet) for the ta-da:
                    // 80% unwrapped + the bow untied + the mist blown
                    // away counts as done
  revealTissue: 0.15, // mist left: blow at least 85% of it away
  maxRecord: 60,
};

// ---- stage ----------------------------------------------------------------------

const stage = $('#stage');
const ui = $('#ui');
const sctx = stage.getContext('2d');
const uctx = ui.getContext('2d');
const frameOverlay = $('#frameOverlay'); // the chosen photobooth frame, live over the stage
const octx = frameOverlay.getContext('2d');
const glCanvas = document.createElement('canvas');
const renderer = new Renderer(glCanvas);
renderer.upload('crinkle', makeCrinkle());
const fx = new FX();
fx.onBounce = () => sound?.rattle(0.15);
const ribbon = new Ribbon();
const puffy = new Puffy(); // the sheet of puffy stickers
puffy.coverAt = (x, y) => paperCover.at(x, y);
const booth = new PeekBooth(); // four photos as you unwrap, then a photo strip
let runAt = 0; // when this wrapping began
const noTearUntil = new Map(); // hand id -> time: just put a sticker down, so that finger doesn't tear
const stickers = new Stickers();
const engine = new GestureEngine();
let W = 1920, H = 1080, MIN = 1080, K = 1;
let paperCover, tissueCover, flaps, bubbles;
let paperIdx = Math.max(0, PAPERS.findIndex((p) => p.id === params.get('paper')));
let paperCanvas = null, nextCanvas = null;
// on a phone the frame follows the screen's orientation (a saved wide frame
// on a portrait phone would crop the bow clean off the right edge)
let frame = ['wide', 'tall'].includes(params.get('frame')) ? params.get('frame')
  : Math.min(innerWidth, innerHeight) <= 700 ? (innerHeight > innerWidth ? 'tall' : 'wide')
  : (() => { try { return localStorage.getItem('uw-frame'); } catch { return null; } })() || (innerHeight > innerWidth ? 'tall' : 'wide');
const spec = () => PAPERS[paperIdx % PAPERS.length];

function buildPaper(idx, seam = false) {
  const sp = PAPERS[idx % PAPERS.length];
  const cv = makePaper(sp, W, H, 11 + idx * 17);
  const c = cv.getContext('2d');
  if (seam) drawSeam(c, W, H, K);
  return cv;
}

// each paper's sticker sits on it, bottom left; pinch it to peel it off
function newSticker(idx, popIn = false) {
  const tall = H > W;
  stickers.setPaper(stickerSprite(PAPERS[idx % PAPERS.length], MIN * 0.085), W * (tall ? 0.27 : 0.2), H * (tall ? 0.8 : 0.74), -0.2, popIn);
}

function setFrame(kind, remember = false) {
  frame = kind;
  if (remember) try { localStorage.setItem('uw-frame', kind); } catch {}
  [W, H] = kind === 'tall' ? [1080, 1920] : [1920, 1080];
  MIN = Math.min(W, H);
  K = MIN / 1080;
  stage.width = ui.width = frameOverlay.width = W;
  stage.height = ui.height = frameOverlay.height = H;
  renderer.resize(W, H);
  paperCover = new Cover(W, H, 0.5, 24 * K);
  tissueCover = new Cover(W, H, 0.25, 40 * K);
  flaps = new Flaps(W, H);
  bubbles = new Bubbles(W, H);
  stickers.resize(W, H);
  puffy.resize(W, H);
  newSticker(paperIdx);
  paperCanvas = buildPaper(paperIdx, paperIdx > 0);
  fx.paper = paperCanvas;
  renderer.upload('paperA', paperCanvas);
  fx.resize(W, H);
  ribbon.layout(W, H, spec());
  ribbon.reset(spec());
  bowUntied = false;
  bowGateToast = false;
  mistGateToast = false;
  revealed = null;
  ripAnim = wrapAnim = null;
  document.body.dataset.frame = kind;
  $('#frameBtn .word').textContent = kind === 'tall' ? '16:9' : '9:16';
  engine.reset();
  updateSafe();
}

// which part of the stage the window shows (object-fit cover / contain)
let view = { s: 1, ox: 0, oy: 0 };
const safe = { x: 0, y: 0 };
function updateSafe() {
  // fill the window when the frame's orientation matches the screen's;
  // a mismatched frame letterboxes instead of cropping the bow off-screen
  const cover = (frame === 'tall') === (innerHeight >= innerWidth);
  document.body.dataset.fit = cover ? 'cover' : 'contain';
  const s = cover ? Math.max(innerWidth / W, innerHeight / H) : Math.min(innerWidth / W, innerHeight / H);
  view = { s, ox: (innerWidth - W * s) / 2, oy: (innerHeight - H * s) / 2 };
  safe.x = Math.max(0, -view.ox / s);
  safe.y = Math.max(0, -view.oy / s);
  // where the buttons start, in stage px: the sticker sheet keeps above them
  const bar = document.querySelector('.dock')?.getBoundingClientRect();
  puffy.setSafe(safe.x, bar && bar.height ? (bar.top - view.oy) / s : Infinity);
}
addEventListener('resize', updateSafe);
// phone browser chrome (URL bar) and rotation change the visible area too
visualViewport?.addEventListener('resize', updateSafe);
addEventListener('orientationchange', () => setTimeout(updateSafe, 250));
const toStagePx = (cx, cy) => ({ x: (cx - view.ox) / view.s, y: (cy - view.oy) / view.s });

// ---- world state ------------------------------------------------------------------

let state = 'start'; // start | live | rec-countdown | recording | processing | review | card
let sound = null;
let musicOn = params.has('nomusic') ? false : (() => { try { return localStorage.getItem('uw-music') !== 'off'; } catch { return true; } })();
let showCursors = true;
let lastOut = null;
let shake = 0, flash = 0;
let ripAnim = null, wrapAnim = null; // { t0, x }
let revealed = null; // { at, shotTaken, sprite }
const held = new Map(); // hand id -> 'ribbon' | 'scrap'
let tearLevel = 0, tearDist = 0;
const lastRipSound = new Map();
let rattles = 0, tornOnce = false, grabbedOnce = false, untiedOnce = false, scrunchedOnce = false, peeledOnce = false, poppedOnce = false, puffyOnce = false;
let bowUntied = false; // the bow must be untied by hand before the ta-da
let bowGateToast = false, mistGateToast = false;
let pops = 0, lastPopSound = 0, bubblesDirty = false;
let blow = null, blowLevel = 0, blowAcc = 0, wispAcc = 0, tissueHintAt = 0;
let faceLm = null, face = null, lipsOn = 0, blowAt = null;
let headBow = null; // smoothed placement of the bow on your head

function setState(s) {
  state = s;
  document.body.dataset.state = s;
  $('#recBtn .word').textContent = s === 'recording' ? 'stop' : 'record';
  const live = ['live', 'recording'].includes(s);
  $('#recBtn').disabled = !live;
  $('#photoBtn').disabled = !live;
  $('#boothBtn').disabled = !live;
  $('#galleryBtn').disabled = ['recording', 'processing', 'rec-countdown'].includes(s);
  $('#roomBtn').disabled = ['recording', 'processing', 'rec-countdown'].includes(s);
  $('#wrapBtn').disabled = !live;
  $('#frameBtn').disabled = s !== 'live';
  $('#stickersBtn').disabled = !live;
}

// the sheet of puffy stickers: slides in and out
function setPuffy(open) {
  puffy.toggle(open);
  document.body.classList.toggle('sheet-open', puffy.open); // the hint note moves out of its way
  $('#stickersBtn .word').textContent = puffy.open ? 'put away' : 'stickers';
  if (puffy.open) sound?.crinkle(4, 0.07);
  updateSafe(); // (the buttons may have moved: keep the sheet above them)
}

function setMusic(on, remember = true) {
  musicOn = on;
  if (remember) try { localStorage.setItem('uw-music', on ? 'on' : 'off'); } catch {}
  if (sound) on ? sound.music.start() : sound.music.stop();
  $('#musicBtn .word').textContent = on ? 'music off' : 'music on';
}

// the mist (tissue) only clears by blowing: rubbing it with a hand does
// nothing but remind you, now and then, to blow
function tissueHint(now) {
  if (now - tissueHintAt < 8000) return;
  tissueHintAt = now;
  toast('hands won\'t clear the mist — pucker your lips and blow 💨', 2800);
}

function toast(msg, ms = 2600) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), ms);
}

// the paper note: one step at a time
let hintNow = '';
function updateHint() {
  let h;
  const paperLeft = paperCover.left();
  if (state === 'start') h = '';
  else if (ripAnim || wrapAnim) h = hintNow;
  else if (puffy.open && !puffyOnce) h = '<b>rest a fingertip</b> on a sticker till it peels off (or pinch it), then hold it still on your face';
  else if (revealed) h = 'ta-da! you\'re the present. sweep <b>both hands</b> in from the sides to wrap yourself up again';
  else if (tissueCover.left() > TUNE.revealTissue && paperLeft <= 0.35) h = 'the mist only clears when you <b>blow</b> — pucker your lips, or blow into the mic 💨';
  else if (paperLeft <= TUNE.revealPaper && ribbon.tied) h = '80% unwrapped! now <b>pinch the bow\'s tail between your fingertips</b> and pull to untie it 🎀';
  else if (paperLeft <= 0.35) h = 'almost there — <b>80% unwrapped</b>, the bow untied and the mist blown away counts as done ♡';
  else if (paperLeft < 0.5 && !bubbles.done) h = '<b>pop</b> the bubble wrap: poke it, pinch it, or run a flat hand over it · bunch your fingers to scrunch a handful';
  else if (!tornOnce && rattles < 2) h = 'make a <b>fist</b> and shake it: what\'s inside? then <b>point</b> to poke a hole';
  else if (!tornOnce) h = '<b>point</b> a finger to poke a hole and tear';
  else if (!peeledOnce && stickers.onPaper) h = '<b>pinch</b> the sticker to peel it off… then let go and it sticks to your cheek';
  else if (!grabbedOnce) h = '<b>pinch</b> a bit of paper (thumb to any finger) and pull it off · <b>swipe</b> a flat hand to rip';
  else if (!scrunchedOnce) h = 'bunch <b>all your fingers</b> to your thumb to grab a handful and scrunch it up, then open to toss it';
  else if (ribbon.tied && !untiedOnce) h = '<b>pinch</b> the bow\'s tail between your fingertips and pull to untie it';
  else h = 'pinch with <b>both hands</b> together and pull apart to tear a patch off';
  if (h !== hintNow) {
    hintNow = h;
    $('#hintText').innerHTML = h;
    $('#hint').classList.toggle('hidden', !h);
  }
}

// ---- camera + tracking -------------------------------------------------------------

const video = document.createElement('video');
video.playsInline = true;
video.muted = true;
let landmarker = null;
let newFrame = false, lastVT = -1, hasVideo = false;
function watchFrames() {
  if (!('requestVideoFrameCallback' in video)) return;
  const on = () => { newFrame = true; video.requestVideoFrameCallback(on); };
  video.requestVideoFrameCallback(on);
}

// what to say when the camera won't open
function cameraTrouble(err) {
  const n = err?.name ?? '';
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'the camera\'s blocked: allow it (the camera icon in the address bar), then try again';
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return 'no camera found: plug one in, then try again';
  if (n === 'NotReadableError' || n === 'AbortError' || n === 'TrackStartError') return 'your camera\'s busy in another app: close it, then try again';
  return 'this browser can\'t open the camera: try Chrome on a laptop or phone';
}

async function start() {
  $('#startBtn').disabled = true;
  $('#startNote').textContent = 'waking up the camera…';
  try {
    sound ??= new Sound();
    sound.resume();
    if (!FAKE && !navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no getUserMedia'), { name: 'NoMediaDevices' });
    const stream = FAKE
      ? fakeCamera(schedule)
      : await navigator.mediaDevices.getUserMedia({
        // portrait phone (e.g. Galaxy S25): ask for a portrait stream so the
        // 9:16 frame is filled by you, not by a centre crop of a landscape one
        video: innerHeight > innerWidth
          ? { width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30 }, facingMode: 'user' }
          : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' },
        audio: false,
      });
    video.srcObject = stream;
    await video.play();
  } catch (err) {
    console.warn('camera did not start', err);
    $('#startNote').textContent = cameraTrouble(err);
    $('#startBtn').disabled = false;
    return;
  }
  watchFrames();
  if (musicOn) sound.music.start();
  if (!FAKE && !NOMIC) {
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } })
      .then((mic) => (blow = new BlowDetector(sound.ctx, mic)))
      .catch(() => {});
  }
  document.body.classList.add('running');
  setState('live');
  window.demoUsage?.('camera_on'); // anonymous usage count (stella-demo-usage t.js); a no-op elsewhere
  runAt = performance.now();
  booth.reset();
  setTimeout(() => puffy.ready(), 1500); // make the puffy stickers before they're wanted
  updateSafe();
  toast('you\'re all wrapped up ♡', 2600);

  $('#modelNote').textContent = 'loading hand tracking…';
  try {
    const files = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.4,
      minHandPresenceConfidence: 0.35,
      minTrackingConfidence: 0.35,
    });
    landmarker = await HandLandmarker.createFromOptions(files, opts('GPU')).catch(() => HandLandmarker.createFromOptions(files, opts('CPU')));
    $('#modelNote').textContent = '';
    // your face: the bow goes on your head, and puckered lips blow the tissue away
    const faceOpts = (delegate) => ({
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
    });
    FaceLandmarker.createFromOptions(files, faceOpts('GPU'))
      .catch(() => FaceLandmarker.createFromOptions(files, faceOpts('CPU')))
      .then((f) => (faceLm = f))
      .catch((err) => console.warn('face tracking unavailable', err));
  } catch (err) {
    console.error(err);
    $('#modelNote').textContent = 'hand tracking failed to load. the keys and buttons still work';
  }
}

function coverGeo(vw, vh) {
  const s = Math.max(W / vw, H / vh);
  const dw = vw * s, dh = vh * s;
  return { vw, vh, dw, dh, ox: (W - dw) / 2, oy: (H - dh) / 2 };
}
let geo = null;
const toStage = (q) => ({ x: geo.ox + (1 - q.x) * geo.dw, y: geo.oy + q.y * geo.dh });

let detectT = 0;
function detect(now) {
  detectT = Math.max(now, detectT + 1);
  let res;
  try { res = landmarker.detectForVideo(video, detectT); } catch (err) { console.warn('hand tracking skipped a frame', err); return []; }
  return res.landmarks.map((lm, i) => ({ p: lm.map(toStage), w: res.worldLandmarks?.[i] ?? null }));
}

let faceT = 0, faceTick = 0, lastDetectAt = 0;
function readFace(now) {
  faceT = Math.max(now, faceT + 1);
  let res;
  try { res = faceLm.detectForVideo(video, faceT); } catch { return; }
  const lm = res.faceLandmarks?.[0];
  if (!lm) return;
  const shapes = res.faceBlendshapes?.[0]?.categories ?? [];
  const score = (n) => shapes.find((c) => c.categoryName === n)?.score ?? 0;
  const P = (i) => toStage(lm[i]);
  const l = P(234), r = P(454);
  const m = toStage({ x: (lm[13].x + lm[14].x) / 2, y: (lm[13].y + lm[14].y) / 2 });
  face = { top: P(10), eyeA: P(33), eyeB: P(263), w: Math.hypot(r.x - l.x, r.y - l.y), mouth: m, pucker: score('mouthPucker'), funnel: score('mouthFunnel'), at: now,
    // where stickers go: the apples of your cheeks, your forehead (to one side), your chin
    spots: { cheekA: P(50), cheekB: P(280), brow: mid(P(151), P(67)), chin: P(199) } };
  face.roll = faceRoll(face);
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function faceRoll(f) {
  let roll = Math.atan2(f.eyeB.y - f.eyeA.y, f.eyeB.x - f.eyeA.x);
  if (Math.abs(roll) > Math.PI / 2) roll += Math.PI; // the mirrored eye order
  return roll;
}
// the painted test camera has a person in a known place: give them a face too
function fakeFace(now) {
  const s = now / 1000;
  const px = 640 + Math.sin(s * 0.6) * 24, py = 300 + Math.sin(s * 0.9) * 6;
  const q = (x, y) => toStage({ x: x / 1280, y: y / 720 });
  const top = q(px, py - 128), a = q(px - 38, py + 4), b = q(px + 38, py + 4);
  face = { top, eyeA: a, eyeB: b, w: (216 / 1280) * geo.dw, mouth: q(px, py + 56), pucker: keys.has('b') ? 0.9 : 0, funnel: 0, at: now,
    spots: { cheekA: q(px - 60, py + 44), cheekB: q(px + 60, py + 44), brow: q(px - 46, py - 70), chin: q(px, py + 100) } };
  face.roll = faceRoll(face);
}

// ---- debug: the mouse is a hand, keys play scripted gestures --------------------------

const dbg = { down: false, shift: false, alt: false, x: 960, y: 540, script: null, lastActive: 0 };
const SCRIPTS = {
  // a fist shaken side to side
  shake: (t, at, s) => (t > 1000 ? null : [makeHand(at.x + Math.sin((t / 1000) * 2 * Math.PI * 3.4) * s * 0.9, at.y, s, 'fist')]),
  // pinch the bow's tail and pull it away
  untie: (t, at, s) => {
    if (t > 1000) return null;
    const b = { x: ribbon.x + ribbon.S * 0.44, y: ribbon.y + ribbon.S * 1.0 };
    const k = clamp((t - 200) / 600);
    const e = k * k * (3 - 2 * k);
    const pose = t < 880 ? 'pinch' : 'open';
    return [makeHand(b.x + e * ribbon.S * 1.2, b.y + e * ribbon.S * 2.2, s, pose, { anchor: 'pen' })];
  },
  // both hands pinching in the middle, then pulled apart
  ripOpen: (t, at, s) => {
    if (t > 900) return null;
    const k = clamp((t - 260) / 380);
    const e = k * k * (3 - 2 * k);
    const half = 0.8 * s + e * (W * 0.32 - 0.8 * s);
    const cx = W / 2, cy = H * 0.55;
    return [makeHand(cx - half, cy, s, 'pinch', { anchor: 'pen' }), makeHand(cx + half, cy, s, 'pinch', { anchor: 'pen', flip: true })];
  },
  // two flat hands far apart, swept in to the middle
  wrap: (t, at, s) => {
    if (t > 950) return null;
    const k = clamp((t - 220) / 520);
    const e = k * k * (3 - 2 * k);
    const half = W * 0.4 - e * (W * 0.4 - 1.1 * s);
    const cx = W / 2, cy = H * 0.55;
    return [makeHand(cx - half, cy, s, 'open'), makeHand(cx + half, cy, s, 'open', { flip: true })];
  },
};
function debugHands(now) {
  if (!DEBUG) return null;
  const S = MIN * 0.09;
  let hands = null;
  if (dbg.script) {
    hands = SCRIPTS[dbg.script.name](now - dbg.script.t0, dbg.script.at, S);
    if (!hands) dbg.script = null;
  }
  if (!hands && dbg.down) {
    const pose = dbg.shift && dbg.alt ? 'bunch' : dbg.shift ? 'open' : dbg.alt ? 'pinch' : 'point';
    hands = [makeHand(dbg.x, dbg.y, S, pose, { anchor: pose === 'open' ? 'palm' : pose === 'point' ? 'tip' : 'pen' })];
  }
  if (hands) { dbg.lastActive = now; return hands; }
  return now - dbg.lastActive < 500 ? [] : null;
}
function runScript(name, at = { x: dbg.x, y: dbg.y }) { dbg.script = { name, t0: performance.now(), at }; }

// ---- gestures -> the present ----------------------------------------------------------

function applyOut(out, now, dt) {
  lastOut = out;
  const busy = !!ripAnim || !!wrapAnim;
  // a hand's segments this frame are torn as one stroke (see Cover.tearPath)
  const paths = new Map();
  const addPath = (st) => {
    const key = `${st.kind}${st.id}`;
    if (!paths.has(key)) paths.set(key, { r: st.r, pts: [[st.x0, st.y0]] });
    paths.get(key).pts.push([st.x1, st.y1]);
  };
  const edge = paperCover.feather * 0.5;
  for (const st of out.strokes) {
    if (busy) break;
    if (puffy.covers(st.x1, st.y1)) continue; // pointing at the sticker sheet: it's in front of the paper
    if (held.get(st.id) === 'puffy') continue; // carrying a sticker on your fingertip, not tearing
    if (now < (noTearUntil.get(st.id) ?? 0) || puffy.onPaperAt(st.x1, st.y1)) continue;
    const len = Math.hypot(st.x1 - st.x0, st.y1 - st.y0);
    // (the grid is coarse: look a little around the fingertip, or a cell you've just
    // torn into reads as empty and the rest of the line gets skipped)
    const onPaper = paperCover.near(st.x1, st.y1, st.r + 48 * K) > 0.18;
    if (st.kind === 'tear') {
      if (onPaper) {
        flaps.erase(st.x0, st.y0, st.x1, st.y1, st.r + edge * 0.6);
        addPath(st);
        flaps.along(st.x0, st.y0, st.x1, st.y1, st.r + edge);
        tearLevel = Math.max(tearLevel, clamp(len / (st.r * 1.2), 0.25, 1));
        tearDist += len;
        if (!tornOnce && tearDist > 40 * K) tornOnce = true;
        // little bits come off as you go
        if (tearDist > 85 * K) {
          tearDist = 0;
          const poly = scrapShape(st.x1 + rnd(-6, 6) * K, st.y1 + rnd(-6, 6) * K, rnd(9, 16) * K, 9, 1.7);
          fx.fall({ ...makeScrap(paperCanvas, poly, K), x: st.x1, y: st.y1 }, rnd(-80, 80) * K, rnd(-120, 0) * K);
        }
      } else if (bubbles.here(st.x1, st.y1)) {
        popped(bubbles.popAlong(st.x0, st.y0, st.x1, st.y1, st.r * 1.3, noPaper), now);
      } else if (bubbles.done && tissueCover.at(st.x1, st.y1) > 0.3) {
        tissueHint(now); // rubbing does nothing: only blowing clears the mist
      }
    } else if (st.kind === 'rip') {
      if (onPaper) {
        // a ragged strip, not a neat capsule
        flaps.erase(st.x0, st.y0, st.x1, st.y1, st.r + edge * 0.6);
        paperCover.cut(ripShape(st.x0, st.y0, st.x1, st.y1, st.r), 5);
        flaps.along(st.x0, st.y0, st.x1, st.y1, st.r * 0.85, 80, 1.7);
        tornOnce = true;
        const last = lastRipSound.get(st.id) ?? 0;
        if (now - last > 260) { sound?.rip(clamp(st.speed / 9, 0.4, 1)); lastRipSound.set(st.id, now); }
        // scraps fly off the way you swiped
        if (Math.random() < clamp(len / (st.r * 0.9))) {
          const R = st.r * rnd(0.45, 0.7);
          const poly = scrapShape(st.x1, st.y1, R, 13, 1.4);
          const dx = (st.x1 - st.x0) / (len || 1), dy = (st.y1 - st.y0) / (len || 1);
          fx.fall({ ...makeScrap(paperCanvas, poly, K), x: st.x1, y: st.y1 }, dx * rnd(500, 900) * K, dy * rnd(300, 700) * K - 250 * K);
        }
      } else if (bubbles.here(st.x1, st.y1) || bubbles.here(st.x0, st.y0)) {
        // run a flat hand over the bubble wrap: pop pop pop
        popped(bubbles.popAlong(st.x0, st.y0, st.x1, st.y1, st.r, noPaper), now);
      } else if (bubbles.done && tissueCover.at(st.x1, st.y1) > 0.2) {
        tissueHint(now); // a flat hand can't wipe the mist away either
      }
    }
  }
  for (const p of paths.values()) paperCover.tearPath(p.pts, p.r);
  for (const e of out.events) handle(e, now);
  // whatever you're holding follows your pinch
  for (const h of out.hands) {
    const what = held.get(h.id);
    if (!what || !h.view) continue;
    if (what === 'ribbon') {
      if (ribbon.drag(h.view.pinch.x, h.view.pinch.y)) {
        held.delete(h.id);
        untiedOnce = true;
        bowUntied = true;
        sound?.untie();
        toast('untied ♡', 1600);
      }
    } else if (what === 'scrap') fx.moveHeld(h.id, h.view.pinch.x, h.view.pinch.y, dt);
    else if (what === 'sticker') stickers.move(h.id, h.view.pinch.x, h.view.pinch.y, dt);
    else if (what === 'puffy') { const pt = puffy.isTouch(h.id) ? h.view.tip : h.view.pinch; puffy.move(h.id, pt.x, pt.y, dt); }
  }
  // the puffy sticker your free fingers are over lifts a little, so you know you can take it
  const free = out.hands.filter((h) => h.view && !held.has(h.id));
  puffy.hover(free.flatMap((h) => (h.pinching ? [h.view.pinch] : [h.view.pinch, h.view.tip])));
  // no pinch needed: a fingertip resting on a sticker takes it; held still on your face, it presses on
  if (sound && !ripAnim && !wrapAnim) {
    const hands = out.hands.filter((h) => h.view && (!held.has(h.id) || held.get(h.id) === 'puffy')).map((h) => ({ id: h.id, tip: h.view.tip, pinching: h.pinching, pose: h.pose }));
    for (const ev of puffy.touch(hands, dt, now, face)) {
      if (ev.type === 'grab') { held.set(ev.id, 'puffy'); sound.peel(); }
      else if (ev.type === 'stick') { held.delete(ev.id); noTearUntil.set(ev.id, now + 1100); if (ev.where !== 'sheet') { puffyOnce = true; sound.boop(); } }
      else held.delete(ev.id);
    }
  }
}

// bubble wrap is only reachable where the paper's gone
const noPaper = (x, y) => paperCover.at(x, y) < 0.3;
// some bubbles just popped: a burst on each, a snap (not too many at once), now and then a "pop!"
function popped(list, now, loud = false) {
  if (!list?.length) return;
  for (const c of list) {
    fx.popBurst(c.x, c.y);
    if (++pops % 7 === 0 || loud) fx.mark(c.x, c.y - 30 * K, 'pop!', rnd(0.8, 1.1), 0.25);
  }
  if (now - lastPopSound > 35 || loud) { sound?.bubblePop(loud ? 0.4 : 0.26); lastPopSound = now; }
  if (list.length > 3) setTimeout(() => sound?.bubblePop(0.2), 40);
  poppedOnce = true;
  bubblesDirty = true;
}

function handle(e, now) {
  if (!sound) return;
  const busy = !!ripAnim || !!wrapAnim;
  switch (e.type) {
    case 'pinch': {
      if (busy || held.has(e.id)) break;
      const bunch = e.grip === 'bunch';
      if (puffy.grab(e.id, e.x, e.y)) {
        held.set(e.id, 'puffy');
        sound.peel();
        break;
      }
      if (puffy.covers(e.x, e.y)) break; // on the sheet, between stickers: not the paper behind
      if (stickers.grab(e.id, e.x, e.y, face)) {
        held.set(e.id, 'sticker');
        peeledOnce = true;
        sound.peel();
        break;
      }
      // the bow only comes undone to a fingertip pinch: thumb tip on a
      // fingertip, properly closed. A bunched handful or a loose pinch
      // just tears paper like anywhere else.
      if (!bunch && e.gap <= 0.38 && ribbon.hit(e.x, e.y, e.s * 0.45) && ribbon.grab()) {
        held.set(e.id, 'ribbon');
        sound.swish(0.25);
        break;
      }
      if (paperCover.near(e.x, e.y, e.s * 0.5) > 0.35) {
        // a pinch tears off a scrap; a bunch grabs a whole handful and scrunches it up
        const poly = scrapShape(e.x, e.y, e.s * (bunch ? rnd(0.9, 1.05) : rnd(0.62, 0.78)), bunch ? 19 : 15, rnd(1.15, 1.5)); // a moderate patch
        const sprite = makeScrap(paperCanvas, poly, K);
        paperCover.cut(poly);
        flaps.erasePoly(poly);
        fx.hold(e.id, sprite, e.x, e.y);
        held.set(e.id, 'scrap');
        grabbedOnce = tornOnce = true;
        sound.rip(bunch ? 0.8 : 0.45);
        if (bunch) { fx.crumple(e.id); scrunchedOnce = true; sound.crinkle(16, 0.2); }
        else sound.crinkle(5);
        break;
      }
      if (bubbles.here(e.x, e.y)) {
        if (bunch) {
          // a handful of bubble wrap: it all pops as you scrunch it, and you can toss the ball
          const R = e.s * rnd(0.9, 1.05);
          const poly = scrapShape(e.x, e.y, R, 17, 1.25);
          popped(bubbles.popAlong(e.x, e.y, e.x + 0.1, e.y, R * 0.9, noPaper), now);
          bubbles.sheet.cut(poly, 3);
          fx.holdBall(e.id, makeBubbleBall(R * 0.55, K), e.x, e.y);
          held.set(e.id, 'scrap');
          scrunchedOnce = true;
          sound.bubbleCrackle(14);
        } else popped([bubbles.popNear(e.x, e.y, e.s * 0.6, noPaper)].filter(Boolean), now, true);
        break;
      }
      if (bubbles.done && tissueCover.near(e.x, e.y, e.s * 0.4) > 0.4) {
        tissueHint(now); // pinching the mist does nothing: blow instead
      }
      break;
    }
    case 'scrunch': // a pinch closing into a bunch: crumple what you're holding
      if (held.get(e.id) === 'ribbon') { held.delete(e.id); ribbon.letGo(); } // fingertips only on the bow
      else if (held.get(e.id) === 'scrap' && fx.crumple(e.id)) { scrunchedOnce = true; sound.crinkle(16, 0.2); }
      break;
    case 'unpinch': {
      const what = held.get(e.id);
      held.delete(e.id);
      if (what === 'ribbon') ribbon.letGo();
      else if (what === 'scrap') { fx.drop(e.id, e.v); sound.crinkle(4, 0.1); }
      else if (what === 'sticker' && stickers.release(e.id, face, now)) setTimeout(() => sound?.boop(), 250);
      else if (what === 'puffy') {
        const where = puffy.release(e.id, face, now);
        noTearUntil.set(e.id, now + 900);
        if (where === 'sheet') sound.crinkle(2, 0.05);
        else if (where) { puffyOnce = true; setTimeout(() => sound?.boop(), 160); }
      }
      break;
    }
    case 'rattle': {
      if (busy || revealed || paperCover.left() < 0.3) break;
      shake = Math.max(shake, 0.5 + e.level * 0.5);
      ribbon.kick(0.6 + e.level);
      sound.rattle(0.5 + e.level * 0.5);
      if (Math.random() < 0.7) fx.mark(W * 0.5, H * 0.42);
      if (++rattles === 4) toast('hmm… it sounds like a person', 2400);
      break;
    }
    case 'ripOpen':
      if (!busy && !revealed && paperCover.left() > 0.08) tearPatch(e.x, e.y, e.s ?? 180);
      else if (!busy && !revealed && !bubbles.done && !bubbles.sliding) { bubbles.slideAway(); sound.plastic(); sound.bubbleCrackle(10); }
      break;
    case 'wrap':
      if (!busy && paperCover.left() < 0.6) startWrap();
      break;
  }
}

// both hands pulled apart: one moderate patch comes off, not the whole sheet
function tearPatch(x, y, s) {
  if (paperCover.near(x, y, s * 0.6) <= 0.1) return;
  const poly = scrapShape(x, y, s * rnd(0.7, 0.85), 17, rnd(1.2, 1.45));
  const sprite = makeScrap(paperCanvas, poly, K);
  paperCover.cut(poly);
  flaps.erasePoly(poly);
  fx.fall({ ...sprite, x, y }, rnd(-120, 120) * K, rnd(-160, -40) * K);
  shake = Math.max(shake, 0.35);
  sound?.rip(0.8);
  sound?.crinkle(8, 0.12);
  tornOnce = grabbedOnce = true;
}

function startRip(x) {
  for (const [id, what] of held) { if (what === 'scrap') fx.drop(id); if (what === 'sticker') stickers.release(id, face, performance.now()); if (what === 'puffy') puffy.release(id, face, performance.now()); }
  held.clear();
  stickers.fallFromPaper();
  if (bowUntied) ribbon.fly(); // a still-tied bow stays put: it must be untied by hand
  flaps.clear();
  ripAnim = { t0: performance.now(), x: clamp(x, W * 0.3, W * 0.7) };
  shake = 0.7;
  sound?.rip(1);
  setTimeout(() => sound?.rip(0.8), 120);
  sound?.crinkle(10, 0.14);
  tornOnce = grabbedOnce = true;
}

function startWrap() {
  if (ripAnim || wrapAnim) return;
  fx.dropAll();
  for (const [id, what] of held) { if (what === 'sticker') stickers.release(id, face, performance.now()); if (what === 'puffy') puffy.release(id, face, performance.now()); }
  held.clear();
  stickers.onPaper = null; // the old paper (and its sticker, if you left it) goes under the new one
  puffy.paperCovered();
  ribbon.fly();
  nextCanvas = buildPaper(paperIdx + 1, true);
  renderer.upload('paperB', nextCanvas);
  wrapAnim = { t0: performance.now() };
  revealed = null;
  if (countdown?.kind === 'tada') cancelCountdown(false);
  sound?.wrap();
}

function finishWrap() {
  wrapAnim = null;
  paperIdx++;
  renderer.swapPapers();
  paperCanvas = nextCanvas;
  fx.paper = paperCanvas;
  nextCanvas = null;
  paperCover.fill(1);
  tissueCover.fill(1);
  bubbles.reset();
  flaps.clear();
  ribbon.spec = spec();
  ribbon.wrapIn();
  setTimeout(() => newSticker(paperIdx, true), 1100); // the new paper's sticker pops on
  tornOnce = grabbedOnce = untiedOnce = scrunchedOnce = poppedOnce = false;
  bowUntied = false;
  bowGateToast = false;
  mistGateToast = false;
  rattles = 0;
  booth.reset();
  runAt = performance.now();
  $('#stripBtn').hidden = true;
  setTimeout(() => sound?.pop(), 900);
}

// all unwrapped: the last bits crumble away, confetti, ta-da, and the bow lands on your head
function tada(now) {
  window.demoUsage?.('tada');
  if (!booth.has('peek')) boothSnap('peek', false);
  if (!booth.has('tissue')) boothSnap('tissue', false);
  const cells = paperCover.cells();
  for (let i = 0; i < Math.min(14, cells.length); i++) {
    const c = cells[Math.floor(Math.random() * cells.length)];
    fx.fall({ ...makeScrap(paperCanvas, scrapShape(c.x, c.y, rnd(14, 30) * K, 11, 1.4), K), x: c.x, y: c.y });
  }
  for (const c of tissueCover.cells().slice(0, 24)) fx.wisp(c.x, c.y, rnd(-1, 1), -0.5);
  paperCover.fill(0);
  tissueCover.fill(0);
  if (!bubbles.gone) bubbles.slideAway();
  stickers.fallFromPaper();
  flaps.clear();
  ribbon.fly();
  fx.burst(W * 0.5, H * 0.42, 140);
  fx.burst(W * 0.2, H * 0.7, 60, 0.8);
  fx.burst(W * 0.8, H * 0.7, 60, 0.8);
  // "ta-da!" beside your face, on the other side from where the bow lands
  // (in the tall frame there's no room beside you: it goes under your chin)
  const fresh = face && now - face.at < 700;
  const tall = H > W;
  const tx = tall ? W / 2 : fresh ? face.top.x - face.w * 1.45 : W * 0.3;
  const ty = tall ? clamp(fresh ? face.top.y + face.w * 1.5 : H * 0.7, H * 0.55, H * 0.8) : fresh ? face.top.y + face.w * 0.25 : H * 0.25;
  fx.tadaText(tx, clamp(ty, H * 0.12, H * 0.8));
  // a present for the present: a sheet of puffy stickers slides in (the first time)
  // (after the peek strip has printed and had its moment)
  if (!puffy.everOpened) setTimeout(() => { if (['live', 'recording'].includes(state) && !puffy.open) { setPuffy(true); toast('a sheet of puffy stickers for you ♡', 2400); } }, 19500);
  sound?.tada();
  revealed = { at: now, shot: false, sprite: bowSprite(spec(), 160 * K) };
  headBow = null;
}

function checkReveal(now) {
  if (revealed || ripAnim || wrapAnim || state === 'start') return;
  // 80% of the wrapping paper gone AND the bow untied by hand AND the
  // mist blown away is a successful unwrap: whatever paper or bubble
  // wrap is left crumbles away in the ta-da. No blowing, no ta-da.
  if (paperCover.left() <= TUNE.revealPaper) {
    if (bowUntied && tissueCover.left() <= TUNE.revealTissue) tada(now);
    else if (bowUntied && !mistGateToast) { mistGateToast = true; toast('almost there ♡ blow the mist away — pucker your lips and blow 💨', 3600); }
    else if (!bowUntied && !bowGateToast) { bowGateToast = true; toast('80% unwrapped ♡ now untie the bow — pinch its tail and pull', 3600); }
  }
}

// ---- the world each frame ----------------------------------------------------------

function updateWorld(dt, now) {
  ribbon.update(dt);
  fx.update(dt);
  bubbles.update(dt);
  stickers.update(dt, face, now, (x, y) => paperCover.near(x, y, 30 * K));
  puffy.update(dt, face, now);
  // most of the bubbles popped: the flat sheet slides away
  if (bubblesDirty) {
    bubblesDirty = false;
    if (!bubbles.sliding && !bubbles.gone && bubbles.poppedShare() >= 0.6) { bubbles.slideAway(); sound?.plastic(); toast('all popped ♡', 1800); }
  }
  if (ripAnim && now - ripAnim.t0 >= TUNE.ripMs) {
    ripAnim = null;
    paperCover.fill(0);
  }
  if (wrapAnim && now - wrapAnim.t0 >= TUNE.wrapMs) finishWrap();

  // blowing: kissy lips (aimed at your mouth), the mic, or B. It lifts the tissue away.
  const fresh = face && now - face.at < 500;
  const lipScore = fresh ? Math.max(face.pucker, face.funnel * 1.1) : 0;
  lipsOn = fresh && lipScore > 0.42 ? lipsOn + dt : Math.max(0, lipsOn - dt * 3);
  const lipBlow = lipsOn > 0.15 ? clamp((lipScore - 0.3) / 0.4, 0.35, 1) : 0;
  const micBlow = blow && state !== 'start' ? blow.read(dt) : 0;
  const blowing = Math.max(keys.has('b') ? 1 : 0, micBlow, lipBlow);
  blowLevel += (blowing - blowLevel) * Math.min(1, dt * 6);
  const aim = fresh ? face.mouth : { x: W / 2, y: H * 0.5 };
  blowAt = blowAt ? { x: blowAt.x + (aim.x - blowAt.x) * Math.min(1, dt * 5), y: blowAt.y + (aim.y - blowAt.y) * Math.min(1, dt * 5) } : aim;
  if (blowLevel > 0.05 && !wrapAnim && (bubbles.done || bubbles.sliding || paperCover.left() <= 0.35)) {
    // keep blowing and it reaches further, until it lifts the tissue off the whole frame
    blowAcc = Math.min(1, blowAcc + dt * 0.55 * blowLevel);
    const R = Math.max(W, H) * (0.18 + 0.95 * blowAcc);
    if (tissueCover.near(blowAt.x, blowAt.y, R * 0.6) > 0.05 || tissueCover.left() > 0) {
      tissueCover.thin(blowAt.x, blowAt.y, R, dt * 2.2 * blowLevel);
      wispAcc += dt * 14 * blowLevel;
      while (wispAcc > 1 && tissueCover.left() > 0.02) {
        wispAcc--;
        const a = rnd(0, Math.PI * 2), d = R * rnd(0.2, 0.7);
        const x = blowAt.x + Math.cos(a) * d, y = blowAt.y + Math.sin(a) * d * 0.7;
        if (tissueCover.at(x, y) > 0.2) fx.wisp(x, y, Math.cos(a), Math.sin(a) - 0.4);
      }
    }
    // loose scraps on their way down get blown about too
    for (const s of fx.scraps) { const dx = s.x - blowAt.x, dy = s.y - blowAt.y, d = Math.hypot(dx, dy) || 1; if (d < R) { s.vx += (dx / d) * 900 * K * dt * blowLevel; s.vy += (dy / d) * 600 * K * dt * blowLevel; } }
  } else blowAcc = Math.max(0, blowAcc - dt * 0.3);

  if (sound) {
    sound.tearing(tearLevel);
    // the rustle only while tissue is really being blown off (never on its own)
    const lifting = blowLevel > 0.05 && !wrapAnim && (bubbles.done || bubbles.sliding || paperCover.left() <= 0.35) && tissueCover.left() > 0.02;
    sound.flutter(lifting ? blowLevel : 0);
  }
  tearLevel = Math.max(0, tearLevel - dt * 7);
  shake *= Math.exp(-dt * 9);
  flash = Math.max(0, flash - dt * 3);

  checkReveal(now);
  // after the ta-da: a 10-second countdown to pose, then the last (bottom)
  // frame of the strip is taken, the strip prints, and it can be saved
  if (revealed && !revealed.shot && !revealed.counting && !countdown && now - revealed.at > 700 && state === 'live') {
    revealed.counting = true;
    startCountdown(10, 'ta-da! strike a pose — the last strip photo is coming up', finishTadaShot, { kind: 'tada', cancelLabel: 'shoot now', onCancel: finishTadaShot });
  }
  updateCountdown(now);
  boothWatch(now);
}

// ---- the peek booth: it watches for the moments, and takes them -------------------------

function boothFocus(now) {
  const fresh = face && now - face.at < 700;
  return fresh ? { x: (face.eyeA.x + face.eyeB.x) / 2, y: (face.eyeA.y + face.eyeB.y) / 2 } : null;
}
function boothSnap(k, flashIt = true) {
  booth.grab(k, stage, boothFocus(performance.now()));
  if (flashIt) { flash = Math.max(flash, 0.28); sound?.shutter(0.4); }
}
function boothWatch(now) {
  if (!['live', 'recording'].includes(state) || wrapAnim || ripAnim || revealed) return;
  const left = paperCover.left();
  // 1. all wrapped up, bow and all
  if (!booth.has('wrapped') && left > 0.97 && now - runAt > 1400 && ['tied', 'pulling'].includes(ribbon.state)) boothSnap('wrapped');
  // 2. the first time your face shows through (or, if you ripped it open, the bubble wrap)
  if (!booth.has('peek')) {
    // (a real hole round your face, not just a tear line across it)
    const fresh = face && now - face.at < 700;
    const mid = fresh ? { x: (face.eyeA.x + face.eyeB.x) / 2, y: (face.eyeA.y + face.eyeB.y) / 2 + face.w * 0.12 } : null;
    let cover = 0, n = 0;
    if (mid) for (let gy = -1; gy <= 1; gy++) for (let gx = -1; gx <= 1; gx++) { cover += paperCover.at(mid.x + gx * face.w * 0.28, mid.y + gy * face.w * 0.28); n++; }
    const showing = mid && cover / n < 0.45;
    if ((showing && left > TUNE.revealPaper) || left <= 0.27) boothSnap('peek');
  }
  // 3. behind the tissue, once the bubble wrap has gone
  if (!booth.has('tissue') && bubbles.gone && tissueCover.left() > 0.3) boothSnap('tissue');
}

// ---- countdown + photobooth --------------------------------------------------------------
// One countdown at a time (the ta-da strip shot, or a photobooth photo):
// big numbers over the stage, a tick each second, then the shutter.
let countdown = null; // { kind, endsAt, lastSec, onDone, onCancel }
let boothFrameId = (() => { try { return localStorage.getItem('uw-booth-frame') || 'christmas'; } catch { return 'christmas'; } })();
let boothCount = (() => { try { return Number(localStorage.getItem('uw-booth-count')) || 4; } catch { return 4; } })();
if (!BOOTH_COUNTS.includes(boothCount)) boothCount = 4;
let boothLayoutId = (() => { try { return localStorage.getItem('uw-booth-layout') || 'grid-4'; } catch { return 'grid-4'; } })();
let boothOverlayOn = false; // the chosen frame drawn live over the stage
let lastGuideAt = 0;
let boothSession = null; // a multi-photo shoot in progress { layout, frame, shots, index }
let boothPhotoUrl = null;
let pickerAnim = null;

function startCountdown(seconds, label, onDone, { kind = 'booth', cancelLabel = 'cancel', onCancel = null } = {}) {
  cancelCountdown(false);
  countdown = { kind, endsAt: performance.now() + seconds * 1000, lastSec: null, onDone, onCancel };
  $('#countLabel').textContent = label;
  $('#countCancel .word').textContent = cancelLabel;
  $('#countdown').hidden = false;
  updateCountdown(performance.now());
}
function cancelCountdown(runCancel = true) {
  if (!countdown) return;
  const cb = countdown.onCancel;
  countdown = null;
  $('#countdown').hidden = true;
  if (runCancel) cb?.();
}
function updateCountdown(now) {
  if (!countdown) return;
  const left = Math.ceil((countdown.endsAt - now) / 1000);
  if (left <= 0) {
    const done = countdown.onDone;
    countdown = null;
    $('#countdown').hidden = true;
    done?.();
    return;
  }
  if (left !== countdown.lastSec) {
    countdown.lastSec = left;
    const el = $('#countNum');
    el.textContent = left;
    el.classList.remove('pop');
    void el.offsetWidth; // restart the pop animation
    el.classList.add('pop');
    sound?.tick(left <= 3);
  }
}

// the bottom frame of the peek strip, taken when the countdown ends
function finishTadaShot() {
  if (!revealed || revealed.shot) return;
  revealed.shot = true;
  boothSnap('tada', false);
  takeShot(true);
  setTimeout(() => {
    if (!['live', 'recording'].includes(state) || !revealed) return;
    booth.build();
    archiveCanvas(booth.strip, 'strip', `unwrap-me-strip-${mediaStamp()}.png`, 'image/png');
    booth.printOut(performance.now());
    sound?.whirr();
    $('#stripBtn').hidden = false;
    setTimeout(() => toast('got it ♡ tap photo → peek strip → save the strip', 4200), 2400);
  }, 900);
}

// the photobooth picker: 1) how many photos, 2) a layout, 3) a frame style,
// all with animated previews; tap to choose
function openBoothPicker() {
  if (!['live', 'card'].includes(state)) return;
  if (countdown) { toast('counting down…', 1800); return; }
  buildBoothPicker();
  syncBoothPicker();
  $('#boothResult').hidden = true;
  $('#boothView').hidden = false;
  setState('card');
  let lastPreviewAt = 0;
  const animate = () => {
    if ($('#boothView').hidden) { pickerAnim = null; return; }
    pickerAnim = requestAnimationFrame(animate);
    const nowMs = performance.now();
    if (nowMs - lastPreviewAt < 83) return;
    lastPreviewAt = nowMs;
    const t = nowMs / 1000;
    const frame = boothFrame(boothFrameId);
    for (const btn of $('#frameGrid').children) drawFramePreview(btn.querySelector('canvas'), boothFrame(btn.dataset.frame), t);
    for (const btn of $('#layoutGrid').children) drawLayoutPreview(btn.querySelector('canvas'), boothLayout(btn.dataset.layout), frame, t);
  };
  if (!pickerAnim) animate();
}
function buildBoothPicker() {
  const countGrid = $('#countGrid');
  if (!countGrid.children.length) {
    for (const n of BOOTH_COUNTS) {
      const btn = document.createElement('button');
      btn.className = 'count-choice';
      btn.dataset.count = n;
      btn.innerHTML = `<span class="num">${n}</span><span class="clabel">${n === 1 ? 'photo' : 'photos'}</span>`;
      btn.addEventListener('click', () => {
        boothCount = n;
        try { localStorage.setItem('uw-booth-count', String(n)); } catch {}
        if (!layoutsForCount(n).some((l) => l.id === boothLayoutId)) boothLayoutId = layoutsForCount(n)[0].id;
        buildLayoutChoices();
        syncBoothPicker();
        sound?.pop();
      });
      countGrid.append(btn);
    }
  }
  buildLayoutChoices();
  const grid = $('#frameGrid');
  if (!grid.children.length) {
    for (const frame of BOOTH_FRAMES) {
      const btn = document.createElement('button');
      btn.className = 'frame-choice';
      btn.dataset.frame = frame.id;
      const cv = document.createElement('canvas');
      cv.width = 320; cv.height = 240;
      const name = document.createElement('span');
      name.className = 'fname';
      name.textContent = frame.name;
      btn.append(cv, name);
      btn.addEventListener('click', () => {
        boothFrameId = frame.id;
        try { localStorage.setItem('uw-booth-frame', frame.id); } catch {}
        syncBoothPicker();
        sound?.pop();
      });
      grid.append(btn);
    }
  }
}
function buildLayoutChoices() {
  const grid = $('#layoutGrid');
  grid.replaceChildren();
  for (const layout of layoutsForCount(boothCount)) {
    const btn = document.createElement('button');
    btn.className = 'layout-choice';
    btn.dataset.layout = layout.id;
    const cv = document.createElement('canvas');
    const scale = 300 / Math.max(layout.w, layout.h);
    cv.width = Math.round(layout.w * scale);
    cv.height = Math.round(layout.h * scale);
    const name = document.createElement('span');
    name.className = 'fname';
    name.textContent = layout.name;
    btn.append(cv, name);
    btn.addEventListener('click', () => {
      boothLayoutId = layout.id;
      try { localStorage.setItem('uw-booth-layout', layout.id); } catch {}
      syncBoothPicker();
      sound?.pop();
    });
    grid.append(btn);
  }
}
function syncBoothPicker() {
  for (const btn of $('#countGrid').children) btn.classList.toggle('selected', Number(btn.dataset.count) === boothCount);
  for (const btn of $('#layoutGrid').children) btn.classList.toggle('selected', btn.dataset.layout === boothLayoutId);
  for (const btn of $('#frameGrid').children) btn.classList.toggle('selected', btn.dataset.frame === boothFrameId);
  $('#boothShoot .word').textContent = boothCount === 1 ? 'take photo · 10s' : `take ${boothCount} photos · 10s each`;
}
function closeBoothPicker() {
  $('#boothView').hidden = true;
  if (state === 'card') setState('live');
}

// pose inside the chosen frame/layout, 10 seconds a shot, then save
function shootBooth() {
  const frame = boothFrame(boothFrameId);
  const layout = boothLayout(boothLayoutId);
  $('#boothView').hidden = true;
  $('#boothResult').hidden = true;
  if (puffy.open) setPuffy(false); // the sticker sheet would cover the shot
  setState('live');
  boothOverlayOn = true;
  frameOverlay.hidden = false;
  if (layout.count === 1) {
    boothSession = null;
    toast(`the “${frame.name}” frame — pose inside it`, 2600);
    startCountdown(10, `strike a pose — “${frame.name}” photo in`, () => {
      finishBoothPhoto(composeBoothPhoto(stage, frame, performance.now() / 1000), frame, layout);
    }, { kind: 'booth', cancelLabel: 'cancel photo', onCancel: endBoothOverlay });
    return;
  }
  boothSession = { layout, frame, shots: [], index: 0 };
  toast(`“${layout.name}” in the “${frame.name}” frame — ${layout.count} big photos, each shrinks into its cell`, 3200);
  nextBoothShot();
}
function endBoothOverlay() {
  boothOverlayOn = false;
  boothSession = null;
  frameOverlay.hidden = true;
}
function nextBoothShot() {
  const { layout, frame, index } = boothSession;
  startCountdown(10, `photo ${index + 1} of ${layout.count} — strike a pose, full screen`, () => {
    boothSession.shots.push(captureBigShot(layoutCells(layout, frame)[index]));
    flash = 1;
    sound?.shutter();
    boothSession.index++;
    if (boothSession.index < layout.count) {
      toast(`got it ♡ photo ${boothSession.index + 1} of ${layout.count} next`, 1800);
      nextBoothShot();
    } else {
      const photo = composeLayoutPhoto(boothSession.shots, layout, frame, performance.now() / 1000);
      finishBoothPhoto(photo, frame, layout);
    }
  }, { kind: 'booth', cancelLabel: 'cancel shoot', onCancel: () => { endBoothOverlay(); toast('photobooth cancelled', 2000); } });
}
// one shot at big size: the largest crop of the stage with the cell's shape,
// centred on your face. It is only shrunk into the cell when the finished
// sheet is composed, so you pose full-screen instead of inside a small cell.
function captureBigShot(cell) {
  const aspect = cell.w / cell.h;
  let cw = W, ch = W / aspect;
  if (ch > H) { ch = H; cw = H * aspect; }
  const focus = boothFocus(performance.now()) ?? { x: W / 2, y: H / 2 };
  const x = clamp(focus.x - cw / 2, 0, W - cw);
  const y = clamp(focus.y - ch * 0.42, 0, H - ch);
  const shot = document.createElement('canvas');
  const scale = Math.min(1, 1280 / Math.max(cw, ch));
  shot.width = Math.round(cw * scale);
  shot.height = Math.round(ch * scale);
  shot.getContext('2d').drawImage(stage, x, y, cw, ch, 0, 0, shot.width, shot.height);
  return shot;
}
function finishBoothPhoto(photo, frame, layout) {
  endBoothOverlay();
  const stamp = mediaStamp();
  const name = layout.count === 1 ? `photobooth-${frame.id}-${stamp}.png` : `photobooth-${layout.id}-${frame.id}-${stamp}.png`;
  showPhotoResult(photo, name, 'your photobooth photo ♡');
}
// the shared result card (photobooth sheets and room group photos):
// preview, save, and an automatic copy in the gallery
function showPhotoResult(photo, name, sub) {
  flash = 1;
  sound?.shutter();
  const cv = $('#boothCanvas');
  cv.width = photo.width; cv.height = photo.height;
  cv.getContext('2d').drawImage(photo, 0, 0);
  $('#boothResultSub').textContent = sub;
  const isRoom = name.startsWith('photobooth-room-');
  $('#boothRetake').hidden = isRoom;
  $('#boothFrames').hidden = isRoom;
  if (boothPhotoUrl) URL.revokeObjectURL(boothPhotoUrl);
  const type = name.endsWith('.jpg') ? 'image/jpeg' : 'image/png';
  photo.toBlob((blob) => {
    boothPhotoUrl = URL.createObjectURL(blob);
    $('#boothDownload').href = boothPhotoUrl;
    $('#boothDownload').download = name;
    archiveBlob(blob, 'photobooth', name, photo);
  }, type, 0.92);
  $('#boothResult').hidden = false;
  setState('card');
}

// the live guide while shooting: you pose full-screen inside the frame,
// and a mini preview of the layout in the corner shows the shots so far
// and which cell is next
function drawBoothGuide(now) {
  const { layout, frame, shots, index } = boothSession;
  octx.clearRect(0, 0, W, H);
  drawBoothFrame(octx, W, H, frame, now / 1000);
  // mini layout preview, top right
  const mh = Math.min(H * 0.34, 340 * K);
  const mw = mh * (layout.w / layout.h);
  const mx = W - mw - 30 * K, my = 30 * K;
  const ms = mw / layout.w;
  octx.save();
  octx.shadowColor = 'rgba(30,18,10,.4)';
  octx.shadowBlur = 18 * K;
  octx.shadowOffsetY = 6 * K;
  octx.fillStyle = frame.band;
  octx.fillRect(mx, my, mw, mh);
  octx.restore();
  layoutCells(layout, frame).forEach((cell, i) => {
    const cx = mx + cell.x * ms, cy = my + cell.y * ms, cw = cell.w * ms, ch = cell.h * ms;
    if (shots[i]) {
      octx.drawImage(shots[i], cx, cy, cw, ch);
    } else {
      octx.save();
      octx.fillStyle = i === index ? 'rgba(255,250,240,.92)' : 'rgba(30,18,10,.45)';
      octx.fillRect(cx, cy, cw, ch);
      octx.fillStyle = i === index ? '#c3303a' : 'rgba(255,250,240,.9)';
      octx.font = F.brush(Math.min(cw, ch) * 0.42);
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillText(String(i + 1), cx + cw / 2, cy + ch / 2);
      octx.restore();
    }
    if (i === index) {
      const pulse = 0.65 + 0.35 * Math.sin(now / 220);
      octx.save();
      octx.strokeStyle = `rgba(195,48,58,${pulse})`;
      octx.lineWidth = Math.max(2, 4 * K);
      octx.setLineDash([10 * K, 7 * K]);
      octx.lineDashOffset = -now / 40;
      octx.strokeRect(cx, cy, cw, ch);
      octx.restore();
    }
  });
  octx.save();
  octx.translate(mx, my);
  octx.scale(ms, ms);
  drawBoothFrame(octx, layout.w, layout.h, frame, now / 1000);
  octx.restore();
}

// ---- gallery: everything you take, kept in one place -------------------------
// Photos, strips, photobooth shots and videos are stored automatically
// (IndexedDB on this device). Open the gallery, tick what you want, and
// download it — a single file directly, several as one zip.
const KIND_LABEL = { photo: 'photo', strip: 'peek strip', photobooth: 'photobooth', video: 'video' };
let galleryItems = [];
let gallerySelected = new Set();
let galleryPrevState = 'live';
let viewerUrl = null;

function mediaStamp(d = new Date()) {
  const p2 = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
}
async function archiveBlob(blob, kind, name, thumbSource) {
  try {
    const thumb = typeof thumbSource === 'string' ? thumbSource : thumbSource ? makeThumb(thumbSource) : null;
    await addToGallery({ kind, blob, name, thumb });
    updateGalleryBadge();
  } catch (err) {
    console.warn('could not save to the gallery', err);
    toast('the gallery could not save that one — storage may be full', 3200);
  }
}
function archiveCanvas(canvas, kind, name, type) {
  const thumb = makeThumb(canvas);
  canvas.toBlob((blob) => { if (blob) archiveBlob(blob, kind, name, thumb); }, type, 0.92);
}
async function updateGalleryBadge() {
  try {
    const n = await countGallery();
    const label = n ? `gallery · ${n}` : 'gallery';
    $('#galleryBtn .word').textContent = label;
    $('#startGalleryBtn .word').textContent = label;
  } catch {}
}

async function openGallery() {
  if (['recording', 'processing', 'rec-countdown'].includes(state)) { toast('finish the recording first', 2000); return; }
  if (countdown) { toast('counting down…', 1800); return; }
  galleryPrevState = state === 'start' ? 'start' : 'live';
  $('#boothView').hidden = true;
  $('#boothResult').hidden = true;
  $('#galleryView').hidden = false;
  setState('card');
  await renderGallery();
}
function closeGallery() {
  $('#galleryView').hidden = true;
  closeViewer();
  setState(galleryPrevState);
}
async function renderGallery() {
  galleryItems = await listGallery().catch(() => []);
  gallerySelected = new Set([...gallerySelected].filter((id) => galleryItems.some((i) => i.id === id)));
  const grid = $('#galleryGrid');
  grid.replaceChildren();
  $('#galleryEmpty').hidden = galleryItems.length > 0;
  for (const item of galleryItems) {
    const cell = document.createElement('div');
    cell.className = 'gallery-item' + (gallerySelected.has(item.id) ? ' selected' : '');
    const tick = document.createElement('label');
    tick.className = 'tick';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = gallerySelected.has(item.id);
    box.setAttribute('aria-label', `select ${item.name}`);
    box.addEventListener('change', () => {
      box.checked ? gallerySelected.add(item.id) : gallerySelected.delete(item.id);
      cell.classList.toggle('selected', box.checked);
      syncGalleryToolbar();
    });
    tick.append(box);
    const img = document.createElement('img');
    img.className = 'thumb';
    img.alt = item.name;
    if (item.thumb) img.src = item.thumb;
    img.addEventListener('click', () => openViewer(item));
    cell.append(tick, img);
    if (item.kind === 'video') {
      const play = document.createElement('span');
      play.className = 'play';
      play.textContent = '▶';
      cell.append(play);
    }
    const meta = document.createElement('span');
    meta.className = 'meta';
    const when = new Date(item.createdAt);
    meta.textContent = KIND_LABEL[item.kind] ?? item.kind;
    const small = document.createElement('small');
    small.textContent = `${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${(item.blob.size / 1048576).toFixed(1)} MB`;
    meta.append(small);
    cell.append(meta);
    grid.append(cell);
  }
  syncGalleryToolbar();
  updateGalleryBadge();
}
function syncGalleryToolbar() {
  const n = gallerySelected.size, total = galleryItems.length;
  $('#galleryCount').textContent = total ? `${n} of ${total} selected${galleryPersistent ? '' : ' · this session only'}` : '';
  $('#galleryDownload').disabled = n === 0;
  $('#galleryDelete').disabled = n === 0;
  const all = $('#galleryAll');
  all.checked = total > 0 && n === total;
  all.indeterminate = n > 0 && n < total;
}
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function downloadSelected() {
  const items = galleryItems.filter((i) => gallerySelected.has(i.id));
  if (!items.length) return;
  if (items.length === 1) {
    downloadBlob(items[0].blob, items[0].name);
    toast(`downloading ${items[0].name} ♡`, 2400);
    return;
  }
  toast(`packing ${items.length} files into a zip…`, 2400);
  // unique names inside the zip
  const seen = new Map();
  const files = items.map((i) => {
    const n = (seen.get(i.name) ?? 0) + 1;
    seen.set(i.name, n);
    return { name: n > 1 ? i.name.replace(/(\.[^.]+)$/, `-${n}$1`) : i.name, blob: i.blob };
  });
  const zip = await zipStore(files);
  downloadBlob(zip, `unwrap-me-gallery-${mediaStamp()}.zip`);
  toast(`downloading ${items.length} files as one zip ♡`, 3000);
}
async function deleteSelected() {
  const ids = [...gallerySelected];
  if (!ids.length) return;
  if (!confirm(`Delete ${ids.length} selected item${ids.length > 1 ? 's' : ''} from the gallery? This cannot be undone.`)) return;
  await deleteFromGallery(ids);
  gallerySelected.clear();
  await renderGallery();
  toast('deleted from the gallery', 2000);
}
function openViewer(item) {
  if (viewerUrl) URL.revokeObjectURL(viewerUrl);
  viewerUrl = URL.createObjectURL(item.blob);
  $('#viewerTitle').textContent = KIND_LABEL[item.kind] ?? item.kind;
  const when = new Date(item.createdAt);
  $('#viewerSub').textContent = `${item.name} · ${when.toLocaleString('en-GB')} · ${(item.blob.size / 1048576).toFixed(1)} MB`;
  const img = $('#viewerImg'), vid = $('#viewerVideo');
  if (item.kind === 'video') {
    img.hidden = true;
    vid.hidden = false;
    vid.src = viewerUrl;
    vid.muted = false;
  } else {
    vid.hidden = true;
    vid.removeAttribute('src');
    img.hidden = false;
    img.src = viewerUrl;
  }
  $('#viewerDownload').href = viewerUrl;
  $('#viewerDownload').download = item.name;
  $('#galleryViewer').hidden = false;
}
function closeViewer() {
  $('#galleryViewer').hidden = true;
  const vid = $('#viewerVideo');
  vid.pause();
  vid.removeAttribute('src');
  if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; }
}

// ---- drawing ---------------------------------------------------------------------------

function drawHeadBow(c, now) {
  if (!revealed) return;
  const fresh = face && now - face.at < 700;
  if (!fresh) return;
  const ex = face.eyeB.x - face.eyeA.x, ey = face.eyeB.y - face.eyeA.y;
  let roll = Math.atan2(ey, ex);
  if (Math.abs(roll) > Math.PI / 2) roll += Math.PI; // the mirrored eye order
  const up = { x: Math.sin(roll), y: -Math.cos(roll) };
  const side = { x: Math.cos(roll), y: Math.sin(roll) };
  const target = {
    x: face.top.x + up.x * face.w * 0.3 + side.x * face.w * 0.28,
    y: face.top.y + up.y * face.w * 0.3 + side.y * face.w * 0.28,
    rot: roll + 0.28,
    s: (face.w * 0.36) / (160 * K), // a hair bow, about three quarters of your face wide
  };
  headBow = headBow
    ? { x: headBow.x + (target.x - headBow.x) * 0.45, y: headBow.y + (target.y - headBow.y) * 0.45, rot: headBow.rot + (target.rot - headBow.rot) * 0.35, s: headBow.s + (target.s - headBow.s) * 0.3 }
    : target;
  // it drops in from above and lands with a little bounce
  const t = (now - revealed.at) / 1000;
  const k = clamp((t - 0.35) / 0.55);
  const drop = (1 - k) * (1 - k) * H * 0.5;
  const squash = k >= 1 ? 1 : 1 + Math.sin(k * Math.PI) * 0.12;
  if (t < 0.35) return;
  const sp = revealed.sprite;
  c.save();
  c.translate(headBow.x, headBow.y - drop);
  c.rotate(headBow.rot);
  c.scale(headBow.s * squash, headBow.s / squash);
  const q = sp.k ?? 1;
  c.drawImage(sp.canvas, -sp.ax / q, -sp.ay / q, sp.canvas.width / q, sp.canvas.height / q);
  c.restore();
}

let lastT = performance.now();
const roomViewEl = document.getElementById('roomView'); // while the room panel is up, the stage rests
let fps = 0, frameMs = 0;
function loop(now, pumped = false) {
  if (!pumped) schedule(loop);
  // the room panel covers the stage: skip hand/face tracking and rendering
  // entirely so the segmentation preview gets the whole machine
  if (roomViewEl && !roomViewEl.hidden) { lastT = now; return; }
  // never backwards (a frame stamped before the last one would run time in reverse)
  const dt = clamp((now - lastT) / 1000, 0, 0.05);
  lastT = Math.max(lastT, now);
  fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.05;
  hasVideo = video.readyState >= 2 && video.videoWidth > 0;
  geo = hasVideo ? coverGeo(video.videoWidth, video.videoHeight) : null;

  if (hasVideo) {
    if (video.currentTime !== lastVT) { lastVT = video.currentTime; newFrame = true; }
    let camHands = null;
    if (newFrame) {
      newFrame = false;
      renderer.upload('video', video, true);
      const slow = fps > 0 && fps < 26;
      if (now - lastDetectAt >= (slow ? 50 : 30)) {
        lastDetectAt = now;
        camHands = landmarker ? detect(now) : [];
        if (faceLm && !FAKE && (faceTick++ % (slow ? 3 : 2)) === 0) readFace(now);
      }
    }
    if (FAKE) fakeFace(now);
    // ref: how wide the camera looks on screen (in the 9:16 frame only the middle of it shows)
    const ctx = { ref: Math.min(geo.dw, W), busy: !!ripAnim || !!wrapAnim || !['live', 'recording', 'rec-countdown'].includes(state), tearR: TUNE.tearR * K };
    const synthetic = debugHands(now);
    if (synthetic) applyOut(engine.update(synthetic.map((p) => (p.p ? p : { p })), now, ctx), now, dt);
    else if (camHands) applyOut(engine.update(camHands, now, ctx), now, dt);
  }
  updateWorld(dt, now);
  updateHint();

  if (paperCover.version !== paperCover.sent) { renderer.upload('paperMask', paperCover.canvas, true); paperCover.sent = paperCover.version; }
  if (tissueCover.version !== tissueCover.sent) { renderer.upload('tissueMask', tissueCover.canvas); tissueCover.sent = tissueCover.version; }
  if (bubbles.sheet.version !== bubbles.sheet.sent) { renderer.upload('bubbleMask', bubbles.sheet.canvas); bubbles.sheet.sent = bubbles.sheet.version; }
  if (bubbles.version !== bubbles.sent) { renderer.upload('popped', bubbles.img); bubbles.sent = bubbles.version; }
  const sp = spec();
  renderer.render({
    cover: geo,
    hasVideo,
    wrap: wrapAnim ? clamp((now - wrapAnim.t0) / (TUNE.wrapMs * 0.62)) : -1,
    rip: ripAnim ? clamp((now - ripAnim.t0) / TUNE.ripMs) : -1,
    ripX: ripAnim?.x,
    sheen: sp.id === 'red' ? 0.6 : sp.print ? 0.25 : 0.25,
    bubbles: bubbles.gone ? null : { sx: bubbles.sx, cols: bubbles.cols, rows: bubbles.rows, shift: bubbles.shift },
  });

  const sh = shake > 0.02 ? shake * MIN * 0.012 : 0;
  const jx = sh ? (Math.random() - 0.5) * 2 * sh : 0, jy = sh ? (Math.random() - 0.5) * 2 * sh : 0;
  if (sh) sctx.drawImage(glCanvas, -sh * 1.6 + jx, -sh * 1.6 + jy, W + sh * 3.2, H + sh * 3.2);
  else sctx.drawImage(glCanvas, 0, 0);
  if (!flaps.empty) sctx.drawImage(flaps.canvas, jx, jy);
  if (!wrapAnim || now - wrapAnim.t0 > TUNE.wrapMs) {
    sctx.save();
    sctx.translate(jx, jy);
    stickers.drawPaper(sctx);
    ribbon.drawBands(sctx);
    ribbon.drawBow(sctx, now);
    sctx.restore();
  }
  fx.draw(sctx);
  drawHeadBow(sctx, now);
  stickers.drawTop(sctx);
  // puffy stickers: the ones on you, the sheet in front of you, the one in your fingers
  puffy.drawPlaced(sctx, (x, y) => paperCover.at(x, y));
  puffy.drawSheet(sctx);
  puffy.drawHeld(sctx);
  booth.draw(sctx, now, W, H, safe.x);
  if (boothOverlayOn && now - lastGuideAt >= 33) {
    lastGuideAt = now;
    if (boothSession) drawBoothGuide(now);
    else {
      octx.clearRect(0, 0, W, H);
      drawBoothFrame(octx, W, H, boothFrame(boothFrameId), now / 1000);
    }
  }
  if (flash > 0) { sctx.fillStyle = `rgba(255,252,245,${flash * 0.85})`; sctx.fillRect(0, 0, W, H); }
  drawUI(now);
  frameMs += (performance.now() - now - frameMs) * 0.05;
}

// ---- the UI layer (never recorded) -----------------------------------------------------

let countText = null;
function drawUI(now) {
  uctx.clearRect(0, 0, W, H);
  const k = K;
  if (showCursors && lastOut && ['live', 'recording', 'rec-countdown'].includes(state)) {
    for (const h of lastOut.hands) {
      if (!h.view) continue;
      uctx.save();
      uctx.shadowColor = 'rgba(40,20,10,0.5)';
      uctx.shadowBlur = 6 * k;
      uctx.strokeStyle = 'rgba(255,252,245,0.92)';
      uctx.lineWidth = 3 * k;
      if (h.pinching) {
        uctx.fillStyle = held.has(h.id) ? '#c3303a' : 'rgba(195,48,58,0.55)';
        uctx.beginPath();
        uctx.arc(h.view.pinch.x, h.view.pinch.y, 9 * k, 0, Math.PI * 2);
        uctx.fill();
        uctx.stroke();
      } else if (h.pose === 'point') {
        uctx.beginPath();
        uctx.arc(h.view.tip.x, h.view.tip.y, TUNE.tearR * k, 0, Math.PI * 2);
        uctx.stroke();
      } else if (h.pose === 'fist') {
        uctx.setLineDash([8 * k, 10 * k]);
        uctx.beginPath();
        uctx.arc(h.view.palm.x, h.view.palm.y, h.s * 0.7, 0, Math.PI * 2);
        uctx.stroke();
      } else if (h.pose === 'open') {
        uctx.globalAlpha = 0.6;
        uctx.setLineDash([4 * k, 10 * k]);
        uctx.beginPath();
        uctx.arc(h.view.palm.x, h.view.palm.y, h.s * 0.85, 0, Math.PI * 2);
        uctx.stroke();
      }
      uctx.restore();
    }
    // two hands grabbing together: arrows say "pull apart"
    const r = lastOut.ripReady;
    if (r && !ripAnim && !revealed && paperCover.left() > 0.08) arrows(r.x, r.y, r.s * 2.2, now, 1);
    const w = lastOut.wrapReady;
    if (w && !wrapAnim && paperCover.left() < 0.6) { arrows(w.ax, w.y, w.s * 1.2, now, -1, 1); arrows(w.bx, w.y, w.s * 1.2, now, -1, -1); }
  }
  if (countText) {
    const t = (now - countText.at) / 1000;
    uctx.save();
    uctx.globalAlpha = 1 - clamp((t - 0.55) / 0.3);
    uctx.font = F.brush(300 * k);
    uctx.textAlign = 'center';
    uctx.fillStyle = '#c3303a';
    uctx.shadowColor = 'rgba(255,252,245,0.95)';
    uctx.shadowBlur = 24 * k;
    uctx.fillText(countText.text, W / 2, H * 0.58);
    uctx.restore();
  }
  if (DEBUG) {
    uctx.save();
    uctx.font = `${20 * k}px monospace`;
    uctx.fillStyle = 'rgba(255,255,255,0.95)';
    uctx.shadowColor = '#000';
    uctx.shadowBlur = 4;
    const lines = [
      `${fps.toFixed(0)} fps · ${frameMs.toFixed(1)} ms · paper ${(paperCover.left() * 100).toFixed(0)}% · tissue ${(tissueCover.left() * 100).toFixed(0)}% · ribbon ${ribbon.state} · ${spec().id}${face ? ` · pucker ${face.pucker.toFixed(2)}` : ''} · blow ${blowLevel.toFixed(2)}`,
      ...(lastOut?.hands ?? []).map((h) => `hand ${h.id}: ${h.pose}${h.pinching ? ' PINCH' : ''} (${h.raw}) gap ${h.gap.toFixed(2)} · i ${h.st[0].toFixed(2)}`),
      'drag = point · shift-drag = flat hand (swipe fast) · alt-drag = pinch · alt-shift-drag = bunch (scrunch) · S shake · U untie · X rip open · W wrap · B blow',
    ];
    lines.forEach((l, i) => uctx.fillText(l, safe.x + 20 * k, safe.y + (40 + i * 28) * k));
    uctx.restore();
  }
}
function arrows(x, y, gap, now, dir = 1, only = 0) {
  const k = K;
  uctx.save();
  uctx.strokeStyle = 'rgba(255,252,245,0.95)';
  uctx.shadowColor = 'rgba(40,20,10,0.5)';
  uctx.shadowBlur = 6 * k;
  uctx.lineWidth = 4 * k;
  uctx.lineCap = uctx.lineJoin = 'round';
  const wob = Math.sin(now / 150) * 10 * k;
  for (const sgn of only ? [only] : [-1, 1]) {
    const x0 = x + sgn * (gap + wob) * (dir > 0 ? 1 : 0.6), x1 = x0 + sgn * 70 * k * dir;
    uctx.beginPath();
    uctx.moveTo(x0, y);
    uctx.lineTo(x1, y);
    uctx.moveTo(x1 - sgn * dir * 18 * k, y - 16 * k);
    uctx.lineTo(x1, y);
    uctx.lineTo(x1 - sgn * dir * 18 * k, y + 16 * k);
    uctx.stroke();
  }
  uctx.restore();
}

// ---- the photo card ----------------------------------------------------------------------

let shot = null; // a copy of the stage at the moment
function takeShot(auto = false) {
  shot = document.createElement('canvas');
  shot.width = W;
  shot.height = H;
  shot.getContext('2d').drawImage(stage, 0, 0);
  flash = 1;
  sound?.shutter();
  archiveCanvas(shot, 'photo', `unwrap-me-photo-${mediaStamp()}.jpg`, 'image/jpeg');
  if (auto) {
    toast('got it ♡ tap photo to see your card and save the strip', 3600);
    $('#photoBtn .word').textContent = 'your card ♡';
  } else openCard();
}

function renderCard() {
  const tall = shot.height > shot.width;
  const pw = tall ? 640 : 1120, ph = Math.round((pw * shot.height) / shot.width);
  const pad = 46, cw = pw + pad * 2 + 24, chh = ph + pad * 2 + 24 + 190;
  const cv = $('#cardCanvas');
  cv.width = cw;
  cv.height = chh;
  const c = cv.getContext('2d');
  c.fillStyle = '#fbf6ec';
  c.fillRect(0, 0, cw, chh);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(80,45,15,${rnd(0.02, 0.06)})`; c.fillRect(rnd(0, cw), rnd(0, chh), rnd(1, 3), rnd(1, 3)); }
  // the photo, on a white mount, slightly tilted
  c.save();
  c.translate(cw / 2, pad + 12 + ph / 2);
  c.rotate(-0.012);
  c.shadowColor = 'rgba(60,30,10,0.25)';
  c.shadowBlur = 18;
  c.shadowOffsetY = 6;
  c.fillStyle = '#fff';
  c.fillRect(-pw / 2 - 12, -ph / 2 - 12, pw + 24, ph + 24);
  c.shadowColor = 'transparent';
  c.drawImage(shot, -pw / 2, -ph / 2, pw, ph);
  c.restore();
  // washi tape on the corners
  const tape = (x, y, a, stripe) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    if (stripe) { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? 'rgba(250,245,234,0.88)' : 'rgba(195,48,58,0.62)'; c.fillRect(-80 + i * 10, -18, 10, 36); } }
    else { c.fillStyle = 'rgba(236,222,196,0.82)'; c.fillRect(-80, -18, 160, 36); }
    c.restore();
  };
  tape(pad + 30, pad + 6, -0.6, true);
  tape(cw - pad - 30, pad + 6, 0.55, false);
  // to / from, handwritten
  const to = $('#toField').value.trim() || 'you', from = $('#fromField').value.trim() || 'me';
  const ty = pad + 24 + ph + 30;
  c.fillStyle = '#2a1c14';
  c.textBaseline = 'top';
  c.font = F.hand(64);
  c.textAlign = 'left';
  c.fillText(`to: ${to}`, pad + 8, ty + 4);
  c.textAlign = 'right';
  c.fillText(`from: ${from}`, cw - pad - 8, ty + 4);
  c.textAlign = 'center';
  c.fillStyle = '#c3303a';
  c.font = F.brush(76);
  c.fillText('you\'re my present', cw / 2, ty + 78);
  const d = new Date();
  c.fillStyle = 'rgba(42,28,20,0.6)';
  c.font = F.type(20);
  c.fillText(d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toLowerCase(), cw / 2, chh - 34);
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  $('#cardDownload').download = `unwrap-me-${stamp}.png`;
  $('#cardDownload').href = cv.toDataURL('image/png');
}

function openCard() {
  if (!shot) return;
  showStrip(false);
  $('#stripBtn').hidden = !booth.strip;
  $('#cardView').hidden = false;
  setState('card');
}
// the card view shows the card, or the peek strip
function showStrip(on) {
  const cv = $('#cardCanvas');
  if (on && booth.strip) {
    cv.width = booth.strip.width;
    cv.height = booth.strip.height;
    cv.getContext('2d').drawImage(booth.strip, 0, 0);
    const d = new Date();
    $('#cardDownload').download = `unwrap-me-strip-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.png`;
    $('#cardDownload').href = cv.toDataURL('image/png');
  } else renderCard();
  $('#cardView').dataset.mode = on && booth.strip ? 'strip' : 'card';
  $('#cardDownload .word').textContent = on && booth.strip ? 'save the strip' : 'save the card';
  $('#stripBtn .word').textContent = on && booth.strip ? 'the card' : 'peek strip';
}
function closeCard() {
  $('#cardView').hidden = true;
  setState('live');
}

// ---- recording -------------------------------------------------------------------------------

let recorder = null, recStart = 0, recTimer = null, recAuto = null, stageStream = null, lastBlob = null;
async function soundTracks() {
  if (sound.ctx.state !== 'running') await Promise.race([sound.resume().catch(() => {}), sleep(400)]);
  return sound.ctx.state === 'running' ? sound.recDest.stream.getAudioTracks() : [];
}
async function startRecording() {
  window.demoUsage?.('record');
  if (state !== 'live') return;
  setState('rec-countdown');
  const tracks = soundTracks();
  stageStream ??= stage.captureStream(30);
  let rec = null;
  for (let i = 3; i >= 1; i--) {
    countText = { text: String(i), at: performance.now() };
    sound.tick(i === 1);
    if (i === 1) setTimeout(async () => { rec = startRecorder(new MediaStream([...stageStream.getVideoTracks(), ...(await tracks)])); }, 480);
    await sleep(800);
  }
  countText = null;
  while (!rec) await sleep(20);
  recorder = rec;
  recStart = performance.now();
  setState('recording');
  recTimer = setInterval(() => {
    const s = Math.floor((performance.now() - recStart) / 1000);
    $('#recTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }, 250);
  recAuto = setTimeout(stopRecording, TUNE.maxRecord * 1000);
}
async function stopRecording() {
  if (state !== 'recording') return;
  clearInterval(recTimer);
  clearTimeout(recAuto);
  setState('processing');
  const blob = await recorder.stop();
  recorder = null;
  if (lastBlob) URL.revokeObjectURL(lastBlob);
  lastBlob = URL.createObjectURL(blob);
  const v = $('#reviewVideo');
  v.src = lastBlob;
  v.muted = true;
  $('#soundBtn .word').textContent = 'sound on';
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  $('#downloadBtn').href = lastBlob;
  $('#downloadBtn').download = `unwrap-me-${stamp}.${extFor(blob.type)}`;
  archiveBlob(blob, 'video', `unwrap-me-video-${mediaStamp()}.${extFor(blob.type)}`, stage);
  $('#review').hidden = false;
  setState('review');
}
function closeReview() {
  $('#review').hidden = true;
  $('#reviewVideo').pause();
  $('#reviewVideo').removeAttribute('src');
  setState('live');
}

// ---- wiring --------------------------------------------------------------------------------

$('#startBtn').addEventListener('click', start);
$('#recBtn').addEventListener('click', () => (state === 'recording' ? stopRecording() : startRecording()));
$('#photoBtn').addEventListener('click', () => {
  if (!['live', 'recording'].includes(state)) return;
  if ($('#photoBtn .word').textContent !== 'photo' && shot) { $('#photoBtn .word').textContent = 'photo'; return openCard(); }
  takeShot(false);
});
$('#wrapBtn').addEventListener('click', () => { if (['live', 'recording'].includes(state)) startWrap(); });
$('#frameBtn').addEventListener('click', () => { if (state === 'live') setFrame(frame === 'tall' ? 'wide' : 'tall', true); });
$('#musicBtn').addEventListener('click', () => setMusic(!musicOn));
$('#stickersBtn').addEventListener('click', () => { if (['live', 'recording'].includes(state)) setPuffy(!puffy.open); });
$('#againBtn').addEventListener('click', closeReview);
$('#boothBtn').addEventListener('click', openBoothPicker);
$('#boothClose').addEventListener('click', closeBoothPicker);
$('#boothShoot').addEventListener('click', shootBooth);
$('#boothRetake').addEventListener('click', shootBooth);
$('#boothFrames').addEventListener('click', openBoothPicker);
$('#boothDone').addEventListener('click', () => { $('#boothResult').hidden = true; setState('live'); });
$('#countCancel').addEventListener('click', () => cancelCountdown(true));
$('#galleryBtn').addEventListener('click', openGallery);
$('#startGalleryBtn').addEventListener('click', openGallery);
$('#galleryClose').addEventListener('click', closeGallery);
$('#galleryDownload').addEventListener('click', downloadSelected);
$('#galleryDelete').addEventListener('click', deleteSelected);
$('#galleryAll').addEventListener('change', (e) => {
  gallerySelected = e.target.checked ? new Set(galleryItems.map((i) => i.id)) : new Set();
  renderGallery();
});
$('#viewerClose').addEventListener('click', closeViewer);
// photobooth rooms (src/room.js): invite link/code, shared background,
// synced 10-second countdown, everyone cut out and composed together
initRoom({
  video, toast, startCountdown, cancelCountdown, showPhotoResult, mediaStamp,
  setState: (s) => { if (state !== 'start') setState(s); },
  putAwayStickers: () => { if (puffy.open) setPuffy(false); },
});
$('#cardClose').addEventListener('click', closeCard);
for (const id of ['#toField', '#fromField']) $(id).addEventListener('input', () => shot && $('#cardView').dataset.mode !== 'strip' && renderCard());
$('#stripBtn').addEventListener('click', () => showStrip($('#cardView').dataset.mode !== 'strip'));
$('#cardDownload').addEventListener('click', () => window.demoUsage?.($('#cardView').dataset.mode === 'strip' ? 'save_strip' : 'save_card'));
$('#soundBtn').addEventListener('click', () => {
  const v = $('#reviewVideo');
  v.muted = !v.muted;
  $('#soundBtn .word').textContent = v.muted ? 'sound on' : 'sound off';
});

const keys = new Map();
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.target.closest?.('input, textarea')) return;
  const key = e.key.toLowerCase();
  if (state === 'start') return;
  if (key === 'escape') { if (state === 'review') return closeReview(); if (state === 'card') return closeCard(); }
  if (key === 'r' && !e.repeat) return void (state === 'recording' ? stopRecording() : startRecording());
  if (key === 'p' && !e.repeat) return $('#photoBtn').click();
  if (key === 'h') return void document.body.classList.toggle('clean');
  if (key === 't' && !e.repeat) return $('#stickersBtn').click();
  if (key === 'k') return void (showCursors = !showCursors);
  if (key === 'm' && !e.repeat) return setMusic(!musicOn);
  if (key === 'f' && state === 'live') return setFrame(frame === 'tall' ? 'wide' : 'tall', true);
  if (key === 'b' && !e.repeat) return void keys.set('b', performance.now());
  if (key === 'w' && !e.repeat && !DEBUG) return startWrap();
  if (!DEBUG || e.repeat) return;
  if (key === 's') runScript('shake');
  else if (key === 'u') runScript('untie');
  else if (key === 'x') runScript('ripOpen');
  else if (key === 'w') runScript('wrap');
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

if (DEBUG) {
  document.body.classList.add('debug');
  const move = (e) => {
    const p = toStagePx(e.clientX, e.clientY);
    dbg.x = p.x;
    dbg.y = p.y;
    dbg.shift = e.shiftKey;
    dbg.alt = e.altKey;
  };
  stage.addEventListener('pointerdown', (e) => { move(e); dbg.down = true; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', () => (dbg.down = false));
}
// a handle for tests and the console
window.__uw = {
  get state() { return { state, W, H, frame, paper: spec().id, paperLeft: paperCover.left(), tissueLeft: tissueCover.left(), bubbleSheet: bubbles.sheet.left(), popped: bubbles.poppedShare(), bubblesDone: bubbles.done, sliding: bubbles.sliding, ribbon: ribbon.state, revealed: !!revealed, ripping: !!ripAnim, wrapping: !!wrapAnim, held: [...held.values()], face: !!face, stickerOnPaper: !!stickers.onPaper, stickersPlaced: stickers.placed.map((p) => p.spot), puffyOpen: puffy.open, puffyPlaced: puffy.placed.map((p) => (p.local ? 'face' : 'screen')), puffyLeft: puffy.slots.filter((x) => !x.peeled).length, booth: booth.count, strip: !!booth.strip }; },
  stickers, puffy, setPuffy, booth, showStrip, get bubbles() { return bubbles; },
  engine, fx, ribbon, dbg, runScript, startWrap, startRip, tada: () => tada(performance.now()), takeShot, openCard, setFrame, openBoothPicker, shootBooth, startCountdown, openGallery,
  get paperCover() { return paperCover; }, get tissueCover() { return tissueCover; }, get lastOut() { return lastOut; },
  // dev: save the stage (or the card) at full size to design/shots/<name>.jpg via the local server
  async save(name, which = 'stage') {
    const cv = which === 'card' ? $('#cardCanvas') : stage;
    const r = await fetch(`/__shot?name=${encodeURIComponent(name)}`, { method: 'POST', body: cv.toDataURL('image/jpeg', 0.92) });
    return r.ok;
  },
  // debug: move the mouse-hand along pts over ms ({ shift: flat hand, alt: pinch, both: bunch,
  // hold: keep it down after}), running the real loop synchronously (works in a hidden tab)
  drive(pts, ms, opt = {}) {
    dbg.shift = !!opt.shift;
    dbg.alt = !!opt.alt;
    dbg.down = true;
    const n = Math.max(1, Math.round(ms / 16));
    for (let s = 0; s <= n; s++) {
      const t = s / n, i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), f = t * (pts.length - 1) - i;
      const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
      dbg.x = a[0] + (b[0] - a[0]) * f;
      dbg.y = a[1] + (b[1] - a[1]) * f;
      this.pump(16);
    }
    if (!opt.hold) { dbg.down = false; this.pump(opt.after ?? 400); }
  },
  // run the real loop at 60 fps for `ms` (for a throttled, hidden tab)
  pump(ms) {
    const t0 = performance.now();
    let next = t0;
    while (performance.now() - t0 < ms) {
      while (performance.now() < next) { /* wait */ }
      loop(performance.now(), true);
      next += 1000 / 60;
    }
  },
};

// fonts first (the sticker and the tag are handwritten), then wrap the present
Promise.race([Promise.all(F.load().map((f) => document.fonts.load(f))), sleep(2000)]).finally(() => {
  setFrame(frame);
  setMusic(musicOn, false);
  setState('start');
  updateGalleryBadge();
  schedule(loop);
  if (params.has('autostart')) start();
});
