const { randomUUID } = require("node:crypto");

const LOCAL_DB_SERVER = "(localdb)\\MSSQLLocalDB";
const TEST_DATABASE_PREFIX = "Cinetore_Playwright_";

function createTestDatabaseName(uuid = randomUUID()) {
  const normalizedUuid = String(uuid).replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(normalizedUuid)) {
    throw new Error("A test database name requires a valid UUID.");
  }

  return `${TEST_DATABASE_PREFIX}${normalizedUuid}`;
}

function assertDedicatedDatabaseName(databaseName) {
  if (
    typeof databaseName !== "string" ||
    !new RegExp(`^${TEST_DATABASE_PREFIX}[0-9a-f]{32}$`, "i").test(databaseName) ||
    databaseName.toLowerCase() === "moviestoredb"
  ) {
    throw new Error("Refusing to use a database that is not a fresh Cinetore Playwright database.");
  }

  return databaseName;
}

function parseMasterPreflight(output, databaseName) {
  assertDedicatedDatabaseName(databaseName);

  const row = String(output)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith("master|"));

  if (!row) {
    throw new Error("Could not verify the SQL Server master database connection.");
  }

  const [currentDatabase, collation, existingDatabaseId, ...extraFields] = row.split("|");
  if (
    currentDatabase !== "master" ||
    !collation ||
    extraFields.length !== 0 ||
    existingDatabaseId !== "null"
  ) {
    throw new Error("The LocalDB preflight did not confirm a fresh dedicated test database configuration.");
  }

  return {
    collation,
    caseInsensitive: /_CI_/i.test(collation)
  };
}

function parseCreatedDatabaseCheck(output, databaseName, expectedCollation) {
  assertDedicatedDatabaseName(databaseName);

  const row = String(output)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith(`${databaseName}|`));

  if (!row) {
    throw new Error("Could not verify the newly created test database.");
  }

  const [currentDatabase, collation, ...extraFields] = row.split("|");
  if (currentDatabase !== databaseName || collation !== expectedCollation || extraFields.length !== 0) {
    throw new Error("The new test database does not match the verified LocalDB configuration.");
  }

  return {
    collation,
    caseInsensitive: /_CI_/i.test(collation)
  };
}

function createAppConnectionString(databaseName) {
  assertDedicatedDatabaseName(databaseName);

  return `Server=${LOCAL_DB_SERVER};Database=${databaseName};Trusted_Connection=True;MultipleActiveResultSets=true`;
}

module.exports = {
  LOCAL_DB_SERVER,
  TEST_DATABASE_PREFIX,
  assertDedicatedDatabaseName,
  createAppConnectionString,
  createTestDatabaseName,
  parseCreatedDatabaseCheck,
  parseMasterPreflight
};
