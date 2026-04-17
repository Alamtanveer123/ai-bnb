const { spawn } = require("child_process");

const processes = [
  {
    name: "backend",
    color: "\u001b[36m",
    command: process.platform === "win32" ? "npm.cmd" : "npm",
    args: ["--prefix", "backend", "run", "dev"],
  },
  {
    name: "frontend",
    color: "\u001b[35m",
    command: process.platform === "win32" ? "npm.cmd" : "npm",
    args: ["--prefix", "frontend", "run", "dev"],
  },
];

const children = [];
let shuttingDown = false;

const log = (name, color, chunk) => {
  const lines = chunk.toString().split("\n");

  for (const line of lines) {
    if (!line) continue;
    console.log(`${color}[${name}]\u001b[0m ${line}`);
  }
};

const shutdown = (code = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }

  process.exit(code);
};

for (const processConfig of processes) {
  const child = spawn(processConfig.command, processConfig.args, {
    stdio: ["inherit", "pipe", "pipe"],
    shell: false,
  });

  child.stdout.on("data", (chunk) => {
    log(processConfig.name, processConfig.color, chunk);
  });

  child.stderr.on("data", (chunk) => {
    log(processConfig.name, processConfig.color, chunk);
  });

  child.on("exit", (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(
        `${processConfig.color}[${processConfig.name}]\u001b[0m exited with code ${code}`
      );
      shutdown(code || 1);
    }
  });

  children.push(child);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
