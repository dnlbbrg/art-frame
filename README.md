<p align="center"><img width="96" alt="Art Frame Studio icon: a picture frame with a mountain landscape and a row of six colour swatches" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/icon.png"></p>

<h1 align="center">Art Frame Studio</h1>

<p align="center"><strong>Your SwitchBot AI Art Frames, run from Home Assistant.</strong><br>A picture library, a wall that shows where each frame hangs, slideshows, sleep times and a battery forecast, with entities and actions for your automations.</p>

<p align="center">
<a href="https://github.com/dnlbbrg/art-frame/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/dnlbbrg/art-frame?style=flat-square"></a>
<a href="https://github.com/dnlbbrg/art-frame/actions/workflows/validate.yml"><img alt="Validate" src="https://img.shields.io/github/actions/workflow/status/dnlbbrg/art-frame/validate.yml?branch=main&style=flat-square&label=validate"></a>
<a href="#install"><img alt="Marketplace and HACS: custom repository" src="https://img.shields.io/badge/Marketplace%20%C2%B7%20HACS-custom-41BDF5?style=flat-square"></a>
<img alt="Home Assistant 2026.12 or newer" src="https://img.shields.io/badge/Home%20Assistant-2026.12%2B-41BDF5?style=flat-square">
<a href="LICENSE"><img alt="Apache 2.0 license" src="https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square"></a>
<img alt="Languages: German and English" src="https://img.shields.io/badge/languages-DE%20%C2%B7%20EN-555?style=flat-square">
<a href="https://www.youtube.com/watch?v=YG9j3th_D0k"><img alt="Video on YouTube, German, 26:42" src="https://img.shields.io/badge/video-German%20%C2%B7%2026%3A42-FF0000?style=flat-square&logo=youtube&logoColor=white"></a>
<a href="https://ko-fi.com/allesautomatisch"><img alt="Support on Ko-fi" src="https://img.shields.io/badge/Ko--fi-support-FF5E5B?style=flat-square&logo=kofi&logoColor=white"></a>
<a href="https://www.youtube.com/@alles-automatisch/join"><img alt="Join the YouTube channel" src="https://img.shields.io/badge/YouTube-join-FF0000?style=flat-square&logo=youtube&logoColor=white"></a>
</p>

<p align="center"><img width="900" alt="The wall view: four frames of different sizes and orientations hanging at real size on a living room wall, the library strip underneath and a Send button" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/wall.png"></p>

<p align="center"><sub><a href="#why-art-frame-studio">Why</a> · <a href="#screenshots">Screenshots</a> · <a href="#videos">Videos</a> · <a href="#install">Install</a> · <a href="#quick-start">Quick start</a> · <a href="#setup">Setup</a> · <a href="#troubleshooting">Troubleshooting</a> · <a href="#wall-and-frames">Wall</a> · <a href="#library">Library</a> · <a href="#image-studio">Image studio</a> · <a href="#slideshows-and-sleep-times">Slideshows</a> · <a href="#automations">Automations</a> · <a href="#entities">Entities</a> · <a href="#actions-reference">Actions</a> · <a href="#data-and-privacy">Privacy</a> · <a href="#what-is-checked-and-how">Checks</a> · <a href="#honest-limits">Limits</a> · <a href="#uninstall">Uninstall</a> · <a href="#support-the-project">Support</a></sub></p>

## Why Art Frame Studio

Art Frame Studio is a Home Assistant integration for the SwitchBot AI Art Frame (first generation) and the AI Art Frame 2. The SwitchBot app shows one frame at a time; this puts every frame of the house, its pictures and its timing in one place in Home Assistant.

- **One library for all frames.** Upload once, group pictures in albums, send them to any frame. Every picture is stored once on your server, in your Home Assistant backups.
- **A wall instead of a list.** Pick a supplied background or a photo of your own wall, drag the frames to where they hang and see what each one shows right now.
- **An image studio.** Crop, straighten, correct perspective, rotate and flip, adjust light and colour and add a mat. The original stays untouched; each frame gets a variant for its orientation.
- **You choose what each frame shows.** One picture that stays, or a shuffled or ordered change through albums, the whole library or the pictures already on the frame.
- **Slideshows and sleep times.** Change pictures on an interval or in time windows, let frames sleep at night or while you are away, and keep inside your daily share of SwitchBot requests.
- **Built for automations.** Entities for every frame, twelve actions, four events and a device trigger for a battery that runs out soon.
- **German and English.** The panel and the setup follow the language of Home Assistant.

## Screenshots

All screenshots show the English interface. They are rendered from the panel's lab build with mock data, never from a real home: the frame, room and album names come from the demo data (some of them are German words), and the pictures are the demo photographs in [`frontend/lab/demo`](frontend/lab/demo/CREDITS.md), taken by the maintainer and published on Unsplash. The script is [`frontend/lab/readme-shots.mjs`](frontend/lab/readme-shots.mjs); the commands are under [Development](#development).

**Wall.** Frames drawn at their real size on a picture of your wall, in light and dark.

<table align="center"><tr>
<td align="center" valign="top"><img width="440" alt="The wall view in the light theme with four frames at real size on a living room wall" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/wall.png"><br><sub>Wall, light</sub></td>
<td align="center" valign="top"><img width="440" alt="The wall view in the dark theme" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/wall-dark.png"><br><sub>Wall, dark</sub></td>
</tr></table>

**Frames.** The list of frames with their picture, state and battery, and one frame in detail.

<table align="center"><tr>
<td align="center" valign="top"><img width="440" alt="The frames page: four frames with their picture, next change and battery forecast, and the library on the right" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/frames.png"><br><sub>Frames</sub></td>
<td align="center" valign="top"><img width="440" alt="The detail page of one frame: its picture in a frame, state, battery, the Slideshow section and the pictures on the frame" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/frame-detail.png"><br><sub>A frame in detail</sub></td>
</tr></table>

**What a frame shows.** The Slideshow section says in one sentence what a frame displays and why. Change opens the editor: the mode (Off, Shuffled, In order) and the source (Albums, Whole library or Pictures on the frame).

<p align="center"><img width="720" alt="The detail page of a frame with the Slideshow on Sofa panel open on the right: the modes Off, Shuffled and In order, and the source Albums with a list of albums" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/frame-shows.png"><br><sub>The slideshow editor on a frame</sub></p>

**Library and image studio.**

<table align="center"><tr>
<td align="center" valign="top"><img width="440" alt="The library: albums and sources on the left, a grid of pictures on the right, a search field and filters" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/library.png"><br><sub>Library</sub></td>
<td align="center" valign="top"><img width="440" alt="The image studio with a portrait picture, the crop tool and rulers in centimetres" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/image-studio.png"><br><sub>Image studio, crop</sub></td>
</tr></table>

**Slideshows and sleep times.**

<p align="center"><img width="720" alt="The slideshows page: a day line per frame with the night rest, the skipped changes per week, and the list of slideshows" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/slideshows.png"><br><sub>Today's day line per frame, sleep times and slideshows</sub></p>

## Videos

The Alles Automatisch YouTube channel shows Art Frame Studio from installation to automations, and tested the SwitchBot AI Art Frame itself before. The videos are in German. Every step of Art Frame Studio is also written up in the German guide, [alles-automatisch.de/lernen/art-frame-studio](https://alles-automatisch.de/lernen/art-frame-studio), with the same sections as this README.

<p align="center"><a href="https://www.youtube.com/watch?v=YG9j3th_D0k"><img width="760" alt="Video on YouTube, 26:42, German: E-Ink Bilderrahmen automatisch: SwitchBot Art Frame in Home Assistant" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/video-art-frame-studio.webp"></a><br><sub><b>Art Frame Studio in Home Assistant</b>: your own pictures on both frame generations, automatically · <a href="https://www.youtube.com/watch?v=YG9j3th_D0k">watch on YouTube</a> · <a href="https://alles-automatisch.de/videos/switchbot-art-frame-studio">written guide</a></sub></p>

<p align="center"><a href="https://www.youtube.com/watch?v=rNkDUXucO5I"><img width="480" alt="Video on YouTube, 13:43, German: SwitchBot KI Art Frame im Test: E-Ink Bilderrahmen mit Home Assistant" src="https://raw.githubusercontent.com/dnlbbrg/art-frame/main/docs/images/video-art-frame-test.webp"></a><br><sub><b>The SwitchBot AI Art Frame in a hands-on test</b>: the e-ink frame and its AI pictures · <a href="https://www.youtube.com/watch?v=rNkDUXucO5I">watch on YouTube</a> · <a href="https://alles-automatisch.de/videos/switchbot-ki-art-frame-test">written guide</a></sub></p>

## Install

Art Frame Studio is a custom integration that is not in the default catalog yet. Add it from its GitHub link as a custom repository. Home Assistant 2026.12.0 or newer is required (`hacs.json`).

### Marketplace (Home Assistant 2026.12 and newer)

In Home Assistant 2026.12 the Marketplace replaced HACS.

1. Open **Settings**, then **Marketplace**. On the first visit, accept the risks and choose **Continue**.
2. Choose **Add from link**, enter `https://github.com/dnlbbrg/art-frame` and choose **Add**. If a **Type** field appears, pick **Integration**.
3. Open **Art Frame Studio**, choose **Install**, then restart Home Assistant.

The button below opens the repository in the Marketplace of your Home Assistant:

[![Open the repository in the Marketplace of your Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=dnlbbrg&repository=art-frame&category=integration)

### HACS (custom repository)

For a Home Assistant that still runs HACS.

1. Open HACS, then the three dots at the top right, then **Custom repositories**.
2. Add `https://github.com/dnlbbrg/art-frame` with the type **Integration**.
3. Search for **Art Frame Studio**, choose **Download** and restart Home Assistant.

[![Open the repository in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=dnlbbrg&repository=art-frame&category=integration)

### Manual

Download the source of the [latest release](https://github.com/dnlbbrg/art-frame/releases/latest), copy the folder `custom_components/artframe_studio` into `/config/custom_components/` and restart Home Assistant.

## Quick start

1. Go to **Settings**, **Devices and services**, **Add integration** and pick **Art Frame Studio**.
2. Paste the token and secret from the SwitchBot app (see [Step 2](#step-2-get-token-and-secret-from-the-switchbot-app)). Optionally connect your SwitchBot app account for albums on the frames.
3. Open **Art Frames** in the sidebar and walk through the four setup chapters: frames, walls, a first image and automation.

The integration allows one entry, and the panel is one page for everything. Setup in detail follows.

## Setup

### Step 1: Install Art Frame Studio

[Install](#install) Art Frame Studio from the Marketplace or HACS and restart Home Assistant. Then go to Settings, Devices and services, Add integration and pick Art Frame Studio.

### Step 2: Get token and secret from the SwitchBot app

Open the SwitchBot app (version 6.24 or newer), tap Profile, then Settings and About. Tap App version quickly 5 to 15 times until Developer options appear. Open them, copy token and secret and paste both into the setup form. SwitchBot also has a [support article with pictures](https://support.switch-bot.com/hc/articles/12822710195351).

### Daily share of requests

Your SwitchBot account allows 10 000 cloud requests a day for all integrations and the app together. Under Advanced you set how many of them Art Frame Studio may use: between 1 000 and 9 500, 5 000 by default. You can change it later in the options of the integration.

### Step 3: Frames found

After token and secret are checked, the setup lists every AI Art Frame the cloud reports. Each one becomes a device in Home Assistant with its own entities. Other SwitchBot devices on the account are named but left alone.

### No frame found

The sign-in worked but the cloud reports no AI Art Frame. Check in the SwitchBot app that the frame is added to the same account and is online, then search again. You can also finish without a frame: frames added later appear after the integration is reloaded.

### Step 4: What the app account unlocks

The cloud API has no album access. With your SwitchBot app account (email and password) Art Frame Studio can show the album on each frame with thumbnails, save a copy of a picture before it makes room on a full frame, and copy the pictures that are already on your frames into the library. The password is used only to sign in and is not stored.

### Without an app account

Everything else works without it: library, sending, slideshows, sleep times, wall and battery forecast. Without an app account the album on the frame stays hidden, nothing is ever deleted on a frame, and a full frame refuses new pictures until you make room in the SwitchBot app.

### Two-factor sign-in

App accounts that sign in with a confirmation code cannot be connected. Leave both fields empty and continue without an app account.

### Step 5: First run in the panel

After setup, Art Frames appears in the sidebar. The first visit walks you through four chapters: frames, walls, a first image and automation. Every "Learn more" link in the panel sits right after the sentence it explains and opens the matching section of this README. The views share one page edge, so the wall picture uses the full width.

### Name and orient the frames

Give each frame a name, tell the panel whether it hangs in portrait or landscape and pick its size and frame colour, so the wall and the image studio draw it true to life.

### Create walls

A wall is a picture of a place with your frames on it. Pick a supplied background or upload a photo of your own wall, then drag the frames to where they hang.

### The first image

Pick a picture from the library or upload one and send it to a frame. The panel follows the job until the frame shows it.

### The first slideshow

The last chapter offers a first slideshow for your frames and shows the actions you can use in automations.

### Change or disconnect the app account

In the options of the integration you can connect a different app account or disconnect it. After disconnecting, albums and the backup before making room are off. The pictures on the frames stay as they are.

### Renew token and secret

SwitchBot creates a new token when you sign out and in again in the SwitchBot app. Home Assistant then asks you to re-authenticate: copy the new token and secret from the developer options. Library, walls and slideshows are kept.

### Sign in to the app account again

When the stored app sign-in stops working, a repair asks for the password once. Until then the albums on your frames and the backup before making room are missing.

### Who may do what: admins and other users

Every Home Assistant user can open the panel, look at frames, walls and activity and send pictures. Setting up, changing slideshows, sleep times, walls and frame settings, uploading and the options of the integration are for admins.

### Remove Art Frame Studio

Remove the integration under Settings, Devices and services. The library under /config/artframe_studio is kept on purpose; a repair tells you where it is so you can delete the folder if you no longer need it.

## Troubleshooting

### Token or secret is not accepted

Copy both again from the SwitchBot app: Profile, Settings, About, Developer options. Signing out and in again in the app creates a new token, so an older copy stops working.

### The Home Assistant clock is wrong

The SwitchBot cloud refuses every request with a wrong time. Token and secret are fine. Fix the clock of the Home Assistant host (time sync) and try again.

### SwitchBot cloud not reachable

Home Assistant gets no answer from the cloud. It is usually the internet connection or a short outage at SwitchBot. Try again in a few minutes.

### Daily limit reached during setup

The account has used its 10 000 requests for today. From midnight it works again.

### The cloud reports no frame

The account you signed in with has no AI Art Frame. Check that the frame is added in the SwitchBot app under the same account, then search again.

### The app account cannot be connected

Email or password is not accepted, or the sign-in service of the SwitchBot app does not answer. Check both by signing in to the SwitchBot app, or leave both fields empty to continue without an app account.

### App sign-in expired

SwitchBot no longer accepts the stored app sign-in. The panel shows a banner and Home Assistant a repair. Sign in again through the repair or the options of the integration.

### Something unexpected happened

The details are in the Home Assistant log under custom_components.artframe_studio. Try again; if it keeps happening, download the diagnostics and attach them to an issue.

### Image sent but not shown

A job ends as failed when the frame never got or never showed the picture. The activity row names the reason. Check that the frame is online and has room, then send again.

### Not confirmed

After the upload Art Frame Studio asks the frame what it shows at 10, 20, 30, 45, 60, 90, 120 and 180 seconds. If the reported picture never matches, the job ends as not confirmed. The picture may still have arrived; check the frame.

### Replaced by another image

A newer job for the same frame took the place of this one before it was shown.

### Not delivered after 30 minutes

A job that could not start within 30 minutes, for example because the frame was offline or asleep, expires.

### Frame full or error 402 and 7301

A frame holds ten pictures. To make room, Art Frame Studio deletes the oldest one, but only with a connected app account and only after saving a copy. Without that, the job fails and a repair asks you to connect the app account or delete a picture in the SwitchBot app.

### Picture too large for the frame

Each picture is sent as a variant of 1200×1600 or 1600×1200 pixels of at most 650 KB. If it cannot be compressed below that, the job fails. Simplify the picture or crop it differently.

### Upload on Gen 1 missing from the slideshow

On first generation frames an uploaded picture does not join the frame's own slideshow. Use a slideshow in Art Frame Studio instead.

### Picture upside down or turned

Tell the frame how it hangs: in the frame settings turn on Mounted upside down, or change the orientation in the frame detail.

### Frame is offline

The cloud reports the frame offline. Check the power or battery and the Wi-Fi, then use Check again. Jobs wait up to 30 minutes.

### HEIC is refused

The server does not read HEIC. The panel converts HEIC in the browser where it can, in practice Safari. Other browsers show "This browser cannot convert HEIC. Open the panel in Safari or export the photo as JPEG." Export the picture as JPEG on the phone or set the iPhone camera to Most compatible.

### File too large or too many megapixels

Uploads are limited to 40 MB and 80 megapixels per file. Scale the picture down before uploading.

### No space on the server

Below 5 GB free on the server a repair warns you; below 1 GB Art Frame Studio accepts no new pictures. Empty the trash of the library or free space on the server.

### The library makes backups large

The library lives under /config/artframe_studio and is part of every Home Assistant backup. From 10 GB a repair asks you to check that your backup target has room.

### An image cannot be moved to the trash

Pictures that a slideshow or a frame still uses are protected. Remove them from the album or slideshow first.

### A media source delivers no images

The import only lists image files. Check in the Home Assistant media browser that the source holds pictures and that Home Assistant can read it.

### Pictures from the frames are not saved

Saving the frames' pictures needs a connected app account. It downloads at most 200 pictures a day and retries after 15 minutes when SwitchBot does not answer.

### The library is still there after removal

The library folder is kept when you remove the integration. Delete /config/artframe_studio if you no longer need the pictures.

### Request budget used up

The day's share is used up. Status reads and confirmations stop until midnight; 500 requests stay in reserve for commands. Raise the share in the options of the integration or wait.

### A slideshow cannot be saved

The panel names the reason under the form, for example an interval below the shortest allowed one or an album without pictures.

### A slideshow never changes

The sleep times of its frames cover every window of the slideshow. Shorten a sleep time or change the windows.

### A slideshow is paused

A slideshow pauses while its frames are offline, asleep or the request budget is used up, and continues on its own afterwards.

### Quiet hours now apply to several slideshows

Former per slideshow quiet hours became sleep times for the whole frame, so other slideshows on that frame also stop during that time. Check the sleep times.

### Deprecated quiet hours fields

An automation passes quiet_hours_start or quiet_hours_end to artframe_studio.start_rotation. The fields still work but will be removed. Create a sleep time instead.

### Saved data from a newer version

You went back to an older version of Art Frame Studio after a newer one wrote its saved data. The older version cannot read that data and does not start, so it overwrites nothing. A repair names the file. Install the newer version again, or restore a Home Assistant backup made with the version you run now.

### What the integration cannot do

It cannot change frame settings such as brightness, it cannot read the album without the app account, and it cannot show a picture faster than the frame wakes up and downloads it.

### Notices under Repairs

Art Frame Studio raises these repairs in Home Assistant under Settings, System, Repairs. Each one links to the matching section here.

| Repair | Severity | When it appears | Goes away |
|---|---|---|---|
| A frame is full | Warning | A frame refused an upload because its album holds ten pictures. | After the next picture was shown on that frame. |
| App account sign in failed | Warning, fixable | SwitchBot no longer accepts the saved app sign-in. The repair asks for the password once. | After a successful sign in. |
| Home Assistant's clock is off | Error | SwitchBot rejects the signed requests. | After a signed request went through again. |
| Today's request budget is used up | Warning | The day's share is used. | After local midnight. |
| Your library is still here | Warning | You removed the integration; the library folder stays. | When the integration is set up again. |
| Little storage left on the server | Warning | Less than 5 GB are free. | When enough space is free again. |
| The library makes backups large | Warning | The library passed 10 GB. | When it is smaller again. |
| A slideshow never changes the picture | Warning | Sleep times cover every window of an enabled slideshow. | When the slideshow can run again. |
| Sleep times now apply to more than one slideshow | Warning | Former quiet hours became sleep times of the whole frame. Review your slideshows. | Informational, not tied to a state. |
| Quiet hours fields are deprecated | Warning | An automation passes `quiet_hours_start` or `quiet_hours_end`. | Remove the fields from the automation and create a sleep time. |
| Saved data from a newer version | Error | See the next section. | After the newer version runs again. |

## Wall and frames

### The wall

The wall shows your frames on a picture of the place where they hang, with what each one shows right now.

### Places and the overview

Each place is a tab, in one row. Rooms from Home Assistant do not regroup the walls: every wall keeps its own tab.

### Edit the wall

Admins can drag frames, add frames, change the background and undo or redo until they save.

### Scale and real size

The scale says how wide the wall is in metres, so frames are drawn at their real size. Correct it if your photo shows more or less wall.

### Background and your own wall photo

Pick one of the supplied backgrounds or upload a photo of your own wall.

### Send an image from the wall

Tap a frame or use the list of frames under the wall to pick a picture for it.

### Present

Present shows the wall full screen without controls, for a tablet on the wall or a spare screen. Start it with the full screen button in the wall toolbar (on a narrow screen in the page toolbar) or the key F. With several walls, swipe or use the arrow keys to move from one to the next; the controls fade out after a few seconds without input. Esc or F ends it. The panel asks the browser to keep the screen on while it presents, where the browser allows it.

### The frames list

The frames page lists every frame by floor and room with its picture, state and battery.

### What the states mean

Online and offline come from the cloud. Asleep means a sleep time, away or the sleep switch holds the frame. A running job shows its phase.

### Rooms from Home Assistant

Assign each frame device to an area in Home Assistant and the panel groups frames by floor and room.

### A frame in detail

The detail page shows the current picture, notices, the next change, the album, the history, size and orientation, battery and device data.

### Check again

Check again asks the cloud for the frame's status now. It costs one request of the day's share.

### The More menu

Show only for a while, pause or resume the slideshow, download the current image, open the frame settings, delete the oldest image or open the guide to this menu. Editing the shown picture is the separate Edit button in the control bar.

### On the frame: the album

With an app account the panel lists the pictures stored on the frame, at most ten.

### History

The last jobs of this frame; the activity page has all of them.

### Orientation and mounting

Portrait or landscape decides which variant is sent. Upside down turns the picture by 180 degrees.

### Size, frame colour and mat

Size, frame colour and mat only change how the panel draws the frame. Until you set them, the panel assumes a size.

### Frame settings

Name, upside down, size, frame colour and mat of one frame.

### Device data

Model, generation, firmware, resolution, mounting, requests today and the device ID.

## Library

### Upload images

Drop files on the library or use the upload button. Every picture is stored once on the server.

### File formats and limits

The server accepts JPEG, PNG, WebP, GIF, BMP and MPO up to 40 MB and 80 megapixels per file. HEIC is converted in the browser (see below); importing from a media source does not take HEIC.

### HEIC from the iPhone

HEIC photos are converted in the browser, in practice in Safari, before they are uploaded. Other browsers cannot read HEIC; export the photo as JPEG there.

### Duplicate images

A file that is already in the library is not stored again; the panel points to the existing picture.

### Storage on the server

Settings shows how much the library uses and how much is free on the server. The About list there has the entries "Documentation", "Actions for automations", "Automation examples", "What Art Frame Studio cannot do" and "Report a problem"; administrators also find "Open integration options" and "Download diagnostics".

### Albums

Albums group pictures for sending and slideshows. A picture can be in several albums.

### Search, sort, filter

Search by title, filter by format and source. A picture you sent to a frame stays in the library once; the original carries a quiet mark with the frame's name ("on Sofa", or just "Sofa" while the frame shows it). "From frames" lists only pictures that exist on a frame alone. When you update, a one-time merge moves frame copies of pictures that are already in the library to the trash and links the frame to the library picture.

### Select several images

Select several pictures to send, add to an album or move to the trash together.

### Import from Home Assistant media

Admins can import pictures from Home Assistant media sources into the library.

### Save the pictures from the frames

With an app account the pictures already on your frames are copied into the library. A picture you sent from the library is not copied again: its tile names the frame that holds it, and "From frames" lists only pictures that exist on a frame alone. Copies saved before this lie in the trash once their picture is found in the library, and their frame link moves to that picture.

### Trash

Pictures in the trash are deleted for good after 30 days.

### Download and ZIP

Download a single picture from its menu, or a whole album as ZIP from Settings.

### The library in the media browser

The library also shows up as a media source in the Home Assistant media browser.

### Library and backup

The library lives under /config/artframe_studio and is included in every Home Assistant backup.

## Image studio

### Open the image studio

Open a picture and choose Edit. Changes are stored as a recipe; the original stays untouched.

### Which frame you edit for

Portrait and landscape frames have their own crop. Pick the frames you edit for at the top.

### Crop

Drag the frame or its corners, rotate in 90 degree steps or mirror.

### Straighten and perspective

Straighten tilts the picture; perspective corrects converging lines.

### Zoom, position and resolution

Zoom and position move the crop. The panel warns when the crop has fewer pixels than the frame shows.

### Fill or fit in

Fill crops to the frame. Fit in shows the whole picture with a background around it.

### Light and colour

Exposure, contrast, highlights, shadows, saturation, warmth and sharpness, plus two helpers.

### Border

A mat around the picture with its own width and colour.

### E-Ink preview

The preview shows the picture as the frame's colour display will.

### Save and send

Save keeps the recipe. Send renders the variant and sends it to the chosen frames.

### What happens to the image when sending

The picture is rendered at 1200×1600 or 1600×1200 pixels and compressed to at most 650 KB.

### Keyboard shortcuts

The studio lists its shortcuts in its More menu.

## Sending images

### The send window

Pick frames, fill or fit in, and optionally only for a while.

### Only for a while

Shows the picture for a set time, then restores the previous one.

### Offline and sleeping frames

A job for an offline or sleeping frame waits up to 30 minutes.

### The phases of a job

Queued, preparing, backing up, making room, uploading, confirming, then shown, replaced, not confirmed, failed, cancelled or expired.

### How confirmation works

After the upload the frame is asked what it shows. A picture counts as shown when its image hash differs by at most 6.

### Showing, replaced, not confirmed

The frame's own report can lag behind. Check again asks the cloud for the current state.

### How long an image change takes

Usually under a minute, longer when the frame has to wake up first.

### Cancel and expiry after 30 minutes

A job can be cancelled until the upload starts and expires after 30 minutes.

### Frame full: ten images and making room

A frame holds ten pictures. With an app account the oldest one is saved and deleted to make room.

### Delete the oldest image from the frame

The More menu deletes the oldest picture on the frame by hand; its copy stays in the library.

### The frame's slideshow

The frame's own slideshow can override the slideshow set in Art Frame Studio. Turn it off in the SwitchBot app.

### Next and previous on the frame

Steps through the pictures stored on the frame.

### Activity

Every job of every frame with its phases and reason. The filters sit on one line above the list: the result, the frame and a search field. With long frame names the search wraps below the filters.

## Slideshows and sleep times

### What a slideshow does

A slideshow changes the picture on its frames at an interval or in time windows, from an album.

### Create a slideshow

Pick frames, album, interval or windows and order.

### Interval or time windows

An interval changes all day; time windows only change inside them.

### Shuffled or in order

Shuffled picks at random without repeats; in order follows the album.

### Shortest interval

At least 15 minutes, longer with more frames: max(15, ceil(n × 7.5 / 5) × 5) minutes.

### When the request budget is not enough

Each change costs about 4 requests. The editor warns when a slideshow would use more than the share.

### The suggestion to start with

Every 180 minutes, quiet from 22:00 to 7:00.

### What moves a change

Sleep times, offline frames and a used up budget pause or shift changes.

### Sleep times

A frame sleeps during its sleep times, when you are away and while the sleep switch is on.

### Create a sleep time

Pick days, from and to, and frames.

### Past midnight and daylight saving time

A sleep time past midnight belongs to the day it starts.

### Away

Away puts every frame to sleep until the day you come back. On the Slideshows page, in the sleep times, choose Away, pick the date under Back on and turn it on; the page shows how many planned changes it skips. The frames wake at 0:00 on that day, unless a sleep time still runs then. You can end it early on the same page. An automation can hold frames asleep until a time with the action `artframe_studio.sleep` and its `until` field.

### Sleep mode by switch

The sleep switch holds frames asleep until it is turned off.

### What a sleep time saves and what it does not

No changes during sleep save requests and battery. On waking a frame changes at most once. Manual sends still go out.

## Battery and requests

### The request budget

Art Frame Studio uses at most its daily share of the account's 10 000 requests.

### What counts and what does not

Cloud requests count. App account calls have their own limit and do not count.

### Daily share and reserve

Between 1 000 and 9 500, 5 000 by default. 500 stay in reserve for commands.

### How often the frames are polled

Every 5 minutes for 10 minutes after a command, every 15 minutes otherwise, every 30 minutes when more than 70 % of the share is used.

### Tight and used up

From 85 % the budget is tight. Used up means status reads stop until midnight.

### A worked example

Settings shows "Requests today" against one base, your daily share, for example 1,400 of 5,000 (28 %). Each frame row shows its absolute number of requests, and a line such as "Plus 12 requests without a frame (device list), 1,412 in all" adds the calls that belong to no frame. The week chart is titled "Recent days".

### The battery forecast

Estimates how long the battery lasts from the recent drop.

### Where the forecast gets its numbers

From the battery readings of the last days.

### What the forecast shows

An estimate, a lower bound or not enough data yet.

### Vendor figures

SwitchBot's stated runtime, linked to its source.

### Charge soon: the trigger

A device trigger fires when the battery lasts less than a set number of days.

### Low battery lengthens the interval

Below 30 % the shortest time a picture stays (15 minutes) doubles to 30 minutes. A longer interval, such as 3 hours, stays as set.

## Automations

### Actions

show_image, show_random, show_temporarily, restore, next, previous, import_media, start_rotation, stop_rotation, delete_from_frame, sleep and wake.

### Show an image

artframe_studio.show_image sends a library picture, a media item or a web address to a frame. Give exactly one of `image_id`, `media_content_id` or `url`.

```yaml
actions:
  - action: artframe_studio.show_image
    target:
      device_id: "<device ID of the frame>"
    data:
      image_id: "<ID of a library image>"
      fit: contain
```

### Show a random image

artframe_studio.show_random picks a picture from an album.

### Show for a while and restore

artframe_studio.show_temporarily shows a picture for a duration (30 minutes by default); restore brings the previous one back.

### Sleep and wake

artframe_studio.sleep and artframe_studio.wake, or the sleep switches.

### Entities per frame

Every frame is a device with the entities listed under [Entities](#entities).

### Events and triggers

Four events fire on the Home Assistant event bus. Use them in an automation as an event trigger. All payloads carry `device_id`, the Home Assistant device of the frame.

| Event | Fires when | Data |
|---|---|---|
| `artframe_studio_image_shown` | A picture was confirmed on the frame. | `device_id`, `delivery_id`, `image_id`, `source` |
| `artframe_studio_delivery_finished` | A job ended, in any final phase: shown, replaced, not confirmed, failed, cancelled or expired. | `device_id`, `delivery_id`, `image_id`, `phase`, `source`, `error` |
| `artframe_studio_sleep_started` | A frame fell asleep. | `device_id`, `reasons` (a list of `plan`, `away` or `hold`), `until` (ISO time or `null`) |
| `artframe_studio_sleep_ended` | A frame woke up. | `device_id`, `slept_from` (ISO time), `skipped` (planned changes it missed), `wake_change` (whether it changed once on waking) |

Each frame also has an event entity, Image, that fires `shown`, `replaced` or `failed` with `delivery_id`, `image_id`, `source` and `error`; it is the easier choice in the automation editor.

```yaml
triggers:
  - trigger: event
    event_type: artframe_studio_delivery_finished
    event_data:
      phase: failed
actions:
  - action: notify.notify
    data:
      message: "A picture did not reach its frame: {{ trigger.event.data.error }}"
```

### Device trigger: battery runs out

Frames with a battery offer a device trigger that watches the Battery runtime sensor of the frame and fires once when the forecast falls below the number of days you choose: 1 to 60, 7 by default. In the automation editor pick the frame as the device; the trigger reads "Battery runtime lasts less than 7 days" with the frame name in front.

### Examples

The activity page lists copyable examples. The [action reference](#actions-reference) lists every field.

### Diagnostics and log

Download diagnostics from the integration page. The log is under custom_components.artframe_studio.

## Entities

The integration has no YAML. It creates devices, one per frame plus one for the integration itself. Entity ids follow the names you give in Home Assistant. A frame only gets the entities its model and your setup support, for example no Display mode on a first generation frame and no Images on frame without the app account.

### Per frame

| Entity | Type | What it tells or does |
|---|---|---|
| Online | Binary sensor | Whether the SwitchBot cloud reports the frame online. |
| Asleep | Binary sensor | On while a sleep time, away or the sleep switch holds the frame. Attributes: `reason`, `plan_ids`, `until`. Works without the cloud. |
| Battery | Sensor, % | Battery level. |
| Battery runtime | Sensor, days | The forecast. Attribute `status`: `estimate`, `lower_bound`, `collecting`, `rising`, `not_draining`, `stale` or `no_history`. |
| Images on frame | Sensor | How many pictures the frame stores. Needs the app account. |
| Last image change | Sensor, timestamp | When the shown picture last changed. |
| Delivery | Sensor, enum | The phase of the latest job: `queued`, `preparing`, `backing_up`, `evicting`, `uploading`, `confirming`, `shown`, `replaced`, `unconfirmed`, `failed`, `cancelled` or `expired`. Attributes: `delivery_id`, `image_id`, `source`, `error`. |
| Current image | Image | The picture the cloud reports for the frame. Attribute `reported_may_lag`. |
| Image | Event | `shown`, `replaced` or `failed` after each job. |
| Rotation | Switch | Turns the frame's slideshow on or off. |
| Sleep mode | Switch | Holds the frame asleep until you turn it off. An away date stays when you turn it off. |
| Rotation interval | Number, 15 to 1440 min | Minutes between changes (configuration). |
| Rotation album | Select | The library album the slideshow draws from (configuration). |
| Orientation | Select | Portrait or landscape (configuration). |
| Next image, Previous image | Button | Step through the pictures stored on the frame. |
| Turn upside down | Button | Turns the mounting by 180 degrees (configuration). |
| Firmware | Sensor | Firmware version (diagnostic). |
| Display mode | Sensor | Display mode as the cloud reports it (diagnostic, not on first generation frames). |
| Data age | Sensor, seconds | Age of the last status (diagnostic, off until you enable it). |

### On the integration device

| Entity | Type | What it tells or does |
|---|---|---|
| SwitchBot cloud | Binary sensor | Whether the last status reads reached the cloud (diagnostic). |
| App login | Binary sensor | On while the app account needs a new sign in. Only exists with an app account (diagnostic). |
| API calls today | Sensor | Requests counted today against your share. Attributes: `status_reads`, `commands`, `confirmations`, and `app_calls` with an app account (diagnostic). |
| Daily budget | Sensor, enum | `ok`, `warning` or `exhausted`. Attributes: `used`, `daily_share`, `remaining` (diagnostic). |
| Images in library | Sensor | Pictures in the library, the trash not counted. |
| Sleep mode | Switch | Holds every frame asleep until you turn it off. |
| Sleep time (name) | Switch | One per sleep time; turns that sleep time on or off. |

The library is also a media source in the Home Assistant media browser.

## Actions reference

Every action takes a target: pick frames or devices as the action's target, or give `place_id` to address every frame of a wall place. The actions that show pictures return the created jobs as optional response data. Who may call what: `show_image` and `show_temporarily` are open to every user with a library image (`image_id`) and need an administrator for a web address or media item; `show_random`, `restore`, `next`, `previous`, `sleep` and `wake` are open to every user; `start_rotation`, `stop_rotation`, `delete_from_frame` and `import_media` are for administrators. Calls without a user (automations, scripts) are trusted.

`fit` is `cover` (the picture is cropped to fill the frame) or `contain` (the whole picture with a border), `cover` by default.

| Action | Field | Required | Description |
|---|---|---|---|
| `show_image` | `place_id` | no | Also address every frame of this place. |
| | `image_id` | one of three | ID of a library image. |
| | `media_content_id` | one of three | An image from the media browser. |
| | `url` | one of three | Public http or https address of an image. |
| | `fit` | no | `cover` or `contain`. |
| `show_random` | `place_id` | no | As above. |
| | `album_id` | yes | The library album to pick from. |
| | `fit` | no | `cover` or `contain`. |
| `show_temporarily` | `place_id`, `image_id`, `media_content_id`, `url`, `fit` | as `show_image` | As for `show_image`. |
| | `duration` | yes | How long the picture stays, 10 seconds to 24 hours, 30 minutes in the editor. Then the previous picture returns. |
| `restore` | `place_id` | no | Brings back the picture shown before a temporary one. |
| `next` | `place_id` | no | Shows the next picture of the frame's own album. |
| `previous` | `place_id` | no | Shows the previous picture of the frame's own album. |
| `import_media` | `media_content_id` | one of two | An image from the media browser. No target. |
| | `url` | one of two | Public http or https address of an image. |
| | `album_id` | no | Adds the new image to this album. |
| | `title` | no | Title of the new image. |
| `start_rotation` | `place_id` | no | As above. |
| | `album_id` | yes | The album the slideshow draws from. |
| | `interval_minutes` | no | Minutes between changes, 15 to 1440, 60 by default. |
| | `order` | no | `shuffle` (without repeats) or `sequential`, `shuffle` by default. |
| | `quiet_hours_start`, `quiet_hours_end` | no | Deprecated: use sleep times. Both or none. |
| `stop_rotation` | `place_id` | no | Pauses the slideshow, its settings are kept. |
| `delete_from_frame` | `place_id` | no | As above. |
| | `which` | yes | `oldest`, `newest` or `random`. Needs the app account and a saved copy of every other picture. |
| `sleep` | `place_id` | no | Without any target the whole home sleeps. |
| | `until` | no | When the frames wake, at most a year ahead. Empty: until woken. |
| `wake` | `place_id` | no | Ends every sleep hold that reaches these frames. Weekly sleep times stay. |

Sending a picture by hand still works while a frame sleeps.

## What is checked and how

Everything runs locally, in git hooks and gates; the only GitHub workflow validates the repository for HACS and hassfest. Nothing below talks to a real SwitchBot account.

- **Python:** ruff and ruff format, mypy on the integration and pytest (`tests/`, with fake cloud clients and the Home Assistant test harness).
- **Panel:** TypeScript type check and vitest unit tests (`frontend/test`), including a test that every help link in the panel and in the setup texts points to an existing heading of this README.
- **Look and layout:** the lab (`frontend/lab`) renders every screen with mock data in headless Chromium at desktop and phone sizes, in light and dark and in both languages. Gates check alignment, rhythm, hover states, fields, tooltips and empty or error states.
- **Budgets:** size limits for the bundle and for source files, a check that the committed bundle equals a fresh build, and one version number everywhere.
- **Private data and secrets:** a scan for real device serials and names, and gitleaks.
- **Copy:** German texts are checked for umlauts, dashes and English leftovers.

This is no replacement for a long run with real frames: see Honest limits. Commands are in [`MANUAL.md`](MANUAL.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Data and privacy

What is stored on your Home Assistant host:

| What | Where |
|---|---|
| Pictures, their variants and the trash | `/config/artframe_studio/library` |
| Token and secret | In the config entry of Home Assistant (`.storage/core.config_entries`), like every integration's settings. Diagnostics redact them. |
| Library index, walls (places), frame settings, slideshows, sleep times, deliveries, battery readings, request counters | Files named `artframe_studio.<name>` in `/config/.storage` |
| App account sign in tokens | A separate private file in `/config/.storage`. The key in it is a hash of the email. |
| The app account email | In the options of the integration. |
| The app account password | Not stored. It is sent to SwitchBot once to sign in; a repair asks for it again when the sign in expires. |

What goes to SwitchBot:

- **The public OpenAPI** (`api.switch-bot.com`), signed with your token and secret: the list of your devices, status reads, commands (next, previous, delete) and the pictures you send. A picture leaves your server as a JPEG of 1200 by 1600 or 1600 by 1200 pixels, at most 650 KB, rendered for that frame.
- **The app account API** (`api.switchbot.net`), only if you connect the app account: reads the frames' albums and device data, and downloads pictures to save them. It is read only.
- Nothing else. The panel's own code loads no fonts or scripts from the internet. A web address you give to `show_image` or `import_media` is fetched by Home Assistant itself.

The app account API is the private API of the SwitchBot phone app. SwitchBot does not document it and can change or close it at any time. Art Frame Studio keeps it optional for that reason: without it, library, sending, slideshows, sleep times, the wall and the battery forecast work as before.

Pictures you send to a frame also live in the SwitchBot cloud, on SwitchBot's terms. Home Assistant backups contain the library; keep them as private as the pictures themselves.

## Honest limits

- It is a custom integration, not yet in the default catalog. It is added from its GitHub link.
- The SwitchBot app account API is unofficial and may break without notice. Albums on the frames, the backup before making room and saving the frames' pictures depend on it.
- Accounts that sign in with a verification code (two-factor) cannot be connected as an app account.
- SwitchBot allows 10 000 cloud requests a day for all integrations and the app together. Art Frame Studio uses a share of 5 000 by default and stops status reads when it is used up. Pictures can take up to a minute or longer to arrive, because the frame has to wake up and download them.
- A frame holds ten pictures. Without the app account the integration never deletes anything on a frame, and a full frame refuses new pictures.
- The picture the cloud reports can lag behind what the frame shows, especially while the frame's own slideshow runs. First generation frames cannot tell which mode they are in. An upload on a first generation frame does not join the frame's slideshow.
- It cannot change frame settings such as brightness, because the cloud API offers no such command.
- Frame size, colour and mat only change how the panel draws the frame. SwitchBot does not report them, so the panel assumes a size until you set it.
- One integration entry only. Setting up, slideshows, sleep times, walls, frame settings, uploads and options are for administrators.
- The panel exists in German and English. Another Home Assistant language shows English.
- Frame, room and picture names come from your Home Assistant and from you, and are shown as they are.
- The checks above run against fakes and mock data. Real frames, firmware and houses differ; please open an issue when something behaves differently, and hide private names and serials in what you attach.

## Uninstall

1. Remove the integration under Settings, Devices and services (see [Remove Art Frame Studio](#remove-art-frame-studio)). Its settings, slideshows, counters and the app login are deleted.
2. Your library stays in `/config/artframe_studio` on purpose, and a repair tells you where. Delete the folder if you no longer need the pictures.
3. Remove Art Frame Studio in the Marketplace (tab **Installed**) or in HACS. For a manual install, delete `/config/custom_components/artframe_studio`. Restart Home Assistant.
4. Pictures that are on the frames stay there and in the SwitchBot cloud. Delete them in the SwitchBot app, or with `delete_from_frame` before you remove the integration.

## Documentation

- [`MANUAL.md`](MANUAL.md): build, test, release and roll back.
- [`CONTRIBUTING.md`](CONTRIBUTING.md): how to contribute.
- [`CHANGELOG.md`](CHANGELOG.md): changes per version.
- [`SECURITY.md`](SECURITY.md): how to report a vulnerability.
- [`docs/threat-model.md`](docs/threat-model.md): what the integration protects and from whom.

## Development

```sh
python3.14 -m venv .venv && .venv/bin/pip install -r requirements_test.txt
(cd frontend && npm ci)
.venv/bin/pytest tests -q                       # backend tests
(cd frontend && npm test)                       # panel tests
(cd frontend && npm run build:lab && node lab/readme-shots.mjs)   # rewrites docs/images from the demo data
```

The panel source is in `frontend/`, the built bundle is committed in `custom_components/artframe_studio/frontend/`. More in [`MANUAL.md`](MANUAL.md).

## Support the project

Art Frame Studio is free, open source and independent. Bugs and questions go to [Issues](https://github.com/dnlbbrg/art-frame/issues); it is a hobby project, so there is no support promise. Download the diagnostics from the integration page before you report a problem, and check that nothing private is in what you attach. If it makes your walls a little better:

- [Buy me a coffee on Ko-fi](https://ko-fi.com/allesautomatisch)
- [Become a member of the Alles Automatisch YouTube channel](https://www.youtube.com/@alles-automatisch/join)
- Star the repository and show your wall in an issue or a discussion.

## License

[Apache License 2.0](LICENSE). The demo photographs in `frontend/lab/demo` are credited in [`CREDITS.md`](frontend/lab/demo/CREDITS.md) and are not part of the shipped integration.

<p align="center"><sub>Made by Daniel Boberg · <a href="https://alles-automatisch.de">alles-automatisch.de</a></sub></p>
