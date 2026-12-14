import type { HeadRegion, Look, PersonMask, Settings } from '../types';
import { BLUR_FRAG, BRIGHT_FRAG, COMPOSITE_FRAG, SCENE_FRAG, VERT } from './shaders';
import { blurWindow, computeFrame, type MotionInput } from './motion';
import { getLayers, neckFactor, overlapFactor } from './layers';
import type { LayerDisplay } from '../types';

type GL = WebGLRenderingContext | WebGL2RenderingContext;

interface Program {
  prog: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

interface Target {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

export class RendererError extends Error {}

/**
 * GPU renderer for the headbob edit. Four passes:
 * scene (warp + blur + grade) -> bright-pass -> separable blur x2 -> composite.
 */
export class HeadbobRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: GL;
  private scene!: Program;
  private bright!: Program;
  private blur!: Program;
  private comp!: Program;
  private quad!: WebGLBuffer;
  private imageTex: WebGLTexture | null = null;
  private maskTex: WebGLTexture | null = null;
  private fillTex: WebGLTexture | null = null;
  private blurTex: WebGLTexture | null = null;
  private hasMask = false;
  private imageCanvas: HTMLCanvasElement | null = null;
  private pendingMask: PersonMask | undefined;
  private imgW = 1;
  private imgH = 1;
  private head: HeadRegion = { cx: 0.5, cy: 0.38, rx: 0.18, ry: 0.22 };
  private sceneT: Target | null = null;
  private bloomA: Target | null = null;
  private bloomB: Target | null = null;
  private lost = false;

  constructor(canvas: HTMLCanvasElement, opts: { preserveDrawingBuffer?: boolean } = {}) {
    this.canvas = canvas;
    const attrs: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: !!opts.preserveDrawingBuffer,
      powerPreference: 'high-performance',
    };
    const gl = (canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs)) as GL | null;
    if (!gl) throw new RendererError('WebGL is not available on this device/browser.');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', this.onLost, false);
    this.init();
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
  };

  get isLost() {
    return this.lost;
  }

  private init() {
    const gl = this.gl;
    this.scene = this.program(SCENE_FRAG);
    this.bright = this.program(BRIGHT_FRAG);
    this.blur = this.program(BLUR_FRAG);
    this.comp = this.program(COMPOSITE_FRAG);
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    // 1x1 white mask placeholder
    this.maskTex = this.texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 0, 255]));
    this.fillTex = this.texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.blurTex = this.texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  }

  private shader(type: number, src: string) {
    const gl = this.gl;
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      throw new RendererError('Shader compile failed: ' + log);
    }
    return sh;
  }

  private program(frag: string): Program {
    const gl = this.gl;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, this.shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, this.shader(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new RendererError('Program link failed: ' + gl.getProgramInfoLog(prog));
    }
    const u: Program['u'] = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i)!;
      const name = info.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(prog, name);
    }
    return { prog, u };
  }

  private texture() {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private target(w: number, h: number, prev: Target | null): Target {
    const gl = this.gl;
    if (prev && prev.w === w && prev.h === h) return prev;
    if (prev) {
      gl.deleteFramebuffer(prev.fb);
      gl.deleteTexture(prev.tex);
    }
    const tex = this.texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex, w, h };
  }

  setImage(src: TexImageSource, width: number, height: number) {
    const gl = this.gl;
    if (this.imageTex) gl.deleteTexture(this.imageTex);
    this.imageTex = this.texture();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    this.imgW = width;
    this.imgH = height;
    this.imageCanvas = src instanceof HTMLCanvasElement ? src : null;
    if (this.pendingMask) this.setMask(this.pendingMask);
  }

  /** Person mask -> layer plates (mask RGBA, inpainted background, blurred background). */
  setMask(mask?: PersonMask) {
    const gl = this.gl;
    this.pendingMask = mask;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (mask && this.imageCanvas) {
      const plates = getLayers(this.imageCanvas, mask);
      gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, plates.mask.width, plates.mask.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, plates.mask.data);
      gl.bindTexture(gl.TEXTURE_2D, this.fillTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plates.fill);
      gl.bindTexture(gl.TEXTURE_2D, this.blurTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plates.blur);
      this.hasMask = true;
    } else {
      gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 0, 255]));
      this.hasMask = false;
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  /** True when the head / body / background layer rig is active. */
  get layered() {
    return this.hasMask;
  }

  setHead(head: HeadRegion) {
    this.head = head;
  }

  resize(w: number, h: number) {
    w = Math.max(2, Math.round(w));
    h = Math.max(2, Math.round(h));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  private draw() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private bindTex(unit: number, tex: WebGLTexture | null) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }

  /** Render one frame at clip time t. split > 0 shows the before/after divider. */
  render(motion: Omit<MotionInput, 'head' | 'imgAspect'>, t: number, split = 0, display?: LayerDisplay) {
    if (this.lost || !this.imageTex) return;
    const gl = this.gl;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const outAspect = W / H;
    const imgAspect = this.imgW / this.imgH;
    const { settings: st, look } = motion;
    const mi: MotionInput = { ...motion, head: this.head, imgAspect };
    const f = computeFrame(mi, t);
    const prev = computeFrame(mi, Math.max(0, t - blurWindow(st)));

    // smart crop around the head
    const cover = Math.max(outAspect / imgAspect, 1);
    const halfW = outAspect / 2 / cover;
    const halfH = 0.5 / cover;
    const fx = Math.min(Math.max(this.head.cx * imgAspect, halfW), imgAspect - halfW);
    const fy = Math.min(Math.max(this.head.cy + 0.16 / cover, halfH), 1 - halfH);

    this.sceneT = this.target(W, H, this.sceneT);
    const bw = Math.max(2, Math.round(W / 4));
    const bh = Math.max(2, Math.round(H / 4));
    this.bloomA = this.target(bw, bh, this.bloomA);
    this.bloomB = this.target(bw, bh, this.bloomB);

    // --- scene pass
    let p = this.scene;
    gl.useProgram(p.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneT.fb);
    gl.viewport(0, 0, W, H);
    this.bindTex(0, this.imageTex);
    this.bindTex(1, this.maskTex);
    this.bindTex(2, this.fillTex);
    this.bindTex(3, this.blurTex);
    const u = p.u;
    gl.uniform1i(u.uImage, 0);
    gl.uniform1i(u.uMask, 1);
    gl.uniform1i(u.uFill, 2);
    gl.uniform1i(u.uBgBlur, 3);
    gl.uniform1f(u.uLayerMode, this.hasMask ? 1 : 0);
    gl.uniform1f(u.uOutAspect, outAspect);
    gl.uniform1f(u.uImgAspect, imgAspect);
    gl.uniform2f(u.uFocus, fx, fy);
    gl.uniform1f(u.uCover, cover);
    gl.uniform4fv(u.uCam, f.cam);
    gl.uniform4fv(u.uCamPrev, prev.cam);
    const h = this.head;
    gl.uniform4f(u.uHead, h.cx * imgAspect, h.cy, h.rx * imgAspect, h.ry);
    gl.uniform4fv(u.uBob, f.bob);
    gl.uniform4fv(u.uBobPrev, prev.bob);
    gl.uniform1f(u.uSquash, f.squash);
    gl.uniform1f(u.uSquashPrev, prev.squash);
    gl.uniform4fv(u.uBody, f.body);
    gl.uniform4fv(u.uBodyPrev, prev.body);
    gl.uniform4fv(u.uBg, f.bg);
    gl.uniform4fv(u.uBgPrev, prev.bg);
    gl.uniform4f(u.uLayerP, neckFactor(st.neckLine), 0.32 - (st.edgeFit / 100) * 0.3, overlapFactor(st.overlap), st.bgBlur / 100);
    gl.uniform3f(u.uVis, display && !display.bg ? 0 : 1, display && !display.body ? 0 : 1, display && !display.head ? 0 : 1);
    gl.uniform1f(u.uLayerMap, display?.map ? 1 : 0);
    gl.uniform1f(u.uBlur, st.motionBlur > 0 ? 1 : 0);
    gl.uniform1f(u.uGlitch, f.glitch);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uSeed, f.seed);
    gl.uniform4f(u.uGradeA, st.brightness / 100, st.contrast / 100, st.saturation / 100, st.temperature / 100);
    gl.uniform4f(u.uGradeB, st.highlights / 100, st.shadows / 100, look.tintAmount, look.fade);
    gl.uniform3fv(u.uShadowTint, look.shadowTint);
    gl.uniform3fv(u.uHighTint, look.highlightTint);
    this.draw();

    // --- bloom: bright pass (downsample) + 2 blur iterations
    const needBloom = st.glow > 0 || (st.neon > 0 && this.hasMask);
    if (needBloom) {
      p = this.bright;
      gl.useProgram(p.prog);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb);
      gl.viewport(0, 0, bw, bh);
      this.bindTex(0, this.sceneT.tex);
      gl.uniform1i(p.u.uTex, 0);
      gl.uniform2f(p.u.uTexel, 1.5 / W, 1.5 / H);
      gl.uniform1f(p.u.uThreshold, Math.max(0.42, look.glowThreshold - (st.glow / 100) * 0.1));
      this.draw();

      p = this.blur;
      gl.useProgram(p.prog);
      gl.uniform1i(p.u.uTex, 0);
      for (const spread of [1, 2.2]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fb);
        this.bindTex(0, this.bloomA.tex);
        gl.uniform2f(p.u.uDir, spread / bw, 0);
        this.draw();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb);
        this.bindTex(0, this.bloomB.tex);
        gl.uniform2f(p.u.uDir, 0, spread / bh);
        this.draw();
      }
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb);
      gl.viewport(0, 0, bw, bh);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    // --- composite to screen
    p = this.comp;
    gl.useProgram(p.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    this.bindTex(0, this.sceneT.tex);
    this.bindTex(1, this.bloomA.tex);
    this.bindTex(2, this.imageTex);
    const c = p.u;
    gl.uniform1i(c.uScene, 0);
    gl.uniform1i(c.uBloom, 1);
    gl.uniform1i(c.uImage, 2);
    gl.uniform2f(c.uTexel, 1 / W, 1 / H);
    gl.uniform1f(c.uOutAspect, outAspect);
    gl.uniform1f(c.uImgAspect, imgAspect);
    gl.uniform2f(c.uFocus, fx, fy);
    gl.uniform1f(c.uCover, cover);
    gl.uniform1f(c.uTime, t);
    gl.uniform1f(c.uEnv, f.env);
    gl.uniform1f(c.uGlow, st.glow / 100);
    gl.uniform3fv(c.uGlowTint, look.glowTint);
    gl.uniform1f(c.uNeon, st.neon / 100);
    gl.uniform3fv(c.uNeonA, look.neonA);
    gl.uniform3fv(c.uNeonB, look.neonB);
    gl.uniform1f(c.uHasMask, this.hasMask ? 1 : 0);
    gl.uniform1f(c.uParticles, st.particles / 100);
    gl.uniform3fv(c.uParticleColor, look.particleColor);
    gl.uniform1f(c.uFlash, f.flash);
    gl.uniform3fv(c.uFlashColor, look.flashColor);
    gl.uniform1f(c.uVignette, st.vignette / 100);
    gl.uniform1f(c.uGrain, st.grain / 100);
    gl.uniform1f(c.uLetterbox, st.letterbox / 100);
    gl.uniform1f(c.uGlitch, f.glitch);
    gl.uniform1f(c.uSplit, split);
    gl.uniform1f(c.uRgb, f.rgb);
    gl.uniform1f(c.uChroma, f.chroma);
    this.draw();
    return f;
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    const ext = this.gl.getExtension('WEBGL_lose_context');
    ext?.loseContext();
  }
}

export type { Settings, Look };
