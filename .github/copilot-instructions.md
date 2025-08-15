<!-- Use this file to provide workspace-specific custom instructions to Copilot. For more details, visit https://code.visualstudio.com/docs/copilot/copilot-customization#_use-a-githubcopilotinstructionsmd-file -->

# Island Survival 3D Game - Development Guidelines

This is a 3D survival game built with Three.js and vanilla JavaScript. The project follows a modular architecture.

## Project Structure

- `index.html` - Main HTML entry point with UI elements
- `css/styles.css` - All game styling and visual effects
- `js/gameState.js` - Central game state management
- `js/scene.js` - Three.js scene setup and world creation
- `js/player.js` - Player movement, controls, and actions
- `js/resources.js` - Resource generation and collection system
- `js/weather.js` - Weather effects and environmental changes
- `js/events.js` - Random events and special occurrences
- `js/ui.js` - UI updates and user interface management
- `js/main.js` - Main game loop and initialization

## Code Style Guidelines

- Use ES6+ features where appropriate
- Maintain modular structure - each file handles specific functionality
- Use consistent naming conventions (camelCase for functions/variables)
- Add comments for complex game mechanics
- Keep functions focused and single-purpose
- Use the global `gameState` object for shared state
- Leverage Three.js best practices for 3D graphics

## Game Systems

1. **Survival Mechanics**: Hunger and energy that deplete over time
2. **Resource Management**: Wood, stone, and food collection
3. **Weather System**: Rain, wind effects that impact gameplay
4. **Day/Night Cycle**: Visual changes and gameplay implications
5. **Random Events**: Crates, mushroom spawns, fallen branches
6. **Player Movement**: WASD controls with mouse look

## Development Notes

- The game uses Three.js r128 from CDN
- All UI elements are styled with CSS gradients and animations
- Game state is centralized for easy debugging and expansion
- Weather particles use BufferGeometry for performance
- Resources are procedurally placed around the island
