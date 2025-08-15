// Simple grass texture creator - run this in console to generate texture
function createGrassTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    
    // Clear with transparent background
    ctx.clearRect(0, 0, 256, 256);
    
    // Create grass blades
    for (let i = 0; i < 8; i++) {
        const x = 32 + i * 28;
        const width = 8 + Math.random() * 4;
        const height = 200 + Math.random() * 40;
        
        // Create gradient from dark green base to light green tip
        const gradient = ctx.createLinearGradient(0, 256, 0, 256 - height);
        gradient.addColorStop(0, '#2d5016'); // Dark green base
        gradient.addColorStop(0.3, '#4a7c2a'); // Medium green
        gradient.addColorStop(0.7, '#6ba03a'); // Light green
        gradient.addColorStop(1, '#8bc34a'); // Very light tip
        
        ctx.fillStyle = gradient;
        
        // Draw tapered blade
        ctx.beginPath();
        ctx.moveTo(x - width/2, 256);
        ctx.lineTo(x + width/2, 256);
        ctx.lineTo(x + width/4, 256 - height);
        ctx.lineTo(x - width/4, 256 - height);
        ctx.closePath();
        ctx.fill();
        
        // Add subtle outline
        ctx.strokeStyle = 'rgba(30, 60, 20, 0.3)';
        ctx.lineWidth = 0.5;
        ctx.stroke();
    }
    
    // Download the texture
    const link = document.createElement('a');
    link.download = 'grass_blades.png';
    link.href = canvas.toDataURL();
    link.click();
}

// Call the function
createGrassTexture();
