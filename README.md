# Stash
A Chrome extension that saves text, screenshots and files into one project folder.

Pick a folder and press Start. Until you press Stop or close Chrome, what you save goes to `Downloads/Stash/<folder>/`, and Stash remembers which page it came from.

## Why I built it
As a college student, I'd start preparing for every exam the same way: hunting for resources scattered across different websites and Google Drive links, for every single subject. I built Stash to keep everything for a subject in one place, so I can spend that time studying instead of searching. It's just as handy for research work, because everything you save stays linked to where you found it.

## Screenshots

**The popup:** choose a folder, start saving and take screenshots.

<img src="images/popup.png" alt="Stash popup while saving to a folder, with buttons for saving the page, viewing items, exporting notes, Drive and screenshots" width="320">

**Saved items:** everything in a folder, with previews, comments and links to the source.

<img src="images/saved-items.png" alt="Saved items page showing a search bar and a list of saved screenshots, pages and images" width="800">

## Features

### Project folders
- Create a folder for each project or subject.
- Choose one and press **Start saving**. The Stash icon shows a green **ON** badge.
- Press **Stop** when you're done. Closing Chrome also stops it.

### Saving things
- **Text:** select it, right-click and choose **Save text**. It's saved as a `.txt` file.
- **Images:** right-click an image and choose **Save image**.
- **Screenshots:** drag over the part of the page you want.
- **Downloads:** anything you download while Stash is ON goes into the project folder automatically.
- **Pages:** click **Save this page** in the popup to keep a link to it. Saving the same page again updates it instead of adding a copy.

### Comments
- Choose a **with comment** option when you save text, an image or a screenshot.
- The comment box opens on the page you're on, so you don't lose your place.
- Add, change or remove a comment later from **View saved items**.
- Comments on saved text are also written inside its `.txt` file.

### Saved items page
- **Preview:** items show a small picture, the first lines of text or the file type.
- **Open:** click a thumbnail to open the file or page.
- **Source:** click **Open source** to go back to where you found it.
- **Search:** find items by name, comment, saved text, link or type.
- **Edit:** click a name or comment to change it.
- **Delete:** remove an item or a whole folder from Stash. You can also choose to delete an item's file from your computer.
- **Undo:** bring back what you just deleted from the list, for up to 8 seconds. A file deleted from your computer can't be brought back.

### Notes
- Click **Export notes** to make a `notes.md` file with the folder's sources and comments.

### Google Drive (optional)
- It's off until you turn it on and sign in.
- New text, screenshots, images and `notes.md` are copied to a Stash folder in your Drive.
- Each project gets one bookmark that opens its Drive folder.

### Design
- Glass-style look, with light and dark modes that follow your computer's setting.

## How to use it
1. Click the Stash icon and create a folder, such as `DBMS notes`.
2. Press **Start saving**.
3. Browse and save what you need.
4. Click **View saved items** to see everything in that folder.
5. Click **Export notes** if you want a summary file, then press **Stop**.

Your files are in `Downloads/Stash/<folder>/`.

## Install
1. Download or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose this folder.
4. Refresh any tabs that were already open.

## Taking screenshots
You can start one from the popup, the right-click menu or a shortcut:

| Action | Mac | Windows |
|---|---|---|
| Save screenshot | Option+Shift+S | Alt+Shift+S |
| Save screenshot with comment | Option+Shift+C | Alt+Shift+C |

- **Drag** to select an area. It saves when you let go.
- Press **Enter** to save everything visible.
- Press **Esc** to cancel.

Good to know:
- If the icon shows **OFF**, press **Start saving** first.
- If a shortcut does nothing, set it at `chrome://extensions/shortcuts`.
- Some pages block the selection screen. Stash then opens a picture of the page in a temporary tab, and you select from that.

## Permissions
| Permission | Why Stash needs it |
|---|---|
| `storage` | Remember folders, saved items and comments |
| `unlimitedStorage` | Keep saving after the list passes Chrome's normal 10 MB limit |
| `contextMenus` | Add the right-click options |
| `downloads` | Save files into the project folder |
| `downloads.open` | Open a file when you click its thumbnail |
| `activeTab` | Capture or save the current page when you ask |
| `scripting` | Read selected text, and show the comment box and screenshot selection on the page |
| `identity` | Sign in to Google, only if you turn on Drive |
| `bookmarks` | Optional. Bookmark each project's Drive folder |
| Access to all websites | Optional. Fetch the images you save, so they can be copied to Drive |

Stash has no server. Your files and comments stay on your computer unless you turn on Google Drive.

Read the full [privacy policy](https://aditipoonia001-rgb.github.io/stash/privacy.html).

## Google Drive (optional)
You don't need to set anything up. Click **Connect Drive** in the popup, turn it on and sign in with Google.

- Stash can only see the files it creates in your Drive, not the rest of it.
- Stash works fully without Drive. It's only for keeping an online copy.

**Making your own version of Stash?** Use your own Google client: create one of type **Chrome Extension** in the [Google Cloud Console](https://console.cloud.google.com) with the Google Drive API enabled, then replace `key` and `client_id` in `manifest.json` with your own.

## Project files
Stash uses plain JavaScript, HTML and CSS, with no frameworks.

| File or folder | What it does |
|---|---|
| `manifest.json` | Tells Chrome about Stash: its permissions, shortcuts and files |
| `background.js` | Does the saving, naming and record keeping |
| `popup/` | The window that opens from the Stash icon |
| `saved/` | The Saved items page and its thumbnails |
| `screenshot/` | Selecting and cropping screenshots |
| `comment/` | The comment box shown on pages |
| `drive/` | Google Drive uploads and settings |
| `style/`, `icons/` | Shared design and icons |
| `images/` | Pictures for this README |

## Known limits
- Saved text may lose its line breaks on pages that don't let Stash read the selection.
- Deleting an item can also delete its file, if you tick the box and the file is still in Chrome's download history. Deleting a folder leaves its files on your computer. Drive copies always stay.
- Screenshots cover only the visible part of the page.
- Some sites hide the page a download came from, so its source may be less exact.
- Renaming an item changes its name in Stash, `notes.md` and Drive, but not the file on your computer.
- Renaming or deleting a file in Finder doesn't update the saved items list.
- The comment box can't open on some pages. Your file is still saved, and you can add a comment from **View saved items**.
- Removing the extension deletes its list and comments. Export your notes first.
- Normal downloads aren't copied to Google Drive, and some websites may block the image copy.
- Changing a comment on saved text replaces its `.txt` file, including any edits you made to it.
- Exporting again replaces the folder's existing `notes.md`.
