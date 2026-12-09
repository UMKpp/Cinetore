const {
  assertDedicatedDatabaseName,
  createAppConnectionString,
  createTestDatabaseName,
  parseCreatedDatabaseCheck,
  parseMasterPreflight
} = require("../support/database-safety");

describe("Playwright database isolation", () => {
  test("generates a unique, dedicated database name", () => {
    expect(createTestDatabaseName("AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE"))
      .toBe("Cinetore_Playwright_aaaaaaaabbbbccccddddeeeeeeeeeeee");
  });

  test("rejects the application's regular database and arbitrary database names", () => {
    expect(() => assertDedicatedDatabaseName("MovieStoreDb")).toThrow();
    expect(() => assertDedicatedDatabaseName("Cinetore_Playwright_manual")).toThrow();
  });

  test("builds an application connection string only for the dedicated database", () => {
    const databaseName = createTestDatabaseName("AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE");

    expect(createAppConnectionString(databaseName)).toContain(`Database=${databaseName};`);
    expect(createAppConnectionString(databaseName)).not.toContain("MovieStoreDb");
  });

  test("requires LocalDB to confirm the database is absent before creation", () => {
    const databaseName = createTestDatabaseName();

    expect(parseMasterPreflight(
      "master|SQL_Latin1_General_CP1_CI_AS|null",
      databaseName
    )).toEqual({
      collation: "SQL_Latin1_General_CP1_CI_AS",
      caseInsensitive: true
    });

    expect(() => parseMasterPreflight(
      "master|SQL_Latin1_General_CP1_CI_AS|42",
      databaseName
    )).toThrow();
  });

  test("requires the created test database to inherit the verified collation", () => {
    const databaseName = createTestDatabaseName();

    expect(parseCreatedDatabaseCheck(
      `${databaseName}|SQL_Latin1_General_CP1_CI_AS`,
      databaseName,
      "SQL_Latin1_General_CP1_CI_AS"
    ).caseInsensitive).toBe(true);

    expect(() => parseCreatedDatabaseCheck(
      `${databaseName}|SQL_Latin1_General_CP1_CS_AS`,
      databaseName,
      "SQL_Latin1_General_CP1_CI_AS"
    )).toThrow();
  });
});
