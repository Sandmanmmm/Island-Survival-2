// Main game loop and initialization
async function init() {
    // Wait for scene modules to be loaded
    console.log('🚀 Main init starting - waiting for scene modules...');
    while (!window.initScene) {
        console.log('⏳ Waiting for scene modules to load...');
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    console.log('✅ Scene modules ready, initializing...');
    
    // Initialize Three.js scene
    await initScene();
    
    // Setup player controls
    setupPlayerControls();
    
    // Delay resource creation slightly to ensure terrain created
    createResources();
    
    // Initialize UI
    updateHUD();
    updateStatBars();
    
    // Start inland
    window.camera.position.set(0, gameState.player.height + 1, 0);
}

function animate() {
    requestAnimationFrame(animate);
    
    if (!window.clock) {
        console.error('❌ Clock not available in animate loop');
        return;
    }
    
    const delta = window.clock.getDelta();
    window.totalElapsedTime += delta; // Update total elapsed time for ocean animation
    
    if (gameState.isPlaying && !gameState.gameOver) {
        // Update player
        updatePlayer(delta);
        
        // Check for nearby resources
        checkNearbyResources();
        
        // Update time and stats
        updateTime(delta);
        updateGameStats(delta);
        updateStatBars();
        
        // Update weather system
        updateWeatherSystem(delta);
        
        // Update events
        updateEvents(delta);
    }
    
    // Always update floating texts and render scene, regardless of game state
    updateFloatingTexts(delta);
    
    // Always update ocean animation for visual continuity
    updateOceanAnimation();
    
    // Always update crab animations
    updateCrabAnimations(delta);
    
    // Always update day/night cycle for visual continuity
    updateDayNightCycle();
    
    // Render the scene (should always render, even when not playing)
    render();
}

// Crab animation system
function updateCrabAnimations(delta) {
    if (!window.scene) {
        return;
    }
    
    // Ensure we have a time reference
    if (window.totalElapsedTime === undefined) {
        window.totalElapsedTime = 0;
    }
    
    let crabCount = 0;
    let animatedCount = 0;
    
    // Find all animated crabs in the scene
    window.scene.traverse((object) => {
        if (object.userData && object.userData.animationType === 'crab') {
            crabCount++;
            
            if (object.userData.isAnimated) {
                animatedCount++;
                
                // Initialize missing properties with unique variations
                if (object.userData.changeDirectionTimer === undefined) {
                    object.userData.changeDirectionTimer = Math.random() * 2;
                }
                if (object.userData.isPaused === undefined) {
                    object.userData.isPaused = false;
                }
                if (object.userData.direction === undefined) {
                    const uniqueOffset = object.userData.uniqueOffset || Math.random() * 1000;
                    object.userData.direction = (Math.random() + uniqueOffset * 0.01) * Math.PI * 2;
                }
                if (object.userData.speed === undefined) {
                    object.userData.speed = 0.8 + Math.random() * 0.6;
                }
                if (object.userData.uniqueOffset === undefined) {
                    object.userData.uniqueOffset = Math.random() * 1000;
                }
                
                // Update direction change timer with unique timing
                const uniqueOffset = object.userData.uniqueOffset;
                const timingVariation = 1 + Math.sin(uniqueOffset * 0.1) * 0.5; // Each crab has different timing
                object.userData.changeDirectionTimer += delta * timingVariation;
                
                // Change direction at different intervals for each crab
                const directionChangeInterval = 1.5 + (uniqueOffset % 3); // 1.5 to 4.5 seconds
                if (object.userData.changeDirectionTimer > directionChangeInterval) {
                    // Generate truly unique direction changes using multiple randomization sources
                    const seed1 = Math.sin(uniqueOffset * 12.9898) * 43758.5453;
                    const seed2 = Math.sin((uniqueOffset + window.totalElapsedTime) * 78.233) * 37285.4927;
                    const seed3 = Math.sin((animatedCount * uniqueOffset) * 23.1406) * 28462.8439;
                    
                    // Combine seeds and normalize to 0-1
                    const combinedSeed = (seed1 + seed2 + seed3) % 1;
                    const normalizedRandom = Math.abs(combinedSeed);
                    
                    object.userData.direction = normalizedRandom * Math.PI * 2;
                    object.userData.changeDirectionTimer = 0;
                    
                    if (animatedCount <= 3) {
                        console.log(`🦀 Crab ${animatedCount} new direction: ${(object.userData.direction * 180 / Math.PI).toFixed(1)}°`);
                    }
                }
                
                // Move the crab
                const speed = object.userData.speed * delta;
                const oldX = object.position.x;
                const oldZ = object.position.z;
                
                object.position.x += Math.cos(object.userData.direction) * speed;
                object.position.z += Math.sin(object.userData.direction) * speed;
                
                // Simple boundary check - keep crabs near spawn point
                const maxDistance = 20;
                const distanceFromCenter = Math.sqrt(object.position.x * object.position.x + object.position.z * object.position.z);
                
                if (distanceFromCenter > maxDistance) {
                    // Turn back toward center
                    const angleToCenter = Math.atan2(-object.position.z, -object.position.x);
                    object.userData.direction = angleToCenter + (Math.random() - 0.5) * 0.5;
                }
                
                // Fix rotation: Apply rotation immediately when direction changes
                object.rotation.y = object.userData.direction + Math.PI;
                
                // Debug rotation for first crab occasionally
                if (animatedCount === 1 && Math.floor(window.totalElapsedTime) % 3 === 0) {
                    console.log(`🦀 Crab dir: ${(object.userData.direction * 180 / Math.PI).toFixed(1)}°, rot: ${(object.rotation.y * 180 / Math.PI).toFixed(1)}°`);
                }
                
                // Add bobbing animation
                if (object.userData.originalY !== undefined) {
                    object.position.y = object.userData.originalY + Math.sin(window.totalElapsedTime * 4) * 0.03;
                }
                
                // Debug movement for first crab (reduced logging)
                if (animatedCount === 1 && Math.floor(window.totalElapsedTime) % 5 === 0) {
                    console.log(`🦀 Crabs moving naturally - ${animatedCount} total animated`);
                }
            }
        }
    });
    
    // Log crab counts occasionally
    if (Math.floor(window.totalElapsedTime * 2) % 30 === 0) {
        console.log(`🦀 Beach ecosystem: ${crabCount} crabs active`);
    }
}

// Initialize and start the game
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await init();
        
        // Auto-start the game for debugging (remove instructions overlay)
        console.log('🎮 Auto-starting game for debugging...');
        startGame();
        
        animate();
    } catch (error) {
        console.error('Game initialization failed:', error);
    }
});
