const savedList = document.getElementById("saved-list");
const itemCount = document.getElementById("item-count");
const deleteFolderButton = document.getElementById("delete-folder-button");
const message = document.getElementById("message");
const deleteDialog = document.getElementById("delete-dialog");
const deleteTitle = document.getElementById("delete-title");
const deleteNote = document.getElementById("delete-note");
const deleteFileOption = document.getElementById("delete-file-option");
const deleteFileCheckbox = document.getElementById("delete-file-checkbox");
const searchBar = document.getElementById("search-bar");
const searchInput = document.getElementById("search");
const noMatches = document.getElementById("no-matches");
const undoBar = document.getElementById("undo-bar");
const undoText = document.getElementById("undo-text");
const undoButton = document.getElementById("undo-button");

// popup.js opens this page as saved.html?folder=<folder name>.
const folder = new URLSearchParams(location.search).get("folder");

async function render() {
  if (deleteFolderButton.hidden) return; // The folder was deleted.
  const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
  // "done" is only set once the file has finished downloading.
  const items = savedItems.filter((item) => item.folder === folder && item.done);
  items.sort((a, b) => b.savedAt - a.savedAt); // Newest first.

  searchBar.hidden = items.length === 0;

  if (items.length === 0) {
    itemCount.textContent = "0 items saved";
    noMatches.hidden = true;
    savedList.hidden = false;
    savedList.replaceChildren(createElement("li", "details", "Nothing saved here yet."));
    return;
  }
  savedList.replaceChildren(...items.map(createSavedItem));
  applySearch();
}

// ---------- Search ----------

// Everything about an item that you can search for, in lower case.
function getSearchText({ title, fileName, comment, text, sourceUrl, type }) {
  return [title, fileName, comment, text, sourceUrl, type].filter(Boolean).join(" ").toLowerCase();
}

// Hides the rows that don't match. Hiding is better than redrawing the list,
// because it keeps a name or comment you're still typing.
function applySearch() {
  const words = searchInput.value.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = [...savedList.children];

  for (const row of rows) {
    const matches = words.every((word) => row.dataset.search.includes(word));
    row.hidden = !matches && !row.querySelector(".edit-form");
  }

  const shown = rows.filter((row) => !row.hidden).length;
  savedList.hidden = shown === 0;
  noMatches.hidden = shown > 0;
  if (words.length > 0) itemCount.textContent = `${shown} of ${rows.length} items`;
  else itemCount.textContent = rows.length === 1 ? "1 item saved" : `${rows.length} items saved`;
}

searchInput.addEventListener("input", applySearch);

// ---------- Showing items ----------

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
  const box = createButton("", () => openItem(item));
  box.className = "thumbnail";
  box.title = item.type === "page" ? "Open page" : "Open file";
  box.setAttribute("aria-label", `Open ${item.title || item.fileName}`);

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

async function openItem(item) {
  message.textContent = "";
  if (item.type === "page") {
    chrome.tabs.create({ url: item.sourceUrl });
    return;
  }

  const { downloadId } = await chrome.runtime.sendMessage({ action: "get-file-id", itemId: item.id });
  if (downloadId !== undefined) {
    try {
      await chrome.downloads.open(downloadId); // Opens in your usual app for that file.
    } catch (error) {
      console.warn("Stash couldn't open the file, so it's showing it in its folder:", error);
      chrome.downloads.show(downloadId);
    }
  } else if (item.driveLink) {
    chrome.tabs.create({ url: item.driveLink });
  } else {
    message.textContent = `Couldn't find "${item.fileName}". It may have been moved, renamed or deleted, or cleared from Chrome's download history.`;
  }
}

// Shows the file's ending, like "PDF", or an icon if it doesn't have a short one.
function createThumbnailLabel(item) {
  const ending = item.type === "page" ? null : item.fileName.match(/\.([a-z0-9]{1,5})$/i);
  return ending ? createElement("span", "file-ending", ending[1].toUpperCase()) : createIcon(item.type);
}

function createSavedItem(item) {
  const row = document.createElement("li");
  row.dataset.search = getSearchText(item);
  const content = document.createElement("div");
  const buttons = createElement("div", "buttons", "");
  // Each type has an icon with the same name in icons/ui.svg.
  row.append(createIcon(item.type), content, createThumbnail(item));

  const time = new Date(item.savedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  const name = createEditableText("file-name", item.title || item.fileName, "Click to rename", () =>
    showEditor(name, {
      field: document.createElement("input"),
      label: "New name",
      value: item.title || item.fileName,
      maxLength: 120,
      // An empty box, or the original name, goes back to the file's own name.
      getMessage: (text) => ({
        action: "rename-item",
        itemId: item.id,
        title: text === item.fileName ? "" : text,
      }),
    })
  );
  content.append(name, createElement("div", "details", `${item.type}, ${time}`));

  // After renaming, still show what the file is called in Finder.
  if (item.title && item.type !== "page") {
    content.append(createElement("div", "details", `File: ${item.fileName}`));
  }

  const commentClass = item.comment ? "comment" : "comment empty";
  const comment = createEditableText(commentClass, item.comment || "Add a comment", "Click to edit", () =>
    showEditor(comment, {
      field: document.createElement("textarea"),
      label: "Comment",
      value: item.comment || "",
      maxLength: 2000,
      getMessage: (text) => ({ action: "set-comment", itemId: item.id, comment: text }),
    })
  );
  content.append(comment);

  if (item.driveFailed) content.append(createElement("div", "error", "Google Drive copy failed or is out of date."));

  // Some items have no usable web link, so they don't get this button.
  if (/^https?:/.test(item.sourceUrl)) {
    buttons.append(createButton("Open source", () => chrome.tabs.create({ url: item.sourceUrl })));
  }

  if (item.driveLink) {
    buttons.append(createButton("Open in Drive", () => chrome.tabs.create({ url: item.driveLink })));
  }

  const deleteButton = createButton("", () => deleteItem(item));
  deleteButton.className = "quiet";
  deleteButton.title = "Delete";
  deleteButton.setAttribute("aria-label", `Delete ${item.title || item.fileName}`);
  deleteButton.append(createIcon("trash"));
  row.append(deleteButton); // Last in the row, so it sits in the right corner.

  if (buttons.children.length > 0) content.append(buttons);
  return row;
}

// Text you can click to edit. It's a button that looks like text, so it works
// with the keyboard too.
function createEditableText(className, text, hint, onClick) {
  const button = createElement("button", `editable ${className}`, text);
  button.type = "button";
  button.title = hint;
  button.addEventListener("click", onClick);
  return button;
}

// Swaps a name or comment for a text box in the same place. Esc cancels.
function showEditor(element, { field, label, value, maxLength, getMessage }) {
  // Only edit one thing at a time, so unsaved words aren't lost.
  const openField = document.querySelector(".edit-form input, .edit-form textarea");
  if (openField) {
    openField.focus();
    return;
  }

  const form = createElement("form", "edit-form", "");
  const error = createElement("div", "error", "");
  field.value = value;
  field.maxLength = maxLength;
  field.setAttribute("aria-label", label);

  const close = () => {
    form.remove();
    render();
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const response = await chrome.runtime.sendMessage(getMessage(field.value.trim()));
    if (response.ok) close();
    else error.textContent = "Couldn't save that. Try again.";
  });
  form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  form.append(field, createElement("button", "pill main", "Save"), createButton("Cancel", close), error);
  element.replaceWith(form);
  field.focus();
  if (field.tagName === "INPUT") field.select();
}

// Opens the delete box and waits for an answer.
function askToDelete({ title, note, hasFile }) {
  deleteTitle.textContent = title;
  deleteNote.textContent = note;
  deleteFileOption.hidden = !hasFile;
  deleteFileCheckbox.checked = false; // Always starts off, so it's a choice each time.
  deleteDialog.returnValue = "cancel"; // What we get if you press Esc.
  deleteDialog.showModal();

  return new Promise((resolve) => {
    const onClose = () =>
      resolve({
        confirmed: deleteDialog.returnValue === "delete",
        alsoDeleteFile: deleteFileCheckbox.checked,
      });
    deleteDialog.addEventListener("close", onClose, { once: true });
  });
}

async function deleteItem(item) {
  const name = item.title || item.fileName;
  const { confirmed, alsoDeleteFile } = await askToDelete({
    title: `Delete "${name}"?`,
    note: "This removes it from Stash, along with its comment.",
    hasFile: item.type !== "page",
  });
  if (!confirmed) return;

  const response = await chrome.runtime.sendMessage({ action: "delete-item", itemId: item.id, alsoDeleteFile });
  if (!response.ok) {
    message.textContent = "Couldn't delete that. Try again.";
  } else if (response.fileFailed) {
    message.textContent = `Couldn't delete the file "${item.fileName}", so nothing was removed. It may have been moved, renamed or already deleted. You can still delete the item without ticking the box.`;
  } else {
    message.textContent = "";
    // A deleted file can't come back, so there's nothing useful to undo.
    if (alsoDeleteFile) showUndo(`Deleted "${name}" and its file`, []);
    else showUndo(`Deleted "${name}"`, response.deleted);
  }
}

// ---------- Undo ----------

const UNDO_SECONDS = 8;
let undoTimer;
let undoItems = [];

// Deleting something else replaces this, so only the last delete can be undone.
function showUndo(text, items, canUndo = items.length > 0) {
  undoItems = items;
  undoText.textContent = text;
  undoButton.hidden = !canUndo;
  undoBar.hidden = false;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => (undoBar.hidden = true), UNDO_SECONDS * 1000);
}

undoButton.addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({ action: "restore-items", folder, items: undoItems });
  if (!response.ok) {
    message.textContent = "Couldn't undo that. Try again.";
    return;
  }

  message.textContent = "";
  undoBar.hidden = true;
  savedList.hidden = false;
  deleteFolderButton.hidden = false;
  render();
});

deleteFolderButton.addEventListener("click", async () => {
  const { confirmed } = await askToDelete({
    title: `Delete the folder "${folder}"?`,
    note: "This removes its list from Stash, including comments and page links. The files stay on this computer. Export notes first if you want to keep your comments.",
    hasFile: false,
  });
  if (!confirmed) return;

  const response = await chrome.runtime.sendMessage({ action: "delete-folder", folder });
  if (!response.ok) {
    message.textContent = "Couldn't delete the folder. Try again.";
  } else if (response.isActive) {
    message.textContent = "Stash is saving to this folder. Press Stop first.";
  } else {
    message.textContent = "";
    savedList.hidden = true;
    searchBar.hidden = true;
    noMatches.hidden = true;
    deleteFolderButton.hidden = true;
    itemCount.textContent = "Deleted from Stash.";
    showUndo(`Deleted "${folder}"`, response.deleted, true);
  }
});

// Redraw when something is saved or a comment changes.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (document.querySelector(".edit-form")) return; // Don't erase something being typed.
  if (areaName === "local" && changes.savedItems) render();
});

document.getElementById("folder-name").textContent = folder;
render();

// Finds previews for older items. render() runs again as each one is stored.
chrome.runtime.sendMessage({ action: "add-missing-thumbnails", folder });
