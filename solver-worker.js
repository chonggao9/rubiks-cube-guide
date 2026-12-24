/* Web Worker: Kociemba 3x3x3 solver backed by local vendor/cube.js + vendor/solve.js */
importScripts("./vendor/cube.js", "./vendor/solve.js");

let ready = false;

// Standard Kociemba corner & edge facelet indices (U:0-8, R:9-17, F:18-26, D:27-35, L:36-44, B:45-53)
const CORNER_FACELETS = [
  [8, 9, 20],   // URF
  [6, 18, 38],  // UFL
  [0, 36, 47],  // ULB
  [2, 45, 11],  // UBR
  [29, 26, 15], // DFR
  [27, 44, 24], // DLF
  [33, 53, 42], // DBL
  [35, 17, 51]  // DRB
];
const CORNER_COLORS = [
  ["U", "R", "F"],
  ["U", "F", "L"],
  ["U", "L", "B"],
  ["U", "B", "R"],
  ["D", "F", "R"],
  ["D", "L", "F"],
  ["D", "B", "L"],
  ["D", "R", "B"]
];
const EDGE_FACELETS = [
  [5, 10],  // UR
  [7, 19],  // UF
  [3, 37],  // UL
  [1, 46],  // UB
  [32, 16], // DR
  [28, 25], // DF
  [30, 43], // DL
  [34, 52], // DB
  [23, 12], // FR
  [21, 41], // FL
  [50, 39], // BL
  [48, 14]  // BR
];
const EDGE_COLORS = [
  ["U", "R"], ["U", "F"], ["U", "L"], ["U", "B"],
  ["D", "R"], ["D", "F"], ["D", "L"], ["D", "B"],
  ["F", "R"], ["F", "L"], ["B", "L"], ["B", "R"]
];

function permutationParity(arr) {
  let inv = 0;
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      if (arr[i] > arr[j]) inv++;
    }
  }
  return inv % 2;
}

function validateFacelets(str) {
  if (typeof str !== "string" || str.length !== 54) {
    return "魔方状态长度异常，请确认 6 个面共 54 格都已填色。";
  }
  const counts = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const ch of str) {
    if (!(ch in counts)) return "还有未填色的格子，请先将所有灰色格子涂满。";
    counts[ch]++;
  }
  const names = { U: "黄", R: "橙", F: "绿", D: "白", L: "红", B: "蓝" };
  for (const k of Object.keys(counts)) {
    if (counts[k] !== 9) {
      return `颜色数量不对：${names[k]}色当前有 ${counts[k]} 格（标准魔方每种颜色必须恰好 9 格）。`;
    }
  }
  // Check centers
  const expectedCenters = [[4, "U"], [13, "R"], [22, "F"], [31, "D"], [40, "L"], [49, "B"]];
  for (const [idx, ch] of expectedCenters) {
    if (str[idx] !== ch) return "中心块颜色与固定朝向不符，请保持黄顶、绿前、白底。";
  }

  // Validate 8 corners
  const cp = new Array(8);
  const co = new Array(8);
  const usedCorners = new Set();
  for (let i = 0; i < 8; i++) {
    const f = CORNER_FACELETS[i].map(idx => str[idx]);
    let ori = -1;
    for (let k = 0; k < 3; k++) {
      if (f[k] === "U" || f[k] === "D") {
        ori = k;
        break;
      }
    }
    if (ori === -1) return "有角块填色不合法（每个角块必须包含且仅包含 1 个黄色或白色贴纸）。";
    const c1 = f[(ori + 1) % 3];
    const c2 = f[(ori + 2) % 3];
    let matched = -1;
    for (let j = 0; j < 8; j++) {
      if (CORNER_COLORS[j][0] === f[ori] && CORNER_COLORS[j][1] === c1 && CORNER_COLORS[j][2] === c2) {
        matched = j;
        break;
      }
    }
    if (matched === -1 || usedCorners.has(matched)) {
      return "存在重复或不可能存在的角块配色（例如白黄相邻或同色重复），请对照真魔方复查角块填色。";
    }
    usedCorners.add(matched);
    cp[i] = matched;
    co[i] = ori % 3;
  }

  // Validate 12 edges
  const ep = new Array(12);
  const eo = new Array(12);
  const usedEdges = new Set();
  for (let i = 0; i < 12; i++) {
    const f0 = str[EDGE_FACELETS[i][0]];
    const f1 = str[EDGE_FACELETS[i][1]];
    let matched = -1;
    let ori = 0;
    for (let j = 0; j < 12; j++) {
      if (EDGE_COLORS[j][0] === f0 && EDGE_COLORS[j][1] === f1) {
        matched = j;
        ori = 0;
        break;
      }
      if (EDGE_COLORS[j][0] === f1 && EDGE_COLORS[j][1] === f0) {
        matched = j;
        ori = 1;
        break;
      }
    }
    if (matched === -1 || usedEdges.has(matched)) {
      return "存在重复或不可能存在的棱块配色（例如红橙同块、白黄同块），请复查棱块填色。";
    }
    usedEdges.add(matched);
    ep[i] = matched;
    eo[i] = ori;
  }

  const cornerTwistSum = co.reduce((a, b) => a + b, 0);
  if (cornerTwistSum % 3 !== 0) {
    return "检测到「单角翻转」物理无解状态：请先复查角块填色是否涂错；若确认没涂错，说明你的魔方有 1 个角块被拧反了，需用手轻轻原地掰正。";
  }

  const edgeFlipSum = eo.reduce((a, b) => a + b, 0);
  if (edgeFlipSum % 2 !== 0) {
    return "检测到「单棱翻转」物理无解状态：请复查棱块填色；若确认没涂错，说明魔方曾散架装反了某个棱块，需拆下翻转 180° 装回。";
  }

  if (permutationParity(cp) !== permutationParity(ep)) {
    return "检测到「两块互换」奇偶无解状态：请复查是否有两格填反；若确认填色无误，说明魔方曾装错零件，需拆下任意两块互换装回。";
  }

  return null;
}

function ensureReady() {
  if (!ready) {
    Cube.initSolver();
    ready = true;
  }
}

self.onmessage = (e) => {
  const { type, id, facelets } = e.data || {};
  try {
    if (type === "init") {
      ensureReady();
      self.postMessage({ type: "ready" });
      return;
    }
    if (type === "random") {
      ensureReady();
      const c = Cube.random();
      self.postMessage({ type: "random_result", id, facelets: c.asString() });
      return;
    }
    if (type === "solve") {
      const errMsg = validateFacelets(facelets);
      if (errMsg) {
        self.postMessage({ type: "solve_result", id, ok: false, error: errMsg });
        return;
      }
      if (facelets === "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB") {
        self.postMessage({ type: "solve_result", id, ok: true, alreadySolved: true, solution: "" });
        return;
      }
      ensureReady();
      const cube = Cube.fromString(facelets);
      const solution = cube.solve();
      // Double-check solution actually solves the cube
      cube.move(solution);
      if (!cube.isSolved()) {
        self.postMessage({ type: "solve_result", id, ok: false, error: "求解校验未通过，请重试或检查填色。" });
        return;
      }
      self.postMessage({ type: "solve_result", id, ok: true, alreadySolved: false, solution });
    }
  } catch (err) {
    self.postMessage({ type: "solve_result", id, ok: false, error: "求解异常：" + (err && err.message ? err.message : String(err)) });
  }
};
