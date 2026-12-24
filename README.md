# Stash
A Chrome extension that saves text, screenshots and files into one project folder.

Pick a folder and press Start. Until you press Stop or close Chrome, what you save goes to `Downloads/Stash/<folder>/`, and Stash remembers which page it came from.

## Features
- Save selected text or an image from the right-click menu
- Drag over part of a page to save it as a screenshot, from the popup, the right-click menu or a keyboard shortcut
- Send normal downloads to the project folder automatically
- Save a link to the current page
- Add a comment to anything you save
- See a folder's saved items and open their source pages
- Optionally copy text, screenshots, images and `notes.md` to Google Drive, with a bookmark to each project's Drive folder
- Search a folder's saved items, and click a thumbnail to open the file
- Rename or delete saved items, and delete folders, with Undo
- Export a folder's sources and comments to `notes.md`

## Install
1. Download or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose this folder.

## Shortcuts
| Action | Mac | Windows |
|---|---|---|
| Save screenshot | Option+Shift+S | Alt+Shift+S |
| Save screenshot with comment | Option+Shift+C | Alt+Shift+C |

Drag to select an area, press Enter for the whole visible page, or Esc to cancel. On pages where Chrome blocks the selection screen, a picture of the page opens in a temporary tab to select from.

If a shortcut does nothing while Stash is ON, set it at `chrome://extensions/shortcuts`.

## Permissions
| Permission | Why Stash needs it |
|---|---|
| `storage` | Remember folders, saved items and comments |
| `contextMenus` | Add the right-click options |
| `downloads` | Save files into the project folder |
| `downloads.open` | Open a file when you click its thumbnail |
| `activeTab` | Capture or save the current page when you ask |
| `scripting` | Show the comment box on the page |
| `identity` | Sign in to Google, only if you turn on Drive |
| `bookmarks` | Optional. Bookmark each project's Drive folder |
| Access to all websites | Optional. Fetch the images you save, so they can be copied to Drive |

Stash has no server. Your files and comments stay on your computer unless you turn on Google Drive.

## Google Drive setup (optional)
1. In the [Google Cloud Console](https://console.cloud.google.com), create a project and enable the **Google Drive API**.
2. Set up the OAuth consent screen as **External**, and add your own Google account as a **test user**.
3. Create an OAuth client ID of type **Chrome Extension**. For the item ID, use Stash's ID from `chrome://extensions`.
4. In `manifest.json`, replace `YOUR_CLIENT_ID.apps.googleusercontent.com` with your client ID.
5. Reload Stash, then click **Google Drive** in the popup and turn it on.

Moving this folder or loading it on another computer can change Stash's ID, which means updating the client ID's item ID too.

## Known limits
- Saved text may lose its line breaks on pages that don't let Stash read the selection.
- Deleting an item can also delete its file, if you tick the box and the file is still in Chrome's download history. Deleting a folder leaves its files on your computer. Drive copies always stay.
- Screenshots cover only the visible part of the page.
- Some sites hide the page a download came from, so its source may be less exact.
- Renaming an item changes its name in Stash, `notes.md` and Drive, but not the file on your computer.
- Renaming or deleting a file in Finder doesn't update the saved items list.
- The comment box can't open on some pages, such as `chrome://` pages. The file is still saved, and you can add a comment from **View saved items**.
- Removing the extension deletes its list and comments. Export your notes first.
- Normal downloads aren't copied to Google Drive, and some websites may block the image copy.
- Changing a comment on saved text replaces its `.txt` file, including any edits you made to it.
- Exporting again replaces the folder's existing `notes.md`.
