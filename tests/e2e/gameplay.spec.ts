import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('E2E Gameplay, Controls, Persistence & Accessibility', () => {
  test('keyboard navigation, gameplay, shelter upgrade persistence, and axe-core a11y', async ({ page }) => {
    await page.goto('/');

    // 1. Audit Main Menu / Campaign tab with axe-core
    const menuAxe = await new AxeBuilder({ page }).analyze();
    const seriousOrCritical = menuAxe.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(seriousOrCritical).toEqual([]);

    // 2. Navigate tabs with keyboard (BracketRight -> Endless -> Shelter -> Heroes -> Tech)
    await page.keyboard.press('BracketRight'); // Endless
    await page.keyboard.press('BracketRight'); // Shelter
    const shelterAxe = await new AxeBuilder({ page }).analyze();
    expect(
      shelterAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);

    // Upgrade Command Center (HQ) in Shelter and verify resource deduction persists on reload
    const upgradeHqBtn = page.getByRole('button', { name: /Upgrade/i }).first();
    await upgradeHqBtn.click();
    await expect(page.getByText('Command Center (HQ) (Lv.2)')).toBeVisible();

    await page.reload();
    await page.getByRole('tab', { name: 'Shelter' }).click();
    await expect(page.getByText('Command Center (HQ) (Lv.2)')).toBeVisible();

    // Check Heroes, Tech Tree, and Settings modals with axe-core
    await page.getByRole('tab', { name: 'Heroes' }).click();
    const heroesAxe = await new AxeBuilder({ page }).analyze();
    expect(
      heroesAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);

    await page.getByRole('tab', { name: 'Tech Tree' }).click();
    const techAxe = await new AxeBuilder({ page }).analyze();
    expect(
      techAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);

    await page.getByRole('button', { name: 'Open Settings' }).click();
    const settingsAxe = await new AxeBuilder({ page }).analyze();
    expect(
      settingsAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);
    await page.keyboard.press('Escape');

    // 3. Launch Stage 1 via keyboard/button and test in-game controls
    await page.getByRole('tab', { name: 'Campaign' }).click();
    await page.getByRole('button', { name: 'Deploy Stage 1' }).click();

    await expect(page.locator('.hud-pill', { hasText: 'Sector 1: City Outskirts' })).toBeVisible();
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(250);
    await page.keyboard.up('KeyD');
    await page.keyboard.press('ShiftLeft'); // Dash
    await page.keyboard.press('Escape'); // Pause
    await expect(page.getByText('Mission Paused')).toBeVisible();
  });

  test('gamepad input simulation works in menus and gameplay', async ({ page }) => {
    await page.addInitScript(() => {
      const mockPad = {
        id: 'Mock Standard Gamepad',
        index: 0,
        connected: true,
        mapping: 'standard',
        timestamp: 0,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      };
      (window as unknown as { __MOCK_PAD__: typeof mockPad }).__MOCK_PAD__ = mockPad;
      navigator.getGamepads = () => [mockPad as unknown as Gamepad, null, null, null];
    });

    await page.goto('/');

    // Press RB (button 5) to switch tab to Endless
    await page.evaluate(() => {
      const pad = (window as unknown as { __MOCK_PAD__: { buttons: { pressed: boolean; value: number }[] } }).__MOCK_PAD__;
      pad.buttons[5]!.pressed = true;
      pad.buttons[5]!.value = 1;
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const pad = (window as unknown as { __MOCK_PAD__: { buttons: { pressed: boolean; value: number }[] } }).__MOCK_PAD__;
      pad.buttons[5]!.pressed = false;
      pad.buttons[5]!.value = 0;
    });
    await expect(page.getByText('Endless Survival Mode')).toBeVisible();

    // Launch Endless and steer with Left Stick + trigger Dash (B = button 1)
    await page.getByRole('button', { name: 'Launch Endless Survival' }).click();
    await page.evaluate(() => {
      const pad = (window as unknown as {
        __MOCK_PAD__: { axes: number[]; buttons: { pressed: boolean; value: number }[] };
      }).__MOCK_PAD__;
      pad.axes[0] = 0.85;
      pad.buttons[1]!.pressed = true;
      pad.buttons[1]!.value = 1;
    });
    await page.waitForTimeout(200);
    await expect(page.getByText('Move: L-Stick / D-Pad')).toBeVisible();
  });
});
