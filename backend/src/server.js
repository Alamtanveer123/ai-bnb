const app = require("./app");
const connectDB = require("./config/db");
const env = require("./config/env");

const listen = () =>
  new Promise((resolve, reject) => {
    const server = app.listen(env.port, env.host);
    server.once("listening", () => resolve(server));
    server.once("error", reject);
  });

const startServer = async () => {
  try {
    const dbConnected = await connectDB();
    await listen();
    const mode = dbConnected ? "database-connected" : "local-store";
    console.log(`Server running on http://${env.host}:${env.port} in ${mode} mode`);
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();
