'use client';

import React, { useMemo } from 'react';

/**
 * Self-contained, 100% offline ISO/IEC 18004 QR Code SVG renderer (Byte mode, ECC Level L, Versions 1-10).
 * Keeps sensitive TOTP `otpauth://` secrets strictly inside the browser (never sent to third-party QR APIs).
 */

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j++) {
      res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return res;
}

// Version specs for ECC Level L (Versions 1..10)
// [totalCodewords, ecPerBlock, numBlocks1, dataPerBlock1, numBlocks2, dataPerBlock2, alignmentCenters]
interface VersionSpec {
  version: number;
  size: number;
  totalData: number;
  ecPerBlock: number;
  blocks: Array<[number, number]>; // [count, dataCodewordsPerBlock]
  align: number[];
}

const VERSION_SPECS_L: VersionSpec[] = [
  { version: 1, size: 21, totalData: 19, ecPerBlock: 7, blocks: [[1, 19]], align: [] },
  { version: 2, size: 25, totalData: 34, ecPerBlock: 10, blocks: [[1, 34]], align: [6, 18] },
  { version: 3, size: 29, totalData: 55, ecPerBlock: 15, blocks: [[1, 55]], align: [6, 22] },
  { version: 4, size: 33, totalData: 80, ecPerBlock: 20, blocks: [[1, 80]], align: [6, 26] },
  { version: 5, size: 37, totalData: 108, ecPerBlock: 26, blocks: [[1, 108]], align: [6, 30] },
  { version: 6, size: 41, totalData: 136, ecPerBlock: 18, blocks: [[2, 68]], align: [6, 34] },
  { version: 7, size: 45, totalData: 156, ecPerBlock: 20, blocks: [[2, 78]], align: [6, 22, 38] },
  { version: 8, size: 49, totalData: 194, ecPerBlock: 24, blocks: [[2, 97]], align: [6, 24, 42] },
  { version: 9, size: 53, totalData: 232, ecPerBlock: 30, blocks: [[2, 116]], align: [6, 26, 46] },
  { version: 10, size: 57, totalData: 274, ecPerBlock: 18, blocks: [[2, 68], [2, 69]], align: [6, 28, 50] },
];

// BCH(15, 5) format info for ECC Level L (bits 01) and mask 0..7
const FORMAT_INFO_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

// BCH(18, 6) version info for versions 7..10
const VERSION_INFO: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSION_SPECS_L.find((s) => {
    const countBits = s.version <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + bytes.length * 8;
    return neededBits <= s.totalData * 8;
  });

  if (!spec) {
    throw new Error('QR payload exceeds supported length');
  }

  // 1. Encode data bitstream (Byte mode: 0100)
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

  const maxBits = spec.totalData * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = new Uint8Array(spec.totalData);
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
    dataCodewords[i] = b;
  }

  let padIdx = 0;
  for (let i = bits.length / 8; i < spec.totalData; i++) {
    dataCodewords[i] = padIdx % 2 === 0 ? 0xec : 0x11;
    padIdx++;
  }

  // 2. Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [count, len] of spec.blocks) {
    for (let b = 0; b < count; b++) {
      const slice = dataCodewords.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
    }
  }

  const finalBytes: number[] = [];
  const maxBlockLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxBlockLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) finalBytes.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) finalBytes.push(ec[i]);
  }

  // 3. Build matrix + function patterns
  const N = spec.size;
  const modules: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false));
  const isFunc: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= N || c < 0 || c >= N) return;
    modules[r][c] = dark;
    isFunc[r][c] = true;
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= N || c < 0 || c >= N) continue;
        const inBorder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inBorder &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const r of spec.align) {
    for (const c of spec.align) {
      if (isFunc[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = N - 8; i < N; i++) {
    setFunc(8, i, false);
    setFunc(i, 8, false);
  }
  setFunc(N - 8, 8, true);

  // Version info for v >= 7
  if (spec.version >= 7 && VERSION_INFO[spec.version]) {
    const vInfo = VERSION_INFO[spec.version];
    for (let i = 0; i < 18; i++) {
      const bit = ((vInfo >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = N - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // 4. Place data bits in zig-zag order
  const allBits: number[] = [];
  for (const byte of finalBytes) {
    for (let b = 7; b >= 0; b--) allBits.push((byte >>> b) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let right = N - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < N; vert++) {
      const r = upward ? N - 1 - vert : vert;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!isFunc[r][c]) {
          modules[r][c] = bitIdx < allBits.length ? allBits[bitIdx] === 1 : false;
          bitIdx++;
        }
      }
    }
    upward = !upward;
  }

  // 5. Evaluate 8 masks & pick lowest penalty
  const maskFns: Array<(r: number, c: number) => boolean> = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  const writeFormat = (grid: boolean[][], maskIdx: number) => {
    const fmt = FORMAT_INFO_L[maskIdx];
    const bit = (i: number) => ((fmt >>> i) & 1) === 1;
    // Around top-left
    for (let i = 0; i <= 5; i++) grid[8][i] = bit(14 - i);
    grid[8][7] = bit(8);
    grid[8][8] = bit(7);
    grid[7][8] = bit(6);
    for (let i = 0; i <= 5; i++) grid[5 - i][8] = bit(5 - i);
    // Split along bottom-left & top-right
    for (let i = 0; i < 7; i++) grid[N - 1 - i][8] = bit(14 - i);
    for (let i = 0; i < 8; i++) grid[8][N - 8 + i] = bit(7 - i);
  };

  let bestGrid = modules;
  let bestPenalty = Infinity;

  for (let m = 0; m < 8; m++) {
    const candidate = modules.map((row, r) =>
      row.map((val, c) => (isFunc[r][c] ? val : maskFns[m](r, c) ? !val : val)),
    );
    writeFormat(candidate, m);

    // Simple Rule 1 + Rule 2 + Rule 4 penalty scoring
    let penalty = 0;
    let darkCount = 0;
    for (let r = 0; r < N; r++) {
      let runRow = 1;
      let runCol = 1;
      for (let c = 0; c < N; c++) {
        if (candidate[r][c]) darkCount++;
        if (c > 0) {
          if (candidate[r][c] === candidate[r][c - 1]) runRow++;
          else {
            if (runRow >= 5) penalty += runRow - 2;
            runRow = 1;
          }
          if (candidate[c][r] === candidate[c - 1][r]) runCol++;
          else {
            if (runCol >= 5) penalty += runCol - 2;
            runCol = 1;
          }
        }
        if (r < N - 1 && c < N - 1) {
          const v = candidate[r][c];
          if (candidate[r][c + 1] === v && candidate[r + 1][c] === v && candidate[r + 1][c + 1] === v) {
            penalty += 3;
          }
        }
      }
      if (runRow >= 5) penalty += runRow - 2;
      if (runCol >= 5) penalty += runCol - 2;
    }
    const pct = Math.abs((darkCount * 100) / (N * N) - 50);
    penalty += Math.floor(pct / 5) * 10;

    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestGrid = candidate;
    }
  }

  return bestGrid;
}

interface QrCodeSvgProps {
  value: string;
  size?: number;
}

export default function QrCodeSvg({ value, size = 200 }: QrCodeSvgProps) {
  const matrix = useMemo(() => {
    try {
      return encodeQrMatrix(value);
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return null;

  const quiet = 4;
  const total = matrix.length + quiet * 2;
  const paths: string[] = [];

  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Authenticator QR Code"
      style={{ display: 'block', background: '#ffffff', borderRadius: 10 }}
    >
      <rect width={total} height={total} fill="#ffffff" />
      <path d={paths.join('')} fill="#0f172a" />
    </svg>
  );
}
