const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const {
  LOCAL_DB_SERVER,
  assertDedicatedDatabaseName,
  createAppConnectionString,
  createTestDatabaseName,
  parseCreatedDatabaseCheck,
  parseMasterPreflight
} = require("../support/database-safety");

const repositoryRoot = path.resolve(__dirname, "../..");
const sourceProjectDirectory = path.join(repositoryRoot, "MovieStore");
const runtimeStatePath = path.join(repositoryRoot, "test-results", ".runtime-state.json");
const baseURL = "http://127.0.0.1:5187";
const port = 5187;

function runSql(database, query) {
  const result = spawnSync(
    "sqlcmd",
    ["-S", LOCAL_DB_SERVER, "-d", database, "-b", "-W", "-h", "-1", "-Q", query],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      windowsHide: true
    }
  );

  if (result.error || result.status !== 0) {
    const details = [result.error && result.error.message, result.stdout, result.stderr]
      .filter(Boolean)
      .join("\n")
      .trim();
    throw new Error(`LocalDB command failed before the app was allowed to run.\n${details}`);
  }

  return result.stdout.trim();
}

function assertPortAvailable() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", (error) => {
      reject(new Error(`Dedicated test port ${port} is not available; no existing app server will be reused. ${error.message}`));
    });
    probe.listen(port, "127.0.0.1", () => {
      probe.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });
  });
}

function buildProject(projectDirectory, targetFramework) {
  const result = spawnSync(
    "dotnet",
    ["build", path.join(projectDirectory, "MovieStore.csproj"), "--nologo"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      windowsHide: true,
      env: {
        ...process.env,
        DOTNET_CLI_TELEMETRY_OPTOUT: "1"
      }
    }
  );

  if (result.error || result.status !== 0) {
    const details = [result.error && result.error.message, result.stdout, result.stderr]
      .filter(Boolean)
      .join("\n")
      .trim();
    throw new Error(`The temporary app build failed.\n${details}`);
  }

  const appDll = path.join(projectDirectory, "bin", "Debug", targetFramework, "MovieStore.dll");
  if (!fs.existsSync(appDll)) {
    throw new Error(`The app build did not produce ${appDll}.`);
  }

  return appDll;
}

function copyProjectToTemporaryDirectory(projectDirectory, destination) {
  fs.cpSync(projectDirectory, destination, {
    recursive: true,
    filter: (sourcePath) => {
      const relativePath = path.relative(projectDirectory, sourcePath);
      return !relativePath
        .split(path.sep)
        .some((segment) => segment === "bin" || segment === "obj");
    }
  });
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForApp(appProcess, getOutput, spawnError) {
  const deadline = Date.now() + 60000;
  let lastError = "No HTTP response was received.";

  while (Date.now() < deadline) {
    if (spawnError.error) {
      throw new Error(`Could not start the test app: ${spawnError.error.message}`);
    }
    if (appProcess.exitCode !== null) {
      throw new Error(`The test app exited with code ${appProcess.exitCode}.\n${getOutput()}`);
    }

    try {
      const response = await fetch(baseURL);
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`The test app returned HTTP ${response.status}: ${body.slice(0, 1000)}`);
      }

      return;
    } catch (error) {
      lastError = error.message;
      if (lastError.startsWith("The test app returned HTTP")) {
        throw new Error(`${lastError}\n${getOutput()}`);
      }
    }

    await wait(500);
  }

  throw new Error(`The test app did not become ready: ${lastError}\n${getOutput()}`);
}

async function stopApp(appProcess) {
  if (!appProcess || appProcess.exitCode !== null || appProcess.signalCode !== null) {
    return;
  }

  appProcess.kill();
  const exited = await Promise.race([
    new Promise((resolve) => appProcess.once("exit", () => resolve(true))),
    wait(5000).then(() => false)
  ]);

  if (!exited && appProcess.exitCode === null && appProcess.signalCode === null) {
    appProcess.kill("SIGKILL");
    await new Promise((resolve) => {
      if (appProcess.exitCode !== null || appProcess.signalCode !== null) {
        resolve();
        return;
      }

      appProcess.once("exit", resolve);
    });
  }
}

function cleanupDatabase(databaseName) {
  assertDedicatedDatabaseName(databaseName);
  runSql(
    "master",
    `IF DB_ID(N'${databaseName}') IS NOT NULL
BEGIN
    ALTER DATABASE [${databaseName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE [${databaseName}];
END;`
  );
}

async function globalSetup() {
  const projectFile = path.join(sourceProjectDirectory, "MovieStore.csproj");
  if (!fs.existsSync(projectFile)) {
    throw new Error(`Could not find the app project at ${projectFile}. Open the Cinetore repository root.`);
  }

  const projectContents = fs.readFileSync(projectFile, "utf8");
  const targetFramework = projectContents.match(/<TargetFramework>([^<]+)<\/TargetFramework>/)?.[1];
  if (!targetFramework) {
    throw new Error("Could not verify the app target framework from MovieStore.csproj.");
  }

  await assertPortAvailable();

  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cinetore-playwright-"));
  const temporaryProjectDirectory = path.join(temporaryRoot, "MovieStore");
  let databaseName;
  let databaseCreated = false;
  let appProcess;
  let appOutput = "";
  const spawnError = { error: null };
  let stateWritten = false;

  const cleanup = async () => {
    const cleanupErrors = [];

    try {
      await stopApp(appProcess);
    } catch (error) {
      cleanupErrors.push(error);
    }

    if (databaseCreated) {
      try {
        cleanupDatabase(databaseName);
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    if (stateWritten) {
      fs.rmSync(runtimeStatePath, { force: true });
    }
    fs.rmSync(temporaryRoot, { recursive: true, force: true });

    if (cleanupErrors.length > 0) {
      throw new Error(`Playwright cleanup failed:\n${cleanupErrors.map((error) => error.message).join("\n")}`);
    }
  };

  try {
    copyProjectToTemporaryDirectory(sourceProjectDirectory, temporaryProjectDirectory);
    const appDll = buildProject(temporaryProjectDirectory, targetFramework);

    databaseName = createTestDatabaseName();
    assertDedicatedDatabaseName(databaseName);

    const preflightQuery = `SET NOCOUNT ON;
SELECT DB_NAME() + '|' +
       CONVERT(nvarchar(128), SERVERPROPERTY('Collation')) + '|' +
       COALESCE(CONVERT(nvarchar(20), DB_ID(N'${databaseName}')), 'null');`;
    const preflight = parseMasterPreflight(runSql("master", preflightQuery), databaseName);

    databaseCreated = true;
    runSql("master", `CREATE DATABASE [${databaseName}];`);

    const databaseCheckQuery = `SET NOCOUNT ON;
SELECT DB_NAME() + '|' +
       CONVERT(nvarchar(128), DATABASEPROPERTYEX(DB_NAME(), 'Collation'));`;
    const databaseCheck = parseCreatedDatabaseCheck(
      runSql(databaseName, databaseCheckQuery),
      databaseName,
      preflight.collation
    );

    fs.mkdirSync(path.dirname(runtimeStatePath), { recursive: true });
    fs.writeFileSync(runtimeStatePath, JSON.stringify({
      databaseName,
      collation: databaseCheck.collation,
      caseInsensitive: databaseCheck.caseInsensitive,
      baseURL
    }));
    stateWritten = true;

    appProcess = spawn("dotnet", [appDll, "--urls", baseURL], {
      cwd: temporaryProjectDirectory,
      env: {
        ...process.env,
        ASPNETCORE_ENVIRONMENT: "Development",
        ASPNETCORE_URLS: baseURL,
        ConnectionStrings__MovieStoreContext: createAppConnectionString(databaseName),
        DOTNET_CLI_TELEMETRY_OPTOUT: "1"
      },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });
    appProcess.stdout.on("data", (chunk) => {
      appOutput = `${appOutput}${chunk.toString()}`.slice(-20000);
    });
    appProcess.stderr.on("data", (chunk) => {
      appOutput = `${appOutput}${chunk.toString()}`.slice(-20000);
    });
    appProcess.once("error", (error) => {
      spawnError.error = error;
    });

    await waitForApp(appProcess, () => appOutput, spawnError);
    console.log(`Playwright app ready at ${baseURL}; using fresh database ${databaseName}.`);

    return cleanup;
  } catch (error) {
    try {
      await cleanup();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], "Playwright setup failed and cleanup reported an error.");
    }

    throw error;
  }
}

module.exports = globalSetup;
