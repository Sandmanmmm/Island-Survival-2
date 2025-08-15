// Tree Texture Generation Functions
console.log('Loading tree texture functions...');

// Create simple test bark texture
function createBarkTexture(type = 'oak') {
    console.log('Creating bark texture for type:', type);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    
    // Simple colored background for testing
    ctx.fillStyle = '#8B4513'; // Brown
    ctx.fillRect(0, 0, 64, 64);
    
    // Add some simple lines to make it obvious
    ctx.strokeStyle = '#654321';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 8, 0);
        ctx.lineTo(i * 8, 64);
        ctx.stroke();
    }
    
    console.log('Bark texture canvas created');
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
}

// Create simple test leaf texture
function createLeafTexture(type = 'broadleaf') {
    console.log('Creating leaf texture for type:', type);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    
    // Simple colored background for testing
    ctx.fillStyle = '#228B22'; // Green
    ctx.fillRect(0, 0, 64, 64);
    
    // Add some circles to make it obvious
    ctx.fillStyle = '#32CD32';
    for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
            ctx.beginPath();
            ctx.arc(i * 16 + 8, j * 16 + 8, 6, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    
    console.log('Leaf texture canvas created');
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
}

console.log('Tree texture functions loaded successfully!');
