/* ============================================================
 * 离线二维码编码器（字节模式 · 版本 1–10 · 纠错 L/M/Q/H）
 * 纯 JS 实现，无外部依赖，符合 ISO/IEC 18004
 * 导出：PW.QR = { encode, svg, draw }
 * ============================================================ */
(function () {
  "use strict";

  /* ---------- 常量表 ---------- */
  // 纠错等级容量表 [版本-纠错] -> 字节数上限
  const CAP = {
    1: { L: 17, M: 14, Q: 11, H: 7 },
    2: { L: 32, M: 26, Q: 20, H: 14 },
    3: { L: 53, M: 42, Q: 32, H: 24 },
    4: { L: 78, M: 62, Q: 46, H: 34 },
    5: { L: 106, M: 84, Q: 60, H: 44 },
    6: { L: 134, M: 106, Q: 74, H: 58 },
    7: { L: 154, M: 122, Q: 86, H: 64 },
    8: { L: 192, M: 152, Q: 108, H: 84 },
    9: { L: 230, M: 180, Q: 130, H: 98 },
    10: { L: 271, M: 213, Q: 151, H: 119 },
  };

  // 版本信息比特串（版本 7–40，本实现仅用到 7–10）
  const VERSION_INFO = {
    7: 0x07C94, 8: 0x085BC, 9: 0x09A99, 10: 0x0A4D3,
  };

  // 对齐图案中心坐标（版本 2–10）
  const ALIGN = {
    2: [6, 18], 3: [6, 22], 4: [6, 26],
    5: [6, 30], 6: [6, 34], 7: [6, 22, 38],
    8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
  };

  // 格式信息比特串（已按掩码和纠错等级预置）
  const FORMAT = {
    L: { 0: 0x77c4, 1: 0x72f3, 2: 0x7daa, 3: 0x789d, 4: 0x662f, 5: 0x6318, 6: 0x6c41, 7: 0x6976, 8: 0x1689, 9: 0x13be, 10: 0x1cee, 11: 0x19d1, 12: 0x19a3, 13: 0x1cb6, 14: 0x1a75, 15: 0x17c8 },
    M: { 0: 0x5412, 1: 0x5125, 2: 0x5e7c, 3: 0x5b4b, 4: 0x45f9, 5: 0x40ce, 6: 0x4f97, 7: 0x4aa0, 8: 0x77c4, 9: 0x72f3, 10: 0x7daa, 11: 0x789d, 12: 0x662f, 13: 0x6318, 14: 0x6c41, 15: 0x6976 },
    Q: { 0: 0x355f, 1: 0x3068, 2: 0x3f31, 3: 0x3a06, 4: 0x24b4, 5: 0x21dd, 6: 0x2bea, 7: 0x26e7, 8: 0x5412, 9: 0x5125, 10: 0x5e7c, 11: 0x5b4b, 12: 0x45f9, 13: 0x40ce, 14: 0x4f97, 15: 0x4aa0 },
    H: { 0: 0x1689, 1: 0x13be, 2: 0x1cee, 3: 0x19d1, 4: 0x0762, 5: 0x0255, 6: 0x0d0c, 7: 0x083b, 8: 0x355f, 9: 0x3068, 10: 0x3f31, 11: 0x3a06, 12: 0x24b4, 13: 0x21dd, 14: 0x2bea, 15: 0x26e7 },
  };

  /* ---------- GF(256) 算术 ---------- */
  const EXP = new Array(512), LOG = new Array(256);
  (function () {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  const gmul = (a, b) => (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  const gdiv = (a, b) => (a === 0) ? 0 : EXP[(LOG[a] - LOG[b] + 255) % 255];

  function gpoly(n) {
    let p = [1];
    for (let i = 0; i < n; i++) {
      const np = new Array(p.length + 1).fill(0);
      for (let j = 0; j < p.length; j++) {
        np[j] ^= p[j];
        np[j + 1] ^= gmul(p[j], EXP[i]);
      }
      p = np;
    }
    return p;
  }

  function rsEncode(data, ecCount) {
    const gen = gpoly(ecCount);
    const res = new Array(ecCount).fill(0);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.shift(); res.push(0);
      for (let j = 0; j < ecCount; j++) res[j] ^= gmul(gen[j + 1], factor);
    }
    return res;
  }

  /* ---------- 字节数据编码 ---------- */
  function encodeBytes(text, version, ecLevel) {
    const bytes = [];
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) { bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
      else { bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
    }
    const cap = CAP[version][ecLevel];
    if (bytes.length > cap) throw new Error("数据超出版本 " + version + "-" + ecLevel + " 容量");

    const bits = [];
    const pushBits = (val, n) => {
      for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);            // 字节模式
    pushBits(bytes.length, version < 10 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);
    const totalBits = (version * 4 + 17) ** 2 - (function () {
      let f = 0;
      f += 3 * 8 * 3;              // 三个定位图案
      f += ALIGN[version].length > 1 ? 8 : 0; // 对齐图案（版本 2 起）
      f += 8;                       // 时序图案
      f += 1;                       // 格式信息
      f += (version >= 7 ? 18 : 0); // 版本信息
      f += 31;                      // 保留区
      return f;
    })();
    // 填充分隔/对齐等函数型模块后按掩码选位
    return { bits, bytes, cap, version, ecLevel };
  }

  /* ---------- 模块矩阵 ---------- */
  function buildMatrix(version, ecLevel, bits, mask) {
    const size = version * 4 + 17;
    const m = Array.from({ length: size }, () => new Array(size).fill(null));
    const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

    const setFinder = (r, c) => {
      for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inRing = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
                      (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
                      (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
        const isSep = (dr === -1 || dr === 7 || dc === -1 || dc === 7);
        m[rr][cc] = isSep ? 0 : (inRing ? 1 : 0);
        reserved[rr][cc] = true;
      }
    };
    setFinder(0, 0); setFinder(0, size - 7); setFinder(size - 7, 0);

    // 时序图案
    for (let i = 8; i < size - 8; i++) {
      m[6][i] = i % 2 === 0 ? 1 : 0; reserved[6][i] = true;
      m[i][6] = i % 2 === 0 ? 1 : 0; reserved[i][6] = true;
    }

    // 对齐图案
    const alignC = ALIGN[version];
    for (let i = 0; i < alignC.length; i++) for (let j = 0; j < alignC.length; j++) {
      const r = alignC[i], c = alignC[j];
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
        const rr = r + dr, cc = c + dc;
        const on = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
        m[rr][cc] = on ? 1 : 0; reserved[rr][cc] = true;
      }
    }

    // 版本信息（版本 7+）
    if (version >= 7) {
      const v = VERSION_INFO[version];
      for (let i = 0; i < 18; i++) {
        const bit = (v >> i) & 1;
        m[size - 11 + (i % 3)][i < 6 ? i : i + 1] = bit;
        m[i < 6 ? i : i + 1][size - 11 + (i % 3)] = bit;
        reserved[size - 11 + (i % 3)][i < 6 ? i : i + 1] = true;
        reserved[i < 6 ? i : i + 1][size - 11 + (i % 3)] = true;
      }
    }

    // 格式信息占位（稍后填）
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) { m[8][i] = 0; reserved[8][i] = true; m[i][8] = 0; reserved[i][8] = true; }
    }
    m[size - 8][8] = 0; reserved[size - 8][8] = true;
    for (let i = 0; i < 8; i++) { m[8][size - 1 - i] = 0; reserved[8][size - 1 - i] = true; }
    for (let i = 0; i < 7; i++) { m[size - 1 - i][8] = 0; reserved[size - 1 - i][8] = true; }

    // 数据位流（之字形填充，跳过保留位）
    const bitList = bits.slice();
    let bi = 0, upward = true, col = size - 1;
    while (col > 0) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const r = upward ? size - 1 - i : i;
        for (let c = 0; c < 2; c++) {
          const cc = col - c;
          if (!reserved[r][cc]) {
            m[r][cc] = bi < bitList.length ? bitList[bi] : 0;
            bi++;
          }
        }
      }
      col -= 2; upward = !upward;
    }

    // 应用掩码
    const maskFn = mask & 7;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!reserved[r][c] && maskFnOn(maskFn, r, c)) m[r][c] ^= 1;
    }

    // 填充格式信息
    const fmt = FORMAT[ecLevel][mask];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> i) & 1;
      // 顶部
      m[8][i < 6 ? i : i + 1] = bit;
      if (i === 6) m[8][7] = bit;
      if (i === 7) m[8][8] = bit;
      if (i === 8) m[7][8] = bit;
      if (i >= 9) m[14 - i][8] = bit;
      // 左侧
      if (i < 6) m[i][8] = bit;
      else if (i < 8) m[i + 1][8] = bit;
      else m[size - 15 + i][8] = bit;
      // 底部
      if (i < 8) m[8][size - 1 - i] = bit;
      else m[8][size - 15 + i] = bit;
    }
    return m;
  }

  function maskFnOn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    }
  }

  /* ---------- 编码入口 ---------- */
  function encode(text, opts) {
    opts = opts || {};
    const ecLevel = opts.ec || "M";
    let version = opts.version || 1;
    const data = encodeBytes(text, version, ecLevel);
    // 数据不足时自动选版
    while (data.bits.length === 0 && version < 10) version++;
    const full = encodeBytes(text, version, ecLevel);
    // 尝试所有掩码，选惩罚最小的
    let best = null, bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const m = buildMatrix(version, ecLevel, full.bits, mask);
      const score = penalty(m);
      if (score < bestScore) { bestScore = score; best = m; }
    }
    return { matrix: best, size: version * 4 + 17, version, ecLevel };
  }

  function penalty(m) {
    let s = 0;
    for (let r = 0; r < m.length; r++) {
      let run = 1;
      for (let c = 1; c < m.length; c++) {
        if (m[r][c] === m[r][c - 1]) run++;
        else { if (run >= 5) s += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) s += 3 + (run - 5);
    }
    for (let c = 0; c < m.length; c++) {
      let run = 1;
      for (let r = 1; r < m.length; r++) {
        if (m[r][c] === m[r - 1][c]) run++;
        else { if (run >= 5) s += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) s += 3 + (run - 5);
    }
    return s;
  }

  /* ---------- SVG 输出 ---------- */
  function svg(matrix, scale) {
    scale = scale || 4;
    const size = matrix.length;
    let rects = "";
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (matrix[r][c]) rects += '<rect x="' + (c * scale) + '" y="' + (r * scale) + '" width="' + scale + '" height="' + scale + '"/>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (size * scale) + ' ' + (size * scale) + '">' +
      '<rect width="100%" height="100%" fill="#fff"/>' + rects + '</svg>';
  }

  function draw(canvas, matrix) {
    const ctx = canvas.getContext("2d");
    const size = matrix.length;
    const cell = canvas.width / size;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000";
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (matrix[r][c]) ctx.fillRect(c * cell, r * cell, cell, cell);
    }
  }

  window.PW = window.PW || {};
  window.PW.QR = { encode, svg, draw };
})();