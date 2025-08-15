// Resource management and interactions
let resources = [];
let nearbyResource = null;
let floatingTexts = [];

function createResources() {
    // Clear existing resources
    resources.forEach(r => scene.remove(r.mesh));
    resources = [];

    const islandRadius = gameState.world.islandRadius;
    // Densities scaled with area (previous 40 radius -> now islandRadius)
    const areaScale = (islandRadius * islandRadius) / (40 * 40);

    const treeCount = Math.floor(15 * areaScale * 0.6); // fewer per area to keep performance
    const rockCount = Math.floor(12 * areaScale * 0.5);
    const bushCount = Math.floor(10 * areaScale * 0.5);

    const WATER_THRESHOLD = -1.25; // anything below treated as water

    // Helper: random point within island with falloff (avoid water edge)
    function randomPoint(minRadiusFactor = 0.05, maxRadiusFactor = 0.9) {
        const r = islandRadius * (minRadiusFactor + (Math.random() * (maxRadiusFactor - minRadiusFactor))) * Math.sqrt(Math.random());
        const theta = Math.random() * Math.PI * 2;
        return { x: Math.cos(theta) * r, z: Math.sin(theta) * r };
    }

    // Simple noise for clustering (reuse from scene Simplex if available)
    function noise2(x, z) {
        if (typeof Simplex !== 'undefined' && Simplex.noise) {
            return (Simplex.noise(x * 0.01, z * 0.01) + 1) / 2;
        }
        return Math.random();
    }

    function place(count, creator, type, minRadiusFactor, maxRadiusFactor, noiseOffset, noiseCutoff) {
        let placed = 0;
        let guard = 0;
        while (placed < count && guard < count * 10) {
            guard++;
            const p = randomPoint(minRadiusFactor, maxRadiusFactor);
            const h = getTerrainHeight(p.x, p.z);
            if (h < WATER_THRESHOLD) continue; // skip water
            if (noise2(p.x + noiseOffset, p.z + noiseOffset) < noiseCutoff) continue; // clustering control
            const obj = creator(p.x, 0, p.z);
            resources.push({ mesh: obj, type, collected: false });
            placed++;
        }
    }

    place(treeCount, createTree, 'wood', 0.1, 0.85, 0, 0.35);
    place(rockCount, createRock, 'stone', 0.15, 0.9, 100, 0.45);
    place(bushCount, createBush, 'food', 0.05, 0.8, 200, 0.4);
}

function createTree(x, y, z) {
    y = getTerrainHeight(x, z); // align to terrain
    const group = new THREE.Group();
    
    // Trunk
    const trunkGeometry = new THREE.CylinderGeometry(0.5, 0.7, 4, 8);
    const trunkMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = 2;
    trunk.castShadow = true;
    group.add(trunk);
    
    // Leaves
    const leavesGeometry = new THREE.SphereGeometry(2, 8, 6);
    const leavesMaterial = new THREE.MeshLambertMaterial({ color: 0x228B22 });
    const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial);
    leaves.position.y = 4.5;
    leaves.castShadow = true;
    group.add(leaves);
    
    group.position.set(x, y, z);
    scene.add(group);
    return group;
}

function createRock(x, y, z) {
    y = getTerrainHeight(x, z);
    const geometry = new THREE.DodecahedronGeometry(1, 0);
    const material = new THREE.MeshLambertMaterial({ color: 0x808080 });
    const rock = new THREE.Mesh(geometry, material);
    rock.position.set(x, y + 0.5, z);
    rock.castShadow = true;
    rock.scale.set(1.2, 0.8, 1.2);
    scene.add(rock);
    return rock;
}

function createBush(x, y, z) {
    y = getTerrainHeight(x, z);
    const geometry = new THREE.SphereGeometry(1, 6, 5);
    const material = new THREE.MeshLambertMaterial({ color: 0x32CD32 });
    const bush = new THREE.Mesh(geometry, material);
    bush.position.set(x, y + 0.5, z);
    bush.castShadow = true;
    bush.scale.set(1.5, 0.8, 1.5);
    scene.add(bush);
    return bush;
}

function createFloatingText(position, text) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = 128;
    canvas.height = 64;
    
    context.fillStyle = 'rgba(255, 255, 255, 1)';
    context.font = 'bold 48px Arial';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 64, 32);
    
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ 
        map: texture,
        transparent: true
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    sprite.position.y += 2;
    sprite.scale.set(2, 1, 1);
    
    scene.add(sprite);
    
    floatingTexts.push({
        sprite: sprite,
        lifetime: 1.0,
        velocity: 0.02
    });
}

function checkNearbyResources() {
    nearbyResource = null;
    let closestDistance = Infinity;
    
    resources.forEach(resource => {
        if (resource.collected) return;
        
        const distance = camera.position.distanceTo(resource.mesh.position);
        if (distance < 4 && distance < closestDistance) {
            closestDistance = distance;
            nearbyResource = resource;
        }
    });
    
    const prompt = document.getElementById('interactPrompt');
    if (nearbyResource) {
        prompt.style.display = 'block';
    } else {
        prompt.style.display = 'none';
    }
}

function gatherResource() {
    if (!nearbyResource || nearbyResource.collected) return;
    
    if (nearbyResource.type === 'crate') {
        const woodAmount = 2 + Math.floor(Math.random() * 4);
        const stoneAmount = 1 + Math.floor(Math.random() * 3);
        const foodAmount = 3 + Math.floor(Math.random() * 3);
        
        gameState.resources.wood += woodAmount;
        gameState.resources.stone += stoneAmount;
        gameState.resources.food += foodAmount;
        
        showNotification(`📦 Found: ${woodAmount} wood, ${stoneAmount} stone, ${foodAmount} food!`);
    } else {
        gameState.resources[nearbyResource.type]++;
        createFloatingText(nearbyResource.mesh.position, '+1');
    }
    
    nearbyResource.collected = true;
    updateHUD();
    
    // Animate resource disappearing
    const mesh = nearbyResource.mesh;
    const startScale = mesh.scale.clone();
    const animationDuration = 0.3;
    let animationTime = 0;
    
    const animate = () => {
        animationTime += 0.016;
        const progress = Math.min(animationTime / animationDuration, 1);
        
        mesh.scale.copy(startScale).multiplyScalar(1 - progress);
        mesh.rotation.y += 0.1;
        
        if (progress < 1) {
            requestAnimationFrame(animate);
        } else {
            scene.remove(mesh);
        }
    };
    animate();
    
    nearbyResource = null;
}

function updateFloatingTexts(delta) {
    floatingTexts = floatingTexts.filter(text => {
        text.lifetime -= delta;
        text.sprite.position.y += text.velocity;
        text.sprite.material.opacity = text.lifetime;
        
        if (text.lifetime <= 0) {
            scene.remove(text.sprite);
            return false;
        }
        return true;
    });
}
