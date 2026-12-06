import sharp from "sharp";

function buildWatermarkSvg(width: number, height: number, compact: boolean): Buffer {
  const fontSize = compact ? Math.max(14, Math.round(width * 0.028)) : Math.max(20, Math.round(width * 0.026));
  const badgeFontSize = compact ? 11 : 13;
  const badgeWidth = compact ? 148 : 210;
  const badgeHeight = compact ? 26 : 32;

  const svg = `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <pattern id="wm" width="${Math.round(width * 0.45)}" height="${Math.round(height * 0.35)}" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
      <text x="20" y="${Math.round(height * 0.16)}" fill="rgba(255,255,255,0.22)" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-weight="600" font-size="${fontSize}" letter-spacing="3">
        CITRUSLABS PREVIEW
      </text>
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#wm)" />
  <g transform="translate(${width - badgeWidth - 16}, ${height - badgeHeight - 16})">
    <rect width="${badgeWidth}" height="${badgeHeight}" rx="999" fill="rgba(11,11,11,0.68)" stroke="rgba(255,255,255,0.2)" stroke-width="1" />
    <text x="${badgeWidth / 2}" y="${badgeHeight / 2 + 4}" text-anchor="middle" fill="rgba(255,255,255,0.88)" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-weight="600" font-size="${badgeFontSize}" letter-spacing="1.2">
      ${compact ? "WATERMARKED" : "WATERMARKED PREVIEW"}
    </text>
  </g>
</svg>`.trim();

  return Buffer.from(svg, "utf8");
}

async function renderWatermarkedWebp(params: {
  sourceBuffer: Buffer;
  maxDimension: number;
  quality: number;
  compact: boolean;
}): Promise<Buffer> {
  const resized = await sharp(params.sourceBuffer)
    .rotate()
    .resize({
      width: params.maxDimension,
      height: params.maxDimension,
      fit: "inside",
      withoutEnlargement: true,
    })
    .toBuffer({ resolveWithObject: true });

  const { width, height } = resized.info;
  const svgOverlay = buildWatermarkSvg(width, height, params.compact);

  return sharp(resized.data)
    .composite([{ input: svgOverlay, top: 0, left: 0 }])
    .webp({ quality: params.quality })
    .toBuffer();
}

export async function createWatermarkedPreview(sourceBuffer: Buffer): Promise<Buffer> {
  return renderWatermarkedWebp({
    sourceBuffer,
    maxDimension: 1600,
    quality: 90,
    compact: false,
  });
}

export async function createWatermarkedThumbnail(sourceBuffer: Buffer): Promise<Buffer> {
  return renderWatermarkedWebp({
    sourceBuffer,
    maxDimension: 960,
    quality: 86,
    compact: true,
  });
}
