// Scene Module - Modularized scene system
// This file acts as a bridge to load the modularized scene components

// Global reference to track total time
let globalTotalElapsedTime = 0;

// Load and initialize all scene modules
async function loadSceneModules() {
    try {
        // Wait for gameState to be available with proper timeout
        console.log('🔍 Checking for gameState availability...');
        let attempts = 0;
        const maxAttempts = 50; // 5 seconds total
        
        while ((!window.gameState || !window.gameState.player) && attempts < maxAttempts) {
            console.log(`⏳ Waiting for gameState... attempt ${attempts + 1}/${maxAttempts}`);
            await new Promise(resolve => setTimeout(resolve, 100));
            attempts++;
        }
        
        if (!window.gameState || !window.gameState.player) {
            throw new Error('gameState not available after 5 seconds - aborting module loading');
        }
        
        console.log('✅ gameState is available, loading modules...');
        console.log('gameState contents:', {
            player: !!window.gameState.player,
            world: !!window.gameState.world,
            resources: !!window.gameState.resources
        });
        
        // Import all modules
        const sceneCore = await import('./modules/scene-core.js');
        const constants = await import('./modules/constants.js');
        const terrain = await import('./modules/terrain.js');
        const water = await import('./modules/water.js');
        const lighting = await import('./modules/lighting.js');
        const grass = await import('./modules/grass.js');
        
        // Make constants globally available
        window.WATER_LEVEL = constants.WATER_LEVEL;
        window.BIOMES = constants.BIOMES;
        window.GRASS_CONFIG = constants.GRASS_CONFIG;
        window.BIOME_THRESHOLDS = constants.BIOME_THRESHOLDS;
        
        // Create wrapper function for initScene that also exposes global variables
        window.initScene = async function() {
            console.log('🎬 Starting scene initialization...');
            await sceneCore.initScene();
            
            // Make scene objects globally available after initialization
            window.scene = sceneCore.scene;
            window.camera = sceneCore.camera;
            window.renderer = sceneCore.renderer;
            window.clock = sceneCore.clock;
            
            // Initialize global totalElapsedTime variable for main.js compatibility
            window.totalElapsedTime = 0;
            
            console.log('✅ Scene globals exported:', { 
                scene: !!window.scene, 
                camera: !!window.camera, 
                renderer: !!window.renderer, 
                clock: !!window.clock,
                totalElapsedTime: typeof window.totalElapsedTime
            });
        };
        
        // Create wrapper functions for compatibility with main.js
        let renderCount = 0;
        window.render = function() {
            if (sceneCore.scene && sceneCore.camera && sceneCore.renderer) {
                sceneCore.renderer.render(sceneCore.scene, sceneCore.camera);
                renderCount++;
                if (renderCount % 60 === 0) { // Log every 60 frames (about once per second at 60fps)
                    console.log(`🎬 Rendered ${renderCount} frames. Scene has ${sceneCore.scene.children.length} objects`);
                }
            } else {
                console.warn('⚠️ Scene, camera, or renderer not available for rendering', {
                    scene: !!sceneCore.scene,
                    camera: !!sceneCore.camera, 
                    renderer: !!sceneCore.renderer
                });
            }
        };
        
        window.updateScene = function(delta) {
            globalTotalElapsedTime += delta;
            sceneCore.updateScene(delta);
        };
        
        // Wrapper for updateOceanAnimation - main.js calls with no params
        window.updateOceanAnimation = function() {
            if (window.camera) {
                water.updateOceanAnimation(window.totalElapsedTime, window.camera);
            }
        };
        
        // Wrapper for updateDayNightCycle - main.js calls with no params
        window.updateDayNightCycle = function() {
            lighting.updateDayNightCycle();
        };
        
        // Make terrain functions globally available
        window.getTerrainHeight = terrain.getTerrainHeight;
        window.detectBiome = terrain.detectBiome;
        
        // Make grass system available globally
        window.GrassSystem = grass.GrassSystem;
        
        console.log('✅ All scene modules loaded successfully');
        return true;
    } catch (error) {
        console.error('❌ Failed to load scene modules:', error);
        console.error('Stack trace:', error.stack);
        return false;
    }
}

// Initialize the modules when the script loads
(async function() {
    await loadSceneModules();
    console.log('🎯 Scene modules initialization complete - main.js can now proceed');
})();