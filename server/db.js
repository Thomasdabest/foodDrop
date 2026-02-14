const path = require("path");
const Database = require("better-sqlite3");
const fs = require("fs");

const dbPath = path.join(__dirname, "app.db");
const db = new Database(dbPath);

db.pragma("foreign_keys = ON");

// Run schema on startup
const schemaPath = path.join(__dirname, "schema.sql");
const schema = fs.readFileSync(schemaPath, "utf-8");
db.exec(schema);

module.exports = db;