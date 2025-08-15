// Player movement and controls
const keys = {};
let mouseX = 0, mouseY = 0;
let currentMouseX = 0, currentMouseY = 0;
let targetRotationY = 0, targetRotationX = 0;
let currentRotationY = 0, currentRotationX = 0;

function setupPlayerControls() {
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('click', onClick);
}

function onKeyDown(e) {
    keys[e.key.toLowerCase()] = true;
    keys[e.key] = true; // Also store original case for space character
    
    if (!gameState.isPlaying || gameState.gameOver) return;
    
    switch(e.key.toLowerCase()) {
        case 'e':
            gatherResource();
            break;
        case 'f':
            eatFood();
            break;
        case 'r':
            if (!gameState.player.isResting) {
                startResting();
            }
            break;
    }
}

function onKeyUp(e) {
    keys[e.key.toLowerCase()] = false;
    keys[e.key] = false; // Also clear original case
}

function onMouseMove(e) {
    if (gameState.isPlaying && !gameState.gameOver) {
        mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        mouseY = (e.clientY / window.innerHeight) * 2 - 1;
        targetRotationY = -mouseX * Math.PI * 0.5;
        targetRotationX = mouseY * Math.PI * 0.3;
    }
}

function onClick(e) {
    if (gameState.isPlaying && !gameState.gameOver && !e.target.closest('button')) {
        gatherResource();
    }
}

function updatePlayer(delta) {
    if (gameState.player.isResting) return;
    
    updateCameraRotation(delta);
    updateMovement(delta);
}

function updateCameraRotation(delta) {
    const rotationSpeed = 3;
    currentRotationY += (targetRotationY - currentRotationY) * rotationSpeed * delta;
    currentRotationX += (targetRotationX - currentRotationX) * rotationSpeed * delta;
    
    camera.rotation.set(0, 0, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = currentRotationY;
    camera.rotation.x = currentRotationX;
}

function updateMovement(delta) {
    const isRunning = keys['shift'];
    const moveVector = new THREE.Vector3();
    
    // Calculate forward and right vectors based on camera rotation
    const forward = new THREE.Vector3(
        Math.sin(currentRotationY),
        0,
        Math.cos(currentRotationY)
    );
    forward.normalize();
    
    const right = new THREE.Vector3(
        Math.sin(currentRotationY + Math.PI / 2),
        0,
        Math.cos(currentRotationY + Math.PI / 2)
    );
    right.normalize();
    
    // Handle movement input
    if (keys['w'] || keys['arrowup']) moveVector.add(forward);
    if (keys['s'] || keys['arrowdown']) moveVector.sub(forward);
    if (keys['a'] || keys['arrowleft']) moveVector.sub(right);
    if (keys['d'] || keys['arrowright']) moveVector.add(right);
    
    // Apply wind effect if active
    if (gameState.weather.windStrength > 0) {
        const windPush = new THREE.Vector3(
            Math.sin(totalElapsedTime * 2) * gameState.weather.windStrength * 0.5,
            0,
            Math.cos(totalElapsedTime * 2) * gameState.weather.windStrength * 0.5
        );
        moveVector.add(windPush.multiplyScalar(delta));
    }
    
    // Check if player is in water (no more island boundary restrictions!)
    const currentGroundY = getTerrainHeight(camera.position.x, camera.position.z);
    const waterSurfaceY = -2.0; // WATER_LEVEL constant
    const playerBottomY = camera.position.y - gameState.player.height;
    
    // Determine swimming state - player is swimming if:
    // 1. Their bottom is below water surface AND
    // 2. The ground beneath them is also below water (they're not on land that's above water)
    const wasSwimming = gameState.player.isSwimming;
    const isOverWater = currentGroundY < waterSurfaceY - 0.5; // Ground is underwater
    const isPlayerInWater = playerBottomY < waterSurfaceY;
    
    gameState.player.isSwimming = isPlayerInWater && isOverWater;
    gameState.player.underwaterDepth = Math.max(0, waterSurfaceY - camera.position.y);
    
    // Swimming state change notifications
    if (!wasSwimming && gameState.player.isSwimming) {
        console.log(`Entering water - Ground: ${currentGroundY.toFixed(2)}, Player: ${playerBottomY.toFixed(2)}, Water: ${waterSurfaceY}`);
        showNotification('🏊 Entering water!');
        // Show swimming controls
        const swimmingControls = document.getElementById('swimmingControls');
        if (swimmingControls) swimmingControls.style.display = 'block';
    } else if (wasSwimming && !gameState.player.isSwimming) {
        console.log(`Back on land - Ground: ${currentGroundY.toFixed(2)}, Player: ${playerBottomY.toFixed(2)}, Water: ${waterSurfaceY}`);
        showNotification('🏃 Back on land!');
        // Hide swimming controls
        const swimmingControls = document.getElementById('swimmingControls');
        if (swimmingControls) swimmingControls.style.display = 'none';
    }
    
    // Apply movement
    if (moveVector.length() > 0) {
        moveVector.normalize();
        
        let speed, energyCost;
        if (gameState.player.isSwimming) {
            // Swimming physics
            speed = isRunning ? 8 : 5; // Slower in water
            energyCost = isRunning ? 5 : 2; // More energy cost
            
            // Add vertical movement when swimming
            if (keys['space'] || keys[' ']) {
                moveVector.y += 0.5; // Swim up
            }
            if (keys['shift'] && !isRunning) { // Use shift to dive when not sprinting
                moveVector.y -= 0.5; // Dive down
            }
            
            // Apply buoyancy - tend to float toward surface
            const buoyancyStrength = 0.3;
            if (camera.position.y < waterSurfaceY) {
                moveVector.y += buoyancyStrength * delta * 10;
            }
        } else {
            // Land movement
            speed = isRunning ? 15 : 10;
            energyCost = isRunning ? 3 : 0;
            
            // Keep movement horizontal on land
            moveVector.y = 0;
        }
        
        speed *= gameState.player.speedMultiplier;
        moveVector.multiplyScalar(speed * delta);
        
        const newPos = camera.position.clone().add(moveVector);
        
        if (gameState.player.isSwimming) {
            // No boundary restrictions when swimming - allow ocean exploration
            camera.position.copy(newPos);
        } else {
            // On land - check if we're within island boundaries OR close to shore
            const distanceFromCenter = Math.sqrt(newPos.x * newPos.x + newPos.z * newPos.z);
            const groundY = getTerrainHeight(newPos.x, newPos.z);
            
            // Allow movement if within island OR if on valid ground above water
            if (distanceFromCenter < gameState.world.islandRadius * 1.2 && groundY > waterSurfaceY - 0.5) {
                // Desired camera Y = ground + player height
                const targetY = groundY + gameState.player.height;
                // Smooth vertical movement to avoid jitter on noise
                newPos.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.25);
                camera.position.copy(newPos);
            } else if (distanceFromCenter < gameState.world.islandRadius * 0.98) {
                // Fallback: old boundary logic for areas far from water
                const targetY = groundY + gameState.player.height;
                newPos.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.25);
                camera.position.copy(newPos);
            }
        }
        
        // Drain energy
        if (energyCost > 0) {
            gameState.player.energy -= delta * energyCost;
        }
    } else {
        // Handle idle state
        if (gameState.player.isSwimming) {
            // Apply buoyancy when idle in water
            if (camera.position.y < waterSurfaceY) {
                const buoyancyForce = (waterSurfaceY - camera.position.y) * 2;
                camera.position.y += buoyancyForce * delta;
            }
        } else {
            // Keep feet on ground when idle on land
            const groundY = getTerrainHeight(camera.position.x, camera.position.z);
            const targetY = groundY + gameState.player.height;
            
            // Only adjust Y if we're on valid land (not over deep water)
            if (groundY > waterSurfaceY - 0.5) {
                camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.1);
            }
        }
    }
    
    // Update underwater visual effects
    updateUnderwaterEffects();
}

function eatFood() {
    if (gameState.resources.food > 0 && gameState.player.hunger < 100) {
        gameState.resources.food--;
        gameState.player.hunger = Math.min(100, gameState.player.hunger + 30);
        updateHUD();
        updateStatBars();
        createFloatingText(camera.position, '+30 Hunger');
    }
}

function startResting() {
    if (gameState.player.energy >= 80) return;
    
    gameState.player.isResting = true;
    document.getElementById('restingIndicator').style.display = 'block';
    
    setTimeout(() => {
        gameState.player.isResting = false;
        gameState.player.energy = Math.min(100, gameState.player.energy + 50);
        gameState.time.current += 2;
        if (gameState.time.current >= 24) {
            gameState.time.current -= 24;
        }
        
        document.getElementById('restingIndicator').style.display = 'none';
        updateStatBars();
        createFloatingText(camera.position, '+50 Energy');
    }, 3000);
}

function resetPlayerPosition() {
    camera.position.set(0, gameState.player.height, 5);
    currentRotationY = 0;
    currentRotationX = 0;
    targetRotationY = 0;
    targetRotationX = 0;
    gameState.player.isSwimming = false;
    gameState.player.underwaterDepth = 0;
}

function updateUnderwaterEffects() {
    const underwaterOverlay = document.getElementById('underwaterOverlay');
    
    if (gameState.player.underwaterDepth > 0) {
        // Player is underwater - apply blue tint
        const depthAlpha = Math.min(gameState.player.underwaterDepth * 0.3, 0.7);
        
        if (!underwaterOverlay) {
            // Create underwater overlay if it doesn't exist
            const overlay = document.createElement('div');
            overlay.id = 'underwaterOverlay';
            overlay.style.cssText = `
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: radial-gradient(ellipse at center, 
                    rgba(0, 100, 200, 0) 20%, 
                    rgba(0, 80, 150, ${depthAlpha}) 100%);
                pointer-events: none;
                z-index: 55;
                transition: opacity 0.5s;
            `;
            document.body.appendChild(overlay);
        } else {
            // Update existing overlay
            underwaterOverlay.style.background = `radial-gradient(ellipse at center, 
                rgba(0, 100, 200, 0) 20%, 
                rgba(0, 80, 150, ${depthAlpha}) 100%)`;
            underwaterOverlay.style.opacity = '1';
        }
        
        // Optional: Add subtle fog adjustment for underwater feel
        if (scene && scene.fog) {
            scene.fog.color.setHex(0x004080); // Blue tint
            scene.fog.near = 5;
            scene.fog.far = 50; // Reduced visibility underwater
        }
    } else {
        // Player is above water - remove effects
        if (underwaterOverlay) {
            underwaterOverlay.style.opacity = '0';
        }
        
        // Restore normal fog
        if (scene && scene.fog) {
            updateDayNightCycle(); // This will restore proper fog colors
        }
    }
}
