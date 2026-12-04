import { expect, test } from '@playwright/test';

test.describe('Performance & Memory Stress Test', () => {
  test('handles 500+ zombies and 60+ squad power without frame stalls or crashes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.evaluate(() => {
      const dbg = (window as unknown as {
        __GAME_DEBUG__: { spawnStressWave: (z: number, s: number) => void };
      }).__GAME_DEBUG__;
      dbg.spawnStressWave(550, 85);
    });

    // Run 6 seconds of active combat under heavy entity load
    await page.waitForTimeout(6000);

    const stats = await page.evaluate(() => {
      const dbg = (window as unknown as {
        __GAME_DEBUG__: {
          getStats: () => {
            fps: number;
            frameMs: number;
            zombies: number;
            projectiles: number;
            squadCount: number;
            appState: string;
          };
        };
      }).__GAME_DEBUG__;
      return dbg.getStats();
    });

    expect(errors).toEqual([]);
    expect(stats.appState).toBe('PLAYING');
    expect(stats.fps).toBeGreaterThanOrEqual(10); // Headless SwiftShader software WebGL floor
    expect(stats.frameMs).toBeLessThan(120);
  });
});
