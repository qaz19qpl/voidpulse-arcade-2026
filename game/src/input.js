// Keyboard + mouse input. Held keys live in one set, keys pressed since
// the last step in another, so the world can read a fresh "just pressed"
// each step. Space / Z fires, X fires the pulse, P pauses, M mutes,
// Enter starts, R restarts after game over. Clicking also fires.
export function createInput() {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    keys,
    pressed,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    attach(target) {
      target.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (!e.repeat) pressed.add(e.code);
        keys.add(e.code);
      });
      target.addEventListener('keyup', (e) => keys.delete(e.code));
      target.addEventListener('blur', () => { keys.clear(); pressed.clear(); });
      target.addEventListener('mousemove', (e) => { input.mouseX = e.clientX; input.mouseY = e.clientY; });
      target.addEventListener('mousedown', (e) => { input.mouseDown = true; input.mouseX = e.clientX; input.mouseY = e.clientY; });
      target.addEventListener('mouseup', () => { input.mouseDown = false; });
    },
    // True once, for the step right after the key went down.
    wasPressed(code) {
      return pressed.has(code);
    },
    endStep() {
      pressed.clear();
    },
    get left() { return keys.has('ArrowLeft') || keys.has('KeyA'); },
    get right() { return keys.has('ArrowRight') || keys.has('KeyD'); },
    get up() { return keys.has('ArrowUp') || keys.has('KeyW'); },
    get down() { return keys.has('ArrowDown') || keys.has('KeyS'); },
    get fire() { return keys.has('Space') || keys.has('KeyZ') || input.mouseDown; },
    get pulse() { return pressed.has('KeyX') || pressed.has('KeyC'); },
    get pause() { return pressed.has('KeyP') || pressed.has('Escape'); },
    get mute() { return pressed.has('KeyM'); },
    get start() { return pressed.has('Enter') || pressed.has('Space'); },
    get restart() { return pressed.has('KeyR') || pressed.has('Enter'); },
  };
  return input;
}
