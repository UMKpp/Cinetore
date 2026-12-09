test("restores and toggles the saved theme using the app's first-party script", () => {
  document.body.innerHTML = `
    <button id="themeToggle" aria-label="Toggle theme">
      <i id="themeIcon" class="fa-solid fa-sun"></i>
    </button>
  `;
  localStorage.setItem("cinetoreTheme", "light");

  require("../../MovieStore/wwwroot/js/cinetore.js");
  document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));

  const toggle = document.getElementById("themeToggle");
  const icon = document.getElementById("themeIcon");

  expect(document.body.classList.contains("light-mode")).toBe(true);
  expect(toggle.getAttribute("aria-label")).toBe("Switch to dark theme");
  expect(icon.classList.contains("fa-moon")).toBe(true);

  toggle.click();

  expect(document.body.classList.contains("light-mode")).toBe(false);
  expect(localStorage.getItem("cinetoreTheme")).toBe("dark");
  expect(toggle.getAttribute("aria-label")).toBe("Switch to light theme");
  expect(icon.classList.contains("fa-sun")).toBe(true);
});
