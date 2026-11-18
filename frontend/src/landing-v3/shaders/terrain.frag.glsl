precision highp float;

in float vHeight;
in vec3 vNormal;
in vec3 vViewPos;

uniform vec3 uVoid;
uniform vec3 uVoid3;
uniform vec3 uPrimary;
uniform vec3 uAccent;
uniform vec3 uAccent2;
uniform vec2 uResolution;
uniform float uDim;       // 0 = full colour, 1 = void (driven by scroll)
uniform float uVignette;  // strength of the left-side darkening
uniform float uContour;   // contour line opacity
uniform float uTime;

out vec4 fragColor;

#include noise

void main() {
  // Height to 0..1, colour ramp void-3 -> primary -> accent at the peaks.
  float h = clamp(vHeight * 0.85 + 0.5, 0.0, 1.0);
  vec3 col = mix(uVoid3 * 0.8, uPrimary, smoothstep(0.38, 0.78, h));
  col = mix(col, uAccent2, smoothstep(0.62, 0.86, h) * 0.22);
  col = mix(col, uAccent, smoothstep(0.84, 1.0, h) * 0.85);

  // Fresnel rim: grazing slopes catch the light.
  vec3 V = normalize(-vViewPos);
  float fres = pow(1.0 - max(dot(normalize(vNormal), V), 0.0), 3.0);
  col += uAccent * fres * 0.18 * (0.4 + h);

  // Thin topographic contour lines, anti-aliased with screen derivatives.
  float levels = vHeight * 16.0;
  float d = abs(fract(levels - 0.5) - 0.5) / max(fwidth(levels), 1e-4);
  float line = 1.0 - clamp(d, 0.0, 1.0);
  col = mix(col, uAccent, line * uContour * (0.25 + 0.75 * h));

  float fog = smoothstep(3.5, 13.0, length(vViewPos));
  col = mix(col, uVoid, fog);

  vec2 s = gl_FragCoord.xy / uResolution;
  float vig = smoothstep(0.05, 0.7, s.x);
  col = mix(uVoid, col, mix(1.0, vig, uVignette));
  col = mix(col, uVoid, smoothstep(0.62, 1.0, s.y) * 0.9);
  col = mix(col, uVoid, clamp(uDim, 0.0, 1.0));

  col += (ign(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0 * 2.0;
  fragColor = vec4(col, 1.0);
}
