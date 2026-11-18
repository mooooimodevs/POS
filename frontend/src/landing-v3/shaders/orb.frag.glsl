precision highp float;

in vec3 vNormal;
in vec3 vViewPos;
in float vNoise;

uniform vec3 uVoid2;
uniform vec3 uPrimary;
uniform vec3 uAccent;
uniform vec3 uAccent2;
uniform float uHue;     // eases toward a new value per active testimonial
uniform float uPulse;
uniform float uTime;

out vec4 fragColor;

#include noise

// Iridescent ramp primary -> accent-2 -> accent -> primary.
vec3 ramp(float t) {
  t = fract(t);
  vec3 a = mix(uPrimary, uAccent2, smoothstep(0.0, 0.34, t));
  a = mix(a, uAccent, smoothstep(0.33, 0.67, t));
  return mix(a, uPrimary, smoothstep(0.66, 1.0, t));
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(-vViewPos);
  float ndv = max(dot(N, V), 0.0);
  float fres = pow(1.0 - ndv, 2.2);

  vec3 iri = ramp(fres * 0.65 + vNoise * 0.18 + uHue);
  vec3 core = mix(uVoid2, uPrimary * 0.35, 0.5 + vNoise * 0.5);
  vec3 col = mix(core, iri, smoothstep(0.05, 0.95, fres));
  col += iri * pow(fres, 4.0) * (0.35 + uPulse * 0.6);

  float key = max(dot(N, normalize(vec3(-0.5, 0.7, 0.6))), 0.0);
  col += uAccent * pow(key, 12.0) * 0.18;

  col += (ign(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0 * 2.0;
  fragColor = vec4(col, 1.0);
}
