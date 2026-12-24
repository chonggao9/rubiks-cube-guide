import { LESSONS, NOTATION_MOVES, CHEATSHEET_ITEMS, MOVE_CN } from "./data.js";

const STORAGE_KEY = "rubiks_guide_done_v1";
const BASE_ORIENTATION = "z2"; // 统一白底黄顶、绿前视角

const SOLVED_FACELETS = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";
const BLANK_FACELETS = (() => {
  const arr = Array(54).fill("X");
  arr[4] = "U"; arr[13] = "R"; arr[22] = "F";
  arr[31] = "D"; arr[40] = "L"; arr[49] = "B";
  return arr.join("");
})();

const PALETTE = [
  { code: "U", name: "黄(顶)", cls: "c-y" },
  { code: "D", name: "白(底)", cls: "c-w" },
  { code: "F", name: "绿(前)", cls: "c-g" },
  { code: "B", name: "蓝(后)", cls: "c-b" },
  { code: "R", name: "橙(右)", cls: "c-o" },
  { code: "L", name: "红(左)", cls: "c-r" }
];

const NET_FACES = [
  { key: "U", offset: 0, label: "顶 U（黄心）", col: 2, row: 1 },
  { key: "L", offset: 36, label: "左 L（红心）", col: 1, row: 2 },
  { key: "F", offset: 18, label: "前 F（绿心）", col: 2, row: 2 },
  { key: "R", offset: 9, label: "右 R（橙心）", col: 3, row: 2 },
  { key: "B", offset: 45, label: "后 B（蓝心）", col: 4, row: 2 },
  { key: "D", offset: 27, label: "底 D（白心）", col: 2, row: 3 }
];

let state = {
  activeLessonId: "basics",
  activeCaseIdx: 0,
  activeNotationIdx: 0,
  tempoScale: 0.6,
  doneIds: loadDoneIds(),
  solverFacelets: SOLVED_FACELETS.split(""),
  solverBrush: "U",
  solverBusy: false,
  solverError: "",
  solverSolution: null, // null | "" | "R U ..."
  solverActiveStep: 0
};

let solverWorker = null;
let solverReqId = 0;
let isPainting = false;
window.addEventListener("pointerup", () => { isPainting = false; });

function getSolverWorker() {
  if (!solverWorker) {
    solverWorker = new Worker("./solver-worker.js");
    solverWorker.postMessage({ type: "init" });
  }
  return solverWorker;
}

function loadDoneIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveDoneIds() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.doneIds]));
  } catch {
    // 忽略无痕模式存储限制
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createTwistyPlayer({ alg, setupAnchor = "end", stickering = "full", tempoScale = 0.6 }) {
  const player = document.createElement("twisty-player");
  player.setAttribute("puzzle", "3x3x3");
  player.setAttribute("alg", alg);
  player.setAttribute("experimental-setup-alg", BASE_ORIENTATION);
  player.setAttribute("experimental-setup-anchor", setupAnchor);
  player.setAttribute("experimental-stickering", stickering);
  player.setAttribute("hint-facelets", "floating");
  player.setAttribute("back-view", "top-right");
  player.setAttribute("background", "none");
  player.setAttribute("tempo-scale", String(tempoScale));
  return player;
}

function updateProgressUI() {
  const total = LESSONS.length;
  const done = state.doneIds.size;
  const pct = Math.round((done / total) * 100);
  document.getElementById("progress-text").textContent = `${done} / ${total} 已掌握`;
  document.getElementById("progress-bar").style.width = `${pct}%`;
  document.getElementById("mobile-progress").textContent = `${done}/${total}`;
}

function renderSidebar() {
  const nav = document.getElementById("nav-list");
  nav.innerHTML = "";
  for (const lesson of LESSONS) {
    const isActive = lesson.id === state.activeLessonId;
    const isDone = state.doneIds.has(lesson.id);
    const btn = el("button", `nav-item${isActive ? " active" : ""}${isDone ? " done" : ""}`);
    btn.type = "button";
    const badge = el("span", "nav-badge", isDone ? "✓" : lesson.badge);
    const label = el("span", "nav-label", lesson.navTitle);
    btn.append(badge, label);
    btn.addEventListener("click", () => {
      selectLesson(lesson.id);
      closeMobileSidebar();
    });
    nav.appendChild(btn);
  }
  updateProgressUI();
}

function selectLesson(id) {
  state.activeLessonId = id;
  state.activeCaseIdx = 0;
  renderSidebar();
  renderLesson();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function toggleDone(id) {
  if (state.doneIds.has(id)) {
    state.doneIds.delete(id);
  } else {
    state.doneIds.add(id);
  }
  saveDoneIds();
  renderSidebar();
  renderLesson();
}

function renderLessonHeader(lesson) {
  const wrap = el("div", "lesson-header");
  const left = el("div");
  left.append(
    el("div", "lesson-kicker", lesson.kicker),
    el("h3", "", lesson.title),
    el("p", "lesson-subtitle", lesson.subtitle)
  );
  const isDone = state.doneIds.has(lesson.id);
  const doneBtn = el("button", `btn done-btn${isDone ? " is-done" : ""}`, isDone ? "✓ 已掌握本课" : "标记为已掌握");
  doneBtn.type = "button";
  doneBtn.addEventListener("click", () => toggleDone(lesson.id));
  wrap.append(left, doneBtn);
  return wrap;
}

function renderGoalCard(goals) {
  const card = el("div", "card");
  card.appendChild(el("h4", "", "🎯 本步要点"));
  const grid = el("div", "goal-grid");
  for (const g of goals) {
    const box = el("div", "goal-box");
    box.append(el("div", "label", g.label), el("div", "val", g.val));
    grid.appendChild(box);
  }
  card.appendChild(grid);
  return card;
}

function renderPitfalls(pitfalls) {
  if (!pitfalls || !pitfalls.length) return null;
  const card = el("div", "card");
  card.appendChild(el("h4", "", "🛟 小白常见卡点排查"));
  const list = el("div", "pitfall-list");
  for (const p of pitfalls) {
    const d = el("details", "pitfall");
    d.append(el("summary", "", p.q), el("p", "", p.a));
    list.appendChild(d);
  }
  card.appendChild(list);
  return card;
}

function renderBasicsLesson(lesson) {
  const frag = document.createDocumentFragment();
  frag.appendChild(renderLessonHeader(lesson));
  frag.appendChild(renderGoalCard(lesson.goals));

  // 1. 零件与配色认知
  const structCard = el("div", "card");
  structCard.appendChild(el("h4", "", "🧩 第一件事：认识三种块"));
  const ul = el("ul", "step-list");
  ul.innerHTML = `
    <li><strong>中心块（6 个，1 种颜色）</strong>：在每个面的正中间，互相连着轴心，<strong>永远不会相对移动</strong>。白色中心块对面永远是黄色，绿色对面是蓝色，红色对面是橙色。</li>
    <li><strong>棱块（12 个，2 种颜色）</strong>：在每条边的中间。拼十字、拼中层时找的都是棱块。</li>
    <li><strong>角块（8 个，3 种颜色）</strong>：在魔方的 8 个尖角上。</li>
  `;
  structCard.appendChild(ul);

  const legend = el("div", "color-legend");
  const colors = [
    ["c-w", "白色 = 底层 (D)"],
    ["c-y", "黄色 = 顶层 (U)"],
    ["c-g", "绿色 = 前面 (F)"],
    ["c-b", "蓝色 = 背面 (B)"],
    ["c-o", "橙色 = 右面 (R)"],
    ["c-r", "红色 = 左面 (L)"]
  ];
  for (const [cls, txt] of colors) {
    const chip = el("div", "color-chip");
    chip.append(el("span", `dot ${cls}`), el("span", "", txt));
    legend.appendChild(chip);
  }
  structCard.appendChild(legend);
  frag.appendChild(structCard);

  // 2. 符号交互实验室
  const labCard = el("div", "card");
  labCard.appendChild(el("h4", "", "🧪 转动符号实验室（点哪个转哪个）"));
  const layout = el("div", "demo-layout");

  const activeMove = NOTATION_MOVES[state.activeNotationIdx];
  const playerPanel = el("div", "player-panel");
  const player = createTwistyPlayer({
    alg: activeMove.alg,
    setupAnchor: "start",
    stickering: "full",
    tempoScale: state.tempoScale
  });
  playerPanel.appendChild(player);

  const controls = el("div", "player-controls");
  for (const [val, label] of [[0.5, "0.5x 极慢"], [1, "1.0x 标准"]]) {
    const b = el("button", `speed-btn${state.tempoScale === val ? " active" : ""}`, label);
    b.type = "button";
    b.addEventListener("click", () => {
      state.tempoScale = val;
      player.setAttribute("tempo-scale", String(val));
      controls.querySelectorAll(".speed-btn").forEach(x => x.classList.remove("active"));
      b.classList.add("active");
    });
    controls.appendChild(b);
  }
  const replayBtn = el("button", "btn outline sm", "▶ 再演示一次");
  replayBtn.type = "button";
  replayBtn.addEventListener("click", () => {
    player.timestamp = 0;
    player.play();
  });
  controls.appendChild(replayBtn);
  playerPanel.appendChild(controls);
  playerPanel.appendChild(el("div", "drag-hint", "提示：按住 3D 魔方可以任意角度拖拽旋转观察"));

  const right = el("div");
  const infoBox = el("div", "alg-box");
  infoBox.innerHTML = `
    <div class="alg-label">当前演示符号</div>
    <div class="alg-formula">${activeMove.symbol} — ${activeMove.name}</div>
    <div class="alg-mnemonic">${activeMove.tip}</div>
  `;
  right.appendChild(infoBox);

  const grid = el("div", "notation-grid");
  NOTATION_MOVES.forEach((m, idx) => {
    const cardBtn = el("button", `move-card${idx === state.activeNotationIdx ? " active" : ""}`);
    cardBtn.type = "button";
    cardBtn.append(
      el("div", "move-symbol", m.symbol),
      el("div", "move-name", m.name),
      el("div", "move-tip", m.tip)
    );
    cardBtn.addEventListener("click", () => {
      state.activeNotationIdx = idx;
      renderLesson();
      // 自动播放新选中的演示
      requestAnimationFrame(() => {
        const p = document.querySelector("#lesson-container twisty-player");
        if (p && typeof p.play === "function") {
          p.timestamp = 0;
          p.play();
        }
      });
    });
    grid.appendChild(cardBtn);
  });
  right.appendChild(grid);

  layout.append(playerPanel, right);
  labCard.appendChild(layout);
  frag.appendChild(labCard);

  const pitfalls = renderPitfalls(lesson.pitfalls);
  if (pitfalls) frag.appendChild(pitfalls);
  return frag;
}

function renderStepLesson(lesson) {
  const frag = document.createDocumentFragment();
  frag.appendChild(renderLessonHeader(lesson));
  frag.appendChild(renderGoalCard(lesson.goals));

  const demoCard = el("div", "card");
  demoCard.appendChild(el("h4", "", "🎬 3D 分步演示与跟练"));

  // 情况切换 Tabs
  if (lesson.cases.length > 1) {
    const tabs = el("div", "case-tabs");
    lesson.cases.forEach((c, idx) => {
      const t = el("button", `case-tab${idx === state.activeCaseIdx ? " active" : ""}`, c.label);
      t.type = "button";
      t.addEventListener("click", () => {
        state.activeCaseIdx = idx;
        renderLesson();
      });
      tabs.appendChild(t);
    });
    demoCard.appendChild(tabs);
  }

  const currentCase = lesson.cases[state.activeCaseIdx] || lesson.cases[0];
  const layout = el("div", "demo-layout");

  const playerPanel = el("div", "player-panel");
  const player = createTwistyPlayer({
    alg: currentCase.alg,
    setupAnchor: currentCase.setupAnchor || "end",
    stickering: currentCase.stickering || "full",
    tempoScale: state.tempoScale
  });
  playerPanel.appendChild(player);

  const controls = el("div", "player-controls");
  for (const [val, label] of [[0.5, "0.5x 极慢"], [0.8, "0.8x 舒缓"], [1.2, "1.2x 标准"]]) {
    const b = el("button", `speed-btn${state.tempoScale === val ? " active" : ""}`, label);
    b.type = "button";
    b.addEventListener("click", () => {
      state.tempoScale = val;
      player.setAttribute("tempo-scale", String(val));
      controls.querySelectorAll(".speed-btn").forEach(x => x.classList.remove("active"));
      b.classList.add("active");
    });
    controls.appendChild(b);
  }
  const replayBtn = el("button", "btn outline sm", "↺ 从头慢放");
  replayBtn.type = "button";
  replayBtn.addEventListener("click", () => {
    player.timestamp = 0;
    player.play();
  });
  controls.appendChild(replayBtn);
  playerPanel.appendChild(controls);
  playerPanel.appendChild(el("div", "drag-hint", "点下方 ▶ 播放，也可以拖动进度条一格一格跟转"));

  const right = el("div");
  const algBox = el("div", "alg-box");
  algBox.innerHTML = `
    <div class="alg-label">本步公式 / 手法</div>
    <div class="alg-formula">${currentCase.formula}</div>
    <div class="alg-mnemonic">💡 ${currentCase.mnemonic}</div>
  `;
  right.appendChild(algBox);

  const ol = el("ol", "step-list");
  for (const s of currentCase.steps) {
    ol.appendChild(el("li", "", s));
  }
  right.appendChild(ol);

  layout.append(playerPanel, right);
  demoCard.appendChild(layout);
  frag.appendChild(demoCard);

  const pitfalls = renderPitfalls(lesson.pitfalls);
  if (pitfalls) frag.appendChild(pitfalls);
  return frag;
}

function renderCheatSheetLesson(lesson) {
  const frag = document.createDocumentFragment();
  frag.appendChild(renderLessonHeader(lesson));

  const card = el("div", "card");
  const headRow = el("div", "lesson-header");
  headRow.style.marginBottom = "12px";
  headRow.appendChild(el("h4", "", "📋 7 步全公式速查卡"));
  const printBtn = el("button", "btn outline sm", "🖨️ 打印本页小抄");
  printBtn.type = "button";
  printBtn.addEventListener("click", () => window.print());
  headRow.appendChild(printBtn);
  card.appendChild(headRow);

  const grid = el("div", "cheat-grid");
  for (const item of CHEATSHEET_ITEMS) {
    const c = el("div", "cheat-card");
    c.append(
      el("div", "cheat-step", item.step),
      el("h5", "", item.name),
      el("div", "cheat-alg", item.alg),
      el("div", "lesson-subtitle", item.when)
    );
    const btn = el("button", "btn solid-blue sm", "▶ 3D 魔方演示");
    btn.type = "button";
    btn.style.alignSelf = "flex-start";
    btn.style.marginTop = "4px";
    btn.addEventListener("click", () => openPreviewModal(item));
    c.appendChild(btn);
    grid.appendChild(c);
  }
  card.appendChild(grid);
  frag.appendChild(card);

  // 无解排查与进阶路线
  const extraCard = el("div", "card");
  extraCard.appendChild(el("h4", "", "🛠️ 万能排查：怎么判断我的魔方是不是装错了？"));
  const ul = el("ul", "step-list");
  ul.innerHTML = `
    <li><strong>单角翻转</strong>：如果全魔方只剩 1 个角块颜色拧反了，其他 19 块全对——这是物理无解状态，请轻轻把这个角块原地掰正。</li>
    <li><strong>单棱翻转</strong>：如果顶层黄色十字永远只有 1 个或 3 个黄棱朝上——说明有棱块被装反，需拆出翻转 180° 装回。</li>
    <li><strong>仅两块互换</strong>：如果只剩最后 2 个棱块（或 2 个角块）互换位置——说明曾装错零件，需拆下这两块互换装回。</li>
  `;
  extraCard.appendChild(ul);
  frag.appendChild(extraCard);

  const nextCard = el("div", "card");
  nextCard.appendChild(el("h4", "", "🚀 学会还原之后，下一步怎么提速？"));
  const nextUl = el("ul", "step-list");
  nextUl.innerHTML = `
    <li><strong>第 1 阶段（3 分钟 → 1 分钟）</strong>：用本教程层先法练熟，练习用食指拨动 <code>U / U'</code> 而不是整只手去拧。</li>
    <li><strong>第 2 阶段（1 分钟 → 30 秒）</strong>：学习 <strong>CFOP 简化版</strong>（先学直觉 F2L 同时拼底角+中棱，再学两步 OLL / 两步 PLL）。</li>
    <li><strong>推荐开源参考</strong>：GitHub 上的 <code>cubing/cubing.js</code>（本站 3D 引擎）与 <code>ychenzgithub/RubiksCube</code>（双语层先法与 CFOP 图解）。</li>
  `;
  nextCard.appendChild(nextUl);
  frag.appendChild(nextCard);

  return frag;
}

function renderPager(lesson) {
  const idx = LESSONS.findIndex(x => x.id === lesson.id);
  const pager = el("div", "lesson-pager");

  const prevBtn = el("button", "btn outline", idx > 0 ? `← 上一课：${LESSONS[idx - 1].navTitle}` : "已是第一课");
  prevBtn.type = "button";
  prevBtn.disabled = idx === 0;
  if (idx > 0) prevBtn.addEventListener("click", () => selectLesson(LESSONS[idx - 1].id));

  const nextBtn = el("button", "btn solid-blue", idx < LESSONS.length - 1 ? `下一课：${LESSONS[idx + 1].navTitle} →` : "🎉 已完成全部课程");
  nextBtn.type = "button";
  if (idx < LESSONS.length - 1) {
    nextBtn.addEventListener("click", () => {
      state.doneIds.add(lesson.id);
      saveDoneIds();
      selectLesson(LESSONS[idx + 1].id);
    });
  } else {
    nextBtn.addEventListener("click", () => {
      state.doneIds.add(lesson.id);
      saveDoneIds();
      renderSidebar();
      renderLesson();
    });
  }

  pager.append(prevBtn, nextBtn);
  return pager;
}

function renderLesson() {
  const container = document.getElementById("lesson-container");
  container.innerHTML = "";
  const lesson = LESSONS.find(x => x.id === state.activeLessonId) || LESSONS[0];

  if (lesson.type === "basics") {
    container.appendChild(renderBasicsLesson(lesson));
  } else if (lesson.type === "cheatsheet") {
    container.appendChild(renderCheatSheetLesson(lesson));
  } else if (lesson.type === "solver") {
    container.appendChild(renderSolverLesson(lesson));
  } else {
    container.appendChild(renderStepLesson(lesson));
  }
  container.appendChild(renderPager(lesson));
}

/* ==================== Color-Fill Solver ==================== */
function renderSolverLesson(lesson) {
  getSolverWorker(); // 后台预热求解表
  const frag = document.createDocumentFragment();
  frag.appendChild(renderLessonHeader(lesson));

  const paintCard = el("div", "card");
  paintCard.appendChild(el("h4", "", "🎨 第一步：按手里魔方的真实颜色涂满展开图"));

  const tip = el("div", "solver-tip-bar");
  tip.innerHTML = `
    <strong>拿法校准（很重要）：</strong>先把你的魔方拿正——<strong>黄色中心块朝上、绿色中心块朝向自己</strong>。
    6 个中心块已自动锁定不可更改。选好上方颜色画笔后，点击（或按住拖动）下方格子填色；每种颜色凑齐 <strong>9/9</strong> 即可一键求解。
  `;
  paintCard.appendChild(tip);

  // 颜色计数
  const counts = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const ch of state.solverFacelets) {
    if (ch in counts) counts[ch]++;
  }

  // 调色板
  const paletteRow = el("div", "palette-row");
  for (const p of PALETTE) {
    const btn = el("button", `paint-btn${state.solverBrush === p.code ? " active" : ""}`);
    btn.type = "button";
    const cnt = counts[p.code];
    const cntCls = cnt === 9 ? "ok" : cnt > 9 ? "over" : "";
    btn.append(
      el("span", `dot ${p.cls}`),
      el("span", "", p.name),
      el("span", `paint-count ${cntCls}`, `${cnt}/9`)
    );
    btn.addEventListener("click", () => {
      state.solverBrush = p.code;
      renderLesson();
    });
    paletteRow.appendChild(btn);
  }
  paintCard.appendChild(paletteRow);

  // 2D 魔方十字展开图
  const netWrap = el("div", "net-wrap");
  const net = el("div", "cube-net");
  for (const f of NET_FACES) {
    const faceBox = el("div", "net-face");
    faceBox.style.gridColumn = String(f.col);
    faceBox.style.gridRow = String(f.row);
    faceBox.appendChild(el("div", "net-face-label", f.label));

    const grid = el("div", "face-grid");
    for (let i = 0; i < 9; i++) {
      const idx = f.offset + i;
      const isCenter = i === 4;
      const colorCode = state.solverFacelets[idx];
      const cell = el("button", `sticker st-${colorCode}${isCenter ? " center-locked" : ""}`);
      cell.type = "button";
      cell.setAttribute("aria-label", `${f.key}面第${i + 1}格`);
      if (isCenter) {
        cell.setAttribute("data-face", f.key);
      } else {
        const applyColor = () => {
          if (state.solverFacelets[idx] !== state.solverBrush) {
            state.solverFacelets[idx] = state.solverBrush;
            state.solverError = "";
            renderLesson();
          }
        };
        cell.addEventListener("pointerdown", () => {
          isPainting = true;
          applyColor();
        });
        cell.addEventListener("pointerenter", () => {
          if (isPainting) applyColor();
        });
      }
      grid.appendChild(cell);
    }
    faceBox.appendChild(grid);
    net.appendChild(faceBox);
  }
  netWrap.appendChild(net);
  paintCard.appendChild(netWrap);

  // 操作按钮栏
  const actions = el("div", "solver-actions");
  const solveBtn = el("button", "btn solid-blue", state.solverBusy ? "⏳ 正在计算最优还原步骤..." : "🚀 一键求解我的魔方");
  solveBtn.type = "button";
  solveBtn.disabled = state.solverBusy;
  solveBtn.addEventListener("click", runSolver);

  const randomBtn = el("button", "btn outline", "🎲 随机打乱示例");
  randomBtn.type = "button";
  randomBtn.disabled = state.solverBusy;
  randomBtn.addEventListener("click", requestRandomScramble);

  const clearBtn = el("button", "btn outline", "🧹 清空填色（留中心）");
  clearBtn.type = "button";
  clearBtn.addEventListener("click", () => {
    state.solverFacelets = BLANK_FACELETS.split("");
    state.solverError = "";
    state.solverSolution = null;
    renderLesson();
  });

  const resetBtn = el("button", "btn outline", "↺ 重置为已还原");
  resetBtn.type = "button";
  resetBtn.addEventListener("click", () => {
    state.solverFacelets = SOLVED_FACELETS.split("");
    state.solverError = "";
    state.solverSolution = null;
    renderLesson();
  });

  actions.append(solveBtn, randomBtn, clearBtn, resetBtn);
  paintCard.appendChild(actions);

  if (state.solverError) {
    paintCard.appendChild(el("div", "solver-status error", `⚠️ ${state.solverError}`));
  } else if (state.solverSolution === "") {
    paintCard.appendChild(el("div", "solver-status success", "🎉 你的魔方已经是完全还原的状态了，无需转动！"));
  }
  frag.appendChild(paintCard);

  // 求解结果与 3D 逐步演示区
  if (typeof state.solverSolution === "string" && state.solverSolution.length > 0) {
    const moves = state.solverSolution.trim().split(/\s+/);
    const resCard = el("div", "card");
    resCard.appendChild(el("h4", "", `✅ 第二步：跟着 3D 魔方逐步还原（共 ${moves.length} 步）`));

    const layout = el("div", "demo-layout");

    const playerPanel = el("div", "player-panel");
    const player = createTwistyPlayer({
      alg: state.solverSolution,
      setupAnchor: "end",
      stickering: "full",
      tempoScale: state.tempoScale
    });
    playerPanel.appendChild(player);

    const controls = el("div", "player-controls");
    for (const [val, label] of [[0.4, "0.4x 超慢"], [0.7, "0.7x 舒缓"], [1.2, "1.2x 标准"]]) {
      const b = el("button", `speed-btn${state.tempoScale === val ? " active" : ""}`, label);
      b.type = "button";
      b.addEventListener("click", () => {
        state.tempoScale = val;
        player.setAttribute("tempo-scale", String(val));
        controls.querySelectorAll(".speed-btn").forEach(x => x.classList.remove("active"));
        b.classList.add("active");
      });
      controls.appendChild(b);
    }
    const replayBtn = el("button", "btn outline sm", "↺ 从头慢放");
    replayBtn.type = "button";
    replayBtn.addEventListener("click", () => {
      player.timestamp = 0;
      player.play();
    });
    controls.appendChild(replayBtn);
    playerPanel.appendChild(controls);
    playerPanel.appendChild(el("div", "drag-hint", "保持手里魔方【黄顶、绿前】，点 ▶ 或逐格拖动进度条跟拧"));

    const right = el("div");
    const algBox = el("div", "alg-box");
    algBox.innerHTML = `
      <div class="alg-label">专属还原公式（共 ${moves.length} 步）</div>
      <div class="alg-formula">${state.solverSolution}</div>
      <div class="alg-mnemonic">💡 从第 1 步开始依次执行，每做完一步可点击下方清单标记进度。</div>
    `;
    right.appendChild(algBox);

    const list = el("div", "move-steps-list");
    moves.forEach((mv, idx) => {
      const item = el("button", `move-step-item${idx === state.solverActiveStep ? " active" : ""}`);
      item.type = "button";
      item.append(
        el("span", "move-step-num", String(idx + 1)),
        el("span", "move-step-code", mv),
        el("span", "", MOVE_CN[mv] || mv)
      );
      item.addEventListener("click", () => {
        state.solverActiveStep = idx;
        renderLesson();
      });
      list.appendChild(item);
    });
    right.appendChild(list);

    layout.append(playerPanel, right);
    resCard.appendChild(layout);
    frag.appendChild(resCard);
  }

  return frag;
}

function runSolver() {
  const facelets = state.solverFacelets.join("");
  state.solverBusy = true;
  state.solverError = "";
  renderLesson();

  const worker = getSolverWorker();
  const reqId = ++solverReqId;
  const onMsg = (e) => {
    const data = e.data || {};
    if (data.type !== "solve_result" || data.id !== reqId) return;
    worker.removeEventListener("message", onMsg);
    state.solverBusy = false;
    if (data.ok) {
      state.solverError = "";
      state.solverSolution = data.alreadySolved ? "" : data.solution;
      state.solverActiveStep = 0;
    } else {
      state.solverError = data.error || "求解失败，请检查填色。";
      state.solverSolution = null;
    }
    renderLesson();
  };
  worker.addEventListener("message", onMsg);
  worker.postMessage({ type: "solve", id: reqId, facelets });
}

function requestRandomScramble() {
  state.solverBusy = true;
  state.solverError = "";
  renderLesson();

  const worker = getSolverWorker();
  const reqId = ++solverReqId;
  const onMsg = (e) => {
    const data = e.data || {};
    if (data.type !== "random_result" || data.id !== reqId) return;
    worker.removeEventListener("message", onMsg);
    state.solverBusy = false;
    state.solverFacelets = data.facelets.split("");
    state.solverSolution = null;
    state.solverError = "";
    renderLesson();
  };
  worker.addEventListener("message", onMsg);
  worker.postMessage({ type: "random", id: reqId });
}

/* Modal Preview */
let modalPlayer = null;

function openPreviewModal(item) {
  const modal = document.getElementById("preview-modal");
  document.getElementById("modal-title").textContent = `${item.step} · ${item.name}`;
  document.getElementById("modal-alg").textContent = item.alg;
  const wrap = document.getElementById("modal-player-wrap");
  wrap.innerHTML = "";
  modalPlayer = createTwistyPlayer({
    alg: item.demoAlg,
    setupAnchor: "end",
    stickering: item.stickering || "full",
    tempoScale: 0.6
  });
  wrap.appendChild(modalPlayer);
  modal.classList.remove("hidden");
  requestAnimationFrame(() => {
    if (modalPlayer && typeof modalPlayer.play === "function") {
      modalPlayer.play();
    }
  });
}

function closePreviewModal() {
  document.getElementById("preview-modal").classList.add("hidden");
  document.getElementById("modal-player-wrap").innerHTML = "";
  modalPlayer = null;
}

function closeMobileSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-backdrop").classList.remove("open");
}

function initEvents() {
  document.getElementById("menu-toggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
    document.getElementById("sidebar-backdrop").classList.toggle("open");
  });
  document.getElementById("sidebar-backdrop").addEventListener("click", closeMobileSidebar);

  document.getElementById("start-learning-btn").addEventListener("click", () => selectLesson("basics"));
  document.getElementById("open-solver-btn").addEventListener("click", () => selectLesson("solver"));
  document.getElementById("open-cheatsheet-btn").addEventListener("click", () => selectLesson("cheatsheet"));
  document.getElementById("jump-cheatsheet").addEventListener("click", (e) => {
    e.preventDefault();
    selectLesson("cheatsheet");
    closeMobileSidebar();
  });

  document.getElementById("reset-progress-btn").addEventListener("click", () => {
    if (confirm("确定要清空所有已掌握的打卡记录吗？")) {
      state.doneIds.clear();
      saveDoneIds();
      renderSidebar();
      renderLesson();
    }
  });

  document.getElementById("modal-close").addEventListener("click", closePreviewModal);
  document.getElementById("preview-modal").addEventListener("click", (e) => {
    if (e.target.id === "preview-modal") closePreviewModal();
  });
  document.getElementById("modal-replay").addEventListener("click", () => {
    if (modalPlayer) {
      modalPlayer.timestamp = 0;
      modalPlayer.play();
    }
  });
  document.querySelectorAll("[data-modal-speed]").forEach(btn => {
    btn.addEventListener("click", () => {
      const sp = btn.getAttribute("data-modal-speed");
      if (modalPlayer) modalPlayer.setAttribute("tempo-scale", sp);
      document.querySelectorAll("[data-modal-speed]").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  // 检测 twisty-player 是否成功注册（若断网或 CDN 被拦截则提示）
  setTimeout(() => {
    if (!customElements.get("twisty-player")) {
      document.getElementById("offline-banner").classList.remove("hidden");
    }
  }, 4500);
}

renderSidebar();
renderLesson();
initEvents();
