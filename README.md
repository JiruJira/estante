# Estante

Estante is a personal library and reader for books and fanfiction. Import your own files, organize your shelves, and pick up where you left off. It runs in your browser and can be installed as a Progressive Web App (PWA).

[Open Estante](https://jirujira.github.io/estante/)

## Features

- Separate shelves for books and fanfiction, with search, filters, custom covers, and reading progress.
- Support for PDF, EPUB, DOCX, and HTML. Recognized AO3 exports go to the fanfiction shelf.
- Vertical scrolling and horizontal paging, chapter navigation, bookmarks, and search within a work.
- Adjustable typeface and text size for reflowable formats, plus Light, Sepia, Neon, and Dark themes.
- Pop-up references for supported internal links, including Word notes and AO3 end notes.

## Install and read offline

On Android, open the hosted Estante site in Chrome and use **Install app** or **Add to Home screen** from the browser menu. On iPhone or iPad, open it in Safari, choose **Share → Add to Home Screen**, and turn on **Open as Web App** if shown.

Open Estante online once before using it offline. Imported works, progress, and bookmarks are stored on the device. Guest libraries stay on the device. Account libraries sync files, work details, bookmarks, and reading progress through Supabase. In Settings, use **Bring local library into account** to copy existing guest works. Use **Manage works** to choose which works to keep offline.

## Account setup and recovery

Set the Supabase Auth **Site URL** to `https://jirujira.github.io/estante/` and allow both that URL and `https://jirujira.github.io/estante/?recover=1` as redirect URLs. Keep email confirmation enabled and configure an SMTP sender that can deliver confirmation emails to readers outside the project team.

**Forgot password?** opens the reader’s mail app with a message addressed to `estantearchive.support@proton.me`. The request arrives when the reader sends that message. Verify the registered address before sending a recovery link. On a trusted computer, the operator can generate a link with `pwsh -File tools/New-RecoveryLink.ps1 -Email reader@example.com`. Enter the administrative key only at the hidden prompt. Send the resulting link privately to the email registered to the account. Estante opens the password reset form after Supabase verifies the link.

Before deploying, verify signup and email delivery, the complete password recovery flow, and account isolation and sync with two accounts and separate browser profiles.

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
