// Optional Google Drive copies. background.js loads this file, so both files
// share their functions (findItem and updateItem live in background.js).
//
// Text, screenshots, images and notes.md are uploaded. Chrome saves normal
// downloads straight to disk, so Stash never has their contents.

const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";
const DRIVE_FOLDER_TYPE = "application/vnd.google-apps.folder";
const DRIVE_FOLDER_PAGE = "https://drive.google.com/drive/folders/"; // Add a folder's id.

let lastTask = Promise.resolve();

// Drive tasks run one at a time. Otherwise two quick saves could both find that
// a Drive folder is missing, and both create it.
function runInOrder(task) {
  const result = lastTask.then(task);
  lastTask = result.catch(() => {}); // One failure shouldn't block later tasks.
  return result;
}

function queueUpload(match, makeBlob) {
  runInOrder(() => uploadItem(match, makeBlob)).catch((error) => {
    console.error("Stash couldn't upload to Drive:", error);
  });
}

// Uploads notes.md, replacing the copy already in Drive if there is one.
async function uploadNotes(folder, content) {
  const { driveEnabled } = await chrome.storage.local.get({ driveEnabled: false });
  if (!driveEnabled) return;

  await runInOrder(async () => {
    const projectId = await getProjectFolder(folder);
    const fileId =
      (await findInDrive("notes.md", projectId)) ||
      (await createDriveFile({ name: "notes.md", parents: [projectId] })).id;
    await uploadContents(fileId, new Blob([content], { type: "text/markdown" }));
  });
}

// Opens the project's whole folder on the Google Drive website.
async function openProjectInDrive(folder) {
  const folderId = await runInOrder(() => getProjectFolder(folder));
  await chrome.tabs.create({ url: DRIVE_FOLDER_PAGE + folderId });
}

// Drive files can be renamed, unlike files on this computer.
function queueDriveRename(item) {
  runInOrder(async () => {
    const { driveEnabled } = await chrome.storage.local.get({ driveEnabled: false });
    if (!driveEnabled) return;

    // Keep the ending, like ".png", so Drive still knows what kind of file it is.
    const ending = item.fileName.match(/\.[^.]+$/)?.[0] || "";
    let name = item.title || item.fileName;
    if (!name.toLowerCase().endsWith(ending.toLowerCase())) name += ending;

    await driveFetch(`${DRIVE_FILES_URL}/${item.driveFileId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
  }).catch(async (error) => {
    console.error("Stash couldn't rename the Drive copy:", error);
    await updateItem(item.id, { driveFailed: true });
  });
}

async function uploadItem(match, makeBlob) {
  const { driveEnabled } = await chrome.storage.local.get({ driveEnabled: false });
  if (!driveEnabled) return;

  const item = await waitUntilSaved(match);
  if (!item) return;

  try {
    if (!item.done) throw new Error("The file didn't finish saving in time");

    // Get the contents first, so a failure here doesn't leave an empty file in Drive.
    const blob = await makeBlob(item);

    if (item.driveFileId) {
      await uploadContents(item.driveFileId, blob);
      await updateItem(item.id, { driveFailed: false });
      return;
    }

    const projectFolder = await getProjectFolder(item.folder);
    const file = await createDriveFile({ name: item.fileName, parents: [projectFolder] });
    await uploadContents(file.id, blob);
    await updateItem(item.id, { driveFileId: file.id, driveLink: file.webViewLink, driveFailed: false });
  } catch (error) {
    // The copy on this computer is safe. The Saved items page shows the problem.
    await updateItem(item.id, { driveFailed: true });
    throw error;
  }
}

async function fetchImage(url) {
  // "include" sends your cookies for that site, so images behind a login can work.
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error(`The image's website answered ${response.status}`);

  // Some sites send an error or login page instead of the image.
  const blob = await response.blob();
  if (blob.type.startsWith("text/html")) throw new Error("The website sent a page, not an image");
  return blob;
}

// Waits up to 10 seconds for the local file to finish, so we know its final name.
async function waitUntilSaved(match) {
  for (let i = 0; i < 40; i++) {
    const item = await findItem(match);
    if (!item || item.done) return item;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return findItem(match);
}

// ---------- Google Drive requests ----------

async function driveRequest(url, options = {}, canRetry = true) {
  // The token proves to Google that you allowed Stash to use your Drive.
  const { token } = await chrome.identity.getAuthToken({ interactive: false });
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });

  // 401 means the token expired. Forget it, then try once more with a new one.
  if (response.status === 401 && canRetry) {
    await chrome.identity.removeCachedAuthToken({ token });
    return driveRequest(url, options, false);
  }
  if (!response.ok) throw new Error(`Drive answered ${response.status}: ${await response.text()}`);
  return response;
}

async function driveFetch(url, options) {
  const response = await driveRequest(url, options);
  return response.json();
}

async function downloadFromDrive(fileId) {
  const response = await driveRequest(`${DRIVE_FILES_URL}/${fileId}?alt=media`);
  return response.blob();
}

function createDriveFile(details) {
  return driveFetch(`${DRIVE_FILES_URL}?fields=id,webViewLink`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(details),
  });
}

function uploadContents(fileId, blob) {
  return driveFetch(`${DRIVE_UPLOAD_URL}/${fileId}?uploadType=media`, {
    method: "PATCH",
    headers: { "Content-Type": blob.type || "application/octet-stream" },
    body: blob,
  });
}

// Returns the id of a file or folder in Drive, or undefined if there isn't one.
// Stash can only see things it created, so it won't find your other Drive files.
async function findInDrive(name, parentId) {
  const safeName = name.replace(/['\\]/g, "\\$&"); // A quote would end the search text early.
  const query = `name = '${safeName}' and '${parentId}' in parents and trashed = false`;
  const { files } = await driveFetch(`${DRIVE_FILES_URL}?fields=files(id)&q=${encodeURIComponent(query)}`);
  return files[0]?.id;
}

async function getDriveFolder(name, parentId) {
  const existingId = await findInDrive(name, parentId);
  if (existingId) return existingId;

  const folder = await createDriveFile({ name, parents: [parentId], mimeType: DRIVE_FOLDER_TYPE });
  return folder.id;
}

// Returns the id of Stash/<folder> in Drive, and makes sure it's bookmarked.
async function getProjectFolder(folder) {
  const stashId = await getDriveFolder("Stash", "root");
  const projectId = await getDriveFolder(folder, stashId);
  await bookmarkProject(folder, DRIVE_FOLDER_PAGE + projectId);
  return projectId;
}

// ---------- Bookmarks ----------

// Keeps one bookmark per project, inside a "Stash" bookmark folder. Chrome puts
// new bookmark folders in "Other bookmarks".
async function bookmarkProject(folder, url) {
  try {
    const matches = await chrome.bookmarks.search({ title: "Stash" });
    const stash = matches.find((node) => !node.url) || (await chrome.bookmarks.create({ title: "Stash" }));

    const children = await chrome.bookmarks.getChildren(stash.id);
    const bookmark = children.find((node) => node.url && node.title === folder);

    if (!bookmark) await chrome.bookmarks.create({ parentId: stash.id, title: folder, url });
    // The link changes if you delete the Drive folder and Stash makes a new one.
    else if (bookmark.url !== url) await chrome.bookmarks.update(bookmark.id, { url });
  } catch (error) {
    // The upload worked, so a missing bookmark shouldn't mark it as failed.
    console.error("Stash couldn't add a bookmark:", error);
  }
}
