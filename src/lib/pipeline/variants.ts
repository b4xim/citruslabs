import { DeviceType, Orientation } from "@prisma/client";
import sharp from "sharp";

export type OutputFormat = "jpg" | "png";

export interface DeviceVariantSpec {
  deviceType: DeviceType;
  width: number;
  height: number;
  label: string;
}

export const DEVICE_VARIANT_SPECS: DeviceVariantSpec[] = [
  {
    deviceType: DeviceType.LAPTOP_16_9,
    width: 3840,
    height: 2160,
    label: "Laptop 4K (16:9)",
  },
  {
    deviceType: DeviceType.ULTRAWIDE_21_9,
    width: 3440,
    height: 1440,
    label: "Ultrawide (21:9)",
  },
  {
    deviceType: DeviceType.PHONE_9_16,
    width: 2160,
    height: 3840,
    label: "Phone 4K (9:16)",
  },
  {
    deviceType: DeviceType.IPAD,
    width: 2732,
    height: 2048,
    label: "iPad / Tablet",
  },
  {
    deviceType: DeviceType.LOCK_SCREEN,
    width: 1290,
    height: 2796,
    label: "Lock Screen",
  },
];

export const MOBILE_DEVICE_TYPES = new Set<DeviceType>([
  DeviceType.PHONE_9_16,
  DeviceType.LOCK_SCREEN,
]);

export function getDeviceSpecsForTarget(mobileOnly: boolean): DeviceVariantSpec[] {
  if (!mobileOnly) return DEVICE_VARIANT_SPECS;
  return DEVICE_VARIANT_SPECS.filter((spec) =>
    MOBILE_DEVICE_TYPES.has(spec.deviceType)
  );
}

export interface GeneratedVariant {
  deviceType: DeviceType;
  width: number;
  height: number;
  format: OutputFormat;
  contentType: string;
  body: Buffer;
  sizeBytes: number;
}

export async function inferSourceOrientation(
  sourceBuffer: Buffer
): Promise<Orientation> {
  const meta = await sharp(sourceBuffer).metadata();
  const width = meta.width ?? 16;
  const height = meta.height ?? 9;
  const ratio = width / height;

  if (ratio >= 2.0) return Orientation.ULTRAWIDE;
  if (ratio > 1.15) return Orientation.LANDSCAPE;
  if (ratio < 0.85) return Orientation.PORTRAIT;
  return Orientation.SQUARE;
}

export async function generateDeviceVariant(
  sourceBuffer: Buffer,
  spec: DeviceVariantSpec,
  format: OutputFormat = "jpg"
): Promise<GeneratedVariant> {
  let pipeline = sharp(sourceBuffer)
    .rotate()
    .resize(spec.width, spec.height, {
      fit: "cover",
      position: "attention",
    });

  if (format === "png") {
    pipeline = pipeline.png({ compressionLevel: 9, palette: false });
  } else {
    pipeline = pipeline.jpeg({
      quality: 93,
      mozjpeg: true,
      chromaSubsampling: "4:4:4",
    });
  }

  const body = await pipeline.toBuffer();

  return {
    deviceType: spec.deviceType,
    width: spec.width,
    height: spec.height,
    format,
    contentType: format === "png" ? "image/png" : "image/jpeg",
    body,
    sizeBytes: body.byteLength,
  };
}
