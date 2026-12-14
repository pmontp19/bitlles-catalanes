# world-check report

- URL: http://127.0.0.1:4183/?q=baixa&hud=0
- Renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver) (software, ignore fps)
- FPS: 1 (p95 frame 1533 ms)
- Cameras: hero, wide, eye, reverse, motion
- References: 10

## Must fix
- Nothing.

## Look at these
- Software renderer (ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)). FPS here means nothing. Run with --headed on a real GPU to judge speed.
- [eye] Flatter than the references (contrast 0.135 vs 0.207).
- [motion] Flatter than the references (contrast 0.141 vs 0.207).

## Next

Open contact-sheet.png. Put each shot next to the closest reference and go through the slop list in SKILL.md.
Write down every difference you can name (light direction, shadow color, fog density, grass color, scale), fix the biggest one, and run world-check again.
The numbers above catch broken renders. Your eyes catch slop. Use both.
