// Game Constants and Configuration
// Water level constant for swimming detection
export const WATER_LEVEL = -2.0;

// Grass system constants - Optimized patch-based approach
export const GRASS_CONFIG = {
    // Patch system for better performance
    PATCH_COUNT: 8000, // Number of grass patches instead of individual blades
    BLADES_PER_PATCH: 5, // Individual blades per patch clump
    PATCH_RADIUS: 0.25, // Size of each patch
    
    // Individual blade settings (smaller for denser look)
    BLADE_HEIGHT: 0.32, // Slightly shorter
    BLADE_WIDTH: 0.06, // Thinner blades
    HEIGHT_VARIATION: 0.3, // More height variation within patches
    
    // Animation
    SWAY_STRENGTH: 0.12, // Gentle swaying
    SWAY_SPEED: 0.8, // Slower movement
    
    // Color variants
    COLOR_VARIANTS: [
        { color: 0x2d5016, weight: 0.35 }, // Dark green
        { color: 0x4a7c23, weight: 0.35 }, // Medium green  
        { color: 0x6ba832, weight: 0.20 }, // Light green
        { color: 0x8b7355, weight: 0.10 }  // Brownish (dry grass)
    ]
};

// Biome system constants
export const BIOMES = {
    LAGOON: { id: 0, name: 'Lagoon', color: 0x40E0D0, props: ['reeds', 'lily_pads'] },
    BEACH: { id: 1, name: 'Beach', color: 0xF4E4BC, props: ['palm_trees', 'driftwood'] },
    TROPICAL_FOREST: { id: 2, name: 'Tropical Forest', color: 0x228B22, props: ['tropical_trees', 'ferns'] },
    ROCKY_CLIFFS: { id: 3, name: 'Rocky Cliffs', color: 0x696969, props: ['rocks', 'sparse_vegetation'] },
    GRASSLAND: { id: 4, name: 'Grassland', color: 0x3C8A33, props: ['grass_patches', 'small_trees'] }
};

// Biome detection thresholds
export const BIOME_THRESHOLDS = {
    LAGOON_HEIGHT: WATER_LEVEL + 0.3,
    BEACH_HEIGHT: WATER_LEVEL + 1.2,
    FOREST_HEIGHT: 4.0,
    CLIFF_SLOPE: 0.08, // Lowered threshold to create more rocky areas
    SHORE_DISTANCE: 0.85 // distance from center as fraction of radius
};
