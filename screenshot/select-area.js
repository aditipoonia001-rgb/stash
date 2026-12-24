// background.js adds this file to the page when you press a screenshot shortcut.
// It dims the page, lets you drag over an area, then tells background.js to save it.

// picker.js passes its own onSelect, because it already has the picture.
function selectArea(withComment, onSelect = sendArea) {
  if (document.getElementById("stash-select-area")) return; // Already choosing.

  const host = document.createElement("div");
  host.id = "stash-select-area";
  host.tabIndex = -1; // Lets it receive key presses.
  host.style.cssText =
    "all: initial; position: fixed; inset: 0; z-index: 2147483647; cursor: crosshair; outline: none; touch-action: none; user-select: none;";

  // A shadow root keeps the website's CSS out, like in the comment box.
  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `
    <style>
      #dim { position: fixed; inset: 0; background: rgb(12 14 24 / 38%); }
      /* A huge shadow dims everything except the box itself. */
      #box {
        position: fixed;
        box-sizing: border-box;
        border: 1.5px solid #fff;
        border-radius: 3px;
        box-shadow: 0 0 0 100vmax rgb(12 14 24 / 38%), 0 0 18px 2px rgb(109 98 255 / 90%);
      }
      #hint {
        position: fixed;
        bottom: 32px;
        left: 50%;
        padding: 10px 18px;
        border-radius: 99px;
        font: 500 14px/1.4 system-ui, sans-serif;
        text-align: center;
        color: #fff;
        background: rgb(18 20 27 / 88%);
        transform: translateX(-50%);
        pointer-events: none;
      }
      [hidden] { display: none; }
    </style>
    <div id="dim"></div>
    <div id="box" hidden></div>
    <div id="hint" role="status">Drag to select. Enter saves the whole page view. Esc cancels.</div>`;

  const dim = shadow.getElementById("dim");
  const box = shadow.getElementById("box");
  const hint = shadow.getElementById("hint");
  let start = null; // Where the drag began.

  // You can drag in any direction, so the start isn't always the top left corner.
  function getArea(event) {
    const endX = Math.min(Math.max(event.clientX, 0), innerWidth);
    const endY = Math.min(Math.max(event.clientY, 0), innerHeight);
    return {
      x: Math.min(start.x, endX),
      y: Math.min(start.y, endY),
      width: Math.abs(endX - start.x),
      height: Math.abs(endY - start.y),
      pageWidth: innerWidth,
    };
  }

  function reset() {
    start = null;
    box.hidden = true;
    dim.hidden = false;
    hint.hidden = false;
  }

  // Without an area, background.js saves the whole visible page.
  async function save(area) {
    host.remove();
    // Wait until the page has been redrawn without the dimming, or it would be
    // in the picture.
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 80)));
    onSelect(area, withComment);
  }

  host.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    host.focus();
    if (event.button !== 0) return;
    host.setPointerCapture(event.pointerId); // Keeps the drag going outside the window.
    start = { x: event.clientX, y: event.clientY };
  });

  host.addEventListener("pointermove", (event) => {
    if (!start) return;
    const { x, y, width, height } = getArea(event);
    box.style.cssText = `left: ${x}px; top: ${y}px; width: ${width}px; height: ${height}px;`;
    box.hidden = false;
    dim.hidden = true;
    hint.hidden = true;
  });

  host.addEventListener("pointerup", (event) => {
    if (!start) return;
    const area = getArea(event);
    // A tiny area is almost certainly an accidental click, so let them try again.
    if (area.width < 8 || area.height < 8) reset();
    else save(area);
  });

  host.addEventListener("pointercancel", reset);

  host.addEventListener("keydown", (event) => {
    event.stopPropagation(); // Don't trigger the website's own shortcuts.
    if (event.key === "Escape") host.remove();
    if (event.key === "Enter") save();
  });

  document.documentElement.append(host);
  host.focus({ preventScroll: true });
}

function sendArea(area, withComment) {
  chrome.runtime.sendMessage({ action: "save-screenshot", area, withComment });
}
