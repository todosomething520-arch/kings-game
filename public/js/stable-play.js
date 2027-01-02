
// Keep the play frame and its regions alive across repaints; update only changed content.
(() => {
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fade(el) {
    if (reduced() || !el.animate) return;
    el.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
  }

  function attrs(oldEl, nextEl) {
    const top = oldEl.style && oldEl.style.getPropertyValue("--stable-top");
    const taskFont = oldEl.style && oldEl.style.getPropertyValue("--task-font-size");
    for (const attr of [...oldEl.attributes]) {
      if (!nextEl.hasAttribute(attr.name)) oldEl.removeAttribute(attr.name);
    }
    for (const attr of [...nextEl.attributes]) {
      if (oldEl.getAttribute(attr.name) !== attr.value) oldEl.setAttribute(attr.name, attr.value);
    }
    if (top) oldEl.style.setProperty("--stable-top", top);
    if (taskFont) oldEl.style.setProperty("--task-font-size", taskFont);
  }

  function hasKeptChildren(el) {
    return [...el.children].some((child) => child.hasAttribute("data-keep"));
  }

  function update(oldEl, nextEl) {
    const previousSlotState = oldEl.getAttribute("data-slot-state");
    attrs(oldEl, nextEl);
    if (oldEl.matches(".tod-slot")) {
      if (oldEl.innerHTML === nextEl.innerHTML) return;
      const nextState = nextEl.getAttribute("data-slot-state");
      const a = oldEl.querySelector(".d3-die");
      const b = nextEl.querySelector(".d3-die");
      if (previousSlotState === nextState && a && b && a.classList.contains("is-rolling") && b.classList.contains("is-rolling")
          && a.getAttribute("aria-label") === b.getAttribute("aria-label")) return;
      oldEl.innerHTML = nextEl.innerHTML;
      if (previousSlotState !== nextState && nextEl.getAttribute("data-slot-state") === "dice") {
        const content = oldEl.firstElementChild;
        if (content) fade(content);
      }
      return;
    }
    if (oldEl.innerHTML === nextEl.innerHTML) return;
    if (oldEl.matches("button") && !oldEl.matches(".hot-die-card")) {
      oldEl.innerHTML = nextEl.innerHTML;
      return;
    }
    if (oldEl.matches(".hot-die-card, .bald-text-die")) {
      const a = oldEl.querySelector(".d3-die");
      const b = nextEl.querySelector(".d3-die");
      // Don't restart an identical roll when something else repaints.
      if (a && b && a.classList.contains("is-rolling") && b.classList.contains("is-rolling")
          && a.getAttribute("aria-label") === b.getAttribute("aria-label")) return;
      oldEl.innerHTML = nextEl.innerHTML;
      return;
    }
    if (hasKeptChildren(oldEl) && hasKeptChildren(nextEl)) {
      reconcile(oldEl, nextEl);
      return;
    }
    oldEl.innerHTML = nextEl.innerHTML;
    fade(oldEl);
  }

  function reconcile(oldParent, nextParent) {
    const available = new Set(oldParent.childNodes);
    const final = [];
    for (const next of [...nextParent.childNodes]) {
      let match = null;
      if (next.nodeType === 1 && next.dataset.keep) {
        for (const old of available) {
          if (old.nodeType === 1 && old.dataset.keep === next.dataset.keep && old.tagName === next.tagName) {
            match = old;
            break;
          }
        }
      }
      if (match) {
        available.delete(match);
        update(match, next);
        final.push(match);
      } else final.push(next);
    }
    for (const node of available) node.remove();
    let cursor = oldParent.firstChild;
    for (const node of final) {
      if (node === cursor) { cursor = cursor.nextSibling; continue; }
      oldParent.insertBefore(node, cursor);
    }
  }

  function render(view, html) {
    const old = view.firstElementChild;
    if (old && old.dataset.stableGame && view.children.length === 1 && html.includes("data-stable-game=")) {
      const template = document.createElement("template");
      template.innerHTML = html;
      const next = template.content.firstElementChild;
      if (next && template.content.children.length === 1 && next.tagName === old.tagName
          && next.dataset.stableGame === old.dataset.stableGame) {
        update(old, next);
        return;
      }
    }
    view.innerHTML = html;
  }

  function fit() {
    const screen = document.querySelector("#view > [data-stable-game]");
    document.body.classList.toggle("stable-playing", Boolean(screen));
    if (!screen) return;
    const top = Math.round(screen.getBoundingClientRect().top + window.scrollY);
    const value = top + "px";
    if (screen.style.getPropertyValue("--stable-top") !== value) screen.style.setProperty("--stable-top", value);
  }

  window.addEventListener("resize", () => {
    fit();
    if (window.TaskActions) TaskActions.fitText();
  });
  window.StablePlay = { render, fit };
})();
