precision highp float;

in vec3 position;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform mat3 normalMatrix;
uniform float uTime;
uniform float uAmp;

out float vHeight;
out vec3 vNormal;
out vec3 vViewPos;

#include noise

float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  // Four octaves with a soft gain: rolling hills, not jagged peaks.
  for (int i = 0; i < 4; i++) {
    s += a * snoise(p);
    p = p * 1.97 + vec2(1.7, 9.2);
    a *= 0.42;
  }
  return s;
}

float terrain(vec2 p) {
  // Very slow drift: roughly one noise unit every 40 seconds.
  return fbm(p * 0.3 + vec2(uTime * 0.01, uTime * 0.02));
}

void main() {
  vec3 p = position;
  float h = terrain(p.xy);
  float e = 0.03;
  float hx = terrain(p.xy + vec2(e, 0.0));
  float hy = terrain(p.xy + vec2(0.0, e));
  vec3 n = normalize(vec3(-(hx - h) * uAmp / e, -(hy - h) * uAmp / e, 1.0));

  p.z += h * uAmp;
  vHeight = h;
  vNormal = normalize(normalMatrix * n);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vViewPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
