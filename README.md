# Estante

Estante is a personal library and reader for books and fanfiction. Import your own files, organize your shelves, and pick up where you left off. It runs in your browser and can be installed as a Progressive Web App (PWA).
[Open Estante](https://jirujira.github.io/estante/)

## Features

- Separate shelves for books and fanfiction, with search, filters, custom covers, and reading progress.
- Support for PDF, EPUB, and DOCX, plus AO3 HTML downloads on the fanfiction shelf.
- Vertical scrolling and horizontal paging, chapter navigation, bookmarks, and search within a work.
- Adjustable typeface and text size for reflowable formats, plus Light, Sepia, Neon, and Dark themes.
- Pop-up references for supported internal links, including Word notes and AO3 end notes.

## Install and read offline

On Android, open the hosted Estante site in Chrome and use **Install app** or **Add to Home screen** from the browser menu. On iPhone or iPad, open it in Safari, choose **Share → Add to Home Screen**, and turn on **Open as Web App** if shown.

Open Estante online once before using it offline. Imported works, progress, and bookmarks are stored on the device. This release keeps a separate library on each device. Account-based sync is planned.

## Run locally

From this directory, start a local web server:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Then open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) in your browser.

## Deploy to GitHub Pages

Copy the contents of this directory to the root of the release repository, including `.nojekyll`. In Settings → Pages, select **Deploy from a branch**, then **main** and **/ (root)**. Relative URLs support hosting at a repository subpath. Keep the same URL across releases to retain the same local library.

When changing cached assets, increment the cache version in `sw.js`. The new version takes over after closing the old app tabs. The service worker only caches the app shell. Imported books and progress are stored independently in IndexedDB.

## Credits

- Estante by [JiruJira](https://github.com/JiruJira).
- Pavot Regular is used with the creator's permission. See [Pavot-notice.txt](Pavot-notice.txt).
- See the [Varela Round license](assets/VarelaRound-OFL.txt) and the [PDF.js license](vendor/LICENSE).
