import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { appleStartupImages, startupIconSize } from '../src/lib/appleStartupImages.mjs';

const appIcon = fileURLToPath(new URL('../src/app/icon.svg', import.meta.url));
await mkdir(new URL('../public/startup/', import.meta.url), { recursive: true });

for (const { url, width, height, scale } of appleStartupImages) {
  const size = startupIconSize * scale;
  const icon = await sharp(appIcon).resize(size, size).png().toBuffer();
  await sharp({ create: { width, height, channels: 3, background: '#000000' } })
    .composite([{ input: icon, gravity: 'centre' }])
    .png({ palette: true, dither: 0 })
    .toFile(fileURLToPath(new URL(`../public${url}`, import.meta.url)));
}
