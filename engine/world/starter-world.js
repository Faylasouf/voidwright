/**
 * Bundled starter scene matching worlds/home-nebula.world.json (ADR 0014).
 * Clean empty galaxy environment ready for object imports; zero external requests.
 */
export const HOME_NEBULA_WORLD = Object.freeze({
  format: 'voidwright-world',
  version: '1.0',
  meta: {
    name: 'Home nebula',
    author: 'Voidwright',
    description: 'Clean dark-purple galactic nebula environment with 6,000 deterministic stars. Empty scene ready for object imports.',
    tags: ['starter', 'nebula', 'galaxy', 'empty-starter'],
    worldId: '123e4567-e89b-12d3-a456-426614174000',
    version: '1.0.0',
    authorId: 'voidwright-core',
    license: 'CC0-1.0',
    engineMin: '1.0',
    recommendedTier: 'medium',
  },
  extensions: {},
  sky: {
    seed: 1337,
    baseColor: '#05020f',
    nebula: {
      colors: ['#4b1c85', '#8c1f6a'],
      density: 0.78,
      scale: 2.4,
    },
  },
  stars: {
    seed: 42,
    count: 6000,
    minRadius: 500,
    maxRadius: 1400,
    palette: ['#cfd8ff', '#ffffff', '#e6c8ff', '#ffd9b3'],
    size: 2.1,
  },
  materials: [],
  meshes: [],
  entities: [],
});
