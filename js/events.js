// Random events system
function updateEvents(delta) {
    if (!gameState.isPlaying || gameState.gameOver) return;
    
    totalElapsedTime += delta;
    
    // Check if it's time for a random event
    if (totalElapsedTime - gameState.events.lastEventTime > gameState.events.eventCooldown) {
        if (Math.random() < 0.3) {
            triggerRandomEvent();
            gameState.events.lastEventTime = totalElapsedTime;
        }
    }
}

function triggerRandomEvent() {
    const events = [
        { type: 'rain', chance: 0.15 },
        { type: 'wind', chance: 0.12 },
        { type: 'crate', chance: 0.08 },
        { type: 'branches', chance: 0.10 },
        { type: 'mushrooms', chance: 0.10 },
        { type: 'clear', chance: 0.45 }
    ];
    
    const random = Math.random();
    let cumulative = 0;
    let selectedEvent = null;
    
    for (const event of events) {
        cumulative += event.chance;
        if (random < cumulative) {
            selectedEvent = event.type;
            break;
        }
    }
    
    switch(selectedEvent) {
        case 'rain':
            startRain();
            break;
        case 'wind':
            startWind();
            break;
        case 'crate':
            spawnCrate();
            break;
        case 'branches':
            dropBranches();
            break;
        case 'mushrooms':
            spawnMushrooms();
            break;
        case 'clear':
            if (gameState.weather.current !== 'clear') {
                clearWeather();
            }
            break;
    }
}

function spawnCrate() {
    let x, z, h;
    const WATER_THRESHOLD = -1.25;
    let attempts = 0;
    do {
        const angle = Math.random() * Math.PI * 2;
        const radius = 10 + Math.random() * (gameState.world.islandRadius * 0.7);
        x = Math.cos(angle) * radius;
        z = Math.sin(angle) * radius;
        h = getTerrainHeight(x, z);
        attempts++;
    } while (h < WATER_THRESHOLD && attempts < 50);
    const crateGeometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const crateMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
    const crate = new THREE.Mesh(crateGeometry, crateMaterial);
    crate.position.set(x, h + 0.75, z);
    crate.castShadow = true;
    scene.add(crate);
    
    resources.push({
        mesh: crate,
        type: 'crate',
        collected: false,
        special: true
    });
    
    showNotification('📦 A mysterious crate washed ashore!');
}

function dropBranches() {
    const branchCount = 2 + Math.floor(Math.random() * 3);
    const WATER_THRESHOLD = -1.25;
    for (let i = 0; i < branchCount; i++) {
        let x, z, h, attempts = 0;
        do {
            const angle = Math.random() * Math.PI * 2;
            const radius = 5 + Math.random() * (gameState.world.islandRadius * 0.6);
            x = Math.cos(angle) * radius;
            z = Math.sin(angle) * radius;
            h = getTerrainHeight(x, z);
            attempts++;
        } while (h < WATER_THRESHOLD && attempts < 40);
        const branchGeometry = new THREE.CylinderGeometry(0.1, 0.15, 1.5, 6);
        const branchMaterial = new THREE.MeshLambertMaterial({ color: 0x654321 });
        const branch = new THREE.Mesh(branchGeometry, branchMaterial);
        branch.position.set(x, h + 0.3, z);
        branch.rotation.z = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
        branch.castShadow = true;
        scene.add(branch);
        
        resources.push({
            mesh: branch,
            type: 'wood',
            collected: false
        });
    }
    
    showNotification(`🌿 ${branchCount} branches fell from the trees!`);
}

function spawnMushrooms() {
    const mushroomCount = 3 + Math.floor(Math.random() * 3);
    const WATER_THRESHOLD = -1.25;
    for (let i = 0; i < mushroomCount; i++) {
        let x, z, h, attempts = 0;
        do {
            const angle = Math.random() * Math.PI * 2;
            const radius = 8 + Math.random() * (gameState.world.islandRadius * 0.65);
            x = Math.cos(angle) * radius;
            z = Math.sin(angle) * radius;
            h = getTerrainHeight(x, z);
            attempts++;
        } while (h < WATER_THRESHOLD && attempts < 40);
        const group = new THREE.Group();
        
        // Stem
        const stemGeometry = new THREE.CylinderGeometry(0.15, 0.2, 0.5, 6);
        const stemMaterial = new THREE.MeshLambertMaterial({ color: 0xFFFFE0 });
        const stem = new THREE.Mesh(stemGeometry, stemMaterial);
        stem.position.y = 0.25;
        group.add(stem);
        
        // Cap
        const capGeometry = new THREE.SphereGeometry(0.4, 8, 6);
        const capMaterial = new THREE.MeshLambertMaterial({ color: 0xFF6347 });
        const cap = new THREE.Mesh(capGeometry, capMaterial);
        cap.position.y = 0.5;
        cap.scale.y = 0.6;
        group.add(cap);
        
        group.position.set(x, h, z);
        scene.add(group);
        
        resources.push({
            mesh: group,
            type: 'food',
            collected: false
        });
    }
    
    showNotification(`🍄 ${mushroomCount} mushrooms sprouted!`);
}
