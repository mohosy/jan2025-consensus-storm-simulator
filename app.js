const canvas = document.getElementById("net");
const ctx = canvas.getContext("2d");
const nodeCountEl = document.getElementById("nodeCount");
const latencyEl = document.getElementById("latency");
const lossEl = document.getElementById("loss");
const leaderEl = document.getElementById("leader");
const termEl = document.getElementById("term");
const commitEl = document.getElementById("commit");
const feedEl = document.getElementById("feed");

let running = true;
let term = 1;
let commitIndex = 0;
let nodes = [];
let leaderId = null;
let partitioned = false;

function mkNodes() {
  const count = Number(nodeCountEl.value);
  nodes = Array.from({ length: count }, (_, i) => {
    const angle = (Math.PI * 2 * i) / count;
    return {
      id: i + 1,
      x: canvas.width / 2 + Math.cos(angle) * 150,
      y: canvas.height / 2 + Math.sin(angle) * 150,
      role: "follower",
      alive: true,
      queue: 0
    };
  });
  electLeader(true);
}

function log(msg, color = "#c7d8ff") {
  const li = document.createElement("li");
  li.textContent = `${new Date().toLocaleTimeString()} - ${msg}`;
  li.style.color = color;
  feedEl.prepend(li);
  if (feedEl.children.length > 20) feedEl.removeChild(feedEl.lastChild);
}

function electLeader(initial = false) {
  const alive = nodes.filter((n) => n.alive);
  if (!alive.length) {
    leaderId = null;
    leaderEl.textContent = "none";
    return;
  }

  term += initial ? 0 : 1;
  const winner = alive[Math.floor(Math.random() * alive.length)];
  leaderId = winner.id;
  nodes.forEach((n) => {
    if (!n.alive) n.role = "down";
    else n.role = n.id === winner.id ? "leader" : "follower";
  });

  termEl.textContent = String(term);
  leaderEl.textContent = `node-${winner.id}`;
  log(`Term ${term}: node-${winner.id} won election`, "#8feab8");
}

function applyFaults() {
  const loss = Number(lossEl.value) / 100;
  if (Math.random() < loss * 0.03) {
    const alive = nodes.filter((n) => n.alive);
    if (alive.length > 2) {
      const victim = alive[Math.floor(Math.random() * alive.length)];
      victim.alive = false;
      victim.role = "down";
      log(`node-${victim.id} dropped from cluster`, "#ff8f9a");
      if (victim.id === leaderId) electLeader();
    }
  }

  if (Math.random() < 0.02) {
    const down = nodes.filter((n) => !n.alive);
    if (down.length) {
      const revived = down[Math.floor(Math.random() * down.length)];
      revived.alive = true;
      revived.role = "follower";
      log(`node-${revived.id} rejoined cluster`, "#7bc9ff");
    }
  }
}

function tick() {
  if (!running) return;

  applyFaults();

  const leader = nodes.find((n) => n.id === leaderId && n.alive);
  if (!leader) {
    electLeader();
    return;
  }

  const latency = Number(latencyEl.value);
  const throughput = Math.max(1, Math.round(14 - latency / 60));

  nodes.forEach((n) => {
    if (!n.alive || n.id === leaderId) return;

    const blocked = partitioned && ((n.id % 2) !== (leaderId % 2));
    if (blocked) {
      n.queue += 1;
      return;
    }

    const applied = Math.max(0, throughput - Math.floor(Math.random() * 4));
    n.queue = Math.max(0, n.queue - applied);
  });

  commitIndex += throughput;
  commitEl.textContent = String(commitIndex);

  const lagging = nodes.filter((n) => n.queue > 25 && n.alive);
  if (lagging.length && Math.random() < 0.18) {
    log(`Replica lag alert: ${lagging.map((n) => `node-${n.id}`).join(", ")}`, "#ffd38e");
  }

  if (Math.random() < 0.08) {
    log(`Leader node-${leaderId} replicated batch at index ${commitIndex}`);
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0f1730";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const leader = nodes.find((n) => n.id === leaderId);

  nodes.forEach((a, i) => {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const b = nodes[j];
      if (!a.alive || !b.alive) continue;

      let color = "rgba(87, 121, 190, 0.35)";
      if (partitioned && (a.id % 2) !== (b.id % 2)) color = "rgba(255, 120, 140, 0.15)";

      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  });

  nodes.forEach((n) => {
    const pulse = 2 + Math.sin(Date.now() / 230 + n.id) * 1.4;
    const radius = n.role === "leader" ? 18 + pulse : 13 + pulse;

    if (n.role === "leader") ctx.fillStyle = "#5de6a1";
    else if (n.role === "down") ctx.fillStyle = "#ff7f8d";
    else if (n.queue > 20) ctx.fillStyle = "#ffd479";
    else ctx.fillStyle = "#7bb6ff";

    ctx.beginPath();
    ctx.arc(n.x, n.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#09101f";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(String(n.id), n.x, n.y + 4);

    if (leader && n.id !== leader.id && n.alive) {
      const dx = leader.x - n.x;
      const dy = leader.y - n.y;
      ctx.strokeStyle = "rgba(117, 222, 161, 0.35)";
      ctx.beginPath();
      ctx.moveTo(n.x, n.y);
      ctx.lineTo(n.x + dx * 0.18, n.y + dy * 0.18);
      ctx.stroke();
    }
  });

  requestAnimationFrame(draw);
}

function injectPartition() {
  partitioned = true;
  log("Network partition injected: odd-even split", "#ffb6bf");
}

function heal() {
  partitioned = false;
  nodes.forEach((n) => (n.queue = Math.max(0, n.queue - 15)));
  log("Partition healed; replication recovering", "#8ed4ff");
}

document.getElementById("pauseBtn").addEventListener("click", (e) => {
  running = !running;
  e.target.textContent = running ? "Pause" : "Resume";
});
document.getElementById("partition").addEventListener("click", injectPartition);
document.getElementById("heal").addEventListener("click", heal);
document.getElementById("election").addEventListener("click", () => electLeader());
nodeCountEl.addEventListener("input", mkNodes);

mkNodes();
log("Cluster initialized with raft-like election cycle", "#9dd2ff");
setInterval(tick, 950);
draw();
