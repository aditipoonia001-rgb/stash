// background.js adds this file to a web page when you save with a comment.
//
// The box lives in a "shadow root", which keeps the website's CSS from changing
// how our box looks, and our CSS from changing the website.

function showCommentBox({ id, name, comment }) {
  // Only show one box at a time.
  document.getElementById("stash-comment-box")?.remove();

  const host = document.createElement("div");
  host.id = "stash-comment-box";
  // "all: initial" stops the box from inheriting the website's styles.
  host.style.cssText = "all: initial; position: fixed; top: 16px; right: 16px; z-index: 2147483647;";

  const shadow = host.attachShadow({ mode: "closed" });
  // This repeats some of style/glass.css, because websites can't load that file.
  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      form {
        width: 320px;
        max-width: calc(100vw - 32px);
        padding: 16px;
        border: 1px solid rgb(255 255 255 / 85%);
        border-radius: 24px;
        font: 14px/1.4 system-ui, sans-serif;
        color: #12141b;
        background: linear-gradient(140deg, rgb(255 255 255 / 82%), rgb(255 255 255 / 66%));
        backdrop-filter: blur(16px) saturate(180%);
        box-shadow: inset 0 1.5px 1px #fff, 0 14px 36px rgb(10 20 40 / 28%);
        animation: appear 0.25s ease-out;
      }
      @keyframes appear { from { opacity: 0; transform: translateY(-8px); } }
      @media (prefers-reduced-motion: reduce) { form { animation: none; } }
      @media (prefers-reduced-transparency: reduce) { form { background: #fff; backdrop-filter: none; } }
      @media (prefers-color-scheme: dark) {
        form {
          border-color: rgb(255 255 255 / 20%);
          color: #f1f3f9;
          background: linear-gradient(140deg, rgb(34 37 52 / 86%), rgb(20 22 33 / 80%));
          box-shadow: inset 0 1.5px 1px rgb(255 255 255 / 25%), 0 14px 36px rgb(0 0 0 / 50%);
        }
        form #name { color: #b0b8c9; }
        form #message { color: #ff94ad; }
        form textarea { border-color: rgb(255 255 255 / 18%); background: rgb(255 255 255 / 10%); }
        form button { background: rgb(255 255 255 / 20%); }
        form #save { color: #12141b; background: #fff; }
        form :focus-visible { outline-color: #a99bff; }
      }
      header { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
      header div { min-width: 0; }
      svg { flex: none; width: 40px; height: 40px; }
      label { font-weight: 600; }
      p { margin: 0; font-size: 12.5px; overflow-wrap: anywhere; }
      #name { color: #353b47; }
      #message { margin-top: 8px; color: #a3123a; }
      #message:empty { display: none; }
      textarea, button { font: inherit; color: inherit; }
      textarea {
        display: block;
        width: 100%;
        height: 80px;
        padding: 10px 12px;
        border: 1px solid #fff;
        border-radius: 12px;
        background: rgb(255 255 255 / 70%);
        box-shadow: inset 0 1px 3px rgb(40 50 90 / 20%);
        resize: vertical;
      }
      :focus-visible { outline: 2px solid #4b3fd0; outline-offset: 2px; }
      .row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
      button {
        padding: 8px 18px;
        border: none;
        border-radius: 99px;
        font-weight: 600;
        background: linear-gradient(#fff, rgb(255 255 255 / 75%));
        box-shadow: 0 3px 10px rgb(40 50 90 / 16%);
        cursor: pointer;
      }
      #save { color: #fff; background: linear-gradient(#323644, #12141b); }
    </style>
    <form>
      <header>
        <svg viewBox="0 0 64 64" aria-hidden="true"><defs>
<linearGradient id="logo-back" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1fb2ff"/><stop offset=".5" stop-color="#6d62ff"/><stop offset="1" stop-color="#ff4f9f"/></linearGradient>
<linearGradient id="logo-page" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#ffe3b8"/></linearGradient>
<linearGradient id="logo-front" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".82"/><stop offset=".55" stop-color="#dfe4ff" stop-opacity=".42"/><stop offset="1" stop-color="#ffd5ea" stop-opacity=".66"/></linearGradient>
<filter id="logo-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
<clipPath id="logo-clip"><rect x="5" y="29" width="54" height="28" rx="8"/></clipPath></defs>
<path d="M7 17a7 7 0 0 1 7-7h10.5a7 7 0 0 1 5 2.1l3.4 3.4H50a7 7 0 0 1 7 7V48a8 8 0 0 1-8 8H15a8 8 0 0 1-8-8z" fill="url(#logo-back)"/>
<g><rect x="16" y="19" width="32" height="30" rx="4" fill="url(#logo-page)"/><path d="M22 25.5h14" stroke="#6d62ff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/></g>
<g clip-path="url(#logo-clip)"><g filter="url(#logo-blur)"><rect x="5" y="29" width="54" height="30" fill="url(#logo-back)"/><rect x="17" y="24" width="30" height="20" fill="#fff3dc"/></g></g>
<rect x="5" y="29" width="54" height="28" rx="8" fill="url(#logo-front)"/><rect x="5.7" y="29.7" width="52.6" height="26.6" rx="7.3" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="1.4"/></svg>
        <div>
          <label for="text">Add a comment</label>
          <p id="name"></p>
        </div>
      </header>
      <textarea id="text" maxlength="2000"></textarea>
      <p id="message" role="alert"></p>
      <div class="row">
        <button id="cancel" type="button">Cancel</button>
        <button id="save" type="submit">Save</button>
      </div>
    </form>`;

  // Names come from websites, so add them as plain text, never as HTML.
  const textarea = shadow.getElementById("text");
  shadow.getElementById("name").textContent = name;
  textarea.value = comment;

  shadow.getElementById("cancel").addEventListener("click", () => host.remove());

  shadow.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const response = await chrome.runtime.sendMessage({
        action: "set-comment",
        itemId: id,
        comment: textarea.value.trim(),
      });
      if (!response.ok) throw new Error("Stash couldn't save the comment");
      host.remove();
    } catch {
      shadow.getElementById("message").textContent = "Couldn't save the comment. Try again.";
    }
  });

  // Keep typing inside the box, so it doesn't trigger the website's shortcuts.
  for (const type of ["keydown", "keypress", "keyup"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }
  host.addEventListener("keydown", (event) => {
    if (event.key === "Escape") host.remove();
  });

  document.documentElement.append(host);
  textarea.focus();
}
