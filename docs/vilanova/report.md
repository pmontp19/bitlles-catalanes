# world-check report

- URL: http://127.0.0.1:4197/?q=baixa&hud=0
- Renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver) (software, ignore fps)
- FPS: 1 (p95 frame 1200 ms)
- Cameras: hero, wide, pista, xurreria, eye, reverse, motion
- References: 10

## Must fix
- Nothing.

## Look at these
- Software renderer (ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)). FPS here means nothing. Run with --headed on a real GPU to judge speed.
- [hero] More saturated than the references (0.465 vs 0.212).
- [wide] More saturated than the references (0.437 vs 0.212).
- [pista] Darker than the references (0.309 vs 0.449).
- [pista] More saturated than the references (0.474 vs 0.212).
- [xurreria] Darker than the references (0.326 vs 0.449).
- [xurreria] More saturated than the references (0.546 vs 0.212).
- [eye] More saturated than the references (0.446 vs 0.212).
- [reverse] More saturated than the references (0.459 vs 0.212).
- [motion] More saturated than the references (0.499 vs 0.212).

## Next

Open contact-sheet.png. Put each shot next to the closest reference and go through the slop list in SKILL.md.
Write down every difference you can name (light direction, shadow color, fog density, grass color, scale), fix the biggest one, and run world-check again.
The numbers above catch broken renders. Your eyes catch slop. Use both.
