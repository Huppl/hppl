// A trefoil swept by a fluted, twisting cross section. Compute the surface and
// its tangent frame in the vertex shader so that the only buffer is a UV grid.
const vertex = `#version 300 es
in vec2 uv;
uniform vec3 pose;
uniform float phase;
uniform bool wire;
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
  if (!wire) r += .003*sin(10.*twist + sin(t*9.));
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

const fragment = `#version 300 es
precision highp float;
out vec4 pixel;
in vec3 normal;
in vec2 coord;
uniform bool wire;
float strip(float d, float width, float blur) {
  return 1.-smoothstep(width,width+blur,abs(d));
}
void main() {
  vec3 n = normalize(normal);
  vec3 r = reflect(vec3(0.,0.,-1.),n);
  float rim = pow(1.-abs(n.z),3.);
  float grain = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
  vec3 col = vec3(.034,.038,.045);
  // Curved white softboxes, black flags and a narrow warm bounce light.
  float sky = r.y + .28*r.x + .18*sin(4.*r.z);
  col += vec3(.50,.53,.58)*smoothstep(.05,1.08,sky);
  col += vec3(.56,.59,.64)*strip(sky-.59,.055,.27);
  col += vec3(.82,.83,.83)*strip(sky-.85,.05,.06);
  col *= 1.-.89*strip(sky-.73,.015,.02);
  col += vec3(.85,.87,.91)*strip(r.x-.52*r.z+.80,.039,.13);
  col += vec3(.70,.74,.8)*strip(r.x-.52*r.z+.64,.004,.023);
  col += vec3(.35,.39,.46)*strip(sky+.43,.03,.31);
  col += vec3(.95,.97,1.)*strip(sky+.54,.011,.048);
  col += vec3(.98,.99,1.)*strip(r.z+.45*r.y-.7,.018,.09)*smoothstep(-.5,.4,r.x);
  col += vec3(.99,.19,.035)*strip(r.x-.26*r.y-.86,.012,.075)*(1.-smoothstep(-.15,.25,r.y));
  col += vec3(.86,.92,1.)*rim;
  col *= (1.-smoothstep(.28,.82,gl_FragCoord.z));
  if(wire){
    vec2 grid = coord*vec2(92.,24.);
    vec2 dist = abs(fract(grid-.5)-.5)/fwidth(grid);
    col = vec3(.035) + mix(vec3(1.,.23,.045),vec3(1.,.82,.62),rim)
      * (1.-smoothstep(.15,1.25,min(dist.x,dist.y))) * (.45+abs(n.z)*.65);
  }
  pixel = vec4(col + (grain-.5)*.042,1.);
}`;

export function createSculpture(canvas: HTMLCanvasElement, wire: boolean) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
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
  const pose = gl.getUniformLocation(program, "pose");
  const phase = gl.getUniformLocation(program, "phase");
  gl.uniform1i(gl.getUniformLocation(program, "wire"), Number(wire));
  return {
    draw(time: number, x: number, y: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(
        pose,
        0.38 + x + 0.27 * Math.sin(time * 0.34),
        -0.31 + y + 0.18 * Math.sin(time * 0.27),
        (wire ? 1.4 : 0.38) + 0.16 * Math.sin(time * 0.31),
      );
      gl.uniform1f(phase, time * 0.29);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    },
    dispose() {
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(triangles);
      gl.deleteProgram(program);
    },
  };
}
