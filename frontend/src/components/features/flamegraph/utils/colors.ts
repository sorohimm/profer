import type {
  ColorScheme,
  FrameColors,
  FrameNode,
  PackageColorMap,
} from "../types";

function interpolateColor(
  color1: number[],
  color2: number[],
  t: number,
): number[] {
  return color1.map((c, i) => Math.round(c + (color2[i] - c) * t));
}

function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function hexToRgb(hex: string): number[] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? [
        parseInt(result[1], 16),
        parseInt(result[2], 16),
        parseInt(result[3], 16),
      ]
    : [128, 128, 128];
}

// Percentage-based color stops (green -> yellow -> red)
const percentColorStops = [
  { percent: 0, color: [46, 184, 122] }, // #2eb87a - green
  { percent: 15, color: [52, 211, 153] }, // #34d399 - emerald
  { percent: 30, color: [234, 179, 8] }, // #eab308 - yellow
  { percent: 50, color: [245, 158, 11] }, // #f59e0b - amber
  { percent: 70, color: [239, 68, 68] }, // #ef4444 - red
  { percent: 100, color: [185, 28, 28] }, // #b91c1c - dark red
];

// Self-time color stops (cool -> hot)
const selfTimeColorStops = [
  { percent: 0, color: [59, 130, 246] }, // #3b82f6 - blue
  { percent: 10, color: [52, 211, 153] }, // #34d399 - emerald
  { percent: 30, color: [234, 179, 8] }, // #eab308 - yellow
  { percent: 50, color: [245, 158, 11] }, // #f59e0b - amber
  { percent: 70, color: [239, 68, 68] }, // #ef4444 - red
  { percent: 100, color: [185, 28, 28] }, // #b91c1c - dark red
];

/** Default Go package color palette */
export const GO_PACKAGE_COLORS: PackageColorMap = {
  runtime: "#6b7280",
  "runtime/": "#6b7280",
  sync: "#6b7280",
  syscall: "#6b7280",
  "internal/": "#6b7280",
  "net/http": "#3b82f6",
  "net/": "#60a5fa",
  "crypto/": "#8b5cf6",
  "google.golang.org/grpc": "#a78bfa",
  "google.golang.org/": "#8b5cf6",
  "github.com/": "#10b981",
  "encoding/json": "#f59e0b",
  "encoding/": "#fbbf24",
  "database/sql": "#ec4899",
  io: "#06b6d4",
  os: "#14b8a6",
  fmt: "#a3a3a3",
  reflect: "#f472b6",
  testing: "#a3e635",
};

function getColorFromStops(
  percent: number,
  stops: typeof percentColorStops,
): number[] {
  let lower = stops[0];
  let upper = stops[stops.length - 1];

  for (let i = 0; i < stops.length - 1; i++) {
    if (percent >= stops[i].percent && percent <= stops[i + 1].percent) {
      lower = stops[i];
      upper = stops[i + 1];
      break;
    }
  }

  const range = upper.percent - lower.percent;
  const t = range > 0 ? (percent - lower.percent) / range : 0;
  return interpolateColor(lower.color, upper.color, t);
}

function buildColors(color: number[]): FrameColors {
  const bg = rgbToHex(color[0], color[1], color[2]);
  const strokeColor = color.map((c) => Math.max(0, Math.round(c * 0.75)));
  const stroke = rgbToHex(strokeColor[0], strokeColor[1], strokeColor[2]);
  const luminance =
    (color[0] * 0.299 + color[1] * 0.587 + color[2] * 0.114) / 255;
  const text = luminance > 0.5 ? "#000000" : "#ffffff";
  return { bg, text, stroke };
}

export function getColorByPercent(percent: number): FrameColors {
  const color = getColorFromStops(percent, percentColorStops);
  return buildColors(color);
}

export function getColorBySelfTime(selfPercent: number): FrameColors {
  const color = getColorFromStops(selfPercent, selfTimeColorStops);
  return buildColors(color);
}

export function extractPackageName(funcName: string): string {
  const lastDot = funcName.lastIndexOf(".");
  if (lastDot === -1) return funcName;

  let pkg = funcName.substring(0, lastDot);

  const parenIdx = pkg.indexOf(".(");
  if (parenIdx !== -1) {
    pkg = pkg.substring(0, parenIdx);
  }

  return pkg;
}

export function getColorByPackage(funcName: string): FrameColors {
  const pkg = extractPackageName(funcName);

  let matchedColor: string | null = null;
  let longestMatch = 0;

  for (const [prefix, color] of Object.entries(GO_PACKAGE_COLORS)) {
    if (pkg.startsWith(prefix) && prefix.length > longestMatch) {
      matchedColor = color;
      longestMatch = prefix.length;
    }
  }

  if (matchedColor) {
    const rgb = hexToRgb(matchedColor);
    return buildColors(rgb);
  }

  const hash = hashString(pkg);
  const hue = hash % 360;
  const rgb = hslToRgb(hue, 55, 45);
  return buildColors(rgb);
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const chr = str.charCodeAt(i);
    hash = (hash << 5) - hash + chr;
    hash |= 0;
  }
  return Math.abs(hash);
}

function hslToRgb(h: number, s: number, l: number): number[] {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
  };
  return [
    Math.round(f(0) * 255),
    Math.round(f(8) * 255),
    Math.round(f(4) * 255),
  ];
}

const UNCHANGED_COLOR: FrameColors = {
  bg: "#6b7280",
  text: "#ffffff",
  stroke: "rgba(107,114,128,0.3)",
};

export function getColorByDelta(
  deltaType?: string,
  deltaPercent?: number | null,
  delta?: number | null,
  threshold?: number,
): FrameColors {
  if (
    threshold &&
    threshold > 0 &&
    delta != null &&
    Math.abs(delta) < threshold
  ) {
    return UNCHANGED_COLOR;
  }

  switch (deltaType) {
    case "new":
      return { bg: "#eab308", text: "#000000", stroke: "rgba(234,179,8,0.5)" };
    case "removed":
      return { bg: "#3b82f6", text: "#ffffff", stroke: "rgba(59,130,246,0.5)" };
    case "increased": {
      if (deltaPercent != null && deltaPercent > 50) {
        return {
          bg: "#ef4444",
          text: "#ffffff",
          stroke: "rgba(239,68,68,0.5)",
        };
      }
      return { bg: "#f97316", text: "#000000", stroke: "rgba(249,115,22,0.5)" };
    }
    case "decreased": {
      if (deltaPercent != null && deltaPercent < -50) {
        return {
          bg: "#22c55e",
          text: "#000000",
          stroke: "rgba(34,197,94,0.5)",
        };
      }
      return { bg: "#4ade80", text: "#000000", stroke: "rgba(74,222,128,0.5)" };
    }
    default:
      return UNCHANGED_COLOR;
  }
}

export function getFrameColors(
  frame: FrameNode,
  rootValue: number,
  scheme: ColorScheme,
  diffThreshold?: number,
): FrameColors {
  switch (scheme) {
    case "package": {
      if (frame.color) {
        const rgb = hexToRgb(frame.color);
        return buildColors(rgb);
      }
      return getColorByPackage(frame.name);
    }
    case "self-time": {
      const selfPercent =
        frame.selfPercent ??
        (rootValue > 0 ? (frame.self / rootValue) * 100 : 0);
      return getColorBySelfTime(selfPercent);
    }
    case "diff": {
      return getColorByDelta(
        frame.data?.deltaType,
        frame.data?.deltaPercent,
        frame.data?.delta,
        diffThreshold,
      );
    }
    case "percentage":
    default: {
      const percent =
        frame.valuePercent ??
        (rootValue > 0 ? (frame.value / rootValue) * 100 : 0);
      return getColorByPercent(percent);
    }
  }
}
