// This is a full page, not part of the popup, because Chrome closes the popup
// when the permission or sign-in window opens.

const statusText = document.getElementById("status");
const toggleButton = document.getElementById("toggle-button");
const message = document.getElementById("message");

const DRIVE_PERMISSIONS = {
  permissions: ["bookmarks"],
  // Images can come from any website, so Stash needs access to all of them to
  // fetch a copy for Drive. This also covers Google's own Drive address.
  origins: ["http://*/*", "https://*/*"],
};

const isSetUp = !chrome.runtime.getManifest().oauth2.client_id.startsWith("YOUR_CLIENT_ID");
let driveEnabled = false;

async function render() {
  ({ driveEnabled } = await chrome.storage.local.get({ driveEnabled: false }));
  statusText.textContent = driveEnabled ? "On" : "Off";
  toggleButton.textContent = driveEnabled ? "Turn off" : "Turn on and sign in";
  toggleButton.classList.toggle("dark", !driveEnabled);
  toggleButton.disabled = !isSetUp;
  if (!isSetUp) message.textContent = "Add your Google client ID to manifest.json first. The steps are in README.md.";
}

async function turnOn() {
  // Chrome only shows this prompt straight after a click, so it must come first.
  const allowed = await chrome.permissions.request(DRIVE_PERMISSIONS);
  if (!allowed) throw new Error("Stash needs that permission to use Drive.");

  await chrome.identity.getAuthToken({ interactive: true }); // Opens Google sign-in.
  await chrome.storage.local.set({ driveEnabled: true });
}

async function turnOff() {
  await chrome.storage.local.set({ driveEnabled: false });
  await chrome.permissions.remove(DRIVE_PERMISSIONS);
}

toggleButton.addEventListener("click", async () => {
  message.textContent = "";
  try {
    await (driveEnabled ? turnOff() : turnOn());
  } catch (error) {
    message.textContent = `That didn't work: ${error.message}`;
  }
  await render();
});

render();
