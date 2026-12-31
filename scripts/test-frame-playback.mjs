import assert from 'node:assert/strict';
import { FrameSequencePlayer } from '../src/frameSequence.js';
import { collectFrameManifest, frameFolders } from '../vite.config.js';
import { menuCategories } from '../src/menuData.js';

const manifest = collectFrameManifest();
const menuFolders = new Set(menuCategories.map(({ folder }) => folder));

for (const folder of menuFolders) {
  const frames = manifest[folder];
  const category = menuCategories.find((item) => item.folder === folder);
  const drawn = [];
  const rafQueue = [];
  let rafId = 0;
  const player = new FrameSequencePlayer({
    frameCount: frames.length,
    fps: category.fps,
    requestFrame: (callback) => {
      rafQueue.push({ id: ++rafId, callback });
      return rafId;
    },
    cancelFrame: (id) => {
      const position = rafQueue.findIndex((entry) => entry.id === id);
      if (position >= 0) rafQueue.splice(position, 1);
    },
    onFrame: (index) => {
      drawn.push(frames[index]);
      return true;
    },
  });

  player.start();
  player.start();
  assert.equal(rafQueue.length, 1, `${folder}: duplicate start created more than one animation loop`);
  const frameDuration = 1000 / category.fps;
  let time = 0;
  const requiredAdvances = frames.length + 1; // first frame through final frame and one full loop
  while (drawn.length < requiredAdvances && time < frameDuration * requiredAdvances * 4) {
    const next = rafQueue.shift();
    assert.ok(next, `${folder}: animation loop stopped before reaching its last frame`);
    time += 1000 / 60;
    next.callback(time);
  }

  assert.equal(drawn.length, requiredAdvances, `${folder}: not enough frames were drawn`);
  assert.equal(drawn[0], frames[0], `${folder}: playback did not start at the first frame`);
  assert.equal(drawn[1], frames[1], `${folder}: second frame is out of order`);
  assert.equal(drawn[Math.floor(frames.length / 2)], frames[Math.floor(frames.length / 2)], `${folder}: middle frame is out of order`);
  assert.equal(drawn[frames.length - 1], frames.at(-1), `${folder}: playback did not reach the actual final frame`);
  assert.equal(drawn[frames.length], frames[0], `${folder}: loop did not return to the first frame after the final frame`);
  player.dispose();

  console.log(`${folder}: ${frames.length}/${frames.length} sequential frames; first, middle, last and loop verified at ${category.fps}fps.`);
}

// A temporarily unavailable frame must hold the previous image, then advance once it becomes ready.
const delayedQueue = [];
const delayedDraws = [];
let delayedFrameReady = false;
let delayedId = 0;
const delayedPlayer = new FrameSequencePlayer({
  frameCount: 3,
  fps: 10,
  requestFrame: (callback) => {
    delayedQueue.push({ id: ++delayedId, callback });
    return delayedId;
  },
  cancelFrame: (id) => {
    const position = delayedQueue.findIndex((entry) => entry.id === id);
    if (position >= 0) delayedQueue.splice(position, 1);
  },
  onFrame: (index) => {
    if (index === 1 && !delayedFrameReady) return false;
    delayedDraws.push(index);
    return true;
  },
});
delayedPlayer.start();
let delayedTime = 0;
for (let step = 0; step < 12; step += 1) {
  const next = delayedQueue.shift();
  delayedTime += 1000 / 60;
  next.callback(delayedTime);
}
assert.deepEqual(delayedDraws, [0], 'The player advanced past a frame that was still loading');
delayedFrameReady = true;
for (let step = 0; step < 8 && delayedDraws.at(-1) !== 1; step += 1) {
  const next = delayedQueue.shift();
  delayedTime += 1000 / 60;
  next.callback(delayedTime);
}
assert.equal(delayedDraws.at(-1), 1, 'The player did not resume on the exact delayed frame');
delayedPlayer.dispose();

const resumeQueue = [];
const resumeDraws = [];
let resumeId = 0;
const resumePlayer = new FrameSequencePlayer({
  frameCount: 4,
  fps: 10,
  requestFrame: (callback) => {
    resumeQueue.push({ id: ++resumeId, callback });
    return resumeId;
  },
  cancelFrame: (id) => {
    const position = resumeQueue.findIndex((entry) => entry.id === id);
    if (position >= 0) resumeQueue.splice(position, 1);
  },
  onFrame: (index) => {
    resumeDraws.push(index);
    return true;
  },
});
resumePlayer.start();
let resumeTime = 0;
while (resumePlayer.frameIndex === 0) {
  const next = resumeQueue.shift();
  resumeTime += 1000 / 60;
  next.callback(resumeTime);
}
const pausedAt = resumePlayer.frameIndex;
resumePlayer.stop();
assert.equal(resumeQueue.length, 0, 'Stopping offscreen left an animation callback queued');
resumePlayer.start();
assert.equal(resumePlayer.frameIndex, pausedAt, 'Resuming offscreen reset the sequence to the first frame');
for (let step = 0; step < 8 && resumePlayer.frameIndex === pausedAt; step += 1) {
  const next = resumeQueue.shift();
  resumeTime += 1000 / 60;
  next.callback(resumeTime);
}
assert.equal(resumePlayer.frameIndex, (pausedAt + 1) % 4, 'Resuming did not continue from the paused frame');
resumePlayer.dispose();

assert.equal(menuFolders.size, 4, 'Expected exactly four menu video categories');
console.log(`Verified all four menu frame sequences, delayed-frame handling, single-loop starts and scroll pause/resume behavior.`);
