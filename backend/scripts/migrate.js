/**
 * Sequential PostgreSQL migration runner for ShortLink.
 *
 * Runs all *.sql files in backend/migrations/ followed by backend/src/migrations/
 * using the shared pool configuration in src/config/db.js (supporting both local
 * DB_* settings and hosted DATABASE_URL with verified TLS).
 *
 * Usage:
 *   npm --prefix backend run migrate
 */

const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createPool, formatConnectionError } = require("../src/config/db");

const MIGRATION_DIRS = [
    path.resolve(__dirname, "../migrations"),
    path.resolve(__dirname, "../src/migrations"),
];

function collectMigrationFiles() {
    const files = [];

    for (const dir of MIGRATION_DIRS) {
        if (!fs.existsSync(dir)) continue;

        const entries = fs
            .readdirSync(dir, { withFileTypes: true })
            .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
            .map((entry) => entry.name)
            .sort((a, b) => a.localeCompare(b));

        for (const filename of entries) {
            files.push({
                label: `${path.relative(path.resolve(__dirname, ".."), dir)}/${filename}`.replace(
                    /\\/g,
                    "/"
                ),
                fullPath: path.join(dir, filename),
            });
        }
    }

    return files;
}

async function runMigrations(targetPool) {
    const migrations = collectMigrationFiles();
    if (migrations.length === 0) {
        throw new Error("No SQL migration files found.");
    }

    for (const migration of migrations) {
        const sql = fs.readFileSync(migration.fullPath, "utf8");
        console.log(`Running ${migration.label}...`);
        await targetPool.query(sql);
    }

    return migrations.map((m) => m.label);
}

if (require.main === module) {
    const pool = createPool(process.env);
    runMigrations(pool)
        .then((applied) => {
            console.log(`Completed ${applied.length} migrations successfully.`);
        })
        .catch((err) => {
            console.error(`Migration failed: ${formatConnectionError(err)}`);
            process.exitCode = 1;
        })
        .finally(async () => {
            await pool.end().catch(() => {});
        });
}

module.exports = { collectMigrationFiles, runMigrations };
