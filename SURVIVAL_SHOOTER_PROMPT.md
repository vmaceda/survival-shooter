# Comprehensive Build Prompt: Last Z–Inspired 3D Web Survival Shooter

> **How to use this prompt:** Paste everything below the divider into your AI coding agent (or ask Antigravity to execute `SURVIVAL_SHOOTER_PROMPT.md`) inside an empty project directory.

---

Build a production-grade, 60 FPS, 3D browser-based **Survival Shooter** web game inspired by **Last Z: Survival Shooter**, using **TypeScript**, **Three.js**, and **Vite**, with **100% procedural 3D meshes and procedural Web Audio API sound effects/music** (zero external asset dependencies).

The game must combine a high-octane **vertical-scrolling 3D corridor squad-shooter** (Campaign Stages + Endless Survival Mode) with a **streamlined Shelter & Hero Meta-Game**, engineered to strict standards for **performance**, **security/vulnerability hardening**, **usability/accessibility**, and **first-class Keyboard, Gamepad, Mouse, and Touch controls**.

---

## 1. Tech Stack & Project Architecture

- **Language & Build:** TypeScript (strict mode: `"strict": true`, `"noUncheckedIndexedAccess": true`), Vite.
- **3D Engine:** Three.js (`THREE.WebGLRenderer` with antialiasing, clamped `devicePixelRatio <= 2`, shadow maps or stylized rim-lighting).
- **Audio:** Pure Web Audio API synthesizer (weapon fire, gate flips, barrel explosions, zombie hits, UI clicks, boss warning sirens, subtle dynamic synth bassline) with master/SFX/music volume controls and mute toggle.
- **Testing & QA Tooling:**
  - **Vitest** for unit tests (combat math, gate evaluation, squad scaling, save schema validation & tamper detection, object pool invariants).
  - **Playwright** for E2E gameplay & menu navigation tests, automated **performance & memory soak tests**, and **axe-core** accessibility audits.
- **Suggested Directory Structure:**
  ```text
  src/
    core/
      GameLoop.ts          # Fixed-timestep simulation + variable render interpolation
      InputManager.ts      # Unified Keyboard, Gamepad, Mouse, Touch + active device detection
      AudioEngine.ts       # Procedural Web Audio API SFX & music
      ObjectPool.ts        # Generic zero-allocation object pool
      SaveManager.ts       # Versioned, schema-validated, HMAC/checksum-guarded localStorage persistence
    game/
      World.ts             # Three.js scene, angled corridor camera, lighting, lane geometry
      SquadManager.ts      # InstancedMesh squad rendering, formation layout, elite condensing
      WeaponSystem.ts      # Auto-fire, projectile pooling, weapon archetypes (Rifle, Shotgun, Minigun, Rocket, Laser)
      GateSystem.ts        # Shootable math/weapon gates (+N, -N, xN, /N, weapon swaps)
      BarrelSystem.ts      # Explosive & loot barrels with chain-reaction AoE
      EnemyManager.ts      # InstancedMesh zombie hordes, archetypes, spatial hashing/grid collision
      BossManager.ts       # Stage-end bosses with telegraphed lane attacks & weak-point phases
      StageDirector.ts     # Campaign stage definitions (10+ stages) & Endless Survival wave generator
    meta/
      ShelterState.ts      # HQ, Farm (Food), Sawmill (Wood), Generator (Power), Tech Lab, Barracks
      HeroRoster.ts        # Heroes with Roles (Defender, DPS, Support), Factions, Ultimates & passive synergies
      TechTree.ts          # Economy & Military research nodes
    ui/
      HUD.ts               # In-run HUD (squad count, HP, ultimate cooldown, stage progress, dynamic input glyphs)
      ShelterUI.ts         # Accessible DOM/Canvas overlay for Shelter, Heroes, Tech Tree, Stage Select
      SettingsModal.ts     # Controls guide, volume, reduced-motion, screen-shake, colorblind mode
      DebugOverlay.ts      # Toggleable (F3 / Back+Y) FPS, frame time, draw calls, active entities, heap stats
    main.ts
  tests/
    unit/
    e2e/
    perf/
    security/
  ```

---

## 2. Core Gameplay: Vertical Corridor Squad-Shooter

### 2.1 Camera & Visual Style
- **Angled 2.5D/3D Corridor Perspective:** Camera positioned behind and above the player squad looking forward down a 3-lane apocalypse highway/corridor (concrete barriers, ruined cars, hazard markings, fog/depth cues).
- **100% Procedural Low-Poly Stylized Art:** Distinct silhouettes and high-contrast color coding so gameplay stays readable even with 500+ entities on screen.
- **Colorblind-Safe Indicators:** Never rely on color alone. Gates, threat telegraphs, and pickups must pair color with clear **icons, typography, and patterns** (e.g., `+` / `×` with upward chevrons for buffs; `-` / `÷` with warning stripes/skull for hazards).

### 2.2 Controls & Input Parity (Keyboard, Gamepad, Mouse, Touch)
Implement a unified `InputManager` that seamlessly detects the most recently used input device and dynamically updates all on-screen button prompts/glyphs:
- **Horizontal Strafing (1-axis corridor movement with smooth acceleration/clamping):**
  - **Mouse / Touch:** Click-and-drag or pointer-follow horizontal position inside the corridor.
  - **Keyboard:** `A` / `D` or `ArrowLeft` / `ArrowRight`.
  - **Gamepad (Standard Mapping):** Left Analog Stick X-axis (with configurable deadzone, e.g., `0.15`) or D-Pad Left/Right.
- **Active Combat Abilities:**
  - **Auto-Fire:** Squad fires forward automatically when enemies, gates, or barrels are in range.
  - **Dash / Dodge Roll** (brief invulnerability frames + rapid lane shift, short cooldown): `Shift` or `K` / Gamepad `B` (East) or `LB`.
  - **Hero Ultimate Ability** (e.g., Orbital Airstrike, Cryo Nova, Berserk Barrage): `Space` or `J` / Gamepad `A` (South) or `RT`.
- **Full Menu & Meta Navigation:**
  - Every menu (Main Menu, Stage Select, Shelter, Hero Roster, Tech Tree, Pause, Settings, Victory/Defeat) must be **100% navigable via Keyboard (`Tab`, `Arrow/WASD`, `Enter`, `Escape`) and Gamepad (`D-Pad/Left Stick`, `A` to confirm, `B` to back, `LB/RB` to switch tabs)** with visible focus rings.

### 2.3 Squad Scaling, Math Gates & Barrels
- **Math & Upgrade Gates:**
  - Spawn across corridor lanes in pairs or singles.
  - **Shootable State Transitions:** Gates start with a value (e.g., `-4`, `+1`, `x2`, `/2`). Shooting a negative/low gate increments its counter toward positive (visually flipping from hazard/red-striped to buff/blue-chevron with haptic/audio feedback and particle burst).
  - **Weapon & Buff Gates:** Temporary or run-long weapon swaps (Shotgun spread, Minigun rapid-fire, Piercing Laser, Explosive Rocket) and fire-rate/damage multipliers.
- **Destructible Barrels & Crates:**
  - **Explosive Barrels:** Shooting them triggers a telegraphed chain-reaction AoE blast that damages nearby zombies.
  - **Supply Crates:** Drop extra soldiers, instant Ultimate charge, or Shelter resources (Food/Wood/Power/Tech Cores).
- **Performance-Safe Squad Rendering (`InstancedMesh`):**
  - Visually render soldiers using `THREE.InstancedMesh` in a tight, dynamic wedge/phalanx formation.
  - Cap visual soldier instances at e.g. `40`–`60` while **condensing overflow into Elite/Commander tiers** (e.g., 10 basic soldiers merge into 1 larger, glowing Elite unit with `10×` DPS and a floating badge), keeping total squad power unbounded without tanking framerate.

### 2.4 Zombie Archetypes, Campaign & Endless Mode
- **Enemy Archetypes (rendered via `InstancedMesh`):**
  1. *Shambler:* Standard horde filler, low HP, steady advance.
  2. *Runner:* Fast, zig-zags or lunges down a lane.
  3. *Armored Brute:* High HP, shield/armor visual, pushes forward slowly.
  4. *Toxic Spitter:* Stops at mid-range and lobs telegraphed acid pools into lanes.
- **Boss Encounters:**
  - End of every Campaign Stage (and every N waves in Endless Mode).
  - Large procedural 3D model, multi-segment HP bar, and **telegraphed lane attacks** (ground warning decals before slams/charges) so the player uses strafing + Dash to dodge.
- **Modes:**
  - **Campaign Mode:** 10+ handcrafted/seeded stages with escalating difficulty, environmental color themes (City Outskirts, Industrial Ruin, Frozen Highway, Scorched Wasteland), and guaranteed Bosses.
  - **Endless Survival Mode:** Infinite scaling waves, periodic mini-bosses, and in-run **Roguelite Perk Drafts** every wave milestone (paused cleanly with full keyboard/gamepad card selection).

---

## 3. Streamlined Shelter & Hero Meta-Game

Between shooter runs, players return to their **Doomsday Shelter** hub to spend resources earned in stages:
- **Core Resources:** **Food**, **Wood**, **Power**, and **Tech Cores**.
- **Shelter Buildings (Upgradable):**
  - *Command Center (HQ):* Caps maximum Hero level and unlocks higher Campaign stages & Tech tiers.
  - *Hydroponic Farm / Sawmill / Power Generator:* Provide passive per-run resource bonuses and idle/stage-clear multipliers.
  - *Barracks:* Increases starting squad size and base soldier HP/damage.
- **Hero Roster & Faction Synergies:**
  - 6–9 distinct unlockable/upgradable Heroes across **3 Roles** (*Defender*, *DPS*, *Support*) and **3 Factions** (*Crimson Vanguard*, *Dawnbreakers*, *Iron Order*).
  - Players deploy a **3-Hero Squad** (1 Lead + 2 Support). Deploying 2 or 3 heroes from the same faction activates **Faction Synergy Buffs** (e.g., +15% Fire Rate, +20% AoE Radius, +15% Resource Yield).
  - Each Lead Hero determines the active **Ultimate Ability** in combat.
- **Tech Tree:**
  - Two clean branches: **Economy** (resource gain, gate starting bonuses, barrel loot) and **Military** (crit chance, weapon mastery, dash cooldown, boss damage).

---

## 4. Non-Negotiable Engineering & Quality Requirements

### 4.1 Performance & Memory Discipline
- **Target:** Locked **60 FPS** (`< 16.6ms` frame time) on mid-range hardware even with **500+ active zombies** and **1,000+ active projectiles**.
- **Zero Per-Frame GC Allocations:** Use pre-allocated `ObjectPool`s for projectiles, particles, damage numbers, and enemies. Reuse `THREE.Vector3`, `THREE.Matrix4`, and `THREE.Quaternion` scratch instances inside update loops.
- **Spatial Partitioning:** Use a lightweight 2D grid / spatial hash or lane-bucketed sweep for projectile-vs-zombie and zombie-vs-squad collisions (no $O(N \times M)$ brute-force loops).
- **Visibility & Pause Handling:** Automatically pause the game loop and mute/suspend Web Audio when `document.hidden` becomes true or focus is lost.

### 4.2 Security & Vulnerability Hardening
- **Strict XSS Prevention:** Never use `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function`. Build all DOM UI strictly with `document.createElement` and `textContent`.
- **Content Security Policy (CSP):** Configure a strict CSP meta tag / header in `index.html` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none';`).
- **Tamper-Resistant & Safe Persistence (`SaveManager`):**
  - Validate loaded `localStorage` JSON against a strict runtime schema (type checks, finite number bounds, min/max clamping to prevent `NaN`/`Infinity` or negative-resource exploits).
  - Attach a lightweight integrity checksum/hash to saved state; if corrupted or tampered with, gracefully reset or quarantine without crashing.
  - Guard against prototype pollution (`__proto__`, `constructor`, `prototype` keys stripped/rejected on parse).
- **Dependency Hygiene:** Keep runtime dependencies minimal (Three.js only) and ensure `npm audit` passes with zero high/critical vulnerabilities.

### 4.3 Usability & Accessibility (a11y)
- **ARIA & Semantic HTML:** All UI overlays use proper `<button>`, `<dialog>`, `role="tablist"`, `aria-label`, and `aria-live="polite"` for important state changes.
- **Toggles in Settings:** Reduced Motion (disables camera shake & intense flashes), Screen Shake intensity slider, Colorblind-Safe Mode, Master/SFX/Music volume sliders, and Reset Save (with confirmation dialog).
- **Responsive Layout:** Scales cleanly from 1280×720 desktop to mobile portrait/landscape viewports without clipped HUD elements.

---

## 5. Automated Verification & Acceptance Criteria

Before considering the build complete, implement and run all of the following automated checks:
1. **Unit Tests (`npm run test:unit` via Vitest):**
   - Gate math transitions (`+`, `-`, `×`, `÷`, clamping at 0/min squad).
   - Squad condensing math (visual cap vs. true DPS).
   - Spatial collision accuracy & `ObjectPool` leak-free acquire/release.
   - `SaveManager` schema validation, `NaN`/overflow clamping, prototype-pollution rejection, and corrupted-save recovery.
2. **E2E & Accessibility Tests (`npm run test:e2e` via Playwright):**
   - Boot game → navigate Main Menu using **Keyboard only** → start Stage 1 → strafe, shoot gates/barrels, trigger Ultimate & Dash → pause/resume → return to Shelter and purchase an upgrade → verify state persists across page reload.
   - Simulate **Gamepad input** (mocking `navigator.getGamepads()`) to verify menu navigation and in-game movement/abilities.
   - Run `@axe-core/playwright` on Main Menu, Shelter, Hero Roster, Tech Tree, and Settings modals with **0 critical or serious accessibility violations**.
3. **Performance Stress Test (`npm run test:perf` via Playwright):**
   - Spawn a worst-case stress scenario (500+ zombies, 40+ squad units, rapid-fire projectiles + explosions) for 10 seconds in headless Chromium (with WebGL) and assert:
     - Average FPS / frame-time stays within budget (no catastrophic frame drops or runaway `requestAnimationFrame` stalls).
     - JS Heap size (`performance.memory` where available) stabilizes without unbounded memory leaks.
4. **Security Verification (`npm run test:security`):**
   - Static check verifying zero `innerHTML`/`eval` usage in `src/`, valid CSP in `index.html`, and `npm audit --audit-level=high` clean.
