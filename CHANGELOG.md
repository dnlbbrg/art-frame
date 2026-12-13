# Changelog

All notable changes to Art Frame Studio. The format follows Keep a Changelog; versions follow SemVer.

## [0.1.2] · 2026-12-13

### Changed

- Wall: an offline frame shows a wifi-off mark in the middle of its picture, and its label uses the same icon.
- Help marks are a quieter grey, sit centred on the text beside them and appear at most once per row.
- Frame page: the back link has the same space on both sides when you hover it.

### Fixed

- "Offline since" shows when the frame went offline instead of the last check, also after a Home Assistant restart.
- After a restart the delivery status sensor shows the last delivery again instead of unknown.

## [0.1.1] · 2026-12-13

### Changed

- Wall: the picture is wider, and the app bar and every view share one page edge.
- Activity: the filter header fits on one line; long frame names move the search below it.
- Library: a picture sent to a frame appears once, with a quiet mark naming the frame.
- Settings: "Requests today" shows absolute numbers per frame and explains calls without a frame.
- Frames: the list no longer says that small frames are drawn larger.
- Help: every "Learn more" link sits right after its sentence, in the same type size.

### Fixed

- Library: duplicate pictures from frame copies move to the trash once, and the frame links to the library picture.
- Image studio: the last mode tab, "Framing", is no longer cut off.
- First-run setup: the "Later" hint no longer points at a Settings entry that was removed.

## [0.1.0] · 2026-12-12

### Added

- First release: a full-window panel for SwitchBot AI Art Frames with wall, frames, library, slideshows and image studio.
- Entities, actions, device triggers, repairs, diagnostics and a media source for every frame.

### Deprecated

- `quiet_hours_start` and `quiet_hours_end` of `artframe_studio.start_rotation`: set the frame's sleep plan instead.
