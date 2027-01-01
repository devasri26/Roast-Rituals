
import {
  closeSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
} from 'node:fs';

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export const frameFolders = [
  'coffee beans',
  'hot coffee',
  'iced lattee',
  'non coffee',
  'dessert',
];

const virtualModuleId = 'virtual:roast-ritual-frame-manifest';
const resolvedVirtualModuleId = `\0${virtualModuleId}`;

function compareFrameNames(first, second) {
  return first.localeCompare(second, undefined, {
    numeric: true,
    sensitivity: 'base',
  }) || first.localeCompare(second);
}

function isValidJpeg(filePath) {
  const descriptor = openSync(filePath, 'r');
  const header = Buffer.alloc(3);

  try {
    return (
      readSync(descriptor, header, 0, 3, 0) === 3 &&
      header[0] === 0xff &&
      header[1] === 0xd8 &&
      header[2] === 0xff
    );
  } finally {
    closeSync(descriptor);
  }
}

export const collectFrameManifest = () =>
  Object.fromEntries(
    frameFolders.map((folder) => {
      const directory = path.join(projectRoot, folder);

      const frames = readdirSync(directory, {
        withFileTypes: true,
      })
        .filter(
          (entry) =>
            entry.isFile() &&
            /\.jpe?g$/i.test(entry.name) &&
            isValidJpeg(path.join(directory, entry.name))
        )
        .map((entry) => entry.name)
        .sort(compareFrameNames);

      return [folder, frames];
    })
  );

function frameManifestPlugin() {
  const watchedDirectories = frameFolders.map((folder) =>
    path.join(projectRoot, folder)
  );

  const framePathChanged = (changedPath) => {
    const relativePath = path.relative(projectRoot, changedPath);

    return (
      frameFolders.some((folder) =>
        relativePath.startsWith(`${folder}${path.sep}`)
      ) && /\.jpe?g$/i.test(changedPath)
    );
  };

  return {
    name: 'roast-ritual-frame-manifest',

    resolveId(id) {
      if (id === virtualModuleId) {
        return resolvedVirtualModuleId;
      }

      return null;
    },

    load(id) {
      if (id !== resolvedVirtualModuleId) {
        return null;
      }

      return `export default ${JSON.stringify(
        collectFrameManifest()
      )};`;
    },

    // Copy every frame into the production build.
    generateBundle() {
      const manifest = collectFrameManifest();

      for (const folder of frameFolders) {
        const frames = manifest[folder];

        for (const filename of frames) {
          const sourcePath = path.join(
            projectRoot,
            folder,
            filename
          );

          this.emitFile({
            type: 'asset',
            fileName: `${folder}/${filename}`,
            source: readFileSync(sourcePath),
          });
        }

        console.log(
          `[Roast & Ritual] ${folder}: ${frames.length} frames added`
        );
      }
    },

    configureServer(server) {
      server.watcher.add(watchedDirectories);

      const refreshManifest = (changedPath) => {
        if (!framePathChanged(changedPath)) return;

        server.ws.send({ type: 'full-reload' });
      };

      server.watcher.on('add', refreshManifest);
      server.watcher.on('unlink', refreshManifest);
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    frameManifestPlugin(),
  ],
});
