const savedList = document.getElementById("saved-list");
const itemCount = document.getElementById("item-count");

// popup.js opens this page as saved.html?folder=<folder name>.
const folder = new URLSearchParams(location.search).get("folder");

async function render() {
  const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
  // "done" is only set once the file has finished downloading.
  const items = savedItems.filter((item) => item.folder === folder && item.done);
  items.sort((a, b) => b.savedAt - a.savedAt); // Newest first.

  itemCount.textContent = items.length === 1 ? "1 item saved" : `${items.length} items saved`;

  if (items.length === 0) {
    savedList.replaceChildren(createElement("li", "details", "Nothing saved here yet."));
    return;
  }
  savedList.replaceChildren(...items.map(createSavedItem));
}

// textContent shows text exactly as it is. innerHTML would be unsafe here,
// because file names come from websites and could contain HTML.
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function createButton(text, onClick) {
  const button = createElement("button", "pill", text);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

// SVG elements need createElementNS, which says "this is SVG, not HTML".
function createIcon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `../icons/ui.svg#${name}`);
  svg.append(use);
  return svg;
}

// The preview on the right. What it shows depends on what we know about the item.
function createThumbnail(item) {
  const box = createElement("div", "thumbnail", "");
  box.setAttribute("aria-hidden", "true"); // The name and type are already in the row.

  if (item.thumbnail) {
    const image = document.createElement("img");
    image.alt = "";
    // If the picture has gone from its website, show the label instead.
    image.addEventListener("error", () => image.replaceWith(createThumbnailLabel(item)));
    image.src = item.thumbnail;
    box.append(image);
  } else if (item.text) {
    box.append(createElement("div", "text-preview", item.text.slice(0, 200)));
  } else {
    box.append(createThumbnailLabel(item));
  }
  return box;
}

// Shows the file's ending, like "PDF", or an icon if it doesn't have a short one.
function createThumbnailLabel(item) {
  const ending = item.type === "page" ? null : item.fileName.match(/\.([a-z0-9]{1,5})$/i);
  return ending ? createElement("span", "file-ending", ending[1].toUpperCase()) : createIcon(item.type);
}

function createSavedItem(item) {
  const row = document.createElement("li");
  const content = document.createElement("div");
  const buttons = createElement("div", "buttons", "");
  // Each type has an icon with the same name in icons/ui.svg.
  row.append(createIcon(item.type), content, createThumbnail(item));

  const time = new Date(item.savedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  content.append(
    createElement("div", "file-name", item.fileName),
    createElement("div", "details", `${item.type}, ${time}`)
  );
  if (item.comment) content.append(createElement("div", "comment", item.comment));

  if (item.driveFailed) content.append(createElement("div", "error", "Google Drive copy failed or is out of date."));

  // Some items have no usable web link, so they don't get this button.
  if (/^https?:/.test(item.sourceUrl)) {
    buttons.append(createButton("Open source", () => chrome.tabs.create({ url: item.sourceUrl })));
  }

  if (item.driveLink) {
    buttons.append(createButton("Open in Drive", () => chrome.tabs.create({ url: item.driveLink })));
  }

  // showCommentBox() comes from comment/comment-box.js.
  buttons.append(
    createButton(item.comment ? "Edit comment" : "Add comment", () =>
      showCommentBox({ id: item.id, name: item.fileName, comment: item.comment || "" })
    )
  );
  content.append(buttons);
  return row;
}

// Redraw when something is saved or a comment changes.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.savedItems) render();
});

document.getElementById("folder-name").textContent = folder;
render();

// Finds previews for older items. render() runs again as each one is stored.
chrome.runtime.sendMessage({ action: "add-missing-thumbnails", folder });
