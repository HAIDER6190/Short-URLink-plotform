/**
 * Isolated test HTTP server helper for integration tests.
 *
 * Ensures NODE_ENV is set to "test" before dotenv or Express modules load so
 * test-mode Firebase authentication and test rate-limit config apply strictly
 * within the test process without depending on an already-running dev server.
 */

const path = require("path");

process.env.NODE_ENV = "test";
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
process.env.NODE_ENV = "test";

const app = require("../../src/app");
const { startWorker, stopWorker } = require("../../src/queue/jobWorker");

async function startTestServer() {
    startWorker({ pollIntervalMs: 500 });

    const server = await new Promise((resolve, reject) => {
        const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
        listener.on("error", reject);
    });

    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    async function close() {
        await stopWorker();
        if (!server.listening) return;
        await new Promise((resolve) => {
            server.close(() => resolve());
            if (typeof server.closeIdleConnections === "function") {
                server.closeIdleConnections();
            }
        });
    }

    return { server, port, baseUrl, close };
}

module.exports = { startTestServer };
