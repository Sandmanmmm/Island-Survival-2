// UI and HUD management
function updateTime(delta) {
    if (!gameState.isPlaying || gameState.gameOver) return;
    
    const timeSpeed = gameState.player.isResting ? 20 : 1;
    gameState.time.current += (delta * 24 / gameState.time.dayLength) * timeSpeed;
    if (gameState.time.current >= 24) {
        gameState.time.current -= 24;
    }
    
    const hours = Math.floor(gameState.time.current);
    const minutes = Math.floor((gameState.time.current - hours) * 60);
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
    document.getElementById('timeText').textContent = 
        `${displayHours}:${minutes.toString().padStart(2, '0')} ${ampm}`;
}

function updateHUD() {
    document.getElementById('woodCount').textContent = gameState.resources.wood;
    document.getElementById('stoneCount').textContent = gameState.resources.stone;
    document.getElementById('foodCount').textContent = gameState.resources.food;
}

function updateStatBars() {
    document.getElementById('hungerBar').style.width = gameState.player.hunger + '%';
    document.getElementById('hungerValue').textContent = Math.floor(gameState.player.hunger);
    document.getElementById('energyBar').style.width = gameState.player.energy + '%';
    document.getElementById('energyValue').textContent = Math.floor(gameState.player.energy);
    
    const hungerBar = document.getElementById('hungerBar');
    const energyBar = document.getElementById('energyBar');
    
    // Update hunger bar color based on level
    if (gameState.player.hunger < 30) {
        hungerBar.style.background = 'linear-gradient(90deg, #8B0000, #DC143C)';
    } else if (gameState.player.hunger < 60) {
        hungerBar.style.background = 'linear-gradient(90deg, #FF8C00, #FFA500)';
    } else {
        hungerBar.style.background = 'linear-gradient(90deg, #FF6347, #FF4500)';
    }
    
    // Update energy bar color based on level
    if (gameState.player.energy < 30) {
        energyBar.style.background = 'linear-gradient(90deg, #8B4513, #A0522D)';
    } else if (gameState.player.energy < 60) {
        energyBar.style.background = 'linear-gradient(90deg, #DAA520, #FFD700)';
    } else {
        energyBar.style.background = 'linear-gradient(90deg, #FFD700, #FFA500)';
    }
}

function showNotification(message, duration = 3000) {
    const notification = document.getElementById('eventNotification');
    notification.textContent = message;
    notification.style.display = 'block';
    
    setTimeout(() => {
        notification.style.display = 'none';
    }, duration);
}

function startGame() {
    document.getElementById('instructions').style.display = 'none';
    gameState.isPlaying = true;
    gameState.gameOver = false;
}

function resetGame() {
    resetGameState();
    clearWeather();
    resetPlayerPosition();
    
    // Reset time tracking
    totalElapsedTime = 0;
    
    // Recreate resources
    createResources();
    
    // Update UI
    updateHUD();
    updateStatBars();
    
    // Hide game over screen
    document.getElementById('gameOver').style.display = 'none';
    gameState.isPlaying = true;
}
