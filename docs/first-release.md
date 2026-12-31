# First release scope

**Status** Proposed. Target hardware is a Switch OLED with Switchroot Kubuntu Noble 5.1.2, the built-in OLED panel or an HDMI TV, and a right Joy-Con. A second controller adds shortcuts. Initial setup and account sign-in may use a keyboard. Daily use, including search, must work without a pointer or physical keyboard.

## Day one

1. Before designing tiles, test actual playback with the intended account and browser on the TV. Check sound, fullscreen, pause, navigation and exit. Record a separate result for each service. A loaded homepage does not establish playback support.
2. Check how Linux exposes detached controllers. Look for active desktop mouse mappings and duplicate events. Verify one press produces one action.
3. Build a fullscreen grid. Direction buttons move the highlight, A opens the selected tile, B goes back. Stop at row edges. The nearest available tile wins on a short final row.
4. Launch one real provider and return to the same tile. Prefer a dedicated app window. Never terminate an unrelated browser session.

## Day two

Add a reliable return gesture, controller reconnect handling and visible launch errors. Start at desktop login with a documented opt-out. Test in handheld and docked modes using [the device plan](device-test.md). Record unresolved failures as issues.

A provider is supported only after browse, play, pause, back and return work without a pointer. Record limitations per provider. Ship a smaller verified set if time runs out.

## Later

Keep app-specific controls separate from grid navigation. A future PPSSPP integration can open a user-selected game in an external process, hand over input and restore focus on exit. Defer game indexing, artwork, themes and distribution images until the basic session survives everyday use.
