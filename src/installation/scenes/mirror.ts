import {
  Color,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  PerspectiveCamera,
  type Scene,
  Vector2,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { TouchUniforms } from './ChapterBase';

/** Boats that can draw a line behind them at once. */
const WAKES = 4;

/** Down is up: the lens looks at everything from under the water. */
const OVER = new Matrix4().makeScale(1, -1, 1);

/**
 * What stands on the water, seen in it.
 *
 * The boats are drawn a second time on a smaller canvas, through the visitor's
 * own lens turned over at the waterline, so every point of the reflection lies
 * under the same point of the frame. The painted river takes it from there and
 * does to it what its waves do.
 */
export class Mirror {
  readonly uniforms;
  /** Called on either side of the drawing, to make its subjects cheaper. */
  around: (drawing: boolean) => void = () => {};

  private readonly canvas = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  });
  private readonly lens = new PerspectiveCamera();
  private readonly size = new Vector2();
  private readonly was = new Color();

  constructor(
    private readonly subject: Scene,
    private readonly touch: TouchUniforms,
    private readonly scale = 0.5
  ) {
    this.lens.matrixAutoUpdate = false;
    this.lens.matrixWorldAutoUpdate = false;
    this.uniforms = {
      /** Units of water gone by under the visitor. */
      uDrift: { value: 0 },
      tMirror: { value: this.canvas.texture },
      /** Where a boat is, its heading, and how hard it pushes. */
      uWakes: { value: Array.from({ length: WAKES }, () => new Vector4(0, 1000, 0, 0)) },
      uRipples: touch.uRipples,
      uRippleCount: touch.uRippleCount,
    };
  }

  catch(renderer: WebGLRenderer, camera: PerspectiveCamera): void {
    const frame = renderer.getRenderTarget();
    if (frame) this.size.set(frame.width, frame.height);
    else renderer.getDrawingBufferSize(this.size);
    this.canvas.setSize(
      Math.max(1, Math.round(this.size.x * this.scale)),
      Math.max(1, Math.round(this.size.y * this.scale))
    );

    const { lens } = this;
    lens.projectionMatrix.copy(camera.projectionMatrix);
    lens.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    lens.matrixWorld.multiplyMatrices(OVER, camera.matrixWorld);
    lens.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, OVER);

    const half = this.touch.uHalfHeight.value;
    this.touch.uHalfHeight.value = this.canvas.height / 2;
    this.around(true);
    renderer.getClearColor(this.was);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.canvas);
    renderer.clear();
    renderer.render(this.subject, lens);
    renderer.setRenderTarget(frame);
    renderer.setClearColor(this.was, alpha);
    this.around(false);
    this.touch.uHalfHeight.value = half;
  }

  dispose(): void {
    this.canvas.dispose();
  }
}
