import fs from "fs";
import path from "path";
import sharp from "sharp";

const publicDir = path.resolve(import.meta.dirname, "../public");
const svgPath = path.join(publicDir, "favicon.svg");
const svg = fs.readFileSync(svgPath);

async function main() {
  // Standard icons (purpose: "any")
  await sharp(svg).resize(32, 32).png().toFile(path.join(publicDir, "favicon-32.png"));
  await sharp(svg).resize(180, 180).png().toFile(path.join(publicDir, "apple-touch-icon-180.png"));
  await sharp(svg).resize(192, 192).png().toFile(path.join(publicDir, "icon-192.png"));
  await sharp(svg).resize(512, 512).png().toFile(path.join(publicDir, "icon-512.png"));

  // Maskable 512x512 icon: place 384x384 (75% safe zone) centered on #152253 background
  const inner = await sharp(svg).resize(384, 384).png().toBuffer();
  await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 21, g: 34, b: 83, alpha: 1 },
    },
  })
    .composite([{ input: inner, gravity: "center" }])
    .png()
    .toFile(path.join(publicDir, "icon-maskable-512.png"));

  // Monochrome white-on-transparent notification icon (prevents blank white square on Android)
  const monoSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <g transform="translate(10, 10) scale(1.8333)" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 7v14"/>
        <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>
      </g>
    </svg>`
  );
  await sharp(monoSvg).resize(96, 96).png().toFile(path.join(publicDir, "notification-icon-96.png"));

  console.log("Generated PWA icons in client/public/");
}

main().catch((err) => {
  console.error("generate-icons failed:", err);
  process.exit(1);
});
