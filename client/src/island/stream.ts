import * as T from 'three'

// Reuse each streamed land mesh, flattening it to sea level in the vertex
// shader. At bends, confluences and tile boundaries there is only one surface.
export function waterMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying vec3 p;
      void main() {
        p=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,0.,position.z,1.);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec3 p;
      void main(){
        float x=p.x,z=p.z,d=-p.y;
        if(d<0.) discard;
        float tide=sin(3.*x+1.9*z+time*1.6)+sin(4.6*z-1.4*x-time*1.8);
        float wave=sin(8.*z+sin(5.*x+z)*1.6+time)+sin(18.*z-4.*x-time*2.)+sin(3.*z+9.*x+time*.81);
        float crest=d+.031*tide+.014*wave;
        float surf=1.-smoothstep(.016,.067,abs(crest-.096));
        float wash=1.-smoothstep(.012,.05,abs(crest-.22+.025*sin(time*2.-z)));
        float sparkle=smoothstep(2.46,2.91,wave);
        vec3 color=mix(vec3(.29,.90,.74),vec3(.009,.44,.64),smoothstep(.02,.94,d+.038*tide));
        color=mix(color,vec3(.013,.24,.55),smoothstep(.68,1.75,d+.09*tide));
        color=mix(color,vec3(.94,1.,.99),clamp(.82*surf+.26*wash+.9*sparkle+.034*wave+.016*tide,0.,1.));
        gl_FragColor=vec4(color,clamp(.62+.35*smoothstep(0.,1.2,d)+.29*surf+.22*sparkle,0.,1.));
        #include <colorspace_fragment>
      }`,
  })
}
