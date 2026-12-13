# Changelog

All notable changes to Art Frame Studio. The format follows Keep a Changelog; versions follow SemVer.

## [0.1.1] · 2026-12-13

### Changed

- One page edge for the app bar and every view; the wall picture is wider.
- Activity: the filter header is one line (result, frame, search). Long frame names wrap the search below.
- Library: a picture sent to a frame appears once. The original carries a quiet mark with the frame's name, and
  "From frames" lists only pictures that exist on a frame alone.
- Settings: "Requests today" uses one base (the daily share), shows absolute numbers per frame, explains calls
  without a frame, and the week chart is titled "Recent days". Four entries left the About list.
- Frames: the list no longer carries the sentence about small frames drawn larger.
- Every "Learn more" help link now sits inline right after its sentence, in the same type size.

### Fixed

- Duplicate library pictures from frame copies: a one-time merge moves the copies to the trash and links the
  frame to the library picture.
- Image studio: the mode tabs keep their full width, so the last mode ("Framing") is no longer cut.
- First-run setup: the "Later" hint no longer points at a Settings entry that was removed.

## [0.1.0] · 2026-12-12

### Added

- First public release: Home Assistant integration for SwitchBot AI Art Frames with a full-window panel (wall,
  frames, library, slideshows, image studio), entities, actions, device triggers, repairs, diagnostics and media
  source.

### Breaking changes and migrations

These migrations run once when a development build is updated to this version. They are one-way: an older build
cannot read the result. Take a Home Assistant backup first ([MANUAL.md section 5](MANUAL.md#5-rollback)).

- Quiet hours of rotations become sleep plans for the whole frame (`custom_components/artframe_studio/sleep.py`,
  `_migrate_quiet_hours`). The repair `quiet_hours_widened` lists the affected slideshows.
- `quiet_hours_start` and `quiet_hours_end` of `artframe_studio.start_rotation` are deprecated (repair
  `deprecated_quiet_hours_fields`).
- A flat app token file of older builds is deleted; sign in to the app account again
  (`custom_components/artframe_studio/__init__.py`).
- A plain text app password in the entry options is removed after a successful login.
- Panel frame names move into Home Assistant's device name (`name_by_user`); the panel name is dropped.
