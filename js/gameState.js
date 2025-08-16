// Game State Management
const gameState = {
    resources: {
        wood: 0,
        stone: 0,
        food: 0
    },
    player: {
        position: { x: 0, y: 2, z: 0 },
        velocity: { x: 0, y: 0, z: 0 },
        height: 2,
        hunger: 100,
        energy: 100,
        isResting: false,
        speedMultiplier: 1,
        isSwimming: false,
        underwaterDepth: 0
    },
    time: {
        current: 6,
        dayLength: 120,
        isNight: false
    },
    weather: {
        current: 'clear',
        rainIntensity: 0,
        windStrength: 0,
        duration: 0
    },
    events: {
        lastEventTime: 0,
        eventCooldown: 15,
        activeNotifications: []
    },
    isPlaying: false,
    gameOver: false,
    world: {
        islandRadius: 150, // expanded island radius (was ~40)
        maxHeight: 10
    }
};

// Game State Functions
function resetGameState() {
    gameState.resources.wood = 0;
    gameState.resources.stone = 0;
    gameState.resources.food = 0;
    gameState.player.hunger = 100;
    gameState.player.energy = 100;
    gameState.player.isResting = false;
    gameState.player.speedMultiplier = 1;
    gameState.player.isSwimming = false;
    gameState.player.underwaterDepth = 0;
    gameState.time.current = 6;
    gameState.weather.current = 'clear';
    gameState.weather.duration = 0;
    gameState.weather.windStrength = 0;
    gameState.events.lastEventTime = 0;
    gameState.gameOver = false;
    // world settings persist; adjust here if dynamic scaling needed
}

function updateGameStats(delta) {
    if (!gameState.isPlaying || gameState.gameOver || gameState.player.isResting) return;
    
    const hungerRate = gameState.weather.current === 'rain' ? 1.2 : 1.5;
    let energyRate = 1;
    
    // Swimming increases energy drain
    if (gameState.player.isSwimming) {
        energyRate = 1.5; // Swimming is more tiring
        // Show swimming status in notifications occasionally
        if (Math.random() < 0.001) { // Very low chance per frame
            showNotification('🌊 Swimming in the ocean...');
        }
    }
    
    gameState.player.hunger -= delta * hungerRate;
    gameState.player.energy -= delta * energyRate;
    
    gameState.player.hunger = Math.max(0, Math.min(100, gameState.player.hunger));
    gameState.player.energy = Math.max(0, Math.min(100, gameState.player.energy));
    
    if (gameState.player.hunger <= 0 || gameState.player.energy <= 0) {
        const reason = gameState.player.hunger <= 0 ? 'You starved!' : 'You collapsed from exhaustion!';
        gameOver(reason);
    }
}

function gameOver(reason) {
    gameState.gameOver = true;
    gameState.isPlaying = false;
    
    const daysAlive = Math.floor(gameState.time.current / 24);
    document.getElementById('deathReason').textContent = reason;
    document.getElementById('daysSurvived').textContent = daysAlive;
    document.getElementById('gameOver').style.display = 'block';
}

// Make gameState globally available
window.gameState = gameState;
