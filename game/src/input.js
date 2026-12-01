// Keyboard + mouse controls. Keys held right now live in one set, keys
// pressed since the last step in another, so the world can read a fresh
// "just pressed" each step. Space / Z shoots, X blasts the pulse, P holds
// the game, M quiets it, Enter begins, R flies again after game over.
// Clicking shoots too.
export function makeControls() {
  const held = new Set();
  const edge = new Set();
  const pad = {
    held,
    edge,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    attach(target) {
      target.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (!e.repeat) edge.add(e.code);
        held.add(e.code);
      });
      target.addEventListener('keyup', (e) => held.delete(e.code));
      target.addEventListener('blur', () => { held.clear(); edge.clear(); });
      target.addEventListener('mousemove', (e) => { pad.mouseX = e.clientX; pad.mouseY = e.clientY; });
      target.addEventListener('mousedown', (e) => { pad.mouseDown = true; pad.mouseX = e.clientX; pad.mouseY = e.clientY; });
      target.addEventListener('mouseup', () => { pad.mouseDown = false; });
    },
    // True once, for the step right after the key went down.
    justPressed(code) {
      return edge.has(code);
    },
    endStep() {
      edge.clear();
    },
    get west() { return held.has('ArrowLeft') || held.has('KeyA'); },
    get east() { return held.has('ArrowRight') || held.has('KeyD'); },
    get north() { return held.has('ArrowUp') || held.has('KeyW'); },
    get south() { return held.has('ArrowDown') || held.has('KeyS'); },
    get shoot() { return held.has('Space') || held.has('KeyZ') || pad.mouseDown; },
    get blast() { return edge.has('KeyX') || edge.has('KeyC'); },
    get hold() { return edge.has('KeyP') || edge.has('Escape'); },
    get quiet() { return edge.has('KeyM'); },
    get begin() { return edge.has('Enter') || edge.has('Space'); },
    get again() { return edge.has('KeyR') || edge.has('Enter'); },
  };
  return pad;
}
