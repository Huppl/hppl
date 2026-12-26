// A trefoil swept by a fluted, twisting cross section. Compute the surface and
// its tangent frame in the vertex shader so that the only buffer is a UV grid.
const wireVertex = `#version 300 es
in vec2 uv;
uniform vec3 pose;
uniform float phase;
out vec3 normal;
out vec2 coord;
mat2 rotate(float a) {
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}
vec3 path(float t) {
  return vec3(sin(t)+2.*sin(2.*t), cos(t)-2.*cos(2.*t), -1.12*sin(3.*t));
}
vec3 surface(float t, float a) {
  vec3 p = path(t);
  vec3 tangent = normalize(vec3(cos(t)+4.*cos(2.*t),-sin(t)+4.*sin(2.*t),-3.36*cos(3.*t)));
  vec3 b = normalize(cross(tangent,vec3(0,0,1)));
  vec3 n = cross(tangent,b);
  float twist = a + t * 1.5 + .35*sin(3.*t + phase) + phase;
  float r = .765 + .095*sin(t*3. + phase) + .07*cos(t*5.-phase)
            + .082*cos(2.*twist) + .038*sin(4.*twist+.5);
  return p + r * (cos(a)*b + sin(a)*n);
}
vec3 transform(vec3 p){
  p.xz *= rotate(pose.x);
  p.yz *= rotate(pose.y);
  p.xy *= rotate(pose.z);
  return p;
}
void main() {
  vec2 q = uv * 6.2831853;
  vec3 p = surface(q.x,q.y);
  vec3 dx = surface(q.x+.003,q.y)-surface(q.x-.003,q.y);
  vec3 dy = surface(q.x,q.y+.003)-surface(q.x,q.y-.003);
  normal = transform(normalize(cross(dy,dx)));
  coord = uv;
  p = transform(p);
  gl_Position = vec4(p.xy/4.22, -p.z/8., 1.);
}`;

const wireFragment = `#version 300 es
precision highp float;
out vec4 pixel;
in vec3 normal;
in vec2 coord;
void main() {
  vec3 n = normalize(normal);
  float rim = pow(1.-abs(n.z),3.);
  float grain = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
  vec2 grid = coord*vec2(92.,24.);
  vec2 dist = abs(fract(grid-.5)-.5)/fwidth(grid);
  vec3 col = vec3(.035) + mix(vec3(1.,.23,.045),vec3(1.,.82,.62),rim)
    * (1.-smoothstep(.15,1.25,min(dist.x,dist.y))) * (.45+abs(n.z)*.65);
  pixel = vec4(col + (grain-.5)*.042,1.);
}`;

// A regular lattice ripples and twists in depth. Additive dots brighten
// wherever the surface folds back on itself, like the grain in the film.
const columns = 300;
const rows = 240;
const matrixVertex = `#version 300 es
uniform vec3 pose;
uniform float phase;
uniform float resolution;
out float intensity;

mat2 rotate(float a) {
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}
float hash(float i) {
  return fract(52.982*fract(i*.06711056));
}
void main() {
  const ivec2 size = ivec2(${columns}, ${rows});
  vec2 uv = vec2(gl_VertexID % size.x, gl_VertexID / size.x) / vec2(size - 1);
  vec2 q = uv*2.-1.;
  float t = phase;
  float x = q.x;
  float y = q.y;
  float wave = sin(4.*x + 2.*y + t);
  float fold = 3.4*x - 1.6*y + 1.2*wave - t*.8;
  float z = .33*cos(fold) + .16*sin(7.*y - 2.*x + t*1.4)
          + .05*cos(12.*x+6.*y+wave+t);
  vec3 p = vec3(x, y*.72 + .23*wave, z);
  p.yz *= rotate(1.55*x + .75*sin(t + y*2.) + pose.y);
  p.xz *= rotate(.47*sin(y*3. + t*.8) + pose.x);
  p.xy *= rotate(-.38 + .1*sin(t));
  float seed = float(gl_VertexID);
  float mist = pow(hash(seed),9.);
  vec3 offset = vec3(hash(seed*1.73),hash(seed*2.11),hash(seed*3.87))-.5;
  p += offset*(.002 + .26*mist)*(.7+.3*sin(t*2.+seed));
  vec2 pos = p.xy * (.93 + .14*p.z);
  float fade = (1.-smoothstep(.59,1.,length(q))) * (1.-smoothstep(.75,.99,length(pos)));
  intensity = fade*(.75+.47*p.z)*(.6+.6*hash(seed*2.31));
  gl_Position = vec4(pos,0.,1.);
  gl_PointSize = max(1.45,(2.3 + p.z + .65*mist)*resolution/660.);
}`;

const matrixFragment = `#version 300 es
precision highp float;
in float intensity;
out vec4 pixel;
void main() {
  float dotLight = 1.-smoothstep(.13,.5,length(gl_PointCoord-.5));
  pixel = vec4(.95,.97,1.,1.) * dotLight * intensity;
}`;

export function createSculpture(canvas: HTMLCanvasElement, wire: boolean) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, wire ? wireVertex : matrixVertex],
    [gl.FRAGMENT_SHADER, wire ? wireFragment : matrixFragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const resolution = gl.getUniformLocation(program, "resolution");
  const mesh = wire ? createWireMesh(gl, program) : null;
  if (!mesh) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
  }
  const pose = gl.getUniformLocation(program, "pose");
  const phase = gl.getUniformLocation(program, "phase");

  return {
    draw(time: number, x: number, y: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!mesh) {
        gl.uniform1f(resolution, canvas.width);
        gl.uniform3f(pose, x, y, 0);
        gl.uniform1f(phase, time * 0.38);
        gl.drawArrays(gl.POINTS, 0, columns * rows);
        return;
      }
      gl.uniform3f(
        pose,
        0.38 + x + 0.27 * Math.sin(time * 0.34),
        -0.31 + y + 0.18 * Math.sin(time * 0.27),
        1.4 + 0.16 * Math.sin(time * 0.31),
      );
      gl.uniform1f(phase, time * 0.29);
      mesh.draw();
    },
    dispose() {
      mesh?.dispose();
      gl.deleteProgram(program);
    },
  };
}

function createWireMesh(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const steps = 288,
    sides = 128;
  const grid = [],
    indices = [];
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= sides; j++) {
      grid.push(i / steps, j / sides);
      if (i && j) {
        const k = i * (sides + 1) + j;
        indices.push(k, k - 1, k - sides - 1, k - 1, k - sides - 2, k - sides - 1);
      }
    }
  }
  const vertices = gl.createBuffer(),
    triangles = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(program, "uv");
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(uv);
  gl.enable(gl.DEPTH_TEST);
  return {
    draw: () => gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0),
    dispose() {
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(triangles);
    },
  };
}
