// Water System - Ocean, lagoons, and water materials
import { WATER_LEVEL, BIOMES, BIOME_THRESHOLDS } from './constants.js';
import { detectBiome, getTerrainHeight } from './terrain.js';

// Global water variables
export let waterMesh = null;
export let waterMaterial = null;

export function createOcean(scene, islandRadius) {
    console.log('Creating realistic infinite ocean...');
    
    // Ocean ring around island - starts at the outer edge of beach biomes
    // Beach biomes are from 0.7 to 0.95 normalized distance, so start ocean at 0.95
    const oceanGeometry = new THREE.RingGeometry(islandRadius * 0.95, islandRadius * 8, 64, 16);
    oceanGeometry.rotateX(-Math.PI / 2);
    
    // Enhanced water material with more realistic appearance
    waterMaterial = new THREE.MeshStandardMaterial({
        color: 0x006994,
        transparent: true,
        opacity: 0.8,
        roughness: 0.1,
        metalness: 0.0,
        envMapIntensity: 1.0,
        side: THREE.DoubleSide
    });
    
    waterMesh = new THREE.Mesh(oceanGeometry, waterMaterial);
    waterMesh.position.y = WATER_LEVEL;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);
    
    console.log('Ocean created at edge of beach biomes (0.95 radius)');
    
    // Create lagoon water patches
    createLagoonWater(scene, islandRadius);
}

function createLagoonWater(scene, islandRadius) {
    console.log('Creating lagoon water surfaces with beach boundary enforcement...');
    
    // Create single continuous water surfaces for lagoons
    const lagoonPatches = [];
    const gridSize = 100;
    const step = (islandRadius * 2) / gridSize;
    
    // First pass: identify lagoon positions but respect beach boundaries
    const lagoonPositions = [];
    
    for (let x = -islandRadius; x <= islandRadius; x += step) {
        for (let z = -islandRadius; z <= islandRadius; z += step) {
            const distance = Math.sqrt(x * x + z * z);
            if (distance > islandRadius * 0.98) continue;
            
            const normDist = distance / islandRadius;
            const actualHeight = getTerrainHeight(x, z);
            const slope = 0;
            const biome = detectBiome(x, z, actualHeight, normDist, slope, islandRadius, WATER_LEVEL);
            
            // Only create lagoon water if:
            // 1. It's a lagoon biome
            // 2. It's NOT adjacent to beach biomes (beach acts as barrier)
            if (biome === BIOMES.LAGOON) {
                // Check if this lagoon position is surrounded by beaches (island edge)
                const hasBeachNeighbor = checkForBeachNeighbor(x, z, step, islandRadius);
                
                if (!hasBeachNeighbor) {
                    // This is an inland lagoon, safe to add water
                    lagoonPositions.push({ x, z, actualHeight });
                } else {
                    console.log(`Blocking lagoon water at (${x.toFixed(1)}, ${z.toFixed(1)}) - adjacent to beach boundary`);
                }
            }
        }
    }
    
    // Create water only for inland lagoons that don't touch beach boundaries
    if (lagoonPositions.length > 0) {
        console.log(`Creating continuous lagoon water for ${lagoonPositions.length} inland positions`);
        
        // Group nearby lagoon positions into clusters for continuous surfaces
        // Use smaller clustering distance and less padding for more accurate lagoon shapes
        const clusters = clusterLagoonPositions(lagoonPositions, step * 1.2);
        
        for (const cluster of clusters) {
            // Calculate cluster bounds
            const minX = Math.min(...cluster.map(p => p.x));
            const maxX = Math.max(...cluster.map(p => p.x));
            const minZ = Math.min(...cluster.map(p => p.z));
            const maxZ = Math.max(...cluster.map(p => p.z));
            
            // Create a continuous water surface for this cluster with proper edge coverage
            const width = maxX - minX + step * 7.5; // Maximum padding to ensure complete lagoon coverage
            const height = maxZ - minZ + step * 7.5;
            
            // Only create water if cluster has reasonable size
            if (width >= step * 0.5 && height >= step * 0.5) {
                const lagoonGeometry = new THREE.PlaneGeometry(width, height);
                lagoonGeometry.rotateX(-Math.PI / 2);
                
                const lagoonMaterial = new THREE.MeshStandardMaterial({
                    color: 0x40E0D0,
                    transparent: true,
                    opacity: 0.8,
                    roughness: 0.05,
                    metalness: 0.0,
                    alphaTest: 0.1
                });
                
                const lagoonWater = new THREE.Mesh(lagoonGeometry, lagoonMaterial);
                lagoonWater.position.set(
                    (minX + maxX) / 2, 
                    WATER_LEVEL + 0.5, 
                    (minZ + maxZ) / 2
                );
                lagoonWater.userData.staticPosition = WATER_LEVEL + 0.5;
                
                scene.add(lagoonWater);
                lagoonPatches.push(lagoonWater);
                
                console.log(`Created lagoon water: ${width.toFixed(1)}x${height.toFixed(1)} at (${((minX + maxX) / 2).toFixed(1)}, ${((minZ + maxZ) / 2).toFixed(1)})`);
            }
        }
        
        console.log(`Created ${lagoonPatches.length} continuous lagoon water surfaces with beach boundary respect`);
    } else {
        console.log('No inland lagoons found - all lagoons blocked by beach boundaries');
    }
    
    return lagoonPatches;
}

// Helper function to cluster nearby lagoon positions
function clusterLagoonPositions(positions, maxDistance) {
    const clusters = [];
    const used = new Set();
    
    for (let i = 0; i < positions.length; i++) {
        if (used.has(i)) continue;
        
        const cluster = [positions[i]];
        used.add(i);
        
        // Find all positions within maxDistance of any position in current cluster
        let foundNew = true;
        while (foundNew) {
            foundNew = false;
            for (let j = 0; j < positions.length; j++) {
                if (used.has(j)) continue;
                
                // Check if this position is close to any position in the cluster
                for (const clusterPos of cluster) {
                    const distance = Math.sqrt(
                        Math.pow(positions[j].x - clusterPos.x, 2) + 
                        Math.pow(positions[j].z - clusterPos.z, 2)
                    );
                    
                    if (distance <= maxDistance) {
                        cluster.push(positions[j]);
                        used.add(j);
                        foundNew = true;
                        break;
                    }
                }
            }
        }
        
        clusters.push(cluster);
    }
    
    return clusters;
}

// Helper function to check if a lagoon position is adjacent to beach biomes
function checkForBeachNeighbor(x, z, step, islandRadius) {
    const checkRadius = step * 1.5; // Check slightly larger area
    const checkPositions = [
        [x + checkRadius, z],
        [x - checkRadius, z],
        [x, z + checkRadius],
        [x, z - checkRadius],
        [x + checkRadius, z + checkRadius],
        [x - checkRadius, z - checkRadius],
        [x + checkRadius, z - checkRadius],
        [x - checkRadius, z + checkRadius]
    ];
    
    for (const [checkX, checkZ] of checkPositions) {
        const distance = Math.sqrt(checkX * checkX + checkZ * checkZ);
        if (distance > islandRadius) continue; // Skip out of bounds
        
        const normDist = distance / islandRadius;
        const height = getTerrainHeight(checkX, checkZ);
        const biome = detectBiome(checkX, checkZ, height, normDist, 0, islandRadius, WATER_LEVEL);
        
        if (biome === BIOMES.BEACH) {
            return true; // Found a beach neighbor - this lagoon touches the island edge
        }
    }
    
    return false; // No beach neighbors - this is an inland lagoon
}

function createOceanPatches(scene, islandRadius) {
    const oceanPatches = [];
    const patchCount = 200;
    
    for (let i = 0; i < patchCount; i++) {
        // Random position in ocean area
        const angle = Math.random() * Math.PI * 2;
        const distance = islandRadius * (1.3 + Math.random() * 2);
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        
        const patchSize = 5 + Math.random() * 10;
        const patchGeometry = new THREE.PlaneGeometry(patchSize, patchSize);
        patchGeometry.rotateX(-Math.PI / 2);
        
        const patchMaterial = new THREE.MeshStandardMaterial({
            color: 0x003366,
            transparent: true,
            opacity: 0.6,
            roughness: 0.2,
            metalness: 0.0
        });
        
        const patch = new THREE.Mesh(patchGeometry, patchMaterial);
        patch.position.set(x, WATER_LEVEL - 0.05, z);
        scene.add(patch);
        oceanPatches.push(patch);
    }
    
    window.oceanWaterPatches = oceanPatches;
    console.log(`Created ${oceanPatches.length} ocean wave patches`);
}

export function updateOceanAnimation(totalElapsedTime, camera) {
    // Animate ocean patches with wave motion (deep water only)
    if (window.oceanWaterPatches && camera) {
        window.oceanWaterPatches.forEach((oceanPatch, index) => {
            // Create wave motion with slight phase offset per patch
            const phaseOffset = index * 0.1;
            const waveHeight = Math.sin(totalElapsedTime * 2 + phaseOffset) * 0.03;
            oceanPatch.position.y = WATER_LEVEL - 0.05 + waveHeight;
        });
    }
    
    // Fallback for old waterMesh system if it exists
    if (waterMesh && camera) {
        // Make ocean follow camera to appear infinite (only for plane geometry)
        if (waterMesh.geometry && waterMesh.geometry.type === 'PlaneGeometry') {
            waterMesh.position.x = camera.position.x;
            waterMesh.position.z = camera.position.z;
        } else if (waterMesh.geometry && waterMesh.geometry.type === 'RingGeometry') {
            // For ring geometry, just animate waves
            waterMesh.position.y = WATER_LEVEL + Math.sin(totalElapsedTime * 2) * 0.02;
        }
        
        // Update water shader time uniform for wave animation (ocean only)
        if (waterMaterial && waterMaterial.userData.shader) {
            waterMaterial.userData.shader.uniforms.time.value = totalElapsedTime;
        }
    }
        
    // Explicitly maintain static positions for lagoon water patches
    if (window.lagoonWaterPatches) {
        window.lagoonWaterPatches.forEach(lagoonPatch => {
            // Force static position from stored value (well above ocean level)
            lagoonPatch.position.y = lagoonPatch.userData.staticPosition || WATER_LEVEL + 0.02;
        });
    }
        
    // Update water color based on time of day
    updateWaterAppearance();
}

export function updateWaterAppearance() {
    if (!waterMaterial || !window.directionalLight) return;
    
    const hours = Math.floor(window.gameState.time.current);
    const isNight = hours >= 20 || hours < 6;
    
    let waterColor, waterOpacity;
    
    if (isNight) {
        // Dark blue water at night
        waterColor = new THREE.Color(0x001122);
        waterOpacity = 0.9;
    } else if (hours >= 6 && hours < 8) {
        // Dawn - orange-tinted water
        const dawnFactor = (hours - 6) / 2;
        waterColor = new THREE.Color().lerpColors(
            new THREE.Color(0x442200),
            new THREE.Color(0x006994),
            dawnFactor
        );
        waterOpacity = 0.8;
    } else if (hours >= 18 && hours < 20) {
        // Dusk - orange-tinted water
        const duskFactor = (hours - 18) / 2;
        waterColor = new THREE.Color().lerpColors(
            new THREE.Color(0x006994),
            new THREE.Color(0x442200),
            duskFactor
        );
        waterOpacity = 0.8;
    } else {
        // Daytime - clear blue water
        waterColor = new THREE.Color(0x006994);
        waterOpacity = 0.8;
    }
    
    waterMaterial.color.copy(waterColor);
    waterMaterial.opacity = waterOpacity;
}

export function getLagoonPositions() {
    // Get all lagoon positions using same logic as lagoon water creation
    const lagoonPositions = [];
    const islandRadius = window.gameState.world.islandRadius;
    const gridSize = 100;
    const step = (islandRadius * 2) / gridSize;
    
    for (let x = -islandRadius; x <= islandRadius; x += step) {
        for (let z = -islandRadius; z <= islandRadius; z += step) {
            const distance = Math.sqrt(x * x + z * z);
            if (distance > islandRadius * 0.98) continue;
            
            const normDist = distance / islandRadius;
            let actualHeight = -1;
            if (window.getTerrainHeight) {
                actualHeight = window.getTerrainHeight(x, z);
            }
            
            const isUnderwater = actualHeight < WATER_LEVEL - 0.01;
            const isNearShore = normDist > 0.7;
            const isInnerLagoon = normDist < 0.4;
            
            if (isUnderwater && (isNearShore || isInnerLagoon)) {
                lagoonPositions.push({ x, z, height: actualHeight });
            }
        }
    }
    
    return lagoonPositions;
}
