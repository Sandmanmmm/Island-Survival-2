// Lighting System - Sun, shadows, day/night cycle
import { WATER_LEVEL } from './constants.js';

// Global lighting variables
export let directionalLight = null;
export let totalElapsedTime = 0;

export function updateTotalTime(delta) {
    totalElapsedTime += delta;
}

export function setupLighting(scene) {
    // Hemisphere light for balanced ambient fill (sky + ground bounce)
    const hemisphereLight = new THREE.HemisphereLight(
        0x87CEEB, // Sky color (light blue)
        0x8B4513, // Ground color (earth brown)
        0.4       // Intensity
    );
    scene.add(hemisphereLight);
    
    // Soft ambient light for additional fill
    const ambientLight = new THREE.AmbientLight(0x404040, 0.8); // Reduced since we have hemisphere
    scene.add(ambientLight);
    
    // Directional light (sun) with enhanced shadow configuration
    directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(50, 100, 50);
    directionalLight.castShadow = true;
    
    // Enhanced shadow configuration
    directionalLight.shadow.mapSize.width = 4096;  // Higher resolution for crisp shadows
    directionalLight.shadow.mapSize.height = 4096;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;
    directionalLight.shadow.camera.left = -100;
    directionalLight.shadow.camera.right = 100;
    directionalLight.shadow.camera.top = 100;
    directionalLight.shadow.camera.bottom = -100;
    directionalLight.shadow.bias = -0.001; // Reduce shadow acne
    directionalLight.shadow.normalBias = 0.02; // Additional shadow acne prevention
    directionalLight.shadow.radius = 4; // Soft shadows
    
    scene.add(directionalLight);
    window.shadowCamera = directionalLight.shadow.camera;
    
    createSun(scene);
}

function createSun(scene) {
    // Helper to create a grayscale radial gradient (used for tinting via material color)
    function createRadialTexture(resolution = 128, innerRadius = 0, outerRadius = 60, centerAlpha = 1.0, edgeAlpha = 0.0, falloffPower = 1.4) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = resolution;
        const ctx = canvas.getContext('2d');
        const cx = resolution / 2;
        const cy = resolution / 2;
        const grad = ctx.createRadialGradient(cx, cy, innerRadius, cx, cy, outerRadius);
        grad.addColorStop(0, `rgba(255,255,255,${centerAlpha})`);
        grad.addColorStop(0.5, `rgba(255,255,255,${(centerAlpha+edgeAlpha)/2})`);
        grad.addColorStop(1, `rgba(255,255,255,${edgeAlpha})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0,0,resolution,resolution);
        const tex = new THREE.CanvasTexture(canvas);
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        return tex;
    }

    // Core (normal blending preserves color hue) & halo (additive for glow)
    const coreTexture = createRadialTexture(128, 0, 60, 1.0, 0.0, 1.2);
    const haloTexture = createRadialTexture(256, 20, 120, 0.45, 0.0, 1.8);
    const farHaloTexture = createRadialTexture(512, 40, 250, 0.25, 0.0, 2.0);

    const coreMaterial = new THREE.SpriteMaterial({
        map: coreTexture,
        transparent: true,
        blending: THREE.NormalBlending,
        depthTest: true,
        depthWrite: false
    });

    const haloMaterial = new THREE.SpriteMaterial({
        map: haloTexture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false, // ensure glow remains visible even behind tall geometry silhouettes
        depthWrite: false
    });

    const farHaloMaterial = new THREE.SpriteMaterial({
        map: farHaloTexture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false
    });

    window.sunCoreSprite = new THREE.Sprite(coreMaterial);
    window.sunHaloSprite = new THREE.Sprite(haloMaterial);
    window.sunFarHaloSprite = new THREE.Sprite(farHaloMaterial);
    // Keep backward compatibility
    window.sunSprite = window.sunCoreSprite;

    window.sunCoreSprite.scale.set(28, 28, 1);
    window.sunHaloSprite.scale.set(95, 95, 1);
    window.sunFarHaloSprite.scale.set(170, 170, 1);
    window.sunCoreSprite.renderOrder = -1;
    window.sunHaloSprite.renderOrder = -2; // Slightly behind core
    window.sunFarHaloSprite.renderOrder = -3; // Farthest glow

    scene.add(window.sunFarHaloSprite);
    scene.add(window.sunHaloSprite);
    scene.add(window.sunCoreSprite);

    updateSunPosition();
}

export function updateDayNightCycle() {
    // Convert hours (0-24) to sun position
    const hours = window.gameState.time.current;
    const isNight = hours >= 20 || hours < 6;
    
    // Update fog based on time
    if (window.gameState.scene) {
        if (isNight) {
            // Night fog - darker blue
            window.gameState.scene.fog.color.setHex(0x1a1a3d);
        } else if (hours >= 6 && hours < 8) {
            // Dawn fog - pinkish
            const dawnFactor = (hours - 6) / 2;
            const fogColor = new THREE.Color().lerpColors(
                new THREE.Color(0x4a2c42),
                new THREE.Color(0x87CEEB),
                dawnFactor
            );
            window.gameState.scene.fog.color.copy(fogColor);
        } else if (hours >= 18 && hours < 20) {
            // Dusk fog - orange tint
            const duskFactor = (hours - 18) / 2;
            const fogColor = new THREE.Color().lerpColors(
                new THREE.Color(0x87CEEB),
                new THREE.Color(0x8B4A42),
                duskFactor
            );
            window.gameState.scene.fog.color.copy(fogColor);
        } else {
            // Day fog - clear blue
            window.gameState.scene.fog.color.setHex(0x87CEEB);
        }
        window.gameState.scene.fog.near = 30;
        window.gameState.scene.fog.far = window.gameState.world.islandRadius * 4;
    }
    
    updateSunPosition();
    updateSunsetGlow();
}

export function updateSunPosition() {
    if (!directionalLight || !window.sunSprite) return;
    
    const hours = window.gameState.time.current;
    
    // Sun path: rises at 6am (east), peaks at 12pm (south), sets at 6pm (west)
    // Convert hours to radians for circular path
    const sunAngle = ((hours - 6) / 12) * Math.PI; // 0 to π over 12 hours (6am to 6pm)
    
    if (hours >= 6 && hours <= 18) {
        // Daytime - sun visible
        const sunHeight = Math.sin(sunAngle) * 100; // Arc height
        const sunX = -Math.cos(sunAngle) * 100; // East to West movement
        const sunZ = 50; // South position
        
        directionalLight.position.set(sunX, sunHeight, sunZ);
        directionalLight.intensity = Math.max(0.3, Math.sin(sunAngle)); // Dimmer at sunrise/sunset
        
        // Update sun sprites
        const sunDistance = 400; // Distance from camera for sprite positioning
        window.sunSprite.position.set(sunX * 4, sunHeight * 4, sunZ * 4);
        window.sunSprite.visible = true;
        if (window.sunHaloSprite) window.sunHaloSprite.position.copy(window.sunSprite.position);
        if (window.sunFarHaloSprite) window.sunFarHaloSprite.position.copy(window.sunSprite.position);
        
        // Color temperature changes throughout the day
        if (hours < 8 || hours > 16) {
            // Sunrise/sunset - warmer light
            const warmth = Math.max(0.3, 1 - Math.abs(12 - hours) / 6);
            directionalLight.color.setRGB(1, 0.9 - warmth * 0.2, 0.7 - warmth * 0.3);
            
            // Update sprite colors for warmer light
            if (window.sunCoreSprite) {
                window.sunCoreSprite.material.color.setRGB(1, 0.8, 0.4);
            }
            if (window.sunHaloSprite) {
                window.sunHaloSprite.material.color.setRGB(1, 0.7, 0.3);
            }
        } else {
            // Midday - neutral white light
            directionalLight.color.setRGB(1, 1, 1);
            if (window.sunCoreSprite) {
                window.sunCoreSprite.material.color.setRGB(1, 1, 0.9);
            }
            if (window.sunHaloSprite) {
                window.sunHaloSprite.material.color.setRGB(1, 0.9, 0.7);
            }
        }
    } else {
        // Nighttime - hide sun
        window.sunSprite.visible = false;
        if (window.sunHaloSprite) window.sunHaloSprite.visible = false;
        if (window.sunFarHaloSprite) window.sunFarHaloSprite.visible = false;
        
        // Keep some minimal light for nighttime visibility
        directionalLight.position.set(0, 30, 0); // Overhead moonlight position
        directionalLight.intensity = 0.1;
        directionalLight.color.setHex(0x4466aa); // Moonlight blue
    }
    
    // Adapt shadow camera to sun position for better shadow coverage
    if (window.shadowCamera) {
        window.shadowCamera.position.copy(directionalLight.position);
        window.shadowCamera.lookAt(0, 0, 0);
        window.shadowCamera.updateProjectionMatrix();
    }
}

function updateSunsetGlow() {
    const hours = window.gameState.time.current;
    const overlay = document.getElementById('sunsetOverlay');
    if (!overlay) return;
    
    let brightness = 0;
    
    // Create sunset glow effect
    if (hours >= 17 && hours < 19) {
        brightness = Math.sin(((hours - 17) / 2) * Math.PI) * 0.4;
    } else if (hours >= 5 && hours < 7) {
        brightness = Math.sin(((hours - 5) / 2) * Math.PI) * 0.3;
    }
    
    if (brightness > 0) {
        overlay.style.background = `radial-gradient(ellipse at center, transparent 30%, rgba(255, 150, 50, ${brightness * 0.5}) 100%)`;
        overlay.style.opacity = brightness.toString();
    } else {
        overlay.style.opacity = '0';
    }
}
