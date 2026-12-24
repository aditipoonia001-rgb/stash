// Makes the small preview pictures for the Saved items page. background.js loads
// this file. Storing a small copy means the list doesn't need the original file.

const THUMBNAIL_WIDTH = 240; // Twice the size it's shown at, so it looks sharp.
const THUMBNAIL_HEIGHT = 160;

// Shrinks an image to fit the thumbnail, keeping its shape so nothing is cut off.
// Returns it as a data: URL, which can be kept in storage.local.
async function makeThumbnail(blob) {
  const image = await createImageBitmap(blob);
  // The 1 stops small images from being stretched bigger.
  const scale = Math.min(THUMBNAIL_WIDTH / image.width, THUMBNAIL_HEIGHT / image.height, 1);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  // Service workers have no page, so they draw on an OffscreenCanvas.
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d").drawImage(image, 0, 0, width, height);
  image.close();

  return blobToDataUrl(await canvas.convertToBlob({ type: "image/webp", quality: 0.75 }));
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// ---------- Previews for older items ----------

// Items saved before thumbnails existed don't have one. The Saved items page
// asks for this when it opens, and shows each preview as soon as it's found.
async function addMissingThumbnails(folder) {
  const { savedItems } = await chrome.storage.local.get({ savedItems: [] });
  const types = ["image", "screenshot", "page"];
  const items = savedItems.filter(
    (item) => item.folder === folder && item.done && !item.thumbnail && types.includes(item.type)
  );

  for (const item of items) {
    const thumbnail = await findThumbnail(item);
    if (thumbnail) await updateItem(item.id, { thumbnail });
  }
}

// Tries each place that might still have the picture, and stops at the first that works.
async function findThumbnail(item) {
  const attempts =
    item.type === "page"
      ? [() => getPageImage(item.sourceUrl)]
      : [() => getDriveCopy(item), async () => fetchImage(await findImageUrl(item))];

  for (const getBlob of attempts) {
    try {
      return await makeThumbnail(await getBlob());
    } catch {
      // Not available there, so try the next one.
    }
  }

  // The website may block copying but still allow showing the image directly.
  const imageUrl = item.type === "image" ? await findImageUrl(item).catch(() => "") : "";
  return /^https?:/.test(imageUrl) ? imageUrl : "";
}

function getDriveCopy(item) {
  if (!item.driveFileId) throw new Error("Not in Drive");
  return downloadFromDrive(item.driveFileId);
}

// Chrome's download history remembers the address each file came from.
async function findImageUrl(item) {
  const downloads = await chrome.downloads.search({ query: [item.fileName] });
  const path = `/Stash/${item.folder}/${item.fileName}`;
  const download = downloads.find(({ filename }) => filename.replaceAll("\\", "/").endsWith(path));
  if (!download) throw new Error("Not in Chrome's download history");
  return download.url;
}

// We can't photograph a page after the fact, but most pages name a preview image
// for apps like WhatsApp to show when you share a link. We use that one.
async function getPageImage(pageUrl) {
  const response = await fetch(pageUrl, { signal: AbortSignal.timeout(10000) });
  const html = await response.text();
  const tag = html.match(/<meta\b[^>]*>/gi)?.find((meta) => /["'](og|twitter):image["']/i.test(meta));
  const link = tag?.match(/\bcontent\s*=\s*(["'])(.*?)\1/i)?.[2];
  if (!link) throw new Error("This page has no preview image");
  return fetchImage(new URL(link.replaceAll("&amp;", "&"), response.url || pageUrl).href);
}
