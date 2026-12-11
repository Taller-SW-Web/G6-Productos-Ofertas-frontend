(function () {
  try {
    var raw = window.localStorage.getItem("g6:ui:preferences:v1");
    if (!raw) return;
    var parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      parsed.version === 1 &&
      parsed.theme === "dark"
    ) {
      var root = document.documentElement;
      root.setAttribute("data-mantine-color-scheme", "dark");
      root.setAttribute("data-po-theme", "dark");
      root.style.backgroundColor = "#121417";
      root.style.colorScheme = "dark";
    }
  } catch {
    /* Storage unavailable or malformed: keep default light theme. */
  }
})();
