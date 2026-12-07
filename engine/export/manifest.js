export const ENGINE_VERSION = '1.0.0';

/**
 * Creates a publishable M10 game bundle manifest with zero copy protection
 * and zero platform dependency.
 *
 * @param {{
 *   gameId: string,
 *   version?: string,
 *   authorId?: string,
 *   license?: string,
 *   entryScene: string,
 *   totalSizeBytes: number,
 *   recommendedTier?: 'low' | 'medium' | 'high',
 * }} params
 */
export function createBundleManifest({
  gameId,
  version = '1.0.0',
  authorId = 'unknown',
  license = 'CC0-1.0',
  entryScene,
  totalSizeBytes,
  recommendedTier = 'medium',
}) {
  if (!gameId || typeof gameId !== 'string') throw new Error('manifest.gameId is required');
  if (!entryScene || typeof entryScene !== 'string') throw new Error('manifest.entryScene is required');
  if (!Number.isInteger(totalSizeBytes) || totalSizeBytes <= 0) throw new Error('manifest.totalSizeBytes must be a positive integer');

  return {
    format: 'voidwright-bundle',
    gameId,
    version,
    authorId,
    license,
    engineVersion: ENGINE_VERSION,
    entryScene,
    totalSizeBytes,
    recommendedTier,
    copyProtection: false,
  };
}
