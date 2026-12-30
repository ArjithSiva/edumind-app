import fs from "fs";
import path from "path";
import sharp from "sharp";

const rootDir = path.resolve(import.meta.dirname, "../..");
const svgPath = path.join(rootDir, "client/public/favicon.svg");
const resDir = path.join(rootDir, "android-twa/app/src/main/res");
const svg = fs.readFileSync(svgPath);

// Monochrome white-on-transparent book silhouette for Android notification bar
const monoSvg = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <g transform="translate(10, 10) scale(1.8333)" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 7v14"/>
      <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>
    </g>
  </svg>`
);

const LAUNCHER_DENSITIES = [
  ["mipmap-mdpi", 48],
  ["mipmap-hdpi", 72],
  ["mipmap-xhdpi", 96],
  ["mipmap-xxhdpi", 144],
  ["mipmap-xxxhdpi", 192],
];

const NOTIF_DENSITIES = [
  ["drawable-mdpi", 24],
  ["drawable-hdpi", 36],
  ["drawable-xhdpi", 48],
  ["drawable-xxhdpi", 72],
  ["drawable-xxxhdpi", 96],
];

async function makeRoundIcon(size) {
  const base = await sharp(svg).resize(size, size).png().toBuffer();
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/>
    </svg>`
  );
  return sharp(base)
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function main() {
  for (const [dir, size] of LAUNCHER_DENSITIES) {
    const outDir = path.join(resDir, dir);
    fs.mkdirSync(outDir, { recursive: true });
    await sharp(svg).resize(size, size).png().toFile(path.join(outDir, "ic_launcher.png"));
    const roundBuf = await makeRoundIcon(size);
    fs.writeFileSync(path.join(outDir, "ic_launcher_round.png"), roundBuf);
  }

  for (const [dir, size] of NOTIF_DENSITIES) {
    const outDir = path.join(resDir, dir);
    fs.mkdirSync(outDir, { recursive: true });
    await sharp(monoSvg).resize(size, size).png().toFile(path.join(outDir, "ic_notification_icon.png"));
  }

  const splashDir = path.join(resDir, "drawable");
  fs.mkdirSync(splashDir, { recursive: true });
  await sharp(svg).resize(300, 300).png().toFile(path.join(splashDir, "splash.png"));

  console.log("Generated Android TWA launcher, round, splash, and monochrome notification icons.");
}

main().catch((err) => {
  console.error("generate-twa-icons failed:", err);
  process.exit(1);
});
