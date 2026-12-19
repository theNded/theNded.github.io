// Off-axis perspective cameras translate parallel to the sensor. Their z order
// is identical, so one back-to-front stream works for every rendered frame.
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 center;
layout(location=1) in vec3 dc;
layout(location=2) in float opacity;
layout(location=3) in vec3 sizeLog;
layout(location=4) in vec4 rotation;
uniform bool linearLight;
uniform vec4 camera; // aspect, horizontal focal length, focus disparity, motion scale
uniform vec2 motion;
uniform float width;
uniform float zoom;
uniform bool points;
out vec4 rgba;
out vec3 conic;

void main(){
    vec2 ratio = vec2(1., camera.x);
    float disparity = 1. / center.z;
    vec2 uv = camera.y * center.xy * disparity;
    vec2 relative = uv - motion * camera.w * disparity;
    vec2 sensor = relative + motion * camera.w * camera.z;
    gl_Position = vec4(sensor * ratio * zoom * vec2(2.,-2.), 0., 1.);
    vec3 srgb = .5 + .28209479177387814 * dc;
    if (points) {
        gl_PointSize = clamp(width / 1000., 1., 2.5);
        rgba = vec4(srgb,1.);
        conic = vec3(4., 0., 4.);
        return;
    }
    vec3 rgb = srgb;
    if (linearLight) {
        rgb = mix(pow(max((srgb+.055)/1.055,vec3(0.)),vec3(2.4)),
                  srgb/12.92,lessThanEqual(srgb,vec3(.04045)));
    }
    rgba = vec4(rgb,1./(1.+exp(-opacity)));
    // PLY stores the scalar component first.
    vec4 q = normalize(rotation.yzwx);
    mat3 crossQ = mat3(0.,q.z,-q.y, -q.z,0.,q.x, q.y,-q.x,0.);
    mat3 R = mat3(1.) + 2. * crossQ * (crossQ + mat3(q.w));
    vec3 scale = exp(sizeLog) * camera.y * disparity * width * zoom;

    // Project the full anisotropic 3D covariance with the camera Jacobian.
    vec3 a = (vec3(1.,0.,-relative.x/camera.y) * R) * scale;
    vec3 b = (vec3(0.,1.,-relative.y/camera.y) * R) * scale;
    float xx = dot(a,a);
    float xy = dot(a,b);
    float yy = dot(b,b);
    float diameter = ceil(6.7 * sqrt(max(xx,yy)));
    gl_PointSize = clamp(diameter, 2., 256.);
    conic = vec3(yy, -2.*xy, xx) * (.5 * gl_PointSize * gl_PointSize / max(xx*yy-xy*xy, 1e-14));
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 conic;
in vec4 rgba;
out vec4 result;
void main(){
    vec2 t = gl_PointCoord - .5;
    float weight = dot(conic, vec3(t.x*t.x, t.x*t.y, t.y*t.y));
    float alpha = min(.999,rgba.a * exp(-weight));
    if (alpha < 1./255.) discard;
    result = vec4(rgba.rgb, alpha);
}`;

export function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {alpha:false, depth:false, antialias:false, stencil:false});
  if (!gl) throw Error('WebGL 2 unavailable');
  function link(vertex,fragment) {
    const program = gl.createProgram();
    for (const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    return program;
  }
  const program = link(vertex, fragment);
  // SHARP predicts linear light. On devices with half-float render targets,
  // composite in linear light before encoding the result for the display.
  const linear = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  function allocate(width,height) {
    gl.texImage2D(gl.TEXTURE_2D,0,linear ? gl.RGBA16F : gl.RGBA8,width,height,0,gl.RGBA,
                  linear ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,null);
  }
  const resolve = link(`#version 300 es
  void main(){
    vec2 v = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
    gl_Position = vec4(v,0.,1.);
  }`, `#version 300 es
  precision highp float;
  uniform sampler2D tex;
  out vec4 result;
  void main(){
    vec4 c = texelFetch(tex,ivec2(gl_FragCoord.xy),0);
    vec3 srgb = mix(1.055*pow(max(c.rgb, vec3(0.)), vec3(1./2.4))-.055,
                    12.92*c.rgb,lessThanEqual(c.rgb,vec3(.0031308)));
    result = vec4(srgb,1.);
  }`);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.useProgram(program);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0,0,0,0);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  // Read the original SHARP vertex fields directly, with no CPU expansion.
  for (const [index,n,offset] of [[0,3,0],[1,3,12],[2,1,24],[3,3,28],[4,4,40]]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,n,gl.FLOAT,false,56,offset);
  }
  gl.uniform1i(gl.getUniformLocation(program,'linearLight'),linear ? 1 : 0);
  const uniforms = Object.fromEntries(['camera','width','motion','zoom','points'].map(
    name => [name, gl.getUniformLocation(program,name)]));
  let count, aspect;
  return {
    upload(data) {
      const header = new TextDecoder().decode(new Uint8Array(data,0,Math.min(data.byteLength,4096)));
      const end = /end_header\r?\n/.exec(header);
      count = Number(/element vertex (\d+)/.exec(header)?.[1]);
      if (!end || !count || !header.includes('format binary_little_endian 1.0')) throw Error('Invalid SHARP PLY');
      const start = end.index + end[0].length;
      const meta = start + count * 56;
      const view = new DataView(data);
      // SHARP writes a 4x4 pose, a 3x3 camera matrix, then image dimensions.
      const focal = view.getFloat32(meta + 64,true);
      const w = view.getUint32(meta + 100,true);
      const h = view.getUint32(meta + 104,true);
      aspect = w/h;
      const disparity = q => 1/view.getFloat32(start+56*Math.floor(q*count)+8,true);
      const focus = disparity(.5);
      const range = Math.max(focus-disparity(.01), disparity(.99)-focus, disparity(.99995)*.1);
      gl.useProgram(program);
      gl.uniform4f(uniforms.camera,aspect,focal/w,focus,1/range);
      gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(data,start,count*56),gl.STATIC_DRAW);
      return {count,aspect};
    },
    draw(x,y,points) {
      const pixels = Math.round(canvas.clientWidth * devicePixelRatio);
      const w = Math.min(2880, pixels < 750 ? pixels * 2 : pixels);
      if (!w || !count) return;
      const h = Math.round(w / aspect);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0,0,w,h);
        if (linear) allocate(w,h);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,points || !linear ? null : target);
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.uniform1f(uniforms.width,w);
      const distance = points ? .105 : .039;
      gl.uniform2f(uniforms.motion,x*distance,y*distance/aspect);
      gl.uniform1f(uniforms.zoom,1.05);
      gl.uniform1i(uniforms.points,points ? 1 : 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS,0,count);
      if (!points && linear) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.disable(gl.BLEND);
        gl.useProgram(resolve);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
    },
    clear() {
      gl.bufferData(gl.ARRAY_BUFFER,0,gl.STATIC_DRAW);
      if (linear) allocate(1,1);
      count = 0;
      canvas.width = canvas.height = 1;
    }
  };
}
