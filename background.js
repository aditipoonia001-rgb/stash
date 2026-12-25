// Stash is ON when "activeFolder" exists in storage.session, and OFF when it doesn't.

// Adds queueUpload(), makeThumbnail() and cropImage().
importScripts("drive/drive.js", "saved/thumbnail.js", "screenshot/crop-image.js");

const BADGE_GREEN = "#1e8e3e";
const BADGE_RED = "#c5221f";
const BADGE_GRAY = "#5f6368";

const ANYWHERE = ["page", "frame", "selection", "link", "image", "video"];

// Right-click menu items. "contexts" says what you must right-click to see each one.
const MENU_ITEMS = [
  { id: "save-text", title: "Save text", contexts: ["selection"] },
  { id: "save-text-comment", title: "Save text with comment", contexts: ["selection"] },
  { id: "save-image", title: "Save image", contexts: ["image"] },
  { id: "save-image-comment", title: "Save image with comment", contexts: ["image"] },
  { id: "screenshot", title: "Take a screenshot", contexts: ANYWHERE },
  { id: "screenshot-comment", title: "Take a screenshot with comment", contexts: ANYWHERE },
];

const TEXT_URL_START = "data:text/plain;charset=utf-8,";

// Files we replace on purpose: notes.md, and text files whose comment changed.
// The type must match the file's ending, or Chrome changes the ending to match
// the type: notes.md labelled as text/plain gets saved as notes.txt.
const REPLACE_TEXT_URL_START = "data:text/plain;stash=replace;charset=utf-8,";
const REPLACE_NOTES_URL_START = "data:text/markdown;stash=replace;charset=utf-8,";

// Chrome gives us screenshots as data: URLs. We add a "stash=screenshot" label
// so we can tell them apart from web page images that are also data: URLs.
const PNG_URL_START = "data:image/png;base64,";
const SCREENSHOT_URL_START = "data:image/png;stash=screenshot;base64,";

async function getActiveFolder() {
  const { activeFolder } = await chrome.storage.session.get("activeFolder");
  return activeFolder;
}

// ---------- Badge ----------

function updateBadge(activeFolder) {
  // An empty string removes the badge.
  chrome.action.setBadgeText({ text: activeFolder ? "ON" : "" });
  chrome.action.setBadgeBackgroundColor({ color: BADGE_GREEN });
}

// Shows a message on the badge for 2 seconds, then goes back to normal.
function flashBadge(text, color) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });
  setTimeout(async () => updateBadge(await getActiveFolder()), 2000);
}

function showErrorBadge() {
  flashBadge("!", BADGE_RED);
}

// ---------- Right-click menu ----------

// Our menu items only appear while Stash is ON.
function updateMenus(activeFolder) {
  for (const { id } of MENU_ITEMS) {
    chrome.contextMenus.update(id, { visible: Boolean(activeFolder) });
  }
}

// Runs when Stash is installed, updated or reloaded. Chrome remembers menu
// items, so we don't create them every time this worker wakes up.
chrome.runtime.onInstalled.addListener(async () => {
  await addMissingIds();
  await chrome.contextMenus.removeAll();
  for (const item of MENU_ITEMS) {
    chrome.contextMenus.create({ ...item, visible: false });
  }
});

// Chrome remembers the menu items after a restart, but Stash starts OFF.
chrome.runtime.onStartup.addListener(async () => {
  updateMenus(await getActiveFolder());
  await tidyRecords();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!(await getActiveFolder())) return;

  if (info.menuItemId.startsWith("screenshot")) {
    await startScreenshot(tab, info.menuItemId.endsWith("-comment"));
    return;
  }

  try {
    const isText = info.menuItemId.startsWith("save-text");
    const downloadId = isText
      ? await saveText(await getSelectedText(info, tab), info.pageUrl)
      : await saveImage(info.srcUrl, info.pageUrl);

    if (info.menuItemId.endsWith("-comment")) await askForComment(tab.id, { downloadId });
  } catch (error) {
    console.error("Stash couldn't save:", error);
    showErrorBadge();
  }
});

// ---------- Keyboard shortcuts ----------

// Pressing a shortcut also gives us "activeTab": temporary permission to
// capture the tab you're on, instead of permanent access to every website.
// The command names match manifest.json.
chrome.commands.onCommand.addListener((command, tab) => {
  startScreenshot(tab, command === "save-screenshot-comment");
});

// ---------- Screenshots ----------

// The shortcuts, the right-click menu and the popup all start here.
async function startScreenshot(tab, withComment) {
  if (!(await getActiveFolder())) {
    flashBadge("OFF", BADGE_GRAY); // Otherwise the shortcut would seem broken.
    return;
  }

  try {
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: ["screenshot/select-area.js"] });
    await chrome.scripting.executeScript({
      target,
      func: (withComment) => selectArea(withComment),
      args: [withComment],
    });
  } catch {
    // Chrome doesn't let us add the selection screen to some pages, like Stash's
    // own pages or chrome:// pages. Select from a picture of the page instead.
    await openPicker(tab, withComment);
  }
}

// Takes the picture first, then opens it in a temporary tab to select from.
async function openPicker(tab, withComment) {
  try {
    const imageUrl = await captureTab(tab.windowId);
    await chrome.storage.session.set({ pendingScreenshot: { imageUrl, pageUrl: tab.url, withComment } });
    await chrome.tabs.create({
      url: chrome.runtime.getURL("screenshot/picker.html"),
      windowId: tab.windowId,
      index: tab.index + 1,
      openerTabId: tab.id, // Closing the picker brings you back to this tab.
    });
  } catch (error) {
    console.error("Stash couldn't take the screenshot:", error);
    showErrorBadge();
  }
}

// picker.js sends a message that ends up here once you've chosen an area.
async function savePickedArea(area) {
  const { pendingScreenshot } = await chrome.storage.session.get("pendingScreenshot");
  if (!pendingScreenshot || !(await getActiveFolder())) throw new Error("There's no screenshot to save");

  const { imageUrl, pageUrl, withComment } = pendingScreenshot;
  const downloadId = await savePicture(imageUrl, pageUrl, area);
  await chrome.storage.session.remove("pendingScreenshot");
  return { commentItem: withComment ? await getCommentItem({ downloadId }) : null };
}

// select-area.js sends a message that ends up here once you've chosen an area.
async function takeScreenshot(tab, area, withComment) {
  if (!(await getActiveFolder())) return;

  try {
    // The capture happens first, so the comment box isn't in the picture.
    const downloadId = await saveScreenshot(tab.windowId, tab.url, area);
    if (withComment) await askForComment(tab.id, { downloadId });
  } catch (error) {
    console.error("Stash couldn't save the screenshot:", error);
    showErrorBadge();
  }
}

// ---------- Saved items list ----------

// Each saved file gets a record in storage.local, for example:
// {
//   id: "3f0c...", downloadId: 12, folder: "DBMS", type: "image", fileName: "er-diagram.png",
//   sourceUrl: "https://...", savedAt: 1766570000000, done: true,
//   comment: "Key diagram for the exam"
// }
//
// "id" is ours and never changes. "downloadId" is Chrome's and is only used
// while the file is downloading.

let lastUpdate = Promise.resolve();

// Changing the list means reading it, editing it and writing it back. If two
// updates did that at once, one could erase the other, so each one waits for
// the update before it.
function updateSavedItems(change) {
  const update = lastUpdate.then(async () => {
    const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
    await chrome.storage.local.set({ savedItems: change(savedItems) });
  });
  // One failure shouldn't block later updates, but it shouldn't be hidden either:
  // the file may have downloaded without appearing in the list.
  lastUpdate = update.catch(showErrorBadge);
  return update;
}

// Downloads that failed for good, so a late detail can't bring a record back.
const failedDownloads = new Set();

// Adds details to a download's record, creating the record if needed.
function recordDetails(downloadId, details) {
  return updateSavedItems((items) => {
    const exists = items.some((item) => item.downloadId === downloadId);
    if (!exists && failedDownloads.has(downloadId)) return items; // It failed before we got here.
    if (!exists) return [...items, { id: crypto.randomUUID(), downloadId, ...details }];
    return items.map((item) => (item.downloadId === downloadId ? { ...item, ...details } : item));
  });
}

// "match" is { id } or { downloadId }.
async function findItem(match) {
  const [key, value] = Object.entries(match)[0];
  const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
  return savedItems.find((item) => item[key] === value);
}

function updateItem(itemId, details) {
  return updateSavedItems((items) =>
    items.map((item) => (item.id === itemId ? { ...item, ...details } : item))
  );
}

// Chrome can reuse download IDs after a restart, so old records let go of theirs.
// Unfinished records can't be matched to their download any more, so they go.
function tidyRecords() {
  return updateSavedItems((items) =>
    items.filter((item) => item.done).map((item) => ({ ...item, downloadId: null }))
  );
}

// Items saved by version 0.5.0 have no id, so give them one.
function addMissingIds() {
  return updateSavedItems((items) =>
    items.map((item) => (item.id ? item : { ...item, id: crypto.randomUUID() }))
  );
}

// A download ends as "complete" or "interrupted" (it failed or was cancelled).
chrome.downloads.onChanged.addListener(async (delta) => {
  const state = delta.state?.current;
  if (state !== "complete" && state !== "interrupted") return;

  const [download] = await chrome.downloads.search({ id: delta.id });
  if (!download) return;

  try {
    if (state === "complete") await finishRecord(download);
    else await removeFailedRecord(download);
  } catch (error) {
    console.error("Stash couldn't update this item:", error);
  }
});

// Stores the file's final name and marks its record as done.
function finishRecord({ id, filename }) {
  const fileName = filename.split(/[\\/]/).pop(); // Last part of the full path.
  return updateSavedItems((items) =>
    items.map((item) => (item.downloadId === id ? { ...item, fileName, done: true } : item))
  );
}

async function removeFailedRecord({ id, error, canResume }) {
  const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
  const isOurs = savedItems.some((item) => item.downloadId === id);
  if (isOurs && error !== "USER_CANCELED") showErrorBadge();

  // You can still press Resume, and then the record is needed. If you never do,
  // tidyRecords() removes it the next time Chrome starts.
  if (canResume) return;

  failedDownloads.add(id);
  await updateSavedItems((items) => items.filter((item) => item.downloadId !== id));
}

// ---------- Comments, pages and notes ----------

// Shows the comment box on top of the web page. "match" says which item it's
// for: { downloadId } or { id }. The item is already saved by now, so
// cancelling loses nothing.
async function askForComment(tabId, match) {
  const commentItem = await getCommentItem(match);
  if (!commentItem) return;

  // First load the file into the page, then call the function it defines.
  const target = { tabId };
  await chrome.scripting.executeScript({ target, files: ["comment/comment-box.js"] });
  await chrome.scripting.executeScript({
    target,
    func: (item) => showCommentBox(item),
    args: [commentItem],
  });
}

// The details the comment box needs about an item.
async function getCommentItem(match) {
  const item = await findItem(match);
  if (!item) return null;
  return { id: item.id, name: item.title || item.fileName || `New ${item.type}`, comment: item.comment || "" };
}

async function setComment(itemId, comment) {
  await updateItem(itemId, { comment });

  // Text files also keep the comment inside the file. An extension can't edit a
  // file on disk, so we build the whole file again and replace the old one.
  const item = await findItem({ id: itemId });
  if (!item?.done || !item.text) return;
  await replaceFile(`Stash/${item.folder}/${item.fileName}`, buildTextFile(item));
  queueUpload({ id: itemId }, buildTextBlob);
}

// "title" is the name you choose. "fileName" stays the same, because an
// extension can't rename a file on disk and Stash needs its real name to find it.
async function renameItem(itemId, title) {
  await updateItem(itemId, { title });
  const item = await findItem({ id: itemId });
  if (item?.driveFileId) queueDriveRename(item);
}

// Deleting changes Stash's list. Copies in Drive always stay, and so do files on
// this computer, unless you ticked the box to delete one.
// Each function returns what it removed, so the page can offer Undo.
async function removeItems(shouldRemove) {
  let deleted = [];
  await updateSavedItems((items) => {
    deleted = items.filter(shouldRemove);
    return items.filter((item) => !shouldRemove(item));
  });
  return { deleted };
}

async function deleteItem(itemId, alsoDeleteFile) {
  if (alsoDeleteFile) {
    try {
      await deleteFileOnDisk(await findItem({ id: itemId }));
    } catch (error) {
      // Keep the item in the list, so you don't lose track of a file that's still there.
      console.warn("Stash couldn't delete the file:", error);
      return { fileFailed: true };
    }
  }
  return removeItems((item) => item.id === itemId);
}

async function deleteFileOnDisk(item) {
  const download = await findFileOnDisk(item);
  if (!download) throw new Error("The file isn't in Chrome's download history");
  await chrome.downloads.removeFile(download.id);
}

// Extensions can only open or delete files in Chrome's download history. A text
// file can be there more than once, because changing its comment saves it again.
async function findFileOnDisk(item) {
  const downloads = await findDownloads(item);
  return downloads.find(({ exists, state }) => exists && state === "complete");
}

// saved.js opens the file itself, because Chrome only allows that after a click.
async function getFileId(itemId) {
  const download = await findFileOnDisk(await findItem({ id: itemId }));
  return { downloadId: download?.id };
}

// Finds the downloads that were saved to this item's exact place.
async function findDownloads(item) {
  const downloads = await chrome.downloads.search({ query: [item.fileName] });
  const path = `/Stash/${item.folder}/${item.fileName}`;
  return downloads.filter(({ filename }) => filename.replaceAll("\\", "/").endsWith(path));
}

async function deleteFolder(folder) {
  if (folder === (await getActiveFolder())) return { isActive: true }; // Press Stop first.

  const { folders } = await chrome.storage.local.get({ folders: [] });
  await chrome.storage.local.set({ folders: folders.filter((name) => name !== folder) });
  return removeItems((item) => item.folder === folder);
}

// Undo: puts deleted items back, and their folder if that was deleted too.
async function restoreItems(folder, deleted) {
  const { folders } = await chrome.storage.local.get({ folders: [] });
  if (!folders.includes(folder)) await chrome.storage.local.set({ folders: [...folders, folder] });

  await updateSavedItems((items) => {
    const currentIds = items.map((item) => item.id);
    return [...items, ...deleted.filter((item) => !currentIds.includes(item.id))];
  });
}

// A saved page is only a record with a link. No file is downloaded.
async function savePage({ folder, title, url, tabId, windowId }) {
  const thumbnail = await getPageThumbnail(windowId);

  // Saving the same page again refreshes its item instead of adding a duplicate.
  const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
  const existing = savedItems.find(
    (item) => item.type === "page" && item.folder === folder && item.sourceUrl === url
  );
  if (existing) {
    await updateItem(existing.id, {
      fileName: title,
      savedAt: Date.now(),
      thumbnail: thumbnail || existing.thumbnail,
    });
    await askForComment(tabId, { id: existing.id });
    return;
  }

  const id = crypto.randomUUID();
  const page = { id, folder, type: "page", fileName: title, sourceUrl: url, savedAt: Date.now(), done: true, thumbnail };
  await updateSavedItems((items) => [...items, page]);
  await askForComment(tabId, { id });
}

// A missing preview shouldn't stop the page from being saved.
async function getPageThumbnail(windowId) {
  try {
    const imageUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
    return await makeThumbnail(await (await fetch(imageUrl)).blob());
  } catch (error) {
    console.warn("Stash couldn't make a preview of the page:", error);
    return "";
  }
}

function buildNotes(folder, items) {
  const sections = items.map((item) => {
    const lines = [`## ${(item.title || item.fileName).replace(/\s+/g, " ")}`, ""];
    if (item.title && item.type !== "page") lines.push(`- File: ${item.fileName}`);
    lines.push(`- Type: ${item.type}`);
    lines.push(`- Saved: ${new Date(item.savedAt).toLocaleString()}`);
    if (item.sourceUrl) lines.push(`- Source: <${item.sourceUrl}>`);
    if (item.comment) lines.push("", ...item.comment.split("\n").map((line) => `> ${line}`));
    return lines.join("\n");
  });

  const intro = `# ${folder}\n\nMade by Stash. Exporting again replaces this file, so write your own notes elsewhere.`;
  return [intro, ...sections].join("\n\n") + "\n";
}

// The filename listener needs to know which file is being replaced. It runs
// moments after this is set, so a normal variable is safe here.
let replacePath = "";

async function replaceFile(path, content) {
  replacePath = path;
  const urlStart = path.endsWith(".md") ? REPLACE_NOTES_URL_START : REPLACE_TEXT_URL_START;
  await chrome.downloads.download({ url: urlStart + encodeURIComponent(content) });
}

async function exportNotes(folder) {
  const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
  const items = savedItems.filter((item) => item.folder === folder && item.done);
  const notes = buildNotes(folder, items);
  await replaceFile(`Stash/${folder}/notes.md`, notes);

  try {
    await uploadNotes(folder, notes);
    return { driveFailed: false };
  } catch (error) {
    console.error("Stash couldn't upload the notes to Drive:", error);
    return { driveFailed: true }; // The copy on this computer is still fine.
  }
}

// The popup and comment box send their changes here instead of editing the
// list themselves, so every change goes through the updateSavedItems queue.
function handleMessage(message, sender) {
  switch (message.action) {
    case "set-comment":
      return setComment(message.itemId, message.comment);
    case "rename-item":
      return renameItem(message.itemId, message.title);
    case "get-file-id":
      return getFileId(message.itemId);
    case "delete-item":
      return deleteItem(message.itemId, message.alsoDeleteFile);
    case "delete-folder":
      return deleteFolder(message.folder);
    case "restore-items":
      return restoreItems(message.folder, message.items);
    case "start-screenshot":
      return chrome.tabs.get(message.tabId).then((tab) => startScreenshot(tab, message.withComment));
    case "save-screenshot":
      return takeScreenshot(sender.tab, message.area, message.withComment);
    case "save-picked-area":
      return savePickedArea(message.area);
    case "save-page":
      return savePage(message);
    case "export-notes":
      return exportNotes(message.folder);
    case "add-missing-thumbnails":
      return addMissingThumbnails(message.folder);
    case "open-drive-folder":
      return openProjectInDrive(message.folder);
    default:
      return Promise.reject(new Error(`Unknown action: ${message.action}`));
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => {
      console.error("Stash couldn't finish that:", error);
      sendResponse({ ok: false });
    });
  return true; // Tells Chrome we'll call sendResponse() later.
});

// ---------- Saving ----------

// Returns the current local time like "2026-12-22_14-30-05".
// Colons aren't allowed in file names, so we use dashes.
function getTimestamp() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, "0");
  const date = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join("-");
  const time = [pad(now.getHours()), pad(now.getMinutes()), pad(now.getSeconds())].join("-");
  return `${date}_${time}`;
}

// Starts a download and records which page it came from. The onDeterminingFilename
// listener below chooses the name and folder, because Chrome ignores a filename
// passed to download() when that listener exists.
async function startDownload(url, pageUrl) {
  const downloadId = await chrome.downloads.download({ url });
  await recordDetails(downloadId, { sourceUrl: pageUrl });
  return downloadId;
}

function buildTextFile({ text, sourceUrl, comment }) {
  const file = `${text}\n\nSource: ${sourceUrl}\n`;
  return comment ? `${file}\nComment: ${comment}\n` : file;
}

function buildTextBlob(item) {
  return new Blob([buildTextFile(item)], { type: "text/plain" });
}

// The right-click menu gives us the text without its line breaks, so we ask the
// page for the selection instead. Some pages don't allow that, so we fall back.
async function getSelectedText(info, tab) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [info.frameId] },
      func: () => getSelection().toString(),
    });
    return result || info.selectionText;
  } catch {
    return info.selectionText;
  }
}

async function saveText(text, pageUrl) {
  const content = buildTextFile({ text, sourceUrl: pageUrl });

  // A data: URL holds the file's contents inside the URL itself.
  const downloadId = await startDownload(TEXT_URL_START + encodeURIComponent(content), pageUrl);

  // Remember the text, so we can rebuild the file when a comment is added.
  await recordDetails(downloadId, { text });
  queueUpload({ downloadId }, buildTextBlob);
  return downloadId;
}

async function saveImage(imageUrl, pageUrl) {
  const downloadId = await startDownload(imageUrl, pageUrl);

  // Chrome saves the image straight to disk, where Stash can't read it. So we
  // fetch a second copy, for the thumbnail and for Drive.
  const imageCopy = fetchImage(imageUrl);
  addImageThumbnail(downloadId, imageCopy, imageUrl);
  queueUpload({ downloadId }, () => imageCopy);
  return downloadId;
}

async function addImageThumbnail(downloadId, imageCopy, imageUrl) {
  try {
    await recordDetails(downloadId, { thumbnail: await makeThumbnail(await imageCopy) });
  } catch {
    // Many websites block the copy unless Drive's permission is on. The list can
    // still show the image straight from its website, so remember the link.
    if (/^https?:/.test(imageUrl)) await recordDetails(downloadId, { thumbnail: imageUrl });
  }
}

// Chrome captures everything you can see on the page.
function captureTab(windowId) {
  return chrome.tabs.captureVisibleTab(windowId, { format: "png" });
}

async function saveScreenshot(windowId, pageUrl, area) {
  return savePicture(await captureTab(windowId), pageUrl, area);
}

// If you chose an area, this cuts it out of the picture before saving.
async function savePicture(imageUrl, pageUrl, area) {
  let imageBlob = await (await fetch(imageUrl)).blob();
  if (area) {
    imageBlob = await cropImage(imageBlob, area);
    imageUrl = await blobToDataUrl(imageBlob);
  }

  const downloadId = await startDownload(imageUrl.replace(PNG_URL_START, SCREENSHOT_URL_START), pageUrl);
  addImageThumbnail(downloadId, imageBlob, imageUrl);
  queueUpload({ downloadId }, () => imageBlob);
  return downloadId;
}

function getType(item) {
  if (item.url.startsWith(TEXT_URL_START)) return "text";
  if (item.url.startsWith(SCREENSHOT_URL_START)) return "screenshot";
  return item.byExtensionId ? "image" : "download";
}

function getFileName(item) {
  if (item.url.startsWith(TEXT_URL_START)) return `text_${getTimestamp()}.txt`;
  if (item.url.startsWith(SCREENSHOT_URL_START)) return `screenshot_${getTimestamp()}.png`;
  return item.filename; // For images and normal downloads, keep Chrome's name.
}

// Chrome fires this for EVERY download, just before choosing where it goes.
chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  // byExtensionId is only set when an extension started the download.
  // Leave other extensions' downloads alone, but handle ours and normal ones.
  if (item.byExtensionId && item.byExtensionId !== chrome.runtime.id) return;

  const isReplacement =
    item.url.startsWith(REPLACE_TEXT_URL_START) || item.url.startsWith(REPLACE_NOTES_URL_START);
  if (item.byExtensionId && isReplacement) {
    suggest({ filename: replacePath, conflictAction: "overwrite" });
    return;
  }

  getActiveFolder().then((activeFolder) => {
    if (!activeFolder) {
      suggest(); // Stash is OFF, so use Chrome's normal location.
      return;
    }

    const details = { folder: activeFolder, type: getType(item), savedAt: Date.now() };
    // startDownload() records the page for Stash's own saves. For a normal
    // download, the best clue is the page that linked to it.
    if (details.type === "download") details.sourceUrl = item.referrer || item.url;
    recordDetails(item.id, details).catch((error) => {
      console.error("Stash couldn't record this item:", error);
    });

    suggest({
      filename: `Stash/${activeFolder}/${getFileName(item)}`,
      conflictAction: "uniquify", // Adds (1), (2)... instead of overwriting.
    });
  });

  return true; // Tells Chrome we'll call suggest() later.
});

// ---------- Reacting to Start and Stop ----------

// Registered at the top level so it's ready whenever Chrome wakes this worker.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "session") return;
  if (!changes.activeFolder) return;

  // newValue is undefined when activeFolder has been removed (Stop).
  const activeFolder = changes.activeFolder.newValue;
  updateBadge(activeFolder);
  updateMenus(activeFolder);
});
