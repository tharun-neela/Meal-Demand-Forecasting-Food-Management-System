"use client";

import React, { useMemo } from "react";
import { DiningHall } from "./diningHallsData";

interface QRCodeDisplayProps {
  hall: DiningHall;
  size?: number;
  className?: string;
}

// Generate realistic deterministic 25x25 QR code matrix from text
export function generateQRMatrix(text: string): boolean[][] {
  const size = 25;
  const matrix: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  // 1. Finder patterns (7x7) with 3x3 solid center
  const addFinder = (startRow: number, startCol: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        if (isBorder || isCore) {
          matrix[startRow + r][startCol + c] = true;
        }
      }
    }
  };

  addFinder(0, 0);       // Top-left
  addFinder(0, 18);      // Top-right
  addFinder(18, 0);      // Bottom-left

  // 2. Timing patterns on row 6 and col 6
  for (let i = 8; i < 17; i++) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }

  // 3. Alignment pattern at (18, 18) (5x5)
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const isAlignBorder = Math.abs(r) === 2 || Math.abs(c) === 2;
      const isAlignCore = r === 0 && c === 0;
      if (isAlignBorder || isAlignCore) {
        matrix[18 + r][18 + c] = true;
      }
    }
  }

  // Hash string
  let hash = 5381;
  const str = text || "Mess QR";
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) + str.charCodeAt(i);
    hash |= 0;
  }

  // 4. Fill data modules deterministically with a proper avalanche hash
  // (looks like a real square QR pattern, intentionally non-scannable until Admin uploads one)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      // Reserved zones (finder patterns + white separators + timing + alignment)
      const inFinderTL = r <= 7 && c <= 7;
      const inFinderTR = r <= 7 && c >= 17;
      const inFinderBL = r >= 17 && c <= 7;
      const inTiming = r === 6 || c === 6;
      const inAlign = r >= 16 && r <= 20 && c >= 16 && c <= 20;

      if (!inFinderTL && !inFinderTR && !inFinderBL && !inTiming && !inAlign) {
        let h = Math.imul(hash ^ Math.imul(r + 1, 0x9e3779b1) ^ Math.imul(c + 1, 0x85ebca6b), 0xc2b2ae35);
        h ^= h >>> 15;
        h = Math.imul(h, 0x2c1b3c6d);
        h ^= h >>> 12;
        matrix[r][c] = (h & 1) === 1;
      }
    }
  }

  return matrix;
}

// Global cache for generated QR matrices to avoid re-calculating on render
const matrixCache = new Map<string, boolean[][]>();

export function getCachedQRMatrix(key: string): boolean[][] {
  const cached = matrixCache.get(key);
  if (cached) return cached;
  const matrix = generateQRMatrix(key);
  matrixCache.set(key, matrix);
  return matrix;
}

function QRCodeDisplayComponent({ hall, size = 68, className }: QRCodeDisplayProps) {
  const matrix = useMemo(
    () => getCachedQRMatrix(hall.id + "-" + hall.name),
    [hall.id, hall.name]
  );

  // If a custom image was uploaded by admin
  if (hall.qrCode) {
    return (
      <img
        src={hall.qrCode}
        alt={`${hall.name} QR Code`}
        width={size}
        height={size}
        className={className}
        style={{
          width: size,
          height: size,
          objectFit: "contain",
          borderRadius: 6,
          display: "block",
        }}
      />
    );
  }

  // Built-in Dummy SVG QR Code with quiet-zone margin (viewBox 0 0 29 29)
  return (
    <svg
      viewBox="0 0 29 29"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={`${hall.name} QR Code`}
      style={{
        width: size,
        height: size,
        display: "block",
        borderRadius: 4,
      }}
    >
      <rect width="29" height="29" fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c + 2}
              y={r + 2}
              width="1"
              height="1"
              fill="#0f172a"
            />
          ) : null
        )
      )}
    </svg>
  );
}

const QRCodeDisplay = React.memo(QRCodeDisplayComponent);
export default QRCodeDisplay;

// Helper to download the QR code as crisp high-DPI PNG image
export function downloadQRCodeImage(
  hall: DiningHall,
  mode: "poster" | "raw" = "poster"
) {
  if (typeof window === "undefined") return;

  const safeSlug = hall.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "mess";

  // Direct raw download for uploaded custom QR image if requested
  if (mode === "raw" && hall.qrCode) {
    const link = document.createElement("a");
    link.download = `${safeSlug}-qr-raw.png`;
    link.href = hall.qrCode;
    link.click();
    return;
  }

  const canvas = document.createElement("canvas");
  const isRaw = mode === "raw";
  const canvasSize = 800;
  canvas.width = canvasSize;
  canvas.height = isRaw ? canvasSize : canvasSize + 130;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const finishDownload = () => {
    const link = document.createElement("a");
    link.download = `${safeSlug}-qr${isRaw ? "-raw" : ""}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  if (hall.qrCode) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const pad = isRaw ? 48 : 72;
      const qrBox = canvasSize - pad * 2;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, pad, isRaw ? pad : 56, qrBox, qrBox);

      if (!isRaw) {
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 38px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(hall.name, canvasSize / 2, canvasSize + 24);

        ctx.fillStyle = "#64748b";
        ctx.font = "600 22px system-ui, -apple-system, sans-serif";
        ctx.fillText("Official Mess Entrance Attendance QR Code", canvasSize / 2, canvasSize + 66);
      }

      finishDownload();
    };
    img.src = hall.qrCode;
    return;
  }

  // Draw crisp vector SVG Matrix onto high-DPI Canvas
  const matrix = generateQRMatrix(hall.id + "-" + hall.name);
  const padding = isRaw ? 64 : 80;
  const qrSize = canvasSize - padding * 2;
  const cellSize = qrSize / 29;

  ctx.fillStyle = "#0f172a";
  for (let r = 0; r < 25; r++) {
    for (let c = 0; c < 25; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(
          Math.floor(padding + (c + 2) * cellSize),
          Math.floor((isRaw ? padding : 56) + (r + 2) * cellSize),
          Math.ceil(cellSize),
          Math.ceil(cellSize)
        );
      }
    }
  }

  if (!isRaw) {
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 38px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(hall.name, canvasSize / 2, canvasSize + 24);

    ctx.fillStyle = "#64748b";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("Official Mess Entrance Attendance QR Code", canvasSize / 2, canvasSize + 66);
  }

  finishDownload();
}
