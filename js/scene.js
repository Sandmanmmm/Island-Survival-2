// Scene and Three.js setup
let scene, camera, renderer, clock;
let totalElapsedTime = 0;
let terrainMesh = null; // new
let terrainGeometry = null; // new
let terrainResolution = 256; // default, will sync with createWorld
let terrainSizeGlobal = 0; // store size for sampling
let waterMesh = null; // for infinite ocean
let waterMaterial = null; // for animation
let directionalLight = null; // store for ocean reflections
let skyMesh = null; // store sky reference

// Water level constant for swimming detection
const WATER_LEVEL = -2.0;

// Grass system constants - Optimized patch-based approach
const GRASS_CONFIG = {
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
const BIOMES = {
    LAGOON: { id: 0, name: 'Lagoon', color: 0x40E0D0, props: ['reeds', 'lily_pads'] },
    BEACH: { id: 1, name: 'Beach', color: 0xF4E4BC, props: ['palm_trees', 'driftwood'] },
    TROPICAL_FOREST: { id: 2, name: 'Tropical Forest', color: 0x228B22, props: ['tropical_trees', 'ferns'] },
    ROCKY_CLIFFS: { id: 3, name: 'Rocky Cliffs', color: 0x696969, props: ['rocks', 'sparse_vegetation'] },
    GRASSLAND: { id: 4, name: 'Grassland', color: 0x3C8A33, props: ['grass_patches', 'small_trees'] }
};

// Biome detection thresholds
const BIOME_THRESHOLDS = {
    LAGOON_HEIGHT: WATER_LEVEL + 0.3,
    BEACH_HEIGHT: WATER_LEVEL + 1.2,
    FOREST_HEIGHT: 4.0,
    CLIFF_SLOPE: 0.15, // Lowered threshold to create more rocky areas
    SHORE_DISTANCE: 0.85 // distance from center as fraction of radius
};

async function initScene() {
    // Scene
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x87CEEB, 10, 100);
    scene.background = new THREE.Color(0x87CEEB); // ensure non-white clear color
    
    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, gameState.player.height, 5);
    
    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);
    
    console.log('[Init] Scene, camera, renderer created');
    
    // Clock for delta time
    clock = new THREE.Clock();
    
    setupLighting();
    console.log('[Init] Lighting set up');
    try {
        await createWorld();
        console.log('[Init] World created');
    } catch (e) {
        console.error('[Init] createWorld failed', e);
    }
    
    // Handle window resize
    window.addEventListener('resize', onWindowResize);
}

// Biome System Functions
function calculateSlope(x, z, geometry, terrainSize, resolution) {
    // Calculate slope by checking neighboring heights
    const step = terrainSize / resolution;
    const stride = resolution + 1;
    
    // Get current position in grid
    const half = terrainSize / 2;
    const localX = (x + half) / step;
    const localZ = (z + half) / step;
    const ix = Math.floor(localX);
    const iz = Math.floor(localZ);
    
    if (ix < 1 || iz < 1 || ix >= resolution - 1 || iz >= resolution - 1) return 0;
    
    const pos = geometry.attributes.position;
    const centerIdx = iz * stride + ix;
    const centerY = pos.getY(centerIdx);
    
    // Sample neighboring heights
    const leftY = pos.getY(iz * stride + (ix - 1));
    const rightY = pos.getY(iz * stride + (ix + 1));
    const upY = pos.getY((iz - 1) * stride + ix);
    const downY = pos.getY((iz + 1) * stride + ix);
    
    // Calculate gradients
    const dx = (rightY - leftY) / (2 * step);
    const dz = (downY - upY) / (2 * step);
    
    // Return slope magnitude
    return Math.sqrt(dx * dx + dz * dz);
}

function detectBiome(x, z, y, normDist, slope, islandRadius, waterLevel) {
    // Lagoon: underwater areas (sea floor with vegetation) - balanced detection
    if (y < waterLevel - 0.05 && y > waterLevel - 2.5 && slope < 0.35 && normDist > 0.25 && normDist < 0.8) {
        return BIOMES.LAGOON;
    }
    
    // Beach: low elevation near shoreline
    if (normDist > BIOME_THRESHOLDS.SHORE_DISTANCE && y < BIOME_THRESHOLDS.BEACH_HEIGHT) {
        return BIOMES.BEACH;
    }
    
    // Rocky Cliffs: steep slopes OR high elevation areas OR specific regions (but not underwater)
    if (slope > BIOME_THRESHOLDS.CLIFF_SLOPE || 
        y > BIOME_THRESHOLDS.FOREST_HEIGHT + 2 || // High elevation areas
        (y > waterLevel + 1 && normDist > 0.4 && normDist < 0.7 && Math.random() < 0.3)) { // Random rocky patches above water
        // Debug log for rocky cliffs detection - increased logging
        if (Math.random() < 0.02) { // Log 2% of detections to see if cliffs are found
            console.log(`Rocky cliff detected at (${x.toFixed(1)}, ${z.toFixed(1)}) with slope ${slope.toFixed(3)}, height ${y.toFixed(1)}`);
        }
        return BIOMES.ROCKY_CLIFFS;
    }
    
    // Tropical Forest: mid elevations with gentle slopes
    if (y > BIOME_THRESHOLDS.BEACH_HEIGHT && y < BIOME_THRESHOLDS.FOREST_HEIGHT && 
        normDist < 0.7 && slope < 0.2) {
        return BIOMES.TROPICAL_FOREST;
    }
    
    // If underwater but not too close to shore, make it lagoon
    if (y < waterLevel - 0.1 && normDist > 0.2) {
        return BIOMES.LAGOON;
    }
    
    // Default to grassland for above-water and shallow shore areas
    return BIOMES.GRASSLAND;
}

function createBiomeTextures() {
    const textures = {};
    
    // Beach sand texture
    textures.beach = createProceduralTexture(256, (x, y) => {
        const noise = (Math.sin(x * 0.1) + Math.sin(y * 0.1)) * 0.1;
        const base = 240 + noise * 15;
        return [base + 10, base, base - 20, 255]; // Sandy color
    });
    
    // Forest texture
    textures.forest = createProceduralTexture(256, (x, y) => {
        const noise = (Math.sin(x * 0.2) + Math.sin(y * 0.2)) * 0.2;
        const base = 80 + noise * 30;
        return [base - 40, base + 60, base - 20, 255]; // Green variations
    });
    
    // Rocky cliff texture - load from rocky.png
    const textureLoader = new THREE.TextureLoader();
    textures.cliff = textureLoader.load(
        'textures/rocky.png',
        (texture) => {
            console.log('Loaded rocky.png for cliff biome texture');
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.repeat.set(8, 8); // Match the repeat pattern of other biome textures
        },
        undefined,
        (error) => {
            console.error('Failed to load rocky.png for cliff biome:', error);
            // Fallback to procedural texture
            textures.cliff = createProceduralTexture(256, (x, y) => {
                const noise = (Math.sin(x * 0.15) + Math.sin(y * 0.15)) * 0.15;
                const base = 120 + noise * 40;
                return [base, base, base, 255]; // Grey variations
            });
        }
    );
    
    // Lagoon texture - load from basegrass.png for underwater sea floor vegetation
    textures.lagoon = textureLoader.load(
        'textures/basegrass.png',
        (texture) => {
            console.log('Loaded basegrass.png for underwater sea floor texture');
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.repeat.set(6, 6); // Moderate tiling for natural look
            texture.minFilter = THREE.LinearMipMapLinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.generateMipmaps = true;
        },
        undefined,
        (error) => {
            console.error('Failed to load basegrass.png for underwater sea floor:', error);
            // Fallback to procedural turquoise texture
            textures.lagoon = createProceduralTexture(256, (x, y) => {
                const noise = (Math.sin(x * 0.05) + Math.sin(y * 0.05)) * 0.05;
                const base = 100 + noise * 20;
                return [base - 40, base + 40, base + 60, 255]; // Turquoise
            });
        }
    );
    
    // Grassland texture - use procedural generation
    textures.grassland = createProceduralTexture(256, (x, y) => {
        const noise = (Math.sin(x * 0.3) + Math.sin(y * 0.3)) * 0.1;
        const base = 90 + noise * 20;
        return [base - 30, base + 50, base - 10, 255]; // Grass green
    });
    
    return textures;
}

function createProceduralTexture(size, colorFunc) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(size, size);
    
    for (let i = 0; i < imageData.data.length; i += 4) {
        const x = (i / 4) % size;
        const y = Math.floor((i / 4) / size);
        const [r, g, b, a] = colorFunc(x, y);
        
        imageData.data[i] = r;
        imageData.data[i + 1] = g;
        imageData.data[i + 2] = b;
        imageData.data[i + 3] = a;
    }
    
    ctx.putImageData(imageData, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 8);
    return texture;
}

function getBiomeColor(biome, height, maxHeight) {
    // Colors for multi-texture shader system
    const baseColor = new THREE.Color();
    const heightFactor = height / maxHeight;
    
    switch (biome.id) {
        case BIOMES.GRASSLAND.id:
            // Green tint for grass texture
            baseColor.setHex(0x80ff80); // Light green tint
            baseColor.offsetHSL(0, 0, -heightFactor * 0.15);
            break;
        case BIOMES.TROPICAL_FOREST.id:
            // Darker green for forest areas
            baseColor.setHex(0x40c040); // Medium green tint
            baseColor.offsetHSL(0, 0, -heightFactor * 0.2);
            break;
        case BIOMES.ROCKY_CLIFFS.id:
            // Neutral white to show rocky texture naturally
            baseColor.setHex(0xffffff); // Pure white - shows rocky.png as-is
            baseColor.offsetHSL(0, 0, heightFactor * 0.1);
            break;
        case BIOMES.BEACH.id:
            // Slight warm tint for sand texture
            baseColor.setHex(0xfff8e0); // Very light warm tint
            baseColor.offsetHSL(0.02, 0.1, (Math.random() - 0.5) * 0.1);
            break;
        case BIOMES.LAGOON.id:
            // Underwater sea floor with vegetation - green-tinted for grass areas
            baseColor.setHex(0xf0ffe0); // Very light green tint
            const depth = Math.max(0, WATER_LEVEL - height);
            baseColor.offsetHSL(0.08, 0.1, -depth * 0.05); // Green hue, slight saturation boost
            break;
        default:
            // Default white
            baseColor.setHex(0xffffff);
            break;
    }
    
    return baseColor;
}

function createPalmTree(x, y, z) {
    const group = new THREE.Group();
    
    // Trunk (with realistic bark texture)
    const trunkGeometry = new THREE.CylinderGeometry(0.3, 0.45, 6, 12);
    try {
        const barkTexture = createBarkTexture('palm');
        const trunkMaterial = new THREE.MeshStandardMaterial({ 
            map: barkTexture,
            color: 0x8B6914, // Golden brown palm bark
            roughness: 0.8,
            metalness: 0.1
        });
        
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = 3;
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        group.add(trunk);
    } catch (error) {
        console.warn('Failed to create bark texture, using fallback:', error);
        // Fallback if texture creation fails
        const trunkMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x8B6914,
            roughness: 0.8,
            metalness: 0.1
        });
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = 3;
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        group.add(trunk);
    }
    
    // Palm fronds (with realistic leaf texture)
    try {
        const frondTexture = createLeafTexture('palm');
        for (let i = 0; i < 7; i++) {
            const frondGeometry = new THREE.ConeGeometry(0.12, 3.2, 6);
            const frondMaterial = new THREE.MeshStandardMaterial({ 
                map: frondTexture,
                color: 0x228B22, // Forest green palm fronds
                roughness: 0.6,
                metalness: 0.0,
                transparent: true,
                alphaTest: 0.3
            });
                
            const frond = new THREE.Mesh(frondGeometry, frondMaterial);
            frond.position.y = 5.6;
            frond.rotation.z = (i / 7) * Math.PI * 2;
            frond.rotation.x = Math.PI / 3.2;
            frond.castShadow = true;
            frond.receiveShadow = true;
            group.add(frond);
        }
    } catch (error) {
        console.warn('Failed to create leaf texture, using fallback:', error);
        // Fallback if texture creation fails
        for (let i = 0; i < 7; i++) {
            const frondGeometry = new THREE.ConeGeometry(0.12, 3.2, 6);
            const frondMaterial = new THREE.MeshStandardMaterial({ 
                color: 0x228B22,
                roughness: 0.6,
                metalness: 0.0
            });
                
            const frond = new THREE.Mesh(frondGeometry, frondMaterial);
            frond.position.y = 5.6;
            frond.rotation.z = (i / 7) * Math.PI * 2;
            frond.rotation.x = Math.PI / 3.2;
            frond.castShadow = true;
            frond.receiveShadow = true;
            group.add(frond);
        }
    }
    
    // Coconuts (with realistic brown color)
    const coconutCount = 2 + Math.floor(Math.random() * 3);
    for (let c = 0; c < coconutCount; c++) {
        const nutGeo = new THREE.SphereGeometry(0.25, 8, 6);
        const nutMat = new THREE.MeshStandardMaterial({ 
            color: 0x3d2b1f, // Realistic brown coconuts
            roughness: 0.9,
            metalness: 0.0
        });
        const nut = new THREE.Mesh(nutGeo, nutMat);
        nut.position.set(
            (Math.random() - 0.5) * 1.2,
            5.2 + Math.random() * 0.4,
            (Math.random() - 0.5) * 1.2
        );
        nut.castShadow = true;
        nut.receiveShadow = true;
        nut.userData.type = 'coconut'; // marker for future collection
        group.add(nut);
    }
    group.position.set(x, y, z);
    group.userData.biome = 'beach';
    return group;
}

function createDriftwood(x, y, z) {
    const geometry = new THREE.CylinderGeometry(0.2, 0.3, 2, 8);
    const material = new THREE.MeshLambertMaterial({ color: 0x8B7355 });
    const log = new THREE.Mesh(geometry, material);
    log.rotation.z = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    log.rotation.y = Math.random() * Math.PI * 2;
    log.position.set(x, y + 0.2, z);
    log.castShadow = true;
    return log;
}

function createSeashellCluster(x, y, z) {
    const group = new THREE.Group();
    const shellVariants = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < shellVariants; i++) {
        const shellGeo = new THREE.ConeGeometry(0.15 + Math.random()*0.07, 0.25 + Math.random()*0.1, 6);
        const hueShift = Math.random() * 0.1;
        const shellColor = new THREE.Color().setHSL(0.06 + hueShift, 0.4 + Math.random()*0.2, 0.85);
        const shellMat = new THREE.MeshLambertMaterial({ color: shellColor });
        const shell = new THREE.Mesh(shellGeo, shellMat);
        shell.position.set(
            (Math.random() - 0.5) * 1,
            0.05,
            (Math.random() - 0.5) * 1
        );
        shell.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.4;
        shell.rotation.z = Math.random() * Math.PI * 2;
        shell.castShadow = false;
        group.add(shell);
    }
    group.position.set(x, y, z);
    group.userData.biome = 'beach';
    group.userData.type = 'seashells'; // marker
    return group;
}

function createBeachBoulder(x, y, z) {
    const geo = new THREE.DodecahedronGeometry(0.8 + Math.random()*1.2, 0);
    
    // Load rocky texture from PNG file
    const textureLoader = new THREE.TextureLoader();
    const rockyTexture = textureLoader.load('textures/rocky.png');
    rockyTexture.wrapS = THREE.RepeatWrapping;
    rockyTexture.wrapT = THREE.RepeatWrapping;
    rockyTexture.repeat.set(1.2, 1.2); // Slightly larger tiling for beach rocks
    
    // Use PBR material for realistic rock appearance
    const mat = new THREE.MeshStandardMaterial({ 
        map: rockyTexture,
        color: 0xffffff, // Pure white - show rocky.png texture as-is
        roughness: 0.85, // Slightly smoother due to water erosion
        metalness: 0.03 // Very slight metallic reflection
    });
    
    const rock = new THREE.Mesh(geo, mat);
    rock.position.set(x, y + 0.4, z);
    rock.rotation.set(Math.random()*Math.PI, Math.random()*Math.PI, Math.random()*Math.PI);
    rock.scale.multiplyScalar(1 + Math.random()*0.5);
    rock.castShadow = true;
    rock.userData.biome = 'beach';
    rock.userData.type = 'beach_rock';
    return rock;
}

// Update biome prop creation for BEACH
function createBiomeProps(biome, x, z, y) {
    const props = [];
    const density = 0.1; // Increased density for testing - was 0.02
    
    if (Math.random() > density) return props;
    
    switch (biome.id) {
        case BIOMES.BEACH.id: {
            const roll = Math.random();
            if (roll < 0.35) {
                props.push(createPalmTree(x, y, z)); // includes coconuts
            } else if (roll < 0.55) {
                props.push(createDriftwood(x, y, z));
            } else if (roll < 0.8) {
                props.push(createSeashellCluster(x, y, z));
            } else {
                props.push(createBeachBoulder(x, y, z));
            }
            break;
        }
        case BIOMES.TROPICAL_FOREST.id: {
            if (Math.random() < 0.8) props.push(createTropicalTree(x, y, z)); else props.push(createFern(x, y, z));
            break;
        }
        case BIOMES.ROCKY_CLIFFS.id: {
            console.log('ROCKY CLIFFS biome detected - attempting to create rock');
            // Increased spawn rate for debugging
            if (Math.random() < 0.8) {
                console.log('Creating rock in rocky cliffs biome');
                const rock = createRockNew(x, y, z);
                console.log('Rock created successfully:', !!rock);
                props.push(rock);
            } else if (Math.random() < 0.3) {
                props.push(createSparseVegetation(x, y, z));
            }
            break;
        }
        case BIOMES.LAGOON.id: {
            if (Math.random() < 0.5) props.push(createReeds(x, y, z));
            break;
        }
        case BIOMES.GRASSLAND.id: {
            if (Math.random() < 0.3) props.push(createSmallTree(x, y, z));
            break;
        }
    }
    return props;
}

// Biome-specific prop creation functions

function createTropicalTree(x, y, z) {
    const group = new THREE.Group();
    
    // Load bark texture from PNG file
    const textureLoader = new THREE.TextureLoader();
    const barkTexture = textureLoader.load('textures/bark.png');
    barkTexture.wrapS = THREE.RepeatWrapping;
    barkTexture.wrapT = THREE.RepeatWrapping;
    barkTexture.repeat.set(1, 2);
    
    // Trunk with PNG bark texture
    const trunkGeometry = new THREE.CylinderGeometry(0.4, 0.6, 5, 12);
    const trunkMaterial = new THREE.MeshStandardMaterial({ 
        map: barkTexture,
        roughness: 0.8,
        metalness: 0.1
    });
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = 2.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);
    
    // Create tropical leaf texture
    const leafTexture = createLeafTexture('tropical');
    
    // Canopy - multiple spheres for tropical look with texture
    for (let i = 0; i < 3; i++) {
        const canopyGeometry = new THREE.SphereGeometry(1.5 + Math.random() * 0.5, 12, 8);
        const canopyMaterial = new THREE.MeshStandardMaterial({ 
            map: leafTexture,
            transparent: true,
            alphaTest: 0.3,
            roughness: 0.8,
            metalness: 0.0
        });
        const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
        canopy.position.set(
            (Math.random() - 0.5) * 2,
            4 + Math.random(),
            (Math.random() - 0.5) * 2
        );
        canopy.castShadow = true;
        canopy.receiveShadow = true;
        group.add(canopy);
    }
    
    group.position.set(x, y, z);
    return group;
}

function createDriftwood(x, y, z) {
    const geometry = new THREE.CylinderGeometry(0.2, 0.3, 2, 8);
    const material = new THREE.MeshLambertMaterial({ color: 0x8B7355 });
    const log = new THREE.Mesh(geometry, material);
    log.rotation.z = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    log.rotation.y = Math.random() * Math.PI * 2;
    log.position.set(x, y + 0.2, z);
    log.castShadow = true;
    return log;
}

function createReeds(x, y, z) {
    const group = new THREE.Group();
    
    for (let i = 0; i < 3 + Math.random() * 3; i++) {
        const reedGeometry = new THREE.CylinderGeometry(0.05, 0.08, 1.5, 6);
        const reedMaterial = new THREE.MeshLambertMaterial({ color: 0x228B22 });
        const reed = new THREE.Mesh(reedGeometry, reedMaterial);
        reed.position.set(
            (Math.random() - 0.5) * 1,
            0.75,
            (Math.random() - 0.5) * 1
        );
        reed.rotation.z = (Math.random() - 0.5) * 0.3;
        group.add(reed);
    }
    
    group.position.set(x, y, z);
    return group;
}

function createFern(x, y, z) {
    const group = new THREE.Group();
    
    // Simple fern using cones
    for (let i = 0; i < 4; i++) {
        const frondGeometry = new THREE.ConeGeometry(0.3, 1, 4);
        const frondMaterial = new THREE.MeshLambertMaterial({ color: 0x228B22 });
        const frond = new THREE.Mesh(frondGeometry, frondMaterial);
        frond.position.y = 0.5;
        frond.rotation.y = (i / 4) * Math.PI * 2;
        frond.rotation.x = Math.PI / 6;
        group.add(frond);
    }
    
    group.position.set(x, y, z);
    return group;
}

function createSparseVegetation(x, y, z) {
    const geometry = new THREE.SphereGeometry(0.3, 6, 4);
    const material = new THREE.MeshLambertMaterial({ color: 0x556B2F });
    const bush = new THREE.Mesh(geometry, material);
    bush.position.set(x, y + 0.2, z);
    bush.scale.set(1, 0.6, 1);
    return bush;
}

function createRockNew(x, y, z) {
    console.log('=== CREATEROCKNEW FUNCTION CALLED ===');
    console.log('Creating rock at:', x, y, z);
    
    try {
        const geometry = new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.5, 0);
        console.log('Geometry created successfully');
        
        // Load texture synchronously using the pre-loaded global texture
        let material;
        if (globalRockyTexture) {
            console.log('Using global rocky texture');
            material = new THREE.MeshStandardMaterial({ 
                map: globalRockyTexture,
                roughness: 0.9,
                metalness: 0.05
            });
        } else {
            console.log('No global texture, loading individual texture');
            // Fallback: load texture for this specific rock
            const textureLoader = new THREE.TextureLoader();
            const rockyTexture = textureLoader.load('textures/rocky.png');
            rockyTexture.wrapS = THREE.RepeatWrapping;
            rockyTexture.wrapT = THREE.RepeatWrapping;
            rockyTexture.repeat.set(1, 1);
            
            material = new THREE.MeshStandardMaterial({ 
                map: rockyTexture,
                roughness: 0.9,
                metalness: 0.05
            });
        }
        
        console.log('Material created successfully with texture:', !!material.map);
        
        const rock = new THREE.Mesh(geometry, material);
        rock.position.set(x, y + 0.3, z);
        rock.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI * 2,
            Math.random() * Math.PI
        );
        rock.scale.set(
            0.8 + Math.random() * 0.4,
            0.6 + Math.random() * 0.4,
            0.8 + Math.random() * 0.4
        );
        rock.castShadow = true;
        
        console.log('Rock mesh created successfully, returning');
        return rock;
        
    } catch (error) {
        console.error('ERROR in createRockNew function:', error);
        return null;
    }
}

function createSmallTree(x, y, z) {
    const group = new THREE.Group();
    
    // Create realistic bark texture for small tree trunk
    const barkTexture = createBarkTexture('oak');
    barkTexture.wrapS = THREE.RepeatWrapping;
    barkTexture.wrapT = THREE.RepeatWrapping;
    barkTexture.repeat.set(1, 1);
    
    // Small trunk with texture
    const trunkGeometry = new THREE.CylinderGeometry(0.15, 0.2, 2, 8);
    const trunkMaterial = new THREE.MeshStandardMaterial({ 
        map: barkTexture,
        roughness: 0.8,
        metalness: 0.1
    });
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = 1;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);
    
    // Create small leaf texture
    const leafTexture = createLeafTexture('oak');
    
    // Small canopy with texture
    const canopyGeometry = new THREE.SphereGeometry(1, 8, 6);
    const canopyMaterial = new THREE.MeshStandardMaterial({ 
        map: leafTexture,
        transparent: true,
        alphaTest: 0.3,
        roughness: 0.8,
        metalness: 0.0
    });
    const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
    canopy.position.y = 2;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    group.add(canopy);
    
    group.position.set(x, y, z);
    return group;
}

// Helper function to get height at a specific position during terrain generation
function getHeightAtPosition(x, z, geometry, terrainSize, resolution) {
    const half = terrainSize / 2;
    if (x < -half || x > half || z < -half || z > half) return null;
    
    const step = terrainSize / resolution;
    const localX = (x + half) / step;
    const localZ = (z + half) / step;
    const ix = Math.floor(localX);
    const iz = Math.floor(localZ);
    
    if (ix < 0 || iz < 0 || ix >= resolution || iz >= resolution) return null;
    
    const stride = resolution + 1;
    const idx = iz * stride + ix;
    return geometry.attributes.position.getY(idx);
}

// Grass System Implementation
class GrassSystem {
    constructor() {
        this.grassMeshes = []; // Array of different grass variant meshes
        this.grassMaterials = []; // Array of different grass materials  
        this.grassGeometry = null;
        this.textureVariants = []; // Store loaded texture variants
        this.instanceMatrices = [];
        this.swayData = [];
        this.totalElapsedTime = 0;
    }

    async createGrassTextureVariants() {
        console.log('Creating grass texture variants...');
        const textureLoader = new THREE.TextureLoader();
        const variants = [];
        
        // List of grass texture files for props (removed basegrass.png)
        const grassTextures = [
            'textures/grass_blades.png',
            'textures/grass2.png'
        ];
        
        // Load each texture variant
        for (let i = 0; i < grassTextures.length; i++) {
            try {
                const texture = await new Promise((resolve, reject) => {
                    textureLoader.load(
                        grassTextures[i],
                        (texture) => {
                            console.log(`SUCCESS: Loaded grass prop variant ${i + 1}: ${grassTextures[i]}`);
                            texture.wrapS = THREE.RepeatWrapping;
                            texture.wrapT = THREE.ClampToEdgeWrapping;
                            texture.generateMipmaps = false;
                            texture.minFilter = THREE.LinearFilter;
                            texture.magFilter = THREE.LinearFilter;
                            resolve(texture);
                        },
                        undefined,
                        (error) => {
                            console.warn(`Failed to load grass variant ${grassTextures[i]}:`, error);
                            reject(error);
                        }
                    );
                });
                variants.push(texture);
            } catch (error) {
                console.warn(`Skipping grass variant ${grassTextures[i]} due to loading error`);
            }
        }
        
        // If no PNG textures loaded, create fallback canvas texture
        if (variants.length === 0) {
            console.log('No PNG grass prop textures loaded, creating canvas fallback');
            variants.push(this.createCanvasGrassTexture());
        }
        
        console.log(`Created ${variants.length} grass prop texture variants`);
        return variants;
    }

    createGrassTexture() {
        // Legacy function - now redirects to variant system
        return this.createGrassTextureVariants().then(variants => variants[0]);
    }

    createCanvasGrassTexture() {
        // Fallback canvas-based texture
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        
        // Clear with transparent background
        ctx.clearRect(0, 0, 256, 256);
        
        // Create grass blades similar to the external script
        for (let i = 0; i < 8; i++) {
            const x = 32 + i * 28;
            const width = 8 + Math.random() * 4;
            const height = 200 + Math.random() * 40;
            
            // Create gradient from dark green base to light green tip
            const gradient = ctx.createLinearGradient(0, 256, 0, 256 - height);
            gradient.addColorStop(0, '#2d5016'); // Dark green base
            gradient.addColorStop(0.3, '#4a7c2a'); // Medium green
            gradient.addColorStop(0.7, '#6ba03a'); // Light green
            gradient.addColorStop(1, '#8bc34a'); // Very light tip
            
            ctx.fillStyle = gradient;
            
            // Draw tapered blade
            ctx.beginPath();
            ctx.moveTo(x - width/2, 256);
            ctx.lineTo(x + width/2, 256);
            ctx.lineTo(x + width/4, 256 - height);
            ctx.lineTo(x - width/4, 256 - height);
            ctx.closePath();
            ctx.fill();
            
            // Add subtle outline
            ctx.strokeStyle = 'rgba(30, 60, 20, 0.3)';
            ctx.lineWidth = 0.5;
            ctx.stroke();
        }
        
        // Create texture from canvas
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.format = THREE.RGBAFormat;
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        
        return texture;
    }

    async createGrassVariantMaterials() {
        console.log('Creating grass variant materials...');
        this.textureVariants = await this.createGrassTextureVariants();
        
        const materials = [];
        
        for (let i = 0; i < this.textureVariants.length; i++) {
            const texture = this.textureVariants[i];
            console.log(`Creating material for variant ${i + 1}:`, texture);
            
            const material = new THREE.MeshStandardMaterial({
                map: texture,
                transparent: true,
                alphaTest: 0.3,
                side: THREE.DoubleSide,
                roughness: 0.9,
                metalness: 0.0,
                depthWrite: false,
                envMapIntensity: 0.1
            });

            // Add wind animation via shader modification
            material.onBeforeCompile = (shader) => {
                shader.uniforms.time = { value: 0.0 };
                shader.uniforms.swayStrength = { value: GRASS_CONFIG.SWAY_STRENGTH };
                shader.uniforms.swaySpeed = { value: GRASS_CONFIG.SWAY_SPEED };

                // Add custom attributes to vertex shader
                shader.vertexShader = shader.vertexShader.replace(
                    '#include <common>',
                    `
                    #include <common>
                    uniform float time;
                    uniform float swayStrength;
                    uniform float swaySpeed;
                    attribute float swayPhase;
                    `
                );

                shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `
                    #include <begin_vertex>
                    
                    // Apply wind sway animation
                    float swayAmount = sin(time * swaySpeed + swayPhase) * swayStrength;
                    swayAmount *= smoothstep(0.0, 1.0, uv.y); // More sway at top of blade
                    
                    // Apply sway in world space
                    vec3 worldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
                    worldPos.x += swayAmount;
                    worldPos.z += swayAmount * 0.5;
                    
                    transformed = (inverse(modelMatrix) * vec4(worldPos, 1.0)).xyz;
                    `
                );

                material.userData.shader = shader;
            };
            
            materials.push(material);
        }
        
        this.grassMaterials = materials;
        console.log(`Created ${materials.length} grass variant materials`);
        return materials;
    }

    createGrassGeometry() {
        // Create a grass patch geometry with multiple blades per patch
        const patchGeometry = new THREE.BufferGeometry();
        
        const segments = 4; // Reduced segments for performance
        const bladesPerPatch = GRASS_CONFIG.BLADES_PER_PATCH;
        const patchRadius = GRASS_CONFIG.PATCH_RADIUS;
        
        const vertices = [];
        const normals = [];
        const uvs = [];
        const indices = [];
        
        // Create multiple blades within the patch
        for (let bladeIndex = 0; bladeIndex < bladesPerPatch; bladeIndex++) {
            const baseVertexIndex = vertices.length / 3;
            
            // Random position within patch radius
            const angle = (bladeIndex / bladesPerPatch) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
            const radius = Math.random() * patchRadius;
            const offsetX = Math.cos(angle) * radius;
            const offsetZ = Math.sin(angle) * radius;
            
            // Vary blade properties
            const width = GRASS_CONFIG.BLADE_WIDTH * (0.8 + Math.random() * 0.4);
            const height = GRASS_CONFIG.BLADE_HEIGHT * (0.7 + Math.random() * GRASS_CONFIG.HEIGHT_VARIATION);
            
            // Create vertices for this blade
            for (let i = 0; i <= segments; i++) {
                const t = i / segments;
                const y = t * height;
                
                // Taper the width from base to tip
                const currentWidth = width * (1 - t * 0.8);
                
                // Add slight curve and random lean
                const curve = Math.sin(t * Math.PI * 0.3) * 0.08;
                const lean = (Math.random() - 0.5) * 0.1;
                
                // Left and right vertices with patch offset
                vertices.push(-currentWidth / 2 + offsetX, y, curve + offsetZ + lean);
                vertices.push(currentWidth / 2 + offsetX, y, curve + offsetZ + lean);
                
                // Normals pointing mostly up
                normals.push(0, 0.95, 0.05);
                normals.push(0, 0.95, 0.05);
                
                // UVs - spread across texture for variation
                const uOffset = (bladeIndex / bladesPerPatch) * 0.8;
                uvs.push(uOffset, t);
                uvs.push(uOffset + 0.2, t);
            }
            
            // Create triangular faces for this blade
            for (let i = 0; i < segments; i++) {
                const base = baseVertexIndex + i * 2;
                
                // Two triangles per segment
                indices.push(base, base + 1, base + 2);
                indices.push(base + 1, base + 3, base + 2);
            }
        }
        
        patchGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        patchGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        patchGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        patchGeometry.setIndex(indices);
        
        patchGeometry.computeVertexNormals();
        
        return patchGeometry;
    }

    isValidGrassPosition(biome, height, slope) {
        // Only place grass patches in appropriate biomes - higher acceptance rates since patches are more efficient
        if (biome.id === BIOMES.LAGOON.id) return false; // No grass in water
        if (biome.id === BIOMES.ROCKY_CLIFFS.id && slope > 0.3) return false; // No grass on very steep cliffs
        if (height < WATER_LEVEL + 0.05) return false; // No grass very near water
        
        // Higher density for patch system - each patch represents multiple blades
        switch (biome.id) {
            case BIOMES.GRASSLAND.id: return Math.random() < 0.98; // Nearly full coverage
            case BIOMES.TROPICAL_FOREST.id: return Math.random() < 0.92; // Very high density
            case BIOMES.BEACH.id: return Math.random() < 0.4; // Moderate density, more beach grass
            case BIOMES.ROCKY_CLIFFS.id: return Math.random() < 0.3; // Sparse but more than before
            default: return Math.random() < 0.8; // High density
        }
    }

    async populateGrass(scene, terrain, terrainSize, resolution) {
        console.log('Populating grass system with texture variants...');
        
        this.grassGeometry = this.createGrassGeometry();
        await this.createGrassVariantMaterials();
        
        const numVariants = this.grassMaterials.length;
        const patchesPerVariant = Math.floor(GRASS_CONFIG.PATCH_COUNT / numVariants);
        let totalPatchesCreated = 0;
        
        console.log(`Creating ${numVariants} grass variants with ~${patchesPerVariant} patches each...`);
        
        // Create one instanced mesh for each variant
        for (let variantIndex = 0; variantIndex < numVariants; variantIndex++) {
            const material = this.grassMaterials[variantIndex];
            const patchesThisVariant = (variantIndex === numVariants - 1) ? 
                GRASS_CONFIG.PATCH_COUNT - totalPatchesCreated : // Last variant gets remaining patches
                patchesPerVariant;
            
            console.log(`Creating variant ${variantIndex + 1} with ${patchesThisVariant} patches`);
            
            // Create instanced mesh for this variant
            const grassMesh = new THREE.InstancedMesh(
                this.grassGeometry,
                material,
                patchesThisVariant
            );
            
            let instanceCount = 0;
            const maxAttempts = patchesThisVariant * 2;
            let attempts = 0;
            const swayPhases = [];
            
            while (instanceCount < patchesThisVariant && attempts < maxAttempts) {
                attempts++;
                
                // Create grass patches with better distribution
                let x, z;
                
                if (Math.random() < 0.9) {
                    // 90% chance for clustered distribution
                    const angle = Math.random() * Math.PI * 2;
                    const radius = Math.sqrt(Math.random()) * gameState.world.islandRadius * 0.85;
                    
                    // Tighter clustering for denser appearance
                    const clusterRadius = 0.4 + Math.random() * 1.2;
                    const clusterAngle = Math.random() * Math.PI * 2;
                    
                    x = Math.cos(angle) * radius + Math.cos(clusterAngle) * clusterRadius;
                    z = Math.sin(angle) * radius + Math.sin(clusterAngle) * clusterRadius;
                } else {
                    // 10% chance for random placement to fill gaps
                    const angle = Math.random() * Math.PI * 2;
                    const radius = Math.sqrt(Math.random()) * gameState.world.islandRadius * 0.85;
                    x = Math.cos(angle) * radius;
                    z = Math.sin(angle) * radius;
                }
                
                // Get terrain height and properties
                const height = getTerrainHeight(x, z);
                if (height === -2) continue; // Skip if no valid height
                
                const slope = calculateSlope(x, z, terrain.geometry, terrainSize, resolution);
                const dist = Math.sqrt(x * x + z * z);
                const normDist = dist / gameState.world.islandRadius;
                
                // Detect biome
                const biome = detectBiome(x, z, height, normDist, slope, gameState.world.islandRadius, WATER_LEVEL);
                
                // Check if valid grass position with higher acceptance for patches
                if (!this.isValidGrassPosition(biome, height, slope)) continue;
                
                // Create instance matrix for patch
                const matrix = new THREE.Matrix4();
                const position = new THREE.Vector3(x, height, z);
                
                // Rotation - patches can have more varied orientations
                const rotationY = Math.random() * Math.PI * 2;
                const rotationZ = (Math.random() - 0.5) * 0.3; // Natural lean
                const rotationX = (Math.random() - 0.5) * 0.2; // Forward/back lean
                const rotation = new THREE.Euler(rotationX, rotationY, rotationZ);
                
                // Scale - patches are larger but with good variation
                const baseScale = 0.8 + Math.random() * 0.6; // Slightly larger patches
                const heightScale = 0.8 + Math.random() * 0.8; // Height variation
                const widthScale = baseScale * (0.9 + Math.random() * 0.3); // Consistent width
                const scale = new THREE.Vector3(widthScale, heightScale, widthScale);
                
                matrix.compose(position, new THREE.Quaternion().setFromEuler(rotation), scale);
                
                // Set instance matrix
                grassMesh.setMatrixAt(instanceCount, matrix);
                
                // Store sway data for patch animation
                swayPhases.push(Math.random() * Math.PI * 2);
                
                instanceCount++;
            }
            
            // Update instance attributes for this variant mesh
            grassMesh.instanceMatrix.needsUpdate = true;
            
            // Add custom attribute for sway animation
            const swayAttribute = new THREE.InstancedBufferAttribute(new Float32Array(swayPhases), 1);
            this.grassGeometry.setAttribute(`swayPhase_${variantIndex}`, swayAttribute);
            
            // Add to scene
            grassMesh.castShadow = false; // Grass doesn't cast shadows for performance
            grassMesh.receiveShadow = true;
            scene.add(grassMesh);
            
            this.grassMeshes.push(grassMesh);
            totalPatchesCreated += instanceCount;
            
            console.log(`Created variant ${variantIndex + 1}: ${instanceCount} patches`);
        }
        
        console.log(`Total: ${totalPatchesCreated} grass patches across ${numVariants} variants (${totalPatchesCreated * GRASS_CONFIG.BLADES_PER_PATCH} total blades)`);
        return this.grassMeshes;
    }

    getGrassColor(biome) {
        // Select color variant based on weights
        let random = Math.random();
        for (const variant of GRASS_CONFIG.COLOR_VARIANTS) {
            random -= variant.weight;
            if (random <= 0) {
                const color = new THREE.Color(variant.color);
                
                // Add biome-specific tinting
                switch (biome.id) {
                    case BIOMES.BEACH.id:
                        color.offsetHSL(0, -0.2, 0.1); // Lighter, less saturated
                        break;
                    case BIOMES.TROPICAL_FOREST.id:
                        color.offsetHSL(0, 0.1, -0.1); // More saturated, darker
                        break;
                    case BIOMES.ROCKY_CLIFFS.id:
                        color.offsetHSL(0, -0.3, -0.2); // Much less saturated, darker
                        break;
                }
                
                return color;
            }
        }
        return new THREE.Color(GRASS_CONFIG.COLOR_VARIANTS[0].color);
    }

    updateAnimation(deltaTime) {
        if (!this.grassMaterials || this.grassMaterials.length === 0) return;
        
        this.totalElapsedTime += deltaTime;
        
        // Update animation for all grass material variants
        for (const material of this.grassMaterials) {
            if (material && material.userData.shader) {
                material.userData.shader.uniforms.time.value = this.totalElapsedTime;
            }
        }
    }

    dispose() {
        // Clean up all grass mesh variants
        for (const grassMesh of this.grassMeshes) {
            if (grassMesh) {
                grassMesh.parent?.remove(grassMesh);
            }
        }
        
        // Clean up geometry and materials
        if (this.grassGeometry) {
            this.grassGeometry.dispose();
        }
        
        for (const material of this.grassMaterials) {
            if (material) {
                material.dispose();
            }
        }
        
        // Clean up textures
        for (const texture of this.textureVariants) {
            if (texture) {
                texture.dispose();
            }
        }
        
        // Clear arrays
        this.grassMeshes = [];
        this.grassMaterials = [];
        this.textureVariants = [];
    }
}

// Global grass system instance
let grassSystem = null;

// Global biome textures for use by individual objects
let globalBiomeTextures = null;

// Global rocky texture cache for immediate use
let globalRockyTexture = null;

function setupLighting() {
    // Hemisphere light for balanced ambient fill (sky + ground bounce)
    const hemisphereLight = new THREE.HemisphereLight(
        0x87CEEB, // Sky color (light blue)
        0x8B4513, // Ground color (earth brown)
        0.4       // Intensity
    );
    scene.add(hemisphereLight);
    
    // Soft ambient light for additional fill
    const ambientLight = new THREE.AmbientLight(0x404040, 0.8); // Reduced since we have hemisphere
    scene.add(ambientLight);
    
    // Directional light (sun) with enhanced shadow configuration
    directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(50, 100, 50);
    directionalLight.castShadow = true;
    
    // Enhanced shadow configuration
    directionalLight.shadow.mapSize.width = 4096;  // Higher resolution for crisp shadows
    directionalLight.shadow.mapSize.height = 4096;
    directionalLight.shadow.bias = -0.0005;        // Reduce shadow acne
    directionalLight.shadow.normalBias = 0.02;     // Additional acne prevention
    directionalLight.shadow.radius = 3;            // Soft shadow edges
    
    // Shadow camera configuration - will be dynamically adjusted
    const shadowCamera = directionalLight.shadow.camera;
    shadowCamera.near = 1;
    shadowCamera.far = 800;
    shadowCamera.left = -200;
    shadowCamera.right = 200;
    shadowCamera.top = 200;
    shadowCamera.bottom = -200;
    
    scene.add(directionalLight);
    
    // Store shadow camera for dynamic updates
    window.shadowCamera = shadowCamera;
    
    // Create visible sun in the sky
    createSun();
}

function createSun() {
    // Helper to create a grayscale radial gradient (used for tinting via material color)
    function createRadialTexture(resolution = 128, innerRadius = 0, outerRadius = 60, centerAlpha = 1.0, edgeAlpha = 0.0, falloffPower = 1.4) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = resolution;
        const ctx = canvas.getContext('2d');
        const cx = resolution / 2;
        const cy = resolution / 2;
        const grad = ctx.createRadialGradient(cx, cy, innerRadius, cx, cy, outerRadius);
        grad.addColorStop(0, `rgba(255,255,255,${centerAlpha})`);
        grad.addColorStop(0.5, `rgba(255,255,255,${(centerAlpha+edgeAlpha)/2})`);
        grad.addColorStop(1, `rgba(255,255,255,${edgeAlpha})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0,0,resolution,resolution);
        const tex = new THREE.CanvasTexture(canvas);
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        return tex;
    }

    // Core (normal blending preserves color hue) & halo (additive for glow)
    const coreTexture = createRadialTexture(128, 0, 60, 1.0, 0.0, 1.2);
    const haloTexture = createRadialTexture(256, 20, 120, 0.45, 0.0, 1.8);
    const farHaloTexture = createRadialTexture(512, 40, 250, 0.25, 0.0, 2.0);

    const coreMaterial = new THREE.SpriteMaterial({
        map: coreTexture,
        transparent: true,
        blending: THREE.NormalBlending,
        depthTest: true,
        depthWrite: false
    });

    const haloMaterial = new THREE.SpriteMaterial({
        map: haloTexture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false, // ensure glow remains visible even behind tall geometry silhouettes
        depthWrite: false
    });

    const farHaloMaterial = new THREE.SpriteMaterial({
        map: farHaloTexture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false
    });

    window.sunCoreSprite = new THREE.Sprite(coreMaterial);
    window.sunHaloSprite = new THREE.Sprite(haloMaterial);
    window.sunFarHaloSprite = new THREE.Sprite(farHaloMaterial);
    // Keep backward compatibility
    window.sunSprite = window.sunCoreSprite;

    window.sunCoreSprite.scale.set(28, 28, 1);
    window.sunHaloSprite.scale.set(95, 95, 1);
    window.sunFarHaloSprite.scale.set(170, 170, 1);
    window.sunCoreSprite.renderOrder = -1;
    window.sunHaloSprite.renderOrder = -2; // Slightly behind core
    window.sunFarHaloSprite.renderOrder = -3; // Farthest glow

    scene.add(window.sunFarHaloSprite);
    scene.add(window.sunHaloSprite);
    scene.add(window.sunCoreSprite);

    updateSunPosition();
}

async function createWorld() {
    // Create skybox first for ocean reflections
    createSkybox();
    
    // Pre-load rocky texture for individual objects
    console.log('Pre-loading rocky texture...');
    const preLoader = new THREE.TextureLoader();
    try {
        globalRockyTexture = await new Promise((resolve, reject) => {
            preLoader.load(
                'textures/rocky.png',
                (texture) => {
                    console.log('SUCCESS: Pre-loaded rocky.png for individual objects');
                    console.log('Texture details:', texture.image.width, 'x', texture.image.height);
                    texture.wrapS = THREE.RepeatWrapping;
                    texture.wrapT = THREE.RepeatWrapping;
                    texture.repeat.set(1, 1);
                    resolve(texture);
                },
                (progress) => {
                    console.log('Loading progress:', progress);
                },
                (error) => {
                    console.error('FAILED to pre-load rocky.png:', error);
                    reject(error);
                }
            );
        });
        console.log('Rocky texture pre-loading completed successfully');
    } catch (error) {
        console.error('Failed to pre-load rocky texture:', error);
        globalRockyTexture = null;
    }
    
    // Remove old island/beach geometry creation and replace with procedural terrain
    // --- Procedural Island Terrain ---
    const terrainSize = gameState.world.islandRadius * 2; // square plane covering island area
    terrainSizeGlobal = terrainSize; // store
    const resolution = 256; // segments for detail
    terrainResolution = resolution;
    const geometry = new THREE.PlaneGeometry(terrainSize, terrainSize, resolution, resolution);
    geometry.rotateX(-Math.PI / 2);

    // Simplex Noise (lightweight inline implementation)
    const Simplex = (function() {
        const F2 = 0.5 * (Math.sqrt(3) - 1);
        const G2 = (3 - Math.sqrt(3)) / 6;
        const p = new Uint8Array(256);
        for (let i = 0; i < 256; i++) p[i] = i;
        for (let i = 255; i > 0; i--) {
            const n = Math.floor(Math.random() * (i + 1));
            const q = p[i]; p[i] = p[n]; p[n] = q;
        }
        const perm = new Uint8Array(512);
        for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
        function grad(hash, x, y) {
            const h = hash & 7;
            const u = h < 4 ? x : y;
            const v = h < 4 ? y : x;
            return ((h & 1) ? -u : u) + ((h & 2) ? -2.0 * v : 2.0 * v) * 0.5;
        }
        function noise(xin, yin) {
            let n0 = 0, n1 = 0, n2 = 0;
            const s = (xin + yin) * F2;
            const i = Math.floor(xin + s);
            const j = Math.floor(yin + s);
            const t = (i + j) * G2;
            const X0 = i - t;
            const Y0 = j - t;
            const x0 = xin - X0;
            const y0 = yin - Y0;
            let i1, j1;
            if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
            const x1 = x0 - i1 + G2;
            const y1 = y0 - j1 + G2;
            const x2 = x0 - 1 + 2 * G2;
            const y2 = y0 - 1 + 2 * G2;
            const ii = i & 255;
            const jj = j & 255;
            const gi0 = perm[ii + perm[jj]];
            const gi1 = perm[ii + i1 + perm[jj + j1]];
            const gi2 = perm[ii + 1 + perm[jj + 1]];
            let t0 = 0.5 - x0 * x0 - y0 * y0;
            if (t0 >= 0) {
                t0 *= t0; n0 = t0 * t0 * grad(gi0, x0, y0);
            }
            let t1 = 0.5 - x1 * x1 - y1 * y1;
            if (t1 >= 0) {
                t1 *= t1; n1 = t1 * t1 * grad(gi1, x1, y1);
            }
            let t2 = 0.5 - x2 * x2 - y2 * y2;
            if (t2 >= 0) {
                t2 *= t2; n2 = t2 * t2 * grad(gi2, x2, y2);
            }
            return 70 * (n0 + n1 + n2);
        }
        return { noise };
    })();

    const position = geometry.attributes.position;
    const islandRadius = gameState.world.islandRadius;
    const maxHeight = gameState.world.maxHeight;
    const waterLevel = WATER_LEVEL; // use constant
    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const z = position.getZ(i);
        const dist = Math.sqrt(x * x + z * z);
        const normDist = dist / islandRadius;
        if (normDist > 1.05) { // just outside island – keep slightly below water to avoid hard rim
            position.setY(i, waterLevel - 0.3);
            continue;
        }
        let h = 0, amplitude = 1, frequency = 0.005;
        for (let o = 0; o < 5; o++) { h += Simplex.noise(x * frequency, z * frequency) * amplitude; amplitude *= 0.5; frequency *= 2.0; }
        h = h / 2;
        const falloff = Math.pow(Math.max(0, 1 - Math.pow(normDist, 2)), 2);
        const rawHeight = h * falloff * maxHeight;
        // Beach blending band
        let beachBlend = 0;
        const beachStart = 0.68; // earlier start for smoother slope
        if (normDist > beachStart) {
            beachBlend = (normDist - beachStart) / (1.0 - beachStart);
            beachBlend = THREE.MathUtils.clamp(beachBlend, 0, 1);
        }
        const targetBeachHeight = waterLevel + 0.2; // shallow shelf just above water
        let finalY = THREE.MathUtils.lerp(rawHeight, targetBeachHeight, Math.pow(beachBlend, 1.5));
        // Push last 5% firmly toward underwater to avoid cliffs
        if (normDist > 0.95) {
            const edgeBlend = (normDist - 0.95) / 0.05;
            finalY = THREE.MathUtils.lerp(finalY, waterLevel - 0.15, edgeBlend);
        }
        position.setY(i, finalY);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();

    // Load multiple textures for different biomes
    const textureLoader = new THREE.TextureLoader();
    
    // Rocky texture for cliffs and general terrain
    const rockyTexture = textureLoader.load(
        'textures/rocky.png',
        (texture) => {
            console.log('Loaded rocky.png for terrain');
        },
        undefined,
        (error) => {
            console.error('Failed to load rocky.png:', error);
        }
    );
    rockyTexture.wrapS = rockyTexture.wrapT = THREE.RepeatWrapping;
    rockyTexture.repeat.set(16, 16);
    
    // Create sand texture for beaches
    const sandCanvas = document.createElement('canvas');
    sandCanvas.width = sandCanvas.height = 256;
    const sandCtx = sandCanvas.getContext('2d');
    const sandImg = sandCtx.createImageData(256, 256);
    for (let i = 0; i < sandImg.data.length; i += 4) {
        const nx = (i / 4) % 256;
        const ny = Math.floor((i / 4) / 256);
        const n = (Math.sin(nx * 0.15) + Math.sin(ny * 0.17) + Math.sin((nx + ny) * 0.07)) / 3; // -1..1
        const grain = 200 + n * 25 + Math.random() * 8; // base sand tone
        sandImg.data[i] = grain + 25;      // r - warmer
        sandImg.data[i + 1] = grain + 10;  // g 
        sandImg.data[i + 2] = grain - 15;  // b - less blue
        sandImg.data[i + 3] = 255;
    }
    sandCtx.putImageData(sandImg, 0, 0);
    const sandTexture = new THREE.CanvasTexture(sandCanvas);
    sandTexture.wrapS = sandTexture.wrapT = THREE.RepeatWrapping;
    sandTexture.repeat.set(16, 16);
    
    // Create grass texture for grasslands using canvas generation
    const grassCanvas = document.createElement('canvas');
    grassCanvas.width = grassCanvas.height = 256;
    const grassCtx = grassCanvas.getContext('2d');
    const grassImg = grassCtx.createImageData(256, 256);
    for (let i = 0; i < grassImg.data.length; i += 4) {
        const nx = (i / 4) % 256;
        const ny = Math.floor((i / 4) / 256);
        const n = (Math.sin(nx * 0.2) + Math.sin(ny * 0.25) + Math.sin((nx + ny) * 0.1)) / 3;
        const variation = Math.random() * 0.3; // Add some randomness
        const grassBase = 80 + n * 30 + variation * 40; // Brighter base for grass
        grassImg.data[i] = grassBase - 30;     // r - less red for natural green
        grassImg.data[i + 1] = grassBase + 80; // g - much more green  
        grassImg.data[i + 2] = grassBase - 20; // b - less blue for natural green
        grassImg.data[i + 3] = 255;
    }
    grassCtx.putImageData(grassImg, 0, 0);
    const grassTexture = new THREE.CanvasTexture(grassCanvas);
    grassTexture.wrapS = grassTexture.wrapT = THREE.RepeatWrapping;
    grassTexture.repeat.set(12, 12); // Back to original tiling

    // Create additional textures for enhanced terrain
    function createDirtTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d');
        const imgData = ctx.createImageData(256, 256);
        
        for (let i = 0; i < imgData.data.length; i += 4) {
            const x = (i / 4) % 256;
            const y = Math.floor((i / 4) / 256);
            
            // Brown dirt base with variation
            const noise = (Math.sin(x * 0.1) + Math.sin(y * 0.12) + Math.sin((x + y) * 0.08)) / 3;
            const variation = Math.random() * 20;
            const dirtBase = 70 + noise * 25 + variation;
            
            // Create realistic brown dirt colors
            imgData.data[i] = Math.min(255, dirtBase + 45);     // r - reddish-brown
            imgData.data[i + 1] = Math.min(255, dirtBase + 25); // g - less green 
            imgData.data[i + 2] = Math.min(255, dirtBase + 5);  // b - minimal blue
            imgData.data[i + 3] = 255;
        }
        
        ctx.putImageData(imgData, 0, 0);
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        return texture;
    }
    
    function createDetailTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 512; // Higher res for details
        const ctx = canvas.getContext('2d');
        
        // Fill with transparent base
        ctx.fillStyle = 'rgba(128, 128, 128, 0.5)';
        ctx.fillRect(0, 0, 512, 512);
        
        // Add pebbles
        for (let i = 0; i < 200; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 512;
            const size = Math.random() * 4 + 1;
            
            ctx.fillStyle = `rgba(${120 + Math.random() * 60}, ${110 + Math.random() * 50}, ${100 + Math.random() * 40}, 0.7)`;
            ctx.beginPath();
            ctx.arc(x, y, size, 0, Math.PI * 2);
            ctx.fill();
        }
        
        // Add small sticks
        for (let i = 0; i < 50; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 512;
            const length = Math.random() * 20 + 5;
            const angle = Math.random() * Math.PI * 2;
            
            ctx.strokeStyle = `rgba(${90 + Math.random() * 30}, ${70 + Math.random() * 20}, ${50 + Math.random() * 15}, 0.6)`;
            ctx.lineWidth = Math.random() * 2 + 1;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
            ctx.stroke();
        }
        
        // Add leaf-like shapes
        for (let i = 0; i < 100; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 512;
            const size = Math.random() * 6 + 2;
            
            ctx.fillStyle = `rgba(${60 + Math.random() * 40}, ${100 + Math.random() * 80}, ${40 + Math.random() * 30}, 0.5)`;
            ctx.beginPath();
            ctx.ellipse(x, y, size, size * 0.6, Math.random() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
        }
        
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        return texture;
    }

    // Create biome system with texture selection
    const biomeTextures = createBiomeTextures();
    globalBiomeTextures = biomeTextures; // Make globally accessible
    const colors = [];
    const biomeProps = []; // Store biome-specific props to add after terrain
    
    // Store biome data for each vertex and count biome distribution
    const vertexBiomes = [];
    const biomeCounts = {
        [BIOMES.BEACH.id]: 0,
        [BIOMES.GRASSLAND.id]: 0,
        [BIOMES.TROPICAL_FOREST.id]: 0,
        [BIOMES.ROCKY_CLIFFS.id]: 0,
        [BIOMES.LAGOON.id]: 0
    };
    
    for (let i = 0; i < position.count; i++) {
        const y = position.getY(i);
        const x = position.getX(i);
        const z = position.getZ(i);
        const dist = Math.sqrt(x * x + z * z);
        const normDist = dist / islandRadius;
        
        // Calculate slope for this position
        const slope = calculateSlope(x, z, geometry, terrainSize, resolution);
        
        // Detect biome for this vertex
        const biome = detectBiome(x, z, y, normDist, slope, islandRadius, waterLevel);
        vertexBiomes[i] = biome;
        biomeCounts[biome.id]++;
        
        // Get biome-appropriate color for blending with base texture
        let finalColor = getBiomeColor(biome, y, maxHeight);
        
        // Apply biome blending for smooth transitions (but skip for rocky cliffs to preserve pure color)
        if (normDist > 0.1 && biome.id !== BIOMES.ROCKY_CLIFFS.id) { // Skip blending for rocky cliffs
            const blendRadius = 0.15; // How far to look for neighboring biomes
            const neighborColors = [];
            const samplePoints = 4; // Number of points to sample around current position
            
            for (let s = 0; s < samplePoints; s++) {
                const angle = (s / samplePoints) * Math.PI * 2;
                const sampleX = x + Math.cos(angle) * blendRadius;
                const sampleZ = z + Math.sin(angle) * blendRadius;
                const sampleDist = Math.sqrt(sampleX * sampleX + sampleZ * sampleZ);
                const sampleNormDist = sampleDist / islandRadius;
                const sampleY = getHeightAtPosition(sampleX, sampleZ, geometry, terrainSize, resolution);
                const sampleSlope = calculateSlope(sampleX, sampleZ, geometry, terrainSize, resolution);
                
                if (sampleY !== null) {
                    const neighborBiome = detectBiome(sampleX, sampleZ, sampleY, sampleNormDist, sampleSlope, islandRadius, waterLevel);
                    neighborColors.push(getBiomeColor(neighborBiome, sampleY, maxHeight));
                }
            }
            
            // Blend with neighboring colors for smooth transitions
            if (neighborColors.length > 0) {
                let blendedColor = finalColor.clone();
                for (const neighborColor of neighborColors) {
                    blendedColor.lerp(neighborColor, 0.1);
                }
                finalColor = blendedColor;
            }
        }
        
        colors.push(finalColor.r, finalColor.g, finalColor.b);
        
        // Occasionally add biome props (much higher density for testing rocks)
        if (Math.random() < 0.3 && y > waterLevel) { // Increased from 0.05 to 0.3 for testing
            const props = createBiomeProps(biome, x, z, y);
            if (props.length > 0) {
                console.log(`Adding ${props.length} ${biome.name} props at (${x.toFixed(1)}, ${z.toFixed(1)})`);
            }
            biomeProps.push(...props);
        }
    }
    
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    
    // Create biome ID attribute for shader-based texture selection
    const biomeIds = [];
    for (let i = 0; i < position.count; i++) {
        biomeIds.push(vertexBiomes[i].id);
    }
    geometry.setAttribute('biomeId', new THREE.Float32BufferAttribute(biomeIds, 1));
    
    // Create enhanced terrain material with simple texture blending
    console.log('Creating enhanced terrain material...');
    
    const dirtTexture = createDirtTexture();
    console.log('Dirt texture created');
    
    const terrainMaterial = new THREE.ShaderMaterial({
        uniforms: {
            rockTexture: { value: rockyTexture },
            sandTexture: { value: sandTexture },
            grassTexture: { value: grassTexture },
            lagoonTexture: { value: biomeTextures.lagoon },
            dirtTexture: { value: dirtTexture }
        },
        vertexShader: `
            attribute float biomeId;
            varying float vBiomeId;
            varying vec3 vColor;
            varying vec2 vUv;
            
            void main() {
                vBiomeId = biomeId;
                vColor = color;
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform sampler2D rockTexture;
            uniform sampler2D sandTexture;
            uniform sampler2D grassTexture;
            uniform sampler2D lagoonTexture;
            uniform sampler2D dirtTexture;
            
            varying float vBiomeId;
            varying vec3 vColor;
            varying vec2 vUv;
            
            void main() {
                vec4 texColor;
                
                // Simple texture selection with slight dirt mixing
                if (vBiomeId == 3.0) { // ROCKY_CLIFFS
                    vec4 rockColor = texture2D(rockTexture, vUv * 16.0);
                    vec4 dirtColor = texture2D(dirtTexture, vUv * 20.0);
                    
                    // Dirt in rock crevices and worn areas
                    float rockDirtNoise = sin(vUv.x * 60.0) * cos(vUv.y * 45.0) * 0.5 + 0.5;
                    float rockDirtMix = smoothstep(0.5, 0.8, rockDirtNoise);
                    texColor = mix(rockColor, dirtColor, rockDirtMix * 0.25); // Max 25% dirt
                    
                } else if (vBiomeId == 1.0) { // BEACH
                    vec4 sandColor = texture2D(sandTexture, vUv * 16.0);
                    vec4 dirtColor = texture2D(dirtTexture, vUv * 20.0);
                    
                    // Subtle dirt patches on beach
                    float beachDirtNoise = sin(vUv.x * 30.0) * sin(vUv.y * 25.0) * 0.5 + 0.5;
                    float beachDirtMix = smoothstep(0.7, 0.9, beachDirtNoise);
                    texColor = mix(sandColor, dirtColor, beachDirtMix * 0.15); // Max 15% dirt
                    
                } else if (vBiomeId == 4.0 || vBiomeId == 2.0) { // GRASSLAND or FOREST
                    vec4 grassColor = texture2D(grassTexture, vUv * 12.0);
                    vec4 dirtColor = texture2D(dirtTexture, vUv * 20.0);
                    
                    // Create natural dirt patches using noise-like function
                    float dirtNoise = sin(vUv.x * 50.0) * cos(vUv.y * 40.0) * 0.5 + 0.5;
                    float dirtMix = smoothstep(0.6, 0.8, dirtNoise);
                    texColor = mix(grassColor, dirtColor, dirtMix * 0.3); // Max 30% dirt
                    
                    
                } else if (vBiomeId == 0.0) { // LAGOON
                    texColor = texture2D(lagoonTexture, vUv * 6.0);
                    
                } else {
                    // Default fallback - use grass texture for unknown biomes
                    vec4 grassColor = texture2D(grassTexture, vUv * 12.0);
                    vec4 dirtColor = texture2D(dirtTexture, vUv * 20.0);
                    texColor = mix(grassColor, dirtColor, 0.2); // Light dirt mixing
                }
                
                // Apply vertex color
                gl_FragColor = vec4(texColor.rgb * vColor, 1.0);
            }
        `,
        vertexColors: true
    });
    
    // Check for shader compilation errors
    terrainMaterial.onBeforeCompile = function(shader) {
        console.log('Terrain shader compiled successfully');
    };
    
    console.log('Terrain material uniforms:', terrainMaterial.uniforms);

    const terrain = new THREE.Mesh(geometry, terrainMaterial);
    terrain.receiveShadow = true;
    scene.add(terrain);
    terrainMesh = terrain; // store reference
    terrainGeometry = geometry; // store geometry for sampling

    // Add biome props to scene
    console.log(`Adding ${biomeProps.length} biome props to scene`);
    biomeProps.forEach(prop => {
        prop.castShadow = true;
        prop.receiveShadow = true;
        scene.add(prop);
    });

    // Add scattered detail objects for enhanced realism (disabled for now)
    // addTerrainDetails(scene, terrainSize, geometry, resolution);

    // Create and populate grass system
    grassSystem = new GrassSystem();
    await grassSystem.populateGrass(scene, terrain, terrainSize, resolution);

    // Create realistic infinite ocean
    createOcean();

    // Adjust fog for larger scale
    scene.fog.near = 30;
    scene.fog.far = islandRadius * 3.5;

    // Reposition camera start inland (towards center, elevated slightly)
    camera.position.set(0, gameState.player.height + 1, 0);
}

function createSkybox() {
    // Enhanced skybox with gradient for better ocean reflections
    const skyGeometry = new THREE.SphereGeometry(800, 32, 16);
    
    // Create gradient sky material
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    
    // Create vertical gradient from horizon to zenith
    const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#87CEEB'); // Sky blue at horizon
    gradient.addColorStop(0.7, '#98D4EA'); // Lighter blue
    gradient.addColorStop(1, '#B0E2FF'); // Very light blue at zenith
    
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    
    const skyTexture = new THREE.CanvasTexture(canvas);
    const skyMaterial = new THREE.MeshBasicMaterial({
        map: skyTexture,
        side: THREE.BackSide,
        fog: false
    });
    
    skyMesh = new THREE.Mesh(skyGeometry, skyMaterial);
    scene.add(skyMesh);
}

function createOcean() {
    // Use ring-shaped ocean that excludes lagoon areas instead of large plane
    console.log('Creating ocean with lagoon exclusion');
    createSimpleOcean();
}
        
        // Create water normal texture using canvas (procedural)
        const normalCanvas = document.createElement('canvas');
        normalCanvas.width = 256;
        normalCanvas.height = 256;
        const normalCtx = normalCanvas.getContext('2d');
        
        // Generate water normal map pattern
        const imageData = normalCtx.createImageData(256, 256);
        const data = imageData.data;
        
        for (let i = 0; i < 256; i++) {
            for (let j = 0; j < 256; j++) {
                const index = (i * 256 + j) * 4;
                const x = (Math.sin(i * 0.05) * Math.cos(j * 0.05) + 1) * 127;
                const y = (Math.sin(j * 0.05) * Math.cos(i * 0.05) + 1) * 127;
                const z = 255;
                
                data[index] = x;     // R (normal X)
                data[index + 1] = y; // G (normal Y)  
                data[index + 2] = z; // B (normal Z)
                data[index + 3] = 255; // A
            }
        }
        
        normalCtx.putImageData(imageData, 0, 0);
        const waterNormals = new THREE.CanvasTexture(normalCanvas);
        waterNormals.wrapS = THREE.RepeatWrapping;
        waterNormals.wrapT = THREE.RepeatWrapping;
        waterNormals.repeat.set(8, 8);
        
        // Create Water material
        waterMaterial = new THREE.MeshPhongMaterial({
            color: 0x006994,
            transparent: true,
            opacity: 0.8,
            normalMap: waterNormals,
            shininess: 100,
            specular: 0x111111,
            reflectivity: 0.3
        });
        
        // Add custom wave animation shader
        waterMaterial.onBeforeCompile = (shader) => {
            shader.uniforms.time = { value: 0.0 };
            
            shader.vertexShader = shader.vertexShader.replace(
                '#include <common>',
                `
                #include <common>
                uniform float time;
                `
            );
            
            shader.vertexShader = shader.vertexShader.replace(
                '#include <begin_vertex>',
                `
                #include <begin_vertex>
                float wave1 = sin(position.x * 0.01 + time * 0.8) * 0.4;
                float wave2 = cos(position.z * 0.015 + time * 1.2) * 0.3;
                float wave3 = sin((position.x + position.z) * 0.008 + time * 0.6) * 0.2;
                transformed.y += wave1 + wave2 + wave3;
                `
            );
            
            waterMaterial.userData.shader = shader;
        };
        
        waterMesh = new THREE.Mesh(waterGeometry, waterMaterial);
        waterMesh.position.y = -2.2; // Position ocean to cover beaches but below lagoons
        waterMesh.receiveShadow = true;
        waterMesh.renderOrder = 1; // Render before lagoons
        scene.add(waterMesh);
        
        // Create highly visible lagoon water areas
        
        console.log('Ocean created successfully');

function createSimpleOcean() {
    // Create a simple ocean circle with lagoon area excluded via geometry
    createOceanDonutShape();
    
    // Create highly visible lagoon water
    createVisibleLagoonWater();
}

function createOceanDonutShape() {
    // Create ocean only in deep water areas, completely avoiding lagoon zones
    const oceanPatches = [];
    const islandRadius = gameState.world.islandRadius;
    const oceanRadius = islandRadius * 4;
    const gridSize = 100;
    const step = (oceanRadius * 2) / gridSize;
    
    for (let x = -oceanRadius; x <= oceanRadius; x += step) {
        for (let z = -oceanRadius; z <= oceanRadius; z += step) {
            const distance = Math.sqrt(x * x + z * z);
            
            // Only create ocean in very deep areas (far from island center)
            if (distance > islandRadius * 0.7 && distance <= oceanRadius) {
                const oceanGeometry = new THREE.PlaneGeometry(step * 1.5, step * 1.5);
                oceanGeometry.rotateX(-Math.PI / 2);
                const oceanMaterial = new THREE.MeshLambertMaterial({
                    color: 0x006994,
                    transparent: true,
                    opacity: 0.8
                });
                
                const oceanPatch = new THREE.Mesh(oceanGeometry, oceanMaterial);
                oceanPatch.position.set(x, -2.02, z);
                oceanPatch.userData.isOcean = true;
                oceanPatch.renderOrder = 1;
                scene.add(oceanPatch);
                oceanPatches.push(oceanPatch);
            }
        }
    }
    
    // Store ocean patches for animation
    window.oceanWaterPatches = oceanPatches;
    console.log('Created', oceanPatches.length, 'ocean patches in deep water only (avoiding inner island)');
}

function createOceanWithLagoonHoles() {
    // First, collect all lagoon positions
    const lagoonPositions = getLagoonPositions();
    console.log('Found', lagoonPositions.length, 'lagoon positions for ocean exclusion');
    
    // Create ocean as individual patches, excluding lagoon areas
    const oceanPatches = [];
    const islandRadius = gameState.world.islandRadius;
    const oceanRadius = islandRadius * 4;
    const gridSize = 150; // Reduced for better performance
    const step = (oceanRadius * 2) / gridSize;
    
    let excludedCount = 0;
    let totalCount = 0;
    
    for (let x = -oceanRadius; x <= oceanRadius; x += step) {
        for (let z = -oceanRadius; z <= oceanRadius; z += step) {
            const distance = Math.sqrt(x * x + z * z);
            if (distance > oceanRadius) continue;
            
            totalCount++;
            
            // Check if this position is too close to any lagoon area
            let tooCloseToLagoon = false;
            const exclusionRadius = step * 4; // Much larger exclusion zone
            
            // Also check terrain height directly - if underwater, likely lagoon area
            const terrainHeight = getTerrainHeight(x, z);
            const isUnderwater = terrainHeight < WATER_LEVEL - 0.01;
            
            // Check distance to lagoon positions
            for (const lagoonPos of lagoonPositions) {
                const lagoonDistance = Math.sqrt(
                    (x - lagoonPos.x) ** 2 + (z - lagoonPos.z) ** 2
                );
                if (lagoonDistance < exclusionRadius) {
                    tooCloseToLagoon = true;
                    break;
                }
            }
            
            // Also exclude if this spot is underwater (likely lagoon)
            if (isUnderwater && distance < islandRadius * 1.2) {
                tooCloseToLagoon = true;
            }
            
            if (tooCloseToLagoon) {
                excludedCount++;
            } else {
                // Only create ocean patch if not near lagoon
                const oceanGeometry = new THREE.PlaneGeometry(step * 1.4, step * 1.4);
                oceanGeometry.rotateX(-Math.PI / 2);
                const oceanMaterial = new THREE.MeshLambertMaterial({
                    color: 0x006994,
                    transparent: true,
                    opacity: 0.8
                });
                
                const oceanPatch = new THREE.Mesh(oceanGeometry, oceanMaterial);
                oceanPatch.position.set(x, -2.02, z); // Same level as original water
                oceanPatch.userData.isOcean = true;
                oceanPatch.renderOrder = 1;
                scene.add(oceanPatch);
                oceanPatches.push(oceanPatch);
            }
        }
    }
    
    // Store ocean patches globally for animation
    window.oceanWaterPatches = oceanPatches;
    console.log('Created', oceanPatches.length, 'ocean patches,', excludedCount, 'excluded from', totalCount, 'total positions');
}

function getLagoonPositions() {
    // Get all lagoon positions using same logic as lagoon water creation
    const lagoonPositions = [];
    const islandRadius = gameState.world.islandRadius;
    const gridSize = 100;
    const step = (islandRadius * 2) / gridSize;
    
    for (let x = -islandRadius; x <= islandRadius; x += step) {
        for (let z = -islandRadius; z <= islandRadius; z += step) {
            const distance = Math.sqrt(x * x + z * z);
            if (distance > islandRadius * 0.98) continue;
            
            const normDist = distance / islandRadius;
            const actualHeight = getTerrainHeight(x, z);
            const slope = 0.1;
            
            const biome = detectBiome(x, z, actualHeight, normDist, slope, islandRadius, WATER_LEVEL);
            
            const isUnderwater = actualHeight < WATER_LEVEL - 0.01;
            const isLagoonBiome = biome.id === BIOMES.LAGOON.id;
            const isDeepEnoughForLagoonWater = actualHeight < WATER_LEVEL + 0.2;
            
            if ((isLagoonBiome || isUnderwater) && isDeepEnoughForLagoonWater) {
                lagoonPositions.push({ x, z, height: actualHeight });
            }
        }
    }
    
    return lagoonPositions;
}

function addTerrainDetails(scene, terrainSize, geometry, resolution) {
    // Add scattered detail objects like pebbles, sticks, and small rocks
    const detailCount = 100; // Reduced number for testing
    const islandRadius = gameState.world.islandRadius;
    
    console.log('Starting to add terrain details...');
    
    for (let i = 0; i < detailCount; i++) {
        // Random position within island bounds
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * islandRadius * 0.9;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        
        // Get terrain height and biome at this position
        const height = getTerrainHeight(x, z);
        const normDist = radius / islandRadius;
        const slope = calculateSlope(x, z, geometry, terrainSize, resolution);
        const biome = detectBiome(x, z, height, normDist, slope, islandRadius, WATER_LEVEL);
        
        // Skip water areas
        if (height <= WATER_LEVEL || biome.id === BIOMES.LAGOON.id) continue;
        
        // Create simple pebbles only for now
        const size = 0.05 + Math.random() * 0.05; // Larger so they're visible
        const pebbleGeometry = new THREE.SphereGeometry(size, 8, 6);
        const pebbleMaterial = new THREE.MeshLambertMaterial({
            color: new THREE.Color(0.7 + Math.random() * 0.2, 0.6 + Math.random() * 0.2, 0.5 + Math.random() * 0.2)
        });
        const detailMesh = new THREE.Mesh(pebbleGeometry, pebbleMaterial);
        
        // Position on terrain surface
        detailMesh.position.set(x, height + size, z); // Above ground by radius
        detailMesh.castShadow = true;
        detailMesh.receiveShadow = true;
        scene.add(detailMesh);
    }
    
    console.log(`Added ${detailCount} terrain detail objects (pebbles)`);
}

function createVisibleLagoonWater() {
    // Create lagoon water with gap-filling for complete coverage
    const lagoonPatches = [];
    const islandRadius = gameState.world.islandRadius;
    const gridSize = 100; // Even higher resolution
    const step = (islandRadius * 2) / gridSize;
    const lagoonPositions = [];
    const lagoonGrid = new Set(); // Track lagoon positions for gap-filling
    
    // First pass: Find all lagoon biome areas AND all underwater areas regardless of biome
    for (let x = -islandRadius; x <= islandRadius; x += step) {
        for (let z = -islandRadius; z <= islandRadius; z += step) {
            const distance = Math.sqrt(x * x + z * z);
            if (distance > islandRadius * 0.98) continue; // Very close to edges
            
            const normDist = distance / islandRadius;
            const actualHeight = getTerrainHeight(x, z);
            const slope = 0.1;
            
            const biome = detectBiome(x, z, actualHeight, normDist, slope, islandRadius, WATER_LEVEL);
            
            // Include lagoon biome OR any underwater area (regardless of biome classification)
            const isUnderwater = actualHeight < WATER_LEVEL - 0.01;
            const isLagoonBiome = biome.id === BIOMES.LAGOON.id;
            const isDeepEnoughForLagoonWater = actualHeight < WATER_LEVEL + 0.2; // Very inclusive
            
            // Accept if it's lagoon biome OR if it's underwater anywhere on the island
            if ((isLagoonBiome || isUnderwater) && isDeepEnoughForLagoonWater) {
                const gridKey = `${Math.round(x/step)},${Math.round(z/step)}`;
                lagoonGrid.add(gridKey);
                lagoonPositions.push({ x, z, height: actualHeight, biome: biome.name });
            }
        }
    }
    
    // Second pass: Fill gaps between lagoon areas
    const filledPositions = [...lagoonPositions];
    lagoonPositions.forEach(pos => {
        // Check 8 surrounding positions for gap-filling
        const directions = [
            [-1, -1], [-1, 0], [-1, 1],
            [0, -1],           [0, 1],
            [1, -1],  [1, 0],  [1, 1]
        ];
        
        directions.forEach(([dx, dz]) => {
            const newX = pos.x + dx * step;
            const newZ = pos.z + dz * step;
            const gridKey = `${Math.round(newX/step)},${Math.round(newZ/step)}`;
            
            if (!lagoonGrid.has(gridKey)) {
                const distance = Math.sqrt(newX * newX + newZ * newZ);
                if (distance <= islandRadius * 0.95) {
                    const actualHeight = getTerrainHeight(newX, newZ);
                    // Pure height-based inclusion - if it's underwater, it gets lagoon water
                    if (actualHeight < WATER_LEVEL + 0.3) { // Very inclusive for complete coverage
                        lagoonGrid.add(gridKey);
                        filledPositions.push({ x: newX, z: newZ, height: actualHeight, source: 'gap-fill' });
                    }
                }
            }
        });
    });
    
    console.log('Found', lagoonPositions.length, 'underwater areas (height-based + biome-based),', filledPositions.length, 'after gap-filling');
    
    // Create a single unified lagoon water surface to eliminate all strobe effects
    if (filledPositions.length > 0) {
        // Find the bounds of all lagoon positions
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        filledPositions.forEach(pos => {
            minX = Math.min(minX, pos.x);
            maxX = Math.max(maxX, pos.x);
            minZ = Math.min(minZ, pos.z);
            maxZ = Math.max(maxZ, pos.z);
        });
        
        // Create a single plane that covers the entire lagoon area with extra margin
        const width = maxX - minX + step * 8; // Much larger margin
        const height = maxZ - minZ + step * 8; // Much larger margin
        const centerX = (minX + maxX) / 2;
        const centerZ = (minZ + maxZ) / 2;
        
        const lagoonGeometry = new THREE.PlaneGeometry(width, height, 32, 32);
        lagoonGeometry.rotateX(-Math.PI / 2);
        
        const lagoonMaterial = new THREE.MeshLambertMaterial({
            color: 0x00CED1, // Beautiful turquoise lagoon color
            transparent: true,
            opacity: 0.4, // Very transparent like crystal clear lagoon water
            emissive: 0x001122, // Subtle blue-green glow
            side: THREE.DoubleSide
        });
        
        const lagoonWater = new THREE.Mesh(lagoonGeometry, lagoonMaterial);
        lagoonWater.position.set(centerX, -1.8, centerZ);
        lagoonWater.userData.isLagoon = true;
        lagoonWater.userData.staticPosition = -1.8;
        lagoonWater.receiveShadow = false;
        lagoonWater.renderOrder = 15;
        scene.add(lagoonWater);
        lagoonPatches.push(lagoonWater);
        
        console.log('Created single unified lagoon water surface:', width.toFixed(1), 'x', height.toFixed(1));
    } else {
        console.log('No lagoon positions found, skipping lagoon water creation');
    }

    window.lagoonWaterPatches = lagoonPatches;
    console.log('Created', lagoonPatches.length, 'unified lagoon surface');
}function createLagoonWater() {
    // Remove any existing lagoon patches
    if (window.lagoonWaterPatches) {
        window.lagoonWaterPatches.forEach(patch => {
            scene.remove(patch);
            patch.geometry.dispose();
            patch.material.dispose();
        });
    }
    
    // Create lagoon water based on actual biome detection
    const lagoonPatches = [];
    const islandRadius = gameState.world.islandRadius;
    const waterLevel = WATER_LEVEL;
    
    // Create a grid-based lagoon water system
    const gridSize = 50; // Grid resolution
    const step = (islandRadius * 2) / gridSize;
    const lagoonPositions = [];
    
    // Sample the terrain to find lagoon biome areas
    for (let x = -islandRadius; x <= islandRadius; x += step) {
        for (let z = -islandRadius; z <= islandRadius; z += step) {
            const distance = Math.sqrt(x * x + z * z);
            if (distance > islandRadius) continue;
            
            const normDist = distance / islandRadius;
            // Estimate height (simplified version of terrain generation)
            const baseHeight = (1 - normDist * normDist) * 8 - 2;
            const slope = Math.abs(baseHeight - waterLevel) / step; // Rough slope estimate
            
            // Check if this would be a lagoon biome area
            const biome = detectBiome(x, z, baseHeight, normDist, slope, islandRadius, waterLevel);
            
            if (biome.id === BIOMES.LAGOON.id) {
                lagoonPositions.push({ x, z });
            }
        }
    }
    
    // Create lagoon water patches for detected areas
    console.log('Found', lagoonPositions.length, 'lagoon areas');
    
    // Group nearby lagoon positions and create merged patches
    const patchSize = step * 3; // Larger patches for better visibility
    for (let i = 0; i < lagoonPositions.length; i += 3) { // Create more patches (every 3 instead of 4)
        const pos = lagoonPositions[i];
        if (!pos) continue;
        
        const lagoonGeometry = new THREE.CircleGeometry(patchSize, 16); // More segments for smoother appearance
        lagoonGeometry.rotateX(-Math.PI / 2);
        const lagoonMaterial = new THREE.MeshLambertMaterial({
            color: 0x5aad9e, // Brighter, more visible lagoon color
            transparent: true,
            opacity: 0.95 // Higher opacity to be more visible
        });
        
        const lagoonWater = new THREE.Mesh(lagoonGeometry, lagoonMaterial);
        lagoonWater.position.set(pos.x, -1.98, pos.z); // Slightly above ocean base level
        lagoonWater.userData.isLagoon = true;
        lagoonWater.userData.staticPosition = -1.98; // Store static position
        lagoonWater.receiveShadow = false;
        scene.add(lagoonWater);
        lagoonPatches.push(lagoonWater);
    }
    
    // Store lagoon patches globally
    window.lagoonWaterPatches = lagoonPatches;
    console.log('Created', lagoonPatches.length, 'lagoon water patches based on biome detection');
}

function updateAdaptiveShadowFrustum() {
    if (!window.shadowCamera || !directionalLight || !camera) return;
    
    const hours = Math.floor(gameState.time.current);
    const minutes = (gameState.time.current - hours) * 60;
    const totalMinutes = hours * 60 + minutes;
    
    const sunriseHour = 6;
    const sunsetHour = 18;
    
    if (hours >= sunriseHour && hours <= sunsetHour) {
        const dayProgress = (totalMinutes - sunriseHour * 60) / ((sunsetHour - sunriseHour) * 60);
        const sunHeight = 30 + Math.sin(dayProgress * Math.PI) * 170; // Min 30, max 200
        const heightFactor = (sunHeight - 30) / 170;
        
        // Camera position and height influence
        const cameraHeight = Math.max(0, camera.position.y);
        const heightBonus = Math.min(50, cameraHeight * 0.3);
        
        // Adaptive shadow bounds based on sun elevation
        // Low sun = longer shadows = larger frustum
        const baseFrustumSize = 150;
        const elevationFactor = 1.0 - heightFactor; // 1 at sunrise/sunset, 0 at noon
        const adaptiveSize = baseFrustumSize + (elevationFactor * 120) + heightBonus;
        
        // Center shadow frustum around camera focus point
        const focusPoint = new THREE.Vector3();
        camera.getWorldDirection(focusPoint);
        focusPoint.multiplyScalar(50).add(camera.position);
        
        // Project focus point onto shadow camera plane for centering
        const lightDirection = directionalLight.position.clone().normalize();
        const shadowCenter = focusPoint.clone().sub(
            lightDirection.clone().multiplyScalar(lightDirection.dot(focusPoint))
        );
        
        // Texel snapping to reduce shadow shimmer
        const texelSize = (adaptiveSize * 2) / 4096; // Shadow map resolution
        shadowCenter.x = Math.floor(shadowCenter.x / texelSize) * texelSize;
        shadowCenter.z = Math.floor(shadowCenter.z / texelSize) * texelSize;
        
        // Apply adaptive bounds
        window.shadowCamera.left = shadowCenter.x - adaptiveSize;
        window.shadowCamera.right = shadowCenter.x + adaptiveSize;
        window.shadowCamera.top = shadowCenter.z + adaptiveSize;
        window.shadowCamera.bottom = shadowCenter.z - adaptiveSize;
        
        // Dynamic far distance for long shadows
        const shadowDistance = Math.max(400, adaptiveSize * 2.5 + elevationFactor * 300);
        window.shadowCamera.far = shadowDistance;
        
        // Update shadow camera
        window.shadowCamera.updateProjectionMatrix();
        
        // Position shadow camera to look at focus point
        const shadowCamPosition = focusPoint.clone().add(
            lightDirection.clone().multiplyScalar(-shadowDistance * 0.8)
        );
        directionalLight.shadow.camera.position.copy(shadowCamPosition);
        directionalLight.shadow.camera.lookAt(focusPoint);
    }
}

function updateSunPosition() {
    if (!window.sunSprite || !directionalLight) return;
    
    const hours = Math.floor(gameState.time.current);
    const minutes = (gameState.time.current - hours) * 60;
    const totalMinutes = hours * 60 + minutes;
    
    // Sun moves from east (sunrise ~6am) to west (sunset ~18pm)
    const sunriseHour = 6;
    const sunsetHour = 18;
    
    if (hours >= sunriseHour && hours <= sunsetHour) {
        // Daytime - sun is visible
        const dayProgress = (totalMinutes - sunriseHour * 60) / ((sunsetHour - sunriseHour) * 60);
        const sunAngle = (dayProgress - 0.5) * Math.PI; // -π/2 to π/2
        
        // Sun path across the sky with more realistic arc
        const sunDistance = 400;
        const maxHeight = 200;
        const minHeight = 30;
        const sunHeight = minHeight + Math.sin(dayProgress * Math.PI) * (maxHeight - minHeight);
        const sunX = Math.sin(sunAngle) * sunDistance;
        const sunZ = Math.cos(sunAngle) * sunDistance * 0.4; // Moderate Z movement
        
        // Update sun sprite position
        window.sunSprite.position.set(sunX, sunHeight, sunZ);
        window.sunSprite.visible = true;
        
        // Update directional light to match sun position (more realistic direction)
        const lightDirection = new THREE.Vector3(-sunX, -sunHeight, -sunZ).normalize();
        directionalLight.position.copy(lightDirection.multiplyScalar(150));
        
        // Realistic sun color changes based on height (time of day) using dual-layer sprite
        const heightFactor = (sunHeight - minHeight) / (maxHeight - minHeight); // 0..1
        let coreColor, haloColor, intensity;

        if (heightFactor < 0.3) {
            // Dawn/Dusk deep orange/red
            const t = heightFactor / 0.3; // 0 at horizon -> 1 at 30%
            coreColor = new THREE.Color().setRGB(1.0, 0.25 + t * 0.25, 0.02 + t * 0.05); // (1,0.25,0.02) -> (1,0.5,0.07)
            haloColor = new THREE.Color().setRGB(1.0, 0.35 + t * 0.25, 0.05 + t * 0.1);
            intensity = 0.9;
        } else {
            // Mid / late day golden to pale yellow
            const t = (heightFactor - 0.3) / 0.7; // 0 at 0.3 -> 1 at 1.0
            coreColor = new THREE.Color().setRGB(1.0, 0.6 + t * 0.3, 0.15 + t * 0.25); // (1,0.6,0.15)->(1,0.9,0.4)
            haloColor = new THREE.Color().setRGB(1.0, 0.7 + t * 0.25, 0.2 + t * 0.25);
            intensity = 1.0;
        }

        if (window.sunCoreSprite && window.sunHaloSprite) {
            // Horizon boost makes sun more visible when low
            const horizonBoost = 1.0 - Math.min(1.0, heightFactor / 0.28); // strong near horizon
            const scaleBoost = 1 + horizonBoost * 0.35; // enlarge halos near horizon

            window.sunCoreSprite.material.color.copy(coreColor);
            window.sunHaloSprite.material.color.copy(haloColor);
            if (window.sunFarHaloSprite) {
                window.sunFarHaloSprite.material.color.copy(haloColor.clone().multiplyScalar(0.85));
            }

            window.sunCoreSprite.material.opacity = intensity * (0.95 + horizonBoost * 0.15);
            window.sunHaloSprite.material.opacity = (intensity * 0.65) + horizonBoost * 0.55; // brighter glow low
            if (window.sunFarHaloSprite) {
                window.sunFarHaloSprite.material.opacity = (intensity * 0.25) + horizonBoost * 0.5;
            }

            // Apply dynamic scaling
            window.sunHaloSprite.scale.set(95 * scaleBoost, 95 * scaleBoost, 1);
            if (window.sunFarHaloSprite) {
                window.sunFarHaloSprite.scale.set(170 * (1 + horizonBoost * 0.6), 170 * (1 + horizonBoost * 0.6), 1);
            }
        }
        
        // Update directional light color and intensity to match sun
        directionalLight.color.copy(coreColor.clone().multiplyScalar(0.95));
        directionalLight.intensity = intensity * 1.2;
        
        // Update adaptive shadow frustum for dynamic shadow quality
        updateAdaptiveShadowFrustum();
        
    } else {
        // Nighttime - hide sun
        window.sunSprite.visible = false;
        // Keep some minimal light for nighttime visibility
        directionalLight.intensity = 0.1;
        directionalLight.color.setHex(0x4466aa); // Moonlight blue
    }
}

function updateDayNightCycle() {
    const hours = Math.floor(gameState.time.current);
    const isNight = hours >= 20 || hours < 6;
    const overlay = document.getElementById('dayNightOverlay');
    
    // Update sun position
    updateSunPosition();
    
    if (isNight) {
        let darkness = 0.8;
        if (hours >= 20 && hours <= 23) {
            darkness = 0.3 + ((hours - 20) / 3) * 0.5;
        } else if (hours >= 0 && hours < 6) {
            darkness = hours < 5 ? 0.8 : 0.8 - ((hours - 5) / 1) * 0.5;
        }
        overlay.style.background = `radial-gradient(ellipse at center, transparent 20%, rgba(0, 0, 30, ${darkness}) 100%)`;
        overlay.style.opacity = '1';
        
        scene.fog.color.setHex(0x1a1a2e);
        scene.fog.near = 10;
        scene.fog.far = 200;
    } else {
        let brightness = 0;
        if (hours >= 6 && hours < 8) {
            brightness = 1 - ((hours - 6) / 2) * 1;
        } else if (hours >= 18 && hours < 20) {
            brightness = ((hours - 18) / 2) * 0.3;
        }
        
        if (brightness > 0) {
            overlay.style.background = `radial-gradient(ellipse at center, transparent 30%, rgba(255, 150, 50, ${brightness * 0.2}) 100%)`;
            overlay.style.opacity = brightness.toString();
        } else {
            overlay.style.opacity = '0';
        }
        
        scene.fog.color.setHex(0x87CEEB);
        scene.fog.near = 30;
        scene.fog.far = gameState.world.islandRadius * 4;
    }
}

function updateOceanAnimation() {
    // Animate ocean patches with wave motion (deep water only)
    if (window.oceanWaterPatches && camera) {
        window.oceanWaterPatches.forEach((oceanPatch, index) => {
            // Create wave motion with slight phase offset per patch
            const phaseOffset = index * 0.1;
            const waveHeight = Math.sin(totalElapsedTime * 2 + phaseOffset) * 0.03;
            oceanPatch.position.y = -2.02 + waveHeight;
        });
    }
    
    // Fallback for old waterMesh system if it exists
    if (waterMesh && camera) {
        // Make ocean follow camera to appear infinite (only for plane geometry)
        if (waterMesh.geometry && waterMesh.geometry.type === 'PlaneGeometry') {
            waterMesh.position.x = camera.position.x;
            waterMesh.position.z = camera.position.z;
        } else if (waterMesh.geometry && waterMesh.geometry.type === 'RingGeometry') {
            // For ring geometry, just animate waves
            waterMesh.position.y = -2.02 + Math.sin(totalElapsedTime * 2) * 0.02;
        }
        
        // Update water shader time uniform for wave animation (ocean only)
        if (waterMaterial && waterMaterial.userData.shader) {
            waterMaterial.userData.shader.uniforms.time.value = totalElapsedTime;
        }
    }
        
    // Explicitly maintain static positions for lagoon water patches
    if (window.lagoonWaterPatches) {
        window.lagoonWaterPatches.forEach(lagoonPatch => {
            // Force static position from stored value (well above ocean level)
            lagoonPatch.position.y = lagoonPatch.userData.staticPosition || -1.8;
        });
    }
        
    // Update water color based on time of day
    updateWaterAppearance();
    
    // Update grass animation
    if (grassSystem) {
        grassSystem.updateAnimation(clock.getDelta());
    }
}

function updateWaterAppearance() {
    if (!waterMaterial || !directionalLight) return;
    
    const hours = Math.floor(gameState.time.current);
    const isNight = hours >= 20 || hours < 6;
    
    let waterColor, waterOpacity;
    
    if (isNight) {
        // Dark blue water at night
        waterColor = new THREE.Color(0x001122);
        waterOpacity = 0.9;
    } else if (hours >= 6 && hours < 8) {
        // Dawn - orange-tinted water
        const dawnFactor = (hours - 6) / 2;
        waterColor = new THREE.Color().lerpColors(
            new THREE.Color(0x442200),
            new THREE.Color(0x006994),
            dawnFactor
        );
        waterOpacity = 0.8;
    } else if (hours >= 18 && hours < 20) {
        // Dusk - orange-tinted water
        const duskFactor = (hours - 18) / 2;
        waterColor = new THREE.Color().lerpColors(
            new THREE.Color(0x006994),
            new THREE.Color(0x442200),
            duskFactor
        );
        waterOpacity = 0.8;
    } else {
        // Day - normal blue water
        waterColor = new THREE.Color(0x006994);
        waterOpacity = 0.8;
    }
    
    waterMaterial.color.copy(waterColor);
    waterMaterial.opacity = waterOpacity;
    
    // Update sky color to match
    if (skyMesh) {
        const skyMaterial = skyMesh.material;
        if (isNight) {
            skyMaterial.color.setHex(0x0d1a2e);
        } else {
            skyMaterial.color.setHex(0x87ceeb);
        }
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function render() {
    renderer.render(scene, camera);
}

function getTerrainHeight(x, z) {
    if (!terrainGeometry) return -2; // default water level fallback
    const half = terrainSizeGlobal / 2;
    if (x < -half || x > half || z < -half || z > half) return -2;
    const segments = terrainResolution;
    const step = terrainSizeGlobal / segments;
    const localX = (x + half) / step;
    const localZ = (z + half) / step;
    const ix = Math.floor(localX);
    const iz = Math.floor(localZ);
    const fx = localX - ix;
    const fz = localZ - iz;
    if (ix < 0 || iz < 0 || ix >= segments || iz >= segments) return -2;
    const stride = segments + 1;
    const a = (iz * stride + ix);
    const b = a + 1;
    const c = a + stride;
    const d = c + 1;
    const pos = terrainGeometry.attributes.position;
    const ya = pos.getY(a);
    const yb = pos.getY(b);
    const yc = pos.getY(c);
    const yd = pos.getY(d);
    let h;
    if (fx + fz < 1) { // triangle abd (a,b,c)
        // barycentric on (a,b,c)
        h = ya + (yb - ya) * fx + (yc - ya) * fz;
    } else { // triangle bdc (b,d,c)
        const fx2 = 1 - fx;
        const fz2 = 1 - fz;
        h = yd + (yb - yd) * fx2 + (yc - yd) * fz2;
    }
    return h;
}
