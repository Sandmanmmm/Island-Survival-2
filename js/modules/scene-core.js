// Core Scene Management - Main scene setup and world creation orchestration
import { setupLighting, updateDayNightCycle, updateTotalTime } from './lighting.js';
import { createSkybox, updateSkybox } from './skybox.js';
import { createTerrain, getTerrainHeight, detectBiome } from './terrain.js';
import { createOcean, updateOceanAnimation } from './water.js';
import { GrassSystem, createGrassSystem, setGrassSystem } from './grass.js';
import { createBiomeProps } from './biomes.js';
import { BIOMES, WATER_LEVEL } from './constants.js';

// Global scene variables
export let scene, camera, renderer, clock;
export let totalElapsedTime = 0;

export async function initScene() {
    console.log('🏗️ [Init] Starting scene initialization...');
    
    // Scene
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x87CEEB, 10, 100);
    scene.background = new THREE.Color(0x87CEEB);
    console.log('✅ [Init] Scene created with sky blue background');
    
    // Make scene available globally for other modules
    if (!window.gameState) {
        throw new Error('window.gameState not available during scene initialization');
    }
    window.gameState.scene = scene;
    
    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, window.gameState.player.height, 5);
    console.log('✅ [Init] Camera positioned at:', camera.position);
    
    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x87CEEB, 1); // Explicitly set clear color
    
    console.log('✅ [Init] Renderer created with size:', renderer.domElement.width, 'x', renderer.domElement.height);
    
    // Set proper styling for the canvas
    renderer.domElement.style.position = 'fixed';
    renderer.domElement.style.top = '0';
    renderer.domElement.style.left = '0';
    renderer.domElement.style.zIndex = '1';
    
    document.body.appendChild(renderer.domElement);
    console.log('✅ [Init] Canvas added to DOM');
    
    // Clock for delta time
    clock = new THREE.Clock();
    console.log('✅ [Init] Clock created');
    
    setupLighting(scene);
    console.log('✅ [Init] Lighting set up');
    
    try {
        console.log('🌍 [Init] Starting world creation...');
        await createWorld();
        console.log('✅ [Init] World created - Scene children count:', scene.children.length);
        scene.children.forEach((child, index) => {
            console.log(`  Child ${index}: ${child.type} ${child.name || 'unnamed'} at (${child.position.x}, ${child.position.y}, ${child.position.z})`);
        });
    } catch (e) {
        console.error('❌ [Init] createWorld failed:', e);
        console.error('Stack trace:', e.stack);
        
        // Add fallback objects so scene isn't empty
        console.log('🔄 [Init] Adding fallback objects due to world creation failure...');
        const fallbackGeometry = new THREE.BoxGeometry(5, 1, 5);
        const fallbackMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
        const fallbackGround = new THREE.Mesh(fallbackGeometry, fallbackMaterial);
        fallbackGround.position.set(0, -1, 0);
        scene.add(fallbackGround);
        
        const fallbackCube = new THREE.BoxGeometry(1, 1, 1);
        const fallbackCubeMat = new THREE.MeshLambertMaterial({ color: 0xff0000 });
        const fallbackCubeObj = new THREE.Mesh(fallbackCube, fallbackCubeMat);
        fallbackCubeObj.position.set(0, 1, 0);
        scene.add(fallbackCubeObj);
        
        console.log('✅ [Init] Fallback objects added');
    }
    
    // Handle window resize
    window.addEventListener('resize', onWindowResize);
    
    // Add a test cube to verify rendering is working
    const testGeometry = new THREE.BoxGeometry(1, 1, 1);
    const testMaterial = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    const testCube = new THREE.Mesh(testGeometry, testMaterial);
    testCube.position.set(2, 2, -2);
    scene.add(testCube);
    console.log('✅ [Init] Test cube added at position:', testCube.position);
    
    // Test render to verify everything works
    console.log('🧪 [Init] Testing initial render...');
    renderer.render(scene, camera);
    console.log('✅ [Init] Initial render test completed');
    console.log('📊 [Init] Final scene stats:', {
        children: scene.children.length,
        cameraPos: `(${camera.position.x}, ${camera.position.y}, ${camera.position.z})`,
        backgroundColor: scene.background.getHexString(),
        rendererSize: `${renderer.domElement.width}x${renderer.domElement.height}`
    });
}

async function createWorld() {
    const islandRadius = window.gameState.world.islandRadius;
    
    // Create skybox first for ocean reflections
    createSkybox(scene);
    
    // Create terrain with biomes
    const { biomeTextures, terrainMesh } = await createTerrain(scene, islandRadius);
    
    // Generate biome props (palm trees, driftwood, rocks, etc.)
    try {
        console.log('🌴 [Props] Starting biome props generation...');
        await generateBiomeProps(scene, terrainMesh, islandRadius);
        console.log('🌴 [Props] Biome props generation completed');
    } catch (error) {
        console.error('🌴 [Props] Error in biome props generation:', error);
    }
    
    // Create and populate grass system
    const grassSystem = createGrassSystem();
    await grassSystem.populateGrass(scene, terrainMesh, islandRadius * 2, 256);
    setGrassSystem(grassSystem);
    
    // Create realistic infinite ocean
    createOcean(scene, islandRadius);
    
    // Adjust fog for larger scale
    scene.fog.near = 30;
    scene.fog.far = islandRadius * 3.5;
    
    // Reposition camera start inland (towards center, elevated slightly)
    camera.position.set(0, window.gameState.player.height + 1, 0);
    
    console.log('[World] World creation complete');
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

export function render() {
    renderer.render(scene, camera);
}

export function updateScene(delta) {
    totalElapsedTime += delta;
    updateTotalTime(delta);
    
    // Update day/night cycle
    updateDayNightCycle();
    
    // Update skybox
    updateSkybox(window.gameState.time.current);
    
    // Update ocean animation
    updateOceanAnimation(totalElapsedTime, camera);
    
    // Update grass animation
    if (window.grassSystem) {
        window.grassSystem.updateAnimation(delta);
    }
}

async function generateBiomeProps(scene, terrainMesh, islandRadius) {
    console.log('🌴 [Props] Generating biome props...');
    
    const propDensity = 0.02; // Adjust density (lower = fewer props)
    const numPropsToGenerate = Math.floor((islandRadius * 2) * (islandRadius * 2) * propDensity);
    
    let propsGenerated = 0;
    const biomePropsCount = { beach: 0, forest: 0, rocky: 0, grassland: 0, lagoon: 0 };
    
    for (let i = 0; i < numPropsToGenerate; i++) {
        // Random position within island bounds
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * islandRadius * 0.9; // Stay within island
        
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        const y = getTerrainHeight(x, z);
        
        // Skip if underwater
        if (y <= WATER_LEVEL) continue;
        
        // Detect biome at this position
        const normDist = distance / islandRadius;
        const slope = 0; // We'll use a simplified approach for props
        const biome = detectBiome(x, z, y, normDist, slope, islandRadius, WATER_LEVEL);
        
        // Debug: Log first few biome detections
        if (i < 10) {
            console.log(`🌴 [Props Debug] Position (${x.toFixed(1)}, ${z.toFixed(1)}), height: ${y.toFixed(2)}, biome:`, biome);
        }
        
        // Get biome object
        let biomeObj;
        switch(biome) {
            case BIOMES.BEACH:
                biomeObj = BIOMES.BEACH;
                biomePropsCount.beach++;
                break;
            case BIOMES.TROPICAL_FOREST:
                biomeObj = BIOMES.TROPICAL_FOREST;
                biomePropsCount.forest++;
                break;
            case BIOMES.ROCKY_CLIFFS:
                biomeObj = BIOMES.ROCKY_CLIFFS;
                biomePropsCount.rocky++;
                break;
            case BIOMES.GRASSLAND:
                biomeObj = BIOMES.GRASSLAND;
                biomePropsCount.grassland++;
                break;
            case BIOMES.LAGOON:
                biomeObj = BIOMES.LAGOON;
                biomePropsCount.lagoon++;
                break;
            default:
                continue;
        }
        
        // Generate props for this biome
        const props = createBiomeProps(biomeObj, x, z, y);
        if (props.length > 0 && i < 5) {
            console.log(`🌴 [Props Debug] Generated ${props.length} props for biome ${biomeObj.name} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
        }
        props.forEach(prop => {
            scene.add(prop);
            propsGenerated++;
        });
    }
    
    console.log(`🌴 [Props] Generated ${propsGenerated} biome props total`);
    console.log('🌴 [Props] Biome distribution:', biomePropsCount);
}

// Export globals for backwards compatibility
export { scene as sceneGlobal, camera as cameraGlobal, renderer as rendererGlobal, clock as clockGlobal };
