// Keyboard + mouse controls. Held keys are a plain object keyed by code,
// so a lookup is one property read; keys pressed since the last step are
// kept in a second object that the step clears. Space / Z shoots, X fires
// the pulse, P holds the game, M quiets it, Enter begins, R flies again
// after game over. Clicking shoots too.
export function makeControls() {
  const down = Object.create(null);
  const edge = Object.create(null);
  const pad = {
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    attach(target) {
      target.addEventListener('keydown', (e) => {
        if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'Space') {
          e.preventDefault();
        }
        if (!e.repeat) edge[e.code] = true;
        down[e.code] = true;
      });
      target.addEventListener('keyup', (e) => { delete down[e.code]; });
      target.addEventListener('blur', () => {
        for (const k of Object.keys(down)) delete down[k];
        for (const k of Object.keys(edge)) delete edge[k];
      });
      target.addEventListener('mousemove', (e) => { pad.mouseX = e.clientX; pad.mouseY = e.clientY; });
      target.addEventListener('mousedown', (e) => { pad.mouseDown = true; pad.mouseX = e.clientX; pad.mouseY = e.clientY; });
      target.addEventListener('mouseup', () => { pad.mouseDown = false; });
    },
    // True once, for the step right after the key went down.
    justPressed(code) {
      return !!edge[code];
    },
    endStep() {
      for (const k of Object.keys(edge)) delete edge[k];
    },
    get goLeft() { return !!down.ArrowLeft || !!down.KeyA; },
    get goRight() { return !!down.ArrowRight || !!down.KeyD; },
    get goUp() { return !!down.ArrowUp || !!down.KeyW; },
    get goDown() { return !!down.ArrowDown || !!down.KeyS; },
    get firing() { return !!down.Space || !!down.KeyZ || pad.mouseDown; },
    get blasting() { return !!edge.KeyX || !!edge.KeyC; },
    get pausing() { return !!edge.KeyP || !!edge.Escape; },
    get muting() { return !!edge.KeyM; },
    get starting() { return !!edge.Enter || !!edge.Space; },
    get retrying() { return !!edge.KeyR || !!edge.Enter; },
  };
  return pad;
}
