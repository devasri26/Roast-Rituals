import assert from 'node:assert/strict';
import { collectFrameManifest, frameFolders } from '../vite.config.js';
import { menuCategories, reviews, storyImages } from '../src/menuData.js';

const playbackRates = Object.fromEntries(menuCategories.map(({ folder, fps }) => [folder, fps]));
playbackRates['coffee beans'] = 20;

const manifest = collectFrameManifest();
let availableTotal = 0;
let includedTotal = 0;

for (const folder of frameFolders) {
  const frames = manifest[folder];
  const rate = playbackRates[folder];
  assert.ok(frames.length > 0, `${folder} has no valid JPG frames`);
  assert.ok(rate > 0, `${folder} has no playback rate`);

  const frameNumbers = frames.map((filename) => {
    const match = filename.match(/(\d+)(?=\.jpe?g$)/i);
    assert.ok(match, `${folder}/${filename} has no numeric frame index`);
    return Number(match[1]);
  });
  assert.equal(new Set(frameNumbers).size, frames.length, `${folder} has duplicate frame numbers`);
  assert.deepEqual(frameNumbers, Array.from({ length: frames.length }, (_, index) => index + 1), `${folder} is not a continuous sequence from frame 1`);

  availableTotal += frames.length;
  includedTotal += frames.length;
  console.log(`${folder}: ${frames.length} available / ${frames.length} included; ${frames[0]} → ${frames.at(-1)}; ${(frames.length / rate).toFixed(2)}s at ${rate}fps`);
}

assert.equal(includedTotal, availableTotal, 'Not every valid frame is included in playback');
console.log(`Verified ${includedTotal}/${availableTotal} valid JPG frames across ${frameFolders.length} folders.`);

if (process.argv.includes('--http')) {
  const baseUrlArgument = process.argv.find((argument) => argument.startsWith('--base-url='));
  const baseUrl = baseUrlArgument?.slice('--base-url='.length) ?? 'http://127.0.0.1:5173';
  const framePaths = frameFolders.flatMap((folder) => manifest[folder].map((filename) =>
    `/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`));
  const imagePaths = [
    ...menuCategories.flatMap(({ products }) => products.map(({ image }) => image)),
    ...storyImages.map(({ src }) => src),
    ...reviews.map(({ image }) => image),
  ];
  assert.equal(new Set(reviews.map(({ image }) => image)).size, 4, 'Review images must all be different');
  const paths = [...framePaths, ...imagePaths];
  const failures = [];
  let nextPath = 0;
  const workers = Array.from({ length: 16 }, async () => {
    while (nextPath < paths.length) {
      const path = paths[nextPath];
      nextPath += 1;
      try {
        const response = await fetch(`${baseUrl}${path}`, { method: 'HEAD' });
        if (!response.ok) failures.push(`${response.status} ${path}`);
      } catch (error) {
        failures.push(`${error.message} ${path}`);
      }
    }
  });
  await Promise.all(workers);
  assert.deepEqual(failures, [], `Some frame URLs did not load: ${failures.slice(0, 10).join(', ')}`);
  console.log(`HTTP HEAD check passed for ${framePaths.length}/${framePaths.length} frame URLs and ${imagePaths.length}/${imagePaths.length} website images.`);
}
