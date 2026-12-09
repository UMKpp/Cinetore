using Microsoft.EntityFrameworkCore;
using MovieStore.Data;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<MovieStoreContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString("MovieStoreContext")));

builder.Services.AddControllersWithViews();

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Home/Error");
    app.UseHsts();
}

app.UseHttpsRedirection();
app.UseStaticFiles();

app.UseRouting();

app.UseAuthorization();

app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}");

DbInitializer.Initialize(app.Services);

app.Run();
