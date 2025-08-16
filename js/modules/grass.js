// Grass System - Instanced grass rendering and animation
import { GRASS_CONFIG, BIOMES, WATER_LEVEL } from './constants.js';

// Grass System Implementation
export class GrassSystem {
    constructor() {
        this.grassMeshes = []; // Array of different grass variant meshes
        this.grassMaterials = []; // Array of different grass materials  
        this.grassGeometry = null;
        this.textureVariants = []; // Store loaded texture variants
        this.instanceMatrices = [];
        this.swayData = [];
        this.totalElapsedTime = 0;
    }

    async createGrassTextureVariants() {
        console.log('Creating grass texture variants...');
        const variants = [];
        
        // List of grass texture files for props (removed basegrass.png)
        const grassTextures = [
            'textures/grass_blades.png',
            'textures/grass2.png'
        ];
        
        // Load each texture variant
        for (let i = 0; i < grassTextures.length; i++) {
            try {
                const loader = new THREE.TextureLoader();
                const texture = await new Promise((resolve, reject) => {
                    loader.load(grassTextures[i], resolve, undefined, reject);
                });
                console.log(`SUCCESS: Loaded grass prop variant ${i + 1}: ${grassTextures[i]}`);
                texture.wrapS = THREE.RepeatWrapping;
                texture.wrapT = THREE.ClampToEdgeWrapping;
                texture.generateMipmaps = false;
                texture.minFilter = THREE.LinearFilter;
                texture.magFilter = THREE.LinearFilter;
                texture.needsUpdate = true;
                variants.push(texture);
            } catch (error) {
                console.warn(`Skipping grass variant ${grassTextures[i]} due to loading error:`, error);
            }
        }
        
        // If no PNG textures loaded, create fallback canvas texture
        if (variants.length === 0) {
            console.log('No PNG grass prop textures loaded, creating canvas fallback');
            variants.push(this.createCanvasGrassTexture());
        }
        
        console.log(`Created ${variants.length} grass prop texture variants`);
        return variants;
    }

    createGrassTexture() {
        // Legacy function - now redirects to variant system
        return this.createGrassTextureVariants().then(variants => variants[0]);
    }

    createCanvasGrassTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d');
        
        // Dark green background
        ctx.fillStyle = '#1a4d1a';
        ctx.fillRect(0, 0, 256, 256);
        
        // Draw grass blades
        const bladeCount = 50;
        for (let i = 0; i < bladeCount; i++) {
            const x = Math.random() * 256;
            const y = 200 + Math.random() * 56; // Bottom portion
            const height = 20 + Math.random() * 30;
            const width = 2 + Math.random() * 3;
            
            // Random green shade
            const greenVariation = Math.floor(80 + Math.random() * 100);
            ctx.fillStyle = `rgb(${Math.floor(greenVariation * 0.3)}, ${greenVariation}, ${Math.floor(greenVariation * 0.4)})`;
            
            // Draw blade
            ctx.fillRect(x, y - height, width, height);
        }
        
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.needsUpdate = true;
        
        return texture;
    }

    async createGrassVariantMaterials() {
        console.log('Creating grass variant materials...');
        this.textureVariants = await this.createGrassTextureVariants();
        
        const materials = [];
        
        for (let i = 0; i < this.textureVariants.length; i++) {
            const texture = this.textureVariants[i];
            console.log(`Creating material for variant ${i + 1}:`, texture);
            
            const material = new THREE.MeshStandardMaterial({
                map: texture,
                transparent: true,
                alphaTest: 0.3,
                side: THREE.DoubleSide,
                roughness: 0.9,
                metalness: 0.0,
                depthWrite: false,
                envMapIntensity: 0.1
            });

            // Add wind animation via shader modification
            material.onBeforeCompile = (shader) => {
                shader.uniforms.time = { value: 0.0 };
                shader.uniforms.swayStrength = { value: GRASS_CONFIG.SWAY_STRENGTH };
                shader.uniforms.swaySpeed = { value: GRASS_CONFIG.SWAY_SPEED };
                
                shader.vertexShader = `
                    uniform float time;
                    uniform float swayStrength;
                    uniform float swaySpeed;
                    ${shader.vertexShader}
                `;
                
                shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `
                    #include <begin_vertex>
                    
                    // Wind animation
                    float windStrength = swayStrength;
                    float windSpeed = swaySpeed;
                    
                    // Use world position for consistent wind direction
                    vec4 worldPos = instanceMatrix * vec4(position, 1.0);
                    
                    // Multiple sine waves for realistic swaying
                    float sway = sin(time * windSpeed + worldPos.x * 0.1 + worldPos.z * 0.1) * windStrength;
                    sway += sin(time * windSpeed * 1.7 + worldPos.x * 0.05) * windStrength * 0.5;
                    
                    // Apply sway primarily to top vertices (based on UV.y)
                    float swayFactor = uv.y; // Grass grows upward, so higher UV.y = top of blade
                    transformed.x += sway * swayFactor;
                    transformed.z += sway * swayFactor * 0.3; // Less movement in Z
                    `
                );
                
                // Store uniforms for animation updates
                material.userData.shader = shader;
            };
            
            materials.push(material);
        }
        
        console.log(`Created ${materials.length} grass materials with wind animation`);
        return materials;
    }

    createGrassGeometry() {
        const geometry = new THREE.PlaneGeometry(GRASS_CONFIG.BLADE_WIDTH, GRASS_CONFIG.BLADE_HEIGHT);
        
        // Create a small clump geometry with multiple blades
        const clumpGeometry = new THREE.BufferGeometry();
        const positions = [];
        const uvs = [];
        const indices = [];
        
        for (let i = 0; i < GRASS_CONFIG.BLADES_PER_PATCH; i++) {
            // Random position within patch radius
            const offsetX = (Math.random() - 0.5) * GRASS_CONFIG.PATCH_RADIUS;
            const offsetZ = (Math.random() - 0.5) * GRASS_CONFIG.PATCH_RADIUS;
            const height = GRASS_CONFIG.BLADE_HEIGHT * (0.7 + Math.random() * 0.6); // Height variation
            
            // Create blade quad
            const baseIndex = i * 4;
            
            // Bottom vertices
            positions.push(offsetX - GRASS_CONFIG.BLADE_WIDTH/2, 0, offsetZ);
            positions.push(offsetX + GRASS_CONFIG.BLADE_WIDTH/2, 0, offsetZ);
            // Top vertices  
            positions.push(offsetX - GRASS_CONFIG.BLADE_WIDTH/2, height, offsetZ);
            positions.push(offsetX + GRASS_CONFIG.BLADE_WIDTH/2, height, offsetZ);
            
            // UVs for texture mapping
            uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
            
            // Indices for two triangles
            indices.push(
                baseIndex, baseIndex + 1, baseIndex + 2,
                baseIndex + 1, baseIndex + 3, baseIndex + 2
            );
        }
        
        clumpGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        clumpGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        clumpGeometry.setIndex(indices);
        clumpGeometry.computeVertexNormals();
        
        return clumpGeometry;
    }

    isValidGrassPosition(biome, height, slope) {
        // Only place grass in appropriate biomes and conditions
        if (height <= WATER_LEVEL + 0.1) return false; // Not underwater
        if (slope > 0.3) return false; // Not on steep slopes
        
        // Grass grows well in grasslands and forest clearings
        return biome.id === BIOMES.GRASSLAND.id || biome.id === BIOMES.TROPICAL_FOREST.id;
    }

    async populateGrass(scene, terrain, terrainSize, resolution) {
        console.log('Populating grass system...');
        
        // Create materials first
        this.grassMaterials = await this.createGrassVariantMaterials();
        this.grassGeometry = this.createGrassGeometry();
        
        const patchesPerVariant = Math.floor(GRASS_CONFIG.PATCH_COUNT / this.grassMaterials.length);
        const terrainPosition = terrain.geometry.attributes.position;
        
        for (let variantIndex = 0; variantIndex < this.grassMaterials.length; variantIndex++) {
            const material = this.grassMaterials[variantIndex];
            const instancedMesh = new THREE.InstancedMesh(this.grassGeometry, material, patchesPerVariant);
            
            let patchIndex = 0;
            const maxAttempts = patchesPerVariant * 3;
            let attempts = 0;
            
            while (patchIndex < patchesPerVariant && attempts < maxAttempts) {
                attempts++;
                
                // Random position within terrain bounds
                const x = (Math.random() - 0.5) * terrainSize;
                const z = (Math.random() - 0.5) * terrainSize;
                const distance = Math.sqrt(x * x + z * z);
                
                // Stay within island radius
                if (distance > terrainSize * 0.45) continue;
                
                // Get terrain data at this position
                const terrainData = this.sampleTerrain(x, z, terrainPosition, terrainSize, resolution);
                if (!terrainData) continue;
                
                const { y: height, biome, slope } = terrainData;
                
                // Check if this is a valid grass position
                if (!this.isValidGrassPosition(biome, height, slope)) continue;
                
                // Create instance matrix
                const matrix = new THREE.Matrix4();
                const yRotation = Math.random() * Math.PI * 2; // Random rotation
                matrix.makeRotationY(yRotation);
                matrix.setPosition(x, height, z);
                
                instancedMesh.setMatrixAt(patchIndex, matrix);
                patchIndex++;
            }
            
            instancedMesh.instanceMatrix.needsUpdate = true;
            instancedMesh.castShadow = true;
            instancedMesh.receiveShadow = true;
            instancedMesh.frustumCulled = false; // Disable frustum culling for instanced grass
            
            scene.add(instancedMesh);
            this.grassMeshes.push(instancedMesh);
            
            console.log(`Created grass variant ${variantIndex + 1} with ${patchIndex} patches`);
        }
        
        console.log(`Grass system populated with ${this.grassMeshes.length} variants`);
    }

    sampleTerrain(x, z, terrainPosition, terrainSize, resolution) {
        // Convert world position to grid coordinates
        const halfSize = terrainSize / 2;
        const gridX = Math.floor(((x + halfSize) / terrainSize) * resolution);
        const gridZ = Math.floor(((z + halfSize) / terrainSize) * resolution);
        
        if (gridX < 0 || gridX >= resolution || gridZ < 0 || gridZ >= resolution) {
            return null;
        }
        
        const index = gridZ * (resolution + 1) + gridX;
        if (index >= terrainPosition.count) return null;
        
        const y = terrainPosition.getY(index);
        
        // Simple biome detection (could be improved)
        const distance = Math.sqrt(x * x + z * z);
        const normDist = distance / (terrainSize * 0.5);
        
        let biome = BIOMES.GRASSLAND;
        if (y <= WATER_LEVEL + 0.3) biome = BIOMES.LAGOON;
        else if (normDist > 0.8) biome = BIOMES.BEACH;
        else if (y > 6) biome = BIOMES.ROCKY_CLIFFS;
        else if (y > 3) biome = BIOMES.TROPICAL_FOREST;
        
        // Simple slope calculation
        const slope = Math.random() * 0.2; // Placeholder - could sample neighboring heights
        
        return { y, biome, slope };
    }

    getGrassColor(biome) {
        switch (biome.id) {
            case BIOMES.TROPICAL_FOREST.id:
                return new THREE.Color(0x2d5016); // Dark forest green
            case BIOMES.GRASSLAND.id:
                return new THREE.Color(0x4a7c23); // Medium grass green
            default:
                return new THREE.Color(0x6ba832); // Light green
        }
    }

    updateAnimation(deltaTime) {
        this.totalElapsedTime += deltaTime;
        
        // Update wind animation uniforms
        for (const material of this.grassMaterials) {
            if (material.userData.shader && material.userData.shader.uniforms.time) {
                material.userData.shader.uniforms.time.value = this.totalElapsedTime;
            }
        }
    }

    dispose() {
        console.log('Disposing grass system...');
        
        // Clean up geometry (safe to dispose - unique to this system)
        if (this.grassGeometry) {
            this.grassGeometry.dispose();
        }
        
        // Clean up materials (safe to dispose - unique to this system)
        for (const material of this.grassMaterials) {
            if (material) {
                material.dispose();
            }
        }
        
        // Canvas textures can be disposed directly (not managed)
        for (const texture of this.textureVariants) {
            if (texture && texture.isCanvasTexture) {
                texture.dispose();
            }
        }
        
        // Clear arrays
        this.grassMeshes = [];
        this.grassMaterials = [];
        this.textureVariants = [];
    }
}

// Global grass system instance
export let grassSystem = null;

export function createGrassSystem() {
    return new GrassSystem();
}

export function setGrassSystem(system) {
    grassSystem = system;
}
