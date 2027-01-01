// Keep the page fitted to the screen without interfering with intentional pinch-zoom.
(() => {
  let timers = [];
  const isField = (el) => el && (el.matches ? el.matches("input, select, textarea, [contenteditable='true']") : false);

  function resetSideways() {
    const vv = window.visualViewport;
    if (vv && Math.abs(vv.scale - 1) > 0.02) return;
    for (const el of [document.documentElement, document.body, document.querySelector(".stage"), document.getElementById("view")]) {
      if (el && el.scrollLeft) el.scrollLeft = 0;
    }
    if (window.scrollX !== 0 || (vv && Math.abs(vv.offsetLeft) > 0)) {
      window.scrollTo(0, window.scrollY);
    }
  }

  function schedule() {
    timers.forEach(clearTimeout);
    timers = [0, 120, 350].map((ms) => setTimeout(resetSideways, ms));
  }

  window.addEventListener("orientationchange", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("pageshow", schedule);
  if (window.screen && window.screen.orientation) window.screen.orientation.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
  document.addEventListener("focusout", (event) => {
    if (!isField(event.target)) return;
    schedule();
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => {
      if (!isField(document.activeElement)) schedule();
    });
  }
  window.addEventListener("scroll", () => {
    if (window.scrollX !== 0) resetSideways();
  }, { passive: true });

  window.MobileFit = { reset: resetSideways };
})();
