# Cinetore

Cinetore is an ASP.NET Core MVC application for browsing and maintaining a movie catalog. The home page and genre page read movie records from SQL Server. You can search by title, filter by genre, view movie details, and edit or delete existing records.

## Features

- Browse movie posters and search the catalog by title.
- Filter and search movies by genre.
- View movie details, including release year, rating, director, price, description, and cast when available.
- Edit or delete existing movies.
- Switch between dark and light themes; the selected theme is saved in browser storage.

There is no page for adding movies. The "Request a Movie" form only displays a confirmation in the browser; it does not send or save a request. The "Watch Now" and "Download" buttons are placeholders and do not stream or download films.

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

## Prerequisites

- A .NET SDK that supports .NET 8 projects (SDK 8 or later).
- SQL Server LocalDB on Windows, or a reachable SQL Server instance with a configured connection string.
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

There is no automated test project in the repository. Use the build command above as a compile check. For a basic manual check, run the app and confirm that the home page, title search, genre filtering, and movie detail pages load against the configured database.
