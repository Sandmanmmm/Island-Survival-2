// Main game loop and initialization
async function init() {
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
    camera.position.set(0, gameState.player.height + 1, 0);
}

function animate() {
    requestAnimationFrame(animate);
    
    const delta = clock.getDelta();
    totalElapsedTime += delta; // Update total elapsed time for ocean animation
    
    if (gameState.isPlaying && !gameState.gameOver) {
        // Update player
        updatePlayer(delta);
        
        // Check for nearby resources
        checkNearbyResources();
        
        // Update time and stats
        updateTime(delta);
        updateGameStats(delta);
        updateStatBars();
        
        // Update day/night cycle
        updateDayNightCycle();
        
        // Update weather system
        updateWeatherSystem(delta);
        
        // Update events
        updateEvents(delta);
    }
    
    // Update floating texts
    updateFloatingTexts(delta);
    
    // Update ocean animation
    updateOceanAnimation();
    
    // Render the scene
    render();
}

// Initialize and start the game
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await init();
        animate();
    } catch (error) {
        console.error('Game initialization failed:', error);
    }
});
