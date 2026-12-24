// Shows a picture of a page that Stash can't add the selection screen to, so you
// can select an area from the picture instead. background.js opens this tab.

async function closeTab() {
  const tab = await chrome.tabs.getCurrent();
  chrome.tabs.remove(tab.id);
}

function showMessage(text) {
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  document.body.replaceChildren(paragraph);
}

async function savePickedArea(area) {
  const response = await chrome.runtime.sendMessage({ action: "save-picked-area", area });
  if (!response.ok) {
    showMessage("Couldn't save the screenshot. Close this tab and try again.");
    return;
  }
  if (!response.commentItem) {
    closeTab();
    return;
  }

  // The comment box removes itself when you save or cancel. Then we're finished.
  showCommentBox(response.commentItem);
  new MutationObserver(() => {
    if (!document.getElementById("stash-comment-box")) closeTab();
  }).observe(document.documentElement, { childList: true, subtree: true });
}

async function start() {
  const { pendingScreenshot } = await chrome.storage.session.get("pendingScreenshot");
  if (!pendingScreenshot) {
    showMessage("There's no screenshot here any more. You can close this tab.");
    return;
  }

  const image = document.createElement("img");
  image.alt = "Picture of the page";
  image.src = pendingScreenshot.imageUrl;
  await image.decode();
  document.body.append(image);

  // "true" means we see the key before the selection screen does.
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.getElementById("stash-select-area")) closeTab();
  }, true);
  selectArea(pendingScreenshot.withComment, savePickedArea);
}

start();
