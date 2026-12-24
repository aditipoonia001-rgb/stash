// Cuts the chosen area out of a screenshot. background.js loads this file.
//
// "area" is { x, y, width, height, pageWidth }, measured in the page's own
// pixels. Screenshots on sharp screens have more pixels than that (often twice
// as many), so we work out the difference and scale the area up to match.
async function cropImage(blob, area) {
  const image = await createImageBitmap(blob);
  const scale = image.width / area.pageWidth;
  const width = Math.max(1, Math.round(area.width * scale));
  const height = Math.max(1, Math.round(area.height * scale));

  const canvas = new OffscreenCanvas(width, height);
  canvas
    .getContext("2d")
    .drawImage(image, Math.round(area.x * scale), Math.round(area.y * scale), width, height, 0, 0, width, height);
  image.close();
  return canvas.convertToBlob({ type: "image/png" });
}
