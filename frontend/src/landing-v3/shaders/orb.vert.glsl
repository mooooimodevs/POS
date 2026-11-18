precision highp float;

in vec3 position;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform mat3 normalMatrix;
uniform float uTime;
uniform float uPulse;   // 0..1, decays after each testimonial change

out vec3 vNormal;
out vec3 vViewPos;
out float vNoise;

#include noise

float field(vec3 p) {
  return snoise(p * 1.35 + vec3(0.0, uTime * 0.11, uTime * 0.07)) * 0.6
       + snoise(p * 2.9 - vec3(uTime * 0.05)) * 0.25;
}

vec3 displaced(vec3 n, float breath, float amp) {
  return n * (1.0 + breath + field(n) * amp);
}

void main() {
  vec3 n0 = normalize(position);
  float breath = sin(uTime * 0.7) * 0.018;
  float amp = 0.075 + uPulse * 0.06;
  vec3 p = displaced(n0, breath, amp);

  // Normal from two neighbouring samples on the tangent plane.
  vec3 t = normalize(cross(n0, abs(n0.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(n0, t);
  float e = 0.04;
  vec3 pt = displaced(normalize(n0 + t * e), breath, amp);
  vec3 pb = displaced(normalize(n0 + b * e), breath, amp);
  vec3 n = normalize(cross(pt - p, pb - p));
  if (dot(n, n0) < 0.0) n = -n;

  vNoise = field(n0);
  vNormal = normalize(normalMatrix * n);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vViewPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
