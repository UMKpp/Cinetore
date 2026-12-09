# Cinetore

Cinetore is an ASP.NET Core MVC application for browsing and maintaining a movie catalog. The home page and genre page read movie records from SQL Server. You can search by title, filter by genre, view movie details, and edit or delete existing records.

## Features

- Browse movie posters and search the catalog by title.
- Filter and search movies by genre.
- View movie details, including release year, rating, director, price, description, and cast when available.
- Create, edit, and delete movies.
- Switch between dark and light themes; the selected theme is saved in browser storage.

The "Request a Movie" form only displays a confirmation in the browser; it does not send or save a request. The "Watch Now" and "Download" buttons are placeholders and do not stream or download films.

## Technology

- .NET 8 and ASP.NET Core MVC with Razor views
- Entity Framework Core 8 with the SQL Server provider
- SQL Server LocalDB by default
- JavaScript and CSS; Bootstrap 3.4.1, Font Awesome 6.5.2, and jQuery 3.7.1 are loaded from CDNs

## Project layout

- `MovieStore/Controllers` contains the home and movie catalog actions.
- `MovieStore/Data` contains the Entity Framework context and startup catalog initializer.
- `MovieStore/Models` contains the movie and cast data models.
- `MovieStore/Migrations` contains the SQL Server schema migrations.
- `MovieStore/Views` contains the Razor pages, and `MovieStore/wwwroot` contains the styles, scripts, and images.
- `tests` contains the Jest and Playwright suites.

## Prerequisites

- A .NET SDK that supports .NET 8 projects (SDK 8 or later).
- SQL Server LocalDB on Windows, or a reachable SQL Server instance with a configured connection string.
- Node.js 20 or later, npm, and the `sqlcmd` command-line utility for the test suite.
- Internet access for the frontend CDNs and remote poster images.

The application targets `net8.0` and enables major-version runtime roll-forward. A compatible .NET runtime must be installed; if .NET 8 is unavailable, the application may run on a newer major runtime.

## Run locally

From the repository root, restore, build, and run the web project:

```powershell
dotnet restore .\MovieStore\MovieStore.csproj
dotnet build .\MovieStore\MovieStore.csproj
dotnet run --project .\MovieStore\MovieStore.csproj
```

The launch settings define HTTP at `http://localhost:5055` and HTTPS at `https://localhost:7095`.

## Database configuration

The default connection string is in `MovieStore/appsettings.json`:

```text
Server=(localdb)\mssqllocaldb;Database=MovieStoreDb;Trusted_Connection=True;MultipleActiveResultSets=true
```

At startup, Entity Framework Core applies the migrations in `MovieStore/Migrations` and the initializer adds the starter catalog and fills in missing details for some existing records. The SQL Server instance must be available to the application and allow it to create or update the database.

To use another SQL Server, set the `ConnectionStrings__MovieStoreContext` environment variable to its connection string before running the app. In PowerShell:

```powershell
$env:ConnectionStrings__MovieStoreContext = "<your SQL Server connection string>"
dotnet run --project .\MovieStore\MovieStore.csproj
```

Do not put production credentials in a committed settings file.

## Testing

The project targets .NET 8 (not .NET 10). The tests build a temporary copy of the app, so test builds do not overwrite the project's `bin` and `obj` files.

### Run the tests in VS Code on Windows

1. In VS Code, choose **File > Open Folder...** and open the repository root, the folder containing `MovieStore.slnx` and `package.json`.
2. Choose **Terminal > New Terminal**. Run the following PowerShell commands from that root folder:

```powershell
npm ci
npx playwright install chromium
npm test
npm run test:e2e
```

To watch the browser run with a visible Chromium window:

```powershell
npm run test:e2e:headed
```

After an end-to-end run, open its HTML report with:

```powershell
npm run test:e2e:report
```

Jest checks the theme toggle in `MovieStore/wwwroot/js/cinetore.js` and tests the JavaScript guards that prevent Playwright from using the regular `MovieStoreDb`. It does not duplicate the C# movie search query. Playwright covers homepage navigation, partial title searches, genre and combined filters, empty and unmatched searches, case-insensitive matching when supported, movie creation/details/edit/delete, and server-side validation.

Playwright uses the SQL Server LocalDB instance `(localdb)\MSSQLLocalDB`, requires `sqlcmd` on `PATH`, and binds its separately launched app to `http://127.0.0.1:5187`. Before creating or migrating a database, the runner verifies that LocalDB is reachable, the dedicated test database name is unused, and the port is free. It never uses `MovieStoreDb` or an already-running app. Each run creates a fresh `Cinetore_Playwright_<id>` database, applies the existing EF Core migrations, and drops the database during teardown. An interrupted test process can leave its temporary database behind.

The case-insensitive search test runs only when the test database inherits a case-insensitive SQL Server collation. On a case-sensitive collation, Playwright reports that test as skipped.
