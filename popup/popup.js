const offView = document.getElementById("off-view");
const onView = document.getElementById("on-view");
const activeFolderText = document.getElementById("active-folder");
const itemCount = document.getElementById("item-count");
const folderSelect = document.getElementById("folder-select");
const newFolderButton = document.getElementById("new-folder-button");
const newFolderForm = document.getElementById("new-folder-form");
const newFolderInput = document.getElementById("new-folder-name");
const message = document.getElementById("message");
const toggleButton = document.getElementById("toggle-button");
const savePageButton = document.getElementById("save-page-button");
const screenshotButton = document.getElementById("screenshot-button");
const screenshotCommentButton = document.getElementById("screenshot-comment-button");
const exportButton = document.getElementById("export-button");
const viewButton = document.getElementById("view-button");
const driveButton = document.getElementById("drive-button");
const openDriveButton = document.getElementById("open-drive-button");
const openDriveLabel = document.getElementById("open-drive-label");

// ---------- Storage ----------

async function getFolders() {
  // The object gives a default value for when nothing has been saved yet.
  const { folders } = await chrome.storage.local.get({ folders: [] });
  return folders;
}

async function getActiveFolder() {
  // undefined means Stash is OFF.
  const { activeFolder } = await chrome.storage.session.get("activeFolder");
  return activeFolder;
}

async function isDriveOn() {
  const { driveEnabled } = await chrome.storage.local.get({ driveEnabled: false });
  return driveEnabled;
}

// ---------- Checking folder names ----------

// Ignores upper and lower case, because Macs and Windows PCs normally treat
// "Java" and "java" as the same folder.
function folderExists(folders, name) {
  return folders.some((folder) => folder.toLowerCase() === name.toLowerCase());
}

// Returns an error message, or an empty string if the name is fine.
function getNameError(folders, name) {
  if (!name) return "Type a folder name first.";

  // These would break the file path when we start saving downloads.
  if (/[\\/:*?"<>|~]/.test(name)) return 'Names can\'t contain \\ / : * ? " < > | ~';
  if (name.startsWith(".") || name.endsWith(".")) return "Names can't start or end with a dot.";

  if (folderExists(folders, name)) return "That folder already exists.";
  return "";
}

// ---------- Display ----------

// Redraws the popup from storage, so it always shows the real state.
async function render(folderToSelect) {
  const folders = await getFolders();
  const activeFolder = await getActiveFolder();
  const isActive = Boolean(activeFolder);

  const options = folders.map((name) => new Option(name, name));
  if (options.length === 0) options.push(new Option("No folders yet", ""));
  folderSelect.replaceChildren(...options);

  const selected = activeFolder || folderToSelect;
  if (selected) folderSelect.value = selected;

  document.body.classList.toggle("active", isActive);
  offView.hidden = isActive; // You can't switch folders while ON.
  onView.hidden = !isActive;
  if (isActive) {
    activeFolderText.textContent = activeFolder;
    await renderItemCount(activeFolder);
  }

  toggleButton.textContent = isActive ? "Stop" : "Start saving";
  toggleButton.classList.toggle("main", !isActive);

  // You can't press Start without a folder, so ask for one straight away.
  folderSelect.disabled = folders.length === 0;
  if (folders.length === 0) showNewFolderForm(true);
  toggleButton.disabled = !isActive && folders.length === 0;

  const driveOn = await isDriveOn();
  openDriveLabel.textContent = driveOn ? "Open in Drive" : "Connect Drive";
  openDriveButton.disabled = driveOn && folders.length === 0;

  savePageButton.disabled = !isActive;
  screenshotButton.disabled = !isActive;
  screenshotCommentButton.disabled = !isActive;
  exportButton.disabled = folders.length === 0;
  viewButton.disabled = folders.length === 0;
}

async function renderItemCount(folder) {
  const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
  const count = savedItems.filter((item) => item.folder === folder && item.done).length;
  itemCount.textContent = count === 1 ? "1 item saved" : `${count} items saved`;
}

function showNewFolderForm(show) {
  newFolderForm.hidden = !show;
  newFolderButton.setAttribute("aria-expanded", show);
  if (show) newFolderInput.focus();
}

// Asks Chrome for the real shortcuts, because people can change them.
async function renderShortcuts() {
  const commands = await chrome.commands.getAll();
  const getShortcut = (name) => commands.find((command) => command.name === name)?.shortcut || "not set";
  document.getElementById("screenshot-key").textContent = getShortcut("save-screenshot");
  document.getElementById("comment-key").textContent = getShortcut("save-screenshot-comment");
}

function openDriveSettings() {
  chrome.tabs.create({ url: chrome.runtime.getURL("drive/settings.html") });
}

// ---------- Events ----------

newFolderButton.addEventListener("click", () => {
  message.textContent = "";
  showNewFolderForm(newFolderForm.hidden);
});

newFolderForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // Stops the form from reloading the popup.

  const name = newFolderInput.value.trim();
  const folders = await getFolders();

  const error = getNameError(folders, name);
  message.textContent = error;
  if (error) return;

  await chrome.storage.local.set({ folders: [...folders, name] });
  newFolderInput.value = "";
  showNewFolderForm(false);
  await render(name);
});

toggleButton.addEventListener("click", async () => {
  const selectedFolder = folderSelect.value;
  message.textContent = "";

  // background.js notices these changes and updates the badge.
  if (await getActiveFolder()) {
    await chrome.storage.session.remove("activeFolder");
  } else {
    await chrome.storage.session.set({ activeFolder: selectedFolder });
    document.body.classList.add("just-started"); // Plays the page animation.
  }

  await render(selectedFolder);
});

savePageButton.addEventListener("click", async () => {
  // Opening the popup gives us "activeTab", so we can read this tab's title and URL.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!/^https?:/.test(tab?.url)) {
    message.textContent = "Stash can only save normal web pages.";
    return;
  }

  const response = await chrome.runtime.sendMessage({
    action: "save-page",
    folder: folderSelect.value,
    title: tab.title || tab.url,
    url: tab.url,
    tabId: tab.id,
    windowId: tab.windowId,
  });

  // Close the popup so you can type in the comment box on the page.
  if (response.ok) window.close();
  else message.textContent = "Something went wrong. Check View saved items.";
});

async function startScreenshot(withComment) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const response = await chrome.runtime.sendMessage({ action: "start-screenshot", tabId: tab.id, withComment });

  // Close the popup so you can drag on the page.
  if (response.ok) window.close();
  else message.textContent = "Couldn't take a screenshot of this page.";
}

screenshotButton.addEventListener("click", () => startScreenshot(false));
screenshotCommentButton.addEventListener("click", () => startScreenshot(true));

exportButton.addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({
    action: "export-notes",
    folder: folderSelect.value,
  });
  if (!response.ok) message.textContent = "Couldn't export the notes.";
  else if (response.driveFailed) message.textContent = "Saved on this computer, but the Drive copy failed.";
  else message.textContent = "";
});

openDriveButton.addEventListener("click", async () => {
  if (!(await isDriveOn())) {
    openDriveSettings();
    return;
  }

  // background.js finds the folder in Drive and opens it in a new tab.
  const response = await chrome.runtime.sendMessage({
    action: "open-drive-folder",
    folder: folderSelect.value,
  });
  message.textContent = response.ok ? "" : "Couldn't open the Drive folder.";
});

driveButton.addEventListener("click", openDriveSettings);

viewButton.addEventListener("click", () => {
  const folder = encodeURIComponent(folderSelect.value);
  chrome.tabs.create({ url: chrome.runtime.getURL(`saved/saved.html?folder=${folder}`) });
});

// Keeps the count right if something is saved while the popup is open.
chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName !== "local" || !changes.savedItems) return;
  const activeFolder = await getActiveFolder();
  if (activeFolder) await renderItemCount(activeFolder);
});

render();
renderShortcuts();
