// Terrain System - Procedural island generation and biome detection
import { BIOMES, BIOME_THRESHOLDS, WATER_LEVEL } from './constants.js';

// Global terrain variables
export let terrainMesh = null;
export let terrainGeometry = null;
export let terrainResolution = 256;
export let terrainSizeGlobal = 0;
export let globalBiomeTextures = null;
export let globalRockyTexture = null;

// Biome detection functions
export function calculateSlope(x, z, geometry, terrainSize, resolution) {
    // Calculate slope by checking neighboring heights
    const step = terrainSize / resolution;
    const stride = resolution + 1;
    
    // Get current position in grid
    const gridX = Math.floor(((x + terrainSize/2) / terrainSize) * resolution);
    const gridZ = Math.floor(((z + terrainSize/2) / terrainSize) * resolution);
    
    if (gridX <= 0 || gridX >= resolution - 1 || gridZ <= 0 || gridZ >= resolution - 1) {
        return 0; // Edge cases
    }
    
    const position = geometry.attributes.position;
    const centerIndex = gridZ * stride + gridX;
    const rightIndex = gridZ * stride + (gridX + 1);
    const topIndex = (gridZ + 1) * stride + gridX;
    
    if (centerIndex >= position.count || rightIndex >= position.count || topIndex >= position.count) {
        return 0;
    }
    
    const centerY = position.getY(centerIndex);
    const rightY = position.getY(rightIndex);
    const topY = position.getY(topIndex);
    
    const slopeX = Math.abs(rightY - centerY) / step;
    const slopeZ = Math.abs(topY - centerY) / step;
    
    return Math.sqrt(slopeX * slopeX + slopeZ * slopeZ);
}

export function detectBiome(x, z, height, normDist, slope, islandRadius, waterLevel) {
    // Lagoon detection - underwater areas
    if (height <= BIOME_THRESHOLDS.LAGOON_HEIGHT) {
        return BIOMES.LAGOON;
    }
    
    // Lagoon edge detection - sandy shores around lagoons (simplified)
    if (height > BIOME_THRESHOLDS.LAGOON_HEIGHT && height <= BIOME_THRESHOLDS.LAGOON_HEIGHT + 0.6) {
        return BIOMES.BEACH; // Use beach (sand) texture for lagoon edges
    }
    
    // Beach detection - near shore and low elevation
    if (normDist > 0.7 && normDist < 0.95 && height <= BIOME_THRESHOLDS.BEACH_HEIGHT) {
        return BIOMES.BEACH;
    }
    
    // Rocky cliffs detection - steep slopes
    if (slope > BIOME_THRESHOLDS.CLIFF_SLOPE || height > BIOME_THRESHOLDS.FOREST_HEIGHT) {
        return BIOMES.ROCKY_CLIFFS;
    }
    
    // Forest detection - medium elevation, inland
    if (height > 2.5 && normDist < 0.7) {
        return BIOMES.TROPICAL_FOREST;
    }
    
    // Default to grassland for above-water and shallow shore areas
    return BIOMES.GRASSLAND;
}

export function getTerrainHeight(x, z) {
    if (!terrainMesh || !terrainGeometry) return 0;
    
    const position = terrainGeometry.attributes.position;
    const terrainSize = terrainSizeGlobal;
    const resolution = terrainResolution;
    
    // Convert world position to grid coordinates
    const halfSize = terrainSize / 2;
    const gridX = Math.floor(((x + halfSize) / terrainSize) * resolution);
    const gridZ = Math.floor(((z + halfSize) / terrainSize) * resolution);
    
    // Bounds checking
    if (gridX < 0 || gridX >= resolution || gridZ < 0 || gridZ >= resolution) {
        return WATER_LEVEL - 1; // Return deep water for out-of-bounds
    }
    
    // Get vertex index (terrain is a grid of resolution x resolution vertices)
    const index = gridZ * (resolution + 1) + gridX;
    
    if (index >= position.count) return WATER_LEVEL - 1;
    
    return position.getY(index);
}

// Biome texture creation functions
async function createBiomeTextures() {
    const textures = {};
    
    // Beach sand texture - enhanced procedural sand
    textures.beach = createProceduralTexture(256, (x, y) => {
        const noise1 = (Math.sin(x * 0.1) + Math.sin(y * 0.1)) * 0.15;
        const noise2 = (Math.sin(x * 0.3) + Math.sin(y * 0.3)) * 0.1;
        const noise3 = (Math.sin(x * 0.05) + Math.sin(y * 0.05)) * 0.05;
        const combinedNoise = noise1 + noise2 + noise3;
        
        // More varied sand color with better contrast
        const base = 220 + combinedNoise * 30;
        const r = Math.min(255, base + 20 + Math.random() * 10); // Light tan
        const g = Math.min(255, base + 10 + Math.random() * 8);  // Slightly yellow
        const b = Math.min(255, base - 30 + Math.random() * 15); // Less blue for sand color
        
        return [r, g, b, 255];
    });
    
    // Forest texture
    textures.forest = createProceduralTexture(256, (x, y) => {
        const noise = (Math.sin(x * 0.2) + Math.sin(y * 0.2)) * 0.2;
        const base = 80 + noise * 30;
        return [base - 40, base + 60, base - 20, 255]; // Green variations
    });
    
    // Rocky cliff texture - load from rocky.png
    const textureLoader = new THREE.TextureLoader();
    try {
        const rockyTex = await new Promise((resolve, reject) => {
            textureLoader.load('textures/rocky.png', resolve, undefined, reject);
        });
        rockyTex.wrapS = THREE.RepeatWrapping;
        rockyTex.wrapT = THREE.RepeatWrapping;
        rockyTex.repeat.set(4, 4); // Reduced repeat for more natural rocky appearance
        textures.cliff = rockyTex;
        globalRockyTexture = rockyTex; // Store globally for props
        console.log('Loaded rocky.png for cliff biome texture');
    } catch (error) {
        console.error('Failed to load rocky.png for cliff biome:', error);
        // Fallback to procedural texture
        textures.cliff = createProceduralTexture(256, (x, y) => {
            const noise = (Math.sin(x * 0.15) + Math.sin(y * 0.15)) * 0.15;
            const base = 120 + noise * 40;
            return [base, base, base, 255]; // Grey variations
        });
        globalRockyTexture = textures.cliff;
    }
    
    // Grassland texture
    textures.grassland = createProceduralTexture(256, (x, y) => {
        const noise = (Math.sin(x * 0.3) + Math.sin(y * 0.3)) * 0.3;
        const base = 60 + noise * 40;
        return [base - 20, base + 80, base - 10, 255]; // Green grass
    });
    
    // Lagoon texture - load from basegrass.png
    try {
        const basegrassTex = await new Promise((resolve, reject) => {
            textureLoader.load('textures/basegrass.png', resolve, undefined, reject);
        });
        basegrassTex.wrapS = THREE.RepeatWrapping;
        basegrassTex.wrapT = THREE.RepeatWrapping;
        basegrassTex.repeat.set(5, 5); // Appropriate repeat for grass texture
        textures.lagoon = basegrassTex;
        console.log('Loaded basegrass.png for lagoon biome texture');
    } catch (error) {
        console.error('Failed to load basegrass.png for lagoon biome:', error);
        // Fallback to procedural texture
        textures.lagoon = createProceduralTexture(256, (x, y) => {
            const noise = (Math.sin(x * 0.05) + Math.sin(y * 0.05)) * 0.1;
            const base = 100 + noise * 30;
            return [base - 40, base + 40, base + 60, 255]; // Turquoise
        });
    }
    
    console.log('Biome textures created:', Object.keys(textures));
    
    // Return textures with proper naming for shader uniforms
    return {
        grassland: textures.grassland,
        beach: textures.beach,
        rocky_cliffs: textures.cliff,
        tropical_forest: textures.forest,
        lagoon: textures.lagoon
    };
}

function createProceduralTexture(size, colorFunc) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(size, size);
    
    for (let i = 0; i < imageData.data.length; i += 4) {
        const x = (i / 4) % size;
        const y = Math.floor((i / 4) / size);
        const [r, g, b, a] = colorFunc(x, y);
        imageData.data[i] = r;     // Red
        imageData.data[i + 1] = g; // Green
        imageData.data[i + 2] = b; // Blue
        imageData.data[i + 3] = a; // Alpha
    }
    
    ctx.putImageData(imageData, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 8);
    return texture;
}

// Texture helper creation functions
function createFallbackTexture(color) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${color.toString(16).padStart(6,'0')}`;
    ctx.fillRect(0,0,256,256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
}

function createSandTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(256, 256);
    for (let i = 0; i < imgData.data.length; i += 4) {
        const x = (i / 4) % 256;
        const y = Math.floor((i / 4) / 256);
        const noise = (Math.sin(x * 0.15) + Math.sin(y * 0.17)) / 2;
        const grain = 200 + noise * 25 + Math.random() * 8;
        imgData.data[i] = grain + 25;
        imgData.data[i+1] = grain + 10;
        imgData.data[i+2] = grain - 15;
        imgData.data[i+3] = 255;
    }
    ctx.putImageData(imgData,0,0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
}

function createGrassTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(256, 256);
    for (let i = 0; i < imgData.data.length; i += 4) {
        const x = (i / 4) % 256;
        const y = Math.floor((i / 4) / 256);
        const noise = (Math.sin(x * 0.2) + Math.sin(y * 0.25)) / 2;
        const variation = Math.random() * 0.3;
        const grassBase = 80 + noise * 30 + variation * 40;
        imgData.data[i] = grassBase - 30;
        imgData.data[i+1] = grassBase + 40; // reduced green to avoid oversaturation
        imgData.data[i+2] = grassBase - 20;
        imgData.data[i+3] = 255;
    }
    ctx.putImageData(imgData,0,0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
}

function createLagoonTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(256, 256);
    for (let i = 0; i < imgData.data.length; i += 4) {
        const x = (i / 4) % 256;
        const y = Math.floor((i / 4) / 256);
        const noise = (Math.sin(x * 0.05) + Math.sin(y * 0.05)) / 2;
        const base = 100 + noise * 20;
        imgData.data[i] = base + 20;
        imgData.data[i+1] = base + 10;
        imgData.data[i+2] = base - 10;
        imgData.data[i+3] = 255;
    }
    ctx.putImageData(imgData,0,0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
}

// Global dirt texture generator (moved out of createWorld for reuse in validation)
function createDirtTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(256, 256);
    for (let i = 0; i < imgData.data.length; i += 4) {
        const x = (i / 4) % 256;
        const y = Math.floor((i / 4) / 256);
        const noise = (Math.sin(x * 0.1) + Math.sin(y * 0.12) + Math.sin((x + y) * 0.08)) / 3;
        const variation = Math.random() * 20;
        const dirtBase = 70 + noise * 25 + variation;
        imgData.data[i] = Math.min(255, dirtBase + 45);
        imgData.data[i + 1] = Math.min(255, dirtBase + 25);
        imgData.data[i + 2] = Math.min(255, dirtBase + 5);
        imgData.data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
}

export async function createTerrain(scene, islandRadius) {
    console.log('Creating procedural island terrain...');
    
    // Create biome system with texture selection
    const biomeTextures = await createBiomeTextures();
    globalBiomeTextures = biomeTextures; // Make globally accessible
    
    const terrainSize = islandRadius * 2; // square plane covering island area
    terrainSizeGlobal = terrainSize; // store
    const resolution = 256; // segments for detail
    terrainResolution = resolution;
    const geometry = new THREE.PlaneGeometry(terrainSize, terrainSize, resolution, resolution);
    geometry.rotateX(-Math.PI / 2);

    // Simplex Noise (lightweight inline implementation)
    const Simplex = (function() {
        const F2 = 0.5 * (Math.sqrt(3) - 1);
        const G2 = (3 - Math.sqrt(3)) / 6;
        const p = new Uint8Array(256);
        for (let i = 0; i < 256; i++) p[i] = i;
        for (let i = 255; i > 0; i--) {
            const n = Math.floor(Math.random() * (i + 1));
            const q = p[i]; p[i] = p[n]; p[n] = q;
        }
        const perm = new Uint8Array(512);
        for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
        function grad(hash, x, y) {
            const h = hash & 7;
            const u = h < 4 ? x : y;
            const v = h < 4 ? y : x;
            return ((h & 1) ? -u : u) + ((h & 2) ? -2.0 * v : 2.0 * v) * 0.5;
        }
        function noise(xin, yin) {
            let n0 = 0, n1 = 0, n2 = 0;
            const s = (xin + yin) * F2;
            const i = Math.floor(xin + s);
            const j = Math.floor(yin + s);
            const t = (i + j) * G2;
            const X0 = i - t;
            const Y0 = j - t;
            const x0 = xin - X0;
            const y0 = yin - Y0;
            let i1, j1;
            if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
            const x1 = x0 - i1 + G2;
            const y1 = y0 - j1 + G2;
            const x2 = x0 - 1 + 2 * G2;
            const y2 = y0 - 1 + 2 * G2;
            const ii = i & 255;
            const jj = j & 255;
            const gi0 = perm[ii + perm[jj]];
            const gi1 = perm[ii + i1 + perm[jj + j1]];
            const gi2 = perm[ii + 1 + perm[jj + 1]];
            let t0 = 0.5 - x0 * x0 - y0 * y0;
            if (t0 >= 0) {
                t0 *= t0; n0 = t0 * t0 * grad(gi0, x0, y0);
            }
            let t1 = 0.5 - x1 * x1 - y1 * y1;
            if (t1 >= 0) {
                t1 *= t1; n1 = t1 * t1 * grad(gi1, x1, y1);
            }
            let t2 = 0.5 - x2 * x2 - y2 * y2;
            if (t2 >= 0) {
                t2 *= t2; n2 = t2 * t2 * grad(gi2, x2, y2);
            }
            return 70 * (n0 + n1 + n2);
        }
        return { noise };
    })();

    const position = geometry.attributes.position;
    const maxHeight = window.gameState.world.maxHeight;
    const waterLevel = WATER_LEVEL;
    
    console.log('Starting terrain height generation with maxHeight:', maxHeight, 'waterLevel:', waterLevel);
    
    let minHeight = Infinity, maxHeightGenerated = -Infinity;
    
    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const z = position.getZ(i);
        const dist = Math.sqrt(x * x + z * z);
        const normDist = dist / islandRadius;
        
        if (normDist > 1.05) { 
            // Just outside island – keep slightly below water to avoid hard rim
            position.setY(i, waterLevel - 0.3);
            continue;
        }
        
        let h = 0, amplitude = 1, frequency = 0.005;
        for (let o = 0; o < 5; o++) { 
            h += Simplex.noise(x * frequency, z * frequency) * amplitude; 
            amplitude *= 0.5; 
            frequency *= 2.0; 
        }
        h = h / 2;
        
        const falloff = Math.pow(Math.max(0, 1 - Math.pow(normDist, 2)), 2);
        const rawHeight = h * falloff * maxHeight;
        
        // Beach blending band
        let beachBlend = 0;
        const beachStart = 0.68;
        if (normDist > beachStart) {
            beachBlend = (normDist - beachStart) / (1.0 - beachStart);
            beachBlend = THREE.MathUtils.clamp(beachBlend, 0, 1);
        }
        
        const targetBeachHeight = waterLevel + 0.2;
        let finalY = THREE.MathUtils.lerp(rawHeight, targetBeachHeight, Math.pow(beachBlend, 1.5));
        
        // Push last 5% firmly toward underwater to avoid cliffs
        if (normDist > 0.95) {
            const edgeBlend = (normDist - 0.95) / 0.05;
            finalY = THREE.MathUtils.lerp(finalY, waterLevel - 0.15, edgeBlend);
        }
        
        position.setY(i, finalY);
        
        // Track height range for debugging
        minHeight = Math.min(minHeight, finalY);
        maxHeightGenerated = Math.max(maxHeightGenerated, finalY);
    }
    
    console.log('Terrain height range: min =', minHeight, ', max =', maxHeightGenerated);
    
    position.needsUpdate = true;
    geometry.computeVertexNormals();

    // Create vertex colors for biome blending
    const colors = [];
    const positions = geometry.attributes.position;
    
    // Assign vertex colors based on biome detection
    const biomeStats = { grassland: 0, beach: 0, rocky_cliffs: 0, tropical_forest: 0, lagoon: 0 };
    
    for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const z = positions.getZ(i);
        const y = positions.getY(i);
        
        // Calculate normalized distance from center
        const distFromCenter = Math.sqrt(x * x + z * z);
        const normDist = distFromCenter / islandRadius;
        
        // Calculate slope at this position
        const slope = calculateSlope(x, z, geometry, islandRadius * 2, terrainResolution);
        
        const biome = detectBiome(x, z, y, normDist, slope, islandRadius, WATER_LEVEL);
        
        // Count biomes for debugging
        switch(biome) {
            case BIOMES.GRASSLAND:
                biomeStats.grassland++;
                break;
            case BIOMES.BEACH:
                biomeStats.beach++;
                break;
            case BIOMES.ROCKY_CLIFFS:
                biomeStats.rocky_cliffs++;
                break;
            case BIOMES.TROPICAL_FOREST:
                biomeStats.tropical_forest++;
                break;
            case BIOMES.LAGOON:
                biomeStats.lagoon++;
                break;
        }
        
        // Color coding for biomes:
        // Red channel: grassland
        // Green channel: beach 
        // Blue channel: rocky cliffs
        let r = 0, g = 0, b = 0;
        
        switch(biome) {
            case BIOMES.GRASSLAND:
                r = 1;
                break;
            case BIOMES.BEACH:
                g = 1;
                break;
            case BIOMES.ROCKY_CLIFFS:
                b = 1;
                break;
            case BIOMES.TROPICAL_FOREST:
                r = 0.7; // Mix with grassland
                break;
            case BIOMES.LAGOON:
                g = 1; // Treat lagoons as beach areas (sand underwater)
                break;
        }
        
        colors.push(r, g, b);
    }
    
    console.log('Biome distribution:', biomeStats);
    console.log('Rocky cliffs vertices:', biomeStats.rocky_cliffs, 'out of', positions.count, 'total vertices');
    console.log('Beach vertices (including lagoon edges):', biomeStats.beach, 'total beach areas');
    console.log('Lagoon vertices:', biomeStats.lagoon, 'underwater lagoon areas');
    
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    
    console.log('Biome textures:', biomeTextures);
    console.log('All textures loaded:', biomeTextures.grassland, biomeTextures.beach, biomeTextures.rocky_cliffs);
    
    // Create custom shader material for biome blending with error handling
    let terrainMaterial;
    try {
        terrainMaterial = new THREE.ShaderMaterial({
            uniforms: {
                grasslandTexture: { value: biomeTextures.grassland },
                beachTexture: { value: biomeTextures.beach },
                rockyTexture: { value: biomeTextures.rocky_cliffs },
                forestTexture: { value: biomeTextures.tropical_forest },
                lagoonTexture: { value: biomeTextures.lagoon },
                lightDirection: { value: new THREE.Vector3(-1, -1, -1).normalize() }
            },
            vertexShader: `
                attribute vec3 color;
                varying vec3 vColor;
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vPosition;
                
                void main() {
                    vColor = color;
                    vUv = uv;
                    vNormal = normalize(normalMatrix * normal);
                    vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform sampler2D grasslandTexture;
                uniform sampler2D beachTexture;
                uniform sampler2D rockyTexture;
                uniform sampler2D forestTexture;
                uniform sampler2D lagoonTexture;
                uniform vec3 lightDirection;
                
                varying vec3 vColor;
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vPosition;
                
                void main() {
                    // Use different UV scales for different textures to avoid repetition
                    vec2 grassUv = vUv * 8.0;
                    vec2 beachUv = vUv * 6.0;
                    vec2 rockyUv = vUv * 4.0; // Larger scale for rocky texture
                    vec2 forestUv = vUv * 10.0;
                    vec2 lagoonUv = vUv * 5.0;
                    
                    vec4 grassColor = texture2D(grasslandTexture, grassUv);
                    vec4 beachColor = texture2D(beachTexture, beachUv);
                    vec4 rockyColor = texture2D(rockyTexture, rockyUv);
                    vec4 forestColor = texture2D(forestTexture, forestUv);
                    vec4 lagoonColor = texture2D(lagoonTexture, lagoonUv);
                    
                    // Smooth blending with normalized weights
                    float totalWeight = vColor.r + vColor.g + vColor.b;
                    vec4 finalColor;
                    
                    if (totalWeight > 0.0) {
                        // Normalize the color weights
                        vec3 normalizedColor = vColor / totalWeight;
                        
                        // Remove special lagoon handling - let lagoons blend naturally
                        // Standard blending for all biomes
                        finalColor = grassColor * normalizedColor.r +
                                   beachColor * normalizedColor.g +
                                   rockyColor * normalizedColor.b;
                        
                        // Add subtle mixing between adjacent biomes for natural transitions
                        if (normalizedColor.b > 0.5 && vColor.g < 0.1) { // Pure rocky areas (not lagoon)
                            // Mix rocky with some grass for more natural look
                            finalColor = mix(finalColor, grassColor, 0.15);
                        }
                    } else {
                        // Fallback to grassland
                        finalColor = grassColor;
                    }
                    
                    // Enhanced directional lighting with ambient
                    float lightIntensity = max(dot(vNormal, -lightDirection), 0.3);
                    finalColor.rgb *= (0.7 + 0.3 * lightIntensity); // Add ambient lighting
                    
                    gl_FragColor = finalColor;
                }
            `
        });
        console.log('Shader material created successfully');
    } catch (error) {
        console.error('Failed to create shader material, falling back to basic material:', error);
        terrainMaterial = new THREE.MeshLambertMaterial({
            map: biomeTextures.grassland,
            vertexColors: true
        });
    }
    
    terrainMesh = new THREE.Mesh(geometry, terrainMaterial);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);
    
    terrainGeometry = geometry; // Store geometry for sampling
    
    console.log('Procedural terrain created');
    
    return { biomeTextures, terrainMesh };
}

// Make getTerrainHeight available globally
window.getTerrainHeight = getTerrainHeight;
