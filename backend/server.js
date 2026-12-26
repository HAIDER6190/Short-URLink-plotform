require("dotenv").config();

const app = require("./src/app");
const pool = require("./src/config/db");

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
    try {
        await pool.query("SELECT 1");

        const server = app.listen(PORT, () => {
            console.log(`ShortLink API running on port ${PORT}`);
            console.log(`Health check: http://localhost:${PORT}/health`);
        });

        async function shutdown() {
            console.log("Shutting down server...");

            server.close(async () => {
                await pool.end();
                process.exit(0);
            });
        }

        process.on("SIGINT", shutdown);
        process.on("SIGTERM", shutdown);
    } catch (error) {
        console.error("Failed to start server:", pool.formatDatabaseError(error));
        await pool.end();
        process.exitCode = 1;
    }
}

startServer();
