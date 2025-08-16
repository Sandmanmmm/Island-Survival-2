// Biome Props System - Object placement and generation
import { BIOMES, WATER_LEVEL } from './constants.js';

// Note: THREE.js is loaded globally via CDN in index.html

export function createBiomeProps(biome, x, z, y) {
    const props = [];
    
    switch(biome.id) {
        case BIOMES.BEACH.id:
            if (Math.random() < 0.15) { // Reduced from 0.3 to 0.15 (15% chance)
                const palmTree = createPalmTree(x, y, z);
                props.push(palmTree);
                console.log(`🌴 [Props] Created palm tree at (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`);
            }
            if (Math.random() < 0.1) {
                props.push(createDriftwood(x, y, z));
            }
            if (Math.random() < 0.15) { // Back to reasonable spawn rate
                props.push(createCrab(x, y, z));
            }
            break;
            
        case BIOMES.TROPICAL_FOREST.id:
            if (Math.random() < 0.4) {
                props.push(createTropicalTree(x, y, z));
            }
            if (Math.random() < 0.2) {
                props.push(createFern(x, y, z)); // Grass patches in forest
            }
            break;
            
        case BIOMES.ROCKY_CLIFFS.id:
            if (Math.random() < 0.6) {
                props.push(createRock(x, y, z));
            }
            // No grass patches on rocky cliffs
            break;
            
        case BIOMES.GRASSLAND.id:
            if (Math.random() < 0.1) {
                props.push(createSmallTree(x, y, z));
            }
            if (Math.random() < 0.3) {
                props.push(createFern(x, y, z)); // Grass patches in grassland (makes sense!)
            }
            break;
            
        case BIOMES.LAGOON.id:
            if (Math.random() < 0.2) {
                props.push(createReed(x, y, z));
            }
            // No grass patches in lagoon (water area)
            break;
    }
    
    return props;
}

function createPalmTree(x, y, z) {
    const group = new THREE.Group();
    
    // Trunk with bark texture
    const trunkGeometry = new THREE.CylinderGeometry(0.3, 0.4, 8, 8);
    
    // Use cached bark texture or fallback
    let trunkMaterial;
    if (window.globalBarkTexture) {
        trunkMaterial = new THREE.MeshStandardMaterial({ 
            map: window.globalBarkTexture,
            roughness: 0.8,
            metalness: 0.0
        });
    } else {
        trunkMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x8B4513,
            roughness: 0.8,
            metalness: 0.0
        });
    }
    
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = 4;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);
    
    // Palm fronds
    for (let i = 0; i < 6; i++) {
        const frondGeometry = new THREE.ConeGeometry(0.1, 4, 4);
        const frondMaterial = new THREE.MeshStandardMaterial({ color: 0x228B22 });
        const frond = new THREE.Mesh(frondGeometry, frondMaterial);
        frond.position.y = 8;
        frond.rotation.z = (i / 6) * Math.PI * 2;
        frond.rotation.x = Math.PI / 4;
        group.add(frond);
    }
    
    // Coconuts clustered near the top
    const numCoconuts = 3 + Math.floor(Math.random() * 3); // 3-5 coconuts
    console.log(`🥥 [Debug] Adding ${numCoconuts} coconuts to palm tree at (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`);
    
    for (let i = 0; i < numCoconuts; i++) {
        const coconutGeometry = new THREE.SphereGeometry(0.3, 12, 12); // Realistic coconut size
        const coconutMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x8B4513, // Brown coconut
            roughness: 0.8,
            metalness: 0.1
        }); 
        const coconut = new THREE.Mesh(coconutGeometry, coconutMaterial);
        
        // Position coconuts in a cluster near the top of the trunk
        const angle = (i / numCoconuts) * Math.PI * 2 + Math.random() * 0.5;
        const radius = 0.4 + Math.random() * 0.3;
        coconut.position.x = Math.cos(angle) * radius;
        coconut.position.z = Math.sin(angle) * radius;
        coconut.position.y = 7.0 + Math.random() * 0.8; // Lower position for visibility
        
        coconut.castShadow = true;
        coconut.receiveShadow = true;
        group.add(coconut);
        
        console.log(`  🥥 Coconut ${i+1} at local pos (${coconut.position.x.toFixed(2)}, ${coconut.position.y.toFixed(2)}, ${coconut.position.z.toFixed(2)})`);
    }
    
    group.position.set(x, y, z);
    return group;
}

function createTropicalTree(x, y, z) {
    const group = new THREE.Group();
    
    // Trunk with bark texture
    const trunkGeometry = new THREE.CylinderGeometry(0.5, 0.8, 6, 8);
    
    // Load bark texture or use fallback color
    let trunkMaterial;
    if (window.globalBarkTexture) {
        trunkMaterial = new THREE.MeshStandardMaterial({ 
            map: window.globalBarkTexture,
            roughness: 0.8,
            metalness: 0.0
        });
    } else {
        // Create bark texture if not available
        const loader = new THREE.TextureLoader();
        loader.load('textures/bark.png', 
            (texture) => {
                texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
                texture.repeat.set(1, 2); // Repeat texture vertically for trunk
                trunk.material.map = texture;
                trunk.material.needsUpdate = true;
                window.globalBarkTexture = texture; // Cache for other trees
            },
            undefined,
            (error) => {
                console.log('Could not load bark texture, using fallback color');
            }
        );
        // Fallback material while loading
        trunkMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x654321,
            roughness: 0.8,
            metalness: 0.0
        });
    }
    
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = 3;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);
    
    // Canopy
    const canopyGeometry = new THREE.SphereGeometry(3, 8, 8);
    const canopyMaterial = new THREE.MeshStandardMaterial({ color: 0x228B22 });
    const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
    canopy.position.y = 7;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    group.add(canopy);
    
    group.position.set(x, y, z);
    return group;
}

function createSmallTree(x, y, z) {
    const group = new THREE.Group();
    
    // Trunk with bark texture
    const trunkGeometry = new THREE.CylinderGeometry(0.2, 0.3, 3, 6);
    
    // Use cached bark texture or fallback
    let trunkMaterial;
    if (window.globalBarkTexture) {
        trunkMaterial = new THREE.MeshStandardMaterial({ 
            map: window.globalBarkTexture,
            roughness: 0.8,
            metalness: 0.0
        });
    } else {
        trunkMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x8B4513,
            roughness: 0.8,
            metalness: 0.0
        });
    }
    
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = 1.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);
    
    // Canopy
    const canopyGeometry = new THREE.SphereGeometry(1.5, 8, 8);
    const canopyMaterial = new THREE.MeshStandardMaterial({ color: 0x32CD32 });
    const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
    canopy.position.y = 3.5;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    group.add(canopy);
    
    group.position.set(x, y, z);
    return group;
}

function createRock(x, y, z) {
    // Create rock with random variations
    let rockyTexture = window.globalRockyTexture;
    if (!rockyTexture) {
        // Fallback texture if rocky texture not available
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 64, 64);
        rockyTexture = new THREE.CanvasTexture(canvas);
    }

    const material = rockyTexture ? new THREE.MeshStandardMaterial({
        map: rockyTexture,
        roughness: 0.9,
        metalness: 0.0
    }) : new THREE.MeshStandardMaterial({
        color: 0x808080,
        roughness: 0.9,
        metalness: 0.0
    });
    
    console.log('Material created for rock; usingGlobalTex=', !!window.globalRockyTexture);

    // Irregular rock shape
    const scale = 0.5 + Math.random() * 0.8;
    const geometry = new THREE.DodecahedronGeometry(scale);
    const rock = new THREE.Mesh(geometry, material);
    
    rock.position.set(x, y + scale/2, z);
    rock.rotation.x = Math.random() * Math.PI;
    rock.rotation.y = Math.random() * Math.PI;
    rock.rotation.z = Math.random() * Math.PI;
    rock.castShadow = true;
    rock.receiveShadow = true;
    
    return rock;
}

function createFern(x, y, z) {
    const group = new THREE.Group();
    
    // Optimized grass patches with tapered blades using PlaneGeometry
    const numBlades = 30 + Math.floor(Math.random() * 20); // 30-49 blades for bigger patches
    
    // Create tapered grass blade by modifying PlaneGeometry vertices
    function createGrassBladeGeometry(width, height) {
        // Create plane with vertical segments for tapering
        const geometry = new THREE.PlaneGeometry(width, height, 1, 3);
        const positions = geometry.attributes.position.array;
        
        // Modify vertices to create tapered shape
        for (let i = 0; i < positions.length; i += 3) {
            const x = positions[i];
            const y = positions[i + 1];
            
            // Calculate how far up the blade we are (0 = bottom, 1 = top)
            const heightRatio = (y + height/2) / height;
            
            // Taper the width - full width at bottom, narrow at top
            const taperFactor = 1 - (heightRatio * 0.8); // Keep 20% width at top
            positions[i] = x * taperFactor;
        }
        
        geometry.attributes.position.needsUpdate = true;
        return geometry;
    }
    
    // Pre-create realistic grass blade geometries
    const bladeGeometries = [
        createGrassBladeGeometry(0.03, 0.5),
        createGrassBladeGeometry(0.04, 0.7),
        createGrassBladeGeometry(0.035, 0.9),
        createGrassBladeGeometry(0.03, 1.1)
    ];
    
    // Create 3-4 sub-clusters for natural look (bigger patches)
    const numClusters = 3 + Math.floor(Math.random() * 2);
    const clusterCenters = [];
    
    for (let c = 0; c < numClusters; c++) {
        const clusterAngle = Math.random() * Math.PI * 2;
        const clusterRadius = Math.random() * 0.8; // Doubled from 0.4 to 0.8
        clusterCenters.push({
            x: Math.cos(clusterAngle) * clusterRadius,
            z: Math.sin(clusterAngle) * clusterRadius
        });
    }
    
    // Shared materials for performance
    const grassMaterials = [
        new THREE.MeshLambertMaterial({ color: 0x228B22, side: THREE.DoubleSide }),
        new THREE.MeshLambertMaterial({ color: 0x32CD32, side: THREE.DoubleSide }),
        new THREE.MeshLambertMaterial({ color: 0x9ACD32, side: THREE.DoubleSide }),
        new THREE.MeshLambertMaterial({ color: 0x6B8E23, side: THREE.DoubleSide })
    ];
    
    for (let i = 0; i < numBlades; i++) {
        const bladeGeometry = bladeGeometries[Math.floor(Math.random() * bladeGeometries.length)];
        const bladeMaterial = grassMaterials[Math.floor(Math.random() * grassMaterials.length)];
        
        const blade = new THREE.Mesh(bladeGeometry, bladeMaterial);
        
        // Position blades near cluster centers
        const targetCluster = clusterCenters[Math.floor(Math.random() * clusterCenters.length)];
        const localAngle = Math.random() * Math.PI * 2;
        const localRadius = Math.random() * 0.4; // Doubled from 0.2 to 0.4 for wider spread within clusters
        
        blade.position.x = targetCluster.x + Math.cos(localAngle) * localRadius;
        blade.position.z = targetCluster.z + Math.sin(localAngle) * localRadius;
        blade.position.y = bladeGeometry.parameters.height / 2; // Position so base touches ground
        
        // Standard PlaneGeometry orientation - this should work
        blade.rotation.x = 0;
        blade.rotation.y = Math.random() * Math.PI * 2; // Random facing direction
        blade.rotation.z = (Math.random() - 0.5) * 0.2; // Slight lean
        
        blade.castShadow = true;
        blade.receiveShadow = true;
        group.add(blade);
    }
    
    group.position.set(x, y, z);
    return group;
}

function createDriftwood(x, y, z) {
    const geometry = new THREE.CylinderGeometry(0.1, 0.2, 2, 6);
    const material = new THREE.MeshStandardMaterial({ color: 0xD2B48C });
    const log = new THREE.Mesh(geometry, material);
    
    log.position.set(x, y + 0.1, z);
    log.rotation.z = Math.random() * Math.PI;
    log.rotation.y = Math.random() * Math.PI;
    log.castShadow = true;
    log.receiveShadow = true;
    
    return log;
}

function createReed(x, y, z) {
    const group = new THREE.Group();
    
    for (let i = 0; i < 3; i++) {
        const reedGeometry = new THREE.CylinderGeometry(0.05, 0.05, 2, 4);
        const reedMaterial = new THREE.MeshStandardMaterial({ color: 0x228B22 });
        const reed = new THREE.Mesh(reedGeometry, reedMaterial);
        reed.position.x = (Math.random() - 0.5) * 0.5;
        reed.position.y = 1;
        reed.position.z = (Math.random() - 0.5) * 0.5;
        group.add(reed);
    }
    
    group.position.set(x, Math.max(y, WATER_LEVEL), z);
    return group;
}

function createCrab(x, y, z) {
    const crab = new THREE.Group();
    
    // Crab body (main shell)
    const bodyGeometry = new THREE.SphereGeometry(0.15, 8, 6);
    bodyGeometry.scale(1.2, 0.6, 1); // Flatten and widen for crab shape
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xCD5C5C, // Indian red crab color
        roughness: 0.7,
        metalness: 0.1
    });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.1;
    crab.add(body);
    
    // Crab claws
    const clawGeometry = new THREE.SphereGeometry(0.08, 6, 4);
    clawGeometry.scale(1.5, 0.8, 0.8); // Elongate claws
    const clawMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xB22222, // Darker red for claws
        roughness: 0.8,
        metalness: 0.1
    });
    
    // Left claw - back to original position
    const leftClaw = new THREE.Mesh(clawGeometry, clawMaterial);
    leftClaw.position.set(-0.2, 0.05, 0.15); // Back to Z axis front
    leftClaw.rotation.z = -0.3;
    leftClaw.userData.type = 'claw';
    crab.add(leftClaw);
    
    // Right claw - back to original position
    const rightClaw = new THREE.Mesh(clawGeometry, clawMaterial);
    rightClaw.position.set(0.2, 0.05, 0.15); // Back to Z axis front
    rightClaw.rotation.z = 0.3;
    rightClaw.userData.type = 'claw';
    crab.add(rightClaw);
    
    // Crab legs (simple cylinders)
    const legGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.12, 4);
    const legMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xA0522D, // Brown legs
        roughness: 0.9
    });
    
    // 6 legs (3 on each side)
    for (let i = 0; i < 6; i++) {
        const leg = new THREE.Mesh(legGeometry, legMaterial);
        const side = i < 3 ? -1 : 1;
        const legIndex = i % 3;
        
        leg.position.set(
            side * 0.15,
            0.02,
            -0.1 + (legIndex * 0.1)
        );
        leg.rotation.z = side * 0.8;
        leg.rotation.x = 0.3;
        crab.add(leg);
    }
    
    // Crab eyes (tiny black spheres)
    const eyeGeometry = new THREE.SphereGeometry(0.03, 4, 4);
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x000000 });
    
    const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    leftEye.position.set(-0.08, 0.15, 0.12); // Put eyes back in visible position
    crab.add(leftEye);
    
    const rightEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    rightEye.position.set(0.08, 0.15, 0.12); // Put eyes back in visible position
    crab.add(rightEye);
    
    // Position the crab on the beach
    crab.position.set(x, y + 0.05, z);
    // Don't set initial rotation here - let animation handle it
    // crab.rotation.y = Math.random() * Math.PI * 2; // Remove this line
    
    // Add animation data for crawling with unique randomization
    const uniqueId = Math.random() * 10000; // Unique identifier for this crab
    crab.userData.isAnimated = true;
    crab.userData.animationType = 'crab';
    crab.userData.speed = 0.8 + Math.random() * 0.6; // Increased speed for more visible movement
    crab.userData.direction = (Math.random() + uniqueId * 0.001) * Math.PI * 2; // More unique initial direction
    crab.userData.changeDirectionTimer = Math.random() * 3; // Start with random timer
    crab.userData.originalY = y + 0.05;
    crab.userData.isPaused = false;
    crab.userData.pauseTimer = 0;
    crab.userData.uniqueOffset = uniqueId; // Use for unique timing patterns
    
    crab.castShadow = true;
    crab.receiveShadow = true;
    
    console.log(`🦀 [Props] Created crab at (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`);
    
    return crab;
}
