import { ColorFamily, DeviceType } from "@prisma/client";

export const COLOR_FAMILY_META: Record<
  ColorFamily,
  { label: string; swatch: string }
> = {
  RED: { label: "Red", swatch: "#C83E37" },
  ORANGE: { label: "Orange", swatch: "#F06224" },
  YELLOW: { label: "Yellow", swatch: "#E0B43A" },
  GREEN: { label: "Green", swatch: "#2E7D57" },
  BLUE: { label: "Blue", swatch: "#2B5FA8" },
  PURPLE: { label: "Purple", swatch: "#6E4FA3" },
  PINK: { label: "Pink", swatch: "#C96D88" },
  BROWN: { label: "Brown", swatch: "#7D4E2D" },
  BLACK: { label: "Black / Dark", swatch: "#1B1B1F" },
  WHITE: { label: "White / Light", swatch: "#ECE8DF" },
  GREY: { label: "Grey", swatch: "#7B7F87" },
};

export const DEVICE_LABELS: Record<DeviceType, string> = {
  LAPTOP_16_9: "Laptop 4K (16:9)",
  ULTRAWIDE_21_9: "Ultrawide (21:9)",
  PHONE_9_16: "Phone 4K (9:16)",
  IPAD: "iPad / Tablet",
  LOCK_SCREEN: "Lock Screen",
};
