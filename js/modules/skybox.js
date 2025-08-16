// Skybox System - Sky dome and atmosphere rendering
export let skyMesh = null;

export function createSkybox(scene) {
    // Create sky dome
    const skyGeometry = new THREE.SphereGeometry(800, 32, 32);
    
    // Create sky gradient material
    const skyMaterial = new THREE.ShaderMaterial({
        uniforms: {
            topColor: { value: new THREE.Color(0x0077ff) },
            bottomColor: { value: new THREE.Color(0xffffff) },
            offset: { value: 33 },
            exponent: { value: 0.6 }
        },
        vertexShader: `
            varying vec3 vWorldPosition;
            void main() {
                vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
                vWorldPosition = worldPosition.xyz;
                gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
            }
        `,
        fragmentShader: `
            uniform vec3 topColor;
            uniform vec3 bottomColor;
            uniform float offset;
            uniform float exponent;
            varying vec3 vWorldPosition;
            void main() {
                float h = normalize( vWorldPosition + offset ).y;
                gl_FragColor = vec4( mix( bottomColor, topColor, max( pow( max( h , 0.0), exponent ), 0.0 ) ), 1.0 );
            }
        `,
        side: THREE.BackSide
    });
    
    skyMesh = new THREE.Mesh(skyGeometry, skyMaterial);
    scene.add(skyMesh);
    
    console.log('Skybox created');
}

export function updateSkybox(timeOfDay) {
    if (!skyMesh) return;
    
    const material = skyMesh.material;
    const hours = timeOfDay;
    
    // Update sky colors based on time of day
    if (hours >= 6 && hours < 8) {
        // Dawn
        const factor = (hours - 6) / 2;
        material.uniforms.topColor.value.lerpColors(
            new THREE.Color(0x000033), // Dark blue
            new THREE.Color(0x0077ff), // Day blue
            factor
        );
        material.uniforms.bottomColor.value.lerpColors(
            new THREE.Color(0xff6600), // Orange
            new THREE.Color(0xffffff), // White
            factor
        );
    } else if (hours >= 18 && hours < 20) {
        // Dusk
        const factor = (hours - 18) / 2;
        material.uniforms.topColor.value.lerpColors(
            new THREE.Color(0x0077ff), // Day blue
            new THREE.Color(0x000033), // Dark blue
            factor
        );
        material.uniforms.bottomColor.value.lerpColors(
            new THREE.Color(0xffffff), // White
            new THREE.Color(0xff6600), // Orange
            factor
        );
    } else if (hours >= 20 || hours < 6) {
        // Night
        material.uniforms.topColor.value.setHex(0x000033); // Dark blue
        material.uniforms.bottomColor.value.setHex(0x000066); // Slightly lighter blue
    } else {
        // Day
        material.uniforms.topColor.value.setHex(0x0077ff); // Bright blue
        material.uniforms.bottomColor.value.setHex(0xffffff); // White
    }
}
