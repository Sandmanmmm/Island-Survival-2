// Weather system
let weatherParticles = null;

function updateWeatherSystem(delta) {
    if (!gameState.isPlaying || gameState.gameOver) return;
    
    // Update weather duration
    if (gameState.weather.duration > 0) {
        gameState.weather.duration -= delta;
        if (gameState.weather.duration <= 0) {
            clearWeather();
        }
    }
    
    // Update rain particles
    if (weatherParticles && gameState.weather.current === 'rain') {
        const positions = weatherParticles.geometry.attributes.position.array;
        for (let i = 1; i < positions.length; i += 3) {
            positions[i] -= 0.5;
            if (positions[i] < 0) {
                positions[i] = 50;
            }
        }
        weatherParticles.geometry.attributes.position.needsUpdate = true;
    }
}

function startRain() {
    if (gameState.weather.current === 'rain') return;
    
    gameState.weather.current = 'rain';
    gameState.weather.duration = 15 + Math.random() * 15;
    gameState.player.speedMultiplier = 0.7;
    
    document.getElementById('rainEffect').style.opacity = '1';
    
    if (!weatherParticles) {
        const rainGeometry = new THREE.BufferGeometry();
        const rainCount = 1000;
        const positions = new Float32Array(rainCount * 3);
        
        for (let i = 0; i < rainCount * 3; i += 3) {
            positions[i] = (Math.random() - 0.5) * 100;
            positions[i + 1] = Math.random() * 50;
            positions[i + 2] = (Math.random() - 0.5) * 100;
        }
        
        rainGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        
        const rainMaterial = new THREE.PointsMaterial({
            color: 0xaaaaaa,
            size: 0.1,
            transparent: true,
            opacity: 0.6
        });
        
        weatherParticles = new THREE.Points(rainGeometry, rainMaterial);
        scene.add(weatherParticles);
    }
    
    showNotification('🌧️ Rain started! Movement slowed.');
}

function startWind() {
    if (gameState.weather.current === 'wind') return;
    
    gameState.weather.current = 'wind';
    gameState.weather.windStrength = 0.3 + Math.random() * 0.2;
    gameState.weather.duration = 10 + Math.random() * 10;
    
    document.getElementById('windIndicator').style.display = 'block';
    showNotification('💨 Strong winds! Watch your step!');
}

function clearWeather() {
    gameState.weather.current = 'clear';
    gameState.weather.duration = 0;
    gameState.weather.windStrength = 0;
    gameState.player.speedMultiplier = 1;
    
    document.getElementById('rainEffect').style.opacity = '0';
    document.getElementById('windIndicator').style.display = 'none';
    
    if (weatherParticles) {
        scene.remove(weatherParticles);
        weatherParticles = null;
    }
    
    showNotification('☀️ Weather cleared up!');
}
