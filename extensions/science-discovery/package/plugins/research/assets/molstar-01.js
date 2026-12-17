"use strict";(self.webpackChunksd_mol=self.webpackChunksd_mol||[]).push([[91],{1537:((De,ue,r)=>{r.d(ue,{w:()=>e});const e=`
precision highp float;
precision highp sampler2D;

uniform sampler2D tShaded;
uniform sampler2D tColor;
uniform sampler2D tNormal;
uniform sampler2D tTransparentColor;
uniform sampler2D tSsaoDepth;
uniform sampler2D tSsaoDepthTransparent;
uniform sampler2D tDepthOpaque;
uniform sampler2D tDepthTransparent;
uniform sampler2D tOutlines;
uniform sampler2D tBloom;
uniform vec2 uTexSize;

uniform float uNear;
uniform float uFar;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uFogColor;
uniform vec3 uOutlineColor;
uniform vec3 uOcclusionColor;
uniform bool uTransparentBackground;

uniform float uDenoiseThreshold;

#include common

float getViewZ(const in float depth) {
    #if dOrthographic == 1
        return orthographicDepthToViewZ(depth, uNear, uFar);
    #else
        return perspectiveDepthToViewZ(depth, uNear, uFar);
    #endif
}

float getDepthOpaque(const in vec2 coords) {
    #ifdef depthTextureSupport
        return texture2D(tDepthOpaque, coords).r;
    #else
        return unpackRGBAToDepth(texture2D(tDepthOpaque, coords));
    #endif
}

float getDepthTransparent(const in vec2 coords) {
    #if defined(dTransparentOutline) || defined(dOcclusionEnable) || defined(dBloomEnable)
        return unpackRGBAToDepthWithAlpha(texture2D(tDepthTransparent, coords)).x;
    #else
        return 1.0;
    #endif
}

bool isBackground(const in float depth) {
    // (2^24 - 1) / 2^24, max of 24-bit packed depth; also passes raw fp32.
    return depth >= 0.99999994;
}

float getSsao(vec2 coords) {
    float rawSsao = unpackRGToUnitInterval(texture2D(tSsaoDepth, coords).xy);
    if (rawSsao > 0.999) {
        return 1.0;
    } else if (rawSsao > 0.001) {
        return rawSsao;
    }
    // treat values close to 0.0 as errors and return no occlusion
    return 1.0;
}

float getSsaoTransparent(vec2 coords) {
    float rawSsao = unpackRGToUnitInterval(texture2D(tSsaoDepthTransparent, coords).xy);
    if (rawSsao > 0.999) {
        return 1.0;
    } else if (rawSsao > 0.001) {
        return rawSsao;
    }
    // treat values close to 0.0 as errors and return no occlusion
    return 1.0;
}

//

// TODO: investigate
// https://interplayoflight.wordpress.com/2022/03/26/raytraced-global-illumination-denoising/

//

#define INV_SQRT_OF_2PI 0.39894228040143267793994605993439  // 1.0/SQRT_OF_2PI
#define INV_PI 0.31830988618379067153776752674503

// https://github.com/BrutPitt/glslSmartDeNoise
//
//  smartDeNoise - parameters
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
//
//  sampler2D tex     - sampler image / texture
//  vec2 uv           - actual fragment coord
//  float sigma  >  0 - sigma Standard Deviation
//  float kSigma >= 0 - sigma coefficient
//      kSigma * sigma  -->  radius of the circular kernel
//  float threshold   - edge sharpening threshold

float NormalWeightStrength = 6.0;

vec4 smartDeNoise(sampler2D tex, vec2 uv) {
    float sigma = 3.0;
    float kSigma = 2.0;
    float threshold = uDenoiseThreshold;

    vec4 centrPx = texture2D(tex, uv);
    if (threshold == 0.0) return centrPx;

    float invSigmaQx2 = 0.5 / (sigma * sigma);      // 1.0 / (sigma^2 * 2.0)
    float invSigmaQx2PI = INV_PI * invSigmaQx2;    // 1.0 / (sqrt(PI) * sigma)

    float invThresholdSqx2 = 0.5 / (threshold * threshold);     // 1.0 / (sigma^2 * 2.0)
    float invThresholdSqrt2PI = INV_SQRT_OF_2PI / threshold;   // 1.0 / (sqrt(2*PI) * sigma)

    float zBuff = 0.0;
    vec4 aBuff = vec4(0.0);

    vec3 normal = texture2D(tNormal, uv).xyz;

    for (int x = -6; x <= 6; ++x) {
        for (int y = -6; y <= 6; ++y) {
            vec2 d = vec2(float(x), float(y));

            float blurFactor = exp(-dot(d , d) * invSigmaQx2) * invSigmaQx2PI;
            vec2 uvSample = uv + d / uTexSize;

            vec3 normalSample = texture2D(tNormal, uvSample).xyz;
            float normalW = saturate(dot(normal, normalSample));
            normalW = pow(normalW, NormalWeightStrength);
            blurFactor *= normalW;

            vec4 walkPx = texture2D(tex, uvSample);

            vec4 dC = walkPx - centrPx;
            float deltaFactor = exp(-dot(dC, dC) * invThresholdSqx2) * invThresholdSqrt2PI * blurFactor;

            zBuff += deltaFactor;
            aBuff += deltaFactor * walkPx;
        }
    }

    if (zBuff <= EPSILON) {
        return centrPx;
    }

    return aBuff / zBuff;
}

int squaredOutlineScale = dOutlineScale * dOutlineScale;
void getOutline(const in vec2 coords, out bool hasOpaque, out bool hasTransparent, out float opaqueDepth, out float transparentDepth, out float alpha) {
    vec2 invTexSize = 1.0 / uTexSize;
    
    hasOpaque = false;
    hasTransparent = false;
    opaqueDepth = 1.0;
    transparentDepth = 1.0;
    alpha = 0.0;
    for (int y = -dOutlineScale; y <= dOutlineScale; y++) {
        for (int x = -dOutlineScale; x <= dOutlineScale; x++) {
            if (x * x + y * y > squaredOutlineScale) {
                continue;
            }

            vec2 sampleCoords = coords + vec2(float(x), float(y)) * invTexSize;

            vec4 sampleOutlineCombined = texture2D(tOutlines, sampleCoords);
            float sampleOpaqueDepth = unpackRGToUnitInterval(sampleOutlineCombined.gb);
            float sampleTransparentDepth = sampleOutlineCombined.a;
            vec2 sampleFlagWithAlpha = unpack2x4(sampleOutlineCombined.r);

            float sampleFlag = sampleFlagWithAlpha.x;
            float sampleAlpha = clamp(sampleFlagWithAlpha.y * 0.5, 0.01, 1.0);
            
            if ((sampleFlag > 0.20 && sampleFlag < 0.30) || (sampleFlag > 0.70 && sampleFlag < 0.80)) { // transparent || both
                if (sampleOpaqueDepth < opaqueDepth) {
                    hasOpaque = true;
                    opaqueDepth = sampleOpaqueDepth;
                }
            }
            
            if ((((sampleFlag > 0.45 && sampleFlag < 0.55) || (sampleFlag > 0.70 && sampleFlag < 0.80))) && sampleTransparentDepth < transparentDepth) { // transparent || both
                hasTransparent = true;
                transparentDepth = sampleTransparentDepth;
                alpha = sampleAlpha;
            }
        }
    }
}

void main() {
    vec2 coords = gl_FragCoord.xy / uTexSize;

    #ifdef dDenoise
        vec4 color = smartDeNoise(tColor, coords);
    #else
        vec4 color = texture2D(tColor, coords);
    #endif

    float opaqueDepth = getDepthOpaque(coords);
    float backgroundViewZ = 2.0 * uFar;
    float opaqueSelfViewZ = isBackground(opaqueDepth) ? backgroundViewZ : getViewZ(opaqueDepth);
    float fogFactor = smoothstep(uFogNear, uFogFar, abs(opaqueSelfViewZ));
    float fogAlpha = 1.0 - fogFactor;

    float transparentDepth = 1.0;
    #ifdef dBlendTransparency
        bool blendTransparency = true;
        vec4 transparentColor = texture2D(tTransparentColor, coords);

        transparentDepth = getDepthTransparent(coords);
    #endif

    float alpha = 1.0;
    if (!uTransparentBackground) {
        // mix opaque objects with background color
        color.rgb = mix(color.rgb, uFogColor, fogFactor);
    } else {
        // pre-multiplied alpha expected for transparent background
        alpha = fogAlpha;
        color.rgb *= fogAlpha;
    }

    #if defined(dOcclusionEnable)
        if (!isBackground(opaqueDepth)) {
            float occlusionFactor = getSsao(coords);

            if (!uTransparentBackground) {
                color.rgb = mix(mix(uOcclusionColor, uFogColor, fogFactor), color.rgb, occlusionFactor);
            } else {
                color.rgb = mix(uOcclusionColor * (1.0 - fogFactor), color.rgb, occlusionFactor);
            }
        }
        #ifdef dBlendTransparency
            if (!isBackground(transparentDepth)) {
                float viewDist = abs(getViewZ(transparentDepth));
                float fogFactor = smoothstep(uFogNear, uFogFar, viewDist);
                float occlusionFactor = getSsaoTransparent(coords);
                transparentColor.rgb = mix(uOcclusionColor * (1.0 - fogFactor), transparentColor.rgb, occlusionFactor);
            }
        #endif
    #endif

    #ifdef dOutlineEnable
        bool hasOpaque;
        bool hasTransparent;
        float outlineOpaqueDepth;
        float outlineTransparentDepth;
        float outlineAlpha;
        getOutline(coords, hasOpaque, hasTransparent, outlineOpaqueDepth, outlineTransparentDepth, outlineAlpha);

        if (hasOpaque) {
            float viewDist = abs(getViewZ(outlineOpaqueDepth));
            float fogFactor = smoothstep(uFogNear, uFogFar, viewDist);
            if (!uTransparentBackground) {                    
                color.rgb = mix(uOutlineColor, uFogColor, fogFactor);
            } else {
                alpha = 1.0 - fogFactor;
                color.rgb = mix(uOutlineColor, vec3(0.0), fogFactor);
            }
        }  

        #ifdef dBlendTransparency            
            if (hasTransparent) {
                if (hasOpaque && outlineOpaqueDepth < outlineTransparentDepth) {
                    blendTransparency = false;
                } else {
                    float finalOutlineAlpha = clamp(outlineAlpha * 2.0, 0.0, 1.0);
                    float viewDist = abs(getViewZ(outlineTransparentDepth));
                    float fogFactor = smoothstep(uFogNear, uFogFar, viewDist);
                    float finalAlpha = max(transparentColor.a, finalOutlineAlpha * (1.0 - fogFactor));
                    transparentColor.a = finalAlpha;
                    transparentColor.rgb = uOutlineColor * finalAlpha;
                }
            }
        #endif
    #endif

    #ifdef dBlendTransparency
        if (blendTransparency) {
            if (transparentColor.a != 0.0) {
                // blending
                color = transparentColor + color * (1.0 - transparentColor.a);
                alpha = transparentColor.a + alpha * (1.0 - transparentColor.a);
            }
        }
    #endif

    #ifdef dBloomEnable
        vec4 bloom = texture2D(tBloom, coords);
        // additive glow over geometry and background alike; alpha just covers the premultiplied rgb
        color.rgb += bloom.rgb;
        alpha = min(max(alpha, max(color.r, max(color.g, color.b))), 1.0);
    #endif

    gl_FragColor = vec4(color.rgb, alpha);
}
`}),1945:((De,ue,r)=>{r.d(ue,{lu:()=>V,ro:()=>P});var e=r(35427),i=r(18836),T=r(73003);const t=e.eB.create(0,0,-.5),M=e.eB.create(0,0,.5),d=(0,e.eB)(),_=(0,e.eB)(),x=(0,e.eB)(),C=(0,e.eB)();function j(v){const m=v.length/3,f=(m===3?1:m===4?2:m)+m,u=m===4?m*3+4:f*3,l=(0,i.nT)(f,u);for(let A=0;A<m;++A){const c=(A+1)%m;e.eB.set(d,v[A*3],v[A*3+1],-.5),e.eB.set(_,v[c*3],v[c*3+1],-.5),l.add(d,_,M)}if(m===3)e.eB.set(d,v[0],v[1],-.5),e.eB.set(_,v[3],v[4],-.5),e.eB.set(x,v[6],v[7],-.5),l.add(x,_,d);else if(m===4)e.eB.set(d,v[0],v[1],-.5),e.eB.set(_,v[3],v[4],-.5),e.eB.set(x,v[6],v[7],-.5),e.eB.set(C,v[9],v[10],-.5),l.addQuad(C,x,_,d);else for(let A=0;A<m;++A){const c=(A+1)%m;e.eB.set(d,v[A*3],v[A*3+1],-.5),e.eB.set(_,v[c*3],v[c*3+1],-.5),l.add(t,_,d)}return l.getPrimitive()}let E;function G(){return E||(E=j(polygon(3,!0))),E}let z;function P(){return z||(z=j((0,T.n)(8,!0))),z}let b;function V(){if(!b){const v=(0,T.n)(8,!0),m=new Float32Array(30);for(let f=0;f<8;++f)m[f*3]=v[f*3],m[f*3+1]=v[f*3+1],m[f*3+2]=-.5;m[24]=0,m[25]=0,m[26]=-.5,m[27]=0,m[28]=0,m[29]=.5;const g=[0,1,8,1,2,8,4,5,8,5,6,8,2,3,9,3,4,9,6,7,9,7,0,9];b=(0,i.m9)(m,g)}return b}function h(v){const m=v.length/3,g=[],f=[];let u=1;g.push(M[0],M[1],M[2]);for(let l=0;l<m;++l)g.push(v[l*3],v[l*3+1],-.5),f.push(0,u),u+=1;for(let l=0;l<m;++l){const A=(l+1)%m;f.push(l+1,A+1)}return{vertices:g,edges:f}}let y;function p(){return y||(y=h(polygon(8,!0))),y}}),3060:((De,ue,r)=>{r.d(ue,{Ax:()=>m,sL:()=>p,xg:()=>x});var e=r(72562),i=r(35427),T=r(84524),t=r(7305);const M=i.eB.fromArray,d=i.eB.transformMat4Offset;function _(f,u){f=Math.max(f,2);const l=Math.sqrt(f);let A=Math.ceil(l);A=A+(u-A%u)%u;const c=A>0?Math.ceil(f/A):0;return{width:A,height:c,length:A*c*u}}function x(f,u,l,A){const{length:c,width:D,height:F}=_(f,u);return A=A&&A.length>=c?A:new l(c),{array:A,width:D,height:F}}const C={scale:1,pixelated:!1,id:"molstar.debug.image",normalize:!1,useCanvas:!1,flipY:!1};function j(f,u={}){const{array:l,width:A,height:c}=f,D=l.length/(A*c),F=new Uint8ClampedArray(A*c*4),[a,B]=arrayMinMax(l);if(D===1){F.fill(255);for(let O=0;O<c;++O)for(let k=0;k<A;++k){const H=O*A+k;u.normalize?F[H*4+0]=(l[H]-a)/(B-a)*255:F[H*4+0]=l[H]*255}}else if(D===4)if(u.normalize)for(let O=0,k=A*c*4;O<k;O+=4)F[O]=(l[O]-a)/(B-a)*255,F[O+1]=(l[O+1]-a)/(B-a)*255,F[O+2]=(l[O+2]-a)/(B-a)*255,F[O+3]=255;else F.set(l);else if(D===3)for(let O=0,k=A*c;O<k;++O)F[O*4]=l[O*3],F[O*4+1]=l[O*3+1],F[O*4+2]=l[O*3+2],F[O*4+3]=255;else console.warn(`itemSize '${D}' not supported`);return P(new ImageData(F,A,c),u)}let E,G,z;function P(f,u={}){const l={...C,...u};if(z||(z=document.createElement("div"),z.style.position="absolute",z.style.bottom="0px",z.style.right="0px",z.style.border="solid orange",z.style.pointerEvents="none",u.flipY&&(z.style.transform="scaleY(-1)"),document.body.appendChild(z)),l.useCanvas){const A=document.getElementById(l.id),c=A||document.createElement("canvas");c.width=f.width,c.height=f.height;const D=c.getContext("2d");if(!D)throw new Error("Could not create canvas 2d context");D.putImageData(f,0,0),c.id=l.id,c.style.width=f.width*l.scale+"px",c.style.height=f.height*l.scale+"px",l.pixelated&&(c.style.imageRendering="pixelated"),c.style.position="relative",c.style.border="solid grey",c.style.pointerEvents="none",A||z.appendChild(c)}else{const A=E||document.createElement("canvas");E=A,A.width=f.width,A.height=f.height;const c=G||A.getContext("2d");if(G=c,!c)throw new Error("Could not create canvas 2d context");c.putImageData(f,0,0),A.toBlob(D=>{const F=URL.createObjectURL(D),a=document.getElementById(l.id),B=a||document.createElement("img");B.id=l.id,B.src=F,B.style.width=f.width*l.scale+"px",B.style.height=f.height*l.scale+"px",l.pixelated&&(B.style.imageRendering="pixelated"),B.style.position="relative",B.style.border="solid grey",B.style.pointerEvents="none",a||z.appendChild(B)},"image/png")}}const b=(0,i.eB)(),V=new T.Z("14"),h=new T.Z("98");function y(f){return f>1e5?V:h}function p(f,u,l){const A=l*3,c=y(u);c.reset();for(let F=0,a=u*3;F<a;F+=A)M(b,f,F),c.includePosition(b);c.finishedIncludeStep();for(let F=0,a=u*3;F<a;F+=A)M(b,f,F),c.radiusPosition(b);const D=c.getSphere();if(u<=14){const F=[];for(let a=0,B=u*3;a<B;a+=A)F.push(M((0,i.eB)(),f,a));e.f8.setExtrema(D,F)}return D}const v=(0,i.$I)();function m(f,u,l,A){if(l===1){i.$I.fromArray(v,u,A);const B=e.f8.clone(f);return i.$I.isIdentity(v)?B:e.f8.transform(B,B,v)}const c=y(l);c.reset();const{center:D,radius:F,extrema:a}=f;if(a&&l<=14){for(let B=0,O=l;B<O;++B)for(const k of a)d(b,k,u,0,0,B*16+A),c.includePosition(b);c.finishedIncludeStep();for(let B=0,O=l;B<O;++B)for(const k of a)d(b,k,u,0,0,B*16+A),c.radiusPosition(b)}else{for(let B=0,O=l;B<O;++B)d(b,D,u,0,0,B*16+A),c.includePositionRadius(b,F);c.finishedIncludeStep();for(let B=0,O=l;B<O;++B)d(b,D,u,0,0,B*16+A),c.radiusPositionRadius(b,F)}return c.getSphere()}function g(f,u,l,A,c=0,D=1){const F=p(f,u,D),a=m(F,l,A,0);return Sphere3D.expand(a,a,c),Sphere3D.expand(F,F,c),{boundingSphere:a,invariantBoundingSphere:F}}}),3911:((De,ue,r)=>{r.d(ue,{e:()=>e});const e=`
precision highp float;

attribute vec2 aPosition;
uniform vec2 uQuadScale;

void main(void) {
    vec2 position = aPosition * uQuadScale - vec2(1.0, 1.0) + uQuadScale;
    gl_Position = vec4(position, 0.0, 1.0);
}
`}),5437:((De,ue,r)=>{r.d(ue,{_:()=>oe});var e=r(93681),i=r(25715),T=r(81555),t=r(30229),M=r(78589),d=r(35427),_=r(58232),x=r(14299),C=r(3911);const j=`
precision highp float;
precision highp int;

#if __VERSION__ == 100
    precision highp sampler2D;
    uniform sampler2D tTexture;
#else
    precision highp isampler2D;
    uniform isampler2D tTexture;
#endif

void main(void) {
    #if __VERSION__ == 100
        gl_FragColor = texture2D(tTexture, vec2(0.5));
    #else
        gl_FragColor = ivec4(texture2D(tTexture, vec2(0.5)).r);
    #endif
}
`;var E=r(92313),G=r(23513);const z={..._.du,tTexture:(0,T.$G)("texture","rgba","float","nearest")},P="histopyramid-sum";function b(Y,ie){if(Y.namedComputeRenderables[P]){const n=Y.namedComputeRenderables[P].values;M.IQ.update(n.tTexture,ie),Y.namedComputeRenderables[P].update()}else Y.namedComputeRenderables[P]=V(Y,ie);return Y.namedComputeRenderables[P]}function V(Y,ie){const n={..._.OM,tTexture:M.IQ.create(ie)},N={...z},re=(0,t.NG)("sum",C.e,j,{},{0:"ivec4"}),le=(0,i.$h)(Y,"triangles",re,N,n);return(0,e._)(le,n)}function h(Y){const{gl:ie,state:n}=Y;n.disable(ie.CULL_FACE),n.disable(ie.BLEND),n.disable(ie.DEPTH_TEST),n.disable(ie.SCISSOR_TEST),n.depthMask(!1),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0)}const y=new Uint8Array(4),p=new Int32Array(4);function v(Y,ie){G.g$&&Y.timer.mark("getHistopyramidSum");const{gl:n,state:N,resources:re}=Y,le=b(Y,ie);Y.state.currentRenderItemId=-1,Y.namedFramebuffers[P]||(Y.namedFramebuffers[P]=re.framebuffer());const me=Y.namedFramebuffers[P];return Y.namedTextures[P]||(Y.namedTextures[P]=(0,E.C6)(n)?re.texture("image-int32","rgba","int","nearest"):re.texture("image-uint8","rgba","ubyte","nearest"),Y.namedTextures[P].define(1,1)),Y.namedTextures[P].attachFramebuffer(me,0),h(Y),N.viewport(0,0,1,1),le.render(),n.finish(),Y.readPixels(0,0,1,1,(0,E.C6)(n)?p:y),n.bindFramebuffer(n.FRAMEBUFFER,null),G.g$&&Y.timer.markEnd("getHistopyramidSum"),(0,E.C6)(n)?p[0]:(0,x.OK)(y[0],y[1],y[2])}var m=r(22646);const g=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tInputLevel;

// previous level used to evaluate the new level
#if __VERSION__ == 100
    uniform sampler2D tPreviousLevel;
#else
    precision highp isampler2D;
    uniform isampler2D tPreviousLevel;
#endif

// inverted size of the previous level texture.
uniform float uSize;
uniform float uTexSize;
uniform bool uFirst;

#include common

void main(void) {
    float k = 0.5 * uSize;
    vec2 position = floor((gl_FragCoord.xy / uTexSize) / uSize) * uSize;

    #if __VERSION__ == 100
        float a, b, c, d;

        if (uFirst) {
            a = texture2D(tInputLevel, position).r * 255.0;
            b = texture2D(tInputLevel, position + vec2(k, 0.0)).r * 255.0;
            c = texture2D(tInputLevel, position + vec2(0.0, k)).r * 255.0;
            d = texture2D(tInputLevel, position + vec2(k, k)).r * 255.0;
        } else {
            a = unpackRGBToInt(texture2D(tPreviousLevel, position).rgb);
            b = unpackRGBToInt(texture2D(tPreviousLevel, position + vec2(k, 0.0)).rgb);
            c = unpackRGBToInt(texture2D(tPreviousLevel, position + vec2(0.0, k)).rgb);
            d = unpackRGBToInt(texture2D(tPreviousLevel, position + vec2(k, k)).rgb);
        }
        gl_FragColor = vec4(packIntToRGB(a + b + c + d), 1.0);
    #else
        int a, b, c, d;

        if (uFirst) {
            a = int(texture2D(tInputLevel, position).r * 255.0);
            b = int(texture2D(tInputLevel, position + vec2(k, 0.0)).r * 255.0);
            c = int(texture2D(tInputLevel, position + vec2(0.0, k)).r * 255.0);
            d = int(texture2D(tInputLevel, position + vec2(k, k)).r * 255.0);
        } else {
            a = texture2D(tPreviousLevel, position).r;
            b = texture2D(tPreviousLevel, position + vec2(k, 0.0)).r;
            c = texture2D(tPreviousLevel, position + vec2(0.0, k)).r;
            d = texture2D(tPreviousLevel, position + vec2(k, k)).r;
        }
        gl_FragColor = ivec4(a + b + c + d);
    #endif
}
`,f={..._.du,tInputLevel:(0,T.$G)("texture","rgba","float","nearest"),tPreviousLevel:(0,T.$G)("texture","rgba","float","nearest"),uSize:(0,T.w5)("f"),uTexSize:(0,T.w5)("f"),uFirst:(0,T.w5)("b")},u="histogram-pyramid";function l(Y,ie,n){if(Y.namedComputeRenderables[u]){const N=Y.namedComputeRenderables[u].values;M.IQ.update(N.tInputLevel,ie),M.IQ.update(N.tPreviousLevel,n),Y.namedComputeRenderables[u].update()}else Y.namedComputeRenderables[u]=A(Y,ie,n);return Y.namedComputeRenderables[u]}function A(Y,ie,n){const N={..._.OM,tInputLevel:M.IQ.create(ie),tPreviousLevel:M.IQ.create(n),uSize:M.IQ.create(0),uTexSize:M.IQ.create(0),uFirst:M.IQ.create(!0)},re={...f},le=(0,t.NG)("reduction",C.e,g,{},{0:"ivec4"}),me=(0,i.$h)(Y,"triangles",le,re,N);return(0,e._)(me,N)}function c(Y,ie){const n=Math.pow(2,ie),N=`level${ie}`,re=Y.isWebGL2?a(N,Y,"image-int32","alpha","int","nearest"):a(N,Y,"image-uint8","rgba","ubyte","nearest");re.define(n,n);let le=B(N,Y);return le||(le=F(N,Y)),re.attachFramebuffer(le,0),{texture:re,framebuffer:le}}function D(Y){const{gl:ie,state:n}=Y;n.disable(ie.CULL_FACE),n.disable(ie.BLEND),n.disable(ie.DEPTH_TEST),n.enable(ie.SCISSOR_TEST),n.depthMask(!1),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0)}function F(Y,ie){const n=`${u}-${Y}`;return ie.namedFramebuffers[n]||(ie.namedFramebuffers[n]=ie.resources.framebuffer()),ie.namedFramebuffers[n]}function a(Y,ie,n,N,re,le){const me=`${u}-${Y}`;return ie.namedTextures[me]||(ie.namedTextures[me]=ie.resources.texture(n,N,re,le)),ie.namedTextures[me]}function B(Y,ie){const n=`${u}-${Y}`;return ie.namedFramebuffers[n]}function O(Y,ie,n,N){G.g$&&Y.timer.mark("createHistogramPyramid");const{gl:re,state:le}=Y,me=ie.getWidth(),Te=ie.getHeight();if(me!==Te||!(0,m.r6)(me))throw new Error("inputTexture must be of square power-of-two size");const Ie=Math.ceil(Math.log(me)/Math.log(2)),pe=Math.pow(2,Ie),ve=Math.pow(2,Ie),de=Math.pow(2,Ie-1),ge=Y.isWebGL2?a("pyramid",Y,"image-int32","alpha","int","nearest"):a("pyramid",Y,"image-uint8","rgba","ubyte","nearest");ge.define(ve,de);const ne=F("pyramid",Y);ge.attachFramebuffer(ne,0),le.viewport(0,0,ve,de),(0,E.C6)(re)?re.clearBufferiv(re.COLOR,0,[0,0,0,0]):re.clear(re.COLOR_BUFFER_BIT);const xe=[];for(let Pe=0;Pe<Ie;++Pe)xe.push(c(Y,Pe));const fe=l(Y,ie,xe[0].texture);le.currentRenderItemId=-1,D(Y);let he=0;for(let Pe=0;Pe<Ie;Pe++){const Be=Ie-1-Pe;xe[Be].framebuffer.bind();const Me=Math.pow(2,Be);M.IQ.update(fe.values.uSize,Math.pow(2,Pe+1)/pe),M.IQ.update(fe.values.uTexSize,Me),M.IQ.updateIfChanged(fe.values.uFirst,Pe===0),Pe>0&&(M.IQ.update(fe.values.tPreviousLevel,xe[Ie-Pe].texture),fe.update()),le.currentRenderItemId=-1,le.viewport(0,0,Me,Me),le.scissor(0,0,Me,Me),(0,E.C6)(re)?re.clearBufferiv(re.COLOR,0,[0,0,0,0]):re.clear(re.COLOR_BUFFER_BIT),le.scissor(0,0,N[0],N[1]),fe.render(),ge.bind(0),re.copyTexSubImage2D(re.TEXTURE_2D,0,he,0,0,0,Me,Me),ge.unbind(0),he+=Me}re.finish(),G.g$&&Y.timer.markEnd("createHistogramPyramid");const Ee=Math.max(1,v(Y,xe[0].texture)),Le=Math.ceil(Ee/Math.pow(2,Ie));return{pyramidTex:ge,count:Ee,height:Le,levels:Ie,scale:n}}var k=r(54270),H=r(3060);let I;function L(){if(I!==void 0)return I;I=(0,H.xg)(256,1,Uint8Array);const{array:Y}=I;for(let ie=0,n=k.sE.length;ie<n;++ie)Y[ie]=k.sE[ie].length/3;return I}let Q;function S(){if(Q!==void 0)return Q;Q=(0,H.xg)(4096,1,Uint8Array);const{array:Y}=Q;for(let ie=0,n=k.sE.length;ie<n;++ie)for(let N=0;N<16;++N)N<k.sE[ie].length?Y[ie*16+N]=k.sE[ie][N]:Y[ie*16+N]=255;return Q}const W=`
precision highp float;
precision highp int;
precision highp sampler2D;

#if __VERSION__ == 100
    uniform sampler2D tActiveVoxelsPyramid;
#else
    precision highp isampler2D;
    uniform isampler2D tActiveVoxelsPyramid;
#endif

uniform sampler2D tActiveVoxelsBase;
uniform sampler2D tVolumeData;
uniform sampler2D tTriIndices;

uniform float uIsoValue;
uniform float uLevels;
uniform float uSize;
uniform float uCount;
uniform bool uInvert;

uniform vec3 uGridDim;
uniform vec3 uGridTexDim;
uniform vec3 uGridDataDim;
uniform mat4 uGridTransform;
uniform mat3 uGridTransformAdjoint;

// scale to volume data coord
uniform vec2 uScale;

#include common

// cube corners (excluding origin)
const vec3 c1 = vec3(1., 0., 0.);
const vec3 c2 = vec3(1., 1., 0.);
const vec3 c3 = vec3(0., 1., 0.);
const vec3 c4 = vec3(0., 0., 1.);
const vec3 c5 = vec3(1., 0., 1.);
const vec3 c6 = vec3(1., 1., 1.);
const vec3 c7 = vec3(0., 1., 1.);

vec3 index3dFrom2d(vec2 coord) {
    vec2 gridTexPos = coord * uGridTexDim.xy;
    vec2 columnRow = ivec2Div(gridTexPos, uGridDim.xy);
    vec2 posXY = gridTexPos - columnRow * uGridDim.xy;
    float posZ = columnRow.y * intDiv(uGridTexDim.x, uGridDim.x) + columnRow.x;
    return vec3(posXY, posZ);
}

vec4 texture3dFrom2dNearest(sampler2D tex, vec3 pos, vec3 gridDim, vec2 texDim) {
    float zSlice = floor(pos.z * gridDim.z + 0.5); // round to nearest z-slice
    float column = intDiv(intMod(zSlice * gridDim.x, texDim.x), gridDim.x);
    float row = intDiv(zSlice * gridDim.x, texDim.x);
    vec2 coord = (vec2(column * gridDim.x, row * gridDim.y) + (pos.xy * gridDim.xy)) / (texDim / uScale);
    return texture2D(tex, coord + 0.5 / (texDim / uScale));
}

vec4 voxel(vec3 pos) {
    pos = min(max(vec3(0.0), pos), uGridDim - vec3(1.0));
    return texture3dFrom2dNearest(tVolumeData, pos / uGridDim, uGridDim, uGridTexDim.xy);
}

float voxelValuePadded(vec3 pos) {
    pos = min(max(vec3(0.0), pos), uGridDim - vec3(vec2(2.0), 1.0)); // remove xy padding
    vec4 v = texture3dFrom2dNearest(tVolumeData, pos / uGridDim, uGridDim, uGridTexDim.xy);
    #ifdef dValueChannel_red
        return v.r;
    #else
        return v.a;
    #endif
}

int idot2(const in ivec2 a, const in ivec2 b) {
    return a.x * b.x + a.y * b.y;
}

int idot4(const in ivec4 a, const in ivec4 b) {
    return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
}

#if __VERSION__ == 100
    int pyramidVoxel(vec2 pos) {
        return int(unpackRGBToInt(texture2D(tActiveVoxelsPyramid, pos / (vec2(1.0, 0.5) * uSize)).rgb));
    }
#else
    int pyramidVoxel(vec2 pos) {
        return texture2D(tActiveVoxelsPyramid, pos / (vec2(1.0, 0.5) * uSize)).r;
    }
#endif

vec4 baseVoxel(vec2 pos) {
    return texture2D(tActiveVoxelsBase, pos / uSize);
}

vec4 getGroup(const in vec3 p) {
    // note that we swap x and z because the texture is flipped around y
    #if defined(dAxisOrder_012)
        float group = p.z + p.y * uGridDataDim.z + p.x * uGridDataDim.z * uGridDataDim.y; // 210
    #elif defined(dAxisOrder_021)
        float group = p.y + p.z * uGridDataDim.y + p.x * uGridDataDim.y * uGridDataDim.z; // 120
    #elif defined(dAxisOrder_102)
        float group = p.z + p.x * uGridDataDim.z + p.y * uGridDataDim.z * uGridDataDim.x; // 201
    #elif defined(dAxisOrder_120)
        float group = p.x + p.z * uGridDataDim.x + p.y * uGridDataDim.x * uGridDataDim.z; // 021
    #elif defined(dAxisOrder_201)
        float group = p.y + p.x * uGridDataDim.y + p.z * uGridDataDim.y * uGridDataDim.x; // 102
    #elif defined(dAxisOrder_210)
        float group = p.x + p.y * uGridDataDim.x + p.z * uGridDataDim.x * uGridDataDim.y; // 012
    #endif
    return vec4(group > 16777215.5 ? vec3(1.0) : packIntToRGB(group), 1.0);
}

void main(void) {
    // get 1D index
    int vI = int(gl_FragCoord.x) + int(gl_FragCoord.y) * int(uSize);

    // ignore 1D indices outside of the grid
    if(vI >= int(uCount)) discard;

    ivec2 offset = ivec2(int(uSize) - 2, 0);

    int start = 0;
    ivec4 starts = ivec4(0);
    ivec4 ends = ivec4(0);
    int diff = 2;
    ivec4 m = ivec4(0);
    ivec2 position = ivec2(0);
    ivec4 vI4 = ivec4(vI);

    ivec2 relativePosition = ivec2(0);
    int end = 0;
    ivec2 pos1 = ivec2(0);
    ivec2 pos2 = ivec2(0);
    ivec2 pos3 = ivec2(0);
    ivec2 pos4 = ivec2(0);
    ivec3 vI3 = ivec3(vI);
    ivec3 mask = ivec3(0);

    // traverse the different levels of the pyramid
    for(int i = 1; i < 14; i++) {
        if(float(i) >= uLevels) break;

        offset.x -= diff;
        diff *= 2;
        relativePosition = position + offset;

        end = start + pyramidVoxel(vec2(relativePosition));
        pos1 = ivec2(relativePosition);
        starts.x = start;
        ends.x = end;
        pos2 = ivec2(relativePosition + ivec2(1, 0));
        starts.y = ends.x;
        ends.y = ends.x + pyramidVoxel(vec2(pos2));
        pos3 = relativePosition + ivec2(0, 1);
        starts.z = ends.y;
        ends.z = ends.y + pyramidVoxel(vec2(pos3));
        pos4 = relativePosition + ivec2(1, 1);
        starts.w = ends.z;
        mask = ivec3(greaterThanEqual(vI3, starts.rgb)) * ivec3(lessThan(vI3, ends.rgb));
        m = ivec4(mask, 1 - int(any(bvec3(mask))));

        relativePosition = m.x * pos1 + m.y * pos2 + m.z * pos3 + m.w * pos4;
        start = idot4(m, starts);
        position = 2 * (relativePosition - offset);
    }

    end = start + int(baseVoxel(vec2(position)).r * 255.0);
    pos1 = position;
    starts.x = start;
    ends.x = end;
    pos2 = position + ivec2(1, 0);
    starts.y = ends.x;
    ends.y = ends.x + int(baseVoxel(vec2(pos2)).r * 255.0);
    pos3 = position + ivec2(0, 1);
    starts.z = ends.y;
    ends.z = ends.y + int(baseVoxel(vec2(pos3)).r * 255.0);
    pos4 = position + ivec2(1, 1);
    starts.w = ends.z;
    mask = ivec3(greaterThanEqual(vI3, starts.rgb)) * ivec3(lessThan(vI3, ends.rgb));
    m = ivec4(mask, 1 - int(any(bvec3(mask))));
    position = m.x * pos1 + m.y * pos2 + m.z * pos3 + m.w * pos4;

    vec2 coord2d = (vec2(position) / uSize) / uScale;
    vec3 coord3d = floor(index3dFrom2d(coord2d) + 0.5);

    float edgeIndex = floor(baseVoxel(vec2(position)).a * 255.0 + 0.5);

    // current vertex for the up to 15 MC cases
    int currentVertex = vI - idot4(m, starts);

    // ensure winding-order is the same for negative and positive iso-levels
    if (uInvert) {
        int v = imod(currentVertex + 1, 3);
        if (v == 1) currentVertex += 2;
        else if (v == 0) currentVertex -= 2;
    }

    // get index into triIndices table
    int mcIndex = 16 * int(edgeIndex) + currentVertex;
    vec4 mcData = texture2D(tTriIndices, vec2(imod(mcIndex, 64), mcIndex / 64) / 64.);

    // bit mask to avoid conditionals (see comment below) for getting MC case corner
    vec4 m0 = vec4(floor(mcData.a * 255.0 + 0.5));

    // get edge value masks
    vec4 m1 = vec4(equal(m0, vec4(0., 1., 2., 3.)));
    vec4 m2 = vec4(equal(m0, vec4(4., 5., 6., 7.)));
    vec4 m3 = vec4(equal(m0, vec4(8., 9., 10., 11.)));

    // apply bit masks
    vec3 b0 = coord3d +
                m1.y * c1 +
                m1.z * c2 +
                m1.w * c3 +
                m2.x * c4 +
                m2.y * c5 +
                m2.z * c6 +
                m2.w * c7 +
                m3.y * c1 +
                m3.z * c2 +
                m3.w * c3;
    vec3 b1 = coord3d +
                m1.x * c1 +
                m1.y * c2 +
                m1.z * c3 +
                m2.x * c5 +
                m2.y * c6 +
                m2.z * c7 +
                m2.w * c4 +
                m3.x * c4 +
                m3.y * c5 +
                m3.z * c6 +
                m3.w * c7;

    // the conditionals that are avoided by above bitmasks
    // vec3 b0 = coord3d;
    // vec3 b1 = coord3d;
    // if (mcIndex == 0.0) {
    //     b1 += c1;
    // } else if (mcIndex == 1.0) {
    //     b0 += c1; b1 += c2;
    // } else if (mcIndex == 2.0) {
    //     b0 += c2; b1 += c3;
    // } else if (mcIndex == 3.0) {
    //     b0 += c3;
    // } else if (mcIndex == 4.0) {
    //     b0 += c4; b1 += c5;
    // } else if (mcIndex == 5.0) {
    //     b0 += c5; b1 += c6;
    // } else if (mcIndex == 6.0) {
    //     b0 += c6; b1 += c7;
    // } else if (mcIndex == 7.0) {
    //     b0 += c7; b1 += c4;
    // } else if (mcIndex == 8.0) {
    //     b1 += c4;
    // } else if (mcIndex == 9.0) {
    //     b0 += c1; b1 += c5;
    // } else if (mcIndex == 10.0) {
    //     b0 += c2; b1 += c6;
    // } else if (mcIndex == 11.0) {
    //     b0 += c3; b1 += c7;
    // }
    // b0 = floor(b0 + 0.5);
    // b1 = floor(b1 + 0.5);

    vec4 d0 = voxel(b0);
    vec4 d1 = voxel(b1);

    #ifdef dValueChannel_red
        float v0 = d0.r;
        float v1 = d1.r;
    #else
        float v0 = d0.a;
        float v1 = d1.a;
    #endif

    float t = (uIsoValue - v0) / (v0 - v1);
    gl_FragData[0].xyz = (uGridTransform * vec4(b0 + t * (b0 - b1), 1.0)).xyz;

    // group id
    #if __VERSION__ == 100 || defined(dConstantGroup)
        // webgl1 does not support 'flat' interpolation (i.e. no interpolation)
        // ensure a constant group id per triangle as needed
        #ifdef dPackedGroup
            gl_FragData[1] = vec4(voxel(coord3d).rgb, 1.0);
        #else
            gl_FragData[1] = getGroup(coord3d);
        #endif
    #else
        #ifdef dPackedGroup
            gl_FragData[1] = vec4(t < 0.5 ? d0.rgb : d1.rgb, 1.0);
        #else
            gl_FragData[1] = getGroup(t < 0.5 ? b0 : b1);
        #endif
    #endif

    // normals from gradients
    vec3 n0 = -normalize(vec3(
        voxelValuePadded(b0 - c1) - voxelValuePadded(b0 + c1),
        voxelValuePadded(b0 - c3) - voxelValuePadded(b0 + c3),
        voxelValuePadded(b0 - c4) - voxelValuePadded(b0 + c4)
    ));
    vec3 n1 = -normalize(vec3(
        voxelValuePadded(b1 - c1) - voxelValuePadded(b1 + c1),
        voxelValuePadded(b1 - c3) - voxelValuePadded(b1 + c3),
        voxelValuePadded(b1 - c4) - voxelValuePadded(b1 + c4)
    ));
    gl_FragData[2].xyz = -vec3(
        n0.x + t * (n0.x - n1.x),
        n0.y + t * (n0.y - n1.y),
        n0.z + t * (n0.z - n1.z)
    );

    // ensure normal-direction is the same for negative and positive iso-levels
    if (uInvert) {
        gl_FragData[2].xyz *= -1.0;
    }

    // apply normal matrix
    gl_FragData[2].xyz = uGridTransformAdjoint * gl_FragData[2].xyz;
}
`,X=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tTriCount;
uniform sampler2D tVolumeData;

uniform float uIsoValue;
uniform vec3 uGridDim;
uniform vec3 uGridTexDim;
uniform vec2 uScale;

#include common

// cube corners (excluding origin)
const vec3 c1 = vec3(1., 0., 0.);
const vec3 c2 = vec3(1., 1., 0.);
const vec3 c3 = vec3(0., 1., 0.);
const vec3 c4 = vec3(0., 0., 1.);
const vec3 c5 = vec3(1., 0., 1.);
const vec3 c6 = vec3(1., 1., 1.);
const vec3 c7 = vec3(0., 1., 1.);

vec3 index3dFrom2d(vec2 coord) {
    vec2 gridTexPos = coord * uGridTexDim.xy;
    vec2 columnRow = ivec2Div(gridTexPos, uGridDim.xy);
    vec2 posXY = gridTexPos - columnRow * uGridDim.xy;
    float posZ = columnRow.y * intDiv(uGridTexDim.x, uGridDim.x) + columnRow.x;
    return vec3(posXY, posZ);
}

vec4 texture3dFrom2dNearest(sampler2D tex, vec3 pos, vec3 gridDim, vec2 texDim) {
    float zSlice = floor(pos.z * gridDim.z + 0.5); // round to nearest z-slice
    float column = intDiv(intMod(zSlice * gridDim.x, texDim.x), gridDim.x);
    float row = intDiv(zSlice * gridDim.x, texDim.x);
    vec2 coord = (vec2(column * gridDim.x, row * gridDim.y) + (pos.xy * gridDim.xy)) / (texDim / uScale);
    return texture2D(tex, coord);
}

float voxelValue(vec3 pos) {
    pos = min(max(vec3(0.0), pos), uGridDim - vec3(1.0));
    vec4 v = texture3dFrom2dNearest(tVolumeData, pos / uGridDim, uGridDim, uGridTexDim.xy);
    #ifdef dValueChannel_red
        return v.r;
    #else
        return v.a;
    #endif
}

void main(void) {
    vec2 uv = gl_FragCoord.xy / uGridTexDim.xy;
    vec3 posXYZ = index3dFrom2d(uv);

    // get MC case as the sum of corners that are below the given iso level
    float c = step(voxelValue(posXYZ), uIsoValue)
        + 2. * step(voxelValue(posXYZ + c1), uIsoValue)
        + 4. * step(voxelValue(posXYZ + c2), uIsoValue)
        + 8. * step(voxelValue(posXYZ + c3), uIsoValue)
        + 16. * step(voxelValue(posXYZ + c4), uIsoValue)
        + 32. * step(voxelValue(posXYZ + c5), uIsoValue)
        + 64. * step(voxelValue(posXYZ + c6), uIsoValue)
        + 128. * step(voxelValue(posXYZ + c7), uIsoValue);
    c *= step(c, 254.);

    // handle out of bounds positions
    posXYZ += 1.0;
    posXYZ.xy += 1.0; // pixel padding (usually ok even if the texture has no padding)
    if (posXYZ.x >= uGridDim.x || posXYZ.y >= uGridDim.y || posXYZ.z >= uGridDim.z)
        c = 0.0;

    // get total triangles to generate for calculated MC case from triCount texture
    float totalTrianglesToGenerate = texture2D(tTriCount, vec2(intMod(c, 16.), floor(c / 16.)) / 16.).a;
    gl_FragColor = vec4(vec3(totalTrianglesToGenerate * 3.0), c / 255.0);
}
`,w={..._.du,tTriCount:(0,T.$G)("image-uint8","alpha","ubyte","nearest"),tVolumeData:(0,T.$G)("texture","rgba","ubyte","nearest"),dValueChannel:(0,T.$F)("string",["red","alpha"]),uIsoValue:(0,T.w5)("f"),uGridDim:(0,T.w5)("v3"),uGridTexDim:(0,T.w5)("v3"),uScale:(0,T.w5)("v2")},Z="active-voxels";function R(Y,ie){return(0,E.C6)(Y.gl)&&ie.format===Y.gl.RED?"red":"alpha"}function K(Y,ie,n,N,re,le){if(Y.namedComputeRenderables[Z]){const me=Y.namedComputeRenderables[Z].values;M.IQ.update(me.uQuadScale,le),M.IQ.update(me.tVolumeData,ie),M.IQ.update(me.dValueChannel,R(Y,ie)),M.IQ.updateIfChanged(me.uIsoValue,re),M.IQ.update(me.uGridDim,n),M.IQ.update(me.uGridTexDim,N),M.IQ.update(me.uScale,le),Y.namedComputeRenderables[Z].update()}else Y.namedComputeRenderables[Z]=o(Y,ie,n,N,re,le);return Y.namedComputeRenderables[Z]}function o(Y,ie,n,N,re,le){const me={..._.OM,tTriCount:M.IQ.create(L()),uQuadScale:M.IQ.create(le),tVolumeData:M.IQ.create(ie),dValueChannel:M.IQ.create(R(Y,ie)),uIsoValue:M.IQ.create(re),uGridDim:M.IQ.create(n),uGridTexDim:M.IQ.create(N),uScale:M.IQ.create(le)},Te={...w},Ie=(0,t.NG)("active-voxels",C.e,X),pe=(0,i.$h)(Y,"triangles",Ie,Te,me);return(0,e._)(pe,me)}function s(Y){const{gl:ie,state:n}=Y;n.disable(ie.CULL_FACE),n.disable(ie.BLEND),n.disable(ie.DEPTH_TEST),n.enable(ie.SCISSOR_TEST),n.depthMask(!1),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0)}function se(Y,ie,n,N,re,le){G.g$&&Y.timer.mark("calcActiveVoxels");const{gl:me,state:Te,resources:Ie}=Y,pe=ie.getWidth(),ve=ie.getHeight();Y.namedFramebuffers[Z]||(Y.namedFramebuffers[Z]=Ie.framebuffer());const de=Y.namedFramebuffers[Z];de.bind(),Y.namedTextures[Z]||(Y.namedTextures[Z]=Ie.texture("image-uint8","rgba","ubyte","nearest"));const ge=Y.namedTextures[Z];ge.define(pe,ve);const ne=K(Y,ie,n,N,re,le);return Y.state.currentRenderItemId=-1,ge.attachFramebuffer(de,0),s(Y),Te.viewport(0,0,pe,ve),Te.scissor(0,0,pe,ve),me.clear(me.COLOR_BUFFER_BIT),Te.scissor(0,0,N[0],N[1]),ne.render(),me.finish(),G.g$&&Y.timer.markEnd("calcActiveVoxels"),ge}const ce={..._.du,tTriIndices:(0,T.$G)("image-uint8","alpha","ubyte","nearest"),tActiveVoxelsPyramid:(0,T.$G)("texture","rgba","float","nearest"),tActiveVoxelsBase:(0,T.$G)("texture","rgba","float","nearest"),tVolumeData:(0,T.$G)("texture","rgba","ubyte","nearest"),dValueChannel:(0,T.$F)("string",["red","alpha"]),uIsoValue:(0,T.w5)("f"),uSize:(0,T.w5)("f"),uLevels:(0,T.w5)("f"),uCount:(0,T.w5)("f"),uInvert:(0,T.w5)("b"),uGridDim:(0,T.w5)("v3"),uGridTexDim:(0,T.w5)("v3"),uGridDataDim:(0,T.w5)("v3"),uGridTransform:(0,T.w5)("m4"),uGridTransformAdjoint:(0,T.w5)("m3"),uScale:(0,T.w5)("v2"),dPackedGroup:(0,T.$F)("boolean"),dAxisOrder:(0,T.$F)("string",["012","021","102","120","201","210"]),dConstantGroup:(0,T.$F)("boolean")},$="isosurface";function U(Y,ie){return(0,E.C6)(Y.gl)&&ie.format===Y.gl.RED?"red":"alpha"}function q(Y,ie,n,N,re,le,me,Te,Ie,pe,ve,de,ge,ne,xe,fe){if(Y.namedComputeRenderables[$]){const he=Y.namedComputeRenderables[$].values;M.IQ.update(he.tActiveVoxelsPyramid,ie),M.IQ.update(he.tActiveVoxelsBase,n),M.IQ.update(he.tVolumeData,N),M.IQ.update(he.dValueChannel,U(Y,N)),M.IQ.updateIfChanged(he.uIsoValue,Ie),M.IQ.updateIfChanged(he.uSize,Math.pow(2,pe)),M.IQ.updateIfChanged(he.uLevels,pe),M.IQ.updateIfChanged(he.uCount,de),M.IQ.updateIfChanged(he.uInvert,ge),M.IQ.update(he.uGridDim,re),M.IQ.update(he.uGridTexDim,le),M.IQ.update(he.uGridDataDim,me),M.IQ.update(he.uGridTransform,Te),M.IQ.update(he.uGridTransformAdjoint,d.U.adjointFromMat4((0,d.U)(),Te)),M.IQ.update(he.uScale,ve),M.IQ.updateIfChanged(he.dPackedGroup,ne),M.IQ.updateIfChanged(he.dAxisOrder,xe.join("")),M.IQ.updateIfChanged(he.dConstantGroup,fe),Y.namedComputeRenderables[$].update()}else Y.namedComputeRenderables[$]=ee(Y,ie,n,N,re,le,me,Te,Ie,pe,ve,de,ge,ne,xe,fe);return Y.namedComputeRenderables[$]}function ee(Y,ie,n,N,re,le,me,Te,Ie,pe,ve,de,ge,ne,xe,fe){const he={..._.OM,tTriIndices:M.IQ.create(S()),tActiveVoxelsPyramid:M.IQ.create(ie),tActiveVoxelsBase:M.IQ.create(n),tVolumeData:M.IQ.create(N),dValueChannel:M.IQ.create(U(Y,N)),uIsoValue:M.IQ.create(Ie),uSize:M.IQ.create(Math.pow(2,pe)),uLevels:M.IQ.create(pe),uCount:M.IQ.create(de),uInvert:M.IQ.create(ge),uGridDim:M.IQ.create(re),uGridTexDim:M.IQ.create(le),uGridDataDim:M.IQ.create(me),uGridTransform:M.IQ.create(Te),uGridTransformAdjoint:M.IQ.create(d.U.adjointFromMat4((0,d.U)(),Te)),uScale:M.IQ.create(ve),dPackedGroup:M.IQ.create(ne),dAxisOrder:M.IQ.create(xe.join("")),dConstantGroup:M.IQ.create(fe)},Ee={...ce},Le=(0,t.NG)("isosurface",C.e,W,{drawBuffers:"required"}),Pe=(0,i.$h)(Y,"triangles",Le,Ee,he);return(0,e._)(Pe,he)}function ae(Y){const{gl:ie,state:n}=Y;n.disable(ie.CULL_FACE),n.disable(ie.BLEND),n.disable(ie.DEPTH_TEST),n.disable(ie.SCISSOR_TEST),n.depthMask(!1),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0)}function J(Y,ie,n,N,re,le,me,Te,Ie,pe,ve,de,ge,ne,xe,fe){const{drawBuffers:he}=Y.extensions;if(!he)throw new Error("need WebGL draw buffers");G.g$&&Y.timer.mark("createIsosurfaceBuffers");const{gl:Ee,state:Le,resources:Pe,extensions:Be}=Y,{pyramidTex:Ge,height:Me,levels:ze,scale:Ue,count:We}=N,Qe=Ge.getWidth();Y.namedFramebuffers[$]||(Y.namedFramebuffers[$]=Pe.framebuffer());const Ne=Y.namedFramebuffers[$];(0,E.C6)(Ee)?(ne||(ne=Pe.texture("image-float32","rgba","float","nearest")),xe||(xe=Pe.texture("image-uint8","rgba","ubyte","nearest")),fe||(fe=Be.colorBufferHalfFloat&&Be.textureHalfFloat?Pe.texture("image-float16","rgba","fp16","nearest"):Pe.texture("image-float32","rgba","float","nearest"))):(ne||(ne=Pe.texture("image-float32","rgba","float","nearest")),xe||(xe=Pe.texture("image-float32","rgba","float","nearest")),fe||(fe=Pe.texture("image-float32","rgba","float","nearest"))),ne.define(Qe,Me),xe.define(Qe,Me),fe.define(Qe,Me),ne.attachFramebuffer(Ne,0),xe.attachFramebuffer(Ne,1),fe.attachFramebuffer(Ne,2);const te=q(Y,Ge,ie,n,re,le,me,Te,Ie,ze,Ue,We,pe,ve,de,ge);return Y.state.currentRenderItemId=-1,Ne.bind(),he.drawBuffers([he.COLOR_ATTACHMENT0,he.COLOR_ATTACHMENT1,he.COLOR_ATTACHMENT2]),ae(Y),Le.viewport(0,0,Qe,Me),Ee.clear(Ee.COLOR_BUFFER_BIT),te.render(),Ee.finish(),G.g$&&Y.timer.markEnd("createIsosurfaceBuffers"),{vertexTexture:ne,groupTexture:xe,normalTexture:fe,vertexCount:We}}function oe(Y,ie,n,N,re,le,me,Te,Ie,pe,ve,de,ge,ne,xe){G.g$&&Y.timer.mark("extractIsosurface");const fe=se(Y,ie,n,N,Te,le),he=O(Y,fe,le,N),Ee=J(Y,fe,ie,he,n,N,re,me,Te,Ie,pe,ve,de,ge,ne,xe);return G.g$&&Y.timer.markEnd("extractIsosurface"),Ee}}),7297:((De,ue,r)=>{r.d(ue,{h:()=>C});var e=r(68947),i=r(18975),T=r(35427);const t=(0,T.eB)(),M=(0,T.eB)(),d=(0,T.eB)(),_=e.Gm.add,x=e.Gm.add3;var C;(function(E){function G(z=2048,P=1024,b){const V=e.Gm.create(Float32Array,1,P,b?b.groupBuffer.ref.value:z),h=e.Gm.create(Float32Array,3,P,b?b.startBuffer.ref.value:z),y=e.Gm.create(Float32Array,3,P,b?b.endBuffer.ref.value:z),p=e.Gm.create(Float32Array,1,P,b?b.scaleBuffer.ref.value:z),v=e.Gm.create(Float32Array,1,P,b?b.capBuffer.ref.value:z),m=e.Gm.create(Float32Array,1,P,b?b.colorModeBuffer.ref.value:z),g=(u,l,A,c,D,F,a,B,O,k,H)=>{for(let I=0;I<6;++I)x(h,u,l,A),x(y,c,D,F),_(V,H),_(p,a),_(v,(B?1:0)+(O?2:0)),_(m,k)},f=(u,l,A,c,D,F,a,B,O)=>{const k=T.eB.distance(u,l),H=A%2!==0,I=Math.floor((A+1)/2),L=k/(A+.5);let Q=2;T.eB.setMagnitude(d,T.eB.sub(d,l,u),L),T.eB.copy(t,u);for(let S=0;S<I;++S)T.eB.add(t,t,d),H&&S===I-1?(T.eB.copy(M,l),a||(F=!1)):T.eB.add(M,t,d),B&&(Q=T.eB.distance(u,M)/(k*2)),g(t[0],t[1],t[2],M[0],M[1],M[2],c,D,F,Q,O),T.eB.add(t,t,d)};return{add:g,addFixedCountDashes:f,addFixedLengthDashes:(u,l,A,c,D,F,a,B)=>{const O=T.eB.distance(u,l);f(u,l,O/A,c,D,F,!0,a,B)},getCylinders:()=>{const u=V.elementCount/6,l=e.Gm.compact(V,!0),A=e.Gm.compact(h,!0),c=e.Gm.compact(y,!0),D=e.Gm.compact(p,!0),F=e.Gm.compact(v,!0),a=e.Gm.compact(m,!0),B=b&&u<=b.cylinderCount?b.mappingBuffer.ref.value:new Float32Array(u*18),O=b&&u<=b.cylinderCount?b.indexBuffer.ref.value:new Uint32Array(u*12);return(!b||u>b.cylinderCount)&&j(u,B,O),i.S.create(B,O,l,A,c,D,F,a,u,b)}}}E.create=G})(C||(C={}));function j(E,G,z){for(let P=0;P<E;++P){const b=P*18;G[b]=-1,G[b+1]=1,G[b+2]=-1,G[b+3]=-1,G[b+4]=-1,G[b+5]=-1,G[b+6]=1,G[b+7]=1,G[b+8]=-1,G[b+9]=1,G[b+10]=1,G[b+11]=1,G[b+12]=1,G[b+13]=-1,G[b+14]=-1,G[b+15]=1,G[b+16]=-1,G[b+17]=1}for(let P=0;P<E;++P){const b=P*6,V=P*12;z[V]=b,z[V+1]=b+1,z[V+2]=b+2,z[V+3]=b+1,z[V+4]=b+4,z[V+5]=b+2,z[V+6]=b+2,z[V+7]=b+4,z[V+8]=b+3,z[V+9]=b+4,z[V+10]=b+5,z[V+11]=b+3}}}),8219:((De,ue,r)=>{r.d(ue,{r:()=>e});const e=`
precision highp float;

uniform sampler2D tDpoitFrontColor;
uniform vec2 uTexSize;

void main() {
    vec2 coords = gl_FragCoord.xy / uTexSize;
    gl_FragColor = texture2D(tDpoitFrontColor, coords);
}
`}),8420:((De,ue,r)=>{r.d(ue,{o:()=>F,R2:()=>a,Q0:()=>D});var e=r(49574),i=r(93681),T=r(25715),t=r(81555),M=r(30229),d=r(78589);const _={...t.DQ,aPosition:(0,t.Yz)("float32",3,0),elements:(0,t.Xs)("uint32"),uBboxMin:(0,t.w5)("v3"),uBboxMax:(0,t.w5)("v3"),uBboxSize:(0,t.w5)("v3"),uMaxSteps:(0,t.w5)("i"),uStepScale:(0,t.w5)("f"),uJumpLength:(0,t.w5)("f"),uTransform:(0,t.w5)("m4"),uGridDim:(0,t.w5)("v3"),tTransferTex:(0,t.$G)("image-uint8","alpha","ubyte","linear"),uTransferScale:(0,t.w5)("f","material"),dGridTexType:(0,t.$F)("string",["2d","3d"]),uGridTexDim:(0,t.w5)("v3"),tGridTex:(0,t.$G)("texture","rgba","ubyte","linear"),uGridStats:(0,t.w5)("v4"),uCellDim:(0,t.w5)("v3"),uCartnToUnit:(0,t.w5)("m4"),uUnitToCartn:(0,t.w5)("m4"),dPackedGroup:(0,t.$F)("boolean"),dAxisOrder:(0,t.$F)("string",["012","021","102","120","201","210"]),dIgnoreLight:(0,t.$F)("boolean"),dCelShaded:(0,t.$F)("boolean"),dXrayShaded:(0,t.$F)("string",["off","on","inverted"]),meta:(0,t.Xb)("unknown")};function x(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,..._};B.isWebGL2||(S.uMaxSteps=(0,t.$F)("number"));const W={...k,uObjectId:d.IQ.create(O),dLightCount:d.IQ.create(Q.dLightCount),dColorMarker:d.IQ.create(Q.dColorMarker)},X=M.m5,w=(0,T.vC)(B,"triangles",X,S,W,I,L);return(0,i.R)(w,W,H)}const C={...t.DQ,aGroup:(0,t.Yz)("float32",1,0),aPosition:(0,t.Yz)("float32",3,0),aNormal:(0,t.Yz)("float32",3,0),elements:(0,t.Xs)("uint32"),dVaryingGroup:(0,t.$F)("boolean"),dFlatShaded:(0,t.$F)("boolean"),uDoubleSided:(0,t.w5)("b","material"),dFlipSided:(0,t.$F)("boolean"),dIgnoreLight:(0,t.$F)("boolean"),dCelShaded:(0,t.$F)("boolean"),dXrayShaded:(0,t.$F)("string",["off","on","inverted"]),dTransparentBackfaces:(0,t.$F)("string",["off","on","opaque"]),uBumpFrequency:(0,t.w5)("f","material"),uBumpAmplitude:(0,t.w5)("f","material"),meta:(0,t.Xb)("unknown"),...t.Ie,...t.oc};function j(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,...C},W={...k,uObjectId:d.IQ.create(O),dLightCount:d.IQ.create(Q.dLightCount),dColorMarker:d.IQ.create(Q.dColorMarker)},X=M.uO,w=(0,T.vC)(B,"triangles",X,S,W,I,L);return(0,i.R)(w,W,H)}const E={...t.DQ,...t.Hw,aGroup:(0,t.Yz)("float32",1,0),aPosition:(0,t.Yz)("float32",3,0),dPointSizeAttenuation:(0,t.$F)("boolean"),dPointStyle:(0,t.$F)("string",["square","circle","fuzzy"]),...t.oc};function G(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,...E},W={...k,uObjectId:d.IQ.create(O),dLightCount:d.IQ.create(Q.dLightCount),dColorMarker:d.IQ.create(Q.dColorMarker)},X=M.g2,w=(0,T.vC)(B,"points",X,S,W,I,L);return(0,i.R)(w,W,H)}const z={...t.DQ,...t.Hw,aGroup:(0,t.Yz)("float32",1,0),aMapping:(0,t.Yz)("float32",2,0),aStart:(0,t.Yz)("float32",3,0),aEnd:(0,t.Yz)("float32",3,0),elements:(0,t.Xs)("uint32"),dLineSizeAttenuation:(0,t.$F)("boolean"),uDoubleSided:(0,t.w5)("b","material"),dFlipSided:(0,t.$F)("boolean"),stripCount:(0,t.Xb)("number"),stripOffsets:(0,t.Xb)("uint32"),...t.oc};function P(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,...z},W={...k,uObjectId:d.IQ.create(O),dLightCount:d.IQ.create(Q.dLightCount),dColorMarker:d.IQ.create(Q.dColorMarker)},X=M.wv,w=(0,T.vC)(B,"triangles",X,S,W,I,L);return(0,i.R)(w,W,H)}const b={...t.DQ,...t.Hw,uTexDim:(0,t.w5)("v2"),tPositionGroup:(0,t.$G)("image-float32","rgba","float","nearest"),padding:(0,t.Xb)("number"),uDoubleSided:(0,t.w5)("b","material"),dIgnoreLight:(0,t.$F)("boolean"),dCelShaded:(0,t.$F)("boolean"),dXrayShaded:(0,t.$F)("string",["off","on","inverted"]),dTransparentBackfaces:(0,t.$F)("string",["off","on","opaque"]),dSolidInterior:(0,t.$F)("boolean"),dClipPrimitive:(0,t.$F)("boolean"),dApproximate:(0,t.$F)("boolean"),uAlphaThickness:(0,t.w5)("f"),uBumpFrequency:(0,t.w5)("f","material"),uBumpAmplitude:(0,t.w5)("f","material"),lodLevels:(0,t.Xb)("unknown"),centerBuffer:(0,t.Xb)("float32"),groupBuffer:(0,t.Xb)("float32"),...t.Ie,...t.oc};function V(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,...b},W={...k,uObjectId:d.IQ.create(O),dLightCount:d.IQ.create(Q.dLightCount),dColorMarker:d.IQ.create(Q.dColorMarker)},X=M.n5,w=(0,T.vC)(B,"triangles",X,S,W,I,L);return(0,i.R)(w,W,H)}const h={...t.DQ,...t.Hw,aGroup:(0,t.Yz)("float32",1,0),aPosition:(0,t.Yz)("float32",3,0),aMapping:(0,t.Yz)("float32",2,0),aDepth:(0,t.Yz)("float32",1,0),elements:(0,t.Xs)("uint32"),aTexCoord:(0,t.Yz)("float32",2,0),tFont:(0,t.$G)("image-uint8","alpha","ubyte","linear"),padding:(0,t.Xb)("number"),uBorderWidth:(0,t.w5)("f","material"),uBorderColor:(0,t.w5)("v3","material"),uOffsetX:(0,t.w5)("f","material"),uOffsetY:(0,t.w5)("f","material"),uOffsetZ:(0,t.w5)("f","material"),uBackgroundColor:(0,t.w5)("v3","material"),uBackgroundOpacity:(0,t.w5)("f","material")};function y(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,...h},W={...k,uObjectId:d.IQ.create(O),dLightCount:d.IQ.create(Q.dLightCount),dColorMarker:d.IQ.create(Q.dColorMarker)},X=M.G7,w=(0,T.vC)(B,"triangles",X,S,W,I,L);return(0,i.R)(w,W,H)}const p={...t.DQ,uGeoTexDim:(0,t.w5)("v2","buffered"),tPosition:(0,t.$G)("texture","rgb","float","nearest"),tGroup:(0,t.$G)("texture","alpha","float","nearest"),tNormal:(0,t.$G)("texture","rgb","float","nearest"),dVaryingGroup:(0,t.$F)("boolean"),dFlatShaded:(0,t.$F)("boolean"),uDoubleSided:(0,t.w5)("b","material"),dFlipSided:(0,t.$F)("boolean"),dIgnoreLight:(0,t.$F)("boolean"),dCelShaded:(0,t.$F)("boolean"),dXrayShaded:(0,t.$F)("string",["off","on","inverted"]),dTransparentBackfaces:(0,t.$F)("string",["off","on","opaque"]),uBumpFrequency:(0,t.w5)("f","material"),uBumpAmplitude:(0,t.w5)("f","material"),meta:(0,t.Xb)("unknown"),...t.Ie,...t.oc};function v(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,...p},W={...k,uObjectId:d.IQ.create(O),dLightCount:d.IQ.create(Q.dLightCount),dColorMarker:d.IQ.create(Q.dColorMarker)},X=M.uO,w=(0,T.vC)(B,"triangles",X,S,W,I,L);return(0,i.R)(w,W,H)}var m=r(99548);const g={...t.DQ,aGroup:(0,t.Yz)("float32",1,0),aPosition:(0,t.Yz)("float32",3,0),aUv:(0,t.Yz)("float32",2,0),elements:(0,t.Xs)("uint32"),uImageTexDim:(0,t.w5)("v2"),tImageTex:(0,t.$G)("image-uint8","rgba","ubyte","nearest"),tGroupTex:(0,t.$G)("image-uint8","rgba","ubyte","nearest"),tValueTex:(0,t.$G)("image-float32","alpha","float","linear"),uTrimType:(0,t.w5)("i"),uTrimCenter:(0,t.w5)("v3"),uTrimRotation:(0,t.w5)("q"),uTrimScale:(0,t.w5)("v3"),uTrimTransform:(0,t.w5)("m4"),uIsoLevel:(0,t.w5)("f"),dInterpolation:(0,t.$F)("string",["nearest","catmulrom","mitchell","bspline"])};function f(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,...g},W={...k,uObjectId:m.IQ.create(O),dLightCount:m.IQ.create(Q.dLightCount),dColorMarker:m.IQ.create(Q.dColorMarker)},X=M.u3,w=(0,T.vC)(B,"triangles",X,S,W,I,L);return(0,i.R)(w,W,H)}const u={...t.DQ,...t.Hw,aGroup:(0,t.Yz)("float32",1,0),aStart:(0,t.Yz)("float32",3,0),aEnd:(0,t.Yz)("float32",3,0),aMapping:(0,t.Yz)("float32",3,0),aScale:(0,t.Yz)("float32",1,0),aCap:(0,t.Yz)("float32",1,0),aColorMode:(0,t.Yz)("float32",1,0),elements:(0,t.Xs)("uint32"),padding:(0,t.Xb)("number"),uDoubleSided:(0,t.w5)("b","material"),dIgnoreLight:(0,t.$F)("boolean"),dCelShaded:(0,t.$F)("boolean"),dXrayShaded:(0,t.$F)("string",["off","on","inverted"]),dTransparentBackfaces:(0,t.$F)("string",["off","on","opaque"]),dSolidInterior:(0,t.$F)("boolean"),uBumpFrequency:(0,t.w5)("f","material"),uBumpAmplitude:(0,t.w5)("f","material"),dDualColor:(0,t.$F)("boolean"),...t.Ie,...t.oc};function l(B,O,k,H,I,L,Q){const S={...t.X9,...t.YU,...t.Y2,...t.rG,...u},W={...k,uObjectId:d.IQ.create(O),dLightCount:d.IQ.create(Q.dLightCount),dColorMarker:d.IQ.create(Q.dColorMarker)},X=M.UT,w=(0,T.vC)(B,"triangles",X,S,W,I,L);return(0,i.R)(w,W,H)}var A=r(23144);const c=(0,e.q)(0,2147483647),D=(0,e.q)(0,2147483647);function F(B,O,k,H){return{id:c(),type:B,values:O,state:k,materialId:H}}function a(B,O,k,H){switch(O.type){case"mesh":return j(B,O.id,O.values,O.state,O.materialId,k,H);case"points":return G(B,O.id,O.values,O.state,O.materialId,k,H);case"spheres":return V(B,O.id,O.values,O.state,O.materialId,k,H);case"cylinders":return l(B,O.id,O.values,O.state,O.materialId,k,H);case"text":return y(B,O.id,O.values,O.state,O.materialId,k,H);case"lines":return P(B,O.id,O.values,O.state,O.materialId,k,H);case"direct-volume":return x(B,O.id,O.values,O.state,O.materialId,k,H);case"image":return f(B,O.id,O.values,O.state,O.materialId,k,H);case"texture-mesh":return v(B,O.id,O.values,O.state,O.materialId,k,H)}(0,A.dr)(O.type)}}),8497:((De,ue,r)=>{r.d(ue,{$G:()=>d,EN:()=>x,HB:()=>t,eO:()=>M});var e=r(99548),i=r(35427),T=r(3060);function t(C,j,E,G){return C.fill(G,j,E),!0}function M(C,j,E){C.fill(0,j,E)}function d(C,j,E){const G=(0,T.xg)(Math.max(1,C),1,Uint8Array,E&&E.tClipping.ref.value.array);return E?(e.IQ.update(E.tClipping,G),e.IQ.update(E.uClippingTexDim,i.ZY.create(G.width,G.height)),e.IQ.updateIfChanged(E.dClipping,C>0),e.IQ.updateIfChanged(E.dClippingType,j),E):{tClipping:e.IQ.create(G),uClippingTexDim:e.IQ.create(i.ZY.create(G.width,G.height)),dClipping:e.IQ.create(C>0),dClippingType:e.IQ.create(j)}}const _={array:new Uint8Array(1),width:1,height:1};function x(C){return C?(e.IQ.update(C.tClipping,_),e.IQ.update(C.uClippingTexDim,i.ZY.create(1,1)),e.IQ.updateIfChanged(C.dClipping,!1),C):{tClipping:e.IQ.create(_),uClippingTexDim:e.IQ.create(i.ZY.create(1,1)),dClipping:e.IQ.create(!1),dClippingType:e.IQ.create("groupInstance")}}}),9754:((De,ue,r)=>{r.d(ue,{O:()=>e});const e=`
precision highp float;

uniform sampler2D tWboitA;
uniform sampler2D tWboitB;
uniform vec2 uTexSize;

void main() {
    vec2 coords = gl_FragCoord.xy / uTexSize;

    vec4 accum = texture2D(tWboitA, coords);
    float r = 1.0 - accum.a;

    accum.a = texture2D(tWboitB, coords).r;
    // divisor needs to allow very small values for nice fading
    gl_FragColor = vec4(accum.rgb / clamp(accum.a, 0.00000001, 50000.0), r);
}
`}),10171:((De,ue,r)=>{r.d(ue,{h:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tWeights;
uniform sampler2D tColor;
uniform vec2 uTexSizeInv;

varying vec2 vUv;
varying vec4 vOffset[2];

vec4 SMAANeighborhoodBlendingPS(vec2 texCoord, vec4 offset[2], sampler2D colorTex, sampler2D blendTex) {
    // Fetch the blending weights for current pixel:
    vec4 a;
    a.xz = texture2D(blendTex, texCoord).xz;
    a.y = texture2D(blendTex, offset[1].zw).g;
    a.w = texture2D(blendTex, offset[1].xy).a;

    // Is there any blending weight with a value greater than 0.0?
    if (dot(a, vec4(1.0, 1.0, 1.0, 1.0)) < 1e-5) {
        return texture2D(colorTex, texCoord, 0.0);
    } else {
        // Up to 4 lines can be crossing a pixel (one through each edge). We
        // favor blending by choosing the line with the maximum weight for each
        // direction:
        vec2 offset;
        offset.x = a.a > a.b ? a.a : -a.b; // left vs. right
        offset.y = a.g > a.r ? -a.g : a.r; // top vs. bottom // WebGL port note: Changed signs

        // Then we go in the direction that has the maximum weight:
        if (abs(offset.x) > abs(offset.y)) { // horizontal vs. vertical
            offset.y = 0.0;
        } else {
            offset.x = 0.0;
        }

        // Fetch the opposite color and lerp by hand:
        vec4 C = texture2D(colorTex, texCoord, 0.0);
        texCoord += sign(offset) * uTexSizeInv;
        vec4 Cop = texture2D(colorTex, texCoord, 0.0);
        float s = abs(offset.x) > abs(offset.y) ? abs(offset.x) : abs(offset.y);

        // WebGL port note: Added gamma correction
        C.xyz = pow(C.xyz, vec3(2.2));
        Cop.xyz = pow(Cop.xyz, vec3(2.2));
        vec4 mixed = mix(C, Cop, s);
        mixed.xyz = pow(mixed.xyz, vec3(1.0 / 2.2));

        return mixed;
    }
}

void main() {
    gl_FragColor = SMAANeighborhoodBlendingPS(vUv, vOffset, tColor, tWeights);
}
`}),10269:((De,ue,r)=>{r.d(ue,{CY:()=>G,ES:()=>E,Zk:()=>j,l1:()=>x});var e=r(78589),i=r(35427),T=r(7305),t=r(33419);const M=(0,i.U)(),d=(0,i.$I)();function _(z,P){for(let b=0;b<P;b++)if(i.U.fromMat4(M,i.$I.fromArray(d,z,b*16)),i.U.determinant(M)<0)return!0;return!1}function x(z,P,b,V,h,y){const p=_(z,P);if(y){e.IQ.update(y.matrix,y.matrix.ref.value);const v=y.transform.ref.value.length>=P*16?y.transform.ref.value:new Float32Array(P*16);v.set(z),e.IQ.update(y.transform,v),e.IQ.updateIfChanged(y.uInstanceCount,P),e.IQ.updateIfChanged(y.instanceCount,P);const m=y.aTransform.ref.value.length>=P*16?y.aTransform.ref.value:new Float32Array(P*16);e.IQ.update(y.aTransform,m);const g=y.extraTransform.ref.value.length>=P*16?y.extraTransform.ref.value:new Float32Array(P*16);e.IQ.update(y.extraTransform,g),e.IQ.updateIfChanged(y.hasExtraTransform,!1);const f=y.aInstance.ref.value.length>=P?y.aInstance.ref.value:new Float32Array(P);e.IQ.update(y.aInstance,(0,T.WE)(f,P)),e.IQ.update(y.hasReflection,p)}else y={aTransform:e.IQ.create(new Float32Array(P*16)),matrix:e.IQ.create(i.$I.identity()),transform:e.IQ.create(new Float32Array(z)),extraTransform:e.IQ.create(new Float32Array(P*16)),hasExtraTransform:e.IQ.create(!1),uInstanceCount:e.IQ.create(P),instanceCount:e.IQ.create(P),aInstance:e.IQ.create((0,T.WE)(new Float32Array(P))),hasReflection:e.IQ.create(p),instanceGrid:e.IQ.create((0,t.v)())};return G(y,b,V,h),y}const C=new Float32Array(16);i.$I.toArray(i.$I.identity(),C,0);function j(z){return x(new Float32Array(C),1,void 0,0,0,z)}function E(z,P){for(let b=0;b<P;b++)z.set(C,b*16);return z}function G(z,P,b,V){const h=z.aTransform.ref.value,y=z.aInstance.ref.value,p=z.instanceCount.ref.value,v=z.matrix.ref.value,m=z.transform.ref.value,g=z.extraTransform.ref.value,f=z.hasExtraTransform.ref.value,u=i.$I.isIdentity(v);if(!f&&u)for(let l=0,A=p*16;l<A;l++)h[l]=m[l];else if(!f&&!u)for(let l=0;l<p;l++){const A=l*16;i.$I.mulOffset(h,v,m,A,0,A)}else if(f&&u)for(let l=0;l<p;l++){const A=l*16;i.$I.mulOffset(h,g,m,A,A,A)}else for(let l=0;l<p;l++){const A=l*16;i.$I.mulOffset(h,g,m,A,A,A),i.$I.mulOffset(h,v,h,A,0,A)}for(let l=0;l<p;l++)y[l]=l;if(P&&p>0){const l=(0,t.X)({instanceCount:p,instance:y,transform:h,invariantBoundingSphere:P},b,V);e.IQ.update(z.instanceGrid,l),e.IQ.update(z.aInstance,l.cellInstance),e.IQ.update(z.aTransform,l.cellTransform)}else e.IQ.update(z.aInstance,y),e.IQ.update(z.aTransform,h)}}),10937:((De,ue,r)=>{r.d(ue,{N:()=>M});var e=r(68947),i=r(79143);const T=e.Gm.add3,t=e.Gm.add;var M;(function(d){function _(x=2048,C=1024,j){const E=e.Gm.create(Float32Array,3,C,j?j.centerBuffer.ref.value:x),G=e.Gm.create(Float32Array,1,C,j?j.groupBuffer.ref.value:x);return{add:(z,P,b,V)=>{T(E,z,P,b),t(G,V)},getPoints:()=>{const z=e.Gm.compact(E,!0),P=e.Gm.compact(G,!0);return i.O.create(z,P,E.elementCount,j)}}}d.create=_})(M||(M={}))}),11109:((De,ue,r)=>{r.d(ue,{L3:()=>i,b0:()=>M,so:()=>T});var e=r(35427);function i(d,_){return{vertices:d,edges:_}}function T(d){return{vertices:new Float32Array(d.vertices),edges:new Uint32Array(d.edges)}}const t=e.eB.zero();function M(d,_){const{vertices:x}=d;for(let C=0,j=x.length;C<j;C+=3)e.eB.transformMat4(t,e.eB.fromArray(t,x,C),_),e.eB.toArray(t,x,C);return d}}),12528:((De,ue,r)=>{r.d(ue,{My:()=>E,SM:()=>p,VH:()=>m,jg:()=>h,r7:()=>b,uo:()=>z});var e=r(35427),i=r(18836),T=r(73003);const t=(0,e.eB)(),M=(0,e.eB)(),d=(0,e.eB)(),_=(0,e.eB)(),x=(0,e.eB)(),C=(0,e.eB)(),j={height:1,topCap:!0,bottomCap:!0};function E(F,a){const B=F.length/3;if(B<3)throw new Error("need at least 3 points to build a prism");const{height:O,topCap:k,bottomCap:H}={...j,...a};let I=B*2,L=B*4;const Q=(k?1:0)+(H?1:0);B===3?(I+=Q,L+=Q*3):B===4?(I+=Q*2,L+=Q*4):(I+=Q*B,L+=Q*B*3);const S=(0,i.nT)(I,L),W=O*.5;e.eB.set(t,0,0,-W),e.eB.set(M,0,0,W);for(let X=0;X<B;++X){const w=(X+1)%B;e.eB.set(d,F[X*3],F[X*3+1],-W),e.eB.set(_,F[w*3],F[w*3+1],-W),e.eB.set(x,F[w*3],F[w*3+1],W),e.eB.set(C,F[X*3],F[X*3+1],W),S.addQuad(d,_,x,C)}if(B===3)k&&(e.eB.set(d,F[0],F[1],-W),e.eB.set(_,F[3],F[4],-W),e.eB.set(x,F[6],F[7],-W),S.add(x,_,d)),H&&(e.eB.set(d,F[0],F[1],W),e.eB.set(_,F[3],F[4],W),e.eB.set(x,F[6],F[7],W),S.add(d,_,x));else if(B===4)k&&(e.eB.set(d,F[0],F[1],-W),e.eB.set(_,F[3],F[4],-W),e.eB.set(x,F[6],F[7],-W),e.eB.set(C,F[9],F[10],-W),S.addQuad(C,x,_,d)),H&&(e.eB.set(d,F[0],F[1],W),e.eB.set(_,F[3],F[4],W),e.eB.set(x,F[6],F[7],W),e.eB.set(C,F[9],F[10],W),S.addQuad(d,_,x,C));else for(let X=0;X<B;++X){const w=(X+1)%B;k&&(e.eB.set(d,F[X*3],F[X*3+1],-W),e.eB.set(_,F[w*3],F[w*3+1],-W),S.add(t,_,d)),H&&(e.eB.set(d,F[X*3],F[X*3+1],W),e.eB.set(_,F[w*3],F[w*3+1],W),S.add(d,_,M))}return S.getPrimitive()}let G;function z(){return G||(G=E((0,T.n)(4,!1))),G}let P;function b(){return P||(P=E((0,T.n)(5,!1))),P}let V;function h(){return V||(V=E((0,T.n)(6,!1))),V}let y;function p(){return y||(y=E((0,T.n)(6,!0))),y}let v;function m(){return v||(v=E((0,T.n)(7,!1))),v}function g(F,a=1){const B=F.length/3,O=[],k=[],H=a*.5;let I=0;for(let L=0;L<B;++L)O.push(F[L*3],F[L*3+1],-H,F[L*3],F[L*3+1],H),k.push(I,I+1),I+=2;for(let L=0;L<B;++L){const Q=(L+1)%B;k.push(L*2,Q*2,L*2+1,Q*2+1)}return{vertices:O,edges:k}}let f;function u(){return f||(f=g(polygon(4,!1))),f}let l;function A(){return l||(l=g(polygon(5,!1))),l}let c;function D(){return c||(c=g(polygon(6,!1))),c}}),13046:((De,ue,r)=>{r.d(ue,{Gn:()=>E,J9:()=>j,ag:()=>d,u_:()=>_});var e=r(61459),i=r(91472),T=r(88169),t=r(1209),M=r(99548);function d(){return t.t.Group({color:t.t.Color(i.Q1.fromRgb(76,76,76)),colorStrength:t.t.Numeric(1,{min:0,max:1,step:.01}),substance:T.i.getParam(),substanceStrength:t.t.Numeric(1,{min:0,max:1,step:.01})})}function _(G,z){return G.color===z.color&&G.colorStrength===z.colorStrength&&T.i.areEqual(G.substance,z.substance)&&G.substanceStrength===z.substanceStrength}function x(G,z){return i.Q1.toArrayNormalized(G.color,z,0),z[3]=G.colorStrength,z}function C(G,z){return T.i.toArrayNormalized(G.substance,z,0),z[3]=G.substanceStrength,z}function j(G){return{uInteriorColor:M.IQ.create(x(G,(0,e.Z)())),uInteriorSubstance:M.IQ.create(C(G,(0,e.Z)()))}}function E(G,z){M.IQ.update(G.uInteriorColor,x(z,G.uInteriorColor.ref.value)),M.IQ.update(G.uInteriorSubstance,C(z,G.uInteriorSubstance.ref.value))}}),13514:((De,ue,r)=>{r.d(ue,{Z:()=>h});var e=r(8420),i=r(31995),T=r(57770),t;(function(y){function p(){return{view:i.$.identity(),position:T.e.create(0,0,0),direction:T.e.create(0,0,-1),up:T.e.create(0,1,0)}}y.create=p})(t||(t={}));var M=r(23060),d=r(35968);class _{constructor(){this.removeList=(0,d.w)(),this.removeMap=new Map,this.addList=(0,d.w)(),this.addMap=new Map}get isEmpty(){return this.removeList.count===0&&this.addList.count===0}get size(){return this.removeMap.size+this.addMap.size}add(p){if(this.removeMap.has(p)){const m=this.removeMap.get(p);this.removeMap.delete(p),this.removeList.remove(m)}if(this.addMap.has(p))return;const v=this.addList.addLast(p);this.addMap.set(p,v)}remove(p){if(this.addMap.has(p)){const m=this.addMap.get(p);this.addMap.delete(p),this.addList.remove(m)}if(this.removeMap.has(p))return;const v=this.removeList.addLast(p);this.removeMap.set(p,v)}tryGetRemove(){const p=this.removeList.removeFirst();return p&&this.removeMap.delete(p),p}tryGetAdd(){const p=this.addList.removeFirst();return p&&this.addMap.delete(p),p}}var x=r(99066),C=r(7305),j=r(84524),E=r(68947),G=r(67875),z=r(99548);const P=new j.Z("98");function b(y,p,v){P.reset();for(let m=0,g=y.length;m<g;++m){if(v&&!y[m].state.visible||!y[m].values.drawCount.ref.value)continue;const f=y[m].values.boundingSphere.ref.value;f.radius&&P.includeSphere(f)}P.finishedIncludeStep();for(let m=0,g=y.length;m<g;++m){if(v&&!y[m].state.visible||!y[m].values.drawCount.ref.value)continue;const f=y[m].values.boundingSphere.ref.value;f.radius&&P.radiusSphere(f)}return P.getSphere(p)}function V(y,p){const v=y.getProgram("color").id,m=p.getProgram("color").id,g=y.materialId,f=p.materialId;return v!==m?v-m:g!==f?g-f:y.id-p.id}var h;(function(y){function p(v,m="blended",g={dColorMarker:!0,dLightCount:1}){const f=new Map,u=[],l=(0,M.f)(),A=(0,M.f)(),c=[],D=[];let F=!0,a=!0,B=!0,O=!0,k=!0,H=!0,I=!0,L=!0,Q=!0,S=0,W=0,X=0,w=0,Z=0,R=!1,K=!1;const o=t.create(),{view:s,position:se,direction:ce,up:$}=o;function U(pe){if(f.has(pe))console.warn(`RenderObject with id '${pe.id}' already present`);else{const ve=(0,e.R2)(v,pe,m,g);u.push(ve),pe.type==="direct-volume"?D.push(ve):c.push(ve),f.set(pe,ve),F=!0,a=!0}}function q(pe){const ve=f.get(pe);ve&&(ve.dispose(),(0,C.K3)(u,ve),(0,C.K3)(c,ve),(0,C.K3)(D,ve),f.delete(pe),F=!0,a=!0)}const ee=100;function ae(pe){const ve=(0,x.t)();let de=0;for(;;){const ge=J.tryGetRemove();if(!ge)break;if(q(ge),++de%ee===0&&(0,x.t)()-ve>pe)return!1}for(;;){const ge=J.tryGetAdd();if(!ge)break;if(U(ge),++de%ee===0&&(0,x.t)()-ve>pe)return!1}return u.sort(V),B=!0,O=!0,k=!0,H=!0,I=!0,L=!0,Q=!0,!0}const J=new _;let oe=-1;function Y(){let pe=23;for(let ve=0,de=u.length;ve<de;++ve)u[ve].state.visible&&(pe=31*pe+u[ve].id|0);return pe=(0,E.C_)(pe),pe===-1&&(pe=0),pe}function ie(){const pe=Y();return pe!==oe?(a=!0,B=!0,O=!0,k=!0,H=!0,I=!0,L=!0,Q=!0,oe=pe,!0):!1}function n(){if(c.length===0)return 0;let pe=0,ve=0;for(let de=0,ge=c.length;de<ge;++de)c[de].state.visible&&(ve+=c[de].values.markerAverage.ref.value,pe+=1);return pe>0?ve/pe:0}function N(){if(c.length===0)return 0;let pe=0,ve=0;for(let de=0,ge=c.length;de<ge;++de)c[de].state.visible&&(ve+=c[de].values.emissiveAverage.ref.value+c[de].values.uEmissive.ref.value,pe+=1);return pe>0?ve/pe:0}function re(){if(c.length===0)return 0;let pe=0,ve=0;for(let de=0,ge=c.length;de<ge;++de)c[de].state.visible&&(ve+=c[de].values.wiggleAverage.ref.value,pe+=1);return pe>0?ve/pe:0}function le(){var pe,ve,de;if(c.length===0)return 0;let ge=0,ne=0;for(let xe=0,fe=c.length;xe<fe;++xe){const he=c[xe];if(!he.state.visible)continue;const Ee=(0,G.qE)(he.values.alpha.ref.value*he.state.alphaFactor,0,1),Le=((pe=he.values.dXrayShaded)===null||pe===void 0?void 0:pe.ref.value)==="on"||((ve=he.values.dXrayShaded)===null||ve===void 0?void 0:ve.ref.value)==="inverted"?.5:1,Pe=((de=he.values.dPointStyle)===null||de===void 0?void 0:de.ref.value)==="fuzzy"?.5:1,Be=he.values.dGeometryType.ref.value==="text"?.5:1,Ge=he.values.dGeometryType.ref.value==="image"?.5:1;ne+=(1-he.values.transparencyAverage.ref.value)*Ee*Le*Pe*Be*Ge,ge+=1}return ge>0?ne/ge:0}function me(){var pe,ve,de;if(c.length===0)return 1;let ge=1;const ne=[];for(let xe=0,fe=c.length;xe<fe;++xe){const he=c[xe];if(!he.state.visible)continue;ne.length=0;const Ee=(0,G.qE)(he.values.alpha.ref.value*he.state.alphaFactor,0,1);Ee<1&&ne.push(1-Ee),(((pe=he.values.dXrayShaded)===null||pe===void 0?void 0:pe.ref.value)==="on"||((ve=he.values.dXrayShaded)===null||ve===void 0?void 0:ve.ref.value)==="inverted"||((de=he.values.dPointStyle)===null||de===void 0?void 0:de.ref.value)==="fuzzy"||he.values.dGeometryType.ref.value==="text"||he.values.dGeometryType.ref.value==="image")&&ne.push(.5),he.values.transparencyMin.ref.value>0&&ne.push(he.values.transparencyMin.ref.value),ge=Math.min(ge,...ne)}return ge}function Te(){var pe;if(c.length===0)return!1;for(let ve=0,de=c.length;ve<de;++ve){const ge=c[ve];if(ge.state.visible&&(ge.state.opaque||ge.state.alphaFactor===1&&ge.values.alpha.ref.value===1&&ge.values.transparencyAverage.ref.value!==1||((pe=ge.values.dTransparentBackfaces)===null||pe===void 0?void 0:pe.ref.value)==="opaque"))return!0}return!1}function Ie(){var pe,ve,de,ge,ne,xe;for(let fe=0,he=c.length;fe<he;++fe){const Ee=c[fe];if(Ee.state.visible&&((((pe=Ee.values.uWiggleAmplitude)===null||pe===void 0?void 0:pe.ref.value)>0||Ee.values.wiggleAverage.ref.value>0)&&((ve=Ee.values.uWiggleSpeed)===null||ve===void 0?void 0:ve.ref.value)>0&&((de=Ee.values.uWiggleFrequency)===null||de===void 0?void 0:de.ref.value)>0||((ge=Ee.values.uTumbleAmplitude)===null||ge===void 0?void 0:ge.ref.value)>0&&((ne=Ee.values.uTumbleSpeed)===null||ne===void 0?void 0:ne.ref.value)>0&&((xe=Ee.values.uTumbleFrequency)===null||xe===void 0?void 0:xe.ref.value)>0))return!0}return!1}return{view:s,position:se,direction:ce,up:$,renderables:u,primitives:{view:s,position:se,direction:ce,up:$,renderables:c},volumes:{view:s,position:se,direction:ce,up:$,renderables:D},syncVisibility:ie,setTransparency:pe=>{m=pe;for(let ve=0,de=u.length;ve<de;++ve)u[ve].setTransparency(pe)},setGlobals:pe=>{g=pe;for(const ve of u)z.IQ.updateIfChanged(ve.values.dColorMarker,pe.dColorMarker),z.IQ.updateIfChanged(ve.values.dLightCount,pe.dLightCount),ve.update()},update(pe,ve){var de;if(pe)for(let ge=0,ne=pe.length;ge<ne;++ge)(de=f.get(pe[ge]))===null||de===void 0||de.update();else for(let ge=0,ne=u.length;ge<ne;++ge)u[ge].update();ve?ie():(F=!0,a=!0),B=!0,O=!0,k=!0,H=!0,I=!0,L=!0,Q=!0},add:pe=>J.add(pe),remove:pe=>J.remove(pe),commit:(pe=Number.MAX_VALUE)=>ae(pe),get commitQueueSize(){return J.size},get needsCommit(){return!J.isEmpty},has:pe=>f.has(pe),clear:()=>{for(let pe=0,ve=u.length;pe<ve;++pe)u[pe].dispose();u.length=0,c.length=0,D.length=0,f.clear(),F=!0,a=!0},forEach:pe=>{f.forEach(pe)},get count(){return u.length},get boundingSphere(){return F&&(b(u,l,!1),F=!1),l},get boundingSphereVisible(){return a&&(b(u,A,!0),a=!1),A},get transparency(){return m},get markerAverage(){return B&&(S=n(),B=!1),S},get emissiveAverage(){return O&&(W=N(),O=!1),W},get wiggleAverage(){return k&&(X=re(),k=!1),X},get opacityAverage(){return H&&(w=le(),H=!1),w},get transparencyMin(){return I&&(Z=me(),I=!1),Z},get hasOpaque(){return L&&(R=Te(),L=!1),R},get hasAnimation(){return Q&&(K=Ie(),Q=!1),K}}}y.create=p})(h||(h={}))}),13985:((De,ue,r)=>{r.d(ue,{v:()=>y});var e=r(35427),i=r(72562),T=r(79225),t=r(29289),M=r(80851),d=r(11109);const _=e.eB.zero(),x=e.eB.zero(),C={};function j(p,v,m,g,f){const{min:u,max:l}=v;C.radiusTop=m,C.radiusBottom=m,C.radialSegments=f,Vec3.set(_,l[0],l[1],l[2]),addSphere(p,_,m,g),Vec3.set(x,l[0],l[1],u[2]),addCylinder(p,_,x,1,C),Vec3.set(x,l[0],u[1],l[2]),addCylinder(p,_,x,1,C),Vec3.set(x,u[0],l[1],l[2]),addCylinder(p,_,x,1,C),Vec3.set(_,u[0],u[1],u[2]),addSphere(p,_,m,g),Vec3.set(x,u[0],u[1],l[2]),addCylinder(p,_,x,1,C),Vec3.set(x,u[0],l[1],u[2]),addCylinder(p,_,x,1,C),Vec3.set(x,l[0],u[1],u[2]),addCylinder(p,_,x,1,C),Vec3.set(_,l[0],u[1],u[2]),addSphere(p,_,m,g),Vec3.set(x,l[0],u[1],l[2]),addCylinder(p,_,x,1,C),Vec3.set(x,l[0],l[1],u[2]),addCylinder(p,_,x,1,C),Vec3.set(_,u[0],u[1],l[2]),addSphere(p,_,m,g),Vec3.set(x,u[0],l[1],l[2]),addCylinder(p,_,x,1,C),Vec3.set(x,l[0],u[1],l[2]),addCylinder(p,_,x,1,C),Vec3.set(_,u[0],l[1],u[2]),addSphere(p,_,m,g),Vec3.set(x,l[0],l[1],u[2]),addSphere(p,x,m,g),addCylinder(p,_,x,1,C),Vec3.set(x,u[0],l[1],l[2]),addSphere(p,x,m,g),addCylinder(p,_,x,1,C)}const E=(0,e.eB)(),G=(0,e.eB)(),z=(0,e.eB)(),P=(0,e.eB)(),b=e.$I.identity(),V=new Float32Array(24),h=new Uint8Array([0,1,0,3,0,6,1,2,1,7,2,3,2,4,3,5,4,5,4,7,5,6,6,7]);function y(p,v,m,g,f){const{origin:u,dirA:l,dirB:A,dirC:c}=v,D=e.eB.negate(G,l),F=e.eB.negate(z,A),a=e.eB.negate(P,c);let B=0;const O=function(L,Q,S){e.eB.copy(E,u),e.eB.add(E,E,L),e.eB.add(E,E,Q),e.eB.add(E,E,S),e.eB.toArray(E,V,B),B+=3};O(l,A,c),O(l,A,a),O(l,F,a),O(l,F,c),O(D,F,a),O(D,F,c),O(D,A,c),O(D,A,a);const k=(0,d.L3)(V,h),H=i.n.volume(v),I=Math.cbrt(H)/300*m;T.P.addCage(p,b,k,I,g,f)}}),14697:((De,ue,r)=>{r.d(ue,{D:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tSsaoDepth;
uniform vec2 uTexSize;
uniform vec4 uBounds;

uniform float uKernel[dOcclusionKernelSize];
uniform float uBlurDepthBias;

uniform float uBlurDirectionX;
uniform float uBlurDirectionY;

uniform mat4 uInvProjection;
uniform float uNear;
uniform float uFar;

#include common

float getViewZ(const in float depth) {
    #if dOrthographic == 1
        return orthographicDepthToViewZ(depth, uNear, uFar);
    #else
        return perspectiveDepthToViewZ(depth, uNear, uFar);
    #endif
}

bool isBackground(const in float depth) {
    return depth == 1.0;
}

bool isNearClip(const in float depth) {
    return depth == 0.0;
}

bool outsideBounds(const in vec2 p) {
    return p.x < uBounds.x || p.y < uBounds.y || p.x > uBounds.z || p.y > uBounds.w;
}

float getPixelSize(const in vec2 coords, const in float depth) {
    vec3 viewPos0 = screenSpaceToViewSpace(vec3(coords, depth), uInvProjection);
    vec3 viewPos1 = screenSpaceToViewSpace(vec3(coords + vec2(1.0, 0.0) / uTexSize, depth), uInvProjection);
    return distance(viewPos0, viewPos1);
}

void main(void) {
    vec2 coords = gl_FragCoord.xy / uTexSize;

    vec2 packedDepth = texture2D(tSsaoDepth, coords).zw;

    if (outsideBounds(coords)) {
        gl_FragColor = vec4(packUnitIntervalToRG(1.0), packedDepth);
        return;
    }

    float selfDepth = unpackRGToUnitInterval(packedDepth);
    // (if background and if second pass) or if near clip
    if ((isBackground(selfDepth) && uBlurDirectionY != 0.0) || isNearClip(selfDepth)) {
        gl_FragColor = vec4(packUnitIntervalToRG(1.0), packedDepth);
        return;
    }

    float selfViewZ = getViewZ(selfDepth);
    float pixelSize = getPixelSize(coords, selfDepth);

    vec2 offset = vec2(uBlurDirectionX, uBlurDirectionY) / uTexSize;

    float sum = 0.0;
    float kernelSum = 0.0;
    const int halfKernelSize = dOcclusionKernelSize / 2;
    // only if kernelSize is odd
    for (int i = -halfKernelSize; i <= halfKernelSize; i++) {
        if (abs(float(i)) > 1.0 && abs(float(i)) * pixelSize > 0.8) continue;

        vec2 sampleCoords = coords + float(i) * offset;
        if (outsideBounds(sampleCoords)) {
            continue;
        }

        vec4 sampleSsaoDepth = texture2D(tSsaoDepth, sampleCoords);

        float sampleDepth = unpackRGToUnitInterval(sampleSsaoDepth.zw);
        if (isBackground(sampleDepth) || isNearClip(sampleDepth)) {
            continue;
        }

        float sampleViewZ = getViewZ(sampleDepth);
        if (abs(selfViewZ - sampleViewZ) >= uBlurDepthBias) {
            continue;
        }

        float kernel = uKernel[int(abs(float(i)))]; // abs is not defined for int in webgl1
        float sampleValue = unpackRGToUnitInterval(sampleSsaoDepth.xy);

        sum += kernel * sampleValue;
        kernelSum += kernel;
    }
    gl_FragColor = vec4(packUnitIntervalToRG(sum / kernelSum), packedDepth);
}
`}),14947:((De,ue,r)=>{r.d(ue,{s:()=>e});const e=`
precision highp float;
precision highp sampler2D;

uniform sampler2D tColor;
uniform vec2 uTexSize;
uniform float uWeight;

void main() {
    vec2 coords = gl_FragCoord.xy / uTexSize;
    gl_FragColor = texture2D(tColor, coords) * uWeight;
}
`}),18022:((De,ue,r)=>{r.d(ue,{i:()=>p,J:()=>y});var e=r(35427),i=r(45739);const T={radius:1,detail:0};function t(v,m,g){const{radius:f,detail:u}={...T,...g},l=M(),{vertices:A,indices:c}=l;F(u),(0,i.lm)(A,f);const D=new Float32Array(A.length);return(0,i.xL)(A,c,D,A.length/3,c.length/3),{vertices:new Float32Array(A),normals:new Float32Array(D),indices:new Uint32Array(c)};function F(B){const O=(0,e.eB)(),k=(0,e.eB)(),H=(0,e.eB)();for(let I=0;I<m.length;I+=3)e.eB.fromArray(O,v,m[I+0]*3),e.eB.fromArray(k,v,m[I+1]*3),e.eB.fromArray(H,v,m[I+2]*3),a(O,k,H,B)}function a(B,O,k,H){const I=Math.pow(2,H),L=[];for(let Q=0;Q<=I;++Q){L[Q]=[];const S=(0,e.eB)();e.eB.lerp(S,B,k,Q/I);const W=(0,e.eB)();e.eB.lerp(W,O,k,Q/I);const X=I-Q;for(let w=0;w<=X;++w)if(w===0&&Q===I)L[Q][w]=S;else{const Z=(0,e.eB)();e.eB.lerp(Z,S,W,w/X),L[Q][w]=Z}}for(let Q=0;Q<I;++Q)for(let S=0;S<2*(I-Q)-1;++S){const W=Math.floor(S/2);S%2===0?l.add(L[Q][W+1],L[Q+1][W],L[Q][W]):l.add(L[Q][W+1],L[Q+1][W+1],L[Q+1][W])}}}function M(){const v=[],m=[],g=new Map;function f(u){const l=`${u[0].toFixed(5)}|${u[1].toFixed(5)}|${u[2].toFixed(5)}`;let A=g.get(l);return A===void 0&&(A=v.length/3,g.set(l,A),v.push(...u)),A}return{vertices:v,indices:m,add:(u,l,A)=>{m.push(f(u),f(l),f(A))}}}var d=r(18836),_=r(11109);const x=(1+Math.sqrt(5))/2,C=[-1,x,0,1,x,0,-1,-x,0,1,-x,0,0,-1,x,0,1,x,0,-1,-x,0,1,-x,x,0,-1,x,0,1,-x,0,-1,-x,0,1],j=[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1],E=[0,11,5,11,0,5,1,5,0,1,1,7,0,7,7,10,0,10,10,11,5,9,4,11,2,10,6,7,1,8,3,9,4,9,3,4,2,4,2,3,2,6,3,6,6,8,3,8,8,9,4,5,2,11,6,10,7,8,1,9];let G;function z(){return G||(G=(0,d.m9)(C,j)),G}const P=(0,_.L3)(C,E);function b(){return P}const{vertices:V,indices:h}=z();function y(v){return 10*Math.pow(Math.pow(2,v),2)+2}function p(v){return t(V,h,{detail:v,radius:1})}}),18425:((De,ue,r)=>{r.d(ue,{N:()=>G,d:()=>j});var e=r(68947),i=r(35143),T=r(35427);const t=e.Gm.add,M=e.Gm.add2,d=e.Gm.add3,_=(0,T.eB)(),x=(0,T.eB)(),C=(0,T.eB)();var j;(function(z){function P(b=2048,V=1024,h){const y=e.Gm.create(Float32Array,1,V,h?h.groupBuffer.ref.value:b),p=e.Gm.create(Float32Array,3,V,h?h.startBuffer.ref.value:b),v=e.Gm.create(Float32Array,3,V,h?h.endBuffer.ref.value:b),m=(u,l,A,c,D,F,a)=>{for(let B=0;B<4;++B)d(p,u,l,A),d(v,c,D,F),t(y,a)},g=(u,l,A)=>{for(let c=0;c<4;++c)d(p,u[0],u[1],u[2]),d(v,l[0],l[1],l[2]),t(y,A)},f=(u,l,A,c)=>{const D=T.eB.distance(u,l),F=A%2!==0,a=Math.floor((A+1)/2),B=D/(A+.5);T.eB.setMagnitude(C,T.eB.sub(C,l,u),B),T.eB.copy(_,u);for(let O=0;O<a;++O)T.eB.add(_,_,C),F&&O===a-1?T.eB.copy(x,l):T.eB.add(x,_,C),m(_[0],_[1],_[2],x[0],x[1],x[2],c),T.eB.add(_,_,C)};return{add:m,addVec:g,addFixedCountDashes:f,addFixedLengthDashes:(u,l,A,c)=>{const D=T.eB.distance(u,l);f(u,l,D/A,c)},addCage:(u,l,A)=>{const{vertices:c,edges:D}=l;for(let F=0,a=D.length;F<a;F+=2)T.eB.fromArray(_,c,D[F]*3),T.eB.fromArray(x,c,D[F+1]*3),T.eB.transformMat4(_,_,u),T.eB.transformMat4(x,x,u),m(_[0],_[1],_[2],x[0],x[1],x[2],A)},getLines:()=>{const u=y.elementCount/4,l=y.elementCount,A=e.Gm.compact(y,!0),c=e.Gm.compact(p,!0),D=e.Gm.compact(v,!0),F=h&&u<=h.lineCount&&h.stripCount.ref.value===0?h.mappingBuffer.ref.value:new Float32Array(u*8),a=h&&u<=h.lineCount&&h.stripCount.ref.value===0?h.indexBuffer.ref.value:new Uint32Array(u*6),B=h?h.stripBuffer.ref.value:new Uint32Array(0);return(!h||u>h.lineCount||h.stripCount.ref.value>0)&&E(u,F,a),i.q.create(F,a,A,c,D,B,u,l,0,h)}}}z.create=P})(j||(j={}));function E(z,P,b){for(let V=0;V<z;++V){const h=V*8;P[h]=-1,P[h+1]=-1,P[h+2]=1,P[h+3]=-1,P[h+4]=-1,P[h+5]=1,P[h+6]=1,P[h+7]=1}for(let V=0;V<z;++V){const h=V*4,y=V*6;b[y]=h,b[y+1]=h+1,b[y+2]=h+2,b[y+3]=h+1,b[y+4]=h+3,b[y+5]=h+2}}var G;(function(z){function P(b=2048,V=1024,h){const y=e.Gm.create(Float32Array,1,V,h?h.groupBuffer.ref.value:b),p=e.Gm.create(Float32Array,3,V,h?h.startBuffer.ref.value:b),v=e.Gm.create(Float32Array,3,V,h?h.endBuffer.ref.value:b),m=e.Gm.create(Float32Array,2,V,h?h.mappingBuffer.ref.value:b),g=e.Gm.create(Uint32Array,3,V,h?h.indexBuffer.ref.value:b),f=e.Gm.create(Uint32Array,1,V,h?h.stripBuffer.ref.value:b);let u=0,l=0,A=0,c=0,D=0,F=0;const a=(B,O,k)=>{if(l===0){A=y.elementCount,c=B,D=O,F=k,l=1;return}const H=y.elementCount;l===1&&(d(p,c,D,F),d(v,B,O,k),t(y,u),M(m,-1,-1),d(p,c,D,F),d(v,B,O,k),t(y,u),M(m,1,-1)),d(p,c,D,F),d(v,B,O,k),t(y,u),M(m,-1,1),d(p,c,D,F),d(v,B,O,k),t(y,u),M(m,1,1);const I=l===1?A:H-2,L=l===1?H+2:H;d(g,I,I+1,L),d(g,I+1,L+1,L),c=B,D=O,F=k,l++};return{start:B=>{u=B,l=0,f.elementCount===0&&t(f,0)},add:(B,O,k)=>{a(B,O,k)},addVec:B=>{a(B[0],B[1],B[2])},end:()=>{l=0,t(f,y.elementCount)},getLines:()=>{const B=g.elementCount/2,O=y.elementCount,k=f.elementCount-1,H=e.Gm.compact(y,!0),I=e.Gm.compact(p,!0),L=e.Gm.compact(v,!0),Q=e.Gm.compact(m,!0),S=e.Gm.compact(g,!0),W=e.Gm.compact(f,!0);return i.q.create(Q,S,H,I,L,W,B,O,k,h)}}}z.create=P})(G||(G={}))}),18836:((De,ue,r)=>{r.d(ue,{_2:()=>E,m9:()=>M,nT:()=>x});var e=r(35427);const i=(0,e.eB)(),T=(0,e.eB)(),t=(0,e.eB)();function M(G,z){const P=z.length,b=x(P/3);for(let V=0;V<P;V+=3)e.eB.fromArray(i,G,z[V]*3),e.eB.fromArray(T,G,z[V+1]*3),e.eB.fromArray(t,G,z[V+2]*3),b.add(i,T,t);return b.getPrimitive()}function d(G){return{vertices:new Float32Array(G.vertices),normals:new Float32Array(G.normals),indices:new Uint32Array(G.indices)}}const _=(0,e.eB)();function x(G,z){z===void 0&&(z=G*3);const P=new Float32Array(z*3),b=new Float32Array(z*3),V=new Uint32Array(G*3);let h=0,y=0;return{add:(p,v,m)=>{e.eB.toArray(p,P,h),e.eB.toArray(v,P,h+3),e.eB.toArray(m,P,h+6),e.eB.triangleNormal(_,p,v,m);for(let g=0;g<3;++g)e.eB.toArray(_,b,h+3*g),V[y+g]=h/3+g;h+=9,y+=3},addQuad:(p,v,m,g)=>{e.eB.toArray(p,P,h),e.eB.toArray(v,P,h+3),e.eB.toArray(m,P,h+6),e.eB.toArray(g,P,h+9),e.eB.triangleNormal(_,p,v,m);for(let u=0;u<4;++u)e.eB.toArray(_,b,h+3*u);const f=h/3;V[y]=f,V[y+1]=f+1,V[y+2]=f+2,V[y+3]=f+2,V[y+4]=f+3,V[y+5]=f,h+=12,y+=6},getPrimitive:()=>({vertices:P,normals:b,indices:V})}}const C=(0,e.eB)(),j=(0,e.U)();function E(G,z){const{vertices:P,normals:b}=G,V=e.U.directionTransform(j,z);for(let h=0,y=P.length;h<y;h+=3)e.eB.transformMat4(C,e.eB.fromArray(C,P,h),z),e.eB.toArray(C,P,h),e.eB.transformMat3(C,e.eB.fromArray(C,b,h),V),e.eB.toArray(C,b,h);return G}}),18975:((De,ue,r)=>{r.d(ue,{S:()=>m});var e=r(78589),i=r(35427),T=r(45739),t=r(35292),M=r(85777),d=r(44512),_=r(36388),x=r(1209),C=r(3060),j=r(72562),E=r(28423),G=r(37087),z=r(89025),P=r(68947),b=r(8497),V=r(56143),h=r(61978),y=r(60860),p=r(13046),v=r(26822),m;(function(g){function f(L,Q,S,W,X,w,Z,R,K,o){return o?c(L,Q,S,W,X,w,Z,R,K,o):A(L,Q,S,W,X,w,Z,R,K)}g.create=f;function u(L){const Q=L?L.mappingBuffer.ref.value:new Float32Array(0),S=L?L.indexBuffer.ref.value:new Uint32Array(0),W=L?L.groupBuffer.ref.value:new Float32Array(0),X=L?L.startBuffer.ref.value:new Float32Array(0),w=L?L.endBuffer.ref.value:new Float32Array(0),Z=L?L.scaleBuffer.ref.value:new Float32Array(0),R=L?L.capBuffer.ref.value:new Float32Array(0),K=L?L.colorModeBuffer.ref.value:new Float32Array(0);return f(Q,S,W,X,w,Z,R,K,0,L)}g.createEmpty=u;function l(L){return(0,P.TI)([L.cylinderCount,L.mappingBuffer.ref.version,L.indexBuffer.ref.version,L.groupBuffer.ref.version,L.startBuffer.ref.version,L.endBuffer.ref.version,L.scaleBuffer.ref.version,L.capBuffer.ref.version,L.colorModeBuffer.ref.version])}function A(L,Q,S,W,X,w,Z,R,K){const o=(0,j.f8)();let s,se=-1,ce=-1;const $={kind:"cylinders",cylinderCount:K,mappingBuffer:e.IQ.create(L),indexBuffer:e.IQ.create(Q),groupBuffer:e.IQ.create(S),startBuffer:e.IQ.create(W),endBuffer:e.IQ.create(X),scaleBuffer:e.IQ.create(w),capBuffer:e.IQ.create(Z),colorModeBuffer:e.IQ.create(R),get boundingSphere(){const U=l($);if(U!==se){const q=(0,C.sL)($.startBuffer.ref.value,$.cylinderCount*6,6),ee=(0,C.sL)($.endBuffer.ref.value,$.cylinderCount*6,6);j.f8.expandBySphere(o,q,ee),se=U}return o},get groupMapping(){return $.groupBuffer.ref.version!==ce&&(s=(0,T.AA)($.groupBuffer.ref.value,$.cylinderCount,6),ce=$.groupBuffer.ref.version),s},setBoundingSphere(U){j.f8.copy(o,U),se=l($)},hasBoundingSphere(){return se===l($)}};return $}function c(L,Q,S,W,X,w,Z,R,K,o){return K>o.cylinderCount&&(e.IQ.update(o.mappingBuffer,L),e.IQ.update(o.indexBuffer,Q)),o.cylinderCount=K,e.IQ.update(o.groupBuffer,S),e.IQ.update(o.startBuffer,W),e.IQ.update(o.endBuffer,X),e.IQ.update(o.scaleBuffer,w),e.IQ.update(o.capBuffer,Z),e.IQ.update(o.colorModeBuffer,R),o}function D(L,Q){const S=L.startBuffer.ref.value;(0,T.pi)(Q,S,0,L.cylinderCount*6),e.IQ.update(L.startBuffer,S);const W=L.endBuffer.ref.value;(0,T.pi)(Q,W,0,L.cylinderCount*6),e.IQ.update(L.endBuffer,W)}g.transform=D,g.Params={...E.iy.Params,sizeFactor:x.t.Numeric(1,{min:0,max:10,step:.1}),sizeAspectRatio:x.t.Numeric(1,{min:0,max:3,step:.01}),doubleSided:x.t.Boolean(!1,E.iy.CustomQualityParamInfo),ignoreLight:x.t.Boolean(!1,E.iy.ShadingCategory),celShaded:x.t.Boolean(!1,E.iy.ShadingCategory),xrayShaded:x.t.Select(!1,[[!1,"Off"],[!0,"On"],["inverted","Inverted"]],E.iy.ShadingCategory),transparentBackfaces:x.t.Select("off",x.t.arrayToOptions(["off","on","opaque"]),E.iy.ShadingCategory),solidInterior:x.t.Boolean(!0,E.iy.ShadingCategory),bumpFrequency:x.t.Numeric(0,{min:0,max:10,step:.1},E.iy.ShadingCategory),bumpAmplitude:x.t.Numeric(1,{min:0,max:5,step:.1},E.iy.ShadingCategory),interior:(0,p.ag)(),animation:(0,v.gL)(),colorMode:x.t.Select("default",x.t.arrayToOptions(["default","interpolate"]),E.iy.ShadingCategory)},g.Utils={Params:g.Params,createEmpty:u,createValues:a,createValuesSimple:B,updateValues:O,updateBoundingSphere:k,createRenderableState:H,updateRenderableState:I,createPositionIterator:F};function F(L,Q){const S=L.cylinderCount*6,W=Q.instanceCount.ref.value,X=(0,_.tu)(),w=X.position,Z=L.startBuffer.ref.value,R=L.endBuffer.ref.value,K=Q.aTransform.ref.value,o=(s,se)=>{const ce=s%6===0?Z:R;return se<0?i.eB.fromArray(w,ce,s*3):i.eB.transformMat4Offset(w,ce,K,0,s*3,se*16),X};return(0,_.iQ)(S,W,2,o)}function a(L,Q,S,W,X){const{instanceCount:w,groupCount:Z}=S,R=F(L,Q),K=(0,t.D1)(S,R,W.color),o=(0,d.v3)(S,R,W.size),s=(0,E.Y3)(X.instanceGranularity,Z,w)?(0,M.Km)(w,"instance"):(0,M.Km)(w*Z,"groupInstance"),se=(0,G.WG)(),ce=(0,z.MD)(),$=(0,h.JS)(),U=(0,V.IB)(),q=(0,b.EN)(),ee=(0,y.RV)(),ae={drawCount:L.cylinderCount*4*3,vertexCount:L.cylinderCount*6,groupCount:Z,instanceCount:w},J=(0,d.yx)(o)*X.sizeFactor,oe=j.f8.clone(L.boundingSphere),Y=(0,C.Ax)(oe,Q.aTransform.ref.value,w,0);return{dGeometryType:e.IQ.create("cylinders"),aMapping:L.mappingBuffer,aGroup:L.groupBuffer,aStart:L.startBuffer,aEnd:L.endBuffer,aScale:L.scaleBuffer,aCap:L.capBuffer,aColorMode:L.colorModeBuffer,elements:L.indexBuffer,boundingSphere:e.IQ.create(Y),invariantBoundingSphere:e.IQ.create(oe),uInvariantBoundingSphere:e.IQ.create(i.Zb.ofSphere(oe)),...K,...o,...s,...se,...ce,...$,...U,...q,...ee,...Q,padding:e.IQ.create(J),...E.iy.createValues(X,ae),uSizeFactor:e.IQ.create(X.sizeFactor*X.sizeAspectRatio),uDoubleSided:e.IQ.create(X.doubleSided),dIgnoreLight:e.IQ.create(X.ignoreLight),dCelShaded:e.IQ.create(X.celShaded),dXrayShaded:e.IQ.create(X.xrayShaded==="inverted"?"inverted":X.xrayShaded===!0?"on":"off"),dTransparentBackfaces:e.IQ.create(X.transparentBackfaces),dSolidInterior:e.IQ.create(X.solidInterior),uBumpFrequency:e.IQ.create(X.bumpFrequency),uBumpAmplitude:e.IQ.create(X.bumpAmplitude),dDualColor:e.IQ.create(X.colorMode==="interpolate"),...(0,p.J9)(X.interior),...(0,v.xN)(X.animation)}}function B(L,Q,S,W,X){const w=E.iy.createSimple(S,W,X),Z={...x.t.getDefaultValues(g.Params),...Q};return a(L,w.transform,w.locationIterator,w.theme,Z)}function O(L,Q){E.iy.updateValues(L,Q),e.IQ.updateIfChanged(L.uSizeFactor,Q.sizeFactor*Q.sizeAspectRatio),e.IQ.updateIfChanged(L.uDoubleSided,Q.doubleSided),e.IQ.updateIfChanged(L.dIgnoreLight,Q.ignoreLight),e.IQ.updateIfChanged(L.dCelShaded,Q.celShaded),e.IQ.updateIfChanged(L.dXrayShaded,Q.xrayShaded==="inverted"?"inverted":Q.xrayShaded===!0?"on":"off"),e.IQ.updateIfChanged(L.dTransparentBackfaces,Q.transparentBackfaces),e.IQ.updateIfChanged(L.dSolidInterior,Q.solidInterior),e.IQ.updateIfChanged(L.uBumpFrequency,Q.bumpFrequency),e.IQ.updateIfChanged(L.uBumpAmplitude,Q.bumpAmplitude),e.IQ.updateIfChanged(L.dDualColor,Q.colorMode==="interpolate"),(0,p.Gn)(L,Q.interior),(0,v.am)(L,Q.animation)}function k(L,Q){const S=j.f8.clone(Q.boundingSphere),W=(0,C.Ax)(S,L.aTransform.ref.value,L.instanceCount.ref.value,0);j.f8.equals(W,L.boundingSphere.ref.value)||e.IQ.update(L.boundingSphere,W),j.f8.equals(S,L.invariantBoundingSphere.ref.value)||(e.IQ.update(L.invariantBoundingSphere,S),e.IQ.update(L.uInvariantBoundingSphere,i.Zb.fromSphere(L.uInvariantBoundingSphere.ref.value,S)))}function H(L){const Q=E.iy.createRenderableState(L);return I(Q,L),Q}function I(L,Q){E.iy.updateRenderableState(L,Q),L.opaque=L.opaque&&!Q.xrayShaded,L.writeDepth=L.opaque}})(m||(m={}))}),19674:((De,ue,r)=>{r.d(ue,{J:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tInput;
uniform vec2 uTexSizeInv;

uniform vec2 uDirection;
uniform float uGaussianCoefficients[dKernelRadius];

void main(void) {
    vec2 coords = gl_FragCoord.xy * uTexSizeInv;
    float weightSum = uGaussianCoefficients[0];
    vec4 diffuseSum = texture2D(tInput, coords) * weightSum;

    for(int i = 1; i < dKernelRadius; ++i) {
        float x = float(i);
        float w = uGaussianCoefficients[i];
        vec2 offset = uDirection * uTexSizeInv * x;
        vec4 sample1 = texture2D(tInput, coords + offset);
        vec4 sample2 = texture2D(tInput, coords - offset);
        diffuseSum += (sample1 + sample2) * w;
        weightSum += 2.0 * w;
    }

    gl_FragColor = diffuseSum / weightSum;
}
`}),23054:((De,ue,r)=>{r.d(ue,{e:()=>g});var e=r(35427),i=r(68947);const T=e.eB.fromArray,t=e.eB.magnitude,M=e.eB.sub,d=e.eB.add,_=e.eB.scale,x=e.eB.negate,C=e.eB.copy,j=e.eB.cross,E=i.Gm.add3,G=i.Gm.add,z=(0,e.eB)(),P=(0,e.eB)(),b=(0,e.eB)(),V=(0,e.eB)(),h=(0,e.eB)(),y=(0,e.eB)(),p=(0,e.eB)(),v=(0,e.eB)(),m=(0,e.eB)();function g(f,u,l,A,c,D,F,a){const{currentGroup:B,vertices:O,normals:k,indices:H,groups:I}=f,L=O.elementCount;let Q=0;a>0&&(T(z,u,0),T(P,u,c*3),Q=a/t(M(b,P,z)));for(let W=0;W<=c;++W){const X=D[W],w=F[W],Z=a===0?w:a*(1-W/c),R=W*3;T(h,l,R),_(h,h,Z),T(V,A,R),_(V,V,X),a>0&&(T(z,l,R),T(P,A,R),_(y,j(y,z,P),Q)),T(p,u,R),T(v,l,R),T(m,A,R),d(z,p,h),x(P,m),E(O,z[0],z[1],z[2]),E(k,P[0],P[1],P[2]),M(z,p,h),E(O,z[0],z[1],z[2]),E(k,P[0],P[1],P[2]),d(z,p,h),C(P,m),E(O,z[0],z[1],z[2]),E(k,P[0],P[1],P[2]),M(z,p,h),E(O,z[0],z[1],z[2]),E(k,P[0],P[1],P[2])}for(let W=0;W<c;++W)E(H,L+W*4,L+(W+1)*4+1,L+W*4+1),E(H,L+W*4,L+(W+1)*4,L+(W+1)*4+1),E(H,L+W*4+2+1,L+(W+1)*4+2+1,L+W*4+2),E(H,L+W*4+2,L+(W+1)*4+2+1,L+(W+1)*4+2);const S=(c+1)*4;for(let W=0,X=S;W<X;++W)G(I,B)}}),24629:((De,ue,r)=>{r.d(ue,{Q:()=>M});var e=r(68947),i=r(49035);const T=e.Gm.add3,t=e.Gm.add;var M;(function(d){function _(x=2048,C=1024,j){const E=e.Gm.create(Float32Array,3,C,j?j.centerBuffer.ref.value:x),G=e.Gm.create(Float32Array,1,C,j?j.groupBuffer.ref.value:x);return{add:(z,P,b,V)=>{T(E,z,P,b),t(G,V)},getSpheres:()=>{const z=e.Gm.compact(E,!0),P=e.Gm.compact(G,!0);return i.v.create(z,P,E.elementCount,j)}}}d.create=_})(M||(M={}))}),24775:((De,ue,r)=>{r.d(ue,{Z:()=>e});const e=`
precision highp float;

varying vec3 vPosition;
varying float vRadiusSqInv;
#if defined(dCalcType_groupId)
    #if defined(dGridTexType_2d)
        precision highp sampler2D;
        uniform sampler2D tMinDistanceTex;
        uniform vec3 uGridTexDim;
    #elif defined(dGridTexType_3d)
        precision highp sampler3D;
        uniform sampler3D tMinDistanceTex;
    #endif
    varying float vGroup;
#endif

#include common

uniform vec3 uGridDim;
uniform vec2 uGridTexScale;
uniform float uCurrentSlice;
uniform float uCurrentX;
uniform float uCurrentY;
uniform float uAlpha;
uniform float uResolution;
uniform float uRadiusFactorInv;

void main() {
    vec2 v = gl_FragCoord.xy - vec2(uCurrentX, uCurrentY) - 0.5;
    vec3 fragPos = vec3(v.x, v.y, uCurrentSlice);
    float dist = distance(fragPos, vPosition) * uResolution;

    #if defined(dCalcType_density)
        float density = exp(-uAlpha * ((dist * dist) * vRadiusSqInv));
        gl_FragColor.a = density * uRadiusFactorInv;
    #elif defined(dCalcType_minDistance)
        gl_FragColor.a = 1.0 - dist * uRadiusFactorInv;
    #elif defined(dCalcType_groupId)
        #if defined(dGridTexType_2d)
            float minDistance = 1.0 - texture2D(tMinDistanceTex, (gl_FragCoord.xy) / (uGridTexDim.xy / uGridTexScale)).a;
        #elif defined(dGridTexType_3d)
            float minDistance = 1.0 - texelFetch(tMinDistanceTex, ivec3(gl_FragCoord.xy, uCurrentSlice), 0).a;
        #endif
        if (dist * uRadiusFactorInv > minDistance + uResolution * 0.05)
            discard;
        gl_FragColor.rgb = packIntToRGB(vGroup);
    #endif
}
`}),25557:((De,ue,r)=>{r.d(ue,{P:()=>_});var e=r(35427),i=r(79225),T=r(80851);const t=e.$I.identity(),M=(0,e.eB)();function d(x,C,j,E,G){return e.eB.add(M,C,j),e.$I.targetTo(x,C,M,E),e.$I.setTranslation(x,C),e.$I.scale(x,x,G)}function _(x,C,j,E,G,z){i.P.addPrimitive(x,d(t,C,j,E,G),(0,T.q)(z))}}),25715:((De,ue,r)=>{r.d(ue,{$h:()=>g,vC:()=>m});var e=r(81886),i=r(96484),T=r(81555),t=r(49574),M=r(78589),d=r(23513),_=r(7305),x=r(66675),C=r(43435);const j=3e7,E=(0,t.q)();function G(u,l){const{gl:A}=u;switch(l){case"points":return A.POINTS;case"lines":return A.LINES;case"line-strip":return A.LINE_STRIP;case"line-loop":return A.LINE_LOOP;case"triangles":return A.TRIANGLES;case"triangle-strip":return A.TRIANGLE_STRIP;case"triangle-fan":return A.TRIANGLE_FAN}}const P=Object.keys({color:"",pick:"",depth:"",marking:"",emissive:"",tracing:""}),V=Object.keys({compute:""});function h(u,l,A,c,D){return A={...A,dRenderVariant:M.IQ.create(l)},D.dRenderVariant===void 0&&Object.defineProperty(D,"dRenderVariant",{value:(0,T.$F)("string")}),u.resources.program(A,c,D)}function y(){return{attributes:!1,defines:!1,elements:!1,textures:!1}}function p(u){u.attributes=!1,u.defines=!1,u.elements=!1,u.textures=!1}function v(u,l){if(u==="color")switch(l){case"blended":return"colorBlended";case"wboit":return"colorWboit";case"dpoit":return"colorDpoit"}return u}function m(u,l,A,c,D,F,a){return f(u,l,A,c,D,F,P,a)}function g(u,l,A,c,D,F=-1){return f(u,l,A,c,D,F,V,void 0)}function f(u,l,A,c,D,F,a,B){const O=E(),{stats:k,state:H,resources:I}=u,{instancedArrays:L,vertexArrayObject:Q,multiDrawInstancedBaseVertexBaseInstance:S,drawInstancedBaseVertexBaseInstance:W}=u.extensions;if(a=a.filter(de=>de==="tracing"?!!u.extensions.drawBuffers:!0),D.uVertexCount&&!u.extensions.noNonInstancedActiveAttribs){const de=D.uVertexCount.ref.value;D.aVertex=M.IQ.create((0,_.WE)(new Float32Array(de))),c.aVertex=(0,T.Yz)("float32",1,0)}const{attributeValues:X,defineValues:w,textureValues:Z,materialTextureValues:R,uniformValues:K,materialUniformValues:o,bufferedUniformValues:s}=(0,T.tC)(c,D),se=Object.entries(K),ce=Object.entries(o),$=Object.entries(s),U=Object.entries((0,C.kB)(s)),q=Object.entries(w),ee=(0,T.fb)(D),ae=G(u,l),J={};for(const de of a)J[de]=h(u,v(de,B),w,A,c);const oe=(0,i.z1)(u,c,Z),Y=(0,i.z1)(u,c,R),ie=(0,e.oq)(u,c,X),n=[];for(let de=0,ge=ie.length;de<ge;++de){const ne=ie[de];ne[1].divisor===1&&n.push(ne)}let N;const re=D.elements;re&&re.ref.value&&(N=I.elements(re.ref.value));const le={};for(const de of a)le[de]=Q?I.vertexArray(J[de],ie,N):null;let me=D.drawCount.ref.value,Te=D.instanceCount.ref.value;k.drawCount+=me,k.instanceCount+=Te,k.instancedDrawCount+=Te*me;const Ie=y();let pe=!1,ve=-1;return{id:O,materialId:F,getByteCount(){let de=0;for(let ge=0,ne=ie.length;ge<ne;++ge)de+=ie[ge][1].getByteCount();N&&(de+=N.getByteCount());for(let ge=0,ne=oe.length;ge<ne;++ge)de+=oe[ge][1].getByteCount();for(let ge=0,ne=Y.length;ge<ne;++ge)de+=Y[ge][1].getByteCount();return de},getProgram:de=>J[de],setTransparency:de=>{if(de!==B){B=de;for(const ge of a)J[ge].destroy(),J[ge]=h(u,v(ge,B),w,A,c)}},render:(de,ge,ne)=>{if(me===0||Te===0)return;const xe=J[de];if(xe.id===ve&&H.currentRenderItemId===O)xe.setUniforms(se),xe.bindTextures(oe,ge);else{const fe=le[de];(xe.id!==H.currentProgramId||xe.id!==ve||F===-1||F!==H.currentMaterialId)&&(xe.id!==H.currentProgramId&&xe.use(),xe.setUniforms(ce),xe.bindTextures(Y,ge+oe.length),H.currentMaterialId=F,ve=xe.id),xe.setUniforms(se),xe.setUniforms(U),xe.bindTextures(oe,ge),fe?(fe.bind(),N&&N.bind()):(N&&N.bind(),xe.bindAttributes(ie)),H.currentRenderItemId=O}if(d.Bb&&u.checkFramebufferStatus(`Framebuffer error rendering item id ${O}`),ne){for(const fe of ne)if(fe.count!==0){if(xe.setUniforms(fe.uniforms),S)N?S.multiDrawElementsInstancedBaseVertexBaseInstance(ae,fe.counts,0,N._dataType,fe.offsets,0,fe.instanceCounts,0,fe.baseVertices,0,fe.baseInstances,0,fe.count):S.multiDrawArraysInstancedBaseInstance(ae,fe.firsts,0,fe.counts,0,fe.instanceCounts,0,fe.baseInstances,0,fe.count);else if(W)if(N)for(let he=0;he<fe.count;++he)fe.counts[he]>0&&(xe.uniform("uDrawId",he),W.drawElementsInstancedBaseVertexBaseInstance(ae,fe.counts[he],N._dataType,fe.offsets[he],fe.instanceCounts[he],fe.baseVertices[he],fe.baseInstances[he]));else for(let he=0;he<fe.count;++he)fe.counts[he]>0&&(xe.uniform("uDrawId",he),W.drawArraysInstancedBaseInstance(ae,fe.firsts[he],fe.counts[he],fe.instanceCounts[he],fe.baseInstances[he]));else if(N)for(let he=0;he<fe.count;++he)fe.counts[he]>0&&(xe.uniform("uDrawId",he),xe.offsetAttributes(n,fe.baseInstances[he]),L.drawElementsInstanced(ae,fe.counts[he],N._dataType,fe.offsets[he],fe.instanceCounts[he]));else for(let he=0;he<fe.count;++he)fe.counts[he]>0&&(xe.uniform("uDrawId",he),xe.offsetAttributes(n,fe.baseInstances[he]),L.drawArraysInstanced(ae,0,fe.counts[he],fe.instanceCounts[he]));if(d.g$){S?k.calls.multiDrawInstancedBase+=1:W?k.calls.drawInstancedBase+=fe.count:k.calls.drawInstanced+=fe.count;for(let he=0;he<fe.count;++he)k.calls.counts+=fe.instanceCounts[he]}}}else{let fe=0;for(;;){const he=Math.min(me-fe,j);if(N?L.drawElementsInstanced(ae,he,N._dataType,fe*N._bpe,Te):L.drawArraysInstanced(ae,fe,he,Te),fe+=he,fe>=me)break}d.g$&&(k.calls.drawInstanced+=1,k.calls.counts+=Te)}d.Bb&&u.checkError(`Draw error rendering item id ${O}`)},update:()=>{if(p(Ie),D.aVertex){const de=D.uVertexCount.ref.value;D.aVertex.ref.value.length<de&&M.IQ.update(D.aVertex,(0,_.WE)(new Float32Array(de)))}for(let de=0,ge=q.length;de<ge;++de){const[ne,xe]=q[de];xe.ref.version!==ee[ne]&&(Ie.defines=!0,ee[ne]=xe.ref.version)}if(Ie.defines)for(const de of a)J[de].destroy(),J[de]=h(u,v(de,B),w,A,c);D.drawCount.ref.version!==ee.drawCount&&(k.drawCount+=D.drawCount.ref.value-me,k.instancedDrawCount+=Te*D.drawCount.ref.value-Te*me,me=D.drawCount.ref.value,ee.drawCount=D.drawCount.ref.version),D.instanceCount.ref.version!==ee.instanceCount&&(k.instanceCount+=D.instanceCount.ref.value-Te,k.instancedDrawCount+=D.instanceCount.ref.value*me-Te*me,Te=D.instanceCount.ref.value,ee.instanceCount=D.instanceCount.ref.version);for(let de=0,ge=ie.length;de<ge;++de){const[ne,xe]=ie[de],fe=X[ne];if(fe.ref.version!==ee[ne]){if(xe.length>=fe.ref.value.length)xe.updateSubData(fe.ref.value,0,xe.length);else{xe.destroy();const{itemSize:he,divisor:Ee}=c[ne];ie[de][1]=I.attribute(fe.ref.value,he,Ee),Ie.attributes=!0}ee[ne]=fe.ref.version}}if(N&&D.elements.ref.version!==ee.elements&&(N.length>=D.elements.ref.value.length?N.updateSubData(D.elements.ref.value,0,N.length):(N.destroy(),N=I.elements(D.elements.ref.value),Ie.elements=!0),ee.elements=D.elements.ref.version),Ie.attributes||Ie.defines||Ie.elements)for(const de of a){const ge=le[de];ge&&ge.destroy(),le[de]=Q?I.vertexArray(J[de],ie,N):null}for(let de=0,ge=oe.length;de<ge;++de){const[ne,xe]=oe[de],fe=Z[ne];fe.ref.version!==ee[ne]&&(c[ne].kind!=="texture"?(xe.load(fe.ref.value),Ie.textures=!0):oe[de][1]=fe.ref.value,ee[ne]=fe.ref.version)}for(let de=0,ge=Y.length;de<ge;++de){const[ne,xe]=Y[de],fe=R[ne];fe.ref.version!==ee[ne]&&(c[ne].kind!=="texture"?(xe.load(fe.ref.value),Ie.textures=!0):Y[de][1]=fe.ref.value,ee[ne]=fe.ref.version)}for(let de=0,ge=$.length;de<ge;++de){const[ne,xe]=$[de];xe.ref.version!==ee[ne]&&(M.IQ.update(U[de][1],(0,x.Go)(xe.ref.value)),ee[ne]=xe.ref.version)}},destroy:()=>{if(!pe){for(const de of a){J[de].destroy();const ge=le[de];ge&&ge.destroy()}oe.forEach(([de,ge])=>{c[de].kind!=="texture"&&ge.destroy()}),Y.forEach(([de,ge])=>{c[de].kind!=="texture"&&ge.destroy()}),ie.forEach(([de,ge])=>ge.destroy()),N&&N.destroy(),k.drawCount-=me,k.instanceCount-=Te,k.instancedDrawCount-=Te*me,pe=!0}}}}}),26060:((De,ue,r)=>{r.d(ue,{X:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform vec2 uTexSizeInv;

uniform sampler2D tBlur1;
uniform sampler2D tBlur2;
uniform sampler2D tBlur3;
uniform sampler2D tBlur4;
uniform sampler2D tBlur5;
uniform float uBloomStrength;
uniform float uBloomRadius;
uniform float uBloomFactors[5];
uniform vec3 uBloomTints[5];

float lerpBloomFactor(const in float factor) {
    float mirrorFactor = 1.2 - factor;
    return mix(factor, mirrorFactor, uBloomRadius);
}

void main(void) {
    vec2 coords = gl_FragCoord.xy * uTexSizeInv;

    gl_FragColor = uBloomStrength * (
        lerpBloomFactor(uBloomFactors[0]) * vec4(uBloomTints[0], 1.0) * texture2D(tBlur1, coords) +
        lerpBloomFactor(uBloomFactors[1]) * vec4(uBloomTints[1], 1.0) * texture2D(tBlur2, coords) +
        lerpBloomFactor(uBloomFactors[2]) * vec4(uBloomTints[2], 1.0) * texture2D(tBlur3, coords) +
        lerpBloomFactor(uBloomFactors[3]) * vec4(uBloomTints[3], 1.0) * texture2D(tBlur4, coords) +
        lerpBloomFactor(uBloomFactors[4]) * vec4(uBloomTints[4], 1.0) * texture2D(tBlur5, coords)
    );
}
`}),26206:((De,ue,r)=>{r.d(ue,{A4:()=>v,Fy:()=>p,OK:()=>z,mO:()=>b});var e=r(72725),i=r(35427),T=r(12842),t=r(78589),M=r(1209),d=r(22646),_=r(7305),x=r(67875),C=r(23513),j=r(36493),E=r(70781),G=r(72562),z;(function(m){m[m.None=0]="None",m[m.Object=1]="Object",m[m.Instance=2]="Instance",m[m.Group=3]="Group"})(z||(z={}));var P;(function(m){m[m.None=0]="None",m[m.Depth=1]="Depth",m[m.Mask=2]="Mask"})(P||(P={}));const b={backgroundColor:M.t.Color((0,T.Q1)(0),{description:"Background color of the 3D canvas"}),pickingAlphaThreshold:M.t.Numeric(.5,{min:0,max:1,step:.01},{description:"The minimum opacity value needed for an object to be pickable."}),colorMarker:M.t.Boolean(!0,{description:"Enable color marker"}),highlightColor:M.t.Color(T.Q1.fromNormalizedRgb(1,.4,.6)),selectColor:M.t.Color(T.Q1.fromNormalizedRgb(.2,1,.1)),dimColor:M.t.Color(T.Q1.fromNormalizedRgb(1,1,1)),highlightStrength:M.t.Numeric(.3,{min:0,max:1,step:.1}),selectStrength:M.t.Numeric(.3,{min:0,max:1,step:.1}),dimStrength:M.t.Numeric(0,{min:0,max:1,step:.1}),markerPriority:M.t.Select(1,[[1,"Highlight"],[2,"Select"]]),xrayEdgeFalloff:M.t.Numeric(1,{min:0,max:3,step:.1}),celSteps:M.t.Numeric(5,{min:2,max:16,step:1}),exposure:M.t.Numeric(1,{min:0,max:3,step:.01}),light:M.t.ObjectList({inclination:M.t.Numeric(150,{min:0,max:180,step:1}),azimuth:M.t.Numeric(320,{min:0,max:360,step:1}),color:M.t.Color(T.Q1.fromNormalizedRgb(1,1,1)),intensity:M.t.Numeric(.6,{min:0,max:5,step:.01})},m=>T.Q1.toHexString(m.color),{defaultValue:[{inclination:150,azimuth:320,color:T.Q1.fromNormalizedRgb(1,1,1),intensity:.6}]}),ambientColor:M.t.Color(T.Q1.fromNormalizedRgb(1,1,1)),ambientIntensity:M.t.Numeric(.4,{min:0,max:2,step:.01}),enableAnimation:M.t.Boolean(!0,{description:"Enable time-based animations."})},V=(0,i.eB)(),h=(0,i.eB)();function y(m,g){const f=m.length,{direction:u,color:l}=g||{direction:new Array(f*3).fill(0),color:new Array(f*3).fill(0)};for(let A=0;A<f;++A){const c=m[A];i.eB.directionFromSpherical(V,(0,d.pu)(c.inclination),(0,d.pu)(c.azimuth),1),i.eB.toArray(V,u,A*3),i.eB.scale(h,T.Q1.toVec3Normalized(h,c.color),c.intensity),i.eB.toArray(h,l,A*3)}return{count:f,direction:u,color:l}}function p(m,g){const f=new Array(m.count*3);for(let u=0,l=m.count;u<l;++u)i.eB.fromArray(V,m.direction,u*3),i.eB.transformDirection(V,V,g),i.eB.toArray(V,f,u*3);return f}var v;(function(m){let g;(function(l){l[l.None=0]="None",l[l.BlendedFront=1]="BlendedFront",l[l.BlendedBack=2]="BlendedBack"})(g||(g={}));let f;(function(l){l[l.All=0]="All",l[l.Opaque=1]="Opaque",l[l.Transparent=2]="Transparent"})(f||(f={}));function u(l,A={}){const{gl:c,state:D,stats:F}=l,a=M.t.merge(b,M.t.getDefaultValues(b),A),B=y(a.light),O=(0,e.LM)(),k=i.ZY.create(c.drawingBufferWidth,c.drawingBufferHeight),H=T.Q1.toVec3Normalized((0,i.eB)(),a.backgroundColor);let I=!1,L=null;const Q=l.resources.texture("image-uint8","rgba","ubyte","nearest");Q.define(1,1),Q.load({array:new Uint8Array([255,255,255,255]),width:1,height:1});const S=[["tDepth",Q]],W=(0,i.$I)(),X=(0,i.$I)(),w=(0,i.$I)(),Z=(0,i.$I)(),R=(0,i.$I)(),K=(0,i.$I)(),o=(0,i.$I)(),s=(0,i.$I)(),se=(0,i.$I)(),ce=(0,i.$I)(),$=(0,i.$I)(),U=(0,i.eB)(),q=(0,i.eB)(),ee=(0,i.eB)(),ae=(0,E.i)(),J=(0,i.ZY)(),oe=(0,j.Q)();let Y=1;const ie=(0,G.f8)(),n=(0,i.eB)();i.eB.scale(n,T.Q1.toArrayNormalized(a.ambientColor,n,0),a.ambientIntensity);const N={uDrawId:t.IQ.create(0),uModel:t.IQ.create(i.$I.identity()),uView:t.IQ.create(X),uInvView:t.IQ.create(w),uModelView:t.IQ.create(Z),uInvModelView:t.IQ.create(R),uInvProjection:t.IQ.create(K),uProjection:t.IQ.create((0,i.$I)()),uModelViewProjection:t.IQ.create(o),uInvModelViewProjection:t.IQ.create(s),uHasHeadRotation:t.IQ.create(!1),uInvHeadRotation:t.IQ.create(se),uHasEyeCamera:t.IQ.create(!1),uModelViewEye:t.IQ.create(ce),uInvModelViewEye:t.IQ.create($),uIsAsymmetricProjection:t.IQ.create(!1),uIsOrtho:t.IQ.create(1),uViewOffset:t.IQ.create(J),uModelScale:t.IQ.create(1),uPixelRatio:t.IQ.create(l.pixelRatio),uViewport:t.IQ.create(e.LM.toVec4((0,i.Zb)(),O)),uDrawingBufferSize:t.IQ.create(k),uCameraPosition:t.IQ.create(q),uCameraDir:t.IQ.create(U),uCameraPlane:t.IQ.create(E.i.toArray(ae,(0,i.Zb)(),0)),uNear:t.IQ.create(1),uFar:t.IQ.create(1e4),uFog:t.IQ.create(!0),uFogNear:t.IQ.create(1),uFogFar:t.IQ.create(1e4),uFogColor:t.IQ.create(H),uRenderMask:t.IQ.create(0),uMarkingDepthTest:t.IQ.create(!1),uPickType:t.IQ.create(z.None),uMarkingType:t.IQ.create(P.None),uTransparentBackground:t.IQ.create(!1),uLightDirection:t.IQ.create(B.direction),uLightColor:t.IQ.create(B.color),uAmbientColor:t.IQ.create(n),uPickingAlphaThreshold:t.IQ.create(a.pickingAlphaThreshold),uHighlightColor:t.IQ.create(T.Q1.toVec3Normalized((0,i.eB)(),a.highlightColor)),uSelectColor:t.IQ.create(T.Q1.toVec3Normalized((0,i.eB)(),a.selectColor)),uDimColor:t.IQ.create(T.Q1.toVec3Normalized((0,i.eB)(),a.dimColor)),uHighlightStrength:t.IQ.create(a.highlightStrength),uSelectStrength:t.IQ.create(a.selectStrength),uDimStrength:t.IQ.create(a.dimStrength),uMarkerPriority:t.IQ.create(a.markerPriority),uMarkerAverage:t.IQ.create(0),uXrayEdgeFalloff:t.IQ.create(a.xrayEdgeFalloff),uCelSteps:t.IQ.create(a.celSteps),uExposure:t.IQ.create(a.exposure),uTime:t.IQ.create(0),uEnableAnimation:t.IQ.create(a.enableAnimation)},re=Object.entries(N);let le=!0;const me=(te,Se,Ce)=>{var _e,be,Ae;if(te.state.disposed||!te.state.visible||!te.state.pickable&&Se==="pick"||!te.values.drawCount.ref.value||(G.f8.scaleNX(ie,te.values.boundingSphere.ref.value,Y),!j.Q.intersectsSphere3D(oe,ie)))return;const[Re,Fe]=te.values.uLod.ref.value;if(Re!==0||Fe!==0){const{center:Ke,radius:Xe}=ie,ye=E.i.distanceToPoint(ae,Ke);if(ye+Xe<Re*Y||ye-Xe>Fe*Y)return}if(Y===1){if(L!==null&&L(ie))return;const Ke=te.values.instanceGrid.ref.value.cellSize>0,Xe=te.values.uInstanceCount.ref.value>1;Ke&&(Xe||te.values.lodLevels)?te.cull(ae,oe,L,l.stats):te.uncull()}else if(te.values.lodLevels){const{center:Ke,radius:Xe}=ie,ye=E.i.distanceToPoint(ae,Ke);te.cullSimple(ye,Xe,Y)}else te.uncull();const je=te.getProgram(Se);if(D.currentProgramId!==je.id&&(le=!0,je.use()),le&&(je.setUniforms(re),je.bindTextures(S,0),le=!1),te.values.dGeometryType.ref.value==="directVolume"){if(Se!=="color")return;D.disable(c.CULL_FACE),D.frontFace(c.CCW)}else Ce===g.BlendedFront?(D.enable(c.CULL_FACE),!((_e=te.values.dFlipSided)===null||_e===void 0)&&_e.ref.value?(D.frontFace(c.CW),D.cullFace(c.FRONT)):(D.frontFace(c.CCW),D.cullFace(c.BACK))):Ce===g.BlendedBack?(D.enable(c.CULL_FACE),!((be=te.values.dFlipSided)===null||be===void 0)&&be.ref.value?(D.frontFace(c.CW),D.cullFace(c.BACK)):(D.frontFace(c.CCW),D.cullFace(c.FRONT))):(te.values.uDoubleSided?te.values.uDoubleSided.ref.value||te.values.hasReflection.ref.value?D.disable(c.CULL_FACE):D.enable(c.CULL_FACE):D.disable(c.CULL_FACE),!((Ae=te.values.dFlipSided)===null||Ae===void 0)&&Ae.ref.value?(D.frontFace(c.CW),D.cullFace(c.FRONT)):(D.frontFace(c.CCW),D.cullFace(c.BACK)));te.render(Se,S.length)},Te=(te,Se)=>{t.IQ.update(N.uView,te.view),t.IQ.update(N.uInvView,i.$I.invert(w,te.view)),t.IQ.update(N.uProjection,te.projection),t.IQ.update(N.uInvProjection,i.$I.invert(K,te.projection)),t.IQ.updateIfChanged(N.uIsOrtho,te.state.mode==="orthographic"?1:0),t.IQ.update(N.uViewOffset,te.viewOffset.enabled?i.ZY.set(J,te.viewOffset.offsetX*16,te.viewOffset.offsetY*16):i.ZY.set(J,0,0)),t.IQ.updateIfChanged(N.uModelScale,te.scale),t.IQ.update(N.uCameraPosition,i.$I.getTranslation(q,w)),i.eB.scale(ee,te.state.target,te.scale),i.eB.normalize(U,i.eB.sub(U,ee,q)),t.IQ.update(N.uCameraDir,U),t.IQ.updateIfChanged(N.uFar,te.far),t.IQ.updateIfChanged(N.uNear,te.near),t.IQ.updateIfChanged(N.uFog,te.state.fog>0),t.IQ.updateIfChanged(N.uFogFar,te.fogFar),t.IQ.updateIfChanged(N.uFogNear,te.fogNear),t.IQ.updateIfChanged(N.uTransparentBackground,I),j.Q.fromProjectionMatrix(oe,te.projectionView),E.i.copy(ae,oe[j.Q.PlaneIndex.Near]),ae.constant-=E.i.distanceToPoint(ae,q),t.IQ.update(N.uCameraPlane,E.i.toArray(ae,N.uCameraPlane.ref.value,0)),t.IQ.updateIfChanged(N.uMarkerAverage,Se.markerAverage),!i.$I.isZero(te.headRotation)?(t.IQ.updateIfChanged(N.uHasHeadRotation,!0),t.IQ.update(N.uInvHeadRotation,i.$I.invert(se,te.headRotation)),t.IQ.update(N.uLightDirection,p(B,se))):(t.IQ.updateIfChanged(N.uHasHeadRotation,!1),t.IQ.updateIfChanged(N.uInvHeadRotation,i.$I.id),t.IQ.update(N.uLightDirection,B.direction)),t.IQ.update(N.uIsAsymmetricProjection,te.isAsymmetricProjection)},Ie=(te,Se,Ce,_e,be)=>{(0,_.$6)(S,"tDepth",Ce||Q),Y=Se.scale,t.IQ.update(N.uModel,i.$I.scaleUniformly(W,te.view,Y)),t.IQ.update(N.uModelView,i.$I.mul(Z,Se.view,W)),t.IQ.update(N.uInvModelView,i.$I.invert(R,Z)),t.IQ.update(N.uModelViewProjection,i.$I.mul(o,Z,Se.projection)),t.IQ.update(N.uInvModelViewProjection,i.$I.invert(s,o)),t.IQ.updateIfChanged(N.uRenderMask,_e),t.IQ.updateIfChanged(N.uMarkingDepthTest,be),!i.$I.isZero(Se.viewEye)?(t.IQ.updateIfChanged(N.uHasEyeCamera,!0),t.IQ.update(N.uModelViewEye,i.$I.mul(ce,Se.viewEye,W)),t.IQ.update(N.uInvModelViewEye,i.$I.invert($,ce))):(t.IQ.updateIfChanged(N.uHasEyeCamera,!1),t.IQ.updateIfChanged(N.uModelViewEye,i.$I.id),t.IQ.updateIfChanged(N.uInvModelViewEye,i.$I.id)),D.enable(c.SCISSOR_TEST),D.colorMask(!0,!0,!0,!0);const{x:Re,y:Fe,width:ke,height:je}=O;D.viewport(Re,Fe,ke,je),D.scissor(Re,Fe,ke,je),le=!0,D.currentRenderItemId=-1},pe=function(te){var Se,Ce,_e,be;const Ae=(0,x.qE)(te.values.alpha.ref.value*te.state.alphaFactor,0,1),Re=((Se=te.values.dXrayShaded)===null||Se===void 0?void 0:Se.ref.value)==="on"||((Ce=te.values.dXrayShaded)===null||Ce===void 0?void 0:Ce.ref.value)==="inverted";return Ae===1&&te.values.transparencyAverage.ref.value!==1&&te.values.dGeometryType.ref.value!=="directVolume"&&((_e=te.values.dPointStyle)===null||_e===void 0?void 0:_e.ref.value)!=="fuzzy"&&!Re||((be=te.values.dTransparentBackfaces)===null||be===void 0?void 0:be.ref.value)==="opaque"},ve=function(te){var Se,Ce,_e;const be=(0,x.qE)(te.values.alpha.ref.value*te.state.alphaFactor,0,1),Ae=((Se=te.values.dXrayShaded)===null||Se===void 0?void 0:Se.ref.value)==="on"||((Ce=te.values.dXrayShaded)===null||Ce===void 0?void 0:Ce.ref.value)==="inverted";return be!==0&&(be<1||te.values.transparencyAverage.ref.value>0||te.values.dGeometryType.ref.value==="directVolume"||((_e=te.values.dPointStyle)===null||_e===void 0?void 0:_e.ref.value)==="fuzzy"||te.values.dGeometryType.ref.value==="text"||te.values.dGeometryType.ref.value==="image"||Ae)},de=function(te){return te.values.emissiveAverage.ref.value+te.values.uEmissive.ref.value>0},ge=(te,Se,Ce,_e)=>{C.g$&&l.timer.mark("Renderer.renderPick"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),Ie(te,Se,null,f.All,!1),t.IQ.updateIfChanged(N.uPickType,_e);const{renderables:be}=te;for(let Ae=0,Re=be.length;Ae<Re;++Ae)be[Ae].state.colorOnly||me(be[Ae],Ce,g.None);C.g$&&l.timer.markEnd("Renderer.renderPick")},ne=(te,Se)=>{C.g$&&l.timer.mark("Renderer.renderDepth"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),Ie(te,Se,null,f.All,!1);const{renderables:Ce}=te;for(let _e=0,be=Ce.length;_e<be;++_e)me(Ce[_e],"depth",g.None);C.g$&&l.timer.markEnd("Renderer.renderDepth")},xe=(te,Se)=>{C.g$&&l.timer.mark("Renderer.renderDepthOpaque"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),Ie(te,Se,null,f.Opaque,!1);const{renderables:Ce}=te;for(let _e=0,be=Ce.length;_e<be;++_e){const Ae=Ce[_e];pe(Ae)&&me(Ae,"depth",g.None)}C.g$&&l.timer.markEnd("Renderer.renderDepthOpaque")},fe=(te,Se)=>{C.g$&&l.timer.mark("Renderer.renderDepthOpaqueBack"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),D.depthFunc(c.GREATER),Ie(te,Se,null,f.Opaque,!1);const{renderables:Ce}=te;for(let _e=0,be=Ce.length;_e<be;++_e){const Ae=Ce[_e];pe(Ae)&&me(Ae,"depth",g.BlendedBack)}D.depthFunc(c.LESS),C.g$&&l.timer.markEnd("Renderer.renderDepthOpaqueBack")},he=(te,Se,Ce)=>{C.g$&&l.timer.mark("Renderer.renderDepthTransparent"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),Ie(te,Se,Ce,f.Transparent,!1);const{renderables:_e}=te;for(let be=0,Ae=_e.length;be<Ae;++be){const Re=_e[be];ve(Re)&&me(Re,"depth",g.None)}C.g$&&l.timer.markEnd("Renderer.renderDepthTransparent")},Ee=(te,Se)=>{C.g$&&l.timer.mark("Renderer.renderMarkingDepth"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),Ie(te,Se,null,f.All,!1),t.IQ.updateIfChanged(N.uMarkingType,P.Depth);const{renderables:Ce}=te;for(let _e=0,be=Ce.length;_e<be;++_e){const Ae=Ce[_e];(0,x.qE)(Ae.values.alpha.ref.value*Ae.state.alphaFactor,0,1)!==0&&Ae.values.transparencyAverage.ref.value!==1&&Ae.values.markerAverage.ref.value!==1&&me(Ce[_e],"marking",g.None)}C.g$&&l.timer.markEnd("Renderer.renderMarkingDepth")},Le=(te,Se,Ce)=>{C.g$&&l.timer.mark("Renderer.renderMarkingMask"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),Ie(te,Se,Ce,f.All,!!Ce),t.IQ.updateIfChanged(N.uMarkingType,P.Mask);const{renderables:_e}=te;for(let be=0,Ae=_e.length;be<Ae;++be)_e[be].values.markerAverage.ref.value>0&&me(_e[be],"marking",g.None);C.g$&&l.timer.markEnd("Renderer.renderMarkingMask")},Pe=(te,Se,Ce,_e)=>{C.g$&&l.timer.mark("Renderer.renderEmissiveOpaque"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),_e?(D.depthMask(!1),D.depthFunc(c.LEQUAL)):D.depthMask(!0),Ie(te,Se,Ce,f.Opaque,!1);const{renderables:be}=te;for(let Ae=0,Re=be.length;Ae<Re;++Ae){const Fe=be[Ae];pe(Fe)&&(!_e||de(Fe))&&me(Fe,"emissive",g.None)}_e&&(D.depthFunc(c.LESS),D.depthMask(!0)),C.g$&&l.timer.markEnd("Renderer.renderEmissiveOpaque")},Be=(te,Se,Ce)=>{C.g$&&l.timer.mark("Renderer.renderEmissiveTransparent");const _e=l.extensions.blendMinMax;D.enable(c.BLEND),D.blendFunc(c.ONE,c.ONE),_e&&D.blendEquation(_e.MAX),D.enable(c.DEPTH_TEST),D.depthMask(!1),Ie(te,Se,Ce,f.Transparent,!1);const{renderables:be}=te;for(let Ae=0,Re=be.length;Ae<Re;++Ae){const Fe=be[Ae];ve(Fe)&&Fe.values.dGeometryType.ref.value!=="directVolume"&&de(Fe)&&me(Fe,"emissive",g.None)}_e&&D.blendEquation(c.FUNC_ADD),C.g$&&l.timer.markEnd("Renderer.renderEmissiveTransparent")},Ge=(te,Se)=>{C.g$&&l.timer.mark("Renderer.renderTracing"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),Ie(te,Se,null,f.Opaque,!1);const{renderables:Ce}=te;for(let _e=0,be=Ce.length;_e<be;++_e){const Ae=Ce[_e];pe(Ae)&&me(Ae,"tracing",g.None)}C.g$&&l.timer.markEnd("Renderer.renderTracing")},Me=(te,Se)=>{te.hasOpaque&&ze(te,Se),te.opacityAverage<1&&Ue(te,Se)},ze=(te,Se)=>{C.g$&&l.timer.mark("Renderer.renderOpaque"),D.disable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!0),Ie(te,Se,null,f.Opaque,!1);const{renderables:Ce}=te;for(let _e=0,be=Ce.length;_e<be;++_e){const Ae=Ce[_e];pe(Ae)&&me(Ae,"color",g.None)}C.g$&&l.timer.markEnd("Renderer.renderOpaque")},Ue=(te,Se)=>{var Ce,_e;C.g$&&l.timer.mark("Renderer.renderBlendedTransparent"),I?D.blendFunc(c.ONE,c.ONE_MINUS_SRC_ALPHA):D.blendFuncSeparate(c.SRC_ALPHA,c.ONE_MINUS_SRC_ALPHA,c.ONE,c.ONE_MINUS_SRC_ALPHA),D.enable(c.BLEND),D.enable(c.DEPTH_TEST),D.depthMask(!1),Ie(te,Se,null,f.Transparent,!1);const{renderables:be}=te;for(let Ae=0,Re=be.length;Ae<Re;++Ae){const Fe=be[Ae];ve(Fe)&&(!((Ce=Fe.values.uDoubleSided)===null||Ce===void 0)&&Ce.ref.value?(((_e=Fe.values.dTransparentBackfaces)===null||_e===void 0?void 0:_e.ref.value)!=="opaque"&&me(Fe,"color",g.BlendedBack),me(Fe,"color",g.BlendedFront)):me(Fe,"color",g.None))}C.g$&&l.timer.markEnd("Renderer.renderBlendedTransparent")};return{clear:(te,Se,Ce)=>{D.enable(c.SCISSOR_TEST),D.enable(c.DEPTH_TEST),D.colorMask(!0,!0,!0,!0),D.depthMask(!0),Ce||I&&!Se?D.clearColor(0,0,0,0):te?D.clearColor(H[0],H[1],H[2],1):D.clearColor(1,1,1,1),c.clear(c.COLOR_BUFFER_BIT|c.DEPTH_BUFFER_BIT)},clearDepth:(te=!1)=>{D.enable(c.SCISSOR_TEST),D.enable(c.DEPTH_TEST),D.depthMask(!0),te?(D.colorMask(!0,!0,!0,!0),D.clearColor(1,1,1,1),c.clear(c.COLOR_BUFFER_BIT|c.DEPTH_BUFFER_BIT)):c.clear(c.DEPTH_BUFFER_BIT)},update:Te,renderPick:ge,renderDepth:ne,renderDepthOpaque:xe,renderDepthOpaqueBack:fe,renderDepthTransparent:he,renderMarkingDepth:Ee,renderMarkingMask:Le,renderEmissiveOpaque:Pe,renderEmissiveTransparent:Be,renderTracing:Ge,renderBlended:Me,renderOpaque:ze,renderBlendedTransparent:Ue,renderVolume:(te,Se,Ce)=>{C.g$&&l.timer.mark("Renderer.renderVolume"),D.blendFunc(c.ONE,c.ONE_MINUS_SRC_ALPHA),D.enable(c.BLEND),D.disable(c.DEPTH_TEST),D.depthMask(!1),Ie(te,Se,Ce,f.Transparent,!1);const{renderables:_e}=te;for(let be=0,Ae=_e.length;be<Ae;++be){const Re=_e[be];Re.values.dGeometryType.ref.value==="directVolume"&&me(Re,"color",g.None)}C.g$&&l.timer.markEnd("Renderer.renderVolume")},renderWboitTransparent:(te,Se,Ce)=>{C.g$&&l.timer.mark("Renderer.renderWboitTransparent"),Ie(te,Se,Ce,f.Transparent,!1);const{renderables:_e}=te;for(let be=0,Ae=_e.length;be<Ae;++be){const Re=_e[be];ve(Re)&&me(Re,"color",g.None)}C.g$&&l.timer.markEnd("Renderer.renderWboitTransparent")},renderDpoitTransparent:(te,Se,Ce,_e)=>{C.g$&&l.timer.mark("Renderer.renderDpoitTransparent"),D.enable(c.BLEND),(0,_.$6)(S,"tDpoitDepth",_e.depth),(0,_.$6)(S,"tDpoitFrontColor",_e.frontColor),(0,_.$6)(S,"tDpoitBackColor",_e.backColor),Ie(te,Se,Ce,f.Transparent,!1);const{renderables:be}=te;for(let Ae=0,Re=be.length;Ae<Re;++Ae){const Fe=be[Ae];ve(Fe)&&me(Fe,"color",g.None)}C.g$&&l.timer.markEnd("Renderer.renderDpoitTransparent")},setTime:te=>{t.IQ.updateIfChanged(N.uTime,te)},setProps:te=>{te.backgroundColor!==void 0&&te.backgroundColor!==a.backgroundColor&&(a.backgroundColor=te.backgroundColor,T.Q1.toVec3Normalized(H,a.backgroundColor),t.IQ.update(N.uFogColor,i.eB.copy(N.uFogColor.ref.value,H))),te.pickingAlphaThreshold!==void 0&&te.pickingAlphaThreshold!==a.pickingAlphaThreshold&&(a.pickingAlphaThreshold=te.pickingAlphaThreshold,t.IQ.update(N.uPickingAlphaThreshold,a.pickingAlphaThreshold)),te.colorMarker!==void 0&&te.colorMarker!==a.colorMarker&&(a.colorMarker=te.colorMarker),te.highlightColor!==void 0&&te.highlightColor!==a.highlightColor&&(a.highlightColor=te.highlightColor,t.IQ.update(N.uHighlightColor,T.Q1.toVec3Normalized(N.uHighlightColor.ref.value,a.highlightColor))),te.selectColor!==void 0&&te.selectColor!==a.selectColor&&(a.selectColor=te.selectColor,t.IQ.update(N.uSelectColor,T.Q1.toVec3Normalized(N.uSelectColor.ref.value,a.selectColor))),te.dimColor!==void 0&&te.dimColor!==a.dimColor&&(a.dimColor=te.dimColor,t.IQ.update(N.uDimColor,T.Q1.toVec3Normalized(N.uDimColor.ref.value,a.dimColor))),te.highlightStrength!==void 0&&te.highlightStrength!==a.highlightStrength&&(a.highlightStrength=te.highlightStrength,t.IQ.update(N.uHighlightStrength,a.highlightStrength)),te.selectStrength!==void 0&&te.selectStrength!==a.selectStrength&&(a.selectStrength=te.selectStrength,t.IQ.update(N.uSelectStrength,a.selectStrength)),te.dimStrength!==void 0&&te.dimStrength!==a.dimStrength&&(a.dimStrength=te.dimStrength,t.IQ.update(N.uDimStrength,a.dimStrength)),te.markerPriority!==void 0&&te.markerPriority!==a.markerPriority&&(a.markerPriority=te.markerPriority,t.IQ.update(N.uMarkerPriority,a.markerPriority)),te.xrayEdgeFalloff!==void 0&&te.xrayEdgeFalloff!==a.xrayEdgeFalloff&&(a.xrayEdgeFalloff=te.xrayEdgeFalloff,t.IQ.update(N.uXrayEdgeFalloff,a.xrayEdgeFalloff)),te.celSteps!==void 0&&te.celSteps!==a.celSteps&&(a.celSteps=te.celSteps,t.IQ.update(N.uCelSteps,a.celSteps)),te.exposure!==void 0&&te.exposure!==a.exposure&&(a.exposure=te.exposure,t.IQ.update(N.uExposure,a.exposure)),te.light!==void 0&&!(0,t.bD)(te.light,a.light)&&(a.light=te.light,Object.assign(B,y(te.light,B)),t.IQ.update(N.uLightDirection,B.direction),t.IQ.update(N.uLightColor,B.color)),te.ambientColor!==void 0&&te.ambientColor!==a.ambientColor&&(a.ambientColor=te.ambientColor,i.eB.scale(n,T.Q1.toArrayNormalized(a.ambientColor,n,0),a.ambientIntensity),t.IQ.update(N.uAmbientColor,n)),te.ambientIntensity!==void 0&&te.ambientIntensity!==a.ambientIntensity&&(a.ambientIntensity=te.ambientIntensity,i.eB.scale(n,T.Q1.toArrayNormalized(a.ambientColor,n,0),a.ambientIntensity),t.IQ.update(N.uAmbientColor,n)),te.enableAnimation!==void 0&&te.enableAnimation!==a.enableAnimation&&(a.enableAnimation=te.enableAnimation,t.IQ.update(N.uEnableAnimation,a.enableAnimation))},setViewport:(te,Se,Ce,_e)=>{D.viewport(te,Se,Ce,_e),D.scissor(te,Se,Ce,_e),(te!==O.x||Se!==O.y||Ce!==O.width||_e!==O.height)&&(e.LM.set(O,te,Se,Ce,_e),t.IQ.update(N.uViewport,i.Zb.set(N.uViewport.ref.value,te,Se,Ce,_e)))},setTransparentBackground:te=>{I=te},setDrawingBufferSize:(te,Se)=>{(te!==k[0]||Se!==k[1])&&t.IQ.update(N.uDrawingBufferSize,i.ZY.set(k,te,Se))},setPixelRatio:te=>{t.IQ.update(N.uPixelRatio,te)},setOcclusionTest:te=>{L=te},props:a,get stats(){return{programCount:l.stats.resourceCounts.program,shaderCount:l.stats.resourceCounts.shader,attributeCount:l.stats.resourceCounts.attribute,elementsCount:l.stats.resourceCounts.elements,framebufferCount:l.stats.resourceCounts.framebuffer,renderbufferCount:l.stats.resourceCounts.renderbuffer,textureCount:l.stats.resourceCounts.texture,vertexArrayCount:l.stats.resourceCounts.vertexArray,drawCount:F.drawCount,instanceCount:F.instanceCount,instancedDrawCount:F.instancedDrawCount}},get light(){return B},get ambientColor(){return N.uAmbientColor.ref.value},dispose:()=>{}}}m.create=u})(v||(v={}))}),26822:((De,ue,r)=>{r.d(ue,{am:()=>d,dL:()=>t,gL:()=>T,xN:()=>M});var e=r(78589),i=r(1209);function T(){return i.t.Group({wiggleMode:i.t.Select("position",[["position","Position"],["group","Group"]],{description:"Noise seeding mode. Position: spatially correlated (nearby atoms move together). Group: per-group independent noise."}),wiggleSpeed:i.t.Numeric(7,{min:0,max:10,step:.1},{description:"Speed of vertex wiggle animation."}),wiggleAmplitude:i.t.Numeric(0,{min:0,max:5,step:.01},{description:"Amplitude of vertex wiggle animation."}),wiggleFrequency:i.t.Numeric(.2,{min:.01,max:2,step:.01},{description:"Spatial frequency of vertex wiggle noise (position mode). Lower values correlate nearby atoms more."}),tumbleSpeed:i.t.Numeric(1,{min:0,max:10,step:.1},{description:"Speed of instance tumble animation."}),tumbleAmplitude:i.t.Numeric(0,{min:0,max:10,step:.1},{description:"Amplitude of instance tumble animation. In \xC5ngstr\xF6ms of implied surface displacement."}),tumbleFrequency:i.t.Numeric(.2,{min:0,max:2,step:.01},{description:"Spatial frequency multiplier for tumble noise."})})}function t(_,x){return _.wiggleMode===x.wiggleMode&&_.wiggleSpeed===x.wiggleSpeed&&_.wiggleAmplitude===x.wiggleAmplitude&&_.wiggleFrequency===x.wiggleFrequency&&_.tumbleSpeed===x.tumbleSpeed&&_.tumbleAmplitude===x.tumbleAmplitude&&_.tumbleFrequency===x.tumbleFrequency}function M(_){return{uWiggleSpeed:e.IQ.create(_.wiggleSpeed),uWiggleAmplitude:e.IQ.create(_.wiggleAmplitude),uWiggleFrequency:e.IQ.create(_.wiggleFrequency),uWiggleMode:e.IQ.create(_.wiggleMode==="position"?0:1),uTumbleSpeed:e.IQ.create(_.tumbleSpeed),uTumbleAmplitude:e.IQ.create(_.tumbleAmplitude),uTumbleFrequency:e.IQ.create(_.tumbleFrequency)}}function d(_,x){e.IQ.updateIfChanged(_.uWiggleSpeed,x.wiggleSpeed),e.IQ.updateIfChanged(_.uWiggleAmplitude,x.wiggleAmplitude),e.IQ.updateIfChanged(_.uWiggleFrequency,x.wiggleFrequency),e.IQ.updateIfChanged(_.uWiggleMode,x.wiggleMode==="position"?0:1),e.IQ.updateIfChanged(_.uTumbleSpeed,x.tumbleSpeed),e.IQ.updateIfChanged(_.uTumbleAmplitude,x.tumbleAmplitude),e.IQ.updateIfChanged(_.uTumbleFrequency,x.tumbleFrequency)}}),27722:((De,ue,r)=>{r.d(ue,{b:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

#include common

uniform sampler2D tColor;
uniform sampler2D tDepthOpaque;
uniform sampler2D tDepthTransparent;

uniform vec2 uTexSize;
uniform vec4 uBounds;

uniform float uBlurSpread;
uniform float uInFocus;
uniform float uPPM;

uniform float uNear; // Near plane
uniform float uFar;  // Far plane

uniform mat4 uInvProjection; // Inverse projection
uniform mat4 uProjection; // projection

uniform int uMode; // 0-planar, 1-spherical
uniform vec3 uCenter; // Center of focus sphere in view space

// Function to convert depth value from depth buffer to view space Z
float getViewZ(const in float depth) {
    #if dOrthographic == 1
        return orthographicDepthToViewZ(depth, uNear, uFar);
    #else
        return perspectiveDepthToViewZ(depth, uNear, uFar);
    #endif
}

// Retrieve depth from opaque depth texture
float getDepthOpaque(const in vec2 coords) {
    #ifdef depthTextureSupport
        return texture2D(tDepthOpaque, coords).r;
    #else
        return unpackRGBAToDepth(texture2D(tDepthOpaque, coords));
    #endif
}

// Retrieve depth from transparent depth texture
float getDepthTransparent(const in vec2 coords) {
    return unpackRGBAToDepthWithAlpha(texture2D(tDepthTransparent, coords)).x;
}

bool isBackground(const in float depth) {
    return depth == 1.0;
}

float getDepth(const in vec2 coords) {
    return min(getDepthOpaque(coords), getDepthTransparent(coords));
}

float getCOC(vec2 uv) {
    float depth = getDepth(uv);
    float viewDist = getViewZ(depth);
    vec3 aposition = screenSpaceToViewSpace(vec3(uv.xy, depth), uInvProjection);
    float focusDist = length(aposition - uCenter);
    float coc = 0.0;  // Circle of Confusion
    if (uMode == 0) { // planar Depth of field
        coc = (abs(viewDist) - uInFocus) / uPPM;  //focus distance, focus range
    } else if(uMode == 1) { // spherical Depth of field
        coc = focusDist / uPPM ;
    }
    coc = clamp(coc, -1.0, 1.0);
    return coc;
}

// Simple box blur for blurring the image
vec3 getBlurredImage(vec2 coords) {
    vec4 blurColor = vec4(0);
    vec2 texelSize = vec2(1.0 / uTexSize.x, 1.0 / uTexSize.y);
    float count = 0.0;
    for (int x = 0; x < int(dBlurSize); x++) {
        for (int y = 0; y < int(dBlurSize); y++) {
            vec2 offset = vec2(float(x) - float(dBlurSize) / 2.0, float(y) - float(dBlurSize) / 2.0);
            vec2 uvPixel = coords.xy + offset * texelSize * uBlurSpread;
            float coc = getCOC(uvPixel);
            coc = smoothstep(0.0, 1.0, abs(coc));
            // mix blurColor with new color with weight coc
            blurColor.rgb = blurColor.rgb + texture2D(tColor, uvPixel).xyz * coc;
            count+=coc;
        }
    }
    blurColor = blurColor / count;
    return blurColor.rgb;
}

// simplification from https://catlikecoding.com/unity/tutorials/advanced-rendering/depth-of-field/
void main() {
    vec2 uv = gl_FragCoord.xy / uTexSize;
    vec4 color = texture2D(tColor, uv);
    float depth = getDepth(uv);

    float viewDist = getViewZ(depth);

    vec3 aposition = screenSpaceToViewSpace(vec3(uv.xy, depth), uInvProjection);
    float focusDist = length(aposition - uCenter);
    vec3 blurColor = getBlurredImage(uv);

    float coc = getCOC(uv); // Circle of Confusion

    // for debugging the coc
    // color.rgb = (coc < 0.0) ? (1.0 - abs(coc)) * vec3(1.0,0.0,0.0) : vec3(0.0, 1.0 - coc, 0.0) ;//mix(color.rgb, blurColor.rgb, abs(coc));
    color.rgb = mix(color.rgb, blurColor, smoothstep(0.0, 1.0, abs(coc))); // Smooth blending based on CoC
    gl_FragColor = color;
}
`}),28018:((De,ue,r)=>{r.d(ue,{t:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

#include common

uniform sampler2D tDepth;
uniform vec2 uTexSize;
uniform vec4 uBounds;

uniform float uNear;
uniform float uFar;

#if dLightCount != 0
    uniform vec3 uLightDirection[dLightCount];
    uniform vec3 uLightColor[dLightCount];
#endif

uniform vec3 uAmbientColor;

uniform mat4 uProjection;
uniform mat4 uInvProjection;

uniform float uMaxDistance;
uniform float uTolerance;

// Map full [0,1] coords -> bounds [0,1] coords
vec2 fullCoordsToBoundsCoords(vec2 fullCoords) {
    return (fullCoords - uBounds.xy) / (uBounds.zw - uBounds.xy);
}

// Map bounds [0,1] coords -> full [0,1] coords
vec2 boundsCoordsToFullCoords(vec2 boundsCoords) {
    return uBounds.xy + (uBounds.zw - uBounds.xy) * boundsCoords;
}

bool isBackground(const in float depth) {
    return depth == 1.0;
}

bool outsideBounds(const in vec2 p) {
    return p.x < uBounds.x || p.y < uBounds.y || p.x > uBounds.z || p.y > uBounds.w;
}

float getViewZ(const in float depth) {
    #if dOrthographic == 1
        return orthographicDepthToViewZ(depth, uNear, uFar);
    #else
        return perspectiveDepthToViewZ(depth, uNear, uFar);
    #endif
}

float getDepth(const in vec2 coords) {
    #ifdef depthTextureSupport
        return texture2D(tDepth, coords).r;
    #else
        return unpackRGBAToDepth(texture2D(tDepth, coords));
    #endif
}

float screenFade(const in vec2 coords) {
    vec2 c = (coords - uBounds.xy) / (uBounds.zw - uBounds.xy);
    vec2 fade = max(12.0 * abs(c - 0.5) - 5.0, vec2(0.0));
    return saturate(1.0 - dot(fade, fade));
}

// based on https://panoskarabelas.com/posts/screen_space_shadows/
vec3 screenSpaceShadow(const in vec3 position, const in vec3 lightDirection, const in vec3 lightColor, const in float stepLength) {
    // Ray position and direction (in view-space)
    vec3 rayPos = position;
    vec3 rayDir = -lightDirection;

    // Compute ray step
    vec3 rayStep = rayDir * stepLength;

    // Ray march towards the light
    vec4 rayCoords = vec4(0.0);
    for (int i = 0; i < dSteps; ++i) {
        // Step the ray
        rayPos += rayStep;

        rayCoords = uProjection * vec4(rayPos, 1.0);
        rayCoords.xyz = (rayCoords.xyz / rayCoords.w) * 0.5 + 0.5;
        rayCoords.xy = boundsCoordsToFullCoords(rayCoords.xy);

        if (outsideBounds(rayCoords.xy)) {
            return lightColor;
        }

        // Compute the difference between the ray's and the camera's depth
        float depth = getDepth(rayCoords.xy);
        float viewZ = getViewZ(depth);
        float zDelta = rayPos.z - viewZ;

        if (zDelta < uTolerance) {
            // Fade out as we approach the edges of the screen
            return mix(vec3(0.0), lightColor, 1.0 - screenFade(rayCoords.xy));
        }
    }

    return lightColor;
}

void main(void) {
    vec2 invTexSize = 1.0 / uTexSize;
    vec2 selfCoords = gl_FragCoord.xy * invTexSize;
    float selfDepth = getDepth(selfCoords);

    if (isBackground(selfDepth)) {
        gl_FragColor = vec4(0.0);
        return;
    }

    vec2 selfBoundsCoords = fullCoordsToBoundsCoords(selfCoords);
    if (any(lessThan(selfBoundsCoords, vec2(0.0))) || any(greaterThan(selfBoundsCoords, vec2(1.0)))) {
        gl_FragColor = vec4(0.0);
        return;
    }

    vec3 selfViewPos = screenSpaceToViewSpace(vec3(selfBoundsCoords, selfDepth), uInvProjection);
    float stepLength = uMaxDistance / float(dSteps);

    float l = length(uAmbientColor);
    float a = l;
    #if dLightCount != 0
        vec3 s;
        #pragma unroll_loop_start
        for (int i = 0; i < dLightCount; ++i) {
            s = screenSpaceShadow(selfViewPos, uLightDirection[i], uLightColor[i], stepLength);
            l += length(s);
            a += length(uLightColor[i]);
        }
        #pragma unroll_loop_end
    #endif

    gl_FragColor = vec4(l / a);
}
`}),28423:((De,ue,r)=>{r.d(ue,{Y0:()=>p,Y3:()=>g,iy:()=>f,jH:()=>y,sF:()=>V,uE:()=>h});var e=r(78589),i=r(36388),T=r(1209),t=r(10269),M=r(54802),d=r(89448),_=r(59359),x=r(73193),C=r(67875),j=r(88169),E=r(11538),G=r(57770),z=r(61459);const b=Object.keys({custom:{},auto:{},highest:{},higher:{},high:{},medium:{},low:{},lower:{},lowest:{}}),V=T.t.arrayToOptions(b),h={smoothColors:T.t.MappedStatic("auto",{auto:T.t.Group({}),on:T.t.Group({resolutionFactor:T.t.Numeric(2,{min:.5,max:6,step:.1}),sampleStride:T.t.Numeric(3,{min:1,max:12,step:1})}),off:T.t.Group({})})};function y(u){return!!u.smoothColors}function p(u,l,A){if((u.name==="on"||u.name==="auto"&&l)&&A&&A<3){let c=3;return u.name==="on"?(A*=u.params.resolutionFactor,c=u.params.sampleStride):(A*=2-(0,C.TF)(0,1.1,A),A=Math.max(.5,A),A>1.2&&(c=2)),{resolution:A,stride:c}}}const v=[[!0,"On"],[!1,"Off"],["auto","Auto"]],m=5e7;function g(u,l,A){return u==="auto"?l*A>m:u}var f;(function(u){u.MaterialCategory={category:"Material"},u.ShadingCategory={category:"Shading"},u.CullingLodCategory={category:"Culling & LOD"},u.CustomQualityParamInfo={category:"Custom Quality",hideIf:a=>typeof a.quality<"u"&&a.quality!=="custom"},u.Params={alpha:T.t.Numeric(1,{min:0,max:1,step:.01},{label:"Opacity",isEssential:!0,description:"How opaque/transparent the representation is rendered."}),quality:T.t.Select("auto",V,{isEssential:!0,description:"Visual/rendering quality of the representation."}),material:j.i.getParam(),clip:T.t.Group(E.B.Params),emissive:T.t.Numeric(0,{min:0,max:1,step:.01}),density:T.t.Numeric(.2,{min:0,max:1,step:.01},{description:"Density value to estimate object thickness."}),instanceGranularity:T.t.Select("auto",v,{description:"Use instance granularity for marker, transparency, clipping, overpaint, substance data to save memory. When set to `auto`, granularity is enabled if `groupCount * instanceCount` exceeds `AutoInstanceGranularityThreshold`."}),lod:T.t.Vec3((0,G.e)(),void 0,{...u.CullingLodCategory,description:"Level of detail.",fieldLabels:{x:"Min Distance",y:"Max Distance",z:"Overlap (Shader)"}}),cellSize:T.t.Numeric(200,{min:0,max:5e3,step:100},{...u.CullingLodCategory,description:"Instance grid cell size."}),batchSize:T.t.Numeric(2e3,{min:0,max:5e4,step:500},{...u.CullingLodCategory,description:"Instance grid batch size."})};function l(a=M.s.grey,B=1,O){O||(O=(0,t.Zk)());const k=(0,i.iQ)(1,O.instanceCount.ref.value,1,()=>d.LU,!1,()=>!1),H={color:(0,_.TA)({},{value:a,lightness:0,saturation:0}),size:(0,x.ru)({},{value:B})};return{transform:O,locationIterator:k,theme:H}}u.createSimple=l;function A(a,B){const O=E.B.getClip(a.clip);return{alpha:e.IQ.create(a.alpha),uAlpha:e.IQ.create(a.alpha),uVertexCount:e.IQ.create(B.vertexCount),uGroupCount:e.IQ.create(B.groupCount),drawCount:e.IQ.create(B.drawCount),uMetalness:e.IQ.create(a.material.metalness),uRoughness:e.IQ.create(a.material.roughness),uBumpiness:e.IQ.create(a.material.bumpiness),uEmissive:e.IQ.create(a.emissive),uDensity:e.IQ.create(a.density),dClipObjectCount:e.IQ.create(O.objects.count),dClipVariant:e.IQ.create(O.variant),uClipObjectType:e.IQ.create(O.objects.type),uClipObjectInvert:e.IQ.create(O.objects.invert),uClipObjectPosition:e.IQ.create(O.objects.position),uClipObjectRotation:e.IQ.create(O.objects.rotation),uClipObjectScale:e.IQ.create(O.objects.scale),uClipObjectTransform:e.IQ.create(O.objects.transform),instanceGranularity:e.IQ.create(g(a.instanceGranularity,B.groupCount,B.instanceCount)),uLod:e.IQ.create(z.Z.create(a.lod[0],a.lod[1],a.lod[2],0))}}u.createValues=A;function c(a,B){e.IQ.updateIfChanged(a.alpha,B.alpha),e.IQ.updateIfChanged(a.uMetalness,B.material.metalness),e.IQ.updateIfChanged(a.uRoughness,B.material.roughness),e.IQ.updateIfChanged(a.uBumpiness,B.material.bumpiness),e.IQ.updateIfChanged(a.uEmissive,B.emissive),e.IQ.updateIfChanged(a.uDensity,B.density);const O=E.B.getClip(B.clip);e.IQ.updateIfChanged(a.dClipObjectCount,O.objects.count),e.IQ.updateIfChanged(a.dClipVariant,O.variant),e.IQ.update(a.uClipObjectType,O.objects.type),e.IQ.update(a.uClipObjectInvert,O.objects.invert),e.IQ.update(a.uClipObjectPosition,O.objects.position),e.IQ.update(a.uClipObjectRotation,O.objects.rotation),e.IQ.update(a.uClipObjectScale,O.objects.scale),e.IQ.update(a.uClipObjectTransform,O.objects.transform),e.IQ.updateIfChanged(a.instanceGranularity,g(B.instanceGranularity,a.uGroupCount.ref.value,a.instanceCount.ref.value)),e.IQ.update(a.uLod,z.Z.set(a.uLod.ref.value,B.lod[0],B.lod[1],B.lod[2],0))}u.updateValues=c;function D(a={}){const B=a.alpha===void 0?!0:a.alpha===1;return{disposed:!1,visible:!0,alphaFactor:1,pickable:!0,colorOnly:!1,opaque:B,writeDepth:B}}u.createRenderableState=D;function F(a,B){a.opaque=B.alpha*a.alphaFactor>=1,a.writeDepth=a.opaque}u.updateRenderableState=F})(f||(f={}))}),29289:((De,ue,r)=>{r.d(ue,{y9:()=>l,Hb:()=>u,Jz:()=>A,GH:()=>c});var e=r(35427),i=r(79225),T=r(18836);const t={radiusTop:1,radiusBottom:1,height:1,radialSegments:8,heightSegments:1,topCap:!1,bottomCap:!1,thetaStart:0,thetaLength:Math.PI*2};function M(D){const{radiusTop:F,radiusBottom:a,height:B,radialSegments:O,heightSegments:k,topCap:H,bottomCap:I,thetaStart:L,thetaLength:Q}={...t,...D},S=[],W=[],X=[];let w=0;const Z=[],R=B/2;return K(),H&&F>0&&o(!0),I&&a>0&&o(!1),{vertices:new Float32Array(W),normals:new Float32Array(X),indices:new Uint32Array(S)};function K(){const s=e.eB.zero(),se=(a-F)/B;for(let ce=0;ce<=k;++ce){const $=[],U=ce/k,q=U*(a-F)+F;for(let ee=0;ee<=O;++ee){const J=ee/O*Q+L,oe=Math.sin(J),Y=Math.cos(J);W.push(q*oe,-U*B+R,q*Y),e.eB.normalize(s,e.eB.set(s,oe,se,Y)),X.push(...s),$.push(w++)}Z.push($)}for(let ce=0;ce<O;++ce)for(let $=0;$<k;++$){const U=Z[$][ce],q=Z[$+1][ce],ee=Z[$+1][ce+1],ae=Z[$][ce+1];S.push(U,q,ae),S.push(q,ee,ae)}}function o(s){const se=s===!0?F:a,ce=s===!0?1:-1,$=w;for(let q=1;q<=O;++q)W.push(0,R*ce,0),X.push(0,ce,0),++w;const U=w;for(let q=0;q<=O;++q){const ae=q/O*Q+L,J=Math.cos(ae),oe=Math.sin(ae);W.push(se*oe,R*ce,se*J),X.push(0,ce,0),++w}for(let q=0;q<O;++q){const ee=$+q,ae=U+q;s===!0?S.push(ae,ae+1,ee):S.push(ae+1,ae,ee)}}}var d=r(12528),_=r(73003),x=r(68947);const C=new Map,j=e.eB.create(0,1,0),E=(0,e.eB)(),G=(0,e.eB)(),z=(0,e.eB)(),P=(0,e.$I)(),b=(0,e.$I)(),V=(0,e.eB)(),h=(0,e.eB)(),y=(0,e.eB)();function p(D,F,a,B,O){return e.eB.setMagnitude(G,a,B/2),e.eB.add(z,F,G),O?e.eB.matchDirection(y,j,G):e.eB.copy(y,j),e.eB.set(V,1,B,1),e.eB.makeRotation(b,y,G),e.$I.scale(D,b,V),e.$I.setTranslation(D,z)}const v=new Int32Array(9);function m(D){var F,a,B,O,k,H,I,L,Q;return v[0]=Math.round(1e3*((F=D.radiusTop)!==null&&F!==void 0?F:t.radiusTop)),v[1]=Math.round(1e3*((a=D.radiusBottom)!==null&&a!==void 0?a:t.radiusBottom)),v[2]=Math.round(1e3*((B=D.height)!==null&&B!==void 0?B:t.height)),v[3]=(O=D.radialSegments)!==null&&O!==void 0?O:t.radialSegments,v[4]=(k=D.heightSegments)!==null&&k!==void 0?k:t.heightSegments,v[5]=((H=D.topCap)!==null&&H!==void 0?H:t.topCap)?1:0,v[6]=((I=D.bottomCap)!==null&&I!==void 0?I:t.bottomCap)?1:0,v[7]=Math.round(1e3*((L=D.thetaStart)!==null&&L!==void 0?L:t.thetaStart)),v[8]=Math.round(1e3*((Q=D.thetaLength)!==null&&Q!==void 0?Q:t.thetaLength)),(0,x.TI)(v)}function g(D){const F=m(D);let a=C.get(F);if(a===void 0){if(D.radialSegments&&D.radialSegments<=4){const B=Math.max(3,D.radialSegments),O=(0,d.My)((0,_.n)(B,!0,D.radiusTop),D);a=(0,T._2)(O,e.$I.rotX90)}else a=M(D);C.set(F,a)}return a}function f(D,F,a,B){const O=Vec3.distance(F,a);Vec3.sub(E,a,F),p(P,F,E,O,!1),MeshBuilder.addPrimitive(D,P,g(B))}function u(D,F,a,B){p(P,F.origin,F.direction,a,!1),i.P.addPrimitive(D,P,g(B))}function l(D,F,a,B,O){const k=e.eB.distance(F,a)*B;e.eB.sub(E,a,F),p(P,F,E,k,!0),i.P.addPrimitive(D,P,g(O))}function A(D,F,a,B,O,k){const H=e.eB.distance(F,a)*B,I=g(k);e.eB.sub(E,a,F),e.eB.add(h,F,O),p(P,h,E,H,!0),i.P.addPrimitive(D,P,I),e.eB.sub(h,F,O),p(P,h,E,H,!0),i.P.addPrimitive(D,P,I)}function c(D,F,a,B,O,k,H){const I=e.eB.distance(F,a)*B,L=O%2!==0,Q=Math.floor((O+1)/2);let S=I/(O+.5),W=g(H);e.eB.setMagnitude(E,e.eB.sub(E,a,F),S),e.eB.copy(h,F);for(let X=0;X<Q;++X)e.eB.add(h,h,E),L&&X===Q-1&&(!k&&H.topCap&&(H.topCap=!1,W=g(H)),S/=2),p(P,h,E,S,!1),i.P.addPrimitive(D,P,W),e.eB.add(h,h,E)}}),29420:((De,ue,r)=>{r.d(ue,{UC:()=>V,az:()=>G,wV:()=>P});var e=r(35427),i=r(18836),T=r(73003),t=r(11109);const M=(0,e.eB)(),d=(0,e.eB)(),_=(0,e.eB)(),x=(0,e.eB)(),C=(0,T.n)(4,!0);function j(h){const p=h?36:24,v=(0,i.nT)(12,p);for(let m=0;m<4;++m){const g=(m+1)%4;e.eB.set(M,C[m*3],C[m*3+1],-.5),e.eB.set(d,C[g*3],C[g*3+1],-.5),e.eB.set(_,C[g*3],C[g*3+1],.5),e.eB.set(x,C[m*3],C[m*3+1],.5),h?v.add(M,d,_):v.addQuad(M,d,_,x)}return e.eB.set(M,C[0],C[1],-.5),e.eB.set(d,C[3],C[4],-.5),e.eB.set(_,C[6],C[7],-.5),e.eB.set(x,C[9],C[10],-.5),h?v.add(_,d,M):v.addQuad(x,_,d,M),e.eB.set(M,C[0],C[1],.5),e.eB.set(d,C[3],C[4],.5),e.eB.set(_,C[6],C[7],.5),e.eB.set(x,C[9],C[10],.5),h?v.add(M,d,_):v.addQuad(M,d,_,x),v.getPrimitive()}let E;function G(){return E||(E=j(!1)),E}let z;function P(){return z||(z=j(!0)),z}let b;function V(){return b||(b=(0,t.L3)([.5,.5,-.5,-.5,.5,-.5,-.5,-.5,-.5,.5,-.5,-.5,.5,.5,.5,-.5,.5,.5,-.5,-.5,.5,.5,-.5,.5],[0,4,1,5,2,6,3,7,0,1,1,2,2,3,3,0,4,5,5,6,6,7,7,4])),b}}),30229:((De,ue,r)=>{r.d(ue,{UT:()=>fe,m5:()=>Pe,u3:()=>Be,wv:()=>Ee,uO:()=>Le,g2:()=>ne,NG:()=>ve,n5:()=>xe,G7:()=>he,NB:()=>Se});var e=r(49574),i=r(92313),T=r(23144);const t=`
float preFogAlpha = gl_FragColor.a;
if (uFog) {
    float viewZ = depthToViewZ(uIsOrtho, fragmentDepth, uNear, uFar);
    float fogFactor = smoothstep(uFogNear, uFogFar, abs(viewZ));
    float fogAlpha = (1.0 - fogFactor) * gl_FragColor.a;
    if (!uTransparentBackground) {
        if (gl_FragColor.a < 1.0) {
            // transparent objects are blended with background color
            gl_FragColor.a = fogAlpha;
        } else {
            // mix opaque objects with background color
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, fogFactor);
        }
    } else {
        #if defined(dRenderVariant_colorDpoit) && !defined(dGeometryType_directVolume)
            if (gl_FragColor.a < 1.0) {
                // transparent objects are blended with background color
                gl_FragColor.a = fogAlpha;
            } else {
                // opaque objects need to be pre-multiplied alpha
                gl_FragColor.rgb *= fogAlpha;
                gl_FragColor.a = fogAlpha;
            }
        #else
            // pre-multiplied alpha expected for transparent background
            gl_FragColor.rgb *= fogAlpha;
            gl_FragColor.a = fogAlpha;
        #endif
    }
} else if (uTransparentBackground) {
    #if !defined(dRenderVariant_colorDpoit) && !defined(dGeometryType_directVolume)
        // pre-multiplied alpha expected for transparent background
        gl_FragColor.rgb *= gl_FragColor.a;
    #endif
}
`,M=`
if (interior) {
    material.rgb = mix(material.rgb, uInteriorColor.rgb, uInteriorColor.a);

    float isf = clamp(uInteriorSubstance.a, 0.0, 0.99); // clamp to avoid artifacts
    metalness = mix(metalness, uInteriorSubstance.r, isf);
    roughness = mix(roughness, uInteriorSubstance.g, isf);
    bumpiness = mix(bumpiness, uInteriorSubstance.b, isf);

    #ifdef dTransparentBackfaces_opaque
        material.a = 1.0;
    #endif
}
`,d=`
#if defined(dIgnoreLight)
    #ifdef bumpEnabled
        if (uBumpFrequency > 0.0 && uBumpAmplitude > 0.0 && bumpiness > 0.0) {
            material.rgb += fbm(vModelPosition * uBumpFrequency) * uBumpAmplitude * bumpiness;
            material.rgb -= 0.5 * uBumpAmplitude * bumpiness;
        }
    #endif

    #if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        material.rgb += material.rgb * emissive;
    #endif

    gl_FragColor = material;
#else
    #ifdef bumpEnabled
        if (uBumpFrequency > 0.0 && uBumpAmplitude > 0.0 && bumpiness > 0.0) {
            normal = perturbNormal(-vViewPosition, normal, fbm(vModelPosition * uBumpFrequency), (uBumpAmplitude * bumpiness) / uBumpFrequency);
        }
    #endif

    vec4 color = material;

    #if defined(dCelShaded)
        // clamp to avoid artifacts
        metalness = clamp(metalness, 0.0, 0.99);
        roughness = clamp(roughness, 0.05, 1.0);
    #endif

    GeometricContext geometry;
    geometry.position = -vViewPosition;
    geometry.normal = normal;
    geometry.viewDir = normalize(vViewPosition);

    PhysicalMaterial physicalMaterial;
    physicalMaterial.diffuseColor = color.rgb * (1.0 - metalness);
    #ifdef enabledFragDepth
        physicalMaterial.roughness = min(max(roughness, 0.0525), 1.0);
    #else
        vec3 dxy = max(abs(dFdx(normal)), abs(dFdy(normal)));
        float geometryRoughness = max(max(dxy.x, dxy.y), dxy.z);
        physicalMaterial.roughness = min(max(roughness, 0.0525) + geometryRoughness, 1.0);
    #endif
    physicalMaterial.specularColor = mix(vec3(0.04), color.rgb, metalness);
    physicalMaterial.specularF90 = 1.0;

    IncidentLight directLight;

    vec3 outgoingLight = vec3(0.0);

    #if defined(dCelShaded)
        float celDiffuse;
        float celSpecular;
        float celIntensity;

        #pragma unroll_loop_start
        for (int i = 0; i < dLightCount; ++i) {
            directLight.direction = uLightDirection[i];
            directLight.color = uLightColor[i] * PI; // * PI for punctual light

            celDiffuse = RECIPROCAL_PI * max(dot(geometry.normal, directLight.direction), 0.0) * (1.0 - metalness);
            celSpecular = luminance(saturate(dot(geometry.normal, directLight.direction)) * BRDF_GGX(directLight.direction, geometry.viewDir, geometry.normal, physicalMaterial.specularColor, physicalMaterial.specularF90, roughness));

            celIntensity = celDiffuse + celSpecular;
            celIntensity = ceil(celIntensity * uCelSteps) / uCelSteps;

            outgoingLight += color.rgb * directLight.color * celIntensity;
        }
        #pragma unroll_loop_end

        outgoingLight += physicalMaterial.diffuseColor * uAmbientColor;
    #else
        ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));

        #pragma unroll_loop_start
        for (int i = 0; i < dLightCount; ++i) {
            directLight.direction = uLightDirection[i];
            directLight.color = uLightColor[i] * PI; // * PI for punctual light
            RE_Direct_Physical(directLight, geometry, physicalMaterial, reflectedLight);
        }
        #pragma unroll_loop_end

        vec3 irradiance = uAmbientColor * PI; // * PI for punctual light
        RE_IndirectDiffuse_Physical(irradiance, geometry, physicalMaterial, reflectedLight);

        // indirect specular only metals
        vec3 radiance = uAmbientColor * metalness;
        vec3 iblIrradiance = uAmbientColor * metalness;
        vec3 clearcoatRadiance = vec3(0.0);
        RE_IndirectSpecular_Physical(radiance, iblIrradiance, clearcoatRadiance, geometry, physicalMaterial, reflectedLight);

        outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular;
    #endif
    outgoingLight = clamp(outgoingLight, 0.01, 0.99); // prevents black artifacts on specular highlight with transparent background

    #if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        outgoingLight += color.rgb * emissive;
    #endif

    gl_FragColor = vec4(outgoingLight, color.a);
#endif

gl_FragColor.rgb *= uExposure;
`,_=`

#if defined(dColorMarker)
    if (marker > 0.0) {
        if ((uMarkerPriority == 1 && marker != 2.0) || (uMarkerPriority != 1 && marker == 1.0)) {
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uHighlightColor, uHighlightStrength);
            gl_FragColor.a = max(gl_FragColor.a, uHighlightStrength * 0.002); // for direct-volume rendering
        } else {
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uSelectColor, uSelectStrength);
            gl_FragColor.a = max(gl_FragColor.a, uSelectStrength * 0.002); // for direct-volume rendering
        }
    } else if (uMarkerAverage > 0.0) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uDimColor, uDimStrength);
        gl_FragColor.a = max(gl_FragColor.a, uDimStrength * 0.002); // for direct-volume rendering
    }
#endif
`,x=`
#if dClipObjectCount != 0 && defined(dClipping)
    #if defined(dClippingType_instance)
        vClipping = readFromTexture(tClipping, aInstance, uClippingTexDim).a;
    #elif defined(dMarkerType_groupInstance)
        vClipping = readFromTexture(tClipping, aInstance * float(uGroupCount) + group, uClippingTexDim).a;
    #endif
#endif
`,C=`
#if defined(dRenderVariant_color) || defined(dRenderVariant_tracing) || defined(dRenderVariant_emissive)
    #if defined(dColorType_attribute)
        vColor.rgb = aColor;
    #elif defined(dColorType_instance)
        vColor.rgb = readFromTexture(tColor, aInstance, uColorTexDim).rgb;
    #elif defined(dColorType_group)
        #if defined(dDualColor)
            vec4 color2;
            if (aColorMode == 2.0) {
                vColor.rgb = readFromTexture(tColor, group, uColorTexDim).rgb;
            } else {
                vColor.rgb = readFromTexture(tColor, group * 2.0, uColorTexDim).rgb;
                color2.rgb = readFromTexture(tColor, group * 2.0 + 1.0, uColorTexDim).rgb;
            }
        #else
            vColor.rgb = readFromTexture(tColor, group, uColorTexDim).rgb;
        #endif
    #elif defined(dColorType_groupInstance)
        #if defined(dDualColor)
            vec4 color2;
            if (aColorMode == 2.0) {
                vColor.rgb = readFromTexture(tColor, aInstance * float(uGroupCount) + group, uColorTexDim).rgb;
            } else {
                vColor.rgb = readFromTexture(tColor, (aInstance * float(uGroupCount) + group) * 2.0, uColorTexDim).rgb;
                color2.rgb = readFromTexture(tColor, (aInstance * float(uGroupCount) + group) * 2.0 + 1.0, uColorTexDim).rgb;
            }
        #else
            vColor.rgb = readFromTexture(tColor, aInstance * float(uGroupCount) + group, uColorTexDim).rgb;
        #endif
    #elif defined(dColorType_vertex)
        vColor.rgb = readFromTexture(tColor, vertexId, uColorTexDim).rgb;
    #elif defined(dColorType_vertexInstance)
        vColor.rgb = readFromTexture(tColor, int(aInstance) * uVertexCount + vertexId, uColorTexDim).rgb;
    #elif defined(dColorType_volume)
        vec3 cgridPos = (uColorGridTransform.w * (position - uColorGridTransform.xyz)) / uColorGridDim;
        vColor.rgb = texture3dFrom2dLinear(tColorGrid, cgridPos, uColorGridDim, uColorTexDim).rgb;
    #elif defined(dColorType_volumeInstance)
        vec3 cgridPos = (uColorGridTransform.w * (vModelPosition / uModelScale - uColorGridTransform.xyz)) / uColorGridDim;
        vColor.rgb = texture3dFrom2dLinear(tColorGrid, cgridPos, uColorGridDim, uColorTexDim).rgb;
    #endif

    #ifdef dUsePalette
        vPaletteV = ((vColor.r * 256.0 * 256.0 * 255.0 + vColor.g * 256.0 * 255.0 + vColor.b * 255.0) - 1.0) / PALETTE_SCALE;
    #endif

    #ifdef dOverpaint
        #if defined(dOverpaintType_instance)
            vOverpaint = readFromTexture(tOverpaint, aInstance, uOverpaintTexDim);
        #elif defined(dOverpaintType_groupInstance)
            vOverpaint = readFromTexture(tOverpaint, aInstance * float(uGroupCount) + group, uOverpaintTexDim);
        #elif defined(dOverpaintType_vertexInstance)
            vOverpaint = readFromTexture(tOverpaint, int(aInstance) * uVertexCount + vertexId, uOverpaintTexDim);
        #elif defined(dOverpaintType_volumeInstance)
            vec3 ogridPos = (uOverpaintGridTransform.w * (vModelPosition / uModelScale - uOverpaintGridTransform.xyz)) / uOverpaintGridDim;
            vOverpaint = texture3dFrom2dLinear(tOverpaintGrid, ogridPos, uOverpaintGridDim, uOverpaintTexDim);
        #endif

        // pre-mix to avoid darkening due to empty overpaint
        #ifdef dColorType_uniform
            vOverpaint.rgb = mix(uColor.rgb, vOverpaint.rgb, vOverpaint.a);
        #else
            vOverpaint.rgb = mix(vColor.rgb, vOverpaint.rgb, vOverpaint.a);
        #endif
        vOverpaint *= uOverpaintStrength;
    #endif

    #ifdef dEmissive
        #if defined(dEmissiveType_instance)
            vEmissive = readFromTexture(tEmissive, aInstance, uEmissiveTexDim).a;
        #elif defined(dEmissiveType_groupInstance)
            vEmissive = readFromTexture(tEmissive, aInstance * float(uGroupCount) + group, uEmissiveTexDim).a;
        #elif defined(dEmissiveType_vertexInstance)
            vEmissive = readFromTexture(tEmissive, int(aInstance) * uVertexCount + vertexId, uEmissiveTexDim).a;
        #elif defined(dEmissiveType_volumeInstance)
            vec3 egridPos = (uEmissiveGridTransform.w * (vModelPosition / uModelScale - uEmissiveGridTransform.xyz)) / uEmissiveGridDim;
            vEmissive = texture3dFrom2dLinear(tEmissiveGrid, egridPos, uEmissiveGridDim, uEmissiveTexDim).a;
        #endif
        vEmissive *= uEmissiveStrength;
    #endif

    #ifdef dSubstance
        #if defined(dSubstanceType_instance)
            vSubstance = readFromTexture(tSubstance, aInstance, uSubstanceTexDim);
        #elif defined(dSubstanceType_groupInstance)
            vSubstance = readFromTexture(tSubstance, aInstance * float(uGroupCount) + group, uSubstanceTexDim);
        #elif defined(dSubstanceType_vertexInstance)
            vSubstance = readFromTexture(tSubstance, int(aInstance) * uVertexCount + vertexId, uSubstanceTexDim);
        #elif defined(dSubstanceType_volumeInstance)
            vec3 sgridPos = (uSubstanceGridTransform.w * (vModelPosition / uModelScale - uSubstanceGridTransform.xyz)) / uSubstanceGridDim;
            vSubstance = texture3dFrom2dLinear(tSubstanceGrid, sgridPos, uSubstanceGridDim, uSubstanceTexDim);
        #endif

        // pre-mix to avoid artifacts due to empty substance
        vSubstance.rgb = mix(vec3(uMetalness, uRoughness, uBumpiness), vSubstance.rgb, vSubstance.a);
        vSubstance *= uSubstanceStrength;
    #endif
#elif defined(dRenderVariant_emissive)
    #ifdef dEmissive
        #if defined(dEmissiveType_instance)
            vEmissive = readFromTexture(tEmissive, aInstance, uEmissiveTexDim).a;
        #elif defined(dEmissiveType_groupInstance)
            vEmissive = readFromTexture(tEmissive, aInstance * float(uGroupCount) + group, uEmissiveTexDim).a;
        #elif defined(dEmissiveType_vertexInstance)
            vEmissive = readFromTexture(tEmissive, int(aInstance) * uVertexCount + vertexId, uEmissiveTexDim).a;
        #elif defined(dEmissiveType_volumeInstance)
            vec3 egridPos = (uEmissiveGridTransform.w * (vModelPosition / uModelScale - uEmissiveGridTransform.xyz)) / uEmissiveGridDim;
            vEmissive = texture3dFrom2dLinear(tEmissiveGrid, egridPos, uEmissiveGridDim, uEmissiveTexDim).a;
        #endif
        vEmissive *= uEmissiveStrength;
    #endif
#elif defined(dRenderVariant_pick)
    #ifdef requiredDrawBuffers
        vObject = vec4(packIntToRGB(float(uObjectId)), 1.0);
        vInstance = vec4(packIntToRGB(aInstance), 1.0);
        vGroup = vec4(packIntToRGB(group), 1.0);
    #else
        if (uPickType == 1) {
            vColor = vec4(packIntToRGB(float(uObjectId)), 1.0);
        } else if (uPickType == 2) {
            vColor = vec4(packIntToRGB(aInstance), 1.0);
        } else {
            vColor = vec4(packIntToRGB(group), 1.0);
        }
    #endif
#endif

#ifdef dTransparency
    #if defined(dTransparencyType_instance)
        vTransparency = readFromTexture(tTransparency, aInstance, uTransparencyTexDim).a;
    #elif defined(dTransparencyType_groupInstance)
        vTransparency = readFromTexture(tTransparency, aInstance * float(uGroupCount) + group, uTransparencyTexDim).a;
    #elif defined(dTransparencyType_vertexInstance)
        vTransparency = readFromTexture(tTransparency, int(aInstance) * uVertexCount + vertexId, uTransparencyTexDim).a;
    #elif defined(dTransparencyType_volumeInstance)
        vec3 tgridPos = (uTransparencyGridTransform.w * (vModelPosition / uModelScale - uTransparencyGridTransform.xyz)) / uTransparencyGridDim;
        vTransparency = texture3dFrom2dLinear(tTransparencyGrid, tgridPos, uTransparencyGridDim, uTransparencyTexDim).a;
    #endif
    vTransparency *= uTransparencyStrength;
#endif
`,j=`
#ifdef dGeometryType_textureMesh
    float group = unpackRGBToInt(readFromTexture(tGroup, vertexId, uGeoTexDim).rgb);
#else
    float group = aGroup;
#endif
`,E=`
#if defined(dNeedsMarker)
    #if defined(dMarkerType_instance)
        vMarker = readFromTexture(tMarker, aInstance, uMarkerTexDim).a;
    #elif defined(dMarkerType_groupInstance)
        vMarker = readFromTexture(tMarker, aInstance * float(uGroupCount) + group, uMarkerTexDim).a;
    #endif
#endif
`,G=`
#if defined(dNeedsMarker)
    float marker = uMarker;
    if (uMarker == -1.0) {
        marker = floor(vMarker * 255.0 + 0.5); // rounding required to work on some cards on win
    }
#endif

// optional per-fragment opacity multiplier; defaults to 1.0
#ifndef dHasMaterialOpacity
    float materialOpacity = 1.0;
#endif

#if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
    #if defined(dUsePalette)
        vec4 material = vec4(texture2D(tPalette, vec2(vPaletteV, 0.5)).rgb, uAlpha);
    #elif defined(dColorType_uniform)
        vec4 material = vec4(uColor, uAlpha);
    #elif defined(dColorType_varying)
        vec4 material = vec4(vColor.rgb, uAlpha);
    #endif

    // mix material with overpaint
    #if defined(dOverpaint)
        material.rgb = mix(material.rgb, vOverpaint.rgb, vOverpaint.a);
    #endif

    float emissive = uEmissive;
    #ifdef dEmissive
        emissive += vEmissive;
    #endif

    float metalness = uMetalness;
    float roughness = uRoughness;
    float bumpiness = uBumpiness;
    #ifdef dSubstance
        float sf = clamp(vSubstance.a, 0.0, 0.99); // clamp to avoid artifacts
        metalness = mix(metalness, vSubstance.r, sf);
        roughness = mix(roughness, vSubstance.g, sf);
        bumpiness = mix(bumpiness, vSubstance.b, sf);
    #endif

    #if defined(dXrayShaded)
        material.a = calcXrayShadedAlpha(material.a, normal);
    #endif
#elif defined(dRenderVariant_depth)
    if (fragmentDepth > getDepth(gl_FragCoord.xy / uDrawingBufferSize)) {
        discard;
    }
    vec4 material;
    if (uRenderMask == MaskOpaque) {
        #if defined(dXrayShaded)
            discard;
        #endif
        #if defined(dTransparency)
            float dta = 1.0 - vTransparency;
            #if __VERSION__ == 100 || defined(dVaryingGroup)
                if (vTransparency < 0.1) dta = 1.0; // hard cutoff to avoid artifacts
            #endif

            if (uAlpha * materialOpacity * dta < 1.0) {
                discard;
            }
        #else
            if (uAlpha * materialOpacity < 1.0) {
                discard;
            }
        #endif
        material = packDepthToRGBA(fragmentDepth);
    } else if (uRenderMask == MaskTransparent) {
        float alpha = uAlpha * materialOpacity;
        #if defined(dTransparency)
            float dta = 1.0 - vTransparency;
            alpha *= dta;
        #endif

        #ifdef dXrayShaded
            alpha = calcXrayShadedAlpha(alpha, normal);
        #else
            if (alpha == 1.0) {
                discard;
            }
        #endif
        material = packDepthWithAlphaToRGBA(fragmentDepth, alpha);
    }
#elif defined(dRenderVariant_marking)
    vec4 material;
    if(uMarkingType == 1) {
        if (marker > 0.0)
            discard;
        #ifdef enabledFragDepth
            material = packDepthToRGBA(gl_FragDepthEXT);
        #else
            material = packDepthToRGBA(gl_FragCoord.z);
        #endif
    } else {
        if (marker == 0.0)
            discard;
        float depthTest = 1.0;
        if (uMarkingDepthTest) {
            depthTest = (fragmentDepth >= getDepthPacked(gl_FragCoord.xy / uDrawingBufferSize)) ? 1.0 : 0.0;
        }
        bool isHighlight = intMod(marker, 2.0) > 0.1;
        float viewZ = depthToViewZ(uIsOrtho, fragmentDepth, uNear, uFar);
        float fogFactor = smoothstep(uFogNear, uFogFar, abs(viewZ));
        if (fogFactor == 1.0)
            discard;
        material = vec4(0.0, depthTest, isHighlight ? 1.0 : 0.0, 1.0 - fogFactor);
    }
#elif defined(dRenderVariant_emissive)
    float emissive = uEmissive;
    #ifdef dEmissive
        emissive += vEmissive;
    #endif
    float emissiveAlpha = uAlpha;
    #if defined(dXrayShaded)
        emissiveAlpha = calcXrayShadedAlpha(emissiveAlpha, normal);
    #endif
    // fade emissive bloom with fog so the glow dims into the background like the geometry
    if (uFog) {
        float viewZ = depthToViewZ(uIsOrtho, fragmentDepth, uNear, uFar);
        emissiveAlpha *= 1.0 - smoothstep(uFogNear, uFogFar, abs(viewZ));
    }
    // dim emitters behind a transparent blocker by its coverage (tDepth packs front depth+alpha)
    vec2 emissiveBlocker = unpackRGBAToDepthWithAlpha(texture2D(tDepth, gl_FragCoord.xy / uDrawingBufferSize));
    if (fragmentDepth > emissiveBlocker.x + 0.0001) {
        emissiveAlpha *= 1.0 - emissiveBlocker.y;
    }
    // glow with the object's own color so emissive isn't double-counted via the lit buffer
    #if defined(dUsePalette)
        vec3 emissiveColor = texture2D(tPalette, vec2(vPaletteV, 0.5)).rgb;
    #elif defined(dColorType_uniform)
        vec3 emissiveColor = uColor;
    #elif defined(dColorType_varying)
        vec3 emissiveColor = vColor.rgb;
    #else
        vec3 emissiveColor = vec3(1.0);
    #endif
    #ifdef dOverpaint
        emissiveColor = mix(emissiveColor, vOverpaint.rgb, vOverpaint.a);
    #endif
    float e = emissive * emissiveAlpha;
    vec4 material = vec4(emissiveColor * e, e);
#endif

// apply per-group transparency
#if defined(dTransparency) && (defined(dRenderVariant_pick) || defined(dRenderVariant_color) || defined(dRenderVariant_emissive) || defined(dRenderVariant_tracing))
    float ta = 1.0 - vTransparency;
    if (vTransparency < 0.09) ta = 1.0; // hard cutoff looks better

    #if defined(dRenderVariant_pick)
        if (ta * uAlpha < uPickingAlphaThreshold)
            discard; // ignore so the element below can be picked
    #elif defined(dRenderVariant_emissive)
        material *= ta;
    #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        material.a *= ta;
    #endif
#endif
`,z=`
#ifdef dGeometryType_image
    mat4 transform = aTransform;
#else
    mat4 transform = applyTumble(aTransform, aInstance, float(uObjectId));
#endif
mat4 model = uModel * transform;
mat4 modelView = uView * model;
#ifdef dGeometryType_textureMesh
    vec3 position = readFromTexture(tPosition, vertexId, uGeoTexDim).xyz;
#else
    vec3 position = aPosition;
#endif
#ifndef dGeometryType_image
    position = applyWiggle(position, group, aInstance);
#endif
vec4 position4 = vec4(position, 1.0);
// for accessing tColorGrid in vert shader and for clipping in frag shader
vModelPosition = (model * position4).xyz;
vec4 mvPosition = modelView * position4;
vViewPosition = mvPosition.xyz;
gl_Position = uProjection * mvPosition;
`,P=`
#if defined(dSizeType_uniform)
    float size = uSize;
#elif defined(dSizeType_attribute)
    float size = aSize;
#elif defined(dSizeType_instance)
    float size = unpackRGBToInt(readFromTexture(tSize, aInstance, uSizeTexDim).rgb);
#elif defined(dSizeType_group)
    float size = unpackRGBToInt(readFromTexture(tSize, group, uSizeTexDim).rgb);
#elif defined(dSizeType_groupInstance)
    float size = unpackRGBToInt(readFromTexture(tSize, aInstance * float(uGroupCount) + group, uSizeTexDim).rgb);
#elif defined(dSizeType_vertex)
    float size = unpackRGBToInt(readFromTexture(tSize, vertexId, uSizeTexDim).rgb);
#elif defined(dSizeType_vertexInstance)
    float size = unpackRGBToInt(readFromTexture(tSize, int(aInstance) * uVertexCount + vertexId, uSizeTexDim).rgb);
#endif

#if defined(dSizeType_instance) || defined(dSizeType_group) || defined(dSizeType_groupInstance) || defined(dSizeType_vertex) || defined(dSizeType_vertexInstance)
    size /= 100.0; // NOTE factor also set in TypeScript
#endif

size *= uSizeFactor;
`,b=`
float viewZ = depthToViewZ(uIsOrtho, fragmentDepth, uNear, uFar);
float fogFactor = smoothstep(uFogNear, uFogFar, abs(viewZ));
float fogAlpha = (1.0 - fogFactor) * uAlpha;
float alpha = uAlpha;
#ifdef dXrayShaded
    // add bias to make picking xray shaded elements easier
    alpha = calcXrayShadedAlpha(alpha, normal) + (0.3 * uPickingAlphaThreshold);
#endif
// if not opaque enough ignore so the element below can be picked
if (alpha < uPickingAlphaThreshold || fogAlpha < 0.1) {
    #ifdef dTransparentBackfaces_opaque
        if (!interior) discard;
    #else
        discard;
    #endif
}
`,V=`
#if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
    #if defined(dTransparentBackfaces_off)
        if (interior && material.a < 1.0) discard;
    #elif defined(dTransparentBackfaces_opaque)
        if (interior) material.a = 1.0;
    #endif

    #if !defined(dXrayShaded)
        if ((uRenderMask == MaskOpaque && material.a < 1.0) ||
            (uRenderMask == MaskTransparent && material.a == 1.0)
        ) {
            discard;
        }
    #endif
#endif

#if defined(dRenderVariant_depth)
    #if defined(dTransparentBackfaces_off)
        if (interior) discard;
    #endif
#endif
`,h=`
#if defined(dClipVariant_instance) && dClipObjectCount != 0
    vec3 mCenter = (uModel * aTransform * vec4(uInvariantBoundingSphere.xyz, 1.0)).xyz;
    if (clipTest(mCenter / uModelScale)) {
        // move out of [ -w, +w ] to 'discard' in vert shader
        gl_Position.z = 2.0 * gl_Position.w;
    }
#endif
`,y=`
#if defined(dClipVariant_pixel) && dClipObjectCount != 0
    if (clipTest(vModelPosition / uModelScale))
        discard;
#endif
`,p=`
uniform float uMetalness;
uniform float uRoughness;
uniform float uBumpiness;
#ifdef bumpEnabled
    uniform float uBumpFrequency;
    uniform float uBumpAmplitude;
#endif
uniform float uEmissive;

// Density value to estimate object thickness
uniform float uDensity;

#if defined(dRenderVariant_color) || defined(dRenderVariant_tracing) || defined(dRenderVariant_emissive)
    #if defined(dColorType_uniform)
        uniform vec3 uColor;
    #elif defined(dColorType_varying)
        varying vec4 vColor;
    #endif

    #ifdef dUsePalette
        uniform sampler2D tPalette;
        varying float vPaletteV;
    #endif

    #ifdef dOverpaint
        varying vec4 vOverpaint;
    #endif

    #ifdef dEmissive
        varying float vEmissive;
    #endif

    #ifdef dSubstance
        varying vec4 vSubstance;
    #endif
#elif defined(dRenderVariant_emissive)
    #ifdef dEmissive
        varying float vEmissive;
    #endif
#elif defined(dRenderVariant_pick)
    #if __VERSION__ == 100 || !defined(dVaryingGroup)
        #ifdef requiredDrawBuffers
            varying vec4 vObject;
            varying vec4 vInstance;
            varying vec4 vGroup;
        #else
            varying vec4 vColor;
        #endif
    #else
        #ifdef requiredDrawBuffers
            flat in vec4 vObject;
            flat in vec4 vInstance;
            flat in vec4 vGroup;
        #else
            flat in vec4 vColor;
        #endif
    #endif
#endif

#ifdef dTransparency
    varying float vTransparency;
#endif
`,v=`
uniform float uMetalness;
uniform float uRoughness;
uniform float uBumpiness;

#if defined(dRenderVariant_color) || defined(dRenderVariant_tracing) || defined(dRenderVariant_emissive)
    #if defined(dColorType_uniform)
        uniform vec3 uColor;
    #elif defined(dColorType_attribute)
        varying vec4 vColor;
        attribute vec3 aColor;
    #elif defined(dColorType_texture)
        varying vec4 vColor;
        uniform vec2 uColorTexDim;
        uniform sampler2D tColor;
    #elif defined(dColorType_grid)
        varying vec4 vColor;
        uniform vec2 uColorTexDim;
        uniform vec3 uColorGridDim;
        uniform vec4 uColorGridTransform;
        uniform sampler2D tColorGrid;
    #elif defined(dColorType_direct)
        varying vec4 vColor;
    #endif

    #ifdef dUsePalette
        varying float vPaletteV;
    #endif

    #ifdef dOverpaint
        #if defined(dOverpaintType_instance) || defined(dOverpaintType_groupInstance) || defined(dOverpaintType_vertexInstance)
            varying vec4 vOverpaint;
            uniform vec2 uOverpaintTexDim;
            uniform sampler2D tOverpaint;
        #elif defined(dOverpaintType_volumeInstance)
            varying vec4 vOverpaint;
            uniform vec2 uOverpaintTexDim;
            uniform vec3 uOverpaintGridDim;
            uniform vec4 uOverpaintGridTransform;
            uniform sampler2D tOverpaintGrid;
        #endif
        uniform float uOverpaintStrength;
    #endif

    #ifdef dEmissive
        #if defined(dEmissiveType_instance) || defined(dEmissiveType_groupInstance) || defined(dEmissiveType_vertexInstance)
            varying float vEmissive;
            uniform vec2 uEmissiveTexDim;
            uniform sampler2D tEmissive;
        #elif defined(dEmissiveType_volumeInstance)
            varying float vEmissive;
            uniform vec2 uEmissiveTexDim;
            uniform vec3 uEmissiveGridDim;
            uniform vec4 uEmissiveGridTransform;
            uniform sampler2D tEmissiveGrid;
        #endif
        uniform float uEmissiveStrength;
    #endif

    #ifdef dSubstance
        #if defined(dSubstanceType_instance) || defined(dSubstanceType_groupInstance) || defined(dSubstanceType_vertexInstance)
            varying vec4 vSubstance;
            uniform vec2 uSubstanceTexDim;
            uniform sampler2D tSubstance;
        #elif defined(dSubstanceType_volumeInstance)
            varying vec4 vSubstance;
            uniform vec2 uSubstanceTexDim;
            uniform vec3 uSubstanceGridDim;
            uniform vec4 uSubstanceGridTransform;
            uniform sampler2D tSubstanceGrid;
        #endif
        uniform float uSubstanceStrength;
    #endif
#elif defined(dRenderVariant_emissive)
    #ifdef dEmissive
        #if defined(dEmissiveType_instance) || defined(dEmissiveType_groupInstance) || defined(dEmissiveType_vertexInstance)
            varying float vEmissive;
            uniform vec2 uEmissiveTexDim;
            uniform sampler2D tEmissive;
        #elif defined(dEmissiveType_volumeInstance)
            varying float vEmissive;
            uniform vec2 uEmissiveTexDim;
            uniform vec3 uEmissiveGridDim;
            uniform vec4 uEmissiveGridTransform;
            uniform sampler2D tEmissiveGrid;
        #endif
        uniform float uEmissiveStrength;
    #endif
#elif defined(dRenderVariant_pick)
    #if __VERSION__ == 100 || !defined(dVaryingGroup)
        #ifdef requiredDrawBuffers
            varying vec4 vObject;
            varying vec4 vInstance;
            varying vec4 vGroup;
        #else
            varying vec4 vColor;
        #endif
    #else
        #ifdef requiredDrawBuffers
            flat out vec4 vObject;
            flat out vec4 vInstance;
            flat out vec4 vGroup;
        #else
            flat out vec4 vColor;
        #endif
    #endif
#endif

#ifdef dTransparency
    #if defined(dTransparencyType_instance) || defined(dTransparencyType_groupInstance) || defined(dTransparencyType_vertexInstance)
        varying float vTransparency;
        uniform vec2 uTransparencyTexDim;
        uniform sampler2D tTransparency;
    #elif defined(dTransparencyType_volumeInstance)
        varying float vTransparency;
        uniform vec2 uTransparencyTexDim;
        uniform vec3 uTransparencyGridDim;
        uniform vec4 uTransparencyGridTransform;
        uniform sampler2D tTransparencyGrid;
    #endif
    uniform float uTransparencyStrength;
#endif
`,m=`
uniform float uWiggleSpeed;
uniform float uWiggleAmplitude;
uniform float uWiggleFrequency;
uniform int uWiggleMode;
uniform float uTumbleSpeed;
uniform float uTumbleAmplitude;
uniform float uTumbleFrequency;

#ifdef dWiggle
    uniform vec2 uWiggleTexDim;
    uniform sampler2D tWiggle;
    uniform float uWiggleStrength;
#endif

vec3 applyWiggle(vec3 pos, float groupId, float instanceId) {
    if (!uEnableAnimation) return pos;
    float amplitude = uWiggleAmplitude;
    #ifdef dWiggle
        #if defined(dWiggleType_instance)
            amplitude += readFromTexture(tWiggle, instanceId, uWiggleTexDim).a * uWiggleStrength;
        #elif defined(dWiggleType_groupInstance)
            amplitude += readFromTexture(tWiggle, instanceId * float(uGroupCount) + groupId, uWiggleTexDim).a * uWiggleStrength;
        #endif
    #endif
    if (amplitude > 0.0 && uWiggleSpeed > 0.0 && uWiggleFrequency > 0.0) {
        float t = uTime * uWiggleSpeed;
        vec3 s;
        if (uWiggleMode == 0) {
            // Position mode: spatial position correlates nearby atoms
            s = pos;
        } else {
            // Group mode: per-group independent noise
            // Hash groupId into a well-distributed 3D seed to avoid repetition
            s = vec3(
                fract(sin(groupId * 127.1) * 43758.5453) * 1000.0,
                fract(sin(groupId * 269.5) * 21639.7182) * 1000.0,
                fract(sin(groupId * 419.2) * 32517.3926) * 1000.0
            );
        }
        s *= uWiggleFrequency;
        pos.x += (fbm(vec3(s.x, s.y + t, s.z)) / 0.4375 - 1.0) * amplitude;
        pos.y += (fbm(vec3(s.x + 37.0, s.y, s.z + t)) / 0.4375 - 1.0) * amplitude;
        pos.z += (fbm(vec3(s.x + t, s.y + 73.0, s.z)) / 0.4375 - 1.0) * amplitude;
    }
    return pos;
}

mat4 applyTumble(mat4 transform, float instanceIndex, float objectId) {
    if (!uEnableAnimation) return transform;
    if (uTumbleAmplitude > 0.0 && uTumbleSpeed > 0.0 && uTumbleFrequency > 0.0) {
        // Scale amplitude inversely with bounding-sphere radius (Stokes-Einstein: D ~ 1/r)
        float amplitude = uTumbleAmplitude / max(uInvariantBoundingSphere.w, 1.0);
        float t = uTime * uTumbleSpeed;
        float seed = (instanceIndex * 127.1 + objectId * 311.7) * uTumbleFrequency;

        // Per-instance rotation angles from layered noise (Brownian-like)
        float angleX = (fbm(vec3(seed, t, 0.0)) / 0.4375 - 1.0) * amplitude;
        float angleY = (fbm(vec3(seed, 0.0, t)) / 0.4375 - 1.0) * amplitude;
        float angleZ = (fbm(vec3(0.0, seed, t)) / 0.4375 - 1.0) * amplitude;

        float cx = cos(angleX); float sx = sin(angleX);
        float cy = cos(angleY); float sy = sin(angleY);
        float cz = cos(angleZ); float sz = sin(angleZ);

        // Combined rotation matrix (Rz * Ry * Rx)
        mat3 rot = mat3(
            cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz,
            -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz,
            sy, -sx * cy, cx * cy
        );

        // Per-instance translation offset from layered noise (Brownian-like)
        vec3 offset = vec3(
            (fbm(vec3(seed + 31.7, t, 0.0)) / 0.4375 - 1.0),
            (fbm(vec3(seed + 31.7, 0.0, t)) / 0.4375 - 1.0),
            (fbm(vec3(0.0, seed + 31.7, t)) / 0.4375 - 1.0)
        ) * amplitude;

        // Bounding-sphere center transformed by the linear part only (no translation)
        vec3 localCenter = mat3(transform) * uInvariantBoundingSphere.xyz;

        // Rotate basis vectors
        mat4 result = transform;
        result[0].xyz = rot * transform[0].xyz;
        result[1].xyz = rot * transform[1].xyz;
        result[2].xyz = rot * transform[2].xyz;

        // Adjust translation so rotation pivots around the transformed center
        result[3].xyz = transform[3].xyz + localCenter - rot * localCenter + offset;

        return result;
    }
    return transform;
}
`,g=`
vec3 quaternionTransform(const in vec4 q, const in vec3 v) {
    vec3 t = 2.0 * cross(q.xyz, v);
    return v + q.w * t + cross(q.xyz, t);
}

vec4 computePlane(const in vec3 normal, const in vec3 inPoint) {
    return vec4(normalize(normal), -dot(normal, inPoint));
}

float planeSD(const in vec4 plane, const in vec3 center) {
    return -dot(plane.xyz, center - plane.xyz * -plane.w);
}

float sphereSD(const in vec3 position, const in vec4 rotation, const in vec3 size, const in vec3 center) {
    return (
        length(quaternionTransform(vec4(-rotation.x, -rotation.y, -rotation.z, rotation.w), center - position) / size) - 1.0
    ) * min(min(size.x, size.y), size.z);
}

float cubeSD(const in vec3 position, const in vec4 rotation, const in vec3 size, const in vec3 center) {
    vec3 d = abs(quaternionTransform(vec4(-rotation.x, -rotation.y, -rotation.z, rotation.w), center - position)) - size;
    return min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0));
}

float cylinderSD(const in vec3 position, const in vec4 rotation, const in vec3 size, const in vec3 center) {
    vec3 t = quaternionTransform(vec4(-rotation.x, -rotation.y, -rotation.z, rotation.w), center - position);

    vec2 d = abs(vec2(length(t.xz), t.y)) - size.xy;
    return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float infiniteConeSD(const in vec3 position, const in vec4 rotation, const in vec3 size, const in vec3 center) {
    vec3 t = quaternionTransform(vec4(-rotation.x, -rotation.y, -rotation.z, rotation.w), center - position);

    float q = length(t.xy);
    return dot(size.xy, vec2(q, t.z));
}

float getSignedDistance(const in vec3 center, const in int type, const in vec3 position, const in vec4 rotation, const in vec3 scale, const in mat4 transform) {
    vec3 c = (transform * vec4(center, 1.0)).xyz;
    if (type == 1) {
        vec3 normal = quaternionTransform(rotation, vec3(0.0, 1.0, 0.0));
        vec4 plane = computePlane(normal, position);
        return planeSD(plane, c);
    } else if (type == 2) {
        return sphereSD(position, rotation, scale * 0.5, c);
    } else if (type == 3) {
        return cubeSD(position, rotation, scale * 0.5, c);
    } else if (type == 4) {
        return cylinderSD(position, rotation, scale * 0.5, c);
    } else if (type == 5) {
        return infiniteConeSD(position, rotation, scale * 0.5, c);
    } else {
        return 0.1;
    }
}

#if __VERSION__ == 100
    // 8-bit
    int bitwiseAnd(in int a, in int b) {
        int d = 128;
        int result = 0;
        for (int i = 0; i < 8; ++i) {
            if (d <= 0) break;
            if (a >= d && b >= d) result += d;
            if (a >= d) a -= d;
            if (b >= d) b -= d;
            d /= 2;
        }
        return result;
    }

    bool hasBit(const in int mask, const in int bit) {
        return bitwiseAnd(mask, bit) == 0;
    }
#else
    bool hasBit(const in int mask, const in int bit) {
        return (mask & bit) == 0;
    }
#endif

#if dClipObjectCount != 0
    bool clipTest(const in vec3 center) {
        // flag is a bit-flag for clip-objects to ignore (note, object ids start at 1 not 0)
        #if defined(dClipping)
            int flag = int(floor(vClipping * 255.0 + 0.5));
        #else
            int flag = 0;
        #endif

        #pragma unroll_loop_start
        for (int i = 0; i < dClipObjectCount; ++i) {
            if (flag == 0 || hasBit(flag, UNROLLED_LOOP_INDEX + 1)) {
                bool test = getSignedDistance(center, uClipObjectType[i], uClipObjectPosition[i], uClipObjectRotation[i], uClipObjectScale[i], uClipObjectTransform[i]) <= 0.0;
                if ((!uClipObjectInvert[i] && test) || (uClipObjectInvert[i] && !test)) {
                    return true;
                }
            }
        }
        #pragma unroll_loop_end
        return false;
    }
#endif
`,f=`
uniform int uObjectId;
uniform int uInstanceCount;
uniform int uGroupCount;

uniform int uPickType;
uniform int uMarkingType;

uniform vec4 uCameraPlane;
uniform vec4 uLod;

#if dClipObjectCount != 0
    uniform int uClipObjectType[dClipObjectCount];
    uniform bool uClipObjectInvert[dClipObjectCount];
    uniform vec3 uClipObjectPosition[dClipObjectCount];
    uniform vec4 uClipObjectRotation[dClipObjectCount];
    uniform vec3 uClipObjectScale[dClipObjectCount];
    uniform mat4 uClipObjectTransform[dClipObjectCount];

    #if defined(dClipping)
        #if __VERSION__ == 100 || defined(dClippingType_instance) || !defined(dVaryingGroup)
            varying float vClipping;
        #else
            flat in float vClipping;
        #endif
    #endif
#endif

#if defined(dColorMarker)
    uniform vec3 uHighlightColor;
    uniform vec3 uSelectColor;
    uniform vec3 uDimColor;
    uniform float uHighlightStrength;
    uniform float uSelectStrength;
    uniform float uDimStrength;
    uniform int uMarkerPriority;
    uniform float uMarkerAverage;
#endif

#if defined(dNeedsMarker)
    uniform float uMarker;
    #if __VERSION__ == 100 || defined(dMarkerType_instance) || !defined(dVaryingGroup)
        varying float vMarker;
    #else
        flat in float vMarker;
    #endif
#endif

#if defined(dRenderVariant_colorDpoit)
    #define MAX_DPOIT_DEPTH 99999.0 // NOTE constant also set in TypeScript
    uniform sampler2D tDpoitDepth;
    uniform sampler2D tDpoitFrontColor;
#endif

varying vec3 vModelPosition;
varying vec3 vViewPosition;

uniform vec2 uViewOffset;
uniform float uModelScale;

uniform float uNear;
uniform float uFar;
uniform float uIsOrtho;

uniform bool uFog;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uFogColor;

uniform float uAlpha;
uniform float uPickingAlphaThreshold;
uniform bool uTransparentBackground;

uniform bool uDoubleSided;
bool interior;

uniform float uXrayEdgeFalloff;
uniform float uCelSteps;
uniform float uExposure;

uniform mat4 uProjection;

uniform int uRenderMask;
uniform bool uMarkingDepthTest;

uniform sampler2D tDepth;
uniform vec2 uDrawingBufferSize;

float getDepthPacked(const in vec2 coords) {
    return unpackRGBAToDepth(texture2D(tDepth, coords));
}

float getDepth(const in vec2 coords) {
    #ifdef depthTextureSupport
        return texture2D(tDepth, coords).r;
    #else
        return unpackRGBAToDepth(texture2D(tDepth, coords));
    #endif
}

float calcDepth(const in vec3 pos) {
    vec2 clipZW = pos.z * uProjection[2].zw + uProjection[3].zw;
    return 0.5 + 0.5 * clipZW.x / clipZW.y;
}

// "Bump Mapping Unparametrized Surfaces on the GPU" Morten S. Mikkelsen
// https://mmikk.github.io/papers3d/mm_sfgrad_bump.pdf
vec3 perturbNormal(in vec3 position, in vec3 normal, in float height, in float scale) {
    vec3 sigmaS = dFdx(position);
    vec3 sigmaT = dFdy(position);

    vec3 r1 = cross(sigmaT, normal);
    vec3 r2 = cross(normal, sigmaS);
    float det = dot(sigmaS, r1);
    if (det == 0.0) return normal;

    float bs = dFdx(height);
    float bt = dFdy(height);

    vec3 surfGrad = sign(det) * (bs * r1 + bt * r2);
    return normalize(abs(det) * normal - scale * surfGrad);
}

#ifdef dXrayShaded
    float calcXrayShadedAlpha(in float alpha, const in vec3 normal) {
        #if defined(dXrayShaded_on)
            alpha *= 1.0 - pow(abs(dot(normal, vec3(0.0, 0.0, 1.0))), uXrayEdgeFalloff);
        #elif defined(dXrayShaded_inverted)
            alpha *= pow(abs(dot(normal, vec3(0.0, 0.0, 1.0))), uXrayEdgeFalloff);
        #endif
        return clamp(alpha, 0.001, 0.999);
    }
#endif
`,u=`
uniform mat4 uProjection, uModel, uView;
uniform vec3 uCameraPosition;
uniform vec4 uCameraPlane;

uniform int uObjectId;
uniform int uVertexCount;
uniform int uInstanceCount;
uniform int uGroupCount;
uniform vec4 uInvariantBoundingSphere;
uniform vec4 uLod;

uniform bool uDoubleSided;
uniform int uPickType;
uniform float uTime;
uniform bool uEnableAnimation;

#if dClipObjectCount != 0
    uniform int uClipObjectType[dClipObjectCount];
    uniform bool uClipObjectInvert[dClipObjectCount];
    uniform vec3 uClipObjectPosition[dClipObjectCount];
    uniform vec4 uClipObjectRotation[dClipObjectCount];
    uniform vec3 uClipObjectScale[dClipObjectCount];
    uniform mat4 uClipObjectTransform[dClipObjectCount];

    #if defined(dClipping)
        uniform vec2 uClippingTexDim;
        uniform sampler2D tClipping;
        #if __VERSION__ == 100 || defined(dClippingType_instance) || !defined(dVaryingGroup)
            varying float vClipping;
        #else
            flat out float vClipping;
        #endif
    #endif
#endif

#if defined(dNeedsMarker)
    uniform float uMarker;
    uniform vec2 uMarkerTexDim;
    uniform sampler2D tMarker;
    #if __VERSION__ == 100 || defined(dMarkerType_instance) || !defined(dVaryingGroup)
        varying float vMarker;
    #else
        flat out float vMarker;
    #endif
#endif

varying vec3 vModelPosition;
varying vec3 vViewPosition;

uniform float uModelScale;

#if defined(noNonInstancedActiveAttribs)
    // int() is needed for some Safari versions
    // see https://bugs.webkit.org/show_bug.cgi?id=244152
    #define VertexID int(gl_VertexID)
#else
    attribute float aVertex;
    #define VertexID int(aVertex)
#endif

#if defined(enabledMultiDraw)
    #define DrawID gl_DrawID
#else
    #define DrawID uDrawId
#endif
`,l=`
// TODO find a better place for these convenience defines

#if defined(dRenderVariant_colorBlended) || defined(dRenderVariant_colorWboit) || defined(dRenderVariant_colorDpoit)
    #define dRenderVariant_color
#endif

#if defined(dColorType_instance) || defined(dColorType_group) || defined(dColorType_groupInstance) || defined(dColorType_vertex) || defined(dColorType_vertexInstance)
    #define dColorType_texture
#endif

#if defined(dColorType_volume) || defined(dColorType_volumeInstance)
    #define dColorType_grid
#endif

#if defined(dColorType_attribute) || defined(dColorType_texture) || defined(dColorType_grid)
    #define dColorType_varying
#endif

#if ((defined(dRenderVariant_color) || defined(dRenderVariant_tracing)) && defined(dColorMarker)) || defined(dRenderVariant_marking)
    #define dNeedsMarker
#endif

#if defined(dXrayShaded_on) || defined(dXrayShaded_inverted)
    #define dXrayShaded
#endif

#if defined(dRenderVariant_color) || defined(dRenderVariant_tracing) || ((defined(dRenderVariant_depth) || defined(dRenderVariant_pick)) && defined(dXrayShaded))
    #define dNeedsNormal
#endif

#define MaskAll 0
#define MaskOpaque 1
#define MaskTransparent 2

//

#define PI 3.14159265
#define RECIPROCAL_PI 0.31830988618
#define EPSILON 1e-6
#define ONE_MINUS_EPSILON 1.0 - EPSILON
#define TWO_PI 6.2831853
#define HALF_PI 1.570796325

#define PALETTE_SCALE 16777214.0 // (1 << 24) - 2

#define saturate(a) clamp(a, 0.0, 1.0)

#if __VERSION__ == 100
    #define round(x) floor((x) + 0.5)
#endif

float intDiv(const in float a, const in float b) { return float(int(a) / int(b)); }
vec2 ivec2Div(const in vec2 a, const in vec2 b) { return vec2(ivec2(a) / ivec2(b)); }
float intMod(const in float a, const in float b) { return a - b * float(int(a) / int(b)); }
int imod(const in int a, const in int b) { return a - b * (a / b); }

float pow2(const in float x) { return x * x; }

vec3 packIntToRGB(in float value) {
    value = clamp(round(value), 0.0, 16777216.0 - 1.0) + 1.0;
    vec3 c = vec3(0.0);
    c.b = mod(value, 256.0);
    value = floor(value / 256.0);
    c.g = mod(value, 256.0);
    value = floor(value / 256.0);
    c.r = mod(value, 256.0);
    return c / 255.0;
}
float unpackRGBToInt(const in vec3 rgb) {
    return (floor(rgb.r * 255.0 + 0.5) * 256.0 * 256.0 + floor(rgb.g * 255.0 + 0.5) * 256.0 + floor(rgb.b * 255.0 + 0.5)) - 1.0;
}

vec2 packUnitIntervalToRG(const in float v) {
    vec2 enc;
    enc.xy = vec2(fract(v * 256.0), v);
    enc.y -= enc.x * (1.0 / 256.0);
    enc.xy *=  256.0 / 255.0;

    return enc;
}

float unpackRGToUnitInterval(const in vec2 enc) {
    return dot(enc, vec2(255.0 / (256.0 * 256.0), 255.0 / 256.0));
}

float pack2x4(vec2 v) {
    vec2 clamped_v = clamp(v, 0.0, 1.0);
    vec2 scaled_v = floor(clamped_v * 15.0 + 0.5); // round to 0\u201315
    float c = scaled_v.x + scaled_v.y * 16.0;
    return c / 255.0;
}

vec2 unpack2x4(float f) {
    float c = floor(f * 255.0 + 0.5);
    float lo = mod(c, 16.0);
    float hi = floor(c / 16.0);
    return vec2(lo, hi) / 15.0;
}

vec3 screenSpaceToViewSpace(const in vec3 ssPos, const in mat4 invProjection) {
    vec4 p = vec4(ssPos * 2.0 - 1.0, 1.0);
    p = invProjection * p;
    return p.xyz / p.w;
}

const float PackUpscale = 256.0 / 255.0; // fraction -> 0..1 (including 1)
const float UnpackDownscale = 255.0 / 256.0; // 0..1 -> fraction (excluding 1)
const vec3 PackFactors = vec3(256.0 * 256.0 * 256.0, 256.0 * 256.0,  256.0);
const vec4 UnpackFactors = UnpackDownscale / vec4(PackFactors, 1.0);
const float ShiftRight8 = 1.0 / 256.0;

vec4 packDepthToRGBA(const in float v) {
    vec4 r = vec4(fract(v * PackFactors), v);
    r.yzw -= r.xyz * ShiftRight8; // tidy overflow
    return r * PackUpscale;
}
float unpackRGBAToDepth(const in vec4 v) {
    return dot(v, UnpackFactors);
}

vec4 packDepthWithAlphaToRGBA(const in float depth, const in float alpha){
    vec3 r = vec3(fract(depth * PackFactors.yz), depth);
    r.yz -= r.xy * ShiftRight8; // tidy overflow
    return vec4(r * PackUpscale, alpha);
}
vec2 unpackRGBAToDepthWithAlpha(const in vec4 v) {
    return vec2(dot(v.xyz, UnpackFactors.yzw), v.w);
}

vec4 sRGBToLinear(const in vec4 c) {
    return vec4(mix(pow(c.rgb * 0.9478672986 + vec3(0.0521327014), vec3(2.4)), c.rgb * 0.0773993808, vec3(lessThanEqual(c.rgb, vec3(0.04045)))), c.a);
}
vec4 linearTosRGB(const in vec4 c) {
    return vec4(mix(pow(c.rgb, vec3(0.41666)) * 1.055 - vec3(0.055), c.rgb * 12.92, vec3(lessThanEqual(c.rgb, vec3(0.0031308)))), c.a);
}

float luminance(vec3 c) {
    // https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
    const vec3 W = vec3(0.2125, 0.7154, 0.0721);
    return dot(c, W);
}

float linearizeDepth(const in float depth, const in float near, const in float far) {
    return (2.0 * near) / (far + near - depth * (far - near));
}

float perspectiveDepthToViewZ(const in float invClipZ, const in float near, const in float far) {
    return (near * far) / ((far - near) * invClipZ - far);
}

float orthographicDepthToViewZ(const in float linearClipZ, const in float near, const in float far) {
    return linearClipZ * (near - far) - near;
}

float depthToViewZ(const in float isOrtho, const in float linearClipZ, const in float near, const in float far) {
    return isOrtho == 1.0 ? orthographicDepthToViewZ(linearClipZ, near, far) : perspectiveDepthToViewZ(linearClipZ, near, far);
}

// see https://github.com/graphitemaster/normals_revisited and https://www.shadertoy.com/view/3s33zj
mat3 adjoint(const in mat4 m) {
    return mat3(
        cross(m[1].xyz, m[2].xyz),
        cross(m[2].xyz, m[0].xyz),
        cross(m[0].xyz, m[1].xyz)
    );
}

#if __VERSION__ == 100
    // transpose

    float transpose(const in float m) {
        return m;
    }

    mat2 transpose2(const in mat2 m) {
        return mat2(
            m[0][0], m[1][0],
            m[0][1], m[1][1]
        );
    }

    mat3 transpose3(const in mat3 m) {
        return mat3(
            m[0][0], m[1][0], m[2][0],
            m[0][1], m[1][1], m[2][1],
            m[0][2], m[1][2], m[2][2]
        );
    }

    mat4 transpose4(const in mat4 m) {
        return mat4(
            m[0][0], m[1][0], m[2][0], m[3][0],
            m[0][1], m[1][1], m[2][1], m[3][1],
            m[0][2], m[1][2], m[2][2], m[3][2],
            m[0][3], m[1][3], m[2][3], m[3][3]
        );
    }

    // inverse

    float inverse(const in float m) {
        return 1.0 / m;
    }

    mat2 inverse2(const in mat2 m) {
        return mat2(m[1][1],-m[0][1],
                -m[1][0], m[0][0]) / (m[0][0]*m[1][1] - m[0][1]*m[1][0]);
    }

    mat3 inverse3(const in mat3 m) {
        float a00 = m[0][0], a01 = m[0][1], a02 = m[0][2];
        float a10 = m[1][0], a11 = m[1][1], a12 = m[1][2];
        float a20 = m[2][0], a21 = m[2][1], a22 = m[2][2];

        float b01 = a22 * a11 - a12 * a21;
        float b11 = -a22 * a10 + a12 * a20;
        float b21 = a21 * a10 - a11 * a20;

        float det = a00 * b01 + a01 * b11 + a02 * b21;

        return mat3(b01, (-a22 * a01 + a02 * a21), (a12 * a01 - a02 * a11),
                    b11, (a22 * a00 - a02 * a20), (-a12 * a00 + a02 * a10),
                    b21, (-a21 * a00 + a01 * a20), (a11 * a00 - a01 * a10)) / det;
    }

    mat4 inverse4(const in mat4 m) {
        float
            a00 = m[0][0], a01 = m[0][1], a02 = m[0][2], a03 = m[0][3],
            a10 = m[1][0], a11 = m[1][1], a12 = m[1][2], a13 = m[1][3],
            a20 = m[2][0], a21 = m[2][1], a22 = m[2][2], a23 = m[2][3],
            a30 = m[3][0], a31 = m[3][1], a32 = m[3][2], a33 = m[3][3],

            b00 = a00 * a11 - a01 * a10,
            b01 = a00 * a12 - a02 * a10,
            b02 = a00 * a13 - a03 * a10,
            b03 = a01 * a12 - a02 * a11,
            b04 = a01 * a13 - a03 * a11,
            b05 = a02 * a13 - a03 * a12,
            b06 = a20 * a31 - a21 * a30,
            b07 = a20 * a32 - a22 * a30,
            b08 = a20 * a33 - a23 * a30,
            b09 = a21 * a32 - a22 * a31,
            b10 = a21 * a33 - a23 * a31,
            b11 = a22 * a33 - a23 * a32,

            det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;

        return mat4(
            a11 * b11 - a12 * b10 + a13 * b09,
            a02 * b10 - a01 * b11 - a03 * b09,
            a31 * b05 - a32 * b04 + a33 * b03,
            a22 * b04 - a21 * b05 - a23 * b03,
            a12 * b08 - a10 * b11 - a13 * b07,
            a00 * b11 - a02 * b08 + a03 * b07,
            a32 * b02 - a30 * b05 - a33 * b01,
            a20 * b05 - a22 * b02 + a23 * b01,
            a10 * b10 - a11 * b08 + a13 * b06,
            a01 * b08 - a00 * b10 - a03 * b06,
            a30 * b04 - a31 * b02 + a33 * b00,
            a21 * b02 - a20 * b04 - a23 * b00,
            a11 * b07 - a10 * b09 - a12 * b06,
            a00 * b09 - a01 * b07 + a02 * b06,
            a31 * b01 - a30 * b03 - a32 * b00,
            a20 * b03 - a21 * b01 + a22 * b00) / det;
    }

    #define isNaN(x) ((x) != (x))
    #define isInf(x) ((x) == (x) + 1.0)
#else
    #define transpose2(m) transpose(m)
    #define transpose3(m) transpose(m)
    #define transpose4(m) transpose(m)

    #define inverse2(m) inverse(m)
    #define inverse3(m) inverse(m)
    #define inverse4(m) inverse(m)

    #define isNaN isnan
    #define isInf isinf
#endif

float hash(in float h) {
    return fract(sin(h) * 43758.5453123);
}

float noise(in vec3 x) {
    vec3 p = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    float n = p.x + p.y * 157.0 + 113.0 * p.z;
    return mix(
        mix(mix(hash(n + 0.0), hash(n + 1.0), f.x),
            mix(hash(n + 157.0), hash(n + 158.0), f.x), f.y),
        mix(mix(hash(n + 113.0), hash(n + 114.0), f.x),
            mix(hash(n + 270.0), hash(n + 271.0), f.x), f.y), f.z);
}

float fbm(in vec3 p) {
    float f = 0.0;
    f += 0.5 * noise(p);
    p *= 2.01;
    f += 0.25 * noise(p);
    p *= 2.02;
    f += 0.125 * noise(p);

    return f;
}
`,A=`
if (uLod.w == 0.0 && (uLod.x != 0.0 || uLod.y != 0.0)) {
    float d = (dot(uCameraPlane.xyz, vModelPosition) + uCameraPlane.w) / uModelScale;
    float ta = min(
        smoothstep(uLod.x, uLod.x + uLod.z, d),
        1.0 - smoothstep(uLod.y - uLod.z, uLod.y, d)
    );

    #if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        float at = 0.0;

        // shift by view-offset during multi-sample rendering to allow for blending
        vec2 coord = gl_FragCoord.xy + uViewOffset * 0.25;

        const mat4 thresholdMatrix = mat4(
            1.0 / 17.0,  9.0 / 17.0,  3.0 / 17.0, 11.0 / 17.0,
            13.0 / 17.0,  5.0 / 17.0, 15.0 / 17.0,  7.0 / 17.0,
            4.0 / 17.0, 12.0 / 17.0,  2.0 / 17.0, 10.0 / 17.0,
            16.0 / 17.0,  8.0 / 17.0, 14.0 / 17.0,  6.0 / 17.0
        );
        int ci = int(intMod(coord.x, 4.0));
        int ri = int(intMod(coord.y, 4.0));
        #if __VERSION__ == 100
            vec4 i = vec4(float(ci * 4 + ri));
            vec4 v = thresholdMatrix[0] * vec4(equal(i, vec4(0.0, 1.0, 2.0, 3.0))) +
                thresholdMatrix[1] * vec4(equal(i, vec4(4.0, 5.0, 6.0, 7.0))) +
                thresholdMatrix[2] * vec4(equal(i, vec4(8.0, 9.0, 10.0, 11.0))) +
                thresholdMatrix[3] * vec4(equal(i, vec4(12.0, 13.0, 14.0, 15.0)));
            at = v.x + v.y + v.z + v.w;
        #else
            at = thresholdMatrix[ci][ri];
        #endif

        if (ta < 0.99 && (ta < 0.01 || ta < at)) {
            discard;
        }
    #else
        if (ta < uPickingAlphaThreshold) {
            discard;
        }
    #endif
}
`,c=`
    // floatToRgba adapted from https://github.com/equinor/glsl-float-to-rgba
    // MIT License, Copyright (c) 2020 Equinor

    float shiftRight (float v, float amt) {
    v = floor(v) + 0.5;
    return floor(v / exp2(amt));
    }
    float shiftLeft (float v, float amt) {
        return floor(v * exp2(amt) + 0.5);
    }
    float maskLast (float v, float bits) {
        return mod(v, shiftLeft(1.0, bits));
    }
    float extractBits (float num, float from, float to) {
        from = floor(from + 0.5); to = floor(to + 0.5);
        return maskLast(shiftRight(num, from), to - from);
    }

    vec4 floatToRgba(float texelFloat, bool littleEndian) {
        if (texelFloat == 0.0) return vec4(0.0, 0.0, 0.0, 0.0);
        float sign = texelFloat > 0.0 ? 0.0 : 1.0;
        texelFloat = abs(texelFloat);
        float exponent = floor(log2(texelFloat));
        float biased_exponent = exponent + 127.0;
        float fraction = ((texelFloat / exp2(exponent)) - 1.0) * 8388608.0;
        float t = biased_exponent / 2.0;
        float last_bit_of_biased_exponent = fract(t) * 2.0;
        float remaining_bits_of_biased_exponent = floor(t);
        float byte4 = extractBits(fraction, 0.0, 8.0) / 255.0;
        float byte3 = extractBits(fraction, 8.0, 16.0) / 255.0;
        float byte2 = (last_bit_of_biased_exponent * 128.0 + extractBits(fraction, 16.0, 23.0)) / 255.0;
        float byte1 = (sign * 128.0 + remaining_bits_of_biased_exponent) / 255.0;
        return (
            littleEndian
                ? vec4(byte4, byte3, byte2, byte1)
                : vec4(byte1, byte2, byte3, byte4)
        );
    }
`,D=`
#if dLightCount != 0
    uniform vec3 uLightDirection[dLightCount];
    uniform vec3 uLightColor[dLightCount];
#endif
uniform vec3 uAmbientColor;

struct PhysicalMaterial {
    vec3 diffuseColor;
    float roughness;
    vec3 specularColor;
    float specularF90;
};

struct IncidentLight {
    vec3 color;
    vec3 direction;
};

struct ReflectedLight {
    vec3 directDiffuse;
    vec3 directSpecular;
    vec3 indirectDiffuse;
    vec3 indirectSpecular;
};

struct GeometricContext {
    vec3 position;
    vec3 normal;
    vec3 viewDir;
};

vec3 BRDF_Lambert(const in vec3 diffuseColor) {
    return RECIPROCAL_PI * diffuseColor;
}

vec3 F_Schlick(const in vec3 f0, const in float f90, const in float dotVH) {
    // Original approximation by Christophe Schlick '94
    // float fresnel = pow( 1.0 - dotVH, 5.0 );
    // Optimized variant (presented by Epic at SIGGRAPH '13)
    // https://cdn2.unrealengine.com/Resources/files/2013SiggraphPresentationsNotes-26915738.pdf
    float fresnel = exp2((-5.55473 * dotVH - 6.98316) * dotVH);
    return f0 * (1.0 - fresnel) + (f90 * fresnel);
}

// Moving Frostbite to Physically Based Rendering 3.0 - page 12, listing 2
// https://seblagarde.files.wordpress.com/2015/07/course_notes_moving_frostbite_to_pbr_v32.pdf
float V_GGX_SmithCorrelated(const in float alpha, const in float dotNL, const in float dotNV) {
    float a2 = pow2(alpha);
    float gv = dotNL * sqrt(a2 + (1.0 - a2) * pow2(dotNV));
    float gl = dotNV * sqrt(a2 + (1.0 - a2) * pow2(dotNL));
    return 0.5 / max(gv + gl, EPSILON);
}

// Microfacet Models for Refraction through Rough Surfaces - equation (33)
// http://graphicrants.blogspot.com/2013/08/specular-brdf-reference.html
// alpha is "roughness squared" in Disney\u2019s reparameterization
float D_GGX(const in float alpha, const in float dotNH) {
    float a2 = pow2(alpha);
    float denom = pow2(dotNH) * (a2 - 1.0) + 1.0; // avoid alpha = 0 with dotNH = 1
    return RECIPROCAL_PI * a2 / pow2(denom);
}

// GGX Distribution, Schlick Fresnel, GGX_SmithCorrelated Visibility
vec3 BRDF_GGX(const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 f0, const in float f90, const in float roughness) {
    float alpha = pow2(roughness); // UE4's roughness
    vec3 halfDir = normalize( lightDir + viewDir);
    float dotNL = saturate(dot(normal, lightDir));
    float dotNV = saturate(dot(normal, viewDir));
    float dotNH = saturate(dot(normal, halfDir));
    float dotVH = saturate(dot(viewDir, halfDir));
    vec3 F = F_Schlick(f0, f90, dotVH);
    float V = V_GGX_SmithCorrelated(alpha, dotNL, dotNV);
    float D = D_GGX(alpha, dotNH);
    return F * (V * D);
}

// Analytical approximation of the DFG LUT, one half of the
// split-sum approximation used in indirect specular lighting.
// via 'environmentBRDF' from "Physically Based Shading on Mobile"
// https://www.unrealengine.com/blog/physically-based-shading-on-mobile
vec2 DFGApprox(const in vec3 normal, const in vec3 viewDir, const in float roughness) {
    float dotNV = saturate(dot(normal, viewDir));
    const vec4 c0 = vec4(-1, -0.0275, -0.572, 0.022);
    const vec4 c1 = vec4(1, 0.0425, 1.04, -0.04);
    vec4 r = roughness * c0 + c1;
    float a004 = min(r.x * r.x, exp2(-9.28 * dotNV)) * r.x + r.y;
    vec2 fab = vec2(-1.04, 1.04) * a004 + r.zw;
    return fab;
}

// Fdez-Ag\xFCera's "Multiple-Scattering Microfacet Model for Real-Time Image Based Lighting"
// Approximates multiscattering in order to preserve energy.
// http://www.jcgt.org/published/0008/01/03/
void computeMultiscattering(const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter) {
    vec2 fab = DFGApprox(normal, viewDir, roughness);
    vec3 FssEss = specularColor * fab.x + specularF90 * fab.y;
    float Ess = fab.x + fab.y;
    float Ems = 1.0 - Ess;
    vec3 Favg = specularColor + (1.0 - specularColor) * 0.047619; // 1/21
    vec3 Fms = FssEss * Favg / (1.0 - Ems * Favg);
    singleScatter += FssEss;
    multiScatter += Fms * Ems;
}

void RE_Direct_Physical(const in IncidentLight directLight, const in GeometricContext geometry, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    float dotNL = saturate(dot(geometry.normal, directLight.direction));
    vec3 irradiance = dotNL * directLight.color;
    reflectedLight.directSpecular += irradiance * BRDF_GGX(directLight.direction, geometry.viewDir, geometry.normal, material.specularColor, material.specularF90, material.roughness);
    reflectedLight.directDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
}

void RE_IndirectDiffuse_Physical(const in vec3 irradiance, const in GeometricContext geometry, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
}

void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in GeometricContext geometry, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    // Both indirect specular and indirect diffuse light accumulate here
    vec3 singleScattering = vec3(0.0);
    vec3 multiScattering = vec3(0.0);
    vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
    computeMultiscattering(geometry.normal, geometry.viewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering);
    vec3 diffuse = material.diffuseColor * (1.0 - ( singleScattering + multiScattering));
    reflectedLight.indirectSpecular += radiance * singleScattering;
    reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;
    reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
}
`,F=`
varying vec3 vNormal;
`,a=`
vec4 readFromTexture(const in sampler2D tex, const in float i, const in vec2 dim) {
    float x = intMod(i, dim.x);
    float y = floor(intDiv(i, dim.x));
    vec2 uv = (vec2(x, y) + 0.5) / dim;
    return texture2D(tex, uv);
}

vec4 readFromTexture(const in sampler2D tex, const in int i, const in vec2 dim) {
    int x = imod(i, int(dim.x));
    int y = i / int(dim.x);
    vec2 uv = (vec2(x, y) + 0.5) / dim;
    return texture2D(tex, uv);
}
`,B=`
    // rgbaToFloat adapted from https://github.com/ihmeuw/glsl-rgba-to-float
    // BSD 3-Clause License
    //
    // Copyright (c) 2019, Institute for Health Metrics and Evaluation All rights reserved.
    // Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
    //  - Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
    //  - Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
    //  - Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.
    //
    // THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES,
    // INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED.
    // IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY,
    // OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA,
    // OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
    // OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED
    // OF THE POSSIBILITY OF SUCH DAMAGE.

    ivec4 floatsToBytes(vec4 inputFloats, bool littleEndian) {
        ivec4 bytes = ivec4(inputFloats * 255.0);
        return (
            littleEndian
                ? bytes.abgr
                : bytes
        );
    }

    // Break the four bytes down into an array of 32 bits.
    void bytesToBits(const in ivec4 bytes, out bool bits[32]) {
        for (int channelIndex = 0; channelIndex < 4; ++channelIndex) {
            float acc = float(bytes[channelIndex]);
            for (int indexInByte = 7; indexInByte >= 0; --indexInByte) {
                float powerOfTwo = exp2(float(indexInByte));
                bool bit = acc >= powerOfTwo;
                bits[channelIndex * 8 + (7 - indexInByte)] = bit;
                acc = mod(acc, powerOfTwo);
            }
        }
    }

    // Compute the exponent of the 32-bit float.
    float getExponent(bool bits[32]) {
        const int startIndex = 1;
        const int bitStringLength = 8;
        const int endBeforeIndex = startIndex + bitStringLength;
        float acc = 0.0;
        int pow2 = bitStringLength - 1;
        for (int bitIndex = startIndex; bitIndex < endBeforeIndex; ++bitIndex) {
            acc += float(bits[bitIndex]) * exp2(float(pow2--));
        }
        return acc;
    }

    // Compute the mantissa of the 32-bit float.
    float getMantissa(bool bits[32], bool subnormal) {
        const int startIndex = 9;
        const int bitStringLength = 23;
        const int endBeforeIndex = startIndex + bitStringLength;
        // Leading/implicit/hidden bit convention:
        // If the number is not subnormal (with exponent 0), we add a leading 1 digit.
        float acc = float(!subnormal) * exp2(float(bitStringLength));
        int pow2 = bitStringLength - 1;
        for (int bitIndex = startIndex; bitIndex < endBeforeIndex; ++bitIndex) {
            acc += float(bits[bitIndex]) * exp2(float(pow2--));
        }
        return acc;
    }

    // Parse the float from its 32 bits.
    float bitsToFloat(bool bits[32]) {
        float signBit = float(bits[0]) * -2.0 + 1.0;
        float exponent = getExponent(bits);
        bool subnormal = abs(exponent - 0.0) < 0.01;
        float mantissa = getMantissa(bits, subnormal);
        float exponentBias = 127.0;
        return signBit * mantissa * exp2(exponent - exponentBias - 23.0);
    }

    float rgbaToFloat(vec4 texelRGBA, bool littleEndian) {
        ivec4 rgbaBytes = floatsToBytes(texelRGBA, littleEndian);
        bool bits[32];
        bytesToBits(rgbaBytes, bits);
        return bitsToFloat(bits);
    }
`,O=`
#if defined(dSizeType_uniform)
    uniform float uSize;
#elif defined(dSizeType_attribute)
    attribute float aSize;
#elif defined(dSizeType_instance) || defined(dSizeType_group) || defined(dSizeType_groupInstance) || defined(dSizeType_vertex) || defined(dSizeType_vertexInstance)
    uniform vec2 uSizeTexDim;
    uniform sampler2D tSize;
#endif

uniform float uSizeFactor;
`,k=`
vec4 texture3dFrom1dTrilinear(const in sampler2D tex, const in vec3 pos, const in vec3 gridDim, const in vec2 texDim, const in float offset) {
    float gdYZ = gridDim.z * gridDim.y;
    float gdZ = gridDim.z;
    vec3 p0 = floor(pos * gridDim);
    vec3 p1 = ceil(pos * gridDim);
    vec3 pd = (pos * gridDim - p0) / (p1 - p0);
    vec4 s000 = readFromTexture(tex, offset + p0.z + p0.y * gdZ + p0.x * gdYZ, texDim);
    vec4 s100 = readFromTexture(tex, offset + p0.z + p0.y * gdZ + p1.x * gdYZ, texDim);
    vec4 s001 = readFromTexture(tex, offset + p1.z + p0.y * gdZ + p0.x * gdYZ, texDim);
    vec4 s101 = readFromTexture(tex, offset + p1.z + p0.y * gdZ + p1.x * gdYZ, texDim);
    vec4 s010 = readFromTexture(tex, offset + p0.z + p1.y * gdZ + p0.x * gdYZ, texDim);
    vec4 s110 = readFromTexture(tex, offset + p0.z + p1.y * gdZ + p1.x * gdYZ, texDim);
    vec4 s011 = readFromTexture(tex, offset + p1.z + p1.y * gdZ + p0.x * gdYZ, texDim);
    vec4 s111 = readFromTexture(tex, offset + p1.z + p1.y * gdZ + p1.x * gdYZ, texDim);
    vec4 s00 = mix(s000, s100, pd.x);
    vec4 s01 = mix(s001, s101, pd.x);
    vec4 s10 = mix(s010, s110, pd.x);
    vec4 s11 = mix(s011, s111, pd.x);
    vec4 s0 = mix(s00, s10, pd.y);
    vec4 s1 = mix(s01, s11, pd.y);
    return mix(s0, s1, pd.z);
}
`,H=`
vec4 texture3dFrom2dLinear(sampler2D tex, vec3 pos, vec3 gridDim, vec2 texDim) {
    float zSlice0 = floor(pos.z * gridDim.z);
    float column0 = intMod(zSlice0 * gridDim.x, texDim.x) / gridDim.x;
    float row0 = floor(intDiv(zSlice0 * gridDim.x, texDim.x));
    vec2 coord0 = (vec2(column0 * gridDim.x, row0 * gridDim.y) + (pos.xy * gridDim.xy)) / texDim;
    vec4 color0 = texture2D(tex, coord0);

    float zSlice1 = zSlice0 + 1.0;
    float column1 = intMod(zSlice1 * gridDim.x, texDim.x) / gridDim.x;
    float row1 = floor(intDiv(zSlice1 * gridDim.x, texDim.x));
    vec2 coord1 = (vec2(column1 * gridDim.x, row1 * gridDim.y) + (pos.xy * gridDim.xy)) / texDim;
    vec4 color1 = texture2D(tex, coord1);

    float delta0 = abs((pos.z * gridDim.z) - zSlice0);
    return mix(color0, color1, delta0);
}
`,I=`
vec4 texture3dFrom2dNearest(sampler2D tex, vec3 pos, vec3 gridDim, vec2 texDim) {
    float zSlice = floor(pos.z * gridDim.z + 0.5); // round to nearest z-slice
    float column = intMod(zSlice * gridDim.x, texDim.x) / gridDim.x;
    float row = floor(intDiv(zSlice * gridDim.x, texDim.x));
    vec2 coord = (vec2(column * gridDim.x, row * gridDim.y) + (pos.xy * gridDim.xy)) / texDim;
    return texture2D(tex, coord);
}
`,L=`
#if defined(dRenderVariant_colorWboit)
    if (uRenderMask == MaskOpaque) {
        if (preFogAlpha < 1.0) {
            discard;
        }
    } else if (uRenderMask == MaskTransparent) {
        if (preFogAlpha != 1.0 && fragmentDepth < getDepth(gl_FragCoord.xy / uDrawingBufferSize)) {
            #ifdef dTransparentBackfaces_off
                if (interior) discard;
            #endif
            float alpha = gl_FragColor.a;
            float wboitWeight = alpha * clamp(pow(1.0 - fragmentDepth, 2.0), 0.01, 1.0);
            gl_FragColor = vec4(gl_FragColor.rgb * alpha * wboitWeight, alpha);
            // extra alpha is to handle pre-multiplied alpha
            #ifndef dGeometryType_directVolume
                gl_FragData[1] = vec4((uTransparentBackground ? alpha : 1.0) * alpha * wboitWeight);
            #else
                gl_FragData[1] = vec4(alpha * alpha * wboitWeight);
            #endif
        } else {
            discard;
        }
    }
#endif
`,Q=`
#if defined(dRenderVariant_colorDpoit)
    if (uRenderMask == MaskOpaque) {
        if (preFogAlpha < 1.0) {
            discard;
        }
    } else if (uRenderMask == MaskTransparent) {
        vec2 coords = gl_FragCoord.xy / uDrawingBufferSize;
        if (preFogAlpha != 1.0 && fragmentDepth < getDepth(coords)) {
            #ifdef dTransparentBackfaces_off
                if (interior) discard;
            #endif

            // adapted from https://github.com/tsherif/webgl2examples
            // The MIT License, Copyright 2017 Tarek Sherif, Shuai Shao

            vec2 lastDepth = texture2D(tDpoitDepth, coords).rg;
            vec4 lastFrontColor = texture2D(tDpoitFrontColor, coords);

            vec4 fragColor = gl_FragColor;

            // depth value always increases
            // so we can use MAX blend equation
            gl_FragData[2].rg = vec2(-MAX_DPOIT_DEPTH);

            // front color always increases
            // so we can use MAX blend equation
            gl_FragColor = lastFrontColor;

            // back color is separately blend afterwards each pass
            gl_FragData[1] = vec4(0.0);

            float nearestDepth = -lastDepth.x;
            float furthestDepth = lastDepth.y;
            float alphaMultiplier = 1.0 - lastFrontColor.a;

            if (fragmentDepth < nearestDepth || fragmentDepth > furthestDepth) {
                // Skip this depth since it's been peeled.
                return;
            }

            if (fragmentDepth > nearestDepth && fragmentDepth < furthestDepth) {
                // This needs to be peeled.
                // The ones remaining after MAX blended for
                // all need-to-peel will be peeled next pass.
                gl_FragData[2].rg = vec2(-fragmentDepth, fragmentDepth);
                return;
            }

            // write to back and front color buffer
            if (fragmentDepth == nearestDepth) {
                gl_FragColor.rgb += fragColor.rgb * fragColor.a * alphaMultiplier;
                gl_FragColor.a = 1.0 - alphaMultiplier * (1.0 - fragColor.a);
            } else {
                gl_FragData[1] += fragColor;
            }

        } else {
            discard;
        }
    }
#endif
`,S=`
precision highp float;
precision highp int;

#include common
#include read_from_texture
#include common_vert_params
#include color_vert_params
#include size_vert_params
#include common_clip
#include common_animation

uniform float uPixelRatio;
uniform vec4 uViewport;

attribute vec3 aPosition;
attribute mat4 aTransform;
attribute float aInstance;
attribute float aGroup;

void main(){
    int vertexId = VertexID;

    #include assign_group
    #include assign_color_varying
    #include assign_marker_varying
    #include assign_clipping_varying
    #include assign_position
    #include assign_size

    #ifdef dPointSizeAttenuation
        gl_PointSize = size * uPixelRatio * ((uViewport.w / 2.0) / -mvPosition.z) * 5.0;
    #else
        gl_PointSize = size * uPixelRatio;
    #endif
    gl_PointSize = max(1.0, gl_PointSize);

    gl_Position = uProjection * mvPosition;

    #include clip_instance
}
`,W=`
precision highp float;
precision highp int;

#include common
#include common_frag_params
#include color_frag_params
#include common_clip

const vec2 center = vec2(0.5);
const float radius = 0.5;

void main(){
    #include fade_lod
    #include clip_pixel

    float fragmentDepth = gl_FragCoord.z;
    #include assign_material_color

    #if defined(dPointStyle_circle)
        float dist = distance(gl_PointCoord, center);
        if (dist > radius) discard;
    #elif defined(dPointStyle_fuzzy)
        float dist = distance(gl_PointCoord, center);
        float fuzzyAlpha = 1.0 - smoothstep(0.0, radius, dist);
        if (fuzzyAlpha < 0.0001) discard;
    #endif

    #if defined(dPointStyle_fuzzy) && (defined(dRenderVariant_color) || defined(dRenderVariant_tracing))
        material.a *= fuzzyAlpha;
    #endif

    #include check_transparency

    #if defined(dRenderVariant_pick)
        #include check_picking_alpha
        #ifdef requiredDrawBuffers
            gl_FragColor = vObject;
            gl_FragData[1] = vInstance;
            gl_FragData[2] = vGroup;
            gl_FragData[3] = packDepthToRGBA(fragmentDepth);
        #else
            gl_FragColor = vColor;
        #endif
    #elif defined(dRenderVariant_depth)
        gl_FragColor = material;
    #elif defined(dRenderVariant_marking)
        gl_FragColor = material;
    #elif defined(dRenderVariant_emissive)
        gl_FragColor = material;
    #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        gl_FragColor = material;
        #include apply_marker_color

        #if defined(dRenderVariant_color)
            #include apply_fog
            #include wboit_write
            #include dpoit_write
        #elif defined(dRenderVariant_tracing)
            gl_FragData[1] = vec4(normalize(vViewPosition), emissive);
            gl_FragData[2] = vec4(material.rgb, uDensity);
        #endif
    #endif
}
`,X=`
precision highp float;
precision highp int;

#include common
#include read_from_texture
#include common_vert_params
#include color_vert_params
#include size_vert_params
#include common_clip
#include common_animation

uniform mat4 uModelView;
uniform mat4 uInvProjection;
uniform float uIsOrtho;
uniform bool uIsAsymmetricProjection;

uniform vec2 uTexDim;
uniform sampler2D tPositionGroup;

attribute mat4 aTransform;
attribute float aInstance;

varying float vRadius;
varying vec3 vPoint;
varying vec3 vPointViewPosition;

/**
 * Bounding rectangle of a clipped, perspective-projected 3D Sphere.
 * Michael Mara, Morgan McGuire. 2013
 *
 * Specialization by Arseny Kapoulkine, MIT License Copyright (c) 2018
 * https://github.com/zeux/niagara
 *
 * Only works for for symmetric projections.
 */
void sphereProjection(const in vec3 p, const in float r, const in vec2 mapping) {
    vec3 pr = p * r;
    float pzr2 = p.z * p.z - r * r;

    float vx = sqrt(p.x * p.x + pzr2);
    float minx = ((vx * p.x - pr.z) / (vx * p.z + pr.x)) * uProjection[0][0];
    float maxx = ((vx * p.x + pr.z) / (vx * p.z - pr.x)) * uProjection[0][0];

    float vy = sqrt(p.y * p.y + pzr2);
    float miny = ((vy * p.y - pr.z) / (vy * p.z + pr.y)) * uProjection[1][1];
    float maxy = ((vy * p.y + pr.z) / (vy * p.z - pr.y)) * uProjection[1][1];

    gl_Position.xy = vec2(maxx + minx, maxy + miny) * -0.5;
    gl_Position.xy -= mapping * vec2(maxx - minx, maxy - miny) * 0.5;
    gl_Position.xy *= gl_Position.w;
}

const mat4 D = mat4(
    1.0, 0.0, 0.0, 0.0,
    0.0, 1.0, 0.0, 0.0,
    0.0, 0.0, 1.0, 0.0,
    0.0, 0.0, 0.0, -1.0
);

/**
 * Compute point size and center using the technique described in:
 * "GPU-Based Ray-Casting of Quadratic Surfaces" http://dl.acm.org/citation.cfm?id=2386396
 * by Christian Sigg, Tim Weyrich, Mario Botsch, Markus Gross.
 */
void quadraticProjection(const in vec3 position, const in float radius, const in vec2 mapping, const in mat4 transform) {
    vec2 xbc, ybc;

    mat4 T = mat4(
        radius, 0.0, 0.0, 0.0,
        0.0, radius, 0.0, 0.0,
        0.0, 0.0, radius, 0.0,
        position.x, position.y, position.z, 1.0
    );

    mat4 R = transpose4(uProjection * uModelView * transform * T);
    float A = dot(R[3], D * R[3]);
    float B = -2.0 * dot(R[0], D * R[3]);
    float C = dot(R[0], D * R[0]);
    xbc[0] = (-B - sqrt(B * B - 4.0 * A * C)) / (2.0 * A);
    xbc[1] = (-B + sqrt(B * B - 4.0 * A * C)) / (2.0 * A);
    float sx = abs(xbc[0] - xbc[1]) * 0.5;

    A = dot(R[3], D * R[3]);
    B = -2.0 * dot(R[1], D * R[3]);
    C = dot(R[1], D * R[1]);
    ybc[0] = (-B - sqrt(B * B - 4.0 * A * C)) / (2.0 * A);
    ybc[1] = (-B + sqrt(B * B - 4.0 * A * C)) / (2.0 * A);
    float sy = abs(ybc[0] - ybc[1]) * 0.5;

    gl_Position.xy = vec2(0.5 * (xbc.x + xbc.y), 0.5 * (ybc.x + ybc.y));
    gl_Position.xy -= mapping * vec2(sx, sy);
    gl_Position.xy *= gl_Position.w;
}

void main(void){
    vec2 mapping = vec2(1.0, 1.0); // vertices 2 and 5
    #if __VERSION__ == 100
        int m = imod(VertexID, 6);
    #else
        int m = VertexID % 6;
    #endif
    if (m == 0) {
        mapping = vec2(-1.0, 1.0);
    } else if (m == 1 || m == 3) {
        mapping = vec2(-1.0, -1.0);
    } else if (m == 4) {
        mapping = vec2(1.0, -1.0);
    }

    int vertexId = VertexID / 6;

    vec4 positionGroup = readFromTexture(tPositionGroup, vertexId, uTexDim);
    vec3 position = positionGroup.rgb;
    float group = positionGroup.a;

    position = applyWiggle(position, group, aInstance);
    mat4 transform = applyTumble(aTransform, aInstance, float(uObjectId));

    #include assign_color_varying
    #include assign_marker_varying
    #include assign_clipping_varying
    #include assign_size

    vRadius = size * uModelScale;

    vec4 position4 = vec4(position, 1.0);
    vModelPosition = (uModel * transform * position4).xyz; // for clipping in frag shader

    float d;
    if (uLod.w != 0.0 && (uLod.x != 0.0 || uLod.y != 0.0)) {
        if (uModelScale != 1.0) {
            vRadius *= uLod.w;
        } else {
            d = (dot(uCameraPlane.xyz, vModelPosition) + uCameraPlane.w) / uModelScale;
            float f = min(
                smoothstep(uLod.x, uLod.x + uLod.z, d),
                1.0 - smoothstep(uLod.y - uLod.z, uLod.y, d)
            ) * uLod.w;
            vRadius *= f;
        }
    }

    vec4 mvPosition = uModelView * transform * position4;

    #ifdef dApproximate
        vec4 mvCorner = vec4(mvPosition.xyz, 1.0);
        mvCorner.xy += mapping * vRadius;
        gl_Position = uProjection * mvCorner;
    #else
        if (uIsOrtho == 1.0) {
            vec4 mvCorner = vec4(mvPosition.xyz, 1.0);
            mvCorner.xy += mapping * vRadius;
            gl_Position = uProjection * mvCorner;
        } else if (uIsAsymmetricProjection) {
            gl_Position = uProjection * vec4(mvPosition.xyz, 1.0);
            quadraticProjection(position, vRadius / uModelScale, mapping, transform);
        } else {
            gl_Position = uProjection * vec4(mvPosition.xyz, 1.0);
            sphereProjection(mvPosition.xyz, vRadius, mapping);
        }
    #endif

    vec4 vPoint4 = uInvProjection * gl_Position;
    vPoint = vPoint4.xyz / vPoint4.w;
    vPointViewPosition = -mvPosition.xyz / mvPosition.w;

    if (gl_Position.z < -gl_Position.w) {
        mvPosition.z -= 2.0 * vRadius; // avoid clipping
        gl_Position.z = (uProjection * vec4(mvPosition.xyz, 1.0)).z;
    }

    if (uModelScale == 1.0) {
        if (uLod.w != 0.0 && (uLod.x != 0.0 || uLod.y != 0.0)) {
            if (d < uLod.x || d > uLod.y) {
                // move out of [ -w, +w ] to 'discard' in vert shader
                gl_Position.z = 2.0 * gl_Position.w;
            }
        }
    }

    #if defined(dClipPrimitive) && !defined(dClipVariant_instance) && dClipObjectCount != 0
        if (clipTest(vModelPosition / uModelScale)) {
            // move out of [ -w, +w ] to 'discard' in vert shader
            gl_Position.z = 2.0 * gl_Position.w;
        }
    #else
        #include clip_instance
    #endif
}
`,w=`
precision highp float;
precision highp int;

#define bumpEnabled

#include common
#include common_frag_params
#include color_frag_params
#include light_frag_params
#include common_clip

uniform mat4 uInvView;
uniform float uAlphaThickness;

uniform vec4 uInteriorColor;
uniform vec4 uInteriorSubstance;

varying float vRadius;
varying vec3 vPoint;
varying vec3 vPointViewPosition;

#ifdef dSolidInterior
    const bool solidInterior = true;
#else
    const bool solidInterior = false;
#endif

bool SphereImpostor(out vec3 modelPos, out vec3 cameraPos, out vec3 cameraNormal, out bool interior, out float fragmentDepth){
    vec3 cameraSpherePos = -vPointViewPosition;

    vec3 rayOrigin = mix(vec3(0.0, 0.0, 0.0), vPoint, uIsOrtho);
    vec3 rayDirection = mix(normalize(vPoint), vec3(0.0, 0.0, 1.0), uIsOrtho);
    vec3 cameraSphereDir = mix(cameraSpherePos, rayOrigin - cameraSpherePos, uIsOrtho);

    float B = dot(rayDirection, cameraSphereDir);
    float det = B * B + vRadius * vRadius - dot(cameraSphereDir, cameraSphereDir);

    if (det < 0.0) return false;

    float sqrtDet = sqrt(det);
    float posT = mix(B + sqrtDet, B - sqrtDet, uIsOrtho);
    float negT = mix(B - sqrtDet, B + sqrtDet, uIsOrtho);

    cameraPos = rayDirection * negT + rayOrigin;
    modelPos = (uInvView * vec4(cameraPos, 1.0)).xyz;
    fragmentDepth = calcDepth(cameraPos);

    bool objectClipped = false;

    #if !defined(dClipPrimitive) && defined(dClipVariant_pixel) && dClipObjectCount != 0
        if (clipTest(modelPos)) {
            objectClipped = true;
            fragmentDepth = -1.0;
        }
    #endif

    if (fragmentDepth > 0.0) {
        cameraNormal = normalize(cameraPos - cameraSpherePos);
        interior = false;
        return true;
    } else if (uDoubleSided || solidInterior) {
        cameraPos = rayDirection * posT + rayOrigin;
        modelPos = (uInvView * vec4(cameraPos, 1.0)).xyz;
        fragmentDepth = calcDepth(cameraPos);
        cameraNormal = -normalize(cameraPos - cameraSpherePos);
        interior = true;
        if (fragmentDepth > 0.0) {
            #ifdef dSolidInterior
                if (!objectClipped) {
                    fragmentDepth = 0.0 + (0.0000001 / vRadius);
                    cameraNormal = -mix(normalize(vPoint), vec3(0.0, 0.0, -1.0), uIsOrtho);

                    // intersection of ray with near plane
                    float nearT = - (uNear + dot(rayOrigin, vec3(0.0, 0.0, 1.0))) / dot(rayDirection, vec3(0.0, 0.0, 1.0));
                    cameraPos = rayDirection * nearT + rayOrigin;
                    modelPos = (uInvView * vec4(cameraPos, 1.0)).xyz;
                }
            #endif
            return true;
        }
    }

    return false;
}

void main(void){
    vec3 cameraNormal;
    float fragmentDepth;

    #ifdef dApproximate
        vec3 pointDir = -vPointViewPosition - vPoint;
        if (dot(pointDir, pointDir) > vRadius * vRadius) discard;
        vec3 vViewPosition = -vPointViewPosition;
        fragmentDepth = gl_FragCoord.z;
        #if !defined(dIgnoreLight) || defined(dXrayShaded) || defined(dRenderVariant_tracing)
            pointDir.z -= cos(length(pointDir)) * vRadius * 0.5;
            cameraNormal = -normalize(pointDir);
        #endif
        interior = false;
    #else
        vec3 modelPos;
        vec3 cameraPos;
        bool hit = SphereImpostor(modelPos, cameraPos, cameraNormal, interior, fragmentDepth);
        if (!hit) discard;

        if (fragmentDepth < 0.0) discard;
        if (fragmentDepth > 1.0) discard;

        gl_FragDepthEXT = fragmentDepth;

        vec3 vModelPosition = modelPos;
        vec3 vViewPosition = cameraPos;
    #endif

    #include fade_lod
    #if !defined(dClipPrimitive) && defined(dClipVariant_pixel) && dClipObjectCount != 0
        #include clip_pixel
    #endif

    #ifdef dNeedsNormal
        vec3 normal = -cameraNormal;
    #endif

    #include assign_material_color

    #if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        if (uRenderMask == MaskTransparent && uAlphaThickness > 0.0) {
            material.a *= min(1.0, vRadius / (uAlphaThickness * uModelScale));
        }
    #endif

    #include check_transparency

    #if defined(dRenderVariant_pick)
        #include check_picking_alpha
        #ifdef requiredDrawBuffers
            gl_FragColor = vObject;
            gl_FragData[1] = vInstance;
            gl_FragData[2] = vGroup;
            gl_FragData[3] = packDepthToRGBA(fragmentDepth);
        #else
            gl_FragColor = vColor;
        #endif
    #elif defined(dRenderVariant_depth)
        gl_FragColor = material;
    #elif defined(dRenderVariant_marking)
        gl_FragColor = material;
    #elif defined(dRenderVariant_emissive)
        gl_FragColor = material;
    #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        #include apply_interior_color
        #include apply_light_color
        #include apply_marker_color

        #if defined(dRenderVariant_color)
            #include apply_fog
            #include wboit_write
            #include dpoit_write
        #elif defined(dRenderVariant_tracing)
            gl_FragData[1] = vec4(normal, emissive);
            gl_FragData[2] = vec4(material.rgb, uDensity);
        #endif
    #endif
}
`,Z=`
precision highp float;
precision highp int;

#include common
#include read_from_texture
#include common_vert_params
#include color_vert_params
#include size_vert_params
#include common_clip
#include common_animation

uniform mat4 uModelView;

attribute mat4 aTransform;
attribute float aInstance;
attribute float aGroup;

attribute vec3 aMapping;
attribute vec3 aStart;
attribute vec3 aEnd;
attribute float aScale;
attribute float aCap;
attribute float aColorMode;

varying mat4 vTransform;
varying vec3 vStart;
varying vec3 vEnd;
varying float vSize;
varying float vCap;

uniform float uIsOrtho;
uniform vec3 uCameraDir;

void main() {
    int vertexId = VertexID;

    #include assign_group
    #include assign_color_varying
    #include assign_marker_varying
    #include assign_clipping_varying
    #include assign_size

    mat4 transform = applyTumble(aTransform, aInstance, float(uObjectId));
    vec3 wigStart = applyWiggle(aStart, aGroup, aInstance);
    vec3 wigEnd = applyWiggle(aEnd, aGroup, aInstance);
    mat4 modelTransform = uModel * transform;

    vTransform = modelTransform;
    vStart = (modelTransform * vec4(wigStart, 1.0)).xyz;
    vEnd = (modelTransform * vec4(wigEnd, 1.0)).xyz;
    vSize = size * aScale * uModelScale;
    vCap = aCap;

    vModelPosition = (vStart + vEnd) * 0.5;
    vec3 camDir = -mix(normalize(vModelPosition - uCameraPosition), uCameraDir, uIsOrtho);
    vec3 dir = vEnd - vStart;
    float f = aMapping.x > 0.0 ? 1.0 : 0.0;
    // ensure cylinder 'dir' is pointing towards the camera
    if(dot(camDir, dir) < 0.0) {
        dir = -dir;
        f = 1.0 - f;
    }

    vec3 left = cross(camDir, dir);
    vec3 up = cross(left, dir);
    left = vSize * normalize(left);
    up = vSize * normalize(up);

    // move vertex in object-space from center to corner
    vModelPosition += aMapping.x * dir + aMapping.y * left + aMapping.z * up;

    vec4 mvPosition = uView * vec4(vModelPosition, 1.0);
    vViewPosition = mvPosition.xyz;
    gl_Position = uProjection * mvPosition;

    if (gl_Position.z < -gl_Position.w) {
        mvPosition.z -= 2.0 * (length(vEnd - vStart) + vSize); // avoid clipping
        gl_Position.z = (uProjection * mvPosition).z;
    }

    #if defined(dDualColor) && defined(dRenderVariant_color) && (defined(dColorType_group) || defined(dColorType_groupInstance))
        // dual-color mixing
        // - for aColorMode between 0 and 1 use aColorMode to interpolate
        // - for aColorMode == 2 do nothing, i.e., use vColor
        // - for aColorMode == 3 use position on cylinder axis to interpolate
        if (aColorMode <= 1.0){
            vColor.rgb = mix(vColor.rgb, color2.rgb, aColorMode);
        } else if (aColorMode == 3.0) {
            vColor.rgb = mix(vColor.rgb, color2.rgb, mix(-0.25, 1.25, f / 1.5));
        }
    #endif

    #include clip_instance
}
`,R=`
precision highp float;
precision highp int;

#define bumpEnabled

uniform mat4 uView;

varying mat4 vTransform;
varying vec3 vStart;
varying vec3 vEnd;
varying float vSize;
varying float vCap;

uniform vec3 uCameraDir;
uniform vec3 uCameraPosition;
uniform mat4 uInvView;

uniform vec4 uInteriorColor;
uniform vec4 uInteriorSubstance;

#include common
#include common_frag_params
#include color_frag_params
#include light_frag_params
#include common_clip

#ifdef dSolidInterior
    const bool solidInterior = true;
#else
    const bool solidInterior = false;
#endif

// adapted from https://www.shadertoy.com/view/4lcSRn
// The MIT License, Copyright 2016 Inigo Quilez
bool CylinderImpostor(
    in vec3 rayOrigin, in vec3 rayDir,
    in vec3 start, in vec3 end, in float radius,
    out vec3 cameraNormal, out bool interior,
    out vec3 modelPosition, out vec3 viewPosition, out float fragmentDepth
){
    vec3 ba = end - start;
    vec3 oc = rayOrigin - start;

    float baba = dot(ba, ba);
    float bard = dot(ba, rayDir);
    float baoc = dot(ba, oc);

    float k2 = baba - bard * bard;
    float k1 = baba * dot(oc, rayDir) - baoc * bard;
    float k0 = baba * dot(oc, oc) - baoc * baoc - radius * radius * baba;

    float h = k1 * k1 - k2 * k0;
    if (h < 0.0) return false;

    bool topCap = (vCap > 0.9 && vCap < 1.1) || vCap >= 2.9;
    bool bottomCap = (vCap > 1.9 && vCap < 2.1) || vCap >= 2.9;

    #ifdef dSolidInterior
        bool topInterior = !topCap;
        bool bottomInterior = !bottomCap;
        topCap = true;
        bottomCap = true;
    #else
        bool topInterior = false;
        bool bottomInterior = false;
    #endif

    bool clipped = false;
    bool objectClipped = false;

    // body outside
    h = sqrt(h);
    float t = (-k1 - h) / k2;
    float y = baoc + t * bard;
    if (y > 0.0 && y < baba) {
        interior = false;
        cameraNormal = (oc + t * rayDir - ba * y / baba) / radius;
        modelPosition = rayOrigin + t * rayDir;
        viewPosition = (uView * vec4(modelPosition, 1.0)).xyz;
        fragmentDepth = calcDepth(viewPosition);
        #if defined(dClipVariant_pixel) && dClipObjectCount != 0
            if (clipTest(modelPosition)) {
                objectClipped = true;
                fragmentDepth = -1.0;
                #ifdef dSolidInterior
                    topCap = !topInterior;
                    bottomCap = !bottomInterior;
                #endif
            }
        #endif
        if (fragmentDepth > 0.0) return true;
        clipped = true;
    }

    if (!clipped) {
        if (topCap && y < 0.0) {
            // top cap
            t = -baoc / bard;
            if (abs(k1 + k2 * t) < h) {
                interior = topInterior;
                cameraNormal = -ba / baba;
                modelPosition = rayOrigin + t * rayDir;
                viewPosition = (uView * vec4(modelPosition, 1.0)).xyz;
                fragmentDepth = calcDepth(viewPosition);
                #if defined(dClipVariant_pixel) && dClipObjectCount != 0
                    if (clipTest(modelPosition)) {
                        objectClipped = true;
                        fragmentDepth = -1.0;
                        #ifdef dSolidInterior
                            topCap = !topInterior;
                            bottomCap = !bottomInterior;
                        #endif
                    }
                #endif
                if (fragmentDepth > 0.0) {
                    #ifdef dSolidInterior
                        if (interior) cameraNormal = -rayDir;
                    #endif
                    #if defined(dClipVariant_pixel) && dClipObjectCount != 0
                        return true;
                    #else
                        return !interior;
                    #endif
                }
            }
        } else if (bottomCap && y >= 0.0) {
            // bottom cap
            t = (baba - baoc) / bard;
            if (abs(k1 + k2 * t) < h) {
                interior = bottomInterior;
                cameraNormal = ba / baba;
                modelPosition = rayOrigin + t * rayDir;
                viewPosition = (uView * vec4(modelPosition, 1.0)).xyz;
                fragmentDepth = calcDepth(viewPosition);
                #if defined(dClipVariant_pixel) && dClipObjectCount != 0
                    if (clipTest(modelPosition)) {
                        objectClipped = true;
                        fragmentDepth = -1.0;
                        #ifdef dSolidInterior
                            topCap = !topInterior;
                            bottomCap = !bottomInterior;
                        #endif
                    }
                #endif
                if (fragmentDepth > 0.0) {
                    #ifdef dSolidInterior
                        if (interior) cameraNormal = -rayDir;
                    #endif
                    #if defined(dClipVariant_pixel) && dClipObjectCount != 0
                        return true;
                    #else
                        return !interior;
                    #endif
                }
            }
        }
    }

    if (uDoubleSided || solidInterior) {
        // body inside
        h = -h;
        t = (-k1 - h) / k2;
        y = baoc + t * bard;
        if (y > 0.0 && y < baba) {
            interior = true;
            cameraNormal = -(oc + t * rayDir - ba * y / baba) / radius;
            modelPosition = rayOrigin + t * rayDir;
            viewPosition = (uView * vec4(modelPosition, 1.0)).xyz;
            fragmentDepth = calcDepth(viewPosition);
            if (fragmentDepth > 0.0) {
                #ifdef dSolidInterior
                    if (!objectClipped) {
                        fragmentDepth = 0.0 + (0.0000002 / vSize);
                        cameraNormal = -rayDir;

                        // intersection of ray in model space with near plane in camera space
                        vec3 cameraRayOrigin = (uView * vec4(rayOrigin, 1.0)).xyz;
                        vec3 cameraRayDir = (uView * vec4(rayDir, 0.0)).xyz;
                        float nearT = - (uNear + cameraRayOrigin.z) / cameraRayDir.z;
                        viewPosition = cameraRayOrigin + nearT * cameraRayDir;
                        modelPosition = (uInvView * vec4(viewPosition, 1.0)).xyz;
                    }
                #endif
                return true;
            }
        }

        if (topCap && y < 0.0) {
            // top cap
            t = -baoc / bard;
            if (abs(k1 + k2 * t) < -h) {
                interior = true;
                cameraNormal = ba / baba;
                modelPosition = rayOrigin + t * rayDir;
                viewPosition = (uView * vec4(modelPosition, 1.0)).xyz;
                fragmentDepth = calcDepth(viewPosition);
                if (fragmentDepth > 0.0) {
                    #ifdef dSolidInterior
                        if (!objectClipped) {
                            fragmentDepth = 0.0 + (0.0000002 / vSize);
                            cameraNormal = -rayDir;

                            // intersection of ray in model space with near plane in camera space
                            vec3 cameraRayOrigin = (uView * vec4(rayOrigin, 1.0)).xyz;
                            vec3 cameraRayDir = (uView * vec4(rayDir, 0.0)).xyz;
                            float nearT = - (uNear + cameraRayOrigin.z) / cameraRayDir.z;
                            viewPosition = cameraRayOrigin + nearT * cameraRayDir;
                            modelPosition = (uInvView * vec4(viewPosition, 1.0)).xyz;
                        }
                    #endif
                    return true;
                }
            }
        } else if (bottomCap && y >= 0.0) {
            // bottom cap
            t = (baba - baoc) / bard;
            if (abs(k1 + k2 * t) < -h) {
                interior = true;
                cameraNormal = -ba / baba;
                modelPosition = rayOrigin + t * rayDir;
                viewPosition = (uView * vec4(modelPosition, 1.0)).xyz;
                fragmentDepth = calcDepth(viewPosition);
                if (fragmentDepth > 0.0) {
                    #ifdef dSolidInterior
                        if (!objectClipped) {
                            fragmentDepth = 0.0 + (0.0000002 / vSize);
                            cameraNormal = -rayDir;

                            // intersection of ray in model space with near plane in camera space
                            vec3 cameraRayOrigin = (uView * vec4(rayOrigin, 1.0)).xyz;
                            vec3 cameraRayDir = (uView * vec4(rayDir, 0.0)).xyz;
                            float nearT = - (uNear + cameraRayOrigin.z) / cameraRayDir.z;
                            viewPosition = cameraRayOrigin + nearT * cameraRayDir;
                            modelPosition = (uInvView * vec4(viewPosition, 1.0)).xyz;
                        }
                    #endif
                    return true;
                }
            }
        }
    }

    return false;
}

void main() {
    vec3 rayOrigin = vModelPosition;
    vec3 rayDir = mix(normalize(vModelPosition - uCameraPosition), uCameraDir, uIsOrtho);

    vec3 cameraNormal;
    vec3 modelPosition;
    vec3 viewPosition;
    float fragmentDepth;
    bool hit = CylinderImpostor(rayOrigin, rayDir, vStart, vEnd, vSize, cameraNormal, interior, modelPosition, viewPosition, fragmentDepth);
    if (!hit) discard;

    if (fragmentDepth < 0.0) discard;
    if (fragmentDepth > 1.0) discard;

    gl_FragDepthEXT = fragmentDepth;

    vec3 vViewPosition = viewPosition;
    vec3 vModelPosition = modelPosition;

    #include fade_lod
    #include clip_pixel

    #ifdef dNeedsNormal
        mat3 normalMatrix = adjoint(uView);
        vec3 normal = normalize(normalMatrix * -normalize(cameraNormal));
    #endif

    #include assign_material_color
    #include check_transparency

    #if defined(dRenderVariant_pick)
        #include check_picking_alpha
        #ifdef requiredDrawBuffers
            gl_FragColor = vObject;
            gl_FragData[1] = vInstance;
            gl_FragData[2] = vGroup;
            gl_FragData[3] = packDepthToRGBA(fragmentDepth);
        #else
            gl_FragColor = vColor;
        #endif
    #elif defined(dRenderVariant_depth)
        gl_FragColor = material;
    #elif defined(dRenderVariant_marking)
        gl_FragColor = material;
    #elif defined(dRenderVariant_emissive)
        gl_FragColor = material;
    #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        #include apply_interior_color
        #include apply_light_color
        #include apply_marker_color

        #if defined(dRenderVariant_color)
            #include apply_fog
            #include wboit_write
            #include dpoit_write
        #elif defined(dRenderVariant_tracing)
            gl_FragData[1] = vec4(normal, emissive);
            gl_FragData[2] = vec4(material.rgb, uDensity);
        #endif
    #endif
}
`,K=`
precision highp float;
precision highp int;

#include common
#include read_from_texture
#include common_vert_params
#include color_vert_params
#include size_vert_params
#include common_clip

uniform mat4 uModelView;

attribute vec3 aPosition;
attribute vec2 aMapping;
attribute float aDepth;
attribute vec2 aTexCoord;
attribute mat4 aTransform;
attribute float aInstance;
attribute float aGroup;

uniform float uOffsetX;
uniform float uOffsetY;
uniform float uOffsetZ;

uniform float uIsOrtho;
uniform float uPixelRatio;
uniform vec4 uViewport;
uniform mat4 uInvHeadRotation;
uniform bool uHasHeadRotation;
uniform mat4 uModelViewEye;
uniform mat4 uInvModelViewEye;
uniform bool uHasEyeCamera;

varying vec2 vTexCoord;

void main(void){
    int vertexId = VertexID;

    #include assign_group
    #include assign_color_varying
    #include assign_marker_varying
    #include assign_clipping_varying
    #include assign_size

    vTexCoord = aTexCoord;

    float scale = uModelScale;

    float offsetX = uOffsetX * scale;
    float offsetY = uOffsetY * scale;
    float offsetZ = (uOffsetZ + aDepth * 0.95) * scale;

    vec4 position4 = vec4(aPosition, 1.0);
    vec4 mvPosition = uHasEyeCamera
         ? uModelViewEye * aTransform * position4
         : uModelView * aTransform * position4;

    vModelPosition = (uModel * aTransform * position4).xyz; // for clipping in frag shader

    // TODO
    // #ifdef FIXED_SIZE
    //     if (ortho) {
    //         scale /= pixelRatio * ((uViewport.w / 2.0) / -uCameraPosition.z) * 0.1;
    //     } else {
    //         scale /= pixelRatio * ((uViewport.w / 2.0) / -mvPosition.z) * 0.1;
    //     }
    // #endif

    vec4 mvCenter = vec4(mvPosition.xyz, 1.0);

    if (vTexCoord.x == 10.0) { // indicates background plane
        // move a bit to the back, taking distance to camera into account to avoid z-fighting
        offsetZ -= 0.001 * distance(uCameraPosition, (uProjection * mvCenter).xyz);
    }

    // apply Z offset in view space
    if (!uHasEyeCamera) {
        if (uIsOrtho == 1.0) {
            mvCenter.z += offsetZ;
        } else {
            mvCenter.xyz += normalize(-mvCenter.xyz) * offsetZ;
        }
    }

    if (uHasEyeCamera) {
        mvCenter = uModelView * uInvModelViewEye * mvCenter;
    }

    // project center to clip space
    vec4 clip = uProjection * mvCenter;

    // compute corner offset in screen-space units
    vec2 cornerOffset = aMapping * size * scale;
    cornerOffset.x += offsetX;
    cornerOffset.y += offsetY;

    if (uHasHeadRotation) {
        vec3 rotatedOffset = (uInvHeadRotation * vec4(cornerOffset, 0.0, 0.0)).xyz;
        clip += uProjection * vec4(rotatedOffset, 0.0);
    } else {
        // apply offset in clip space to avoid perspective distortion on the quad
        clip.xy += vec2(uProjection[0][0], uProjection[1][1]) * cornerOffset;
    }

    gl_Position = clip;

    vViewPosition = -mvCenter.xyz;

    #include clip_instance
}
`,o=`
precision highp float;
precision highp int;

#include common
#include common_frag_params
#include color_frag_params
#include common_clip

uniform sampler2D tFont;

uniform vec3 uBorderColor;
uniform float uBorderWidth;
uniform vec3 uBackgroundColor;
uniform float uBackgroundOpacity;

varying vec2 vTexCoord;

void main(){
    #include fade_lod
    #include clip_pixel

    float fragmentDepth = gl_FragCoord.z;

    // determine if this is a background or glyph fragment
    bool isBackground = vTexCoord.x > 1.0;

    // discard background for pick/marking/emissive, but keep it in depth
    #if !defined(dRenderVariant_color) && !defined(dRenderVariant_tracing) && !defined(dRenderVariant_depth)
        if (isBackground) discard;
    #endif

    // SDF test for glyph fragments \u2014 discard pixels outside glyph+border
    float rawSdf = 0.0;
    if (!isBackground) {
        rawSdf = texture2D(tFont, vTexCoord).a;
        float sdf = rawSdf + min(uBorderWidth, 0.49); // clamp to avoid exceeding max SDF range
        if (sdf < 0.5) discard;
    }

    #ifdef enabledFragDepth
        gl_FragDepthEXT = fragmentDepth;
    #endif

    // background writes its own opacity into depth alpha; glyphs stay opaque
    #define dHasMaterialOpacity
    float materialOpacity = isBackground ? uBackgroundOpacity : 1.0;
    #include assign_material_color

    if (isBackground) {
        #if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
            material = vec4(uBackgroundColor, uBackgroundOpacity * material.a);
        #endif
    } else {
        #if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
            if (uBorderWidth > 0.0 && rawSdf < 0.5) {
                material.xyz = uBorderColor;
            } else {
                // push text fragments forward in depth so they render in front of border
                #ifdef enabledFragDepth
                    gl_FragDepthEXT = fragmentDepth - 0.0001;
                #endif
            }
        #endif
    }

    #include check_transparency

    #if defined(dRenderVariant_pick)
        #include check_picking_alpha
        #ifdef requiredDrawBuffers
            gl_FragColor = vObject;
            gl_FragData[1] = vInstance;
            gl_FragData[2] = vGroup;
            gl_FragData[3] = packDepthToRGBA(fragmentDepth);
        #else
            gl_FragColor = vColor;
        #endif
    #elif defined(dRenderVariant_depth)
        gl_FragColor = material;
    #elif defined(dRenderVariant_marking)
        gl_FragColor = material;
    #elif defined(dRenderVariant_emissive)
        gl_FragColor = material;
    #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        gl_FragColor = material;
        #include apply_marker_color

        #if defined(dRenderVariant_color)
            #include apply_fog
            #include wboit_write
            #include dpoit_write
        #elif defined(dRenderVariant_tracing)
            gl_FragData[1] = vec4(-normalize(vViewPosition), emissive);
            gl_FragData[2] = vec4(material.rgb, uDensity);
        #endif
    #endif
}
`,s=`
precision highp float;
precision highp int;

#include common
#include read_from_texture
#include common_vert_params
#include color_vert_params
#include size_vert_params
#include common_clip
#include common_animation

uniform float uPixelRatio;
uniform vec4 uViewport;

attribute mat4 aTransform;
attribute float aInstance;
attribute float aGroup;

attribute vec2 aMapping;
attribute vec3 aStart;
attribute vec3 aEnd;

void trimSegment(const in vec4 start, inout vec4 end) {
    // trim end segment so it terminates between the camera plane and the near plane
    // conservative estimate of the near plane
    float a = uProjection[2][2];  // 3rd entry in 3rd column
    float b = uProjection[3][2];  // 3rd entry in 4th column
    float nearEstimate = -0.5 * b / a;
    float alpha = (nearEstimate - start.z) / (end.z - start.z);
    end.xyz = mix(start.xyz, end.xyz, alpha);
}

void main(){
    float aspect = uViewport.z / uViewport.w;
    int vertexId = VertexID;

    #include assign_group
    #include assign_color_varying
    #include assign_marker_varying
    #include assign_clipping_varying
    #include assign_size

    mat4 transform = applyTumble(aTransform, aInstance, float(uObjectId));
    vec3 wigStart = applyWiggle(aStart, group, aInstance);
    vec3 wigEnd = applyWiggle(aEnd, group, aInstance);
    mat4 modelView = uView * uModel * transform;

    // camera space
    vec4 start = modelView * vec4(wigStart, 1.0);
    vec4 end = modelView * vec4(wigEnd, 1.0);

    // assign position
    vec4 position4 = vec4((aMapping.y < 0.5) ? wigStart : wigEnd, 1.0);
    vViewPosition = (aMapping.y < 0.5) ? start.xyz : end.xyz;

    vModelPosition = (uModel * transform * position4).xyz; // for clipping in frag shader

    // special case for perspective projection, and segments that terminate either in, or behind, the camera plane
    // clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
    // but we need to perform ndc-space calculations in the shader, so we must address this issue directly
    // perhaps there is a more elegant solution -- WestLangley
    bool perspective = (uProjection[2][3] == -1.0); // 4th entry in the 3rd column
    if (perspective) {
        if (start.z < 0.0 && end.z >= 0.0) {
            trimSegment(start, end);
        } else if (end.z < 0.0 && start.z >= 0.0) {
            trimSegment(end, start);
        }
    }

    // clip space
    vec4 clipStart = uProjection * start;
    vec4 clipEnd = uProjection * end;

    // ndc space
    vec2 ndcStart = clipStart.xy / clipStart.w;
    vec2 ndcEnd = clipEnd.xy / clipEnd.w;

    // direction
    vec2 dir = ndcEnd - ndcStart;

    // account for clip-space aspect ratio
    dir.x *= aspect;
    dir = normalize(dir);

    // perpendicular to dir
    vec2 offset = vec2(dir.y, - dir.x);

    // undo aspect ratio adjustment
    dir.x /= aspect;
    offset.x /= aspect;

    // sign flip
    if (aMapping.x < 0.0) offset *= -1.0;

    // calculate linewidth
    float linewidth;
    #ifdef dLineSizeAttenuation
        linewidth = size * uPixelRatio * ((uViewport.w / 2.0) / -start.z) * 5.0;
    #else
        linewidth = size * uPixelRatio;
    #endif
    linewidth = max(1.0, linewidth);

    // adjust for linewidth
    offset *= linewidth;

    // adjust for clip-space to screen-space conversion
    offset /= uViewport.w;

    // select end
    vec4 clip = (aMapping.y < 0.5) ? clipStart : clipEnd;

    // back to clip space
    offset *= clip.w;
    clip.xy += offset;
    gl_Position = clip;

    #include clip_instance
}
`,se=`
precision highp float;
precision highp int;

#include common
#include common_frag_params
#include color_frag_params
#include common_clip

void main(){
    #include fade_lod
    #include clip_pixel

    float fragmentDepth = gl_FragCoord.z;
    #include assign_material_color
    #include check_transparency

    #if defined(dRenderVariant_pick)
        #include check_picking_alpha
        #ifdef requiredDrawBuffers
            gl_FragColor = vObject;
            gl_FragData[1] = vInstance;
            gl_FragData[2] = vGroup;
            gl_FragData[3] = packDepthToRGBA(fragmentDepth);
        #else
            gl_FragColor = vColor;
        #endif
    #elif defined(dRenderVariant_depth)
        gl_FragColor = material;
    #elif defined(dRenderVariant_marking)
        gl_FragColor = material;
    #elif defined(dRenderVariant_emissive)
        gl_FragColor = material;
    #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        gl_FragColor = material;
        #include apply_marker_color

        #if defined(dRenderVariant_color)
            #include apply_fog
            #include wboit_write
            #include dpoit_write
        #elif defined(dRenderVariant_tracing)
            gl_FragData[1] = vec4(normalize(vViewPosition), emissive);
            gl_FragData[2] = vec4(material.rgb, uDensity);
        #endif
    #endif
}
`,ce=`
precision highp float;
precision highp int;
precision highp sampler2D;

#include common
#include read_from_texture
#include common_vert_params
#include color_vert_params
#include common_clip
#include common_animation
#include texture3d_from_2d_linear

#ifdef dGeometryType_textureMesh
    uniform vec2 uGeoTexDim;
    uniform sampler2D tPosition;
    uniform sampler2D tGroup;
    uniform sampler2D tNormal;
#else
    attribute vec3 aPosition;
    attribute float aGroup;
    attribute vec3 aNormal;
#endif
attribute mat4 aTransform;
attribute float aInstance;

varying vec3 vNormal;

void main(){
    int vertexId = VertexID;

    #include assign_group
    #include assign_marker_varying
    #include assign_clipping_varying
    #include assign_position
    #include assign_color_varying
    #include clip_instance

    #ifdef dGeometryType_textureMesh
        vec3 normal = readFromTexture(tNormal, vertexId, uGeoTexDim).xyz;
    #else
        vec3 normal = aNormal;
    #endif
    mat3 normalMatrix = adjoint(modelView);
    vec3 transformedNormal = normalize(normalMatrix * normalize(normal));
    #if defined(dFlipSided)
        if (!uDoubleSided) { // TODO checking uDoubleSided should not be required, ASR
            transformedNormal = -transformedNormal;
        }
    #endif
    vNormal = transformedNormal;
}
`,$=`
precision highp float;
precision highp int;

#define bumpEnabled

#include common
#include common_frag_params
#include color_frag_params
#include light_frag_params
#include normal_frag_params
#include common_clip

uniform vec4 uInteriorColor;
uniform vec4 uInteriorSubstance;

void main() {
    #include fade_lod
    #include clip_pixel

    interior = !gl_FrontFacing;

    float fragmentDepth = gl_FragCoord.z;

    #ifdef dNeedsNormal
        #if defined(dFlatShaded)
            vec3 fdx = dFdx(vViewPosition);
            vec3 fdy = dFdy(vViewPosition);
            vec3 normal = -normalize(cross(fdx,fdy));
        #else
            vec3 normal = -normalize(vNormal);
            if (uDoubleSided) normal *= float(gl_FrontFacing) * 2.0 - 1.0;
        #endif

        #if defined(dFlipSided)
            normal *= -1.0;
        #endif
    #endif

    #include assign_material_color
    #include check_transparency

    #if defined(dRenderVariant_pick)
        #include check_picking_alpha
        #ifdef requiredDrawBuffers
            gl_FragColor = vObject;
            gl_FragData[1] = vInstance;
            gl_FragData[2] = vGroup;
            gl_FragData[3] = packDepthToRGBA(fragmentDepth);
        #else
            gl_FragColor = vColor;
        #endif
    #elif defined(dRenderVariant_depth)
        gl_FragColor = material;
    #elif defined(dRenderVariant_marking)
        gl_FragColor = material;
    #elif defined(dRenderVariant_emissive)
        gl_FragColor = material;
    #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        #include apply_interior_color
        #include apply_light_color
        #include apply_marker_color

        #if defined(dRenderVariant_color)
            #include apply_fog
            #include wboit_write
            #include dpoit_write
        #elif defined(dRenderVariant_tracing)
            gl_FragData[1] = vec4(normal, emissive);
            gl_FragData[2] = vec4(material.rgb, uDensity);
        #endif
    #endif
}
`,U=`
precision highp float;

attribute vec3 aPosition;
attribute mat4 aTransform;
attribute float aInstance;

uniform mat4 uModel;
uniform mat4 uModelView;
uniform mat4 uProjection;
uniform vec4 uInvariantBoundingSphere;
uniform float uModelScale;

varying vec3 vModelPosition;
varying float vInstance;
varying vec4 vBoundingSphere;
varying mat4 vTransform;

uniform vec3 uBboxSize;
uniform vec3 uBboxMin;
uniform vec3 uBboxMax;
uniform vec3 uGridDim;
uniform mat4 uTransform;

uniform mat4 uUnitToCartn;

void main() {
    vec4 unitCoord = vec4(aPosition + vec3(0.5), 1.0);
    vec4 mvPosition = uModelView * aTransform * uUnitToCartn * unitCoord;

    vModelPosition = (uModel * aTransform * uUnitToCartn * unitCoord).xyz;
    vInstance = aInstance;
    vBoundingSphere = vec4(
        (uModel * aTransform * vec4(uInvariantBoundingSphere.xyz, 1.0)).xyz,
        uModelScale * uInvariantBoundingSphere.w
    );
    vTransform = aTransform;

    gl_Position = uProjection * mvPosition;

    // move z position to near clip plane (but not too close to get precision issues)
    gl_Position.z = gl_Position.w - 0.01;
}
`,q=`
precision highp float;
precision highp int;

#include common
#include light_frag_params

#if dClipObjectCount != 0
    uniform int uClipObjectType[dClipObjectCount];
    uniform bool uClipObjectInvert[dClipObjectCount];
    uniform vec3 uClipObjectPosition[dClipObjectCount];
    uniform vec4 uClipObjectRotation[dClipObjectCount];
    uniform vec3 uClipObjectScale[dClipObjectCount];
    uniform mat4 uClipObjectTransform[dClipObjectCount];
#endif
#include common_clip

#include read_from_texture
#include texture3d_from_1d_trilinear
#include texture3d_from_2d_nearest
#include texture3d_from_2d_linear

uniform mat4 uProjection, uTransform, uModelView, uModel, uView;
uniform vec3 uCameraDir;
uniform float uModelScale;

uniform sampler2D tDepth;
uniform vec2 uDrawingBufferSize;

varying vec3 vModelPosition;
varying float vInstance;
varying vec4 vBoundingSphere;
varying mat4 vTransform;

uniform mat4 uInvView;
uniform vec3 uGridDim;
uniform vec3 uBboxSize;
uniform sampler2D tTransferTex;
uniform float uTransferScale;
uniform float uStepScale;
uniform float uJumpLength;

uniform int uObjectId;
uniform int uVertexCount;
uniform int uInstanceCount;
uniform int uGroupCount;

#if defined(dColorMarker)
    uniform vec3 uHighlightColor;
    uniform vec3 uSelectColor;
    uniform vec3 uDimColor;
    uniform float uHighlightStrength;
    uniform float uSelectStrength;
    uniform float uDimStrength;
    uniform int uMarkerPriority;
    uniform float uMarkerAverage;

    uniform float uMarker;
    uniform vec2 uMarkerTexDim;
    uniform sampler2D tMarker;
#endif

uniform float uMetalness;
uniform float uRoughness;
uniform float uEmissive;

// Density value to estimate object thickness
uniform float uDensity;

uniform bool uFog;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uFogColor;

uniform float uAlpha;
uniform bool uTransparentBackground;
uniform float uXrayEdgeFalloff;
uniform float uCelSteps;
uniform float uExposure;

uniform int uRenderMask;

uniform float uNear;
uniform float uFar;
uniform float uIsOrtho;

uniform vec3 uCellDim;
uniform vec3 uCameraPosition;
uniform mat4 uCartnToUnit;

#if __VERSION__ != 100
    // for webgl1 this is given as a 'define'
    uniform int uMaxSteps;
#endif

#if defined(dGridTexType_2d)
    precision highp sampler2D;
    uniform sampler2D tGridTex;
    uniform vec3 uGridTexDim;
#elif defined(dGridTexType_3d)
    precision highp sampler3D;
    uniform sampler3D tGridTex;
#endif

#if defined(dColorType_uniform)
    uniform vec3 uColor;
#elif defined(dColorType_texture)
    uniform vec2 uColorTexDim;
    uniform sampler2D tColor;
#endif

#ifdef dOverpaint
    #if defined(dOverpaintType_groupInstance) || defined(dOverpaintType_vertexInstance)
        uniform vec2 uOverpaintTexDim;
        uniform sampler2D tOverpaint;
    #endif
#endif

#ifdef dUsePalette
    uniform vec2 uPaletteDomain;
    uniform sampler2D tPalette;
#endif

#if defined(dGridTexType_2d)
    vec4 textureVal(vec3 pos) {
        return texture3dFrom2dLinear(tGridTex, pos + (vec3(0.5, 0.5, 0.0) / uGridDim), uGridDim, uGridTexDim.xy);
    }
    vec4 textureGroup(vec3 pos) {
        return texture3dFrom2dNearest(tGridTex, pos + (vec3(0.5, 0.5, 0.0) / uGridDim), uGridDim, uGridTexDim.xy);
    }
#elif defined(dGridTexType_3d)
    vec4 textureVal(vec3 pos) {
        return texture(tGridTex, pos + (vec3(0.5) / uGridDim));
    }
    vec4 textureGroup(vec3 pos) {
        return texelFetch(tGridTex, ivec3(pos * uGridDim), 0);
    }
#endif

float calcDepth(const in vec3 pos) {
    vec2 clipZW = pos.z * uProjection[2].zw + uProjection[3].zw;
    return 0.5 + 0.5 * clipZW.x / clipZW.y;
}

float transferFunction(float value) {
    return texture2D(tTransferTex, vec2(value, 0.0)).a;
}

float getDepth(const in vec2 coords) {
    #ifdef depthTextureSupport
        return texture2D(tDepth, coords).r;
    #else
        return unpackRGBAToDepth(texture2D(tDepth, coords));
    #endif
}

const float gradOffset = 0.5;

vec3 v3m4(vec3 p, mat4 m) {
    return (m * vec4(p, 1.0)).xyz;
}

float preFogAlphaBlended = 0.0;

vec4 raymarch(vec3 startLoc, vec3 step, vec3 rayDir) {
    mat3 normalMatrix = adjoint(uModelView * vTransform);
    mat4 cartnToUnit = uCartnToUnit * inverse4(vTransform);
    #if defined(dClipVariant_pixel) && dClipObjectCount != 0
        mat4 modelTransform = uModel * vTransform * uTransform;
    #endif
    mat4 modelViewTransform = uModelView * vTransform * uTransform;

    vec3 scaleVol = vec3(1.0) / uGridDim;
    vec3 pos = startLoc;
    vec4 cell;
    float prevValue = -1.0;
    float value = 0.0;
    vec4 src = vec4(0.0);
    vec4 dst = vec4(0.0);
    float fragmentDepth;

    vec3 posMin = vec3(0.0);
    vec3 posMax = vec3(1.0) - vec3(1.0) / uGridDim;

    vec3 unitPos;

    vec3 nextPos;
    float nextValue;

    vec4 material;
    vec4 overpaint;
    float metalness = uMetalness;
    float roughness = uRoughness;
    float emissive = uEmissive;

    vec3 gradient = vec3(1.0);
    vec3 dx = vec3(gradOffset * scaleVol.x, 0.0, 0.0);
    vec3 dy = vec3(0.0, gradOffset * scaleVol.y, 0.0);
    vec3 dz = vec3(0.0, 0.0, gradOffset * scaleVol.z);

    float maxDist = min(vBoundingSphere.w * 2.0, uFar - uNear);
    float maxDistSq = maxDist * maxDist;

    for (int i = 0; i < uMaxSteps; ++i) {
        // break when beyond bounding-sphere or far-plane
        vec3 distVec = startLoc - pos;
        if (dot(distVec, distVec) > maxDistSq) break;

        unitPos = v3m4(pos / uModelScale, cartnToUnit);

        // continue when outside of grid
        if (unitPos.x > posMax.x || unitPos.y > posMax.y || unitPos.z > posMax.z ||
            unitPos.x < posMin.x || unitPos.y < posMin.y || unitPos.z < posMin.z
        ) {
            prevValue = value;
            pos += step;
            continue;
        }

        cell = textureVal(unitPos);
        value = cell.a; // current voxel value

        if (uJumpLength > 0.0 && value < 0.01) {
            nextPos = pos + rayDir * uJumpLength;
            nextValue = textureVal(v3m4(nextPos / uModelScale, cartnToUnit)).a;
            if (nextValue < 0.01) {
                prevValue = nextValue;
                pos = nextPos;
                continue;
            }
        }

        vec4 mvPosition = modelViewTransform * vec4(unitPos * uGridDim, 1.0);
        if (calcDepth(mvPosition.xyz) > getDepth(gl_FragCoord.xy / uDrawingBufferSize))
            break;

        #if defined(dClipVariant_pixel) && dClipObjectCount != 0
            vec3 modelPosition = v3m4(unitPos * uGridDim, modelTransform);
            if (clipTest(modelPosition)) {
                prevValue = value;
                pos += step;
                continue;
            }
        #endif

        vec3 vViewPosition = mvPosition.xyz;
        material.a = transferFunction(value);

        #ifdef dPackedGroup
            float group = unpackRGBToInt(textureGroup(floor(unitPos * uGridDim + 0.5) / uGridDim).rgb);
        #else
            vec3 g = floor(unitPos * uGridDim + 0.5);
            // note that we swap x and z because the texture is flipped around y
            #if defined(dAxisOrder_012)
                float group = g.z + g.y * uGridDim.z + g.x * uGridDim.z * uGridDim.y; // 210
            #elif defined(dAxisOrder_021)
                float group = g.y + g.z * uGridDim.y + g.x * uGridDim.y * uGridDim.z; // 120
            #elif defined(dAxisOrder_102)
                float group = g.z + g.x * uGridDim.z + g.y * uGridDim.z * uGridDim.x; // 201
            #elif defined(dAxisOrder_120)
                float group = g.x + g.z * uGridDim.x + g.y * uGridDim.x * uGridDim.z; // 021
            #elif defined(dAxisOrder_201)
                float group = g.y + g.x * uGridDim.y + g.z * uGridDim.y * uGridDim.x; // 102
            #elif defined(dAxisOrder_210)
                float group = g.x + g.y * uGridDim.x + g.z * uGridDim.x * uGridDim.y; // 012
            #endif
        #endif

        #if defined(dColorType_direct) && defined(dUsePalette)
            float paletteValue = (value - uPaletteDomain[0]) / (uPaletteDomain[1] - uPaletteDomain[0]);
            material.rgb = texture2D(tPalette, vec2(clamp(paletteValue, 0.0, 1.0), 0.0)).rgb;
        #elif defined(dColorType_uniform)
            material.rgb = uColor;
        #elif defined(dColorType_instance)
            material.rgb = readFromTexture(tColor, vInstance, uColorTexDim).rgb;
        #elif defined(dColorType_group)
            material.rgb = readFromTexture(tColor, group, uColorTexDim).rgb;
        #elif defined(dColorType_groupInstance)
            material.rgb = readFromTexture(tColor, vInstance * float(uGroupCount) + group, uColorTexDim).rgb;
        #elif defined(dColorType_vertex)
            material.rgb = texture3dFrom1dTrilinear(tColor, unitPos, uGridDim, uColorTexDim, 0.0).rgb;
        #elif defined(dColorType_vertexInstance)
            material.rgb = texture3dFrom1dTrilinear(tColor, unitPos, uGridDim, uColorTexDim, vInstance * float(uVertexCount)).rgb;
        #endif

        #ifdef dOverpaint
            #if defined(dOverpaintType_groupInstance)
                overpaint = readFromTexture(tOverpaint, vInstance * float(uGroupCount) + group, uOverpaintTexDim);
            #elif defined(dOverpaintType_vertexInstance)
                overpaint = texture3dFrom1dTrilinear(tOverpaint, unitPos, uGridDim, uOverpaintTexDim, vInstance * float(uVertexCount));
            #endif

            material.rgb = mix(material.rgb, overpaint.rgb, overpaint.a);
        #endif

        #if defined(dIgnoreLight)
            gl_FragColor.rgb = material.rgb;
        #else
            if (material.a >= 0.01) {
                #ifdef dPackedGroup
                    // compute gradient by central differences
                    gradient.x = textureVal(unitPos - dx).a - textureVal(unitPos + dx).a;
                    gradient.y = textureVal(unitPos - dy).a - textureVal(unitPos + dy).a;
                    gradient.z = textureVal(unitPos - dz).a - textureVal(unitPos + dz).a;
                #else
                    gradient = cell.xyz * 2.0 - 1.0;
                #endif
                vec3 normal = -normalize(normalMatrix * normalize(gradient));
                #include apply_light_color
            } else {
                gl_FragColor.rgb = material.rgb;
            }
        #endif

        gl_FragColor.a = material.a * uAlpha * uTransferScale;

        #if defined(dColorMarker)
            float marker = uMarker;
            if (uMarker == -1.0) {
                marker = readFromTexture(tMarker, vInstance * float(uGroupCount) + group, uMarkerTexDim).a;
                marker = floor(marker * 255.0 + 0.5); // rounding required to work on some cards on win
            }
        #endif
        #include apply_marker_color

        preFogAlphaBlended = (1.0 - preFogAlphaBlended) * gl_FragColor.a + preFogAlphaBlended;
        fragmentDepth = calcDepth(mvPosition.xyz);
        #include apply_fog

        src = gl_FragColor;

        if (!uTransparentBackground || !uFog) {
            // done in 'apply_fog' otherwise
            src.rgb *= src.a;
        }
        dst = (1.0 - dst.a) * src + dst; // standard blending

        // break if the color is opaque enough
        if (dst.a > 0.95)
            break;

        pos += step;
    }

    return dst;
}

// TODO: support float texture for higher precision values???
// TODO: support clipping exclusion texture support

void main() {
    #if defined(dRenderVariant_tracing) || defined(dRenderVariant_emissive)
        discard;
    #else
        if (gl_FrontFacing)
            discard;

        vec3 rayDir = mix(normalize(vModelPosition - uCameraPosition), uCameraDir, uIsOrtho);
        vec3 step = rayDir * uStepScale * uModelScale;

        float boundingSphereNear = distance(vBoundingSphere.xyz, uCameraPosition) - vBoundingSphere.w;
        float d = max(uNear, boundingSphereNear) - mix(0.0, distance(vModelPosition, uCameraPosition), uIsOrtho);
        vec3 start = mix(uCameraPosition, vModelPosition, uIsOrtho) + (d * rayDir);
        gl_FragColor = raymarch(start, step, rayDir);

        float fragmentDepth = calcDepth((uView * vec4(start, 1.0)).xyz);
        float preFogAlpha = clamp(preFogAlphaBlended, 0.0, 1.0);
        #include wboit_write
    #endif
}
`,ee=`
precision highp float;
precision highp int;

#include common
#include common_vert_params

attribute vec3 aPosition;
attribute vec2 aUv;
attribute mat4 aTransform;
attribute float aInstance;

varying vec2 vUv;
varying float vInstance;
varying vec3 vPosition;

void main() {
    int vertexId = VertexID;

    #include assign_position

    vUv = aUv;
    vInstance = aInstance;
    vPosition = aPosition;
}
`,ae=`
precision highp float;
precision highp int;

#include common
#include read_from_texture
#include common_frag_params
#include common_clip

uniform float uEmissive;

// Density value to estimate object thickness
uniform float uDensity;

#if defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
    #ifdef dOverpaint
        #if defined(dOverpaintType_instance) || defined(dOverpaintType_groupInstance)
            varying vec4 vOverpaint;
            uniform vec2 uOverpaintTexDim;
            uniform sampler2D tOverpaint;
        #endif
        uniform float uOverpaintStrength;
    #endif
#endif

#if defined(dRenderVariant_color) || defined(dRenderVariant_tracing) || defined(dRenderVariant_emissive)
    #ifdef dEmissive
        #if defined(dEmissiveType_instance) || defined(dEmissiveType_groupInstance)
            varying float vEmissive;
            uniform vec2 uEmissiveTexDim;
            uniform sampler2D tEmissive;
        #endif
        uniform float uEmissiveStrength;
    #endif
#endif

#ifdef dTransparency
    #if defined(dTransparencyType_instance) || defined(dTransparencyType_groupInstance)
        varying float vTransparency;
        uniform vec2 uTransparencyTexDim;
        uniform sampler2D tTransparency;
    #endif
    uniform float uTransparencyStrength;
#endif

uniform vec2 uImageTexDim;
uniform sampler2D tImageTex;
uniform sampler2D tGroupTex;
uniform sampler2D tValueTex;

uniform vec2 uMarkerTexDim;
uniform sampler2D tMarker;

varying vec2 vUv;
varying float vInstance;
varying vec3 vPosition;

#ifdef dUsePalette
    uniform sampler2D tPalette;
    uniform vec3 uPaletteDefault;
#endif

uniform int uTrimType;
uniform vec3 uTrimCenter;
uniform vec4 uTrimRotation;
uniform vec3 uTrimScale;
uniform mat4 uTrimTransform;

uniform float uIsoLevel;

#if defined(dInterpolation_catmulrom) || defined(dInterpolation_mitchell) || defined(dInterpolation_bspline)
    #define dInterpolation_cubic
#endif

#if defined(dInterpolation_cubic)
    #if defined(dInterpolation_catmulrom) || defined(dInterpolation_mitchell)
        #if defined(dInterpolation_catmulrom)
            const float B = 0.0;
            const float C = 0.5;
        #elif defined(dInterpolation_mitchell)
            const float B = 0.333;
            const float C = 0.333;
        #endif

        float cubicFilter(float x){
            float f = x;
            if (f < 0.0) {
                f = -f;
            }
            if (f < 1.0) {
                return ((12.0 - 9.0 * B - 6.0 * C) * (f * f * f) +
                    (-18.0 + 12.0 * B + 6.0 * C) * (f * f) +
                    (6.0 - 2.0 * B)) / 6.0;
            }else if (f >= 1.0 && f < 2.0){
                return ((-B - 6.0 * C) * ( f * f * f)
                    + (6.0 * B + 30.0 * C) * (f * f) +
                    (-(12.0 * B) - 48.0 * C) * f +
                    8.0 * B + 24.0 * C) / 6.0;
            }else{
                return 0.0;
            }
        }
    #elif defined(dInterpolation_bspline)
        float cubicFilter(float x) {
            float f = x;
            if (f < 0.0) {
                f = -f;
            }
            if (f >= 0.0 && f <= 1.0){
                return (2.0 / 3.0) + (0.5) * (f * f * f) - (f * f);
            } else if (f > 1.0 && f <= 2.0) {
                return 1.0 / 6.0 * pow((2.0 - f), 3.0);
            }
            return 1.0;
        }
    #endif

    vec4 biCubic(sampler2D tex, vec2 texCoord) {
        vec2 texelSize = 1.0 / uImageTexDim;
        texCoord -= texelSize / 2.0;
        vec4 nSum = vec4(0.0);
        float nDenom = 0.0;
        vec2 cell = fract(texCoord * uImageTexDim);
        for (float m = -1.0; m <= 2.0; ++m) {
            for (float n = -1.0; n <= 2.0; ++n) {
                vec4 vecData = texture2D(tex, texCoord + texelSize * vec2(m, n));
                float c = abs(cubicFilter(m - cell.x) * cubicFilter(-n + cell.y));
                nSum += vecData * c;
                nDenom += c;
            }
        }
        return nSum / nDenom;
    }
#endif

void main() {
    if (uTrimType != 0 && getSignedDistance(vPosition, uTrimType, uTrimCenter, uTrimRotation, uTrimScale, uTrimTransform) > 0.0) discard;

    #include fade_lod
    #include clip_pixel

    #if defined(dInterpolation_cubic)
        #ifdef dUsePalette
            vec4 material = texture2D(tImageTex, vUv);
            if (material.rgb != vec3(1.0)) {
                material = biCubic(tImageTex, vUv);
            }
        #else
            vec4 material = biCubic(tImageTex, vUv);
        #endif
    #else
        vec4 material = texture2D(tImageTex, vUv);
    #endif

    if (uIsoLevel >= 0.0) {
        if (texture2D(tValueTex, vUv).r < uIsoLevel) discard;

        material.a = uAlpha;
    } else {
        if (material.a == 0.0) discard;

        material.a *= uAlpha;
    }

    float fragmentDepth = gl_FragCoord.z;

    vec3 packedGroup = texture2D(tGroupTex, vUv).rgb;
    float group = packedGroup == vec3(0.0) ? -1.0 : unpackRGBToInt(packedGroup);

    // apply per-group transparency
    #if defined(dTransparency) && (defined(dRenderVariant_pick) || defined(dRenderVariant_color) || defined(dRenderVariant_emissive) || defined(dRenderVariant_tracing))
        float transparency = 0.0;
        #if defined(dTransparencyType_instance)
            transparency = readFromTexture(tTransparency, vInstance, uTransparencyTexDim).a;
        #elif defined(dTransparencyType_groupInstance)
            transparency = readFromTexture(tTransparency, vInstance * float(uGroupCount) + group, uTransparencyTexDim).a;
        #endif
        transparency *= uTransparencyStrength;

        float ta = 1.0 - transparency;
        if (transparency < 0.09) ta = 1.0; // hard cutoff looks better

        #if defined(dRenderVariant_pick)
            if (ta * uAlpha < uPickingAlphaThreshold)
                discard; // ignore so the element below can be picked
        #elif defined(dRenderVariant_emissive)
            if (ta < 1.0)
                discard; // emissive not supported with transparency
        #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
            material.a *= ta;
        #endif
    #endif

    if ((uRenderMask == MaskOpaque && material.a < 1.0) ||
        (uRenderMask == MaskTransparent && material.a == 1.0)
    ) {
        discard;
    }

    #if defined(dNeedsMarker)
        float marker = uMarker;
        if (group == -1.0) {
            marker = 0.0;
        } else if (uMarker == -1.0) {
            marker = readFromTexture(tMarker, vInstance * float(uGroupCount) + group, uMarkerTexDim).a;
            marker = floor(marker * 255.0 + 0.5); // rounding required to work on some cards on win
        }
    #endif

    #if defined(dRenderVariant_color) || defined(dRenderVariant_tracing) || defined(dRenderVariant_emissive)
        float emissive = uEmissive;
        if (group == -1.0) {
            emissive = 0.0;
        } else {
            #ifdef dEmissive
                #if defined(dEmissiveType_instance)
                    emissive += readFromTexture(tEmissive, vInstance, uEmissiveTexDim).a * uEmissiveStrength;
                #elif defined(dEmissiveType_groupInstance)
                    emissive += readFromTexture(tEmissive, vInstance * float(uGroupCount) + group, uEmissiveTexDim).a * uEmissiveStrength;
                #endif
            #endif
        }
    #endif

    #if defined(dRenderVariant_pick)
        if (group == -1.0) discard;

        #include check_picking_alpha
        #ifdef requiredDrawBuffers
            gl_FragColor = vec4(packIntToRGB(float(uObjectId)), 1.0);
            gl_FragData[1] = vec4(packIntToRGB(vInstance), 1.0);
            gl_FragData[2] = vec4(packIntToRGB(group), 1.0);
            gl_FragData[3] = packDepthToRGBA(fragmentDepth);
        #else
            gl_FragColor = vColor;
            if (uPickType == 1) {
                gl_FragColor = vec4(packIntToRGB(float(uObjectId)), 1.0);
            } else if (uPickType == 2) {
                gl_FragColor = vec4(packIntToRGB(vInstance), 1.0);
            } else {
                gl_FragColor = vec4(packIntToRGB(group), 1.0);
            }
        #endif
    #elif defined(dRenderVariant_depth)
        if (uRenderMask == MaskOpaque) {
            gl_FragColor = packDepthToRGBA(fragmentDepth);
        } else if (uRenderMask == MaskTransparent) {
            gl_FragColor = packDepthWithAlphaToRGBA(fragmentDepth, material.a);
        }
    #elif defined(dRenderVariant_marking)
        if (uMarkingType == 1) {
            if (marker > 0.0)
                discard;
            gl_FragColor = packDepthToRGBA(fragmentDepth);
        } else {
            if (marker == 0.0)
                discard;
            float depthTest = 1.0;
            if (uMarkingDepthTest) {
                depthTest = (fragmentDepth >= getDepthPacked(gl_FragCoord.xy / uDrawingBufferSize)) ? 1.0 : 0.0;
            }
            bool isHighlight = intMod(marker, 2.0) > 0.1;
            float viewZ = depthToViewZ(uIsOrtho, fragmentDepth, uNear, uFar);
            float fogFactor = smoothstep(uFogNear, uFogFar, abs(viewZ));
            if (fogFactor == 1.0)
                discard;
            gl_FragColor = vec4(0.0, depthTest, isHighlight ? 1.0 : 0.0, 1.0 - fogFactor);
        }
    #elif defined(dRenderVariant_emissive)
        gl_FragColor = vec4(emissive);
    #elif defined(dRenderVariant_color) || defined(dRenderVariant_tracing)
        #ifdef dUsePalette
            if (material.rgb == vec3(1.0)) {
                material.rgb = uPaletteDefault;
            } else {
                float v = ((material.r * 256.0 * 256.0 * 255.0 + material.g * 256.0 * 255.0 + material.b * 255.0) - 1.0) / PALETTE_SCALE;
                material.rgb = texture2D(tPalette, vec2(v, 0.0)).rgb;
            }
        #endif

        // mix material with overpaint
        #if defined(dOverpaint)
            vec4 overpaint = vec4(0.0);
            if (group != -1.0) {
                #if defined(dOverpaintType_instance)
                    overpaint = readFromTexture(tOverpaint, vInstance, uOverpaintTexDim);
                #elif defined(dOverpaintType_groupInstance)
                    overpaint = readFromTexture(tOverpaint, vInstance * float(uGroupCount) + group, uOverpaintTexDim);
                #endif
                overpaint *= uOverpaintStrength;
            }
            material.rgb = mix(material.rgb, overpaint.rgb, overpaint.a);
        #endif

        gl_FragColor = material;
        #include apply_marker_color

        #if defined(dRenderVariant_color)
            #include apply_fog
            #include wboit_write
            #include dpoit_write
        #elif defined(dRenderVariant_tracing)
            gl_FragData[1] = vec4(normalize(vViewPosition), emissive);
            gl_FragData[2] = vec4(material.rgb, uDensity);
        #endif
    #endif
}
`,J=(0,e.q)(),oe={apply_fog:t,apply_interior_color:M,apply_light_color:d,apply_marker_color:_,assign_clipping_varying:x,assign_color_varying:C,assign_group:j,assign_marker_varying:E,assign_material_color:G,assign_position:z,assign_size:P,check_picking_alpha:b,check_transparency:V,clip_instance:h,clip_pixel:y,color_frag_params:p,color_vert_params:v,common_animation:m,common_clip:g,common_frag_params:f,common_vert_params:u,common:l,fade_lod:A,float_to_rgba:c,light_frag_params:D,normal_frag_params:F,read_from_texture:a,rgba_to_float:B,size_vert_params:O,texture3d_from_1d_trilinear:k,texture3d_from_2d_linear:H,texture3d_from_2d_nearest:I,wboit_write:L,dpoit_write:Q},Y=/^(?!\/\/)\s*#include\s+(\S+)/gm,ie=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*\+\+i\s*\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g,n=/[ \t]*\/\/.*\n/g,N=/[ \t]*\/\*[\s\S]*?\*\//g,re=/\n{2,}/g;function le(Ce){return Ce.replace(Y,(_e,be)=>{const Ae=oe[be];if(!Ae)throw new Error(`empty chunk, '${be}'`);return Ae}).trim().replace(n,`
`).replace(N,`
`).replace(re,`
`)}function me(Ce){return Ce.replace(ie,Te)}function Te(Ce,_e,be,Ae){let Re="";for(let Fe=parseInt(_e);Fe<parseInt(be);++Fe)Re+=Ae.replace(/\[\s*i\s*\]/g,`[${Fe}]`).replace(/UNROLLED_LOOP_INDEX/g,`${Fe}`);return Re}function Ie(Ce,_e){return _e.dLightCount&&(Ce=Ce.replace(/dLightCount/g,`${_e.dLightCount.ref.value}`)),_e.dClipObjectCount&&(Ce=Ce.replace(/dClipObjectCount/g,`${_e.dClipObjectCount.ref.value}`)),Ce}function pe(Ce,_e){return me(Ie(Ce,_e))}function ve(Ce,_e,be,Ae={},Re={},Fe){return{id:J(),name:Ce,vert:le(_e),frag:le(be),extensions:Ae,outTypes:Re,ignoreDefine:Fe}}function de(Ce,_e,be){var Ae;if(_e.startsWith("color")||_e==="tracing"){if(Ce==="dLightCount")return!!(!((Ae=be.dIgnoreLight)===null||Ae===void 0)&&Ae.ref.value)}else{const Re=["dSubstanceType","dSubstance","dColorMarker","dCelShaded","dLightCount"];return _e!=="depth"&&!_e.startsWith("pick")&&Re.push("dXrayShaded"),_e!=="emissive"&&Re.push("dColorType","dUsePalette","dOverpaintType","dOverpaint","dEmissiveType","dEmissive"),Re.includes(Ce)}return!1}function ge(Ce,_e,be){return Ce==="dLightCount"?!0:de(Ce,_e,be)}const ne=ve("points",S,W,{drawBuffers:"optional"},{},ge),xe=ve("spheres",X,w,{fragDepth:"required",drawBuffers:"optional"},{},de),fe=ve("cylinders",Z,R,{fragDepth:"required",drawBuffers:"optional"},{},de),he=ve("text",K,o,{fragDepth:"optional",drawBuffers:"optional"},{},ge),Ee=ve("lines",s,se,{drawBuffers:"optional"},{},ge),Le=ve("mesh",ce,$,{drawBuffers:"optional"},{},de),Pe=ve("direct-volume",U,q,{fragDepth:"optional",drawBuffers:"optional"},{},de),Be=ve("image",ee,ae,{drawBuffers:"optional"},{},ge);function Ge(Ce,_e){var be;if(Ce===void 0)return"";const Ae=((be=Ce.dRenderVariant)===null||be===void 0?void 0:be.ref.value)||"",Re=[];for(const Fe in Ce){if(_e?.(Fe,Ae,Ce))continue;const je=Ce[Fe].ref.value;je!==void 0&&(typeof je=="string"?Re.push(`#define ${Fe}_${je}`):typeof je=="number"?Re.push(`#define ${Fe} ${je}`):typeof je=="boolean"?je&&Re.push(`#define ${Fe}`):(0,T.dr)(je))}return Re.join(`
`)+`
`}function Me(Ce,_e){const be=[];if(_e.drawBuffers){if(Ce.drawBuffers)be.push("#define requiredDrawBuffers");else if(_e.drawBuffers==="required")throw new Error("required 'GL_EXT_draw_buffers' extension not available")}if(_e.multiDraw){if(Ce.multiDraw)be.push("#extension GL_ANGLE_multi_draw : require"),be.push("#define enabledMultiDraw");else if(_e.multiDraw==="required")throw new Error("required 'GL_ANGLE_multi_draw' extension not available")}return be.join(`
`)+`
`}function ze(Ce,_e){const be=["#extension GL_OES_standard_derivatives : enable"];if(_e.fragDepth){if(Ce.fragDepth)be.push("#extension GL_EXT_frag_depth : enable"),be.push("#define enabledFragDepth");else if(_e.fragDepth==="required")throw new Error("required 'GL_EXT_frag_depth' extension not available")}if(_e.drawBuffers){if(Ce.drawBuffers)be.push("#extension GL_EXT_draw_buffers : require"),be.push("#define requiredDrawBuffers"),be.push("#define gl_FragColor gl_FragData[0]");else if(_e.drawBuffers==="required")throw new Error("required 'GL_EXT_draw_buffers' extension not available")}if(_e.shaderTextureLod){if(Ce.shaderTextureLod)be.push("#extension GL_EXT_shader_texture_lod : enable"),be.push("#define enabledShaderTextureLod");else if(_e.shaderTextureLod==="required")throw new Error("required 'GL_EXT_shader_texture_lod' extension not available")}return Ce.depthTexture&&be.push("#define depthTextureSupport"),be.join(`
`)+`
`}const Ue=`
#define attribute in
#define varying out
#define texture2D texture
`,We=`
#define varying in
#define texture2D texture
#define textureCube texture
#define texture2DLodEXT textureLod
#define textureCubeLodEXT textureLod

#define gl_FragColor out_FragData0
#define gl_FragDepthEXT gl_FragDepth
`;function Qe(Ce,_e){const be=["#version 300 es"];if(_e.drawBuffers&&Ce.drawBuffers&&be.push("#define requiredDrawBuffers"),_e.multiDraw){if(Ce.multiDraw)be.push("#extension GL_ANGLE_multi_draw : require"),be.push("#define enabledMultiDraw");else if(_e.multiDraw==="required")throw new Error("required 'GL_ANGLE_multi_draw' extension not available")}if(_e.clipCullDistance){if(Ce.clipCullDistance)be.push("#extension GL_ANGLE_clip_cull_distance : enable"),be.push("#define enabledClipCullDistance");else if(_e.clipCullDistance==="required")throw new Error("required 'GL_ANGLE_clip_cull_distance' extension not available")}if(_e.conservativeDepth){if(Ce.conservativeDepth)be.push("#extension GL_EXT_conservative_depth : enable"),be.push("#define enabledConservativeDepth");else if(_e.conservativeDepth==="required")throw new Error("required 'GL_EXT_conservative_depth' extension not available")}if(_e.multiview2){if(Ce.multiview2)be.push("#extension GL_OVR_multiview2 : require"),be.push("#define enabledMultiview2");else if(_e.multiview2==="required")throw new Error("required 'GL_OVR_multiview2' extension not available")}return Ce.noNonInstancedActiveAttribs&&be.push("#define noNonInstancedActiveAttribs"),be.push(Ue),be.join(`
`)+`
`}function Ne(Ce,_e,be,Ae){const Re=["#version 300 es",`layout(location = 0) out highp ${Ae[0]||"vec4"} out_FragData0;`];if(be.fragDepth&&Ce.fragDepth&&Re.push("#define enabledFragDepth"),be.drawBuffers&&Ce.drawBuffers){Re.push("#define requiredDrawBuffers");for(let Fe=1,ke=_e.maxDrawBuffers;Fe<ke;++Fe)Re.push(`layout(location = ${Fe}) out highp ${Ae[Fe]||"vec4"} out_FragData${Fe};`)}return be.shaderTextureLod&&Ce.shaderTextureLod&&Re.push("#define enabledShaderTextureLod"),Ce.depthTexture&&Re.push("#define depthTextureSupport"),Re.push(We),Re.join(`
`)+`
`}function te(Ce){return Ce.replace(/gl_FragData\[([0-9]+)\]/g,"out_FragData$1")}function Se(Ce,_e,be,Ae,Re){const Fe=Ge(Ae,Re.ignoreDefine),ke=Ge(Ae,Re.ignoreDefine),je=(0,i.C6)(Ce)?Qe(_e,Re.extensions):Me(_e,Re.extensions),Ke=(0,i.C6)(Ce)?Ne(_e,be,Re.extensions,Re.outTypes):ze(_e,Re.extensions),Xe=(0,i.C6)(Ce)?te(Re.frag):Re.frag;return{id:J(),name:Re.name,vert:`${je}${Fe}${pe(Re.vert,Ae)}`,frag:`${Ke}${ke}${pe(Xe,Ae)}`,extensions:Re.extensions,outTypes:Re.outTypes}}}),31982:((De,ue,r)=>{r.d(ue,{C:()=>d,d:()=>x});var e=r(99066);function i(C,j,E){return C-=C/E,C+=j/E,C}class T{add(j,E){let G=this.avgs.get(j)||E;return G=i(G,E,this.count),this.avgs.set(j,G),G}get(j){return this.avgs.get(j)}stats(){return Object.fromEntries(this.avgs.entries())}clear(){this.avgs.clear()}constructor(j){this.count=j,this.avgs=new Map}}function t(C){C.calls.drawInstanced=0,C.calls.drawInstancedBase=0,C.calls.multiDrawInstancedBase=0,C.calls.counts=0,C.culled.lod=0,C.culled.frustum=0,C.culled.occlusion=0}function M(C){return C.disjointTimerQuery?C.disjointTimerQuery.createQuery():null}function d(C,j,E,G){var z;const P=j.disjointTimerQuery,b=(z=G?.avgCount)!==null&&z!==void 0?z:30,V=new Map,h=new Map,y=[],p=new T(b),v=new T(b);let m=[],g=null,f=!1;const u=()=>{h.clear(),y.length=0,p.clear(),v.clear(),m=[],g=null,f=!1,P&&V.forEach((A,c)=>{P.deleteQuery(c)}),V.clear()},l=()=>{if(!P)return;const A=M(j);A&&(P.beginQuery(P.TIME_ELAPSED,A),h.forEach((c,D)=>{c.queries.push(A)}),V.set(A,{refCount:h.size}),g=A)};return{resolve:()=>{const A=[];if(!P||!m.length||f)return A;V.forEach((D,F)=>{if(D.timeElapsed!==void 0)return;const a=P.getQueryParameter(F,P.QUERY_RESULT_AVAILABLE),B=C.getParameter(P.GPU_DISJOINT);if(a&&!B){const O=P.getQueryParameter(F,P.QUERY_RESULT);D.timeElapsed=O}(a||B)&&P.deleteQuery(F)});const c=[];for(const D of m)if(D.queries.every(F=>{var a;return((a=V.get(F))===null||a===void 0?void 0:a.timeElapsed)!==void 0})){let F=0;for(const a of D.queries){const B=V.get(a);F+=B.timeElapsed,B.refCount-=1}if(D.timeElapsed=F,D.root){const a=[],B=(k,H)=>{for(const I of k){const L=I.timeElapsed,Q=I.cpu.end-I.cpu.start,S={label:I.label,gpuElapsed:L,gpuAvg:p.add(I.label,L),cpuElapsed:Q,cpuAvg:v.add(I.label,Q),children:[],calls:I.calls,note:I.note};H.push(S),B(I.children,S.children)}};B(D.children,a);const O=D.cpu.end-D.cpu.start;A.push({label:D.label,gpuElapsed:F,gpuAvg:p.add(D.label,F),cpuElapsed:O,cpuAvg:v.add(D.label,O),children:a,calls:D.calls,note:D.note})}}else c.push(D);return m=c,V.forEach((D,F)=>{D.refCount===0&&V.delete(F)}),A},mark:(A,c)=>{var D;if(!P)return;if(h.has(A))throw new Error(`Timer mark for '${A}' already exists`);const F=(D=c?.captureStats)!==null&&D!==void 0?D:!1;g!==null&&P.endQuery(P.TIME_ELAPSED);const a={label:A,queries:[],children:[],root:g===null,cpu:{start:(0,e.t)(),end:-1},captureStats:F};if(c?.note&&(a.note=c.note),h.set(A,a),y.length&&y[y.length-1].children.push(a),y.push(a),F){if(f)throw new Error("Already capturing stats");t(E),f=!0}l()},markEnd:A=>{var c;if(!P)return;const D=h.get(A);if(!D)throw new Error(`Timer mark for '${A}' does not exist`);if(((c=y.pop())===null||c===void 0?void 0:c.label)!==A)throw new Error(`Timer mark for '${A}' has pending nested mark`);P.endQuery(P.TIME_ELAPSED),h.delete(A),D.cpu.end=(0,e.t)(),D.captureStats&&(D.calls={...E.calls},f=!1),m.push(D),h.size>0?l():g=null},stats:()=>({gpu:p.stats(),cpu:v.stats()}),formatedStats:()=>{const A={},c=p.stats(),D=v.stats();for(const F of Object.keys(c)){const a=`${(c[F]/1e3/1e3).toFixed(2)}`,B=`${D[F].toFixed(2)}`;A[F]=`${a} ms | CPU: ${B} ms`}return A},clear:u,destroy:()=>{u()}}}function _(C){const j=`${(C.gpuElapsed/1e3/1e3).toFixed(2)}`,E=`${(C.gpuAvg/1e3/1e3).toFixed(2)}`,G=`${C.cpuElapsed.toFixed(2)}`,z=`${C.cpuAvg.toFixed(2)}`;return`${C.label} ${j} ms (avg. ${E} ms) | CPU: ${G} ms (avg. ${z} ms)`}function x(C){C.map(j=>{const E=_(j);j.children.length||j.calls||j.note?(console.groupCollapsed(E),j.calls&&console.log(j.calls),j.note&&console.log(j.note),x(j.children),console.groupEnd()):console.log(E)})}}),32408:((De,ue,r)=>{r.d(ue,{G:()=>e});const e=`
precision highp float;

attribute vec2 aPosition;
uniform vec2 uQuadScale;

uniform vec2 uTexSizeInv;
uniform vec4 uViewport;

varying vec2 vUv;
varying vec4 vOffset[2];

void SMAANeighborhoodBlendingVS(vec2 texCoord) {
    vOffset[0] = texCoord.xyxy + uTexSizeInv.xyxy * vec4(-1.0, 0.0, 0.0, 1.0); // WebGL port note: Changed sign in W component
    vOffset[1] = texCoord.xyxy + uTexSizeInv.xyxy * vec4(1.0, 0.0, 0.0, -1.0); // WebGL port note: Changed sign in W component
}

void main() {
    vec2 scale = uViewport.zw * uTexSizeInv;
    vec2 shift = uViewport.xy * uTexSizeInv;
    vUv = (aPosition + 1.0) * 0.5 * scale + shift;
    SMAANeighborhoodBlendingVS(vUv);
    vec2 position = aPosition * uQuadScale - vec2(1.0, 1.0) + uQuadScale;
    gl_Position = vec4(position, 0.0, 1.0);
}
`}),35143:((De,ue,r)=>{r.d(ue,{q:()=>m});var e=r(78589),i=r(35427),T=r(45739),t=r(35292),M=r(85777),d=r(44512),_=r(36388),x=r(18425),C=r(1209),j=r(3060),E=r(72562),G=r(28423),z=r(37087),P=r(89025),b=r(68947),V=r(8497),h=r(56143),y=r(61978),p=r(60860),v=r(26822),m;(function(g){function f(I,L,Q,S,W,X,w,Z,R,K){return K?D(I,L,Q,S,W,X,w,Z,R,K):c(I,L,Q,S,W,X,w,Z,R)}g.create=f;function u(I){const L=I?I.mappingBuffer.ref.value:new Float32Array(0),Q=I?I.indexBuffer.ref.value:new Uint32Array(0),S=I?I.groupBuffer.ref.value:new Float32Array(0),W=I?I.startBuffer.ref.value:new Float32Array(0),X=I?I.endBuffer.ref.value:new Float32Array(0),w=I?I.stripBuffer.ref.value:new Uint32Array(0);return f(L,Q,S,W,X,w,0,0,0,I)}g.createEmpty=u;function l(I,L){const Q=I.vertexBuffer.ref.value,S=I.indexBuffer.ref.value,W=I.groupBuffer.ref.value,X=x.d.create(I.triangleCount*3,I.triangleCount/10,L);for(let w=0,Z=I.triangleCount*3;w<Z;w+=3){const R=S[w],K=S[w+1],o=S[w+2],s=Q[R*3],se=Q[R*3+1],ce=Q[R*3+2],$=Q[K*3],U=Q[K*3+1],q=Q[K*3+2],ee=Q[o*3],ae=Q[o*3+1],J=Q[o*3+2];X.add(s,se,ce,$,U,q,W[R]),X.add(s,se,ce,ee,ae,J,W[R]),X.add($,U,q,ee,ae,J,W[K])}return X.getLines()}g.fromMesh=l;function A(I){return(0,b.TI)([I.lineCount,I.vertexCount,I.mappingBuffer.ref.version,I.indexBuffer.ref.version,I.groupBuffer.ref.version,I.startBuffer.ref.version,I.endBuffer.ref.version,I.stripCount.ref.version,I.stripBuffer.ref.version])}function c(I,L,Q,S,W,X,w,Z,R){const K=(0,E.f8)();let o,s=-1,se=-1;const ce={kind:"lines",lineCount:w,vertexCount:Z,mappingBuffer:e.IQ.create(I),indexBuffer:e.IQ.create(L),groupBuffer:e.IQ.create(Q),startBuffer:e.IQ.create(S),endBuffer:e.IQ.create(W),stripCount:e.IQ.create(R),stripBuffer:e.IQ.create(X),get boundingSphere(){const $=A(ce);if($!==s){const U=(0,j.sL)(ce.startBuffer.ref.value,ce.lineCount*4,4),q=(0,j.sL)(ce.endBuffer.ref.value,ce.lineCount*4,4);E.f8.expandBySphere(K,U,q),s=$}return K},get groupMapping(){return ce.groupBuffer.ref.version!==se&&(o=(0,T.AA)(ce.groupBuffer.ref.value,ce.lineCount,4),se=ce.groupBuffer.ref.version),o},setBoundingSphere($){E.f8.copy(K,$),s=A(ce)},hasBoundingSphere(){return s===A(ce)}};return ce}function D(I,L,Q,S,W,X,w,Z,R,K){return(w>K.lineCount||R!==K.stripCount.ref.value||R>0)&&(e.IQ.update(K.mappingBuffer,I),e.IQ.update(K.indexBuffer,L)),K.lineCount=w,K.vertexCount=Z,e.IQ.update(K.groupBuffer,Q),e.IQ.update(K.startBuffer,S),e.IQ.update(K.endBuffer,W),e.IQ.updateIfChanged(K.stripCount,R),e.IQ.update(K.stripBuffer,X),K}function F(I,L){const Q=I.startBuffer.ref.value;(0,T.pi)(L,Q,0,I.vertexCount),e.IQ.update(I.startBuffer,Q);const S=I.endBuffer.ref.value;(0,T.pi)(L,S,0,I.vertexCount),e.IQ.update(I.endBuffer,S)}g.transform=F,g.Params={...G.iy.Params,sizeFactor:C.t.Numeric(2,{min:0,max:10,step:.1}),lineSizeAttenuation:C.t.Boolean(!1),animation:(0,v.gL)()},g.Utils={Params:g.Params,createEmpty:u,createValues:B,createValuesSimple:O,updateValues:k,updateBoundingSphere:H,createRenderableState:G.iy.createRenderableState,updateRenderableState:G.iy.updateRenderableState,createPositionIterator:a};function a(I,L){const Q=I.lineCount*4,S=L.instanceCount.ref.value,W=(0,_.tu)(),X=W.position,w=I.startBuffer.ref.value,Z=I.endBuffer.ref.value,R=L.aTransform.ref.value,K=(o,s)=>{const se=o%4===0?w:Z;return s<0?i.eB.fromArray(X,se,o*3):i.eB.transformMat4Offset(X,se,R,0,o*3,s*16),W};return(0,_.iQ)(Q,S,2,K)}function B(I,L,Q,S,W){const{instanceCount:X,groupCount:w}=Q,Z=a(I,L),R=(0,t.D1)(Q,Z,S.color),K=(0,d.v3)(Q,Z,S.size),o=(0,G.Y3)(W.instanceGranularity,w,X)?(0,M.Km)(X,"instance"):(0,M.Km)(X*w,"groupInstance"),s=(0,z.WG)(),se=(0,P.MD)(),ce=(0,y.JS)(),$=(0,h.IB)(),U=(0,V.EN)(),q=(0,p.RV)(),ee={drawCount:I.lineCount*2*3,vertexCount:I.vertexCount,groupCount:w,instanceCount:X},ae=E.f8.clone(I.boundingSphere),J=(0,j.Ax)(ae,L.aTransform.ref.value,X,0);return{dGeometryType:e.IQ.create("lines"),aMapping:I.mappingBuffer,aGroup:I.groupBuffer,aStart:I.startBuffer,aEnd:I.endBuffer,elements:I.indexBuffer,boundingSphere:e.IQ.create(J),invariantBoundingSphere:e.IQ.create(ae),uInvariantBoundingSphere:e.IQ.create(i.Zb.ofSphere(ae)),...R,...K,...o,...s,...se,...ce,...$,...U,...q,...L,...G.iy.createValues(W,ee),uSizeFactor:e.IQ.create(W.sizeFactor),dLineSizeAttenuation:e.IQ.create(W.lineSizeAttenuation),uDoubleSided:e.IQ.create(!0),dFlipSided:e.IQ.create(!1),...(0,v.xN)(W.animation),stripCount:I.stripCount,stripOffsets:I.stripBuffer}}function O(I,L,Q,S,W){const X=G.iy.createSimple(Q,S,W),w={...C.t.getDefaultValues(g.Params),...L};return B(I,X.transform,X.locationIterator,X.theme,w)}function k(I,L){G.iy.updateValues(I,L),e.IQ.updateIfChanged(I.uSizeFactor,L.sizeFactor),e.IQ.updateIfChanged(I.dLineSizeAttenuation,L.lineSizeAttenuation),(0,v.am)(I,L.animation)}function H(I,L){const Q=E.f8.clone(L.boundingSphere),S=(0,j.Ax)(Q,I.aTransform.ref.value,I.instanceCount.ref.value,0);E.f8.equals(S,I.boundingSphere.ref.value)||e.IQ.update(I.boundingSphere,S),E.f8.equals(Q,I.invariantBoundingSphere.ref.value)||(e.IQ.update(I.invariantBoundingSphere,Q),e.IQ.update(I.uInvariantBoundingSphere,i.Zb.fromSphere(I.uInvariantBoundingSphere.ref.value,Q)))}})(m||(m={}))}),35292:((De,ue,r)=>{r.d(ue,{D1:()=>_});var e=r(78589),i=r(3060),T=r(12842),t=r(35427),M=r(89448),d=r(96484);function _(v,m,g,f){var u;const l=x(v,m,g,f);if(g.palette){e.IQ.updateIfChanged(l.dUsePalette,!0);const[A,c]=g.palette.domain||[0,1];e.IQ.update(l.uPaletteDomain,t.ZY.set(l.uPaletteDomain.ref.value,A,c)),e.IQ.update(l.uPaletteDefault,T.Q1.toVec3Normalized(l.uPaletteDefault.ref.value,(u=g.palette.defaultColor)!==null&&u!==void 0?u:(0,T.Q1)(13421772))),C(g.palette,l.tPalette)}else e.IQ.updateIfChanged(l.dUsePalette,!1);return l}function x(v,m,g,f){switch(g.granularity){case"uniform":return E(v,g.color,f);case"instance":return v.nonInstanceable?P(v,g.color,f):z(v,g.color,f);case"group":return P(v,g.color,f);case"groupInstance":return b(v,g.color,f);case"vertex":return V(m,g.color,f);case"vertexInstance":return h(m,g.color,f);case"volume":return y(g.grid,"volume",f);case"volumeInstance":return y(g.grid,"volumeInstance",f);case"direct":return p(f)}}function C(v,m){let g=!0;const f=m.ref.value;if(v.colors.length!==f.width||f.filter!==v.filter)g=!1;else{const A=f.array;let c=0;for(const D of v.colors){const[F,a,B]=T.Q1.toRgb(D);if(A[c++]!==F||A[c++]!==a||A[c++]!==B){g=!1;break}}}if(g)return;const u=new Uint8Array(v.colors.length*3);let l=0;for(const A of v.colors){const[c,D,F]=T.Q1.toRgb(A);u[l++]=c,u[l++]=D,u[l++]=F}e.IQ.update(m,{array:u,height:1,width:v.colors.length,filter:v.filter})}function j(v,m){return m?(e.IQ.update(m.uColor,T.Q1.toVec3Normalized(m.uColor.ref.value,v)),e.IQ.updateIfChanged(m.dColorType,"uniform"),m):{uColor:e.IQ.create(T.Q1.toVec3Normalized((0,t.eB)(),v)),tColor:e.IQ.create({array:new Uint8Array(3),width:1,height:1}),tColorGrid:e.IQ.create((0,d.z6)()),uPaletteDomain:e.IQ.create(t.ZY.create(0,1)),uPaletteDefault:e.IQ.create((0,t.eB)()),tPalette:e.IQ.create({array:new Uint8Array(3),width:1,height:1}),uColorTexDim:e.IQ.create(t.ZY.create(1,1)),uColorGridDim:e.IQ.create(t.eB.create(1,1,1)),uColorGridTransform:e.IQ.create(t.Zb.create(0,0,0,1)),dColorType:e.IQ.create("uniform"),dUsePalette:e.IQ.create(!1)}}function E(v,m,g){v.reset();const f=v.hasNext?v.move():{location:M.LU,isSecondary:!1};return j(m(f.location,f.isSecondary),g)}function G(v,m,g){return g?(e.IQ.update(g.tColor,v),e.IQ.update(g.uColorTexDim,t.ZY.create(v.width,v.height)),e.IQ.updateIfChanged(g.dColorType,m),g):{uColor:e.IQ.create((0,t.eB)()),tColor:e.IQ.create(v),tColorGrid:e.IQ.create((0,d.z6)()),uPaletteDomain:e.IQ.create(t.ZY.create(0,1)),uPaletteDefault:e.IQ.create((0,t.eB)()),tPalette:e.IQ.create({array:new Uint8Array(3),width:1,height:1}),uColorTexDim:e.IQ.create(t.ZY.create(v.width,v.height)),uColorGridDim:e.IQ.create(t.eB.create(1,1,1)),uColorGridTransform:e.IQ.create(t.Zb.create(0,0,0,1)),dColorType:e.IQ.create(m),dUsePalette:e.IQ.create(!1)}}function z(v,m,g){const{instanceCount:f}=v,u=(0,i.xg)(Math.max(1,f),3,Uint8Array,g&&g.tColor.ref.value.array);for(v.reset();v.hasNext;){const{location:l,isSecondary:A,instanceIndex:c}=v.move();T.Q1.toArray(m(l,A),u.array,c*3),v.skipInstance()}return G(u,"instance",g)}function P(v,m,g){const{groupCount:f,hasLocation2:u}=v,l=(0,i.xg)(Math.max(1,f*(u?2:1)),3,Uint8Array,g&&g.tColor.ref.value.array);v.reset();const A=u?6:3;for(;v.hasNext&&!v.isNextNewInstance;){const{location:c,location2:D,isSecondary:F,groupIndex:a}=v.move();T.Q1.toArray(m(c,F),l.array,a*A),u&&T.Q1.toArray(m(D,F),l.array,a*A+3)}return G(l,"group",g)}function b(v,m,g){const{groupCount:f,instanceCount:u,hasLocation2:l}=v,A=u*f*(l?2:1),c=(0,i.xg)(Math.max(1,A),3,Uint8Array,g&&g.tColor.ref.value.array);v.reset();const D=l?6:3;for(;v.hasNext;){const{location:F,location2:a,isSecondary:B,index:O}=v.move();T.Q1.toArray(m(F,B),c.array,O*D),l&&T.Q1.toArray(m(a,B),c.array,O*D+3)}return G(c,"groupInstance",g)}function V(v,m,g){const{groupCount:f,stride:u}=v,l=(0,i.xg)(Math.max(1,f),3,Uint8Array,g&&g.tColor.ref.value.array);for(v.reset(),v.voidInstances();v.hasNext&&!v.isNextNewInstance;){const{location:A,isSecondary:c,groupIndex:D}=v.move(),F=m(A,c);for(let a=0;a<u;++a)T.Q1.toArray(F,l.array,(D+a)*3)}return G(l,"vertex",g)}function h(v,m,g){const{groupCount:f,instanceCount:u,stride:l}=v,A=u*f,c=(0,i.xg)(Math.max(1,A),3,Uint8Array,g&&g.tColor.ref.value.array);for(v.reset();v.hasNext;){const{location:D,isSecondary:F,index:a}=v.move(),B=m(D,F);for(let O=0;O<l;++O)T.Q1.toArray(B,c.array,(a+O)*3)}return G(c,"vertexInstance",g)}function y(v,m,g){const{colors:f,dimension:u,transform:l}=v,A=f.getWidth(),c=f.getHeight();return g?(e.IQ.update(g.tColorGrid,f),e.IQ.update(g.uColorTexDim,t.ZY.create(A,c)),e.IQ.update(g.uColorGridDim,t.eB.clone(u)),e.IQ.update(g.uColorGridTransform,t.Zb.clone(l)),e.IQ.updateIfChanged(g.dColorType,m),g):{uColor:e.IQ.create((0,t.eB)()),tColor:e.IQ.create({array:new Uint8Array(3),width:1,height:1}),tColorGrid:e.IQ.create(f),uPaletteDomain:e.IQ.create(t.ZY.create(0,1)),uPaletteDefault:e.IQ.create((0,t.eB)()),tPalette:e.IQ.create({array:new Uint8Array(3),width:1,height:1}),uColorTexDim:e.IQ.create(t.ZY.create(A,c)),uColorGridDim:e.IQ.create(t.eB.clone(u)),uColorGridTransform:e.IQ.create(t.Zb.clone(l)),dColorType:e.IQ.create(m),dUsePalette:e.IQ.create(!1)}}function p(v){return v?(e.IQ.updateIfChanged(v.dColorType,"direct"),v):{uColor:e.IQ.create((0,t.eB)()),tColor:e.IQ.create({array:new Uint8Array(3),width:1,height:1}),tColorGrid:e.IQ.create((0,d.z6)()),uPaletteDomain:e.IQ.create(t.ZY.create(0,1)),uPaletteDefault:e.IQ.create((0,t.eB)()),tPalette:e.IQ.create({array:new Uint8Array(3),width:1,height:1}),uColorTexDim:e.IQ.create(t.ZY.create(1,1)),uColorGridDim:e.IQ.create(t.eB.create(1,1,1)),uColorGridTransform:e.IQ.create(t.Zb.create(0,0,0,1)),dColorType:e.IQ.create("direct"),dUsePalette:e.IQ.create(!1)}}}),36388:((De,ue,r)=>{r.d(ue,{FL:()=>t,ZC:()=>d,iQ:()=>T,tu:()=>M});var e=r(35427),i=r(89448);function T(_,x,C,j,E=!1,G=()=>!1,z){if(_%C!==0)throw new Error("incompatible groupCount and stride");const P={location:i.LU,location2:i.LU,index:0,groupIndex:0,instanceIndex:0,isSecondary:!1};let b=P.groupIndex<_,V=!1,h=0,y=0,p=!1;const v=!!z;return{get hasNext(){return b},get isNextNewInstance(){return V},groupCount:_,instanceCount:x,count:_*x,stride:C,nonInstanceable:E,hasLocation2:v,move(){return b&&(P.groupIndex=h,P.instanceIndex=y,P.index=y*_+h,P.location=j(h,p?-1:y),v&&(P.location2=z(h,p?-1:y)),P.isSecondary=G(h,p?-1:y),h+=C,h===_?(++y,V=!0,y<x&&(h=0)):V=!1,b=h<_),P},reset(){P.location=i.LU,P.location2=i.LU,P.index=0,P.groupIndex=0,P.instanceIndex=0,P.isSecondary=!1,b=P.groupIndex<_,V=!1,h=0,y=0,p=!1},skipInstance(){b&&P.instanceIndex===y&&(++y,h=0,b=y<x)},voidInstances(){p=!0}}}const t={get hasNext(){return!1},get isNextNewInstance(){return!1},groupCount:0,instanceCount:0,count:0,stride:0,nonInstanceable:!1,hasLocation2:!1,move(){return{location:i.LU,location2:i.LU,index:0,groupIndex:0,instanceIndex:0,isSecondary:!1}},reset(){},skipInstance(){},voidInstances(){}};function M(_,x){return{kind:"position-location",position:_?e.eB.clone(_):(0,e.eB)(),normal:x?e.eB.clone(x):(0,e.eB)()}}function d(_){return!!_&&_.kind==="position-location"}}),36803:((De,ue,r)=>{r.d(ue,{V:()=>a});var e=r(35427),i=r(68947);const T=(0,e.eB)(),t=(0,e.eB)(),M=(0,e.eB)(),d=(0,e.eB)(),_=(0,e.eB)(),x=(0,e.eB)(),C=(0,e.eB)(),j=(0,e.eB)(),E=(0,e.eB)(),G=(0,e.eB)(),z=(0,e.eB)(),P=(0,e.eB)(),b=(0,e.eB)(),V=(0,e.eB)(),h=(0,e.eB)(),y=e.eB.fromArray,p=e.eB.scale,v=e.eB.add,m=e.eB.sub,g=e.eB.magnitude,f=e.eB.negate,u=e.eB.copy,l=e.eB.cross,A=e.eB.set,c=i.Gm.add3,D=i.Gm.add;function F(B,O,k,H,I,L,Q,S,W){const{vertices:X,normals:w,indices:Z}=O,R=X.elementCount;if(y(T,H,B),p(C,T,Q),p(x,T,S),y(t,I,B),p(d,t,L),l(G,t,T),y(E,k,B),v(P,v(P,E,d),x),m(b,v(b,E,d),C),m(V,m(V,E,d),C),v(h,m(h,E,d),x),Q<S?(c(X,h[0],h[1],h[2]),c(X,V[0],V[1],V[2]),c(X,b[0],b[1],b[2]),c(X,P[0],P[1],P[2]),u(_,x)):(c(X,P[0],P[1],P[2]),c(X,b[0],b[1],b[2]),c(X,V[0],V[1],V[2]),c(X,h[0],h[1],h[2]),u(_,C)),W){for(let K=0;K<4;++K)c(w,-G[0],-G[1],-G[2]);c(Z,R,R+1,R+2),c(Z,R+2,R+3,R)}else{for(let K=0;K<4;++K)c(w,G[0],G[1],G[2]);c(Z,R+2,R+1,R),c(Z,R,R+3,R+2)}}function a(B,O,k,H,I,L,Q,S,W,X){const{currentGroup:w,vertices:Z,normals:R,indices:K,groups:o}=B,s=Z.elementCount;let se=0;S>0?(y(T,O,0),y(t,O,I*3),se=S/g(m(M,t,T))):A(j,0,0,0);for(let $=0;$<=I;++$){const U=L[$],q=Q[$],ee=S===0?q:S*(1-$/I),ae=$*3;y(_,k,ae),p(_,_,ee),y(d,H,ae),p(d,d,U),S>0&&(y(T,k,ae),y(t,H,ae),p(j,l(j,T,t),se)),y(E,O,ae),y(G,k,ae),y(z,H,ae),v(T,v(T,E,d),_),v(t,G,j),c(Z,T[0],T[1],T[2]),c(R,t[0],t[1],t[2]),v(T,m(T,E,d),_),c(Z,T[0],T[1],T[2]),c(R,t[0],t[1],t[2]),f(t,z),c(Z,T[0],T[1],T[2]),c(R,t[0],t[1],t[2]),m(T,m(T,E,d),_),c(Z,T[0],T[1],T[2]),c(R,t[0],t[1],t[2]),v(t,f(t,G),j),c(Z,T[0],T[1],T[2]),c(R,t[0],t[1],t[2]),m(T,v(T,E,d),_),c(Z,T[0],T[1],T[2]),c(R,t[0],t[1],t[2]),u(t,z),c(Z,T[0],T[1],T[2]),c(R,t[0],t[1],t[2]),v(T,v(T,E,d),_),c(Z,T[0],T[1],T[2]),c(R,t[0],t[1],t[2])}for(let $=0;$<I;++$){for(let U=0;U<2;U++)c(K,s+$*8+2*U,s+($+1)*8+2*U+1,s+$*8+2*U+1),c(K,s+$*8+2*U,s+($+1)*8+2*U,s+($+1)*8+2*U+1);for(let U=2;U<4;U++)c(K,s+$*8+2*U,s+($+1)*8+2*U,s+$*8+2*U+1),c(K,s+($+1)*8+2*U,s+($+1)*8+2*U+1,s+$*8+2*U+1)}if(W){const $=L[0],U=Q[0],q=S===0?U:S;F(0,B,O,k,H,$,q,q,!1)}else if(S>0){const $=L[0],U=Q[0];F(0,B,O,k,H,$,S,-U,!1),F(0,B,O,k,H,$,-S,U,!1)}if(X&&S===0){const $=L[I],U=Q[I];F(I*3,B,O,k,H,$,U,U,!0)}const ce=(I+1)*8+(W?4:S>0?8:0)+(X&&S===0?4:0);for(let $=0,U=ce;$<U;++$)D(o,w)}}),37087:((De,ue,r)=>{r.d(ue,{MD:()=>_,WG:()=>j,qp:()=>d,zj:()=>x});var e=r(99548),i=r(35427),T=r(3060),t=r(12842),M=r(96484);function d(E,G,z,P){for(let b=G;b<z;++b)t.Q1.toArray(P,E,b*4),E[b*4+3]=255;return!0}function _(E,G,z){return E.fill(0,G*4,z*4),!0}function x(E,G,z){const P=(0,T.xg)(Math.max(1,E),4,Uint8Array,z&&z.tOverpaint.ref.value.array);return z?(e.IQ.update(z.tOverpaint,P),e.IQ.update(z.uOverpaintTexDim,i.ZY.create(P.width,P.height)),e.IQ.updateIfChanged(z.dOverpaint,E>0),e.IQ.updateIfChanged(z.dOverpaintType,G),z):{tOverpaint:e.IQ.create(P),uOverpaintTexDim:e.IQ.create(i.ZY.create(P.width,P.height)),dOverpaint:e.IQ.create(E>0),tOverpaintGrid:e.IQ.create((0,M.z6)()),uOverpaintGridDim:e.IQ.create(i.eB.create(1,1,1)),uOverpaintGridTransform:e.IQ.create(i.Zb.create(0,0,0,1)),dOverpaintType:e.IQ.create(G),uOverpaintStrength:e.IQ.create(1)}}const C={array:new Uint8Array(4),width:1,height:1};function j(E){return E?(e.IQ.update(E.tOverpaint,C),e.IQ.update(E.uOverpaintTexDim,i.ZY.create(1,1)),E):{tOverpaint:e.IQ.create(C),uOverpaintTexDim:e.IQ.create(i.ZY.create(1,1)),dOverpaint:e.IQ.create(!1),tOverpaintGrid:e.IQ.create((0,M.z6)()),uOverpaintGridDim:e.IQ.create(i.eB.create(1,1,1)),uOverpaintGridTransform:e.IQ.create(i.Zb.create(0,0,0,1)),dOverpaintType:e.IQ.create("groupInstance"),uOverpaintStrength:e.IQ.create(1)}}}),37356:((De,ue,r)=>{r.d(ue,{Cn:()=>y,WT:()=>G,XP:()=>j,_j:()=>P,bj:()=>V});var e=r(3060),i=r(72562),T=r(67875),t=r(35427),M=r(42598),d=r(78589);function _(p,v,m,g){const{colorType:f,vertexCount:u,groupCount:l,positionBuffer:A,instanceBuffer:c,transformBuffer:D,groupBuffer:F,itemSize:a}=p,{resolution:B,stride:O}=v,k=f.endsWith("Instance"),H=i.DJ.fromSphere3D((0,i.DJ)(),k?p.boundingSphere:p.invariantBoundingSphere),I=1+B,L=i.DJ.expand((0,i.DJ)(),H,t.eB.create(I,I,I)),Q=1/B,S=i.DJ.scale((0,i.DJ)(),L,Q),W=i.DJ.size((0,t.eB)(),S);t.eB.ceil(W,W),t.eB.add(W,W,t.eB.create(2,2,2));const{min:X}=L,[w,Z]=W,{width:R,height:K}=(0,M.Ud)(W),o=new Float32Array(R*K*a),s=new Float32Array(R*K),se=new Uint8Array(R*K*a),ce={array:se,width:R,height:K,filter:"linear"},$=k?p.instanceCount:1,U=p.colorData.array;function q(re,le,me){const Te=Math.floor(me*w%R/w),Ie=Math.floor(me*w/R),pe=Te*w+re;return a*(Ie*Z*R+le*R+pe)}const ee=2,[ae,J,oe]=W,Y=(0,t.eB)();for(let re=0;re<$;++re){const le=m&&k?c[re]:re;for(let me=0;me<u;me+=O){t.eB.fromArray(Y,A,me*3),k&&t.eB.transformMat4Offset(Y,Y,D,0,0,re*16),t.eB.sub(Y,Y,X),t.eB.scale(Y,Y,Q);const[Te,Ie,pe]=Y,ve=Math.floor(Te),de=Math.floor(Ie),ge=Math.floor(pe),ne=(le*l+F[me])*a,xe=Math.max(0,ve-ee),fe=Math.max(0,de-ee),he=Math.max(0,ge-ee),Ee=Math.min(ae,ve+ee+2),Le=Math.min(J,de+ee+2),Pe=Math.min(oe,ge+ee+2);for(let Be=xe;Be<Ee;++Be){const Ge=Be-Te;for(let Me=fe;Me<Le;++Me){const ze=Me-Ie;for(let Ue=he;Ue<Pe;++Ue){const We=Ue-pe,Qe=Math.sqrt(Ge*Ge+ze*ze+We*We);if(Qe>ee)continue;const Ne=ee-Qe,te=q(Be,Me,Ue);for(let Se=0;Se<a;++Se)o[te+Se]+=U[ne+Se]*Ne;s[te/a]+=Ne}}}}}for(let re=0,le=s.length;re<le;++re){const me=re*a,Te=s[re];for(let Ie=0;Ie<a;++Ie)se[me+Ie]=Math.round(o[me+Ie]/Te)}const ie=t.ZY.create(R,K),n=t.Zb.create(X[0],X[1],X[2],Q),N=k?"volumeInstance":"volume";if(m){if(!g){const re=a===4?"rgba":a===3?"rgb":"alpha";g=m.resources.texture("image-uint8",re,"ubyte","linear")}return g.load(ce),{kind:"volume",texture:g,gridTexDim:ie,gridDim:W,gridTransform:n,type:N}}else{const re=x({vertexCount:u,instanceCount:$,transformBuffer:D,positionBuffer:A,colorType:N,grid:se,gridDim:W,gridTexDim:ie,gridTransform:n,vertexStride:3,colorStride:a,outputStride:a});return{kind:"vertex",texture:re,texDim:t.ZY.create(re.width,re.height),type:k?"vertexInstance":"vertex"}}}function x(p){const{vertexCount:v,positionBuffer:m,transformBuffer:g,grid:f,gridDim:u,gridTexDim:l,gridTransform:A,vertexStride:c,colorStride:D}=p,F=p.itemOffset||0,a=p.outputStride;if(a+F>D)throw new Error("outputStride + itemOffset must NOT be larger than colorStride");const B=p.colorType.endsWith("Instance"),O=B?p.instanceCount:1,k=(0,e.xg)(Math.max(1,O*v),a,Uint8Array),{array:H}=k,[I,L]=u,Q=l[0],S=t.eB.fromArray((0,t.eB)(),A,0),W=A[3];function X(o,s,se){const ce=Math.floor(se*I%Q/I),$=Math.floor(se*I/Q),U=ce*I+o;return D*($*L*Q+s*Q+U)}const w=(0,t.eB)(),Z=(0,t.eB)(),R=(0,t.eB)(),K=(0,t.eB)();for(let o=0;o<O;++o)for(let s=0;s<v;++s){t.eB.fromArray(w,m,s*c),B&&t.eB.transformMat4Offset(w,w,g,0,0,o*16),t.eB.sub(w,w,S),t.eB.scale(w,w,W),t.eB.floor(Z,w),t.eB.ceil(R,w),t.eB.sub(K,w,Z),t.eB.sub(w,R,Z),t.eB.div(K,K,w);const[se,ce,$]=Z,[U,q,ee]=R,[ae,J,oe]=K,Y=X(se,ce,$)+F,ie=X(U,ce,$)+F,n=X(se,ce,ee)+F,N=X(U,ce,ee)+F,re=X(se,q,$)+F,le=X(U,q,$)+F,me=X(se,q,ee)+F,Te=X(U,q,ee)+F,Ie=(o*v+s)*a;for(let pe=0;pe<a;++pe){const ve=f[Y+pe],de=f[ie+pe],ge=f[n+pe],ne=f[N+pe],xe=f[re+pe],fe=f[le+pe],he=f[me+pe],Ee=f[Te+pe],Le=(0,T.Cc)(ve,de,ae),Pe=(0,T.Cc)(ge,ne,ae),Be=(0,T.Cc)(xe,fe,ae),Ge=(0,T.Cc)(he,Ee,ae),Me=(0,T.Cc)(Le,Be,J),ze=(0,T.Cc)(Pe,Ge,J);H[Ie+pe]=(0,T.Cc)(Me,ze,oe)}}return k}function C(p){return p==="group"||p==="groupInstance"}function j(p,v,m,g){if(!C(p.dColorType.ref.value))return;const f=_({vertexCount:p.uVertexCount.ref.value,instanceCount:p.uInstanceCount.ref.value,groupCount:p.uGroupCount.ref.value,transformBuffer:p.aTransform.ref.value,instanceBuffer:p.aInstance.ref.value,positionBuffer:p.aPosition.ref.value,groupBuffer:p.aGroup.ref.value,colorData:p.tColor.ref.value,colorType:p.dColorType.ref.value,boundingSphere:p.boundingSphere.ref.value,invariantBoundingSphere:p.invariantBoundingSphere.ref.value,itemSize:3},v,m,g);f.kind==="volume"?(d.IQ.updateIfChanged(p.dColorType,f.type),d.IQ.update(p.tColorGrid,f.texture),d.IQ.update(p.uColorTexDim,f.gridTexDim),d.IQ.update(p.uColorGridDim,f.gridDim),d.IQ.update(p.uColorGridTransform,f.gridTransform)):f.kind==="vertex"&&(d.IQ.updateIfChanged(p.dColorType,f.type),d.IQ.update(p.tColor,f.texture),d.IQ.update(p.uColorTexDim,f.texDim))}function E(p){return p==="groupInstance"}function G(p,v,m,g){if(!E(p.dOverpaintType.ref.value))return;const f=_({vertexCount:p.uVertexCount.ref.value,instanceCount:p.uInstanceCount.ref.value,groupCount:p.uGroupCount.ref.value,transformBuffer:p.aTransform.ref.value,instanceBuffer:p.aInstance.ref.value,positionBuffer:p.aPosition.ref.value,groupBuffer:p.aGroup.ref.value,colorData:p.tOverpaint.ref.value,colorType:p.dOverpaintType.ref.value,boundingSphere:p.boundingSphere.ref.value,invariantBoundingSphere:p.invariantBoundingSphere.ref.value,itemSize:4},v,m,g);f.kind==="volume"?(d.IQ.updateIfChanged(p.dOverpaintType,f.type),d.IQ.update(p.tOverpaintGrid,f.texture),d.IQ.update(p.uOverpaintTexDim,f.gridTexDim),d.IQ.update(p.uOverpaintGridDim,f.gridDim),d.IQ.update(p.uOverpaintGridTransform,f.gridTransform)):f.kind==="vertex"&&(d.IQ.updateIfChanged(p.dOverpaintType,f.type),d.IQ.update(p.tOverpaint,f.texture),d.IQ.update(p.uOverpaintTexDim,f.texDim))}function z(p){return p==="groupInstance"}function P(p,v,m,g){if(!z(p.dTransparencyType.ref.value))return;const f=_({vertexCount:p.uVertexCount.ref.value,instanceCount:p.uInstanceCount.ref.value,groupCount:p.uGroupCount.ref.value,transformBuffer:p.aTransform.ref.value,instanceBuffer:p.aInstance.ref.value,positionBuffer:p.aPosition.ref.value,groupBuffer:p.aGroup.ref.value,colorData:p.tTransparency.ref.value,colorType:p.dTransparencyType.ref.value,boundingSphere:p.boundingSphere.ref.value,invariantBoundingSphere:p.invariantBoundingSphere.ref.value,itemSize:1},v,m,g);f.kind==="volume"?(d.IQ.updateIfChanged(p.dTransparencyType,f.type),d.IQ.update(p.tTransparencyGrid,f.texture),d.IQ.update(p.uTransparencyTexDim,f.gridTexDim),d.IQ.update(p.uTransparencyGridDim,f.gridDim),d.IQ.update(p.uTransparencyGridTransform,f.gridTransform)):f.kind==="vertex"&&(d.IQ.updateIfChanged(p.dTransparencyType,f.type),d.IQ.update(p.tTransparency,f.texture),d.IQ.update(p.uTransparencyTexDim,f.texDim))}function b(p){return p==="groupInstance"}function V(p,v,m,g){if(!b(p.dEmissiveType.ref.value))return;const f=_({vertexCount:p.uVertexCount.ref.value,instanceCount:p.uInstanceCount.ref.value,groupCount:p.uGroupCount.ref.value,transformBuffer:p.aTransform.ref.value,instanceBuffer:p.aInstance.ref.value,positionBuffer:p.aPosition.ref.value,groupBuffer:p.aGroup.ref.value,colorData:p.tEmissive.ref.value,colorType:p.dEmissiveType.ref.value,boundingSphere:p.boundingSphere.ref.value,invariantBoundingSphere:p.invariantBoundingSphere.ref.value,itemSize:1},v,m,g);f.kind==="volume"?(d.IQ.updateIfChanged(p.dEmissiveType,f.type),d.IQ.update(p.tEmissiveGrid,f.texture),d.IQ.update(p.uEmissiveTexDim,f.gridTexDim),d.IQ.update(p.uEmissiveGridDim,f.gridDim),d.IQ.update(p.uEmissiveGridTransform,f.gridTransform)):f.kind==="vertex"&&(d.IQ.updateIfChanged(p.dEmissiveType,f.type),d.IQ.update(p.tEmissive,f.texture),d.IQ.update(p.uEmissiveTexDim,f.texDim))}function h(p){return p==="groupInstance"}function y(p,v,m,g){if(!h(p.dSubstanceType.ref.value))return;const f=_({vertexCount:p.uVertexCount.ref.value,instanceCount:p.uInstanceCount.ref.value,groupCount:p.uGroupCount.ref.value,transformBuffer:p.aTransform.ref.value,instanceBuffer:p.aInstance.ref.value,positionBuffer:p.aPosition.ref.value,groupBuffer:p.aGroup.ref.value,colorData:p.tSubstance.ref.value,colorType:p.dSubstanceType.ref.value,boundingSphere:p.boundingSphere.ref.value,invariantBoundingSphere:p.invariantBoundingSphere.ref.value,itemSize:4},v,m,g);f.kind==="volume"?(d.IQ.updateIfChanged(p.dSubstanceType,f.type),d.IQ.update(p.tSubstanceGrid,f.texture),d.IQ.update(p.uSubstanceTexDim,f.gridTexDim),d.IQ.update(p.uSubstanceGridDim,f.gridDim),d.IQ.update(p.uSubstanceGridTransform,f.gridTransform)):f.kind==="vertex"&&(d.IQ.updateIfChanged(p.dSubstanceType,f.type),d.IQ.update(p.tSubstance,f.texture),d.IQ.update(p.uSubstanceTexDim,f.texDim))}}),39251:((De,ue,r)=>{r.d(ue,{X:()=>v});var e=r(78589),i=r(72562),T=r(1209),t=r(36388),M=r(35292),d=r(85777),_=r(28423),x=r(37087),C=r(89025),j=r(3060),E=r(96484),G=r(35427),z=r(8497),P=r(89448),b=r(56143),V=r(61978),h=r(60860),y=r(13046),p=r(26822),v;(function(m){class g{constructor(){this.index=0,this.textures=[]}get(){return this.textures[this.index]}set(H,I,L){this.textures[this.index]=Object.assign(this.textures[this.index]||{},{vertex:H,group:I,normal:L}),this.index=(this.index+1)%2}destroy(){for(const H of this.textures)H.vertex.destroy(),H.group.destroy(),H.normal.destroy()}}m.DoubleBuffer=g;function f(k,H,I,L,Q,S,W){const X=I.getWidth(),w=I.getHeight();return W?(W.vertexCount=k,W.groupCount=H,e.IQ.update(W.geoTextureDim,G.ZY.set(W.geoTextureDim.ref.value,X,w)),e.IQ.update(W.vertexTexture,I),e.IQ.update(W.groupTexture,L),e.IQ.update(W.normalTexture,Q),W.doubleBuffer.set(I,L,Q),i.f8.copy(W.boundingSphere,S),W):{kind:"texture-mesh",vertexCount:k,groupCount:H,geoTextureDim:e.IQ.create(G.ZY.create(X,w)),vertexTexture:e.IQ.create(I),groupTexture:e.IQ.create(L),normalTexture:e.IQ.create(Q),varyingGroup:e.IQ.create(!1),doubleBuffer:new g,boundingSphere:i.f8.clone(S),meta:{}}}m.create=f;function u(k){const H=k?k.vertexTexture.ref.value:(0,E.z6)(),I=k?k.groupTexture.ref.value:(0,E.z6)(),L=k?k.normalTexture.ref.value:(0,E.z6)(),Q=k?k.boundingSphere:(0,i.f8)();return f(0,0,H,I,L,Q,k)}m.createEmpty=u,m.Params={..._.iy.Params,doubleSided:T.t.Boolean(!1,_.iy.CustomQualityParamInfo),flipSided:T.t.Boolean(!1,_.iy.ShadingCategory),flatShaded:T.t.Boolean(!1,_.iy.ShadingCategory),ignoreLight:T.t.Boolean(!1,_.iy.ShadingCategory),celShaded:T.t.Boolean(!1,_.iy.ShadingCategory),xrayShaded:T.t.Select(!1,[[!1,"Off"],[!0,"On"],["inverted","Inverted"]],_.iy.ShadingCategory),transparentBackfaces:T.t.Select("off",T.t.arrayToOptions(["off","on","opaque"]),_.iy.ShadingCategory),bumpFrequency:T.t.Numeric(0,{min:0,max:10,step:.1},_.iy.ShadingCategory),bumpAmplitude:T.t.Numeric(1,{min:0,max:5,step:.1},_.iy.ShadingCategory),interior:(0,y.ag)(),animation:(0,p.gL)()},m.Utils={Params:m.Params,createEmpty:u,createValues:c,createValuesSimple:D,updateValues:F,updateBoundingSphere:a,createRenderableState:B,updateRenderableState:O,createPositionIterator:A};const l="texture-mesh";function A(k,H){const I=k.meta.webgl;if(!I)return(0,t.iQ)(1,1,1,()=>P.LU);I.namedFramebuffers[l]||(I.namedFramebuffers[l]=I.resources.framebuffer());const L=I.namedFramebuffers[l],[Q,S]=k.geoTextureDim.ref.value;let W;const X=()=>{if(!W){const ce=new Float32Array(Q*S*4);L.bind(),k.vertexTexture.ref.value.attachFramebuffer(L,0),I.readPixels(0,0,Q,S,ce);const $=new Float32Array(Q*S*4);L.bind(),k.normalTexture.ref.value.attachFramebuffer(L,0),I.readPixels(0,0,Q,S,$),W={vertices:ce,normals:$}}return W},w=k.vertexCount,Z=H.instanceCount.ref.value,R=(0,t.tu)(),K=R.position,o=R.normal,s=H.aTransform.ref.value,se=(ce,$)=>{const{vertices:U,normals:q}=X();return $<0?(G.eB.fromArray(K,U,ce*4),G.eB.fromArray(o,q,ce*4)):(G.eB.transformMat4Offset(K,U,s,0,ce*4,$*16),G.eB.transformDirectionOffset(o,q,s,0,ce*4,$*16)),R};return(0,t.iQ)(w,Z,1,se)}function c(k,H,I,L,Q){const{instanceCount:S,groupCount:W}=I,X=m.Utils.createPositionIterator(k,H),w=(0,M.D1)(I,X,L.color),Z=(0,_.Y3)(Q.instanceGranularity,W,S)?(0,d.Km)(S,"instance"):(0,d.Km)(S*W,"groupInstance"),R=(0,x.WG)(),K=(0,C.MD)(),o=(0,V.JS)(),s=(0,b.IB)(),se=(0,z.EN)(),ce=(0,h.RV)(),$={drawCount:k.vertexCount,vertexCount:k.vertexCount,groupCount:W,instanceCount:S},U=i.f8.clone(k.boundingSphere),q=(0,j.Ax)(U,H.aTransform.ref.value,S,0);return{dGeometryType:e.IQ.create("textureMesh"),uGeoTexDim:k.geoTextureDim,tPosition:k.vertexTexture,tGroup:k.groupTexture,tNormal:k.normalTexture,dVaryingGroup:k.varyingGroup,boundingSphere:e.IQ.create(q),invariantBoundingSphere:e.IQ.create(U),uInvariantBoundingSphere:e.IQ.create(G.Zb.ofSphere(U)),...w,...Z,...R,...K,...o,...s,...se,...ce,...H,..._.iy.createValues(Q,$),uDoubleSided:e.IQ.create(Q.doubleSided),dFlatShaded:e.IQ.create(Q.flatShaded),dFlipSided:e.IQ.create(Q.flipSided),dIgnoreLight:e.IQ.create(Q.ignoreLight),dCelShaded:e.IQ.create(Q.celShaded),dXrayShaded:e.IQ.create(Q.xrayShaded==="inverted"?"inverted":Q.xrayShaded===!0?"on":"off"),dTransparentBackfaces:e.IQ.create(Q.transparentBackfaces),uBumpFrequency:e.IQ.create(Q.bumpFrequency),uBumpAmplitude:e.IQ.create(Q.bumpAmplitude),meta:e.IQ.create(k.meta),...(0,y.J9)(Q.interior),...(0,p.xN)(Q.animation)}}function D(k,H,I,L,Q){const S=_.iy.createSimple(I,L,Q),W={...T.t.getDefaultValues(m.Params),...H};return c(k,S.transform,S.locationIterator,S.theme,W)}function F(k,H){_.iy.updateValues(k,H),e.IQ.updateIfChanged(k.uDoubleSided,H.doubleSided),e.IQ.updateIfChanged(k.dFlatShaded,H.flatShaded),e.IQ.updateIfChanged(k.dFlipSided,H.flipSided),e.IQ.updateIfChanged(k.dIgnoreLight,H.ignoreLight),e.IQ.updateIfChanged(k.dCelShaded,H.celShaded),e.IQ.updateIfChanged(k.dXrayShaded,H.xrayShaded==="inverted"?"inverted":H.xrayShaded===!0?"on":"off"),e.IQ.updateIfChanged(k.dTransparentBackfaces,H.transparentBackfaces),e.IQ.updateIfChanged(k.uBumpFrequency,H.bumpFrequency),e.IQ.updateIfChanged(k.uBumpAmplitude,H.bumpAmplitude),(0,y.Gn)(k,H.interior),(0,p.am)(k,H.animation)}function a(k,H){const I=i.f8.clone(H.boundingSphere),L=(0,j.Ax)(I,k.aTransform.ref.value,k.instanceCount.ref.value,0);i.f8.equals(L,k.boundingSphere.ref.value)||e.IQ.update(k.boundingSphere,L),i.f8.equals(I,k.invariantBoundingSphere.ref.value)||(e.IQ.update(k.invariantBoundingSphere,I),e.IQ.update(k.uInvariantBoundingSphere,G.Zb.fromSphere(k.uInvariantBoundingSphere.ref.value,I)))}function B(k){const H=_.iy.createRenderableState(k);return O(H,k),H}function O(k,H){_.iy.updateRenderableState(k,H),k.opaque=k.opaque&&!H.xrayShaded,k.writeDepth=k.opaque}})(v||(v={}))}),40674:((De,ue,r)=>{r.d(ue,{_i:()=>H,ij:()=>X,FB:()=>L,DG:()=>Z,NQ:()=>S});var e=r(78589),i=r(93681),T=r(96484),t=r(30229),M=r(25715),d=r(81555),_=r(3911);const x=`
precision highp float;
precision highp sampler2D;

uniform sampler2D tColor;
uniform sampler2D tCount;
uniform vec2 uTexSize;

void main(void) {
    vec2 coords = gl_FragCoord.xy / uTexSize;
    vec4 color = texture2D(tColor, coords);
    float count = texture2D(tCount, coords).r;

    gl_FragColor = color / count;
}
`;var C=r(58232),j=r(35427),E=r(72562);const G=`
precision highp float;

varying vec3 vPosition;
varying vec4 vColor;

uniform float uCurrentSlice;
uniform float uCurrentX;
uniform float uCurrentY;
uniform float uResolution;

const float p = 2.0;

void main() {
    vec2 v = gl_FragCoord.xy - vec2(uCurrentX, uCurrentY) - 0.5;
    vec3 fragPos = vec3(v.x, v.y, uCurrentSlice);
    float dist = distance(fragPos, vPosition);
    if (dist > p) discard;

    float f = p - dist;
    gl_FragColor = vColor * f;
    gl_FragData[1] = vec4(f);
}
`,z=`
precision highp float;

#include common
#include read_from_texture

uniform int uGroupCount;

attribute float aSample;
#define SampleID int(aSample)

attribute mat4 aTransform;
attribute float aInstance;

uniform vec2 uGeoTexDim;
uniform sampler2D tPosition;
uniform sampler2D tGroup;

uniform vec2 uColorTexDim;
uniform sampler2D tColor;

varying vec3 vPosition;
varying vec4 vColor;

uniform vec3 uBboxSize;
uniform vec3 uBboxMin;
uniform float uResolution;

void main() {
    vec3 position = readFromTexture(tPosition, SampleID, uGeoTexDim).xyz;
    float group = unpackRGBToInt(readFromTexture(tGroup, SampleID, uGeoTexDim).rgb);

    position = (aTransform * vec4(position, 1.0)).xyz;
    gl_PointSize = 7.0;
    vPosition = (position - uBboxMin) / uResolution;
    gl_Position = vec4(((position - uBboxMin) / uBboxSize) * 2.0 - 1.0, 1.0);

    #if defined(dColorType_group)
        vColor = readFromTexture(tColor, group, uColorTexDim);
    #elif defined(dColorType_groupInstance)
        vColor = readFromTexture(tColor, aInstance * float(uGroupCount) + group, uColorTexDim);
    #endif
}
`;var P=r(92313),b=r(23513);const V={drawCount:(0,d.Xb)("number"),instanceCount:(0,d.Xb)("number"),stride:(0,d.Xb)("number"),uGroupCount:(0,d.w5)("i","material"),aTransform:(0,d.Yz)("float32",16,1),aInstance:(0,d.Yz)("float32",1,1),aSample:(0,d.Yz)("float32",1,0),uGeoTexDim:(0,d.w5)("v2","material"),tPosition:(0,d.$G)("texture","rgba","float","nearest","material"),tGroup:(0,d.$G)("texture","rgba","float","nearest","material"),uColorTexDim:(0,d.w5)("v2","material"),tColor:(0,d.$G)("texture","rgba","ubyte","nearest","material"),dColorType:(0,d.$F)("string",["group","groupInstance","vertex","vertexInstance"]),uCurrentSlice:(0,d.w5)("f"),uCurrentX:(0,d.w5)("f"),uCurrentY:(0,d.w5)("f"),uBboxMin:(0,d.w5)("v3","material"),uBboxSize:(0,d.w5)("v3","material"),uResolution:(0,d.w5)("f","material")},h="color-accumulate",y="color-count";function p(R,K){const o=new Float32Array(R);for(let s=0;s<R;++s)o[s]=s*K;return o}function v(R,K,o,s,se){if(R.namedComputeRenderables[h]){const ce=j.eB.sub((0,j.eB)(),o.max,o.min),$=R.namedComputeRenderables[h].values,U=Math.round(K.vertexCount/se);(U>$.drawCount.ref.value||se!==$.stride.ref.value)&&e.IQ.update($.aSample,p(U,se)),e.IQ.updateIfChanged($.drawCount,U),e.IQ.updateIfChanged($.instanceCount,K.instanceCount),e.IQ.updateIfChanged($.stride,se),e.IQ.updateIfChanged($.uGroupCount,K.groupCount),e.IQ.update($.aTransform,K.transformBuffer),e.IQ.update($.aInstance,K.instanceBuffer),e.IQ.update($.uGeoTexDim,j.ZY.set($.uGeoTexDim.ref.value,K.positionTexture.getWidth(),K.positionTexture.getHeight())),e.IQ.update($.tPosition,K.positionTexture),e.IQ.update($.tGroup,K.groupTexture),e.IQ.update($.uColorTexDim,j.ZY.set($.uColorTexDim.ref.value,K.colorData.getWidth(),K.colorData.getHeight())),e.IQ.update($.tColor,K.colorData),e.IQ.updateIfChanged($.dColorType,K.colorType),e.IQ.updateIfChanged($.uCurrentSlice,0),e.IQ.updateIfChanged($.uCurrentX,0),e.IQ.updateIfChanged($.uCurrentY,0),e.IQ.update($.uBboxMin,o.min),e.IQ.update($.uBboxSize,ce),e.IQ.updateIfChanged($.uResolution,s),R.namedComputeRenderables[h].update()}else R.namedComputeRenderables[h]=m(R,K,o,s,se);return R.namedComputeRenderables[h]}function m(R,K,o,s,se){const ce=j.eB.sub((0,j.eB)(),o.max,o.min),$=Math.round(K.vertexCount/se),U={drawCount:e.IQ.create($),instanceCount:e.IQ.create(K.instanceCount),stride:e.IQ.create(se),uGroupCount:e.IQ.create(K.groupCount),aTransform:e.IQ.create(K.transformBuffer),aInstance:e.IQ.create(K.instanceBuffer),aSample:e.IQ.create(p($,se)),uGeoTexDim:e.IQ.create(j.ZY.create(K.positionTexture.getWidth(),K.positionTexture.getHeight())),tPosition:e.IQ.create(K.positionTexture),tGroup:e.IQ.create(K.groupTexture),uColorTexDim:e.IQ.create(j.ZY.create(K.colorData.getWidth(),K.colorData.getHeight())),tColor:e.IQ.create(K.colorData),dColorType:e.IQ.create(K.colorType),uCurrentSlice:e.IQ.create(0),uCurrentX:e.IQ.create(0),uCurrentY:e.IQ.create(0),uBboxMin:e.IQ.create(o.min),uBboxSize:e.IQ.create(ce),uResolution:e.IQ.create(s)},q={...V},ee=(0,t.NG)("accumulate",z,G,{drawBuffers:"required"}),ae=(0,M.$h)(R,"points",ee,q,U);return(0,i._)(ae,U)}function g(R){const{gl:K,state:o}=R;o.disable(K.CULL_FACE),o.enable(K.BLEND),o.disable(K.DEPTH_TEST),o.enable(K.SCISSOR_TEST),o.depthMask(!1),o.clearColor(0,0,0,0),o.blendFunc(K.ONE,K.ONE),o.blendEquation(K.FUNC_ADD)}const f={...C.du,tColor:(0,d.$G)("texture","rgba","float","nearest"),tCount:(0,d.$G)("texture","alpha","float","nearest"),uTexSize:(0,d.w5)("v2")},u="color-normalize";function l(R,K,o){if(R.namedComputeRenderables[u]){const s=R.namedComputeRenderables[u].values;e.IQ.update(s.tColor,K),e.IQ.update(s.tCount,o),e.IQ.update(s.uTexSize,j.ZY.set(s.uTexSize.ref.value,K.getWidth(),K.getHeight())),R.namedComputeRenderables[u].update()}else R.namedComputeRenderables[u]=A(R,K,o);return R.namedComputeRenderables[u]}function A(R,K,o){const s={...C.OM,tColor:e.IQ.create(K),tCount:e.IQ.create(o),uTexSize:e.IQ.create(j.ZY.create(K.getWidth(),K.getHeight()))},se={...f},ce=(0,t.NG)("normalize",_.e,x),$=(0,M.$h)(R,"triangles",ce,se,s);return(0,i._)($,s)}function c(R){const{gl:K,state:o}=R;o.disable(K.CULL_FACE),o.enable(K.BLEND),o.disable(K.DEPTH_TEST),o.enable(K.SCISSOR_TEST),o.depthMask(!1),o.clearColor(0,0,0,0),o.blendFunc(K.ONE,K.ONE),o.blendEquation(K.FUNC_ADD)}function D(R){const K=R[0]*R[1]*R[2],o=Math.sqrt(K),s=Math.pow(2,Math.ceil(Math.log(o)/Math.log(2)));let se=0,ce=R[1],$=1,U=R[2];return s<R[0]*R[2]?(U=Math.floor(s/R[0]),$=Math.ceil(R[2]/U),se=U*R[0],ce*=$):se=R[0]*R[2],{texDimX:se,texDimY:ce,texRows:$,texCols:U,powerOfTwoSize:ce<s?s:s*2}}function F(R,K,o,s){const{drawBuffers:se}=o.extensions;if(!se)throw new Error("need WebGL draw buffers");b.g$&&o.timer.mark("calcTextureMeshColorSmoothing");const{gl:ce,resources:$,state:U,extensions:{colorBufferHalfFloat:q,textureHalfFloat:ee}}=o,{resolution:ae,stride:J}=K,oe=R.colorType.endsWith("Instance"),Y=E.DJ.fromSphere3D((0,E.DJ)(),oe?R.boundingSphere:R.invariantBoundingSphere),ie=1+ae,n=E.DJ.expand((0,E.DJ)(),Y,j.eB.create(ie,ie,ie));oe||(R.instanceCount=1,R.instanceBuffer=new Float32Array([0]),R.transformBuffer=new Float32Array(j.$I.id));const N=1/ae,re=E.DJ.scale((0,E.DJ)(),n,N),le=E.DJ.size((0,j.eB)(),re);j.eB.ceil(le,le),j.eB.add(le,le,j.eB.create(2,2,2));const{min:me}=n,[Te,Ie,pe]=le,{texDimX:ve,texDimY:de,texCols:ge}=D(le);o.namedFramebuffers[h]||(o.namedFramebuffers[h]=o.resources.framebuffer());const ne=o.namedFramebuffers[h];(0,P.C6)(ce)?(o.namedTextures[h]||(o.namedTextures[h]=q&&ee?$.texture("image-float16","rgba","fp16","nearest"):$.texture("image-float32","rgba","float","nearest")),o.namedTextures[y]||(o.namedTextures[y]=$.texture("image-float32","alpha","float","nearest"))):(o.namedTextures[h]||(o.namedTextures[h]=$.texture("image-float32","rgba","float","nearest")),o.namedTextures[y]||(o.namedTextures[y]=$.texture("image-float32","rgba","float","nearest")));const xe=o.namedTextures[h],fe=o.namedTextures[y];xe.define(ve,de),fe.define(ve,de),xe.attachFramebuffer(ne,0),fe.attachFramebuffer(ne,1);const he=v(o,R,n,ae,J);U.currentRenderItemId=-1,ne.bind(),se.drawBuffers([se.COLOR_ATTACHMENT0,se.COLOR_ATTACHMENT1]);const{uCurrentSlice:Ee,uCurrentX:Le,uCurrentY:Pe}=he.values;b.g$&&o.timer.mark("ColorAccumulate.render"),g(o),U.viewport(0,0,ve,de),U.scissor(0,0,ve,de),ce.clear(ce.COLOR_BUFFER_BIT),e.IQ.update(Pe,0);let Be=0,Ge=0,Me=0;for(let Qe=0;Qe<pe;++Qe)Be>=ge&&(Be-=ge,Ge+=Ie,Me=0,e.IQ.update(Pe,Ge)),e.IQ.update(Le,Me),e.IQ.update(Ee,Qe),U.viewport(Me,Ge,Te,Ie),U.scissor(Me,Ge,Te,Ie),he.render(),++Be,Me+=Te;xe.detachFramebuffer(ne,0),fe.detachFramebuffer(ne,1),se.drawBuffers([ce.COLOR_ATTACHMENT0,ce.NONE]),b.g$&&o.timer.markEnd("ColorAccumulate.render"),b.g$&&o.timer.mark("ColorNormalize.render"),(!s||(0,T.NP)(s))&&(s=$.texture("image-uint8","rgba","ubyte","linear")),s.define(ve,de);const ze=l(o,xe,fe);U.currentRenderItemId=-1,c(o),s.attachFramebuffer(ne,0),U.viewport(0,0,ve,de),U.scissor(0,0,ve,de),ce.clear(ce.COLOR_BUFFER_BIT),ze.render(),b.g$&&o.timer.markEnd("ColorNormalize.render");const Ue=j.Zb.create(me[0],me[1],me[2],N),We=oe?"volumeInstance":"volume";return b.g$&&o.timer.markEnd("calcTextureMeshColorSmoothing"),{texture:s,gridDim:le,gridTexDim:j.ZY.create(ve,de),gridTransform:Ue,type:We}}const a="color-smoothing-rgb",B="color-smoothing-rgba",O="color-smoothing-alpha";function k(R){return R==="group"||R==="groupInstance"}function H(R,K,o,s){if(!k(R.dColorType.ref.value))return;K={...K,stride:K.stride*3},o.namedTextures[a]||(o.namedTextures[a]=o.resources.texture("image-uint8","rgb","ubyte","nearest"));const se=o.namedTextures[a];se.load(R.tColor.ref.value);const ce=F({vertexCount:R.uVertexCount.ref.value,instanceCount:R.uInstanceCount.ref.value,groupCount:R.uGroupCount.ref.value,transformBuffer:R.aTransform.ref.value,instanceBuffer:R.aInstance.ref.value,positionTexture:R.tPosition.ref.value,groupTexture:R.tGroup.ref.value,colorData:se,colorType:R.dColorType.ref.value,boundingSphere:R.boundingSphere.ref.value,invariantBoundingSphere:R.invariantBoundingSphere.ref.value},K,o,s);e.IQ.updateIfChanged(R.dColorType,ce.type),e.IQ.update(R.tColorGrid,ce.texture),e.IQ.update(R.uColorTexDim,ce.gridTexDim),e.IQ.update(R.uColorGridDim,ce.gridDim),e.IQ.update(R.uColorGridTransform,ce.gridTransform)}function I(R){return R==="groupInstance"}function L(R,K,o,s){if(!I(R.dOverpaintType.ref.value))return;K={...K,stride:K.stride*3},o.namedTextures[B]||(o.namedTextures[B]=o.resources.texture("image-uint8","rgba","ubyte","nearest"));const se=o.namedTextures[B];se.load(R.tOverpaint.ref.value);const ce=F({vertexCount:R.uVertexCount.ref.value,instanceCount:R.uInstanceCount.ref.value,groupCount:R.uGroupCount.ref.value,transformBuffer:R.aTransform.ref.value,instanceBuffer:R.aInstance.ref.value,positionTexture:R.tPosition.ref.value,groupTexture:R.tGroup.ref.value,colorData:se,colorType:R.dOverpaintType.ref.value,boundingSphere:R.boundingSphere.ref.value,invariantBoundingSphere:R.invariantBoundingSphere.ref.value},K,o,s);e.IQ.updateIfChanged(R.dOverpaintType,ce.type),e.IQ.update(R.tOverpaintGrid,ce.texture),e.IQ.update(R.uOverpaintTexDim,ce.gridTexDim),e.IQ.update(R.uOverpaintGridDim,ce.gridDim),e.IQ.update(R.uOverpaintGridTransform,ce.gridTransform)}function Q(R){return R==="groupInstance"}function S(R,K,o,s){if(!Q(R.dTransparencyType.ref.value))return;K={...K,stride:K.stride*3},o.namedTextures[O]||(o.namedTextures[O]=o.resources.texture("image-uint8","alpha","ubyte","nearest"));const se=o.namedTextures[O];se.load(R.tTransparency.ref.value);const ce=F({vertexCount:R.uVertexCount.ref.value,instanceCount:R.uInstanceCount.ref.value,groupCount:R.uGroupCount.ref.value,transformBuffer:R.aTransform.ref.value,instanceBuffer:R.aInstance.ref.value,positionTexture:R.tPosition.ref.value,groupTexture:R.tGroup.ref.value,colorData:se,colorType:R.dTransparencyType.ref.value,boundingSphere:R.boundingSphere.ref.value,invariantBoundingSphere:R.invariantBoundingSphere.ref.value},K,o,s);e.IQ.updateIfChanged(R.dTransparencyType,ce.type),e.IQ.update(R.tTransparencyGrid,ce.texture),e.IQ.update(R.uTransparencyTexDim,ce.gridTexDim),e.IQ.update(R.uTransparencyGridDim,ce.gridDim),e.IQ.update(R.uTransparencyGridTransform,ce.gridTransform)}function W(R){return R==="groupInstance"}function X(R,K,o,s){if(!W(R.dEmissiveType.ref.value))return;K={...K,stride:K.stride*3},o.namedTextures[O]||(o.namedTextures[O]=o.resources.texture("image-uint8","alpha","ubyte","nearest"));const se=o.namedTextures[O];se.load(R.tEmissive.ref.value);const ce=F({vertexCount:R.uVertexCount.ref.value,instanceCount:R.uInstanceCount.ref.value,groupCount:R.uGroupCount.ref.value,transformBuffer:R.aTransform.ref.value,instanceBuffer:R.aInstance.ref.value,positionTexture:R.tPosition.ref.value,groupTexture:R.tGroup.ref.value,colorData:se,colorType:R.dEmissiveType.ref.value,boundingSphere:R.boundingSphere.ref.value,invariantBoundingSphere:R.invariantBoundingSphere.ref.value},K,o,s);e.IQ.updateIfChanged(R.dEmissiveType,ce.type),e.IQ.update(R.tEmissiveGrid,ce.texture),e.IQ.update(R.uEmissiveTexDim,ce.gridTexDim),e.IQ.update(R.uEmissiveGridDim,ce.gridDim),e.IQ.update(R.uEmissiveGridTransform,ce.gridTransform)}function w(R){return R==="groupInstance"}function Z(R,K,o,s){if(!w(R.dSubstanceType.ref.value))return;K={...K,stride:K.stride*3},o.namedTextures[B]||(o.namedTextures[B]=o.resources.texture("image-uint8","rgba","ubyte","nearest"));const se=o.namedTextures[B];se.load(R.tSubstance.ref.value);const ce=F({vertexCount:R.uVertexCount.ref.value,instanceCount:R.uInstanceCount.ref.value,groupCount:R.uGroupCount.ref.value,transformBuffer:R.aTransform.ref.value,instanceBuffer:R.aInstance.ref.value,positionTexture:R.tPosition.ref.value,groupTexture:R.tGroup.ref.value,colorData:se,colorType:R.dSubstanceType.ref.value,boundingSphere:R.boundingSphere.ref.value,invariantBoundingSphere:R.invariantBoundingSphere.ref.value},K,o,s);e.IQ.updateIfChanged(R.dSubstanceType,ce.type),e.IQ.update(R.tSubstanceGrid,ce.texture),e.IQ.update(R.uSubstanceTexDim,ce.gridTexDim),e.IQ.update(R.uSubstanceGridDim,ce.gridDim),e.IQ.update(R.uSubstanceGridTransform,ce.gridTransform)}}),40723:((De,ue,r)=>{r.d(ue,{e:()=>G,O:()=>E});var e=r(76829),i=r(54270),T=r(78589),t=r(68947),M=r(61671),d=r(18425);function _(b,V){const h=Math.min(65536,b*4),y=t.Gm.create(Float32Array,3,b,V&&V.vertexBuffer.ref.value),p=t.Gm.create(Float32Array,3,b,V&&V.normalBuffer.ref.value),v=t.Gm.create(Float32Array,1,b,V&&V.groupBuffer.ref.value),m=t.Gm.create(Uint32Array,3,h,V&&V.indexBuffer.ref.value);let g=0,f=0;return{addVertex:(u,l,A)=>(++g,t.Gm.add3(y,u,l,A)),addNormal:(u,l,A)=>{t.Gm.add3(p,u,l,A)},addGroup:u=>{t.Gm.add(v,u)},addTriangle:(u,l,A,c)=>{const D=u[l],F=u[A],a=u[c];D>=0&&F>=0&&a>=0&&(++f,t.Gm.add3(m,D,F,a))},get:()=>{const u=t.Gm.compact(y,!0),l=t.Gm.compact(p,!0),A=t.Gm.compact(m,!0),c=t.Gm.compact(v,!0);return M.e.create(u,A,l,c,g,f,V)}}}function x(b,V){const h=t.Gm.create(Float32Array,3,b),y=t.Gm.create(Float32Array,1,b),p=t.Gm.create(Float32Array,2,b);let v=0;return{addVertex:(m,g,f)=>t.Gm.add3(h,m,g,f),addNormal:()=>T.lQ,addGroup:m=>{t.Gm.add(y,m)},addTriangle:(m,g,f,u,l)=>{const A=m[g],c=m[f],D=m[u];A>=0&&c>=0&&D>=0&&(i.my[g][f]&l&&(++v,t.Gm.add2(p,m[g],m[f])),i.my[f][u]&l&&(++v,t.Gm.add2(p,m[f],m[u])),i.my[g][u]&l&&(++v,t.Gm.add2(p,m[g],m[u])))},get:()=>{const m=t.Gm.compact(h,!0),g=t.Gm.compact(p,!0),f=t.Gm.compact(y,!0),u=d.d.create(v,v/10,V);for(let l=0;l<v;++l){const A=g[l*2],c=g[l*2+1];u.add(m[A*3],m[A*3+1],m[A*3+2],m[c*3],m[c*3+1],m[c*3+2],f[A])}return u.getLines()}}}function C(b){return{...b,bottomLeft:(0,T.NT)(b.bottomLeft,[0,0,0]),topRight:(0,T.NT)(b.topRight,b.scalarField.space.dimensions)}}function j(b){return{dX:b.topRight[0]-b.bottomLeft[0],dY:b.topRight[1]-b.bottomLeft[1],dZ:b.topRight[2]-b.bottomLeft[2]}}function E(b,V){return e.YZ.create("Marching Cubes Mesh",async h=>{const y=C(b),{dX:p,dY:v,dZ:m}=j(y),g=Math.min(262144,Math.max(p*v*m/32,1024)),f=_(g,V);return await new z(h,f,y).run(),f.get()})}function G(b,V){return e.YZ.create("Marching Cubes Lines",async h=>{const y=C(b),{dX:p,dY:v,dZ:m}=j(y),g=Math.min(262144,Math.max(p*v*m/32,1024)),f=x(g,V);return await new z(h,f,y).run(),f.get()})}class z{async doSlices(){let V=0;this.edgeFilter=15;for(let h=this.minZ;h<this.maxZ;h++,this.edgeFilter&=-5)this.slice(h),V+=this.sliceSize,this.ctx.shouldUpdate&&await this.ctx.update({message:"Computing surface...",current:V,max:this.size})}slice(V){this.edgeFilter|=2;for(let h=this.minY;h<this.maxY;h++,this.edgeFilter&=-3){this.edgeFilter|=1;for(let y=this.minX;y<this.maxX;y++,this.edgeFilter&=-2)this.state.processCell(y,h,V,this.edgeFilter)}this.state.clearEdgeVertexIndexSlice(V)}async run(){await this.doSlices()}constructor(V,h,y){this.ctx=V,this.minX=0,this.minY=0,this.minZ=0,this.maxX=0,this.maxY=0,this.maxZ=0,this.state=new P(h,y),this.minX=y.bottomLeft[0],this.minY=y.bottomLeft[1],this.minZ=y.bottomLeft[2],this.maxX=y.topRight[0]-1,this.maxY=y.topRight[1]-1,this.maxZ=y.topRight[2]-1,this.size=(this.maxX-this.minX)*(this.maxY-this.minY)*(this.maxZ-this.minZ),this.sliceSize=(this.maxX-this.minX)*(this.maxY-this.minY)}}class P{get3dOffsetFromEdgeInfo(V){return this.nX*((this.k+V.k)%2*this.nY+this.j+V.j)+this.i+V.i}clearEdgeVertexIndexSlice(V){const h=V%2===0?0:3*this.nX*this.nY,y=V%2===0?3*this.nX*this.nY:this.verticesOnEdges.length;this.verticesOnEdges.fill(0,h,y)}interpolate(V){const h=i.Dn[V],y=3*this.get3dOffsetFromEdgeInfo(h)+h.e,p=this.verticesOnEdges[y];if(p>0)return p-1;const v=this.scalarField,m=this.scalarFieldGet,g=i.WH[V],f=g.a,u=g.b,l=f.i+this.i,A=f.j+this.j,c=f.k+this.k,D=u.i+this.i,F=u.j+this.j,a=u.k+this.k,B=m(v,l,A,c),O=m(v,D,F,a),k=(this.isoLevel-B)/(B-O);if(this.idField){const K=this.idFieldGet(this.idField,l,A,c),o=this.idFieldGet(this.idField,D,F,a);let s=k<.5?K:o;if(s===-1&&(s=k<.5?o:K),s===-2)return-1;this.builder.addGroup(s)}else this.builder.addGroup(0);const H=this.builder.addVertex(l+k*(l-D),A+k*(A-F),c+k*(c-a));this.verticesOnEdges[y]=H+1;const I=m(v,Math.max(0,l-1),A,c)-m(v,Math.min(this.nX-1,l+1),A,c),L=m(v,l,Math.max(0,A-1),c)-m(v,l,Math.min(this.nY-1,A+1),c),Q=m(v,l,A,Math.max(0,c-1))-m(v,l,A,Math.min(this.nZ-1,c+1)),S=m(v,Math.max(0,D-1),F,a)-m(v,Math.min(this.nX-1,D+1),F,a),W=m(v,D,Math.max(0,F-1),a)-m(v,D,Math.min(this.nY-1,F+1),a),X=m(v,D,F,Math.max(0,a-1))-m(v,D,F,Math.min(this.nZ-1,a+1)),w=I+k*(I-S),Z=L+k*(L-W),R=Q+k*(Q-X);return this.isoLevel>=0?this.builder.addNormal(w,Z,R):this.builder.addNormal(-w,-Z,-R),H}constructor(V,h){this.builder=V,this.vertList=[0,0,0,0,0,0,0,0,0,0,0,0],this.i=0,this.j=0,this.k=0;const y=h.scalarField.space.dimensions;this.nX=y[0],this.nY=y[1],this.nZ=y[2],this.isoLevel=h.isoLevel,this.scalarFieldGet=h.scalarField.space.get,this.scalarField=h.scalarField.data,h.idField&&(this.idField=h.idField.data,this.idFieldGet=h.idField.space.get),this.verticesOnEdges=new Int32Array(3*this.nX*this.nY*2)}get(V,h,y){return this.scalarFieldGet(this.scalarField,V,h,y)}processCell(V,h,y,p){let v=0;if(this.get(V,h,y)<this.isoLevel&&(v|=1),this.get(V+1,h,y)<this.isoLevel&&(v|=2),this.get(V+1,h+1,y)<this.isoLevel&&(v|=4),this.get(V,h+1,y)<this.isoLevel&&(v|=8),this.get(V,h,y+1)<this.isoLevel&&(v|=16),this.get(V+1,h,y+1)<this.isoLevel&&(v|=32),this.get(V+1,h+1,y+1)<this.isoLevel&&(v|=64),this.get(V,h+1,y+1)<this.isoLevel&&(v|=128),v===0||v===255)return;this.i=V,this.j=h,this.k=y;const m=i.IT[v];(m&1)>0&&(this.vertList[0]=this.interpolate(0)),(m&2)>0&&(this.vertList[1]=this.interpolate(1)),(m&4)>0&&(this.vertList[2]=this.interpolate(2)),(m&8)>0&&(this.vertList[3]=this.interpolate(3)),(m&16)>0&&(this.vertList[4]=this.interpolate(4)),(m&32)>0&&(this.vertList[5]=this.interpolate(5)),(m&64)>0&&(this.vertList[6]=this.interpolate(6)),(m&128)>0&&(this.vertList[7]=this.interpolate(7)),(m&256)>0&&(this.vertList[8]=this.interpolate(8)),(m&512)>0&&(this.vertList[9]=this.interpolate(9)),(m&1024)>0&&(this.vertList[10]=this.interpolate(10)),(m&2048)>0&&(this.vertList[11]=this.interpolate(11));const g=i.sE[v];for(let f=0;f<g.length;f+=3){const u=g[f],l=g[f+1],A=g[f+2];this.isoLevel>=0?this.builder.addTriangle(this.vertList,u,l,A,p):this.builder.addTriangle(this.vertList,A,l,u,p)}}}}),42858:((De,ue,r)=>{r.d(ue,{e:()=>e});const e=`
precision highp float;
precision highp sampler2D;

uniform vec2 uTexSizeInv;
uniform sampler2D tEdgeTexture;
uniform vec3 uHighlightEdgeColor;
uniform vec3 uSelectEdgeColor;
uniform float uHighlightEdgeStrength;
uniform float uSelectEdgeStrength;
uniform float uGhostEdgeStrength;
uniform float uInnerEdgeFactor;

void main() {
    vec2 coords = gl_FragCoord.xy * uTexSizeInv;
    vec4 edgeValue = texture2D(tEdgeTexture, coords);
    if (edgeValue.a > 0.0) {
        vec3 edgeColor = edgeValue.b == 1.0 ? uHighlightEdgeColor : uSelectEdgeColor;
        gl_FragColor.rgb = edgeValue.g > 0.0 ? edgeColor : edgeColor * uInnerEdgeFactor;
        gl_FragColor.a = (edgeValue.r == 1.0 ? uGhostEdgeStrength : 1.0) * edgeValue.a;
        float edgeStrength = edgeValue.b == 1.0 ? uHighlightEdgeStrength : uSelectEdgeStrength;
        gl_FragColor.a *= edgeStrength;
    } else {
        gl_FragColor = vec4(0.0);
    }
}
`}),43435:((De,ue,r)=>{r.d(ue,{NM:()=>T,Pi:()=>y,a5:()=>t,kB:()=>m});var e=r(78589),i=r(66675);function T(g,f){switch(f){case"b":case"b[]":return g.BOOL;case"f":case"f[]":return g.FLOAT;case"i":case"i[]":return g.INT;case"v2":case"v2[]":return g.FLOAT_VEC2;case"v3":case"v3[]":return g.FLOAT_VEC3;case"v4":case"v4[]":return g.FLOAT_VEC4;case"q":case"q[]":return g.FLOAT_VEC4;case"iv2":case"iv2[]":return g.INT_VEC2;case"iv3":case"iv3[]":return g.INT_VEC3;case"iv4":case"iv4[]":return g.INT_VEC4;case"m3":case"m3[]":return g.FLOAT_MAT3;case"m4":case"m4[]":return g.FLOAT_MAT4;default:console.error(`unknown uniform kind '${f}'`)}}function t(g){return g.endsWith("[]")}function M(g,f,u){g.uniform1f(f,u)}function d(g,f,u){g.uniform1fv(f,u)}function _(g,f,u){g.uniform1i(f,u)}function x(g,f,u){g.uniform1iv(f,u)}function C(g,f,u){g.uniform2fv(f,u)}function j(g,f,u){g.uniform3fv(f,u)}function E(g,f,u){g.uniform4fv(f,u)}function G(g,f,u){g.uniform2iv(f,u)}function z(g,f,u){g.uniform3iv(f,u)}function P(g,f,u){g.uniform4iv(f,u)}function b(g,f,u){g.uniformMatrix3fv(f,!1,u)}function V(g,f,u){g.uniformMatrix4fv(f,!1,u)}function h(g){switch(g){case"f":return M;case"f[]":return d;case"i":case"t":case"b":return _;case"i[]":case"t[]":case"b[]":return x;case"v2":case"v2[]":return C;case"v3":case"v3[]":return j;case"v4":case"v4[]":return E;case"q":case"q[]":return E;case"iv2":case"iv2[]":return G;case"iv3":case"iv3[]":return z;case"iv4":case"iv4[]":return P;case"m3":case"m3[]":return b;case"m4":case"m4[]":return V}}function y(g){const f={};return Object.keys(g).forEach(u=>{const l=g[u];l.type==="uniform"?f[u]=h(l.kind):l.type==="texture"&&(f[u]=h("t"))}),f}function p(g){switch(g){case"f":return"float";case"i":return"int";case"t":return"sampler2D";case"b":return"bool";case"v2":return"vec2";case"v3":return"vec3";case"v4":return"vec4";case"q":return"vec4";case"m3":return"mat3";case"m4":return"mat4"}throw new Error(`${g} has no primitive GLSL type.`)}function v(g){switch(g){case"f":case"i":case"b":return!0;default:return!1}}function m(g){const f={};return Object.keys(g).forEach(u=>{f[u]=e.IQ.create((0,i.Go)(g[u].ref.value))}),f}}),44059:((De,ue,r)=>{r.d(ue,{nZ:()=>_,pS:()=>d});var e=r(1209),i=r(11811),T=r(3060),t=r(7456);const M={};function d(z){const P=JSON.stringify(z);return M[P]===void 0&&(M[P]=new x(z)),M[P]}const _={fontFamily:e.t.Select("sans-serif",[["sans-serif","Sans Serif"],["monospace","Monospace"],["serif","Serif"],["cursive","Cursive"]]),fontQuality:e.t.Select(3,[[0,"lower"],[1,"low"],[2,"medium"],[3,"high"],[4,"higher"]]),fontStyle:e.t.Select("normal",[["normal","Normal"],["italic","Italic"],["oblique","Oblique"]]),fontVariant:e.t.Select("normal",[["normal","Normal"],["small-caps","Small Caps"]]),fontWeight:e.t.Select("normal",[["normal","Normal"],["bold","Bold"]])};class x{constructor(P={}){this.mapped={},this.scratchW=0,this.scratchH=0,this.currentX=0,this.currentY=0,this.cutoff=.5;const b={...e.t.getDefaultValues(_),...P};this.props=b;const V=64*(b.fontQuality+1);this.buffer=V/8,this.radius=V/3,this.lineHeight=Math.round(V+2*this.buffer+this.radius),this.maxWidth=Math.round(this.lineHeight*.75),this.texture=(0,T.xg)(350*this.lineHeight*this.maxWidth,1,Uint8Array),this.scratchContext=G(this.maxWidth,this.lineHeight,{willReadFrequently:!0}),this.scratchContext.font=`${b.fontStyle} ${b.fontVariant} ${b.fontWeight} ${V}px ${b.fontFamily}`,this.scratchContext.fillStyle="black",this.scratchContext.textBaseline="middle",this.scratchData=new Uint8Array(this.lineHeight*this.maxWidth),this.gridOuter=new Float64Array(this.lineHeight*this.maxWidth),this.gridInner=new Float64Array(this.lineHeight*this.maxWidth),this.f=new Float64Array(Math.max(this.lineHeight,this.maxWidth)),this.d=new Float64Array(Math.max(this.lineHeight,this.maxWidth)),this.z=new Float64Array(Math.max(this.lineHeight,this.maxWidth)+1),this.v=new Int16Array(Math.max(this.lineHeight,this.maxWidth)),this.middle=Math.ceil(this.lineHeight/2),this.placeholder=this.get("\uFFFD")}get(P){if(this.mapped[P]===void 0){this.draw(P);const{array:b,width:V,height:h}=this.texture,y=this.scratchData;if(this.currentX+this.scratchW>V&&(this.currentX=0,this.currentY+=this.scratchH),this.currentY+this.scratchH>h)return console.warn("canvas to small"),this.placeholder;this.mapped[P]={x:this.currentX,y:this.currentY,w:this.scratchW,h:this.scratchH,nw:this.scratchW/this.lineHeight,nh:this.scratchH/this.lineHeight};for(let p=0;p<this.scratchH;++p)for(let v=0;v<this.scratchW;++v)b[V*(this.currentY+p)+this.currentX+v]=y[p*this.scratchW+v];this.currentX+=this.scratchW}return this.mapped[P]}draw(P){const b=this.lineHeight,V=this.scratchContext,h=this.scratchData,y=V.measureText(P),p=Math.min(this.maxWidth,Math.ceil(y.width+2*this.buffer)),v=p*b;V.clearRect(0,0,p,b),V.fillText(P,this.buffer,this.middle);const m=V.getImageData(0,0,p,b);for(let g=0;g<v;g++){const f=m.data[g*4+3]/255;this.gridOuter[g]=f===1?0:f===0?Number.MAX_SAFE_INTEGER:Math.pow(Math.max(0,.5-f),2),this.gridInner[g]=f===1?Number.MAX_SAFE_INTEGER:f===0?0:Math.pow(Math.max(0,f-.5),2)}(0,i.a)(this.gridOuter,p,b,this.f,this.d,this.v,this.z),(0,i.a)(this.gridInner,p,b,this.f,this.d,this.v,this.z);for(let g=0;g<v;g++){const f=this.gridOuter[g]-this.gridInner[g];h[g]=Math.max(0,Math.min(255,Math.round(255-255*(f/this.radius+this.cutoff))))}this.scratchW=p,this.scratchH=b}}let C;function j(){if(!C)throw new Error("When running in Node.js and wanting to use Canvas API, call mol-util/data-source's setCanvasModule function first and pass imported `canvas` module to it.");return C}function E(z){C=z}function G(z,P,b){if(t.K)return j().createCanvas(z,P).getContext("2d",b);{const V=document.createElement("canvas");return V.width=z,V.height=P,V.getContext("2d",b)}}}),44512:((De,ue,r)=>{r.d(ue,{v3:()=>_,yx:()=>C});var e=r(78589),i=r(35427),T=r(3060),t=r(89448),M=r(69314),d=r(14299);function _(v,m,g,f){switch(M.V.getGranularity(v,g.granularity)){case"uniform":return z(v,g.size,f);case"instance":return b(v,g.size,f);case"group":return V(v,g.size,f);case"groupInstance":return h(v,g.size,f);case"vertex":return y(m,g.size,f);case"vertexInstance":return p(m,g.size,f)}}const x=100;function C(v){switch(v.dSizeType.ref.value){case"uniform":return v.uSize.ref.value;case"instance":case"group":case"groupInstance":case"vertex":case"vertexInstance":let g=0;const f=v.tSize.ref.value.array;for(let u=0,l=f.length;u<l;u+=3){const A=(0,d.OK)(f[u],f[u+1],f[u+2]);g<A&&(g=A)}return g/x}}const j={array:new Uint8Array(3),width:1,height:1};function E(){return{tSize:e.IQ.create(j),uSizeTexDim:e.IQ.create(i.ZY.create(1,1))}}function G(v,m){return m?(e.IQ.update(m.uSize,v),e.IQ.updateIfChanged(m.dSizeType,"uniform"),m):{uSize:e.IQ.create(v),...E(),dSizeType:e.IQ.create("uniform")}}function z(v,m,g){v.reset();const f=v.hasNext?v.move().location:t.LU;return G(m(f),g)}function P(v,m,g){return g?(e.IQ.update(g.tSize,v),e.IQ.update(g.uSizeTexDim,i.ZY.create(v.width,v.height)),e.IQ.updateIfChanged(g.dSizeType,m),g):{uSize:e.IQ.create(0),tSize:e.IQ.create(v),uSizeTexDim:e.IQ.create(i.ZY.create(v.width,v.height)),dSizeType:e.IQ.create(m)}}function b(v,m,g){const{instanceCount:f}=v,u=(0,T.xg)(Math.max(1,f),3,Uint8Array,g&&g.tSize.ref.value.array);for(v.reset();v.hasNext&&!v.isNextNewInstance;){const l=v.move();(0,d.Gu)(m(l.location)*x,u.array,l.instanceIndex*3),v.skipInstance()}return P(u,"instance",g)}function V(v,m,g){const{groupCount:f}=v,u=(0,T.xg)(Math.max(1,f),3,Uint8Array,g&&g.tSize.ref.value.array);for(v.reset();v.hasNext&&!v.isNextNewInstance;){const l=v.move();(0,d.Gu)(m(l.location)*x,u.array,l.groupIndex*3)}return P(u,"group",g)}function h(v,m,g){const{groupCount:f,instanceCount:u}=v,l=u*f,A=(0,T.xg)(Math.max(1,l),3,Uint8Array,g&&g.tSize.ref.value.array);for(v.reset();v.hasNext;){const c=v.move();(0,d.Gu)(m(c.location)*x,A.array,c.index*3)}return P(A,"groupInstance",g)}function y(v,m,g){const{groupCount:f}=v,u=(0,T.xg)(Math.max(1,f),3,Uint8Array,g&&g.tSize.ref.value.array);for(v.reset();v.hasNext;){const l=v.move();(0,d.Gu)(m(l.location)*x,u.array,l.index*3)}return P(u,"vertex",g)}function p(v,m,g){const{groupCount:f,instanceCount:u}=v,l=u*f,A=(0,T.xg)(Math.max(1,l),3,Uint8Array,g&&g.tSize.ref.value.array);for(v.reset();v.hasNext;){const c=v.move();(0,d.Gu)(m(c.location)*x,A.array,c.index*3)}return P(A,"vertexInstance",g)}}),45739:((De,ue,r)=>{r.d(ue,{AA:()=>b,TL:()=>d,lm:()=>_,pi:()=>M,xL:()=>z});var e=r(35427),i=r(7305);function T(V,h){for(let y=0,p=h*3;y<p;y+=3){const v=V[y],m=V[y+1],g=V[y+2],f=1/Math.sqrt(v*v+m*m+g*g);V[y]=v*f,V[y+1]=m*f,V[y+2]=g*f}return V}const t=(0,e.eB)();function M(V,h,y,p){for(let v=0,m=p*3;v<m;v+=3)e.eB.fromArray(t,h,y+v),e.eB.transformMat4(t,t,V),e.eB.toArray(t,h,y+v)}function d(V,h,y,p){for(let v=0,m=p*3;v<m;v+=3)e.eB.fromArray(t,h,y+v),e.eB.transformMat3(t,t,V),e.eB.toArray(t,h,y+v)}function _(V,h){for(let y=0,p=V.length;y<p;y+=3)e.eB.fromArray(t,V,y),e.eB.normalize(t,t),e.eB.scale(t,t,h),e.eB.toArray(t,V,y)}const x=(0,e.eB)(),C=(0,e.eB)(),j=(0,e.eB)(),E=(0,e.eB)(),G=(0,e.eB)();function z(V,h,y,p,v){for(let m=0,g=v*3;m<g;m+=3){const f=h[m]*3,u=h[m+1]*3,l=h[m+2]*3;e.eB.fromArray(x,V,f),e.eB.fromArray(C,V,u),e.eB.fromArray(j,V,l),e.eB.sub(E,j,C),e.eB.sub(G,x,C),e.eB.cross(E,E,G),y[f]+=E[0],y[f+1]+=E[1],y[f+2]+=E[2],y[u]+=E[0],y[u+1]+=E[1],y[u+2]+=E[2],y[l]+=E[0],y[l+1]+=E[1],y[l+2]+=E[2]}return T(y,p)}function P(V,h,y){for(let p=0,v=y*3;p<v;p+=9)Vec3.fromArray(x,V,p),Vec3.fromArray(C,V,p+3),Vec3.fromArray(j,V,p+6),Vec3.sub(E,j,C),Vec3.sub(G,x,C),Vec3.cross(E,E,G),h[p]=E[0],h[p+1]=E[1],h[p+2]=E[2],h[p+3]=E[0],h[p+4]=E[1],h[p+5]=E[2],h[p+6]=E[0],h[p+7]=E[1],h[p+8]=E[2];return T(h,y)}function b(V,h,y=1){const p=(0,i._M)(V),v=new Int32Array(p+2),m=new Int32Array(h),g=new Int32Array(h);for(let l=0,A=h*y;l<A;l+=y)++g[V[l]];let f=0;for(let l=0;l<h;l++)v[l]=f,f+=g[l];v[h]=f;const u=new Int32Array(f);for(let l=0,A=h*y;l<A;l+=y){const c=V[l],D=v[c]+m[c];u[D]=l,++m[c]}return{indices:u,offsets:v}}}),46969:((De,ue,r)=>{r.d(ue,{E:()=>e});const e=`
precision mediump float;
precision mediump samplerCube;
precision mediump sampler2D;

#if defined(dVariant_skybox)
    uniform samplerCube tSkybox;
    uniform mat4 uViewDirectionProjectionInverse;
    uniform float uBlur;
    uniform float uOpacity;
    uniform float uSaturation;
    uniform float uLightness;
    uniform mat3 uRotation;
#elif defined(dVariant_image)
    uniform sampler2D tImage;
    uniform vec2 uImageScale;
    uniform vec2 uImageOffset;
    uniform float uBlur;
    uniform float uOpacity;
    uniform float uSaturation;
    uniform float uLightness;
#elif defined(dVariant_horizontalGradient) || defined(dVariant_radialGradient)
    uniform vec3 uGradientColorA;
    uniform vec3 uGradientColorB;
    uniform float uGradientRatio;
#endif

uniform vec2 uTexSize;
uniform vec4 uViewport;
uniform bool uViewportAdjusted;
varying vec4 vPosition;

// TODO: add as general pp option to remove banding?
// Iestyn's RGB dither from http://alex.vlachos.com/graphics/Alex_Vlachos_Advanced_VR_Rendering_GDC2015.pdf
vec3 ScreenSpaceDither(vec2 vScreenPos) {
    vec3 vDither = vec3(dot(vec2(171.0, 231.0), vScreenPos.xy));
    vDither.rgb = fract(vDither.rgb / vec3(103.0, 71.0, 97.0));
    return vDither.rgb / 255.0;
}

vec3 saturateColor(vec3 c, float amount) {
    // https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
    const vec3 W = vec3(0.2125, 0.7154, 0.0721);
    vec3 intensity = vec3(dot(c, W));
    return mix(intensity, c, 1.0 + amount);
}

vec3 lightenColor(vec3 c, float amount) {
    return c + amount;
}

void main() {
    #if defined(dVariant_skybox)
        vec4 t = uViewDirectionProjectionInverse * vPosition;
        #ifdef enabledShaderTextureLod
            gl_FragColor = textureCubeLodEXT(tSkybox, uRotation * normalize(t.xyz / t.w), uBlur * 8.0);
        #else
            gl_FragColor = textureCube(tSkybox, uRotation * normalize(t.xyz / t.w));
        #endif
        gl_FragColor.a = uOpacity;
        gl_FragColor.rgb = lightenColor(saturateColor(gl_FragColor.rgb, uSaturation), uLightness);
    #elif defined(dVariant_image)
        vec2 coords;
        if (uViewportAdjusted) {
            coords = ((gl_FragCoord.xy - uViewport.xy) * (uTexSize / uViewport.zw) / uImageScale) + uImageOffset;
        } else {
            coords = (gl_FragCoord.xy / uImageScale) + uImageOffset;
        }
        #ifdef enabledShaderTextureLod
            gl_FragColor = texture2DLodEXT(tImage, vec2(coords.x, 1.0 - coords.y), uBlur * 8.0);
        #else
            gl_FragColor = texture2D(tImage, vec2(coords.x, 1.0 - coords.y));
        #endif
        gl_FragColor.a = uOpacity;
        gl_FragColor.rgb = lightenColor(saturateColor(gl_FragColor.rgb, uSaturation), uLightness);
    #elif defined(dVariant_horizontalGradient)
        float d;
        if (uViewportAdjusted) {
            d = ((gl_FragCoord.y - uViewport.y) * (uTexSize.y / uViewport.w) / uTexSize.y) + 1.0 - (uGradientRatio * 2.0);
        } else {
            d = (gl_FragCoord.y / uTexSize.y) + 1.0 - (uGradientRatio * 2.0);
        }
        gl_FragColor = vec4(mix(uGradientColorB, uGradientColorA, clamp(d, 0.0, 1.0)), 1.0);
        gl_FragColor.rgb += ScreenSpaceDither(gl_FragCoord.xy);
    #elif defined(dVariant_radialGradient)
        float d;
        if (uViewportAdjusted) {
            d = distance(vec2(0.5), (gl_FragCoord.xy - uViewport.xy) * (uTexSize / uViewport.zw) / uTexSize) + uGradientRatio - 0.5;
        } else {
            d = distance(vec2(0.5), gl_FragCoord.xy / uTexSize) + uGradientRatio - 0.5;
        }
        gl_FragColor = vec4(mix(uGradientColorB, uGradientColorA, 1.0 - clamp(d, 0.0, 1.0)), 1.0);
        gl_FragColor.rgb += ScreenSpaceDither(gl_FragCoord.xy);
    #endif
}
`}),49035:((De,ue,r)=>{r.d(ue,{v:()=>m});var e=r(78589),i=r(1209),T=r(36388),t=r(35292),M=r(85777),d=r(3060),_=r(72562),x=r(44512),C=r(28423),j=r(37087),E=r(89025),G=r(68947),z=r(45739),P=r(8497),b=r(35427),V=r(56143),h=r(61978),y=r(60860),p=r(13046),v=r(26822),m;(function(g){function f(w,Z,R,K){return K?c(w,Z,R,K):A(w,Z,R)}g.create=f;function u(w){const Z=w?w.centerBuffer.ref.value:new Float32Array(0),R=w?w.groupBuffer.ref.value:new Float32Array(0);return f(Z,R,0,w)}g.createEmpty=u;function l(w){return(0,G.TI)([w.sphereCount,w.centerBuffer.ref.version,w.groupBuffer.ref.version])}function A(w,Z,R){const K=(0,_.f8)();let o,s=-1,se=-1;const ce=e.IQ.create((0,d.xg)(1,4,Float32Array)),$=e.IQ.create(b.ZY.create(0,0)),U=e.IQ.create([]),q=e.IQ.create(0),ee={kind:"spheres",sphereCount:R,centerBuffer:e.IQ.create(w),groupBuffer:e.IQ.create(Z),get boundingSphere(){const ae=l(ee);if(ae!==s){const J=(0,d.sL)(ee.centerBuffer.ref.value,ee.sphereCount,1);_.f8.copy(K,J),s=ae}return K},get groupMapping(){return ee.groupBuffer.ref.version!==se&&(o=(0,z.AA)(ee.groupBuffer.ref.value,ee.sphereCount),se=ee.groupBuffer.ref.version),o},setBoundingSphere(ae){_.f8.copy(K,ae),s=l(ee)},hasBoundingSphere(){return s===l(ee)},shaderData:{positionGroup:ce,texDim:$,lodLevels:U,sizeFactor:q,update(ae){var J,oe;const Y=(J=ae?.lodLevels)!==null&&J!==void 0?J:B(U.ref.value),ie=(oe=ae?.sizeFactor)!==null&&oe!==void 0?oe:q.ref.value,n=k(Y,ie),N=(0,d.xg)(ee.sphereCount,4,Float32Array,ce.ref.value.array),re=D(N,ee.centerBuffer.ref.value,ee.groupBuffer.ref.value,ee.sphereCount,n),le=re?a(Y,ie,re,ee.sphereCount):[];e.IQ.update(ce,N),e.IQ.update($,b.ZY.set($.ref.value,N.width,N.height)),e.IQ.update(U,le),e.IQ.update(q,ie)}}};return ee.shaderData.update(),ee}function c(w,Z,R,K){return K.sphereCount=R,e.IQ.update(K.centerBuffer,w),e.IQ.update(K.groupBuffer,Z),K.shaderData.update(),K}function D(w,Z,R,K,o){const{array:s}=w;if(o.length===0){for(let $=0;$<K;++$)s[$*4+0]=Z[$*3+0],s[$*4+1]=Z[$*3+1],s[$*4+2]=Z[$*3+2],s[$*4+3]=R[$];return}const se=[0];let ce=0;for(let $=0,U=o.length;$<U;++$){const q=o[$];for(let ee=0;ee<K;++ee){let ae=!1;for(let J=0;J<$;++J)if(ee%o[J]===0){ae=!0;break}!ae&&ee%q===0&&(s[ce*4+0]=Z[ee*3+0],s[ce*4+1]=Z[ee*3+1],s[ce*4+2]=Z[ee*3+2],s[ce*4+3]=R[ee],ce+=1)}se.push(ce*6)}return se}function F(w,Z){if(w.length!==Z.length)return!1;for(let R=0,K=w.length;R<K;++R)if(w[R].maxDistance!==Z[R].maxDistance||w[R].minDistance!==Z[R].minDistance||w[R].overlap!==Z[R].overlap||w[R].stride!==Z[R].stride||w[R].scaleBias!==Z[R].scaleBias)return!1;return!0}function a(w,Z,R,K){return w.map((o,s)=>{const se=O(o,Z);return[o.minDistance,o.maxDistance,o.overlap,R[R.length-1-s],Math.pow(Math.min(K,se),1/o.scaleBias),o.stride,o.scaleBias]})}function B(w){return w.map(Z=>({minDistance:Z[0],maxDistance:Z[1],overlap:Z[2],stride:Z[5],scaleBias:Z[6]}))}function O(w,Z){return Math.max(1,Math.round(w.stride/Math.pow(Z,w.scaleBias)))}function k(w,Z){return w.map(R=>O(R,Z)).reverse()}g.LodLevelsPresets={performance:[{minDistance:1,maxDistance:300,overlap:0,stride:1,scaleBias:1},{minDistance:300,maxDistance:2e3,overlap:0,stride:40,scaleBias:3},{minDistance:2e3,maxDistance:6e3,overlap:0,stride:150,scaleBias:3},{minDistance:6e3,maxDistance:1e7,overlap:0,stride:300,scaleBias:2.5}],balanced:[{minDistance:1,maxDistance:500,overlap:0,stride:1,scaleBias:1},{minDistance:500,maxDistance:2e3,overlap:0,stride:15,scaleBias:3},{minDistance:2e3,maxDistance:6e3,overlap:0,stride:70,scaleBias:2.7},{minDistance:6e3,maxDistance:1e7,overlap:0,stride:200,scaleBias:2.5}],quality:[{minDistance:1,maxDistance:1e3,overlap:0,stride:1,scaleBias:1},{minDistance:1e3,maxDistance:4e3,overlap:0,stride:10,scaleBias:3},{minDistance:4e3,maxDistance:1e4,overlap:0,stride:50,scaleBias:2.7},{minDistance:1e4,maxDistance:1e7,overlap:0,stride:200,scaleBias:2.3}],ultra:[{minDistance:1,maxDistance:5e3,overlap:0,stride:1,scaleBias:1},{minDistance:5e3,maxDistance:1e4,overlap:0,stride:10,scaleBias:3},{minDistance:1e4,maxDistance:3e4,overlap:0,stride:50,scaleBias:2.5},{minDistance:3e4,maxDistance:1e7,overlap:0,stride:200,scaleBias:2}]},g.Params={...C.iy.Params,sizeFactor:i.t.Numeric(1,{min:0,max:10,step:.1}),doubleSided:i.t.Boolean(!1,C.iy.CustomQualityParamInfo),ignoreLight:i.t.Boolean(!1,C.iy.ShadingCategory),celShaded:i.t.Boolean(!1,C.iy.ShadingCategory),xrayShaded:i.t.Select(!1,[[!1,"Off"],[!0,"On"],["inverted","Inverted"]],C.iy.ShadingCategory),transparentBackfaces:i.t.Select("off",i.t.arrayToOptions(["off","on","opaque"]),C.iy.ShadingCategory),solidInterior:i.t.Boolean(!0,C.iy.ShadingCategory),clipPrimitive:i.t.Boolean(!1,{...C.iy.ShadingCategory,description:"Clip whole sphere instead of cutting it."}),approximate:i.t.Boolean(!1,{...C.iy.ShadingCategory,description:"Faster rendering, but has artifacts."}),alphaThickness:i.t.Numeric(0,{min:0,max:20,step:1},{...C.iy.ShadingCategory,description:"If not zero, adjusts alpha for radius."}),bumpFrequency:i.t.Numeric(0,{min:0,max:10,step:.1},C.iy.ShadingCategory),bumpAmplitude:i.t.Numeric(1,{min:0,max:5,step:.1},C.iy.ShadingCategory),interior:(0,p.ag)(),animation:(0,v.gL)(),lodLevels:i.t.ObjectList({minDistance:i.t.Numeric(0),maxDistance:i.t.Numeric(0),overlap:i.t.Numeric(0),stride:i.t.Numeric(0),scaleBias:i.t.Numeric(3,{min:.1,max:10,step:.1})},w=>`${w.stride}`,{...C.iy.CullingLodCategory,defaultValue:[],presets:Object.entries(g.LodLevelsPresets).map(([w,Z])=>[Z,w])})},g.Utils={Params:g.Params,createEmpty:u,createValues:I,createValuesSimple:L,updateValues:Q,updateBoundingSphere:S,createRenderableState:W,updateRenderableState:X,createPositionIterator:H};function H(w,Z){const R=w.sphereCount,K=Z.instanceCount.ref.value,o=(0,T.tu)(),s=o.position,se=w.centerBuffer.ref.value,ce=Z.aTransform.ref.value,$=(U,q)=>(q<0?b.eB.fromArray(s,se,U*3):b.eB.transformMat4Offset(s,se,ce,0,U*3,q*16),o);return(0,T.iQ)(R,K,1,$)}function I(w,Z,R,K,o){const{instanceCount:s,groupCount:se}=R,ce=H(w,Z),$=(0,t.D1)(R,ce,K.color),U=(0,x.v3)(R,ce,K.size),q=(0,C.Y3)(o.instanceGranularity,se,s)?(0,M.Km)(s,"instance"):(0,M.Km)(s*se,"groupInstance"),ee=(0,j.WG)(),ae=(0,E.MD)(),J=(0,h.JS)(),oe=(0,V.IB)(),Y=(0,P.EN)(),ie=(0,y.RV)(),n={drawCount:w.sphereCount*2*3,vertexCount:w.sphereCount*6,groupCount:se,instanceCount:s},N=w.boundingSphere.radius?(0,x.yx)(U)*o.sizeFactor:0,re=_.f8.expand((0,_.f8)(),w.boundingSphere,N),le=(0,d.Ax)(re,Z.aTransform.ref.value,s,0);return w.shaderData.update({lodLevels:o.lodLevels,sizeFactor:o.sizeFactor}),{dGeometryType:e.IQ.create("spheres"),uTexDim:w.shaderData.texDim,tPositionGroup:w.shaderData.positionGroup,boundingSphere:e.IQ.create(le),invariantBoundingSphere:e.IQ.create(re),uInvariantBoundingSphere:e.IQ.create(b.Zb.ofSphere(re)),...$,...U,...q,...ee,...ae,...J,...oe,...Y,...ie,...Z,padding:e.IQ.create(N),...C.iy.createValues(o,n),uSizeFactor:w.shaderData.sizeFactor,uDoubleSided:e.IQ.create(o.doubleSided),dIgnoreLight:e.IQ.create(o.ignoreLight),dCelShaded:e.IQ.create(o.celShaded),dXrayShaded:e.IQ.create(o.xrayShaded==="inverted"?"inverted":o.xrayShaded===!0?"on":"off"),dTransparentBackfaces:e.IQ.create(o.transparentBackfaces),dSolidInterior:e.IQ.create(o.solidInterior),dClipPrimitive:e.IQ.create(o.clipPrimitive),dApproximate:e.IQ.create(o.approximate),uAlphaThickness:e.IQ.create(o.alphaThickness),uBumpFrequency:e.IQ.create(o.bumpFrequency),uBumpAmplitude:e.IQ.create(o.bumpAmplitude),lodLevels:w.shaderData.lodLevels,centerBuffer:w.centerBuffer,groupBuffer:w.groupBuffer,...(0,p.J9)(o.interior),...(0,v.xN)(o.animation)}}function L(w,Z,R,K,o){const s=C.iy.createSimple(R,K,o),se={...i.t.getDefaultValues(g.Params),...Z};return I(w,s.transform,s.locationIterator,s.theme,se)}function Q(w,Z){const R=w.uSizeFactor.ref.value;C.iy.updateValues(w,Z),e.IQ.updateIfChanged(w.uSizeFactor,Z.sizeFactor),e.IQ.updateIfChanged(w.uDoubleSided,Z.doubleSided),e.IQ.updateIfChanged(w.dIgnoreLight,Z.ignoreLight),e.IQ.updateIfChanged(w.dCelShaded,Z.celShaded),e.IQ.updateIfChanged(w.dXrayShaded,Z.xrayShaded==="inverted"?"inverted":Z.xrayShaded===!0?"on":"off"),e.IQ.updateIfChanged(w.dTransparentBackfaces,Z.transparentBackfaces),e.IQ.updateIfChanged(w.dSolidInterior,Z.solidInterior),e.IQ.updateIfChanged(w.dClipPrimitive,Z.clipPrimitive),e.IQ.updateIfChanged(w.dApproximate,Z.approximate),e.IQ.updateIfChanged(w.uAlphaThickness,Z.alphaThickness),e.IQ.updateIfChanged(w.uBumpFrequency,Z.bumpFrequency),e.IQ.updateIfChanged(w.uBumpAmplitude,Z.bumpAmplitude),(0,p.Gn)(w,Z.interior),(0,v.am)(w,Z.animation);const K=B(w.lodLevels.ref.value);if(!F(Z.lodLevels,K)||Z.sizeFactor!==R){const o=w.uVertexCount.ref.value/6,s=k(Z.lodLevels,Z.sizeFactor),se=D(w.tPositionGroup.ref.value,w.centerBuffer.ref.value,w.groupBuffer.ref.value,o,s),ce=se?a(Z.lodLevels,Z.sizeFactor,se,o):[];e.IQ.update(w.tPositionGroup,w.tPositionGroup.ref.value),e.IQ.update(w.lodLevels,ce)}}function S(w,Z){const R=Z.boundingSphere.radius?(0,x.yx)(w)*w.uSizeFactor.ref.value:0,K=_.f8.expand((0,_.f8)(),Z.boundingSphere,R),o=(0,d.Ax)(K,w.aTransform.ref.value,w.instanceCount.ref.value,0);_.f8.equals(o,w.boundingSphere.ref.value)||e.IQ.update(w.boundingSphere,o),_.f8.equals(K,w.invariantBoundingSphere.ref.value)||(e.IQ.update(w.invariantBoundingSphere,K),e.IQ.update(w.uInvariantBoundingSphere,b.Zb.fromSphere(w.uInvariantBoundingSphere.ref.value,K))),e.IQ.update(w.padding,R)}function W(w){const Z=C.iy.createRenderableState(w);return X(Z,w),Z}function X(w,Z){C.iy.updateRenderableState(w,Z),w.opaque=w.opaque&&!Z.xrayShaded,w.writeDepth=w.opaque}})(m||(m={}))}),52224:((De,ue,r)=>{r.d(ue,{Y:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tColor;
uniform vec2 uTexSizeInv;

varying vec2 vUv;
varying vec4 vOffset[3];

vec4 SMAAColorEdgeDetectionPS(vec2 texcoord, vec4 offset[3], sampler2D colorTex) {
    vec2 threshold = vec2(dEdgeThreshold, dEdgeThreshold);

    // Calculate color deltas:
    vec4 delta;
    vec3 C = texture2D(colorTex, texcoord).rgb;

    vec3 Cleft = texture2D(colorTex, offset[0].xy).rgb;
    vec3 t = abs(C - Cleft);
    delta.x = max(max(t.r, t.g), t.b);

    vec3 Ctop = texture2D(colorTex, offset[0].zw).rgb;
    t = abs(C - Ctop);
    delta.y = max(max(t.r, t.g), t.b);

    // We do the usual threshold:
    vec2 edges = step(threshold, delta.xy);

    // Then discard if there is no edge:
    if (dot(edges, vec2(1.0, 1.0 )) == 0.0)
        discard;

    // Calculate right and bottom deltas:
    vec3 Cright = texture2D(colorTex, offset[1].xy).rgb;
    t = abs( C - Cright );
    delta.z = max(max(t.r, t.g), t.b);

    vec3 Cbottom  = texture2D(colorTex, offset[1].zw).rgb;
    t = abs(C - Cbottom);
    delta.w = max(max(t.r, t.g), t.b);

    // Calculate the maximum delta in the direct neighborhood:
    float maxDelta = max(max(max(delta.x, delta.y), delta.z), delta.w );

    // Calculate left-left and top-top deltas:
    vec3 Cleftleft  = texture2D(colorTex, offset[2].xy).rgb;
    t = abs( C - Cleftleft );
    delta.z = max(max(t.r, t.g), t.b);

    vec3 Ctoptop = texture2D(colorTex, offset[2].zw).rgb;
    t = abs(C - Ctoptop);
    delta.w = max(max(t.r, t.g), t.b);

    // Calculate the final maximum delta:
    maxDelta = max(max(maxDelta, delta.z), delta.w);

    // Local contrast adaptation in action:
    edges.xy *= step(0.5 * maxDelta, delta.xy);

    return vec4(edges, 0.0, 0.0);
}

void main() {
    gl_FragColor = SMAAColorEdgeDetectionPS(vUv, vOffset, tColor);
}
`}),53196:((De,ue,r)=>{r.d(ue,{E:()=>e});const e=`
precision highp float;

attribute vec3 aPosition;
attribute float aRadius;

varying vec3 vPosition;
varying float vRadiusSqInv;

#if defined(dCalcType_groupId)
    attribute float aGroup;
    varying float vGroup;
#endif

uniform vec3 uBboxSize;
uniform vec3 uBboxMin;
uniform float uResolution;

void main() {
    vRadiusSqInv = 1.0 / (aRadius * aRadius);
    #if defined(dCalcType_groupId)
        vGroup = aGroup;
    #endif
    gl_PointSize = ceil(((aRadius * 3.0) / uResolution) + uResolution);
    vPosition = (aPosition - uBboxMin) / uResolution;
    gl_Position = vec4(((aPosition - uBboxMin) / uBboxSize) * 2.0 - 1.0, 1.0);
}
`}),53825:((De,ue,r)=>{r.d(ue,{w:()=>e});const e=`
precision highp float;
precision highp sampler2D;

uniform sampler2D tColor;
uniform vec2 uTexSize;
uniform float uWeight;

void main() {
    vec2 coords = gl_FragCoord.xy / uTexSize;
    gl_FragColor = texture2D(tColor, coords) * uWeight;
}
`}),54270:((De,ue,r)=>{r.d(ue,{Dn:()=>x,IT:()=>C,WH:()=>_,my:()=>E,sE:()=>j});function e(G,z,P){return{i:G,j:z,k:P}}function i(G,z){return{a:G,b:z}}const T=null,t=null,M=null,d=[e(0,0,0),e(1,0,0),e(1,1,0),e(0,1,0),e(0,0,1),e(1,0,1),e(1,1,1),e(0,1,1)],_=[i(d[0],d[1]),i(d[1],d[2]),i(d[2],d[3]),i(d[3],d[0]),i(d[4],d[5]),i(d[5],d[6]),i(d[6],d[7]),i(d[7],d[4]),i(d[0],d[4]),i(d[1],d[5]),i(d[2],d[6]),i(d[3],d[7])],x=[{i:0,j:0,k:0,e:0},{i:1,j:0,k:0,e:1},{i:0,j:1,k:0,e:0},{i:0,j:0,k:0,e:1},{i:0,j:0,k:1,e:0},{i:1,j:0,k:1,e:1},{i:0,j:1,k:1,e:0},{i:0,j:0,k:1,e:1},{i:0,j:0,k:0,e:2},{i:1,j:0,k:0,e:2},{i:1,j:1,k:0,e:2},{i:0,j:1,k:0,e:2}],C=[0,265,515,778,1030,1295,1541,1804,2060,2309,2575,2822,3082,3331,3593,3840,400,153,915,666,1430,1183,1941,1692,2460,2197,2975,2710,3482,3219,3993,3728,560,825,51,314,1590,1855,1077,1340,2620,2869,2111,2358,3642,3891,3129,3376,928,681,419,170,1958,1711,1445,1196,2988,2725,2479,2214,4010,3747,3497,3232,1120,1385,1635,1898,102,367,613,876,3180,3429,3695,3942,2154,2403,2665,2912,1520,1273,2035,1786,502,255,1013,764,3580,3317,4095,3830,2554,2291,3065,2800,1616,1881,1107,1370,598,863,85,348,3676,3925,3167,3414,2650,2899,2137,2384,1984,1737,1475,1226,966,719,453,204,4044,3781,3535,3270,3018,2755,2505,2240,2240,2505,2755,3018,3270,3535,3781,4044,204,453,719,966,1226,1475,1737,1984,2384,2137,2899,2650,3414,3167,3925,3676,348,85,863,598,1370,1107,1881,1616,2800,3065,2291,2554,3830,4095,3317,3580,764,1013,255,502,1786,2035,1273,1520,2912,2665,2403,2154,3942,3695,3429,3180,876,613,367,102,1898,1635,1385,1120,3232,3497,3747,4010,2214,2479,2725,2988,1196,1445,1711,1958,170,419,681,928,3376,3129,3891,3642,2358,2111,2869,2620,1340,1077,1855,1590,314,51,825,560,3728,3993,3219,3482,2710,2975,2197,2460,1692,1941,1183,1430,666,915,153,400,3840,3593,3331,3082,2822,2575,2309,2060,1804,1541,1295,1030,778,515,265,0],j=[[],[0,8,3],[0,1,9],[1,8,3,9,8,1],[1,2,10],[0,8,3,1,2,10],[9,2,10,0,2,9],[2,8,3,2,10,8,10,9,8],[3,11,2],[0,11,2,8,11,0],[1,9,0,2,3,11],[1,11,2,1,9,11,9,8,11],[3,10,1,11,10,3],[0,10,1,0,8,10,8,11,10],[3,9,0,3,11,9,11,10,9],[9,8,10,10,8,11],[4,7,8],[4,3,0,7,3,4],[0,1,9,8,4,7],[4,1,9,4,7,1,7,3,1],[1,2,10,8,4,7],[3,4,7,3,0,4,1,2,10],[9,2,10,9,0,2,8,4,7],[2,10,9,2,9,7,2,7,3,7,9,4],[8,4,7,3,11,2],[11,4,7,11,2,4,2,0,4],[9,0,1,8,4,7,2,3,11],[4,7,11,9,4,11,9,11,2,9,2,1],[3,10,1,3,11,10,7,8,4],[1,11,10,1,4,11,1,0,4,7,11,4],[4,7,8,9,0,11,9,11,10,11,0,3],[4,7,11,4,11,9,9,11,10],[9,5,4],[9,5,4,0,8,3],[0,5,4,1,5,0],[8,5,4,8,3,5,3,1,5],[1,2,10,9,5,4],[3,0,8,1,2,10,4,9,5],[5,2,10,5,4,2,4,0,2],[2,10,5,3,2,5,3,5,4,3,4,8],[9,5,4,2,3,11],[0,11,2,0,8,11,4,9,5],[0,5,4,0,1,5,2,3,11],[2,1,5,2,5,8,2,8,11,4,8,5],[10,3,11,10,1,3,9,5,4],[4,9,5,0,8,1,8,10,1,8,11,10],[5,4,0,5,0,11,5,11,10,11,0,3],[5,4,8,5,8,10,10,8,11],[9,7,8,5,7,9],[9,3,0,9,5,3,5,7,3],[0,7,8,0,1,7,1,5,7],[1,5,3,3,5,7],[9,7,8,9,5,7,10,1,2],[10,1,2,9,5,0,5,3,0,5,7,3],[8,0,2,8,2,5,8,5,7,10,5,2],[2,10,5,2,5,3,3,5,7],[7,9,5,7,8,9,3,11,2],[9,5,7,9,7,2,9,2,0,2,7,11],[2,3,11,0,1,8,1,7,8,1,5,7],[11,2,1,11,1,7,7,1,5],[9,5,8,8,5,7,10,1,3,10,3,11],[5,7,0,5,0,9,7,11,0,1,0,10,11,10,0],[11,10,0,11,0,3,10,5,0,8,0,7,5,7,0],[11,10,5,7,11,5],[10,6,5],[0,8,3,5,10,6],[9,0,1,5,10,6],[1,8,3,1,9,8,5,10,6],[1,6,5,2,6,1],[1,6,5,1,2,6,3,0,8],[9,6,5,9,0,6,0,2,6],[5,9,8,5,8,2,5,2,6,3,2,8],[2,3,11,10,6,5],[11,0,8,11,2,0,10,6,5],[0,1,9,2,3,11,5,10,6],[5,10,6,1,9,2,9,11,2,9,8,11],[6,3,11,6,5,3,5,1,3],[0,8,11,0,11,5,0,5,1,5,11,6],[3,11,6,0,3,6,0,6,5,0,5,9],[6,5,9,6,9,11,11,9,8],[5,10,6,4,7,8],[4,3,0,4,7,3,6,5,10],[1,9,0,5,10,6,8,4,7],[10,6,5,1,9,7,1,7,3,7,9,4],[6,1,2,6,5,1,4,7,8],[1,2,5,5,2,6,3,0,4,3,4,7],[8,4,7,9,0,5,0,6,5,0,2,6],[7,3,9,7,9,4,3,2,9,5,9,6,2,6,9],[3,11,2,7,8,4,10,6,5],[5,10,6,4,7,2,4,2,0,2,7,11],[0,1,9,4,7,8,2,3,11,5,10,6],[9,2,1,9,11,2,9,4,11,7,11,4,5,10,6],[8,4,7,3,11,5,3,5,1,5,11,6],[5,1,11,5,11,6,1,0,11,7,11,4,0,4,11],[0,5,9,0,6,5,0,3,6,11,6,3,8,4,7],[6,5,9,6,9,11,4,7,9,7,11,9],[10,4,9,6,4,10],[4,10,6,4,9,10,0,8,3],[10,0,1,10,6,0,6,4,0],[8,3,1,8,1,6,8,6,4,6,1,10],[1,4,9,1,2,4,2,6,4],[3,0,8,1,2,9,2,4,9,2,6,4],[0,2,4,4,2,6],[8,3,2,8,2,4,4,2,6],[10,4,9,10,6,4,11,2,3],[0,8,2,2,8,11,4,9,10,4,10,6],[3,11,2,0,1,6,0,6,4,6,1,10],[6,4,1,6,1,10,4,8,1,2,1,11,8,11,1],[9,6,4,9,3,6,9,1,3,11,6,3],[8,11,1,8,1,0,11,6,1,9,1,4,6,4,1],[3,11,6,3,6,0,0,6,4],[6,4,8,11,6,8],[7,10,6,7,8,10,8,9,10],[0,7,3,0,10,7,0,9,10,6,7,10],[10,6,7,1,10,7,1,7,8,1,8,0],[10,6,7,10,7,1,1,7,3],[1,2,6,1,6,8,1,8,9,8,6,7],[2,6,9,2,9,1,6,7,9,0,9,3,7,3,9],[7,8,0,7,0,6,6,0,2],[7,3,2,6,7,2],[2,3,11,10,6,8,10,8,9,8,6,7],[2,0,7,2,7,11,0,9,7,6,7,10,9,10,7],[1,8,0,1,7,8,1,10,7,6,7,10,2,3,11],[11,2,1,11,1,7,10,6,1,6,7,1],[8,9,6,8,6,7,9,1,6,11,6,3,1,3,6],[0,9,1,11,6,7],[7,8,0,7,0,6,3,11,0,11,6,0],[7,11,6],[7,6,11],[3,0,8,11,7,6],[0,1,9,11,7,6],[8,1,9,8,3,1,11,7,6],[10,1,2,6,11,7],[1,2,10,3,0,8,6,11,7],[2,9,0,2,10,9,6,11,7],[6,11,7,2,10,3,10,8,3,10,9,8],[7,2,3,6,2,7],[7,0,8,7,6,0,6,2,0],[2,7,6,2,3,7,0,1,9],[1,6,2,1,8,6,1,9,8,8,7,6],[10,7,6,10,1,7,1,3,7],[10,7,6,1,7,10,1,8,7,1,0,8],[0,3,7,0,7,10,0,10,9,6,10,7],[7,6,10,7,10,8,8,10,9],[6,8,4,11,8,6],[3,6,11,3,0,6,0,4,6],[8,6,11,8,4,6,9,0,1],[9,4,6,9,6,3,9,3,1,11,3,6],[6,8,4,6,11,8,2,10,1],[1,2,10,3,0,11,0,6,11,0,4,6],[4,11,8,4,6,11,0,2,9,2,10,9],[10,9,3,10,3,2,9,4,3,11,3,6,4,6,3],[8,2,3,8,4,2,4,6,2],[0,4,2,4,6,2],[1,9,0,2,3,4,2,4,6,4,3,8],[1,9,4,1,4,2,2,4,6],[8,1,3,8,6,1,8,4,6,6,10,1],[10,1,0,10,0,6,6,0,4],[4,6,3,4,3,8,6,10,3,0,3,9,10,9,3],[10,9,4,6,10,4],[4,9,5,7,6,11],[0,8,3,4,9,5,11,7,6],[5,0,1,5,4,0,7,6,11],[11,7,6,8,3,4,3,5,4,3,1,5],[9,5,4,10,1,2,7,6,11],[6,11,7,1,2,10,0,8,3,4,9,5],[7,6,11,5,4,10,4,2,10,4,0,2],[3,4,8,3,5,4,3,2,5,10,5,2,11,7,6],[7,2,3,7,6,2,5,4,9],[9,5,4,0,8,6,0,6,2,6,8,7],[3,6,2,3,7,6,1,5,0,5,4,0],[6,2,8,6,8,7,2,1,8,4,8,5,1,5,8],[9,5,4,10,1,6,1,7,6,1,3,7],[1,6,10,1,7,6,1,0,7,8,7,0,9,5,4],[4,0,10,4,10,5,0,3,10,6,10,7,3,7,10],[7,6,10,7,10,8,5,4,10,4,8,10],[6,9,5,6,11,9,11,8,9],[3,6,11,0,6,3,0,5,6,0,9,5],[0,11,8,0,5,11,0,1,5,5,6,11],[6,11,3,6,3,5,5,3,1],[1,2,10,9,5,11,9,11,8,11,5,6],[0,11,3,0,6,11,0,9,6,5,6,9,1,2,10],[11,8,5,11,5,6,8,0,5,10,5,2,0,2,5],[6,11,3,6,3,5,2,10,3,10,5,3],[5,8,9,5,2,8,5,6,2,3,8,2],[9,5,6,9,6,0,0,6,2],[1,5,8,1,8,0,5,6,8,3,8,2,6,2,8],[1,5,6,2,1,6],[1,3,6,1,6,10,3,8,6,5,6,9,8,9,6],[10,1,0,10,0,6,9,5,0,5,6,0],[0,3,8,5,6,10],[10,5,6],[11,5,10,7,5,11],[11,5,10,11,7,5,8,3,0],[5,11,7,5,10,11,1,9,0],[10,7,5,10,11,7,9,8,1,8,3,1],[11,1,2,11,7,1,7,5,1],[0,8,3,1,2,7,1,7,5,7,2,11],[9,7,5,9,2,7,9,0,2,2,11,7],[7,5,2,7,2,11,5,9,2,3,2,8,9,8,2],[2,5,10,2,3,5,3,7,5],[8,2,0,8,5,2,8,7,5,10,2,5],[9,0,1,5,10,3,5,3,7,3,10,2],[9,8,2,9,2,1,8,7,2,10,2,5,7,5,2],[1,3,5,3,7,5],[0,8,7,0,7,1,1,7,5],[9,0,3,9,3,5,5,3,7],[9,8,7,5,9,7],[5,8,4,5,10,8,10,11,8],[5,0,4,5,11,0,5,10,11,11,3,0],[0,1,9,8,4,10,8,10,11,10,4,5],[10,11,4,10,4,5,11,3,4,9,4,1,3,1,4],[2,5,1,2,8,5,2,11,8,4,5,8],[0,4,11,0,11,3,4,5,11,2,11,1,5,1,11],[0,2,5,0,5,9,2,11,5,4,5,8,11,8,5],[9,4,5,2,11,3],[2,5,10,3,5,2,3,4,5,3,8,4],[5,10,2,5,2,4,4,2,0],[3,10,2,3,5,10,3,8,5,4,5,8,0,1,9],[5,10,2,5,2,4,1,9,2,9,4,2],[8,4,5,8,5,3,3,5,1],[0,4,5,1,0,5],[8,4,5,8,5,3,9,0,5,0,3,5],[9,4,5],[4,11,7,4,9,11,9,10,11],[0,8,3,4,9,7,9,11,7,9,10,11],[1,10,11,1,11,4,1,4,0,7,4,11],[3,1,4,3,4,8,1,10,4,7,4,11,10,11,4],[4,11,7,9,11,4,9,2,11,9,1,2],[9,7,4,9,11,7,9,1,11,2,11,1,0,8,3],[11,7,4,11,4,2,2,4,0],[11,7,4,11,4,2,8,3,4,3,2,4],[2,9,10,2,7,9,2,3,7,7,4,9],[9,10,7,9,7,4,10,2,7,8,7,0,2,0,7],[3,7,10,3,10,2,7,4,10,1,10,0,4,0,10],[1,10,2,8,7,4],[4,9,1,4,1,7,7,1,3],[4,9,1,4,1,7,0,8,1,8,7,1],[4,0,3,7,4,3],[4,8,7],[9,10,8,10,11,8],[3,0,9,3,9,11,11,9,10],[0,1,10,0,10,8,8,10,11],[3,1,10,11,3,10],[1,2,11,1,11,9,9,11,8],[3,0,9,3,9,11,1,2,9,2,11,9],[0,2,11,8,0,11],[3,2,11],[2,3,8,2,8,10,10,8,9],[9,10,2,0,9,2],[2,3,8,2,8,10,0,1,8,1,10,8],[1,10,2],[1,3,8,9,1,8],[0,9,1],[0,3,8],[]],E=[[0,4,4,4,2,0,0,0,2,2,0,0],[4,0,4,4,0,8,0,0,0,8,8,0],[4,4,0,4,0,0,8,0,0,0,8,8],[4,4,4,0,0,0,0,1,1,0,0,1],[2,0,0,0,0,8,8,8,2,2,0,0],[0,8,0,0,8,0,8,8,0,8,8,0],[0,0,8,0,8,8,0,8,0,0,8,8],[0,0,0,1,8,8,8,0,1,0,0,1],[2,0,0,1,2,0,0,1,0,2,0,1],[2,8,0,0,2,8,0,0,2,0,8,0],[0,8,8,0,0,8,8,0,0,8,0,8],[0,0,8,1,0,0,8,1,1,0,8,0]]}),54518:((De,ue,r)=>{r.d(ue,{t:()=>e});const e=`
precision highp int;
precision highp float;
precision highp sampler2D;

uniform sampler2D tColor;
uniform sampler2D tNormal;
uniform sampler2D tShaded;
uniform sampler2D tThickness;
uniform sampler2D tAccumulate;
uniform sampler2D tDepth;
uniform vec2 uTexSize;
uniform vec4 uBounds;

uniform float uNear;
uniform float uFar;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uFogColor;

#if dLightCount != 0
    uniform vec3 uLightDirection[dLightCount];
    uniform vec3 uLightColor[dLightCount];
#endif
uniform vec3 uAmbientColor;
uniform vec3 uLightStrength;

uniform int uFrameNo;

uniform float uRayDistance;
uniform float uMinThickness;
uniform float uThicknessFactor;
uniform float uThickness;

uniform float uShadowSoftness;
uniform float uShadowThickness;

uniform mat4 uProjection;
uniform mat4 uInvProjection;

#include common

// parts adapted from
// - https://blog.demofox.org/2020/05/25/casual-shadertoy-path-tracing-1-basic-camera-diffuse-emissive/
// - https://github.com/0beqz/realism-effects/blob/v2-debug/src/ssgi/shader/ssgi.frag

//

// after a hit, it moves the ray this far along the normal away from a surface.
// Helps prevent incorrect intersections when rays bounce off of objects.
#define RayPosNormalNudge 0.0001

#if __VERSION__ == 100
    #define StateType float

    // from https://www.shadertoy.com/view/4djSRW
    float hash14(vec4 p4) {
        p4 = fract(p4  * vec4(0.1031, 0.1030, 0.0973, 0.1099));
        p4 += dot(p4, p4.wzxy + 33.33);
        return fract((p4.x + p4.y) * (p4.z + p4.w));
    }

    float randomFloat(inout float state) {
        state += 0.06711056;
        return 1.0 - hash14(vec4(gl_FragCoord.xy, float(uFrameNo), state));
    }
#else
    #define StateType uint

    // https://www.pcg-random.org/
    // https://jcgt.org/published/0009/03/02/
    uint pcg(inout uint seed) {
        seed = seed * 747796405u + 2891336453u;
        uint word = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u;
        return (word >> 22u) ^ word;
    }

    float randomFloat(inout uint state) {
        return float(pcg(state)) / 4294967296.0;
    }
#endif

vec3 randomUnitVector(inout StateType state) {
    float z = randomFloat(state) * 2.0 - 1.0;
    float a = randomFloat(state) * TWO_PI;
    float r = sqrt(1.0 - z * z);
    float x = r * cos(a);
    float y = r * sin(a);
    return vec3(x, y, z);
}

struct RayHitInfo {
    bool missed;
    vec3 position;
    vec3 normal;
    vec3 color;
    vec3 emissive;
};

//

float getDepth(const in vec2 coords) {
    vec2 c = vec2(clamp(coords.x, uBounds.x, uBounds.z), clamp(coords.y, uBounds.y, uBounds.w));
    return texture2D(tDepth, c).r;
}

float getThickness(const in vec2 coords) {
    vec2 c = vec2(clamp(coords.x, uBounds.x, uBounds.z), clamp(coords.y, uBounds.y, uBounds.w));
    return unpackRGBAToDepth(texture2D(tThickness, c));
}

bool isBackground(const in float depth) {
    return depth == 1.0;
}

float getViewZ(const in float depth) {
    #if dOrthographic == 1
        return orthographicDepthToViewZ(depth, uNear, uFar);
    #else
        return perspectiveDepthToViewZ(depth, uNear, uFar);
    #endif
}

vec2 viewSpaceToScreenSpace(const vec3 position) {
    vec4 projectedCoord = uProjection * vec4(position, 1.0);
    projectedCoord.xy /= projectedCoord.w;
    // [-1, 1] --> [0, 1] (NDC to screen position)
    projectedCoord.xy = projectedCoord.xy * 0.5 + 0.5;
    return projectedCoord.xy;
}

vec2 binarySearch(inout vec3 dir, inout vec3 hitPos) {
    float rayHitDepthDifference;
    vec2 coords;

    dir *= 0.5;
    hitPos -= dir;

    for (int i = 0; i < dRefineSteps; i++) {
        coords = viewSpaceToScreenSpace(hitPos);
        float depth = getDepth(coords);
        float z = getViewZ(depth);
        rayHitDepthDifference = z - hitPos.z;

        dir *= 0.5;
        if (rayHitDepthDifference >= 0.0) {
            hitPos -= dir;
        } else {
            hitPos += dir;
        }
    }

    coords = viewSpaceToScreenSpace(hitPos);

    return coords;
}

float calculateGrowthFactor(float begin, float end, float steps) {
    return pow(end / begin, 1.0 / steps);
}

vec2 rayMarch(in vec3 dir, in float thickness, inout vec3 hitPos, out bool missed) {
    float rayHitDepthDifference;
    vec2 coords;

    float begin = float(dFirstStepSize);
    dir *= begin;
    missed = false;
    float gf = calculateGrowthFactor(begin, uRayDistance, float(dSteps));

    for (int i = 1; i < dSteps; i++) {
        hitPos += dir;
        dir *= gf;

        coords = viewSpaceToScreenSpace(hitPos);
        float depth = getDepth(coords);
        float z = getViewZ(depth);
        rayHitDepthDifference = z - hitPos.z;

        if (thickness == 0.0) {
            #ifdef dThicknessMode_auto
                thickness = max(uMinThickness, (getViewZ(getThickness(coords)) - z) * uThicknessFactor * texture2D(tColor, coords).a);
            #else
                thickness = uThickness;
            #endif
        }

        if (rayHitDepthDifference >= 0.0 && rayHitDepthDifference < thickness) {
            if (dRefineSteps == 0) {
                return coords;
            } else {
                return binarySearch(dir, hitPos);
            }
        }
    }

    missed = true;

    return coords;
}

//

void trace(in vec3 rayPos, in vec3 rayDir, inout RayHitInfo hitInfo) {
    vec3 hitPos = vec3(rayPos);
    bool missed;
    vec2 coords;
    coords = rayMarch(rayDir, 0.0, hitPos, missed);

    hitInfo.missed = missed;
    hitInfo.position = hitPos;
    hitInfo.normal = -texture2D(tNormal, coords).rgb;
    hitInfo.color = texture2D(tColor, coords).rgb;
    hitInfo.emissive = texture2D(tColor, coords).rgb * texture2D(tNormal, coords).a * 2.0;

    float depth = getDepth(coords);
    if (isBackground(depth)) {
        hitInfo.emissive = vec3(0.0);
    }
}

vec3 viewPos;

vec3 colorForRay(in vec3 startRayPos, in vec3 startRayDir, inout StateType rngState) {
    vec3 ret = vec3(0.0, 0.0, 0.0);

    vec3 throughput = vec3(1.0, 1.0, 1.0);
    vec3 rayPos = startRayPos;
    vec3 rayDir = startRayDir;

    RayHitInfo hitInfo;
    RayHitInfo prevHitInfo;

    for (int bounceIndex = 0; bounceIndex <= dBounces; ++bounceIndex) {
        // shoot a ray out into the world
        if (bounceIndex == 0) {
            vec2 coords = gl_FragCoord.xy / uTexSize;
            float depth = getDepth(coords);

            hitInfo.missed = false;
            hitInfo.position = screenSpaceToViewSpace(vec3(coords, depth), uInvProjection);
            hitInfo.normal = -texture2D(tNormal, coords).rgb;
            hitInfo.color = texture2D(tShaded, coords).rgb;
            hitInfo.emissive = texture2D(tColor, coords).rgb * texture2D(tNormal, coords).a;

            // shadow
            #ifdef dShadowEnable
                #if dLightCount != 0
                    vec3 directLight = vec3(uAmbientColor);
                    #pragma unroll_loop_start
                    bool missed;
                    vec3 hitPos;
                    for (int i = 0; i < dLightCount; ++i) {
                        missed = false;
                        hitPos = viewPos + hitInfo.normal * RayPosNormalNudge;
                        hitPos += -uLightDirection[i] * (randomFloat(rngState));
                        rayMarch(-uLightDirection[i] + randomUnitVector(rngState) * uShadowSoftness, uShadowThickness, hitPos, missed);
                        if (missed) directLight += uLightColor[i];
                    }
                    #pragma unroll_loop_end
                    hitInfo.color *= directLight / uLightStrength;
                #endif
            #endif

            if (hitInfo.normal == vec3(0.0)) {
                hitInfo.missed = true;
            }
        } else {
            prevHitInfo = hitInfo;
            trace(rayPos, rayDir, hitInfo);
        }

        // if the ray missed, we are done
        if (hitInfo.missed) {
            vec3 accIrradiance = vec3(1.0);
            #ifdef dGlow
                if (bounceIndex > 1) {
                    accIrradiance = uLightStrength;
                }
            #else
                if (bounceIndex > 1) {
                    accIrradiance = uAmbientColor;
                    #if dLightCount != 0
                        #pragma unroll_loop_start
                        float dotNL;
                        vec3 irradiance;
                        for (int i = 0; i < dLightCount; ++i) {
                            dotNL = saturate(dot(prevHitInfo.normal, -uLightDirection[i]));
                            irradiance = dotNL * uLightColor[i];
                            accIrradiance += irradiance;
                        }
                        #pragma unroll_loop_end
                    #endif
                }
            #endif
            ret += prevHitInfo.color * accIrradiance * throughput;
            break;
        }

        // add emissive light
        ret += hitInfo.emissive * throughput;

        // update the ray position
        rayPos = hitInfo.position + hitInfo.normal * RayPosNormalNudge;

        // new ray direction from normal oriented cosine weighted hemisphere sample
        rayDir = normalize(hitInfo.normal + randomUnitVector(rngState));

        if (bounceIndex == 0) {
            continue;
        }

        // update the colorMultiplier.
        throughput *= hitInfo.color;

        // Russian Roulette
        // As the throughput gets smaller, the ray is more likely to get terminated early.
        // Survivors have their value boosted to make up for fewer samples being in the average.
        {
            float p = max(throughput.r, max(throughput.g, throughput.b));
            if (randomFloat(rngState) > p)
                break;

            // Add the energy we 'lose' by randomly terminating paths
            throughput *= 1.0 / p;
        }
    }

    // return pixel color
    return ret;
}

void main() {
    vec2 coords = gl_FragCoord.xy / uTexSize;
    float depth = getDepth(coords);

    if (isBackground(depth)) {
        gl_FragColor = texture2D(tColor, coords);
        return;
    }

    #if __VERSION__ == 100
        float rngState = 26699.0;
    #else
        // initialize a random number state based on gl_FragCoord and uFrameNo
        uint rngState = uint(uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(uFrameNo) * 26699u) | 1u;
    #endif

    vec3 cameraPos = vec3(0.0, 0.0, 0.0);
    viewPos = screenSpaceToViewSpace(vec3(coords, depth), uInvProjection);
    vec3 rayDir = normalize(viewPos);

    // raytrace for this pixel
    vec3 color = vec3(0.0, 0.0, 0.0);
    for (int index = 0; index < int(dRendersPerFrame); ++index) {
        color += colorForRay(cameraPos, rayDir, rngState) / float(dRendersPerFrame);
    }

    // average the frames together
    vec4 lastFrameColor = texture2D(tAccumulate, coords);
    float blend = (uFrameNo < 1 || lastFrameColor.a == 0.0) ? 1.0 : 1.0 / (1.0 + (1.0 / lastFrameColor.a));
    color = mix(lastFrameColor.rgb, color, blend);

    // show the result
    gl_FragColor = vec4(color, blend);
}
`}),55427:((De,ue,r)=>{r.d(ue,{v:()=>e});const e=`
precision highp float;

attribute vec2 aPosition;
uniform vec2 uQuadScale;

uniform vec2 uTexSizeInv;
uniform vec4 uViewport;

varying vec2 vUv;
varying vec4 vOffset[3];

void SMAAEdgeDetectionVS(vec2 texCoord) {
    vOffset[0] = texCoord.xyxy + uTexSizeInv.xyxy * vec4(-1.0, 0.0, 0.0, 1.0); // WebGL port note: Changed sign in W component
    vOffset[1] = texCoord.xyxy + uTexSizeInv.xyxy * vec4(1.0, 0.0, 0.0, -1.0); // WebGL port note: Changed sign in W component
    vOffset[2] = texCoord.xyxy + uTexSizeInv.xyxy * vec4(-2.0, 0.0, 0.0, 2.0); // WebGL port note: Changed sign in W component
}

void main() {
    vec2 scale = uViewport.zw * uTexSizeInv;
    vec2 shift = uViewport.xy * uTexSizeInv;
    vUv = (aPosition + 1.0) * 0.5 * scale + shift;
    SMAAEdgeDetectionVS(vUv);
    vec2 position = aPosition * uQuadScale - vec2(1.0, 1.0) + uQuadScale;
    gl_Position = vec4(position, 0.0, 1.0);
}
`}),55694:((De,ue,r)=>{r.d(ue,{R:()=>e});const e=`
precision mediump float;
precision mediump sampler2D;

uniform sampler2D tColor;
uniform vec2 uTexSizeInv;

uniform float uSharpness;

// adapted from https://www.shadertoy.com/view/stXSWB

/*
* FidelityFX Super Resolution scales up a low resolution
* image, while adding fine detail.
*
* MIT Open License
*
* https://gpuopen.com/fsr
*
* Left: FSR processed
* Right: Original texture, bilinear interpolation
*
* Mouse at top: Sharpness 0 stops (maximum)
* Mouse at bottom: Sharpness 2 stops (minimum)
*
* It works in two passes-
*   EASU upsamples the image with a clamped Lanczos kernel.
*   RCAS sharpens the image at the target resolution.
*
* I needed to make a few changes to improve readability and
* WebGL compatibility in an algorithm I don't fully understand.
* Expect bugs.
*
* Shader not currently running for WebGL1 targets (eg. mobile Safari)
*
* There is kind of no point to using FSR in Shadertoy, as it renders buffers
* at full target resolution. But this might be useful for WebGL based demos
* running smaller-than-target render buffers.
*
* For sharpening with a full resolution render buffer,
* FidelityFX CAS is a better option.
* https://www.shadertoy.com/view/ftsXzM
*
* For readability and compatibility, these optimisations have been removed:
*   * Fast approximate inverse and inversesqrt
*   * textureGather fetches (not WebGL compatible)
*   * Multiplying by reciprocal instead of division
*
* Apologies to AMD for the numerous slowdowns and errors I have introduced.
*
*/

/***** RCAS *****/
#define FSR_RCAS_LIMIT (0.25-(1.0/16.0))

// Input callback prototypes that need to be implemented by calling shader
vec4 FsrRcasLoadF(vec2 p);
//------------------------------------------------------------------------------------------------------------------------------
void FsrRcasCon(
    out float con,
    // The scale is {0.0 := maximum, to N>0, where N is the number of stops (halving) of the reduction of sharpness}.
    float sharpness
) {
    // Transform from stops to linear value.
    con = exp2(-sharpness);
}

vec3 FsrRcasF(
    vec2 ip, // Integer pixel position in output.
    float con
) {
    // Constant generated by RcasSetup().
    // Algorithm uses minimal 3x3 pixel neighborhood.
    //    b
    //  d e f
    //    h
    vec2 sp = vec2(ip);
    vec3 b = FsrRcasLoadF(sp + vec2( 0,-1)).rgb;
    vec3 d = FsrRcasLoadF(sp + vec2(-1, 0)).rgb;
    vec3 e = FsrRcasLoadF(sp).rgb;
    vec3 f = FsrRcasLoadF(sp + vec2( 1, 0)).rgb;
    vec3 h = FsrRcasLoadF(sp + vec2( 0, 1)).rgb;

    // Luma times 2.
    float bL = b.g + .5 * (b.b + b.r);
    float dL = d.g + .5 * (d.b + d.r);
    float eL = e.g + .5 * (e.b + e.r);
    float fL = f.g + .5 * (f.b + f.r);
    float hL = h.g + .5 * (h.b + h.r);

    // Noise detection.
    #ifdef dDenoise
        float nz = .25 * (bL + dL + fL + hL) - eL;
        nz=clamp(
            abs(nz)
            /(
                max(max(bL,dL),max(eL,max(fL,hL)))
                -min(min(bL,dL),min(eL,min(fL,hL)))
            ),
            0., 1.
        );
        nz=1.-.5*nz;
    #endif

    // Min and max of ring.
    vec3 mn4 = min(b, min(f, h));
    vec3 mx4 = max(b, max(f, h));

    // Immediate constants for peak range.
    vec2 peakC = vec2(1., -4.);

    // Limiters, these need to be high precision RCPs.
    vec3 hitMin = mn4 / (4. * mx4);
    vec3 hitMax = (peakC.x - mx4) / (4.* mn4 + peakC.y);
    vec3 lobeRGB = max(-hitMin, hitMax);
    float lobe = max(
        -FSR_RCAS_LIMIT,
        min(max(lobeRGB.r, max(lobeRGB.g, lobeRGB.b)), 0.)
    )*con;

    // Apply noise removal.
    #ifdef dDenoise
        lobe *= nz;
    #endif

    // Resolve, which needs the medium precision rcp approximation to avoid visible tonality changes.
    return (lobe * (b + d + h + f) + e) / (4. * lobe + 1.);
}


vec4 FsrRcasLoadF(vec2 p) {
    return texture2D(tColor, p * uTexSizeInv);
}

void main() {
    // Set up constants
    float con;
    FsrRcasCon(con, uSharpness);

    // Perform RCAS pass
    vec3 col = FsrRcasF(gl_FragCoord.xy, con);

    gl_FragColor = vec4(col, FsrRcasLoadF(gl_FragCoord.xy).a);
}
`}),56143:((De,ue,r)=>{r.d(ue,{C2:()=>_,IB:()=>j,fZ:()=>x,mx:()=>d});var e=r(99548),i=r(35427),T=r(3060),t=r(96484),M=r(88169);function d(E,G,z,P){for(let b=G;b<z;++b)M.i.toArray(P,E,b*4),E[b*4+3]=255;return!0}function _(E,G,z){return E.fill(0,G*4,z*4),!0}function x(E,G,z){const P=(0,T.xg)(Math.max(1,E),4,Uint8Array,z&&z.tSubstance.ref.value.array);return z?(e.IQ.update(z.tSubstance,P),e.IQ.update(z.uSubstanceTexDim,i.ZY.create(P.width,P.height)),e.IQ.updateIfChanged(z.dSubstance,E>0),e.IQ.updateIfChanged(z.dSubstanceType,G),z):{tSubstance:e.IQ.create(P),uSubstanceTexDim:e.IQ.create(i.ZY.create(P.width,P.height)),dSubstance:e.IQ.create(E>0),tSubstanceGrid:e.IQ.create((0,t.z6)()),uSubstanceGridDim:e.IQ.create(i.eB.create(1,1,1)),uSubstanceGridTransform:e.IQ.create(i.Zb.create(0,0,0,1)),dSubstanceType:e.IQ.create(G),uSubstanceStrength:e.IQ.create(1)}}const C={array:new Uint8Array(4),width:1,height:1};function j(E){return E?(e.IQ.update(E.tSubstance,C),e.IQ.update(E.uSubstanceTexDim,i.ZY.create(1,1)),E):{tSubstance:e.IQ.create(C),uSubstanceTexDim:e.IQ.create(i.ZY.create(1,1)),dSubstance:e.IQ.create(!1),tSubstanceGrid:e.IQ.create((0,t.z6)()),uSubstanceGridDim:e.IQ.create(i.eB.create(1,1,1)),uSubstanceGridTransform:e.IQ.create(i.Zb.create(0,0,0,1)),dSubstanceType:e.IQ.create("groupInstance"),uSubstanceStrength:e.IQ.create(1)}}}),58232:((De,ue,r)=>{r.d(ue,{Wp:()=>j,du:()=>E,OM:()=>G,_0:()=>b});var e=r(96484),i=r(78589),T=r(81555),t=r(35427),M=r(30229);const d=`
precision highp float;
precision highp sampler2D;

uniform sampler2D tColor;
uniform vec2 uTexSize;

void main() {
    vec2 coords = gl_FragCoord.xy / uTexSize;
    gl_FragColor = texture2D(tColor, coords);
}
`;var _=r(3911),x=r(25715),C=r(93681);const j=new Float32Array([1,1,-1,1,-1,-1,-1,-1,1,-1,1,1]),E={drawCount:(0,T.Xb)("number"),instanceCount:(0,T.Xb)("number"),aPosition:(0,T.Yz)("float32",2,0),uQuadScale:(0,T.w5)("v2")},G={drawCount:i.IQ.create(6),instanceCount:i.IQ.create(1),aPosition:i.IQ.create(j),uQuadScale:i.IQ.create(t.ZY.create(1,1))},z={...E,tColor:(0,T.$G)("texture","rgba","ubyte","nearest"),uTexSize:(0,T.w5)("v2")},P=(0,M.NG)("copy",_.e,d);function b(g,f){const u={...G,tColor:i.IQ.create(f),uTexSize:i.IQ.create(t.ZY.create(f.getWidth(),f.getHeight()))},l={...z},A=(0,x.$h)(g,"triangles",P,l,u);return(0,C._)(A,u)}const V="shared-copy";function h(g,f){g.namedComputeRenderables[V]||(g.namedComputeRenderables[V]=b(g,createNullTexture()));const u=g.namedComputeRenderables[V];return ValueCell.update(u.values.tColor,f),ValueCell.update(u.values.uTexSize,Vec2.set(u.values.uTexSize.ref.value,f.getWidth(),f.getHeight())),u.update(),u}const y="read-texture",p="read-alpha-texture";function v(g,f,u){const{gl:l,resources:A}=g;if(!u&&f.type!==l.UNSIGNED_BYTE)throw new Error("unsupported texture type");g.namedFramebuffers[y]||(g.namedFramebuffers[y]=A.framebuffer());const c=g.namedFramebuffers[y],D=f.getWidth(),F=f.getHeight();return u||(u=new Uint8Array(D*F*4)),c.bind(),f.attachFramebuffer(c,0),g.readPixels(0,0,D,F,u),{array:u,width:D,height:F}}function m(g,f){const{gl:u,state:l,resources:A}=g;if(f.type!==u.UNSIGNED_BYTE)throw new Error("unsupported texture type");const c=f.getWidth(),D=f.getHeight(),F=h(g,f);l.currentRenderItemId=-1,g.namedFramebuffers[p]||(g.namedFramebuffers[p]=A.framebuffer());const a=g.namedFramebuffers[p];a.bind(),g.namedTextures[p]||(g.namedTextures[p]=A.texture("image-uint8","rgba","ubyte","linear"));const B=g.namedTextures[p];B.define(c,D),B.attachFramebuffer(a,0),l.disable(u.CULL_FACE),l.enable(u.BLEND),l.disable(u.DEPTH_TEST),l.enable(u.SCISSOR_TEST),l.depthMask(!1),l.clearColor(0,0,0,0),l.blendFunc(u.ONE,u.ONE),l.blendEquation(u.FUNC_ADD),l.viewport(0,0,c,D),l.scissor(0,0,c,D),u.clear(u.COLOR_BUFFER_BIT),F.render();const O=new Uint8Array(c*D*4);return g.readPixels(0,0,c,D,O),{array:O,width:c,height:D}}}),59158:((De,ue,r)=>{r.d(ue,{b:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tSsaoDepth;
uniform sampler2D tSsaoDepthTransparent;
uniform sampler2D tColor;
uniform sampler2D tTransparentColor;
uniform sampler2D tDepthOpaque;
uniform sampler2D tDepthTransparent;
uniform sampler2D tShadows;
uniform sampler2D tOutlines;
uniform sampler2D tBloom;
uniform vec2 uTexSize;

uniform float uNear;
uniform float uFar;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uFogColor;
uniform vec3 uOutlineColor;
uniform vec3 uOcclusionColor;
uniform bool uTransparentBackground;
uniform vec2 uOcclusionOffset;

#include common

float getViewZ(const in float depth) {
    #if dOrthographic == 1
        return orthographicDepthToViewZ(depth, uNear, uFar);
    #else
        return perspectiveDepthToViewZ(depth, uNear, uFar);
    #endif
}

float getDepthOpaque(const in vec2 coords) {
    #ifdef depthTextureSupport
        return texture2D(tDepthOpaque, coords).r;
    #else
        return unpackRGBAToDepth(texture2D(tDepthOpaque, coords));
    #endif
}

float getDepthTransparent(const in vec2 coords) {
    return unpackRGBAToDepthWithAlpha(texture2D(tDepthTransparent, coords)).x;
}

bool isBackground(const in float depth) {
    // (2^24 - 1) / 2^24, max of 24-bit packed depth; also passes raw fp32.
    return depth >= 0.99999994;
}

int squaredOutlineScale = dOutlineScale * dOutlineScale;
void getOutline(const in vec2 coords, out bool hasOpaque, out bool hasTransparent, out float opaqueDepth, out float transparentDepth, out float alpha) {
    vec2 invTexSize = 1.0 / uTexSize;

    hasOpaque = false;
    hasTransparent = false;
    opaqueDepth = 1.0;
    transparentDepth = 1.0;
    alpha = 0.0;
    for (int y = -dOutlineScale; y <= dOutlineScale; y++) {
        for (int x = -dOutlineScale; x <= dOutlineScale; x++) {
            if (x * x + y * y > squaredOutlineScale) {
                continue;
            }

            vec2 sampleCoords = coords + vec2(float(x), float(y)) * invTexSize;

            vec4 sampleOutlineCombined = texture2D(tOutlines, sampleCoords);
            float sampleOpaqueDepth = unpackRGToUnitInterval(sampleOutlineCombined.gb);
            float sampleTransparentDepth = sampleOutlineCombined.a;
            vec2 sampleFlagWithAlpha = unpack2x4(sampleOutlineCombined.r);

            float sampleFlag = sampleFlagWithAlpha.x;
            float sampleAlpha = clamp(sampleFlagWithAlpha.y * 0.5, 0.01, 1.0);

            if ((sampleFlag > 0.20 && sampleFlag < 0.30) || (sampleFlag > 0.70 && sampleFlag < 0.80)) { // transparent || both
                if (sampleOpaqueDepth < opaqueDepth) {
                    hasOpaque = true;
                    opaqueDepth = sampleOpaqueDepth;
                }
            }

            if ((((sampleFlag > 0.45 && sampleFlag < 0.55) || (sampleFlag > 0.70 && sampleFlag < 0.80))) && sampleTransparentDepth < transparentDepth) { // transparent || both
                hasTransparent = true;
                transparentDepth = sampleTransparentDepth;
                alpha = sampleAlpha;
            }
        }
    }
}

float getSsao(vec2 coords) {
    float rawSsao = unpackRGToUnitInterval(texture2D(tSsaoDepth, coords).xy);
    if (rawSsao > 0.999) {
        return 1.0;
    } else if (rawSsao > 0.001) {
        return rawSsao;
    }
    // treat values close to 0.0 as errors and return no occlusion
    return 1.0;
}

float getSsaoTransparent(vec2 coords) {
    float rawSsao = unpackRGToUnitInterval(texture2D(tSsaoDepthTransparent, coords).xy);
    if (rawSsao > 0.999) {
        return 1.0;
    } else if (rawSsao > 0.001) {
        return rawSsao;
    }
    // treat values close to 0.0 as errors and return no occlusion
    return 1.0;
}

void main(void) {
    vec2 coords = gl_FragCoord.xy / uTexSize;
    vec4 color = texture2D(tColor, coords);

    float opaqueDepth = getDepthOpaque(coords);
    float transparentDepth = 1.0;
    #ifdef dBlendTransparency
        bool blendTransparency = true;
        vec4 transparentColor = texture2D(tTransparentColor, coords);

        #if defined(dOutlineEnable) || defined(dOcclusionEnable) && defined(dOcclusionIncludeTransparency)
            transparentDepth = getDepthTransparent(coords);
        #endif
    #endif

    #if defined(dOcclusionEnable) || defined(dShadowEnable)
        bool isOpaqueBackground = isBackground(opaqueDepth);
        float viewDist = abs(getViewZ(opaqueDepth));
        float fogFactor = smoothstep(uFogNear, uFogFar, viewDist);
    #endif

    #if defined(dOcclusionEnable)
        if (!isOpaqueBackground) {
            float occlusionFactor = getSsao(coords + uOcclusionOffset);

            if (!uTransparentBackground) {
                color.rgb = mix(mix(uOcclusionColor, uFogColor, fogFactor), color.rgb, occlusionFactor);
            } else {
                color.rgb = mix(uOcclusionColor * (1.0 - fogFactor), color.rgb, occlusionFactor);
            }
        }
        #if defined(dBlendTransparency) && defined(dOcclusionIncludeTransparency)
            if (!isBackground(transparentDepth)) {
                float viewDist = abs(getViewZ(transparentDepth));
                float fogFactor = smoothstep(uFogNear, uFogFar, viewDist);
                float occlusionFactor = getSsaoTransparent(coords + uOcclusionOffset);
                transparentColor.rgb = mix(uOcclusionColor * (1.0 - fogFactor), transparentColor.rgb, occlusionFactor);
            }
        #endif
    #endif

    #ifdef dShadowEnable
        if (!isOpaqueBackground) {
            vec4 shadow = texture2D(tShadows, coords);
            if (!uTransparentBackground) {
                color.rgb = mix(mix(vec3(0), uFogColor, fogFactor), color.rgb, shadow.a);
            } else {
                color.rgb = mix(vec3(0) * (1.0 - fogFactor), color.rgb, shadow.a);
            }
        }
    #endif

    // outline needs to be handled after occlusion and shadow to keep them clean
    #ifdef dOutlineEnable
        bool hasOpaque;
        bool hasTransparent;
        float outlineOpaqueDepth;
        float outlineTransparentDepth;
        float outlineAlpha;
        getOutline(coords, hasOpaque, hasTransparent, outlineOpaqueDepth, outlineTransparentDepth, outlineAlpha);

        if (hasOpaque) {
            float viewDist = abs(getViewZ(outlineOpaqueDepth));
            float fogFactor = smoothstep(uFogNear, uFogFar, viewDist);
            if (!uTransparentBackground) {
                color.rgb = mix(uOutlineColor, uFogColor, fogFactor);
            } else {
                color.a = 1.0 - fogFactor;
                color.rgb = mix(uOutlineColor, vec3(0.0), fogFactor);
            }
        }

        #ifdef dBlendTransparency
            if (hasTransparent) {
                if (hasOpaque && outlineOpaqueDepth < outlineTransparentDepth) {
                    blendTransparency = false;
                } else {
                    float finalOutlineAlpha = clamp(outlineAlpha * 2.0, 0.0, 1.0);
                    float viewDist = abs(getViewZ(outlineTransparentDepth));
                    float fogFactor = smoothstep(uFogNear, uFogFar, viewDist);
                    float finalAlpha = max(transparentColor.a, finalOutlineAlpha * (1.0 - fogFactor));
                    transparentColor.a = finalAlpha;
                    transparentColor.rgb = uOutlineColor * finalAlpha;
                }
            }
        #endif
    #endif

    #ifdef dBlendTransparency
        if (blendTransparency) {
            float alpha = transparentColor.a;
            if (alpha != 0.0) {
                // blending
                color = transparentColor + color * (1.0 - alpha);
            }
        }
    #endif

    #ifdef dBloomEnable
        vec4 bloom = texture2D(tBloom, coords);
        // additive glow over geometry and background alike; alpha just covers the premultiplied rgb
        color.rgb += bloom.rgb;
        color.a = min(max(color.a, max(color.r, max(color.g, color.b))), 1.0);
    #endif

    gl_FragColor = color;
}
`}),60602:((De,ue,r)=>{r.d(ue,{T:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tColorOpaque;
uniform sampler2D tColorTransparent;
uniform sampler2D tEmissive;
uniform sampler2D tDepthOpaque;
uniform sampler2D tDepthTransparent;
uniform vec2 uTexSizeInv;

uniform vec3 uDefaultColor;
uniform float uDefaultOpacity;
uniform float uLuminosityThreshold;
uniform float uSmoothWidth;

uniform float uNear;
uniform float uFar;
uniform float uIsOrtho;
uniform float uFogNear;
uniform float uFogFar;
uniform bool uOpaqueFogged;

#include common

float getDepthOpaque(const in vec2 coords) {
    #ifdef depthTextureSupport
        return texture2D(tDepthOpaque, coords).r;
    #else
        return unpackRGBAToDepth(texture2D(tDepthOpaque, coords));
    #endif
}

float getDepthTransparent(const in vec2 coords) {
    return unpackRGBAToDepthWithAlpha(texture2D(tDepthTransparent, coords)).x;
}

float getDepth(const in vec2 coords) {
    return min(getDepthOpaque(coords), getDepthTransparent(coords));
}

bool isBackground(const in float depth) {
    // (2^24 - 1) / 2^24, max of 24-bit packed depth; also passes raw fp32.
    return depth >= 0.99999994;
}

void main(void) {
    vec2 coords = gl_FragCoord.xy * uTexSizeInv;
    vec4 opaqueTexel = texture2D(tColorOpaque, coords);
    vec4 transparentTexel = texture2D(tColorTransparent, coords);
    // fog illumination's un-fogged opaque seed by the opaque depth, matching standard's per-layer fog
    if (!uOpaqueFogged) {
        opaqueTexel.rgb *= 1.0 - smoothstep(uFogNear, uFogFar, abs(depthToViewZ(uIsOrtho, getDepthOpaque(coords), uNear, uFar)));
    }
    // PMA OVER composite, matches postprocessing's final transparency blend.
    vec4 texel = transparentTexel + opaqueTexel * (1.0 - transparentTexel.a);
    float emissive = texture2D(tEmissive, coords).a;
    float depth = getDepth(coords);

    if (isBackground(depth)) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        return;
    }

    vec4 outputColor = vec4(uDefaultColor.rgb, uDefaultOpacity);

    #if defined(dMode_luminosity)
        vec3 luma = vec3(0.299, 0.587, 0.114);
        float v = dot(texel.xyz, luma);
        float alpha = smoothstep(uLuminosityThreshold, uLuminosityThreshold + uSmoothWidth, v);

        gl_FragColor = mix(outputColor, texel, alpha);
    #elif defined(dMode_emissive)
        // the prepass already holds the fogged emissive color, free of lighting/exposure
        gl_FragColor = texture2D(tEmissive, coords);
    #endif
}
`}),60811:((De,ue,r)=>{r.d(ue,{Zc:()=>T});const e={vertices:new Float32Array([-.5,.5,0,.5,.5,0,-.5,-.5,0,.5,-.5,0]),normals:new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]),indices:new Uint32Array([0,2,1,1,2,3])},i={vertices:e.vertices,edges:new Uint32Array([0,1,2,3,3,1,2,0])};function T(){return e}function t(){return i}function M(d,_){const x=d+1,C=_+1,j=1/d,E=1/_,G=new Float32Array(x*C*3),z=new Float32Array(x*C*3),P=new Uint32Array(d*_*6);let b=0;for(let h=0;h<C;++h){const y=h*E-.5;for(let p=0;p<x;++p){const v=p*j-.5;G[b]=v,G[b+1]=-y,G[b+2]=0,z[b]=0,z[b+1]=0,z[b+2]=1,b+=3}}let V=0;for(let h=0;h<_;++h)for(let y=0;y<d;++y){const p=y+x*h,v=y+x*(h+1),m=y+1+x*(h+1),g=y+1+x*h;P[V]=p,P[V+1]=v,P[V+2]=g,P[V+3]=v,P[V+4]=m,P[V+5]=g,V+=6}return{vertices:G,normals:z,indices:P}}}),60860:((De,ue,r)=>{r.d(ue,{RV:()=>C,V4:()=>M,Zn:()=>d,xR:()=>t,yi:()=>_});var e=r(99548),i=r(35427),T=r(3060);function t(j,E,G,z){for(let P=E;P<G;++P)j[P]=z*255;return!0}function M(j,E){if(E===0||j.length<E)return 0;let G=0;for(let z=0;z<E;++z)G+=j[z];return G/(255*E)}function d(j,E,G){j.fill(0,E,G)}function _(j,E,G){const z=(0,T.xg)(Math.max(1,j),1,Uint8Array,G&&G.tWiggle.ref.value.array);return G?(e.IQ.update(G.tWiggle,z),e.IQ.update(G.uWiggleTexDim,i.ZY.create(z.width,z.height)),e.IQ.updateIfChanged(G.dWiggle,j>0),e.IQ.updateIfChanged(G.wiggleAverage,M(z.array,j)),e.IQ.updateIfChanged(G.dWiggleType,E),G):{tWiggle:e.IQ.create(z),uWiggleTexDim:e.IQ.create(i.ZY.create(z.width,z.height)),dWiggle:e.IQ.create(j>0),wiggleAverage:e.IQ.create(0),dWiggleType:e.IQ.create(E),uWiggleStrength:e.IQ.create(1)}}const x={array:new Uint8Array(1),width:1,height:1};function C(j){return j?(e.IQ.update(j.tWiggle,x),e.IQ.update(j.uWiggleTexDim,i.ZY.create(1,1)),j):{tWiggle:e.IQ.create(x),uWiggleTexDim:e.IQ.create(i.ZY.create(1,1)),dWiggle:e.IQ.create(!1),wiggleAverage:e.IQ.create(0),dWiggleType:e.IQ.create("groupInstance"),uWiggleStrength:e.IQ.create(1)}}}),61671:((De,ue,r)=>{r.d(ue,{e:()=>g});var e=r(78589),i=r(35427),T=r(72562),t=r(45739),M=r(85777),d=r(36388),_=r(35292),x=r(68947),C=r(1209),j=r(3060),E=r(28423),G=r(37087),z=r(89025),P=r(8497),b=r(7305),V=r(22646),h=r(56143),y=r(61978),p=r(60860),v=r(13046),m=r(26822),g;(function(f){function u(U,q,ee,ae,J,oe,Y){return Y?D(U,q,ee,ae,J,oe,Y):c(U,q,ee,ae,J,oe)}f.create=u;function l(U){const q=U?U.vertexBuffer.ref.value:new Float32Array(0),ee=U?U.indexBuffer.ref.value:new Uint32Array(0),ae=U?U.normalBuffer.ref.value:new Float32Array(0),J=U?U.groupBuffer.ref.value:new Float32Array(0);return u(q,ee,ae,J,0,0,U)}f.createEmpty=l;function A(U){return(0,x.TI)([U.vertexCount,U.triangleCount,U.vertexBuffer.ref.version,U.indexBuffer.ref.version,U.normalBuffer.ref.version,U.groupBuffer.ref.version])}function c(U,q,ee,ae,J,oe){const Y=(0,T.f8)();let ie,n=-1,N=-1;const re={kind:"mesh",vertexCount:J,triangleCount:oe,vertexBuffer:e.IQ.create(U),indexBuffer:e.IQ.create(q),normalBuffer:e.IQ.create(ee),groupBuffer:e.IQ.create(ae),varyingGroup:e.IQ.create(!1),get boundingSphere(){const le=A(re);if(le!==n){const me=(0,j.sL)(re.vertexBuffer.ref.value,re.vertexCount,1);T.f8.copy(Y,me),n=le}return Y},get groupMapping(){return re.groupBuffer.ref.version!==N&&(ie=(0,t.AA)(re.groupBuffer.ref.value,re.vertexCount),N=re.groupBuffer.ref.version),ie},setBoundingSphere(le){T.f8.copy(Y,le),n=A(re)},hasBoundingSphere(){return n===A(re)},meta:{}};return re}function D(U,q,ee,ae,J,oe,Y){return Y.vertexCount=J,Y.triangleCount=oe,e.IQ.update(Y.vertexBuffer,U),e.IQ.update(Y.indexBuffer,q),e.IQ.update(Y.normalBuffer,ee),e.IQ.update(Y.groupBuffer,ae),Y}function F(U){const{vertexCount:q,triangleCount:ee}=U,ae=U.vertexBuffer.ref.value,J=U.indexBuffer.ref.value,oe=U.normalBuffer.ref.value.length>=q*3?U.normalBuffer.ref.value:new Float32Array(q*3);oe===U.normalBuffer.ref.value&&oe.fill(0,0,q*3),(0,t.xL)(ae,J,oe,q,ee),e.IQ.update(U.normalBuffer,oe)}f.computeNormals=F;function a(U,q=3){const ee=U.vertexBuffer.ref.value,ae=new Map,J=(ie,n)=>`${ie[0].toFixed(n)}|${ie[1].toFixed(n)}|${ie[2].toFixed(n)}`;let oe=0;const Y=(0,i.eB)();for(let ie=0,n=U.vertexCount;ie<n;++ie){i.eB.fromArray(Y,ee,ie*3);const N=J(Y,q),re=ae.get(N);re!==void 0?(oe+=1,ae.set(N,re+1)):ae.set(N,1)}return oe}f.checkForDuplicateVertices=a;const B=(0,i.U)();function O(U,q){const ee=U.vertexBuffer.ref.value;if((0,t.pi)(q,ee,0,U.vertexCount),!i.$I.isTranslationAndUniformScaling(q)){const ae=i.U.directionTransform(B,q);(0,t.TL)(ae,U.normalBuffer.ref.value,0,U.vertexCount)}e.IQ.update(U.vertexBuffer,ee)}f.transform=O;function k(U){const{originalData:q}="kind"in U?U.meta:U.meta.ref.value;return q}f.getOriginalData=k;function H(U,q=!0){const{indexBuffer:ee,vertexBuffer:ae,groupBuffer:J,normalBuffer:oe,triangleCount:Y,vertexCount:ie}=U,n=ee.ref.value,N=ae.ref.value,re=J.ref.value,le=oe.ref.value,me=x.Gm.create(Uint32Array,3,1024,Y),Te=x.Gm.create(Float32Array,3,1024,N);Te.currentIndex=ie*3,Te.elementCount=ie;const Ie=x.Gm.create(Float32Array,3,1024,le);Ie.currentIndex=ie*3,Ie.elementCount=ie;const pe=x.Gm.create(Float32Array,1,1024,re);pe.currentIndex=ie,pe.elementCount=ie;const ve=(0,i.eB)(),de=(0,i.eB)(),ge=(0,i.eB)(),ne=(0,i.eB)(),xe=(0,i.eB)(),fe=(0,i.eB)();function he(Qe){i.eB.fromArray(ve,N,Qe*3),i.eB.fromArray(ne,le,Qe*3),x.Gm.add3(Te,ve[0],ve[1],ve[2]),x.Gm.add3(Ie,ne[0],ne[1],ne[2])}function Ee(Qe,Ne){i.eB.fromArray(ve,N,Qe*3),i.eB.fromArray(de,N,Ne*3),i.eB.scale(ve,i.eB.add(ve,ve,de),.5),i.eB.fromArray(ne,le,Qe*3),i.eB.fromArray(xe,le,Ne*3),i.eB.scale(ne,i.eB.add(ne,ne,xe),.5),x.Gm.add3(Te,ve[0],ve[1],ve[2]),x.Gm.add3(Ie,ne[0],ne[1],ne[2])}function Le(Qe,Ne,te){i.eB.fromArray(ve,N,Qe*3),i.eB.fromArray(de,N,Ne*3),i.eB.fromArray(ge,N,te*3),i.eB.scale(ve,i.eB.add(ve,i.eB.add(ve,ve,de),ge),1/3),i.eB.fromArray(ne,le,Qe*3),i.eB.fromArray(xe,le,Ne*3),i.eB.fromArray(fe,le,te*3),i.eB.scale(ne,i.eB.add(ne,i.eB.add(ne,ne,xe),fe),1/3),x.Gm.add3(Te,ve[0],ve[1],ve[2]),x.Gm.add3(Ie,ne[0],ne[1],ne[2])}function Pe(Qe,Ne,te,Se,Ce){++Ge,he(Qe),Ee(Qe,Ne),Ee(Qe,te),x.Gm.add3(me,Be,Be+1,Be+2);for(let _e=0;_e<3;++_e)x.Gm.add(pe,Se);Be+=3,Ge+=2,he(Ne),he(te),Ee(Qe,Ne),Ee(Qe,te),x.Gm.add3(me,Be,Be+1,Be+3),x.Gm.add3(me,Be,Be+3,Be+2);for(let _e=0;_e<4;++_e)x.Gm.add(pe,Ce);Be+=4}let Be=ie,Ge=0;if(q)for(let Qe=0,Ne=Y;Qe<Ne;++Qe){const te=n[Qe*3],Se=n[Qe*3+1],Ce=n[Qe*3+2],_e=re[te],be=re[Se],Ae=re[Ce];if(_e===be&&_e===Ae)++Ge,x.Gm.add3(me,te,Se,Ce);else if(_e===be)Pe(Ce,te,Se,Ae,_e);else if(_e===Ae)Pe(Se,Ce,te,be,Ae);else if(be===Ae)Pe(te,Se,Ce,_e,be);else{Ge+=2,he(te),Ee(te,Se),Ee(te,Ce),Le(te,Se,Ce),x.Gm.add3(me,Be,Be+1,Be+3),x.Gm.add3(me,Be,Be+3,Be+2);for(let Re=0;Re<4;++Re)x.Gm.add(pe,_e);Be+=4,Ge+=2,he(Se),Ee(Se,Ce),Ee(Se,te),Le(te,Se,Ce),x.Gm.add3(me,Be,Be+1,Be+3),x.Gm.add3(me,Be,Be+3,Be+2);for(let Re=0;Re<4;++Re)x.Gm.add(pe,be);Be+=4,Ge+=2,he(Ce),Ee(Ce,Se),Ee(Ce,te),Le(te,Se,Ce),x.Gm.add3(me,Be+3,Be+1,Be),x.Gm.add3(me,Be+2,Be+3,Be);for(let Re=0;Re<4;++Re)x.Gm.add(pe,Ae);Be+=4}}else for(let Qe=0,Ne=Y;Qe<Ne;++Qe){const te=n[Qe*3],Se=n[Qe*3+1],Ce=n[Qe*3+2],_e=re[te],be=re[Se],Ae=re[Ce];if(_e!==be||_e!==Ae){++Ge,he(te),he(Se),he(Ce),x.Gm.add3(me,Be,Be+1,Be+2);const Re=be===Ae?be:_e;for(let Fe=0;Fe<3;++Fe)x.Gm.add(pe,Re);Be+=3}else++Ge,x.Gm.add3(me,te,Se,Ce)}const Me=x.Gm.compact(me),ze=x.Gm.compact(Te),Ue=x.Gm.compact(Ie),We=x.Gm.compact(pe);return U.vertexCount=Be,U.triangleCount=Ge,e.IQ.update(ae,ze),e.IQ.update(J,We),e.IQ.update(ee,Me),e.IQ.update(oe,Ue),U.meta.originalData={indexBuffer:n,vertexCount:ie,triangleCount:Y},U}f.uniformTriangleGroup=H;function I(U){const{vertexCount:q,triangleCount:ee}=U,ae=U.indexBuffer.ref.value,J=[];for(let oe=0;oe<q;++oe)J[oe]=[];for(let oe=0;oe<ee;++oe){const Y=ae[oe*3],ie=ae[oe*3+1],n=ae[oe*3+2];(0,b.Z2)(J[Y],ie),(0,b.Z2)(J[Y],n),(0,b.Z2)(J[ie],Y),(0,b.Z2)(J[ie],n),(0,b.Z2)(J[n],Y),(0,b.Z2)(J[n],ie)}return J}function L(U){const{triangleCount:q}=U,ee=U.indexBuffer.ref.value,ae=new Map,J=(oe,Y)=>{const ie=(0,x.bd)(oe,Y),n=ae.get(ie)||0;ae.set(ie,n+1)};for(let oe=0;oe<q;++oe){const Y=ee[oe*3],ie=ee[oe*3+1],n=ee[oe*3+2];J(Y,ie),J(Y,n),J(ie,n)}return ae}function Q(U){const q=new Set,ee=[0,0];return U.forEach((ae,J)=>{ae===1&&((0,x.Ao)(ee,J),q.add(ee[0]),q.add(ee[1]))}),q}function S(U,q,ee){const ae=new Map,J=(oe,Y)=>{ae.has(oe)?(0,b.Z2)(ae.get(oe),Y):ae.set(oe,[Y])};return q.forEach(oe=>{const Y=U[oe];for(const ie of Y)q.has(ie)&&ee.get((0,x.bd)(oe,ie))===1&&J(oe,ie)}),ae}function W(U,q){const{indexBuffer:ee,triangleCount:ae}=U,J=ee.ref.value,oe=x.Gm.create(Uint32Array,3,1024,ae);let Y=0;for(let n=0;n<ae;++n){const N=J[n*3],re=J[n*3+1],le=J[n*3+2];q[N].length===2||q[re].length===2||q[le].length===2||(x.Gm.add3(oe,N,re,le),Y+=1)}const ie=x.Gm.compact(oe);return U.triangleCount=Y,e.IQ.update(ee,ie),U}function X(U,q,ee,ae){var J;const{vertexBuffer:oe,indexBuffer:Y,normalBuffer:ie,triangleCount:n}=U,N=oe.ref.value,re=Y.ref.value,le=ie.ref.value,me=x.Gm.create(Uint32Array,3,1024,n);let Te=0;for(let Me=0;Me<n;++Me)x.Gm.add3(me,re[Me*3],re[Me*3+1],re[Me*3+2]),Te+=1;const Ie=(0,i.eB)(),pe=(0,i.eB)(),ve=(0,i.eB)(),de=(0,i.eB)(),ge=(0,i.eB)(),ne=(0,i.eB)(),xe=(0,i.eB)(),fe=(0,i.eB)(),he=(0,i.eB)(),Ee=(0,i.eB)(),Le=(0,V.pu)(120),Pe=new Set,Be=Array.from(ee.keys()).filter(Me=>ee.get(Me).length<2).map(Me=>{const ze=ee.get(Me);return i.eB.fromArray(Ie,N,Me*3),i.eB.fromArray(pe,N,ze[0]*3),i.eB.fromArray(ve,N,ze[1]*3),i.eB.sub(ge,pe,Ie),i.eB.sub(ne,ve,Ie),[Me,i.eB.angle(ge,ne)]});Be.sort(([,Me],[,ze])=>Me-ze);for(const[Me,ze]of Be){if(Pe.has(Me)||ze>Le)continue;const Ue=ee.get(Me);if(q[Ue[0]].includes(Ue[1])&&!(!((J=ee.get(Ue[0]))===null||J===void 0)&&J.includes(Ue[1]))||(i.eB.fromArray(Ie,N,Me*3),i.eB.fromArray(pe,N,Ue[0]*3),i.eB.fromArray(ve,N,Ue[1]*3),i.eB.sub(ge,pe,Ie),i.eB.sub(ne,ve,Ie),i.eB.add(fe,ge,ne),i.eB.squaredDistance(Ie,pe)>=ae))continue;let We=!1;for(const Qe of q[Me])if(!Ue.includes(Qe)&&(i.eB.fromArray(de,N,Qe*3),i.eB.sub(xe,de,Ie),i.eB.dot(fe,xe)<0)){We=!0;break}We&&(i.eB.fromArray(he,le,Me*3),i.eB.triangleNormal(Ee,Ie,pe,ve),i.eB.dot(Ee,he)>0?x.Gm.add3(me,Me,Ue[0],Ue[1]):x.Gm.add3(me,Ue[1],Ue[0],Me),Pe.add(Me),Pe.add(Ue[0]),Pe.add(Ue[1]),Te+=1)}const Ge=x.Gm.compact(me);return U.triangleCount=Te,e.IQ.update(Y,Ge),U}function w(U,q,ee){const{iterations:ae,lambda:J}=ee,oe=(0,i.eB)(),Y=(0,i.eB)(),ie=(0,i.eB)(),n=(0,i.eB)(),N=-J;let re=new Float32Array(U.vertexBuffer.ref.value.length);const le=me=>{const Te=U.vertexBuffer.ref.value;re.set(Te),q.forEach((pe,ve)=>{if(pe.length!==2)return;i.eB.fromArray(oe,Te,ve*3),i.eB.fromArray(Y,Te,pe[0]*3),i.eB.fromArray(ie,Te,pe[1]*3);const de=1/i.eB.distance(oe,Y),ge=1/i.eB.distance(oe,ie);i.eB.scale(Y,Y,de),i.eB.scale(ie,ie,ge),i.eB.add(n,Y,ie),i.eB.scale(n,n,1/(de+ge)),i.eB.sub(n,n,oe),i.eB.scale(n,n,me),i.eB.add(n,oe,n),i.eB.toArray(n,re,ve*3)});const Ie=U.vertexBuffer.ref.value;e.IQ.update(U.vertexBuffer,re),re=Ie};for(let me=0;me<ae;++me)le(J),le(N)}function Z(U,q){W(U,I(U));for(let Y=0;Y<10;++Y){const ie=U.triangleCount,n=L(U),N=I(U),re=Q(n),le=S(N,re,n);if(X(U,N,le,q.maxNewEdgeLength*q.maxNewEdgeLength),U.triangleCount===ie)break}const ee=L(U),ae=I(U),J=Q(ee),oe=S(ae,J,ee);return w(U,oe,{iterations:q.iterations,lambda:.5}),U}f.smoothEdges=Z,f.Params={...E.iy.Params,doubleSided:C.t.Boolean(!1,E.iy.CustomQualityParamInfo),flipSided:C.t.Boolean(!1,E.iy.ShadingCategory),flatShaded:C.t.Boolean(!1,E.iy.ShadingCategory),ignoreLight:C.t.Boolean(!1,E.iy.ShadingCategory),celShaded:C.t.Boolean(!1,E.iy.ShadingCategory),xrayShaded:C.t.Select(!1,[[!1,"Off"],[!0,"On"],["inverted","Inverted"]],E.iy.ShadingCategory),transparentBackfaces:C.t.Select("off",C.t.arrayToOptions(["off","on","opaque"]),E.iy.ShadingCategory),bumpFrequency:C.t.Numeric(0,{min:0,max:10,step:.1},E.iy.ShadingCategory),bumpAmplitude:C.t.Numeric(1,{min:0,max:5,step:.1},E.iy.ShadingCategory),interior:(0,v.ag)(),animation:(0,m.gL)()},f.Utils={Params:f.Params,createEmpty:l,createValues:K,createValuesSimple:o,updateValues:s,updateBoundingSphere:se,createRenderableState:ce,updateRenderableState:$,createPositionIterator:R};function R(U,q){const ee=U.vertexCount,ae=q.instanceCount.ref.value,J=(0,d.tu)(),oe=J.position,Y=J.normal,ie=U.vertexBuffer.ref.value,n=U.normalBuffer.ref.value,N=q.aTransform.ref.value,re=(le,me)=>(me<0?(i.eB.fromArray(oe,ie,le*3),i.eB.fromArray(Y,n,le*3)):(i.eB.transformMat4Offset(oe,ie,N,0,le*3,me*16),i.eB.transformDirectionOffset(Y,n,N,0,le*3,me*16)),J);return(0,d.iQ)(ee,ae,1,re)}function K(U,q,ee,ae,J){const{instanceCount:oe,groupCount:Y}=ee,ie=R(U,q),n=(0,_.D1)(ee,ie,ae.color),N=(0,E.Y3)(J.instanceGranularity,Y,oe)?(0,M.Km)(oe,"instance"):(0,M.Km)(oe*Y,"groupInstance"),re=(0,G.WG)(),le=(0,z.MD)(),me=(0,y.JS)(),Te=(0,h.IB)(),Ie=(0,P.EN)(),pe=(0,p.RV)(),ve={drawCount:U.triangleCount*3,vertexCount:U.vertexCount,groupCount:Y,instanceCount:oe},de=T.f8.clone(U.boundingSphere),ge=(0,j.Ax)(de,q.aTransform.ref.value,oe,0);return{dGeometryType:e.IQ.create("mesh"),aPosition:U.vertexBuffer,aNormal:U.normalBuffer,aGroup:U.groupBuffer,elements:U.indexBuffer,dVaryingGroup:U.varyingGroup,boundingSphere:e.IQ.create(ge),invariantBoundingSphere:e.IQ.create(de),uInvariantBoundingSphere:e.IQ.create(i.Zb.ofSphere(de)),...n,...N,...re,...le,...me,...Te,...Ie,...pe,...q,...E.iy.createValues(J,ve),uDoubleSided:e.IQ.create(J.doubleSided),dFlatShaded:e.IQ.create(J.flatShaded),dFlipSided:e.IQ.create(J.flipSided),dIgnoreLight:e.IQ.create(J.ignoreLight),dCelShaded:e.IQ.create(J.celShaded),dXrayShaded:e.IQ.create(J.xrayShaded==="inverted"?"inverted":J.xrayShaded===!0?"on":"off"),dTransparentBackfaces:e.IQ.create(J.transparentBackfaces),uBumpFrequency:e.IQ.create(J.bumpFrequency),uBumpAmplitude:e.IQ.create(J.bumpAmplitude),meta:e.IQ.create(U.meta),...(0,v.J9)(J.interior),...(0,m.xN)(J.animation)}}function o(U,q,ee,ae,J){const oe=E.iy.createSimple(ee,ae,J),Y={...C.t.getDefaultValues(f.Params),...q};return K(U,oe.transform,oe.locationIterator,oe.theme,Y)}function s(U,q){E.iy.updateValues(U,q),e.IQ.updateIfChanged(U.uDoubleSided,q.doubleSided),e.IQ.updateIfChanged(U.dFlatShaded,q.flatShaded),e.IQ.updateIfChanged(U.dFlipSided,q.flipSided),e.IQ.updateIfChanged(U.dIgnoreLight,q.ignoreLight),e.IQ.updateIfChanged(U.dCelShaded,q.celShaded),e.IQ.updateIfChanged(U.dXrayShaded,q.xrayShaded==="inverted"?"inverted":q.xrayShaded===!0?"on":"off"),e.IQ.updateIfChanged(U.dTransparentBackfaces,q.transparentBackfaces),e.IQ.updateIfChanged(U.uBumpFrequency,q.bumpFrequency),e.IQ.updateIfChanged(U.uBumpAmplitude,q.bumpAmplitude),(0,v.Gn)(U,q.interior),(0,m.am)(U,q.animation)}function se(U,q){const ee=T.f8.clone(q.boundingSphere),ae=(0,j.Ax)(ee,U.aTransform.ref.value,U.instanceCount.ref.value,0);T.f8.equals(ae,U.boundingSphere.ref.value)||e.IQ.update(U.boundingSphere,ae),T.f8.equals(ee,U.invariantBoundingSphere.ref.value)||(e.IQ.update(U.invariantBoundingSphere,ee),e.IQ.update(U.uInvariantBoundingSphere,i.Zb.fromSphere(U.uInvariantBoundingSphere.ref.value,ee)))}function ce(U){const q=E.iy.createRenderableState(U);return $(q,U),q}function $(U,q){E.iy.updateRenderableState(U,q),U.opaque=U.opaque&&!q.xrayShaded,U.writeDepth=U.opaque}})(g||(g={}))}),61978:((De,ue,r)=>{r.d(ue,{JS:()=>j,Ns:()=>M,Sj:()=>x,bO:()=>d,dQ:()=>_});var e=r(99548),i=r(35427),T=r(3060),t=r(96484);function M(E,G,z,P){for(let b=G;b<z;++b)E[b]=P*255;return!0}function d(E,G){if(G===0||E.length<G)return 0;let z=0;for(let P=0;P<G;++P)z+=E[P];return z/(255*G)}function _(E,G,z){E.fill(0,G,z)}function x(E,G,z){const P=(0,T.xg)(Math.max(1,E),1,Uint8Array,z&&z.tEmissive.ref.value.array);return z?(e.IQ.update(z.tEmissive,P),e.IQ.update(z.uEmissiveTexDim,i.ZY.create(P.width,P.height)),e.IQ.updateIfChanged(z.dEmissive,E>0),e.IQ.updateIfChanged(z.emissiveAverage,d(P.array,E)),e.IQ.updateIfChanged(z.dEmissiveType,G),z):{tEmissive:e.IQ.create(P),uEmissiveTexDim:e.IQ.create(i.ZY.create(P.width,P.height)),dEmissive:e.IQ.create(E>0),emissiveAverage:e.IQ.create(0),tEmissiveGrid:e.IQ.create((0,t.z6)()),uEmissiveGridDim:e.IQ.create(i.eB.create(1,1,1)),uEmissiveGridTransform:e.IQ.create(i.Zb.create(0,0,0,1)),dEmissiveType:e.IQ.create(G),uEmissiveStrength:e.IQ.create(1)}}const C={array:new Uint8Array(1),width:1,height:1};function j(E){return E?(e.IQ.update(E.tEmissive,C),e.IQ.update(E.uEmissiveTexDim,i.ZY.create(1,1)),E):{tEmissive:e.IQ.create(C),uEmissiveTexDim:e.IQ.create(i.ZY.create(1,1)),dEmissive:e.IQ.create(!1),emissiveAverage:e.IQ.create(0),tEmissiveGrid:e.IQ.create((0,t.z6)()),uEmissiveGridDim:e.IQ.create(i.eB.create(1,1,1)),uEmissiveGridTransform:e.IQ.create(i.Zb.create(0,0,0,1)),dEmissiveType:e.IQ.create("groupInstance"),uEmissiveStrength:e.IQ.create(1)}}}),65237:((De,ue,r)=>{r.d(ue,{b:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

#define SMAASampleLevelZeroOffset(tex, coord, offset) texture2D(tex, coord + float(offset) * uTexSizeInv, 0.0)

#define SMAA_AREATEX_MAX_DISTANCE 16
#define SMAA_AREATEX_PIXEL_SIZE (1.0 / vec2(160.0, 560.0))
#define SMAA_AREATEX_SUBTEX_SIZE (1.0 / 7.0)

uniform sampler2D tEdges;
uniform sampler2D tArea;
uniform sampler2D tSearch;
uniform vec2 uTexSizeInv;

varying vec2 vUv;
varying vec4 vOffset[3];
varying vec2 vPixCoord;

#if __VERSION__ == 100
    vec2 round(vec2 x) {
        return sign(x) * floor(abs(x) + 0.5);
    }
#endif

float SMAASearchLength(sampler2D searchTex, vec2 e, float bias, float scale) {
    // Not required if searchTex accesses are set to point:
    // float2 SEARCH_TEX_PIXEL_SIZE = 1.0 / float2(66.0, 33.0);
    // e = float2(bias, 0.0) + 0.5 * SEARCH_TEX_PIXEL_SIZE +
    //     e * float2(scale, 1.0) * float2(64.0, 32.0) * SEARCH_TEX_PIXEL_SIZE;
    e.r = bias + e.r * scale;
    return 255.0 * texture2D(searchTex, e, 0.0).r;
}

float SMAASearchXLeft(sampler2D edgesTex, sampler2D searchTex, vec2 texCoord, float end) {
    /**
     * @PSEUDO_GATHER4
     * This texCoord has been offset by (-0.25, -0.125) in the vertex shader to
     * sample between edge, thus fetching four edges in a row.
     * Sampling with different offsets in each direction allows to disambiguate
     * which edges are active from the four fetched ones.
     */
    vec2 e = vec2(0.0, 1.0);

    for (int i = 0; i < dMaxSearchSteps; i++) { // WebGL port note: Changed while to for
        e = texture2D( edgesTex, texCoord, 0.0).rg;
        texCoord -= vec2(2.0, 0.0) * uTexSizeInv;
        if (!(texCoord.x > end && e.g > 0.8281 && e.r == 0.0)) break;
    }

    // We correct the previous (-0.25, -0.125) offset we applied:
    texCoord.x += 0.25 * uTexSizeInv.x;

    // The searches are bias by 1, so adjust the coords accordingly:
    texCoord.x += uTexSizeInv.x;

    // Disambiguate the length added by the last step:
    texCoord.x += 2.0 * uTexSizeInv.x; // Undo last step
    texCoord.x -= uTexSizeInv.x * SMAASearchLength(searchTex, e, 0.0, 0.5);

    return texCoord.x;
}

float SMAASearchXRight(sampler2D edgesTex, sampler2D searchTex, vec2 texCoord, float end) {
    vec2 e = vec2( 0.0, 1.0 );

    for (int i = 0; i < dMaxSearchSteps; i++) { // WebGL port note: Changed while to for
        e = texture2D(edgesTex, texCoord, 0.0).rg;
        texCoord += vec2(2.0, 0.0) * uTexSizeInv;
        if (!(texCoord.x < end && e.g > 0.8281 && e.r == 0.0)) break;
    }

    texCoord.x -= 0.25 * uTexSizeInv.x;
    texCoord.x -= uTexSizeInv.x;
    texCoord.x -= 2.0 * uTexSizeInv.x;
    texCoord.x += uTexSizeInv.x * SMAASearchLength( searchTex, e, 0.5, 0.5 );

    return texCoord.x;
}

float SMAASearchYUp(sampler2D edgesTex, sampler2D searchTex, vec2 texCoord, float end) {
    vec2 e = vec2( 1.0, 0.0 );

    for (int i = 0; i < dMaxSearchSteps; i++) { // WebGL port note: Changed while to for
        e = texture2D(edgesTex, texCoord, 0.0).rg;
        texCoord += vec2(0.0, 2.0) * uTexSizeInv; // WebGL port note: Changed sign
        if (!(texCoord.y > end && e.r > 0.8281 && e.g == 0.0)) break;
    }

    texCoord.y -= 0.25 * uTexSizeInv.y; // WebGL port note: Changed sign
    texCoord.y -= uTexSizeInv.y; // WebGL port note: Changed sign
    texCoord.y -= 2.0 * uTexSizeInv.y; // WebGL port note: Changed sign
    texCoord.y += uTexSizeInv.y * SMAASearchLength(searchTex, e.gr, 0.0, 0.5); // WebGL port note: Changed sign

    return texCoord.y;
}

float SMAASearchYDown(sampler2D edgesTex, sampler2D searchTex, vec2 texCoord, float end) {
    vec2 e = vec2( 1.0, 0.0 );

    for (int i = 0; i < dMaxSearchSteps; i++) { // WebGL port note: Changed while to for
        e = texture2D(edgesTex, texCoord, 0.0).rg;
        texCoord -= vec2( 0.0, 2.0 ) * uTexSizeInv; // WebGL port note: Changed sign
        if (!(texCoord.y < end && e.r > 0.8281 && e.g == 0.0)) break;
    }

    texCoord.y += 0.25 * uTexSizeInv.y; // WebGL port note: Changed sign
    texCoord.y += uTexSizeInv.y; // WebGL port note: Changed sign
    texCoord.y += 2.0 * uTexSizeInv.y; // WebGL port note: Changed sign
    texCoord.y -= uTexSizeInv.y * SMAASearchLength(searchTex, e.gr, 0.5, 0.5); // WebGL port note: Changed sign

    return texCoord.y;
}

vec2 SMAAArea(sampler2D areaTex, vec2 dist, float e1, float e2, float offset) {
    // Rounding prevents precision errors of bilinear filtering:
    vec2 texCoord = float(SMAA_AREATEX_MAX_DISTANCE) * round(4.0 * vec2(e1, e2)) + dist;

    // We do a scale and bias for mapping to texel space:
    texCoord = SMAA_AREATEX_PIXEL_SIZE * texCoord + (0.5 * SMAA_AREATEX_PIXEL_SIZE);

    // Move to proper place, according to the subpixel offset:
    texCoord.y += SMAA_AREATEX_SUBTEX_SIZE * offset;

    return texture2D(areaTex, texCoord, 0.0).rg;
}

vec4 SMAABlendingWeightCalculationPS(vec2 texCoord, vec2 pixCoord, vec4 offset[3], sampler2D edgesTex, sampler2D areaTex, sampler2D searchTex, ivec4 subsampleIndices) {
    vec4 weights = vec4(0.0, 0.0, 0.0, 0.0);

    vec2 e = texture2D(edgesTex, texCoord).rg;

    if (e.g > 0.0) { // Edge at north
        vec2 d;

        // Find the distance to the left:
        vec2 coords;
        coords.x = SMAASearchXLeft(edgesTex, searchTex, offset[0].xy, offset[2].x );
        coords.y = offset[1].y; // offset[1].y = texCoord.y - 0.25 * uTexSizeInv.y (@CROSSING_OFFSET)
        d.x = coords.x;

        // Now fetch the left crossing edges, two at a time using bilinear
        // filtering. Sampling at -0.25 (see @CROSSING_OFFSET) enables to
        // discern what value each edge has:
        float e1 = texture2D(edgesTex, coords, 0.0).r;

        // Find the distance to the right:
        coords.x = SMAASearchXRight(edgesTex, searchTex, offset[0].zw, offset[2].y);
        d.y = coords.x;

        // We want the distances to be in pixel units (doing this here allow to
        // better interleave arithmetic and memory accesses):
        d = d / uTexSizeInv.x - pixCoord.x;

        // SMAAArea below needs a sqrt, as the areas texture is compressed
        // quadratically:
        vec2 sqrt_d = sqrt(abs(d));

        // Fetch the right crossing edges:
        coords.y -= 1.0 * uTexSizeInv.y; // WebGL port note: Added
        float e2 = SMAASampleLevelZeroOffset(edgesTex, coords, ivec2(1, 0)).r;

        // Ok, we know how this pattern looks like, now it is time for getting
        // the actual area:
        weights.rg = SMAAArea(areaTex, sqrt_d, e1, e2, float(subsampleIndices.y));
    }

    if (e.r > 0.0) { // Edge at west
        vec2 d;

        // Find the distance to the top:
        vec2 coords;

        coords.y = SMAASearchYUp(edgesTex, searchTex, offset[1].xy, offset[2].z );
        coords.x = offset[0].x; // offset[1].x = texCoord.x - 0.25 * uTexSizeInv.x;
        d.x = coords.y;

        // Fetch the top crossing edges:
        float e1 = texture2D(edgesTex, coords, 0.0).g;

        // Find the distance to the bottom:
        coords.y = SMAASearchYDown(edgesTex, searchTex, offset[1].zw, offset[2].w);
        d.y = coords.y;

        // We want the distances to be in pixel units:
        d = d / uTexSizeInv.y - pixCoord.y;

        // SMAAArea below needs a sqrt, as the areas texture is compressed
        // quadratically:
        vec2 sqrt_d = sqrt(abs(d));

        // Fetch the bottom crossing edges:
        coords.y -= 1.0 * uTexSizeInv.y; // WebGL port note: Added
        float e2 = SMAASampleLevelZeroOffset(edgesTex, coords, ivec2(0, 1)).g;

        // Get the area for this direction:
        weights.ba = SMAAArea(areaTex, sqrt_d, e1, e2, float(subsampleIndices.x));
    }

    return weights;
}

void main() {
    gl_FragColor = SMAABlendingWeightCalculationPS(vUv, vPixCoord, vOffset, tEdges, tArea, tSearch, ivec4(0.0));
}
`}),65981:((De,ue,r)=>{r.d(ue,{t:()=>j});var e=r(1209),i=r(68947),T=r(69731),t=r(44059),M=r(23144);const d=new Uint16Array([0,1,2,1,3,2]),_=i.Gm.add3,x=i.Gm.add2,C=i.Gm.add;var j;(function(E){function G(z={},P=2048,b=1024,V){P*=2,b*=2;const h=i.Gm.create(Float32Array,3,b,V?V.centerBuffer.ref.value:P),y=i.Gm.create(Float32Array,2,b,V?V.mappingBuffer.ref.value:P),p=i.Gm.create(Float32Array,1,b,V?V.depthBuffer.ref.value:P),v=i.Gm.create(Uint32Array,3,b,V?V.indexBuffer.ref.value:P),m=i.Gm.create(Float32Array,1,b,V?V.groupBuffer.ref.value:P),g=i.Gm.create(Float32Array,2,b,V?V.tcoordBuffer.ref.value:P),f={...e.t.getDefaultValues(T.E.Params),...z},{attachment:u,background:l,backgroundMargin:A,tether:c,tetherLength:D,tetherBaseWidth:F}=f,a=(0,t.pS)(f),B=1/2.5*A,O=a.buffer/a.lineHeight,k=(H,I,L,Q,S)=>{_(h,H,I,L),C(p,Q),C(m,S)};return{add:(H,I,L,Q,S,W,X)=>{let w=0;const Z=H.length;for(let ee=0;ee<Z;++ee){const ae=a.get(H[ee]);w+=ae.nw-2*O}const R=1/1.25;let K,o;if(u.startsWith("top")?K=R:u.startsWith("middle")?K=R/2:K=0,u.endsWith("right")?o=w:u.endsWith("center")?o=w/2:o=0,c)switch(u){case"bottom-left":o-=D/2+B+.1,K-=D/2+B;break;case"bottom-center":K-=D+B;break;case"bottom-right":o+=D/2+B+.1,K-=D/2+B;break;case"middle-left":o-=D+B+.1;break;case"middle-center":break;case"middle-right":o+=D+B+.1;break;case"top-left":o-=D/2+B+.1,K+=D/2+B;break;case"top-center":K+=D+B;break;case"top-right":o+=D/2+B+.1,K+=D/2+B;break}const s=(-o-B-.1)*W,se=(w-o+B+.1)*W,ce=.5-K-O*.5,$=(ce+R/2+B)*W,U=(ce-R/2-B)*W;if(l){x(y,s,$),x(y,s,U),x(y,se,$),x(y,se,U);const ee=h.elementCount;for(let ae=0;ae<4;++ae)x(g,10,10),k(I,L,Q,S,X);_(v,ee+d[0],ee+d[1],ee+d[2]),_(v,ee+d[3],ee+d[4],ee+d[5])}if(c){let ee,ae,J,oe,Y,ie,n,N;const re=D*W,le=F*W;switch(u){case"bottom-left":ee=s-re/2,J=s+le/2,Y=s,n=s,ae=U-re/2,oe=U,ie=U+le/2,N=U;break;case"bottom-center":ee=0,J=le/2,Y=-le/2,n=0,ae=U-re,oe=U,ie=U,N=U;break;case"bottom-right":ee=se+re/2,J=se,Y=se-le/2,n=se,ae=U-re/2,oe=U+le/2,ie=U,N=U;break;case"middle-left":ee=s-re,J=s,Y=s,n=s,ae=0,oe=-le/2,ie=le/2,N=0;break;case"middle-center":ee=0,J=0,Y=0,n=0,ae=0,oe=0,ie=0,N=0;break;case"middle-right":ee=se+re,J=se,Y=se,n=se,ae=0,oe=le/2,ie=-le/2,N=0;break;case"top-left":ee=s-re/2,J=s+le/2,Y=s,n=s,ae=$+re/2,oe=$,ie=$-le/2,N=$;break;case"top-center":ee=0,J=le/2,Y=-le/2,n=0,ae=$+re,oe=$,ie=$,N=$;break;case"top-right":ee=se+re/2,J=se,Y=se-le/2,n=se,ae=$+re/2,oe=$-le/2,ie=$,N=$;break;default:(0,M.dr)(u)}x(y,ee,ae),x(y,J,oe),x(y,Y,ie),x(y,n,N);const me=h.elementCount;for(let Te=0;Te<4;++Te)x(g,10,10),k(I,L,Q,S,X);_(v,me,me+1,me+3),_(v,me,me+3,me+2)}o+=O,K+=O;let q=0;for(let ee=0;ee<Z;++ee){const ae=a.get(H[ee]),J=(q-o)*W,oe=(q+ae.nw-o)*W,Y=(ae.nh-K)*W,ie=-K*W;x(y,J,Y),x(y,J,ie),x(y,oe,Y),x(y,oe,ie);const n=a.texture.width,N=a.texture.height;x(g,ae.x/n,ae.y/N),x(g,ae.x/n,(ae.y+ae.h)/N),x(g,(ae.x+ae.w)/n,ae.y/N),x(g,(ae.x+ae.w)/n,(ae.y+ae.h)/N),q+=ae.nw-2*O;const re=h.elementCount;for(let le=0;le<4;++le)k(I,L,Q,S,X);_(v,re+d[0],re+d[1],re+d[2]),_(v,re+d[3],re+d[4],re+d[5])}},getText:()=>{const H=a.texture,I=i.Gm.compact(h,!0),L=i.Gm.compact(y,!0),Q=i.Gm.compact(p,!0),S=i.Gm.compact(v,!0),W=i.Gm.compact(m,!0),X=i.Gm.compact(g,!0);return T.E.create(H,I,L,Q,S,W,X,v.elementCount/2,V)}}}E.create=G})(j||(j={}))}),66024:((De,ue,r)=>{r.d(ue,{E:()=>m});var e=r(35427),i=r(68947);const T=(0,e.eB)(),t=(0,e.eB)(),M=(0,e.eB)(),d=(0,e.eB)(),_=(0,e.eB)(),x=(0,e.eB)();function C(g,f,u,l,A){g[0]=f[0]*l+u[0]*A,g[1]=f[1]*l+u[1]*A,g[2]=f[2]*l+u[2]*A}function j(g,f,u,l,A,c){g[0]=f[0]*A+u[0]*c+l[0],g[1]=f[1]*A+u[1]*c+l[1],g[2]=f[2]*A+u[2]*c+l[2]}const E=e.eB.fromArray,G=e.eB.normalize,z=e.eB.scaleAndAdd,P=e.eB.cross,b=e.eB.slerp,V=e.eB.dot,h=e.eB.unitX,y=i.Gm.add3,p=new Map;function v(g,f){const u=f?1:0,l=(0,i.m1)(g,u);if(!p.has(l)){const A=[],c=[];for(let D=0;D<g;++D){const F=(D*2+u)/g*Math.PI;A[D]=Math.cos(F),c[D]=Math.sin(F)}p.set(l,{cos:A,sin:c})}return p.get(l)}function m(g,f,u,l,A,c,D,F,a,B,O,k=!1){const{currentGroup:H,vertices:I,normals:L,indices:Q,groups:S}=g;let W=I.elementCount;const{cos:X,sin:w}=v(c,O==="rounded"),Z=Math.round(c/4),R=Z*3,K=k&&A&&(a||B);let o;const s=K&&a&&B;s&&(o=A/2);for(let $=0;$<=A;++$){const U=$*3;E(_,u,U),E(x,l,U),E(d,f,U);let q=D[$],ee=F[$],ae;if(K){const oe=s?$<=o:a;s?ae=Math.max(Number.EPSILON,Math.sqrt(1-Math.pow((oe?o-$:$-o)/o,2))):ae=Math.max(Number.EPSILON,Math.sqrt(1-Math.pow((oe?A-$:$)/A,2))),q*=ae,ee*=ae,P(t,oe?x:_,oe?_:x),G(t,t)}const J=O==="rounded"&&ee>q;for(let oe=0;oe<c;++oe){if(J){j(M,_,x,d,q*X[oe],q*w[oe]);const Y=V(x,h)<0?oe<Z||oe>=R?ee-q:-ee+q:oe>=Z&&oe<R?-ee+q:ee-q;z(M,M,_,Y),oe===Z||oe===Z-1?C(T,_,x,0,1):oe===R||oe===R-1?C(T,_,x,0,-1):C(T,_,x,X[oe],w[oe])}else j(M,_,x,d,ee*X[oe],q*w[oe]),C(T,_,x,q*X[oe],ee*w[oe]);G(T,T),y(I,M[0],M[1],M[2]),K&&b(T,t,T,ae),y(L,T[0],T[1],T[2])}}const se=Math.round(c/2);for(let $=0;$<A;++$){for(let U=0;U<se;++U)y(Q,W+$*c+(U+1)%c,W+($+1)*c+(U+1)%c,W+$*c+U),y(Q,W+($+1)*c+(U+1)%c,W+($+1)*c+U,W+$*c+U);for(let U=se;U<c;++U)y(Q,W+$*c+(U+1)%c,W+($+1)*c+U,W+$*c+U),y(Q,W+($+1)*c+(U+1)%c,W+($+1)*c+U,W+$*c+(U+1)%c)}if(a){const U=I.elementCount;E(_,u,0),E(x,l,0),E(d,f,0),P(T,x,_),y(I,d[0],d[1],d[2]),y(L,T[0],T[1],T[2]);const q=K?0:D[0];let ee=K?0:F[0];const ae=O==="rounded"&&ee>q;ae&&(ee-=q),W=I.elementCount;for(let J=0;J<c;++J)ae?(j(M,_,x,d,q*X[J],q*w[J]),z(M,M,_,J<Z||J>=R?ee:-ee)):j(M,_,x,d,ee*X[J],q*w[J]),y(I,M[0],M[1],M[2]),y(L,T[0],T[1],T[2]),y(Q,W+(J+1)%c,W+J,U)}if(B){const $=A*3,U=I.elementCount;E(_,u,$),E(x,l,$),E(d,f,$),P(T,_,x),y(I,d[0],d[1],d[2]),y(L,T[0],T[1],T[2]);const q=K?0:D[A];let ee=K?0:F[A];const ae=O==="rounded"&&ee>q;ae&&(ee-=q),W=I.elementCount;for(let J=0;J<c;++J)ae?(j(M,_,x,d,q*X[J],q*w[J]),z(M,M,_,J<Z||J>=R?ee:-ee)):j(M,_,x,d,ee*X[J],q*w[J]),y(I,M[0],M[1],M[2]),y(L,T[0],T[1],T[2]),y(Q,W+J,W+(J+1)%c,U)}const ce=(A+1)*c+(a?c+1:0)+(B?c+1:0);i.Gm.addRepeat(S,ce,H)}}),68749:((De,ue,r)=>{r.d(ue,{j:()=>i});const e={radius:1,segments:36,thetaStart:0,thetaLength:Math.PI*2};function i(T){const{radius:t,segments:M,thetaStart:d,thetaLength:_}={...e,...T},x=_===Math.PI*2,C=x?M+1:M+2,j=new Float32Array(C*3),E=new Float32Array(C*3),G=new Uint32Array(M*3);j[0]=0,j[1]=0,j[2]=0,E[0]=0,E[1]=1,E[2]=0;for(let z=0,P=3;z<M;++z,P+=3){const b=d+z/M*_;j[P]=t*Math.sin(b),j[P+1]=0,j[P+2]=t*Math.cos(b),E[P]=0,E[P+1]=1,E[P+2]=0}for(let z=1,P=0;z<M;++z,P+=3)G[P]=z,G[P+1]=z+1,G[P+2]=0;if(x){const z=(M-1)*3;G[z]=M,G[z+1]=1,G[z+2]=0}else{const z=d+_,P=(M+1)*3;j[P]=t*Math.sin(z),j[P+1]=0,j[P+2]=t*Math.cos(z),E[P]=0,E[P+1]=1,E[P+2]=0;const b=(M-1)*3;G[b]=M,G[b+1]=M+1,G[b+2]=0}return{vertices:j,normals:E,indices:G}}}),69314:((De,ue,r)=>{r.d(ue,{V:()=>G});var e=r(61671),i=r(79143),T=r(69731),t=r(35143),M=r(97581),d=r(49035),_=r(7305),x=r(39251),C=r(95139),j=r(18975),E=r(14299),G;(function(z){function P(p){switch(p.kind){case"mesh":return p.triangleCount*3;case"points":return p.pointCount;case"spheres":return p.sphereCount*2*3;case"cylinders":return p.cylinderCount*4*3;case"text":return p.charCount*2*3;case"lines":return p.lineCount*2*3;case"direct-volume":return 36;case"image":return 6;case"texture-mesh":return p.vertexCount}}z.getDrawCount=P;function b(p){switch(p.kind){case"mesh":return p.vertexCount;case"points":return p.pointCount;case"spheres":return p.sphereCount*6;case"cylinders":return p.cylinderCount*6;case"text":return p.charCount*4;case"lines":return p.vertexCount;case"direct-volume":const[v,m,g]=p.gridDimension.ref.value;return v*m*g;case"image":return 4;case"texture-mesh":return p.vertexCount}}z.getVertexCount=b;function V(p){switch(p.kind){case"mesh":case"points":case"spheres":case"cylinders":case"text":case"lines":return P(p)===0?0:(0,_._M)(p.groupBuffer.ref.value)+1;case"direct-volume":return 1;case"image":return(0,E.fE)(p.groupTexture.ref.value.array,4)+1;case"texture-mesh":return p.groupCount}}z.getGroupCount=V;function h(p){switch(p.kind){case"mesh":return e.e.Utils;case"points":return i.O.Utils;case"spheres":return d.v.Utils;case"cylinders":return j.S.Utils;case"text":return T.E.Utils;case"lines":return t.q.Utils;case"direct-volume":return M.E.Utils;case"image":return C._V.Utils;case"texture-mesh":return x.X.Utils}}z.getUtils=h;function y(p,v){return v==="instance"&&p.nonInstanceable?"group":v}z.getGranularity=y})(G||(G={}))}),69731:((De,ue,r)=>{r.d(ue,{E:()=>f});var e=r(1209),i=r(78589),T=r(36388),t=r(35292),M=r(44512),d=r(85777),_=r(54802),x=r(72562),C=r(3060),j=r(12842),E=r(35427),G=r(44059),z=r(67875),P=r(28423),b=r(37087),V=r(89025),h=r(68947),y=r(45739),p=r(8497),v=r(56143),m=r(61978),g=r(60860),f;(function(l){function A(S,W,X,w,Z,R,K,o,s){return s?a(S,W,X,w,Z,R,K,o,s):F(S,W,X,w,Z,R,K,o)}l.create=A;function c(S){const W=S?S.fontTexture.ref.value:(0,C.xg)(0,1,Uint8Array),X=S?S.centerBuffer.ref.value:new Float32Array(0),w=S?S.mappingBuffer.ref.value:new Float32Array(0),Z=S?S.depthBuffer.ref.value:new Float32Array(0),R=S?S.indexBuffer.ref.value:new Uint32Array(0),K=S?S.groupBuffer.ref.value:new Float32Array(0),o=S?S.tcoordBuffer.ref.value:new Float32Array(0);return A(W,X,w,Z,R,K,o,0,S)}l.createEmpty=c;function D(S){return(0,h.TI)([S.charCount,S.fontTexture.ref.version,S.centerBuffer.ref.version,S.mappingBuffer.ref.version,S.depthBuffer.ref.version,S.indexBuffer.ref.version,S.groupBuffer.ref.version,S.tcoordBuffer.ref.version])}function F(S,W,X,w,Z,R,K,o){const s=(0,x.f8)();let se,ce=-1,$=-1;const U={kind:"text",charCount:o,fontTexture:i.IQ.create(S),centerBuffer:i.IQ.create(W),mappingBuffer:i.IQ.create(X),depthBuffer:i.IQ.create(w),indexBuffer:i.IQ.create(Z),groupBuffer:i.IQ.create(R),tcoordBuffer:i.IQ.create(K),get boundingSphere(){const q=D(U);if(q!==ce){const ee=(0,C.sL)(U.centerBuffer.ref.value,U.charCount*4,4);x.f8.copy(s,ee),ce=q}return s},get groupMapping(){return U.groupBuffer.ref.version!==$&&(se=(0,y.AA)(U.groupBuffer.ref.value,U.charCount,4),$=U.groupBuffer.ref.version),se},setBoundingSphere(q){x.f8.copy(s,q),ce=D(U)},hasBoundingSphere(){return ce===D(U)}};return U}function a(S,W,X,w,Z,R,K,o,s){return s.charCount=o,i.IQ.update(s.fontTexture,S),i.IQ.update(s.centerBuffer,W),i.IQ.update(s.mappingBuffer,X),i.IQ.update(s.depthBuffer,w),i.IQ.update(s.indexBuffer,Z),i.IQ.update(s.groupBuffer,R),i.IQ.update(s.tcoordBuffer,K),s}l.Params={...P.iy.Params,...G.nZ,sizeFactor:e.t.Numeric(1,{min:0,max:10,step:.1}),borderWidth:e.t.Numeric(0,{min:0,max:.5,step:.01}),borderColor:e.t.Color(_.s.grey),offsetX:e.t.Numeric(0,{min:0,max:10,step:.1}),offsetY:e.t.Numeric(0,{min:0,max:10,step:.1}),offsetZ:e.t.Numeric(0,{min:0,max:10,step:.1}),background:e.t.Boolean(!1),backgroundMargin:e.t.Numeric(.2,{min:0,max:1,step:.01}),backgroundColor:e.t.Color(_.s.grey),backgroundOpacity:e.t.Numeric(1,{min:0,max:1,step:.01}),tether:e.t.Boolean(!1),tetherLength:e.t.Numeric(1,{min:0,max:5,step:.1}),tetherBaseWidth:e.t.Numeric(.3,{min:0,max:1,step:.01}),attachment:e.t.Select("middle-center",[["bottom-left","bottom-left"],["bottom-center","bottom-center"],["bottom-right","bottom-right"],["middle-left","middle-left"],["middle-center","middle-center"],["middle-right","middle-right"],["top-left","top-left"],["top-center","top-center"],["top-right","top-right"]])},l.Utils={Params:l.Params,createEmpty:c,createValues:O,createValuesSimple:k,updateValues:H,updateBoundingSphere:I,createRenderableState:L,updateRenderableState:Q,createPositionIterator:B};function B(S,W){const X=S.charCount*4,w=W.instanceCount.ref.value,Z=(0,T.tu)(),R=Z.position,K=S.centerBuffer.ref.value,o=W.aTransform.ref.value,s=(se,ce)=>(ce<0?E.eB.fromArray(R,K,se*3):E.eB.transformMat4Offset(R,K,o,0,se*3,ce*16),Z);return(0,T.iQ)(X,w,4,s)}function O(S,W,X,w,Z){const{instanceCount:R,groupCount:K}=X,o=B(S,W),s=(0,t.D1)(X,o,w.color),se=(0,M.v3)(X,o,w.size),ce=(0,P.Y3)(Z.instanceGranularity,K,R)?(0,d.Km)(R,"instance"):(0,d.Km)(R*K,"groupInstance"),$=(0,b.WG)(),U=(0,V.MD)(),q=(0,m.JS)(),ee=(0,v.IB)(),ae=(0,p.EN)(),J=(0,g.RV)(),oe={drawCount:S.charCount*2*3,vertexCount:S.charCount*4,groupCount:K,instanceCount:R},Y=(0,M.yx)(se)*Z.sizeFactor,ie=u(S.mappingBuffer.ref.value,S.depthBuffer.ref.value,S.charCount,Y),n=x.f8.expand((0,x.f8)(),S.boundingSphere,ie),N=(0,C.Ax)(n,W.aTransform.ref.value,R,0);return{dGeometryType:i.IQ.create("text"),aPosition:S.centerBuffer,aMapping:S.mappingBuffer,aDepth:S.depthBuffer,aGroup:S.groupBuffer,elements:S.indexBuffer,boundingSphere:i.IQ.create(N),invariantBoundingSphere:i.IQ.create(n),uInvariantBoundingSphere:i.IQ.create(E.Zb.ofSphere(n)),...s,...se,...ce,...$,...U,...q,...ee,...ae,...J,...W,aTexCoord:S.tcoordBuffer,tFont:S.fontTexture,padding:i.IQ.create(ie),...P.iy.createValues(Z,oe),uSizeFactor:i.IQ.create(Z.sizeFactor),uBorderWidth:i.IQ.create((0,z.qE)(Z.borderWidth,0,.5)),uBorderColor:i.IQ.create(j.Q1.toArrayNormalized(Z.borderColor,E.eB.zero(),0)),uOffsetX:i.IQ.create(Z.offsetX),uOffsetY:i.IQ.create(Z.offsetY),uOffsetZ:i.IQ.create(Z.offsetZ),uBackgroundColor:i.IQ.create(j.Q1.toArrayNormalized(Z.backgroundColor,E.eB.zero(),0)),uBackgroundOpacity:i.IQ.create(Z.backgroundOpacity)}}function k(S,W,X,w,Z){const R=P.iy.createSimple(X,w,Z),K={...e.t.getDefaultValues(l.Params),...W};return O(S,R.transform,R.locationIterator,R.theme,K)}function H(S,W){P.iy.updateValues(S,W),i.IQ.updateIfChanged(S.uSizeFactor,W.sizeFactor),i.IQ.updateIfChanged(S.uBorderWidth,W.borderWidth),j.Q1.fromNormalizedArray(S.uBorderColor.ref.value,0)!==W.borderColor&&(j.Q1.toArrayNormalized(W.borderColor,S.uBorderColor.ref.value,0),i.IQ.update(S.uBorderColor,S.uBorderColor.ref.value)),i.IQ.updateIfChanged(S.uOffsetX,W.offsetX),i.IQ.updateIfChanged(S.uOffsetY,W.offsetY),i.IQ.updateIfChanged(S.uOffsetZ,W.offsetZ),j.Q1.fromNormalizedArray(S.uBackgroundColor.ref.value,0)!==W.backgroundColor&&(j.Q1.toArrayNormalized(W.backgroundColor,S.uBackgroundColor.ref.value,0),i.IQ.update(S.uBackgroundColor,S.uBackgroundColor.ref.value)),i.IQ.updateIfChanged(S.uBackgroundOpacity,W.backgroundOpacity)}function I(S,W){const X=(0,M.yx)(S)*S.uSizeFactor.ref.value,w=u(S.aMapping.ref.value,S.aDepth.ref.value,W.charCount,X),Z=x.f8.expand((0,x.f8)(),W.boundingSphere,w),R=(0,C.Ax)(Z,S.aTransform.ref.value,S.instanceCount.ref.value,0);x.f8.equals(R,S.boundingSphere.ref.value)||i.IQ.update(S.boundingSphere,R),x.f8.equals(Z,S.invariantBoundingSphere.ref.value)||(i.IQ.update(S.invariantBoundingSphere,Z),i.IQ.update(S.uInvariantBoundingSphere,E.Zb.fromSphere(S.uInvariantBoundingSphere.ref.value,Z))),i.IQ.update(S.padding,w)}function L(S){const W=P.iy.createRenderableState(S);return Q(W,S),W}function Q(S,W){P.iy.updateRenderableState(S,W),S.pickable=!1,S.opaque=!1,S.writeDepth=!0}})(f||(f={}));function u(l,A,c,D){let F=0,a=0,B=0;for(let O=0,k=c*4;O<k;++O){const H=2*O,I=Math.abs(l[H]);I>F&&(F=I);const L=Math.abs(l[H+1]);L>a&&(a=L);const Q=Math.abs(A[O]);Q>B&&(B=Q)}return Math.max(B,D*Math.sqrt(F*F+a*a))}}),73003:((De,ue,r)=>{r.d(ue,{n:()=>e});function e(i,T,t=-1){const M=new Float32Array(i*3),d=t===-1?i<=4?Math.sqrt(2)/2:.6:t,_=T?1:0;for(let x=0,C=i;x<C;++x){const j=(x*2+_)/i*Math.PI;M[x*3]=Math.cos(j)*d,M[x*3+1]=Math.sin(j)*d,M[x*3+2]=0}return M}}),73051:((De,ue,r)=>{r.d(ue,{I:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

#include common


uniform sampler2D tDepth;
uniform sampler2D tDepthHalf;
uniform sampler2D tDepthQuarter;

#if defined(dIncludeTransparent)
    uniform sampler2D tDepthTransparent;
    uniform sampler2D tDepthHalfTransparent;
    uniform sampler2D tDepthQuarterTransparent;
#endif

uniform int uTransparencyFlag;

uniform vec2 uTexSize;
uniform vec4 uBounds;

uniform vec3 uSamples[dNSamples];

uniform mat4 uProjection;
uniform mat4 uInvProjection;

#ifdef dMultiScale
    uniform float uLevelRadius[dLevels];
    uniform float uLevelBias[dLevels];
    uniform float uNearThreshold;
    uniform float uFarThreshold;
#else
    uniform float uRadius;
#endif
uniform float uBias;

float smootherstep(float edge0, float edge1, float x) {
    x = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
    return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
}

float noise(const in vec2 coords) {
    float a = 12.9898;
    float b = 78.233;
    float c = 43758.5453;
    float dt = dot(coords, vec2(a,b));
    float sn = mod(dt, PI);
    return abs(fract(sin(sn) * c)); // is abs necessary?
}

vec2 getNoiseVec2(const in vec2 coords) {
    return vec2(noise(coords), noise(coords + vec2(PI, 2.71828)));
}

bool isBackground(const in float depth) {
    return depth == 1.0;
}

bool isOutsideBounds(const in vec2 coords) {
    return coords.x < uBounds.x || coords.x > uBounds.z || coords.y < uBounds.y || coords.y > uBounds.w;
}

float getDepth(const in vec2 coords, const in int transparentFlag) {
    if (transparentFlag == 1){
        #if defined(dIncludeTransparent)
            return unpackRGBAToDepthWithAlpha(texture2D(tDepthTransparent, coords)).x;
        #else
            return 1.0;
        #endif
    } else {
        #ifdef depthTextureSupport
            return texture2D(tDepth, coords).r;
        #else
            return unpackRGBAToDepth(texture2D(tDepth, coords));
        #endif
    }
}

#if defined(dIncludeTransparent)
    vec2 getDepthTransparentWithAlpha(const in vec2 coords){
        return unpackRGBAToDepthWithAlpha(texture2D(tDepthTransparent, coords));
    }
#endif

#define dQuarterThreshold 0.1
#define dHalfThreshold 0.05

float getMappedDepth(const in vec2 coords, const in vec2 selfCoords) {
    float d = distance(coords, selfCoords);
    #ifdef depthTextureSupport
        if (d > dQuarterThreshold) {
            return texture2D(tDepthQuarter, coords).r;
        } else if (d > dHalfThreshold) {
            return texture2D(tDepthHalf, coords).r;
        } else {
            return texture2D(tDepth, coords).r;
        }
    #else
        if (d > dQuarterThreshold) {
            return unpackRGBAToDepth(texture2D(tDepthQuarter, coords));
        } else if (d > dHalfThreshold) {
            return unpackRGBAToDepth(texture2D(tDepthHalf, coords));
        } else {
            return unpackRGBAToDepth(texture2D(tDepth, coords));
        }
    #endif
}

#if defined(dIncludeTransparent)
    vec2 getMappedDepthTransparentWithAlpha(const in vec2 coords, const in vec2 selfCoords) {
        float d = distance(coords, selfCoords);
        if (d > dQuarterThreshold) {
            return unpackRGBAToDepthWithAlpha(texture2D(tDepthQuarterTransparent, coords));
        } else if (d > dHalfThreshold) {
            return unpackRGBAToDepthWithAlpha(texture2D(tDepthHalfTransparent, coords));
        } else {
            return unpackRGBAToDepthWithAlpha(texture2D(tDepthTransparent, coords));
        }
    }
#endif

// adapted from https://gist.github.com/bgolus/a07ed65602c009d5e2f753826e8078a0
vec3 viewNormalAtPixelPositionAccurate(const in vec2 vpos, const in int transparentFlag) {
    // current pixel's depth
    float c = getDepth(vpos, transparentFlag);

    // get current pixel's view space position
    vec3 viewSpacePos_c = screenSpaceToViewSpace(vec3(vpos, c), uInvProjection);

    // get view space position at 1 pixel offsets in each major direction
    vec3 viewSpacePos_l = screenSpaceToViewSpace(vec3(vpos + vec2(-1.0, 0.0) / uTexSize, getDepth(vpos + vec2(-1.0, 0.0) / uTexSize, transparentFlag)), uInvProjection);
    vec3 viewSpacePos_r = screenSpaceToViewSpace(vec3(vpos + vec2( 1.0, 0.0) / uTexSize, getDepth(vpos + vec2( 1.0, 0.0) / uTexSize, transparentFlag)), uInvProjection);
    vec3 viewSpacePos_d = screenSpaceToViewSpace(vec3(vpos + vec2( 0.0,-1.0) / uTexSize, getDepth(vpos + vec2( 0.0,-1.0) / uTexSize, transparentFlag)), uInvProjection);
    vec3 viewSpacePos_u = screenSpaceToViewSpace(vec3(vpos + vec2( 0.0, 1.0) / uTexSize, getDepth(vpos + vec2( 0.0, 1.0) / uTexSize, transparentFlag)), uInvProjection);

    // get the difference between the current and each offset position
    vec3 l = viewSpacePos_c - viewSpacePos_l;
    vec3 r = viewSpacePos_r - viewSpacePos_c;
    vec3 d = viewSpacePos_c - viewSpacePos_d;
    vec3 u = viewSpacePos_u - viewSpacePos_c;

    // get depth values at 1 & 2 pixels offsets from current along the horizontal axis
    vec4 H = vec4(
        getDepth(vpos + vec2(-1.0, 0.0) / uTexSize, transparentFlag),
        getDepth(vpos + vec2( 1.0, 0.0) / uTexSize, transparentFlag),
        getDepth(vpos + vec2(-2.0, 0.0) / uTexSize, transparentFlag),
        getDepth(vpos + vec2( 2.0, 0.0) / uTexSize, transparentFlag)
    );

    // get depth values at 1 & 2 pixels offsets from current along the vertical axis
    vec4 V = vec4(
        getDepth(vpos + vec2(0.0,-1.0) / uTexSize, transparentFlag),
        getDepth(vpos + vec2(0.0, 1.0) / uTexSize, transparentFlag),
        getDepth(vpos + vec2(0.0,-2.0) / uTexSize, transparentFlag),
        getDepth(vpos + vec2(0.0, 2.0) / uTexSize, transparentFlag)
    );

    // current pixel's depth difference from slope of offset depth samples
    // differs from original article because we're using non-linear depth values
    // see article's comments
    vec2 he = abs((2.0 * H.xy - H.zw) - c);
    vec2 ve = abs((2.0 * V.xy - V.zw) - c);

    // pick horizontal and vertical diff with the smallest depth difference from slopes
    vec3 hDeriv = he.x < he.y ? l : r;
    vec3 vDeriv = ve.x < ve.y ? d : u;

    // get view space normal from the cross product of the best derivatives
    vec3 viewNormal = normalize(cross(hDeriv, vDeriv));

    return viewNormal;
}

float getPixelSize(const in vec2 coords, const in float depth) {
    vec3 viewPos0 = screenSpaceToViewSpace(vec3(coords, depth), uInvProjection);
    vec3 viewPos1 = screenSpaceToViewSpace(vec3(coords + vec2(1.0, 0.0) / uTexSize, depth), uInvProjection);
    return distance(viewPos0, viewPos1);
}

// StarCraft II Ambient Occlusion by [Filion and McNaughton 2008]
void main(void) {
    vec2 invTexSize = 1.0 / uTexSize;
    vec2 selfCoords = gl_FragCoord.xy * invTexSize;
    float selfDepth = getDepth(selfCoords, uTransparencyFlag);
    vec2 selfPackedDepth = packUnitIntervalToRG(selfDepth);

    if (isBackground(selfDepth)) {
        gl_FragColor = vec4(packUnitIntervalToRG(1.0), selfPackedDepth);
        return;
    }

    vec3 selfViewNormal = viewNormalAtPixelPositionAccurate(selfCoords, uTransparencyFlag);
    vec3 selfViewPos = screenSpaceToViewSpace(vec3(selfCoords, selfDepth), uInvProjection);

    vec3 randomVec = normalize(vec3(getNoiseVec2(selfCoords) * 2.0 - 1.0, 0.0));
    vec3 tangent = normalize(randomVec - selfViewNormal * dot(randomVec, selfViewNormal));
    vec3 bitangent = cross(selfViewNormal, tangent);
    mat3 TBN = mat3(tangent, bitangent, selfViewNormal);

    float occlusion = 0.0;
    #ifdef dMultiScale
        float pixelSize = getPixelSize(selfCoords, selfDepth);

        for(int l = 0; l < dLevels; l++) {
            // TODO: smooth transition
            if (pixelSize * uNearThreshold > uLevelRadius[l]) continue;
            if (pixelSize * uFarThreshold < uLevelRadius[l]) continue;

            float nSamples = float(dNSamples);
            float levelOcclusion = 0.0;
            for(int i = 0; i < dNSamples; i++) {
                // get sample position:
                vec3 sampleViewPos = TBN * uSamples[i];
                sampleViewPos = selfViewPos + sampleViewPos * uLevelRadius[l];

                // project sample position:
                vec4 offset = vec4(sampleViewPos, 1.0);
                offset = uProjection * offset;
                offset.xyz = (offset.xyz / offset.w) * 0.5 + 0.5;
                if (isOutsideBounds(offset.xy)) {
                    nSamples -= 1.0;
                    continue;
                }

                // get sample depth:
                float sampleOcc = 0.0;
                #ifdef dIllumination
                    if (uTransparencyFlag == 1) {
                #endif
                        float sampleDepth = getMappedDepth(offset.xy, selfCoords);
                        if (!isBackground(sampleDepth)) {
                            float sampleViewZ = screenSpaceToViewSpace(vec3(offset.xy, sampleDepth), uInvProjection).z;
                            sampleOcc = step(sampleViewPos.z + 0.025, sampleViewZ) * smootherstep(0.0, 1.0, uLevelRadius[l] / abs(selfViewPos.z - sampleViewZ)) * uLevelBias[l];
                        }
                #ifdef dIllumination
                    }
                #endif
                #if defined(dIncludeTransparent)
                    vec2 sampleDepthWithAlpha = getMappedDepthTransparentWithAlpha(offset.xy, selfCoords);
                    if (!isBackground(sampleDepthWithAlpha.x))  {
                        float sampleViewZWithAlpha = screenSpaceToViewSpace(vec3(offset.xy, sampleDepthWithAlpha.x), uInvProjection).z;
                        sampleOcc = max(sampleOcc, step(sampleViewPos.z + 0.025, sampleViewZWithAlpha) * smootherstep(0.0, 1.0, uLevelRadius[l] / abs(selfViewPos.z - sampleViewZWithAlpha)) * uLevelBias[l] * sampleDepthWithAlpha.y);
                    }
                #endif

                levelOcclusion += sampleOcc;
            }
            levelOcclusion /= nSamples;
            occlusion = max(occlusion, levelOcclusion);
        }
    #else
        float nSamples = float(dNSamples);
        for(int i = 0; i < dNSamples; i++) {
            vec3 sampleViewPos = TBN * uSamples[i];
            sampleViewPos = selfViewPos + sampleViewPos * uRadius;

            vec4 offset = vec4(sampleViewPos, 1.0);
            offset = uProjection * offset;
            offset.xyz = (offset.xyz / offset.w) * 0.5 + 0.5;
            if (isOutsideBounds(offset.xy)) {
                nSamples -= 1.0;
                continue;
            }

            float sampleOcc = 0.0;
            #ifdef dIllumination
                if (uTransparencyFlag == 1) {
            #endif
                    // NOTE: using getMappedDepth here causes issues on some mobile devices
                    float sampleDepth = getDepth(offset.xy, 0);
                    if (!isBackground(sampleDepth)) {
                        float sampleViewZ = screenSpaceToViewSpace(vec3(offset.xy, sampleDepth), uInvProjection).z;
                        sampleOcc = step(sampleViewPos.z + 0.025, sampleViewZ) * smootherstep(0.0, 1.0, uRadius / abs(selfViewPos.z - sampleViewZ));
                    }
            #ifdef dIllumination
                }
            #endif
            #if defined(dIncludeTransparent)
                vec2 sampleDepthWithAlpha = getDepthTransparentWithAlpha(offset.xy);
                if (!isBackground(sampleDepthWithAlpha.x)) {
                    float sampleViewZWithAlpha = screenSpaceToViewSpace(vec3(offset.xy, sampleDepthWithAlpha.x), uInvProjection).z;
                    sampleOcc = max(sampleOcc, step(sampleViewPos.z + 0.025, sampleViewZWithAlpha) * smootherstep(0.0, 1.0, uRadius / abs(selfViewPos.z - sampleViewZWithAlpha)) * sampleDepthWithAlpha.y);
                }
            #endif

            occlusion += sampleOcc;
        }

        occlusion /= nSamples;
    #endif
    occlusion = 1.0 - (uBias * occlusion);

    vec2 packedOcclusion = packUnitIntervalToRG(clamp(occlusion, 0.01, 1.0));

    gl_FragColor = vec4(packedOcclusion, selfPackedDepth);
}
`}),75045:((De,ue,r)=>{r.d(ue,{Q:()=>e});const e=`
    precision highp float;

    uniform sampler2D tDpoitBackColor;
    uniform vec2 uTexSize;

    void main() {
        vec2 coords = gl_FragCoord.xy / uTexSize;
        gl_FragColor = texture2D(tDpoitBackColor, coords);
        if (gl_FragColor.a == 0.0) {
            discard;
        }
    }
`}),76340:((De,ue,r)=>{r.d(ue,{j:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tDepthOpaque;
uniform sampler2D tDepthTransparent;
uniform vec2 uTexSize;

uniform float uNear;
uniform float uFar;
uniform mat4 uInvProjection;

uniform float uOutlineThreshold;

#include common

float getViewZ(const in float depth) {
    #if dOrthographic == 1
        return orthographicDepthToViewZ(depth, uNear, uFar);
    #else
        return perspectiveDepthToViewZ(depth, uNear, uFar);
    #endif
}

float getDepthOpaque(const in vec2 coords) {
    #ifdef depthTextureSupport
        return texture2D(tDepthOpaque, coords).r;
    #else
        return unpackRGBAToDepth(texture2D(tDepthOpaque, coords));
    #endif
}

vec2 getDepthTransparentWithAlpha(const in vec2 coords) {
    #ifdef dTransparentOutline
        return unpackRGBAToDepthWithAlpha(texture2D(tDepthTransparent, coords));
    #else
        return vec2(1.0, 0.0);
    #endif
}

bool isBackground(const in float depth) {
    return depth == 1.0;
}

float getPixelSize(const in vec2 coords, const in float depth) {
    vec3 viewPos0 = screenSpaceToViewSpace(vec3(coords, depth), uInvProjection);
    vec3 viewPos1 = screenSpaceToViewSpace(vec3(coords + vec2(1.0, 0.0) / uTexSize, depth), uInvProjection);
    return distance(viewPos0, viewPos1);
}

void main(void) {
    float backgroundViewZ = 2.0 * uFar;

    vec2 coords = gl_FragCoord.xy / uTexSize;
    vec2 invTexSize = 1.0 / uTexSize;

    float selfDepthOpaque = getDepthOpaque(coords);
    float selfViewZOpaque = isBackground(selfDepthOpaque) ? backgroundViewZ : getViewZ(selfDepthOpaque);
    float pixelSizeOpaque = getPixelSize(coords, selfDepthOpaque) * uOutlineThreshold;

    vec2 selfDepthTransparentWithAlpha = getDepthTransparentWithAlpha(coords);
    float selfDepthTransparent = selfDepthTransparentWithAlpha.x;
    float selfViewZTransparent = isBackground(selfDepthTransparent) ? backgroundViewZ : getViewZ(selfDepthTransparent);
    float pixelSizeTransparent = getPixelSize(coords, selfDepthTransparent) * uOutlineThreshold;

    float bestOpaqueDepth = 1.0;
    float bestTransparentDepth = 1.0;
    float bestTransparentAlpha = 0.0;

    float opaqueOutlineFlag = 0.0;
    float transparentOutlineFlag = 0.0;

    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 sampleCoords = coords + vec2(float(x), float(y)) * invTexSize;

            // Opaque
            float sampleDepthOpaque = getDepthOpaque(sampleCoords);
            float sampleViewZOpaque = isBackground(sampleDepthOpaque) ? backgroundViewZ : getViewZ(sampleDepthOpaque);
            if (abs(selfViewZOpaque - sampleViewZOpaque) > pixelSizeOpaque && selfDepthOpaque > sampleDepthOpaque && sampleDepthOpaque <= bestOpaqueDepth) {
                bestOpaqueDepth = sampleDepthOpaque;
                opaqueOutlineFlag = 1.0;
            }

            // Transparent
            vec2 sampleDepthTransparentWithAlpha = getDepthTransparentWithAlpha(sampleCoords);
            float sampleDepthTransparent = sampleDepthTransparentWithAlpha.x;
            float sampleAlphaTransparent = sampleDepthTransparentWithAlpha.y;
            float sampleViewZTransparent = isBackground(sampleDepthTransparent) ? backgroundViewZ : getViewZ(sampleDepthTransparent);
            if (abs(selfViewZTransparent - sampleViewZTransparent) > pixelSizeTransparent && selfDepthTransparent > sampleDepthTransparent && sampleDepthTransparent <= bestTransparentDepth) {
                bestTransparentDepth = sampleDepthTransparent;
                bestTransparentAlpha = sampleAlphaTransparent;
                transparentOutlineFlag = 1.0;
            }
        }
    }

    if (transparentOutlineFlag > 0.0 && abs(selfViewZOpaque - getViewZ(bestTransparentDepth)) < pixelSizeOpaque) { // Disable transparent outline close to opaque elements
        transparentOutlineFlag = 0.0;
    }

    // lazy curvature veto: only compute if an outline was found and center is not background
    const float kCurvatureGate = 0.75;
    vec2 dx = vec2(invTexSize.x, 0.0);
    vec2 dy = vec2(0.0, invTexSize.y);

    if (opaqueOutlineFlag > 0.0 && !isBackground(selfDepthOpaque)) {
        float dL = getDepthOpaque(coords - dx);
        float dR = getDepthOpaque(coords + dx);
        float dU = getDepthOpaque(coords + dy);
        float dD = getDepthOpaque(coords - dy);

        float vzL = isBackground(dL) ? backgroundViewZ : getViewZ(dL);
        float vzR = isBackground(dR) ? backgroundViewZ : getViewZ(dR);
        float vzU = isBackground(dU) ? backgroundViewZ : getViewZ(dU);
        float vzD = isBackground(dD) ? backgroundViewZ : getViewZ(dD);

        float ddx = abs(vzL + vzR - 2.0 * selfViewZOpaque);
        float ddy = abs(vzU + vzD - 2.0 * selfViewZOpaque);
        float curvOpaque = max(ddx, ddy);

        if (curvOpaque < pixelSizeOpaque * kCurvatureGate) {
            opaqueOutlineFlag = 0.0;
            bestOpaqueDepth = 1.0;
        }
    }

    if (transparentOutlineFlag > 0.0 && !isBackground(selfDepthTransparent)) {
        vec2 daL = getDepthTransparentWithAlpha(coords - dx);
        vec2 daR = getDepthTransparentWithAlpha(coords + dx);
        vec2 daU = getDepthTransparentWithAlpha(coords + dy);
        vec2 daD = getDepthTransparentWithAlpha(coords - dy);

        float dL = daL.x;
        float dR = daR.x;
        float dU = daU.x;
        float dD = daD.x;

        float vzL = isBackground(dL) ? backgroundViewZ : getViewZ(dL);
        float vzR = isBackground(dR) ? backgroundViewZ : getViewZ(dR);
        float vzU = isBackground(dU) ? backgroundViewZ : getViewZ(dU);
        float vzD = isBackground(dD) ? backgroundViewZ : getViewZ(dD);

        float ddx = abs(vzL + vzR - 2.0 * selfViewZTransparent);
        float ddy = abs(vzU + vzD - 2.0 * selfViewZTransparent);
        float curvTransparent = max(ddx, ddy);

        if (curvTransparent < pixelSizeTransparent * kCurvatureGate) {
            transparentOutlineFlag = 0.0;
            bestTransparentDepth = 1.0;
            bestTransparentAlpha = 0.0;
        }
    }

    vec2 depthPacked; // Pack depth in G/B channels
    float outlineTypeFlag = 0.0;
    if (opaqueOutlineFlag > 0.0 && transparentOutlineFlag > 0.0) {
        outlineTypeFlag = 0.75; // Both
        depthPacked = packUnitIntervalToRG(bestOpaqueDepth);
    } else if (transparentOutlineFlag > 0.0) {
        outlineTypeFlag = 0.5;  // Transparent only
        depthPacked = packUnitIntervalToRG(bestTransparentDepth);
    } else if (opaqueOutlineFlag > 0.0) {
        outlineTypeFlag = 0.25; // Opaque only
        depthPacked = packUnitIntervalToRG(bestOpaqueDepth);
    }

    float alpha = clamp(bestTransparentAlpha, 0.0, 0.5) * 2.0; // limiting to range [0.0, 0.5] to improve alpha precision since we don't need a wider range
    float packedFlagWithAlpha = pack2x4(vec2(outlineTypeFlag, alpha)); // pack outlineType with alpha
    gl_FragColor = vec4(packedFlagWithAlpha, depthPacked.x, depthPacked.y, bestTransparentDepth);
}
`}),78201:((De,ue,r)=>{r.d(ue,{m:()=>e});const e=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tColor;
uniform vec2 uTexSizeInv;

// adapted from https://github.com/kosua20/Rendu
// MIT License Copyright (c) 2017 Simon Rodriguez

#define QUALITY(q) ((q) < 5 ? 1.0 : ((q) > 5 ? ((q) < 10 ? 2.0 : ((q) < 11 ? 4.0 : 8.0)) : 1.5))

float rgb2luma(vec3 rgb){
    return sqrt(dot(rgb, vec3(0.299, 0.587, 0.114)));
}

float sampleLuma(vec2 uv) {
    return rgb2luma(texture2D(tColor, uv).rgb);
}

float sampleLuma(vec2 uv, float uOffset, float vOffset) {
    uv += uTexSizeInv * vec2(uOffset, vOffset);
    return sampleLuma(uv);
}

void main(void) {
    vec2 coords = gl_FragCoord.xy * uTexSizeInv;
    vec2 inverseScreenSize = uTexSizeInv;

    vec4 colorCenter = texture2D(tColor, coords);

    // Luma at the current fragment
    float lumaCenter = rgb2luma(colorCenter.rgb);

    // Luma at the four direct neighbours of the current fragment.
    float lumaDown = sampleLuma(coords, 0.0, -1.0);
    float lumaUp = sampleLuma(coords, 0.0, 1.0);
    float lumaLeft = sampleLuma(coords, -1.0, 0.0);
    float lumaRight = sampleLuma(coords, 1.0, 0.0);

    // Find the maximum and minimum luma around the current fragment.
    float lumaMin = min(lumaCenter, min(min(lumaDown, lumaUp), min(lumaLeft, lumaRight)));
    float lumaMax = max(lumaCenter, max(max(lumaDown, lumaUp), max(lumaLeft, lumaRight)));

    // Compute the delta.
    float lumaRange = lumaMax - lumaMin;

    // If the luma variation is lower that a threshold (or if we are in a really dark area),
    // we are not on an edge, don't perform any AA.
    if (lumaRange < max(dEdgeThresholdMin, lumaMax * dEdgeThresholdMax)) {
        gl_FragColor = colorCenter;
        return;
    }

    // Query the 4 remaining corners lumas.
    float lumaDownLeft = sampleLuma(coords, -1.0, -1.0);
    float lumaUpRight = sampleLuma(coords, 1.0, 1.0);
    float lumaUpLeft = sampleLuma(coords, -1.0, 1.0);
    float lumaDownRight = sampleLuma(coords, 1.0, -1.0);

    // Combine the four edges lumas (using intermediary variables for future computations
    // with the same values).
    float lumaDownUp = lumaDown + lumaUp;
    float lumaLeftRight = lumaLeft + lumaRight;

    // Same for corners
    float lumaLeftCorners = lumaDownLeft + lumaUpLeft;
    float lumaDownCorners = lumaDownLeft + lumaDownRight;
    float lumaRightCorners = lumaDownRight + lumaUpRight;
    float lumaUpCorners = lumaUpRight + lumaUpLeft;

    // Compute an estimation of the gradient along the horizontal and vertical axis.
    float edgeHorizontal = abs(-2.0 * lumaLeft + lumaLeftCorners) + abs(-2.0 * lumaCenter + lumaDownUp) * 2.0 + abs(-2.0 * lumaRight + lumaRightCorners);
    float edgeVertical = abs(-2.0 * lumaUp + lumaUpCorners) + abs(-2.0 * lumaCenter + lumaLeftRight) * 2.0 + abs(-2.0 * lumaDown + lumaDownCorners);

    // Is the local edge horizontal or vertical ?
    bool isHorizontal = (edgeHorizontal >= edgeVertical);

    // Choose the step size (one pixel) accordingly.
    float stepLength = isHorizontal ? inverseScreenSize.y : inverseScreenSize.x;

    // Select the two neighboring texels lumas in the opposite direction to the local edge.
    float luma1 = isHorizontal ? lumaDown : lumaLeft;
    float luma2 = isHorizontal ? lumaUp : lumaRight;
    // Compute gradients in this direction.
    float gradient1 = luma1 - lumaCenter;
    float gradient2 = luma2 - lumaCenter;

    // Which direction is the steepest ?
    bool is1Steepest = abs(gradient1) >= abs(gradient2);

    // Gradient in the corresponding direction, normalized.
    float gradientScaled = 0.25 * max(abs(gradient1), abs(gradient2));

    // Average luma in the correct direction.
    float lumaLocalAverage = 0.0;
    if(is1Steepest){
        // Switch the direction
        stepLength = -stepLength;
        lumaLocalAverage = 0.5 * (luma1 + lumaCenter);
    } else {
        lumaLocalAverage = 0.5 * (luma2 + lumaCenter);
    }

    // Shift UV in the correct direction by half a pixel.
    vec2 currentUv = coords;
    if(isHorizontal){
        currentUv.y += stepLength * 0.5;
    } else {
        currentUv.x += stepLength * 0.5;
    }

    // Compute offset (for each iteration step) in the right direction.
    vec2 offset = isHorizontal ? vec2(inverseScreenSize.x, 0.0) : vec2(0.0, inverseScreenSize.y);
    // Compute UVs to explore on each side of the edge, orthogonally.
    // The QUALITY allows us to step faster.
    vec2 uv1 = currentUv - offset * QUALITY(0);
    vec2 uv2 = currentUv + offset * QUALITY(0);

    // Read the lumas at both current extremities of the exploration segment,
    // and compute the delta wrt to the local average luma.
    float lumaEnd1 = sampleLuma(uv1);
    float lumaEnd2 = sampleLuma(uv2);
    lumaEnd1 -= lumaLocalAverage;
    lumaEnd2 -= lumaLocalAverage;

    // If the luma deltas at the current extremities is larger than the local gradient,
    // we have reached the side of the edge.
    bool reached1 = abs(lumaEnd1) >= gradientScaled;
    bool reached2 = abs(lumaEnd2) >= gradientScaled;
    bool reachedBoth = reached1 && reached2;

    // If the side is not reached, we continue to explore in this direction.
    if(!reached1){
        uv1 -= offset * QUALITY(1);
    }
    if(!reached2){
        uv2 += offset * QUALITY(1);
    }

    // If both sides have not been reached, continue to explore.
    if(!reachedBoth){
        for(int i = 2; i < dIterations; i++){
            // If needed, read luma in 1st direction, compute delta.
            if(!reached1){
                lumaEnd1 = sampleLuma(uv1);
                lumaEnd1 = lumaEnd1 - lumaLocalAverage;
            }
            // If needed, read luma in opposite direction, compute delta.
            if(!reached2){
                lumaEnd2 = sampleLuma(uv2);
                lumaEnd2 = lumaEnd2 - lumaLocalAverage;
            }
            // If the luma deltas at the current extremities is larger than the local gradient,
            // we have reached the side of the edge.
            reached1 = abs(lumaEnd1) >= gradientScaled;
            reached2 = abs(lumaEnd2) >= gradientScaled;
            reachedBoth = reached1 && reached2;

            // If the side is not reached, we continue to explore in this direction,
            // with a variable quality.
            if(!reached1){
                uv1 -= offset * QUALITY(i);
            }
            if(!reached2){
                uv2 += offset * QUALITY(i);
            }

            // If both sides have been reached, stop the exploration.
            if(reachedBoth){
                break;
            }
        }
    }

    // Compute the distances to each side edge of the edge (!).
    float distance1 = isHorizontal ? (coords.x - uv1.x) : (coords.y - uv1.y);
    float distance2 = isHorizontal ? (uv2.x - coords.x) : (uv2.y - coords.y);

    // In which direction is the side of the edge closer ?
    bool isDirection1 = distance1 < distance2;
    float distanceFinal = min(distance1, distance2);

    // Thickness of the edge.
    float edgeThickness = (distance1 + distance2);

    // Is the luma at center smaller than the local average ?
    bool isLumaCenterSmaller = lumaCenter < lumaLocalAverage;

    // If the luma at center is smaller than at its neighbour,
    // the delta luma at each end should be positive (same variation).
    bool correctVariation1 = (lumaEnd1 < 0.0) != isLumaCenterSmaller;
    bool correctVariation2 = (lumaEnd2 < 0.0) != isLumaCenterSmaller;

    // Only keep the result in the direction of the closer side of the edge.
    bool correctVariation = isDirection1 ? correctVariation1 : correctVariation2;

    // UV offset: read in the direction of the closest side of the edge.
    float pixelOffset = - distanceFinal / edgeThickness + 0.5;

    // If the luma variation is incorrect, do not offset.
    float finalOffset = correctVariation ? pixelOffset : 0.0;

    // Sub-pixel shifting
    // Full weighted average of the luma over the 3x3 neighborhood.
    float lumaAverage = (1.0 / 12.0) * (2.0 * (lumaDownUp + lumaLeftRight) + lumaLeftCorners + lumaRightCorners);
    // Ratio of the delta between the global average and the center luma,
    // over the luma range in the 3x3 neighborhood.
    float subPixelOffset1 = clamp(abs(lumaAverage - lumaCenter) / lumaRange, 0.0, 1.0);
    float subPixelOffset2 = (-2.0 * subPixelOffset1 + 3.0) * subPixelOffset1 * subPixelOffset1;
    // Compute a sub-pixel offset based on this delta.
    float subPixelOffsetFinal = subPixelOffset2 * subPixelOffset2 * float(dSubpixelQuality);

    // Pick the biggest of the two offsets.
    finalOffset = max(finalOffset, subPixelOffsetFinal);

    // Compute the final UV coordinates.
    vec2 finalUv = coords;
    if(isHorizontal){
        finalUv.y += finalOffset * stepLength;
    } else {
        finalUv.x += finalOffset * stepLength;
    }

    // Read the color at the new UV coordinates, and use it.
    gl_FragColor = texture2D(tColor, finalUv);
}
`}),78581:((De,ue,r)=>{r.d(ue,{F:()=>C});var e=r(35427),i=r(18836);const T={pointCount:5,outerRadius:1,innerRadius:.5,thickness:.3},t=e.eB.zero(),M=e.eB.zero(),d=e.eB.zero(),_=e.eB.zero(),x=e.eB.zero();function C(j){const{outerRadius:E,innerRadius:G,thickness:z,pointCount:P}={...T,...j},b=P*2*2,V=(0,i.nT)(b),h=new Float32Array(P*2),y=new Float32Array(P*2);for(let p=0;p<P;++p){const v=p*2,m=p*2+1,g=(v+1)/P*Math.PI,f=(m+1)/P*Math.PI;y[v]=Math.cos(g)*E,y[m]=Math.sin(g)*E,h[v]=Math.cos(f)*G,h[m]=Math.sin(f)*G}e.eB.set(t,0,0,z/2),e.eB.set(M,0,0,-z/2);for(let p=0;p<P;++p){const v=(p+1)%P;e.eB.set(d,y[p*2],y[p*2+1],0),e.eB.set(_,h[p*2],h[p*2+1],0),e.eB.set(x,y[v*2],y[v*2+1],0),V.add(t,d,_),V.add(_,d,M),V.add(t,_,x),V.add(x,_,M)}return V.getPrimitive()}}),79143:((De,ue,r)=>{r.d(ue,{O:()=>v});var e=r(78589),i=r(35427),T=r(45739),t=r(35292),M=r(85777),d=r(44512),_=r(36388),x=r(1209),C=r(3060),j=r(72562),E=r(28423),G=r(37087),z=r(89025),P=r(68947),b=r(8497),V=r(56143),h=r(61978),y=r(60860),p=r(26822),v;(function(m){function g(I,L,Q,S){return S?A(I,L,Q,S):l(I,L,Q)}m.create=g;function f(I){const L=I?I.centerBuffer.ref.value:new Float32Array(0),Q=I?I.groupBuffer.ref.value:new Float32Array(0);return g(L,Q,0,I)}m.createEmpty=f;function u(I){return(0,P.TI)([I.pointCount,I.centerBuffer.ref.version,I.groupBuffer.ref.version])}function l(I,L,Q){const S=(0,j.f8)();let W,X=-1,w=-1;const Z={kind:"points",pointCount:Q,centerBuffer:e.IQ.create(I),groupBuffer:e.IQ.create(L),get boundingSphere(){const R=u(Z);if(R!==X){const K=(0,C.sL)(Z.centerBuffer.ref.value,Z.pointCount,1);j.f8.copy(S,K),X=R}return S},get groupMapping(){return Z.groupBuffer.ref.version!==w&&(W=(0,T.AA)(Z.groupBuffer.ref.value,Z.pointCount),w=Z.groupBuffer.ref.version),W},setBoundingSphere(R){j.f8.copy(S,R),X=u(Z)},hasBoundingSphere(){return X===u(Z)}};return Z}function A(I,L,Q,S){return S.pointCount=Q,e.IQ.update(S.centerBuffer,I),e.IQ.update(S.groupBuffer,L),S}function c(I,L){const Q=I.centerBuffer.ref.value;(0,T.pi)(L,Q,0,I.pointCount),e.IQ.update(I.centerBuffer,Q)}m.transform=c,m.StyleTypes={square:"Square",circle:"Circle",fuzzy:"Fuzzy"},m.StyleTypeNames=Object.keys(m.StyleTypes),m.Params={...E.iy.Params,sizeFactor:x.t.Numeric(3,{min:0,max:10,step:.1}),pointSizeAttenuation:x.t.Boolean(!1),pointStyle:x.t.Select("square",x.t.objectToOptions(m.StyleTypes)),animation:(0,p.gL)()},m.Utils={Params:m.Params,createEmpty:f,createValues:F,createValuesSimple:a,updateValues:B,updateBoundingSphere:O,createRenderableState:k,updateRenderableState:H,createPositionIterator:D};function D(I,L){const Q=I.pointCount,S=L.instanceCount.ref.value,W=(0,_.tu)(),X=W.position,w=I.centerBuffer.ref.value,Z=L.aTransform.ref.value,R=(K,o)=>(o<0?i.eB.fromArray(X,w,K*3):i.eB.transformMat4Offset(X,w,Z,0,K*3,o*16),W);return(0,_.iQ)(Q,S,1,R)}function F(I,L,Q,S,W){const{instanceCount:X,groupCount:w}=Q,Z=D(I,L),R=(0,t.D1)(Q,Z,S.color),K=(0,d.v3)(Q,Z,S.size),o=(0,E.Y3)(W.instanceGranularity,w,X)?(0,M.Km)(X,"instance"):(0,M.Km)(X*w,"groupInstance"),s=(0,G.WG)(),se=(0,z.MD)(),ce=(0,h.JS)(),$=(0,V.IB)(),U=(0,b.EN)(),q=(0,y.RV)(),ee={drawCount:I.pointCount,vertexCount:I.pointCount,groupCount:w,instanceCount:X},ae=j.f8.clone(I.boundingSphere),J=(0,C.Ax)(ae,L.aTransform.ref.value,X,0);return{dGeometryType:e.IQ.create("points"),aPosition:I.centerBuffer,aGroup:I.groupBuffer,boundingSphere:e.IQ.create(J),invariantBoundingSphere:e.IQ.create(ae),uInvariantBoundingSphere:e.IQ.create(i.Zb.ofSphere(ae)),...R,...K,...o,...s,...se,...ce,...$,...U,...q,...L,...E.iy.createValues(W,ee),uSizeFactor:e.IQ.create(W.sizeFactor),dPointSizeAttenuation:e.IQ.create(W.pointSizeAttenuation),dPointStyle:e.IQ.create(W.pointStyle),...(0,p.xN)(W.animation)}}function a(I,L,Q,S,W){const X=E.iy.createSimple(Q,S,W),w={...x.t.getDefaultValues(m.Params),...L};return F(I,X.transform,X.locationIterator,X.theme,w)}function B(I,L){E.iy.updateValues(I,L),e.IQ.updateIfChanged(I.uSizeFactor,L.sizeFactor),e.IQ.updateIfChanged(I.dPointSizeAttenuation,L.pointSizeAttenuation),e.IQ.updateIfChanged(I.dPointStyle,L.pointStyle),(0,p.am)(I,L.animation)}function O(I,L){const Q=j.f8.clone(L.boundingSphere),S=(0,C.Ax)(Q,I.aTransform.ref.value,I.instanceCount.ref.value,0);j.f8.equals(S,I.boundingSphere.ref.value)||e.IQ.update(I.boundingSphere,S),j.f8.equals(Q,I.invariantBoundingSphere.ref.value)||(e.IQ.update(I.invariantBoundingSphere,Q),e.IQ.update(I.uInvariantBoundingSphere,i.Zb.fromSphere(I.uInvariantBoundingSphere.ref.value,Q)))}function k(I){const L=E.iy.createRenderableState(I);return H(L,I),L}function H(I,L){E.iy.updateRenderableState(I,L),I.opaque=I.opaque&&L.pointStyle!=="fuzzy",I.writeDepth=I.opaque}})(v||(v={}))}),79225:((De,ue,r)=>{r.d(ue,{P:()=>v});var e=r(35427),i=r(68947),T=r(61671),t=r(80851),M=r(29289);const d=(0,e.eB)(),_=(0,e.U)(),x=(0,e.eB)(),C=(0,e.eB)(),j=(0,e.eB)(),E=(0,e.eB)(),G=e.eB.fromArray,z=e.eB.triangleNormal,P=e.eB.copy,b=e.eB.transformMat4,V=e.eB.transformMat3,h=e.U.directionTransform,y=i.Gm.add3,p=i.Gm.add;var v;(function(m){function g(k=2048,H=1024,I){return{currentGroup:-1,vertices:i.Gm.create(Float32Array,3,H,I?I.vertexBuffer.ref.value:k),normals:i.Gm.create(Float32Array,3,H,I?I.normalBuffer.ref.value:k),indices:i.Gm.create(Uint32Array,3,H*3,I?I.indexBuffer.ref.value:k*3),groups:i.Gm.create(Float32Array,1,H,I?I.groupBuffer.ref.value:k),mesh:I}}m.createState=g;function f(k,H,I,L){const{vertices:Q,normals:S,indices:W,groups:X,currentGroup:w}=k,Z=Q.elementCount;y(Q,H[0],H[1],H[2]),y(Q,I[0],I[1],I[2]),y(Q,L[0],L[1],L[2]),z(d,H,I,L);for(let R=0;R<3;++R)y(S,d[0],d[1],d[2]),p(X,w);y(W,Z,Z+1,Z+2)}m.addTriangle=f;function u(k,H,I,L,Q){const{vertices:S,normals:W,indices:X,groups:w,currentGroup:Z}=k,R=S.elementCount;y(S,H[0],H[1],H[2]),y(S,I[0],I[1],I[2]),y(S,L[0],L[1],L[2]);for(let K=0;K<3;++K)y(W,Q[0],Q[1],Q[2]),p(w,Z);y(X,R,R+1,R+2)}m.addTriangleWithNormal=u;function l(k,H,I){G(j,H,I[0]*3),G(E,H,I[1]*3);for(let L=2,Q=I.length;L<Q;L+=2)P(x,j),P(C,E),G(j,H,I[L]*3),G(E,H,I[L+1]*3),f(k,x,C,j),f(k,C,E,j)}m.addTriangleStrip=l;function A(k,H,I){G(x,H,I[0]*3);for(let L=2,Q=I.length;L<Q;++L)G(C,H,I[L-1]*3),G(j,H,I[L]*3),f(k,x,j,C)}m.addTriangleFan=A;function c(k,H,I,L){G(x,H,I[0]*3);for(let Q=2,S=I.length;Q<S;++Q)G(C,H,I[Q-1]*3),G(j,H,I[Q]*3),u(k,x,j,C,L)}m.addTriangleFanWithNormal=c;function D(k,H,I){const{vertices:L,normals:Q,indices:S}=I,{vertices:W,normals:X,indices:w,groups:Z,currentGroup:R}=k,K=W.elementCount,o=h(_,H);for(let s=0,se=L.length;s<se;s+=3)b(d,G(d,L,s),H),y(W,d[0],d[1],d[2]),V(d,G(d,Q,s),o),y(X,d[0],d[1],d[2]),p(Z,R);for(let s=0,se=S.length;s<se;s+=3)y(w,S[s]+K,S[s+1]+K,S[s+2]+K)}m.addPrimitive=D;function F(k,H,I){const{vertices:L,normals:Q,indices:S}=I,{vertices:W,normals:X,indices:w,groups:Z,currentGroup:R}=k,K=W.elementCount,o=h(_,H);for(let s=0,se=L.length;s<se;s+=3)b(d,G(d,L,s),H),y(W,d[0],d[1],d[2]),V(d,G(d,Q,s),o),y(X,-d[0],-d[1],-d[2]),p(Z,R);for(let s=0,se=S.length;s<se;s+=3)y(w,S[s+2]+K,S[s+1]+K,S[s]+K)}m.addPrimitiveFlipped=F;function a(k,H,I,L,Q,S){const{vertices:W,edges:X}=I,w={radiusTop:L,radiusBottom:L,radialSegments:S};for(let Z=0,R=X.length;Z<R;Z+=2)G(x,W,X[Z]*3),G(C,W,X[Z+1]*3),b(x,x,H),b(C,C,H),(0,t.X)(k,x,L,Q),(0,t.X)(k,C,L,Q),(0,M.y9)(k,x,C,1,w)}m.addCage=a;function B(k,H,I){D(k,H,{vertices:I.vertexBuffer.ref.value.subarray(0,I.vertexCount*3),normals:I.normalBuffer.ref.value.subarray(0,I.vertexCount*3),indices:I.indexBuffer.ref.value.subarray(0,I.triangleCount*3)})}m.addMesh=B;function O(k){const{vertices:H,normals:I,indices:L,groups:Q,mesh:S}=k,W=i.Gm.compact(H,!0),X=i.Gm.compact(L,!0),w=i.Gm.compact(I,!0),Z=i.Gm.compact(Q,!0);return T.e.create(W,X,w,Z,k.vertices.elementCount,k.indices.elementCount,S)}m.getMesh=O})(v||(v={}))}),80851:((De,ue,r)=>{r.d(ue,{X:()=>x,q:()=>_});var e=r(35427),i=r(79225),T=r(18022);const t=new Map,M=e.$I.identity();function d(C,j,E){return e.$I.scaleUniformly(C,e.$I.fromTranslation(C,j),E)}function _(C){let j=t.get(C);return j===void 0&&(j=(0,T.i)(C),t.set(C,j)),j}function x(C,j,E,G){i.P.addPrimitive(C,d(M,j,E),_(G))}}),81555:((De,ue,r)=>{r.d(ue,{$F:()=>_,$G:()=>M,DQ:()=>g,Hw:()=>P,Ie:()=>f,X9:()=>C,Xb:()=>x,Xs:()=>d,Y2:()=>E,YU:()=>j,Yz:()=>T,fb:()=>i,oc:()=>u,rG:()=>G,tC:()=>e,w5:()=>t});function e(l,A){const c={},D={},F={},a={},B={},O={},k={};return Object.keys(l).forEach(H=>{const I=l[H];I.type==="attribute"&&(c[H]=A[H]),I.type==="define"&&(D[H]=A[H]),I.type==="texture"&&A[H]!==void 0&&(I.variant==="material"?a[H]=A[H]:F[H]=A[H]),I.type==="uniform"&&A[H]!==void 0&&(I.variant==="material"?O[H]=A[H]:I.variant==="buffered"?k[H]=A[H]:B[H]=A[H])}),{attributeValues:c,defineValues:D,textureValues:F,materialTextureValues:a,uniformValues:B,materialUniformValues:O,bufferedUniformValues:k}}function i(l){const A={};return Object.keys(l).forEach(c=>{A[c]=l[c].ref.version}),A}function T(l,A,c){return{type:"attribute",kind:l,itemSize:A,divisor:c}}function t(l,A){return{type:"uniform",kind:l,variant:A}}function M(l,A,c,D,F){return{type:"texture",kind:l,format:A,dataType:c,filter:D,variant:F}}function d(l){return{type:"elements",kind:l}}function _(l,A){return{type:"define",kind:l,options:A}}function x(l){return{type:"value",kind:l}}const C={uDrawId:t("i"),uModel:t("m4"),uView:t("m4"),uInvView:t("m4"),uModelView:t("m4"),uInvModelView:t("m4"),uProjection:t("m4"),uInvProjection:t("m4"),uModelViewProjection:t("m4"),uInvModelViewProjection:t("m4"),uHasHeadRotation:t("b"),uInvHeadRotation:t("m4"),uIsAsymmetricProjection:t("b"),uHasEyeCamera:t("b"),uModelViewEye:t("m4"),uInvModelViewEye:t("m4"),uIsOrtho:t("f"),uPixelRatio:t("f"),uViewport:t("v4"),uViewOffset:t("v2"),uModelScale:t("f"),uDrawingBufferSize:t("v2"),uCameraPosition:t("v3"),uCameraDir:t("v3"),uCameraPlane:t("v4"),uNear:t("f"),uFar:t("f"),uFog:t("b"),uFogNear:t("f"),uFogFar:t("f"),uFogColor:t("v3"),uTransparentBackground:t("b"),uLightDirection:t("v3[]"),uLightColor:t("v3[]"),uAmbientColor:t("v3"),uPickingAlphaThreshold:t("f"),uHighlightColor:t("v3"),uSelectColor:t("v3"),uDimColor:t("v3"),uHighlightStrength:t("f"),uSelectStrength:t("f"),uDimStrength:t("f"),uMarkerPriority:t("i"),uMarkerAverage:t("f"),uXrayEdgeFalloff:t("f"),uCelSteps:t("f"),uExposure:t("f"),uRenderMask:t("i"),uMarkingDepthTest:t("b"),uMarkingType:t("i"),uPickType:t("i"),uTime:t("f"),uEnableAnimation:t("b")},j={tDepth:M("texture","depth","ushort","nearest"),tDpoitDepth:M("texture","rg","float","nearest"),tDpoitFrontColor:M("texture","rgba","float","nearest"),tDpoitBackColor:M("texture","rgba","float","nearest")},E={dLightCount:_("number"),dColorMarker:_("boolean")},G={uObjectId:t("i")},z={uColor:t("v3","material"),uColorTexDim:t("v2"),uColorGridDim:t("v3"),uColorGridTransform:t("v4"),uPaletteDomain:t("v2"),uPaletteDefault:t("v3"),tColor:M("image-uint8","rgb","ubyte","nearest"),tPalette:M("image-uint8","rgb","ubyte","nearest"),tColorGrid:M("texture","rgb","ubyte","linear"),dColorType:_("string",["uniform","attribute","instance","group","groupInstance","vertex","vertexInstance","volume","volumeInstance","direct"]),dUsePalette:_("boolean")},P={uSize:t("f","material"),uSizeTexDim:t("v2"),tSize:M("image-uint8","rgb","ubyte","nearest"),dSizeType:_("string",["uniform","attribute","instance","group","groupInstance"]),uSizeFactor:t("f","material")},b={uMarker:t("f"),uMarkerTexDim:t("v2"),tMarker:M("image-uint8","alpha","ubyte","nearest"),markerAverage:x("number"),markerStatus:x("number"),dMarkerType:_("string",["instance","groupInstance"])},V={uOverpaintTexDim:t("v2"),tOverpaint:M("image-uint8","rgba","ubyte","nearest"),dOverpaint:_("boolean"),uOverpaintGridDim:t("v3"),uOverpaintGridTransform:t("v4"),tOverpaintGrid:M("texture","rgba","ubyte","linear"),dOverpaintType:_("string",["instance","groupInstance","volumeInstance"]),uOverpaintStrength:t("f","material")},h={uTransparencyTexDim:t("v2"),tTransparency:M("image-uint8","alpha","ubyte","nearest"),dTransparency:_("boolean"),transparencyAverage:x("number"),transparencyMin:x("number"),uTransparencyGridDim:t("v3"),uTransparencyGridTransform:t("v4"),tTransparencyGrid:M("texture","alpha","ubyte","linear"),dTransparencyType:_("string",["instance","groupInstance","volumeInstance"]),uTransparencyStrength:t("f","material")},y={uEmissiveTexDim:t("v2"),tEmissive:M("image-uint8","alpha","ubyte","nearest"),dEmissive:_("boolean"),emissiveAverage:x("number"),uEmissiveGridDim:t("v3"),uEmissiveGridTransform:t("v4"),tEmissiveGrid:M("texture","alpha","ubyte","linear"),dEmissiveType:_("string",["instance","groupInstance","volumeInstance"]),uEmissiveStrength:t("f","material")},p={uSubstanceTexDim:t("v2"),tSubstance:M("image-uint8","rgba","ubyte","nearest"),dSubstance:_("boolean"),uSubstanceGridDim:t("v3"),uSubstanceGridTransform:t("v4"),tSubstanceGrid:M("texture","rgba","ubyte","linear"),dSubstanceType:_("string",["instance","groupInstance","volumeInstance"]),uSubstanceStrength:t("f","material")},v={uClippingTexDim:t("v2"),tClipping:M("image-uint8","alpha","ubyte","nearest"),dClipping:_("boolean"),dClippingType:_("string",["instance","groupInstance"])},m={uWiggleTexDim:t("v2"),tWiggle:M("image-uint8","alpha","ubyte","nearest"),dWiggle:_("boolean"),wiggleAverage:x("number"),dWiggleType:_("string",["instance","groupInstance"]),uWiggleStrength:t("f","material")},g={dGeometryType:_("string",["cylinders","directVolume","image","lines","mesh","points","spheres","text","textureMesh"]),...z,...b,...V,...h,...y,...p,...v,...m,dClipObjectCount:_("number"),dClipVariant:_("string",["instance","pixel"]),uClipObjectType:t("i[]","material"),uClipObjectInvert:t("b[]","material"),uClipObjectPosition:t("v3[]","material"),uClipObjectRotation:t("v4[]","material"),uClipObjectScale:t("v3[]","material"),uClipObjectTransform:t("m4[]","material"),aInstance:T("float32",1,1),aTransform:T("float32",16,1),uAlpha:t("f","material"),uMetalness:t("f","material"),uRoughness:t("f","material"),uBumpiness:t("f","material"),uEmissive:t("f","material"),uDensity:t("f","material"),uVertexCount:t("i"),uInstanceCount:t("i"),uGroupCount:t("i"),uInvariantBoundingSphere:t("v4"),uLod:t("v4"),drawCount:x("number"),instanceCount:x("number"),alpha:x("number"),matrix:x("m4"),transform:x("float32"),extraTransform:x("float32"),hasExtraTransform:x("boolean"),hasReflection:x("boolean"),instanceGranularity:x("boolean"),boundingSphere:x("sphere"),invariantBoundingSphere:x("sphere"),instanceGrid:x("instanceGrid")},f={uInteriorColor:t("v4"),uInteriorSubstance:t("v4")},u={uWiggleSpeed:t("f","material"),uWiggleAmplitude:t("f","material"),uWiggleFrequency:t("f","material"),uWiggleMode:t("i","material"),uTumbleSpeed:t("f","material"),uTumbleAmplitude:t("f","material"),uTumbleFrequency:t("f","material")}}),81886:((De,ue,r)=>{r.d(ue,{Fu:()=>z,K8:()=>V,ki:()=>b,oq:()=>P,xB:()=>G});var e=r(49574),i=r(23144),T=r(92313),t=r(96484);const M=(0,e.q)();function d(h,y){switch(y){case"static":return h.STATIC_DRAW;case"dynamic":return h.DYNAMIC_DRAW;case"stream":return h.STREAM_DRAW;default:(0,i.dr)(y)}}function _(h,y){switch(y){case"uint8":return h.UNSIGNED_BYTE;case"int8":return h.BYTE;case"uint16":return h.UNSIGNED_SHORT;case"int16":return h.SHORT;case"uint32":return h.UNSIGNED_INT;case"int32":return h.INT;case"float32":return h.FLOAT;default:assertUnreachable(y)}}function x(h,y){if(y instanceof Uint8Array)return h.UNSIGNED_BYTE;if(y instanceof Int8Array)return h.BYTE;if(y instanceof Uint16Array)return h.UNSIGNED_SHORT;if(y instanceof Int16Array)return h.SHORT;if(y instanceof Uint32Array)return h.UNSIGNED_INT;if(y instanceof Int32Array)return h.INT;if(y instanceof Float32Array)return h.FLOAT;(0,i.dr)(y)}function C(h,y){switch(y){case"attribute":return h.ARRAY_BUFFER;case"elements":return h.ELEMENT_ARRAY_BUFFER;case"uniform":if((0,T.C6)(h))return h.UNIFORM_BUFFER;throw new Error("WebGL2 is required for uniform buffers");case"pixel-pack":if((0,T.C6)(h))return h.PIXEL_PACK_BUFFER;throw new Error("WebGL2 is required for pixel-pack buffers")}}function j(h){const y=h.createBuffer();if(y===null)throw new Error("Could not create WebGL buffer");return y}function E(h,y,p,v){let m=j(h);const g=d(h,p),f=C(h,v),u=x(h,y),l=y.BYTES_PER_ELEMENT,A=y.length;function c(F){h.bindBuffer(f,m),h.bufferData(f,F,g)}c(y);let D=!1;return{id:M(),_usageHint:g,_bufferType:f,_dataType:u,_bpe:l,length:A,getByteCount:()=>l*A,getBuffer:()=>m,updateData:c,updateSubData:(F,a,B)=>{h.bindBuffer(f,m),B-a===F.length?h.bufferSubData(f,0,F):h.bufferSubData(f,a*l,F.subarray(a,a+B))},reset:()=>{m=j(h),c(y)},destroy:()=>{D||(h.deleteBuffer(m),D=!0)}}}function G(h,y,p){switch(y){case"float32":switch(p){case 1:return h.FLOAT;case 2:return h.FLOAT_VEC2;case 3:return h.FLOAT_VEC3;case 4:return h.FLOAT_VEC4;case 16:return h.FLOAT_MAT4}default:(0,i.dr)(y)}}function z(h,y,p,v,m,g,f="static"){const{instancedArrays:u}=p,l=E(h,v,f,"attribute"),{_bufferType:A,_dataType:c,_bpe:D}=l;return{...l,divisor:g,bind:F=>{if(h.bindBuffer(A,l.getBuffer()),m===16)for(let a=0;a<4;++a)y.enableVertexAttrib(F+a),h.vertexAttribPointer(F+a,4,c,!1,16*D,a*4*D),u.vertexAttribDivisor(F+a,g);else y.enableVertexAttrib(F),h.vertexAttribPointer(F,m,c,!1,0,0),u.vertexAttribDivisor(F,g)},changeOffset:(F,a)=>{const B=a*D*m;if(h.bindBuffer(A,l.getBuffer()),m===16)for(let O=0;O<4;++O)h.vertexAttribPointer(F+O,4,c,!1,16*D,O*4*D+B);else h.vertexAttribPointer(F,m,c,!1,0,B)}}}function P(h,y,p){const v=[];return Object.keys(y).forEach(m=>{const g=y[m];g.type==="attribute"&&(v[v.length]=[m,h.resources.attribute(p[m].ref.value,g.itemSize,g.divisor)])}),v}function b(h,y,p="static"){const v=E(h,y,p,"elements");return{...v,bind:()=>{h.bindBuffer(h.ELEMENT_ARRAY_BUFFER,v.getBuffer())}}}function V(h,y,p,v){let m=j(h);const g=(0,t.Pw)(h,y,v),f=(0,t.gV)(h,p,v),u=(0,t.Zb)(p,v);let l=0,A=0;function c(a,B,O,k){l=O,A=k,h.bindBuffer(h.PIXEL_PACK_BUFFER,m),h.bufferData(h.PIXEL_PACK_BUFFER,O*k*u,h.STREAM_READ),h.readPixels(a,B,O,k,f,g,0),h.bindBuffer(h.PIXEL_PACK_BUFFER,null)}function D(a){h.bindBuffer(h.PIXEL_PACK_BUFFER,m),h.getBufferSubData(h.PIXEL_PACK_BUFFER,0,a),h.bindBuffer(h.PIXEL_PACK_BUFFER,null)}let F=!1;return{id:M(),_type:g,_format:f,_bpe:u,getByteCount:()=>u*l*A,read:c,getSubData:D,reset:()=>{m=j(h)},destroy:()=>{F||(h.deleteBuffer(m),F=!0)}}}}),81906:((De,ue,r)=>{r.d(ue,{b:()=>e});const e=`
precision mediump float;

attribute vec2 aPosition;

varying vec4 vPosition;

void main() {
    vPosition = vec4(aPosition, 1.0, 1.0);
    gl_Position = vec4(aPosition, 1.0, 1.0);
}
`}),83150:((De,ue,r)=>{r.d(ue,{q6:()=>ie,tL:()=>X,$i:()=>W});var e=r(92313),i=r(49574);const T=(0,i.q)();function t(n,N){switch(N){case n.FRAMEBUFFER_COMPLETE:return"complete";case n.FRAMEBUFFER_INCOMPLETE_ATTACHMENT:return"incomplete attachment";case n.FRAMEBUFFER_INCOMPLETE_MISSING_ATTACHMENT:return"incomplete missing attachment";case n.FRAMEBUFFER_INCOMPLETE_DIMENSIONS:return"incomplete dimensions";case n.FRAMEBUFFER_UNSUPPORTED:return"unsupported"}if((0,e.C6)(n))switch(N){case n.FRAMEBUFFER_INCOMPLETE_MULTISAMPLE:return"incomplete multisample";case n.RENDERBUFFER_SAMPLES:return"renderbuffer samples"}return"unknown error"}function M(n,N){const re=n.checkFramebufferStatus(n.FRAMEBUFFER);if(re!==n.FRAMEBUFFER_COMPLETE){const le=t(n,re);throw new Error(`Framebuffer status: ${le}${N?` (${N})`:""}`)}}function d(n){const N=n.createFramebuffer();if(N===null)throw new Error("Could not create WebGL framebuffer");return N}function _(n){let N=d(n),re=!1;return{id:T(),bind:()=>n.bindFramebuffer(n.FRAMEBUFFER,N),reset:()=>{N=d(n)},destroy:()=>{re||(n.deleteFramebuffer(N),re=!0)}}}function x(){return{id:T(),bind:()=>{},reset:()=>{},destroy:()=>{}}}var C=r(76829),j=r(23513),E=r(66675);function G(n){const N=(0,e.WD)(n);if(N===null)throw new Error('Could not find support for "instanced_arrays"');const re=(0,e.dh)(n);if(re===null)throw new Error('Could not find support for "element_index_uint"');const le=(0,e.e_)(n);if(le===null)throw new Error('Could not find support for "standard_derivatives"');const me=(0,e.w1)(n);j.Bb&&me===null&&console.log('Could not find support for "texture_float"');const Te=(0,e.Bs)(n);j.Bb&&Te===null&&console.log('Could not find support for "texture_float_linear"');const Ie=(0,e.JR)(n);j.Bb&&Ie===null&&console.log('Could not find support for "texture_half_float"');const pe=(0,e.MS)(n);j.Bb&&pe===null&&console.log('Could not find support for "texture_half_float_linear"');const ve=(0,e.n_)(n);j.Bb&&ve===null&&console.log('Could not find support for "depth_texture"');const de=(0,e.MT)(n);j.Bb&&de===null&&console.log('Could not find support for "blend_minmax"');const ge=(0,e.l4)(n);j.Bb&&ge===null&&console.log('Could not find support for "vertex_array_object"');const ne=(0,e.ct)(n);j.Bb&&ne===null&&console.log('Could not find support for "frag_depth"');const xe=(0,e.af)(n);j.Bb&&xe===null&&console.log('Could not find support for "color_buffer_float"');const fe=(0,e.bt)(n);j.Bb&&fe===null&&console.log('Could not find support for "color_buffer_half_float"');const he=(0,e.m6)(n);j.Bb&&he===null&&console.log('Could not find support for "draw_buffers"');const Ee=(0,e.J6)(n);j.Bb&&Ee===null&&console.log('Could not find support for "draw_buffers_indexed"');const Le=(0,e.CI)(n);j.Bb&&Le===null&&console.log('Could not find support for "shader_texture_lod"');const Pe=(0,e.jU)(n);j.Bb&&Pe===null&&console.log('Could not find support for "sRGB"');const Be=(0,e.QB)(n);j.Bb&&Be===null&&console.log('Could not find support for "disjoint_timer_query"');const Ge=(0,e.Kt)(n);j.Bb&&Ge===null&&console.log('Could not find support for "multi_draw"');const Me=(0,e.L4)(n);j.Bb&&Me===null&&console.log('Could not find support for "draw_instanced_base_vertex_base_instance"');const ze=(0,e.wM)(n);j.Bb&&ze===null&&console.log('Could not find support for "multi_draw_instanced_base_vertex_base_instance"');const Ue=(0,e.qr)(n);j.Bb&&Ue===null&&console.log('Could not find support for "parallel_shader_compile"');const We=(0,e.Yl)(n);j.Bb&&We===null&&console.log('Could not find support for "fbo_render_mipmap"');const Qe=(0,e.kR)(n);j.Bb&&Qe===null&&console.log('Could not find support for "provoking_vertex"');const Ne=(0,e.qt)(n);j.Bb&&Ne===null&&console.log('Could not find support for "clip_cull_distance"');const te=(0,e.Z1)(n);j.Bb&&te===null&&console.log('Could not find support for "conservative_depth"');const Se=(0,e.VD)(n);j.Bb&&Se===null&&console.log('Could not find support for "stencil_texturing"');const Ce=(0,e.qf)(n);j.Bb&&Ce===null&&console.log('Could not find support for "clip_control"');const _e=(0,e.ci)(n);j.Bb&&_e===null&&console.log('Could not find support for "render_snorm"');const be=(0,e.DJ)(n);j.Bb&&be===null&&console.log('Could not find support for "render_shared_exponent"');const Ae=(0,e.Jd)(n);j.Bb&&Ae===null&&console.log('Could not find support for "texture_norm16"');const Re=(0,e.Bt)(n);j.Bb&&Re===null&&console.log('Could not find support for "depth_clamp"');const Fe=(0,e.fr)(n);j.Bb&&Fe===null&&console.log('Could not find support for "multiview2"');const ke=(0,e.Du)(n);return{instancedArrays:N,standardDerivatives:le,elementIndexUint:re,textureFloat:me,textureFloatLinear:Te,textureHalfFloat:Ie,textureHalfFloatLinear:pe,depthTexture:ve,blendMinMax:de,vertexArrayObject:ge,fragDepth:ne,colorBufferFloat:xe,colorBufferHalfFloat:fe,drawBuffers:he,drawBuffersIndexed:Ee,shaderTextureLod:Le,sRGB:Pe,disjointTimerQuery:Be,multiDraw:Ge,drawInstancedBaseVertexBaseInstance:Me,multiDrawInstancedBaseVertexBaseInstance:ze,parallelShaderCompile:Ue,fboRenderMipmap:We,provokingVertex:Qe,clipCullDistance:Ne,conservativeDepth:te,stencilTexturing:Se,clipControl:Ce,renderSnorm:_e,renderSharedExponent:be,textureNorm16:Ae,depthClamp:Re,multiview2:Fe,noNonInstancedActiveAttribs:ke}}function z(n,N){const re=G(n);(0,E.IF)(N,(le,me)=>{me==="noNonInstancedActiveAttribs"?N.noNonInstancedActiveAttribs=re.noNonInstancedActiveAttribs:le!==null&&(re[me]===null?N[me]=null:Object.assign(le,re[me]))})}function P(n,N){let re={},le=n.getParameter(n.FRONT_FACE),me=n.getParameter(n.CULL_FACE_MODE),Te=n.getParameter(n.DEPTH_WRITEMASK),Ie=n.getParameter(n.DEPTH_CLEAR_VALUE),pe=n.getParameter(n.DEPTH_FUNC),ve=n.getParameter(n.COLOR_WRITEMASK),de=n.getParameter(n.COLOR_CLEAR_VALUE),ge=n.getParameter(n.BLEND_SRC_RGB),ne=n.getParameter(n.BLEND_DST_RGB),xe=n.getParameter(n.BLEND_SRC_ALPHA),fe=n.getParameter(n.BLEND_DST_ALPHA),he=n.getParameter(n.BLEND_COLOR),Ee=n.getParameter(n.BLEND_EQUATION_RGB),Le=n.getParameter(n.BLEND_EQUATION_ALPHA),Pe=n.getParameter(n.STENCIL_FUNC),Be=n.getParameter(n.STENCIL_VALUE_MASK),Ge=n.getParameter(n.STENCIL_REF),Me=n.getParameter(n.STENCIL_BACK_FUNC),ze=n.getParameter(n.STENCIL_BACK_VALUE_MASK),Ue=n.getParameter(n.STENCIL_BACK_REF),We=n.getParameter(n.STENCIL_WRITEMASK),Qe=n.getParameter(n.STENCIL_BACK_WRITEMASK),Ne=n.getParameter(n.STENCIL_FAIL),te=n.getParameter(n.STENCIL_PASS_DEPTH_PASS),Se=n.getParameter(n.STENCIL_PASS_DEPTH_FAIL),Ce=n.getParameter(n.STENCIL_BACK_FAIL),_e=n.getParameter(n.STENCIL_BACK_PASS_DEPTH_PASS),be=n.getParameter(n.STENCIL_BACK_PASS_DEPTH_FAIL),Ae=n.getParameter(n.MAX_VERTEX_ATTRIBS);const Re=[];let Fe=n.getParameter(n.VIEWPORT),ke=n.getParameter(n.SCISSOR_BOX),je=N.clipControl?n.getParameter(N.clipControl.CLIP_ORIGIN):-1,Ke=N.clipControl?n.getParameter(N.clipControl.CLIP_DEPTH_MODE):-1;const Xe=()=>{for(let ye=0;ye<Ae;++ye)Re[ye]=0};return Xe(),{currentProgramId:-1,currentMaterialId:-1,currentRenderItemId:-1,enable:ye=>{re[ye]!==!0&&(n.enable(ye),re[ye]=!0)},disable:ye=>{re[ye]!==!1&&(n.disable(ye),re[ye]=!1)},frontFace:ye=>{ye!==le&&(n.frontFace(ye),le=ye)},cullFace:ye=>{ye!==me&&(n.cullFace(ye),me=ye)},depthMask:ye=>{ye!==Te&&(n.depthMask(ye),Te=ye)},clearDepth:ye=>{ye!==Ie&&(n.clearDepth(ye),Ie=ye)},depthFunc:ye=>{ye!==pe&&(n.depthFunc(ye),pe=ye)},colorMask:(ye,Oe,we,Ve)=>{(ye!==ve[0]||Oe!==ve[1]||we!==ve[2]||Ve!==ve[3])&&(n.colorMask(ye,Oe,we,Ve),ve[0]=ye,ve[1]=Oe,ve[2]=we,ve[3]=Ve)},clearColor:(ye,Oe,we,Ve)=>{(ye!==de[0]||Oe!==de[1]||we!==de[2]||Ve!==de[3])&&(n.clearColor(ye,Oe,we,Ve),de[0]=ye,de[1]=Oe,de[2]=we,de[3]=Ve)},blendFunc:(ye,Oe)=>{(ye!==ge||Oe!==ne||ye!==xe||Oe!==fe)&&(n.blendFunc(ye,Oe),ge=ye,ne=Oe,xe=ye,fe=Oe)},blendFuncSeparate:(ye,Oe,we,Ve)=>{(ye!==ge||Oe!==ne||we!==xe||Ve!==fe)&&(n.blendFuncSeparate(ye,Oe,we,Ve),ge=ye,ne=Oe,xe=we,fe=Ve)},blendEquation:ye=>{(ye!==Ee||ye!==Le)&&(n.blendEquation(ye),Ee=ye,Le=ye)},blendEquationSeparate:(ye,Oe)=>{(ye!==Ee||Oe!==Le)&&(n.blendEquationSeparate(ye,Oe),Ee=ye,Le=Oe)},blendColor:(ye,Oe,we,Ve)=>{(ye!==he[0]||Oe!==he[1]||we!==he[2]||Ve!==he[3])&&(n.blendColor(ye,Oe,we,Ve),he[0]=ye,he[1]=Oe,he[2]=we,he[3]=Ve)},stencilFunc:(ye,Oe,we)=>{(ye!==Pe||Oe!==Ge||we!==Be||ye!==Me||Oe!==Ue||we!==ze)&&(n.stencilFunc(ye,Oe,we),Pe=ye,Ge=Oe,Be=we,Me=ye,Ue=Oe,ze=we)},stencilFuncSeparate:(ye,Oe,we,Ve)=>{ye===n.FRONT?(Oe!==Pe||we!==Ge||Ve!==Be)&&(n.stencilFuncSeparate(ye,Oe,we,Ve),Pe=Oe,Ge=we,Be=Ve):ye===n.BACK?(Oe!==Me||we!==Ue||Ve!==ze)&&(n.stencilFuncSeparate(ye,Oe,we,Ve),Me=Oe,Ue=we,ze=Ve):ye===n.FRONT_AND_BACK&&(Oe!==Pe||we!==Ge||Ve!==Be||Oe!==Me||we!==Ue||Ve!==ze)&&(n.stencilFuncSeparate(ye,Oe,we,Ve),Pe=Oe,Ge=we,Be=Ve,Me=Oe,Ue=we,ze=Ve)},stencilMask:ye=>{(ye!==We||ye!==Qe)&&(n.stencilMask(ye),We=ye,Qe=ye)},stencilMaskSeparate:(ye,Oe)=>{ye===n.FRONT?Oe!==We&&(n.stencilMaskSeparate(ye,Oe),We=Oe):ye===n.BACK?Oe!==Qe&&(n.stencilMaskSeparate(ye,Oe),Qe=Oe):ye===n.FRONT_AND_BACK&&(Oe!==We||Oe!==Qe)&&(n.stencilMaskSeparate(ye,Oe),We=Oe,Qe=Oe)},stencilOp:(ye,Oe,we)=>{(ye!==Ne||Oe!==Se||we!==te||ye!==Ce||Oe!==be||we!==_e)&&(n.stencilOp(ye,Oe,we),Ne=ye,Se=Oe,te=we,Ce=ye,be=Oe,_e=we)},stencilOpSeparate:(ye,Oe,we,Ve)=>{ye===n.FRONT?(Oe!==Ne||we!==Se||Ve!==te)&&(n.stencilOpSeparate(ye,Oe,we,Ve),Ne=Oe,Se=we,te=Ve):ye===n.BACK?(Oe!==Ce||we!==be||Ve!==_e)&&(n.stencilOpSeparate(ye,Oe,we,Ve),Ce=Oe,be=we,_e=Ve):ye===n.FRONT_AND_BACK&&(Oe!==Ne||we!==Se||Ve!==te||Oe!==Ce||we!==be||Ve!==_e)&&(n.stencilOpSeparate(ye,Oe,we,Ve),Ne=Oe,Se=we,te=Ve,Ce=Oe,be=we,_e=Ve)},enableVertexAttrib:ye=>{n.enableVertexAttribArray(ye),Re[ye]=1},clearVertexAttribsState:Xe,disableUnusedVertexAttribs:()=>{for(let ye=0;ye<Ae;++ye)Re[ye]===0&&n.disableVertexAttribArray(ye)},viewport:(ye,Oe,we,Ve)=>{(ye!==Fe[0]||Oe!==Fe[1]||we!==Fe[2]||Ve!==Fe[3])&&(n.viewport(ye,Oe,we,Ve),Fe[0]=ye,Fe[1]=Oe,Fe[2]=we,Fe[3]=Ve)},scissor:(ye,Oe,we,Ve)=>{(ye!==ke[0]||Oe!==ke[1]||we!==ke[2]||Ve!==ke[3])&&(n.scissor(ye,Oe,we,Ve),ke[0]=ye,ke[1]=Oe,ke[2]=we,ke[3]=Ve)},clipControl:N.clipControl?(ye,Oe)=>{(ye!==je||Oe!==Ke)&&(N.clipControl.clipControl(ye,Oe),je=ye,Ke=Oe)}:void 0,reset:()=>{re={},le=n.getParameter(n.FRONT_FACE),me=n.getParameter(n.CULL_FACE_MODE),Te=n.getParameter(n.DEPTH_WRITEMASK),Ie=n.getParameter(n.DEPTH_CLEAR_VALUE),pe=n.getParameter(n.DEPTH_FUNC),ve=n.getParameter(n.COLOR_WRITEMASK),de=n.getParameter(n.COLOR_CLEAR_VALUE),ge=n.getParameter(n.BLEND_SRC_RGB),ne=n.getParameter(n.BLEND_DST_RGB),xe=n.getParameter(n.BLEND_SRC_ALPHA),fe=n.getParameter(n.BLEND_DST_ALPHA),he=n.getParameter(n.BLEND_COLOR),Ee=n.getParameter(n.BLEND_EQUATION_RGB),Le=n.getParameter(n.BLEND_EQUATION_ALPHA),Pe=n.getParameter(n.STENCIL_FUNC),Be=n.getParameter(n.STENCIL_VALUE_MASK),Ge=n.getParameter(n.STENCIL_REF),Me=n.getParameter(n.STENCIL_BACK_FUNC),ze=n.getParameter(n.STENCIL_BACK_VALUE_MASK),Ue=n.getParameter(n.STENCIL_BACK_REF),We=n.getParameter(n.STENCIL_WRITEMASK),Qe=n.getParameter(n.STENCIL_BACK_WRITEMASK),Ne=n.getParameter(n.STENCIL_FAIL),te=n.getParameter(n.STENCIL_PASS_DEPTH_PASS),Se=n.getParameter(n.STENCIL_PASS_DEPTH_FAIL),Ce=n.getParameter(n.STENCIL_BACK_FAIL),_e=n.getParameter(n.STENCIL_BACK_PASS_DEPTH_PASS),be=n.getParameter(n.STENCIL_BACK_PASS_DEPTH_FAIL),Ae=n.getParameter(n.MAX_VERTEX_ATTRIBS),Re.length=0;for(let ye=0;ye<Ae;++ye)Re[ye]=0;Fe=n.getParameter(n.VIEWPORT),ke=n.getParameter(n.SCISSOR_BOX),je=N.clipControl?n.getParameter(N.clipControl.CLIP_ORIGIN):-1,Ke=N.clipControl?n.getParameter(N.clipControl.CLIP_DEPTH_MODE):-1}}}var b=r(99335),V=r(89790),h=r(81886),y=r(61492),p=r(68947);const v=(0,i.q)();function m(n,N){switch(N){case"depth16":return n.DEPTH_COMPONENT16;case"stencil8":return n.STENCIL_INDEX8;case"rgba4":return n.RGBA4;case"depth-stencil":return n.DEPTH_STENCIL;case"depth24":if((0,e.C6)(n))return n.DEPTH_COMPONENT24;throw new Error("WebGL2 needed for `depth24` renderbuffer format");case"depth32f":if((0,e.C6)(n))return n.DEPTH_COMPONENT32F;throw new Error("WebGL2 needed for `depth32f` renderbuffer format");case"depth24-stencil8":if((0,e.C6)(n))return n.DEPTH24_STENCIL8;throw new Error("WebGL2 needed for `depth24-stencil8` renderbuffer format");case"depth32f-stencil8":if((0,e.C6)(n))return n.DEPTH32F_STENCIL8;throw new Error("WebGL2 needed for `depth32f-stencil8` renderbuffer format")}}function g(n){switch(n){case"depth16":return 4;case"stencil8":return 2;case"rgba4":return 4;case"depth-stencil":return 4;case"depth24":return 3;case"depth32f":return 4;case"depth24-stencil8":return 4;case"depth32f-stencil8":return 5}}function f(n,N){switch(N){case"depth":return n.DEPTH_ATTACHMENT;case"stencil":return n.STENCIL_ATTACHMENT;case"depth-stencil":return n.DEPTH_STENCIL_ATTACHMENT;case"color0":return n.COLOR_ATTACHMENT0}}function u(n){const N=n.createRenderbuffer();if(N===null)throw new Error("Could not create WebGL renderbuffer");return N}function l(n,N,re,le,me){let Te=u(n);const Ie=()=>n.bindRenderbuffer(n.RENDERBUFFER,Te),pe=m(n,N),ve=f(n,re);function de(){Ie(),n.renderbufferStorage(n.RENDERBUFFER,pe,le,me)}de();let ge=!1;return{id:v(),getByteCount:()=>g(N)*le*me,bind:Ie,attachFramebuffer:ne=>{ne.bind(),Ie(),n.framebufferRenderbuffer(n.FRAMEBUFFER,ve,n.RENDERBUFFER,Te),j.Bb&&M(n)},detachFramebuffer:ne=>{ne.bind(),Ie(),n.framebufferRenderbuffer(n.FRAMEBUFFER,ve,n.RENDERBUFFER,null),j.Bb&&M(n)},setSize:(ne,xe)=>{le=ne,me=xe,de()},reset:()=>{Te=u(n),de()},destroy:()=>{ge||(n.deleteRenderbuffer(Te),ge=!0)}}}var A=r(96484);const c=(0,i.q)();function D(n){const{vertexArrayObject:N}=n;if(!N)throw new Error("VertexArrayObject not supported");const re=N.createVertexArray();if(!re)throw new Error("Could not create WebGL vertex array");return re}function F(n){const{vertexArrayObject:N}=n;if(N===null)throw new Error("VertexArrayObject not supported");return N}function a(n,N,re,le,me){const Te=c();let Ie=D(N),pe=F(N);function ve(){pe.bindVertexArray(Ie),me&&me.bind(),re.bindAttributes(le),pe.bindVertexArray(null),de=!0}let de=!1,ge=!1;return{id:Te,bind:()=>{de||ve(),pe.bindVertexArray(Ie)},update:ve,reset:()=>{Ie=D(N),pe=F(N),de=!1},destroy:()=>{ge||(me&&(pe.bindVertexArray(Ie),n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,null)),pe.deleteVertexArray(Ie),ge=!0)}}}var B=r(99066);function O(n){return typeof n=="boolean"?n?1:0:typeof n=="number"?n*1e4:(0,p.YZ)(n)}function k(n){return{...n.value,destroy:()=>{n.free()}}}function H(n,N,re,le,me){const Te={attribute:new Set,elements:new Set,pixelPack:new Set,framebuffer:new Set,program:new Set,renderbuffer:new Set,shader:new Set,texture:new Set,cubeTexture:new Set,vertexArray:new Set};function Ie(ne,xe){return Te[ne].add(xe),re.resourceCounts[ne]+=1,{...xe,destroy:()=>{xe.destroy(),Te[ne].delete(xe),re.resourceCounts[ne]-=1}}}const pe=(0,y.Oe)(ne=>JSON.stringify(ne),ne=>Ie("shader",(0,V.g)(n,ne)),ne=>{ne.destroy()});function ve(ne,xe){return k(pe.get({type:ne,source:xe}))}const de=new Set,ge=(0,y.Oe)(ne=>{var xe;const fe=[ne.shaderCode.id],he=((xe=ne.defineValues.dRenderVariant)===null||xe===void 0?void 0:xe.ref.value)||"";return Object.keys(ne.defineValues).forEach(Ee=>{var Le,Pe;!((Pe=(Le=ne.shaderCode).ignoreDefine)===null||Pe===void 0)&&Pe.call(Le,Ee,he,ne.defineValues)||fe.push((0,p.YZ)(Ee),O(ne.defineValues[Ee].ref.value))}),(0,p.TI)(fe).toString()},ne=>{const xe=(0,b.r)(n,N,le,me,ve,ne);return xe.variant!=="compute"&&de.add(xe),Ie("program",xe)},ne=>{de.delete(ne),ne.destroy()});return{attribute:(ne,xe,fe,he)=>Ie("attribute",(0,h.Fu)(n,N,le,ne,xe,fe,he)),elements:(ne,xe)=>Ie("elements",(0,h.ki)(n,ne,xe)),pixelPack:(ne,xe)=>{if(!(0,e.C6)(n))throw new Error("WebGL2 is required for pixel-pack buffers");return Ie("pixelPack",(0,h.K8)(n,le,ne,xe))},framebuffer:()=>Ie("framebuffer",_(n)),program:(ne,xe,fe)=>k(ge.get({defineValues:ne,shaderCode:xe,schema:fe})),renderbuffer:(ne,xe,fe,he)=>Ie("renderbuffer",l(n,ne,xe,fe,he)),shader:ve,texture:(ne,xe,fe,he)=>Ie("texture",(0,A.sZ)(n,le,ne,xe,fe,he)),cubeTexture:(ne,xe,fe)=>Ie("cubeTexture",(0,A.ji)(n,ne,xe,fe)),vertexArray:(ne,xe,fe)=>Ie("vertexArray",a(n,le,ne,xe,fe)),getByteCounts:()=>{let ne=0;Te.texture.forEach(Pe=>{ne+=Pe.getByteCount()});let xe=0;Te.cubeTexture.forEach(Pe=>{xe+=Pe.getByteCount()});let fe=0;Te.attribute.forEach(Pe=>{fe+=Pe.getByteCount()});let he=0;Te.elements.forEach(Pe=>{he+=Pe.getByteCount()});let Ee=0;Te.pixelPack.forEach(Pe=>{Ee+=Pe.getByteCount()});let Le=0;return Te.renderbuffer.forEach(Pe=>{Le+=Pe.getByteCount()}),{texture:ne,cubeTexture:xe,attribute:fe,elements:he,pixelPack:Ee,renderbuffer:Le}},linkPrograms:ne=>{for(const xe of de)ne&&!ne.includes(xe.variant)||xe.link()},finalizePrograms:(ne,xe)=>{let fe=!0,he=0;for(const Be of de)Be.isReady()&&de.delete(Be),(!ne||ne.includes(Be.variant))&&(fe=!1,he+=1);if(fe)return!0;let Ee=!0,Le=0;const Pe=(0,B.t)();for(const Be of de)if(!(ne&&!ne.includes(Be.variant))&&(Be.finalize(xe)?(de.delete(Be),Le+=1):Ee=!1,!xe&&(0,B.t)()-Pe>16)){Ee=!1;break}return j.g$&&console.log(`Finalized ${Le} of ${he} programs (${ne?ne.join(", "):"all"}) in ${((0,B.t)()-Pe).toFixed(2)} ms`),Ee},reset:()=>{Te.attribute.forEach(ne=>ne.reset()),Te.elements.forEach(ne=>ne.reset()),Te.pixelPack.forEach(ne=>ne.reset()),Te.framebuffer.forEach(ne=>ne.reset()),Te.renderbuffer.forEach(ne=>ne.reset()),Te.shader.forEach(ne=>ne.reset()),Te.program.forEach(ne=>ne.reset()),Te.vertexArray.forEach(ne=>ne.reset()),Te.texture.forEach(ne=>ne.reset()),Te.cubeTexture.forEach(ne=>ne.reset())},destroy:()=>{Te.attribute.forEach(ne=>ne.destroy()),Te.elements.forEach(ne=>ne.destroy()),Te.pixelPack.forEach(ne=>ne.destroy()),Te.framebuffer.forEach(ne=>ne.destroy()),Te.renderbuffer.forEach(ne=>ne.destroy()),Te.shader.forEach(ne=>ne.destroy()),Te.program.forEach(ne=>ne.destroy()),Te.vertexArray.forEach(ne=>ne.destroy()),Te.texture.forEach(ne=>ne.destroy()),Te.cubeTexture.forEach(ne=>ne.destroy()),pe.clear(),ge.clear(),de.clear()}}}const I=(0,i.q)();function L(n,N,re,le,me=!0,Te="uint8",Ie="nearest",pe="rgba"){if(pe==="alpha"&&!(0,e.C6)(n))throw new Error("cannot render to alpha format in webgl1");const ve=N.framebuffer(),de=Te==="fp16"?N.texture("image-float16",pe,"fp16",Ie):Te==="float32"?N.texture("image-float32",pe,"float",Ie):N.texture("image-uint8",pe,"ubyte",Ie),ge=me?(0,e.C6)(n)?N.renderbuffer("depth32f","depth",re,le):N.renderbuffer("depth16","depth",re,le):null;function ne(){de.define(re,le),de.attachFramebuffer(ve,"color0"),ge&&ge.attachFramebuffer(ve)}ne();let xe=!1;return{id:I(),texture:de,framebuffer:ve,depthRenderbuffer:ge,getByteCount:()=>de.getByteCount()+(ge?ge.getByteCount():0),getWidth:()=>re,getHeight:()=>le,bind:()=>{ve.bind()},setSize:(fe,he)=>{re===fe&&le===he||(re=fe,le=he,de.define(re,le),ge&&ge.setSize(re,le))},reset:()=>{ne()},destroy:()=>{xe||(de.destroy(),ve.destroy(),ge&&ge.destroy(),xe=!0)}}}var Q=r(9998),S=r(31982);function W(n,N){function re(me){try{return n.getContext(me,N)}catch{return null}}const le=(N?.preferWebGl1?null:re("webgl2"))||re("webgl")||re("experimental-webgl");return j.Bb&&console.log(`isWebgl2: ${(0,e.C6)(le)}`),le}function X(n,N){switch(N){case n.NO_ERROR:return"no error";case n.INVALID_ENUM:return"invalid enum";case n.INVALID_VALUE:return"invalid value";case n.INVALID_OPERATION:return"invalid operation";case n.INVALID_FRAMEBUFFER_OPERATION:return"invalid framebuffer operation";case n.OUT_OF_MEMORY:return"out of memory";case n.CONTEXT_LOST_WEBGL:return"context lost"}return"unknown error"}function w(n,N){const re=n.getError();re!==n.NO_ERROR&&console.log(`WebGL error: '${X(n,re)}'${N?` (${N})`:""}`)}function Z(n,N){const re=[];for(const le in n)n[le]===N&&re.push(le);return re.length?re.join(" | "):`0x${N.toString(16)}`}function R(n){const N=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS);for(let me=0;me<N;++me)n.activeTexture(n.TEXTURE0+me),n.bindTexture(n.TEXTURE_2D,null),n.bindTexture(n.TEXTURE_CUBE_MAP,null),(0,e.C6)(n)&&(n.bindTexture(n.TEXTURE_2D_ARRAY,null),n.bindTexture(n.TEXTURE_3D,null));const re=n.createBuffer();n.bindBuffer(n.ARRAY_BUFFER,re);const le=n.getParameter(n.MAX_VERTEX_ATTRIBS);for(let me=0;me<le;++me)n.vertexAttribPointer(me,1,n.FLOAT,!1,0,0);n.bindBuffer(n.ARRAY_BUFFER,null),n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,null),n.bindRenderbuffer(n.RENDERBUFFER,null),n.bindFramebuffer(n.FRAMEBUFFER,null),(0,e.C6)(n)&&(n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBuffer(n.PIXEL_PACK_BUFFER,null))}const K=new Uint8Array(4);function o(n,N,re){n.getSyncParameter(N,n.SYNC_STATUS)===n.SIGNALED?(n.deleteSync(N),re()):C._F.setImmediate(o,n,N,re)}function s(n,N){const re=n.fenceSync(n.SYNC_GPU_COMMANDS_COMPLETE,0);re?C._F.setImmediate(o,n,re,N):(console.warn("Could not create a WebGLSync object"),n.readPixels(0,0,1,1,n.RGBA,n.UNSIGNED_BYTE,K),N())}let se=!1;function ce(n){return new Promise(N=>{(0,e.C6)(n)?s(n,N):(se||(console.info("Sync object not supported in WebGL"),se=!0),$(n),N())})}function $(n){n.bindFramebuffer(n.FRAMEBUFFER,null),n.readPixels(0,0,1,1,n.RGBA,n.UNSIGNED_BYTE,K)}function U(n,N,re,le,me,Te){if(j.Bb&&M(n),Te instanceof Uint8Array)n.readPixels(N,re,le,me,n.RGBA,n.UNSIGNED_BYTE,Te);else if(Te instanceof Float32Array)n.readPixels(N,re,le,me,n.RGBA,n.FLOAT,Te);else if(Te instanceof Int32Array&&(0,e.C6)(n))n.readPixels(N,re,le,me,n.RGBA_INTEGER,n.INT,Te);else throw new Error("unsupported readPixels buffer type");j.Bb&&w(n)}function q(n,N){N?n.bindFramebuffer(n.FRAMEBUFFER,N.framebuffer):n.bindFramebuffer(n.FRAMEBUFFER,null)}function ee(n,N,re){var le,me;let Te=(le=N?.framebufferWidth)!==null&&le!==void 0?le:n.drawingBufferWidth;re==="screen-space"&&(Te*=2);const Ie=(me=N?.framebufferHeight)!==null&&me!==void 0?me:n.drawingBufferHeight;return{width:Te,height:Ie}}function ae(n,N,re,le){const me=N==="vertex"?n.VERTEX_SHADER:n.FRAGMENT_SHADER,Te=n[`${re.toUpperCase()}_${le.toUpperCase()}`];return n.getShaderPrecisionFormat(me,Te)}function J(n,N){return{lowFloat:ae(n,N,"low","float"),mediumFloat:ae(n,N,"medium","float"),highFloat:ae(n,N,"high","float"),lowInt:ae(n,N,"low","int"),mediumInt:ae(n,N,"medium","int"),highInt:ae(n,N,"high","int")}}function oe(){return{resourceCounts:{attribute:0,elements:0,pixelPack:0,framebuffer:0,program:0,renderbuffer:0,shader:0,texture:0,cubeTexture:0,vertexArray:0},drawCount:0,instanceCount:0,instancedDrawCount:0,calls:{drawInstanced:0,drawInstancedBase:0,multiDrawInstancedBase:0,counts:0},culled:{lod:0,frustum:0,occlusion:0}}}function Y(n,N){return{maxTextureSize:n.getParameter(n.MAX_TEXTURE_SIZE),max3dTextureSize:(0,e.C6)(n)?n.getParameter(n.MAX_3D_TEXTURE_SIZE):0,maxRenderbufferSize:n.getParameter(n.MAX_RENDERBUFFER_SIZE),maxDrawBuffers:N.drawBuffers?n.getParameter(N.drawBuffers.MAX_DRAW_BUFFERS):0,maxTextureImageUnits:n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),maxVertexTextureImageUnits:n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS)}}function ie(n,N={}){const re=G(n),le=P(n,re),me=oe(),Te=Y(n,re),Ie=H(n,le,me,re,Te),pe=(0,S.C)(n,re,me);if(Te.maxVertexTextureImageUnits<8)throw new Error('Need "MAX_VERTEX_TEXTURE_IMAGE_UNITS" >= 8');const ve={vertex:J(n,"vertex"),fragment:J(n,"fragment")};j.Bb&&console.log({parameters:Te,shaderPrecisionFormats:ve});const de=re.provokingVertex;de?.provokingVertex(de.FIRST_VERTEX_CONVENTION);let ge=!1;const ne=new Q.B;let xe=N.pixelScale||1;const fe={session:void 0,layer:void 0,changed:new Q.B,clear:()=>{fe.layer=void 0,fe.session=void 0,fe.changed.next()}},he=new Set;return{gl:n,isWebGL2:(0,e.C6)(n),get pixelRatio(){return(typeof window<"u"&&window.devicePixelRatio||1)*(xe||1)},extensions:re,state:le,stats:me,resources:Ie,timer:pe,get maxTextureSize(){return Te.maxTextureSize},get max3dTextureSize(){return Te.max3dTextureSize},get maxRenderbufferSize(){return Te.maxRenderbufferSize},get maxDrawBuffers(){return Te.maxDrawBuffers},get maxTextureImageUnits(){return Te.maxTextureImageUnits},get shaderPrecisionFormats(){return ve},namedComputeRenderables:Object.create(null),namedFramebuffers:Object.create(null),namedTextures:Object.create(null),get isContextLost(){return ge||n.isContextLost()},contextRestored:ne,setContextLost:()=>{ge=!0,pe.clear()},handleContextRestored:Ee=>{z(n,re),le.reset(),le.currentMaterialId=-1,le.currentProgramId=-1,le.currentRenderItemId=-1,Ie.reset(),he.forEach(Le=>Le.reset()),Ee?.(),ge=!1,ne.next((0,B.t)())},xr:{get session(){return fe.session},changed:fe.changed,set:async(Ee,Le)=>{var Pe,Be;if(fe.session!==Ee&&(await((Pe=fe.session)===null||Pe===void 0?void 0:Pe.end()),Ee!==void 0))try{await n.makeXRCompatible(),fe.session=Ee,fe.layer=new XRWebGLLayer(fe.session,n,{antialias:!0,alpha:!0,depth:!0,framebufferScaleFactor:xe*((Be=Le?.resolutionScale)!==null&&Be!==void 0?Be:1)}),await fe.session.updateRenderState({baseLayer:fe.layer}),fe.session.addEventListener("end",fe.clear),fe.changed.next()}catch(Ge){throw Ee?await Ee.end():(fe.layer=void 0,fe.session=void 0),Ge}},end:async()=>{var Ee;return(Ee=fe.session)===null||Ee===void 0?void 0:Ee.end()}},setPixelScale:Ee=>{xe=Ee},createRenderTarget:(Ee,Le,Pe,Be,Ge,Me)=>{const ze=L(n,Ie,Ee,Le,Pe,Be,Ge,Me);return he.add(ze),{...ze,destroy:()=>{ze.destroy(),he.delete(ze)}}},createDrawTarget:()=>({id:-1,texture:(0,A.z6)(n),framebuffer:x(),depthRenderbuffer:null,getByteCount:()=>0,getWidth:()=>{var Ee;return ee(n,fe.layer,(Ee=fe.session)===null||Ee===void 0?void 0:Ee.interactionMode).width},getHeight:()=>{var Ee;return ee(n,fe.layer,(Ee=fe.session)===null||Ee===void 0?void 0:Ee.interactionMode).height},bind:()=>{q(n,fe.layer)},setSize:()=>{},reset:()=>{},destroy:()=>{}}),bindDrawingBuffer:()=>q(n,fe.layer),getDrawingBufferSize:()=>{var Ee;return ee(n,fe.layer,(Ee=fe.session)===null||Ee===void 0?void 0:Ee.interactionMode)},readPixels:(Ee,Le,Pe,Be,Ge)=>{U(n,Ee,Le,Pe,Be,Ge)},waitForGpuCommandsComplete:()=>ce(n),waitForGpuCommandsCompleteSync:()=>$(n),getFenceSync:()=>(0,e.C6)(n)?n.fenceSync(n.SYNC_GPU_COMMANDS_COMPLETE,0):null,checkSyncStatus:Ee=>(0,e.C6)(n)?n.getSyncParameter(Ee,n.SYNC_STATUS)===n.SIGNALED?(n.deleteSync(Ee),!0):!1:!0,deleteSync:Ee=>{(0,e.C6)(n)&&n.deleteSync(Ee)},clear:(Ee,Le,Pe,Be)=>{const Ge=ee(n,fe.layer);q(n,fe.layer),le.enable(n.SCISSOR_TEST),le.depthMask(!0),le.colorMask(!0,!0,!0,!0),le.clearColor(Ee,Le,Pe,Be),le.viewport(0,0,Ge.width,Ge.height),le.scissor(0,0,Ge.width,Ge.height),n.clear(n.COLOR_BUFFER_BIT|n.DEPTH_BUFFER_BIT)},checkError:Ee=>{w(n,Ee)},checkFramebufferStatus:Ee=>{M(n,Ee)},destroy:Ee=>{var Le,Pe,Be,Ge;Ie.destroy(),R(n),(Le=fe.session)===null||Le===void 0||Le.removeEventListener("end",fe.clear),(Pe=fe.session)===null||Pe===void 0||Pe.end(),ne.complete(),fe.changed.complete(),Ee?.doNotForceWebGLContextLoss||((Be=n.getExtension("WEBGL_lose_context"))===null||Be===void 0||Be.loseContext(),(Ge=n.getExtension("STACKGL_destroy_context"))===null||Ge===void 0||Ge.destroy())}}}}),84204:((De,ue,r)=>{r.d(ue,{Wc:()=>x,_R:()=>j});var e=r(18836),i=r(11109);const T=[.5,0,0,-.5,0,0,0,.5,0,0,-.5,0,0,0,.5,0,0,-.5],t=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2],M=[0,2,4,0,4,3,1,2,5,1,5,3],d=[0,2,1,3,2,1,3,0,0,4,1,4,2,4,3,4,0,5,1,5,2,5,3,5];let _;function x(){return _||(_=(0,e.m9)(T,t)),_}let C;function j(){return C||(C=(0,e.m9)(T,M)),C}const E=(0,i.L3)(T,d);function G(){return E}}),85708:((De,ue,r)=>{r.d(ue,{W:()=>G});var e=r(70553),i=r(99548),T=r(93681),t=r(81555),M=r(30229);const d=`
precision highp float;
precision highp sampler2D;

uniform sampler2D tPreviousLevel;
uniform vec2 uInvSize;
uniform vec2 uOffset;

void main(void) {
    vec2 position = gl_FragCoord.xy * uInvSize + uOffset;

    float x = texture(tPreviousLevel, position).r;
    float y = textureOffset(tPreviousLevel, position, ivec2(-1, 0)).r;
    float z = textureOffset(tPreviousLevel, position, ivec2(-1, -1)).r;
    float w = textureOffset(tPreviousLevel, position, ivec2(0, -1)).r;

    gl_FragColor = vec4(max(max(x, y), max(z, w)));
}
`;var _=r(3911),x=r(25715),C=r(58232);const j={...C.du,tPreviousLevel:(0,t.$G)("texture","alpha","float","nearest"),uInvSize:(0,t.w5)("v2"),uOffset:(0,t.w5)("v2")},E=(0,M.NG)("hi-z",_.e,d);function G(z,P){const b={...C.OM,tPreviousLevel:i.IQ.create(P),uInvSize:i.IQ.create((0,e.Z)()),uOffset:i.IQ.create((0,e.Z)())},V={...j},h=(0,x.$h)(z,"triangles",E,V,b);return(0,T._)(h,b)}}),85777:((De,ue,r)=>{r.d(ue,{Km:()=>d,Xl:()=>M});var e=r(99548),i=r(35427),T=r(3060);const t=new Uint8Array(772);t[1]=1,t[2]=1,t[3]=1,t[256]=1,t[512]=1,t[768]=1,t[257]=2,t[513]=2,t[769]=2,t[258]=2,t[514]=2,t[770]=2,t[259]=2,t[515]=2,t[771]=2;function M(C,j){if(j===0)return 0;const E=new Uint32Array(C.buffer,0,C.buffer.byteLength>>2),G=j-4>>2,z=4*G;let P=0;if(G<0)for(let b=0;b<j;++b)P+=C[b]&&1;else{for(let b=0;b<G;++b){const V=E[b];P+=t[V&65535]+t[V>>16]}for(let b=z;b<j;++b)P+=C[b]&&1}return P/j}function d(C,j,E){if(E){const G=(0,T.xg)(Math.max(1,C),1,Uint8Array,E.tMarker.ref.value.array);return G.array.fill(0,0,C),e.IQ.updateIfChanged(E.uMarker,0),e.IQ.update(E.tMarker,G),e.IQ.update(E.uMarkerTexDim,i.ZY.create(G.width,G.height)),e.IQ.updateIfChanged(E.markerAverage,0),e.IQ.updateIfChanged(E.markerStatus,0),e.IQ.updateIfChanged(E.dMarkerType,j),E}else{const G=(0,T.xg)(Math.max(1,C),1,Uint8Array);return{uMarker:e.IQ.create(0),tMarker:e.IQ.create(G),uMarkerTexDim:e.IQ.create(i.ZY.create(G.width,G.height)),markerAverage:e.IQ.create(0),markerStatus:e.IQ.create(0),dMarkerType:e.IQ.create(j)}}}const _={array:new Uint8Array(1),width:1,height:1};function x(C){return C?(ValueCell.updateIfChanged(C.uMarker,0),ValueCell.update(C.tMarker,_),ValueCell.update(C.uMarkerTexDim,Vec2.create(1,1)),ValueCell.updateIfChanged(C.markerAverage,0),ValueCell.updateIfChanged(C.markerStatus,0),C):{uMarker:ValueCell.create(0),tMarker:ValueCell.create(_),uMarkerTexDim:ValueCell.create(Vec2.create(1,1)),markerAverage:ValueCell.create(0),markerStatus:ValueCell.create(0),dMarkerType:ValueCell.create("groupInstance")}}}),89025:((De,ue,r)=>{r.d(ue,{Gg:()=>d,MD:()=>E,Ti:()=>C,UG:()=>M,dn:()=>_,m6:()=>x});var e=r(99548),i=r(35427),T=r(3060),t=r(96484);function M(G,z,P,b){for(let V=z;V<P;++V)G[V]=b*255;return!0}function d(G,z){if(z===0||G.length<z)return 0;let P=0;for(let b=0;b<z;++b)P+=G[b];return P/(255*z)}function _(G,z){if(z===0||G.length<z)return 1;let P=255;for(let b=0;b<z;++b)G[b]>0&&G[b]<P&&(P=G[b]);return P/255}function x(G,z,P){G.fill(0,z,P)}function C(G,z,P){const b=(0,T.xg)(Math.max(1,G),1,Uint8Array,P&&P.tTransparency.ref.value.array);return P?(e.IQ.update(P.tTransparency,b),e.IQ.update(P.uTransparencyTexDim,i.ZY.create(b.width,b.height)),e.IQ.updateIfChanged(P.dTransparency,G>0),e.IQ.updateIfChanged(P.transparencyAverage,d(b.array,G)),e.IQ.updateIfChanged(P.transparencyMin,_(b.array,G)),e.IQ.updateIfChanged(P.dTransparencyType,z),P):{tTransparency:e.IQ.create(b),uTransparencyTexDim:e.IQ.create(i.ZY.create(b.width,b.height)),dTransparency:e.IQ.create(G>0),transparencyAverage:e.IQ.create(0),transparencyMin:e.IQ.create(1),tTransparencyGrid:e.IQ.create((0,t.z6)()),uTransparencyGridDim:e.IQ.create(i.eB.create(1,1,1)),uTransparencyGridTransform:e.IQ.create(i.Zb.create(0,0,0,1)),dTransparencyType:e.IQ.create(z),uTransparencyStrength:e.IQ.create(1)}}const j={array:new Uint8Array(1),width:1,height:1};function E(G){return G?(e.IQ.update(G.tTransparency,j),e.IQ.update(G.uTransparencyTexDim,i.ZY.create(1,1)),G):{tTransparency:e.IQ.create(j),uTransparencyTexDim:e.IQ.create(i.ZY.create(1,1)),dTransparency:e.IQ.create(!1),transparencyAverage:e.IQ.create(0),transparencyMin:e.IQ.create(1),tTransparencyGrid:e.IQ.create((0,t.z6)()),uTransparencyGridDim:e.IQ.create(i.eB.create(1,1,1)),uTransparencyGridTransform:e.IQ.create(i.Zb.create(0,0,0,1)),dTransparencyType:e.IQ.create("groupInstance"),uTransparencyStrength:e.IQ.create(1)}}}),89790:((De,ue,r)=>{r.d(ue,{A:()=>M,g:()=>d});var e=r(49574),i=r(23513);const T=(0,e.q)();function t(_){const x=_.split(`
`);for(let C=0;C<x.length;++C)x[C]=C+1+": "+x[C];return x.join(`
`)}function M(_,x){const{type:C,source:j}=x,E=_.createShader(C==="vert"?_.VERTEX_SHADER:_.FRAGMENT_SHADER);if(E===null)throw new Error(`Error creating ${C} shader`);if(_.shaderSource(E,j),_.compileShader(E),i.Bb&&_.getShaderParameter(E,_.COMPILE_STATUS)===!1)throw console.warn(`'${C}' shader info log '${_.getShaderInfoLog(E)}'
${t(j)}`),new Error(`Error compiling ${C} shader`);return E}function d(_,x){let C=M(_,x);return{id:T(),attach:j=>{_.attachShader(j,C)},reset:()=>{C=M(_,x)},destroy:()=>{_.deleteShader(C)}}}}),91795:((De,ue,r)=>{r.d(ue,{P:()=>C});var e=r(35427),i=r(79225),T=r(72562),t=r(11109);const M=(0,e.eB)(),d=e.$I.identity(),_=new Float32Array(18),x=new Uint8Array([0,1,2,3,4,5]);function C(j,E,G,z,P){const{origin:b,dirA:V,dirB:h,dirC:y}=E;e.eB.add(M,b,V),e.eB.toArray(e.eB.add(M,b,V),_,0),e.eB.toArray(e.eB.sub(M,b,V),_,3),e.eB.toArray(e.eB.add(M,b,h),_,6),e.eB.toArray(e.eB.sub(M,b,h),_,9),e.eB.toArray(e.eB.add(M,b,y),_,12),e.eB.toArray(e.eB.sub(M,b,y),_,15);const p=(0,t.L3)(_,x),v=T.n.volume(E),m=Math.cbrt(v)/300*G;i.P.addCage(j,d,p,m,z,P)}}),91965:((De,ue,r)=>{r.d(ue,{Rd:()=>G});var e=r(35427),i=r(18836),T=r(73003),t=r(12528);const M=e.eB.zero(),d=e.eB.zero(),_=e.eB.zero(),x=e.eB.zero(),C=(0,T.n)(3,!1);function j(){const b=(0,i.nT)(8);for(let V=0;V<3;++V){const h=(V+1)%3;e.eB.set(M,C[V*3],C[V*3+1],-.5),e.eB.set(d,C[h*3],C[h*3+1],-.5),e.eB.set(_,C[h*3],C[h*3+1],.5),e.eB.set(x,C[V*3],C[V*3+1],.5),b.add(M,d,_),b.add(_,x,M)}return e.eB.set(M,C[0],C[1],-.5),e.eB.set(d,C[3],C[4],-.5),e.eB.set(_,C[6],C[7],-.5),b.add(_,d,M),e.eB.set(M,C[0],C[1],.5),e.eB.set(d,C[3],C[4],.5),e.eB.set(_,C[6],C[7],.5),b.add(M,d,_),b.getPrimitive()}let E;function G(){return E||(E=j()),E}let z;function P(){return z||(z=PrismCage(C)),z}}),92313:((De,ue,r)=>{r.d(ue,{Bs:()=>G,Bt:()=>S,C6:()=>d,CI:()=>m,DJ:()=>L,Du:()=>X,J6:()=>v,JR:()=>z,Jd:()=>Q,Kt:()=>l,L4:()=>A,MS:()=>P,MT:()=>b,QB:()=>u,VD:()=>k,WD:()=>_,Yl:()=>F,Z1:()=>O,af:()=>h,bt:()=>y,ci:()=>I,ct:()=>V,dh:()=>C,e_:()=>x,fr:()=>W,jU:()=>f,kR:()=>a,l4:()=>j,m6:()=>p,n_:()=>g,qf:()=>H,qr:()=>D,qt:()=>B,w1:()=>E,wM:()=>c});var e=r(23513),i=r(83150),T=r(99335),t=r(89790);function M(o){return typeof WebGLRenderingContext<"u"&&o instanceof WebGLRenderingContext}function d(o){return typeof WebGL2RenderingContext<"u"&&o instanceof WebGL2RenderingContext}function _(o){if(d(o))return{drawArraysInstanced:o.drawArraysInstanced.bind(o),drawElementsInstanced:o.drawElementsInstanced.bind(o),vertexAttribDivisor:o.vertexAttribDivisor.bind(o),VERTEX_ATTRIB_ARRAY_DIVISOR:o.VERTEX_ATTRIB_ARRAY_DIVISOR};{const s=o.getExtension("ANGLE_instanced_arrays");return s===null?null:{drawArraysInstanced:s.drawArraysInstancedANGLE.bind(s),drawElementsInstanced:s.drawElementsInstancedANGLE.bind(s),vertexAttribDivisor:s.vertexAttribDivisorANGLE.bind(s),VERTEX_ATTRIB_ARRAY_DIVISOR:s.VERTEX_ATTRIB_ARRAY_DIVISOR_ANGLE}}}function x(o){if(d(o))return{FRAGMENT_SHADER_DERIVATIVE_HINT:o.FRAGMENT_SHADER_DERIVATIVE_HINT};{const s=o.getExtension("OES_standard_derivatives");return s===null?null:{FRAGMENT_SHADER_DERIVATIVE_HINT:s.FRAGMENT_SHADER_DERIVATIVE_HINT_OES}}}function C(o){return d(o)?{}:o.getExtension("OES_element_index_uint")}function j(o){if(d(o))return{VERTEX_ARRAY_BINDING:o.VERTEX_ARRAY_BINDING,bindVertexArray:o.bindVertexArray.bind(o),createVertexArray:o.createVertexArray.bind(o),deleteVertexArray:o.deleteVertexArray.bind(o),isVertexArray:o.isVertexArray.bind(o)};{const s=o.getExtension("OES_vertex_array_object");return s===null?null:{VERTEX_ARRAY_BINDING:s.VERTEX_ARRAY_BINDING_OES,bindVertexArray:s.bindVertexArrayOES.bind(s),createVertexArray:s.createVertexArrayOES.bind(s),deleteVertexArray:s.deleteVertexArrayOES.bind(s),isVertexArray:s.isVertexArrayOES.bind(s)}}}function E(o){return d(o)?{}:o.getExtension("OES_texture_float")}function G(o){return o.getExtension("OES_texture_float_linear")}function z(o){if(d(o))return{HALF_FLOAT:o.HALF_FLOAT};{const s=o.getExtension("OES_texture_half_float");return s===null?null:{HALF_FLOAT:s.HALF_FLOAT_OES}}}function P(o){return o.getExtension("OES_texture_half_float_linear")}function b(o){if(d(o))return{MIN:o.MIN,MAX:o.MAX};{const s=o.getExtension("EXT_blend_minmax");return s===null?null:{MIN:s.MIN_EXT,MAX:s.MAX_EXT}}}function V(o){return d(o)?{}:o.getExtension("EXT_frag_depth")}function h(o){if(d(o))return o.getExtension("EXT_color_buffer_float")===null?null:(o.getExtension("EXT_float_blend"),{RGBA32F:o.RGBA32F});{const s=o.getExtension("WEBGL_color_buffer_float");return s===null?(o.getExtension("OES_texture_float"),K(o,o.FLOAT)?{RGBA32F:34836}:null):(o.getExtension("EXT_float_blend"),{RGBA32F:s.RGBA32F_EXT})}}function y(o){if(d(o))return o.getExtension("EXT_color_buffer_half_float")===null?null:(o.getExtension("EXT_float_blend"),{RGBA16F:o.RGBA16F});{const s=o.getExtension("EXT_color_buffer_half_float");return s===null?(o.getExtension("OES_texture_half_float"),K(o,36193)?{RGBA16F:34842}:null):(o.getExtension("EXT_float_blend"),{RGBA16F:s.RGBA16F_EXT})}}function p(o){if(d(o))return{drawBuffers:o.drawBuffers.bind(o),COLOR_ATTACHMENT0:o.COLOR_ATTACHMENT0,COLOR_ATTACHMENT1:o.COLOR_ATTACHMENT1,COLOR_ATTACHMENT2:o.COLOR_ATTACHMENT2,COLOR_ATTACHMENT3:o.COLOR_ATTACHMENT3,COLOR_ATTACHMENT4:o.COLOR_ATTACHMENT4,COLOR_ATTACHMENT5:o.COLOR_ATTACHMENT5,COLOR_ATTACHMENT6:o.COLOR_ATTACHMENT6,COLOR_ATTACHMENT7:o.COLOR_ATTACHMENT7,DRAW_BUFFER0:o.DRAW_BUFFER0,DRAW_BUFFER1:o.DRAW_BUFFER1,DRAW_BUFFER2:o.DRAW_BUFFER2,DRAW_BUFFER3:o.DRAW_BUFFER3,DRAW_BUFFER4:o.DRAW_BUFFER4,DRAW_BUFFER5:o.DRAW_BUFFER5,DRAW_BUFFER6:o.DRAW_BUFFER6,DRAW_BUFFER7:o.DRAW_BUFFER7,MAX_COLOR_ATTACHMENTS:o.MAX_COLOR_ATTACHMENTS,MAX_DRAW_BUFFERS:o.MAX_DRAW_BUFFERS};{const s=o.getExtension("WEBGL_draw_buffers");return s===null?null:{drawBuffers:s.drawBuffersWEBGL.bind(s),COLOR_ATTACHMENT0:s.COLOR_ATTACHMENT0_WEBGL,COLOR_ATTACHMENT1:s.COLOR_ATTACHMENT1_WEBGL,COLOR_ATTACHMENT2:s.COLOR_ATTACHMENT2_WEBGL,COLOR_ATTACHMENT3:s.COLOR_ATTACHMENT3_WEBGL,COLOR_ATTACHMENT4:s.COLOR_ATTACHMENT4_WEBGL,COLOR_ATTACHMENT5:s.COLOR_ATTACHMENT5_WEBGL,COLOR_ATTACHMENT6:s.COLOR_ATTACHMENT6_WEBGL,COLOR_ATTACHMENT7:s.COLOR_ATTACHMENT7_WEBGL,DRAW_BUFFER0:s.DRAW_BUFFER0_WEBGL,DRAW_BUFFER1:s.DRAW_BUFFER1_WEBGL,DRAW_BUFFER2:s.DRAW_BUFFER2_WEBGL,DRAW_BUFFER3:s.DRAW_BUFFER3_WEBGL,DRAW_BUFFER4:s.DRAW_BUFFER4_WEBGL,DRAW_BUFFER5:s.DRAW_BUFFER5_WEBGL,DRAW_BUFFER6:s.DRAW_BUFFER6_WEBGL,DRAW_BUFFER7:s.DRAW_BUFFER7_WEBGL,MAX_COLOR_ATTACHMENTS:s.MAX_COLOR_ATTACHMENTS_WEBGL,MAX_DRAW_BUFFERS:s.MAX_DRAW_BUFFERS_WEBGL}}}function v(o){const s=o.getExtension("OES_draw_buffers_indexed");return s===null?null:{enablei:s.enableiOES.bind(s),disablei:s.disableiOES.bind(s),blendEquationi:s.blendEquationiOES.bind(s),blendEquationSeparatei:s.blendEquationSeparateiOES.bind(s),blendFunci:s.blendFunciOES.bind(s),blendFuncSeparatei:s.blendFuncSeparateiOES.bind(s),colorMaski:s.colorMaskiOES.bind(s)}}function m(o){return d(o)?{}:o.getExtension("EXT_shader_texture_lod")}function g(o){if(d(o))return{UNSIGNED_INT_24_8:o.UNSIGNED_INT_24_8};{const s=o.getExtension("WEBGL_depth_texture");return s===null?null:{UNSIGNED_INT_24_8:s.UNSIGNED_INT_24_8_WEBGL}}}function f(o){if(d(o))return{FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING:o.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING,SRGB8_ALPHA8:o.SRGB8_ALPHA8,SRGB8:o.SRGB8,SRGB:o.SRGB};{const s=o.getExtension("EXT_sRGB");return s===null?null:{FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING:s.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING_EXT,SRGB8_ALPHA8:s.SRGB8_ALPHA8_EXT,SRGB8:s.SRGB_ALPHA_EXT,SRGB:s.SRGB_EXT}}}function u(o){if(d(o)){const s=o.getExtension("EXT_disjoint_timer_query_webgl2")||o.getExtension("EXT_disjoint_timer_query");return s===null?null:{QUERY_COUNTER_BITS:s.QUERY_COUNTER_BITS_EXT,CURRENT_QUERY:o.CURRENT_QUERY,QUERY_RESULT:o.QUERY_RESULT,QUERY_RESULT_AVAILABLE:o.QUERY_RESULT_AVAILABLE,TIME_ELAPSED:s.TIME_ELAPSED_EXT,TIMESTAMP:s.TIMESTAMP_EXT,GPU_DISJOINT:s.GPU_DISJOINT_EXT,createQuery:o.createQuery.bind(o),deleteQuery:o.deleteQuery.bind(o),isQuery:o.isQuery.bind(o),beginQuery:o.beginQuery.bind(o),endQuery:o.endQuery.bind(o),queryCounter:s.queryCounterEXT.bind(s),getQuery:o.getQuery.bind(o),getQueryParameter:o.getQueryParameter.bind(o)}}else{const s=o.getExtension("EXT_disjoint_timer_query");return s===null?null:{QUERY_COUNTER_BITS:s.QUERY_COUNTER_BITS_EXT,CURRENT_QUERY:s.CURRENT_QUERY_EXT,QUERY_RESULT:s.QUERY_RESULT_EXT,QUERY_RESULT_AVAILABLE:s.QUERY_RESULT_AVAILABLE_EXT,TIME_ELAPSED:s.TIME_ELAPSED_EXT,TIMESTAMP:s.TIMESTAMP_EXT,GPU_DISJOINT:s.GPU_DISJOINT_EXT,createQuery:s.createQueryEXT.bind(s),deleteQuery:s.deleteQueryEXT.bind(s),isQuery:s.isQueryEXT.bind(s),beginQuery:s.beginQueryEXT.bind(s),endQuery:s.endQueryEXT.bind(s),queryCounter:s.queryCounterEXT.bind(s),getQuery:s.getQueryEXT.bind(s),getQueryParameter:s.getQueryObjectEXT.bind(s)}}}function l(o){const s=o.getExtension("WEBGL_multi_draw");return s?{multiDrawArrays:s.multiDrawArraysWEBGL.bind(s),multiDrawElements:s.multiDrawElementsWEBGL.bind(s),multiDrawArraysInstanced:s.multiDrawArraysInstancedWEBGL.bind(s),multiDrawElementsInstanced:s.multiDrawElementsInstancedWEBGL.bind(s)}:null}function A(o){const s=o.getExtension("WEBGL_draw_instanced_base_vertex_base_instance");return s?{drawArraysInstancedBaseInstance:s.drawArraysInstancedBaseInstanceWEBGL.bind(s),drawElementsInstancedBaseVertexBaseInstance:s.drawElementsInstancedBaseVertexBaseInstanceWEBGL.bind(s)}:null}function c(o){const s=o.getExtension("WEBGL_multi_draw_instanced_base_vertex_base_instance");return s?{multiDrawArraysInstancedBaseInstance:s.multiDrawArraysInstancedBaseInstanceWEBGL.bind(s),multiDrawElementsInstancedBaseVertexBaseInstance:s.multiDrawElementsInstancedBaseVertexBaseInstanceWEBGL.bind(s)}:null}function D(o){const s=o.getExtension("KHR_parallel_shader_compile");return s===null?null:{COMPLETION_STATUS:s.COMPLETION_STATUS_KHR}}function F(o){return d(o)?{}:o.getExtension("OES_fbo_render_mipmap")}function a(o){if(d(o)){const s=o.getExtension("WEBGL_provoking_vertex");if(s)return{FIRST_VERTEX_CONVENTION:s.FIRST_VERTEX_CONVENTION_WEBGL,LAST_VERTEX_CONVENTION:s.LAST_VERTEX_CONVENTION_WEBGL,PROVOKING_VERTEX:s.PROVOKING_VERTEX_WEBGL,provokingVertex:s.provokingVertexWEBGL.bind(s)}}return null}function B(o){if(d(o)){const s=o.getExtension("WEBGL_clip_cull_distance");if(s)return{MAX_CLIP_DISTANCES:s.MAX_CLIP_DISTANCES_WEBGL,MAX_CULL_DISTANCES:s.MAX_CULL_DISTANCES_WEBGL,MAX_COMBINED_CLIP_AND_CULL_DISTANCES:s.MAX_COMBINED_CLIP_AND_CULL_DISTANCES_WEBGL,CLIP_DISTANCE0:s.CLIP_DISTANCE0_WEBGL,CLIP_DISTANCE1:s.CLIP_DISTANCE1_WEBGL,CLIP_DISTANCE2:s.CLIP_DISTANCE2_WEBGL,CLIP_DISTANCE3:s.CLIP_DISTANCE3_WEBGL,CLIP_DISTANCE4:s.CLIP_DISTANCE4_WEBGL,CLIP_DISTANCE5:s.CLIP_DISTANCE5_WEBGL,CLIP_DISTANCE6:s.CLIP_DISTANCE6_WEBGL,CLIP_DISTANCE7:s.CLIP_DISTANCE7_WEBGL}}return null}function O(o){return d(o)&&o.getExtension("EXT_conservative_depth")?{}:null}function k(o){if(d(o)){const s=o.getExtension("WEBGL_stencil_texturing");if(s)return{DEPTH_STENCIL_TEXTURE_MODE:s.DEPTH_STENCIL_TEXTURE_MODE_WEBGL,STENCIL_INDEX:s.STENCIL_INDEX_WEBGL}}return null}function H(o){const s=o.getExtension("EXT_clip_control");return s?{LOWER_LEFT:s.LOWER_LEFT_EXT,UPPER_LEFT:s.UPPER_LEFT_EXT,NEGATIVE_ONE_TO_ONE:s.NEGATIVE_ONE_TO_ONE_EXT,ZERO_TO_ONE:s.ZERO_TO_ONE_EXT,CLIP_ORIGIN:s.CLIP_ORIGIN_EXT,CLIP_DEPTH_MODE:s.CLIP_DEPTH_MODE_EXT,clipControl:s.clipControlEXT.bind(s)}:null}function I(o){return d(o)&&o.getExtension("EXT_render_snorm")?{}:null}function L(o){return d(o)&&o.getExtension("WEBGL_render_shared_exponent")?{}:null}function Q(o){const s=o.getExtension("EXT_texture_norm16");return s?{R16:s.R16_EXT,RG16:s.RG16_EXT,RGB16:s.RGB16_EXT,RGBA16:s.RGBA16_EXT,R16_SNORM:s.R16_SNORM_EXT,RG16_SNORM:s.RG16_SNORM_EXT,RGB16_SNORM:s.RGB16_SNORM_EXT,RGBA16_SNORM:s.RGBA16_SNORM_EXT}:null}function S(o){const s=o.getExtension("EXT_depth_clamp");return s?{DEPTH_CLAMP:s.DEPTH_CLAMP_EXT}:null}function W(o){if(d(o)){const s=o.getExtension("OVR_multiview2");if(s)return{FRAMEBUFFER_ATTACHMENT_TEXTURE_NUM_VIEWS:s.FRAMEBUFFER_ATTACHMENT_TEXTURE_NUM_VIEWS_OVR,FRAMEBUFFER_ATTACHMENT_TEXTURE_BASE_VIEW_INDEX:s.FRAMEBUFFER_ATTACHMENT_TEXTURE_BASE_VIEW_INDEX_OVR,MAX_VIEWS:s.MAX_VIEWS_OVR,FRAMEBUFFER_INCOMPLETE_VIEW_TARGETS:s.FRAMEBUFFER_INCOMPLETE_VIEW_TARGETS_OVR,framebufferTextureMultiview:s.framebufferTextureMultiviewOVR.bind(s)}}return null}function X(o){if(!d(o))return!1;if(typeof navigator<"u"){const s=window.navigator.userAgent.match(/Firefox\/([0-9]+)\./);return s?parseInt(s[1])>=85:!0}return!1}const w=`
attribute vec4 aPosition;

void main() {
    gl_Position = aPosition;
}`,Z=`
precision mediump float;
uniform vec4 uColor;
uniform sampler2D uTexture;

void main() {
    gl_FragColor = texture2D(uTexture, vec2(0.5, 0.5)) * uColor;
}`,R=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]);function K(o,s){const se=(0,t.A)(o,{type:"vert",source:w}),ce=(0,t.A)(o,{type:"frag",source:Z});if(!se||!ce)return!1;const $=(0,T.J)(o);o.attachShader($,se),o.attachShader($,ce),o.linkProgram($),o.useProgram($);const U=o.getAttribLocation($,"aPosition"),q=o.getUniformLocation($,"uColor");if(!q)return e.Bb&&console.log("error getting 'uColor' uniform location"),!1;const ee=o.createBuffer();o.bindBuffer(o.ARRAY_BUFFER,ee),o.bufferData(o.ARRAY_BUFFER,R,o.STATIC_DRAW),o.enableVertexAttribArray(U),o.vertexAttribPointer(U,2,o.FLOAT,!1,0,0);const ae=o.createTexture(),J=new Uint8Array([255,255,255,255]);o.bindTexture(o.TEXTURE_2D,ae),o.texImage2D(o.TEXTURE_2D,0,o.RGBA,1,1,0,o.RGBA,o.UNSIGNED_BYTE,J);const oe=o.createTexture();o.bindTexture(o.TEXTURE_2D,oe),o.texImage2D(o.TEXTURE_2D,0,o.RGBA,1,1,0,o.RGBA,s,null),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,o.NEAREST),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,o.NEAREST);const Y=o.createFramebuffer();if(o.bindFramebuffer(o.FRAMEBUFFER,Y),o.framebufferTexture2D(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0,o.TEXTURE_2D,oe,0),o.checkFramebufferStatus(o.FRAMEBUFFER)!==o.FRAMEBUFFER_COMPLETE)return e.Bb&&console.log(`error creating framebuffer for '${s}'`),!1;o.bindTexture(o.TEXTURE_2D,ae),o.uniform4fv(q,[0,10,20,1]),o.drawArrays(o.TRIANGLES,0,6),o.bindTexture(o.TEXTURE_2D,oe),o.bindFramebuffer(o.FRAMEBUFFER,null),o.clearColor(1,0,0,1),o.clear(o.COLOR_BUFFER_BIT),o.uniform4fv(q,[0,1/10,1/20,1]),o.drawArrays(o.TRIANGLES,0,6);const n=new Uint8Array(4);if(o.readPixels(0,0,1,1,o.RGBA,o.UNSIGNED_BYTE,n),n[0]!==0||n[1]<248||n[2]<248||n[3]<254)return e.Bb&&console.log(`not able to actually render to '${s}' texture`),!1;if(s===o.FLOAT){o.bindFramebuffer(o.FRAMEBUFFER,Y);const N=new Float32Array(4);o.readPixels(0,0,1,1,o.RGBA,o.FLOAT,N);const re=o.getError();if(re)return e.Bb&&console.log(`error reading float pixels: '${(0,i.tL)(o,re)}'`),!1}return!0}}),93430:((De,ue,r)=>{r.d(ue,{M:()=>e});const e=`
precision highp float;

attribute vec2 aPosition;
uniform vec2 uQuadScale;

uniform vec2 uTexSizeInv;
uniform vec4 uViewport;

varying vec2 vUv;
varying vec4 vOffset[3];
varying vec2 vPixCoord;

void SMAABlendingWeightCalculationVS(vec2 texCoord) {
    vPixCoord = texCoord / uTexSizeInv;

    // We will use these offsets for the searches later on (see @PSEUDO_GATHER4):
    vOffset[0] = texCoord.xyxy + uTexSizeInv.xyxy * vec4(-0.25, 0.125, 1.25, 0.125); // WebGL port note: Changed sign in Y and W components
    vOffset[1] = texCoord.xyxy + uTexSizeInv.xyxy * vec4(-0.125, 0.25, -0.125, -1.25); // WebGL port note: Changed sign in Y and W components

    // And these for the searches, they indicate the ends of the loops:
    vOffset[2] = vec4(vOffset[0].xz, vOffset[1].yw) + vec4(-2.0, 2.0, -2.0, 2.0) * uTexSizeInv.xxyy * float(dMaxSearchSteps);
}

void main() {
    vec2 scale = uViewport.zw * uTexSizeInv;
    vec2 shift = uViewport.xy * uTexSizeInv;
    vUv = (aPosition + 1.0) * 0.5 * scale + shift;
    SMAABlendingWeightCalculationVS(vUv);
    vec2 position = aPosition * uQuadScale - vec2(1.0, 1.0) + uQuadScale;
    gl_Position = vec4(position, 0.0, 1.0);
}
`}),93681:((De,ue,r)=>{r.d(ue,{R:()=>P,_:()=>b});var e=r(99548),i=r(49574),T=r(67875),t=r(36493),M=r(70781),d=r(23060),_=r(61459),x=r(23513);const C=M.i.distanceToPoint,j=t.Q.intersectsSphere3D,E=d.f.fromArray,G=(0,i.q)();function z(V,h){return h&&h.instanceCounts.length>=V?h:{firsts:new Int32Array(V),counts:new Int32Array(V),offsets:new Int32Array(V),instanceCounts:new Int32Array(V),baseVertices:new Int32Array(V),baseInstances:new Uint32Array(V),count:0,uniforms:[]}}function P(V,h,y){const p=G();let v=z(0);const m=[];let g=!1,f=-1;const u=(0,d.f)(),l=()=>{var A;const c=(A=h.lodLevels)===null||A===void 0?void 0:A.ref.value;if(c&&c.length>0){const{cellCount:D}=h.instanceGrid.ref.value;m.length=c.length;for(let F=0,a=c.length;F<a;++F)m[F]=z(D,m[F]),m[F].count=0;if(h.lodLevels.ref.version!==f){for(let F=0,a=c.length;F<a;++F)m[F].uniforms.length!==1&&(m[F].uniforms.length=1,m[F].uniforms[0]=["uLod",e.IQ.create((0,_.Z)())]),e.IQ.update(m[F].uniforms[0][1],_.Z.set(m[F].uniforms[0][1].ref.value,c[F][0],c[F][1],c[F][2],c[F][4]));f=h.lodLevels.ref.version}}};return l(),{id:p,materialId:V.materialId,values:h,state:y,cull:(A,c,D,F)=>{var a,B;if(g=!1,h.drawCount.ref.value===0||h.instanceCount.ref.value===0||h.instanceGrid.ref.value.cellSize<=1)return;const{cellOffsets:O,cellSpheres:k,cellCount:H,batchOffsets:I,batchSpheres:L,batchCount:Q,batchCell:S,batchSize:W}=h.instanceGrid.ref.value,[X,w]=h.uLod.ref.value,Z=X!==0||w!==0,R=2*W,K=(a=h.lodLevels)===null||a===void 0?void 0:a.ref.value;if(K&&K.length>0){if(((B=h.lodLevels)===null||B===void 0?void 0:B.ref.version)!==f)l();else for(let o=0,s=K.length;o<s;++o)m[o].count=0;for(let o=0;o<Q;++o){const s=I[o],se=I[o+1];if(se-s===0)continue;E(u,L,o*4);const $=C(A,u.center);if(Z&&($+u.radius<X||$-u.radius>w)){x.g$&&(F.culled.lod+=O[S[se-1]+1]-O[S[s]]);continue}if(!j(c,u)){x.g$&&(F.culled.frustum+=O[S[se-1]+1]-O[S[s]]);continue}if(D!==null&&D(u)){x.g$&&(F.culled.occlusion+=O[S[se-1]+1]-O[S[s]]);continue}for(let U=s;U<se;++U){const q=S[U],ee=O[q],J=O[q+1]-ee;if(J===0)continue;E(u,k,q*4);const oe=C(A,u.center);if(Z&&(oe+u.radius<X||oe-u.radius>w)){x.g$&&(F.culled.lod+=J);continue}if(!j(c,u)){x.g$&&(F.culled.frustum+=J);continue}if(D!==null&&oe-u.radius<R&&D(u)){x.g$&&(F.culled.occlusion+=J);continue}for(let Y=0,ie=K.length;Y<ie;++Y){if(oe+u.radius<K[Y][0]||oe-u.radius>K[Y][1])continue;const n=m[Y],N=n.count;N>0&&n.baseInstances[N-1]+n.instanceCounts[N-1]===ee&&n.counts[N-1]===K[Y][3]?n.instanceCounts[N-1]+=J:(n.counts[N]=K[Y][3],n.instanceCounts[N]=J,n.baseInstances[N]=ee,n.count+=1)}}}}else{v=z(H,v);const{baseInstances:o,instanceCounts:s,counts:se}=v;let ce=0;for(let $=0;$<Q;++$){const U=I[$],q=I[$+1];if(q-U!==0){if(E(u,L,$*4),Z){const ae=C(A,u.center);if(ae+u.radius<X||ae-u.radius>w){x.g$&&(F.culled.lod+=O[S[q-1]+1]-O[S[U]]);continue}}if(!j(c,u)){x.g$&&(F.culled.frustum+=O[S[q-1]+1]-O[S[U]]);continue}if(D!==null&&D(u)){x.g$&&(F.culled.occlusion+=O[S[q-1]+1]-O[S[U]]);continue}for(let ae=U;ae<q;++ae){const J=S[ae],oe=O[J],ie=O[J+1]-oe;if(ie===0)continue;E(u,k,J*4);const n=C(A,u.center);if(Z&&(n+u.radius<X||n-u.radius>w)){x.g$&&(F.culled.lod+=ie);continue}if(!j(c,u)){x.g$&&(F.culled.frustum+=ie);continue}if(D!==null&&n-u.radius<R&&D(u)){x.g$&&(F.culled.occlusion+=ie);continue}ce>0&&o[ce-1]+s[ce-1]===oe?s[ce-1]+=ie:(se[ce]=h.drawCount.ref.value,s[ce]=ie,o[ce]=oe,ce+=1)}}}v.count=ce,m.length=1,m[0]=v,m[0].uniforms.length=0}g=!0},uncull:()=>{g=!1},cullSimple:(A,c,D)=>{var F,a;const B=(F=h.lodLevels)===null||F===void 0?void 0:F.ref.value;if(!(!B||B.length===0)){if(((a=h.lodLevels)===null||a===void 0?void 0:a.ref.version)!==f)l();else for(let O=0,k=B.length;O<k;++O)m[O].count=0;for(let O=0,k=B.length;O<k;++O)if(A+c<B[O][1]*D){const H=m[O],I=H.count;H.counts[I]=B[O][3],H.instanceCounts[I]=h.instanceCount.ref.value,H.baseInstances[I]=0,H.count+=1;break}g=!0}},render:(A,c)=>{h.uAlpha&&h.alpha&&e.IQ.updateIfChanged(h.uAlpha,(0,T.qE)(h.alpha.ref.value*y.alphaFactor,0,1)),V.render(A,c,g?m:void 0)},getByteCount:()=>V.getByteCount(),getProgram:A=>V.getProgram(A),setTransparency:A=>V.setTransparency(A),update:()=>{V.update(),l()},dispose:()=>V.destroy()}}function b(V,h){return{id:G(),values:h,render:()=>{V.getProgram("compute").finalize(!0),V.render("compute",0)},update:()=>V.update(),dispose:()=>V.destroy()}}}),95090:((De,ue,r)=>{r.d(ue,{N:()=>e});const e=`
precision highp float;
precision highp sampler2D;

uniform sampler2D tMaskTexture;
uniform vec2 uTexSizeInv;

void main() {
    vec2 coords = gl_FragCoord.xy * uTexSizeInv;
    vec4 offset = vec4(float(dEdgeScale), 0.0, 0.0, float(dEdgeScale)) * vec4(uTexSizeInv, uTexSizeInv);
    vec4 c0 = texture2D(tMaskTexture, coords);
    vec4 c1 = texture2D(tMaskTexture, coords + offset.xy);
    vec4 c2 = texture2D(tMaskTexture, coords - offset.xy);
    vec4 c3 = texture2D(tMaskTexture, coords + offset.yw);
    vec4 c4 = texture2D(tMaskTexture, coords - offset.yw);
    float diff1 = (c1.r - c2.r) * 0.5;
    float diff2 = (c3.r - c4.r) * 0.5;
    float d = length(vec2(diff1, diff2));
    if (d <= 0.0)
        discard;
    float a1 = min(c1.g, c2.g);
    float a2 = min(c3.g, c4.g);
    float visibility = min(a1, a2) > 0.001 ? 1.0 : 0.0;
    float mask = c0.r;
    float marker = min(c1.b, min(c2.b, min(c3.b, c4.b)));
    float fogAlpha = min(c1.a, min(c2.a, min(c3.a, c4.a)));
    gl_FragColor = vec4(visibility, mask, marker, fogAlpha);
}
`}),95139:((De,ue,r)=>{r.d(ue,{On:()=>g,_V:()=>u});var e=r(68947),i=r(36388),T=r(3060),t=r(72562),M=r(35427),d=r(78589),_=r(1209),x=r(28423),C=r(35292),j=r(85777),E=r(37087),G=r(89025),z=r(7305),P=r(8497),b=r(89448),V=r(58232),h=r(56143),y=r(61978),p=r(60860);const v=new Uint32Array([0,1,2,1,3,2]),m=new Float32Array([0,1,0,0,1,1,1,0]),g={nearest:"Nearest",catmulrom:"Catmulrom (Cubic)",mitchell:"Mitchell (Cubic)",bspline:"B-Spline (Cubic)"},f=Object.keys(g);var u;(function(A){function c(){return{type:0,center:(0,M.eB)(),rotation:(0,M.k)(),scale:(0,M.eB)(),transform:(0,M.$I)()}}A.createEmptyTrim=c;function D(X,w,Z,R,K,o,s){return s?B(X,w,Z,R,K,o,s):a(X,w,Z,R,K,o)}A.create=D;function F(X){return(0,e.TI)([X.cornerBuffer.ref.version])}function a(X,w,Z,R,K,o){const s=(0,t.f8)();let se=-1;const ce=X.width,$=X.height,U={kind:"image",imageTexture:d.IQ.create(X),imageTextureDim:d.IQ.create(M.ZY.create(ce,$)),cornerBuffer:d.IQ.create(w),groupTexture:d.IQ.create(Z),valueTexture:d.IQ.create(R),trimType:d.IQ.create(K.type),trimCenter:d.IQ.create(K.center),trimRotation:d.IQ.create(K.rotation),trimScale:d.IQ.create(K.scale),trimTransform:d.IQ.create(K.transform),isoLevel:d.IQ.create(o),get boundingSphere(){const q=F(U);if(q!==se){const ee=l(U.cornerBuffer.ref.value);t.f8.copy(s,ee),se=q}return s},setBoundingSphere(q){t.f8.copy(s,q),se=F(U)},hasBoundingSphere(){return se===F(U)},meta:{}};return U}function B(X,w,Z,R,K,o,s){const se=X.width,ce=X.height;return d.IQ.update(s.imageTexture,X),d.IQ.update(s.imageTextureDim,M.ZY.set(s.imageTextureDim.ref.value,se,ce)),d.IQ.update(s.cornerBuffer,w),d.IQ.update(s.groupTexture,Z),d.IQ.update(s.valueTexture,R),d.IQ.updateIfChanged(s.trimType,K.type),d.IQ.update(s.trimCenter,M.eB.copy(s.trimCenter.ref.value,K.center)),d.IQ.update(s.trimRotation,M.k.copy(s.trimRotation.ref.value,K.rotation)),d.IQ.update(s.trimScale,M.eB.copy(s.trimScale.ref.value,K.scale)),d.IQ.update(s.trimTransform,M.$I.copy(s.trimTransform.ref.value,K.transform)),d.IQ.updateIfChanged(s.isoLevel,o),s}function O(X){const w=(0,T.xg)(0,4,Uint8Array),Z=X?X.cornerBuffer.ref.value:new Float32Array(24),R=(0,T.xg)(0,4,Uint8Array),K=(0,T.xg)(0,1,Float32Array),o=c();return D(w,Z,R,K,o,-1,X)}A.createEmpty=O,A.Params={...x.iy.Params,interpolation:_.t.Select("bspline",_.t.objectToOptions(g))},A.Utils={Params:A.Params,createEmpty:O,createValues:H,createValuesSimple:I,updateValues:L,updateBoundingSphere:Q,createRenderableState:S,updateRenderableState:W,createPositionIterator:k};function k(X,w){return(0,i.iQ)(1,1,1,()=>b.LU)}function H(X,w,Z,R,K){const{instanceCount:o,groupCount:s}=Z,se=k(X,w),ce=(0,C.D1)(Z,se,R.color),$=(0,x.Y3)(K.instanceGranularity,s,o)?(0,j.Km)(o,"instance"):(0,j.Km)(o*s,"groupInstance"),U=(0,E.WG)(),q=(0,G.MD)(),ee=(0,y.JS)(),ae=(0,h.IB)(),J=(0,P.EN)(),oe=(0,p.RV)(),Y={drawCount:v.length,vertexCount:V.Wp.length/3,groupCount:s,instanceCount:o},ie=t.f8.clone(X.boundingSphere),n=(0,T.Ax)(ie,w.aTransform.ref.value,o,0);return{dGeometryType:d.IQ.create("image"),...ce,...$,...U,...q,...ee,...ae,...J,...oe,...w,...x.iy.createValues(K,Y),aPosition:X.cornerBuffer,aUv:d.IQ.create(m),elements:d.IQ.create(v),aGroup:d.IQ.create((0,z.WE)(new Float32Array(4))),boundingSphere:d.IQ.create(n),invariantBoundingSphere:d.IQ.create(ie),uInvariantBoundingSphere:d.IQ.create(M.Zb.ofSphere(ie)),dInterpolation:d.IQ.create(K.interpolation),uImageTexDim:X.imageTextureDim,tImageTex:X.imageTexture,tGroupTex:X.groupTexture,tValueTex:X.valueTexture,uTrimType:X.trimType,uTrimCenter:X.trimCenter,uTrimRotation:X.trimRotation,uTrimScale:X.trimScale,uTrimTransform:X.trimTransform,uIsoLevel:X.isoLevel}}function I(X,w,Z,R,K){const o=x.iy.createSimple(Z,R,K),s={..._.t.getDefaultValues(A.Params),...w};return H(X,o.transform,o.locationIterator,o.theme,s)}function L(X,w){x.iy.updateValues(X,w),d.IQ.updateIfChanged(X.dInterpolation,w.interpolation)}function Q(X,w){const Z=t.f8.clone(w.boundingSphere),R=(0,T.Ax)(Z,X.aTransform.ref.value,X.instanceCount.ref.value,0);t.f8.equals(R,X.boundingSphere.ref.value)||d.IQ.update(X.boundingSphere,R),t.f8.equals(Z,X.invariantBoundingSphere.ref.value)||(d.IQ.update(X.invariantBoundingSphere,Z),d.IQ.update(X.uInvariantBoundingSphere,M.Zb.fromSphere(X.uInvariantBoundingSphere.ref.value,Z)))}function S(X){const w=x.iy.createRenderableState(X);return w.opaque=!1,w}function W(X,w){x.iy.updateRenderableState(X,w),X.opaque=!1}})(u||(u={}));function l(A){const c=(0,M.eB)(),D=[];for(let B=0,O=A.length;B<O;B+=3){const k=M.eB.fromArray((0,M.eB)(),A,B);D.push(k),M.eB.add(c,c,k)}M.eB.scale(c,c,1/(A.length/3));let F=0;for(const B of D){const O=M.eB.distance(c,B);O>F&&(F=O)}const a=t.f8.create(c,F);return t.f8.setExtrema(a,D),a}}),95519:((De,ue,r)=>{r.d(ue,{$:()=>e});var e;(function(i){i.Null=16777214;function T(t,M){return t.objectId===M.objectId&&t.instanceId===M.instanceId&&t.groupId===M.groupId}i.areSame=T})(e||(e={}))}),96484:((De,ue,r)=>{r.d(ue,{NP:()=>D,Pw:()=>b,Zb:()=>G,gV:()=>C,ji:()=>A,pg:()=>u,sZ:()=>g,z1:()=>f,z6:()=>F});var e=r(78589),i=r(49574),T=r(92313),t=r(23144),M=r(66675),d=r(22646);const _=(0,i.q)();function x(a,B){switch(B){case"image-uint8":return a.TEXTURE_2D;case"image-float32":return a.TEXTURE_2D;case"image-float16":return a.TEXTURE_2D;case"image-depth":return a.TEXTURE_2D}if((0,T.C6)(a))switch(B){case"image-int32":return a.TEXTURE_2D;case"volume-uint8":return a.TEXTURE_3D;case"volume-float32":return a.TEXTURE_3D;case"volume-float16":return a.TEXTURE_3D}throw new Error(`unknown texture kind '${B}'`)}function C(a,B,O){switch(B){case"alpha":return(0,T.C6)(a)&&(O==="float"||O==="fp16")?a.RED:(0,T.C6)(a)&&O==="int"?a.RED_INTEGER:a.ALPHA;case"rgb":return(0,T.C6)(a)&&O==="int"?a.RGB_INTEGER:a.RGB;case"rg":if((0,T.C6)(a)&&(O==="float"||O==="fp16"))return a.RG;if((0,T.C6)(a)&&O==="int")return a.RG_INTEGER;throw new Error('texture format "rg" requires webgl2 and type "float" or int"');case"rgba":return(0,T.C6)(a)&&O==="int"?a.RGBA_INTEGER:a.RGBA;case"depth":return a.DEPTH_COMPONENT}}function j(a,B,O){if((0,T.C6)(a))switch(B){case"alpha":switch(O){case"ubyte":return a.ALPHA;case"float":return a.R32F;case"fp16":return a.R16F;case"int":return a.R32I}case"rg":switch(O){case"ubyte":return a.RG;case"float":return a.RG32F;case"fp16":return a.RG16F;case"int":return a.RG32I}case"rgb":switch(O){case"ubyte":return a.RGB;case"float":return a.RGB32F;case"fp16":return a.RGB16F;case"int":return a.RGB32I}case"rgba":switch(O){case"ubyte":return a.RGBA;case"float":return a.RGBA32F;case"fp16":return a.RGBA16F;case"int":return a.RGBA32I}case"depth":switch(O){case"ushort":return a.DEPTH_COMPONENT16;case"float":return a.DEPTH_COMPONENT32F}}return C(a,B,O)}function E(a,B,O,k,H){return G(a,B)*O*k*(H||1)}function G(a,B){return z(a)*P(B)}function z(a){switch(a){case"alpha":return 1;case"rg":return 2;case"rgb":return 3;case"rgba":return 4;case"depth":return 4}}function P(a){switch(a){case"ubyte":return 1;case"ushort":return 2;case"float":return 4;case"fp16":return 2;case"int":return 4}}function b(a,B,O){switch(O){case"ubyte":return a.UNSIGNED_BYTE;case"ushort":return a.UNSIGNED_SHORT;case"float":return a.FLOAT;case"fp16":if(B.textureHalfFloat)return B.textureHalfFloat.HALF_FLOAT;throw new Error('extension "texture_half_float" unavailable');case"int":if((0,T.C6)(a))return a.INT;throw new Error('texture type "int" requires webgl2')}}function V(a,B){switch(B){case"nearest":return a.NEAREST;case"linear":return a.LINEAR}}function h(a,B,O){switch(O){case"depth":return a.DEPTH_ATTACHMENT;case"stencil":return a.STENCIL_ATTACHMENT;case"color0":case 0:return a.COLOR_ATTACHMENT0}if(B.drawBuffers)switch(O){case"color1":case 1:return B.drawBuffers.COLOR_ATTACHMENT1;case"color2":case 2:return B.drawBuffers.COLOR_ATTACHMENT2;case"color3":case 3:return B.drawBuffers.COLOR_ATTACHMENT3;case"color4":case 4:return B.drawBuffers.COLOR_ATTACHMENT4;case"color5":case 5:return B.drawBuffers.COLOR_ATTACHMENT5;case"color6":case 6:return B.drawBuffers.COLOR_ATTACHMENT6;case"color7":case 7:return B.drawBuffers.COLOR_ATTACHMENT7}throw new Error("unknown texture attachment")}function y(a){return typeof HTMLImageElement<"u"&&a instanceof HTMLImageElement}function p(a,B,O){return B===O.TEXTURE_2D}function v(a,B,O){return B===O.TEXTURE_3D}function m(a){const B=a.createTexture();if(B===null)throw new Error("Could not create WebGL texture");return B}function g(a,B,O,k,H,I){const L=_();let Q=m(a);if(O.endsWith("float32")&&H!=="float"||O.endsWith("float16")&&H!=="fp16"||O.endsWith("uint8")&&H!=="ubyte"||O.endsWith("int32")&&H!=="int"||O.endsWith("depth")&&H!=="ushort"&&H!=="float")throw new Error(`texture kind '${O}' and type '${H}' are incompatible`);if(!B.depthTexture&&k==="depth")throw new Error("extension 'WEBGL_depth_texture' needed for 'depth' texture format");const S=x(a,O),W=V(a,I),X=C(a,k,H),w=j(a,k,H),Z=b(a,B,H);function R(){a.bindTexture(S,Q),a.texParameteri(S,a.TEXTURE_MAG_FILTER,W),a.texParameteri(S,a.TEXTURE_MIN_FILTER,W),a.texParameteri(S,a.TEXTURE_WRAP_S,a.CLAMP_TO_EDGE),a.texParameteri(S,a.TEXTURE_WRAP_T,a.CLAMP_TO_EDGE),a.bindTexture(S,null)}R();let K=0,o=0,s=0,se,ce=!1,$=!1;function U(J,oe,Y){if(J===0||oe===0||(0,T.C6)(a)&&S===a.TEXTURE_3D&&Y===0)throw new Error("empty textures are not allowed");if(!(K===J&&o===oe&&s===(Y||0)))if(K=J,o=oe,s=Y||0,a.bindTexture(S,Q),S===a.TEXTURE_2D)a.texImage2D(S,0,w,K,o,0,X,Z,null);else if((0,T.C6)(a)&&S===a.TEXTURE_3D&&s!==void 0)a.texImage3D(S,0,w,K,o,s,0,X,Z,null);else throw new Error("unknown texture target")}U(1,1,(0,T.C6)(a)&&S===a.TEXTURE_3D?1:0);function q(J,oe=!1){if(J.width===0||J.height===0||!y(J)&&(0,T.C6)(a)&&v(J,S,a)&&J.depth===0)throw new Error("empty textures are not allowed");if(a.bindTexture(S,Q),a.pixelStorei(a.UNPACK_ALIGNMENT,1),a.pixelStorei(a.UNPACK_COLORSPACE_CONVERSION_WEBGL,a.NONE),a.pixelStorei(a.UNPACK_PREMULTIPLY_ALPHA_WEBGL,0),y(J))K=J.width,o=J.height,a.pixelStorei(a.UNPACK_FLIP_Y_WEBGL,!1),a.bindTexture(a.TEXTURE_2D,Q),a.texImage2D(a.TEXTURE_2D,0,w,X,Z,J);else if(p(J,S,a)){const Y=J.filter?V(a,J.filter):W;a.texParameteri(S,a.TEXTURE_MAG_FILTER,Y),a.texParameteri(S,a.TEXTURE_MIN_FILTER,Y),a.pixelStorei(a.UNPACK_FLIP_Y_WEBGL,!!J.flipY),oe?a.texSubImage2D(S,0,0,0,J.width,J.height,X,Z,J.array):(K=J.width,o=J.height,a.texImage2D(S,0,w,K,o,0,X,Z,J.array))}else if((0,T.C6)(a)&&v(J,S,a))a.pixelStorei(a.UNPACK_FLIP_Y_WEBGL,!1),oe?a.texSubImage3D(S,0,0,0,0,J.width,J.height,J.depth,X,Z,J.array):(K=J.width,o=J.height,s=J.depth,a.texImage3D(S,0,w,K,o,s,0,X,Z,J.array));else throw new Error("unknown texture target");a.bindTexture(S,null),se=J}function ee(){if(S!==a.TEXTURE_2D)throw new Error("mipmap only supported for 2d textures");if((0,T.C6)(a)||(0,d.r6)(K)&&(0,d.r6)(o))a.bindTexture(S,Q),a.texParameteri(S,a.TEXTURE_MIN_FILTER,a.LINEAR_MIPMAP_LINEAR),a.generateMipmap(S),a.bindTexture(S,null),ce=!0;else throw new Error("mipmap unsupported for non-power-of-two textures and webgl1")}function ae(J,oe,Y){if(J.bind(),S===a.TEXTURE_2D)a.framebufferTexture2D(a.FRAMEBUFFER,h(a,B,oe),a.TEXTURE_2D,Q,0);else if((0,T.C6)(a)&&S===a.TEXTURE_3D){if(Y===void 0)throw new Error("need `layer` to attach 3D texture");a.framebufferTextureLayer(a.FRAMEBUFFER,h(a,B,oe),Q,0,Y)}else throw new Error("unknown/unsupported texture target")}return{id:L,target:S,format:X,internalFormat:w,type:Z,filter:W,getWidth:()=>K,getHeight:()=>o,getDepth:()=>s,getByteCount:()=>E(k,H,K,o,s),define:U,load:q,mipmap:ee,bind:J=>{a.activeTexture(a.TEXTURE0+J),a.bindTexture(S,Q)},unbind:J=>{a.activeTexture(a.TEXTURE0+J),a.bindTexture(S,null)},attachFramebuffer:ae,detachFramebuffer:(J,oe)=>{if(J.bind(),S===a.TEXTURE_2D)a.framebufferTexture2D(a.FRAMEBUFFER,h(a,B,oe),a.TEXTURE_2D,null,0);else if((0,T.C6)(a)&&S===a.TEXTURE_3D)a.framebufferTextureLayer(a.FRAMEBUFFER,h(a,B,oe),null,0,0);else throw new Error("unknown texture target")},reset:()=>{Q=m(a),R();const[J,oe,Y]=[K,o,s];K=0,o=0,s=0,U(J,oe,Y),se&&q(se),ce&&ee()},destroy:()=>{$||(a.deleteTexture(Q),$=!0)}}}function f(a,B,O){const{resources:k}=a,H=[];return Object.keys(B).forEach(I=>{const L=B[I];if(L.type==="texture"){const Q=O[I];if(Q)if(L.kind==="texture")H[H.length]=[I,Q.ref.value];else{const S=k.texture(L.kind,L.format,L.dataType,L.filter);S.load(Q.ref.value),H[H.length]=[I,S]}}}),H}function u(a,B,O){const k=new Image;k.onload=function(){O.load(k),e.IQ.update(B,O)},k.src=a}function l(a,B){switch(B){case"nx":return a.TEXTURE_CUBE_MAP_NEGATIVE_X;case"ny":return a.TEXTURE_CUBE_MAP_NEGATIVE_Y;case"nz":return a.TEXTURE_CUBE_MAP_NEGATIVE_Z;case"px":return a.TEXTURE_CUBE_MAP_POSITIVE_X;case"py":return a.TEXTURE_CUBE_MAP_POSITIVE_Y;case"pz":return a.TEXTURE_CUBE_MAP_POSITIVE_Z}}function A(a,B,O,k){const H=a.TEXTURE_CUBE_MAP,I=a.LINEAR,L=a.RGBA,Q=a.RGBA,S=a.UNSIGNED_BYTE;let W=0,X=a.createTexture();a.bindTexture(H,X);function w(o,s,se,ce){W===0&&(W=se.width),a.bindTexture(H,X),a.texImage2D(o,s,L,W,W,0,Q,S,null),a.pixelStorei(a.UNPACK_ALIGNMENT,4),a.pixelStorei(a.UNPACK_COLORSPACE_CONVERSION_WEBGL,a.NONE),a.pixelStorei(a.UNPACK_PREMULTIPLY_ALPHA_WEBGL,0),a.pixelStorei(a.UNPACK_FLIP_Y_WEBGL,!1),a.bindTexture(H,X),a.texImage2D(o,s,L,Q,S,se),R+=1,R===6&&(K||(O?(a.texParameteri(H,a.TEXTURE_MIN_FILTER,a.LINEAR_MIPMAP_LINEAR),a.generateMipmap(H)):a.texParameteri(H,a.TEXTURE_MIN_FILTER,I),a.texParameteri(H,a.TEXTURE_MAG_FILTER,I)),ce||k?.(K))}const Z=[];let R=0;(0,M.IF)(B,(o,s)=>{if(!o)return;const se=0,ce=l(a,s),$=new Image;o instanceof File?$.src=URL.createObjectURL(o):(0,t.$X)(o)?o.then(U=>{$.src=URL.createObjectURL(U)}):$.src=o,Z.push({cubeTarget:ce,level:se,image:$}),$.addEventListener("load",()=>{w(ce,se,$,!1)}),$.addEventListener("error",()=>{k?.(!0)})});let K=!1;return{id:_(),target:H,format:Q,internalFormat:L,type:S,filter:I,getWidth:()=>W,getHeight:()=>W,getDepth:()=>0,getByteCount:()=>E("rgba","ubyte",W,W,0)*6*(O?2:1),define:()=>{},load:()=>{},mipmap:()=>{},bind:o=>{a.activeTexture(a.TEXTURE0+o),a.bindTexture(H,X)},unbind:o=>{a.activeTexture(a.TEXTURE0+o),a.bindTexture(H,null)},attachFramebuffer:()=>{},detachFramebuffer:()=>{},reset:()=>{X=m(a),a.bindTexture(H,X),R=0;for(const{cubeTarget:o,level:s,image:se}of Z)w(o,s,se,!0)},destroy:()=>{K||(a.deleteTexture(X),K=!0)}}}const c=-1;function D(a){return a.format===c}function F(a){var B;const O=(B=a?.TEXTURE_2D)!==null&&B!==void 0?B:3553;return{id:_(),target:O,format:c,internalFormat:0,type:0,filter:0,getWidth:()=>0,getHeight:()=>0,getDepth:()=>0,getByteCount:()=>0,define:()=>{},load:()=>{},mipmap:()=>{},bind:k=>{a&&(a.activeTexture(a.TEXTURE0+k),a.bindTexture(O,null))},unbind:k=>{a&&(a.activeTexture(a.TEXTURE0+k),a.bindTexture(O,null))},attachFramebuffer:()=>{throw new Error("cannot attach null-texture to a framebuffer")},detachFramebuffer:()=>{throw new Error("cannot detach null-texture from a framebuffer")},reset:()=>{},destroy:()=>{}}}}),97581:((De,ue,r)=>{r.d(ue,{E:()=>c});var e=r(68947),i=r(36388),T=r(3060),t=r(96484),M=r(72562),d=r(35427),_=r(78589),x=r(1209),C=r(29420),j=r(28423),E=r(35292),G=r(85777),z=r(37087),P=r(89025),b=r(67875);function V(F){return F.split(/\s*,\s*/).map(a=>{const B=a.split(/\s*:\s*/);return{x:parseFloat(B[0]),alpha:parseFloat(B[1])}})}function h(F){return F.map(a=>({x:a[0],alpha:a[1]}))}const y=256;function p(F,a){const B=[{x:0,alpha:0},{x:0,alpha:0},...F,{x:1,alpha:0},{x:1,alpha:0}],O=a??new Uint8Array(y);a&&O.fill(0);let k=0,H,I,L,Q,S,W;const X=F.length+1;for(let w=0;w<X;++w){H=B[w+1].x,I=B[w+2].x,L=B[w].alpha,Q=B[w+1].alpha,S=B[w+2].alpha,W=B[w+3].alpha;const Z=Math.round((I-H)*y);for(let R=0;R<Z;++R){const K=R/Z;k<y&&(O[k]=Math.max(0,(0,b.Y7)(L,Q,S,W,K,.5)*255),++k)}}return O}function v(F,a){const O=a&&a.ref.value.height===1&&a.ref.value.array.length===y?a.ref.value.array:new Uint8Array(y);p(F,O);const k={array:O,width:y,height:1};return a?(_.IQ.update(a,k),a):_.IQ.create(k)}var m=r(8497),g=r(78521),f=r(56143),u=r(61978),l=r(60860);const A=(0,C.az)();var c;(function(F){function a(o,s,se,ce,$,U,q,ee,ae,J,oe){return oe?k(o,s,se,ce,$,U,q,ee,ae,J,oe):O(o,s,se,ce,$,U,q,ee,ae,J)}F.create=a;function B(o){return(0,e.TI)([o.bboxSize.ref.version,o.gridDimension.ref.version,o.gridTexture.ref.version,o.transform.ref.version,o.gridStats.ref.version])}function O(o,s,se,ce,$,U,q,ee,ae,J){const oe=(0,M.f8)();let Y=-1;const ie=U.getWidth(),n=U.getHeight(),N=U.getDepth(),re={kind:"direct-volume",gridDimension:_.IQ.create(s),gridTexture:_.IQ.create(U),gridTextureDim:_.IQ.create(d.eB.create(ie,n,N)),gridStats:_.IQ.create(d.Zb.create(q.min,q.max,q.mean,q.sigma)),bboxMin:_.IQ.create(o.min),bboxMax:_.IQ.create(o.max),bboxSize:_.IQ.create(d.eB.sub((0,d.eB)(),o.max,o.min)),transform:_.IQ.create(se),cellDim:_.IQ.create($),unitToCartn:_.IQ.create(ce),cartnToUnit:_.IQ.create(d.$I.invert((0,d.$I)(),ce)),get boundingSphere(){const le=B(re);if(le!==Y){const me=D(re.gridDimension.ref.value,re.transform.ref.value);M.f8.copy(oe,me),Y=le}return oe},packedGroup:_.IQ.create(ee),axisOrder:_.IQ.create(ae),dataType:_.IQ.create(J),setBoundingSphere(le){M.f8.copy(oe,le),Y=B(re)},hasBoundingSphere(){return Y===B(re)},meta:{}};return re}function k(o,s,se,ce,$,U,q,ee,ae,J,oe){const Y=U.getWidth(),ie=U.getHeight(),n=U.getDepth();return _.IQ.update(oe.gridDimension,s),_.IQ.update(oe.gridTexture,U),_.IQ.update(oe.gridTextureDim,d.eB.set(oe.gridTextureDim.ref.value,Y,ie,n)),_.IQ.update(oe.gridStats,d.Zb.set(oe.gridStats.ref.value,q.min,q.max,q.mean,q.sigma)),_.IQ.update(oe.bboxMin,o.min),_.IQ.update(oe.bboxMax,o.max),_.IQ.update(oe.bboxSize,d.eB.sub(oe.bboxSize.ref.value,o.max,o.min)),_.IQ.update(oe.transform,se),_.IQ.update(oe.cellDim,$),_.IQ.update(oe.unitToCartn,ce),_.IQ.update(oe.cartnToUnit,d.$I.invert((0,d.$I)(),ce)),_.IQ.updateIfChanged(oe.packedGroup,ee),_.IQ.updateIfChanged(oe.axisOrder,d.eB.fromArray(oe.axisOrder.ref.value,ae,0)),_.IQ.updateIfChanged(oe.dataType,J),oe}function H(o){const s=(0,M.DJ)(),se=(0,d.eB)(),ce=d.$I.identity(),$=d.$I.identity(),U=(0,d.eB)(),q=(0,t.z6)(),ee=g.x.One.stats,ae=!1,J=d.eB.create(0,1,2);return a(s,se,ce,$,U,q,ee,ae,J,"byte",o)}F.createEmpty=H,F.Params={...j.iy.Params,ignoreLight:x.t.Boolean(!1,j.iy.ShadingCategory),celShaded:x.t.Boolean(!1,j.iy.ShadingCategory),xrayShaded:x.t.Select(!1,[[!1,"Off"],[!0,"On"],["inverted","Inverted"]],j.iy.ShadingCategory),controlPoints:x.t.LineGraph([d.ZY.create(.19,0),d.ZY.create(.2,.05),d.ZY.create(.25,.05),d.ZY.create(.26,0),d.ZY.create(.79,0),d.ZY.create(.8,.05),d.ZY.create(.85,.05),d.ZY.create(.86,0)],{isEssential:!0,yAxis:{scale:"log"}}),stepsPerCell:x.t.Numeric(3,{min:1,max:10,step:1}),jumpLength:x.t.Numeric(0,{min:0,max:20,step:.1})},F.Utils={Params:F.Params,createEmpty:H,createValues:W,createValuesSimple:X,updateValues:w,updateBoundingSphere:Z,createRenderableState:R,updateRenderableState:K,createPositionIterator:I};function I(o,s){const se=o.transform.ref.value,[ce,$,U]=o.gridDimension.ref.value,q=ce*$*U,ee=s.instanceCount.ref.value,ae=(0,i.tu)(),J=ae.position,oe=s.aTransform.ref.value,Y=(ie,n)=>{const N=Math.floor(ie/U);return J[0]=Math.floor(N/$),J[1]=N%$,J[2]=ie%U,d.eB.transformMat4(J,J,se),n>=0&&d.eB.transformMat4Offset(J,J,oe,0,0,n*16),ae};return(0,i.iQ)(q,ee,1,Y)}function L(o,s){return Math.ceil(d.eB.magnitude(o)*s)}function Q(o,s){return Math.min(...o)*(1/s)}function S(o){return 1/o}function W(o,s,se,ce,$){const{gridTexture:U,gridTextureDim:q,gridStats:ee}=o,{bboxSize:ae,bboxMin:J,bboxMax:oe,gridDimension:Y,transform:ie}=o,{instanceCount:n,groupCount:N}=se,re=I(o,s),le=(0,E.D1)(se,re,ce.color),me=(0,j.Y3)($.instanceGranularity,N,n)?(0,G.Km)(n,"instance"):(0,G.Km)(n*N,"groupInstance"),Te=(0,z.WG)(),Ie=(0,P.MD)(),pe=(0,u.JS)(),ve=(0,f.IB)(),de=(0,m.EN)(),ge=(0,l.RV)(),[ne,xe,fe]=Y.ref.value,he={drawCount:A.indices.length,vertexCount:ne*xe*fe,groupCount:N,instanceCount:n},Ee=M.f8.clone(o.boundingSphere),Le=(0,T.Ax)(Ee,s.aTransform.ref.value,n,0),Pe=h($.controlPoints),Be=v(Pe);return{dGeometryType:_.IQ.create("directVolume"),...le,...me,...Te,...Ie,...pe,...ve,...de,...ge,...s,...j.iy.createValues($,he),aPosition:_.IQ.create(A.vertices),elements:_.IQ.create(A.indices),boundingSphere:_.IQ.create(Le),invariantBoundingSphere:_.IQ.create(Ee),uInvariantBoundingSphere:_.IQ.create(d.Zb.ofSphere(Ee)),uBboxMin:J,uBboxMax:oe,uBboxSize:ae,uMaxSteps:_.IQ.create(L(Y.ref.value,$.stepsPerCell)),uStepScale:_.IQ.create(Q(o.cellDim.ref.value,$.stepsPerCell)),uJumpLength:_.IQ.create($.jumpLength),uTransform:ie,uGridDim:Y,tTransferTex:Be,uTransferScale:_.IQ.create(S($.stepsPerCell)),dGridTexType:_.IQ.create(U.ref.value.getDepth()>0?"3d":"2d"),uGridTexDim:q,tGridTex:U,uGridStats:ee,uCellDim:o.cellDim,uCartnToUnit:o.cartnToUnit,uUnitToCartn:o.unitToCartn,dPackedGroup:o.packedGroup,dAxisOrder:_.IQ.create(o.axisOrder.ref.value.join("")),dIgnoreLight:_.IQ.create($.ignoreLight),dCelShaded:_.IQ.create($.celShaded),dXrayShaded:_.IQ.create($.xrayShaded==="inverted"?"inverted":$.xrayShaded===!0?"on":"off"),meta:_.IQ.create(o.meta)}}function X(o,s,se,ce,$){const U=j.iy.createSimple(se,ce,$),q={...x.t.getDefaultValues(F.Params),...s};return W(o,U.transform,U.locationIterator,U.theme,q)}function w(o,s){j.iy.updateValues(o,s),_.IQ.updateIfChanged(o.dIgnoreLight,s.ignoreLight),_.IQ.updateIfChanged(o.dCelShaded,s.celShaded),_.IQ.updateIfChanged(o.dXrayShaded,s.xrayShaded==="inverted"?"inverted":s.xrayShaded===!0?"on":"off");const se=h(s.controlPoints);v(se,o.tTransferTex),_.IQ.updateIfChanged(o.uMaxSteps,L(o.uGridDim.ref.value,s.stepsPerCell)),_.IQ.updateIfChanged(o.uStepScale,Q(o.uCellDim.ref.value,s.stepsPerCell)),_.IQ.updateIfChanged(o.uTransferScale,S(s.stepsPerCell)),_.IQ.updateIfChanged(o.uJumpLength,s.jumpLength)}function Z(o,s){const se=M.f8.clone(s.boundingSphere),ce=(0,T.Ax)(se,o.aTransform.ref.value,o.instanceCount.ref.value,0);M.f8.equals(ce,o.boundingSphere.ref.value)||_.IQ.update(o.boundingSphere,ce),M.f8.equals(se,o.invariantBoundingSphere.ref.value)||(_.IQ.update(o.invariantBoundingSphere,se),_.IQ.update(o.uInvariantBoundingSphere,d.Zb.fromSphere(o.uInvariantBoundingSphere.ref.value,se)))}function R(o){const s=j.iy.createRenderableState(o);return s.opaque=!1,s.writeDepth=!1,s}function K(o,s){j.iy.updateRenderableState(o,s),o.opaque=!1,o.writeDepth=!1}})(c||(c={}));function D(F,a){return M.f8.fromDimensionsAndTransform((0,M.f8)(),F,a)}}),99335:((De,ue,r)=>{r.d(ue,{J:()=>G,r:()=>P});var e=r(30229),i=r(43435),T=r(81886),t=r(49574),M=r(23513),d=r(92313);const _=(0,t.q)();function x(b,V,h){const y={};return Object.keys(h).forEach(p=>{const v=h[p];if(v.type==="attribute"){const m=b.getAttribLocation(V,p);y[p]=m}else if(v.type==="uniform"){let m=b.getUniformLocation(V,p);m===null&&(0,i.a5)(v.kind)&&(m=b.getUniformLocation(V,p+"[0]")),y[p]=m}else if(v.type==="texture"){const m=b.getUniformLocation(V,p);y[p]=m}}),y}function C(b,V,h){const y=b.getProgramParameter(V,b.ACTIVE_ATTRIBUTES);for(let p=0;p<y;++p){const v=b.getActiveAttrib(V,p);if(v){const{name:m,type:g}=v;if(m.startsWith("__activeAttribute")||m==="gl_InstanceID"||m==="gl_VertexID"||m==="gl_DrawID"||m==="gl_ViewID_OVR")continue;const f=h[m];if(f===void 0)throw new Error(`missing 'uniform' or 'texture' with name '${m}' in schema`);if(f.type!=="attribute")throw new Error(`'${m}' must be of type 'attribute' but is '${f.type}'`);const u=(0,T.xB)(b,f.kind,f.itemSize);if(u!==g)throw new Error(`unexpected attribute type '${u}' for ${m}, expected '${g}'`)}}}function j(b,V,h){const y=b.getProgramParameter(V,b.ACTIVE_UNIFORMS);for(let p=0;p<y;++p){const v=b.getActiveUniform(V,p);if(v){const{name:m,type:g}=v;if(m.startsWith("__activeUniform")||m==="gl_InstanceID"||m==="gl_VertexID"||m==="gl_DrawID"||m==="gl_ViewID_OVR")continue;const f=m.replace(/[[0-9]+\]$/,""),u=h[f];if(u===void 0)throw new Error(`missing 'uniform' or 'texture' with name '${m}' in schema`);if(u.type==="uniform"){if((0,i.NM)(b,u.kind)!==g)throw new Error(`unexpected uniform type for ${m}`)}else if(u.type==="texture"){if(u.kind==="image-float32"||u.kind==="image-uint8"){if(g!==b.SAMPLER_2D)throw new Error(`unexpected sampler type for '${m}'`)}else if(u.kind==="volume-float32"||u.kind==="volume-uint8")if((0,d.C6)(b)){if(g!==b.SAMPLER_3D)throw new Error(`unexpected sampler type for '${m}'`)}else throw new Error("WebGL2 is required to use SAMPLER_3D")}else throw new Error(`'${m}' must be of type 'uniform' or 'texture' but is '${u.type}'`)}}}function E(b,V){if(!b.getProgramParameter(V,b.LINK_STATUS))throw new Error(`Could not compile WebGL program. 

${b.getProgramInfoLog(V)}`)}function G(b){const V=b.createProgram();if(V===null)throw new Error("Could not create WebGL program");return V}function z(b){if(typeof b!="string")throw new Error(`unknown program variant: ${b}`);return b.startsWith("color")?"color":b.startsWith("pick")?"pick":b}function P(b,V,h,y,p,v){const{defineValues:m,shaderCode:g,schema:f}=v;let u=G(b);const l=_(),A=z(m.dRenderVariant.ref.value),c=(0,e.NB)(b,h,y,m,g),D=p("vert",c.vert),F=p("frag",c.frag);let a,B,O=!1,k=!1,H=!1;function I(){D.attach(u),F.attach(u),b.linkProgram(u),M.Bb&&E(b,u),O=!0}A==="compute"&&I();function L(){a=x(b,u,f),B=(0,i.Pi)(f),M.Bb&&(C(b,u,f),j(b,u,f)),k=!0}return{id:l,variant:A,isReady:()=>k,link:()=>{O||I()},finalize(Q){return O||I(),!k&&(Q||!h.parallelShaderCompile||b.getProgramParameter(u,h.parallelShaderCompile.COMPLETION_STATUS))&&L(),k},use:()=>{if(M.Bb&&!k)throw new Error(`program not finalized: ${A}`);V.currentProgramId=l,b.useProgram(u)},setUniforms:Q=>{for(let S=0,W=Q.length;S<W;++S){const[X,w]=Q[S];if(w){const Z=a[X];Z!==null&&B[X](b,Z,w.ref.value)}}},uniform:(Q,S)=>{const W=a[Q];W!==null&&B[Q](b,W,S)},bindAttributes:Q=>{V.clearVertexAttribsState();for(let S=0,W=Q.length;S<W;++S){const[X,w]=Q[S],Z=a[X];Z!==-1&&w.bind(Z)}V.disableUnusedVertexAttribs()},offsetAttributes:(Q,S)=>{for(let W=0,X=Q.length;W<X;++W){const[w,Z]=Q[W],R=a[w];R!==-1&&Z.changeOffset(R,S)}},bindTextures:(Q,S)=>{for(let W=0,X=Q.length;W<X;++W){const[w,Z]=Q[W],R=a[w];R!=null&&(Z.bind(W+S),B[w](b,R,W+S))}},reset:()=>{u=G(b),O&&I(),k&&L()},destroy:()=>{H||(D.destroy(),F.destroy(),b.deleteProgram(u),H=!0)}}}})}]);
;
"use strict";(self.webpackChunksd_mol=self.webpackChunksd_mol||[]).push([[403],{7332:((dt,nt,N)=>{N.d(nt,{E:()=>k});var w=N(62633),I=N(59831),t=N(77525);function r(S){return function(M,P,n){return d(S,M,P,n)}}function d(S,M,P,n){const{data:a,indices:o,count:A}=S,{valueType:p}=n,s=p==="str"?E=>{const e=o[2*E]+M,i=o[2*E+1];if(e>=i)return"";let y=e+P;return y>i&&(y=i),(0,I.qk)(a,e,y)}:p==="int"?E=>{const e=o[2*E]+M;return e>o[2*E+1]?0:(0,t.jj)(a,e,e+P)}:E=>{const e=o[2*E]+M;return e>o[2*E+1]?0:(0,t.Al)(a,e,e+P)};return{schema:n,__array:void 0,isDefined:!0,rowCount:A,value:s,valueKind:E=>w.VP.ValueKinds.Present,toArray:E=>w.iu.createAndFillArray(A,s,E),areValuesEqual:(E,e)=>s(E)===s(e)}}var L=N(13239),_=N(76829);function c(){return{title:"",timeInPs:0,hasVelocities:!1,precision:{position:0,velocity:0},box:[0,0,0]}}function T(S,M){return{tokenizer:S,header:c(),numberOfAtoms:0,runtimeCtx:M}}function m(S){const{tokenizer:M,header:P}=S;let n=I._F.readLine(M);n.trim().length===0&&(n=I._F.readLine(M));const a=n.lastIndexOf("t=");a>=0?(P.timeInPs=parseFloat(n.substring(a+2)),P.title=n.substring(0,a).trim(),P.title&&P.title[P.title.length-1]===","&&(P.title=P.title.substring(0,P.title.length-1))):P.title=n}function l(S){const{tokenizer:M}=S;I._F.markLine(M);const P=I._F.getTokenString(M);S.numberOfAtoms=parseInt(P)}async function u(S){const{tokenizer:M,numberOfAtoms:P}=S,n=await I._F.readLinesAsync(M,P,S.runtimeCtx,1e5),o=M.data.substring(n.indices[0],n.indices[1]).substring(20).match(/\.\d+/g),A=o.length===6;S.header.hasVelocities=A,S.header.precision.position=o[0].length-1,S.header.precision.velocity=A?o[3].length-1:0;const p=20,s=S.header.precision.position+5,E=p+3*s,e=S.header.precision.velocity+4,i=r(n),y=w.VP.Undefined(S.numberOfAtoms,w.VP.Schema.float);return{count:S.numberOfAtoms,residueNumber:i(0,5,w.VP.Schema.int),residueName:i(5,5,w.VP.Schema.str),atomName:i(10,5,w.VP.Schema.str),atomNumber:i(15,5,w.VP.Schema.int),x:i(p,s,w.VP.Schema.float),y:i(p+s,s,w.VP.Schema.float),z:i(p+2*s,s,w.VP.Schema.float),vx:A?i(E,e,w.VP.Schema.float):y,vy:A?i(E+e,e,w.VP.Schema.float):y,vz:A?i(E+2*e,e,w.VP.Schema.float):y}}function x(S){const{tokenizer:M}=S,P=I._F.readLine(M).trim().split(/\s+/g);S.header.box=[+P[0],+P[1],+P[2]]}async function h(S,M){const P=(0,I._F)(S);await M.update({message:"Parsing...",current:0,max:S.length});const n=[];for(;P.position<S.length;){const o=T(P,M);m(o),l(o);const A=await u(o);x(o),n.push({header:o.header,atoms:A})}const a={structures:n};return L.H.success(a)}function k(S){return _.YZ.create("Parse GRO",async M=>await h(S,M))}}),9569:((dt,nt,N)=>{N.d(nt,{h:()=>_});var w=N(62633),I=N(76829),t=N(59831),r=N(13239);function d(c){let T=c.position>=c.data.length-1?0:+t._F.readLine(c);isNaN(T)&&(T=0);const m=t._F.readLine(c),l=new Float64Array(T),u=new Float64Array(T),x=new Float64Array(T),h=new Array(T);for(let k=0;k<T;++k){const M=t._F.readLineTrim(c).split(/\s+/g);h[k]=M[0],l[k]=+M[1],u[k]=+M[2],x[k]=+M[3]}return{count:T,comment:m,x:w.VP.ofFloatArray(l),y:w.VP.ofFloatArray(u),z:w.VP.ofFloatArray(x),type_symbol:w.VP.ofStringArray(h)}}function L(c){const T=(0,t._F)(c),m=[];for(;;){const u=d(T);if(u.count===0)break;m.push(u)}const l={molecules:m};return r.H.success(l)}function _(c){return I.YZ.create("Parse Mol",async()=>L(c))}}),10591:((dt,nt,N)=>{N.d(nt,{e:()=>M});var w=N(76829),I=N(59831),t=N(13239),r=N(81724),d=N(62633);const{readLine:L,skipWhitespace:_,eatValue:c,eatLine:T,markStart:m}=I._F,l=/\s+/;function u(P,n){return{tokenizer:P,runtimeCtx:n}}async function x(P,n,a){const{tokenizer:o}=P,A=I.tM.create(o.data,n*2),p=I.tM.create(o.data,n*2),s=I.tM.create(o.data,n*2),E=I.tM.create(o.data,n*2),e=I.tM.create(o.data,n*2),i=I.tM.create(o.data,n*2),y=I.tM.create(o.data,n*2),b={full:[A,p,s,E,e,i,y],atomic:[A,s,e,i,y],bond:[A,p,s,e,i,y]},f=b[a].length,{position:D}=o;L(o).trim(),o.position=D;const{length:V}=o;let O=0;return await(0,w.yB)(P.runtimeCtx,1e5,void 0,j=>{const K=Math.min(n-O,j);for(let H=0;H<K;++H){for(let F=0;F<f;++F){_(o),m(o),c(o);const B=b[a][F];B&&I.tM.addUnchecked(B,o.tokenStart,o.tokenEnd)}T(o),m(o)}return O+=K,K},j=>j.update({message:"Parsing...",current:o.position,max:V})),{count:n,atomId:(0,r.do)(A)(d.VP.Schema.int),moleculeId:(0,r.do)(p)(d.VP.Schema.int),atomType:(0,r.do)(s)(d.VP.Schema.int),charge:(0,r.do)(E)(d.VP.Schema.float),x:(0,r.do)(e)(d.VP.Schema.float),y:(0,r.do)(i)(d.VP.Schema.float),z:(0,r.do)(y)(d.VP.Schema.float)}}async function h(P,n){const{tokenizer:a}=P,o=I.tM.create(a.data,n*2),A=I.tM.create(a.data,n*2),p=I.tM.create(a.data,n*2),s=I.tM.create(a.data,n*2),{length:E}=a;let e=0;return await(0,w.yB)(P.runtimeCtx,10,void 0,i=>{const y=Math.min(n-e,i);for(let b=0;b<y;++b)for(let f=0;f<4;++f)switch(_(a),m(a),c(a),f){case 0:I.tM.addUnchecked(o,a.tokenStart,a.tokenEnd);break;case 1:I.tM.addUnchecked(A,a.tokenStart,a.tokenEnd);break;case 2:I.tM.addUnchecked(p,a.tokenStart,a.tokenEnd);break;case 3:I.tM.addUnchecked(s,a.tokenStart,a.tokenEnd);break}return e+=y,y},i=>i.update({message:"Parsing...",current:a.position,max:E})),{count:n,bondId:(0,r.do)(o)(d.VP.Schema.int),bondType:(0,r.do)(A)(d.VP.Schema.int),atomIdA:(0,r.do)(p)(d.VP.Schema.int),atomIdB:(0,r.do)(s)(d.VP.Schema.int)}}const k=["full","atomic","bond"];async function S(P,n){const a=(0,I._F)(P),o=u(a,n);let A,p,s=0,E=0,e="full",i=NaN,y=NaN,b=NaN,f=NaN,D=NaN,V=NaN;for(;a.tokenEnd<a.length;){const K=L(o.tokenizer).trim();if(K.includes("atoms"))s=parseInt(K.split(l)[0]);else if(K.includes("bonds"))E=parseInt(K.split(l)[0]);else if(K.includes("xlo xhi")){const H=K.split(l);i=parseFloat(H[0]),y=parseFloat(H[1])}else if(K.includes("ylo yhi")){const H=K.split(l);b=parseFloat(H[0]),f=parseFloat(H[1])}else if(K.includes("zlo zhi")){const H=K.split(l);D=parseFloat(H[0]),V=parseFloat(H[1])}else if(!K.includes("Masses"))if(K.includes("Atoms")){const H=K.split("#");if(H.length>1){const F=H[1].trim();k.includes(F)?e=F:console.warn(`Unknown atom style: ${F}`)}A=await x(o,s,e)}else K.includes("Bonds")&&(p=await h(o,E))}if(A===void 0)return t.H.error("no atoms data");p===void 0&&(p={count:0,bondId:d.VP.ofIntArray([]),bondType:d.VP.ofIntArray([]),atomIdA:d.VP.ofIntArray([]),atomIdB:d.VP.ofIntArray([])});const O=!isNaN(i)&&!isNaN(y)&&!isNaN(b)&&!isNaN(f)&&!isNaN(D)&&!isNaN(V)?{lower:[i,b,D],length:[y-i,f-b,V-D],periodicity:["p","p","p"]}:void 0,j={atoms:A,bonds:p,box:O};return t.H.success(j)}function M(P){return w.YZ.create("Parse LammpsData",async n=>await S(P,n))}}),13239:((dt,nt,N)=>{N.d(nt,{H:()=>w});var w;(function(I){function t(_,c=-1){return new d(_,c)}I.error=t;function r(_,c=[]){return new L(_,c)}I.success=r;class d{toString(){return this.line>=0?`[Line ${this.line}] ${this.message}`:this.message}constructor(c,T){this.message=c,this.line=T,this.isError=!0}}I.Error=d;class L{constructor(c,T){this.result=c,this.warnings=T,this.isError=!1}}I.Success=L})(w||(w={}))}),18397:((dt,nt,N)=>{N.d(nt,{h:()=>I});var w=N(12842);function I(t){const r=new Map;let d=null,L=(0,w.Q1)(8421504);const _=()=>{d!==null&&r.set(d,{Kd:L})},c=t.split(/\r?\n/);for(const T of c){const m=T.trim();if(!(m.length===0||m.charCodeAt(0)===35)){if(m.startsWith("newmtl"))_(),d=m.slice(6).trim(),L=(0,w.Q1)(8421504);else if(m.startsWith("Kd")){const l=m.slice(2).trim().split(/\s+/);if(l.length>=3){const u=parseFloat(l[0]),x=parseFloat(l[1]),h=parseFloat(l[2]);L=w.Q1.fromNormalizedRgb(u,x,h)}}}}return _(),r}}),21681:((dt,nt,N)=>{N.d(nt,{LQ:()=>I,Mx:()=>t,Sn:()=>d});var w=N(73871);const I={is(L){return typeof L.charCodeAt=="function"},toString(L){try{return L.toString()}catch(_){throw new Error(`Failed to convert StringLike object into string. This might be because the length ${L.length} exceeds maximum allowed string length ${t}. (${_})`)}}},t=536870888,r=28;class d{get length(){return this._length}constructor(_=r){this._chunks=[],this._length=0,this._tmpArray=[],this.STRING_CHUNK_SIZE=2**_,this.STRING_CHUNK_SHIFT=_,this.STRING_CHUNK_MASK=2**_-1}static fromString(_,c=r){const T=new d(c);return T._append(_),T}static fromStrings(_,c=r){const T=new d(c);for(const m of _)T._append(m);return T}static fromUtf8Data(_,c=0,T=_.length,m=r){const l=2**m,u=[];let x=c;for(;x<T;){let h=Math.min(x+l,T);if(h<T){for(;(_[h]&192)===128;)if(h--,h===x)throw new Error("Input is rubbish, no UTF-8 character start found in a chunk")}const k=(0,w.ss)(_,x,h-x);u.push(k),x=h}return d.fromStrings(u,m)}_append(_){const c=this.STRING_CHUNK_SIZE,T=this._chunks.length===0||this._chunks[this._chunks.length-1].length===c?"":this._chunks.pop();let m=c-T.length;for(this._chunks.push(T+_.substring(0,m));m<_.length;)this._chunks.push(_.substring(m,m+c)),m+=c;this._length+=_.length}_getChunkIndex(_){return _>>>this.STRING_CHUNK_SHIFT}_getIndexInChunk(_){return _&this.STRING_CHUNK_MASK}_isOutOfRange(_){return _<0||_>=this.length}at(_){return-this.length<=_&&_<0?this.at(_+this.length):this.charAt(_)||void 0}charAt(_){if(this._isOutOfRange(_))return"";const c=this._getChunkIndex(_),T=this._getIndexInChunk(_);return this._chunks[c][T]}charCodeAt(_){if(this._isOutOfRange(_))return NaN;const c=this._getChunkIndex(_),T=this._getIndexInChunk(_);return this._chunks[c].charCodeAt(T)}substring(_,c){const T=Math.min(Math.max(_??0,0),this.length),m=Math.min(Math.max(c??this.length,0),this.length);if(T>m)return this.substring(m,T);if(T===m)return"";if(m-T>t)throw new Error(`Trying to create get a substring longer (${m-T}) than maximum allowed string length (${t}).`);const l=this._getChunkIndex(T),u=this._getIndexInChunk(T),x=this._getChunkIndex(m),h=this._getIndexInChunk(m);if(l===x)return this._chunks[l].substring(u,h);{const k=this._getTmpArray();k.push(this._chunks[l].substring(u,this.STRING_CHUNK_SIZE));for(let S=l+1;S<x;S++)k.push(this._chunks[S]);return k.push(this._chunks[x].substring(0,h)),k.join("")}}_getTmpArray(){for(;this._tmpArray.length;)this._tmpArray.pop();return this._tmpArray}indexOf(_,c=0){if(_.length>this.STRING_CHUNK_SIZE)throw new Error("NotImplementedError: indexOf is only implemented for searchString shorter than STRING_CHUNK_SIZE");c<0&&(c=0);const T=this._getChunkIndex(c);for(let m=T;m<this._chunks.length;m++){const l=this._chunks[m],u=m===T?this._getIndexInChunk(c):0,x=l.indexOf(_,u);if(x>=0)return m*this.STRING_CHUNK_SIZE+x;if(m!==this._chunks.length-1){const h=Math.max(this.STRING_CHUNK_SIZE-_.length+1,u),S=(l.substring(h,void 0)+this._chunks[m+1].substring(0,_.length-1)).indexOf(_);if(S>=0)return m*this.STRING_CHUNK_SIZE+h+S}}return-1}includes(_,c=0){return this.indexOf(_,c)>=0}startsWith(_,c=0){if(_.length>this.STRING_CHUNK_SIZE)throw new Error("NotImplementedError: startsWith is only implemented for searchString shorter than STRING_CHUNK_SIZE");return this.substring(c,c+_.length)===_}toString(){try{return this._chunks.join("")}catch(_){throw new Error(`Failed to convert StringLike object into string. This might be because the length ${this.length} exceeds maximum allowed string length ${t}. (${_})`)}}}}),24781:((dt,nt,N)=>{N.d(nt,{L:()=>t});var w=N(78589),I=N(74597),t;(function(r){function d(L,_){return{name:_,readBuffer:(c,T,m,l)=>{let u,x;if(typeof T=="number"){m=(0,w.NT)(m,T);const h=c,k=Math.min(L.length,h+m);u=k-h,x=I.N.fromUint8Array(new Uint8Array(L.buffer,h,k-h))}else{m=(0,w.NT)(m,T.length);const h=c,k=Math.min(L.length,h+m);T.set(L.subarray(h,k),l),u=k-h,x=T}return m!==u&&console.warn(`byteCount ${m} and bytesRead ${u} differ`),Promise.resolve({bytesRead:u,buffer:x})},writeBuffer:(c,T,m)=>(m=(0,w.NT)(m,T.length),console.error(".writeBuffer not implemented for FileHandle.fromBuffer"),Promise.resolve(0)),writeBufferSync:(c,T,m)=>(m=(0,w.NT)(m,T.length),console.error(".writeSync not implemented for FileHandle.fromBuffer"),0),close:w.lQ}}r.fromBuffer=d})(t||(t={}))}),25760:((dt,nt,N)=>{N.d(nt,{f$:()=>ee,xA:()=>w.xA,RF:()=>w.RF});var w=N(56597),I=N(59831),t=N(13239),r=N(76829),d;(function(g){g[g.Data=0]="Data",g[g.Save=1]="Save",g[g.Loop=2]="Loop",g[g.Value=3]="Value",g[g.ColumnName=4]="ColumnName",g[g.Comment=5]="Comment",g[g.End=6]="End"})(d||(d={}));function L(g){for(;g.position<g.length;)switch(g.data.charCodeAt(g.position)){case 9:case 10:case 13:case 32:g.tokenEnd=g.position;return;default:++g.position;break}g.tokenEnd=g.position}function _(g,X){let at,rt;for(++g.position;g.position<g.length;)if(rt=g.data.charCodeAt(g.position),rt===X)switch(at=g.data.charCodeAt(g.position+1),at){case 9:case 10:case 13:case 32:g.tokenStart++,g.tokenEnd=g.position,g.isEscaped=!0,++g.position;return;default:if(!Number.isFinite(at)){g.tokenStart++,g.tokenEnd=g.position,g.isEscaped=!0,++g.position;return}++g.position;break}else{if(rt===10||rt===13){g.tokenEnd=g.position;return}++g.position}g.tokenEnd=g.position}function c(g){for(g.position+=3;g.position<g.length;){if(g.data.charCodeAt(g.position)===39&&x(g)){g.tokenStart+=3,g.tokenEnd=g.position,g.isEscaped=!0,g.position+=3;return}++g.position}g.tokenEnd=g.position}function T(g){let X=59,at=g.position+1,rt;for(;at<g.length;)if(rt=g.data.charCodeAt(at),rt===59&&(X===10||X===13)){for(g.position=at+1,g.tokenStart++,at--,rt=g.data.charCodeAt(at);rt===10||rt===13;)at--,rt=g.data.charCodeAt(at);g.tokenEnd=at+1,g.isEscaped=!0;return}else(rt===13||rt===10&&X!==13)&&g.lineNumber++,X=rt,++at;return g.position=at,X}function m(g){for(;g.position<g.length;)if(g.data.charCodeAt(g.position)===93){++g.position,g.tokenEnd=g.position,g.isImportGet=!1;return}else++g.position}function l(g){for(;g.position<g.length;){const X=g.data.charCodeAt(g.position);if(X===10||X===13)return;++g.position}}function u(g){let X=10;for(;g.position<g.length;){const at=g.data.charCodeAt(g.position);switch(at){case 9:case 32:X=at,++g.position;break;case 10:X!==13&&++g.lineNumber,X=at,++g.position;break;case 13:X=at,++g.position,++g.lineNumber;break;default:return X}}return X}function x(g){return!(g.length-g.position<2||g.data.charCodeAt(g.position+1)!==39||g.data.charCodeAt(g.position+2)!==39)}function h(g){let X=g.data.charCodeAt(g.tokenStart);return!(X!==68&&X!==100||(X=g.data.charCodeAt(g.tokenStart+1),X!==65&&X!==97)||(X=g.data.charCodeAt(g.tokenStart+2),X!==84&&X!==116)||(X=g.data.charCodeAt(g.tokenStart+3),X!==65&&X!==97))}function k(g){let X=g.data.charCodeAt(g.tokenStart);return!(X!==83&&X!==115||(X=g.data.charCodeAt(g.tokenStart+1),X!==65&&X!==97)||(X=g.data.charCodeAt(g.tokenStart+2),X!==86&&X!==118)||(X=g.data.charCodeAt(g.tokenStart+3),X!==69&&X!==101))}function S(g){if(g.tokenEnd-g.tokenStart!==5)return!1;let X=g.data.charCodeAt(g.tokenStart);return!(X!==76&&X!==108||(X=g.data.charCodeAt(g.tokenStart+1),X!==79&&X!==111)||(X=g.data.charCodeAt(g.tokenStart+2),X!==79&&X!==111)||(X=g.data.charCodeAt(g.tokenStart+3),X!==80&&X!==112))}function M(g){return!(g.tokenEnd-g.tokenStart!==11||g.data.charCodeAt(g.tokenStart+1)!==105||g.data.charCodeAt(g.tokenStart+2)!==109||g.data.charCodeAt(g.tokenStart+3)!==112||g.data.charCodeAt(g.tokenStart+4)!==111||g.data.charCodeAt(g.tokenStart+5)!==114||g.data.charCodeAt(g.tokenStart+6)!==116||g.data.charCodeAt(g.tokenStart+7)!==46||g.data.charCodeAt(g.tokenStart+8)!==103||g.data.charCodeAt(g.tokenStart+9)!==101||g.data.charCodeAt(g.tokenStart+10)!==116)}function P(g,X,at){let rt;const yt=at-X,ft=g.tokenStart-X,Et=g.tokenEnd-g.tokenStart;if(Et<yt)return!1;for(rt=X;rt<at;++rt)if(g.data.charCodeAt(rt)!==g.data.charCodeAt(rt+ft))return!1;return yt===Et||g.data.charCodeAt(rt+ft)===46}function n(g){let X;for(X=g.tokenStart;X<g.tokenEnd;++X)if(g.data.charCodeAt(X)===46)return X;return X}function a(g,X){return g.data.substring(g.tokenStart,X)}function o(g){let X;for(X=g.tokenStart;X<g.tokenEnd;++X)if(g.data.charCodeAt(X)===46)return!1;return!0}function A(g){return g.data.substring(g.tokenStart,g.tokenEnd)}function p(g){const X=u(g);if(g.position>=g.length){g.tokenType=d.End;return}g.tokenStart=g.position,g.tokenEnd=g.position,g.isEscaped=!1;const at=g.data.charCodeAt(g.position);switch(at){case 35:l(g),g.tokenType=d.Comment;break;case 39:if(x(g)){c(g),g.tokenType=d.Value;break}case 34:_(g,at),g.tokenType=d.Value;break;case 59:X===10||X===13?T(g):L(g),g.tokenType=d.Value;break;default:g.isImportGet?m(g):L(g),g.isEscaped?g.tokenType=d.Value:g.data.charCodeAt(g.tokenStart)===95?(g.inSaveFrame&&M(g)&&(g.isImportGet=!0),g.tokenType=d.ColumnName):g.tokenEnd-g.tokenStart>=5&&g.data.charCodeAt(g.tokenStart+4)===95?h(g)?g.tokenType=d.Data:k(g)?g.tokenType=d.Save:S(g)?g.tokenType=d.Loop:g.tokenType=d.Value:g.tokenType=d.Value;break}}function s(g){for(p(g);g.tokenType===d.Comment;)p(g)}function E(g,X){return{data:g,length:g.length,position:0,tokenStart:0,tokenEnd:0,tokenType:d.End,lineNumber:1,isEscaped:!1,isImportGet:!1,inSaveFrame:!1,runtimeCtx:X}}function e(){return{categoryNames:[],categoryData:Object.create(null)}}function i(g,X){const at=Object.create(null);for(const rt of g){const yt=X[rt];at[rt]=w.xA(yt.name,yt.rowCount,yt.fieldNames,yt.fields)}return at}function y(g,X,at){return w.IU(g.categoryNames,i(g.categoryNames,g.categoryData),X,at)}function b(g,X){return w.IU(g.categoryNames,i(g.categoryNames,g.categoryData),X)}function f(g,X,at,rt,yt){if(X in g.categoryData){const ft=g.categoryData[X];ft.fieldNames.push(...rt),Object.assign(ft.fields,yt)}else g.categoryData[X]={name:X,rowCount:at,fieldNames:rt,fields:yt},g.categoryNames.push(X)}function D(g,X){const at=g.tokenStart,rt=n(g),yt=a(g,rt),ft=Object.create(null),Et=[];let Pt=!0;for(;Pt;){if(g.tokenType!==d.ColumnName||!P(g,at,rt)){Pt=!1;break}const kt=A(g).substring(yt.length+1);if(s(g),g.tokenType!==d.Value)return{hasError:!0,errorLine:g.lineNumber,errorMessage:"Expected value."};ft[kt]=w.RF.ofTokens({data:g.data,indices:[g.tokenStart,g.tokenEnd],count:1}),Et[Et.length]=kt,s(g)}return f(X,yt.substr(1),1,Et,ft),{hasError:!1,errorLine:0,errorMessage:""}}function V(g,X){const{tokenizer:at,tokens:rt,fieldCount:yt}=X;let ft=X.tokenCount,Et=0;for(;at.tokenType===d.Value&&Et<g;)I.tM.add(rt[ft++%yt],at.tokenStart,at.tokenEnd),s(at),Et++;return X.tokenCount=ft,Et}function O(g,X){return g.update({message:"Parsing...",current:X.tokenizer.position,max:X.tokenizer.data.length})}async function j(g,X){const at=g.lineNumber;s(g);const rt=a(g,n(g)),yt=o(g),ft=[];for(;g.tokenType===d.ColumnName;)ft[ft.length]=yt?A(g):A(g).substring(rt.length+1),s(g);const Et=rt==="_atom_site"?g.data.length/100|0:32,Pt=[],kt=ft.length;for(let wt=0;wt<kt;wt++)Pt[wt]=I.tM.create(g.data,Et);const _t={fieldCount:kt,tokenCount:0,tokenizer:g,tokens:Pt};if(await(0,r.yB)(g.runtimeCtx,1e6,_t,V,O),_t.tokenCount%kt!==0)return{hasError:!0,errorLine:g.lineNumber,errorMessage:`The number of values for loop starting at line ${at} is not a multiple of the number of columns.`};const Mt=_t.tokenCount/kt|0;if(yt)for(let wt=0;wt<kt;wt++){const Nt={"":w.RF.ofTokens(Pt[wt])};f(X,ft[wt].substr(1),Mt,[""],Nt)}else{const wt=Object.create(null);for(let Nt=0;Nt<kt;Nt++)wt[ft[Nt]]=w.RF.ofTokens(Pt[Nt]);f(X,rt.substr(1),Mt,ft,wt)}return{hasError:!1,errorLine:0,errorMessage:""}}function K(g,X){return t.H.error(X,g)}function H(g){return t.H.success(g)}async function F(g,X){const at=[],rt=E(g,X);let yt="",ft=e(),Et=[],Pt=e();const kt=w.p4(Pt.categoryNames,i(Pt.categoryNames,Pt.categoryData),"");let _t="";for(X.update({message:"Parsing...",current:0,max:g.length}),s(rt);rt.tokenType!==d.End;){const Mt=rt.tokenType;if(Mt===d.Data){if(rt.inSaveFrame)return K(rt.lineNumber,"Unexpected data block inside a save frame.");ft.categoryNames.length>0&&at.push(y(ft,yt,Et)),yt=g.substring(rt.tokenStart+5,rt.tokenEnd),ft=e(),Et=[],s(rt)}else if(Mt===d.Save){if(rt.tokenEnd-rt.tokenStart===5)Pt.categoryNames.length>0&&(Et[Et.length]=b(Pt,_t)),rt.inSaveFrame=!1;else{if(rt.inSaveFrame)return K(rt.lineNumber,"Save frames cannot be nested.");rt.inSaveFrame=!0,_t=g.substring(rt.tokenStart+5,rt.tokenEnd),Pt=e()}s(rt)}else if(Mt===d.Loop){const wt=await j(rt,rt.inSaveFrame?Pt:ft);if(wt.hasError)return K(wt.errorLine,wt.errorMessage)}else if(Mt===d.ColumnName){const wt=D(rt,rt.inSaveFrame?Pt:ft);if(wt.hasError)return K(wt.errorLine,wt.errorMessage)}else return console.log(rt.tokenType,I._F.getTokenString(rt)),K(rt.lineNumber,"Unexpected token. Expected data_, loop_, or data name.")}return rt.inSaveFrame?K(rt.lineNumber,`Unfinished save frame (${kt.header}).`):((ft.categoryNames.length>0||Et.length>0)&&at.push(y(ft,yt,Et)),H(w.jG(at)))}function B(g){return r.YZ.create("Parse CIF",async X=>await F(g,X))}var R=N(62633),Z=N(85022),G=N(77525);function $(g){const X=g.mask?(0,Z.D4)(g.mask):void 0,at=(0,Z.D4)(g.data),rt=R.iu.isTypedArray(at),yt=rt?X?_t=>X[_t]===R.VP.ValueKinds.Present?""+at[_t]:"":_t=>""+at[_t]:X?_t=>X[_t]===R.VP.ValueKinds.Present?at[_t]:"":_t=>at[_t],ft=rt?_t=>at[_t]:_t=>{const Mt=at[_t];return(0,G.H9)(Mt,0,Mt.length)},Et=rt?_t=>at[_t]:_t=>{const Mt=at[_t];return(0,G.sS)(Mt,0,Mt.length)},Pt=X?_t=>X[_t]:_t=>R.VP.ValueKinds.Present,kt=at.length;return{__array:at,binaryEncoding:g.data.encoding,isDefined:!0,rowCount:kt,str:yt,int:ft,float:Et,valueKind:Pt,areValuesEqual:(_t,Mt)=>at[_t]===at[Mt],toStringArray:_t=>R.iu.createAndFillArray(kt,yt,_t),toIntArray:rt?_t=>R.iu.typedArrayWindow(at,_t):_t=>R.iu.createAndFillArray(kt,ft,_t),toFloatArray:rt?_t=>R.iu.typedArrayWindow(at,_t):_t=>R.iu.createAndFillArray(kt,Et,_t)}}var J=N(64739);function it(g,X){for(let at=0;at<2;at++)if(g[at]>X[at])return!1;return!0}function C(g){const X=Object.create(null),at=Object.create(null);for(const rt of g.columns)X[rt.name]=rt;return{rowCount:g.rowCount,name:g.name.substring(1),fieldNames:g.columns.map(rt=>rt.name),getField(rt){const yt=X[rt];if(yt)return at[rt]||(at[rt]=$(yt)),at[rt]}}}function U(g){return r.YZ.create("Parse BinaryCIF",async X=>{const at=[0,3];try{const rt=(0,J.J)(g);if(!it(at,rt.version.match(/(\d)\.(\d)\.\d/).slice(1).map(ft=>+ft)))return t.H.error(`Unsupported format version. Current ${rt.version}, required ${at.join(".")}.`);const yt=w.jG(rt.dataBlocks.map(ft=>{const Et=Object.create(null);for(const Pt of ft.categories)Et[Pt.name.substring(1)]=C(Pt);return w.IU(ft.categories.map(Pt=>Pt.name.substring(1)),Et,ft.header)}));return t.H.success(yt)}catch(rt){return t.H.error(""+rt)}})}var W=N(67454),v=N(58977),q=R.VP.Schema;const Y=q.str,et=q.float,ct=q.List,tt=q.lstr,z=q.Aliased,Q=q.int,st=q.coord,lt={chem_comp:{formula:Y,formula_weight:et,id:Y,mon_nstd_parent_comp_id:ct(",",g=>g),name:Y,one_letter_code:Y,three_letter_code:Y,type:z(tt),pdbx_synonyms:ct(";",g=>g),pdbx_type:Y,pdbx_ambiguous_flag:Y,pdbx_replaced_by:Y,pdbx_replaces:Y,pdbx_formal_charge:Q,pdbx_model_coordinates_details:Y,pdbx_model_coordinates_db_code:Y,pdbx_ideal_coordinates_details:Y,pdbx_ideal_coordinates_missing_flag:z(tt),pdbx_model_coordinates_missing_flag:z(tt),pdbx_initial_date:Y,pdbx_modified_date:Y,pdbx_release_status:z(Y),pdbx_processing_site:z(Y)},chem_comp_atom:{alt_atom_id:Y,atom_id:Y,charge:Q,model_Cartn_x:st,model_Cartn_y:st,model_Cartn_z:st,comp_id:Y,type_symbol:Y,pdbx_align:Q,pdbx_ordinal:Q,pdbx_model_Cartn_x_ideal:st,pdbx_model_Cartn_y_ideal:st,pdbx_model_Cartn_z_ideal:st,pdbx_stereo_config:z(tt),pdbx_aromatic_flag:z(tt),pdbx_leaving_atom_flag:z(tt)},chem_comp_bond:{atom_id_1:Y,atom_id_2:Y,comp_id:Y,value_order:z(tt),pdbx_ordinal:Q,pdbx_stereo_config:z(tt),pdbx_aromatic_flag:z(tt)},pdbx_chem_comp_descriptor:{comp_id:Y,descriptor:Y,type:z(tt),program:Y,program_version:Y},pdbx_chem_comp_identifier:{comp_id:Y,identifier:Y,type:z(Y),program:Y,program_version:Y}};var ut=R.VP.Schema;const ot=ut.str,bt=ut.float,It=ut.lstr,gt=ut.Aliased,ht=ut.int,xt={pdbx_reference_molecule:{prd_id:ot,formula_weight:bt,formula:ot,type:gt(It),type_evidence_code:ot,class:gt(It),class_evidence_code:ot,name:ot,represent_as:gt(It),chem_comp_id:ot,compound_details:ot,description:ot,representative_PDB_id_code:ot,release_status:gt(It),replaces:ot,replaced_by:ot},pdbx_reference_entity_list:{prd_id:ot,ref_entity_id:ot,type:gt(It),details:ot,component_id:ht},pdbx_reference_entity_nonpoly:{prd_id:ot,ref_entity_id:ot,name:ot,chem_comp_id:ot},pdbx_reference_entity_link:{link_id:ht,prd_id:ot,details:ot,ref_entity_id_1:ot,ref_entity_id_2:ot,entity_seq_num_1:ht,entity_seq_num_2:ht,comp_id_1:ot,comp_id_2:ot,atom_id_1:ot,atom_id_2:ot,value_order:gt(It),component_1:ht,component_2:ht,link_class:gt(ot)},pdbx_reference_entity_poly_link:{link_id:ht,prd_id:ot,ref_entity_id:ot,component_id:ht,entity_seq_num_1:ht,entity_seq_num_2:ht,comp_id_1:ot,comp_id_2:ot,atom_id_1:ot,atom_id_2:ot,value_order:gt(It)},pdbx_reference_entity_poly:{prd_id:ot,ref_entity_id:ot,type:gt(ot),db_code:ot,db_name:ot},pdbx_reference_entity_poly_seq:{prd_id:ot,ref_entity_id:ot,mon_id:ot,parent_mon_id:ot,num:ht,observed:gt(It),hetero:gt(It)},pdbx_reference_entity_sequence:{prd_id:ot,ref_entity_id:ot,type:gt(ot),NRP_flag:gt(ot),one_letter_codes:ot},pdbx_reference_entity_src_nat:{prd_id:ot,ref_entity_id:ot,ordinal:ht,organism_scientific:ot,taxid:ot,db_code:ot,db_name:ot},pdbx_prd_audit:{prd_id:ot,date:ot,processing_site:gt(ot),action_type:gt(ot)}};var Tt=R.VP.Schema;const pt=Tt.str,Ot=Tt.float,Zt={datablock:{id:pt,description:pt},dictionary:{title:pt,datablock_id:pt,version:pt},dictionary_history:{version:pt,update:pt,revision:pt},sub_category:{id:pt,description:pt},category_group_list:{id:pt,parent_id:pt,description:pt},item_type_list:{code:pt,primitive_code:pt,construct:pt,detail:pt},item_units_list:{code:pt,detail:pt},item_units_conversion:{from_code:pt,to_code:pt,operator:pt,factor:Ot}};var Bt=R.VP.Schema;const Dt=Bt.str,Vt=Bt.int,Ft=Bt.float,Rt=Bt.Aliased,Ut=Bt.Vector,de={density_server_result:{server_version:Dt,datetime_utc:Dt,guid:Dt,is_empty:Rt(Dt),has_error:Rt(Dt),error:Dt,query_source_id:Dt,query_type:Rt(Dt),query_box_type:Rt(Dt),query_box_a:Ut(3),query_box_b:Ut(3)}},Kt={volume_data_3d_info:{name:Dt,axis_order:Ut(3,Vt),origin:Ut(3),dimensions:Ut(3),sample_rate:Vt,sample_count:Ut(3,Vt),spacegroup_number:Vt,spacegroup_cell_size:Ut(3),spacegroup_cell_angles:Ut(3),mean_source:Ft,mean_sampled:Ft,sigma_source:Ft,sigma_sampled:Ft,min_source:Ft,min_sampled:Ft,max_source:Ft,max_sampled:Ft},volume_data_3d:{values:Ft}};var jt=R.VP.Schema;const At=jt.float,mt=jt.str,Ht=jt.int,Yt=jt.Matrix,Xt={cell:{angle_alpha:At,angle_beta:At,angle_gamma:At,formula_units_z:At,length_a:At,length_b:At,length_c:At,volume:At},chemical:{melting_point:At,name_common:mt,name_systematic:mt},chemical_formula:{iupac:mt,moiety:mt,sum:mt,weight:At},space_group:{crystal_system:mt,it_number:Ht,"name_h-m_alt":mt,"name_h-m_full":mt,name_hall:mt},space_group_symop:{operation_xyz:mt},geom_bond:{atom_site_label_1:mt,atom_site_label_2:mt,distance:At,publ_flag:mt,site_symmetry_1:mt,site_symmetry_2:mt,valence:At},audit:{block_doi:mt},database_code:{cod:mt,csd:mt,depnum_ccdc_archive:mt,depnum_ccdc_fiz:mt,icsd:mt,mdf:mt,nbs:mt},atom_site:{adp_type:mt,calc_flag:mt,disorder_assembly:mt,disorder_group:mt,fract_x:At,fract_y:At,fract_z:At,label:mt,occupancy:At,refinement_flags:mt,site_symmetry_multiplicity:Ht,type_symbol:mt,u_iso_or_equiv:At},atom_site_aniso:{label:mt,u_11:At,u:Yt(3,3),u_12:At,u_13:At,u_22:At,u_23:At,u_33:At},atom_type:{description:mt,symbol:mt},atom_type_scat:{dispersion_imag:At,dispersion_real:At,source:mt}},zt={"cell.formula_units_z":["cell_formula_units_Z"],"chemical_formula.iupac":["chemical_formula_IUPAC"],"space_group.it_number":["space_group_IT_number","symmetry_Int_Tables_number"],"space_group.name_h-m_alt":["space_group_name_H-M_alt"],"space_group.name_h-m_full":["symmetry_space_group_name_H-M"],"space_group.name_hall":["space_group_name_Hall","symmetry_space_group_name_Hall"],"space_group_symop.operation_xyz":["symmetry_equiv_pos_as_xyz"],"geom_bond.atom_site_label_1":["geom_bond_atom_site_id_1"],"geom_bond.atom_site_label_2":["geom_bond_atom_site_id_2"],"geom_bond.distance":["geom_bond_dist"],"audit.block_doi":["audit_block_DOI"],"database_code.cod":["database_code_COD"],"database_code.csd":["database_code_CSD"],"database_code.depnum_ccdc_archive":["database_code_depnum_CCDC_archive"],"database_code.depnum_ccdc_fiz":["database_code_depnum_CCDC_fiz"],"database_code.icsd":["database_code_ICSD"],"database_code.mdf":["database_code_MDF"],"database_code.nbs":["database_code_NBS"],"atom_site.adp_type":["atom_site_ADP_type","atom_site_thermal_displace_type"],"atom_site.label":["atom_site_id"],"atom_site.site_symmetry_multiplicity":["atom_site_symmetry_multiplicity"],"atom_site.u_iso_or_equiv":["atom_site_U_iso_or_equiv"],"atom_site_aniso.label":["atom_site_anisotrop_id"],"atom_site_aniso.u_11":["atom_site_aniso_U_11","atom_site_anisotrop_U_11"],"atom_site_aniso.u_12":["atom_site_aniso_U_12","atom_site_anisotrop_U_12"],"atom_site_aniso.u_13":["atom_site_aniso_U_13","atom_site_anisotrop_U_13"],"atom_site_aniso.u_22":["atom_site_aniso_U_22","atom_site_anisotrop_U_22"],"atom_site_aniso.u_23":["atom_site_aniso_U_23","atom_site_anisotrop_U_23"],"atom_site_aniso.u_33":["atom_site_aniso_U_33","atom_site_anisotrop_U_33"]};var Qt=R.VP.Schema;const Wt=Qt.int,Jt={volume_data_3d_info:Kt.volume_data_3d_info,segmentation_data_table:{set_id:Wt,segment_id:Wt},segmentation_data_3d:{values:Wt}};var Lt=R.VP.Schema;const St=Lt.float,Ct=Lt.str,vt=Lt.int,$t=Lt.lstr,Gt=Lt.Aliased,qt={cell:{angle_alpha:St,angle_beta:St,angle_gamma:St,entry_id:Ct,length_a:St,length_b:St,length_c:St,Z_PDB:vt,pdbx_unique_axis:Ct},diffrn:{ambient_temp:St,crystal_id:Ct,crystal_treatment:Ct,details:Ct,id:Ct},diffrn_radiation_wavelength:{id:Ct,wavelength:St},diffrn_reflns:{diffrn_id:Ct,limit_h_max:vt,limit_h_min:vt,limit_k_max:vt,limit_k_min:vt,limit_l_max:vt,limit_l_min:vt,number:vt,pdbx_d_res_low:St,pdbx_d_res_high:St,pdbx_number_obs:vt},entry:{id:Ct},exptl_crystal:{id:Ct},refln:{crystal_id:Ct,F_meas_au:St,F_meas_sigma_au:St,fom:St,index_h:vt,index_k:vt,index_l:vt,intensity_meas:St,intensity_sigma:St,status:Gt($t),scale_group_code:Ct,wavelength_id:Ct,pdbx_FWT:St,pdbx_PHWT:St,pdbx_DELFWT:St,pdbx_DELPHWT:St,pdbx_r_free_flag:vt},reflns_scale:{group_code:Ct},symmetry:{entry_id:Ct,cell_setting:Gt($t),Int_Tables_number:vt,space_group_name_Hall:Ct,"space_group_name_H-M":Ct}};var te=N(21681);const ee={parse:g=>te.LQ.is(g)?B(g):U(g),parseText:B,parseBinary:U,toDatabaseCollection:W.nN,toDatabase:W.Pd,schema:{mmCIF:g=>(0,W.Pd)(v.r,g),CCD:g=>(0,W.Pd)(lt,g),BIRD:g=>(0,W.Pd)(xt,g),dic:g=>(0,W.Pd)(Zt,g),cifCore:g=>(0,W.Pd)(Xt,g,zt),densityServer:g=>(0,W.Pd)(Kt,g),segmentation:g=>(0,W.Pd)(Jt,g),SF:g=>(0,W.Pd)(qt,g)}}}),26340:((dt,nt,N)=>{N.d(nt,{W:()=>I,x:()=>w});const w="0.3.0";var I;(function(t){let r;(function(c){c[c.Int8=1]="Int8",c[c.Int16=2]="Int16",c[c.Int32=3]="Int32",c[c.Uint8=4]="Uint8",c[c.Uint16=5]="Uint16",c[c.Uint32=6]="Uint32"})(r=t.IntDataType||(t.IntDataType={}));let d;(function(c){c[c.Float32=32]="Float32",c[c.Float64=33]="Float64"})(d=t.FloatDataType||(t.FloatDataType={}));function L(c){let T;return c instanceof Int8Array?T=t.IntDataType.Int8:c instanceof Int16Array?T=t.IntDataType.Int16:c instanceof Int32Array?T=t.IntDataType.Int32:c instanceof Uint8Array?T=t.IntDataType.Uint8:c instanceof Uint16Array?T=t.IntDataType.Uint16:c instanceof Uint32Array?T=t.IntDataType.Uint32:c instanceof Float32Array?T=t.FloatDataType.Float32:c instanceof Float64Array?T=t.FloatDataType.Float64:T=t.IntDataType.Int32,T}t.getDataType=L;function _(c){if(c instanceof Int8Array||c instanceof Int16Array||c instanceof Int32Array)return!0;for(let T=0,m=c.length;T<m;T++)if(T<0)return!1;return!0}t.isSignedIntegerDataType=_})(I||(I={}))}),31774:((dt,nt,N)=>{N.d(nt,{X:()=>w,d:()=>I});const w={lj:{mass:"unitless",distance:"unitless",time:"unitless",energy:"unitless",velocity:"unitless",force:"unitless",torque:"unitless",temperature:"unitless",pressure:"unitless",viscosity:"unitless",charge:"unitless",density:"unitless",scale:1},real:{mass:"grams/mole",distance:"Angstroms",time:"femtoseconds",energy:"Kcal/mol",velocity:"Angstroms/femtosecond",force:"Kcal/mol-Angstrom",torque:"Kcal/mol",temperature:"Kelvin",pressure:"atmospheres",viscosity:"Poise",charge:"multiple of electron charge",dipole:"charge*Angstroms",electricField:"volts/Angstrom",density:"g/cm^3",scale:1},metal:{mass:"grams/mole",distance:"Angstroms",time:"picoseconds",energy:"eV",velocity:"Angstroms/picosecond",force:"eV/Angstrom",torque:"eV",temperature:"Kelvin",pressure:"bars",viscosity:"Poise",charge:"multiple of electron charge",dipole:"charge*Angstroms",electricField:"volts/Angstrom",density:"g/cm^3",scale:1},si:{mass:"kilograms",distance:"meters",time:"seconds",energy:"Joules",velocity:"meters/second",force:"Newtons",torque:"Newton-meters",temperature:"Kelvin",pressure:"Pascals",viscosity:"Pascal*second",charge:"Coulombs",dipole:"Coulombs*meters",electricField:"volts/meter",density:"kg/m^3",scale:1},cgs:{mass:"grams",distance:"centimeters",time:"seconds",energy:"ergs",velocity:"centimeters/second",force:"dynes",torque:"dyne-centimeters",temperature:"Kelvin",pressure:"dyne/cm^2",viscosity:"Poise",charge:"statcoulombs",dipole:"statcoul-cm",electricField:"statvolt/cm",density:"g/cm^3",scale:1},electron:{mass:"atomic mass units",distance:"Bohr",time:"femtoseconds",energy:"Hartrees",velocity:"Bohr/atomic time units",force:"Hartrees/Bohr",temperature:"Kelvin",pressure:"Pascals",charge:"multiple of electron charge",dipole:"Debye",electricField:"volts/cm",density:"unitless",torque:"",viscosity:"",scale:.529177},micro:{mass:"picograms",distance:"micrometers",time:"microseconds",energy:"picogram-micrometer^2/microsecond^2",velocity:"micrometers/microsecond",force:"picogram-micrometer/microsecond^2",torque:"picogram-micrometer^2/microsecond^2",temperature:"Kelvin",pressure:"picogram/(micrometer-microsecond^2)",viscosity:"picogram/(micrometer-microsecond)",charge:"picocoulombs",dipole:"picocoulomb-micrometer",electricField:"volt/micrometer",density:"pg/\u03BCm^3",scale:1},nano:{mass:"attograms",distance:"nanometers",time:"nanoseconds",energy:"attogram-nanometer^2/nanosecond^2",velocity:"nanometers/nanosecond",force:"attogram-nanometer/nanosecond^2",torque:"attogram-nanometer^2/nanosecond^2",temperature:"Kelvin",pressure:"attogram/(nanometer-nanosecond^2)",viscosity:"attogram/(nanometer-nanosecond)",charge:"multiple of electron charge",dipole:"charge-nanometer",electricField:"volt/nanometer",density:"ag/nm^3",scale:10}},I=["real","metal","si","cgs","electron","micro","nano","lj"]}),32548:((dt,nt,N)=>{N.d(nt,{O:()=>d,P:()=>r});var w=N(51677),I=N(10737),t=N(23144);function r(c){return L.classify(c)}function d(c){return _.classify(c)}var L;(function(c){function T(o,A){return o>=0?Math.ceil((o+1)/A):Math.ceil((o+1)/(-A-1))}function m(o){let A=!1;for(let p=0,s=o.length;p<s;p++)if(o[p]<0){A=!0;break}return A?{signed:A,limit8:127,limit16:32767}:{signed:A,limit8:255,limit16:65535}}function l(){return{pack8:0,pack16:0,count:0}}function u({limit8:o,limit16:A},p,s){p.pack8+=T(s,o),p.pack16+=T(s,A),p.count+=1}function x(o,A){o.pack8+=T(A,127),o.pack16+=T(A,32767),o.count+=1}function h(o){return o.count*4<o.pack16*2?{length:o.count*4,elem:4}:o.pack16*2<o.pack8?{length:o.pack16*2,elem:2}:{length:o.pack8,elem:1}}function k(o,A){const p=l();for(let s=0,E=o.length;s<E;s++)u(A,p,o[s]);return{...h(p),kind:"pack"}}function S(o,A){const p=l();let s=o[0];for(let E=1,e=o.length;E<e;E++)x(p,o[E]-s),s=o[E];return{...h(p),kind:"delta"}}function M(o,A){const p=l();let s=1;for(let E=1,e=o.length;E<e;E++)o[E-1]!==o[E]?(u(A,p,o[E-1]),u(A,p,s),s=1):s++;return u(A,p,o[o.length-1]),u(A,p,s),{...h(p),kind:"rle"}}function P(o,A){const p=l();let s=1,E=0,e=0;for(let i=1,y=o.length;i<y;i++){const b=o[i]-E;e!==b?(x(p,e),x(p,s),s=1):s++,e=b,E=o[i]}return x(p,e),x(p,s),{...h(p),kind:"delta-rle"}}function n(o){const A=m(o),p=[k(o,A),M(o,A),S(o,A),P(o,A)];return p.sort((s,E)=>s.length-E.length),p}c.getSize=n;function a(o){if(o.length<2)return w.ND.by(w.ND.byteArray);const p=n(o)[0];switch(p.kind){case"pack":return w.ND.by(w.ND.integerPacking);case"rle":return w.ND.by(w.ND.runLength).and(w.ND.integerPacking);case"delta":return w.ND.by(w.ND.delta).and(w.ND.integerPacking);case"delta-rle":return w.ND.by(w.ND.delta).and(w.ND.runLength).and(w.ND.integerPacking);default:(0,t.dr)(p)}}c.classify=a})(L||(L={}));var _;(function(c){function m(u){const{mantissaDigits:h,integerDigits:k}=(0,I.In)(u,4,1e-6);if(h<0||h+k>10)return w.ND.by(w.ND.byteArray);if(h===0)return L.classify(u);const S=l(h),M=new Int32Array(u.length);for(let o=0,A=u.length;o<A;o++)M[o]=Math.round(S*u[o]);const n=L.getSize(M)[0],a=w.ND.by(w.ND.fixedPoint(S));switch(n.kind){case"pack":return a.and(w.ND.integerPacking);case"rle":return a.and(w.ND.runLength).and(w.ND.integerPacking);case"delta":return a.and(w.ND.delta).and(w.ND.integerPacking);case"delta-rle":return a.and(w.ND.delta).and(w.ND.runLength).and(w.ND.integerPacking);default:(0,t.dr)(n)}}c.classify=m;function l(u){let x=1;for(let h=0;h<u;h++)x*=10;return x}})(_||(_={}))}),33004:((dt,nt,N)=>{N.d(nt,{A:()=>o});var w=N(62633),I=N(59831),t=N(81724),r=N(13239),d=N(76829);const{skipWhitespace:L,eatValue:_,markLine:c,getTokenString:T,skipStrictWhitespace:m}=I._F;function l(){return{mol_name:"",num_atoms:0,num_bonds:0,num_subst:0,num_feat:0,num_sets:0,mol_type:"",charge_type:"",status_bits:"",mol_comment:""}}function u(A,p){return{tokenizer:A,molecule:l(),runtimeCtx:p}}const x=/\s+/g;function h(A){const{tokenizer:p,molecule:s}=A;for(;T(p)!=="@<TRIPOS>MOLECULE"&&p.position<p.data.length;)c(p);c(p),s.mol_name=T(p),c(p);const E=T(p).trim().split(x);s.num_atoms=parseInt(E[0]),s.num_bonds=parseInt(E[1]),s.num_subst=parseInt(E[2]),s.num_feat=parseInt(E[3]),s.num_sets=parseInt(E[4]),c(p);const e=T(p);if(e.startsWith("@<TRIPOS>"))return;s.mol_type=e,c(p);const i=T(p);if(i.startsWith("@<TRIPOS>"))return;s.charge_type=i,c(p);const y=T(p);if(y.startsWith("@<TRIPOS>"))return;s.status_bits=y,c(p);const b=T(p);b.startsWith("@<TRIPOS>")||(s.mol_comment=b)}function k(A,p,s){let E=0;for(let e=0;e<A;e++){let i=0;for(L(s);m(s),s.tokenStart=s.position,_(s),s.tokenStart!==s.tokenEnd;){const y=p[i++];y&&I.tM.addUnchecked(y,s.tokenStart,s.tokenEnd)}i>E&&(E=i);for(let y=i;y<p.length;y++)I.tM.addUnchecked(p[y],0,0)}return E+1}async function S(A){const{tokenizer:p,molecule:s}=A;for(;T(p)!=="@<TRIPOS>ATOM"&&p.position<p.data.length;)c(p);const E=p.position,e=p.lineNumber,i=I.tM.create(p.data,s.num_atoms*2),y=I.tM.create(p.data,s.num_atoms*2),b=I.tM.create(p.data,s.num_atoms*2),f=I.tM.create(p.data,s.num_atoms*2),D=I.tM.create(p.data,s.num_atoms*2),V=I.tM.create(p.data,s.num_atoms*2),O=I.tM.create(p.data,s.num_atoms*2),j=I.tM.create(p.data,s.num_atoms*2),K=I.tM.create(p.data,s.num_atoms*2),H=I.tM.create(p.data,s.num_atoms*2),F=w.VP.Undefined(s.num_atoms,w.VP.Schema.float),B=w.VP.Undefined(s.num_atoms,w.VP.Schema.int),R=w.VP.Undefined(s.num_atoms,w.VP.Schema.str);p.position=E,p.lineNumber=e;let Z=0;const G=[i,y,b,f,D,V,O,j,K,H],{length:$}=p;let J=0;return await(0,d.yB)(A.runtimeCtx,1e5,void 0,C=>{const U=Math.min(s.num_atoms-J,C);return Z=Math.max(Z,k(U,G,p)),J+=U,U},C=>C.update({message:"Parsing...",current:p.position,max:$})),{count:s.num_atoms,atom_id:(0,t.do)(i)(w.VP.Schema.int),atom_name:(0,t.do)(y)(w.VP.Schema.str),x:(0,t.do)(b)(w.VP.Schema.float),y:(0,t.do)(f)(w.VP.Schema.float),z:(0,t.do)(D)(w.VP.Schema.float),atom_type:Z>5?(0,t.do)(V)(w.VP.Schema.str):R,subst_id:Z>6?(0,t.do)(O)(w.VP.Schema.int):B,subst_name:Z>7?(0,t.do)(j)(w.VP.Schema.str):R,charge:Z>8?(0,t.do)(K)(w.VP.Schema.float):F,status_bits:Z>9?(0,t.do)(H)(w.VP.Schema.str):R}}async function M(A){const{tokenizer:p,molecule:s}=A;for(;T(p)!=="@<TRIPOS>BOND"&&p.position<p.data.length;)c(p);const E=p.position,e=p.lineNumber,i=I.tM.create(p.data,s.num_bonds*2),y=I.tM.create(p.data,s.num_bonds*2),b=I.tM.create(p.data,s.num_bonds*2),f=I.tM.create(p.data,s.num_bonds*2),D=I.tM.create(p.data,s.num_bonds*2),V=w.VP.Undefined(s.num_bonds,w.VP.Schema.str);p.position=E,p.lineNumber=e;let O=0;const j=[i,y,b,f,D],{length:K}=p;let H=0;return await(0,d.yB)(A.runtimeCtx,1e5,void 0,B=>{const R=Math.min(s.num_bonds-H,B);return O=Math.max(O,k(R,j,p)),H+=R,R},B=>B.update({message:"Parsing...",current:p.position,max:K})),{count:s.num_bonds,bond_id:(0,t.do)(i)(w.VP.Schema.int),origin_atom_id:(0,t.do)(y)(w.VP.Schema.int),target_atom_id:(0,t.do)(b)(w.VP.Schema.int),bond_type:(0,t.do)(f)(w.VP.Schema.str),status_bits:O>4?(0,t.do)(D)(w.VP.Schema.str):V}}async function P(A){const{tokenizer:p,molecule:s}=A;if(s.num_subst===0)return;for(;T(p)!=="@<TRIPOS>SUBSTRUCTURE"&&p.position<p.data.length;)c(p);const E=p.position,e=p.lineNumber,i=I.tM.create(p.data,s.num_subst*2),y=I.tM.create(p.data,s.num_subst*2),b=I.tM.create(p.data,s.num_subst*2),f=I.tM.create(p.data,s.num_subst*2),D=I.tM.create(p.data,s.num_subst*2),V=I.tM.create(p.data,s.num_subst*2),O=I.tM.create(p.data,s.num_subst*2),j=I.tM.create(p.data,s.num_subst*2),K=I.tM.create(p.data,s.num_subst*2),H=w.VP.Undefined(s.num_subst,w.VP.Schema.int),F=w.VP.Undefined(s.num_subst,w.VP.Schema.str);p.position=E,p.lineNumber=e;let B=0;const R=[i,y,b,f,D,V,O,j,K],{length:Z}=p;let G=0;return await(0,d.yB)(A.runtimeCtx,1e5,void 0,J=>{const it=Math.min(s.num_subst-G,J);return B=Math.max(B,k(it,R,p)),G+=it,it},J=>J.update({message:"Parsing...",current:p.position,max:Z})),{count:s.num_subst,subst_id:(0,t.do)(i)(w.VP.Schema.int),subst_name:(0,t.do)(y)(w.VP.Schema.str),root_atom:(0,t.do)(b)(w.VP.Schema.int),subst_type:B>3?(0,t.do)(f)(w.VP.Schema.str):F,dict_type:B>4?(0,t.do)(D)(w.VP.Schema.str):F,chain:B>5?(0,t.do)(V)(w.VP.Schema.str):F,sub_type:B>6?(0,t.do)(O)(w.VP.Schema.str):F,inter_bonds:B>7?(0,t.do)(j)(w.VP.Schema.int):H,status_bits:B>8?(0,t.do)(K)(w.VP.Schema.str):F}}function n(A){const{tokenizer:p}=A;for(;p.position<p.data.length;){const E=T(p);if(E==="@<TRIPOS>MOLECULE")return;if(E==="@<TRIPOS>CRYSIN")break;c(p)}if(p.position>=p.data.length)return;c(p);const s=T(p).trim().split(x);return{a:parseFloat(s[0]),b:parseFloat(s[1]),c:parseFloat(s[2]),alpha:parseFloat(s[3]),beta:parseFloat(s[4]),gamma:parseFloat(s[5]),spaceGroup:parseInt(s[6],10),setting:parseInt(s[7],10)}}async function a(A,p,s){const E=(0,I._F)(p);A.update({message:"Parsing...",current:0,max:p.length});const e=[];for(;E.position<p.length;){const y=u(E,A);h(y);const b=await S(y),f=await M(y),D=await P(y),V=n(y);for(e.push({molecule:y.molecule,atoms:b,bonds:f,substructures:D,crysin:V}),L(E);T(E)!=="@<TRIPOS>MOLECULE"&&E.position<E.data.length;)c(E)}const i={name:s,structures:e};return r.H.success(i)}function o(A,p){return d.YZ.create("Parse MOL2",async s=>await a(s,A,p))}}),33330:((dt,nt,N)=>{N.d(nt,{Y:()=>r});var w=N(76829),I=N(13239),t=N(59831);function r(d,L,_){return w.YZ.create("Parse PDB",async c=>I.H.success({lines:await t._F.readAllLinesAsync(d,c),id:L,variant:_||"pdb"}))}}),35711:((dt,nt,N)=>{N.d(nt,{X:()=>c});var w=N(76829),I=N(13239);const t=new Uint32Array([0,0,0,0,0,0,0,0,0,8,10,12,16,20,25,32,40,50,64,80,101,128,161,203,256,322,406,512,645,812,1024,1290,1625,2048,2580,3250,4096,5060,6501,8192,10321,13003,16384,20642,26007,32768,41285,52015,65536,82570,104031,131072,165140,208063,262144,330280,416127,524287,660561,832255,1048576,1321122,1664510,2097152,2642245,3329021,4194304,5284491,6658042,8388607,10568983,13316085,16777216]),r=9;var d;(function(T){function m(n){let a=1,o=0;for(;n>=a&&o<32;)o++,a<<=1;return o}T.sizeOfInt=m;const l=new Uint8Array(32);function u(n,a){let o=1,A=0;l[0]=1;for(let s=0;s<n;s++){let E,e=0;for(E=0;E<o;E++)e+=l[E]*a[s],l[E]=e&255,e>>=8;for(;e!==0;)l[E++]=e&255,e>>=8;o=E}let p=1;for(o--;l[o]>=p;)A++,p*=2;return A+o*8}T.sizeOfInts=u;const x=new ArrayBuffer(24);T.buf=new Int32Array(x);const h=new Uint32Array(x);function k(n,a,o){let A=o;const p=(1<<A)-1;let s=h[1],E=h[2],e=T.buf[0],i=0;for(;A>=8;)E=E<<8|n[a+e++],i|=E>>s<<A-8,A-=8;return A>0&&(s<A&&(s+=8,E=E<<8|n[a+e++]),s-=A,i|=E>>s&(1<<A)-1),i&=p,T.buf[0]=e,T.buf[1]=s,T.buf[2]=E,i}T.decodeBits=k;function S(n,a){let o=h[2];const A=T.buf[0];return o=o<<8|n[a+A],T.buf[0]=A+1,T.buf[2]=o,o>>h[1]&255}const M=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];function P(n,a,o,A,p){let s=o,E=0;for(M[0]=0,M[1]=0,M[2]=0,M[3]=0;s>8;)M[E++]=S(n,a),s-=8;s>0&&(M[E++]=k(n,a,s));for(let e=2;e>0;e--){let i=0;const y=A[e];for(let b=E-1;b>=0;b--){i=i<<8|M[b];const f=i/y|0;M[b]=f,i=i-f*y}p[e]=i}p[0]=M[0]|M[1]<<8|M[2]<<16|M[3]<<24}T.decodeInts=P})(d||(d={}));function L(){throw new Error("(xdrfile error) Undefined error.")}async function _(T,m){const l=new DataView(m.buffer,m.byteOffset),u={frames:[],boxes:[],times:[],timeOffset:0,deltaTime:0},x=u.frames,h=u.boxes,k=u.times,S=[0,0,0,0,0,0],M=[0,0,0],P=[0,0,0],n=[0,0,0],a=[.1,.1,.1],o=[.1,.1,.1];let A=0;const p=d.buf;for(;;){let s;const E=l.getInt32(A+4);A+=12,k.push(l.getFloat32(A)),A+=4;const e=new Float32Array(9);for(let i=0;i<9;++i)e[i]=l.getFloat32(A)*10,A+=4;if(h.push(e),E<=9){s={count:E,x:new Float32Array(E),y:new Float32Array(E),z:new Float32Array(E)},A+=4;for(let i=0;i<E;++i)s.x[i]=l.getFloat32(A),s.y[i]=l.getFloat32(A+4),s.z[i]=l.getFloat32(A+8),A+=12}else{p[0]=p[1]=p[2]=0,M[0]=M[1]=M[2]=0,n[0]=n[1]=n[2]=0,P[0]=P[1]=P[2]=0,a[0]=a[1]=a[2]=0,o[0]=o[1]=o[2]=0,s={count:E,x:new Float32Array(E),y:new Float32Array(E),z:new Float32Array(E)};let i=0;const y=l.getInt32(A);A+=4;const b=l.getFloat32(A);A+=4,S[0]=l.getInt32(A),S[1]=l.getInt32(A+4),S[2]=l.getInt32(A+8),S[3]=l.getInt32(A+12),S[4]=l.getInt32(A+16),S[5]=l.getInt32(A+20),M[0]=S[3]-S[0]+1,M[1]=S[4]-S[1]+1,M[2]=S[5]-S[2]+1,A+=24;let f;(M[0]|M[1]|M[2])>16777215?(P[0]=d.sizeOfInt(M[0]),P[1]=d.sizeOfInt(M[1]),P[2]=d.sizeOfInt(M[2]),f=0):f=d.sizeOfInts(3,M);let D=l.getInt32(A);A+=4;let V=D-1;V=r>V?r:V;let O=t[V]/2|0,j=t[D]/2|0;n[0]=n[1]=n[2]=t[D];const K=Math.ceil(l.getInt32(A)/4)*4;A+=4;const H=1/b;let F=0,B=0;for(a[0]=a[1]=a[2]=0;B<y;){f===0?(a[0]=d.decodeBits(m,A,P[0]),a[1]=d.decodeBits(m,A,P[1]),a[2]=d.decodeBits(m,A,P[2])):d.decodeInts(m,A,f,M,a),B++,a[0]+=S[0],a[1]+=S[1],a[2]+=S[2],o[0]=a[0],o[1]=a[1],o[2]=a[2];const R=d.decodeBits(m,A,1);let Z=0;if(R===1&&(F=d.decodeBits(m,A,5),Z=F%3,F-=Z,Z--),F>0){a[0]=a[1]=a[2]=0;for(let G=0;G<F;G+=3){if(d.decodeInts(m,A,D,n,a),B++,a[0]+=o[0]-j,a[1]+=o[1]-j,a[2]+=o[2]-j,G===0){let $=a[0];a[0]=o[0],o[0]=$,$=a[1],a[1]=o[1],o[1]=$,$=a[2],a[2]=o[2],o[2]=$,s.x[i]=o[0]*H,s.y[i]=o[1]*H,s.z[i]=o[2]*H,i++}else o[0]=a[0],o[1]=a[1],o[2]=a[2];s.x[i]=a[0]*H,s.y[i]=a[1]*H,s.z[i]=a[2]*H,i++}}else s.x[i]=a[0]*H,s.y[i]=a[1]*H,s.z[i]=a[2]*H,i++;D+=Z,Z<0?(j=O,D>r?O=t[D-1]/2|0:O=0):Z>0&&(O=j,j=t[D]/2|0),n[0]=n[1]=n[2]=t[D],(n[0]===0||n[1]===0||n[2]===0)&&L()}A+=K}for(let i=0;i<E;i++)s.x[i]*=10,s.y[i]*=10,s.z[i]*=10;if(x.push(s),T.shouldUpdate&&await T.update({current:A,max:m.length}),A>=m.length)break}return k.length>=1&&(u.timeOffset=k[0]),k.length>=2&&(u.deltaTime=k[1]-k[0]),u}function c(T){return w.YZ.create("Parse XTC",async m=>{try{m.update({canAbort:!0,message:"Parsing trajectory..."});const l=await _(m,T);return I.H.success(l)}catch(l){return I.H.error(""+l)}})}}),37019:((dt,nt,N)=>{N.d(nt,{t:()=>V});var w=N(13239),I=N(76829),t=N(68947),r=N(59831),d=N(77525);const L=256;function _(O){return{tokenizer:(0,r._F)(O),positions:t.Gm.create(Float32Array,3,1024),normals:t.Gm.create(Float32Array,3,1024),vertexColors:t.Gm.create(Float32Array,3,1024),positionIndices:t.Gm.create(Int32Array,3,1024),normalIndices:t.Gm.create(Int32Array,3,1024),faceGroups:t.Gm.create(Int32Array,1,1024),facePos:new Int32Array(L),faceNorm:new Int32Array(L),materialNames:[],materialMap:new Map,currentMaterialIdx:0,hasVertexColors:!1,warnings:[]}}const c=118,T=110,m=102,l=117,u=115,x=101,h=109,k=116,S=108,M=35,P=10,n=13,a=32,o=9,A=47;function p(O){const{data:j}=O;for(;O.position<O.length;){const K=j.charCodeAt(O.position);if(K===P){++O.position,++O.lineNumber;return}if(K===n){++O.position,++O.lineNumber,O.position<O.length&&j.charCodeAt(O.position)===P&&++O.position;return}++O.position}}function s(O){const{data:j}=O;for(;O.position<O.length;){const K=j.charCodeAt(O.position);if(K!==a&&K!==o)return;++O.position}}function E(O){s(O);const{data:j}=O;if(O.position>=O.length)return!1;const K=j.charCodeAt(O.position);if(K===P||K===n||K===M)return!1;for(O.tokenStart=O.position;O.position<O.length;){const H=j.charCodeAt(O.position);if(H===a||H===o||H===P||H===n||H===M)break;++O.position}return O.tokenEnd=O.position,O.tokenEnd>O.tokenStart}function e(O,j,K,H,F,B){const{data:R}=O;let Z=0;for(;Z<H&&E(O);){const G=O.tokenStart,$=O.tokenEnd;let J=-1;for(let U=G;U<$;++U)if(R.charCodeAt(U)===A){J=U;break}let it,C=-1;if(J===-1){const U=(0,d.H9)(R,G,$);it=U<0?F+U:U-1}else{const U=(0,d.H9)(R,G,J);it=U<0?F+U:U-1;let W=-1;for(let v=J+1;v<$;++v)if(R.charCodeAt(v)===A){W=v;break}if(W!==-1&&W+1<$){const v=(0,d.H9)(R,W+1,$);C=v<0?B+v:v-1}}j[Z]=it,K[Z]=C,++Z}return Z}function i(O){const{tokenizer:j}=O;if(E(j)){const K=j.data.substring(j.tokenStart,j.tokenEnd);if(!O.materialMap.has(K)){const H=O.materialNames.length;O.materialMap.set(K,H),O.materialNames.push(K)}O.currentMaterialIdx=O.materialMap.get(K)}p(j)}function y(O){const{tokenizer:j}=O;let K=0,H=0,F=0;E(j)&&(K=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd)),E(j)&&(H=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd)),E(j)&&(F=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd)),t.Gm.add3(O.positions,K,H,F);let B=1,R=1,Z=1;if(E(j)){const G=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd);if(E(j)){const $=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd);E(j)&&(B=G,R=$,Z=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd),O.hasVertexColors=!0)}}t.Gm.add3(O.vertexColors,B,R,Z),p(j)}function b(O){const{tokenizer:j}=O;let K=0,H=0,F=0;E(j)&&(K=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd)),E(j)&&(H=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd)),E(j)&&(F=(0,d.sS)(j.data,j.tokenStart,j.tokenEnd)),t.Gm.add3(O.normals,K,H,F),p(j)}function f(O){const{tokenizer:j}=O,K=O.positions.elementCount,H=O.normals.elementCount,F=e(j,O.facePos,O.faceNorm,L,K,H);if(F<3){O.warnings.push(`Line ${j.lineNumber}: degenerate face with ${F} vertices, skipped`),p(j);return}F===L&&E(j)&&O.warnings.push(`Line ${j.lineNumber}: face with more than ${L} vertices truncated`);const B=O.facePos[0],R=O.faceNorm[0],Z=O.currentMaterialIdx;for(let G=1;G<F-1;++G)t.Gm.add3(O.positionIndices,B,O.facePos[G],O.facePos[G+1]),t.Gm.add3(O.normalIndices,R,O.faceNorm[G],O.faceNorm[G+1]),t.Gm.add(O.faceGroups,Z);p(j)}async function D(O,j){const K=_(O),{tokenizer:H}=K,F=1e5;for(;H.position<H.length;){const C=H.data.charCodeAt(H.position);if(C===P){++H.position,++H.lineNumber;continue}if(C===n){++H.position,++H.lineNumber,H.position<H.length&&H.data.charCodeAt(H.position)===P&&++H.position;continue}if(C===a||C===o){s(H);continue}if(C===M){p(H);continue}const U=H.position+1<H.length?H.data.charCodeAt(H.position+1):-1;if(C===m&&(U===a||U===o))H.position+=2,f(K);else if(C===l){const W=H.position;W+6<H.length&&H.data.charCodeAt(W+1)===u&&H.data.charCodeAt(W+2)===x&&H.data.charCodeAt(W+3)===h&&H.data.charCodeAt(W+4)===k&&H.data.charCodeAt(W+5)===S&&(H.data.charCodeAt(W+6)===a||H.data.charCodeAt(W+6)===o)?(H.position+=7,i(K)):p(H)}else C===c?U===a||U===o?(H.position+=2,y(K)):U===T?(H.position+=2,b(K)):p(H):p(H);j.shouldUpdate&&H.lineNumber%F===0&&await j.update({message:"Parsing OBJ",current:H.position,max:H.length})}const B=t.Gm.compact(K.positions),R=t.Gm.compact(K.normals),Z=t.Gm.compact(K.positionIndices),G=t.Gm.compact(K.normalIndices),$=t.Gm.compact(K.faceGroups),J=K.hasVertexColors?t.Gm.compact(K.vertexColors):new Float32Array(0),it={positions:B,normals:R,positionIndices:Z,normalIndices:G,positionCount:K.positions.elementCount,normalCount:K.normals.elementCount,triangleCount:Z.length/3,vertexColors:J,materialNames:K.materialNames,faceGroups:$};return w.H.success(it,K.warnings)}function V(O){return I.YZ.create("Parse OBJ",async j=>await D(O,j))}}),47568:((dt,nt,N)=>{N.d(nt,{p:()=>h});var w=N(76829),I=N(59831),t=N(13239),r=N(81724),d=N(62633);const{readLine:L,skipWhitespace:_,eatValue:c,eatLine:T,markStart:m}=I._F;function l(k,S){return{tokenizer:k,runtimeCtx:S}}async function u(k,S,M){const{tokenizer:P}=k,n=Object.fromEntries(M.map((j,K)=>[j,K])),a=M.findIndex(j=>j[0]==="x"),o=M.findIndex(j=>j[0]==="y"),A=M.findIndex(j=>j[0]==="z"),p=M[a],s=I.tM.create(P.data,S*2),E=I.tM.create(P.data,S*2),e=I.tM.create(P.data,S*2),i=I.tM.create(P.data,S*2),y=I.tM.create(P.data,S*2),b=I.tM.create(P.data,S*2),{position:f}=P;P.position=f;const D=M.length,{length:V}=P;let O=0;return await(0,w.yB)(k.runtimeCtx,1e5,void 0,j=>{const K=Math.min(S-O,j);for(let H=0;H<K;++H){for(let F=0;F<D;++F)switch(_(P),m(P),c(P),F){case n.id:I.tM.addUnchecked(s,P.tokenStart,P.tokenEnd);break;case n.mol:I.tM.addUnchecked(E,P.tokenStart,P.tokenEnd);break;case n.type:I.tM.addUnchecked(e,P.tokenStart,P.tokenEnd);break;case a:I.tM.addUnchecked(i,P.tokenStart,P.tokenEnd);break;case o:I.tM.addUnchecked(y,P.tokenStart,P.tokenEnd);break;case A:I.tM.addUnchecked(b,P.tokenStart,P.tokenEnd);break}T(P),m(P)}return O+=K,K},j=>j.update({message:"Parsing...",current:P.position,max:V})),{count:S,atomMode:p,atomId:(0,r.do)(s)(d.VP.Schema.int),moleculeId:(0,r.do)(E)(d.VP.Schema.int),atomType:(0,r.do)(e)(d.VP.Schema.int),x:(0,r.do)(i)(d.VP.Schema.float),y:(0,r.do)(y)(d.VP.Schema.float),z:(0,r.do)(b)(d.VP.Schema.float)}}async function x(k,S){const M=(0,I._F)(k),P=l(M,S),n={frames:[],times:[],bounds:[],timeOffset:0,deltaTime:0},a=n.frames;let o=0,A=0;for(;M.tokenEnd<M.length;){const p=L(P.tokenizer).trim();if(p.includes("ITEM: TIMESTEP"))A=parseInt(L(P.tokenizer).trim()),n.times.push(A);else if(p.includes("ITEM: NUMBER OF ATOMS"))o=parseInt(L(P.tokenizer).trim());else if(p.includes("ITEM: ATOMS")){const s=p.split(" ").slice(2),E=await u(P,o,s);a.push(E)}else if(p.includes("ITEM: BOX BOUNDS")){const s=p.split("ITEM: BOX BOUNDS ")[1].split(" "),E=s[0],e=s[1],i=s[2],y=L(P.tokenizer).trim().split(" "),b=L(P.tokenizer).trim().split(" "),f=L(P.tokenizer).trim().split(" "),D=parseFloat(y[0]),V=parseFloat(y[1]),O=parseFloat(b[0]),j=parseFloat(b[1]),K=parseFloat(f[0]),H=parseFloat(f[1]);n.bounds.push({lower:[D,O,K],length:[V-D,j-O,H-K],periodicity:[E,e,i]})}}return n.times.length>=1&&(n.timeOffset=n.times[0]),n.times.length>=2&&(n.deltaTime=n.times[1]-n.times[0]),t.H.success(n)}function h(k){return w.YZ.create("Parse Lammp Trajectory",async S=>await x(k,S))}}),50396:((dt,nt,N)=>{N.d(nt,{L6:()=>L,RJ:()=>l,pz:()=>c,tj:()=>_,yO:()=>x});var w=N(62633),I=N(76829),t=N(81724),r=N(59831),d=N(13239);function L(h){switch(h){case 7:return-3;case 6:return-2;case 5:return-1;case 0:return 0;case 3:return 1;case 2:return 2;case 1:return 3;case 4:return 0;default:return console.error(`Value ${h} is outside the 0-7 range, defaulting to 0.`),0}}function _(h,k){const S=r.tM.create(h.data,k*2),M=r.tM.create(h.data,k*2),P=r.tM.create(h.data,k*2),n=r.tM.create(h.data,k*2),a=r.tM.create(h.data,k*2);for(let o=0;o<k;++o){r._F.markLine(h);const{tokenStart:A,position:p}=h;r._F.trim(h,A,A+10),r.tM.addUnchecked(S,h.tokenStart,h.tokenEnd),r._F.trim(h,A+10,A+20),r.tM.addUnchecked(M,h.tokenStart,h.tokenEnd),r._F.trim(h,A+20,A+30),r.tM.addUnchecked(P,h.tokenStart,h.tokenEnd),r._F.trim(h,A+31,A+34),r.tM.addUnchecked(n,h.tokenStart,h.tokenEnd),r._F.trim(h,A+36,A+39),r.tM.addUnchecked(a,h.tokenStart,h.tokenEnd),h.position=p}return{count:k,x:(0,t.do)(S)(w.VP.Schema.float),y:(0,t.do)(M)(w.VP.Schema.float),z:(0,t.do)(P)(w.VP.Schema.float),type_symbol:(0,t.do)(n)(w.VP.Schema.str),formal_charge:(0,t.do)(a)(w.VP.Schema.int)}}function c(h,k){const S=r.tM.create(h.data,k*2),M=r.tM.create(h.data,k*2),P=r.tM.create(h.data,k*2);for(let n=0;n<k;++n){r._F.markLine(h);const{tokenStart:a,position:o}=h;r._F.trim(h,a,a+3),r.tM.addUnchecked(S,h.tokenStart,h.tokenEnd),r._F.trim(h,a+3,a+6),r.tM.addUnchecked(M,h.tokenStart,h.tokenEnd),r._F.trim(h,a+6,a+9),r.tM.addUnchecked(P,h.tokenStart,h.tokenEnd),h.position=o}return{count:k,atomIdxA:(0,t.do)(S)(w.VP.Schema.int),atomIdxB:(0,t.do)(M)(w.VP.Schema.int),order:(0,t.do)(P)(w.VP.Schema.int)}}function T(h,k,S){r._F.trim(h,k+6,k+9);const M=parseInt(r._F.getTokenString(h));for(let P=0;P<M;++P){const n=9+P*8;r._F.trim(h,k+n,k+n+4);const a=r._F.getTokenString(h);S.atomIdx.push(+a),r._F.trim(h,k+n+4,k+n+8);const o=r._F.getTokenString(h);S.charge.push(+o)}r._F.eatLine(h)}function m(h){const k=h.trim().split(/\s+/g),S=[];for(let M=1;M<k.length;M+=2){const P=+k[M],n=+k[M+1]||0;S.push({atomIdx:P,kind:n})}return S}function l(h){const M={atomIdx:[],charge:[]};let P;for(;h.position<h.length;){const{position:a}=h;r._F.trim(h,a+3,a+6);const o=r._F.getTokenString(h);if(o==="END")break;switch(r._F.eatLine(h),o){case"CHG":T(h,a,M);break;case"APO":P=m(r._F.getTokenString(h).substring(3));break;default:break}}return{formalCharges:{atomIdx:w.VP.ofIntArray(M.atomIdx),charge:w.VP.ofIntArray(M.charge)},attachmentPoints:P}}function u(h){const k=(0,r._F)(h),S=r._F.readLine(k).trim(),M=r._F.readLine(k).trim(),P=r._F.readLine(k).trim(),n=r._F.readLine(k),a=+n.substr(0,3),o=+n.substr(3,3),A=_(k,a),p=c(k,o),s={title:S,program:M,comment:P,atoms:A,bonds:p,...l(k)};return d.H.success(s)}function x(h){return I.YZ.create("Parse Mol",async()=>u(h))}}),51677:((dt,nt,N)=>{N.d(nt,{ND:()=>L,ar:()=>d});var w=N(68947),I=N(26340),t=N(32548);class r{and(c){return new r(this.providers.concat([c]))}encode(c){const T=[];for(const m of this.providers){const l=m(c);if(!l.encodings.length)throw new Error("Encodings must be non-empty.");c=l.data;for(const u of l.encodings)T.push(u)}if(!(c instanceof Uint8Array))throw new Error("The encoding must result in a Uint8Array. Fix your encoding chain.");return{encoding:T,data:c}}constructor(c){this.providers=c}}var d;(function(_){function c(l){return new r([l])}_.by=c;function T(l){let u=c(m(l[0]));for(let x=1;x<l.length&&l[x-1].kind!=="IntegerPacking";x++)u=u.and(m(l[x]));return u}_.fromEncoding=T;function m(l){switch(l.kind){case"ByteArray":return L.byteArray;case"FixedPoint":return L.fixedPoint(l.factor);case"IntervalQuantization":return L.intervalQuantizaiton(l.min,l.max,l.numSteps);case"RunLength":return L.runLength;case"Delta":return L.delta;case"IntegerPacking":return L.integerPacking;case"StringArray":return L.stringArray}}})(d||(d={}));var L;(function(_){function c(i){return new r([i])}_.by=c;function T(i){return{encodings:[{kind:"ByteArray",type:I.W.IntDataType.Uint8}],data:i}}function m(i){return{encodings:[{kind:"ByteArray",type:I.W.IntDataType.Int8}],data:new Uint8Array(i.buffer,i.byteOffset)}}const l={[I.W.IntDataType.Int16]:function(i,y,b){i.setInt16(2*y,b,!0)},[I.W.IntDataType.Uint16]:function(i,y,b){i.setUint16(2*y,b,!0)},[I.W.IntDataType.Int32]:function(i,y,b){i.setInt32(4*y,b,!0)},[I.W.IntDataType.Uint32]:function(i,y,b){i.setUint32(4*y,b,!0)},[I.W.FloatDataType.Float32]:function(i,y,b){i.setFloat32(4*y,b,!0)},[I.W.FloatDataType.Float64]:function(i,y,b){i.setFloat64(8*y,b,!0)}},u={[I.W.IntDataType.Int16]:2,[I.W.IntDataType.Uint16]:2,[I.W.IntDataType.Int32]:4,[I.W.IntDataType.Uint32]:4,[I.W.FloatDataType.Float32]:4,[I.W.FloatDataType.Float64]:8};function x(i){const y=I.W.getDataType(i);if(y===I.W.IntDataType.Int8)return m(i);if(y===I.W.IntDataType.Uint8)return T(i);const b=new Uint8Array(i.length*u[y]),f=l[y],D=new DataView(b.buffer);for(let V=0,O=i.length;V<O;V++)f(D,V,i[V]);return{encodings:[{kind:"ByteArray",type:y}],data:b}}_.byteArray=x;function h(i,y){const b=I.W.getDataType(i),f=new Int32Array(i.length);for(let D=0,V=i.length;D<V;D++)f[D]=Math.round(i[D]*y);return{encodings:[{kind:"FixedPoint",factor:y,srcType:b}],data:f}}function k(i){return y=>h(y,i)}_.fixedPoint=k;function S(i,y,b,f,D){const V=I.W.getDataType(i);if(!i.length)return{encodings:[{kind:"IntervalQuantization",min:y,max:b,numSteps:f,srcType:V}],data:new Int32Array(0)};if(b<y){const K=y;y=b,b=K}const O=(b-y)/(f-1),j=new D(i.length);for(let K=0,H=i.length;K<H;K++){const F=i[K];F<=y?j[K]=0:F>=b?j[K]=f-1:j[K]=Math.round((F-y)/O)|0}return{encodings:[{kind:"IntervalQuantization",min:y,max:b,numSteps:f,srcType:V}],data:j}}function M(i,y,b,f=Int32Array){return D=>S(D,i,y,b,f)}_.intervalQuantizaiton=M;function P(i){let y=I.W.getDataType(i);if(y===void 0&&(i=new Int32Array(i),y=I.W.IntDataType.Int32),!i.length)return{encodings:[{kind:"RunLength",srcType:y,srcSize:0}],data:new Int32Array(0)};let b=2;for(let O=1,j=i.length;O<j;O++)i[O-1]!==i[O]&&(b+=2);const f=new Int32Array(b);let D=0,V=1;for(let O=1,j=i.length;O<j;O++)i[O-1]!==i[O]?(f[D]=i[O-1],f[D+1]=V,V=1,D+=2):++V;return f[D]=i[i.length-1],f[D+1]=V,{encodings:[{kind:"RunLength",srcType:y,srcSize:i.length}],data:f}}_.runLength=P;function n(i){if(!I.W.isSignedIntegerDataType(i))throw new Error("Only signed integer types can be encoded using delta encoding.");let y=I.W.getDataType(i);if(y===void 0&&(i=new Int32Array(i),y=I.W.IntDataType.Int32),!i.length)return{encodings:[{kind:"Delta",origin:0,srcType:y}],data:new i.constructor(0)};const b=new i.constructor(i.length),f=i[0];b[0]=i[0];for(let D=1,V=i.length;D<V;D++)b[D]=i[D]-i[D-1];return b[0]=0,{encodings:[{kind:"Delta",origin:f,srcType:y}],data:b}}_.delta=n;function a(i){for(let y=0,b=i.length;y<b;y++)if(i[y]<0)return!0;return!1}function o(i,y){let b=0;for(let f=0,D=i.length;f<D;f++)b+=i[f]/y|0;return b+=i.length,b}function A(i,y){const b=-y-1;let f=0;for(let D=0,V=i.length;D<V;D++){const O=i[D];O>=0?f+=O/y|0:f+=O/b|0}return f+=i.length,f}function p(i){const y=a(i),b=y?A(i,127):o(i,255),f=y?A(i,32767):o(i,65535);return i.length*4<f*2?{isSigned:y,size:i.length,bytesPerElement:4}:f*2<b?{isSigned:y,size:f,bytesPerElement:2}:{isSigned:y,size:b,bytesPerElement:1}}function s(i,y){const b=y.isSigned?y.bytesPerElement===1?127:32767:y.bytesPerElement===1?255:65535,f=-b-1,D=i.length,V=y.isSigned?y.bytesPerElement===1?new Int8Array(y.size):new Int16Array(y.size):y.bytesPerElement===1?new Uint8Array(y.size):new Uint16Array(y.size);let O=0;for(let K=0;K<D;K++){let H=i[K];if(H>=0)for(;H>=b;)V[O]=b,++O,H-=b;else for(;H<=f;)V[O]=f,++O,H-=f;V[O]=H,++O}const j=x(V);return{encodings:[{kind:"IntegerPacking",byteCount:y.bytesPerElement,isUnsigned:!y.isSigned,srcSize:D},j.encodings[0]],data:j.data}}function E(i){const y=p(i);return y.bytesPerElement===4?x(i):s(i,y)}_.integerPacking=E;function e(i){const y=Object.create(null),b=[],f=new Int32Array(i.length),D=w.Gm.create(Int32Array,1,Math.min(1024,i.length<32?i.length+1:Math.round(i.length/8)+1));w.Gm.add(D,0);let V=0,O=0;for(const R of i){if(R==null){f[O++]=-1;continue}let Z=y[R];Z===void 0&&(V+=R.length,Z=b.length,b[Z]=R,y[R]=Z,w.Gm.add(D,V)),f[O++]=Z}const j=w.Gm.compact(D),H=(0,t.P)(j).encode(j),B=(0,t.P)(f).encode(f);return{encodings:[{kind:"StringArray",dataEncoding:B.encoding,stringData:b.join(""),offsetEncoding:H.encoding,offsets:H.data}],data:B.data}}_.stringArray=e})(L||(L={}))}),55565:((dt,nt,N)=>{N.d(nt,{f:()=>s});var w=N(76829),I=N(59831),t=N(13239),r=N(81724),d=N(62633);const L={nr:d.VP.Schema.Int(),type:d.VP.Schema.Str(),resnr:d.VP.Schema.Int(),residu:d.VP.Schema.Str(),atom:d.VP.Schema.Str(),cgnr:d.VP.Schema.Int(),charge:d.VP.Schema.Float(),mass:d.VP.Schema.Float()},_={ai:d.VP.Schema.Int(),aj:d.VP.Schema.Int()},c={compound:d.VP.Schema.Str(),molCount:d.VP.Schema.Int()},{readLine:T,markLine:m,skipWhitespace:l,markStart:u,eatValue:x,eatLine:h}=I._F;function k(E,e){return{tokenizer:E,runtimeCtx:e}}const S=/\[ (.+) \]/,M=/\s+/;function P(E){const{tokenizer:e}=E;let i;for(;e.tokenEnd<e.length;){l(e);const y=e.data.charAt(e.position);if(y==="[")break;if(y===";"||y==="*"){m(e);continue}if(i!==void 0)throw new Error("more than one molName");i=T(e).split(M)[0]}if(i===void 0)throw new Error("missing molName");return i}function n(E){const{tokenizer:e}=E,i=I.tM.create(e.data,64),y=I.tM.create(e.data,64),b=I.tM.create(e.data,64),f=I.tM.create(e.data,64),D=I.tM.create(e.data,64),V=I.tM.create(e.data,64),O=I.tM.create(e.data,64),j=I.tM.create(e.data,64);for(;e.tokenEnd<e.length;){l(e);const K=e.data.charAt(e.position);if(K==="[")break;if(K===";"||K==="*"){m(e);continue}for(let H=0;H<8;++H)switch(l(e),u(e),x(e),H){case 0:I.tM.add(i,e.tokenStart,e.tokenEnd);break;case 1:I.tM.add(y,e.tokenStart,e.tokenEnd);break;case 2:I.tM.add(b,e.tokenStart,e.tokenEnd);break;case 3:I.tM.add(f,e.tokenStart,e.tokenEnd);break;case 4:I.tM.add(D,e.tokenStart,e.tokenEnd);break;case 5:I.tM.add(V,e.tokenStart,e.tokenEnd);break;case 6:I.tM.add(O,e.tokenStart,e.tokenEnd);break;case 7:I.tM.add(j,e.tokenStart,e.tokenEnd);break}m(e)}return d.XI.ofColumns(L,{nr:(0,r.do)(i)(d.VP.Schema.int),type:(0,r.do)(y)(d.VP.Schema.str),resnr:(0,r.do)(b)(d.VP.Schema.int),residu:(0,r.do)(f)(d.VP.Schema.str),atom:(0,r.do)(D)(d.VP.Schema.str),cgnr:(0,r.do)(V)(d.VP.Schema.int),charge:(0,r.do)(O)(d.VP.Schema.float),mass:(0,r.do)(j)(d.VP.Schema.float)})}function a(E){const{tokenizer:e}=E,i=I.tM.create(e.data,64),y=I.tM.create(e.data,64);for(;e.tokenEnd<e.length;){l(e);const b=e.data.charAt(e.position);if(b==="[")break;if(b===";"||b==="*"){m(e);continue}for(let f=0;f<2;++f)switch(l(e),u(e),x(e),f){case 0:I.tM.add(i,e.tokenStart,e.tokenEnd);break;case 1:I.tM.add(y,e.tokenStart,e.tokenEnd);break}m(e)}return d.XI.ofColumns(_,{ai:(0,r.do)(i)(d.VP.Schema.int),aj:(0,r.do)(y)(d.VP.Schema.int)})}function o(E){const{tokenizer:e}=E;let i;for(;e.tokenEnd<e.length;){l(e);const y=e.data.charAt(e.position);if(y==="[")break;if(y===";"||y==="*"){m(e);continue}if(i!==void 0)throw new Error("more than one system");i=T(e).trim()}if(i===void 0)throw new Error("missing system");return i}function A(E){const{tokenizer:e}=E,i=I.tM.create(e.data,64),y=I.tM.create(e.data,64);for(;e.tokenEnd<e.length&&(l(e),!(e.position>=e.length));){const b=e.data.charAt(e.position);if(b==="[")break;if(b===";"||b==="*"){m(e);continue}for(let f=0;f<2;++f)switch(l(e),u(e),x(e),f){case 0:I.tM.add(i,e.tokenStart,e.tokenEnd);break;case 1:I.tM.add(y,e.tokenStart,e.tokenEnd);break}h(e),u(e)}return d.XI.ofColumns(c,{compound:(0,r.do)(i)(d.VP.Schema.str),molCount:(0,r.do)(y)(d.VP.Schema.int)})}async function p(E,e){const i=(0,I._F)(E),y=k(i,e),b=Object.create(null);let f=0;b.compounds={};let D={},V="";function O(){V&&D.atoms&&(b.compounds[V]=D,D={},V="")}for(;i.tokenEnd<i.length;){i.position-f>1e5&&e.shouldUpdate&&(f=i.position,await e.update({current:i.position,max:i.length}));const j=T(y.tokenizer).trim();if(!(!j||j[0]==="*"||j[0]===";")){if(j.startsWith("#include"))throw new Error("#include statements not allowed");if(j.startsWith("[")){const K=j.match(S);if(K===null)throw new Error("expected field name");const H=K[1];if(H==="moleculetype")O(),V=P(y);else if(H==="atoms")D.atoms=n(y);else if(H==="bonds")D.bonds=a(y);else if(H==="system")b.system=o(y);else if(H==="molecules")O(),b.molecules=A(y);else for(;i.tokenEnd<i.length&&i.data.charAt(i.position)!=="[";)m(i)}}}return t.H.success(b)}function s(E){return w.YZ.create("Parse TOP",async e=>await p(E,e))}}),56597:((dt,nt,N)=>{N.d(nt,{G:()=>T,IU:()=>d,RF:()=>c,cS:()=>m,jG:()=>r,p4:()=>L,xA:()=>_});var w=N(62633),I=N(77525),t=N(81724);function r(u,x){return{name:x,blocks:u}}function d(u,x,h,k=[]){return{categoryNames:u,header:h,categories:x,saveFrames:k,getField(S){const[M,P]=S.split(".");return x[M].getField(P||"")}}}function L(u,x,h){return{categoryNames:u,header:h,categories:x}}function _(u,x,h,k){return{rowCount:x,name:u,fieldNames:[...h],getField(S){return k[S]}}}(function(u){function x(S){return{rowCount:0,name:S,fieldNames:[],getField(M){}}}u.empty=x;function h(S,M){const P=Object.keys(M);return{rowCount:P.length>0?M[P[0]].rowCount:0,name:S,fieldNames:P,getField(n){return M[n]}}}u.ofFields=h;function k(S,M){const P={};for(const n of M._columns)P[n]=c.ofColumn(M[n]);return h(S,P)}u.ofTable=k})(_||(_={}));var c;(function(u){function x(n){return h([n])}u.ofString=x;function h(n){const a=n.length,o=E=>{const e=n[E];return!e||e==="."||e==="?"?"":e},A=E=>{const e=n[E];return(0,I.H9)(e,0,e.length)||0},p=E=>{const e=n[E];return(0,I.sS)(e,0,e.length)||0};return{__array:void 0,binaryEncoding:void 0,isDefined:!0,rowCount:a,str:o,int:A,float:p,valueKind:E=>{const e=n[E],i=e.length;if(i>1)return w.VP.ValueKinds.Present;if(i===0)return w.VP.ValueKinds.NotPresent;const y=e.charCodeAt(0);return y===46?w.VP.ValueKinds.NotPresent:y===63?w.VP.ValueKinds.Unknown:w.VP.ValueKinds.Present},areValuesEqual:(E,e)=>n[E]===n[e],toStringArray:E=>E?w.iu.createAndFillArray(a,o,E):n,toIntArray:E=>w.iu.createAndFillArray(a,A,E),toFloatArray:E=>w.iu.createAndFillArray(a,p,E)}}u.ofStrings=h;function k(n){const a=n.length,o=E=>""+n[E],A=E=>n[E],p=E=>w.VP.ValueKinds.Present,s=E=>!E||E.array&&n instanceof E.array?n:w.iu.createAndFillArray(a,A,E);return{__array:void 0,binaryEncoding:void 0,isDefined:!0,rowCount:a,str:o,int:A,float:A,valueKind:p,areValuesEqual:(E,e)=>n[E]===n[e],toStringArray:E=>w.iu.createAndFillArray(a,o,E),toIntArray:s,toFloatArray:s}}u.ofNumbers=k;function S(n){const{data:a,indices:o,count:A}=n,p=i=>{const y=a.substring(o[2*i],o[2*i+1]);return y==="."||y==="?"?"":y},s=i=>(0,I.H9)(a,o[2*i],o[2*i+1])||0,E=i=>(0,I.sS)(a,o[2*i],o[2*i+1])||0;return{__array:void 0,binaryEncoding:void 0,isDefined:!0,rowCount:A,str:p,int:s,float:E,valueKind:i=>{const y=o[2*i],b=o[2*i+1]-y;if(b>1)return w.VP.ValueKinds.Present;if(b===0)return w.VP.ValueKinds.NotPresent;const f=a.charCodeAt(y);return f===46?w.VP.ValueKinds.NotPresent:f===63?w.VP.ValueKinds.Unknown:w.VP.ValueKinds.Present},areValuesEqual:(0,t.k5)(n),toStringArray:i=>w.iu.createAndFillArray(A,p,i),toIntArray:i=>w.iu.createAndFillArray(A,s,i),toFloatArray:i=>w.iu.createAndFillArray(A,E,i)}}u.ofTokens=S;function M(n){const{rowCount:a,valueKind:o,areValuesEqual:A,isDefined:p}=n;let s,E,e;switch(n.schema.valueType){case"float":case"int":s=y=>""+n.value(y),E=n.value,e=n.value;break;case"str":s=n.value,E=y=>{const b=n.value(y);return(0,I.H9)(b,0,b.length)||0},e=y=>{const b=n.value(y);return(0,I.sS)(b,0,b.length)||0};break;case"list":const{separator:i}=n.schema;s=y=>n.value(y).join(i),E=y=>NaN,e=y=>NaN;break;default:throw new Error(`unsupported valueType '${n.schema.valueType}'`)}return{__array:void 0,binaryEncoding:void 0,isDefined:p,rowCount:a,str:s,int:E,float:e,valueKind:o,areValuesEqual:A,toStringArray:i=>w.iu.createAndFillArray(a,s,i),toIntArray:i=>w.iu.createAndFillArray(a,E,i),toFloatArray:i=>w.iu.createAndFillArray(a,e,i)}}u.ofColumn=M;function P(n,a){return M(w.VP.Undefined(n,a))}u.ofUndefined=P})(c||(c={}));function T(u,x,h,k){const S=h?0:1;switch(x){case 1:return k==="brackets"?M=>`${u}[${M+S}]`:M=>`${u}_${M+S}`;case 2:return k==="brackets"?(M,P)=>`${u}[${M+S}][${P+S}]`:(M,P)=>`${u}_${M+S}${P+S}`;case 3:return k==="brackets"?(M,P,n)=>`${u}[${M+S}][${P+S}][${n+S}]`:(M,P,n)=>`${u}_${M+S}${P+S}${n+S}`;default:throw new Error("Tensors with rank > 3 or rank 0 are currently not supported.")}}function m(u,x,h,k){const S=x.create();if(x.rank===1){const M=x.dimensions[0];for(let P=0;P<M;P++){const n=u.getField(k(P));x.set(S,P,n?n.float(h):0)}}else if(x.rank===2){const M=x.dimensions[0],P=x.dimensions[1];for(let n=0;n<M;n++)for(let a=0;a<P;a++){const o=u.getField(k(n,a));x.set(S,n,a,o?o.float(h):0)}}else if(x.rank===3){const M=x.dimensions[0],P=x.dimensions[1],n=x.dimensions[2];for(let a=0;a<M;a++)for(let o=0;o<P;o++)for(let A=0;A<n;A++){const p=u.getField(k(a,o,A));x.set(S,a,o,A,p?p.float(h):0)}}else throw new Error("Tensors with rank > 3 or rank 0 are currently not supported.");return S}function l(u){let x=0,h=!1,k=0;for(let S=0,M=u.rowCount;S<M;S++){if(u.valueKind(S)!==Column.ValueKinds.Present){k++;continue}const n=getNumberType(u.str(S));if(n!==NumberTypes.Int)if(n===NumberTypes.Float)x++;else{h=!0;break}}return h||k===u.rowCount?Column.Schema.str:x>0?Column.Schema.float:Column.Schema.int}}),58977:((dt,nt,N)=>{N.d(nt,{r:()=>u});var w=N(62633),I=w.VP.Schema;const t=I.str,r=I.int,d=I.float,L=I.coord,_=I.Aliased,c=I.Matrix,T=I.Vector,m=I.lstr,l=I.List,u={atom_site:{auth_asym_id:t,auth_atom_id:t,auth_comp_id:t,auth_seq_id:r,B_iso_or_equiv:d,Cartn_x:L,Cartn_y:L,Cartn_z:L,group_PDB:_(t),id:r,label_alt_id:t,label_asym_id:t,label_atom_id:t,label_comp_id:t,label_entity_id:t,label_seq_id:r,occupancy:d,type_symbol:t,pdbx_PDB_ins_code:t,pdbx_PDB_model_num:r,pdbx_formal_charge:r,pdbx_label_index:r,pdbx_sifts_xref_db_name:t,pdbx_sifts_xref_db_acc:t,pdbx_sifts_xref_db_num:t,pdbx_sifts_xref_db_res:t,ihm_model_id:r},atom_site_anisotrop:{id:r,type_symbol:t,U:c(3,3),U_esd:c(3,3),pdbx_auth_seq_id:r,pdbx_auth_asym_id:t,pdbx_auth_atom_id:t,pdbx_auth_comp_id:t,pdbx_label_seq_id:r,pdbx_label_alt_id:t,pdbx_label_asym_id:t,pdbx_label_atom_id:t,pdbx_label_comp_id:t,pdbx_PDB_ins_code:t},atom_sites:{entry_id:t,fract_transf_matrix:c(3,3),fract_transf_vector:T(3)},audit_author:{name:t,pdbx_ordinal:r,identifier_ORCID:t},audit_conform:{dict_location:t,dict_name:t,dict_version:t},cell:{angle_alpha:d,angle_beta:d,angle_gamma:d,entry_id:t,length_a:d,length_b:d,length_c:d,Z_PDB:r,pdbx_unique_axis:t},chem_comp:{formula:t,formula_weight:d,id:t,mon_nstd_flag:_(m),name:t,type:_(m),pdbx_synonyms:l(";",x=>x)},chem_comp_bond:{atom_id_1:t,atom_id_2:t,comp_id:t,value_order:_(m),pdbx_ordinal:r,pdbx_stereo_config:_(m),pdbx_aromatic_flag:_(m)},citation:{book_publisher:t,country:t,id:t,journal_abbrev:t,journal_id_ASTM:t,journal_id_CSD:t,journal_id_ISSN:t,journal_volume:t,page_first:t,page_last:t,title:t,year:r,pdbx_database_id_DOI:t,pdbx_database_id_PubMed:r},citation_author:{citation_id:t,name:t,ordinal:r},database_2:{database_id:_(m),database_code:t},entity:{details:t,formula_weight:d,id:t,src_method:_(m),type:_(m),pdbx_description:l(",",x=>x),pdbx_number_of_molecules:r,pdbx_parent_entity_id:t,pdbx_mutation:t,pdbx_fragment:t,pdbx_ec:l(",",x=>x)},entity_poly:{entity_id:t,nstd_linkage:_(m),nstd_monomer:_(m),type:_(t),pdbx_strand_id:l(",",x=>x),pdbx_seq_one_letter_code:t,pdbx_seq_one_letter_code_can:t,pdbx_target_identifier:t},entity_poly_seq:{entity_id:t,hetero:_(m),mon_id:t,num:r},entry:{id:t},exptl:{entry_id:t,method:_(t)},software:{classification:t,date:t,description:t,name:t,type:_(m),version:t,pdbx_ordinal:r},struct:{entry_id:t,title:t,pdbx_structure_determination_methodology:_(t),pdbx_descriptor:t},struct_asym:{details:t,entity_id:t,id:t,pdbx_modified:t,pdbx_blank_PDB_chainid_flag:_(t)},struct_conf:{beg_label_asym_id:t,beg_label_comp_id:t,beg_label_seq_id:r,beg_auth_asym_id:t,beg_auth_comp_id:t,beg_auth_seq_id:r,conf_type_id:_(m),details:t,end_label_asym_id:t,end_label_comp_id:t,end_label_seq_id:r,end_auth_asym_id:t,end_auth_comp_id:t,end_auth_seq_id:r,id:t,pdbx_beg_PDB_ins_code:t,pdbx_end_PDB_ins_code:t,pdbx_PDB_helix_class:t,pdbx_PDB_helix_length:r,pdbx_PDB_helix_id:t},struct_conn:{conn_type_id:_(m),details:t,id:t,ptnr1_label_asym_id:t,ptnr1_label_atom_id:t,ptnr1_label_comp_id:t,ptnr1_label_seq_id:r,ptnr1_auth_asym_id:t,ptnr1_auth_comp_id:t,ptnr1_auth_seq_id:r,ptnr1_symmetry:t,ptnr2_label_asym_id:t,ptnr2_label_atom_id:t,ptnr2_label_comp_id:t,ptnr2_label_seq_id:r,ptnr2_auth_asym_id:t,ptnr2_auth_comp_id:t,ptnr2_auth_seq_id:r,ptnr2_symmetry:t,pdbx_ptnr1_PDB_ins_code:t,pdbx_ptnr1_label_alt_id:t,pdbx_ptnr1_standard_comp_id:t,pdbx_ptnr2_PDB_ins_code:t,pdbx_ptnr2_label_alt_id:t,pdbx_ptnr3_PDB_ins_code:t,pdbx_ptnr3_label_alt_id:t,pdbx_ptnr3_label_asym_id:t,pdbx_ptnr3_label_atom_id:t,pdbx_ptnr3_label_comp_id:t,pdbx_ptnr3_label_seq_id:r,pdbx_PDB_id:t,pdbx_dist_value:d,pdbx_value_order:_(m)},struct_conn_type:{criteria:t,id:_(m),reference:t},struct_keywords:{entry_id:t,text:l(",",x=>x),pdbx_keywords:t},struct_mon_prot_cis:{label_alt_id:t,label_asym_id:t,label_comp_id:t,label_seq_id:r,auth_asym_id:t,auth_comp_id:t,auth_seq_id:r,pdbx_auth_asym_id_2:t,pdbx_auth_comp_id_2:t,pdbx_auth_seq_id_2:r,pdbx_label_asym_id_2:t,pdbx_label_comp_id_2:t,pdbx_label_seq_id_2:r,pdbx_PDB_ins_code:t,pdbx_PDB_ins_code_2:t,pdbx_PDB_model_num:r,pdbx_omega_angle:t,pdbx_id:t,pdbx_auth_ins_code:t,pdbx_auth_ins_code_2:t},struct_ncs_oper:{code:_(t),details:t,id:r,matrix:c(3,3),vector:T(3)},struct_sheet_range:{beg_label_asym_id:t,beg_label_comp_id:t,beg_label_seq_id:r,end_label_asym_id:t,end_label_comp_id:t,end_label_seq_id:r,beg_auth_asym_id:t,beg_auth_comp_id:t,beg_auth_seq_id:r,end_auth_asym_id:t,end_auth_comp_id:t,end_auth_seq_id:r,id:t,sheet_id:t,pdbx_beg_PDB_ins_code:t,pdbx_end_PDB_ins_code:t},struct_site:{details:t,id:t,pdbx_num_residues:r,pdbx_evidence_code:t,pdbx_auth_asym_id:t,pdbx_auth_comp_id:t,pdbx_auth_seq_id:r,pdbx_auth_ins_code:t},struct_site_gen:{details:t,id:t,label_alt_id:t,label_asym_id:t,label_atom_id:t,label_comp_id:t,label_seq_id:r,auth_asym_id:t,auth_atom_id:t,auth_comp_id:t,auth_seq_id:r,site_id:t,symmetry:t,pdbx_auth_ins_code:t,pdbx_num_res:r},struct_site_keywords:{site_id:t,text:t},symmetry:{entry_id:t,cell_setting:_(m),Int_Tables_number:r,space_group_name_Hall:t,"space_group_name_H-M":t},pdbx_database_status:{status_code:_(t),status_code_sf:_(t),status_code_mr:_(t),entry_id:t,recvd_initial_deposition_date:t,SG_entry:_(m),deposit_site:_(t),process_site:_(t),status_code_cs:_(t),methods_development_category:_(t),pdb_format_compatible:_(m)},pdbx_nonpoly_scheme:{asym_id:t,entity_id:t,mon_id:t,pdb_strand_id:t,ndb_seq_num:t,pdb_seq_num:t,auth_seq_num:t,pdb_mon_id:t,auth_mon_id:t,pdb_ins_code:t},pdbx_database_related:{db_name:_(t),details:t,db_id:t,content_type:_(t)},pdbx_entity_nonpoly:{entity_id:t,comp_id:t,name:t},pdbx_chem_comp_synonyms:{name:t,comp_id:t,provenance:_(t)},pdbx_chem_comp_identifier:{comp_id:t,identifier:t,type:_(t),program:t,program_version:t},pdbx_unobs_or_zero_occ_residues:{id:r,polymer_flag:_(m),occupancy_flag:_(r),PDB_model_num:r,auth_asym_id:t,auth_comp_id:t,auth_seq_id:r,PDB_ins_code:t,label_asym_id:t,label_comp_id:t,label_seq_id:r},pdbx_struct_mod_residue:{id:r,auth_asym_id:t,auth_comp_id:t,auth_seq_id:r,PDB_ins_code:t,label_asym_id:t,label_comp_id:t,label_seq_id:r,parent_comp_id:t,details:t},pdbx_struct_oper_list:{id:t,type:_(t),name:t,symmetry_operation:t,matrix:c(3,3),vector:T(3)},pdbx_struct_assembly:{method_details:t,oligomeric_details:t,oligomeric_count:r,details:t,id:t},pdbx_struct_assembly_gen:{asym_id_list:l(",",x=>x),assembly_id:t,oper_expression:t},pdbx_reference_entity_list:{prd_id:t,ref_entity_id:t,type:_(m),details:t,component_id:r},pdbx_reference_entity_link:{link_id:r,prd_id:t,details:t,ref_entity_id_1:t,ref_entity_id_2:t,entity_seq_num_1:r,entity_seq_num_2:r,comp_id_1:t,comp_id_2:t,atom_id_1:t,atom_id_2:t,value_order:_(m),component_1:r,component_2:r,link_class:_(t)},pdbx_reference_entity_poly_link:{link_id:r,prd_id:t,ref_entity_id:t,component_id:r,entity_seq_num_1:r,entity_seq_num_2:r,comp_id_1:t,comp_id_2:t,atom_id_1:t,atom_id_2:t,value_order:_(m)},pdbx_molecule:{prd_id:t,instance_id:r,asym_id:t},pdbx_molecule_features:{prd_id:t,class:_(m),type:_(m),name:t,details:t},entity_src_nat:{entity_id:t,pdbx_organism_scientific:t,pdbx_plasmid_name:t,pdbx_src_id:r,pdbx_beg_seq_num:r,pdbx_end_seq_num:r},entity_src_gen:{entity_id:t,pdbx_gene_src_gene:l(",",x=>x),pdbx_gene_src_scientific_name:t,plasmid_name:t,pdbx_src_id:r,pdbx_beg_seq_num:r,pdbx_end_seq_num:r},pdbx_entity_src_syn:{organism_scientific:t,entity_id:t,pdbx_src_id:r,pdbx_beg_seq_num:r,pdbx_end_seq_num:r},pdbx_entity_branch_descriptor:{entity_id:t,descriptor:t,type:_(m),program:t,program_version:t,ordinal:r},pdbx_entity_instance_feature:{details:t,feature_type:_(t),auth_asym_id:t,asym_id:t,auth_seq_num:t,seq_num:r,comp_id:t,auth_comp_id:t,ordinal:r},pdbx_entity_branch_list:{entity_id:t,hetero:_(m),comp_id:t,num:r},pdbx_entity_branch_link:{link_id:r,details:t,entity_id:t,entity_branch_list_num_1:r,entity_branch_list_num_2:r,comp_id_1:t,comp_id_2:t,atom_id_1:t,leaving_atom_id_1:t,atom_stereo_config_1:_(m),atom_id_2:t,leaving_atom_id_2:t,atom_stereo_config_2:_(m),value_order:_(m)},pdbx_entity_branch:{entity_id:t,type:_(t)},pdbx_branch_scheme:{entity_id:t,hetero:_(m),asym_id:t,mon_id:t,num:r,pdb_asym_id:t,pdb_seq_num:t,pdb_mon_id:t,auth_asym_id:t,auth_seq_num:t,auth_mon_id:t},pdbx_chem_comp_related:{comp_id:t,related_comp_id:t,relationship_type:_(t),details:t},ihm_starting_model_details:{starting_model_id:t,entity_id:t,entity_description:t,asym_id:t,entity_poly_segment_id:r,starting_model_source:_(t),starting_model_auth_asym_id:t,starting_model_sequence_offset:r,dataset_list_id:r},ihm_starting_comparative_models:{id:r,starting_model_id:t,starting_model_auth_asym_id:t,starting_model_seq_id_begin:r,starting_model_seq_id_end:r,template_auth_asym_id:t,template_seq_id_begin:r,template_seq_id_end:r,template_sequence_identity:d,template_sequence_identity_denominator:_(r),template_dataset_list_id:r,alignment_file_id:r},ihm_starting_model_seq_dif:{id:r,entity_id:t,asym_id:t,seq_id:r,comp_id:t,starting_model_id:t,db_asym_id:t,db_seq_id:r,db_comp_id:t,details:t},ihm_model_representation:{id:r,name:t,details:t},ihm_model_representation_details:{id:r,representation_id:r,entity_poly_segment_id:r,entity_id:t,entity_description:t,entity_asym_id:t,model_object_primitive:_(t),starting_model_id:t,model_mode:_(t),model_granularity:_(t),model_object_count:r},ihm_struct_assembly_details:{id:r,assembly_id:r,parent_assembly_id:r,entity_description:t,entity_id:t,asym_id:t,entity_poly_segment_id:r},ihm_struct_assembly:{id:r,name:t,description:t},ihm_modeling_protocol:{id:r,num_steps:r,protocol_name:t},ihm_modeling_protocol_details:{id:r,protocol_id:r,step_id:r,struct_assembly_id:r,dataset_group_id:r,struct_assembly_description:t,step_name:t,step_method:t,num_models_begin:r,num_models_end:r,multi_scale_flag:_(m),multi_state_flag:_(m),ordered_flag:_(m),script_file_id:r,software_id:r},ihm_multi_state_modeling:{state_id:r,state_group_id:r,population_fraction:d,population_fraction_sd:d,state_type:t,state_name:t,experiment_type:_(t),details:t},ihm_modeling_post_process:{id:r,protocol_id:r,analysis_id:r,step_id:r,type:_(t),feature:_(t),num_models_begin:r,num_models_end:r},ihm_ensemble_info:{ensemble_id:r,ensemble_name:t,post_process_id:r,model_group_id:r,ensemble_clustering_method:_(t),ensemble_clustering_feature:_(t),num_ensemble_models:r,num_ensemble_models_deposited:r,ensemble_precision_value:d,ensemble_file_id:r},ihm_model_list:{model_id:r,model_name:t,assembly_id:r,protocol_id:r,representation_id:r},ihm_model_group:{id:r,name:t,details:t},ihm_model_group_link:{model_id:r,group_id:r},ihm_model_representative:{id:r,model_group_id:r,model_id:r,selection_criteria:_(t)},ihm_dataset_list:{id:r,data_type:_(t),database_hosted:_(m)},ihm_dataset_group:{id:r,name:t,application:_(t),details:t},ihm_dataset_group_link:{dataset_list_id:r,group_id:r},ihm_related_datasets:{dataset_list_id_derived:r,dataset_list_id_primary:r},ihm_dataset_related_db_reference:{id:r,dataset_list_id:r,db_name:_(t),accession_code:t,version:t,details:t},ihm_external_reference_info:{reference_id:r,reference_provider:t,reference_type:_(t),reference:t,refers_to:_(t),associated_url:t},ihm_external_files:{id:r,reference_id:r,file_path:t,content_type:_(t),file_size_bytes:d,details:t},ihm_dataset_external_reference:{id:r,dataset_list_id:r,file_id:r},ihm_localization_density_files:{id:r,file_id:r,ensemble_id:r,entity_id:t,entity_poly_segment_id:r,asym_id:t},ihm_predicted_contact_restraint:{id:r,group_id:r,entity_id_1:t,entity_id_2:t,asym_id_1:t,asym_id_2:t,comp_id_1:t,comp_id_2:t,seq_id_1:r,seq_id_2:r,rep_atom_1:_(t),rep_atom_2:_(t),distance_lower_limit:d,distance_upper_limit:d,probability:d,restraint_type:_(t),model_granularity:_(t),dataset_list_id:r,software_id:r},ihm_cross_link_list:{id:r,group_id:r,entity_description_1:t,entity_description_2:t,entity_id_1:t,entity_id_2:t,comp_id_1:t,comp_id_2:t,seq_id_1:r,seq_id_2:r,linker_type:_(t),dataset_list_id:r},ihm_cross_link_restraint:{id:r,group_id:r,entity_id_1:t,entity_id_2:t,asym_id_1:t,asym_id_2:t,comp_id_1:t,comp_id_2:t,seq_id_1:r,seq_id_2:r,atom_id_1:t,atom_id_2:t,restraint_type:_(t),conditional_crosslink_flag:_(t),model_granularity:_(t),distance_threshold:d,psi:d,sigma_1:d,sigma_2:d},ihm_cross_link_result_parameters:{id:r,restraint_id:r,model_id:r,psi:d,sigma_1:d,sigma_2:d},ihm_2dem_class_average_restraint:{id:r,dataset_list_id:r,number_raw_micrographs:r,pixel_size_width:d,pixel_size_height:d,image_resolution:d,image_segment_flag:_(m),number_of_projections:r,struct_assembly_id:r,details:t},ihm_2dem_class_average_fitting:{id:r,restraint_id:r,model_id:r,cross_correlation_coefficient:d,rot_matrix:c(3,3),tr_vector:T(3)},ihm_3dem_restraint:{id:r,dataset_list_id:r,model_id:r,struct_assembly_id:r,fitting_method:t,number_of_gaussians:r,cross_correlation_coefficient:d},ihm_sas_restraint:{id:r,dataset_list_id:r,model_id:r,struct_assembly_id:r,profile_segment_flag:_(m),fitting_atom_type:t,fitting_method:t,fitting_state:_(t),radius_of_gyration:d,chi_value:d,details:t},ihm_starting_model_coord:{ordinal_id:r,starting_model_id:t,group_PDB:_(t),id:r,type_symbol:t,entity_id:t,atom_id:t,comp_id:t,seq_id:r,asym_id:t,Cartn_x:d,Cartn_y:d,Cartn_z:d,B_iso_or_equiv:d},ihm_sphere_obj_site:{id:r,entity_id:t,seq_id_begin:r,seq_id_end:r,asym_id:t,Cartn_x:d,Cartn_y:d,Cartn_z:d,object_radius:d,rmsf:d,model_id:r},ihm_gaussian_obj_site:{id:r,entity_id:t,seq_id_begin:r,seq_id_end:r,asym_id:t,mean_Cartn_x:d,mean_Cartn_y:d,mean_Cartn_z:d,weight:d,covariance_matrix:c(3,3),model_id:r},ihm_gaussian_obj_ensemble:{id:r,entity_id:t,seq_id_begin:r,seq_id_end:r,asym_id:t,mean_Cartn_x:d,mean_Cartn_y:d,mean_Cartn_z:d,weight:d,covariance_matrix:c(3,3),ensemble_id:r},ihm_feature_list:{feature_id:r,feature_type:_(t),entity_type:_(t)},ihm_poly_residue_feature:{ordinal_id:r,feature_id:r,entity_id:t,asym_id:t,comp_id_begin:t,comp_id_end:t,seq_id_begin:r,seq_id_end:r},ihm_derived_distance_restraint:{id:r,group_id:r,feature_id_1:r,feature_id_2:r,group_conditionality:_(t),random_exclusion_fraction:d,distance_upper_limit:d,restraint_type:_(t),dataset_list_id:r},ma_model_list:{ordinal_id:r,model_id:r,model_group_id:r,model_name:t,model_group_name:t,model_type:_(t),data_id:r},ma_target_entity:{entity_id:t,data_id:r,origin:_(t)},ma_target_entity_instance:{asym_id:t,entity_id:t,details:t},ma_target_ref_db_details:{target_entity_id:t,db_name:_(t),db_code:t,db_accession:t,seq_db_isoform:t,seq_db_align_begin:t,seq_db_align_end:t,ncbi_taxonomy_id:t,organism_scientific:t},ma_data:{id:r,content_type:_(t),content_type_other_details:t,name:t},ma_software_group:{ordinal_id:r,group_id:r,software_id:r},ma_qa_metric:{id:r,name:t,type:_(t),mode:_(t),software_group_id:r},ma_qa_metric_global:{ordinal_id:r,model_id:r,metric_id:r,metric_value:d},ma_qa_metric_local:{ordinal_id:r,model_id:r,label_asym_id:t,label_seq_id:r,label_comp_id:t,metric_id:r,metric_value:d},ma_qa_metric_local_pairwise:{ordinal_id:r,model_id:r,label_asym_id_1:t,label_seq_id_1:r,label_comp_id_1:t,label_asym_id_2:t,label_seq_id_2:r,label_comp_id_2:t,metric_id:r,metric_value:d}}}),59505:((dt,nt,N)=>{N.d(nt,{V:()=>l});var w=N(76829),I=N(13239),t=N(74597);function r(u,x){for(let h=0,k=x.length;h<k;++h)u[h]=x.charCodeAt(h)}function d(u,x,h){let k="";for(let S=x;S<h;S++)k+=String.fromCharCode(u[S]);return k}function L(u){return u.replace(/\s+$/,"").replace(/\0/g,"").trim()}function _(u,x){const h=u[8],k=u[9];if(h===68&&k===65)return!0;if(h===17&&k===17)return!1;const S=new DataView(u.buffer,u.byteOffset),M=S.getInt32(4,!0),P=S.getInt32(4,!1),n=x/4|0,a=M>=21&&M<=n,o=P>=21&&P<=n;return a&&!o?!0:!(o&&!a)}function c(u){var x;const h=u.trim().split(/\s+/),k=parseInt(h[0],10)||1,S=parseInt(h[3],10)||1,M=u.indexOf("'"),P=u.lastIndexOf("'"),n=M>=0&&P>M?u.slice(M+1,P):(x=h[4])!==null&&x!==void 0?x:"P 1";return{nsym:k,spgno:S,spgname:n}}function T(u,x){var h;const k=u.trim().split(/\s+/),S=k.length,M=parseInt(k[S-1],10)||0,P=parseFloat(k[S-2]),n=parseFloat(k[S-3]),a=(h=k[S-4])!==null&&h!==void 0?h:"R",o=k.slice(0,S-4).join(" ");return{label:L(o),type:a,min:n,max:P,datasetId:M,index:x}}function m(u){var x,h,k,S,M,P;const n=u.trim().split(/\s+/).map(Number);return[(x=n[0])!==null&&x!==void 0?x:0,(h=n[1])!==null&&h!==void 0?h:0,(k=n[2])!==null&&k!==void 0?k:0,(S=n[3])!==null&&S!==void 0?S:90,(M=n[4])!==null&&M!==void 0?M:90,(P=n[5])!==null&&P!==void 0?P:90]}function l(u,x){return w.YZ.create("Parse MTZ",async h=>{var k;try{if(u.length<80)return I.H.error("MTZ file too small to be valid.");if(d(u,0,4).slice(0,3)!=="MTZ")return I.H.error("Not an MTZ file: magic bytes mismatch.");const M=_(u,u.length),P=new DataView(u.buffer,u.byteOffset),n=J=>P.getInt32(J,M),a=J=>P.getFloat32(J,M),o=n(4),A=(o-1)*4;if(A<=0||A>=u.length)return I.H.error(`MTZ header position out of range: word ${o}`);await h.update({message:"Reading MTZ header..."});let p="",s=0,E=0,e=0,i="",y=[1,1,1,90,90,90],b=1,f="P 1",D=1,V=NaN;const O=[],j=[],K=[],H=new Map;let F=A;for(;F+80<=u.length;){const J=d(u,F,F+80);F+=80;const it=J.indexOf(" "),C=(it>=0?J.slice(0,it):J).trim(),U=it>=0?J.slice(it+1):"";if(C==="END")break;switch(C){case"VERS":p=L(U);break;case"TITLE":case"TITL":i=L(U);break;case"NCOL":{const W=U.trim().split(/\s+/);s=parseInt(W[0],10)||0,E=parseInt(W[1],10)||0,e=parseInt(W[2],10)||0;break}case"CELL":y=m(U);break;case"SYMINF":case"SYMI":{const W=c(U);D=W.nsym,b=W.spgno,f=W.spgname;break}case"SYMM":O.push(L(U));break;case"COLUMN":case"COL":{const W=T(U,j.length);j.push(W);break}case"VALM":{const W=parseFloat(U.trim());V=isNaN(W)?NaN:W;break}case"PROJECT":case"PROJ":{const W=U.trim().split(/\s+/),v=parseInt(W[0],10)||0;H.has(v)||H.set(v,{id:v,project:"",crystal:"",name:""}),H.get(v).project=W.slice(1).join(" ");break}case"CRYSTAL":case"CRYS":{const W=U.trim().split(/\s+/),v=parseInt(W[0],10)||0;H.has(v)||H.set(v,{id:v,project:"",crystal:"",name:""}),H.get(v).crystal=W.slice(1).join(" ");break}case"DATASET":case"DATA":{const W=U.trim().split(/\s+/),v=parseInt(W[0],10)||0;H.has(v)||H.set(v,{id:v,project:"",crystal:"",name:""}),H.get(v).name=W.slice(1).join(" ");break}case"DCELL":case"DCEL":{const W=U.trim().split(/\s+/),v=parseInt(W[0],10)||0;H.has(v)||H.set(v,{id:v,project:"",crystal:"",name:""}),H.get(v).cell=m(W.slice(1).join(" "));break}case"DWAVEL":case"DWAV":{const W=U.trim().split(/\s+/),v=parseInt(W[0],10)||0;H.has(v)||H.set(v,{id:v,project:"",crystal:"",name:""}),H.get(v).wavelength=parseFloat(W[1])||void 0;break}}}for(const J of H.values())K.push(J);if(K.sort((J,it)=>J.id-it.id),s===0||E===0)return I.H.error(`MTZ header did not contain valid NCOL record (nColumns=${s}, nReflections=${E}).`);await h.update({message:"Reading MTZ reflection data..."});const B=80,R=E*s,Z=B+R*4;if(Z>u.length)return I.H.error(`MTZ file truncated: expected ${Z} bytes for ${E} \xD7 ${s} reflections, got ${u.length}.`);const G=new Float32Array(R);if(M===t.N.IsNativeEndianLittle){const J=new Float32Array(u.buffer,u.byteOffset+B,R);G.set(J)}else for(let J=0;J<R;J++)G[J]=a(B+J*4);const $={version:p,title:i,nColumns:s,nReflections:E,nBatches:e,cell:y,spaceGroupNumber:b,spaceGroupName:f,nSymOps:D,symops:O,columns:j,datasets:K,missingNumber:V};return I.H.success({name:x,header:$,data:G})}catch(S){return I.H.error((k=S?.message)!==null&&k!==void 0?k:String(S))}})}}),59831:((dt,nt,N)=>{N.d(nt,{_F:()=>I,qk:()=>t,tM:()=>r});var w=N(59792);function I(d){return{data:d,position:0,length:d.length,lineNumber:1,tokenStart:0,tokenEnd:0}}(function(d){function L(s){return s.data.substring(s.tokenStart,s.tokenEnd)}d.getTokenString=L;function _(s){s.position=0,s.lineNumber=1,s.tokenStart=0,s.tokenEnd=0}d.reset=_;function c(s){const{data:E}=s;for(;s.position<s.length;)switch(E.charCodeAt(s.position)){case 10:return s.tokenEnd=s.position,++s.position,++s.lineNumber,!0;case 13:return s.tokenEnd=s.position,++s.position,++s.lineNumber,E.charCodeAt(s.position)===10&&++s.position,!0;default:++s.position;break}return s.tokenEnd=s.position,s.tokenStart!==s.tokenEnd}d.eatLine=c;function T(s){s.tokenStart=s.position}d.markStart=T;function m(s){return s.tokenStart=s.position,c(s)}d.markLine=m;function l(s){return m(s),L(s)}d.readLine=l;function u(s){m(s);const E=s.position;return p(s,s.tokenStart,s.tokenEnd),s.position=E,L(s)}d.readLineTrim=u;function x(s,E,e){let i=0;for(let y=0;y<E;y++){if(!m(s))return i;r.addUnchecked(e,s.tokenStart,s.tokenEnd),i++}return i}function h(s,E){const e=r.create(s.data,E*2);return x(s,E,e),e}d.markLines=h;function k(s,E){const e=[];for(let i=0;i<E;i++)e.push(d.readLine(s));return e}d.readLines=k;async function S(s,E,e,i=1e5){const y=r.create(s.data,E*2);let b=0;return await(0,w.y)(e,i,s,(f,D)=>{const V=Math.min(E-b,f);return x(D,V,y),b+=V,V},(f,D)=>f.update({message:"Parsing...",current:D.position,max:D.length})),y}d.readLinesAsync=S;function M(s){const E=d(s),e=r.create(E.data,Math.max(s.length/80,2));for(;m(E);)r.add(e,E.tokenStart,E.tokenEnd);return e}d.readAllLines=M;function P(s,E,e){let i=0;for(let y=0;y<E;y++){if(!m(s))return i;r.add(e,s.tokenStart,s.tokenEnd),i++}return i}async function n(s,E,e=1e5){const i=d(s),y=r.create(i.data,Math.max(s.length/80,2));return await(0,w.y)(E,e,i,(b,f)=>(P(f,b,y),f.position<f.length?b:0),(b,f)=>b.update({message:"Parsing...",current:f.position,max:f.length})),y}d.readAllLinesAsync=n;function a(s){for(;s.position<s.length;)switch(s.data.charCodeAt(s.position)){case 9:case 10:case 13:case 32:s.tokenEnd=s.position;return;default:++s.position;break}s.tokenEnd=s.position}d.eatValue=a;function o(s){let E=-1;for(;s.position<s.length;){const e=s.data.charCodeAt(s.position);switch(e){case 9:case 32:E=e,++s.position;break;case 10:E!==13&&++s.lineNumber,E=e,++s.position;break;case 13:E=e,++s.position,++s.lineNumber;break;default:return E}}return E}d.skipWhitespace=o;function A(s){let E=-1;for(;s.position<s.length;){const e=s.data.charCodeAt(s.position);switch(e){case 9:case 32:E=e,++s.position;break;default:return E}}return E}d.skipStrictWhitespace=A;function p(s,E,e){const{data:i}=s;let y=E,b=e-1,f=i.charCodeAt(y);for(;(f===9||f===32)&&y<=b;)f=i.charCodeAt(++y);for(f=i.charCodeAt(b);(f===9||f===32)&&b>=y;)f=i.charCodeAt(--b);return s.tokenStart=y,s.tokenEnd=b+1,s.position=e,s}d.trim=p})(I||(I={}));function t(d,L,_){let c=L,T=_-1,m=d.charCodeAt(c);for(;(m===9||m===32)&&c<=T;)m=d.charCodeAt(++c);for(m=d.charCodeAt(T);(m===9||m===32)&&T>=c;)m=d.charCodeAt(--T);return d.substring(c,T+1)}var r;(function(d){function L(l){const u=new Uint32Array(1.61*l.indices.length|0);u.set(l.indices),l.indices=u,l.indicesLenMinus2=u.length-2|0}function _(l,u,x){const h=l;h.offset>h.indicesLenMinus2&&L(h),h.indices[h.offset++]=u,h.indices[h.offset++]=x,l.count++}d.add=_;function c(l,u){_(l,u.tokenStart,u.tokenEnd)}d.addToken=c;function T(l,u,x){l.indices[l.offset++]=u,l.indices[l.offset++]=x,l.count++}d.addUnchecked=T;function m(l,u){return u=Math.max(10,u),{data:l,indicesLenMinus2:u-2|0,count:0,offset:0,indices:new Uint32Array(u)}}d.create=m})(r||(r={}))}),62482:((dt,nt,N)=>{N.d(nt,{G:()=>S});var w=N(76829),I=N(59831),t=N(13239),r=N(81724),d=N(62633);const _=Object.keys({NATOM:"",NTYPES:"",NBONH:"",MBONA:"",NTHETH:"",MTHETA:"",NPHIH:"",MPHIA:"",NHPARM:"",NPARM:"",NNB:"",NRES:"",NBONA:"",NTHETA:"",NPHIA:"",NUMBND:"",NUMANG:"",NPTRA:"",NATYP:"",NPHB:"",IFPERT:"",NBPER:"",NGPER:"",NDPER:"",MBPER:"",MGPER:"",MDPER:"",IFBOX:"",NMXRS:"",IFCAP:"",NUMEXTRA:"",NCOPY:""}),{readLine:c,markLine:T,trim:m}=I._F;function l(M,P){return{tokenizer:M,runtimeCtx:P}}function u(M){const{tokenizer:P}=M,n=[];for(;P.tokenEnd<P.length&&P.data.charAt(P.position)!=="%";){const a=c(P).trim();a&&n.push(a)}return n}function x(M){const{tokenizer:P}=M,n=Object.create(null);_.forEach(o=>{n[o]=0});let a=0;for(;P.tokenEnd<P.length&&P.data.charAt(P.position)!=="%";){const o=c(P),A=Math.min(a+10,32);for(let p=0;a<A;++p,++a)n[_[a]]=parseInt(o.substring(p*8,p*8+8).trim())}return n}function h(M,P,n,a){const{tokenizer:o}=M,A=I.tM.create(o.data,P*2);let p=0;for(;o.tokenEnd<o.length&&o.data.charAt(o.position)!=="%";){o.tokenStart=o.position;const s=Math.min(p+n,P);for(let E=0;p<s;++E,++p){const e=o.position;m(o,o.position,o.position+a),I.tM.addUnchecked(A,o.tokenStart,o.tokenEnd),o.position=e+a}T(o)}return A}async function k(M,P){const n=(0,I._F)(M),a=l(n,P),o=Object.create(null);let A=0;for(;n.tokenEnd<n.length;){n.position-A>1e5&&P.shouldUpdate&&(A=n.position,await P.update({current:n.position,max:n.length}));const p=c(a.tokenizer).trim();if(p.startsWith("%VERSION"))o.version=p.substring(8).trim();else if(p.startsWith("%FLAG")){const s=p.substring(5).trim();let E=c(a.tokenizer).trim();for(;E.startsWith("%COMMENT");)E=c(a.tokenizer).trim();if(!E.startsWith("%FORMAT"))throw new Error(`expected %FORMAT got "${E}"`);if(s==="TITLE"||s==="CTITLE")o.title=u(a);else if(s==="POINTERS")o.pointers=x(a);else if(s==="ATOM_NAME"){const e=h(a,o.pointers.NATOM,20,4);o.atomName=(0,r.do)(e)(d.VP.Schema.str)}else if(s==="CHARGE"){const e=h(a,o.pointers.NATOM,5,16);o.charge=(0,r.do)(e)(d.VP.Schema.float)}else if(s==="MASS"){const e=h(a,o.pointers.NATOM,5,16);o.mass=(0,r.do)(e)(d.VP.Schema.float)}else if(s==="RESIDUE_LABEL"){const e=h(a,o.pointers.NRES,20,4);o.residueLabel=(0,r.do)(e)(d.VP.Schema.str)}else if(s==="RESIDUE_POINTER"){const e=h(a,o.pointers.NRES,10,8);o.residuePointer=(0,r.do)(e)(d.VP.Schema.int)}else if(s==="BONDS_INC_HYDROGEN"){const e=h(a,o.pointers.NBONH*3,10,8);o.bondsIncHydrogen=(0,r.do)(e)(d.VP.Schema.int)}else if(s==="BONDS_WITHOUT_HYDROGEN"){const e=h(a,o.pointers.NBONA*3,10,8);o.bondsWithoutHydrogen=(0,r.do)(e)(d.VP.Schema.int)}else if(s==="RADII"){const e=h(a,o.pointers.NATOM,5,16);o.radii=(0,r.do)(e)(d.VP.Schema.float)}else for(;n.tokenEnd<n.length&&n.data.charAt(n.position)!=="%";)T(n)}}return t.H.success(o)}function S(M){return w.YZ.create("Parse PRMTOP",async P=>await k(M,P))}}),63009:((dt,nt,N)=>{N.d(nt,{H:()=>l});var w=N(35427),I=N(59831),t=N(62633),r=N(76829),d=N(13239),L=N(77525);const _=.529177210859;function c(u){const x=I._F.readLines(u,6),h=(f,D)=>{const V=+x[f].trim().split(/\s+/g)[D];return Number.isNaN(V)?0:V},k=f=>{const D=h(f+2,0),V=_;return[Math.abs(D),w.eB.create(h(f+2,1)*V,h(f+2,2)*V,h(f+2,3)*V),D]},S=x[0].trim(),M=x[1].trim(),[P,n,a]=k(0),[o,A]=k(1),[p,s]=k(2),[E,e]=k(3),i=T(u,P,_),y=[];if(a>=0){let f=h(2,4);f===0&&(f=1);for(let D=0;D<f;D++)y.push(D)}else{const f=I._F.readLine(u).trim().split(/\s+/g);for(let D=0,V=+f[0];D<V;D++)y.push(+f[D+1])}return{header:{orbitals:a<0,comment1:S,comment2:M,atomCount:P,origin:n,dim:w.eB.create(o,p,E),basisX:A,basisY:s,basisZ:e,dataSetIds:y},atoms:i}}function T(u,x,h){const k=new Int32Array(x),S=new Float64Array(x),M=new Float32Array(x),P=new Float32Array(x),n=new Float32Array(x);for(let a=0;a<x;a++){const o=I._F.readLine(u).trim().split(/\s+/g);k[a]=+o[0],S[a]=+o[1],M[a]=+o[2]*h,P[a]=+o[3]*h,n[a]=+o[4]*h}return{count:x,number:t.VP.ofArray({array:k,schema:t.VP.Schema.int}),nuclearCharge:t.VP.ofArray({array:S,schema:t.VP.Schema.float}),x:t.VP.ofArray({array:M,schema:t.VP.Schema.float}),y:t.VP.ofArray({array:P,schema:t.VP.Schema.float}),z:t.VP.ofArray({array:n,schema:t.VP.Schema.float})}}function m(u,x,h){const k=h.dim[0]*h.dim[1]*h.dim[2]*h.dataSetIds.length,S=1e4*100,M=new Float64Array(k);let P=0;return(0,r.yB)(u,S,M,(n,a)=>{const o=Math.min(k,P+n);for(let A=P;A<o;A++)I._F.skipWhitespace(x),x.tokenStart=x.position,I._F.eatValue(x),a[A]=(0,L.sS)(x.data,x.tokenStart,x.tokenEnd);return P=o,o===k?0:S},(n,a,o)=>n.update({current:Math.min(o,k),max:k}))}function l(u,x){return r.YZ.create("Parse Cube",async h=>{await h.update("Reading header...");const k=(0,I._F)(u),{header:S,atoms:M}=c(k),P=await m(h,k,S);return d.H.success({header:S,atoms:M,values:P,name:x})})}}),64739:((dt,nt,N)=>{N.d(nt,{J:()=>I});var w=N(73871);function I(c){return _({buffer:c,offset:0,dataView:new DataView(c.buffer)})}function t(c,T){const m={};for(let l=0;l<T;l++){const u=_(c);m[u]=_(c)}return m}function r(c,T){const m=new Uint8Array(T),l=c.offset;for(let u=0;u<T;u++)m[u]=c.buffer[u+l];return c.offset+=T,m}function d(c,T){const m=(0,w.ss)(c.buffer,c.offset,T);return c.offset+=T,m}function L(c,T){const m=new Array(T);for(let l=0;l<T;l++)m[l]=_(c);return m}function _(c){const T=c.buffer[c.offset];let m,l;if((T&128)===0)return c.offset++,T;if((T&240)===128)return l=T&15,c.offset++,t(c,l);if((T&240)===144)return l=T&15,c.offset++,L(c,l);if((T&224)===160)return l=T&31,c.offset++,d(c,l);if((T&224)===224)return m=c.dataView.getInt8(c.offset),c.offset++,m;switch(T){case 192:return c.offset++,null;case 194:return c.offset++,!1;case 195:return c.offset++,!0;case 196:return l=c.dataView.getUint8(c.offset+1),c.offset+=2,r(c,l);case 197:return l=c.dataView.getUint16(c.offset+1),c.offset+=3,r(c,l);case 198:return l=c.dataView.getUint32(c.offset+1),c.offset+=5,r(c,l);case 202:return m=c.dataView.getFloat32(c.offset+1),c.offset+=5,m;case 203:return m=c.dataView.getFloat64(c.offset+1),c.offset+=9,m;case 204:return m=c.buffer[c.offset+1],c.offset+=2,m;case 205:return m=c.dataView.getUint16(c.offset+1),c.offset+=3,m;case 206:return m=c.dataView.getUint32(c.offset+1),c.offset+=5,m;case 208:return m=c.dataView.getInt8(c.offset+1),c.offset+=2,m;case 209:return m=c.dataView.getInt16(c.offset+1),c.offset+=3,m;case 210:return m=c.dataView.getInt32(c.offset+1),c.offset+=5,m;case 217:return l=c.dataView.getUint8(c.offset+1),c.offset+=2,d(c,l);case 218:return l=c.dataView.getUint16(c.offset+1),c.offset+=3,d(c,l);case 219:return l=c.dataView.getUint32(c.offset+1),c.offset+=5,d(c,l);case 220:return l=c.dataView.getUint16(c.offset+1),c.offset+=3,L(c,l);case 221:return l=c.dataView.getUint32(c.offset+1),c.offset+=5,L(c,l);case 222:return l=c.dataView.getUint16(c.offset+1),c.offset+=3,t(c,l);case 223:return l=c.dataView.getUint32(c.offset+1),c.offset+=5,t(c,l)}throw new Error("Unknown type 0x"+T.toString(16))}}),65034:((dt,nt,N)=>{N.d(nt,{V:()=>E});var w=N(13239),I=N(76829);const t={char:1,uchar:1,short:2,ushort:2,int:4,uint:4,float:4,double:8,int8:1,uint8:1,int16:2,uint16:2,int32:4,uint32:4,float32:4,float64:8},r=new Set(Object.keys(t));function d(e){if(!r.has(e))throw new Error(`unknown ply type '${e}'`);return e}function L(e,i,y){const b=new Map;for(let f=0,D=i.length;f<D;++f)b.set(i[f],e[f]);return{comments:y,elementNames:i,getElement:f=>b.get(f)}}var _=N(59831),c=N(62633),T=N(81724),m=N(73871);function l(e,i,y){const b=(0,_._F)(e);return{data:e,tokenizer:b,runtimeCtx:i,format:y??"ascii",formatPreset:y!==void 0,littleEndian:y!=="binary_big_endian",binaryData:void 0,binaryOffset:0,comments:[],elementSpecs:[],elements:[]}}function u(e){const i=e.data.indexOf("end_header",e.position);if(i===-1)throw new Error("no 'end_header' record found");e.tokenStart=e.position,e.tokenEnd=i,e.position=i,_._F.eatLine(e)}function x(e){const{tokenizer:i,comments:y,elementSpecs:b}=e;u(i);const f=_._F.getTokenString(i).split(/\r?\n/);if(f[0]!=="ply")throw new Error("data not starting with 'ply'");if(!e.formatPreset){const K=f[1];if(K==="format ascii 1.0")e.format="ascii",e.littleEndian=!0;else if(K==="format binary_little_endian 1.0")e.format="binary_little_endian",e.littleEndian=!0;else if(K==="format binary_big_endian 1.0")e.format="binary_big_endian",e.littleEndian=!1;else throw new Error(`unsupported PLY format '${K}'`)}let D,V,O;function j(){if(D!==void 0&&V!==void 0&&O!==void 0){let K=!1;for(let H=0,F=O.length;H<F;++H)if(O[H].kind==="list"){K=!0;break}K&&O.length,K?b.push({kind:"list",name:D,count:V,property:O[0]}):b.push({kind:"table",name:D,count:V,properties:O})}}for(let K=2,H=f.length;K<H;++K){const F=f[K],B=F.split(" ");if(F.startsWith("comment"))y.push(F.substr(8));else if(F.startsWith("element"))j(),O=[],D=B[1],V=parseInt(B[2]);else if(F.startsWith("property")){if(O===void 0)throw new Error("properties outside of element");B[1]==="list"?O.push({kind:"list",countType:d(B[2]),dataType:d(B[3]),name:B[4]}):O.push({kind:"column",type:d(B[1]),name:B[2]})}else F.startsWith("end_header")?j():console.warn("unknown header line")}}function h(e){const{elementSpecs:i}=e;if(e.format==="ascii")for(let y=0,b=i.length;y<b;++y){const f=i[y];f.kind==="table"?a(e,f):f.kind==="list"&&o(e,f)}else for(let y=0,b=i.length;y<b;++y){const f=i[y];f.kind==="table"?P(e,f):f.kind==="list"&&n(e,f)}}function k(e){switch(e){case"char":case"uchar":case"int8":case"uint8":case"short":case"ushort":case"int16":case"uint16":case"int":case"uint":case"int32":case"uint32":return c.VP.Schema.int;case"float":case"double":case"float32":case"float64":return c.VP.Schema.float}}function S(e,i,y,b){switch(y){case"char":case"int8":return e.getInt8(i);case"uchar":case"uint8":return e.getUint8(i);case"short":case"int16":return e.getInt16(i,b);case"ushort":case"uint16":return e.getUint16(i,b);case"int":case"int32":return e.getInt32(i,b);case"uint":case"uint32":return e.getUint32(i,b);case"float":case"float32":return e.getFloat32(i,b);case"double":case"float64":return e.getFloat64(i,b)}}function M(e,i){switch(e){case"char":case"int8":return new Int8Array(i);case"uchar":case"uint8":return new Uint8Array(i);case"short":case"int16":return new Int16Array(i);case"ushort":case"uint16":return new Uint16Array(i);case"int":case"int32":return new Int32Array(i);case"uint":case"uint32":return new Uint32Array(i);case"float":case"float32":return new Float32Array(i);case"double":case"float64":return new Float64Array(i)}}function P(e,i){const{elements:y,binaryData:b,littleEndian:f}=e,{count:D,properties:V}=i,O=V.length,j=[],K=[],H=new Map,F=[];for(let R=0;R<O;R++)F.push(M(V[R].type,D));const B=new DataView(b.buffer,b.byteOffset);for(let R=0;R<D;R++)for(let Z=0;Z<O;Z++){const{type:G}=V[Z];F[Z][R]=S(B,e.binaryOffset,G,f),e.binaryOffset+=t[G]}for(let R=0;R<O;R++){const{type:Z,name:G}=V[R],$=k(Z),J=c.VP.ofArray({array:F[R],schema:$});j.push(G),K.push(Z),H.set(G,J)}y.push({kind:"table",rowCount:D,propertyNames:j,propertyTypes:K,getProperty:R=>H.get(R)})}function n(e,i){const{elements:y,binaryData:b,littleEndian:f}=e,{count:D,property:V}=i,{countType:O,dataType:j}=V,K=new DataView(b.buffer,b.byteOffset),H=[],F=new Uint32Array(D+1);for(let R=0;R<D;R++){const Z=S(K,e.binaryOffset,O,f);e.binaryOffset+=t[O],F[R+1]=F[R]+Z;for(let G=0;G<Z;G++)H.push(S(K,e.binaryOffset,j,f)),e.binaryOffset+=t[j]}const B={entries:[],count:0};y.push({kind:"list",rowCount:D,name:V.name,type:V.dataType,value:R=>{const Z=F[R],G=F[R+1];B.count=G-Z;for(let $=Z;$<G;$++)B.entries[$-Z]=H[$];return B}})}function a(e,i){const{elements:y,tokenizer:b}=e,{count:f,properties:D}=i,V=D.length,O=[],j=[],K=[],H=new Map;for(let F=0,B=V;F<B;++F){const R=_.tM.create(b.data,f*2);K.push(R)}for(let F=0,B=f;F<B;++F)for(let R=0,Z=V;R<Z;++R)_._F.skipWhitespace(b),_._F.markStart(b),_._F.eatValue(b),_.tM.addUnchecked(K[R],b.tokenStart,b.tokenEnd);for(let F=0,B=V;F<B;++F){const{type:R,name:Z}=D[F],G=(0,T.E7)(K[F],k(R));O.push(Z),j.push(R),H.set(Z,G)}y.push({kind:"table",rowCount:f,propertyNames:O,propertyTypes:j,getProperty:F=>H.get(F)})}function o(e,i){const{elements:y,tokenizer:b}=e,{count:f,property:D}=i,V=_.tM.create(b.data,f*2*3),O=new Uint32Array(f+1);let j=0;for(let F=0,B=f;F<B;++F){for(_._F.skipWhitespace(b),_._F.markStart(b);_._F.skipWhitespace(b)!==10;)++j,_._F.markStart(b),_._F.eatValue(b),_.tM.addToken(V,b);O[F+1]=j}const K={entries:[],count:0},H=(0,T.E7)(V,k(D.dataType));y.push({kind:"list",rowCount:f,name:D.name,type:D.dataType,value:F=>{const B=O[F]+1,R=H.value(B-1);for(let Z=B,G=B+R;Z<G;++Z)K.entries[Z-B]=H.value(Z);return K.count=R,K}})}async function A(e,i){let y,b,f=0,D;if(e instanceof Uint8Array){f=s(e);const B=(0,m.ss)(e,0,f),R=p(B);D=R,R!=="ascii"?(y=B,b=e):y=(0,m.uu)(e,0,e.length)}else y=e;const V=l(y,i,D);b!==void 0&&(V.binaryData=b,V.binaryOffset=f),i.update({message:"Parsing...",current:0,max:e.length}),x(V),h(V);const{elements:O,elementSpecs:j,comments:K}=V,H=j.map(B=>B.name),F=L(O,H,K);return w.H.success(F)}function p(e){const i=e.indexOf(`
`),y=i===-1?"":e.substring(i+1,e.indexOf(`
`,i+1)).replace(/\r$/,"");return y==="format binary_little_endian 1.0"?"binary_little_endian":y==="format binary_big_endian 1.0"?"binary_big_endian":"ascii"}function s(e){const i=[101,110,100,95,104,101,97,100,101,114],y=i.length;for(let b=0;b<=e.length-y;b++){if(b!==0&&e[b-1]!==10)continue;let f=!0;for(let V=0;V<y;V++)if(e[b+V]!==i[V]){f=!1;break}if(!f)continue;let D=b+y;return D<e.length&&e[D]===13&&D++,D<e.length&&e[D]===10&&D++,D}throw new Error("no 'end_header' record found")}function E(e){return I.YZ.create("Parse PLY",async i=>await A(e,i))}}),66349:((dt,nt,N)=>{N.d(nt,{T:()=>d});var w=N(13239),I=N(76829),t=N(69013);function r(L){const _=new DataView(L.buffer),c=Object.create(null),T=[];let m=0;const l=new Int32Array(L.buffer,0,23),u=l[0]!==_.getInt32(0);if(l[0]!==84){const o=L.byteLength;for(let A=0;A<o;A+=4)_.setFloat32(A,_.getFloat32(A),!0)}if(l[0]!==84)throw new Error("dcd bad format, header block start");if(String.fromCharCode(_.getUint8(4),_.getUint8(5),_.getUint8(6),_.getUint8(7))!=="CORD")throw new Error("dcd bad format, format string");let h=!1,k=!1,S=!1;if(l[22]!==0&&(h=!0,l[12]!==0&&(k=!0),l[13]===1&&(S=!0)),c.NSET=l[2],c.ISTART=l[3],c.NSAVC=l[4],c.NAMNF=l[10],h?c.DELTA=_.getFloat32(44,u):c.DELTA=_.getFloat64(44,u),l[22]!==84)throw new Error("dcd bad format, header block end");m=m+84+8;const M=_.getInt32(m,u),P=m+1;if((M-4)%80!==0)throw new Error("dcd bad format, title block start");if(c.TITLE=(0,t.$q)(L.subarray(P,M)),_.getInt32(P+M+4-1,u)!==M)throw new Error("dcd bad format, title block end");if(m=m+M+8,_.getInt32(m,u)!==4)throw new Error("dcd bad format, natom block start");if(c.NATOM=_.getInt32(m+4,u),_.getInt32(m+8,u)!==4)throw new Error("dcd bad format, natom block end");if(m=m+4+8,c.NAMNF>0)throw new Error("dcd format with fixed atoms unsupported, aborting");const n=c.NATOM,a=n*4;for(let o=0,A=c.NSET;o<A;++o){const p=Object.create(null);p.elementCount=n,k&&(m+=4,p.cell=[_.getFloat64(m,u),_.getFloat64(m+1,u),_.getFloat64(m+16,u),_.getFloat64(m+24,u),_.getFloat64(m+32,u),_.getFloat64(m+40,u)],m+=48,m+=4);for(let s=0;s<3;++s){if(_.getInt32(m,u)!==a)throw new Error(`dcd bad format, coord block start: ${o}, ${s}`);m+=4;const E=new Float32Array(L.buffer,m,n);if(s===0?p.x=E:s===1?p.y=E:p.z=E,m+=a,_.getInt32(m,u)!==a)throw new Error(`dcd bad format, coord block end: ${o}, ${s}`);m+=4}if(S){const s=_.getInt32(m,u);m+=4+s+4}T.push(p)}return{header:c,frames:T}}function d(L){return I.YZ.create("Parse DCD",async _=>{try{const c=r(L);return w.H.success(c)}catch(c){return w.H.error(c)}})}}),67454:((dt,nt,N)=>{N.d(nt,{MR:()=>c,Pd:()=>_,nN:()=>L});var w=N(62633),I=N(35427),t=N(78589),r=N(56597),d;(function(n){function a(p){return p.replace(".","_").replace(/\[/,"_").replace(/(\[|\])/g,"")}n.canonical=a;function o(p,s){return a(p)===a(s)}n.equal=o;function A(p,s,E=!1){const e=`${p}${s?`.${s}`:""}`;return E?a(e):e}n.create=A})(d||(d={}));function L(n,a,o){const A={};for(const p of a.blocks)A[p.header]=_(n,p,o);return A}function _(n,a,o){return k(n,a,o)}function c(n,a){return new h(a,n,!0)}function T(n){switch(n.valueType){case"str":return(a,o,A)=>m(n,a,a.str,a.toStringArray);case"int":return(a,o,A)=>l(n,a,a.int,a.toIntArray);case"float":return(a,o,A)=>l(n,a,a.float,a.toFloatArray);case"list":throw new Error("Use createListColumn instead.");case"tensor":throw new Error("Use createTensorColumn instead.")}}function m(n,a,o,A){return{schema:n,__array:a.__array,isDefined:a.isDefined,rowCount:a.rowCount,value:n.transform==="lowercase"?p=>o(p).toLowerCase():n.transform==="uppercase"?p=>o(p).toUpperCase():o,valueKind:a.valueKind,areValuesEqual:a.areValuesEqual,toArray:n.transform==="lowercase"?p=>Array.from(A(p)).map(s=>s.toLowerCase()):n.transform==="uppercase"?p=>Array.from(A(p)).map(s=>s.toUpperCase()):A}}function l(n,a,o,A){return{schema:n,__array:a.__array,isDefined:a.isDefined,rowCount:a.rowCount,value:o,valueKind:a.valueKind,areValuesEqual:a.areValuesEqual,toArray:A}}function u(n,a,o){const A=n.separator,p=n.itemParse,s=a.getField(o),E=s?i=>s.str(i).split(A).map(y=>p(y.trim())).filter(y=>!!y):i=>[],e=i=>w.iu.createAndFillArray(a.rowCount,E,i);return{schema:n,__array:void 0,isDefined:!!s,rowCount:a.rowCount,value:E,valueKind:s?s.valueKind:()=>w.VP.ValueKinds.NotPresent,areValuesEqual:(i,y)=>(0,t.af)(E(i),E(y)),toArray:e}}function x(n,a,o){const A=n.space,p=a.fieldNames.includes(`${o}[0]`)||a.fieldNames.includes(`${o}[0][0]`)||a.fieldNames.includes(`${o}[0][0][0]`),s=p?0:1,E=a.fieldNames.includes(`${o}_1`)||a.fieldNames.includes(`${o}_11`)||a.fieldNames.includes(`${o}_111`)?"underscore":"brackets",e=r.G(o,A.rank,p,E),i=a.getField(e(s,s,s))||w.VP.Undefined(a.rowCount,n),y=f=>r.cS(a,A,f,e),b=f=>w.iu.createAndFillArray(a.rowCount,y,f);return{schema:n,__array:void 0,isDefined:i.isDefined,rowCount:a.rowCount,value:y,valueKind:i.valueKind,areValuesEqual:(f,D)=>I.qY.areEqualExact(y(f),y(D)),toArray:b}}class h{constructor(a,o,A){this._isDefined=A;const p=Object.keys(o);this._rowCount=a.rowCount,this._columns=p,this._schema=o;const s=Object.create(null);for(const E of p)Object.defineProperty(this,E,{get:function(){if(s[E])return s[E];const e=o[E];if(e.valueType==="list")s[E]=u(e,a,E);else if(e.valueType==="tensor")s[E]=x(e,a,E);else{const i=T(e),y=a.getField(E);s[E]=y?i(y,a,E):w.VP.Undefined(a.rowCount,e)}return s[E]},enumerable:!0,configurable:!1})}}function k(n,a,o){const A=Object.create(null);for(const p of Object.keys(n))A[p]=P(p,n[p],a,o);return w.Wm.ofTables(a.header,n,A)}function S(n){const a=Object.create(null);for(const o of Object.keys(n.categories))for(const A of n.categories[o].fieldNames){const p=d.create(o,A,!0);a[p]=n.categories[o].getField(A)}return a}function M(n,a,o,A){const p=d.create(a,n),s=d.canonical(p);if(s in o)return o[s];if(A&&p in A)for(const E of A[p]){const e=d.canonical(E);if(e in o)return o[e]}}function P(n,a,o,A){let p=o.categories[n];if(A){const s=S(o),E=Object.create(null),e=[];let i=0;for(const y of Object.keys(a)){const b=M(y,n,s,A);b&&(E[y]=b,e.push(y),i=b.rowCount)}p={rowCount:i,name:n,fieldNames:[...e],getField(y){return E[y]}}}return new h(p||r.xA.empty(n),a,!!p)}}),69013:((dt,nt,N)=>{N.d(nt,{$q:()=>r,vX:()=>w,yw:()=>I});const w=new Uint16Array(new Uint8Array([18,52]).buffer)[0]===13330;function I(d,L){const _=new ArrayBuffer(d.length),c=new Uint8Array(_);for(let T=0,m=d.length;T<m;T+=L)for(let l=0;l<L;l++)c[T+L-l-1]=d[T+l];return _}const t=28672;function r(d){if(d.length>t){const L=[];for(let _=0;_<d.length;_+=t)L.push(String.fromCharCode.apply(null,d.subarray(_,_+t)));return L.join("")}else return String.fromCharCode.apply(null,d)}}),73871:((dt,nt,N)=>{N.d(nt,{VH:()=>T,rj:()=>I,ss:()=>_,uu:()=>c});var w=N(21681);function I(m,l,u){for(let x=0,h=u.length;x<h;x++){const k=u.charCodeAt(x);if(k<128){m[l++]=k>>>0&127|0;continue}if(k<2048){m[l++]=k>>>6&31|192,m[l++]=k>>>0&63|128;continue}if(k<65536){m[l++]=k>>>12&15|224,m[l++]=k>>>6&63|128,m[l++]=k>>>0&63|128;continue}if(k<1114112){m[l++]=k>>>18&7|240,m[l++]=k>>>12&63|128,m[l++]=k>>>6&63|128,m[l++]=k>>>0&63|128;continue}throw new Error("bad codepoint "+k)}}const t=(function(){const m=[];for(let l=0;l<1024;l++)m[l]=String.fromCharCode(l);return m})();function r(m){throw new Error(m)}function d(m,l,u){const x=t;let h,k=0;const S=[],M=512;for(let P=l,n=l+u;P<n;P++){const a=m[P];(a&128)===0?S[k++]=x[a]:(a&224)===192?S[k++]=x[(a&15)<<6|m[++P]&63]:(a&240)===224?S[k++]=String.fromCharCode((a&15)<<12|(m[++P]&63)<<6|(m[++P]&63)<<0):(a&248)===240?S[k++]=String.fromCharCode((a&7)<<18|(m[++P]&63)<<12|(m[++P]&63)<<6|(m[++P]&63)<<0):r("Invalid byte "+a.toString(16)),k===M&&(h=h||[],h[h.length]=S.join(""),k=0)}return h?(k>0&&(h[h.length]=S.slice(0,k).join("")),h.join("")):S.slice(0,k).join("")}const L=typeof TextDecoder<"u"?new TextDecoder:void 0;function _(m,l=0,u=m.length){if(L){const x=l||u!==m.length?m.subarray(l,l+u):m;return L.decode(x)}else return d(m,l,u)}function c(m,l=0,u=m.length){if(u<=w.Mx)return _(m,l,u);const x=w.Sn.fromUtf8Data(m,l,l+u);return x.length<=w.Mx?x.toString():x}function T(m){let l=0;for(let u=0,x=m.length;u<x;u++){const h=m.charCodeAt(u);if(h<128){l+=1;continue}if(h<2048){l+=2;continue}if(h<65536){l+=3;continue}if(h<1114112){l+=4;continue}r("bad codepoint "+h)}return l}}),74597:((dt,nt,N)=>{N.d(nt,{N:()=>I});var w=N(78589),I;(function(t){function r(m){const l=new DataView(m.buffer);return Object.assign(m.subarray(0),{readInt8:u=>l.getInt8(u),readUInt8:u=>l.getUint8(u),writeInt8:(u,x)=>l.setInt8(x,u),writeUInt8:(u,x)=>l.setUint8(x,u),readInt16LE:u=>l.getInt16(u,!0),readInt32LE:u=>l.getInt32(u,!0),readUInt16LE:u=>l.getUint16(u,!0),readUInt32LE:u=>l.getUint32(u,!0),readFloatLE:u=>l.getFloat32(u,!0),readDoubleLE:u=>l.getFloat64(u,!0),writeInt16LE:(u,x)=>l.setInt16(x,u,!0),writeInt32LE:(u,x)=>l.setInt32(x,u,!0),writeUInt16LE:(u,x)=>l.setUint16(x,u,!0),writeUInt32LE:(u,x)=>l.setUint32(x,u,!0),writeFloatLE:(u,x)=>l.setFloat32(x,u,!0),writeDoubleLE:(u,x)=>l.setFloat64(x,u,!0),readInt16BE:u=>l.getInt16(u,!1),readInt32BE:u=>l.getInt32(u,!1),readUInt16BE:u=>l.getUint16(u,!1),readUInt32BE:u=>l.getUint32(u,!1),readFloatBE:u=>l.getFloat32(u,!1),readDoubleBE:u=>l.getFloat64(u,!1),writeInt16BE:(u,x)=>l.setInt16(x,u,!1),writeInt32BE:(u,x)=>l.setInt32(x,u,!1),writeUInt16BE:(u,x)=>l.setUint16(x,u,!1),writeUInt32BE:(u,x)=>l.setUint32(x,u,!1),writeFloatBE:(u,x)=>l.setFloat32(x,u,!1),writeDoubleBE:(u,x)=>l.setFloat64(x,u,!1),copy:(u,x,h,k)=>(x=(0,w.NT)(x,0),h=(0,w.NT)(h,0),k=(0,w.NT)(k,m.length),u.set(m.subarray(h,k),x),k-h)})}t.fromUint8Array=r;function d(m){return r(new Uint8Array(m))}t.fromArrayBuffer=d;function L(m){return m}t.fromBuffer=L,t.IsNativeEndianLittle=new Uint16Array(new Uint8Array([18,52]).buffer)[0]===13330;function _(m,l,u,x,h){for(let k=0,S=u;k<S;k+=x)for(let M=0;M<x;M++)l[h+k+x-M-1]=m[h+k+M]}t.flipByteOrder=_;function c(m,l=0,u){const x=new Int16Array(m,l,u);for(let h=0,k=x.length;h<k;++h){const S=x[h];x[h]=(S&255)<<8|S>>8&255}}t.flipByteOrderInPlace2=c;function T(m,l,u,x,h){t.IsNativeEndianLittle||!u||x<=1||_(m,l,u,x,h)}t.ensureLittleEndian=T})(I||(I={}))}),77525:((dt,nt,N)=>{N.d(nt,{Al:()=>r,H9:()=>I,jj:()=>w,sS:()=>d});function w(l,u,x){for(;u<x&&l.charCodeAt(u)===32;)u++;return I(l,u,x)}function I(l,u,x){let h=u,k=0,S=1;for(l.charCodeAt(h)===45?(S=-1,++h):l.charCodeAt(h)===43&&++h;h<x;h++){const M=l.charCodeAt(h)-48;if(M>9||M<0)return S*k|0;k=10*k+M|0}return S*k}function t(l,u,x,h){return u.charCodeAt(x)===43&&x++,l*Math.pow(10,I(u,x,h))}function r(l,u,x){for(;u<x&&l.charCodeAt(u)===32;)u++;return d(l,u,x)}function d(l,u,x){let h=u,k=1,S=0,M=0,P=1;for(l.charCodeAt(h)===45?(k=-1,++h):l.charCodeAt(h)===43&&++h;h<x;){let n=l.charCodeAt(h)-48;if(n>=0&&n<10)S=S*10+n,++h;else if(n===-2){for(++h;h<x;)if(n=l.charCodeAt(h)-48,n>=0&&n<10)M=10*M+n,P=10*P,++h;else return n===53||n===21?t(k*(S+M/P),l,h+1,x):k*(S+M/P);return k*(S+M/P)}else{if(n===53||n===21)return t(k*S,l,h+1,x);break}}return k*S}var L;(function(l){l[l.Int=0]="Int",l[l.Float=1]="Float",l[l.Scientific=2]="Scientific",l[l.NaN=3]="NaN"})(L||(L={}));const _={Int:L.Int,Float:L.Float,Scientific:L.Scientific,NaN:L.NaN};function c(l,u,x){for(l.charCodeAt(u)===45&&u++;u<x;u++){const h=l.charCodeAt(u)-48;if(h>9||h<0)return!1}return!0}function T(l,u,x){return l.charCodeAt(u)===43&&u++,c(l,u,x)?L.Scientific:L.NaN}function m(l){let u=0;const x=l.length;if(l.charCodeAt(u)===45&&++u,l.charCodeAt(u)===46&&x-u===1)return L.NaN;for(;u<x;){let h=l.charCodeAt(u)-48;if(h>=0&&h<10)++u;else if(h===-2){++u;let k=!1;for(;u<x;)if(h=l.charCodeAt(u)-48,h>=0&&h<10)k=!0,++u;else return h===53||h===21?T(l,u+1,x):L.NaN;return k?L.Float:L.Int}else{if(h===53||h===21)return u===0||u===1&&l.charCodeAt(0)===45?L.NaN:T(l,u+1,x);break}}return u===x?L.Int:L.NaN}}),78091:((dt,nt,N)=>{N.d(nt,{c:()=>it});var w=N(62633),I=N(78071),t=N(91538),r=N(85022),d=N(23144),L;(function(C){let U;(function(tt){tt[tt.Str=0]="Str",tt[tt.Int=1]="Int",tt[tt.Float=2]="Float"})(U=C.Type||(C.Type={}));function W(tt,z,Q){return{name:tt,type:U.Str,value:z,valueKind:Q&&Q.valueKind,defaultFormat:Q&&Q.encoder?{encoder:Q.encoder}:void 0,shouldInclude:Q&&Q.shouldInclude}}C.str=W;function v(tt,z,Q){return{name:tt,type:U.Int,value:z,valueKind:Q&&Q.valueKind,defaultFormat:Q?{encoder:Q.encoder,typedArray:Q.typedArray}:void 0,shouldInclude:Q&&Q.shouldInclude}}C.int=v;function q(tt,z,Q){return{name:tt,type:U.Float,value:z,valueKind:Q&&Q.valueKind,defaultFormat:Q?{encoder:Q.encoder,typedArray:Q.typedArray,digitCount:typeof Q.digitCount<"u"?Q.digitCount:void 0}:void 0,shouldInclude:Q&&Q.shouldInclude}}C.float=q;function Y(tt){return v(tt,(z,Q,st)=>st+1,{typedArray:Int32Array,encoder:r.ND.by(r.ND.delta).and(r.ND.runLength).and(r.ND.integerPacking)})}C.index=Y;class et{constructor(){this.fields=[]}index(z){return this.fields.push(C.index(z)),this}str(z,Q,st){return this.fields.push(C.str(z,Q,st)),this}int(z,Q,st){return this.fields.push(C.int(z,Q,st)),this}vec(z,Q,st){for(let lt=0;lt<Q.length;lt++)this.fields.push(C.int(`${z}[${lt+1}]`,Q[lt],st));return this}float(z,Q,st){return this.fields.push(C.float(z,Q,st)),this}many(z){for(let Q=0;Q<z.length;Q++)this.fields.push(z[Q]);return this}add(z){return this.fields.push(z),this}getFields(){return this.fields}}C.Builder=et;function ct(){return new et}C.build=ct})(L||(L={}));var _;(function(C){C.Empty={fields:[],source:[]};function U(v){const q=[],Y=[],et=[],ct=[];for(let z of v.split(/[\r\n]+/)){if(z=z.trim(),z.length===0)continue;const Q=/^!/.test(z);Q&&(z=z.substr(1));const st=z.split(/\./),lt=st[1],ut=Q?lt?ct:Y:lt?et:q;ut[ut.length]=z,lt&&!q.includes(st[0])&&(q[q.length]=st[0])}const tt=et.map(z=>z.split(".")[0]);return{includeCategory(z){return Y.includes(z)?!1:q.length<=0||q.indexOf(z)!==-1},includeField(z,Q){const st=z+"."+Q;return ct.includes(st)?!1:!tt.includes(z)||et.includes(st)}}}C.filterOf=U,C.DefaultFilter={includeCategory(v){return!0},includeField(v,q){return!0}},C.DefaultFormatter={getFormat(v,q){}};function W(v,q){return q?{fields:h(v._schema),source:[{data:v,rowCount:q.length,keys:()=>t.f.Array(q)}]}:{fields:h(v._schema),source:[{data:v,rowCount:v._rowCount}]}}C.ofTable=W})(_||(_={}));var c;(function(C){function U(v,q,Y){v.startDataBlock(q);for(const et of Y._tableNames)v.writeCategory({name:et,instance:()=>_.ofTable(Y[et])})}C.writeDatabase=U;function W(v,q){for(const Y of Object.keys(q))U(v,Y,q[Y])}C.writeDatabaseCollection=W})(c||(c={}));function T(C){return(U,W)=>W[C].value(U)}function m(C){return(U,W)=>W[C].value(U).join(W[C].schema.separator)}function l(C,...U){return(W,v)=>v[C].schema.space.get(v[C].value(W),...U)}function u(C){return(U,W)=>W[C].valueKind(U)}function x(C,U){const W=[],v=L.Type.Float,q=u(C);if(U.rank===1){const Y=U.dimensions[0];for(let et=0;et<Y;et++){const ct=`${C}[${et+1}]`;W.push({name:ct,type:v,value:l(C,et),valueKind:q})}}else if(U.rank===2){const Y=U.dimensions[0],et=U.dimensions[1];for(let ct=0;ct<Y;ct++)for(let tt=0;tt<et;tt++){const z=`${C}[${ct+1}][${tt+1}]`;W.push({name:z,type:v,value:l(C,ct,tt),valueKind:q})}}else if(U.rank===3){const Y=U.dimensions[0],et=U.dimensions[1],ct=U.dimensions[2];for(let tt=0;tt<Y;tt++)for(let z=0;z<et;z++)for(let Q=0;Q<ct;Q++){const st=`${C}[${tt+1}][${z+1}][${Q+1}]`;W.push({name:st,type:v,value:l(C,tt,z,Q),valueKind:q})}}else throw new Error("Tensors with rank > 3 or rank 0 are currently not supported.");return W}function h(C){const U=[];for(const W of Object.keys(C)){const v=C[W];v.valueType==="int"?U.push({name:W,type:L.Type.Int,value:T(W),valueKind:u(W)}):v.valueType==="float"?U.push({name:W,type:L.Type.Float,value:T(W),valueKind:u(W)}):v.valueType==="str"?U.push({name:W,type:L.Type.Str,value:T(W),valueKind:u(W)}):v.valueType==="list"?U.push({name:W,type:L.Type.Str,value:m(W),valueKind:u(W)}):v.valueType==="tensor"?U.push(...x(W,v.space)):(0,d.dr)(v.valueType)}return U}var k=N(49170);function S(C){return C.defaultFormat&&typeof C.defaultFormat.digitCount<"u"?Math.max(0,Math.min(C.defaultFormat.digitCount,16)):6}function M(C){return C.fields.some(U=>!!U.shouldInclude)?C.fields.filter(U=>!U.shouldInclude||C.source.some(W=>U.shouldInclude(W.data))):C.fields}function P(C,U){const W=C.instance(U),v=W.source.filter(et=>et.rowCount>0);if(!v.length)return{instance:W,rowCount:0,source:[]};const q=v.reduce((et,ct)=>et+ct.rowCount,0),Y=v.map(et=>({data:et.data,keys:()=>et.keys?et.keys():k.fm.Range(0,et.rowCount-1),rowCount:et.rowCount}));return{instance:W,rowCount:q,source:Y}}class n{constructor(){this.builder=I.f.create(),this.encoded=!1,this.dataBlockCreated=!1,this.filter=_.DefaultFilter,this.formatter=_.DefaultFormatter,this.isBinary=!1,this.binaryEncodingProvider=void 0}setFilter(U){this.filter=U||_.DefaultFilter}isCategoryIncluded(U){return this.filter.includeCategory(U)}setFormatter(U){this.formatter=U||_.DefaultFormatter}startDataBlock(U){this.dataBlockCreated=!0,I.f.write(this.builder,`data_${(U||"").replace(/[ \n\t]/g,"").toUpperCase()}
#
`)}writeCategory(U,W,v){if(this.encoded)throw new Error("The writer contents have already been encoded, no more writing.");if(!this.dataBlockCreated)throw new Error("No data block created.");if(!v?.ignoreFilter&&!this.filter.includeCategory(U.name))return;const{instance:q,rowCount:Y,source:et}=P(U,W);Y&&(Y===1?A(U,q,et,this.builder,this.filter,this.formatter):p(U,q,et,this.builder,this.filter,this.formatter))}encode(){this.encoded=!0}writeTo(U){const W=I.f.getChunks(this.builder);for(let v=0,q=W.length;v<q;v++)U.writeString(W[v])}getSize(){return I.f.getSize(this.builder)}getData(){return I.f.getString(this.builder)}}function a(C,U,W,v,q,Y){const et=v.valueKind,ct=et?et(W,U):w.VP.ValueKinds.Present;if(ct!==w.VP.ValueKinds.Present)ct===w.VP.ValueKinds.NotPresent?y(C):b(C);else{const tt=v.value(W,U,Y),z=v.type;if(z===L.Type.Str)return s(tt)?(D(C,tt),!0):f(C,tt);z===L.Type.Int?e(C,tt):i(C,tt,q)}return!1}function o(C,U,W){const v=[];for(const q of U){const Y=W.getFormat(C,q.name);Y&&typeof Y.digitCount<"u"?v[v.length]=q.type===L.Type.Float?Math.pow(10,Math.max(0,Math.min(Y.digitCount,15))):0:v[v.length]=q.type===L.Type.Float?Math.pow(10,S(q)):0}return v}function A(C,U,W,v,q,Y){const et=M(U),ct=W[0],tt=ct.data;let z=et.reduce((ut,ot)=>q.includeField(C.name,ot.name)?Math.max(ut,ot.name.length):0,0);if(z===0)return;z+=C.name.length+6;const st=ct.keys().move(),lt=o(C.name,U.fields,Y);for(let ut=0;ut<et.length;ut++){const ot=et[ut];if(!q.includeField(C.name,ot.name))continue;I.f.writePadRight(v,`_${C.name}.${ot.name}`,z),a(v,tt,st,ot,lt[ut],0)||I.f.newline(v)}I.f.write(v,`#
`)}function p(C,U,W,v,q,Y){const et=M(U),ct=q===_.DefaultFilter?et:et.filter(st=>q.includeField(C.name,st.name)),tt=ct.length;if(tt===0)return;const z=o(C.name,ct,Y);E(v,"loop_");for(let st=0;st<tt;st++)E(v,`_${C.name}.${ct[st].name}`);let Q=0;for(let st=0;st<W.length;st++){const lt=W[st],ut=lt.data;if(lt.rowCount===0)continue;const ot=lt.keys();for(;ot.hasNext;){const bt=ot.move();let It=!1;for(let gt=0;gt<tt;gt++)It=a(v,ut,bt,ct[gt],z[gt],Q);It||I.f.newline(v),Q++}}I.f.write(v,`#
`)}function s(C){return typeof C=="string"&&C.indexOf(`
`)>=0}function E(C,U){I.f.write(C,U),I.f.newline(C)}function e(C,U){I.f.writeInteger(C,U),I.f.whitespace1(C)}function i(C,U,W){I.f.writeFloat(C,U,W),I.f.whitespace1(C)}function y(C){I.f.writeSafe(C,". ")}function b(C){I.f.writeSafe(C,"? ")}function f(C,U){if(!U)return I.f.writeSafe(C,". "),!1;const W=U.charCodeAt(0);let v=!1,q=0,Y=!1,et=!1;for(let ct=0,tt=U.length-1;ct<=tt;ct++)switch(U.charCodeAt(ct)){case 9:v=!0;break;case 10:return D(C,U),!0;case 32:v=!0;break;case 34:if(ct&&ct===tt)break;if(Y)return D(C,U),!0;et=!0,v=!0,q=0;break;case 39:if(ct&&ct===tt)break;if(et)return D(C,U),!0;Y=!0,v=!0,q=1;break}return!v&&(W===35||W===36||W===59||W===91||W===93||W===95)&&(v=!0),v?(I.f.writeSafe(C,q?'"':"'"),I.f.writeSafe(C,U),I.f.writeSafe(C,q?'" ':"' ")):(I.f.writeSafe(C,U),I.f.writeSafe(C," ")),!1}function D(C,U){I.f.writeSafe(C,`
;`+U),I.f.writeSafe(C,`
;
`)}var V=N(73871);function O(C){const U=new ArrayBuffer(j(C)),W=new DataView(U),v=new Uint8Array(U);return K(C,W,v,0),v}function j(C){const U=typeof C;if(U==="string"){const W=(0,V.VH)(C);if(W<32)return 1+W;if(W<256)return 2+W;if(W<65536)return 3+W;if(W<4294967296)return 5+W}if(C instanceof Uint8Array){const W=C.byteLength;if(W<256)return 2+W;if(W<65536)return 3+W;if(W<4294967296)return 5+W}if(U==="number"){if(Math.floor(C)!==C)return 9;if(C>=0){if(C<128)return 1;if(C<256)return 2;if(C<65536)return 3;if(C<4294967296)return 5;throw new Error("Number too big 0x"+C.toString(16))}if(C>=-32)return 1;if(C>=-128)return 2;if(C>=-32768)return 3;if(C>=-2147483648)return 5;throw new Error("Number too small -0x"+C.toString(16).substr(1))}if(U==="boolean"||C===null||C===void 0)return 1;if(U==="object"){let W,v=0;if(Array.isArray(C)){W=C.length;for(let q=0;q<W;q++)v+=j(C[q])}else{const q=Object.keys(C);W=q.length;for(let Y=0;Y<W;Y++){const et=q[Y];v+=j(et)+j(C[et])}}if(W<16)return 1+v;if(W<65536)return 3+v;if(W<4294967296)return 5+v;throw new Error("Array or object too long 0x"+W.toString(16))}throw new Error("Unknown type "+U)}function K(C,U,W,v){const q=typeof C;if(q==="string"){const Y=(0,V.VH)(C);if(Y<32)return U.setUint8(v,Y|160),(0,V.rj)(W,v+1,C),1+Y;if(Y<256)return U.setUint8(v,217),U.setUint8(v+1,Y),(0,V.rj)(W,v+2,C),2+Y;if(Y<65536)return U.setUint8(v,218),U.setUint16(v+1,Y),(0,V.rj)(W,v+3,C),3+Y;if(Y<4294967296)return U.setUint8(v,219),U.setUint32(v+1,Y),(0,V.rj)(W,v+5,C),5+Y}if(C instanceof Uint8Array){const Y=C.byteLength,et=new Uint8Array(U.buffer);if(Y<256)return U.setUint8(v,196),U.setUint8(v+1,Y),et.set(C,v+2),2+Y;if(Y<65536)return U.setUint8(v,197),U.setUint16(v+1,Y),et.set(C,v+3),3+Y;if(Y<4294967296)return U.setUint8(v,198),U.setUint32(v+1,Y),et.set(C,v+5),5+Y}if(q==="number"){if(!isFinite(C))throw new Error("Number not finite: "+C);if(Math.floor(C)!==C)return U.setUint8(v,203),U.setFloat64(v+1,C),9;if(C>=0){if(C<128)return U.setUint8(v,C),1;if(C<256)return U.setUint8(v,204),U.setUint8(v+1,C),2;if(C<65536)return U.setUint8(v,205),U.setUint16(v+1,C),3;if(C<4294967296)return U.setUint8(v,206),U.setUint32(v+1,C),5;throw new Error("Number too big 0x"+C.toString(16))}if(C>=-32)return U.setInt8(v,C),1;if(C>=-128)return U.setUint8(v,208),U.setInt8(v+1,C),2;if(C>=-32768)return U.setUint8(v,209),U.setInt16(v+1,C),3;if(C>=-2147483648)return U.setUint8(v,210),U.setInt32(v+1,C),5;throw new Error("Number too small -0x"+(-C).toString(16).substr(1))}if(C==null)return U.setUint8(v,192),1;if(q==="boolean")return U.setUint8(v,C?195:194),1;if(q==="object"){let Y,et=0;const ct=Array.isArray(C);let tt;if(ct?Y=C.length:(tt=Object.keys(C),Y=tt.length),Y<16?(U.setUint8(v,Y|(ct?144:128)),et=1):Y<65536?(U.setUint8(v,ct?220:222),U.setUint16(v+1,Y),et=3):Y<4294967296&&(U.setUint8(v,ct?221:223),U.setUint32(v+1,Y),et=5),ct)for(let z=0;z<Y;z++)et+=K(C[z],U,W,v+et);else for(let z=0,Q=tt.length;z<Q;z++){const st=tt[z];et+=K(st,U,W,v+et),et+=K(C[st],U,W,v+et)}return et}throw new Error("Unknown type "+q)}var H=N(32548);class F{setFilter(U){this.filter=U||_.DefaultFilter}isCategoryIncluded(U){return this.filter.includeCategory(U)}setFormatter(U){this.formatter=U||_.DefaultFormatter}startDataBlock(U){this.dataBlocks.push({header:(U||"").replace(/[ \n\t]/g,"").toUpperCase(),categories:[]})}writeCategory(U,W,v){if(!this.data)throw new Error("The writer contents have already been encoded, no more writing.");if(!this.dataBlocks.length)throw new Error("No data block created.");if(!v?.ignoreFilter&&!this.filter.includeCategory(U.name))return;const{instance:q,rowCount:Y,source:et}=P(U,W);if(!Y)return;const ct={name:"_"+U.name,columns:[],rowCount:Y},tt=M(q);for(const z of tt){if(!this.filter.includeField(U.name,z.name))continue;const Q=this.formatter.getFormat(U.name,z.name);ct.columns.push($(U.name,z,et,Y,Q,this.binaryEncodingProvider,this.autoClassify))}ct.columns.length&&this.dataBlocks[this.dataBlocks.length-1].categories.push(ct)}encode(){this.encodedData||(this.encodedData=O(this.data),this.data=null,this.dataBlocks=null)}writeTo(U){U.writeBinary(this.encodedData)}getData(){return this.encode(),this.encodedData}getSize(){return this.encodedData.length}constructor(U,W,v){this.autoClassify=v,this.dataBlocks=[],this.filter=_.DefaultFilter,this.formatter=_.DefaultFormatter,this.isBinary=!0,this.binaryEncodingProvider=void 0,this.binaryEncodingProvider=W,this.data={encoder:U,version:r.xv,dataBlocks:this.dataBlocks}}}function B(C,U){return U&&U.typedArray?U.typedArray:C.defaultFormat&&C.defaultFormat.typedArray?C.defaultFormat.typedArray:C.type===L.Type.Str?Array:C.type===L.Type.Int?Int32Array:Float64Array}function R(C){return C===L.Type.Str?r.ar.by(r.ND.stringArray):r.ar.by(r.ND.byteArray)}function Z(C,U,W,v){return W&&W.encoder?W.encoder:U.defaultFormat&&U.defaultFormat.encoder?U.defaultFormat.encoder:v?v.get(C,U.name):void 0}function G(C,U){return C===L.Type.Str?r.ar.by(r.ND.stringArray):C===L.Type.Int?(0,H.P)(U):(0,H.O)(U)}function $(C,U,W,v,q,Y,et){const{array:ct,allPresent:tt,mask:z}=J(U,B(U,q),v,W);let Q;U.type===L.Type.Str?Q=r.ar.by(r.ND.stringArray):Q=Z(C,U,q,Y),Q||(et?Q=G(U.type,ct):Q=R(U.type));const st=Q.encode(ct);let lt;if(!tt){const ut=r.ar.by(r.ND.runLength).and(r.ND.byteArray).encode(z);ut.data.length<z.length?lt=ut:lt=r.ar.by(r.ND.byteArray).encode(z)}return{name:U.name,data:st,mask:lt}}function J(C,U,W,v){const q=C.type===L.Type.Str,Y=new U(W),et=new Uint8Array(W),ct=C.valueKind,tt=C.value;let z=!0,Q=0;for(let st=0;st<v.length;st++){const lt=v[st].data,ut=v[st].keys();for(;ut.hasNext;){const ot=ut.move(),bt=ct?ct(ot,lt):w.VP.ValueKinds.Present;if(bt!==w.VP.ValueKinds.Present)et[Q]=bt,q&&(Y[Q]=""),z=!1;else{const It=tt(ot,lt,Q);typeof It=="string"&&!It?(et[Q]=w.VP.ValueKinds.NotPresent,z=!1):et[Q]=w.VP.ValueKinds.Present,Y[Q]=It}Q++}}return{array:Y,allPresent:z,mask:et}}var it;(function(C){C.Encoder=c,C.Category=_,C.Field=L,C.Encoding=r.ND;function U(tt){const{binary:z=!1,encoderName:Q="mol*"}=tt||{};return z?new F(Q,tt?tt.binaryEncodingPovider:void 0,tt?!!tt.binaryAutoClassifyEncoding:!1):new n}C.createEncoder=U;function W(){return C.Field.build()}C.fields=W;var v=C.Encoding;C.Encodings={deltaRLE:v.by(v.delta).and(v.runLength).and(v.integerPacking),fixedPoint2:v.by(v.fixedPoint(100)).and(v.delta).and(v.integerPacking),fixedPoint3:v.by(v.fixedPoint(1e3)).and(v.delta).and(v.integerPacking)};function q(tt,z){return{fields:tt,source:[z]}}C.categoryInstance=q;function Y(tt){return{get(z,Q){const st=tt.categories[z];if(!st)return;const lt=st.getField(Q);return lt&&lt.binaryEncoding?r.ar.fromEncoding(lt.binaryEncoding):void 0}}}C.createEncodingProviderFromCifFrame=Y;function et(tt){return{get(z,Q){for(let st=0;st<tt.length;st++){const lt=tt[st];if(lt.categoryName===z&&lt.columnName===Q)return ct(lt)}}}}C.createEncodingProviderFromJsonConfig=et;function ct(tt){const z=tt.precision;if(z!==void 0){const Q=Math.pow(10,z),st=v.by(v.fixedPoint(Q));switch(tt.encoding){case"pack":return st.and(v.integerPacking);case"rle":return st.and(v.runLength).and(v.integerPacking);case"delta":return st.and(v.delta).and(v.integerPacking);case"delta-rle":return st.and(v.delta).and(v.runLength).and(v.integerPacking)}}else switch(tt.encoding){case"pack":return v.by(v.integerPacking);case"rle":return v.by(v.runLength).and(v.integerPacking);case"delta":return v.by(v.delta).and(v.integerPacking);case"delta-rle":return v.by(v.delta).and(v.runLength).and(v.integerPacking)}throw new Error("cannot be reached")}})(it||(it={}))}),78826:((dt,nt,N)=>{N.d(nt,{RW:()=>I,SV:()=>t,tM:()=>L,ye:()=>_});var w=N(74597),I;(function(c){c.Float32="float32",c.Int8="int8",c.Int16="int16",c.Uint16="uint16"})(I||(I={}));function t(c){return c===I.Float32?4:c===I.Int16||c===I.Uint16?2:1}function r(c,T,m=0,l){return c===I.Float32?new Float32Array(T,m,l):c===I.Int16?new Int16Array(T,m,l):c===I.Uint16?new Uint16Array(T,m,l):new Int8Array(T,m,l)}function d(c,T){switch(c){case I.Float32:return new Float32Array(new ArrayBuffer(4*T));case I.Int8:return new Int8Array(new ArrayBuffer(1*T));case I.Int16:return new Int16Array(new ArrayBuffer(2*T));case I.Uint16:return new Uint16Array(new ArrayBuffer(2*T))}throw Error(`${c} is not a supported value format.`)}function L(c,T){const m=t(T),l=new ArrayBuffer(m*c),u=w.N.fromArrayBuffer(l),x=w.N.IsNativeEndianLittle?l:new ArrayBuffer(m*c);return{type:T,elementByteSize:m,readBuffer:u,valuesBuffer:new Uint8Array(x),values:r(T,x)}}async function _(c,T,m,l,u,x){return await T.readBuffer(m,c.readBuffer,l,u),c.elementByteSize>1&&(x!==void 0&&x!==w.N.IsNativeEndianLittle||!w.N.IsNativeEndianLittle)&&w.N.flipByteOrder(c.readBuffer,c.valuesBuffer,l,c.elementByteSize,u),c.values}}),79645:((dt,nt,N)=>{N.d(nt,{k3:()=>d});var w=N(58977),I=N(62633);const t={label_comp_id:w.r.atom_site.label_comp_id,label_seq_id:w.r.atom_site.label_seq_id,pdbx_PDB_ins_code:w.r.atom_site.pdbx_PDB_ins_code,label_asym_id:w.r.atom_site.label_asym_id,label_entity_id:w.r.atom_site.label_entity_id,auth_comp_id:w.r.atom_site.auth_atom_id,auth_seq_id:w.r.atom_site.auth_seq_id,auth_asym_id:w.r.atom_site.auth_asym_id},r={...w.r.chem_comp_bond,molstar_protonation_variant:I.VP.Schema.Str()},d={...w.r.chem_comp,type:I.VP.Schema.Aliased(I.VP.Schema.str)}}),81547:((dt,nt,N)=>{N.d(nt,{h:()=>P});var w=N(62633),I=N(50396),t=N(76829),r=N(13239),d=N(59831),L=N(81724);function _(n){return n.trim().endsWith("V3000")}function c(n){const a=d.tM.create(n.data,1),o=d.tM.create(n.data,1);return d._F.eatLine(n),l(n),l(n),l(n),u(n,a),u(n,o),d._F.eatLine(n),{atomCount:(0,L.do)(a)(w.VP.Schema.int).value(0),bondCount:(0,L.do)(o)(w.VP.Schema.int).value(0)}}function T(n,a){const o=d.tM.create(n.data,a*2),A=d.tM.create(n.data,a*2),p=d.tM.create(n.data,a*2),s=d.tM.create(n.data,a*2);for(let E=0;E<a;++E){d._F.markLine(n),l(n),l(n),l(n);const{position:e}=n;u(n,s),u(n,o),u(n,A),u(n,p),n.position=e}return d._F.eatLine(n),d._F.eatLine(n),{count:a,x:(0,L.do)(o)(w.VP.Schema.float),y:(0,L.do)(A)(w.VP.Schema.float),z:(0,L.do)(p)(w.VP.Schema.float),type_symbol:(0,L.do)(s)(w.VP.Schema.str),formal_charge:w.VP.ofConst(0,a,w.VP.Schema.int)}}function m(n,a){const o=d.tM.create(n.data,a*2),A=d.tM.create(n.data,a*2),p=d.tM.create(n.data,a*2);for(let s=0;s<a;++s){d._F.markLine(n),l(n),l(n),l(n);const{position:E}=n;u(n,p),u(n,o),u(n,A),n.position=E}return d._F.eatLine(n),d._F.eatLine(n),{count:a,atomIdxA:(0,L.do)(o)(w.VP.Schema.float),atomIdxB:(0,L.do)(A)(w.VP.Schema.float),order:(0,L.do)(p)(w.VP.Schema.float)}}function l(n){d._F.skipWhitespace(n),d._F.eatValue(n)}function u(n,a){const{position:o}=n;d._F.skipWhitespace(n),d._F.eatValue(n),d._F.trim(n,o,n.position),d.tM.addUnchecked(a,n.tokenStart,n.tokenEnd)}const x="$$$$";function h(n){const a=d.tM.create(n.data,32),o=d.tM.create(n.data,32);for(;n.position<n.length;){const A=d._F.readLine(n);if(A.startsWith(x))break;if(A&&A.startsWith("> ")){d.tM.add(a,n.tokenStart+2,n.tokenEnd),d._F.markLine(n);const p=n.tokenStart;let s=n.tokenEnd,E=!1;for(;n.position<n.length;){const e=d._F.readLine(n);if(!e||e.startsWith(x)||e.startsWith("> ")){d.tM.add(o,p,s),E=!0;break}s=n.tokenEnd}E||d.tM.add(o,p,s)}}return{dataHeader:(0,L.do)(a)(w.VP.Schema.str),data:(0,L.do)(o)(w.VP.Schema.str)}}function k(n){return{atomCount:+n.substr(0,3),bondCount:+n.substr(3,3)}}function S(n){const a=d._F.readLine(n).trim(),o=d._F.readLine(n).trim(),A=d._F.readLine(n).trim(),p=d._F.readLine(n),s=_(p),{atomCount:E,bondCount:e}=s?c(n):k(p);if(Number.isNaN(E)||Number.isNaN(e)){for(;n.position<n.length&&!d._F.readLine(n).startsWith(x););return}const i={atomIdx:w.VP.ofConst(0,E,w.VP.Schema.int),charge:w.VP.ofConst(0,E,w.VP.Schema.int)},y=s?T(n,E):(0,I.tj)(n,E),b=s?m(n,e):(0,I.pz)(n,e),f=s?{formalCharges:i}:(0,I.RJ)(n),D=h(n);return{molFile:{title:a,program:o,comment:A,atoms:y,bonds:b,...f},dataItems:D}}function M(n){const a=(0,d._F)(n),o=[];for(;a.position<a.length;){const A=S(a);A&&o.push(A)}return r.H.success({compounds:o})}function P(n){return t.YZ.create("Parse Sdf",async()=>M(n))}}),81724:((dt,nt,N)=>{N.d(nt,{E7:()=>r,Yb:()=>L,do:()=>t,k5:()=>d});var w=N(62633),I=N(77525);function t(_){return function(c){return r(_,c)}}function r(_,c){const{data:T,indices:m,count:l}=_,{valueType:u}=c,x=u==="str"?h=>T.substring(m[2*h],m[2*h+1]):u==="int"?h=>(0,I.H9)(T,m[2*h],m[2*h+1])||0:h=>(0,I.sS)(T,m[2*h],m[2*h+1])||0;return{schema:c,__array:void 0,isDefined:!0,rowCount:l,value:x,valueKind:h=>w.VP.ValueKinds.Present,toArray:h=>w.iu.createAndFillArray(l,x,h),areValuesEqual:d(_)}}function d(_){const{data:c,indices:T}=_;return function(m,l){const u=T[2*m],x=T[2*l],h=T[2*m+1]-u;if(h!==T[2*l+1]-x)return!1;for(let k=0;k<h;k++)if(c.charCodeAt(k+u)!==c.charCodeAt(k+x))return!1;return!0}}function L(_){const{count:c,indices:T}=_;for(let m=0;m<c;++m)if(T[2*m]!==T[2*m+1])return!1;return!0}}),83642:((dt,nt,N)=>{N.d(nt,{m:()=>u});var w=N(35427),I=N(76829),t=N(21681),r=N(73871),d=N(77525),L=N(59831),_=N(13239);function c(x){const h={h:(0,w.eB)()};let k=0,S=0;const M=/\s+/g;for(;;){const P=L._F.readLine(x);let n;if(P.startsWith("object 1"))n=P.split(M),h.dim=w.eB.create(parseInt(n[5]),parseInt(n[6]),parseInt(n[7]));else if(P.startsWith("origin"))n=P.split(M),h.min=w.eB.create(parseFloat(n[1]),parseFloat(n[2]),parseFloat(n[3]));else if(P.startsWith("delta"))n=P.split(M),S===0?h.h[0]=parseFloat(n[1]):S===1?h.h[1]=parseFloat(n[2]):S===2&&(h.h[2]=parseFloat(n[3])),S+=1;else if(P.startsWith("object 3")){k+=P.length+1;break}k+=P.length+1}return{header:h,headerByteCount:k}}function T(x,h,k){const S=k.dim[0]*k.dim[1]*k.dim[2],M=1e4*100,P=new Float64Array(S);let n=0;return(0,I.yB)(x,M,P,(a,o)=>{const A=Math.min(S,n+a);for(let p=n;p<A;p++)L._F.skipWhitespace(h),h.tokenStart=h.position,L._F.eatValue(h),o[p]=(0,d.sS)(h.data,h.tokenStart,h.tokenEnd);return n=A,A===S?0:M},(a,o,A)=>a.update({current:Math.min(A,S),max:S}))}async function m(x,h,k){await x.update("Reading header...");const S=(0,L._F)(h),{header:M}=c(S);await x.update("Reading values...");const P=await T(x,S,M);return _.H.success({header:M,values:P,name:k})}async function l(x,h,k){await x.update("Reading header...");const S=(0,r.ss)(h,0,1e3),M=(0,L._F)(S),{header:P,headerByteCount:n}=c(M);await x.update("Reading values...");const a=P.dim[0]*P.dim[1]*P.dim[2],o=new DataView(h.buffer,h.byteOffset+n),A=new Float64Array(a);for(let p=0;p<a;p++)A[p]=o.getFloat64(p*8,!0);return _.H.success({header:P,values:A,name:k})}function u(x,h){return I.YZ.create("Parse DX",k=>t.LQ.is(x)?m(k,x,h):l(k,x,h))}}),84663:((dt,nt,N)=>{N.d(nt,{f:()=>P});var w=N(76829),I=N(59831),t=N(13239),r=N(81724),d=N(62633);const{readLine:L,skipWhitespace:_,eatValue:c,eatLine:T,markStart:m}=I._F,l=/\s+/,u=/(^\*|REMARK)*/;function x(n,a){return{tokenizer:n,runtimeCtx:a}}async function h(n,a){const{tokenizer:o}=n,A=I.tM.create(o.data,a*2),p=I.tM.create(o.data,a*2),s=I.tM.create(o.data,a*2),E=I.tM.create(o.data,a*2),e=I.tM.create(o.data,a*2),i=I.tM.create(o.data,a*2),y=I.tM.create(o.data,a*2),b=I.tM.create(o.data,a*2),{position:f}=o,D=L(o).trim();o.position=f;const V=D.split(l).length===7,O=V?6:8,{length:j}=o;let K=0;return await(0,w.yB)(n.runtimeCtx,1e5,void 0,H=>{const F=Math.min(a-K,H);for(let B=0;B<F;++B){for(let R=0;R<O;++R)if(_(o),m(o),c(o),V)switch(R){case 0:I.tM.addUnchecked(A,o.tokenStart,o.tokenEnd);break;case 1:I.tM.addUnchecked(s,o.tokenStart,o.tokenEnd);break;case 2:I.tM.addUnchecked(e,o.tokenStart,o.tokenEnd);break;case 3:I.tM.addUnchecked(i,o.tokenStart,o.tokenEnd);break;case 4:I.tM.addUnchecked(y,o.tokenStart,o.tokenEnd);break;case 5:I.tM.addUnchecked(b,o.tokenStart,o.tokenEnd);break}else switch(R){case 0:I.tM.addUnchecked(A,o.tokenStart,o.tokenEnd);break;case 1:I.tM.addUnchecked(p,o.tokenStart,o.tokenEnd);break;case 2:I.tM.addUnchecked(s,o.tokenStart,o.tokenEnd);break;case 3:I.tM.addUnchecked(E,o.tokenStart,o.tokenEnd);break;case 4:I.tM.addUnchecked(e,o.tokenStart,o.tokenEnd);break;case 5:I.tM.addUnchecked(i,o.tokenStart,o.tokenEnd);break;case 6:I.tM.addUnchecked(y,o.tokenStart,o.tokenEnd);break;case 7:I.tM.addUnchecked(b,o.tokenStart,o.tokenEnd);break}T(o),m(o)}return K+=F,F},H=>H.update({message:"Parsing...",current:o.position,max:j})),{count:a,atomId:(0,r.do)(A)(d.VP.Schema.int),segmentName:V?(0,r.do)(s)(d.VP.Schema.str):(0,r.do)(p)(d.VP.Schema.str),residueId:(0,r.do)(s)(d.VP.Schema.int),residueName:V?(0,r.do)(s)(d.VP.Schema.str):(0,r.do)(E)(d.VP.Schema.str),atomName:(0,r.do)(e)(d.VP.Schema.str),atomType:(0,r.do)(i)(d.VP.Schema.str),charge:(0,r.do)(y)(d.VP.Schema.float),mass:(0,r.do)(b)(d.VP.Schema.float)}}async function k(n,a){const{tokenizer:o}=n,A=I.tM.create(o.data,a*2),p=I.tM.create(o.data,a*2),{length:s}=o;let E=0;return await(0,w.yB)(n.runtimeCtx,10,void 0,e=>{const i=Math.min(a-E,e);for(let y=0;y<i;++y)for(let b=0;b<2;++b)switch(_(o),m(o),c(o),b){case 0:I.tM.addUnchecked(A,o.tokenStart,o.tokenEnd);break;case 1:I.tM.addUnchecked(p,o.tokenStart,o.tokenEnd);break}return E+=i,i},e=>e.update({message:"Parsing...",current:o.position,max:s})),{count:a,atomIdA:(0,r.do)(A)(d.VP.Schema.int),atomIdB:(0,r.do)(p)(d.VP.Schema.int)}}function S(n,a){const o=[];for(let A=0;A<a;++A){const p=L(n.tokenizer);o.push(p.replace(u,"").trim())}return o}async function M(n,a){const o=(0,I._F)(n),A=x(o,a);let p,s,E;const e=L(A.tokenizer).trim();for(;o.tokenEnd<o.length;){const y=L(A.tokenizer).trim();if(y.includes("!NTITLE")){const b=parseInt(y.split(l)[0]);p=S(A,b)}else if(y.includes("!NATOM")){const b=parseInt(y.split(l)[0]);s=await h(A,b)}else if(y.includes("!NBOND")){const b=parseInt(y.split(l)[0]);E=await k(A,b);break}else y.includes("!NTHETA")||y.includes("!NPHI")||y.includes("!NIMPHI")||y.includes("!NDON")||y.includes("!NACC")||y.includes("!NNB")||y.includes("!NGRP NST2")||y.includes("!MOLNT")||y.includes("!NUMLP NUMLPH")||y.includes("!NCRTERM")}if(p===void 0&&(p=[]),s===void 0)return t.H.error("no atoms data");if(E===void 0)return t.H.error("no bonds data");const i={id:e,title:p,atoms:s,bonds:E};return t.H.success(i)}function P(n){return w.YZ.create("Parse PSF",async a=>await M(n,a))}}),85022:((dt,nt,N)=>{N.d(nt,{ar:()=>s.ar,ND:()=>s.ND,xv:()=>w.x,D4:()=>r});var w=N(26340),I=N(69013),t=N(23144);function r(e){let i=e.data;for(let y=e.encoding.length-1;y>=0;y--)i=d(i,e.encoding[y]);return i}function d(e,i){switch(i.kind){case"ByteArray":switch(i.type){case w.W.IntDataType.Uint8:return e;case w.W.IntDataType.Int8:return c(e);case w.W.IntDataType.Int16:return m(e);case w.W.IntDataType.Uint16:return l(e);case w.W.IntDataType.Int32:return u(e);case w.W.IntDataType.Uint32:return x(e);case w.W.FloatDataType.Float32:return h(e);case w.W.FloatDataType.Float64:return k(e);default:(0,t.dr)(i.type)}case"FixedPoint":return S(e,i);case"IntervalQuantization":return M(e,i);case"RunLength":return P(e,i);case"Delta":return n(e,i);case"IntegerPacking":return A(e,i);case"StringArray":return p(e,i)}}function L(e,i){switch(e){case w.W.IntDataType.Int8:return new Int8Array(i);case w.W.IntDataType.Int16:return new Int16Array(i);case w.W.IntDataType.Int32:return new Int32Array(i);case w.W.IntDataType.Uint8:return new Uint8Array(i);case w.W.IntDataType.Uint16:return new Uint16Array(i);case w.W.IntDataType.Uint32:return new Uint32Array(i);default:return new Int32Array(i)}}function _(e,i){switch(e){case w.W.FloatDataType.Float32:return new Float32Array(i);case w.W.FloatDataType.Float64:return new Float64Array(i);default:return new Float64Array(i)}}function c(e){return new Int8Array(e.buffer,e.byteOffset)}function T(e,i,y){return I.vX?new y(e.buffer):new y((0,I.yw)(e,i))}function m(e){return T(e,2,Int16Array)}function l(e){return T(e,2,Uint16Array)}function u(e){return T(e,4,Int32Array)}function x(e){return T(e,4,Uint32Array)}function h(e){return T(e,4,Float32Array)}function k(e){return T(e,8,Float64Array)}function S(e,i){const y=e.length,b=_(i.srcType,y),f=1/i.factor;for(let D=0;D<y;D++)b[D]=f*e[D];return b}function M(e,i){const y=e.length,b=_(i.srcType,y),f=(i.max-i.min)/(i.numSteps-1),D=i.min;for(let V=0;V<y;V++)b[V]=D+f*e[V];return b}function P(e,i){const y=L(i.srcType,i.srcSize);let b=0;for(let f=0,D=e.length;f<D;f+=2){const V=e[f],O=e[f+1];for(let j=0;j<O;++j)y[b++]=V}return y}function n(e,i){const y=e.length,b=L(i.srcType,y);if(!y)return e;b[0]=e[0]+(i.origin|0);for(let f=1;f<y;++f)b[f]=e[f]+b[f-1];return b}function a(e,i){const y=i.byteCount===1?127:32767,b=-y-1,f=e.length,D=new Int32Array(i.srcSize);let V=0,O=0;for(;V<f;){let j=0,K=e[V];for(;K===y||K===b;)j+=K,V++,K=e[V];j+=K,D[O]=j,V++,O++}return D}function o(e,i){const y=i.byteCount===1?255:65535,b=e.length,f=new Int32Array(i.srcSize);let D=0,V=0;for(;D<b;){let O=0,j=e[D];for(;j===y;)O+=j,D++,j=e[D];O+=j,f[V]=O,D++,V++}return f}function A(e,i){return e.length===i.srcSize?e:i.isUnsigned?o(e,i):a(e,i)}function p(e,i){const y=r({encoding:i.offsetEncoding,data:i.offsets}),b=r({encoding:i.dataEncoding,data:e}),f=i.stringData,D=new Array(y.length);D[0]="";for(let j=1,K=y.length;j<K;j++)D[j]=f.substring(y[j-1],y[j]);let V=0;const O=new Array(b.length);for(let j=0,K=b.length;j<K;j++)O[V++]=D[b[j]+1];return O}var s=N(51677),E=N(32548)}),86629:((dt,nt,N)=>{N.d(nt,{qg:()=>k});var w=N(76829),I=N(13239),t=N(24781),r=N(74597),d=N(69013);const L=512;function _(S){return{xStart:parseInt(S.substr(10,5)),yStart:parseInt(S.substr(15,5)),zStart:parseInt(S.substr(20,5)),xExtent:parseInt(S.substr(32,5)),yExtent:parseInt(S.substr(38,5)),zExtent:parseInt(S.substr(42,5)),xRate:parseInt(S.substr(52,5)),yRate:parseInt(S.substr(58,5)),zRate:parseInt(S.substr(62,5)),xlen:parseFloat(S.substr(73,10)),ylen:parseFloat(S.substr(83,10)),zlen:parseFloat(S.substr(93,10)),alpha:parseFloat(S.substr(103,10)),beta:parseFloat(S.substr(113,10)),gamma:parseFloat(S.substr(123,10)),divisor:parseFloat(S.substr(138,12)),summand:parseInt(S.substr(155,8)),sigma:parseFloat(S.substr(170,12))}}function c(S,M){const P=M?a=>S.readInt16LE(a*2):a=>S.readInt16BE(a*2),n=1/P(17);return{xStart:P(0),yStart:P(1),zStart:P(2),xExtent:P(3),yExtent:P(4),zExtent:P(5),xRate:P(6),yRate:P(7),zRate:P(8),xlen:P(9)*n,ylen:P(10)*n,zlen:P(11)*n,alpha:P(12)*n,beta:P(13)*n,gamma:P(14)*n,divisor:P(15)/100,summand:P(16),sigma:void 0}}function T(S){const{xExtent:M,yExtent:P,zExtent:n}=S,a=Math.ceil(M/8),o=Math.ceil(P/8),A=Math.ceil(n/8);return{xBlocks:a,yBlocks:o,zBlocks:A}}async function m(S){const{buffer:M}=await S.readBuffer(0,L),P=(0,d.$q)(M),n=P.startsWith(":-)"),a=n||M.readInt16LE(36)===100;return{header:n?_(P):c(M,a),littleEndian:a}}async function l(S,M,P,n){n||r.N.flipByteOrderInPlace2(M.buffer);const{divisor:a,summand:o,xExtent:A,yExtent:p,zExtent:s}=S,{xBlocks:E,yBlocks:e,zBlocks:i}=T(S);let y=0;for(let b=0;b<i;++b)for(let f=0;f<e;++f)for(let D=0;D<E;++D)for(let V=0;V<8;++V){const O=8*b+V;for(let j=0;j<8;++j){const K=8*f+j;for(let H=0;H<8;++H){const F=8*D+H;if(F<A&&K<p&&O<s){const B=(F*p+K)*s+O;P[B]=(M[y]-o)/a,++y}else{y+=8-H;break}}}}}function u(S){const{xExtent:M,yExtent:P,zExtent:n}=S,{xBlocks:a,yBlocks:o,zBlocks:A}=T(S),p=M*P*n,s=a*8*o*8*A*8,e=s*1;return{count:s,byteCount:e,valueCount:p}}async function x(S,M,P){await P.update({message:"Parsing DSN6/BRIX file..."});const{header:n,littleEndian:a}=await m(S),{buffer:o}=await S.readBuffer(L,M-L),{valueCount:A}=u(n),p=new Float32Array(A);return await l(n,o,p,a),{header:n,values:p,name:S.name}}function h(S,M){return w.YZ.create("Parse DSN6/BRIX",async P=>{try{return I.H.success(await x(S,M,P))}catch(n){return I.H.error(n)}})}function k(S,M){return h(t.L.fromBuffer(r.N.fromUint8Array(S),M),S.length)}}),88392:((dt,nt,N)=>{N.d(nt,{q7:()=>m,qg:()=>h});var w=N(76829),I=N(13239),t=N(24781),r=N(74597),d=N(78826);async function L(k){const{buffer:M}=await k.readBuffer(0,1024),P=String.fromCharCode(M.readUInt8(208),M.readUInt8(209),M.readUInt8(210),M.readUInt8(211)||32);if(P!=="MAP ")throw new Error('ccp4 format error, missing "MAP " string');const n=[M.readUInt8(212),M.readUInt8(213)];let a=!1;n[0]===68&&n[1]===65?a=!0:n[0]===17&&n[1]===17?a=!1:M.readInt32LE(12)<=16&&(a=!0);const o=a?s=>M.readInt32LE(s*4):s=>M.readInt32BE(s*4),A=a?s=>M.readFloatLE(s*4):s=>M.readFloatBE(s*4);return{header:{NC:o(0),NR:o(1),NS:o(2),MODE:o(3),NCSTART:o(4),NRSTART:o(5),NSSTART:o(6),NX:o(7),NY:o(8),NZ:o(9),xLength:A(10),yLength:A(11),zLength:A(12),alpha:A(13),beta:A(14),gamma:A(15),MAPC:o(16),MAPR:o(17),MAPS:o(18),AMIN:A(19),AMAX:A(20),AMEAN:A(21),ISPG:o(22),NSYMBT:o(23),LSKFLG:o(24),SKWMAT:[],SKWTRN:[],userFlag1:o(39),userFlag2:o(40),originX:A(49),originY:A(50),originZ:A(51),MAP:P,MACHST:n,ARMS:A(54)},littleEndian:a}}async function _(k,S,M,P,n,a){if(T(k)){const o=3*n;await M.readBuffer(P,S.readBuffer,n,o);const A=new Int8Array(S.valuesBuffer.buffer,o),p=(k.AMAX-k.AMIN)/255,s=.5*(k.AMIN+k.AMAX+p);for(let E=0,e=n;E<e;++E)S.values[E]=p*A[E]+s}else await(0,d.ye)(S,M,P,n,0,a)}function c(k){switch(k){case 0:return d.RW.Int8;case 1:return d.RW.Int16;case 2:return d.RW.Float32;case 3:throw new Error("mode 3 unsupported, complex 16-bit integers");case 4:throw new Error("mode 4 unsupported, complex 32-bit reals");case 6:d.RW.Uint16;case 16:throw new Error("mode 16 unsupported, unsigned char * 3 (for rgb data, non-standard)")}throw new Error(`unknown mode '${k}'`)}function T(k){return k.userFlag1===-128&&k.userFlag2===127}function m(k){return T(k)?d.RW.Float32:c(k.MODE)}function l(k){return 256*4+k.NSYMBT}async function u(k,S,M){await M.update({message:"Parsing CCP4/MRC/MAP file..."});const{header:P,littleEndian:n}=await L(k),a=l(P),o=c(P.MODE),A=m(P),p=P.NC*P.NR*P.NS,s=(0,d.SV)(o),E=p*s,e=(0,d.tM)(p,A);return _(P,e,k,a,E,n),{header:P,values:e.values,name:k.name}}function x(k,S){return w.YZ.create("Parse CCP4/MRC/MAP",async M=>{try{return I.H.success(await u(k,S,M))}catch(P){return I.H.error(P)}})}function h(k,S){return x(t.L.fromBuffer(r.N.fromUint8Array(k),S),k.length)}}),89476:((dt,nt,N)=>{N.d(nt,{q:()=>r});var w=N(76829),I=N(13239);async function t(d){const L=new DataView(d.buffer),_={frames:[],boxes:[],times:[],timeOffset:0,deltaTime:0},c=_.frames,T=_.boxes,m=_.times;let l=0;for(;;){l+=8;const u=L.getInt32(l);l+=4,l+=u;const x=L.getInt32(l+8),h=L.getInt32(l+12),k=L.getInt32(l+16),S=L.getInt32(l+28),M=L.getInt32(l+32),P=L.getInt32(l+36),n=L.getInt32(l+40);l+=52;const a=x/9,o=n*3;if(a===8?m.push(L.getFloat64(l)):m.push(L.getFloat32(l)),l+=2*a,x){const A=new Float32Array(9);if(a===8)for(let p=0;p<9;++p)A[p]=L.getFloat64(l)*10,l+=8;else for(let p=0;p<9;++p)A[p]=L.getFloat32(l)*10,l+=4;T.push(A)}if(l+=h,l+=k,S){const A=new Float32Array(n),p=new Float32Array(n),s=new Float32Array(n);if(a===8)for(let E=0;E<n;++E)A[E]=L.getFloat64(l)*10,p[E]=L.getFloat64(l+8)*10,s[E]=L.getFloat64(l+16)*10,l+=24;else{const E=new Uint32Array(d.buffer,l,o);for(let i=0;i<o;++i){const y=E[i];E[i]=(y&255)<<24|(y&65280)<<8|y>>8&65280|y>>24&255}const e=new Float32Array(d.buffer,l,o);for(let i=0;i<n;++i)A[i]=e[i*3]*10,p[i]=e[i*3+1]*10,s[i]=e[i*3+2]*10,l+=12}c.push({count:n,x:A,y:p,z:s})}if(l+=M,l+=P,l>=d.byteLength)break}return m.length>=1&&(_.timeOffset=m[0]),m.length>=2&&(_.deltaTime=m[1]-m[0]),_}function r(d){return w.YZ.create("Parse TRR",async L=>{try{L.update({canAbort:!0,message:"Parsing trajectory..."});const _=await t(d);return I.H.success(_)}catch(_){return I.H.error(""+_)}})}}),93501:((dt,nt,N)=>{N.d(nt,{E:()=>H});var w=N(13239),I=N(76829),t=N(27692);const r=new Set(["Float32","Float64","Int8","UInt8","Int16","UInt16","Int32","UInt32","Int64","UInt64"]);function d(F){return F!==void 0&&r.has(F)?F:"Float32"}var L=N(77525);const _=new Int8Array(256).fill(-1);"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".split("").forEach((F,B)=>_[F.charCodeAt(0)]=B);function c(F,B,R){if(R===0)return new Uint8Array(0);const Z=new Uint8Array(R);let G=B,$=0;for(;$<R;){const J=_[F[G++]],it=_[F[G++]],C=_[F[G++]],U=_[F[G++]];if(J<0||it<0)break;$<R&&(Z[$++]=J<<2|it>>4),C>=0&&$<R&&(Z[$++]=(it&15)<<4|C>>2),U>=0&&$<R&&(Z[$++]=(C&3)<<6|U)}return Z}function T(F,B,R){if(R===0)return new Uint8Array(0);const Z=new Uint8Array(R);let G=B,$=0;for(;$<R;){const J=_[F.charCodeAt(G++)],it=_[F.charCodeAt(G++)],C=_[F.charCodeAt(G++)],U=_[F.charCodeAt(G++)];if(J<0||it<0)break;$<R&&(Z[$++]=J<<2|it>>4),C>=0&&$<R&&(Z[$++]=(it&15)<<4|C>>2),U>=0&&$<R&&(Z[$++]=(C&3)<<6|U)}return Z}var m=N(23144),l=N(62633);function u(F,B){return{name:F.name,type:F.type,numberOfComponents:F.numberOfComponents,rangeMin:F.rangeMin,rangeMax:F.rangeMax,values:l.VP.ofFloatArray(B)}}function x(F,B){if(F.byteOffset%4===0)return new Float32Array(F.buffer,F.byteOffset,B);const R=F.slice(0,B*4);return new Float32Array(R.buffer,0,B)}function h(F,B){const R=new DataView(F.buffer,F.byteOffset,F.byteLength),Z=new Int32Array(B);for(let G=0;G<B;G++)Z[G]=R.getUint32(G*8,!0);return Z}function k(F,B,R){const Z=new DataView(F.buffer,F.byteOffset,F.byteLength);switch(B){case"Float32":return x(F,R);case"Float64":{const G=new Float64Array(R);for(let $=0;$<R;$++)G[$]=Z.getFloat64($*8,!0);return G}case"Int8":{const G=new Int8Array(R);for(let $=0;$<R;$++)G[$]=Z.getInt8($);return G}case"UInt8":{const G=new Uint8Array(R);for(let $=0;$<R;$++)G[$]=Z.getUint8($);return G}case"Int16":{const G=new Int16Array(R);for(let $=0;$<R;$++)G[$]=Z.getInt16($*2,!0);return G}case"UInt16":{const G=new Uint16Array(R);for(let $=0;$<R;$++)G[$]=Z.getUint16($*2,!0);return G}case"Int32":{const G=new Int32Array(R);for(let $=0;$<R;$++)G[$]=Z.getInt32($*4,!0);return G}case"UInt32":{const G=new Uint32Array(R);for(let $=0;$<R;$++)G[$]=Z.getUint32($*4,!0);return G}case"Int64":case"UInt64":{const G=new Float64Array(R);for(let $=0;$<R;$++){const J=Z.getUint32($*8,!0),it=Z.getInt32($*8+4,!0);G[$]=it*4294967296+J}return G}default:return(0,m.dr)(B)}}function S(F,B,R){return B==="Float32"?x(F,R):new Float32Array(k(F,B,R))}function M(F,B){if(B==="Int64"||B==="UInt64")return h(F,F.byteLength/8);if(B==="Int32"||B==="UInt32"){if(F.byteOffset%4===0)return new Int32Array(F.buffer,F.byteOffset,F.byteLength/4);const R=F.slice();return new Int32Array(R.buffer,0,R.byteLength/4)}throw new Error(`Unsupported connectivity type: "${B}". Expected Int32, UInt32, Int64, or UInt64.`)}function P(F,B,R=0){const Z=B.split("").map($=>$.charCodeAt(0)),G=Z.length;for(let $=R,J=F.length-G;$<=J;$++){let it=!0;for(let C=0;C<G;C++)if(F[$+C]!==Z[C]){it=!1;break}if(it)return $}return-1}function n(F){var B,R,Z;const G=P(F,"<AppendedData");if(G===-1)throw new Error("AppendedData section not found");let $=G;for(;$<F.length&&F[$]!==62;)$++;const J=new TextDecoder("ascii").decode(F.subarray(G,$+1)),{attrs:it}=A(J,13),C=((B=it.get("encoding"))!==null&&B!==void 0?B:"raw").toLowerCase();for($++;$<F.length&&(F[$]===32||F[$]===9||F[$]===10||F[$]===13);)$++;if($>=F.length||F[$]!==95)throw new Error(`Expected '_' before appended data, got 0x${(Z=(R=F[$])===null||R===void 0?void 0:R.toString(16))!==null&&Z!==void 0?Z:"EOF"}`);const U=$+1;return{encoding:C,rawByteStart:U,rawData:F}}function a(F){return F===32||F===9||F===10||F===13}function o(F,B,R){const Z="<"+B,G=Z.length;t:for(let $=R,J=F.length-G;$<=J;$++){if(F.charCodeAt($)!==60)continue;for(let C=1;C<G;C++)if(F.charCodeAt($+C)!==Z.charCodeAt(C))continue t;const it=F.charCodeAt($+G);if(a(it)||it===62||it===47)return $}return-1}function A(F,B){const R=new Map,Z=F.length;for(;B<Z;){for(;B<Z&&a(F.charCodeAt(B));)B++;const G=F.charCodeAt(B);if(G===62||G===47)break;const $=B;for(;B<Z&&F.charCodeAt(B)!==61&&!a(F.charCodeAt(B))&&F.charCodeAt(B)!==62&&F.charCodeAt(B)!==47;)B++;const J=F.slice($,B);for(;B<Z&&a(F.charCodeAt(B));)B++;for(B<Z&&F.charCodeAt(B)===61&&B++;B<Z&&a(F.charCodeAt(B));)B++;if(B<Z&&(F.charCodeAt(B)===34||F.charCodeAt(B)===39)){const it=F.charCodeAt(B++),C=B;for(;B<Z&&F.charCodeAt(B)!==it;)B++;J&&R.set(J,F.slice(C,B)),B<Z&&B++}}return{attrs:R,tagEnd:B}}function p(F,B){var R,Z,G;const $=o(F,B,0);if($===-1)return[];let J=$+1+B.length;for(;J<F.length&&F.charCodeAt(J)!==62;)J++;J++;const it=F.indexOf("</"+B+">",J);if(it===-1)return[];const C=[];for(;J<it;){const U=o(F,"DataArray",J);if(U===-1||U>=it)break;const{attrs:W,tagEnd:v}=A(F,U+10);let q="",Y;if(F.charCodeAt(v)===47)Y=v+2;else{Y=v+1;const lt=F.indexOf("</DataArray>",Y);lt!==-1?(q=F.slice(Y,lt),Y=lt+12):Y=it}J=Y;const et=(R=W.get("format"))!==null&&R!==void 0?R:"binary",ct=W.get("offset"),tt=et==="binary"?q.replace(/\s/g,""):"",z=et==="ascii"?q:void 0;if(et==="appended"&&ct===void 0||et==="binary"&&tt.length===0)continue;const Q=W.get("RangeMin"),st=W.get("RangeMax");C.push({name:(Z=W.get("Name"))!==null&&Z!==void 0?Z:"",type:d(W.get("type")),numberOfComponents:parseInt((G=W.get("NumberOfComponents"))!==null&&G!==void 0?G:"1",10),format:et,offset:ct!==void 0?parseInt(ct,10):-1,rangeMin:Q!==void 0?parseFloat(Q):void 0,rangeMax:st!==void 0?parseFloat(st):void 0,...tt.length>0?{inlineBase64:tt}:{},...z!==void 0?{asciiText:z}:{}})}return C}function s(F){var B,R,Z,G,$;const J=o(F,"VTKFile",0);if(J===-1)throw new Error("Cannot find VTKFile element in VTP header");const{attrs:it}=A(F,J+8),C=o(F,"Piece",0);if(C===-1)throw new Error("Cannot find Piece element in VTP header");const{attrs:U}=A(F,C+6),W=U.get("NumberOfPoints"),v=U.get("NumberOfPolys");if(!W||!v)throw new Error("Cannot parse NumberOfPoints/NumberOfPolys from VTP Piece element");return{nPoints:parseInt(W,10),nCells:parseInt(v,10),nVerts:parseInt((B=U.get("NumberOfVerts"))!==null&&B!==void 0?B:"0",10),nLines:parseInt((R=U.get("NumberOfLines"))!==null&&R!==void 0?R:"0",10),nStrips:parseInt((Z=U.get("NumberOfStrips"))!==null&&Z!==void 0?Z:"0",10),byteOrder:(G=it.get("byte_order"))!==null&&G!==void 0?G:"LittleEndian",compressor:($=it.get("compressor"))!==null&&$!==void 0?$:"",headerType:it.get("header_type")==="UInt64"?"UInt64":"UInt32",pointDataArrays:p(F,"PointData"),cellDataArrays:p(F,"CellData"),pointsArrays:p(F,"Points"),polysArrays:p(F,"Polys")}}async function E(F,B,R,Z,G="UInt32",$=!0){const J=G==="UInt64"?8:4,it=R+Z;if(!$){const bt=c(B,it,J),It=new DataView(bt.buffer,bt.byteOffset,J).getUint32(0,!0);return c(B,it+Math.ceil(J/3)*4,It)}const C=c(B,it,3*J),U=new DataView(C.buffer,C.byteOffset,3*J),W=U.getUint32(0,!0),v=U.getUint32(J,!0),q=U.getUint32(2*J,!0);if(W===0)return new Uint8Array(0);const Y=(3+W)*J,et=c(B,it,Y),ct=new DataView(et.buffer,et.byteOffset,et.byteLength),tt=new Uint32Array(W);let z=0;for(let bt=0;bt<W;bt++)tt[bt]=ct.getUint32((3+bt)*J,!0),z+=tt[bt];const Q=c(B,it+Math.ceil(Y/3)*4,z),st=q>0?(W-1)*v+q:W*v,lt=new Uint8Array(st);let ut=0,ot=0;for(let bt=0;bt<W;bt++){const It=tt[bt],gt=await(0,t.UD)(F,new Uint8Array(Q.buffer,Q.byteOffset+ut,It));lt.set(gt,ot),ot+=gt.length,ut+=It}return lt}async function e(F,B,R,Z="UInt32",G=!0){const $=Z==="UInt64"?8:4;if(!G){const ut=T(B,R,$),ot=new DataView(ut.buffer,ut.byteOffset,$).getUint32(0,!0);return T(B,R+Math.ceil($/3)*4,ot)}const J=T(B,R,3*$),it=new DataView(J.buffer,J.byteOffset,3*$),C=it.getUint32(0,!0),U=it.getUint32($,!0),W=it.getUint32(2*$,!0);if(C===0)return new Uint8Array(0);const v=(3+C)*$,q=T(B,R,v),Y=new DataView(q.buffer,q.byteOffset,q.byteLength),et=new Uint32Array(C);let ct=0;for(let ut=0;ut<C;ut++)et[ut]=Y.getUint32((3+ut)*$,!0),ct+=et[ut];const tt=T(B,R+Math.ceil(v/3)*4,ct),z=W>0?(C-1)*U+W:C*U,Q=new Uint8Array(z);let st=0,lt=0;for(let ut=0;ut<C;ut++){const ot=et[ut],bt=await(0,t.UD)(F,new Uint8Array(tt.buffer,tt.byteOffset+st,ot));Q.set(bt,lt),lt+=bt.length,st+=ot}return Q}async function i(F,B,R,Z,G="UInt32",$=!0){const J=G==="UInt64"?8:4,it=R+Z,C=new DataView(B.buffer,B.byteOffset,B.byteLength);if(!$){const Q=C.getUint32(it,!0);return new Uint8Array(B.buffer,B.byteOffset+it+J,Q).slice()}const U=C.getUint32(it,!0),W=C.getUint32(it+J,!0),v=C.getUint32(it+2*J,!0);if(U===0)return new Uint8Array(0);const q=(3+U)*J,Y=new Uint32Array(U);for(let Q=0;Q<U;Q++)Y[Q]=C.getUint32(it+(3+Q)*J,!0);const et=v>0?(U-1)*W+v:U*W,ct=new Uint8Array(et);let tt=it+q,z=0;for(let Q=0;Q<U;Q++){const st=Y[Q],lt=new Uint8Array(B.buffer,B.byteOffset+tt,st),ut=await(0,t.UD)(F,lt);ct.set(ut,z),z+=ut.length,tt+=st}return ct}async function y(F,B,R,Z,G){if(R.inlineBase64)return e(F,R.inlineBase64,0,Z,G);if(!B)throw new Error(`No data source for array "${R.name}"`);return B.encoding==="base64"?E(F,B.rawData,B.rawByteStart,R.offset,Z,G):i(F,B.rawData,B.rawByteStart,R.offset,Z,G)}function b(F,B,R,Z){let G=0,$=0;const J=F.length;for(;G<J&&$<R;){for(;G<J&&a(F.charCodeAt(G));)G++;if(G>=J)break;const it=G;for(;G<J&&!a(F.charCodeAt(G));)G++;G>it&&(B[$++]=Z?(0,L.H9)(F,it,G):(0,L.sS)(F,it,G))}}function f(F,B){const R=new Float32Array(B);return b(F,R,B,!1),R}function D(F,B){const R=new Float64Array(B);return b(F,R,B,!1),R}function V(F,B){const R=new Int32Array(B);return b(F,R,B,!0),R}function O(F){let B=0,R=0;const Z=F.length;for(;R<Z;){for(;R<Z&&a(F.charCodeAt(R));)R++;if(R>=Z)break;for(B++;R<Z&&!a(F.charCodeAt(R));)R++}const G=new Int32Array(B);return b(F,G,B,!0),G}function j(F,B,R){let Z=0;for(let C=0;C<R;C++){const U=C>0?B[C-1]:0;Z+=Math.max(0,B[C]-U-2)}const G=new Int32Array(3*Z),$=new Int32Array(Z);let J=0,it=0;for(let C=0;C<R;C++){const U=C>0?B[C-1]:0,W=B[C],v=F[U];for(let q=U+1;q<W-1;q++)G[J++]=v,G[J++]=F[q],G[J++]=F[q+1],$[it++]=C}return{connectivity:G,triangleCellIndex:$}}async function K(F,B){var R,Z,G,$,J,it;B.update({message:"Parsing VTP header...",current:0,max:100});const C=P(F,"<AppendedData"),U=C===-1,W=new TextDecoder("ascii").decode(U?F:F.subarray(0,C)),v=s(W);if(v.byteOrder==="BigEndian")throw new Error("BigEndian VTP files are not supported.");if(v.compressor&&v.compressor!=="vtkZLibDataCompressor")throw new Error(`Unsupported VTP compressor: "${v.compressor}". Only vtkZLibDataCompressor is supported.`);v.nVerts+v.nLines+v.nStrips>0&&console.warn(`VTP: file contains ${v.nVerts} verts, ${v.nLines} lines, ${v.nStrips} strips \u2014 only Polys are rendered.`);const q=v.headerType,Y=!!v.compressor;B.update({message:"Locating binary section...",current:5,max:100});const et=U?null:n(F),ct=(R=v.pointsArrays.find(ht=>ht.name==="Points"))!==null&&R!==void 0?R:v.pointsArrays[0];if(!ct)throw new Error("VTP file missing Points DataArray");B.update({message:"Decoding positions...",current:10,max:100});let tt;if(ct.format==="ascii")tt=f((Z=ct.asciiText)!==null&&Z!==void 0?Z:"",v.nPoints*3);else{const ht=await y(B,et,ct,q,Y);tt=S(ht,ct.type,v.nPoints*3)}const z=v.polysArrays.find(ht=>ht.name==="connectivity"),Q=v.polysArrays.find(ht=>ht.name==="offsets");if(!z||!Q)throw new Error("VTP file missing Polys connectivity/offsets DataArrays");B.update({message:"Decoding topology...",current:20,max:100});let st,lt;if(z.format==="ascii")st=O((G=z.asciiText)!==null&&G!==void 0?G:""),lt=V(($=Q.asciiText)!==null&&$!==void 0?$:"",v.nCells);else{const ht=await y(B,et,z,q,Y),xt=await y(B,et,Q,q,Y);st=M(ht,z.type),lt=M(xt,Q.type)}const{connectivity:ut,triangleCellIndex:ot}=j(st,lt,v.nCells),bt=ut.length/3,It=new Map;for(let ht=0;ht<v.pointDataArrays.length;ht++){const xt=v.pointDataArrays[ht],Tt=v.nPoints*xt.numberOfComponents;B.update({message:`Point data: ${xt.name}...`,current:30+Math.floor(ht/Math.max(1,v.pointDataArrays.length)*30),max:100});let pt;if(xt.format==="ascii")pt=D((J=xt.asciiText)!==null&&J!==void 0?J:"",Tt);else{const Ot=await y(B,et,xt,q,Y);pt=k(Ot,xt.type,Tt)}It.set(xt.name,u(xt,pt))}const gt=new Map;for(let ht=0;ht<v.cellDataArrays.length;ht++){const xt=v.cellDataArrays[ht],Tt=v.nCells*xt.numberOfComponents;B.update({message:`Cell data: ${xt.name}...`,current:60+Math.floor(ht/Math.max(1,v.cellDataArrays.length)*35),max:100});let pt;if(xt.format==="ascii")pt=D((it=xt.asciiText)!==null&&it!==void 0?it:"",Tt);else{const Ot=await y(B,et,xt,q,Y);pt=k(Ot,xt.type,Tt)}gt.set(xt.name,u(xt,pt))}return w.H.success({numberOfPoints:v.nPoints,numberOfCells:v.nCells,positions:tt,connectivity:ut,numberOfTriangles:bt,triangleCellIndex:ot,pointData:It,cellData:gt})}function H(F){return I.YZ.create("Parse VTP",async B=>await K(F,B))}}),99132:((dt,nt,N)=>{N.d(nt,{a:()=>y});var w=N(76829);const I=1024*8,t=[];class r{constructor(f,D={}){this._mark=0,this._marks=[],this.offset=0,this.littleEndian=!0;let V=!1;f===void 0&&(f=I),typeof f=="number"?f=new ArrayBuffer(f):V=!0;const O=D.offset?D.offset>>>0:0,j=f.byteLength-O;let K=O;!(f instanceof ArrayBuffer)&&!(f instanceof SharedArrayBuffer)&&(f.byteLength!==f.buffer.byteLength&&(K=f.byteOffset+O),f=f.buffer),V?this._lastWrittenByte=j:this._lastWrittenByte=0,this.buffer=f,this.length=j,this.byteLength=j,this.byteOffset=K,this._data=new DataView(this.buffer,K,j)}available(f=1){return this.offset+f<=this.length}isLittleEndian(){return this.littleEndian}setLittleEndian(){return this.littleEndian=!0,this}isBigEndian(){return!this.littleEndian}setBigEndian(){return this.littleEndian=!1,this}skip(f){return f===void 0&&(f=1),this.offset+=f,this}seek(f){return this.offset=f,this}mark(){return this._mark=this.offset,this}reset(){return this.offset=this._mark,this}pushMark(){return this._marks.push(this.offset),this}popMark(){const f=this._marks.pop();if(f===void 0)throw new Error("Mark stack empty");return this.seek(f),this}rewind(){return this.offset=0,this}ensureAvailable(f){if(f===void 0&&(f=1),!this.available(f)){const V=(this.offset+f)*2,O=new Uint8Array(V);O.set(new Uint8Array(this.buffer)),this.buffer=O.buffer,this.length=this.byteLength=V,this._data=new DataView(this.buffer)}return this}readBoolean(){return this.readUint8()!==0}readInt8(){return this._data.getInt8(this.offset++)}readUint8(){return this._data.getUint8(this.offset++)}readByte(){return this.readUint8()}readBytes(f){f===void 0&&(f=1);const D=new Uint8Array(f);for(let V=0;V<f;V++)D[V]=this.readByte();return D}readInt16(){const f=this._data.getInt16(this.offset,this.littleEndian);return this.offset+=2,f}readUint16(){const f=this._data.getUint16(this.offset,this.littleEndian);return this.offset+=2,f}readInt32(){const f=this._data.getInt32(this.offset,this.littleEndian);return this.offset+=4,f}readUint32(){const f=this._data.getUint32(this.offset,this.littleEndian);return this.offset+=4,f}readFloat32(){const f=this._data.getFloat32(this.offset,this.littleEndian);return this.offset+=4,f}readFloat64(){const f=this._data.getFloat64(this.offset,this.littleEndian);return this.offset+=8,f}readChar(){return String.fromCharCode(this.readInt8())}readChars(f=1){t.length=f;for(let D=0;D<f;D++)t[D]=this.readChar();return t.join("")}writeBoolean(f=!1){return this.writeUint8(f?255:0),this}writeInt8(f){return this.ensureAvailable(1),this._data.setInt8(this.offset++,f),this._updateLastWrittenByte(),this}writeUint8(f){return this.ensureAvailable(1),this._data.setUint8(this.offset++,f),this._updateLastWrittenByte(),this}writeByte(f){return this.writeUint8(f)}writeBytes(f){this.ensureAvailable(f.length);for(let D=0;D<f.length;D++)this._data.setUint8(this.offset++,f[D]);return this._updateLastWrittenByte(),this}writeInt16(f){return this.ensureAvailable(2),this._data.setInt16(this.offset,f,this.littleEndian),this.offset+=2,this._updateLastWrittenByte(),this}writeUint16(f){return this.ensureAvailable(2),this._data.setUint16(this.offset,f,this.littleEndian),this.offset+=2,this._updateLastWrittenByte(),this}writeInt32(f){return this.ensureAvailable(4),this._data.setInt32(this.offset,f,this.littleEndian),this.offset+=4,this._updateLastWrittenByte(),this}writeUint32(f){return this.ensureAvailable(4),this._data.setUint32(this.offset,f,this.littleEndian),this.offset+=4,this._updateLastWrittenByte(),this}writeFloat32(f){return this.ensureAvailable(4),this._data.setFloat32(this.offset,f,this.littleEndian),this.offset+=4,this._updateLastWrittenByte(),this}writeFloat64(f){return this.ensureAvailable(8),this._data.setFloat64(this.offset,f,this.littleEndian),this.offset+=8,this._updateLastWrittenByte(),this}writeChar(f){return this.writeUint8(f.charCodeAt(0))}writeChars(f){for(let D=0;D<f.length;D++)this.writeUint8(f.charCodeAt(D));return this}toArray(){return new Uint8Array(this.buffer,this.byteOffset,this._lastWrittenByte)}_updateLastWrittenByte(){this.offset>this._lastWrittenByte&&(this._lastWrittenByte=this.offset)}}function d(b,f){if(b)throw new TypeError("Not a valid NetCDF v3.x file: "+f)}function L(b){b.offset%4!==0&&b.skip(4-b.offset%4)}function _(b){const f=b.readUint32(),D=b.readChars(f);return L(b),D}const c={BYTE:1,CHAR:2,SHORT:3,INT:4,FLOAT:5,DOUBLE:6};function T(b){switch(Number(b)){case c.BYTE:return"byte";case c.CHAR:return"char";case c.SHORT:return"short";case c.INT:return"int";case c.FLOAT:return"float";case c.DOUBLE:return"double";default:return"undefined"}}function m(b){switch(Number(b)){case c.BYTE:return 1;case c.CHAR:return 1;case c.SHORT:return 2;case c.INT:return 4;case c.FLOAT:return 4;case c.DOUBLE:return 8;default:return-1}}function l(b){switch(String(b)){case"byte":return c.BYTE;case"char":return c.CHAR;case"short":return c.SHORT;case"int":return c.INT;case"float":return c.FLOAT;case"double":return c.DOUBLE;default:return-1}}function u(b,f){if(b!==1){const D=new Array(b);for(let V=0;V<b;V++)D[V]=f();return D}else return f()}function x(b,f,D){switch(f){case c.BYTE:return b.readBytes(D);case c.CHAR:return h(b.readChars(D));case c.SHORT:return u(D,b.readInt16.bind(b));case c.INT:return u(D,b.readInt32.bind(b));case c.FLOAT:return u(D,b.readFloat32.bind(b));case c.DOUBLE:return u(D,b.readFloat64.bind(b));default:d(!0,"non valid type "+f);return}}function h(b){return b.charCodeAt(b.length-1)===0?b.substring(0,b.length-1):b}function k(b,f){const D=l(f.type),V=f.size/m(D),O=new Array(V);for(let j=0;j<V;j++)O[j]=x(b,D,1);return O}function S(b,f,D){const V=l(f.type),O=f.size?f.size/m(V):1,j=D.length,K=new Array(j),H=D.recordStep;for(let F=0;F<j;F++){const B=b.offset;K[F]=x(b,V,O),b.seek(B+H)}return K}const M=0,P=10,n=11,a=12;function o(b,f){const D={recordDimension:{length:b.readUint32()}};D.version=f;const V=A(b);D.recordDimension.id=V.recordId,D.recordDimension.name=V.recordName,D.dimensions=V.dimensions,D.globalAttributes=p(b);const O=s(b,V.recordId,f);return D.variables=O.variables,D.recordDimension.recordStep=O.recordStep,D}function A(b){let f,D,V;const O=b.readUint32();if(O===M)return d(b.readUint32()!==M,"wrong empty tag for list of dimensions"),[];{d(O!==P,"wrong tag for list of dimensions");const j=b.readUint32();f=new Array(j);for(let K=0;K<j;K++){const H=_(b),F=b.readUint32();F===0&&(D=K,V=H),f[K]={name:H,size:F}}return{dimensions:f,recordId:D,recordName:V}}}function p(b){let f;const D=b.readUint32();if(D===M)return d(b.readUint32()!==M,"wrong empty tag for list of attributes"),[];{d(D!==a,"wrong tag for list of attributes");const V=b.readUint32();f=new Array(V);for(let O=0;O<V;O++){const j=_(b),K=b.readUint32();d(K<1||K>6,"non valid type "+K);const H=b.readUint32(),F=x(b,K,H);L(b),f[O]={name:j,type:T(K),value:F}}}return f}function s(b,f,D){const V=b.readUint32();let O=0,j;if(V===M)return d(b.readUint32()!==M,"wrong empty tag for list of variables"),[];{d(V!==n,"wrong tag for list of variables");const K=b.readUint32();j=new Array(K);for(let H=0;H<K;H++){const F=_(b),B=b.readUint32(),R=new Array(B);for(let it=0;it<B;it++)R[it]=b.readUint32();const Z=p(b),G=b.readUint32();d(G<1&&G>6,"non valid type "+G);const $=b.readUint32();let J=b.readUint32();D===2&&(d(J>0,"offsets larger than 4GB not supported"),J=b.readUint32()),R[0]===f&&(O+=$),j[H]={name:F,dimensions:R,attributes:Z,type:T(G),size:$,offset:J,record:R[0]===f}}}return{variables:j,recordStep:O}}class E{constructor(f){const D=new r(f);D.setBigEndian(),d(D.readChars(3)!=="CDF","should start with CDF");const V=D.readByte();d(V>2,"unknown version"),this.header=o(D,V),this.buffer=D}get version(){return this.header.version===1?"classic format":"64-bit offset format"}get recordDimension(){return this.header.recordDimension}get dimensions(){return this.header.dimensions}get globalAttributes(){return this.header.globalAttributes}get variables(){return this.header.variables}hasDataVariable(f){return this.header.variables&&this.header.variables.findIndex(D=>D.name===f)!==-1}getDataVariable(f){var D;let V;if(typeof f=="string"?V=(D=this.header.variables)===null||D===void 0?void 0:D.find(O=>O.name===f):V=f,V===void 0)throw new Error("variable not found");return this.buffer.seek(V.offset),V.record?S(this.buffer,V,this.header.recordDimension):k(this.buffer,V)}}var e=N(13239);async function i(b){const f=new E(b.buffer),D={coordinates:[],time:[],timeOffset:0,deltaTime:1};for(const V of f.getDataVariable("coordinates"))D.coordinates.push(V);if(f.hasDataVariable("velocities")){const V=[];for(const O of f.getDataVariable("velocities"))V.push(O);D.velocities=V}if(f.hasDataVariable("forces")){const V=[];for(const O of f.getDataVariable("forces"))V.push(O);D.forces=V}if(f.hasDataVariable("cell_lengths")){const V=[];for(const O of f.getDataVariable("cell_lengths"))V.push(O);D.cell_lengths=V}if(f.hasDataVariable("cell_angles")){const V=[];for(const O of f.getDataVariable("cell_angles"))V.push(O);D.cell_angles=V}if(f.hasDataVariable("time")){const V=[];for(const O of f.getDataVariable("time"))V.push(O);D.time=V}return D.time&&(D.time.length>=1&&(D.timeOffset=D.time[0]),D.time.length>=2&&(D.deltaTime=D.time[1]-D.time[0])),D}function y(b){return w.YZ.create("Parse NCTRAJ",async f=>{try{f.update({canAbort:!0,message:"Parsing trajectory..."});const D=await i(b);return e.H.success(D)}catch(D){return e.H.error(""+D)}})}})}]);
;
"use strict";(self.webpackChunksd_mol=self.webpackChunksd_mol||[]).push([[497],{3190:((Xn,Tn,Y)=>{Y.d(Tn,{p:()=>D});var C=Y(57770),R=Y(23060);const x=C.e.add,B=C.e.squaredDistance,X=C.e.distance;class D{reset(){C.e.set(this.center,0,0,0),this.radiusSq=0,this.count=0}includeStep(M){x(this.center,this.center,M),this.count++}finishedIncludeStep(){this.count!==0&&C.e.scale(this.center,this.center,1/this.count)}radiusStep(M){const I=B(M,this.center);I>this.radiusSq&&(this.radiusSq=I)}radiusSphereStep(M,I){const T=X(M,this.center)+I,L=T*T;L>this.radiusSq&&(this.radiusSq=L)}getSphere(M){return M||(M=(0,R.f)()),C.e.copy(M.center,this.center),M.radius=Math.sqrt(this.radiusSq),M}getCount(){return this.count}constructor(){this.count=0,this.center=(0,C.e)(),this.radiusSq=0}}(function($){const M=new $,I=(0,C.e)(),T=(0,C.e)();function L({x:h,y:a,z:O},c){M.reset();const r=h.length;for(let t=0;t<r;t++)C.e.set(I,h[t],a[t],O[t]),M.includeStep(I);M.finishedIncludeStep();for(let t=0;t<r;t++)C.e.set(I,h[t],a[t],O[t]),M.radiusStep(I);return C.e.copy(c.center,M.center),c.radius=Math.sqrt(M.radiusSq),c}$.fromArrays=L;function z(h,a,O){M.reset();for(let c=0;c<h;c++)a(c,I),M.includeStep(I);M.finishedIncludeStep();for(let c=0;c<h;c++)a(c,I),M.radiusStep(I);return C.e.copy(O.center,M.center),O.radius=Math.sqrt(M.radiusSq),O}$.fromProvider=z;function _(h,a,O){M.reset();for(let c=0;c<h;c++)a(c,I,T),M.includeStep(I),M.includeStep(T);M.finishedIncludeStep();for(let c=0;c<h;c++)a(c,I,T),M.radiusStep(I),M.radiusStep(T);return C.e.copy(O.center,M.center),O.radius=Math.sqrt(M.radiusSq),O}$.fromPairProvider=_})(D||(D={}))}),9262:((Xn,Tn,Y)=>{Y.d(Tn,{U:()=>_});var C=Y(57770);const R=C.e.fromArray,x=C.e.sub,B=C.e.normalize,X=C.e.isZero,D=C.e.set,$=C.e.cross,M=C.e.toArray,I=C.e.copy,T=C.e.magnitude,L=C.e.rotateAroundAxis,z=C.e.dot;function _(h,a,O,c){const r=(0,C.e)(),t=(0,C.e)(),e=(0,C.e)(),b=(0,C.e)(),S=(0,C.e)(),v=(0,C.e)();R(S,h,0),R(v,h,3),x(r,v,S),B(r,r),X(r)&&D(r,1,0,0);const P=Math.abs(r[0]),Z=Math.abs(r[1]),K=Math.abs(r[2]);P<=Z&&P<=K?D(e,1,0,0):Z<=K?D(e,0,1,0):D(e,0,0,1),$(b,r,e),B(b,b),$(e,b,r),B(e,e),M(e,a,0),M(b,O,0),I(t,r);for(let w=1;w<c;++w){w<c-1?(R(S,h,(w-1)*3),R(v,h,(w+1)*3),x(r,v,S)):(R(S,h,(w-1)*3),R(v,h,w*3),x(r,v,S)),B(r,r);const W=z(t,r);if(W<.9999){const F=(0,C.e)();if($(F,t,r),T(F)>1e-4){B(F,F);const E=Math.acos(Math.min(1,Math.max(-1,W)));L(e,e,F,E),L(b,b,F,E)}}$(b,r,e),B(b,b),$(e,b,r),B(e,e),M(e,a,w*3),M(b,O,w*3),I(t,r)}}}),10432:((Xn,Tn,Y)=>{Y.d(Tn,{O:()=>B});var C=Y(31995),R=Y(23144),x=Y(67875);function B(){return B.zero()}(function(X){function D(){const t=[.1,0,0];return t[0]=0,t}X.zero=D;function $(t,e,b){const S=D();return S[0]=t,S[1]=e,S[2]=b,S}X.create=$;function M(t,e,b,S){return t[0]=e,t[0]=b,t[0]=S,t}X.set=M;function I(t){const e=D();return e[0]=t[0],e[1]=t[1],e[2]=t[2],e}X.clone=I;function T(t,e){return t[0]=e[0],t[1]=e[1],t[2]=e[2],t}X.copy=T;function L(t){return Array.isArray(t)&&t.length===3}X.is=L;function z(t,e,b){const S=e[0],v=e[4],P=e[8],Z=e[1],K=e[5],w=e[9],W=e[2],F=e[6],E=e[10];switch(b){case"XYZ":t[1]=Math.asin((0,x.qE)(P,-1,1)),Math.abs(P)<.9999999?(t[0]=Math.atan2(-w,E),t[2]=Math.atan2(-v,S)):(t[0]=Math.atan2(F,K),t[2]=0);break;case"YXZ":t[0]=Math.asin(-(0,x.qE)(w,-1,1)),Math.abs(w)<.9999999?(t[1]=Math.atan2(P,E),t[2]=Math.atan2(Z,K)):(t[1]=Math.atan2(-W,S),t[2]=0);break;case"ZXY":t[0]=Math.asin((0,x.qE)(F,-1,1)),Math.abs(F)<.9999999?(t[1]=Math.atan2(-W,E),t[2]=Math.atan2(-v,K)):(t[1]=0,t[2]=Math.atan2(Z,S));break;case"ZYX":t[1]=Math.asin(-(0,x.qE)(W,-1,1)),Math.abs(W)<.9999999?(t[0]=Math.atan2(F,E),t[2]=Math.atan2(Z,S)):(t[0]=0,t[2]=Math.atan2(-v,K));break;case"YZX":t[2]=Math.asin((0,x.qE)(Z,-1,1)),Math.abs(Z)<.9999999?(t[0]=Math.atan2(-w,K),t[1]=Math.atan2(-W,S)):(t[0]=0,t[1]=Math.atan2(P,E));break;case"XZY":t[2]=Math.asin(-(0,x.qE)(v,-1,1)),Math.abs(v)<.9999999?(t[0]=Math.atan2(F,K),t[1]=Math.atan2(P,S)):(t[0]=Math.atan2(-w,E),t[1]=0);break;default:(0,R.dr)(b)}return t}X.fromMat4=z;const _=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];function h(t,e,b){return C.$.fromQuat(_,e),z(t,_,b)}X.fromQuat=h;function a(t,e){return M(t,e[0],e[1],e[2])}X.fromVec3=a;function O(t,e){return t[0]===e[0]&&t[1]===e[1]&&t[2]===e[2]}X.exactEquals=O;function c(t,e,b){return t[0]=e[b+0],t[1]=e[b+1],t[2]=e[b+2],t}X.fromArray=c;function r(t,e,b){return e[b+0]=t[0],e[b+1]=t[1],e[b+2]=t[2],e}X.toArray=r})(B||(B={}))}),10508:((Xn,Tn,Y)=>{Y.d(Tn,{q:()=>x});var C=Y(31995),R=Y(76082),x;(function(B){function X(f,s,i){const d=[];for(let l=0;l<s.length;l++)d[l]=s[s.length-l-1];const u=[1];for(let l=1;l<f.length;l++)u[l]=f[d[l-1]];return{dimensions:f,axisOrderFastToSlow:d,axisOrderSlowToFast:s,accessDimensions:u,defaultCtor:i||Float64Array}}function D(f,s){return{space:f,data:s}}B.create=D;function $(f,s,i){const d=X(f,s,i),{get:u,set:l,add:p,dataOffset:m,getCoords:g}=c(d);return{rank:f.length,dimensions:f,axisOrderSlowToFast:s,create:r(d),get:u,set:l,add:p,dataOffset:m,getCoords:g}}B.Space=$;function M(f){return f}B.Data1=M;function I(f,s){return $([f],[0],s)}B.Vector=I;function T(f,s,i){return $([f,s],[1,0],i)}B.ColumnMajorMatrix=T;function L(f,s,i){return $([f,s],[0,1],i)}B.RowMajorMatrix=L;function z(f,s,i){if(s.rank!==2)throw new Error("Invalid tensor rank");const d=Math.min(4,s.dimensions[0]),u=Math.min(4,s.dimensions[1]);for(let l=0;l<d;l++)for(let p=0;p<u;p++)C.$.setValue(f,l,p,s.get(i,l,p));return f}B.toMat4=z;function _(f,s,i){if(s.rank!==2)throw new Error("Invalid tensor rank");const d=Math.min(3,s.dimensions[0]),u=Math.min(3,s.dimensions[1]);for(let l=0;l<d;l++)for(let p=0;p<u;p++)R.U.setValue(f,l,p,s.get(i,l,p));return f}B.toMat3=_;function h(f,s,i){if(s.rank!==1)throw new Error("Invalid tensor rank");const d=Math.min(3,s.dimensions[0]);for(let u=0;u<d;u++)f[u]=i[u];return f}B.toVec3=h;function a(f,s,i){if(s.rank!==1)throw new Error("Invalid tensor rank");const d=Math.min(4,s.dimensions[0]);for(let u=0;u<d;u++)f[u]=i[u];return f}B.toVec4=a;function O(f,s){const i=f.length;if(i!==s.length)return!1;for(let d=0;d<i;d++)if(f[d]!==s[d])return!1;return!0}B.areEqualExact=O;function c(f){const{dimensions:s,axisOrderFastToSlow:i}=f;switch(s.length){case 1:return{get:(d,u)=>d[u],set:(d,u,l)=>d[u]=l,add:(d,u,l)=>d[u]+=l,dataOffset:d=>d,getCoords:(d,u)=>(u[0]=d,u)};case 2:{if(i[0]===0&&i[1]===1){const d=s[0];return{get:(u,l,p)=>u[p*d+l],set:(u,l,p,m)=>u[p*d+l]=m,add:(u,l,p,m)=>u[p*d+l]+=m,dataOffset:(u,l)=>l*d+u,getCoords:(u,l)=>(l[0]=u%d,l[1]=Math.floor(u/d),l)}}if(i[0]===1&&i[1]===0){const d=s[1];return{get:(u,l,p)=>u[l*d+p],set:(u,l,p,m)=>u[l*d+p]=m,add:(u,l,p,m)=>u[l*d+p]+=m,dataOffset:(u,l)=>u*d+l,getCoords:(u,l)=>(l[0]=Math.floor(u/d),l[1]=u%d,l)}}throw new Error("bad axis order")}case 3:{if(i[0]===0&&i[1]===1&&i[2]===2){const d=s[0],u=s[1],l=d*u;return{get:(p,m,g,k)=>p[m+g*d+k*l],set:(p,m,g,k,J)=>p[m+g*d+k*l]=J,add:(p,m,g,k,J)=>p[m+g*d+k*l]+=J,dataOffset:(p,m,g)=>p+m*d+g*l,getCoords:(p,m)=>{const g=Math.floor(p/d);return m[0]=p%d,m[1]=g%u,m[2]=Math.floor(g/u),m}}}if(i[0]===0&&i[1]===2&&i[2]===1){const d=s[0],u=s[2],l=d*u;return{get:(p,m,g,k)=>p[m+k*d+g*l],set:(p,m,g,k,J)=>p[m+k*d+g*l]=J,add:(p,m,g,k,J)=>p[m+k*d+g*l]+=J,dataOffset:(p,m,g)=>p+g*d+m*l,getCoords:(p,m)=>{const g=Math.floor(p/d);return m[0]=p%d,m[1]=Math.floor(g/u),m[2]=g%u,m}}}if(i[0]===1&&i[1]===0&&i[2]===2){const d=s[1],u=s[0],l=d*u;return{get:(p,m,g,k)=>p[g+m*d+k*l],set:(p,m,g,k,J)=>p[g+m*d+k*l]=J,add:(p,m,g,k,J)=>p[g+m*d+k*l]+=J,dataOffset:(p,m,g)=>m+p*d+g*l,getCoords:(p,m)=>{const g=Math.floor(p/d);return m[0]=g%u,m[1]=p%d,m[2]=Math.floor(g/u),m}}}if(i[0]===1&&i[1]===2&&i[2]===0){const d=s[1],u=s[2],l=d*u;return{get:(p,m,g,k)=>p[g+k*d+m*l],set:(p,m,g,k,J)=>p[g+k*d+m*l]=J,add:(p,m,g,k,J)=>p[g+k*d+m*l]+=J,dataOffset:(p,m,g)=>m+g*d+p*l,getCoords:(p,m)=>{const g=Math.floor(p/d);return m[0]=Math.floor(g/u),m[1]=p%d,m[2]=g%u,m}}}if(i[0]===2&&i[1]===0&&i[2]===1){const d=s[2],u=s[0],l=d*u;return{get:(p,m,g,k)=>p[k+m*d+g*l],set:(p,m,g,k,J)=>p[k+m*d+g*l]=J,add:(p,m,g,k,J)=>p[k+m*d+g*l]+=J,dataOffset:(p,m,g)=>g+p*d+m*l,getCoords:(p,m)=>{const g=Math.floor(p/d);return m[0]=g%u,m[1]=Math.floor(g/u),m[2]=p%d,m}}}if(i[0]===2&&i[1]===1&&i[2]===0){const d=s[2],u=s[1],l=d*u;return{get:(p,m,g,k)=>p[k+g*d+m*l],set:(p,m,g,k,J)=>p[k+g*d+m*l]=J,add:(p,m,g,k,J)=>p[k+g*d+m*l]+=J,dataOffset:(p,m,g)=>g+m*d+p*l,getCoords:(p,m)=>{const g=Math.floor(p/d);return m[0]=Math.floor(g/u),m[1]=g%u,m[2]=p%d,m}}}throw new Error("bad axis order")}default:return{get:(d,...u)=>d[t(f,u)],set:(d,...u)=>d[t(f,u)]=u[u.length-1],add:(d,...u)=>d[t(f,u)]+=u[u.length-1],dataOffset:(...d)=>t(f,d),getCoords:(d,u)=>e(f,d,u)}}}function r(f){const{dimensions:s}=f;let i=1;for(let d=0,u=s.length;d<u;d++)i*=s[d];return d=>new(d||f.defaultCtor)(i)}function t(f,s){const{accessDimensions:i,axisOrderFastToSlow:d}=f,u=i.length-1;let l=i[u]*s[d[u]];for(let p=u-1;p>=0;p--)l=(l+s[d[p]])*i[p];return l}function e(f,s,i){const{dimensions:d,axisOrderFastToSlow:u}=f,l=d.length;let p=s;for(let m=0;m<l;m++){const g=d[u[m]];i[u[m]]=p%g,p=Math.floor(p/g)}return i[u[l+1]]=p,i}function b(f){const s=[];for(let i=0;i<f.length;i++)s[i]=f[f.length-i-1];return s}B.invertAxisOrder=b;function S(f,s){const i=[];for(let d=0;d<f.length;d++)i[d]=f[s[d]];return i}function v(f){const s=new Int32Array(f.length);for(let i=0;i<f.length;i++)s[f[i]]=i;return i=>S(i,s)}B.convertToCanonicalAxisIndicesFastToSlow=v;function P(f){const s=new Int32Array(f.length);for(let i=0;i<f.length;i++)s[f[f.length-i-1]]=i;return i=>S(i,s)}B.convertToCanonicalAxisIndicesSlowToFast=P;function Z(f,s){const[i]=f.space.dimensions,{data:d}=f,u=new Uint8Array(d.length);let l=-1;if(d[0]<s)for(let p=0;p<i&&d[p]<s;p++)u[p]=1,l=p;if(d[i-1]<s)for(let p=i-1;p>l&&d[p]<s;p--)u[p]=1;return u}function K(f,s){const[i,d]=f.space.dimensions,{dataOffset:u,getCoords:l}=f.space,{data:p}=f,m=new Uint8Array(p.length),g=[],k=[0,0],J=i-1,ln=d-1,cn=(dn,Pn)=>dn===0||Pn===0||dn===J||Pn===ln;for(let dn=0;dn<d;dn++)for(let Pn=0;Pn<i;Pn++){const Cn=u(Pn,dn);if(!m[Cn]&&p[Cn]<s&&cn(Pn,dn))for(g.push(Cn);g.length>0;){const yn=g.pop();if(m[yn])continue;m[yn]=1,l(yn,k);const[fn,On]=k;if(fn>0){const En=u(fn-1,On);!m[En]&&p[En]<s&&g.push(En)}if(fn<J){const En=u(fn+1,On);!m[En]&&p[En]<s&&g.push(En)}if(On>0){const En=u(fn,On-1);!m[En]&&p[En]<s&&g.push(En)}if(On<ln){const En=u(fn,On+1);!m[En]&&p[En]<s&&g.push(En)}}}return m}function w(f,s){const[i,d,u]=f.space.dimensions,{dataOffset:l,getCoords:p}=f.space,m=[],g=[0,0,0],k=i-1,J=d-1,ln=u-1,cn=(Cn,yn,fn)=>Cn===0||yn===0||fn===0||Cn===k||yn===J||fn===ln,{data:dn}=f,Pn=new Uint8Array(dn.length);for(let Cn=0;Cn<u;Cn++)for(let yn=0;yn<d;yn++)for(let fn=0;fn<i;fn++){const On=l(fn,yn,Cn);if(dn[On]<s&&cn(fn,yn,Cn)&&!Pn[On])for(m.push(On);m.length>0;){const En=m.pop();if(Pn[En])continue;Pn[En]=1,p(En,g);const[A,q,nn]=g;if(A>0){const xn=l(A-1,q,nn);!Pn[xn]&&dn[xn]<s&&m.push(xn)}if(A<k){const xn=l(A+1,q,nn);!Pn[xn]&&dn[xn]<s&&m.push(xn)}if(q>0){const xn=l(A,q-1,nn);!Pn[xn]&&dn[xn]<s&&m.push(xn)}if(q<J){const xn=l(A,q+1,nn);!Pn[xn]&&dn[xn]<s&&m.push(xn)}if(nn>0){const xn=l(A,q,nn-1);!Pn[xn]&&dn[xn]<s&&m.push(xn)}if(nn<ln){const xn=l(A,q,nn+1);!Pn[xn]&&dn[xn]<s&&m.push(xn)}}}return Pn}function W(f,s){switch(f.space.dimensions.length){case 1:return Z(f,s);case 2:return K(f,s);case 3:return w(f,s);default:throw new Error("Floodfill only implemented for rank-1, rank-2 and rank-3 tensors.")}}B.floodfill=W;function F(f,s,i,d){const{dataOffset:u}=d.space,l=s*2;switch(d.space.dimensions.length){case 1:return f==="outside"?(p,m)=>{const g=p[m];return g<s&&i[m]?l:g}:(p,m)=>{const g=p[m];return g<s&&!i[m]?l:g};case 2:return f==="outside"?(p,m,g)=>{const k=u(m,g),J=p[k];return J<s&&i[k]?l:J}:(p,m,g)=>{const k=u(m,g),J=p[k];return J<s&&!i[k]?l:J};case 3:return f==="outside"?(p,m,g,k)=>{const J=u(m,g,k),ln=p[J];return ln<s&&i[J]?l:ln}:(p,m,g,k)=>{const J=u(m,g,k),ln=p[J];return ln<s&&!i[J]?l:ln};default:throw new Error("Floodfill only implemented for rank-1, rank-2 and rank-3 tensors.")}}function E(f,s,i){const d=W(f,s),u={...f.space,get:F(i,s,d,f)};return B.create(u,f.data)}B.createFloodfilled=E})(x||(x={}))}),11811:((Xn,Tn,Y)=>{Y.d(Tn,{a:()=>C});function C(x,B,X,D,$,M,I){for(let T=0;T<B;T++){for(let L=0;L<X;L++)D[L]=x[L*B+T];R(D,$,M,I,X);for(let L=0;L<X;L++)x[L*B+T]=$[L]}for(let T=0;T<X;T++){for(let L=0;L<B;L++)D[L]=x[T*B+L];R(D,$,M,I,B);for(let L=0;L<B;L++)x[T*B+L]=Math.sqrt($[L])}}function R(x,B,X,D,$){X[0]=0,D[0]=Number.MIN_SAFE_INTEGER,D[1]=Number.MAX_SAFE_INTEGER;for(let M=1,I=0;M<$;M++){let T=(x[M]+M*M-(x[X[I]]+X[I]*X[I]))/(2*M-2*X[I]);for(;T<=D[I];)I--,T=(x[M]+M*M-(x[X[I]]+X[I]*X[I]))/(2*M-2*X[I]);I++,X[I]=M,D[I]=T,D[I+1]=Number.MAX_SAFE_INTEGER}for(let M=0,I=0;M<$;M++){for(;D[I+1]<M;)I++;B[M]=(M-X[I])*(M-X[I])+x[X[I]]}}}),20384:((Xn,Tn,Y)=>{Y.d(Tn,{H:()=>$});var C=Y(57770);const R=1e-8,x=(0,C.e)(),B=(0,C.e)(),X=(0,C.e)(),D=(0,C.e)();function $(T){const L=T.length;if(L<4)return{indices:[]};const z=I(T);if(!z)return{indices:[]};const[_,h,a,O]=z;C.e.sub(x,T[h],T[_]),C.e.sub(B,T[a],T[_]),C.e.cross(X,x,B),C.e.sub(D,T[O],T[_]);const c=C.e.dot(X,D);let r;c>0?r=[[_,a,h],[_,h,O],[h,a,O],[_,O,a]]:r=[[_,h,a],[_,O,h],[h,O,a],[_,a,O]];for(let e=0;e<L;++e){if(e===_||e===h||e===a||e===O)continue;const b=T[e],S=[];let v=!1;for(let K=0;K<r.length;K++){const w=r[K];M(T,w,b)?(S.push(!0),v=!0):S.push(!1)}if(!v)continue;const P=[];for(let K=0;K<r.length;K++){if(!S[K])continue;const w=r[K];for(let W=0;W<3;W++){const F=w[W],E=w[(W+1)%3];let f=!1;for(let s=0;s<r.length;s++){if(S[s])continue;const i=r[s];for(let d=0;d<3;d++)if(i[d]===E&&i[(d+1)%3]===F){f=!0;break}if(f)break}f&&P.push([F,E])}}const Z=[];for(let K=0;K<r.length;K++)S[K]||Z.push(r[K]);for(const[K,w]of P)Z.push([K,w,e]);r=Z}const t=[];for(const e of r)t.push(e[0],e[1],e[2]);return{indices:t}}function M(T,L,z){const _=T[L[0]],h=T[L[1]],a=T[L[2]];return C.e.sub(x,h,_),C.e.sub(B,a,_),C.e.cross(X,x,B),C.e.sub(D,z,_),C.e.dot(X,D)>R}function I(T){const L=T.length,z=0;let _=-1;for(let r=1;r<L;r++)if(C.e.distance(T[z],T[r])>R){_=r;break}if(_<0)return null;let h=-1,a=0;for(let r=0;r<L;r++){if(r===z||r===_)continue;C.e.sub(x,T[_],T[z]),C.e.sub(B,T[r],T[z]),C.e.cross(X,x,B);const t=C.e.magnitude(X);t>a&&(a=t,h=r)}if(h<0||a<R)return null;let O=-1,c=0;C.e.sub(x,T[_],T[z]),C.e.sub(B,T[h],T[z]),C.e.cross(X,x,B),C.e.normalize(X,X);for(let r=0;r<L;r++){if(r===z||r===_||r===h)continue;C.e.sub(D,T[r],T[z]);const t=Math.abs(C.e.dot(X,D));t>c&&(c=t,O=r)}return O<0||c<R?null:[z,_,h,O]}}),20698:((Xn,Tn,Y)=>{Y.d(Tn,{c:()=>R});var C=Y(34702),R;(function($){function M(T){return{size:T,matrix:C.u.create(T,T),eigenValues:new Float64Array(T),D:new Float64Array(T),E:new Float64Array(T)}}$.createCache=M;function I(T){x(T.size,T.matrix.data,T.eigenValues,T.D,T.E)}$.compute=I})(R||(R={}));function x($,M,I,T,L){for(let _=0;_<$;_++)L[_]=0;const z=$-1;for(let _=0;_<$;_++)T[_]=M[_*$+z];B(M,T,L,$),X(M,T,L,$);for(let _=0;_<$;_++)I[_]=T[_]}function B($,M,I,T){for(let L=T-1;L>0;L--){let z=0,_=0;for(let h=0;h<L;h++)z=z+Math.abs(M[h]);if(z===0){I[L]=M[L-1];for(let h=0;h<L;h++)M[h]=$[h*T+L-1],$[h*T+L]=0,$[L*T+h]=0}else{for(let c=0;c<L;c++)M[c]/=z,_+=M[c]*M[c];let h=M[L-1],a=Math.sqrt(_);h>0&&(a=-a),I[L]=z*a,_=_-h*a,M[L-1]=h-a;for(let c=0;c<L;c++)I[c]=0;for(let c=0;c<L;c++){h=M[c],$[L*T+c]=h,a=I[c]+$[c*T+c]*h;for(let r=c+1;r<=L-1;r++)a+=$[c*T+r]*M[r],I[r]+=$[c*T+r]*h;I[c]=a}h=0;for(let c=0;c<L;c++)I[c]/=_,h+=I[c]*M[c];const O=h/(_+_);for(let c=0;c<L;c++)I[c]-=O*M[c];for(let c=0;c<L;c++){h=M[c],a=I[c];for(let r=c;r<=L-1;r++)$[c*T+r]-=h*I[r]+a*M[r];M[c]=$[c*T+L-1],$[c*T+L]=0}}M[L]=_}for(let L=0;L<T-1;L++){$[L*T+T-1]=$[L*T+L],$[L*T+L]=1;const z=M[L+1];if(z!==0){for(let _=0;_<=L;_++)M[_]=$[(L+1)*T+_]/z;for(let _=0;_<=L;_++){let h=0;for(let a=0;a<=L;a++)h+=$[(L+1)*T+a]*$[_*T+a];for(let a=0;a<=L;a++)$[_*T+a]-=h*M[a]}}for(let _=0;_<=L;_++)$[(L+1)*T+_]=0}for(let L=0;L<T;L++)M[L]=$[L*T+T-1],$[L*T+T-1]=0;$[T*T-1]=1,I[0]=0}function X($,M,I,T){for(let a=1;a<T;a++)I[a-1]=I[a];I[T-1]=0;let z=0,_=0;const h=Math.pow(2,-53);for(let a=0;a<T;a++){_=Math.max(_,Math.abs(M[a])+Math.abs(I[a]));let O=a;for(;O<T&&!(Math.abs(I[O])<=h*_);)O++;if(O>a){let c=0;do{c=c+1;let r=M[a],t=(M[a+1]-r)/(2*I[a]),e=D(t,1);t<0&&(e=-e),M[a]=I[a]/(t+e),M[a+1]=I[a]*(t+e);const b=M[a+1];let S=r-M[a];for(let F=a+2;F<T;F++)M[F]-=S;z=z+S,t=M[O];let v=1,P=v,Z=v;const K=I[a+1];let w=0,W=0;for(let F=O-1;F>=a;F--){Z=P,P=v,W=w,r=v*I[F],S=v*t,e=D(t,I[F]),I[F+1]=w*e,w=I[F]/e,v=t/e,t=v*M[F]-w*r,M[F+1]=S+w*(v*r+w*M[F]);for(let E=0;E<T;E++)S=$[(F+1)*T+E],$[(F+1)*T+E]=w*$[F*T+E]+v*S,$[F*T+E]=v*$[F*T+E]-w*S}if(t=-w*W*Z*K*I[a]/b,I[a]=w*t,M[a]=v*t,c>=1e3)throw new Error("SVD: Not converging.")}while(Math.abs(I[a])>h*_)}M[a]=M[a]+z,I[a]=0}for(let a=0;a<T-1;a++){let O=a,c=M[a];for(let r=a+1;r<T;r++)M[r]<c&&(O=r,c=M[r]);if(O!==a){M[O]=M[a],M[a]=c;for(let r=0;r<T;r++)c=$[a*T+r],$[a*T+r]=$[O*T+r],$[O*T+r]=c}}}function D($,M){return Math.sqrt($*$+M*M)}}),22646:((Xn,Tn,Y)=>{Y.d(Tn,{H:()=>B,N7:()=>$,TY:()=>D,fC:()=>C,k4:()=>M,pu:()=>x,r6:()=>X});const C=Math.PI/2,R=Math.PI/180;function x(I){return I*R}function B(I){return I/R}function X(I){return I!==0&&(I&I-1)===0}function D(...I){let T=0,L=0;for(let z=0,_=I.length;z<_;++z){const h=I[z],a=Math.abs(h);a>L&&(T=h,L=a)}return T}function $(I,T){return I*T}function M(I){let T=0,L=0,z=0,_=-1;const h=I*2+1,a=h/2,O=[];for(let c=Math.pow(h,2);c>0;--c){if(-a<T&&T<=a&&-a<L&&L<=a&&O.push([T,L]),T===L||T<0&&T===-L||T>0&&T===1-L){const r=z;z=-_,_=r}T+=z,L+=_}return O}}),23060:((Xn,Tn,Y)=>{Y.d(Tn,{f:()=>$});var C=Y(15029),R=Y(69708),x=Y(98222),B=Y(57770),X=Y(31995),D=Y(71e3);function $(){return $.zero()}(function(M){function I(m){return m.extrema!==void 0}M.hasExtrema=I;function T(m,g){return{center:m,radius:g}}M.create=T;function L(){return{center:(0,B.e)(),radius:0}}M.zero=L;function z(m){const g=T(B.e.clone(m.center),m.radius);return I(m)&&(g.extrema=m.extrema.map(k=>B.e.clone(k))),g}M.clone=z;function _(m,g,k){return B.e.copy(m.center,g),m.radius=k,m}M.set=_;function h(m,g){return B.e.copy(m.center,g.center),m.radius=g.radius,I(g)&&a(m,g.extrema.map(k=>B.e.clone(k))),m}M.copy=h;function a(m,g){return m.extrema!==void 0?(m.extrema.length=0,m.extrema.push(...g)):m.extrema=g,m}M.setExtrema=a;function O(m){const{x:g,y:k,z:J,indices:ln}=m;let cn=0,dn=0,Pn=0,Cn=0;const yn=C.C.size(ln);for(let fn=0;fn<yn;fn++){const On=C.C.getAt(ln,fn);cn+=g[On],dn+=k[On],Pn+=J[On]}yn>0&&(cn/=yn,dn/=yn,Pn/=yn);for(let fn=0;fn<yn;fn++){const On=C.C.getAt(ln,fn),En=g[On]-cn,A=k[On]-dn,q=J[On]-Pn,nn=En*En+A*A+q*q;nn>Cn&&(Cn=nn)}return{center:B.e.create(cn,dn,Pn),radius:Math.sqrt(Cn)}}M.computeBounding=O;function c(m,g,k){return B.e.transformMat4(m.center,g.center,k),m.radius=g.radius*X.$.getMaxScaleOnAxis(k),I(g)&&a(m,g.extrema.map(J=>B.e.transformMat4((0,B.e)(),J,k))),m}M.transform=c;function r(m,g,k){return B.e.add(m.center,g.center,k),I(g)&&a(m,g.extrema.map(J=>B.e.add((0,B.e)(),J,k))),m}M.translate=r;function t(m,g,k){return B.e.scale(m.center,g.center,k),m.radius=g.radius*k,I(g)&&a(m,g.extrema.map(J=>B.e.scale((0,B.e)(),J,k))),m}M.scale=t;function e(m,g,k){return B.e.scale(m.center,g.center,k),m.radius=g.radius*k,m}M.scaleNX=e;function b(m,g,k){return B.e.toArray(m.center,g,k),g[k+3]=m.radius,g}M.toArray=b;function S(m,g,k){return B.e.fromArray(m.center,g,k),m.radius=g[k+3],m}M.fromArray=S;function v(m,g){return B.e.scale(m.center,B.e.add(m.center,g.max,g.min),.5),m.radius=B.e.distance(m.center,g.max),M.setExtrema(m,[B.e.create(g.min[0],g.min[1],g.min[2]),B.e.create(g.max[0],g.max[1],g.max[2]),B.e.create(g.max[0],g.min[1],g.min[2]),B.e.create(g.min[0],g.max[1],g.max[2]),B.e.create(g.min[0],g.min[1],g.max[2]),B.e.create(g.max[0],g.min[1],g.max[2]),B.e.create(g.max[0],g.max[1],g.min[2]),B.e.create(g.min[0],g.max[1],g.min[2])]),m}M.fromBox3D=v;function P(m,g){return B.e.copy(m.center,g.origin),m.radius=Math.max(B.e.magnitude(g.dirA),B.e.magnitude(g.dirB),B.e.magnitude(g.dirC)),m}M.fromAxes3D=P;const Z=(0,B.e)();function K(m,g,k){const[J,ln,cn]=g,dn=B.e.create(0,0,0);B.e.transformMat4(dn,dn,k);const Pn=B.e.create(J,ln,cn);B.e.transformMat4(Pn,Pn,k);const Cn=B.e.create(J,0,0);B.e.transformMat4(Cn,Cn,k);const yn=B.e.create(0,ln,cn);B.e.transformMat4(yn,yn,k);const fn=B.e.create(0,0,cn);B.e.transformMat4(fn,fn,k);const On=B.e.create(J,0,cn);B.e.transformMat4(On,On,k);const En=B.e.create(J,ln,0);B.e.transformMat4(En,En,k);const A=B.e.create(0,ln,0);B.e.transformMat4(A,A,k),B.e.add(Z,dn,Pn),B.e.scale(Z,Z,.5);const q=Math.max(B.e.distance(dn,Pn),B.e.distance(Cn,yn));return M.set(m,Z,q/2),M.setExtrema(m,[dn,Pn,Cn,yn,fn,On,En,A]),m}M.fromDimensionsAndTransform=K;const w=(0,B.e)();function W(m,g,k){return B.e.distance(g.center,k)<g.radius?M.copy(m,g):(B.e.sub(w,g.center,k),B.e.sub(w,g.center,w),B.e.setMagnitude(w,w,g.radius),B.e.scale(m.center,B.e.add(w,w,k),.5),m.radius=B.e.distance(m.center,k),m)}M.addVec3=W;function F(m,g,k){return B.e.copy(m.center,g.center),m.radius=Math.max(g.radius,B.e.distance(g.center,k.center)+k.radius),I(g)&&I(k)&&a(m,[...g.extrema.map(J=>B.e.clone(J)),...k.extrema.map(J=>B.e.clone(J))]),m}M.expandBySphere=F;const E=(0,B.e)();function f(m,g,k){var J,ln;if(B.e.copy(m.center,g.center),m.radius=g.radius+k,g.radius<1e-12||((ln=(J=g.extrema)===null||J===void 0?void 0:J.length)!==null&&ln!==void 0?ln:0)<=1)return m.extrema=void 0,m;if(I(g)){const cn=new Float32Array(g.extrema.length*3);for(let Pn=0;Pn<g.extrema.length;Pn++)B.e.toArray(g.extrema[Pn],cn,Pn*3);const dn=x.c.calculateMomentsAxes(cn);R.n.scale(dn,R.n.normalize(dn,dn),k),a(m,g.extrema.map(Pn=>{B.e.normalize(E,B.e.sub(E,Pn,g.center));const Cn=B.e.clone(Pn),yn=B.e.dot(E,dn.dirA)<0?-1:1;B.e.scaleAndAdd(Cn,Cn,dn.dirA,yn);const fn=B.e.dot(E,dn.dirB)<0?-1:1;B.e.scaleAndAdd(Cn,Cn,dn.dirB,fn);const On=B.e.dot(E,dn.dirC)<0?-1:1;return B.e.scaleAndAdd(Cn,Cn,dn.dirC,On),B.e.distance(m.center,Cn)>m.radius&&(g.extrema.length>=14&&B.e.normalize(E,B.e.sub(E,Cn,g.center)),B.e.scaleAndAdd(Cn,m.center,E,m.radius)),Cn}))}return m}M.expand=f;function s(m,g){return m.radius===g.radius&&B.e.exactEquals(m.center,g.center)}M.exactEquals=s;function i(m,g){const k=m.radius,J=g.radius;return Math.abs(k-J)<=D.p*Math.max(1,Math.abs(k),Math.abs(J))&&B.e.equals(m.center,g.center)}M.equals=i;function d(m,g){if(I(g)){for(const k of g.extrema)if(B.e.distance(m.center,k)>m.radius)return!1;return!0}else return B.e.distance(m.center,g.center)+g.radius<=m.radius}M.includes=d;function u(m,g){return B.e.distance(m.center,g.center)<=m.radius+g.radius}M.overlaps=u;function l(m,g){return B.e.distance(m.center,g.center)-m.radius+g.radius}M.distance=l;function p(m,g){const{center:k,radius:J}=m;return B.e.distance(g,k)-J}M.distanceToVec=p})($||($={}))}),24711:((Xn,Tn,Y)=>{Y.d(Tn,{E:()=>M});var C=Y(69426),R=Y(29438),x=Y(35427),B=Y(42478),X=Y(38381),D=Y(95026),$=Y(52607);function M(K,w,W){return new I(K,w,W)}class I{find(w,W,F,E,f){this.ctx.x=w,this.ctx.y=W,this.ctx.z=F,this.ctx.radius=E,this.ctx.isCheck=!1;const s=f??this.result;return h(this.ctx,s),s}nearest(w,W,F,E=1,f,s){this.ctx.x=w,this.ctx.y=W,this.ctx.z=F,this.ctx.k=E,this.ctx.stopIf=f;const i=s??this.result;return Z(this.ctx,i),i}check(w,W,F,E){return this.ctx.x=w,this.ctx.y=W,this.ctx.z=F,this.ctx.radius=E,this.ctx.isCheck=!0,h(this.ctx,this.result)}approxNearest(w,W,F,E,f){this.ctx.x=w,this.ctx.y=W,this.ctx.z=F,this.ctx.radius=E,this.ctx.isCheck=!1;const s=f??this.result;return c(this.ctx,s),s}constructor(w,W,F){const E=z(w,W,F);this.ctx=_(E),this.boundary={box:E.boundingBox,sphere:E.boundingSphere},this.buckets={offset:E.bucketOffset,count:E.bucketCounts,array:E.bucketArray},this.result=C.Q.create()}}function T(K){const{expandedBox:w,size:[W,F,E],data:{x:f,y:s,z:i,radius:d,indices:u},elementCount:l,delta:p}=K,m=W*F*E,{min:[g,k,J]}=w;let ln=0,cn=0;const dn=new Uint32Array(m),Pn=new Int32Array(l);for(let En=0;En<l;En++){const A=B.CD.getAt(u,En),q=Math.floor((f[A]-g)/p[0]),nn=Math.floor((s[A]-k)/p[1]),xn=Math.floor((i[A]-J)/p[2]),zn=(q*F+nn)*E+xn;(dn[zn]+=1)===1&&(cn+=1),Pn[En]=zn}if(d)for(let En=0;En<l;En++){const A=B.CD.getAt(u,En);d[A]>ln&&(ln=d[A])}const Cn=new Int32Array(cn);for(let En=0,A=0;En<m;En++){const q=dn[En];q>0&&(dn[En]=A+1,Cn[A]=q,A+=1)}const yn=new Uint32Array(cn);for(let En=1;En<cn;++En)yn[En]+=yn[En-1]+Cn[En-1];const fn=new Int32Array(cn),On=new Int32Array(l);for(let En=0;En<l;En++){const A=dn[Pn[En]];if(A>0){const q=A-1;On[yn[q]+fn[q]]=En,fn[q]+=1}}return{size:K.size,bucketArray:On,bucketCounts:Cn,bucketOffset:yn,grid:dn,delta:p,min:K.expandedBox.min,data:K.data,maxRadius:ln,expandedBox:K.expandedBox,boundingBox:K.boundingBox,boundingSphere:K.boundingSphere}}const L=2**24;function z(K,w,W){const F=R.D.expand((0,R.D)(),w.box,x.eB.create(.5,.5,.5)),{indices:E}=K,f=R.D.size((0,x.eB)(),F);let s,i;const d=B.CD.size(E),u=typeof W=="number"?W:32,l=Array.isArray(W)&&W;if(l&&!x.eB.isZero(l))i=[Math.ceil(f[0]/l[0]),Math.ceil(f[1]/l[1]),Math.ceil(f[2]/l[2])],s=l;else if(d>0){const k=Math.ceil(d/u),J=Math.pow(k/(f[0]*f[1]*f[2]),1/3);i=[Math.ceil(f[0]*J),Math.ceil(f[1]*J),Math.ceil(f[2]*J)],s=[f[0]/i[0],f[1]/i[1],f[2]/i[2]]}else s=f,i=[1,1,1];const p=i[0]*i[1]*i[2];if(p>L){const k=Math.cbrt(p/L);i=[Math.ceil(i[0]/k),Math.ceil(i[1]/k),Math.ceil(i[2]/k)],s=[f[0]/i[0],f[1]/i[1],f[2]/i[2]]}const m={x:K.x,y:K.y,z:K.z,indices:E,radius:K.radius},g={size:i,data:m,expandedBox:F,boundingBox:w.box,boundingSphere:w.sphere,elementCount:d,delta:s};return T(g)}function _(K){return{grid:K,x:.1,y:.1,z:.1,k:1,stopIf:void 0,radius:.1,isCheck:!1}}function h(K,w){const{min:W,size:[F,E,f],bucketOffset:s,bucketCounts:i,bucketArray:d,grid:u,data:{x:l,y:p,z:m,indices:g,radius:k},delta:J,maxRadius:ln}=K.grid,{radius:cn,isCheck:dn,x:Pn,y:Cn,z:yn}=K,fn=cn+ln,On=fn*fn;C.Q.reset(w);const En=Math.max(0,Math.floor((Pn-fn-W[0])/J[0])),A=Math.max(0,Math.floor((Cn-fn-W[1])/J[1])),q=Math.max(0,Math.floor((yn-fn-W[2])/J[2])),nn=Math.min(F-1,Math.floor((Pn+fn-W[0])/J[0])),xn=Math.min(E-1,Math.floor((Cn+fn-W[1])/J[1])),zn=Math.min(f-1,Math.floor((yn+fn-W[2])/J[2]));if(En>nn||A>xn||q>zn)return!1;for(let Sn=En;Sn<=nn;Sn++)for(let jn=A;jn<=xn;jn++)for(let j=q;j<=zn;j++){const H=u[(Sn*E+jn)*f+j];if(H===0)continue;const en=H-1,Q=s[en],on=i[en],_n=Q+on;for(let un=Q;un<_n;un++){const An=B.CD.getAt(g,d[un]),vn=l[An]-Pn,Un=p[An]-Cn,$n=m[An]-yn,qn=vn*vn+Un*Un+$n*$n;if(qn<=On){if(ln>0&&Math.sqrt(qn)-k[An]>cn)continue;if(dn)return!0;C.Q.add(w,d[un],qn)}}}return w.count>0}function a(K){const w=[],W=K*2+1;for(let F=0;F<W;++F)for(let E=0;E<W;++E)for(let f=0;f<W;++f)w.push(x.eB.create(F-K,E-K,f-K));return w.sort((F,E)=>x.eB.squaredMagnitude(F)-x.eB.squaredMagnitude(E)),w.flat()}const O=(0,D.E)(a);function c(K,w){const{min:W,size:[F,E,f],bucketOffset:s,bucketCounts:i,bucketArray:d,grid:u,data:{x:l,y:p,z:m,indices:g},delta:k}=K.grid,{radius:J,x:ln,y:cn,z:dn}=K,Pn=J*J;C.Q.reset(w);const Cn=Math.max(0,Math.floor((ln-J-W[0])/k[0])),yn=Math.max(0,Math.floor((cn-J-W[1])/k[1])),fn=Math.max(0,Math.floor((dn-J-W[2])/k[2])),On=Math.min(F-1,Math.floor((ln+J-W[0])/k[0])),En=Math.min(E-1,Math.floor((cn+J-W[1])/k[1])),A=Math.min(f-1,Math.floor((dn+J-W[2])/k[2]));if(Cn>On||yn>En||fn>A)return!1;const q=Math.floor((ln-W[0])/k[0]),nn=Math.floor((cn-W[1])/k[1]),xn=Math.floor((dn-W[2])/k[2]),zn=O(Math.max(On-Cn,En-yn,A-fn)+1);for(let Sn=0,jn=zn.length;Sn<jn;Sn+=3){const j=q+zn[Sn],H=nn+zn[Sn+1],en=xn+zn[Sn+2];if(j<Cn||j>On||H<yn||H>En||en<fn||en>A)continue;const Q=u[(j*E+H)*f+en];if(Q===0)continue;const on=Q-1,_n=s[on],un=i[on],An=_n+un;let vn=Number.MAX_VALUE;for(let Un=_n;Un<An;Un++){const $n=B.CD.getAt(g,d[Un]),qn=l[$n]-ln,kn=p[$n]-cn,Hn=m[$n]-dn,n=qn*qn+kn*kn+Hn*Hn;n<=Pn&&n<vn&&(C.Q.add(w,d[Un],n),vn=n)}if(vn!==Number.MAX_VALUE)return!0}return w.count>0}const r=(0,$.U)(),t=new Set,e=new Set,b=[.1],S=[.1],v=[.1],P=new X.h;function Z(K,w){const{min:W,expandedBox:F,boundingSphere:{center:E},size:[f,s,i],bucketOffset:d,bucketCounts:u,bucketArray:l,grid:p,data:{x:m,y:g,z:k,indices:J,radius:ln},delta:cn,maxRadius:dn}=K.grid,{x:Pn,y:Cn,z:yn,k:fn,stopIf:On}=K,En=B.CD.size(J);if(C.Q.reset(w),En===0||fn<=0)return!1;let A,q,nn,xn=!1,zn=1,Sn=!0,jn=0,j=b,H=S,en=0,Q=!0,on,_n=!1;const un=v,An=dn*dn;j.length=0,un.length=0,t.clear(),P.clear(),x.eB.set(r.origin,Pn,Cn,yn),R.D.containsVec3(F,r.origin)?(A=Math.floor((Pn-W[0])/cn[0]),q=Math.floor((Cn-W[1])/cn[1]),nn=Math.floor((yn-W[2])/cn[2])):($.U.targetTo(r,r,E),$.U.intersectBox3D(r.origin,r,F),A=Math.max(0,Math.min(f-1,Math.floor((r.origin[0]-W[0])/cn[0]))),q=Math.max(0,Math.min(s-1,Math.floor((r.origin[1]-W[1])/cn[1]))),nn=Math.max(0,Math.min(i-1,Math.floor((r.origin[2]-W[2])/cn[2]))));const vn=dn!==0?Math.max(1,Math.min(f-1,Math.ceil(dn/cn[0]))):1,Un=dn!==0?Math.max(1,Math.min(s-1,Math.ceil(dn/cn[1]))):1,$n=dn!==0?Math.max(1,Math.min(i-1,Math.ceil(dn/cn[2]))):1;for(j.push(A,q,nn,(A*s+q)*i+nn);w.count<En;){const qn=zn*4;for(let kn=0;kn<qn;kn+=4)if(on=j[kn+3],!t.has(on)){t.add(on),_n=t.size>=p.length;const Hn=p[on];if(Hn!==0){const n=en,o=Hn-1,G=d[o],V=u[o],tn=G+V;for(let rn=G;rn<tn;rn++){const sn=l[rn],hn=B.CD.getAt(J,sn),mn=m[hn]-Pn,Mn=g[hn]-Cn,gn=k[hn]-yn;let pn=mn*mn+Mn*Mn+gn*gn;if(dn!==0){const Dn=ln[hn];pn-=Dn*Dn}Q&&pn>en&&(en=pn),P.insert(pn,sn)}n<en&&(Q=!1)}}H.length=0,jn=0,e.clear();for(let kn=0;kn<qn;kn+=4){A=j[kn],q=j[kn+1],nn=j[kn+2];for(let Hn=-vn;Hn<=vn;Hn++){const n=A+Hn;if(!(n<0||n>=f))for(let o=-Un;o<=Un;o++){const G=q+o;if(!(G<0||G>=s))for(let V=-$n;V<=$n;V++){const tn=nn+V;if(!(tn<0||tn>=i)&&(on=(n*s+G)*i+tn,!e.has(on)&&(e.add(on),!t.has(on)))){if(!Sn){const rn=W[0]+n*cn[0]-Pn,sn=W[1]+G*cn[1]-Cn,hn=W[2]+tn*cn[2]-yn;if(rn*rn+sn*sn+hn*hn-An>en){un.push(n,G,tn,on);continue}}H.push(n,G,tn,on),jn++}}}}}if(Sn=!1,jn===0){if(fn===1){const kn=P.findMinimum();if(kn){const{key:Hn,value:n}=kn;return C.Q.add(w,n,Hn),!0}}else for(;!P.isEmpty()&&(_n||P.findMinimum().key<=en)&&w.count<fn;){const kn=P.extractMinimum(),Hn=kn.key,n=kn.value;C.Q.add(w,n,Hn),On&&!xn&&(xn=On(n,Hn))}if(w.count>=fn||xn||w.count>=En)return w.count>0;if(Sn=!0,Q=!0,un.length>0){for(let kn=0,Hn=un.length;kn<Hn;kn++)j.push(un[kn]);un.length=0,zn=j.length}}else{const kn=j;j=H,H=kn,zn=jn}}return w.count>0}}),29438:((Xn,Tn,Y)=>{Y.d(Tn,{D:()=>B});var C=Y(15029),R=Y(23060),x=Y(57770);function B(){return B.zero()}(function(X){function D(u,l){return{min:u,max:l}}X.create=D;function $(){return{min:(0,x.e)(),max:(0,x.e)()}}X.zero=$;function M(u,l){return x.e.copy(u.min,l.min),x.e.copy(u.max,l.max),u}X.copy=M;function I(u,l,p){return x.e.copy(u.min,l),x.e.copy(u.max,p),u}X.set=I;function T(u){return M($(),u)}X.clone=T;const L=(0,x.e)();function z(u,l){return R.f.hasExtrema(l)&&l.extrema.length>=14?h(u,l.extrema):(x.e.set(L,l.radius,l.radius,l.radius),x.e.sub(u.min,l.center,L),x.e.add(u.max,l.center,L),u)}X.fromSphere3D=z;function _(u,l){for(let p=0,m=l.length;p<m;p++)v(u,l[p]);return u}X.addVec3Array=_;function h(u,l){return S(u),_(u,l),u}X.fromVec3Array=h;function a(u,l){return R.f.hasExtrema(l)&&l.extrema.length>=14?_(u,l.extrema):(v(u,x.e.subScalar(L,l.center,l.radius)),v(u,x.e.addScalar(L,l.center,l.radius)),u)}X.addSphere3D=a;function O(u,l){return v(u,l.min),v(u,l.max),u}X.addBox3D=O;function c(u,l){return x.e.clamp(L,l.center,u.min,u.max),x.e.squaredDistance(L,l.center)<=l.radius*l.radius}X.intersectsSphere3D=c;function r(u){const l=x.e.create(Number.MAX_VALUE,Number.MAX_VALUE,Number.MAX_VALUE),p=x.e.create(-Number.MAX_VALUE,-Number.MAX_VALUE,-Number.MAX_VALUE),{x:m,y:g,z:k,indices:J}=u;for(let ln=0,cn=C.C.size(J);ln<cn;ln++){const dn=C.C.getAt(J,ln);l[0]=Math.min(m[dn],l[0]),l[1]=Math.min(g[dn],l[1]),l[2]=Math.min(k[dn],l[2]),p[0]=Math.max(m[dn],p[0]),p[1]=Math.max(g[dn],p[1]),p[2]=Math.max(k[dn],p[2])}return{min:l,max:p}}X.computeBounding=r;function t(u,l){return x.e.sub(u,l.max,l.min)}X.size=t;const e=(0,x.e)();function b(u){return t(e,u),e[0]*e[1]*e[2]}X.volume=b;function S(u){return x.e.set(u.min,Number.MAX_VALUE,Number.MAX_VALUE,Number.MAX_VALUE),x.e.set(u.max,-Number.MAX_VALUE,-Number.MAX_VALUE,-Number.MAX_VALUE),u}X.setEmpty=S;function v(u,l){return x.e.min(u.min,u.min,l),x.e.max(u.max,u.max,l),u}X.add=v;function P(u,l,p){return x.e.sub(u.min,l.min,p),x.e.add(u.max,l.max,p),u}X.expand=P;function Z(u,l,p){return x.e.subScalar(u.min,l.min,p),x.e.addScalar(u.max,l.max,p),u}X.expandUniformly=Z;function K(u,l,p){return x.e.scale(u.min,l.min,p),x.e.scale(u.max,l.max,p),u}X.scale=K;const w=(0,x.e)();function W(u,l,p){const[m,g,k]=l.min,[J,ln,cn]=l.max;return S(u),v(u,x.e.transformMat4(w,x.e.set(w,m,g,k),p)),v(u,x.e.transformMat4(w,x.e.set(w,m,g,cn),p)),v(u,x.e.transformMat4(w,x.e.set(w,m,ln,k),p)),v(u,x.e.transformMat4(w,x.e.set(w,m,ln,cn),p)),v(u,x.e.transformMat4(w,x.e.set(w,J,g,k),p)),v(u,x.e.transformMat4(w,x.e.set(w,J,g,cn),p)),v(u,x.e.transformMat4(w,x.e.set(w,J,ln,k),p)),v(u,x.e.transformMat4(w,x.e.set(w,J,ln,cn),p)),u}X.transform=W;function F(u,l){return!(l[0]<u.min[0]||l[0]>u.max[0]||l[1]<u.min[1]||l[1]>u.max[1]||l[2]<u.min[2]||l[2]>u.max[2])}X.containsVec3=F;function E(u,l){return!(u.max[0]<l.min[0]||u.min[0]>l.max[0]||u.max[1]<l.min[1]||u.min[1]>l.max[1]||u.max[2]<l.min[2]||u.min[2]>l.max[2])}X.overlaps=E;function f(u,l){const p=l.center,m=l.radius;return!(p[0]-m<u.min[0]||p[0]+m>u.max[0]||p[1]-m<u.min[1]||p[1]+m>u.max[1]||p[2]-m<u.min[2]||p[2]+m>u.max[2])}X.containsSphere3D=f;function s(u,l){return x.e.center(u,l.max,l.min)}X.center=s;function i(u,l){return x.e.exactEquals(u.min,l.min)&&x.e.exactEquals(u.max,l.max)}X.exactEquals=i;function d(u,l){return x.e.equals(u.min,l.min)&&x.e.equals(u.max,l.max)}X.equals=d})(B||(B={}))}),31995:((Xn,Tn,Y)=>{Y.d(Tn,{$:()=>X});var C=Y(71e3),R=Y(57770),x=Y(74554),B=Y(22646);function X(){return X.zero()}(function(D){function $(){const n=[.1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];return n[0]=0,n}D.zero=$;function M(){const n=$();return n[0]=1,n[1]=0,n[2]=0,n[3]=0,n[4]=0,n[5]=1,n[6]=0,n[7]=0,n[8]=0,n[9]=0,n[10]=1,n[11]=0,n[12]=0,n[13]=0,n[14]=0,n[15]=1,n}D.identity=M;function I(n){return n[0]=1,n[1]=0,n[2]=0,n[3]=0,n[4]=0,n[5]=1,n[6]=0,n[7]=0,n[8]=0,n[9]=0,n[10]=1,n[11]=0,n[12]=0,n[13]=0,n[14]=0,n[15]=1,n}D.setIdentity=I;function T(n){for(let o=0;o<16;o++)if(n[o]!==0)return!1;return!0}D.isZero=T;function L(n){for(let o=0;o<16;o++)n[o]=0;return n}D.setZero=L;function z(n){const o=$();for(let G=0;G<4;G++){const V=n[G];for(let tn=0;tn<4;tn++)o[4*tn+G]=V[tn]}return o}D.ofRows=z;const _=M();function h(n,o){return c(n,_,typeof o>"u"?C.p:o)}D.isIdentity=h;function a(n){return Array.isArray(n)&&n.length===16}D.is=a;function O(n){for(let o=0;o<16;o++)if(Number.isNaN(n[o]))return!0;return!1}D.hasNaN=O;function c(n,o,G){for(let V=0;V<16;V++)if(Math.abs(n[V]-o[V])>G)return!1;return!0}D.areEqual=c;function r(n,o,G,V){n[4*G+o]=V}D.setValue=r;function t(n,o,G){return n[4*G+o]}D.getValue=t;function e(n,o,G){return o[G+0]=n[0],o[G+1]=n[1],o[G+2]=n[2],o[G+3]=n[3],o[G+4]=n[4],o[G+5]=n[5],o[G+6]=n[6],o[G+7]=n[7],o[G+8]=n[8],o[G+9]=n[9],o[G+10]=n[10],o[G+11]=n[11],o[G+12]=n[12],o[G+13]=n[13],o[G+14]=n[14],o[G+15]=n[15],o}D.toArray=e;function b(n,o,G){return n[0]=o[G+0],n[1]=o[G+1],n[2]=o[G+2],n[3]=o[G+3],n[4]=o[G+4],n[5]=o[G+5],n[6]=o[G+6],n[7]=o[G+7],n[8]=o[G+8],n[9]=o[G+9],n[10]=o[G+10],n[11]=o[G+11],n[12]=o[G+12],n[13]=o[G+13],n[14]=o[G+14],n[15]=o[G+15],n}D.fromArray=b;function S(n,o,G,V){return L(n),r(n,0,0,o[0]),r(n,1,0,o[1]),r(n,2,0,o[2]),r(n,0,1,G[0]),r(n,1,1,G[1]),r(n,2,1,G[2]),r(n,0,2,V[0]),r(n,1,2,V[1]),r(n,2,2,V[2]),r(n,3,3,1),n}D.fromBasis=S;function v(n,o){return n[0]=o[0],n[1]=o[1],n[2]=o[2],n[3]=o[3],n[4]=o[4],n[5]=o[5],n[6]=o[6],n[7]=o[7],n[8]=o[8],n[9]=o[9],n[10]=o[10],n[11]=o[11],n[12]=o[12],n[13]=o[13],n[14]=o[14],n[15]=o[15],n}D.copy=v;function P(n){return v($(),n)}D.clone=P;function Z(n,o){return n[0]=o[12],n[1]=o[13],n[2]=o[14],n}D.getTranslation=Z;function K(n,o){const G=o[0],V=o[1],tn=o[2],rn=o[4],sn=o[5],hn=o[6],mn=o[8],Mn=o[9],gn=o[10];return n[0]=Math.sqrt(G*G+V*V+tn*tn),n[1]=Math.sqrt(rn*rn+sn*sn+hn*hn),n[2]=Math.sqrt(mn*mn+Mn*Mn+gn*gn),n}D.getScaling=K;function w(n,o){const G=o[0]+o[5]+o[10];let V=0;return G>0?(V=Math.sqrt(G+1)*2,n[3]=.25*V,n[0]=(o[6]-o[9])/V,n[1]=(o[8]-o[2])/V,n[2]=(o[1]-o[4])/V):o[0]>o[5]&&o[0]>o[10]?(V=Math.sqrt(1+o[0]-o[5]-o[10])*2,n[3]=(o[6]-o[9])/V,n[0]=.25*V,n[1]=(o[1]+o[4])/V,n[2]=(o[8]+o[2])/V):o[5]>o[10]?(V=Math.sqrt(1+o[5]-o[0]-o[10])*2,n[3]=(o[8]-o[2])/V,n[0]=(o[1]+o[4])/V,n[1]=.25*V,n[2]=(o[6]+o[9])/V):(V=Math.sqrt(1+o[10]-o[0]-o[5])*2,n[3]=(o[1]-o[4])/V,n[0]=(o[8]+o[2])/V,n[1]=(o[6]+o[9])/V,n[2]=.25*V),n}D.getRotation=w;function W(n,o){const G=1/Math.sqrt(o[0]*o[0]+o[1]*o[1]+o[2]*o[2]),V=1/Math.sqrt(o[4]*o[4]+o[5]*o[5]+o[6]*o[6]),tn=1/Math.sqrt(o[8]*o[8]+o[9]*o[9]+o[10]*o[10]);return n[0]=o[0]*G,n[1]=o[1]*G,n[2]=o[2]*G,n[3]=0,n[4]=o[4]*V,n[5]=o[5]*V,n[6]=o[6]*V,n[7]=0,n[8]=o[8]*tn,n[9]=o[9]*tn,n[10]=o[10]*tn,n[11]=0,n[12]=0,n[13]=0,n[14]=0,n[15]=1,n}D.extractRotation=W;function F(n,o){if(n===o){const G=o[1],V=o[2],tn=o[3],rn=o[6],sn=o[7],hn=o[11];n[1]=o[4],n[2]=o[8],n[3]=o[12],n[4]=G,n[6]=o[9],n[7]=o[13],n[8]=V,n[9]=rn,n[11]=o[14],n[12]=tn,n[13]=sn,n[14]=hn}else n[0]=o[0],n[1]=o[4],n[2]=o[8],n[3]=o[12],n[4]=o[1],n[5]=o[5],n[6]=o[9],n[7]=o[13],n[8]=o[2],n[9]=o[6],n[10]=o[10],n[11]=o[14],n[12]=o[3],n[13]=o[7],n[14]=o[11],n[15]=o[15];return n}D.transpose=F;function E(n,o){const G=o[0],V=o[1],tn=o[2],rn=o[3],sn=o[4],hn=o[5],mn=o[6],Mn=o[7],gn=o[8],pn=o[9],Dn=o[10],Bn=o[11],Rn=o[12],Fn=o[13],Kn=o[14],Gn=o[15],Jn=G*hn-V*sn,Nn=G*mn-tn*sn,Zn=G*Mn-rn*sn,Wn=V*mn-tn*hn,Ln=V*Mn-rn*hn,Qn=tn*Mn-rn*mn,y=gn*Fn-pn*Rn,U=gn*Kn-Dn*Rn,N=gn*Gn-Bn*Rn,an=pn*Kn-Dn*Fn,bn=pn*Gn-Bn*Fn,In=Dn*Gn-Bn*Kn;let wn=Jn*In-Nn*bn+Zn*an+Wn*N-Ln*U+Qn*y;return wn?(wn=1/wn,n[0]=(hn*In-mn*bn+Mn*an)*wn,n[1]=(tn*bn-V*In-rn*an)*wn,n[2]=(Fn*Qn-Kn*Ln+Gn*Wn)*wn,n[3]=(Dn*Ln-pn*Qn-Bn*Wn)*wn,n[4]=(mn*N-sn*In-Mn*U)*wn,n[5]=(G*In-tn*N+rn*U)*wn,n[6]=(Kn*Zn-Rn*Qn-Gn*Nn)*wn,n[7]=(gn*Qn-Dn*Zn+Bn*Nn)*wn,n[8]=(sn*bn-hn*N+Mn*y)*wn,n[9]=(V*N-G*bn-rn*y)*wn,n[10]=(Rn*Ln-Fn*Zn+Gn*Jn)*wn,n[11]=(pn*Zn-gn*Ln-Bn*Jn)*wn,n[12]=(hn*U-sn*an-mn*y)*wn,n[13]=(G*an-V*U+tn*y)*wn,n[14]=(Fn*Nn-Rn*Wn-Kn*Jn)*wn,n[15]=(gn*Wn-pn*Nn+Dn*Jn)*wn,!0):!1}D.tryInvert=E;function f(n,o){return E(n,o)||console.warn("non-invertible matrix.",o),n}D.invert=f;function s(n,o,G){const V=o[0],tn=o[1],rn=o[2],sn=o[3],hn=o[4],mn=o[5],Mn=o[6],gn=o[7],pn=o[8],Dn=o[9],Bn=o[10],Rn=o[11],Fn=o[12],Kn=o[13],Gn=o[14],Jn=o[15];let Nn=G[0],Zn=G[1],Wn=G[2],Ln=G[3];return n[0]=Nn*V+Zn*hn+Wn*pn+Ln*Fn,n[1]=Nn*tn+Zn*mn+Wn*Dn+Ln*Kn,n[2]=Nn*rn+Zn*Mn+Wn*Bn+Ln*Gn,n[3]=Nn*sn+Zn*gn+Wn*Rn+Ln*Jn,Nn=G[4],Zn=G[5],Wn=G[6],Ln=G[7],n[4]=Nn*V+Zn*hn+Wn*pn+Ln*Fn,n[5]=Nn*tn+Zn*mn+Wn*Dn+Ln*Kn,n[6]=Nn*rn+Zn*Mn+Wn*Bn+Ln*Gn,n[7]=Nn*sn+Zn*gn+Wn*Rn+Ln*Jn,Nn=G[8],Zn=G[9],Wn=G[10],Ln=G[11],n[8]=Nn*V+Zn*hn+Wn*pn+Ln*Fn,n[9]=Nn*tn+Zn*mn+Wn*Dn+Ln*Kn,n[10]=Nn*rn+Zn*Mn+Wn*Bn+Ln*Gn,n[11]=Nn*sn+Zn*gn+Wn*Rn+Ln*Jn,Nn=G[12],Zn=G[13],Wn=G[14],Ln=G[15],n[12]=Nn*V+Zn*hn+Wn*pn+Ln*Fn,n[13]=Nn*tn+Zn*mn+Wn*Dn+Ln*Kn,n[14]=Nn*rn+Zn*Mn+Wn*Bn+Ln*Gn,n[15]=Nn*sn+Zn*gn+Wn*Rn+Ln*Jn,n}D.mul=s;function i(n,o,G,V,tn,rn){const sn=o[0+tn],hn=o[1+tn],mn=o[2+tn],Mn=o[3+tn],gn=o[4+tn],pn=o[5+tn],Dn=o[6+tn],Bn=o[7+tn],Rn=o[8+tn],Fn=o[9+tn],Kn=o[10+tn],Gn=o[11+tn],Jn=o[12+tn],Nn=o[13+tn],Zn=o[14+tn],Wn=o[15+tn];let Ln=G[0+rn],Qn=G[1+rn],y=G[2+rn],U=G[3+rn];return n[0+V]=Ln*sn+Qn*gn+y*Rn+U*Jn,n[1+V]=Ln*hn+Qn*pn+y*Fn+U*Nn,n[2+V]=Ln*mn+Qn*Dn+y*Kn+U*Zn,n[3+V]=Ln*Mn+Qn*Bn+y*Gn+U*Wn,Ln=G[4+rn],Qn=G[5+rn],y=G[6+rn],U=G[7+rn],n[4+V]=Ln*sn+Qn*gn+y*Rn+U*Jn,n[5+V]=Ln*hn+Qn*pn+y*Fn+U*Nn,n[6+V]=Ln*mn+Qn*Dn+y*Kn+U*Zn,n[7+V]=Ln*Mn+Qn*Bn+y*Gn+U*Wn,Ln=G[8+rn],Qn=G[9+rn],y=G[10+rn],U=G[11+rn],n[8+V]=Ln*sn+Qn*gn+y*Rn+U*Jn,n[9+V]=Ln*hn+Qn*pn+y*Fn+U*Nn,n[10+V]=Ln*mn+Qn*Dn+y*Kn+U*Zn,n[11+V]=Ln*Mn+Qn*Bn+y*Gn+U*Wn,Ln=G[12+rn],Qn=G[13+rn],y=G[14+rn],U=G[15+rn],n[12+V]=Ln*sn+Qn*gn+y*Rn+U*Jn,n[13+V]=Ln*hn+Qn*pn+y*Fn+U*Nn,n[14+V]=Ln*mn+Qn*Dn+y*Kn+U*Zn,n[15+V]=Ln*Mn+Qn*Bn+y*Gn+U*Wn,n}D.mulOffset=i;function d(n,o,G,V){return s(n,s(n,o,G),V)}D.mul3=d;function u(n,o,G){const V=G[0],tn=G[1],rn=G[2];let sn,hn,mn,Mn,gn,pn,Dn,Bn,Rn,Fn,Kn,Gn;return o===n?(n[12]=o[0]*V+o[4]*tn+o[8]*rn+o[12],n[13]=o[1]*V+o[5]*tn+o[9]*rn+o[13],n[14]=o[2]*V+o[6]*tn+o[10]*rn+o[14],n[15]=o[3]*V+o[7]*tn+o[11]*rn+o[15]):(sn=o[0],hn=o[1],mn=o[2],Mn=o[3],gn=o[4],pn=o[5],Dn=o[6],Bn=o[7],Rn=o[8],Fn=o[9],Kn=o[10],Gn=o[11],n[0]=sn,n[1]=hn,n[2]=mn,n[3]=Mn,n[4]=gn,n[5]=pn,n[6]=Dn,n[7]=Bn,n[8]=Rn,n[9]=Fn,n[10]=Kn,n[11]=Gn,n[12]=sn*V+gn*tn+Rn*rn+o[12],n[13]=hn*V+pn*tn+Fn*rn+o[13],n[14]=mn*V+Dn*tn+Kn*rn+o[14],n[15]=Mn*V+Bn*tn+Gn*rn+o[15]),n}D.translate=u;function l(n,o){return n[0]=1,n[1]=0,n[2]=0,n[3]=0,n[4]=0,n[5]=1,n[6]=0,n[7]=0,n[8]=0,n[9]=0,n[10]=1,n[11]=0,n[12]=o[0],n[13]=o[1],n[14]=o[2],n[15]=1,n}D.fromTranslation=l;function p(n,o){return n[12]=o[0],n[13]=o[1],n[14]=o[2],n}D.setTranslation=p;function m(n,o,G,V){return n[0]=G[0],n[4]=G[1],n[8]=G[2],n[1]=V[0],n[5]=V[1],n[9]=V[2],n[2]=o[0],n[6]=o[1],n[10]=o[2],n}D.setAxes=m;function g(n,o,G,V){let tn=V[0],rn=V[1],sn=V[2],hn=Math.sqrt(tn*tn+rn*rn+sn*sn);if(Math.abs(hn)<C.p)return M();hn=1/hn,tn*=hn,rn*=hn,sn*=hn;const mn=Math.sin(G),Mn=Math.cos(G),gn=1-Mn,pn=o[0],Dn=o[1],Bn=o[2],Rn=o[3],Fn=o[4],Kn=o[5],Gn=o[6],Jn=o[7],Nn=o[8],Zn=o[9],Wn=o[10],Ln=o[11],Qn=tn*tn*gn+Mn,y=rn*tn*gn+sn*mn,U=sn*tn*gn-rn*mn,N=tn*rn*gn-sn*mn,an=rn*rn*gn+Mn,bn=sn*rn*gn+tn*mn,In=tn*sn*gn+rn*mn,wn=rn*sn*gn-tn*mn,Yn=sn*sn*gn+Mn;return n[0]=pn*Qn+Fn*y+Nn*U,n[1]=Dn*Qn+Kn*y+Zn*U,n[2]=Bn*Qn+Gn*y+Wn*U,n[3]=Rn*Qn+Jn*y+Ln*U,n[4]=pn*N+Fn*an+Nn*bn,n[5]=Dn*N+Kn*an+Zn*bn,n[6]=Bn*N+Gn*an+Wn*bn,n[7]=Rn*N+Jn*an+Ln*bn,n[8]=pn*In+Fn*wn+Nn*Yn,n[9]=Dn*In+Kn*wn+Zn*Yn,n[10]=Bn*In+Gn*wn+Wn*Yn,n[11]=Rn*In+Jn*wn+Ln*Yn,o!==n&&(n[12]=o[12],n[13]=o[13],n[14]=o[14],n[15]=o[15]),n}D.rotate=g;function k(n,o,G){let V=G[0],tn=G[1],rn=G[2],sn=Math.sqrt(V*V+tn*tn+rn*rn);if(Math.abs(sn)<C.p)return I(n);sn=1/sn,V*=sn,tn*=sn,rn*=sn;const hn=Math.sin(o),mn=Math.cos(o),Mn=1-mn;return n[0]=V*V*Mn+mn,n[1]=tn*V*Mn+rn*hn,n[2]=rn*V*Mn-tn*hn,n[3]=0,n[4]=V*tn*Mn-rn*hn,n[5]=tn*tn*Mn+mn,n[6]=rn*tn*Mn+V*hn,n[7]=0,n[8]=V*rn*Mn+tn*hn,n[9]=tn*rn*Mn-V*hn,n[10]=rn*rn*Mn+mn,n[11]=0,n[12]=0,n[13]=0,n[14]=0,n[15]=1,n}D.fromRotation=k;function J(n,o,G){const V=G[0],tn=G[1],rn=G[2];return n[0]=o[0]*V,n[1]=o[1]*V,n[2]=o[2]*V,n[3]=o[3]*V,n[4]=o[4]*tn,n[5]=o[5]*tn,n[6]=o[6]*tn,n[7]=o[7]*tn,n[8]=o[8]*rn,n[9]=o[9]*rn,n[10]=o[10]*rn,n[11]=o[11]*rn,n[12]=o[12],n[13]=o[13],n[14]=o[14],n[15]=o[15],n}D.scale=J;function ln(n,o,G){return n[0]=o[0]*G,n[1]=o[1]*G,n[2]=o[2]*G,n[3]=o[3]*G,n[4]=o[4]*G,n[5]=o[5]*G,n[6]=o[6]*G,n[7]=o[7]*G,n[8]=o[8]*G,n[9]=o[9]*G,n[10]=o[10]*G,n[11]=o[11]*G,n[12]=o[12],n[13]=o[13],n[14]=o[14],n[15]=o[15],n}D.scaleUniformly=ln;function cn(n,o){return n[0]=o[0],n[1]=0,n[2]=0,n[3]=0,n[4]=0,n[5]=o[1],n[6]=0,n[7]=0,n[8]=0,n[9]=0,n[10]=o[2],n[11]=0,n[12]=0,n[13]=0,n[14]=0,n[15]=1,n}D.fromScaling=cn;function dn(n,o){return n[0]=o,n[1]=0,n[2]=0,n[3]=0,n[4]=0,n[5]=o,n[6]=0,n[7]=0,n[8]=0,n[9]=0,n[10]=o,n[11]=0,n[12]=0,n[13]=0,n[14]=0,n[15]=1,n}D.fromUniformScaling=dn;const Pn=[0,0,0],Cn=[0,0,0];function yn(n,o,G){const V=R.e.cross(Pn,o,R.e.unitX);R.e.dot(V,V)<C.p&&R.e.cross(V,o,R.e.unitY),R.e.normalize(V,V);const tn=R.e.cross(Cn,o,V);return R.e.normalize(tn,tn),S(n,V,tn,o),n[12]=G[0],n[13]=G[1],n[14]=G[2],n}D.fromPlane=yn;function fn(n,o){return n[0]=o[0],n[1]=o[1],n[2]=o[2],n[4]=o[3],n[5]=o[4],n[6]=o[5],n[8]=o[6],n[9]=o[7],n[10]=o[8],n}D.fromMat3=fn;function On(n,o,G,V){const[tn,rn,sn,hn]=G,mn=tn+tn,Mn=rn+rn,gn=sn+sn,pn=tn*mn,Dn=tn*Mn,Bn=tn*gn,Rn=rn*Mn,Fn=rn*gn,Kn=sn*gn,Gn=hn*mn,Jn=hn*Mn,Nn=hn*gn,[Zn,Wn,Ln]=V;return n[0]=(1-(Rn+Kn))*Zn,n[1]=(Dn+Nn)*Zn,n[2]=(Bn-Jn)*Zn,n[3]=0,n[4]=(Dn-Nn)*Wn,n[5]=(1-(pn+Kn))*Wn,n[6]=(Fn+Gn)*Wn,n[7]=0,n[8]=(Bn+Jn)*Ln,n[9]=(Fn-Gn)*Ln,n[10]=(1-(pn+Rn))*Ln,n[11]=0,n[12]=o[0],n[13]=o[1],n[14]=o[2],n[15]=1,n}D.compose=On;const En=[0,0,0],A=$();function q(n,o,G,V){let tn=R.e.magnitude(R.e.set(En,n[0],n[1],n[2]));const rn=R.e.magnitude(R.e.set(En,n[4],n[5],n[6])),sn=R.e.magnitude(R.e.set(En,n[8],n[9],n[10]));zn(n)<0&&(tn=-tn),o[0]=n[12],o[1]=n[13],o[2]=n[14],v(A,n);const mn=1/tn,Mn=1/rn,gn=1/sn;return A[0]*=mn,A[1]*=mn,A[2]*=mn,A[4]*=Mn,A[5]*=Mn,A[6]*=Mn,A[8]*=gn,A[9]*=gn,A[10]*=gn,w(G,A),V[0]=tn,V[1]=rn,V[2]=sn,n}D.decompose=q;function nn(n){const o=(0,R.e)(),G=(0,x.k)(),V=(0,R.e)();return q(n,o,G,V),{position:o,quaternion:G,scale:V}}D.getDecomposition=nn;function xn(n){let o="";for(let G=0;G<4;G++){for(let V=0;V<4;V++)o+=n[4*V+G].toString(),V<3&&(o+=" ");G<3&&(o+=`
`)}return o}D.makeTable=xn;function zn(n){const o=n[0],G=n[1],V=n[2],tn=n[3],rn=n[4],sn=n[5],hn=n[6],mn=n[7],Mn=n[8],gn=n[9],pn=n[10],Dn=n[11],Bn=n[12],Rn=n[13],Fn=n[14],Kn=n[15],Gn=o*sn-G*rn,Jn=o*hn-V*rn,Nn=o*mn-tn*rn,Zn=G*hn-V*sn,Wn=G*mn-tn*sn,Ln=V*mn-tn*hn,Qn=Mn*Rn-gn*Bn,y=Mn*Fn-pn*Bn,U=Mn*Kn-Dn*Bn,N=gn*Fn-pn*Rn,an=gn*Kn-Dn*Rn,bn=pn*Kn-Dn*Fn;return Gn*bn-Jn*an+Nn*N+Zn*U-Wn*y+Ln*Qn}D.determinant=zn;function Sn(n,o){return jn(n,typeof o<"u"?o:C.p)}D.isRotationAndTranslation=Sn;function jn(n,o){const G=n[0],V=n[1],tn=n[2],rn=n[3],sn=n[4],hn=n[5],mn=n[6],Mn=n[7],gn=n[8],pn=n[9],Dn=n[10],Bn=n[11],Rn=n[15];if(!(0,C.T)(Rn,1,o)||!(0,C.T)(rn,0,o)||!(0,C.T)(Mn,0,o)||!(0,C.T)(Bn,0,o))return!1;const Fn=Math.abs(G*(hn*Dn-mn*pn)-V*(sn*Dn-mn*gn)+tn*(sn*pn-hn*gn));return!!(0,C.T)(Fn,1,o)}function j(n,o){return H(n,typeof o<"u"?o:C.p)}D.isTranslationAndUniformScaling=j;function H(n,o){const G=n[0];return(0,C.T)(n[1],0,o)&&(0,C.T)(n[2],0,o)&&(0,C.T)(n[3],0,o)&&(0,C.T)(n[4],0,o)&&(0,C.T)(n[5],G,o)&&(0,C.T)(n[6],0,o)&&(0,C.T)(n[7],0,o)&&(0,C.T)(n[8],0,o)&&(0,C.T)(n[9],0,o)&&(0,C.T)(n[10],G,o)&&(0,C.T)(n[11],0,o)&&(0,C.T)(n[15],1,o)}function en(n,o){const G=o[0],V=o[1],tn=o[2],rn=o[3],sn=G+G,hn=V+V,mn=tn+tn,Mn=G*sn,gn=V*sn,pn=V*hn,Dn=tn*sn,Bn=tn*hn,Rn=tn*mn,Fn=rn*sn,Kn=rn*hn,Gn=rn*mn;return n[0]=1-pn-Rn,n[1]=gn+Gn,n[2]=Dn-Kn,n[3]=0,n[4]=gn-Gn,n[5]=1-Mn-Rn,n[6]=Bn+Fn,n[7]=0,n[8]=Dn+Kn,n[9]=Bn-Fn,n[10]=1-Mn-pn,n[11]=0,n[12]=0,n[13]=0,n[14]=0,n[15]=1,n}D.fromQuat=en;function Q(n,o,G){const V=o[0],tn=o[1],rn=o[2],sn=Math.cos(V),hn=Math.sin(V),mn=Math.cos(tn),Mn=Math.sin(tn),gn=Math.cos(rn),pn=Math.sin(rn);if(G==="XYZ"){const Dn=sn*gn,Bn=sn*pn,Rn=hn*gn,Fn=hn*pn;n[0]=mn*gn,n[4]=-mn*pn,n[8]=Mn,n[1]=Bn+Rn*Mn,n[5]=Dn-Fn*Mn,n[9]=-hn*mn,n[2]=Fn-Dn*Mn,n[6]=Rn+Bn*Mn,n[10]=sn*mn}else if(G==="YXZ"){const Dn=mn*gn,Bn=mn*pn,Rn=Mn*gn,Fn=Mn*pn;n[0]=Dn+Fn*hn,n[4]=Rn*hn-Bn,n[8]=sn*Mn,n[1]=sn*pn,n[5]=sn*gn,n[9]=-hn,n[2]=Bn*hn-Rn,n[6]=Fn+Dn*hn,n[10]=sn*mn}else if(G==="ZXY"){const Dn=mn*gn,Bn=mn*pn,Rn=Mn*gn,Fn=Mn*pn;n[0]=Dn-Fn*hn,n[4]=-sn*pn,n[8]=Rn+Bn*hn,n[1]=Bn+Rn*hn,n[5]=sn*gn,n[9]=Fn-Dn*hn,n[2]=-sn*Mn,n[6]=hn,n[10]=sn*mn}else if(G==="ZYX"){const Dn=sn*gn,Bn=sn*pn,Rn=hn*gn,Fn=hn*pn;n[0]=mn*gn,n[4]=Rn*Mn-Bn,n[8]=Dn*Mn+Fn,n[1]=mn*pn,n[5]=Fn*Mn+Dn,n[9]=Bn*Mn-Rn,n[2]=-Mn,n[6]=hn*mn,n[10]=sn*mn}else if(G==="YZX"){const Dn=sn*mn,Bn=sn*Mn,Rn=hn*mn,Fn=hn*Mn;n[0]=mn*gn,n[4]=Fn-Dn*pn,n[8]=Rn*pn+Bn,n[1]=pn,n[5]=sn*gn,n[9]=-hn*gn,n[2]=-Mn*gn,n[6]=Bn*pn+Rn,n[10]=Dn-Fn*pn}else if(G==="XZY"){const Dn=sn*mn,Bn=sn*Mn,Rn=hn*mn,Fn=hn*Mn;n[0]=mn*gn,n[4]=-pn,n[8]=Mn*gn,n[1]=Dn*pn+Fn,n[5]=sn*gn,n[9]=Bn*pn-Rn,n[2]=Rn*pn-Bn,n[6]=hn*gn,n[10]=Fn*pn+Dn}return n[3]=0,n[7]=0,n[11]=0,n[12]=0,n[13]=0,n[14]=0,n[15]=1,n}D.fromEuler=Q;function on(n,o,G,V,tn,rn,sn){const hn=2*rn/(G-o),mn=2*rn/(V-tn),Mn=(G+o)/(G-o),gn=(V+tn)/(V-tn),pn=-(sn+rn)/(sn-rn),Dn=-2*sn*rn/(sn-rn);return n[0]=hn,n[1]=0,n[2]=0,n[3]=0,n[4]=0,n[5]=mn,n[6]=0,n[7]=0,n[8]=Mn,n[9]=gn,n[10]=pn,n[11]=-1,n[12]=0,n[13]=0,n[14]=Dn,n[15]=0,n}D.perspective=on;function _n(n,o,G,V,tn,rn,sn){const hn=1/(G-o),mn=1/(V-tn),Mn=1/(sn-rn),gn=(G+o)*hn,pn=(V+tn)*mn,Dn=(sn+rn)*Mn;return n[0]=2*hn,n[1]=0,n[2]=0,n[3]=0,n[4]=0,n[5]=2*mn,n[6]=0,n[7]=0,n[8]=0,n[9]=0,n[10]=-2*Mn,n[11]=0,n[12]=-gn,n[13]=-pn,n[14]=-Dn,n[15]=1,n}D.ortho=_n;function un(n,o,G,V){let tn,rn,sn,hn,mn,Mn,gn,pn,Dn,Bn;const Rn=o[0],Fn=o[1],Kn=o[2],Gn=V[0],Jn=V[1],Nn=V[2],Zn=G[0],Wn=G[1],Ln=G[2];return Math.abs(Rn-Zn)<C.p&&Math.abs(Fn-Wn)<C.p&&Math.abs(Kn-Ln)<C.p?I(n):(gn=Rn-Zn,pn=Fn-Wn,Dn=Kn-Ln,Bn=1/Math.sqrt(gn*gn+pn*pn+Dn*Dn),gn*=Bn,pn*=Bn,Dn*=Bn,tn=Jn*Dn-Nn*pn,rn=Nn*gn-Gn*Dn,sn=Gn*pn-Jn*gn,Bn=Math.sqrt(tn*tn+rn*rn+sn*sn),Bn?(Bn=1/Bn,tn*=Bn,rn*=Bn,sn*=Bn):(tn=0,rn=0,sn=0),hn=pn*sn-Dn*rn,mn=Dn*tn-gn*sn,Mn=gn*rn-pn*tn,Bn=Math.sqrt(hn*hn+mn*mn+Mn*Mn),Bn?(Bn=1/Bn,hn*=Bn,mn*=Bn,Mn*=Bn):(hn=0,mn=0,Mn=0),n[0]=tn,n[1]=hn,n[2]=gn,n[3]=0,n[4]=rn,n[5]=mn,n[6]=pn,n[7]=0,n[8]=sn,n[9]=Mn,n[10]=Dn,n[11]=0,n[12]=-(tn*Rn+rn*Fn+sn*Kn),n[13]=-(hn*Rn+mn*Fn+Mn*Kn),n[14]=-(gn*Rn+pn*Fn+Dn*Kn),n[15]=1,n)}D.lookAt=un;function An(n,o,G,V){const tn=o[0],rn=o[1],sn=o[2],hn=V[0],mn=V[1],Mn=V[2];let gn=tn-G[0],pn=rn-G[1],Dn=sn-G[2],Bn=gn*gn+pn*pn+Dn*Dn;Bn>0&&(Bn=1/Math.sqrt(Bn),gn*=Bn,pn*=Bn,Dn*=Bn);let Rn=mn*Dn-Mn*pn,Fn=Mn*gn-hn*Dn,Kn=hn*pn-mn*gn;return Bn=Rn*Rn+Fn*Fn+Kn*Kn,Bn>0&&(Bn=1/Math.sqrt(Bn),Rn*=Bn,Fn*=Bn,Kn*=Bn),n[0]=Rn,n[1]=Fn,n[2]=Kn,n[3]=0,n[4]=pn*Kn-Dn*Fn,n[5]=Dn*Rn-gn*Kn,n[6]=gn*Fn-pn*Rn,n[7]=0,n[8]=gn,n[9]=pn,n[10]=Dn,n[11]=0,n[12]=tn,n[13]=rn,n[14]=sn,n[15]=1,n}D.targetTo=An;function vn(n,o){L(n);for(let G=0;G<4;G++){const V=o[G];r(n,G,V,1)}return n}D.fromPermutation=vn;function Un(n){const o=n[0]*n[0]+n[1]*n[1]+n[2]*n[2],G=n[4]*n[4]+n[5]*n[5]+n[6]*n[6],V=n[8]*n[8]+n[9]*n[9]+n[10]*n[10];return Math.sqrt(Math.max(o,G,V))}D.getMaxScaleOnAxis=Un;function $n(n){return{x:R.e.create(n[0],n[1],n[2]),y:R.e.create(n[4],n[5],n[6]),z:R.e.create(n[8],n[9],n[10])}}D.extractBasis=$n;const qn=[1,0,0],kn=[0,1,0],Hn=[0,0,1];D.rotX90=k($(),(0,B.pu)(90),qn),D.rotX180=k($(),(0,B.pu)(180),qn),D.rotY90=k($(),(0,B.pu)(90),kn),D.rotY180=k($(),(0,B.pu)(180),kn),D.rotY270=k($(),(0,B.pu)(270),kn),D.rotZ90=k($(),(0,B.pu)(90),Hn),D.rotZ180=k($(),(0,B.pu)(180),Hn),D.rotXY90=s($(),D.rotX90,D.rotY90),D.rotZY90=s($(),D.rotZ90,D.rotY90),D.rotZYZ90=s($(),D.rotZY90,D.rotZ90),D.rotZ90X180=s($(),D.rotZ90,D.rotX180),D.rotY90Z180=s($(),D.rotY90,D.rotZ180),D.id=M()})(X||(X={}))}),32906:((Xn,Tn,Y)=>{Y.d(Tn,{RL:()=>T,ey:()=>r});const C=new ArrayBuffer(4),R=new Int32Array(C),x=new Float32Array(C);function B(Q){const on=Q<0?1:0,_n=Q<-126?-126:Q,un=_n|0,An=_n-un+on;return R[0]=(1<<23)*(_n+121.2740575+27.7280233/(4.84252568-An)-1.49012907*An),x[0]}const X=new ArrayBuffer(4),D=new Int32Array(X),$=new Float32Array(X);function M(Q){const on=Q<-126?-126:Q;return D[0]=(1<<23)*(on+126.94269504),$[0]}function I(Q){return B(1.44269504*Q)}function T(Q){return M(1.44269504*Q)}const L=new ArrayBuffer(8),z=new Int32Array(L),_=new Float32Array(L);function h(Q){return _[0]=Q,z[1]=z[0]&8388607|1056964608,z[0]*11920928955078125e-23-124.22551499-1.498030302*_[1]-1.72587999/(.3520887068+_[1])}const a=new ArrayBuffer(4),O=new Int32Array(a),c=new Float32Array(a);function r(Q){return c[0]=Q,O[0]*11920928955078125e-23-126.94269504}function t(Q){return .6931471805599453*h(Q)}function e(Q){return .6931471805599453*r(Q)}function b(Q){return .30102999566398114*h(Q)}function S(Q){return .30102999566398114*r(Q)}function v(Q){return .5*(I(Q)-I(-Q))}function P(Q){return .5*(T(Q)-T(-Q))}function Z(Q){return .5*(I(Q)+I(-Q))}function K(Q){return .5*(T(Q)+T(-Q))}function w(Q){return-1+2/(1+I(-2*Q))}function W(Q){return-1+2/(1+T(-2*Q))}const F=Math.PI/2,E=2*Math.PI,f=1/(2*Math.PI),s=2/Math.PI,i=4/Math.PI,d=4/(Math.PI*Math.PI),u=Math.PI/2-2*Math.PI,l=.7844448837454894,p=new ArrayBuffer(16),m=new Int32Array(p),g=new Float32Array(p);function k(Q){g[0]=.2036393768073031,g[1]=.015124940802184232,g[2]=-.003222590162557957,g[3]=Q;const on=m[3]&2147483648;m[3]=m[3]&2147483647;const _n=i*Q-d*Q*g[3],un=_n*_n;return m[0]|=on,m[1]|=on,m[2]^=on,l*_n+un*(g[0]+un*(g[1]+un*g[2]))}const J=.7844448837454894,ln=new ArrayBuffer(8),cn=new Int32Array(ln),dn=new Float32Array(ln);function Pn(Q){dn[0]=.22308510060189463,dn[1]=Q;const on=cn[1]&2147483648;cn[1]&=2147483647;const _n=i*Q-d*Q*dn[1];return cn[0]|=on,_n*(J+dn[0]*_n)}function Cn(Q){const on=Q*f|0,_n=Q<0?-.5:.5;return k((_n+on)*E-Q)}function yn(Q){const on=Q*f|0,_n=Q<0?-.5:.5;return Pn((_n+on)*E-Q)}function fn(Q){return Cn(Q+F)}function On(Q){return yn(Q+F)}function En(Q){const on=Q>F?u:F;return k(Q+on)}const A=.5464133584567964,q=new ArrayBuffer(4),nn=new Int32Array(q),xn=new Float32Array(q);function zn(Q){xn[0]=Q,nn[0]&=2147483647;const on=1-s*xn[0];return on+A*on*(1-on*on)}function Sn(Q){const on=Q*f|0,_n=Q<0?-.5:.5,un=Q-(_n+on)*E;return k(un)/En(un)}function jn(Q){const on=Q*f|0,_n=Q<0?-.5:.5,un=Q-(_n+on)*E;return Pn(un)/zn(un)}const j=Math.PI/4;function H(Q){return j*Q-Q*(Math.abs(Q)-1)*(.2447+.0663*Math.abs(Q))}function en(Q,on){let _n=Math.abs(on),un=Math.abs(Q);const An=Math.max(_n,un);return un=Math.min(_n,un),_n=H(un/An),_n=Math.abs(Q)>Math.abs(on)?F-_n:_n,_n=on<0?Math.PI-_n:_n,_n=Q<0?-_n:_n,_n}}),33419:((Xn,Tn,Y)=>{Y.d(Tn,{X:()=>L,v:()=>T});var C=Y(15029),R=Y(7305),x=Y(29438),B=Y(57770),X=Y(24711),D=Y(23060);const $=B.e.transformMat4Offset,M=B.e.fromArray,I=x.D.add;function T(){return{cellSize:0,cellCount:0,cellOffsets:new Uint32Array,cellSpheres:new Float32Array,cellTransform:new Float32Array,cellInstance:new Float32Array,batchSize:0,batchCount:0,batchOffsets:new Uint32Array,batchSpheres:new Float32Array,batchCell:new Uint32Array}}function L(h,a,O){const c=z(h,a),r=_(c,O),t=new Uint32Array(c.cellOffsets.length),e=new Float32Array(c.cellSpheres.length),b=new Float32Array(c.cellInstance.length);let S=0;for(let P=0,Z=r.batchCell.length;P<Z;++P){const K=r.batchCell[P],w=c.cellOffsets[K],F=c.cellOffsets[K+1]-w;t[P+1]=t[P]+F;for(let E=0;E<4;++E)e[P*4+E]=c.cellSpheres[K*4+E];for(let E=0;E<F;++E){const f=w+E,s=c.cellInstance[f];for(let i=0;i<16;++i)c.cellTransform[S*16+i]=h.transform[s*16+i];b[S]=s,S+=1}}return{cellSize:c.cellSize,cellCount:c.cellCount,cellOffsets:t,cellSpheres:e,cellTransform:c.cellTransform,cellInstance:b,batchSize:r.batchSize,batchCount:r.batchCount,batchOffsets:r.batchOffsets,batchSpheres:r.batchSpheres,batchCell:(0,R.WE)(r.batchCell)}}function z(h,a){const{instanceCount:O,instance:c,transform:r,invariantBoundingSphere:t}=h,e=new Float32Array(O),b=new Float32Array(O),S=new Float32Array(O),v=C.C.ofBounds(0,O),P=x.D.setEmpty((0,x.D)()),{center:Z,radius:K}=t,w=B.e.create(K,K,K),W=(0,B.e)();for(let cn=0;cn<O;++cn)$(W,Z,r,0,0,cn*16),e[cn]=W[0],b[cn]=W[1],S[cn]=W[2],I(P,W);x.D.expand(P,P,w);const F={x:e,y:b,z:S,indices:v},E={box:P,sphere:D.f.fromBox3D((0,D.f)(),P)},f=(0,X.E)(F,E,B.e.create(a,a,a)),{array:s,offset:i,count:d}=f.buckets,u=i.length,l=new Uint32Array(u+1),p=new Float32Array(u*4),m=new Float32Array(O*16),g=new Float32Array(O),k=(0,x.D)(),J=(0,D.f)();let ln=0;for(let cn=0;cn<u;++cn){const dn=i[cn],Pn=d[cn];l[cn]=dn;const Cn=ln;for(let yn=dn,fn=dn+Pn;yn<fn;++yn){const On=s[yn];g[ln]=c[On];for(let En=0;En<16;++En)m[ln*16+En]=r[On*16+En];ln+=1}if(Pn===1)$(p,Z,m,cn*4,0,Cn*16),p[cn*4+3]=K;else{x.D.setEmpty(k);const yn=Cn*16;for(let fn=0;fn<Pn;++fn)$(W,Z,m,0,0,fn*16+yn),I(k,W);x.D.expand(k,k,w),D.f.fromBox3D(J,k),D.f.toArray(J,p,cn*4)}}return l[u]=i[u-1]+d[u-1],{cellSize:a,cellCount:u,cellOffsets:l,cellSpheres:p,cellTransform:m,cellInstance:g}}function _(h,a){const{cellCount:O,cellSpheres:c}=h,r=new Float32Array(O),t=new Float32Array(O),e=new Float32Array(O),b=C.C.ofBounds(0,O),S=x.D.setEmpty((0,x.D)()),v=(0,B.e)();let P=0;for(let g=0;g<O;++g){const k=g*4;M(v,c,k),r[g]=v[0],t[g]=v[1],e[g]=v[2],I(S,v),P=Math.max(P,c[k+3])}const Z=B.e.create(P,P,P);x.D.expand(S,S,Z);const K={x:r,y:t,z:e,indices:b},w={box:S,sphere:D.f.fromBox3D((0,D.f)(),S)},W=(0,X.E)(K,w,B.e.create(a,a,a)),{array:F,offset:E,count:f}=W.buckets,s=E.length,i=new Uint32Array(s+1),d=new Float32Array(s*4),u=new Uint32Array(O),l=(0,x.D)(),p=(0,D.f)();let m=0;for(let g=0;g<s;++g){const k=E[g],J=f[g];i[g]=k;for(let ln=k,cn=k+J;ln<cn;++ln)u[m]=F[ln],m+=1;if(J===1){const ln=F[k];d[g*4]=c[ln*4],d[g*4+1]=c[ln*4+1],d[g*4+2]=c[ln*4+2],d[g*4+3]=c[ln*4+3]}else{x.D.setEmpty(l),P=0;for(let ln=k,cn=k+J;ln<cn;++ln){const dn=F[ln];v[0]=c[dn*4],v[1]=c[dn*4+1],v[2]=c[dn*4+2],I(l,v),P=Math.max(P,c[dn*4+3])}B.e.set(Z,P,P,P),x.D.expand(l,l,Z),D.f.fromBox3D(p,l),D.f.toArray(p,d,g*4)}}return i[s]=E[s-1]+f[s-1],{batchSize:a,batchCount:s,batchOffsets:i,batchSpheres:d,batchCell:u}}}),34702:((Xn,Tn,Y)=>{Y.d(Tn,{u:()=>C});var C;(function(R){function x(h,a,O=Float32Array){const c=h*a;return{data:new O(c),size:c,cols:h,rows:a}}R.create=x;function B(h,a,O){return h.data[h.rows*O+a]}R.get=B;function X(h,a,O,c){return h.data[h.rows*O+a]=c,h}R.set=X;function D(h,a,O,c){return h.data[h.rows*O+a]+=c,h}R.add=D;function $(h){return h.data.fill(0),h}R.makeZero=$;function M(h){return{data:h.data.slice(),size:h.size,cols:h.cols,rows:h.rows}}R.clone=M;function I(h,a,O){return{data:h,size:a*O,cols:a,rows:O}}R.fromArray=I;function T(h,a){if(h.cols!==a.rows||h.rows!==a.cols)throw new Error("transpose: matrix dimensions incompatible");if(h.data===a.data)throw new Error("transpose: matrices share memory");const O=a.rows,c=a.cols,r=a.data,t=h.data;for(let e=0,b=0,S=0;e<O;S+=1,b+=c,++e){let v=S;for(let P=0;P<c;v+=O,P++)t[v]=r[b+P]}return h}R.transpose=T;function L(h,a,O){const c=a.cols,r=a.rows,t=O.rows,e=a.data,b=O.data,S=h.data;for(let v=0,P=0,Z=0;v<r;P+=c,v++)for(let K=0,w=0;w<t;Z++,w++){let W=0,F=P;for(let E=0;E<c;F++,K++,E++)W+=e[F]*b[K];S[Z]=W}return h}R.multiplyABt=L;function z(h){const a=h.rows,O=h.cols,c=h.data,r=new Array(O);for(let t=0;t<O;++t)r[t]=0;for(let t=0,e=0;t<a;++t)for(let b=0;b<O;++b,++e)r[b]+=c[e];for(let t=0;t<O;++t)r[t]/=a;return r}R.meanRows=z;function _(h,a){const O=h.rows,c=h.cols,r=h.data;for(let t=0,e=0;t<O;++t)for(let b=0;b<c;++b,++e)r[e]-=a[b];return h}R.subRows=_})(C||(C={}))}),35427:((Xn,Tn,Y)=>{Y.d(Tn,{p8:()=>$.p,U:()=>R.U,$I:()=>C.$,k:()=>D.k,qY:()=>M.q,ZY:()=>x.Z,eB:()=>B.e,Zb:()=>X.Z});var C=Y(31995),R=Y(76082),x=Y(70553),B=Y(57770),X=Y(61459),D=Y(74554),$=Y(71e3),M=Y(10508)}),36493:((Xn,Tn,Y)=>{Y.d(Tn,{Q:()=>x});var C=Y(57770),R=Y(70781);function x(){return x.create((0,R.i)(),(0,R.i)(),(0,R.i)(),(0,R.i)(),(0,R.i)(),(0,R.i)())}(function(B){let X;(function(h){h[h.Right=0]="Right",h[h.Left=1]="Left",h[h.Bottom=2]="Bottom",h[h.Top=3]="Top",h[h.Far=4]="Far",h[h.Near=5]="Near"})(X=B.PlaneIndex||(B.PlaneIndex={}));function D(h,a,O,c,r,t){return[h,a,O,c,r,t]}B.create=D;function $(h,a){for(let O=0;O<6;++O)R.i.copy(h[O],a[O]);return h}B.copy=$;function M(h){return $(B(),h)}B.clone=M;function I(h,a){const O=a[0],c=a[1],r=a[2],t=a[3],e=a[4],b=a[5],S=a[6],v=a[7],P=a[8],Z=a[9],K=a[10],w=a[11],W=a[12],F=a[13],E=a[14],f=a[15];return R.i.setUnnormalized(h[0],t-O,v-e,w-P,f-W),R.i.setUnnormalized(h[1],t+O,v+e,w+P,f+W),R.i.setUnnormalized(h[2],t+c,v+b,w+Z,f+F),R.i.setUnnormalized(h[3],t-c,v-b,w-Z,f-F),R.i.setUnnormalized(h[4],t-r,v-S,w-K,f-E),R.i.setUnnormalized(h[5],t+r,v+S,w+K,f+E),h}B.fromProjectionMatrix=I;function T(h,a){const O=a.center,c=-a.radius;for(let r=0;r<6;++r)if(R.i.distanceToPoint(h[r],O)<c)return!1;return!0}B.intersectsSphere3D=T;const L=(0,C.e)();function z(h,a){for(let O=0;O<6;++O){const c=h[O];if(L[0]=c.normal[0]>0?a.max[0]:a.min[0],L[1]=c.normal[1]>0?a.max[1]:a.min[1],L[2]=c.normal[2]>0?a.max[2]:a.min[2],R.i.distanceToPoint(c,L)<0)return!1}return!0}B.intersectsBox3D=z;function _(h,a){for(let O=0;O<6;++O)if(R.i.distanceToPoint(h[O],a)<0)return!1;return!0}B.containsPoint=_})(x||(x={}))}),45587:((Xn,Tn,Y)=>{Y.d(Tn,{b:()=>T,r:()=>z});var C=Y(35427),R=Y(15029),x=Y(84524),B=Y(29438),X=Y(23060);const D=C.eB.set,$=new x.Z("14"),M=new x.Z("98");function I(_){return _>1e4?$:M}function T(_){const h=B.D.computeBounding(_);return{box:h,sphere:X.f.fromBox3D((0,X.f)(),h)}}const L=(0,C.eB)();function z(_){const{x:h,y:a,z:O,radius:c,indices:r}=_,t=R.C.size(r);if(t>25e4)return T(_);const e=I(t);e.reset();for(let S=0;S<t;S++){const v=R.C.getAt(r,S);D(L,h[v],a[v],O[v]),e.includePositionRadius(L,c&&c[v]||0)}e.finishedIncludeStep();for(let S=0;S<t;S++){const v=R.C.getAt(r,S);D(L,h[v],a[v],O[v]),e.radiusPositionRadius(L,c&&c[v]||0)}const b=e.getSphere();if(!c&&X.f.hasExtrema(b)&&t<=b.extrema.length){const S=[];for(let v=0;v<t;v++){const P=R.C.getAt(r,v);S.push(C.eB.create(h[P],a[P],O[P]))}X.f.setExtrema(b,S)}return{box:e.getBox(),sphere:b}}}),45942:((Xn,Tn,Y)=>{Y.d(Tn,{e:()=>X});var C=Y(57770),R=Y(20698),x=Y(34702);function B(D,$){if(Array.isArray(D))for(const M of D)$(M[0],M[1],M[2]);else{const{x:M,y:I,z:T}=D,L=Math.min(M.length,I.length,T.length);for(let z=0;z<L;z++)$(M[z],I[z],T[z])}}function X(D,$={}){var M;const I=$.origin,T=(M=$.minDistance)!==null&&M!==void 0?M:1e-6,L=T*T,z=$.sigma,_=z!==void 0&&z>0,h=_?2*z*z:1,a=R.c.createCache(3),O=a.matrix;x.u.makeZero(O);const c=C.e.zero();let r=0,t=0;if(B(D,(b,S,v)=>{let P=b,Z=S,K=v;I&&(P-=I[0],Z-=I[1],K-=I[2]);const w=P*P+Z*Z+K*K;if(w<=L)return;const F=1/Math.sqrt(w);P*=F,Z*=F,K*=F;const E=_?Math.exp(-w/h):1;x.u.add(O,0,0,E*P*P),x.u.add(O,0,1,E*P*Z),x.u.add(O,0,2,E*P*K),x.u.add(O,1,0,E*Z*P),x.u.add(O,1,1,E*Z*Z),x.u.add(O,1,2,E*Z*K),x.u.add(O,2,0,E*K*P),x.u.add(O,2,1,E*K*Z),x.u.add(O,2,2,E*K*K),c[0]+=E*P,c[1]+=E*Z,c[2]+=E*K,r++,t+=E}),r===0||t<=0)return;R.c.compute(a);const e=C.e.create(x.u.get(O,0,0),x.u.get(O,1,0),x.u.get(O,2,0));if(!(C.e.magnitude(e)<1e-6))return C.e.normalize(e,e),C.e.dot(e,c)>0&&C.e.scale(e,e,-1),e}}),50804:((Xn,Tn,Y)=>{Y.d(Tn,{Y:()=>D,x:()=>X});var C=Y(31995),R=Y(57770),x=Y(20698),B=Y(34702),X;(function(z){let _;(function(a){function O(c){return{x:new Float64Array(c),y:new Float64Array(c),z:new Float64Array(c)}}a.empty=O})(_=z.Positions||(z.Positions={}));function h(a,O,c){return O??(O={bTransform:C.$.zero(),rmsd:0,nAlignedElements:0}),c?$(c,a,O):c=new D(a,O),L(c),O}z.compute=h})(X||(X={}));class D{constructor(_,h){var a;this.evdCache=x.c.createCache(4),this.translateB=C.$.identity(),this.rotateB=C.$.identity(),this.tempMatrix=C.$.identity(),this.a=_.a,this.b=_.b,this.length=(a=_.length)!==null&&a!==void 0?a:_.a.x.length,_.centerA?this.centerA=_.centerA:this.centerA=_.centerA=M(_.a,(0,R.e)(),this.length),_.centerB?this.centerB=_.centerB:this.centerB=_.centerB=M(_.b,(0,R.e)(),this.length),this.result=h}}function $(z,_,h){var a;z.a=_.a,z.b=_.b,z.length=(a=_.length)!==null&&a!==void 0?a:_.a.x.length,_.centerA?z.centerA=_.centerA:_.centerA=M(_.a,z.centerA,z.length),_.centerB?z.centerB=_.centerB:_.centerB=M(_.b,z.centerB,z.length),z.result=h}function M(z,_,h){let a=0,O=0,c=0;for(let r=0;r<h;r++)a+=z.x[r],O+=z.y[r],c+=z.z[r];return R.e.set(_,a/h,O/h,c/h),_}function I(z){const _=z.evdCache.matrix;B.u.makeZero(_);const h=z.a.x,a=z.a.y,O=z.a.z,c=z.b.x,r=z.b.y,t=z.b.z,e=z.centerA,b=z.centerB;let S=0;const v=z.length;for(let P=0;P<v;P++){const Z=h[P]-e[0],K=a[P]-e[1],w=O[P]-e[2],W=c[P]-b[0],F=r[P]-b[1],E=t[P]-b[2];S+=Z*Z+K*K+w*w+W*W+F*F+E*E,B.u.add(_,0,0,Z*W+K*F+w*E),B.u.add(_,0,1,-(w*F)+K*E),B.u.add(_,0,2,w*W-Z*E),B.u.add(_,0,3,-(K*W)+Z*F),B.u.add(_,1,0,-(w*F)+K*E),B.u.add(_,1,1,Z*W-K*F-w*E),B.u.add(_,1,2,K*W+Z*F),B.u.add(_,1,3,w*W+Z*E),B.u.add(_,2,0,w*W-Z*E),B.u.add(_,2,1,K*W+Z*F),B.u.add(_,2,2,-(Z*W)+K*F-w*E),B.u.add(_,2,3,w*F+K*E),B.u.add(_,3,0,-(K*W)+Z*F),B.u.add(_,3,1,w*W+Z*E),B.u.add(_,3,2,w*F+K*E),B.u.add(_,3,3,-(Z*W)-K*F+w*E)}return S}function T(z){const _=z.evdCache.matrix,h=B.u.get(_,1,3),a=B.u.get(_,2,3),O=B.u.get(_,3,3),c=B.u.get(_,0,3),r=2*a*a,t=2*O*O,e=2*h*h,b=2*h*a,S=2*c*O,v=2*h*O,P=2*c*a,Z=2*a*O,K=2*c*h;let w=z.translateB;C.$.setValue(w,0,3,-z.centerB[0]),C.$.setValue(w,1,3,-z.centerB[1]),C.$.setValue(w,2,3,-z.centerB[2]),w=z.rotateB,C.$.setValue(w,0,0,1-r-t),C.$.setValue(w,0,1,b+S),C.$.setValue(w,0,2,v-P),C.$.setValue(w,1,0,b-S),C.$.setValue(w,1,1,1-e-t),C.$.setValue(w,1,2,Z+K),C.$.setValue(w,2,0,v+P),C.$.setValue(w,2,1,Z-K),C.$.setValue(w,2,2,1-e-r),C.$.setValue(w,3,3,1),C.$.mul(z.tempMatrix,z.rotateB,z.translateB),w=z.translateB,C.$.setValue(w,0,3,z.centerA[0]),C.$.setValue(w,1,3,z.centerA[1]),C.$.setValue(w,2,3,z.centerA[2]),C.$.mul(z.result.bTransform,z.translateB,z.tempMatrix)}function L(z){const _=I(z);x.c.compute(z.evdCache);let h=_-2*z.evdCache.eigenValues[3];h=h<0?0:Math.sqrt(h/z.length),T(z),z.result.rmsd=h,z.result.nAlignedElements=z.length}}),52607:((Xn,Tn,Y)=>{Y.d(Tn,{U:()=>R});var C=Y(57770);function R(){return R.create(C.e.create(0,0,0),C.e.create(1,0,0))}(function(x){function B(c,r){return{origin:c,direction:r}}x.create=B;function X(c,r){return C.e.copy(c.origin,r.origin),C.e.copy(c.direction,r.direction),c}x.copy=X;function D(c){return X(x(),c)}x.clone=D;function $(c,r,t){return C.e.copy(c.origin,r.origin),C.e.normalize(c.direction,C.e.sub(c.direction,t,r.origin)),c}x.targetTo=$;function M(c,r,t){return C.e.transformMat4(c.origin,r.origin,t),C.e.transformDirection(c.direction,r.direction,t),c}x.transform=M;const I=(0,C.e)();function T(c,r){const{center:t,radius:e}=r,{origin:b,direction:S}=c,v=C.e.sub(I,b,t),P=C.e.dot(S,S),Z=2*C.e.dot(v,S),K=C.e.dot(v,v)-e*e,w=Z*Z-4*P*K;if(w<0)return-1;const W=(-Z-Math.sqrt(w))/(2*P);return W<0?-1:W}function L(c,r,t){const e=T(r,t);return e<0?!1:(C.e.scaleAndAdd(c,r.origin,r.direction,e),!0)}x.intersectSphere3D=L;function z(c,r){return T(c,r)>=0}x.isIntersectingSphere3D=z;function _(c,r){return C.e.distance(c.origin,r.center)<r.radius}x.isInsideSphere3D=_;function h(c,r){const{origin:t,direction:e}=c,[b,S,v]=r.min,[P,Z,K]=r.max,[w,W,F]=t,E=1/e[0],f=1/e[1],s=1/e[2];let i,d,u,l,p,m;return E>=0?(i=(b-w)*E,d=(P-w)*E):(i=(P-w)*E,d=(b-w)*E),f>=0?(u=(S-W)*f,l=(Z-W)*f):(u=(Z-W)*f,l=(S-W)*f),i>l||u>d||(u>i&&(i=u),l<d&&(d=l),s>=0?(p=(v-F)*s,m=(K-F)*s):(p=(K-F)*s,m=(v-F)*s),i>m||p>d)?-1:(p>i&&(i=p),m<d&&(d=m),i>=0?i:-1)}function a(c,r,t){const e=h(r,t);return e<0?!1:(C.e.scaleAndAdd(c,r.origin,r.direction,e),!0)}x.intersectBox3D=a;function O(c,r){return h(c,r)>=0}x.isIntersectingBox3D=O})(R||(R={}))}),54980:((Xn,Tn,Y)=>{Y.d(Tn,{J:()=>D});var C=Y(67875),R=Y(76082),x=Y(31995),B=Y(74554),X=Y(57770),D;(function(I){I.DefaultName="1_555",I.Default=T(I.DefaultName,x.$.identity()),I.RotationTranslationEpsilon=.005;function T(F,E,f){var s;let{assembly:i,ncsId:d,hkl:u,spgrOp:l,key:p}=f||{};const m=u?X.e.clone(u):(0,X.e)();l=l??-1,p=p??-1,d=d||-1;const g=x.$.isIdentity(E),k=h(f,g),J=(s=f?.instanceId)!==null&&s!==void 0?s:F;return g?{name:F,instanceId:J,assembly:i,matrix:E,inverse:x.$.identity(),isIdentity:!0,hkl:m,spgrOp:l,ncsId:d,suffix:k,key:p}:(x.$.isRotationAndTranslation(E,I.RotationTranslationEpsilon)||console.warn(`Symmetry operator (${F}) should be a composition of rotation and translation.`),{name:F,instanceId:J,assembly:i,matrix:E,inverse:x.$.invert((0,x.$)(),E),isIdentity:!1,hkl:m,spgrOp:l,key:p,ncsId:d,suffix:k})}I.create=T;function L(F){return!!F&&!!F.matrix&&!!F.inverse&&typeof F.name=="string"}function z(F,E,f,s){const i=d=>d>=0&&d<=9?`${d}`:`(${d})`;return`${F+1}_${i(E+5)}${i(f+5)}${i(s+5)}`}I.getSymmetryOperatorName=z;function _(F){return"ASM-"+F.join("-")}I.getAssemblyOperatorName=_;function h(F,E){if(!F)return"";if(F.assembly)return L(F)?F.suffix:E?"":`_${F.assembly.operId}`;if(typeof F.spgrOp<"u"&&typeof F.hkl<"u"&&F.spgrOp!==-1){const[f,s,i]=F.hkl;return`-${z(F.spgrOp,f,s,i)}`}return F.ncsId!==-1?`_${F.ncsId}`:""}const a=(0,x.$)();function O(F,E){x.$.setIdentity(a);for(let f=0;f<3;f++)for(let s=0;s<3;s++)x.$.setValue(a,f,s,R.U.getValue(F,f,s));return x.$.setTranslation(a,E),x.$.isRotationAndTranslation(a,I.RotationTranslationEpsilon)}I.checkIfRotationAndTranslation=O;function c(F,E,f,s){const i=x.$.identity();for(let d=0;d<3;d++)for(let u=0;u<3;u++)x.$.setValue(i,d,u,R.U.getValue(E,d,u));return x.$.setTranslation(i,f),T(F,i,{ncsId:s})}I.ofRotationAndOffset=c;const r=B.k.identity(),t=(0,B.k)(),e=(0,B.k)(),b=(0,X.e)();function S(F,E,f){const s=E.inverse;if(E.isIdentity)return x.$.copy(F,s);const i=1-f;x.$.getRotation(t,s),B.k.slerp(t,r,t,i);const d=B.k.getAxisAngle(b,t);return x.$.fromRotation(F,d,b),x.$.setValue(F,0,3,i*x.$.getValue(s,0,3)),x.$.setValue(F,1,3,i*x.$.getValue(s,1,3)),x.$.setValue(F,2,3,i*x.$.getValue(s,2,3)),F}I.lerpFromIdentity=S;function v(F,E,f,s){if(Math.abs(s)<=1e-5)return x.$.copy(F,E);if(Math.abs(s-1)<=1e-5)return x.$.copy(F,f);x.$.getRotation(t,E),x.$.getRotation(e,f),B.k.slerp(e,t,e,s);const i=B.k.getAxisAngle(b,e);return x.$.fromRotation(F,i,b),x.$.setValue(F,0,3,(0,C.Cc)(x.$.getValue(E,0,3),x.$.getValue(f,0,3),s)),x.$.setValue(F,1,3,(0,C.Cc)(x.$.getValue(E,1,3),x.$.getValue(f,1,3),s)),x.$.setValue(F,2,3,(0,C.Cc)(x.$.getValue(E,2,3),x.$.getValue(f,2,3),s)),F}I.slerp=v;function P(F,E){const f=x.$.mul((0,x.$)(),E.matrix,F.matrix);return T(E.name,f,E)}I.compose=P;class Z{constructor(E,f,s=$){this.operator=E,this.coordinates=f,this.r=s,this._x=f.x,this._y=f.y,this._z=f.z,this._m=E.matrix}invariantPosition(E,f){return f[0]=this._x[E],f[1]=this._y[E],f[2]=this._z[E],f}position(E,f){return f[0]=this._x[E],f[1]=this._y[E],f[2]=this._z[E],X.e.transformMat4(f,f,this._m),f}x(E){const f=this._m,s=f[0],i=f[4],d=f[8],u=f[12],l=this._x[E],p=this._y[E],m=this._z[E],g=f[3]*l+f[7]*p+f[11]*m+f[15]||1;return(s*l+i*p+d*m+u)/g}y(E){const f=this._m,s=f[1],i=f[5],d=f[9],u=f[13],l=this._x[E],p=this._y[E],m=this._z[E],g=f[3]*l+f[7]*p+f[11]*m+f[15]||1;return(s*l+i*p+d*m+u)/g}z(E){const f=this._m,s=f[2],i=f[6],d=f[10],u=f[14],l=this._x[E],p=this._y[E],m=this._z[E],g=f[3]*l+f[7]*p+f[11]*m+f[15]||1;return(s*l+i*p+d*m+u)/g}}class K{constructor(E,f,s=$){this.operator=E,this.coordinates=f,this.r=s,this._x=f.x,this._y=f.y,this._z=f.z,this._m=E.matrix}invariantPosition(E,f){return f[0]=this._x[E],f[1]=this._y[E],f[2]=this._z[E],f}position(E,f){return f[0]=this.x(E),f[1]=this.y(E),f[2]=this.z(E),f}x(E){const f=this._m;return f[0]*this._x[E]+f[4]*this._y[E]+f[8]*this._z[E]+f[12]}y(E){const f=this._m;return f[1]*this._x[E]+f[5]*this._y[E]+f[9]*this._z[E]+f[13]}z(E){const f=this._m;return f[2]*this._x[E]+f[6]*this._y[E]+f[10]*this._z[E]+f[14]}}class w{constructor(E,f,s=$){this.operator=E,this.coordinates=f,this.r=s,this._x=f.x,this._y=f.y,this._z=f.z}invariantPosition(E,f){return f[0]=this._x[E],f[1]=this._y[E],f[2]=this._z[E],f}position(E,f){return f[0]=this._x[E],f[1]=this._y[E],f[2]=this._z[E],f}x(E){return this._x[E]}y(E){return this._y[E]}z(E){return this._z[E]}}function W(F,E,f=$){return x.$.isIdentity(F.matrix)?new w(F,E,f):M(F.matrix)?new K(F,E,f):new Z(F,E,f)}I.createMapping=W})(D||(D={}));function $(I){return 0}function M(I){return I[3]===0&&I[7]===0&&I[11]===0&&I[15]===1}}),56094:((Xn,Tn,Y)=>{Y.d(Tn,{U5:()=>C,lc:()=>O});function C(c){if(c<=1)return 1;let r=1;for(;r<c;)r<<=1;return r}const R=new Map;function x(c){let r=R.get(c);if(!r){const t=new Float64Array(c),e=new Float64Array(c);for(let v=0;v<c;v++){const P=-2*Math.PI*v/c;t[v]=Math.cos(P),e[v]=Math.sin(P)}const b=new Uint32Array(c);let S=0;for(let v=1;v<c;v++){let P=c>>1;for(;S&P;P>>=1)S^=P;S^=P,b[v]=S}r=[t,e,b],R.set(c,r)}return r}let B=new Float32Array(0),X=new Float32Array(0),D=new Float64Array(0),$=new Float64Array(0);function M(c,r){return r instanceof Float32Array?(B.length<c&&(B=new Float32Array(c),X=new Float32Array(c)),[B,X]):(D.length<c&&(D=new Float64Array(c),$=new Float64Array(c)),[D,$])}function I(c,r,t,e,b){const[S,v,P]=x(e);for(let w=1;w<e;w++){const W=P[w];if(w<W){const F=t+w*b,E=t+W*b;let f=c[F];c[F]=c[E],c[E]=f,f=r[F],r[F]=r[E],r[E]=f}}let Z=0;for(let w=e;w>1;w>>=1)Z++;let K=1;if((Z&1)===1){for(let w=0;w<e;w+=2){const W=t+w*b,F=t+(w+1)*b,E=c[W],f=r[W],s=c[F],i=r[F];c[W]=E+s,r[W]=f+i,c[F]=E-s,r[F]=f-i}K=2}for(;K<e;K<<=2){const w=K<<2,W=e/w|0,F=W<<1,E=F+W;for(let f=0;f<e;f+=w){let s=0,i=0,d=0;for(let u=0;u<K;u++){const l=t+(f+u)*b,p=l+K*b,m=p+K*b,g=m+K*b,k=c[l],J=r[l],ln=c[p],cn=r[p],dn=c[m],Pn=r[m],Cn=c[g],yn=r[g],fn=S[s],On=v[s],En=S[i],A=v[i],q=S[d],nn=v[d],xn=ln*En-cn*A,zn=ln*A+cn*En,Sn=dn*fn-Pn*On,jn=dn*On+Pn*fn,j=Cn*q-yn*nn,H=Cn*nn+yn*q,en=k+xn,Q=J+zn,on=k-xn,_n=J-zn,un=Sn+j,An=jn+H,vn=Sn-j,Un=jn-H;c[l]=en+un,r[l]=Q+An,c[m]=en-un,r[m]=Q-An,c[p]=on+Un,r[p]=_n-vn,c[g]=on-Un,r[g]=_n+vn,s+=W,i+=F,d+=E}}}}const T=16;function L(c,r,t,e,b,S,v,P){const Z=T;for(let K=0;K<b;K+=Z){const w=K+Z<b?K+Z:b;for(let W=0;W<S;W+=Z){const F=W+Z<S?W+Z:S;for(let E=K;E<w;E++){const f=v+E*S;for(let s=W;s<F;s++){const i=f+s,d=P+s*b+E;t[d]=c[i],e[d]=r[i]}}}}}function z(c,r,t,e,b,S,v){const P=S*v;for(let Z=0;Z<b;Z++)L(c,r,t,e,S,v,Z*P,Z*P)}function _(c,r,t,e,b,S,v){L(c,r,t,e,b,S*v,0,0)}function h(c,r,t,e,b,S,v){L(c,r,t,e,S*v,b,0,0)}function a(c,r,t,e,b){const[S,v]=M(t*e*b,c);for(let P=0;P<t;P++)for(let Z=0;Z<e;Z++)I(c,r,P*e*b+Z*b,b,1);z(c,r,S,v,t,e,b);for(let P=0;P<t;P++)for(let Z=0;Z<b;Z++)I(S,v,P*b*e+Z*e,e,1);z(S,v,c,r,t,b,e),_(c,r,S,v,t,e,b);for(let P=0;P<e;P++)for(let Z=0;Z<b;Z++)I(S,v,P*b*t+Z*t,t,1);h(S,v,c,r,t,e,b)}function O(c,r,t,e,b,S){const v=b>>1,P=v+1,Z=t*e,[K,w]=M(Z*P,c);z(c,r,K,w,t,e,P);for(let f=0;f<t;f++)for(let s=0;s<P;s++)I(K,w,f*P*e+s*e,e,1);z(K,w,c,r,t,P,e),_(c,r,K,w,t,e,P);for(let f=0;f<e;f++)for(let s=0;s<P;s++)I(K,w,f*P*t+s*t,t,1);h(K,w,c,r,t,e,P);const W=c instanceof Float32Array?new Float32Array(b):new Float64Array(b),F=c instanceof Float32Array?new Float32Array(b):new Float64Array(b);let E=0;for(;E+1<Z;E+=2){const f=E*P,s=(E+1)*P;W[0]=c[f]-r[s],F[0]=r[f]+c[s];for(let u=1;u<v;u++){const l=c[f+u],p=r[f+u],m=c[s+u],g=r[s+u];W[u]=l-g,F[u]=p+m;const k=b-u;W[k]=l+g,F[k]=m-p}W[v]=c[f+v]-r[s+v],F[v]=r[f+v]+c[s+v],I(W,F,0,b,1);const i=E*b,d=(E+1)*b;for(let u=0;u<b;u++)S[i+u]=W[u],S[d+u]=F[u]}if(E<Z){const f=E*P;W[0]=c[f],F[0]=r[f];for(let i=1;i<v;i++){const d=c[f+i],u=r[f+i];W[i]=d,F[i]=u;const l=b-i;W[l]=d,F[l]=-u}W[v]=c[f+v],F[v]=r[f+v],I(W,F,0,b,1);const s=E*b;for(let i=0;i<b;i++)S[s+i]=W[i]}}}),57726:((Xn,Tn,Y)=>{Y.d(Tn,{$y:()=>R,L8:()=>D,zy:()=>X});var C=Y(7305);function R($,M,I){if(I)return x($,M,I.min,I.max);{const[T,L]=(0,C.em)($);return x($,M,T,L)}}function x($,M,I,T){let L=(T-I)/M;L===0&&(L=1);const z=new Int32Array(M);for(let _=0,h=$.length;_<h;_++){let a=Math.floor(($[_]-I)/L);a>=M?a=M-1:a<0&&(a=0),z[a]++}return{min:I,max:T,binWidth:L,counts:z}}function B($,M,I){const{counts:T,min:L,binWidth:z}=$,_=T.length;if(_===0)return L;let h=0;for(let c=0;c<_;++c)c!==I&&(h+=T[c]);if(h===0)return L;const a=Math.max(0,Math.min(1,M))*h;let O=0;for(let c=0;c<_;++c){if(c===I)continue;const r=T[c];if(r===0)continue;const t=O+r;if(t>=a){const e=r>0?(a-O)/r:0;return L+(c+e)*z}O=t}return L+_*z}function X($,M){const{counts:I,min:T,binWidth:L}=$,z=I.length;let _;M?.ignoreZero&&L>0&&Math.floor((0-T)/L)===0&&(_=0);let h=0,a=0,O=0,c=-1,r=-1;for(let P=0;P<z;++P){if(P===_)continue;const Z=I[P];if(Z===0)continue;const K=T+(P+.5)*L;h+=Z,a+=Z*K,O+=Z*K*K,c<0&&(c=P),r=P}if(h===0)return{count:0,min:T,max:T,mean:T,sigma:0,p1:T,p50:T,p95:T,p99:T};const t=a/h,e=Math.max(0,O/h-t*t),b=Math.sqrt(e),S=T+c*L,v=T+(r+1)*L;return{count:h,min:S,max:v,mean:t,sigma:b,p1:B($,.01,_),p50:B($,.5,_),p95:B($,.95,_),p99:B($,.99,_)}}function D($,M){const I=$.counts.length;if(M<=0||M>=I)return $;const T=new Int32Array(M);for(let z=0;z<I;++z){let _=Math.floor(z*M/I);_>=M&&(_=M-1),T[_]+=$.counts[z]}const L=($.max-$.min)/M||1;return{min:$.min,max:$.max,binWidth:L,counts:T}}}),57770:((Xn,Tn,Y)=>{Y.d(Tn,{e:()=>X});var C=Y(31995),R=Y(67875),x=Y(71e3);const B=isFinite;function X(){return X.zero()}(function(D){function $(){const y=[.1,0,0];return y[0]=0,y}D.zero=$;function M(y){const U=$();return U[0]=y[0],U[1]=y[1],U[2]=y[2],U}D.clone=M;function I(y){return Array.isArray(y)&&y.length===3}D.is=I;function T(y){return B(y[0])&&B(y[1])&&B(y[2])}D.isFinite=T;function L(y){return Number.isInteger(y[0])&&Number.isInteger(y[1])&&Number.isInteger(y[2])}D.isInteger=L;function z(y){return Number.isNaN(y[0])||Number.isNaN(y[1])||Number.isNaN(y[2])}D.hasNaN=z;function _(y){return y[0]=NaN,y[1]=NaN,y[2]=NaN,y}D.setNaN=_;function h(y){return r(y.x,y.y,y.z)}D.fromObj=h;function a(y){return{x:y[0],y:y[1],z:y[2]}}D.toObj=a;function O(y,U,N){return y[0]=U[N+0],y[1]=U[N+1],y[2]=U[N+2],y}D.fromArray=O;function c(y,U,N){return U[N+0]=y[0],U[N+1]=y[1],U[N+2]=y[2],U}D.toArray=c;function r(y,U,N){const an=$();return an[0]=y,an[1]=U,an[2]=N,an}D.create=r;function t(y){const U=$();return U[0]=y[0],U[1]=y[1],U[2]=y[2],U}D.ofArray=t;function e(y,U,N,an){return y[0]=U,y[1]=N,y[2]=an,y}D.set=e;function b(y,U){return y[0]=U[0],y[1]=U[1],y[2]=U[2],y}D.copy=b;function S(y,U,N){return y[0]=U[0]+N[0],y[1]=U[1]+N[1],y[2]=U[2]+N[2],y}D.add=S;function v(y,U,N){return y[0]=U[0]-N[0],y[1]=U[1]-N[1],y[2]=U[2]-N[2],y}D.sub=v;function P(y,U,N){return y[0]=U[0]*N[0],y[1]=U[1]*N[1],y[2]=U[2]*N[2],y}D.mul=P;function Z(y,U,N){return y[0]=U[0]/N[0],y[1]=U[1]/N[1],y[2]=U[2]/N[2],y}D.div=Z;function K(y,U,N){return y[0]=U[0]%N[0],y[1]=U[1]%N[1],y[2]=U[2]%N[2],y}D.mod=K;function w(y,U,N){return y[0]=U[0]*N,y[1]=U[1]*N,y[2]=U[2]*N,y}D.scale=w;function W(y,U,N,an){return y[0]=U[0]+N[0]*an,y[1]=U[1]+N[1]*an,y[2]=U[2]+N[2]*an,y}D.scaleAndAdd=W;function F(y,U,N,an){return y[0]=U[0]-N[0]*an,y[1]=U[1]-N[1]*an,y[2]=U[2]-N[2]*an,y}D.scaleAndSub=F;function E(y,U,N){return y[0]=U[0]+N,y[1]=U[1]+N,y[2]=U[2]+N,y}D.addScalar=E;function f(y,U,N){return y[0]=U[0]-N,y[1]=U[1]-N,y[2]=U[2]-N,y}D.subScalar=f;function s(y,U){return y[0]=Math.round(U[0]),y[1]=Math.round(U[1]),y[2]=Math.round(U[2]),y}D.round=s;function i(y,U){return y[0]=Math.ceil(U[0]),y[1]=Math.ceil(U[1]),y[2]=Math.ceil(U[2]),y}D.ceil=i;function d(y,U){return y[0]=Math.floor(U[0]),y[1]=Math.floor(U[1]),y[2]=Math.floor(U[2]),y}D.floor=d;function u(y,U){return y[0]=Math.trunc(U[0]),y[1]=Math.trunc(U[1]),y[2]=Math.trunc(U[2]),y}D.trunc=u;function l(y,U){return y[0]=Math.abs(U[0]),y[1]=Math.abs(U[1]),y[2]=Math.abs(U[2]),y}D.abs=l;function p(y,U,N){return y[0]=Math.min(U[0],N[0]),y[1]=Math.min(U[1],N[1]),y[2]=Math.min(U[2],N[2]),y}D.min=p;function m(y,U,N){return y[0]=Math.max(U[0],N[0]),y[1]=Math.max(U[1],N[1]),y[2]=Math.max(U[2],N[2]),y}D.max=m;function g(y,U,N,an){return y[0]=Math.max(N[0],Math.min(an[0],U[0])),y[1]=Math.max(N[1],Math.min(an[1],U[1])),y[2]=Math.max(N[2],Math.min(an[2],U[2])),y}D.clamp=g;function k(y,U){const N=U[0]-y[0],an=U[1]-y[1],bn=U[2]-y[2];return Math.sqrt(N*N+an*an+bn*bn)}D.distance=k;function J(y,U){const N=U[0]-y[0],an=U[1]-y[1],bn=U[2]-y[2];return N*N+an*an+bn*bn}D.squaredDistance=J;function ln(y){const U=y[0],N=y[1],an=y[2];return Math.sqrt(U*U+N*N+an*an)}D.magnitude=ln;function cn(y){const U=y[0],N=y[1],an=y[2];return U*U+N*N+an*an}D.squaredMagnitude=cn;function dn(y,U,N){return w(y,yn(y,U),N)}D.setMagnitude=dn;function Pn(y,U){return y[0]=-U[0],y[1]=-U[1],y[2]=-U[2],y}D.negate=Pn;function Cn(y,U){return y[0]=1/U[0],y[1]=1/U[1],y[2]=1/U[2],y}D.inverse=Cn;function yn(y,U){const N=U[0],an=U[1],bn=U[2];let In=N*N+an*an+bn*bn;return In>0&&(In=1/Math.sqrt(In),y[0]=U[0]*In,y[1]=U[1]*In,y[2]=U[2]*In),y}D.normalize=yn;function fn(y,U){return y[0]*U[0]+y[1]*U[1]+y[2]*U[2]}D.dot=fn;function On(y,U,N){const an=U[0],bn=U[1],In=U[2],wn=N[0],Yn=N[1],Vn=N[2];return y[0]=bn*Vn-In*Yn,y[1]=In*wn-an*Vn,y[2]=an*Yn-bn*wn,y}D.cross=On;function En(y,U,N,an){const bn=U[0],In=U[1],wn=U[2];return y[0]=bn+an*(N[0]-bn),y[1]=In+an*(N[1]-In),y[2]=wn+an*(N[2]-wn),y}D.lerp=En;const A=$();function q(y,U,N,an){const bn=(0,R.qE)(fn(U,N),-1,1),In=Math.acos(bn)*an;return W(A,N,U,-bn),yn(A,A),S(y,w(y,U,Math.cos(In)),w(A,A,Math.sin(In)))}D.slerp=q;function nn(y,U,N,an,bn,In){const wn=In*In,Yn=wn*(2*In-3)+1,Vn=wn*(In-2)+In,nt=wn*(In-1),tt=wn*(3-2*In);return y[0]=U[0]*Yn+N[0]*Vn+an[0]*nt+bn[0]*tt,y[1]=U[1]*Yn+N[1]*Vn+an[1]*nt+bn[1]*tt,y[2]=U[2]*Yn+N[2]*Vn+an[2]*nt+bn[2]*tt,y}D.hermite=nn;function xn(y,U,N,an,bn,In){const wn=1-In,Yn=wn*wn,Vn=In*In,nt=Yn*wn,tt=3*In*Yn,et=3*Vn*wn,rt=Vn*In;return y[0]=U[0]*nt+N[0]*tt+an[0]*et+bn[0]*rt,y[1]=U[1]*nt+N[1]*tt+an[1]*et+bn[1]*rt,y[2]=U[2]*nt+N[2]*tt+an[2]*et+bn[2]*rt,y}D.bezier=xn;function zn(y,U,N,an,bn){return y[0]=(0,R.iD)(U[0],N[0],an[0],bn),y[1]=(0,R.iD)(U[1],N[1],an[1],bn),y[2]=(0,R.iD)(U[2],N[2],an[2],bn),y}D.quadraticBezier=zn;function Sn(y,U,N,an,bn,In,wn){return y[0]=(0,R.Y7)(U[0],N[0],an[0],bn[0],In,wn),y[1]=(0,R.Y7)(U[1],N[1],an[1],bn[1],In,wn),y[2]=(0,R.Y7)(U[2],N[2],an[2],bn[2],In,wn),y}D.spline=Sn;function jn(y,U){const N=Math.random()*2*Math.PI,an=Math.random()*2-1,bn=Math.sqrt(1-an*an)*U;return y[0]=Math.cos(N)*bn,y[1]=Math.sin(N)*bn,y[2]=an*U,y}D.random=jn;function j(y,U,N){const an=U[0],bn=U[1],In=U[2],wn=1/(N[3]*an+N[7]*bn+N[11]*In+N[15]||1);return y[0]=(N[0]*an+N[4]*bn+N[8]*In+N[12])*wn,y[1]=(N[1]*an+N[5]*bn+N[9]*In+N[13])*wn,y[2]=(N[2]*an+N[6]*bn+N[10]*In+N[14])*wn,y}D.transformMat4=j;function H(y,U,N){const an=U[0],bn=U[1],In=U[2];return y[0]=N[0]*an+N[4]*bn+N[8]*In,y[1]=N[1]*an+N[5]*bn+N[9]*In,y[2]=N[2]*an+N[6]*bn+N[10]*In,yn(y,y)}D.transformDirection=H;function en(y,U,N,an,bn,In){const wn=U[0+bn],Yn=U[1+bn],Vn=U[2+bn],nt=1/(N[3+In]*wn+N[7+In]*Yn+N[11+In]*Vn+N[15+In]||1);return y[0+an]=(N[0+In]*wn+N[4+In]*Yn+N[8+In]*Vn+N[12+In])*nt,y[1+an]=(N[1+In]*wn+N[5+In]*Yn+N[9+In]*Vn+N[13+In])*nt,y[2+an]=(N[2+In]*wn+N[6+In]*Yn+N[10+In]*Vn+N[14+In])*nt,y}D.transformMat4Offset=en;function Q(y,U,N,an,bn,In){const wn=U[0+bn],Yn=U[1+bn],Vn=U[2+bn];y[0+an]=N[0+In]*wn+N[4+In]*Yn+N[8+In]*Vn,y[1+an]=N[1+In]*wn+N[5+In]*Yn+N[9+In]*Vn,y[2+an]=N[2+In]*wn+N[6+In]*Yn+N[10+In]*Vn;const nt=Math.hypot(y[0+an],y[1+an],y[2+an]);return nt>0&&(y[0+an]/=nt,y[1+an]/=nt,y[2+an]/=nt),y}D.transformDirectionOffset=Q;function on(y,U,N){const an=U[0],bn=U[1],In=U[2];return y[0]=an*N[0]+bn*N[3]+In*N[6],y[1]=an*N[1]+bn*N[4]+In*N[7],y[2]=an*N[2]+bn*N[5]+In*N[8],y}D.transformMat3=on;function _n(y,U,N){const an=U[0],bn=U[1],In=U[2],wn=N[0],Yn=N[1],Vn=N[2],nt=N[3],tt=nt*an+Yn*In-Vn*bn,et=nt*bn+Vn*an-wn*In,rt=nt*In+wn*bn-Yn*an,st=-wn*an-Yn*bn-Vn*In;return y[0]=tt*nt+st*-wn+et*-Vn-rt*-Yn,y[1]=et*nt+st*-Yn+rt*-wn-tt*-Vn,y[2]=rt*nt+st*-Vn+tt*-Yn-et*-wn,y}D.transformQuat=_n;function un(y,U){const N=Math.sqrt(cn(y)*cn(U));if(N===0)return Math.PI/2;const an=fn(y,U)/N;return Math.acos((0,R.qE)(an,-1,1))}D.angle=un;const An=$(),vn=$(),Un=$(),$n=$(),qn=$(),kn=$(),Hn=$();function n(y,U,N,an){v(An,y,U),v(vn,N,U),v(Un,U,N),v($n,an,N),On(qn,An,vn),On(kn,Un,$n);const bn=un(qn,kn);return On(Hn,qn,kn),fn(vn,Hn)>0?bn:-bn}D.dihedralAngle=n;function o(y,U,N,an){return D.set(y,an*Math.cos(N)*Math.sin(U),an*Math.sin(N)*Math.sin(U),an*Math.cos(U))}D.directionFromSpherical=o;function G(y,U){return y[0]===U[0]&&y[1]===U[1]&&y[2]===U[2]}D.exactEquals=G;function V(y,U){const N=y[0],an=y[1],bn=y[2],In=U[0],wn=U[1],Yn=U[2];return Math.abs(N-In)<=x.p*Math.max(1,Math.abs(N),Math.abs(In))&&Math.abs(an-wn)<=x.p*Math.max(1,Math.abs(an),Math.abs(wn))&&Math.abs(bn-Yn)<=x.p*Math.max(1,Math.abs(bn),Math.abs(Yn))}D.equals=V;const tn=$();function rn(y,U,N){const an=un(U,N);if(Math.abs(an)<1e-4)return C.$.setIdentity(y);if(Math.abs(an-Math.PI)<x.p)return C.$.fromRotation(y,Math.PI,Math.abs(U[0])<.9?D.unitX:D.unitZ);const bn=On(tn,U,N);return C.$.fromRotation(y,an,bn)}D.makeRotation=rn;const sn=D();function hn(y,U,N,an){const bn=Math.cos(an),In=Math.sin(an),wn=D.dot(U,N);return D.cross(sn,N,U),y[0]=U[0]*bn+sn[0]*In+N[0]*wn*(1-bn),y[1]=U[1]*bn+sn[1]*In+N[1]*wn*(1-bn),y[2]=U[2]*bn+sn[2]*In+N[2]*wn*(1-bn),y}D.rotateAroundAxis=hn;function mn(y){return y[0]===0&&y[1]===0&&y[2]===0}D.isZero=mn;function Mn(y,U,N,an){v(y,U,an);const bn=fn(N,y)/cn(N);return S(y,w(y,N,bn),an)}D.projectPointOnVector=Mn;const gn=$();function pn(y,U,N,an){return yn(gn,N),v(y,U,an),v(y,U,w(gn,gn,fn(y,gn)))}D.projectPointOnPlane=pn;function Dn(y,U,N){const an=fn(N,U)/cn(N);return w(y,N,an)}D.projectOnVector=Dn;const Bn=$();function Rn(y,U,N){return Dn(Bn,U,N),v(y,U,Bn)}D.projectOnPlane=Rn;function Fn(y,U,N){return yn(y,On(y,On(y,U,N),U)),!D.isZero(y)||(y[0]=1,y[1]=0,y[2]=0,yn(y,On(y,On(y,U,y),U)),!D.isZero(y))||(y[0]=0,y[1]=1,y[2]=0,yn(y,On(y,On(y,U,y),U)),!D.isZero(y))||(yn(y,N),!D.isZero(y))||(y[0]=1,y[1]=0,y[2]=0),y}D.orthogonalize=Fn;function Kn(y,U,N){return fn(U,N)>0?b(y,U):Pn(y,b(y,U)),y}D.matchDirection=Kn;function Gn(y,U){if(mn(U))return b(y,D.unitX);{const N=$();return Math.abs(U[0])<Math.abs(U[1])&&Math.abs(U[0])<Math.abs(U[2])?(N[0]=0,N[1]=U[2],N[2]=-U[1]):Math.abs(U[1])<Math.abs(U[2])?(N[0]=-U[2],N[1]=0,N[2]=U[0]):(N[0]=U[1],N[1]=-U[0],N[2]=0),yn(y,N)}}D.orthogonalDirection=Gn;const Jn=$(),Nn=$();function Zn(y,U,N,an){return v(Jn,N,U),v(Nn,an,U),yn(y,On(y,Jn,Nn))}D.triangleNormal=Zn;const Wn=$();function Ln(y,U,N){return D.scaleAndAdd(y,U,D.sub(Wn,N,U),.5)}D.center=Ln;function Qn(y,U){return`[${y[0].toPrecision(U)} ${y[1].toPrecision(U)} ${y[2].toPrecision(U)}]`}D.toString=Qn,D.origin=r(0,0,0),D.unit=r(1,1,1),D.negUnit=r(-1,-1,-1),D.unitX=r(1,0,0),D.unitY=r(0,1,0),D.unitZ=r(0,0,1),D.negUnitX=r(-1,0,0),D.negUnitY=r(0,-1,0),D.negUnitZ=r(0,0,-1)})(X||(X={}))}),61459:((Xn,Tn,Y)=>{Y.d(Tn,{Z:()=>R});var C=Y(71e3);function R(){return R.zero()}(function(x){function B(){const s=[.1,0,0,0];return s[0]=0,s}x.zero=B;function X(s){const i=B();return i[0]=s[0],i[1]=s[1],i[2]=s[2],i[3]=s[3],i}x.clone=X;function D(s,i,d,u){const l=B();return l[0]=s,l[1]=i,l[2]=d,l[3]=u,l}x.create=D;function $(s,i){return s[0]=i.center[0],s[1]=i.center[1],s[2]=i.center[2],s[3]=i.radius,s}x.fromSphere=$;function M(s){return $(B(),s)}x.ofSphere=M;function I(s){return Number.isNaN(s[0])||Number.isNaN(s[1])||Number.isNaN(s[2])||Number.isNaN(s[3])}x.hasNaN=I;function T(s){return Array.isArray(s)&&s.length===4}x.is=T;function L(s,i,d){return i[d+0]=s[0],i[d+1]=s[1],i[d+2]=s[2],i[d+3]=s[3],i}x.toArray=L;function z(s,i,d){return s[0]=i[d+0],s[1]=i[d+1],s[2]=i[d+2],s[3]=i[d+3],s}x.fromArray=z;function _(s,i,d){i[d+0]=s[0],i[d+1]=s[1],i[d+2]=s[2]}x.toVec3Array=_;function h(s,i,d){return s[0]=i[d+0],s[1]=i[d+1],s[2]=i[d+2],s[3]=0,s}x.fromVec3Array=h;function a(s,i){return s[0]=i[0],s[1]=i[1],s[2]=i[2],s[3]=i[3],s}x.copy=a;function O(s,i,d,u,l){return s[0]=i,s[1]=d,s[2]=u,s[3]=l,s}x.set=O;function c(s,i,d){return s[0]=i[0]+d[0],s[1]=i[1]+d[1],s[2]=i[2]+d[2],s[3]=i[3]+d[3],s}x.add=c;function r(s,i){const d=i[0]-s[0],u=i[1]-s[1],l=i[2]-s[2],p=i[3]-s[3];return Math.sqrt(d*d+u*u+l*l+p*p)}x.distance=r;function t(s,i,d){return s[0]=i[0]*d,s[1]=i[1]*d,s[2]=i[2]*d,s[4]=i[4]*d,s}x.scale=t;function e(s,i){return s[0]=Math.round(i[0]),s[1]=Math.round(i[1]),s[2]=Math.round(i[2]),s[3]=Math.round(i[3]),s}x.round=e;function b(s,i){return s[0]=Math.ceil(i[0]),s[1]=Math.ceil(i[1]),s[2]=Math.ceil(i[2]),s[3]=Math.ceil(i[3]),s}x.ceil=b;function S(s,i){return s[0]=Math.floor(i[0]),s[1]=Math.floor(i[1]),s[2]=Math.floor(i[2]),s[3]=Math.floor(i[3]),s}x.floor=S;function v(s,i){const d=i[0]-s[0],u=i[1]-s[1],l=i[2]-s[2],p=i[3]-s[3];return d*d+u*u+l*l+p*p}x.squaredDistance=v;function P(s){const i=s[0],d=s[1],u=s[2],l=s[3];return Math.sqrt(i*i+d*d+u*u+l*l)}x.norm=P;function Z(s){const i=s[0],d=s[1],u=s[2],l=s[3];return i*i+d*d+u*u+l*l}x.squaredNorm=Z;function K(s,i,d){const u=i[0],l=i[1],p=i[2],m=i[3];return s[0]=d[0]*u+d[4]*l+d[8]*p+d[12]*m,s[1]=d[1]*u+d[5]*l+d[9]*p+d[13]*m,s[2]=d[2]*u+d[6]*l+d[10]*p+d[14]*m,s[3]=d[3]*u+d[7]*l+d[11]*p+d[15]*m,s}x.transformMat4=K;function w(s,i){return s[0]*i[0]+s[1]*i[1]+s[2]*i[2]+s[3]*i[3]}x.dot=w;function W(s,i){return s[0]=1/i[0],s[1]=1/i[1],s[2]=1/i[2],s[3]=1/i[3],s}x.inverse=W;function F(s,i){return s[0]===i[0]&&s[1]===i[1]&&s[2]===i[2]&&s[3]===i[3]}x.exactEquals=F;function E(s,i){const d=s[0],u=s[1],l=s[2],p=s[3],m=i[0],g=i[1],k=i[2],J=i[3];return Math.abs(d-m)<=C.p*Math.max(1,Math.abs(d),Math.abs(m))&&Math.abs(u-g)<=C.p*Math.max(1,Math.abs(u),Math.abs(g))&&Math.abs(l-k)<=C.p*Math.max(1,Math.abs(l),Math.abs(k))&&Math.abs(p-J)<=C.p*Math.max(1,Math.abs(p),Math.abs(J))}x.equals=E;function f(s,i){return`[${s[0].toPrecision(i)} ${s[1].toPrecision(i)} ${s[2].toPrecision(i)}  ${s[3].toPrecision(i)}]`}x.toString=f})(R||(R={}))}),64748:((Xn,Tn,Y)=>{Y.d(Tn,{o:()=>B});var C=Y(57770),R=Y(29438);function x({box:X,dimensions:D}){return Vec3.div(Vec3(),Box3D.size(Vec3(),X),Vec3.subScalar(Vec3(),D,1))}function B(X,D,$){const M=new Float32Array(X);for(let I=0;I<M.length;I++)M[I]=D+$*I;return M}}),67875:((Xn,Tn,Y)=>{Y.d(Tn,{Cc:()=>D,S8:()=>C,TF:()=>I,Y7:()=>$,iD:()=>M,qE:()=>R});function C(_,h,a){return(_-h)/(a-h)}function R(_,h,a){return Math.max(h,Math.min(a,_))}function x(_){return R(_,0,100)}function B(_){return R(_,0,1)}function X(_,h){const a=_*h;return Math.abs(a)<.1?0:a}function D(_,h,a){return _+(h-_)*a}function $(_,h,a,O,c,r){const t=(a-_)*r,e=(O-h)*r,b=c*c,S=c*b;return(2*h-2*a+t+e)*S+(-3*h+3*a-2*t-e)*b+t*c+h}function M(_,h,a,O){const c=1-O;return c*c*_+2*c*O*h+O*O*a}function I(_,h,a){return a=B(C(a,_,h)),a*a*(3-2*a)}function T(_,h,a){return a=B(C(a,_,h)),a*a*a*(a*(a*6-15)+10)}function L(_,h,a){return a=B(C(a,_,h)),-20*Math.pow(a,7)+70*Math.pow(a,6)-84*Math.pow(a,5)+35*Math.pow(a,4)}function z(_,h,a){if(_>h)return _;const O=2*a-h,c=2*h-3*a,r=_/h;return(O*r+c)*r*r+a}}),69426:((Xn,Tn,Y)=>{Y.d(Tn,{Q:()=>C});var C;(function(R){function x($,M,I){$.squaredDistances[$.count]=I,$.indices[$.count++]=M}R.add=x;function B($){$.count=0}R.reset=B;function X(){return{count:0,indices:[],squaredDistances:[]}}R.create=X;function D($,M){for(let I=0;I<M.count;++I)$.indices[I]=M.indices[I],$.squaredDistances[I]=M.squaredDistances[I];return $.count=M.count,$}R.copy=D})(C||(C={}))}),69708:((Xn,Tn,Y)=>{Y.d(Tn,{n:()=>R});var C=Y(35427);function R(){return R.empty()}(function(x){function B(a,O,c,r){return{origin:a,dirA:O,dirB:c,dirC:r}}x.create=B;function X(){return{origin:(0,C.eB)(),dirA:(0,C.eB)(),dirB:(0,C.eB)(),dirC:(0,C.eB)()}}x.empty=X;function D(a,O){return C.eB.copy(a.origin,O.origin),C.eB.copy(a.dirA,O.dirA),C.eB.copy(a.dirB,O.dirB),C.eB.copy(a.dirC,O.dirC),a}x.copy=D;function $(a){return D(X(),a)}x.clone=$;function M(a,O){return C.eB.set(a,C.eB.magnitude(O.dirA)*2,C.eB.magnitude(O.dirB)*2,C.eB.magnitude(O.dirC)*2)}x.size=M;const I=(0,C.eB)();function T(a){return M(I,a),I[0]*I[1]*I[2]}x.volume=T;function L(a,O){return C.eB.copy(a.origin,O.origin),C.eB.normalize(a.dirA,O.dirA),C.eB.normalize(a.dirB,O.dirB),C.eB.normalize(a.dirC,O.dirC),a}x.normalize=L;const z=(0,C.U)();function _(a,O,c){C.eB.transformMat4(a.origin,O.origin,c);const r=C.U.directionTransform(z,c);return C.eB.transformMat3(a.dirA,O.dirA,r),C.eB.transformMat3(a.dirB,O.dirB,r),C.eB.transformMat3(a.dirC,O.dirC,r),a}x.transform=_;function h(a,O,c){return C.eB.scale(a.dirA,O.dirA,c),C.eB.scale(a.dirB,O.dirB,c),C.eB.scale(a.dirC,O.dirC,c),a}x.scale=h})(R||(R={}))}),70553:((Xn,Tn,Y)=>{Y.d(Tn,{Z:()=>C});function C(){return C.zero()}(function(R){function x(){const f=[.1,0];return f[0]=0,f}R.zero=x;function B(f){const s=x();return s[0]=f[0],s[1]=f[1],s}R.clone=B;function X(f){return $(f.x,f.y)}R.fromObj=X;function D(f){return{x:f[0],y:f[1]}}R.toObj=D;function $(f,s){const i=x();return i[0]=f,i[1]=s,i}R.create=$;function M(f){return Number.isNaN(f[0])||Number.isNaN(f[1])}R.hasNaN=M;function I(f){return Array.isArray(f)&&f.length===2}R.is=I;function T(f,s,i){return s[i+0]=f[0],s[i+1]=f[1],s}R.toArray=T;function L(f,s,i){return f[0]=s[i+0],f[1]=s[i+1],f}R.fromArray=L;function z(f,s){return f[0]=s[0],f[1]=s[1],f}R.copy=z;function _(f,s,i){return f[0]=s,f[1]=i,f}R.set=_;function h(f,s,i){return f[0]=s[0]+i[0],f[1]=s[1]+i[1],f}R.add=h;function a(f,s,i){return f[0]=s[0]-i[0],f[1]=s[1]-i[1],f}R.sub=a;function O(f,s,i){return f[0]=s[0]*i[0],f[1]=s[1]*i[1],f}R.mul=O;function c(f,s,i){return f[0]=s[0]/i[0],f[1]=s[1]/i[1],f}R.div=c;function r(f,s,i){return f[0]=s[0]*i,f[1]=s[1]*i,f}R.scale=r;function t(f,s){return f[0]=Math.round(s[0]),f[1]=Math.round(s[1]),f}R.round=t;function e(f,s){return f[0]=Math.ceil(s[0]),f[1]=Math.ceil(s[1]),f}R.ceil=e;function b(f,s){return f[0]=Math.floor(s[0]),f[1]=Math.floor(s[1]),f}R.floor=b;function S(f,s){const i=s[0]-f[0],d=s[1]-f[1];return Math.sqrt(i*i+d*d)}R.distance=S;function v(f,s){const i=s[0]-f[0],d=s[1]-f[1];return i*i+d*d}R.squaredDistance=v;function P(f){const s=f[0],i=f[1];return Math.sqrt(s*s+i*i)}R.magnitude=P;function Z(f){const s=f[0],i=f[1];return s*s+i*i}R.squaredMagnitude=Z;function K(f,s,i){return r(f,W(f,s),i)}R.setMagnitude=K;function w(f,s){return f[0]=1/s[0],f[1]=1/s[1],f}R.inverse=w;function W(f,s){const i=s[0],d=s[1];let u=i*i+d*d;return u>0&&(u=1/Math.sqrt(u),f[0]=s[0]*u,f[1]=s[1]*u),f}R.normalize=W;function F(f,s){return f[0]===s[0]&&f[1]===s[1]}R.areEqual=F;function E(f,s){return`[${f[0].toPrecision(s)} ${f[1].toPrecision(s)}}]`}R.toString=E})(C||(C={}))}),70781:((Xn,Tn,Y)=>{Y.d(Tn,{i:()=>R});var C=Y(57770);function R(){return R.create(C.e.create(1,0,0),0)}(function(x){function B(t,e){return{normal:t,constant:e}}x.create=B;function X(t,e){return C.e.copy(t.normal,e.normal),t.constant=e.constant,t}x.copy=X;function D(t){return X(x(),t)}x.clone=D;function $(t,e){const b=1/C.e.magnitude(e.normal);return C.e.scale(t.normal,e.normal,b),t.constant=e.constant*b,t}x.normalize=$;function M(t,e){return C.e.negate(t.normal,e.normal),t.constant=-e.constant,t}x.negate=M;function I(t,e,b){return C.e.toArray(t.normal,e,b),e[b+3]=t.constant,e}x.toArray=I;function T(t,e,b){return C.e.fromArray(t.normal,e,b),t.constant=e[b+3],t}x.fromArray=T;function L(t,e,b){return C.e.copy(t.normal,e),t.constant=-C.e.dot(t.normal,b),t}x.fromNormalAndCoplanarPoint=L;function z(t,e,b,S){const v=C.e.triangleNormal((0,C.e)(),e,b,S);return L(t,v,e),t}x.fromCoplanarPoints=z;const _=(0,C.e)();function h(t,e,b,S,v){C.e.set(_,e,b,S);const P=1/C.e.magnitude(_);return C.e.scale(t.normal,_,P),t.constant=v*P,t}x.setUnnormalized=h;function a(t,e){return C.e.dot(t.normal,e)+t.constant}x.distanceToPoint=a;function O(t,e){return a(t,e.center)-e.radius}x.distanceToSphere3D=O;function c(t,e,b){return C.e.scaleAndAdd(t,b,e.normal,-a(e,b))}x.projectPoint=c;function r(t,e,b){const S=C.e.dot(e.normal,b.direction);if(S===0)return!1;const v=-(C.e.dot(e.normal,b.origin)+e.constant)/S;return v<0?!1:(C.e.scaleAndAdd(t,b.origin,b.direction,v),!0)}x.intersectRay3D=r})(R||(R={}))}),71e3:((Xn,Tn,Y)=>{Y.d(Tn,{T:()=>R,p:()=>C});const C=1e-6;function R(x,B,X){return Math.abs(x-B)<=X}}),72562:((Xn,Tn,Y)=>{Y.d(Tn,{n:()=>t.n,DJ:()=>c.D,Eh:()=>O.E,Q7:()=>a.Q,is:()=>h,O8:()=>_,f8:()=>r.f,JX:()=>R.J});var C=Y(64748),R=Y(54980),x=Y(35427);const B=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[-1,0,0,0],[0,-1,0,0],[0,0,-1,0],[0,1,0,.5],[1,0,0,.5],[-1,0,0,.5],[0,0,1,.5],[0,-1,0,.5],[0,0,-1,.5],[1,0,0,.25],[0,-1,0,.25],[0,0,1,.25],[-1,0,0,.25],[0,1,0,.25],[0,-1,0,.75],[0,0,1,.75],[0,1,0,.75],[1,0,0,.75],[-1,0,0,.75],[0,0,-1,.25],[0,0,-1,.75],[1,-1,0,0],[-1,1,0,0],[0,0,1,1/3],[0,0,1,2/3],[1,0,0,2/3],[0,1,0,1/3],[0,-1,0,2/3],[1,-1,0,1/3],[-1,1,0,2/3],[-1,0,0,1/3],[1,0,0,1/3],[0,1,0,2/3],[0,-1,0,1/3],[1,-1,0,2/3],[-1,1,0,1/3],[-1,0,0,2/3],[0,0,-1,1/3],[0,0,-1,2/3],[0,0,1,5/6],[0,0,1,1/6],[0,0,-1,5/6],[0,0,-1,1/6]],X=[[0,1,2],[3,4,5],[3,1,5],[3,6,5],[7,6,2],[8,6,5],[0,4,2],[0,4,9],[7,10,2],[7,10,9],[0,10,2],[8,10,5],[3,1,11],[3,6,11],[0,10,9],[8,6,11],[3,4,2],[0,4,5],[3,4,9],[7,10,5],[8,4,9],[8,10,9],[8,10,2],[0,6,9],[3,10,9],[0,10,11],[7,1,9],[8,1,11],[7,4,11],[7,6,9],[7,10,11],[3,10,2],[8,1,5],[0,4,11],[3,1,2],[3,1,9],[7,4,2],[8,1,2],[8,1,9],[3,6,9],[7,4,9],[8,6,2],[8,6,9],[3,6,2],[12,13,14],[15,16,14],[12,17,18],[15,19,18],[20,13,18],[21,16,18],[20,17,14],[21,19,14],[0,1,5],[8,10,11],[7,6,11],[7,6,5],[8,4,2],[7,4,5],[7,1,5],[7,1,11],[0,10,5],[0,1,11],[0,6,11],[0,6,5],[3,10,11],[8,4,11],[15,13,22],[12,16,22],[15,17,23],[12,19,23],[21,13,23],[20,16,23],[21,17,22],[20,19,22],[4,0,2],[1,3,2],[4,0,14],[1,3,18],[4,0,9],[1,3,9],[4,0,18],[1,3,14],[10,7,9],[6,8,9],[4,7,14],[6,3,18],[10,0,18],[1,8,14],[1,3,5],[4,0,5],[6,8,11],[10,7,11],[1,3,11],[4,0,11],[10,7,2],[6,8,2],[3,10,22],[7,1,23],[8,4,23],[0,6,22],[1,0,5],[4,3,5],[1,0,23],[4,3,22],[10,7,14],[6,8,18],[8,6,22],[7,10,23],[4,3,11],[1,0,11],[1,0,22],[4,3,23],[10,7,18],[6,8,14],[8,6,23],[7,10,22],[6,7,11],[10,8,11],[8,1,23],[0,10,22],[3,6,22],[7,4,23],[4,3,2],[1,0,2],[10,8,2],[6,7,2],[4,3,9],[1,0,9],[10,8,9],[6,7,9],[4,8,14],[6,0,18],[10,3,18],[1,7,14],[4,8,18],[6,0,14],[10,3,14],[1,7,18],[6,7,5],[10,8,5],[6,8,5],[10,7,5],[8,1,22],[0,10,23],[3,6,23],[7,4,22],[4,24,2],[25,3,2],[4,24,26],[25,3,27],[4,24,27],[25,3,26],[28,29,26],[30,31,26],[32,33,26],[34,35,27],[36,37,27],[38,39,27],[2,0,1],[1,2,0],[1,25,5],[24,0,5],[39,36,40],[35,38,40],[37,34,40],[33,30,41],[29,32,41],[31,28,41],[5,3,4],[4,5,3],[25,1,5],[0,24,5],[24,4,5],[3,25,5],[4,3,41],[25,1,40],[24,4,41],[3,25,40],[4,3,40],[25,1,41],[24,4,40],[3,25,41],[35,34,40],[37,36,40],[39,38,40],[29,28,41],[31,30,41],[33,32,41],[3,5,4],[5,4,3],[25,1,2],[0,24,2],[24,4,2],[3,25,2],[25,1,9],[0,24,9],[24,4,9],[3,25,9],[30,33,26],[32,29,26],[28,31,26],[36,39,27],[38,35,27],[34,37,27],[0,2,1],[2,1,0],[30,33,42],[32,29,42],[28,31,42],[36,39,43],[38,35,43],[34,37,43],[7,9,6],[9,6,7],[25,1,11],[0,24,11],[24,4,11],[3,25,11],[35,34,44],[37,36,44],[39,38,44],[29,28,45],[31,30,45],[33,32,45],[8,11,10],[11,10,8],[1,25,2],[24,0,2],[1,25,42],[24,0,43],[1,25,43],[24,0,42],[1,25,27],[24,0,26],[1,25,26],[24,0,27],[1,25,9],[24,0,9],[4,24,5],[25,3,5],[4,24,11],[25,3,11],[1,0,40],[4,3,44],[0,24,45],[1,0,41],[4,3,45],[0,24,44],[0,24,40],[0,24,41],[2,3,4],[5,3,1],[5,0,4],[4,2,3],[1,5,3],[4,5,0],[2,7,6],[2,8,10],[5,8,6],[5,7,10],[1,9,7],[4,9,8],[1,11,8],[4,11,7],[9,0,6],[9,3,10],[11,3,6],[11,0,10],[6,2,7],[10,2,8],[6,5,8],[10,5,7],[9,7,1],[9,8,4],[11,8,1],[11,7,4],[6,9,0],[10,9,3],[6,11,3],[10,11,0],[9,7,6],[9,8,10],[11,8,6],[11,7,10],[6,9,7],[10,9,8],[6,11,8],[10,11,7],[2,3,10],[5,8,1],[11,0,4],[10,2,3],[1,5,8],[4,11,0],[5,0,1],[2,0,4],[2,3,1],[1,5,0],[4,2,0],[1,2,3],[11,8,10],[11,7,6],[9,7,10],[9,8,6],[10,11,8],[6,11,7],[10,9,7],[6,9,8],[5,8,10],[5,7,6],[2,7,10],[2,8,6],[4,11,8],[1,11,7],[4,9,7],[1,9,8],[11,3,10],[11,0,6],[9,0,10],[9,3,6],[10,5,8],[6,5,7],[10,2,7],[6,2,8],[11,8,4],[11,7,1],[9,7,4],[9,8,1],[10,11,3],[6,11,0],[10,9,0],[6,9,3],[22,15,13],[22,12,16],[14,12,13],[14,15,16],[13,22,15],[16,22,12],[13,14,12],[16,14,15],[22,21,17],[22,20,19],[14,20,17],[14,21,19],[13,23,21],[16,23,20],[13,18,20],[16,18,21],[23,15,17],[23,12,19],[18,12,17],[18,15,19],[17,22,21],[19,22,20],[17,14,20],[19,14,21],[23,21,13],[23,20,16],[18,20,13],[18,21,16],[17,23,15],[19,23,12],[17,18,12],[19,18,15],[5,0,6],[2,7,4],[9,3,1],[6,5,0],[4,2,7],[1,9,3],[0,2,4],[3,2,1],[0,5,1],[2,1,3],[2,4,0],[5,1,0],[7,9,10],[8,9,6],[7,11,6],[9,6,8],[9,10,7],[11,6,7],[1,7,11],[4,8,11],[1,8,9],[4,7,9],[0,9,10],[3,9,6],[3,11,10],[0,11,6],[2,6,8],[2,10,7],[5,6,7],[5,10,8],[6,0,11],[10,3,11],[6,3,9],[10,0,9],[7,2,10],[8,2,6],[8,5,10],[7,5,6],[9,1,8],[9,4,7],[11,1,7],[11,4,8],[7,9,4],[8,9,1],[8,11,4],[7,11,1],[9,6,3],[9,10,0],[11,6,0],[11,10,3],[19,12,23],[13,15,22],[16,21,18],[17,20,14],[20,14,17],[21,18,16],[15,22,13],[12,23,19],[18,16,21],[14,17,20],[23,19,12],[22,13,15],[19,20,22],[13,21,23],[16,15,14],[17,12,18],[20,18,13],[21,14,19],[15,23,17],[12,22,16],[18,19,15],[14,13,12],[23,16,20],[22,17,21],[16,12,22],[17,15,23],[19,21,14],[13,20,18],[12,14,13],[15,18,19],[21,22,17],[20,23,16],[14,16,15],[18,17,12],[22,19,20],[23,13,21],[16,20,23],[17,21,22],[19,15,18],[13,12,14],[12,18,17],[15,14,16],[21,23,13],[20,22,19],[14,19,21],[18,13,20],[22,16,12],[23,17,15],[19,12,22],[17,21,23],[16,15,18],[13,20,14],[20,14,13],[15,18,16],[21,23,17],[12,22,19],[18,16,15],[14,13,20],[22,19,12],[23,17,21],[3,2,4],[3,5,1],[0,5,4],[2,4,3],[5,1,3],[5,4,0],[1,7,9],[4,8,9],[1,8,11],[4,7,11],[0,9,6],[3,9,10],[3,11,6],[0,11,10],[2,6,7],[2,10,8],[5,6,8],[5,10,7],[6,0,9],[10,3,9],[6,3,11],[10,0,11],[7,2,6],[8,2,10],[8,5,6],[7,5,10],[9,1,7],[9,4,8],[11,1,8],[11,4,7],[7,9,1],[8,9,4],[8,11,1],[7,11,4],[9,6,0],[9,10,3],[11,6,3],[11,10,0],[8,9,10],[8,11,6],[7,11,10],[9,10,8],[11,6,8],[11,10,7],[6,0,2],[10,3,2],[6,3,5],[10,0,5],[7,2,1],[8,2,4],[8,5,1],[7,5,4],[9,1,0],[9,4,3],[11,1,3],[11,4,0],[1,7,2],[4,8,2],[1,8,5],[4,7,5],[0,9,1],[3,9,4],[3,11,1],[0,11,4],[2,6,0],[2,10,3],[5,6,3],[5,10,0],[0,2,6],[3,2,10],[3,5,6],[0,5,10],[2,1,7],[2,4,8],[5,1,8],[5,4,7],[16,12,14],[13,21,18],[19,15,23],[17,20,22],[12,14,16],[21,18,13],[15,23,19],[20,22,17],[14,16,12],[18,13,21],[23,19,15],[22,17,20],[19,20,18],[17,15,14],[16,21,22],[13,12,23],[20,18,19],[15,14,17],[21,22,16],[12,23,13],[18,19,20],[14,17,15],[22,16,21],[23,13,12],[6,0,5],[10,3,5],[6,3,2],[10,0,2],[7,2,4],[8,2,1],[8,5,4],[7,5,1],[9,1,3],[9,4,0],[11,1,0],[11,4,3],[1,7,5],[4,8,5],[1,8,2],[4,7,2],[0,9,4],[3,9,1],[3,11,4],[0,11,1],[2,6,3],[2,10,0],[5,6,0],[5,10,3],[0,2,10],[3,2,6],[3,5,10],[0,5,6],[2,1,8],[2,4,7],[5,1,7],[5,4,8],[21,17,23],[20,16,22],[12,13,18],[15,19,14],[23,21,17],[22,20,16],[18,12,13],[14,15,19],[17,23,21],[16,22,20],[13,18,12],[19,14,15],[21,13,22],[20,19,23],[12,17,14],[15,16,18],[23,15,13],[22,12,19],[18,20,17],[14,21,16],[17,22,15],[16,23,12],[13,14,20],[19,18,21],[15,17,22],[12,16,23],[20,13,14],[21,19,18],[22,21,13],[23,20,19],[14,12,17],[18,15,16],[13,23,15],[19,22,12],[17,18,20],[16,14,21],[15,13,23],[12,19,22],[20,17,18],[21,16,14],[22,15,17],[23,12,16],[14,20,13],[18,21,19],[13,22,21],[19,23,20],[17,14,12],[16,18,15],[6,5,3],[4,9,3],[9,3,4],[5,7,4],[4,5,7],[5,3,6]],D=[[0],[0,1],[0,2],[0,3],[0,2,4,5],[0,6],[0,7],[0,6,4,8],[0,7,4,9],[0,6,2,1],[0,3,1,10],[0,6,2,1,4,8,5,11],[0,12,1,7],[0,1,13,14],[0,12,1,7,4,15,11,9],[0,16,2,17],[0,18,12,17],[0,16,5,19],[0,20,13,19],[0,18,12,17,4,21,15,19],[0,16,2,17,4,22,5,19],[0,16,2,17,23,24,13,25,26,20,27,28,4,22,5,19],[0,16,17,2,29,21,30,15],[0,20,13,19,29,31,32,33],[0,16,6,34],[0,18,7,34],[0,16,7,35],[0,16,36,37],[0,18,36,38],[0,16,14,39],[0,20,40,34],[0,16,8,41],[0,18,8,42],[0,16,9,42],[0,16,6,34,4,22,8,41],[0,18,7,34,4,21,9,41],[0,16,7,35,4,22,9,42],[0,16,6,34,23,24,14,39],[0,16,10,43,23,24,7,35],[0,16,36,37,23,24,9,42],[0,16,8,41,23,24,40,38],[0,16,6,34,23,24,14,39,26,20,40,38,4,22,8,41],[0,16,44,45,23,24,46,47,26,20,48,49,4,22,50,51],[0,16,6,34,29,21,9,42],[0,16,8,41,29,21,7,35],[0,16,36,37,29,21,14,39],[0,16,2,17,1,52,6,34],[0,16,2,17,53,54,9,42],[0,16,12,33,1,52,7,35],[0,16,2,17,11,55,8,41],[0,56,2,57,1,58,6,37],[0,56,15,25,1,58,9,39],[0,20,27,17,1,59,40,34],[0,56,12,28,1,58,7,38],[0,16,5,19,1,52,8,41],[0,22,13,28,1,55,14,38],[0,18,13,60,1,61,14,43],[0,16,15,30,1,52,9,42],[0,16,5,19,11,55,6,34],[0,21,12,19,1,54,7,41],[0,20,13,19,1,59,14,41],[0,20,3,30,1,59,10,42],[0,18,12,17,1,61,7,34,4,21,15,19,11,54,9,41],[0,24,13,17,1,62,14,34,4,20,27,19,11,59,40,41],[0,16,2,17,1,52,6,34,4,22,5,19,11,55,8,41],[0,16,12,33,1,52,7,35,4,22,15,30,11,55,9,42],[0,31,3,17,1,63,10,34,4,56,32,19,11,58,36,41],[0,22,2,19,64,59,14,38,4,16,5,17,65,62,40,39],[0,16,2,17,1,52,6,34,23,24,13,25,64,62,14,39,26,20,27,28,65,59,40,38,4,22,5,19,11,55,8,41],[0,16,2,17,66,67,44,45,23,24,13,25,68,69,46,47,26,20,27,28,70,71,48,49,4,22,5,19,72,73,50,51],[0,16,2,17,1,52,6,34,29,21,15,30,53,54,9,42],[0,16,5,19,1,52,8,41,29,21,12,33,53,54,7,35],[0,20,13,19,1,59,14,41,29,31,32,33,53,63,36,35],[0,31,3,17,1,63,10,34,29,20,27,30,53,59,40,42],[0,16,74,75],[0,18,76,77],[0,16,78,79],[0,18,80,81],[0,16,74,75,29,21,82,83],[0,21,84,85,29,16,86,87],[0,16,88,89],[0,16,88,89,29,21,90,91],[0,16,74,75,1,52,88,89],[0,16,78,79,1,52,92,93],[0,16,94,95,11,55,88,89],[0,16,82,83,53,54,88,89],[0,16,74,75,1,52,88,89,29,21,82,83,53,54,90,91],[0,21,84,85,96,97,88,91,29,16,86,87,98,99,90,89],[0,16,74,75,2,17,100,101],[0,16,94,95,5,19,100,101],[0,18,76,77,2,33,102,103],[0,18,104,105,106,107,100,108],[0,16,78,79,2,17,109,108],[0,16,82,83,15,30,100,101],[0,18,80,81,2,33,110,111],[0,18,112,113,114,115,100,108],[0,16,74,75,2,17,100,101,29,21,82,83,15,30,116,117],[0,21,84,85,118,119,116,101,29,16,86,87,120,121,100,117],[0,16,74,75,6,34,122,123],[0,16,74,75,8,41,124,125],[0,16,78,79,7,35,122,123],[0,16,82,83,9,42,122,123],[0,16,74,75,7,35,126,127],[0,16,74,75,9,42,128,129],[0,16,78,79,6,34,126,127],[0,16,78,79,8,41,128,129],[0,16,74,75,6,34,122,123,29,21,82,83,9,42,128,129],[0,16,74,75,7,35,126,127,29,21,82,83,8,41,124,125],[0,21,84,85,6,42,130,131,29,16,86,87,9,34,132,133],[0,21,84,85,7,41,134,135,29,16,86,87,8,35,136,137],[0,16,89,88,2,17,122,123],[0,16,89,88,12,33,126,127],[0,16,89,88,5,19,124,125],[0,16,89,88,15,30,128,129],[0,16,88,89,6,34,100,101],[0,16,89,88,7,35,109,108],[0,16,89,88,8,41,138,139],[0,16,89,88,9,42,116,117],[0,16,89,88,6,34,100,101,29,21,91,90,9,42,116,117],[0,16,89,88,7,35,109,108,29,21,91,90,8,41,138,139],[0,16,89,88,2,17,122,123,29,21,91,90,15,30,128,129],[0,16,89,88,118,121,132,131,29,21,91,90,120,119,130,133],[0,16,74,75,2,17,100,101,1,52,88,89,6,34,122,123],[0,16,74,75,12,33,109,108,1,52,88,89,7,35,126,127],[0,16,74,75,2,17,100,101,11,55,140,141,8,41,124,125],[0,16,74,75,2,17,100,101,53,54,90,91,9,42,128,129],[0,16,74,75,5,19,138,139,1,52,88,89,8,41,124,125],[0,16,74,75,15,30,116,117,1,52,88,89,9,42,128,129],[0,16,94,95,5,19,100,101,11,55,88,89,6,34,124,125],[0,16,94,95,15,30,109,108,11,55,88,89,7,35,128,129],[0,16,78,79,2,17,109,108,1,52,92,93,6,34,126,127],[0,16,78,79,12,33,100,101,1,52,92,93,7,35,122,123],[0,16,82,83,12,33,138,139,53,54,88,89,8,41,126,127],[0,16,82,83,2,17,116,117,53,54,88,89,9,42,122,123],[0,16,78,79,5,19,116,117,1,52,92,93,8,41,128,129],[0,16,82,83,15,30,100,101,1,52,90,91,9,42,122,123],[0,16,82,83,15,30,100,101,53,54,88,89,6,34,128,129],[0,16,82,83,5,19,109,108,53,54,88,89,7,35,124,125],[0,16,74,75,2,17,100,101,1,52,88,89,6,34,122,123,29,21,82,83,15,30,116,117,53,54,90,91,9,42,128,129],[0,16,74,75,12,33,109,108,1,52,88,89,7,35,126,127,29,21,82,83,5,19,138,139,53,54,90,91,8,41,124,125],[0,21,84,85,118,119,116,101,96,97,88,91,9,34,132,133,29,16,86,87,120,121,100,117,98,99,90,89,6,42,130,131],[0,21,84,85,142,143,138,108,96,97,88,91,8,35,136,137,29,16,86,87,144,145,109,139,98,99,90,89,7,41,134,135],[0,146,147],[0,148,149],[0,150,151],[0,146,147,152,153,154,155,156,157],[0,158,159],[0,146,147,1,160,161],[0,146,147,1,160,161,152,153,154,162,163,164,155,156,157,165,166,167],[0,158,159,1,168,169],[0,146,147,101,170,171],[0,146,147,100,172,173],[0,148,149,174,175,171],[0,148,149,100,176,177],[0,150,151,178,179,171],[0,150,151,100,180,181],[0,146,147,100,172,173,152,153,154,182,183,184,155,156,157,185,186,187],[0,158,159,101,188,189],[0,146,147,122,190,191],[0,146,147,123,192,193],[0,146,147,126,194,195],[0,146,147,127,196,197],[0,146,147,122,190,191,152,153,154,198,199,200,155,156,157,201,202,203],[0,158,159,123,204,205],[0,146,147,126,194,195,152,153,154,206,207,208,155,156,157,209,210,211],[0,158,159,129,212,213],[0,146,147,101,170,171,1,160,161,123,192,193],[0,146,147,108,214,215,1,160,161,127,196,197],[0,146,147,100,172,173,1,160,161,122,190,191],[0,146,147,109,216,217,1,160,161,126,194,195],[0,146,147,100,172,173,1,160,161,122,190,191,152,153,154,182,183,184,162,163,164,198,199,200,155,156,157,185,186,187,165,166,167,201,202,203],[0,158,159,101,188,189,1,168,169,123,204,205],[0,146,147,109,216,217,1,160,161,126,194,195,152,153,154,218,219,220,162,163,164,206,207,208,155,156,157,221,222,223,165,166,167,209,210,211],[0,158,159,117,224,225,1,168,169,129,212,213],[0,146,147,16,226,227],[0,148,149,18,228,229],[0,150,151,18,230,231],[0,150,151,16,232,233],[0,148,149,16,234,235],[0,146,147,18,236,237],[0,146,147,52,238,239],[0,146,147,16,226,227,1,160,161,52,238,239],[0,146,147,18,236,237,1,160,161,61,240,241],[0,146,147,16,226,227,100,172,173,101,170,171],[0,148,149,18,228,229,242,172,181,243,214,244],[0,150,151,18,230,231,245,172,177,246,214,247],[0,150,151,16,232,233,245,172,177,174,170,248],[0,148,149,16,234,235,242,172,181,178,170,249],[0,146,147,18,236,237,100,172,173,108,214,215],[0,146,147,16,226,227,122,190,191,123,192,193],[0,146,147,16,226,227,126,194,195,127,196,197],[0,146,147,18,236,237,126,194,195,123,192,193],[0,146,147,18,236,237,122,190,191,127,196,197],[0,146,147,52,238,239,122,190,191,101,170,171],[0,146,147,61,240,241,126,194,195,101,170,171],[0,146,147,52,238,239,100,172,173,123,192,193],[0,146,147,61,240,241,100,172,173,127,196,197],[0,146,147,16,226,227,100,172,173,101,170,171,1,160,161,52,239,238,122,190,191,123,192,193],[0,146,147,16,226,227,109,216,217,108,214,215,1,160,161,52,239,238,126,194,195,127,196,197],[0,146,147,18,236,237,109,216,217,101,170,171,1,160,161,61,241,240,126,194,195,123,192,193],[0,146,147,18,236,237,100,172,173,108,214,215,1,160,161,61,241,240,122,190,191,127,196,197],[0,16,2,17,158,250,251,252,159,253,254,255],[0,16,2,17,158,250,251,252,159,253,254,255,23,24,13,25,256,257,258,259,260,261,262,263,26,20,27,28,264,265,266,267,268,269,270,271,4,22,5,19,272,273,274,275,276,277,278,279],[0,16,2,17,158,250,251,252,159,253,254,255,29,21,15,30,280,281,282,283,284,285,286,287],[0,20,13,19,158,273,266,259,159,261,278,271],[0,20,13,19,158,273,266,259,159,261,278,271,29,31,32,33,280,288,289,290,284,291,292,293],[0,16,2,17,158,250,251,252,159,253,254,255,1,52,6,34,168,294,295,296,169,297,298,299],[0,16,2,17,158,250,251,252,159,253,254,255,53,54,9,42,300,301,302,303,304,305,306,307],[0,16,2,17,158,250,251,252,159,253,254,255,1,52,6,34,168,294,295,296,169,297,298,299,23,24,13,25,256,257,258,259,260,261,262,263,64,62,14,39,308,309,310,311,312,313,314,315,26,20,27,28,264,265,266,267,268,269,270,271,65,59,40,38,316,317,318,319,320,321,322,323,4,22,5,19,272,273,274,275,276,277,278,279,11,55,8,41,324,325,326,327,328,329,330,331],[0,16,2,17,158,250,251,252,159,253,254,255,66,67,44,45,332,333,334,335,336,337,338,339,23,24,13,25,256,257,258,259,260,261,262,263,68,69,46,47,340,341,342,343,344,345,346,347,26,20,27,28,264,265,266,267,268,269,270,271,70,71,48,49,348,349,350,351,352,353,354,355,4,22,5,19,272,273,274,275,276,277,278,279,72,73,50,51,356,357,358,359,360,361,362,363],[0,16,2,17,158,250,251,252,159,253,254,255,1,52,6,34,168,294,295,296,169,297,298,299,29,21,15,30,280,281,282,283,284,285,286,287,53,54,9,42,300,301,302,303,304,305,306,307],[0,20,13,19,158,273,266,259,159,261,278,271,1,59,14,41,168,325,318,311,169,313,330,323],[0,20,13,19,158,273,266,259,159,261,278,271,1,59,14,41,168,325,318,311,169,313,330,323,29,31,32,33,280,288,289,290,284,291,292,293,53,63,36,35,300,364,365,366,304,367,368,369],[0,16,2,17,158,250,251,252,159,253,254,255,100,101,75,74,370,371,188,372,373,374,375,189],[0,16,2,17,158,250,251,252,159,253,254,255,116,117,83,82,376,377,224,378,379,380,381,225],[0,16,2,17,158,250,251,252,159,253,254,255,100,101,75,74,370,371,188,372,373,374,375,189,23,24,13,25,256,257,258,259,260,261,262,263,382,383,384,385,386,387,388,389,390,391,392,393,26,20,27,28,264,265,266,267,268,269,270,271,394,395,396,397,398,399,400,401,402,403,404,405,4,22,5,19,272,273,274,275,276,277,278,279,138,139,95,94,406,407,408,409,410,411,412,413],[0,24,5,28,158,265,258,275,159,277,270,263,414,415,416,417,418,419,420,421,422,423,424,425,23,16,27,19,256,273,251,267,260,269,278,255,426,427,428,429,430,431,432,433,434,435,436,437,26,22,13,17,264,250,274,259,268,261,254,279,438,439,440,441,442,443,444,445,446,447,448,449,4,20,2,25,272,257,266,252,276,253,262,271,450,451,452,453,454,455,456,457,458,459,460,461],[0,16,2,17,158,250,251,252,159,253,254,255,100,101,75,74,370,371,188,372,373,374,375,189,29,21,15,30,280,281,282,283,284,285,286,287,116,117,83,82,376,377,224,378,379,380,381,225],[0,20,13,19,158,273,266,259,159,261,278,271,450,415,440,429,454,431,420,445,458,447,436,425],[0,20,13,19,158,273,266,259,159,261,278,271,462,463,464,465,466,467,468,469,470,471,472,473],[0,20,13,19,158,273,266,259,159,261,278,271,462,463,464,465,466,467,468,469,470,471,472,473,29,31,32,33,280,288,289,290,284,291,292,293,450,415,440,429,454,431,420,445,458,447,436,425],[0,16,2,17,158,250,251,252,159,253,254,255,123,122,88,89,204,474,475,476,205,477,478,479],[0,16,2,17,158,250,251,252,159,253,254,255,123,122,88,89,204,474,475,476,205,477,478,479,23,24,13,25,256,257,258,259,260,261,262,263,480,481,482,483,484,485,486,487,488,489,490,491,26,20,27,28,264,265,266,267,268,269,270,271,492,493,494,495,496,497,498,499,500,501,502,503,4,22,5,19,272,273,274,275,276,277,278,279,125,124,140,141,504,505,506,507,508,509,510,511],[0,16,2,17,158,250,251,252,159,253,254,255,123,122,88,89,204,474,475,476,205,477,478,479,29,21,15,30,280,281,282,283,284,285,286,287,129,128,90,91,212,512,513,514,213,515,516,517],[0,16,2,17,158,250,251,252,159,253,254,255,129,128,90,91,212,512,513,514,213,515,516,517],[0,16,2,17,158,250,251,252,159,253,254,255,129,128,90,91,212,512,513,514,213,515,516,517,23,24,13,25,256,257,258,259,260,261,262,263,518,519,520,521,522,523,524,525,526,527,528,529,26,20,27,28,264,265,266,267,268,269,270,271,530,531,532,533,534,535,536,537,538,539,540,541,4,22,5,19,272,273,274,275,276,277,278,279,127,126,92,93,542,543,544,545,546,547,548,549],[0,20,13,19,158,273,266,259,159,261,278,271,550,551,552,553,554,555,556,557,558,559,560,561,29,31,32,33,280,288,289,290,284,291,292,293,562,563,564,565,566,567,568,569,570,571,572,573],[0,16,2,17,158,250,251,252,159,253,254,255,100,101,75,74,370,371,188,372,373,374,375,189,1,52,6,34,168,294,295,296,169,297,298,299,122,123,89,88,475,476,204,474,479,478,477,205],[0,16,2,17,158,250,251,252,159,253,254,255,100,101,75,74,370,371,188,372,373,374,375,189,53,54,9,42,300,301,302,303,304,305,306,307,128,129,91,90,513,514,212,512,517,516,515,213],[0,16,2,17,158,250,251,252,159,253,254,255,116,117,83,82,376,377,224,378,379,380,381,225,1,52,6,34,168,294,295,296,169,297,298,299,128,129,91,90,513,514,212,512,517,516,515,213],[0,16,2,17,158,250,251,252,159,253,254,255,116,117,83,82,376,377,224,378,379,380,381,225,53,54,9,42,300,301,302,303,304,305,306,307,122,123,89,88,475,476,204,474,479,478,477,205],[0,16,2,17,158,250,251,252,159,253,254,255,100,101,75,74,370,371,188,372,373,374,375,189,1,52,6,34,168,294,295,296,169,297,298,299,122,123,89,88,475,476,204,474,479,478,477,205,23,24,13,25,256,257,258,259,260,261,262,263,382,383,384,385,386,387,388,389,390,391,392,393,64,62,14,39,308,309,310,311,312,313,314,315,481,480,483,482,486,487,484,485,491,490,489,488,26,20,27,28,264,265,266,267,268,269,270,271,394,395,396,397,398,399,400,401,402,403,404,405,65,59,40,38,316,317,318,319,320,321,322,323,493,492,495,494,498,499,496,497,503,502,501,500,4,22,5,19,272,273,274,275,276,277,278,279,138,139,95,94,406,407,408,409,410,411,412,413,11,55,8,41,324,325,326,327,328,329,330,331,124,125,141,140,506,507,504,505,511,510,509,508],[0,16,2,17,158,250,251,252,159,253,254,255,116,117,83,82,376,377,224,378,379,380,381,225,1,52,6,34,168,294,295,296,169,297,298,299,128,129,91,90,513,514,212,512,517,516,515,213,23,24,13,25,256,257,258,259,260,261,262,263,574,575,576,577,578,579,580,581,582,583,584,585,64,62,14,39,308,309,310,311,312,313,314,315,519,518,521,520,524,525,522,523,529,528,527,526,26,20,27,28,264,265,266,267,268,269,270,271,586,587,588,589,590,591,592,593,594,595,596,597,65,59,40,38,316,317,318,319,320,321,322,323,531,530,533,532,536,537,534,535,541,540,539,538,4,22,5,19,272,273,274,275,276,277,278,279,109,108,79,78,598,599,600,601,602,603,604,605,11,55,8,41,324,325,326,327,328,329,330,331,126,127,93,92,544,545,542,543,549,548,547,546],[0,24,5,28,158,265,258,275,159,277,270,263,414,415,416,417,418,419,420,421,422,423,424,425,66,69,50,49,332,349,342,359,336,361,354,347,493,123,483,140,498,507,204,485,503,490,509,205,23,16,27,19,256,273,251,267,260,269,278,255,426,427,428,429,430,431,432,433,434,435,436,437,68,67,48,51,340,357,334,351,344,353,362,339,124,480,89,494,506,499,484,474,511,478,501,488,26,22,13,17,264,250,274,259,268,261,254,279,438,439,440,441,442,443,444,445,446,447,448,449,70,73,46,45,348,333,358,343,352,345,338,363,122,492,141,482,475,487,496,505,479,510,489,500,4,20,2,25,272,257,266,252,276,253,262,271,450,451,452,453,454,455,456,457,458,459,460,461,72,71,44,47,356,341,350,335,360,337,346,355,481,125,495,88,486,476,504,497,491,502,477,508],[0,24,5,28,158,265,258,275,159,277,270,263,414,415,416,417,418,419,420,421,422,423,424,425,606,607,608,609,610,611,612,613,614,615,616,617,531,129,521,92,536,545,212,523,541,528,547,213,23,16,27,19,256,273,251,267,260,269,278,255,426,427,428,429,430,431,432,433,434,435,436,437,618,619,620,621,622,623,624,625,626,627,628,629,126,518,91,532,544,537,522,512,549,516,539,526,26,22,13,17,264,250,274,259,268,261,254,279,438,439,440,441,442,443,444,445,446,447,448,449,630,631,632,633,634,635,636,637,638,639,640,641,128,530,93,520,513,525,534,543,517,548,527,538,4,20,2,25,272,257,266,252,276,253,262,271,450,451,452,453,454,455,456,457,458,459,460,461,642,643,644,645,646,647,648,649,650,651,652,653,519,127,533,90,524,514,542,535,529,540,515,546],[0,16,2,17,158,250,251,252,159,253,254,255,100,101,75,74,370,371,188,372,373,374,375,189,1,52,6,34,168,294,295,296,169,297,298,299,122,123,89,88,475,476,204,474,479,478,477,205,29,21,15,30,280,281,282,283,284,285,286,287,116,117,83,82,376,377,224,378,379,380,381,225,53,54,9,42,300,301,302,303,304,305,306,307,128,129,91,90,513,514,212,512,517,516,515,213],[0,20,13,19,158,273,266,259,159,261,278,271,462,463,464,465,466,467,468,469,470,471,472,473,1,59,14,41,168,325,318,311,169,313,330,323,551,550,553,552,556,557,554,555,561,560,559,558,29,31,32,33,280,288,289,290,284,291,292,293,450,415,440,429,454,431,420,445,458,447,436,425,53,63,36,35,300,364,365,366,304,367,368,369,563,562,565,564,568,569,566,567,573,572,571,570],[0,16],[0,18],[0,16,26,20],[0,2,23,13],[0,3,4,32],[0,2,29,15],[0,3,29,27],[0,52],[0,63],[0,52,26,59],[0,63,26,54],[0,52,16,1],[0,18,1,61],[0,52,16,1,26,59,20,65],[0,31,1,63],[0,1,24,62],[0,15,1,9],[0,5,1,8],[0,31,1,63,26,21,65,54],[0,2,57,56],[0,60,3,16],[0,22,57,3],[0,2,28,20],[0,17,13,24],[0,20,19,13,4,24,17,27],[0,22,57,3,4,16,60,32],[0,22,57,3,23,20,30,12,26,24,33,15,4,16,60,32],[0,22,57,3,29,18,27,25],[0,22,3,57,1,55,10,37],[0,22,385,396,3,57,109,117],[0,22,57,3,159,279,654,655,158,274,656,657,29,18,25,27,284,658,262,269,280,659,257,267]],$={"P 1":0,"P -1":1,"P 1 2 1":2,"P 1 21 1":3,"C 1 2 1":4,"P 1 m 1":5,"P 1 c 1":6,"C 1 m 1":7,"C 1 c 1":8,"P 1 2/m 1":9,"P 1 21/m 1":10,"C 1 2/m 1":11,"P 1 2/c 1":12,"P 1 21/c 1":13,"C 1 2/c 1":14,"P 2 2 2":15,"P 2 2 21":16,"P 21 21 2":17,"P 21 21 21":18,"C 2 2 21":19,"C 2 2 2":20,"F 2 2 2":21,"I 2 2 2":22,"I 21 21 21":23,"P m m 2":24,"P m c 21":25,"P c c 2":26,"P m a 2":27,"P c a 21":28,"P n c 2":29,"P m n 21":30,"P b a 2":31,"P n a 21":32,"P n n 2":33,"C m m 2":34,"C m c 21":35,"C c c 2":36,"A m m 2":37,"A b m 2":38,"A m a 2":39,"A b a 2":40,"F m m 2":41,"F d d 2":42,"I m m 2":43,"I b a 2":44,"I m a 2":45,"P 2/m 2/m 2/m":46,"P m m m":46,"P 2/n 2/n 2/n":47,"P n n n":47,"P 2/c 2/c 2/m":48,"P c c m":48,"P 2/b 2/a 2/n":49,"P b a n":49,"P 21/m 2/m 2/a":50,"P m m a":50,"P 2/n 21/n 2/a":51,"P n n a":51,"P 2/m 2/n 21/a":52,"P m n a":52,"P 21/c 2/c 2/a":53,"P c c a":53,"P 21/b 21/a 2/m":54,"P b a m":54,"P 21/c 21/c 2/n":55,"P c c n":55,"P 2/b 21/c 21/m":56,"P b c m":56,"P 21/n 21/n 2/m":57,"P n n m":57,"P 21/m 21/m 2/n":58,"P m m n":58,"P 21/b 2/c 21/n":59,"P b c n":59,"P 21/b 21/c 21/a":60,"P b c a":60,"P 21/n 21/m 21/a":61,"P n m a":61,"C 2/m 2/c 21/m":62,"C m c m":62,"C 2/m 2/c 21/a":63,"C m c a":63,"C 2/m 2/m 2/m":64,"C m m m":64,"C 2/c 2/c 2/m":65,"C c c m":65,"C 2/m 2/m 2/a":66,"C m m a":66,"C 2/c 2/c 2/a":67,"C c c a":67,"F 2/m 2/m 2/m":68,"F m m m":68,"F 2/d 2/d 2/d":69,"F d d d":69,"I 2/m 2/m 2/m":70,"I m m m":70,"I 2/b 2/a 2/m":71,"I b a m":71,"I 21/b 21/c 21/a":72,"I b c a":72,"I 21/m 21/m 21/a":73,"I m m a":73,"P 4":74,"P 41":75,"P 42":76,"P 43":77,"I 4":78,"I 41":79,"P -4":80,"I -4":81,"P 4/m":82,"P 42/m":83,"P 4/n":84,"P 42/n":85,"I 4/m":86,"I 41/a":87,"P 4 2 2":88,"P 4 21 2":89,"P 41 2 2":90,"P 41 21 2":91,"P 42 2 2":92,"P 42 21 2":93,"P 43 2 2":94,"P 43 21 2":95,"I 4 2 2":96,"I 41 2 2":97,"P 4 m m":98,"P 4 b m":99,"P 42 c m":100,"P 42 n m":101,"P 4 c c":102,"P 4 n c":103,"P 42 m c":104,"P 42 b c":105,"I 4 m m":106,"I 4 c m":107,"I 41 m d":108,"I 41 c d":109,"P -4 2 m":110,"P -4 2 c":111,"P -4 21 m":112,"P -4 21 c":113,"P -4 m 2":114,"P -4 c 2":115,"P -4 b 2":116,"P -4 n 2":117,"I -4 m 2":118,"I -4 c 2":119,"I -4 2 m":120,"I -4 2 d":121,"P 4/m 2/m 2/m":122,"P4/m m m":122,"P 4/m 2/c 2/c":123,"P4/m c c":123,"P 4/n 2/b 2/m":124,"P4/n b m":124,"P 4/n 2/n 2/c":125,"P4/n n c":125,"P 4/m 21/b 2/m":126,"P4/m b m":126,"P 4/m 21/n 2/c":127,"P4/m n c":127,"P 4/n 21/m 2/m":128,"P4/n m m":128,"P 4/n 2/c 2/c":129,"P4/n c c":129,"P 42/m 2/m 2/c":130,"P42/m m c":130,"P 42/m 2/c 2/m":131,"P42/m c m":131,"P 42/n 2/b 2/c":132,"P42/n b c":132,"P 42/n 2/n 2/m":133,"P42/n n m":133,"P 42/m 21/b 2/c":134,"P42/m b c":134,"P 42/m 21/n 2/m":135,"P42/m n m":135,"P 42/n 21/m 2/c":136,"P42/n m c":136,"P 42/n 21/c 2/m":137,"P42/n c m":137,"I 4/m 2/m 2/m":138,"I4/m m m":138,"I 4/m 2/c 2/m":139,"I4/m c m":139,"I 41/a 2/m 2/d":140,"I41/a m d":140,"I 41/a 2/c 2/d":141,"I41/a c d":141,"P 3":142,"P 31":143,"P 32":144,"H 3":145,"R 3":146,"P -3":147,"H -3":148,"R -3":149,"P 3 1 2":150,"P 3 2 1":151,"P 31 1 2":152,"P 31 2 1":153,"P 32 1 2":154,"P 32 2 1":155,"H 3 2":156,"R 3 2":157,"P 3 m 1":158,"P 3 1 m":159,"P 3 c 1":160,"P 3 1 c":161,"H 3 m":162,"R 3 m":163,"H 3 c":164,"R 3 c":165,"P -3 1 2/m":166,"P -3 1 m":166,"P -3 1 2/c":167,"P -3 1 c":167,"P -3 2/m 1":168,"P -3 m 1":168,"P -3 2/c 1":169,"P -3 c 1":169,"H -3 2/m":170,"H -3 m":170,"R -3 2/m":171,"R -3 m":171,"H -3 2/c":172,"H -3 c":172,"R -3 2/c":173,"R -3 c":173,"P 6":174,"P 61":175,"P 65":176,"P 62":177,"P 64":178,"P 63":179,"P -6":180,"P 6/m":181,"P 63/m":182,"P 6 2 2":183,"P 61 2 2":184,"P 65 2 2":185,"P 62 2 2":186,"P 64 2 2":187,"P 63 2 2":188,"P 6 m m":189,"P 6 c c":190,"P 63 c m":191,"P 63 m c":192,"P -6 m 2":193,"P -6 c 2":194,"P -6 2 m":195,"P -6 2 c":196,"P 6/m 2/m 2/m":197,"P 6/m m m":197,"P 6/m 2/c 2/c":198,"P 6/m c c":198,"P 63/m 2/c 2/m":199,"P 63/m c m":199,"P 63/m 2/m 2/c":200,"P 63/m m c":200,"P 2 3":201,"F 2 3":202,"I 2 3":203,"P 21 3":204,"I 21 3":205,"P 2/m -3":206,"P m -3":206,"P 2/n -3":207,"P n -3":207,"F 2/m -3":208,"F m -3":208,"F 2/d -3":209,"F d -3":209,"I 2/m -3":210,"I m -3":210,"P 21/a -3":211,"P a -3":211,"I 21/a -3":212,"I a -3":212,"P 4 3 2":213,"P 42 3 2":214,"F 4 3 2":215,"F 41 3 2":216,"I 4 3 2":217,"P 43 3 2":218,"P 41 3 2":219,"I 41 3 2":220,"P -4 3 m":221,"F -4 3 m":222,"I -4 3 m":223,"P -4 3 n":224,"F -4 3 c":225,"I -4 3 d":226,"P 4/m -3 2/m":227,"P m -3 m":227,"P 4/n -3 2/n":228,"P n -3 n":228,"P 42/m -3 2/n":229,"P m -3 n":229,"P 42/n -3 2/m":230,"P n -3 m":230,"F 4/m -3 2/m":231,"F m -3 m":231,"F 4/m -3 2/c":232,"F m -3 c":232,"F 41/d -3 2/m":233,"F d -3 m":233,"F 41/d -3 2/c":234,"F d -3 c":234,"I 4/m -3 2/m":235,"I m -3 m":235,"I 41/a -3 2/d":236,"I a -3 d":236,"P 1 1 2":237,"P 1 1 21":238,"B 1 1 2":239,"B 2":239,"A 1 2 1":240,"C 1 21 1":241,"I 1 2 1":242,"I 2":242,"I 1 21 1":243,"P 1 1 m":244,"P 1 1 b":245,"B 1 1 m":246,"B 1 1 b":247,"P 1 1 2/m":248,"P 1 1 21/m":249,"B 1 1 2/m":250,"P 1 1 2/b":251,"P 1 1 21/b":252,"P 1 21/n 1":253,"P 1 21/a 1":254,"B 1 1 2/b":255,"P 21 2 2":256,"P 2 21 2":257,"P 21 21 2 (a)":258,"P 21 2 21":259,"P 2 21 21":260,"C 2 2 21a)":261,"C 2 2 2a":262,"F 2 2 2a":263,"I 2 2 2a":264,"P 21/m 21/m 2/n a":265,"P 42 21 2a":266,"I 2 3a":267};function M(e){switch(e){case 1146:return 146;case 1148:return 149;case 1155:return 157;case 1160:return 163;case 1161:return 165;case 1166:return 171;case 1167:return 173;case 1003:return 237;case 1004:return 238;case 1005:return 239;case 2005:return 240;case 3005:return 241;case 4005:return 242;case 5005:return 243;case 1006:return 244;case 1007:return 245;case 1008:return 246;case 1009:return 247;case 1010:return 248;case 1011:return 249;case 1012:return 250;case 1013:return 251;case 1014:return 252;case 2014:return 253;case 3014:return 254;case 1015:return 255;case 1017:return 256;case 2017:return 257;case 1018:return 258;case 2018:return 259;case 3018:return 260;case 1020:return 261;case 1021:return 262;case 1022:return 263;case 1023:return 264;case 1059:return 265;case 1094:return 266;case 1197:return 267}let b=0;return e>146&&++b,e>148&&++b,e>155&&++b,e>160&&++b,e>161&&++b,e>166&&++b,e>167&&++b,e-1+b}function I(e){if(e<146)return e+1;if(e===146)return 1146;if(e<149)return e+1-1;if(e===149)return 1148;if(e<157)return e+1-2;if(e===157)return 1155;if(e<163)return e+1-3;if(e===163)return 1160;if(e<165)return e+1-4;if(e===165)return 1161;if(e<171)return e+1-5;if(e===171)return 1166;if(e<173)return e+1-6;if(e===173)return 1167;if(e<237)return e+1-7;if(e===237)return 1003;if(e===238)return 1004;if(e===239)return 1005;if(e===240)return 2005;if(e===241)return 3005;if(e===242)return 4005;if(e===243)return 5005;if(e===244)return 1006;if(e===245)return 1007;if(e===246)return 1008;if(e===247)return 1009;if(e===248)return 1010;if(e===249)return 1011;if(e===250)return 1012;if(e===251)return 1013;if(e===252)return 1014;if(e===253)return 2014;if(e===254)return 3014;if(e===255)return 1015;if(e===256)return 1017;if(e===257)return 2017;if(e===258)return 1018;if(e===259)return 2018;if(e===260)return 3018;if(e===261)return 1020;if(e===262)return 1021;if(e===263)return 1022;if(e===264)return 1023;if(e===265)return 1059;if(e===266)return 1094;if(e===267)return 1197;throw new Error(`unknown spacegroup index '${e}'`)}const T=(function(){const e=Object.create(null);for(const b of Object.keys($))e[$[b]]=b;return e})(),L=(function(){const e=Object.create(null);for(const b of Object.keys($)){const S=$[b];e[S]=I(S)}return e})();function z(e){const b=typeof e=="number"?M(e):$[e];return typeof b>"u"||typeof T[b]>"u"?-1:b}var _;(function(e){e.Zero=S("P 1",x.eB.create(1,1,1),x.eB.create(Math.PI/2,Math.PI/2,Math.PI/2));function b(v){return v?v.index===0&&v.size[0]===1&&v.size[1]===1&&v.size[1]===1:!0}e.isZero=b;function S(v,P,Z){const K=z(v);if(K<0)return console.warn(`Unknown spacegroup '${v}', returning a 'P 1' with cellsize [1, 1, 1]`),e.Zero;const w=P[0]*P[1]*P[2],W=Z[0],F=Z[1],E=Z[2],f=P[0],s=P[1],i=P[2],d=Math.cos(F),u=(Math.cos(W)-Math.cos(F)*Math.cos(E))/Math.sin(E),l=Math.sqrt(1-d*d-u*u),p=[f,0,0],m=[Math.cos(E)*s,Math.sin(E)*s,0],g=[d*i,u*i,l*i],k=x.$I.ofRows([[p[0],m[0],g[0],0],[0,m[1],g[1],0],[0,0,g[2],0],[0,0,0,1]]),J=x.$I.invert(x.$I.zero(),k);return{index:K,size:P,volume:w,anglesInRadians:Z,toFractional:J,fromFractional:k}}e.create=S})(_||(_={}));var h;(function(e){e.ZeroP1=b(_.Zero);function b(l){const p=D[l.index].map(k=>f(X[k])),m=T[l.index],g=L[l.index];return{name:m,num:g,cell:l,operators:p}}e.create=b;const S=(0,x.eB)(),v=(0,x.$I)();function P(l,p,m,g,k,J){return x.eB.set(S,m,g,k),x.$I.fromTranslation(v,S),x.$I.mul(J,x.$I.mul(J,x.$I.mul(J,l.cell.fromFractional,v),l.operators[p]),l.cell.toFractional)}e.setOperatorMatrix=P;function Z(l,p,m,g,k){const J=P(l,p,m,g,k,x.$I.zero());return R.J.create(R.J.getSymmetryOperatorName(p,m,g,k),J,{hkl:x.eB.create(m,g,k),spgrOp:p})}e.getSymmetryOperator=Z;const K=(0,x.eB)(),w=(0,x.eB)(),W=(0,x.eB)(),F=(0,x.eB)();function E(l,p,m,g,k,J){const ln=x.$I.zero();x.eB.set(S,m,g,k),x.eB.floor(K,J),x.$I.copy(ln,l.operators[p]),x.eB.floor(w,x.eB.transformMat4(w,J,ln)),x.$I.getTranslation(F,ln),x.eB.sub(F,F,w),x.eB.add(F,F,K),x.eB.add(F,F,S),x.$I.setTranslation(ln,F),x.$I.mul(ln,l.cell.fromFractional,ln),x.$I.mul(ln,ln,l.cell.toFractional),x.eB.sub(W,w,K);const cn=m-W[0],dn=g-W[1],Pn=k-W[2];return R.J.create(R.J.getSymmetryOperatorName(p,cn,dn,Pn),ln,{hkl:x.eB.create(cn,dn,Pn),spgrOp:p})}e.getSymmetryOperatorRef=E;function f(l){const p=B[l[0]],m=B[l[1]],g=B[l[2]];return x.$I.ofRows([p,m,g,[0,0,0,1]])}function s(l){return[u(i(l[0],l[4],l[8]),d(l[12])),u(i(l[1],l[5],l[9]),d(l[13])),u(i(l[2],l[6],l[10]),d(l[14]))].join(",")}e.getOperatorXyz=s;function i(l,p,m){const g=[];if(l>0?g.push("+X"):l<0&&g.push("-X"),p>0?g.push("+Y"):p<0&&g.push("-Y"),m>0?g.push("+Z"):m<0&&g.push("-Z"),g.length===1)return g[0].charAt(0)==="+"?g[0].substr(1):g[0];if(g.length===2){const k=g[0].charAt(0),J=g[1].charAt(0);if(k==="+")return`${g[0].substr(1)}${g[1]}`;if(J==="+")return`${g[1].substr(1)}${g[0]}`}throw new Error(`unknown rotation '${g}', ${l} ${p} ${m}`)}function d(l){switch(l){case 1/2:return"1/2";case 1/4:return"1/4";case 3/4:return"3/4";case 1/3:return"1/3";case 2/3:return"2/3";case 1/6:return"1/6";case 5/6:return"5/6"}return""}function u(l,p){return p===""?l:l.length>2?`${l}+${p}`:l.charAt(0)==="-"?`${p}${l}`:`${p}+${l}`}})(h||(h={}));var a=Y(69426),O=Y(24711),c=Y(29438),r=Y(23060),t=Y(69708)}),73294:((Xn,Tn,Y)=>{Y.d(Tn,{n:()=>X});var C=Y(31995),R=Y(57770),x=Y(50804),B=Y(67875),X;(function($){$.Positions=x.x.Positions;function M(_){let h=!1;_.a.x.length<_.b.x.length&&(h=!0,_={a:_.b,b:_.a,seqA:_.seqB,seqB:_.seqA});const{a,b:O}=_,c=a.x.length,r=O.x.length;if(c===0||r===0)return{bTransform:C.$.identity(),tmScoreA:0,tmScoreB:0,rmsd:0,alignedLength:0,sequenceIdentity:0,alignmentA:[],alignmentB:[]};const t=z(a),e=z(O),b=I(c),S=I(r),v=Math.min(c,r),P=Math.min(b,S),Z=(0,B.qE)(P,4.5,8),K=1.5*Math.pow(v,.3)+3.5,w=new D(t,e,c,r,P,Z,K);w.align();const{alignmentA:W,alignmentB:F,transform:E}=w.getBestAlignment(),f=T(t,e,W,F,E,b,c),s=T(t,e,W,F,E,S,r),i=L(t,e,W,F,E);let d=0;if(_.seqA&&_.seqB){let u=0;for(let l=0;l<W.length;l++)_.seqA[W[l]]===_.seqB[F[l]]&&u++;d=W.length>0?u/W.length:0}return h?{bTransform:C.$.invert(E,E),tmScoreA:s,tmScoreB:f,rmsd:i,alignedLength:W.length,sequenceIdentity:d,alignmentA:F,alignmentB:W}:{bTransform:E,tmScoreA:f,tmScoreB:s,rmsd:i,alignedLength:W.length,sequenceIdentity:d,alignmentA:W,alignmentB:F}}$.compute=M;function I(_){if(_<=21)return .5;const h=1.24*Math.pow(_-15,1/3)-1.8;return Math.max(h,.5)}$.calculateD0=I;function T(_,h,a,O,c,r,t){if(a.length===0)return 0;const e=r*r;let b=0;const S=(0,R.e)();for(let v=0;v<a.length;v++){const P=a[v],Z=O[v];R.e.transformMat4(S,h[Z],c);const K=R.e.squaredDistance(_[P],S);b+=1/(1+K/e)}return b/t}function L(_,h,a,O,c){if(a.length===0)return 0;let r=0;const t=(0,R.e)();for(let e=0;e<a.length;e++)R.e.transformMat4(t,h[O[e]],c),r+=R.e.squaredDistance(_[a[e]],t);return Math.sqrt(r/a.length)}function z(_){const h=_.x.length,a=new Array(h);for(let O=0;O<h;O++)a[O]=[_.x[O],_.y[O],_.z[O]];return a}})(X||(X={}));class D{constructor(M,I,T,L,z,_,h){this.bestScore=-1,this.bestAlignmentA=[],this.bestAlignmentB=[],this.bestTransform=C.$.identity(),this.xa=M,this.ya=I,this.lenA=T,this.lenB=L,this.lMin=Math.min(T,L),this.d0=z,this.d0Search=_,this.scoreD8=h;const a=T+1,O=L+1;let c=0;const r=new Uint8Array(a*O),t=new Float64Array(a*O);this.dpPath=new Array(a),this.dpVal=new Array(a);for(let e=0;e<=T;e++)c=e*O,this.dpPath[e]=r.subarray(c,c+O),this.dpVal[e]=t.subarray(c,c+O);this.j2i=new Array(L).fill(-1),this.posA=x.x.Positions.empty(T),this.posB=x.x.Positions.empty(L),this.rmsdResult={bTransform:C.$.zero(),rmsd:0,nAlignedElements:0},this.rmsdState=new x.Y({a:this.posA,b:this.posB,length:0},this.rmsdResult),this.yt=Array.from({length:L},()=>[.1,0,0]),this.tmpAlignA=new Uint16Array(T),this.tmpAlignB=new Uint16Array(L),this.incrSequence=Uint16Array.from({length:Math.max(T,L)},(e,b)=>b)}align(){const{lMin:M}=this;if(this.getInitialAlignment(),this.refineAlignment(),this.tryGaplessThreading(),this.bestScore<.5){for(let T=5;T<=Math.min(12,M);T++)this.tryFragmentInitializationMedium(T);for(let T=16;T<=Math.min(30,M);T+=2)this.tryFragmentInitializationMedium(T);const I=[Math.floor(M*.15),Math.floor(M*.25),Math.floor(M*.4),Math.floor(M*.6)].filter(T=>T>30);for(const T of I)this.tryFragmentInitializationFast(T)}this.refineAlignment();for(let I=this.d0+3;I>=Math.max(1,this.d0-3);I--)this.refineWithCutoff(I);this.refineWithCutoff(this.d0*.8),this.optimizeFinalAlignment()}optimizeFinalAlignment(){const{xa:M,ya:I,d0:T,lMin:L,tmpAlignA:z,tmpAlignB:_}=this,h=[8,7,6,5.5,5,4.5,4],a=(0,R.e)();let O=0;for(const c of h){const r=c*c;O=0;for(let b=0;b<this.bestAlignmentA.length;b++){const S=this.bestAlignmentA[b],v=this.bestAlignmentB[b];R.e.transformMat4(a,I[v],this.bestTransform),R.e.squaredDistance(a,M[S])<=r&&(z[O]=S,_[O]=v,O++)}if(O<3)break;const t=this.kabsch(z.subarray(0,O),_.subarray(0,O)),e=this.scoreTM(this.bestAlignmentA,this.bestAlignmentB,t,T,L);e>this.bestScore&&(this.bestScore=e,C.$.copy(this.bestTransform,t))}this.bestScore=this.scoreTM(this.bestAlignmentA,this.bestAlignmentB,this.bestTransform,T,L)}scoreTM(M,I,T,L,z){const{xa:_,ya:h}=this,a=L*L;let O=0;const c=(0,R.e)();for(let r=0;r<M.length;r++){const t=M[r],e=I[r];R.e.transformMat4(c,h[e],T);const b=R.e.squaredDistance(c,_[t]);O+=1/(1+b/a)}return O/z}refineWithCutoff(M){if(M<1)return;const{xa:I,ya:T,yt:L,lMin:z,d0:_,d0Search:h,scoreD8:a,tmpAlignA:O,tmpAlignB:c}=this,r=M*M,t=(0,R.e)();let e=0;for(let b=0;b<10&&!(this.bestAlignmentA.length<3);b++){e=0;for(let E=0;E<this.bestAlignmentA.length;E++){const f=this.bestAlignmentA[E],s=this.bestAlignmentB[E];R.e.transformMat4(t,T[s],this.bestTransform),R.e.squaredDistance(t,I[f])<=r&&(O[e]=f,c[e]=s,e++)}if(e<3)break;const S=O.subarray(0,e),v=c.subarray(0,e),P=this.kabsch(S,v);for(let E=0;E<this.lenB;E++)R.e.transformMat4(L[E],T[E],P);const Z=h+1;this.nwdpStructure(I,L,Z*Z,-.6),e=0;for(let E=0;E<this.lenB;E++)this.j2i[E]>=0&&(O[e]=this.j2i[E],c[e]=E,e++);if(e<3)break;const K=O.subarray(0,e),w=c.subarray(0,e),W=this.trimmedKabschWithTransformedCoordinates(K,w,L,a),F=this.scoreTMWithCutoff(K,w,W,_,z,a);if(F>this.bestScore)this.bestScore=F,this.bestAlignmentA=K.slice(),this.bestAlignmentB=w.slice(),C.$.copy(this.bestTransform,W);else break}}tryGaplessThreading(){const{lenA:M,lenB:I,lMin:T,d0:L,scoreD8:z,incrSequence:_}=this;for(let h=-I+4;h<=M-4;h++){const a=Math.max(0,h),O=Math.min(M,h+I),c=O-a;if(c<4)continue;const r=a-h,t=_.subarray(a,O),e=_.subarray(r,r+c),b=this.kabsch(t,e);this.scoreTMWithCutoff(t,e,b,L,T,z)>this.bestScore*.8&&this.extendFromSeed(b)}}tryFragmentInitializationMedium(M){const{lenA:I,lenB:T,lMin:L,d0:z,scoreD8:_,incrSequence:h}=this,a=I-M,O=T-M,c=Math.max(2,Math.floor(M/2));for(let r=0;r<=a;r+=c){const t=h.subarray(r,r+M);for(let e=0;e<=O;e+=c){const b=h.subarray(e,e+M),S=this.kabsch(t,b);this.scoreTMWithCutoff(t,b,S,z,L,_)>this.bestScore*.3&&this.extendFromSeed(S)}}}tryFragmentInitializationFast(M){const{lenA:I,lenB:T,d0:L,lMin:z,scoreD8:_,incrSequence:h}=this,a=I-M,O=T-M,c=Math.max(M,10);for(let r=0;r<=a;r+=c){const t=h.subarray(r,r+M);for(let e=0;e<=O;e+=c){const b=h.subarray(e,e+M),S=this.kabsch(t,b);this.scoreTMWithCutoff(t,b,S,L,z,_)>this.bestScore*.5&&this.extendFromSeed(S)}}}getInitialAlignment(){const{xa:M,ya:I,lenB:T,d0:L,lMin:z,d0Search:_,scoreD8:h,j2i:a}=this,O=_*_;this.nwdpStructure(M,I,O,-.6),this.bestAlignmentA=[],this.bestAlignmentB=[];for(let c=0;c<T;c++)a[c]>=0&&(this.bestAlignmentA.push(a[c]),this.bestAlignmentB.push(c));this.bestAlignmentA.length>=3&&(C.$.copy(this.bestTransform,this.kabsch(this.bestAlignmentA,this.bestAlignmentB)),this.bestScore=this.scoreTMWithCutoff(this.bestAlignmentA,this.bestAlignmentB,this.bestTransform,L,z,h))}extendFromSeed(M){const{xa:I,ya:T,yt:L,lenB:z,lMin:_,d0:h,d0Search:a,scoreD8:O,tmpAlignA:c,tmpAlignB:r}=this;let t=M,e=[],b=[],S=-1,v=0;for(let P=0;P<20;P++){for(let E=0;E<z;E++)R.e.transformMat4(L[E],T[E],t);const Z=a+1;this.nwdpStructure(I,L,Z*Z,-.6),v=0;for(let E=0;E<z;E++)this.j2i[E]>=0&&(c[v]=this.j2i[E],r[v]=E,v++);if(v<3)break;const K=c.subarray(0,v),w=r.subarray(0,v);if(this.alignmentsEqual(K,w,e,b))break;const W=this.trimmedKabschWithTransformedCoordinates(K,w,L,O),F=this.scoreTMWithCutoff(K,w,W,h,_,O);if(F<=S)break;S=F,e=K.slice(),b=w.slice(),t=W,F>this.bestScore&&(this.bestScore=F,this.bestAlignmentA=e,this.bestAlignmentB=b,C.$.copy(this.bestTransform,W))}}trimmedKabsch(M,I,T,L){const{xa:z,ya:_}=this,h=L*L,a=[],O=[],c=(0,R.e)();for(let r=0;r<M.length;r++){const t=M[r],e=I[r];R.e.transformMat4(c,_[e],T),R.e.squaredDistance(c,z[t])<=h&&(a.push(t),O.push(e))}return a.length<3?this.kabsch(M,I):this.kabsch(a,O)}trimmedKabschWithTransformedCoordinates(M,I,T,L){const{xa:z}=this,_=L*L,h=[],a=[];for(let O=0;O<M.length;O++){const c=M[O],r=I[O];R.e.squaredDistance(T[r],z[c])<=_&&(h.push(c),a.push(r))}return h.length<3?this.kabsch(M,I):this.kabsch(h,a)}refineAlignment(){const{xa:M,ya:I,yt:T,lMin:L,lenB:z,d0:_,d0Search:h,scoreD8:a,tmpAlignA:O,tmpAlignB:c}=this,r=20;let t=0;for(let e=0;e<r&&!(this.bestAlignmentA.length<3);e++){const b=this.trimmedKabsch(this.bestAlignmentA,this.bestAlignmentB,this.bestTransform,a);for(let w=0;w<z;w++)R.e.transformMat4(T[w],I[w],b);const S=h+1;this.nwdpStructure(M,T,S*S,-.6),t=0;for(let w=0;w<this.lenB;w++)this.j2i[w]>=0&&(O[t]=this.j2i[w],c[t]=w,t++);if(t<3)break;const v=O.subarray(0,t),P=c.subarray(0,t);if(this.alignmentsEqual(v,P,this.bestAlignmentA,this.bestAlignmentB))break;const Z=this.kabsch(v,P),K=this.scoreTMWithCutoff(v,P,Z,_,L,a);if(K>this.bestScore)this.bestScore=K,this.bestAlignmentA=v.slice(),this.bestAlignmentB=P.slice(),C.$.copy(this.bestTransform,Z);else break}}alignmentsEqual(M,I,T,L){if(M.length!==T.length)return!1;for(let z=0;z<M.length;z++)if(M[z]!==T[z]||I[z]!==L[z])return!1;return!0}scoreTMWithCutoff(M,I,T,L,z,_){const{xa:h,ya:a}=this,O=L*L,c=_*_;let r=0;const t=(0,R.e)();for(let e=0;e<M.length;e++){const b=M[e],S=I[e];R.e.transformMat4(t,a[S],T);const v=R.e.squaredDistance(t,h[b]);v<=c&&(r+=1/(1+v/O))}return r/z}nwdpStructure(M,I,T,L){const{lenA:z,lenB:_,dpPath:h,dpVal:a,j2i:O}=this;for(let t=0;t<=z;t++)a[t][0]=0,h[t][0]=0;for(let t=0;t<=_;t++)a[0][t]=0,h[0][t]=0,O[t]=-1;for(let t=1;t<=z;t++)for(let e=1;e<=_;e++){const b=R.e.squaredDistance(M[t-1],I[e-1]),S=a[t-1][e-1]+1/(1+b/T);let v=a[t-1][e];h[t-1][e]&&(v+=L);let P=a[t][e-1];h[t][e-1]&&(P+=L),S>=v&&S>=P?(h[t][e]=1,a[t][e]=S):(h[t][e]=0,a[t][e]=P>=v?P:v)}let c=z,r=_;for(;c>0&&r>0;)if(h[c][r])O[r-1]=c-1,c--,r--;else{let t=a[c-1][r];h[c-1][r]&&(t+=L);let e=a[c][r-1];h[c][r-1]&&(e+=L),e>=t?r--:c--}}kabsch(M,I){const T=M.length;if(T<3)return C.$.identity();const{xa:L,ya:z,posA:_,posB:h,rmsdResult:a,rmsdState:O}=this;let c=L[0],r=z[0];for(let t=0;t<T;t++)c=L[M[t]],r=z[I[t]],_.x[t]=c[0],_.y[t]=c[1],_.z[t]=c[2],h.x[t]=r[0],h.y[t]=r[1],h.z[t]=r[2];return x.x.compute({a:_,b:h,length:T},a,O),a.bTransform}getBestAlignment(){return{alignmentA:this.bestAlignmentA,alignmentB:this.bestAlignmentB,transform:this.bestTransform}}}}),74554:((Xn,Tn,Y)=>{Y.d(Tn,{k:()=>$});var C=Y(76082),R=Y(57770),x=Y(71e3),B=Y(23144),X=Y(31995),D=Y(67875);function $(){return $.zero()}(function(M){function I(){const j=[.1,0,0,0];return j[0]=0,j}M.zero=I;function T(){const j=I();return j[3]=1,j}M.identity=T;function L(j){j[0]=0,j[1]=0,j[2]=0,j[3]=1}M.setIdentity=L;function z(j){return Number.isNaN(j[0])||Number.isNaN(j[1])||Number.isNaN(j[2])||Number.isNaN(j[3])}M.hasNaN=z;function _(j,H,en,Q){const on=T();return on[0]=j,on[1]=H,on[2]=en,on[3]=Q,on}M.create=_;function h(j){return Array.isArray(j)&&j.length===4}M.is=h;function a(j,H,en){en=en*.5;const Q=Math.sin(en);return j[0]=Q*H[0],j[1]=Q*H[1],j[2]=Q*H[2],j[3]=Math.cos(en),j}M.setAxisAngle=a;function O(j,H){const en=Math.acos(H[3])*2,Q=Math.sin(en/2);return Q!==0?(j[0]=H[0]/Q,j[1]=H[1]/Q,j[2]=H[2]/Q):(j[0]=1,j[1]=0,j[2]=0),en}M.getAxisAngle=O;function c(j,H,en){const Q=H[0],on=H[1],_n=H[2],un=H[3],An=en[0],vn=en[1],Un=en[2],$n=en[3];return j[0]=Q*$n+un*An+on*Un-_n*vn,j[1]=on*$n+un*vn+_n*An-Q*Un,j[2]=_n*$n+un*Un+Q*vn-on*An,j[3]=un*$n-Q*An-on*vn-_n*Un,j}M.multiply=c;function r(j,H,en){en*=.5;const Q=H[0],on=H[1],_n=H[2],un=H[3],An=Math.sin(en),vn=Math.cos(en);return j[0]=Q*vn+un*An,j[1]=on*vn+_n*An,j[2]=_n*vn-on*An,j[3]=un*vn-Q*An,j}M.rotateX=r;function t(j,H,en){en*=.5;const Q=H[0],on=H[1],_n=H[2],un=H[3],An=Math.sin(en),vn=Math.cos(en);return j[0]=Q*vn-_n*An,j[1]=on*vn+un*An,j[2]=_n*vn+Q*An,j[3]=un*vn-on*An,j}M.rotateY=t;function e(j,H,en){en*=.5;const Q=H[0],on=H[1],_n=H[2],un=H[3],An=Math.sin(en),vn=Math.cos(en);return j[0]=Q*vn+on*An,j[1]=on*vn-Q*An,j[2]=_n*vn+un*An,j[3]=un*vn-_n*An,j}M.rotateZ=e;function b(j,H){const en=H[0],Q=H[1],on=H[2];return j[0]=en,j[1]=Q,j[2]=on,j[3]=Math.sqrt(Math.abs(1-en*en-Q*Q-on*on)),j}M.calculateW=b;function S(j,H,en,Q){const on=H[0],_n=H[1],un=H[2],An=H[3];let vn=en[0],Un=en[1],$n=en[2],qn=en[3],kn,Hn,n,o,G;return Hn=on*vn+_n*Un+un*$n+An*qn,Hn<0&&(Hn=-Hn,vn=-vn,Un=-Un,$n=-$n,qn=-qn),1-Hn>1e-6?(kn=Math.acos(Hn),n=Math.sin(kn),o=Math.sin((1-Q)*kn)/n,G=Math.sin(Q*kn)/n):(o=1-Q,G=Q),j[0]=o*on+G*vn,j[1]=o*_n+G*Un,j[2]=o*un+G*$n,j[3]=o*An+G*qn,j}M.slerp=S;function v(j,H){const en=H[0],Q=H[1],on=H[2],_n=H[3],un=en*en+Q*Q+on*on+_n*_n,An=un?1/un:0;return j[0]=-en*An,j[1]=-Q*An,j[2]=-on*An,j[3]=_n*An,j}M.invert=v;function P(j,H){return j[0]=-H[0],j[1]=-H[1],j[2]=-H[2],j[3]=H[3],j}M.conjugate=P;function Z(j,H){return j[0]*H[0]+j[1]*H[1]+j[2]*H[2]+j[3]*H[3]}M.dot=Z;function K(j,H){const en=H[0]+H[4]+H[8];let Q;if(en>0)Q=Math.sqrt(en+1),j[3]=.5*Q,Q=.5/Q,j[0]=(H[5]-H[7])*Q,j[1]=(H[6]-H[2])*Q,j[2]=(H[1]-H[3])*Q;else{let on=0;H[4]>H[0]&&(on=1),H[8]>H[on*3+on]&&(on=2);const _n=(on+1)%3,un=(on+2)%3;Q=Math.sqrt(H[on*3+on]-H[_n*3+_n]-H[un*3+un]+1),j[on]=.5*Q,Q=.5/Q,j[3]=(H[_n*3+un]-H[un*3+_n])*Q,j[_n]=(H[_n*3+on]+H[on*3+_n])*Q,j[un]=(H[un*3+on]+H[on*3+un])*Q}return j}M.fromMat3=K;const w=[0,0,0,0,0,0,0,0,0,0,0,0];function W(j,H){return C.U.fromMat4(w,H),K(j,w)}M.fromMat4=W;function F(j,H,en){const[Q,on,_n]=H,un=Math.cos(Q/2),An=Math.cos(on/2),vn=Math.cos(_n/2),Un=Math.sin(Q/2),$n=Math.sin(on/2),qn=Math.sin(_n/2);switch(en){case"XYZ":j[0]=Un*An*vn+un*$n*qn,j[1]=un*$n*vn-Un*An*qn,j[2]=un*An*qn+Un*$n*vn,j[3]=un*An*vn-Un*$n*qn;break;case"YXZ":j[0]=Un*An*vn+un*$n*qn,j[1]=un*$n*vn-Un*An*qn,j[2]=un*An*qn-Un*$n*vn,j[3]=un*An*vn+Un*$n*qn;break;case"ZXY":j[0]=Un*An*vn-un*$n*qn,j[1]=un*$n*vn+Un*An*qn,j[2]=un*An*qn+Un*$n*vn,j[3]=un*An*vn-Un*$n*qn;break;case"ZYX":j[0]=Un*An*vn-un*$n*qn,j[1]=un*$n*vn+Un*An*qn,j[2]=un*An*qn-Un*$n*vn,j[3]=un*An*vn+Un*$n*qn;break;case"YZX":j[0]=Un*An*vn+un*$n*qn,j[1]=un*$n*vn+Un*An*qn,j[2]=un*An*qn-Un*$n*vn,j[3]=un*An*vn-Un*$n*qn;break;case"XZY":j[0]=Un*An*vn-un*$n*qn,j[1]=un*$n*vn-Un*An*qn,j[2]=un*An*qn+Un*$n*vn,j[3]=un*An*vn+Un*$n*qn;break;default:(0,B.dr)(en)}return j}M.fromEuler=F;const E=[0,0,0];function f(j,H,en){let Q=R.e.dot(H,en)+1;return Q<x.p?(Q=0,Math.abs(H[0])>Math.abs(H[2])?R.e.set(E,-H[1],H[0],0):R.e.set(E,0,-H[2],H[1])):R.e.cross(E,H,en),j[0]=E[0],j[1]=E[1],j[2]=E[2],j[3]=Q,yn(j,j),j}M.fromUnitVec3=f;const s=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];function i(j,H,en,Q){return X.$.fromBasis(s,H,en,Q),W(j,s)}M.fromBasis=i;function d(j){const H=I();return H[0]=j[0],H[1]=j[1],H[2]=j[2],H[3]=j[3],H}M.clone=d;function u(j){return _(j.x,j.y,j.z,j.w)}M.fromObj=u;function l(j){return{x:j[0],y:j[1],z:j[2],w:j[3]}}M.toObj=l;function p(j,H,en){return H[en+0]=j[0],H[en+1]=j[1],H[en+2]=j[2],H[en+3]=j[3],H}M.toArray=p;function m(j,H,en){return j[0]=H[en+0],j[1]=H[en+1],j[2]=H[en+2],j[3]=H[en+3],j}M.fromArray=m;function g(j,H){return j[0]=H[0],j[1]=H[1],j[2]=H[2],j[3]=H[3],j}M.copy=g;function k(j,H,en,Q,on){return j[0]=H,j[1]=en,j[2]=Q,j[3]=on,j}M.set=k;function J(j,H){return j[0]===H[0]&&j[1]===H[1]&&j[2]===H[2]&&j[3]===H[3]}M.exactEquals=J;function ln(j,H){const en=j[0],Q=j[1],on=j[2],_n=j[3],un=H[0],An=H[1],vn=H[2],Un=H[3];return Math.abs(en-un)<=x.p*Math.max(1,Math.abs(en),Math.abs(un))&&Math.abs(Q-An)<=x.p*Math.max(1,Math.abs(Q),Math.abs(An))&&Math.abs(on-vn)<=x.p*Math.max(1,Math.abs(on),Math.abs(vn))&&Math.abs(_n-Un)<=x.p*Math.max(1,Math.abs(_n),Math.abs(Un))}M.equals=ln;function cn(j,H,en){return j[0]=H[0]+en[0],j[1]=H[1]+en[1],j[2]=H[2]+en[2],j[3]=H[3]+en[3],j}M.add=cn;function dn(j){const H=j[0],en=j[1],Q=j[2],on=j[3];return Math.sqrt(H*H+en*en+Q*Q+on*on)}M.magnitude=dn;function Pn(j){const H=j[0],en=j[1],Q=j[2],on=j[3];return H*H+en*en+Q*Q+on*on}M.squaredMagnitude=Pn;function Cn(j,H){return 2*Math.acos(Math.abs((0,D.qE)(Z(j,H),-1,1)))}M.angle=Cn;function yn(j,H){const en=H[0],Q=H[1],on=H[2],_n=H[3];let un=en*en+Q*Q+on*on+_n*_n;return un>0&&(un=1/Math.sqrt(un),j[0]=en*un,j[1]=Q*un,j[2]=on*un,j[3]=_n*un),j}M.normalize=yn;const fn=[0,0,0],On=[1,0,0],En=[0,1,0];function A(j,H,en){const Q=R.e.dot(H,en);return Q<-.999999?(R.e.cross(fn,On,H),R.e.magnitude(fn)<1e-6&&R.e.cross(fn,En,H),R.e.normalize(fn,fn),a(j,fn,Math.PI),j):Q>.999999?(j[0]=0,j[1]=0,j[2]=0,j[3]=1,j):(R.e.cross(fn,H,en),j[0]=fn[0],j[1]=fn[1],j[2]=fn[2],j[3]=1+Q,yn(j,j))}M.rotationTo=A;const q=I(),nn=I();function xn(j,H,en,Q,on,_n){return S(q,H,on,_n),S(nn,en,Q,_n),S(j,q,nn,2*_n*(1-_n)),j}M.sqlerp=xn;const zn=[0,0,0,0,0,0,0,0,0];function Sn(j,H,en,Q){return zn[0]=en[0],zn[3]=en[1],zn[6]=en[2],zn[1]=Q[0],zn[4]=Q[1],zn[7]=Q[2],zn[2]=-H[0],zn[5]=-H[1],zn[8]=-H[2],yn(j,K(j,zn))}M.setAxes=Sn;function jn(j,H){return`[${j[0].toPrecision(H)} ${j[1].toPrecision(H)} ${j[2].toPrecision(H)}  ${j[3].toPrecision(H)}]`}M.toString=jn,M.Identity=T()})($||($={}))}),75293:((Xn,Tn,Y)=>{Y.d(Tn,{Z:()=>x});var C=Y(68552),R=Y(68947);class x{getConnectedUnits(D){return this.map.has(D)?this.map.get(D):B}getEdgeIndex(D,$,M,I){const T=this.edgeKeyIndex.get(x.getEdgeUnitKey($,I));if(T===void 0)return-1;const L=T.get(x.getEdgeIndexKey(D,M));return L!==void 0?L:-1}hasEdge(D,$,M,I){return this.getEdgeIndex(D,$,M,I)!==-1}getEdge(D,$,M,I){const T=this.getEdgeIndex(D,$,M,I);return T!==-1?this.edges[T]:void 0}getEdgeIndices(D,$){return this.vertexKeyIndex.get(x.getVertexKey(D,$))||[]}constructor(D){this.map=D;let $=0;const M=[],I=new Map,T=new Map;this.map.forEach(L=>{L.forEach(z=>{$+=z.edgeCount,z.connectedIndices.forEach(_=>{z.getEdges(_).forEach(h=>{const{unitA:a,unitB:O}=z,c=x.getEdgeIndexKey(a,O),r=x.getEdgeIndexKey(_,h.indexB),t=I.get(c);t===void 0?I.set(c,new Map([[r,M.length]])):t.set(r,M.length);const e=x.getVertexKey(_,a),b=T.get(e);b===void 0?T.set(e,[M.length]):b.push(M.length),M.push({...h,indexA:_,unitA:a,unitB:O})})})})}),this.edgeCount=$,this.edges=M,this.edgeKeyIndex=I,this.vertexKeyIndex=T}}(function(X){class D{hasEdges(_){return this.edgeMap.has(_)}getEdges(_){return this.edgeMap.has(_)?this.edgeMap.get(_):B}get areUnitsOrdered(){return this.unitA<this.unitB}constructor(_,h,a,O,c){this.unitA=_,this.unitB=h,this.edgeCount=a,this.connectedIndices=O,this.edgeMap=c}}X.UnitPairEdges=D;function $(z,_){return(0,R.m1)(z,_)}X.getEdgeUnitKey=$;function M(z,_){return(0,R.m1)(z,_)}X.getEdgeIndexKey=M;function I(z,_){return(0,R.m1)(z,_)}X.getVertexKey=I;function T(z,_,h){z.has(_)?z.get(_).push(h):z.set(_,[h])}class L{constructor(){this.map=new Map}startUnitPair(_,h){this.uA=_,this.uB=h,this.mapAB=new Map,this.mapBA=new Map,this.linkedA=C.th.create(),this.linkedB=C.th.create(),this.linkCount=0}finishUnitPair(){this.linkCount!==0&&(T(this.map,this.uA,new D(this.uA,this.uB,this.linkCount,this.linkedA.array,this.mapAB)),T(this.map,this.uB,new D(this.uB,this.uA,this.linkCount,this.linkedB.array,this.mapBA)))}add(_,h,a){T(this.mapAB,_,{indexB:h,props:a}),T(this.mapBA,h,{indexB:_,props:a}),C.th.add(this.linkedA,_,_),C.th.add(this.linkedB,h,h),this.linkCount+=1}getMap(){return this.map}}X.Builder=L})(x||(x={}));const B=[]}),75627:((Xn,Tn,Y)=>{Y.d(Tn,{oC:()=>s});const C=4/11,R=6/11,x=8/11,B=3/4,X=9/11,D=10/11,$=15/16,M=21/22,I=63/64,T=1/C/C;function L(i){return 1-z(1-i)}function z(i){return(i=+i)<C?T*i*i:i<x?T*(i-=R)*i+B:i<D?T*(i-=X)*i+$:T*(i-=M)*i+I}function _(i){return((i*=2)<=1?1-z(1-i):z(i-1)+1)/2}function h(i){return 1-Math.sqrt(1-i*i)}function a(i){return Math.sqrt(1- --i*i)}function O(i){return((i*=2)<=1?1-Math.sqrt(1-i*i):Math.sqrt(1-(i-=2)*i)+1)/2}function c(i){return i*i*i}function r(i){return--i*i*i+1}function t(i){return((i*=2)<=1?i*i*i:(i-=2)*i*i+2)/2}function e(i){return Math.pow(2,10*i-10)}function b(i){return 1-Math.pow(2,-10*i)}function S(i){return((i*=2)<=1?Math.pow(2,10*i-10):2-Math.pow(2,10-10*i))/2}function v(i){return i*i}function P(i){return i*(2-i)}function Z(i){return((i*=2)<=1?i*i:--i*(2-i)+1)/2}const K=Math.PI,w=K/2;function W(i){return 1-Math.cos(i*w)}function F(i){return Math.sin(i*w)}function E(i){return(1-Math.cos(K*i))/2}const f={linear:i=>i,"bounce-in":L,"bounce-out":z,"bounce-in-out":_,"circle-in":h,"circle-out":a,"circle-in-out":O,"cubic-in":c,"cubic-out":r,"cubic-in-out":t,"exp-in":e,"exp-out":b,"exp-in-out":S,"quad-in":v,"quad-out":P,"quad-in-out":Z,"sin-in":W,"sin-out":F,"sin-in-out":E};function s(i){var d;return i?typeof i=="function"?i:(d=f[i])!==null&&d!==void 0?d:f.linear:f.linear}}),76082:((Xn,Tn,Y)=>{Y.d(Tn,{U:()=>B});var C=Y(71e3),R=Y(31995),x=Y(57770);function B(){return B.zero()}(function(X){function D(){const A=[.1,0,0,0,0,0,0,0,0];return A[0]=0,A}X.zero=D;function $(){const A=D();return A[0]=1,A[1]=0,A[2]=0,A[3]=0,A[4]=1,A[5]=0,A[6]=0,A[7]=0,A[8]=1,A}X.identity=$;function M(A){return A[0]=1,A[1]=0,A[2]=0,A[3]=0,A[4]=1,A[5]=0,A[6]=0,A[7]=0,A[8]=1,A}X.setIdentity=M;function I(A,q,nn){return q[nn+0]=A[0],q[nn+1]=A[1],q[nn+2]=A[2],q[nn+3]=A[3],q[nn+4]=A[4],q[nn+5]=A[5],q[nn+6]=A[6],q[nn+7]=A[7],q[nn+8]=A[8],q}X.toArray=I;function T(A,q,nn){return A[0]=q[nn+0],A[1]=q[nn+1],A[2]=q[nn+2],A[3]=q[nn+3],A[4]=q[nn+4],A[5]=q[nn+5],A[6]=q[nn+6],A[7]=q[nn+7],A[8]=q[nn+8],A}X.fromArray=T;function L(A,q,nn,xn){return A[0]=q[0],A[1]=q[1],A[2]=q[2],A[3]=nn[0],A[4]=nn[1],A[5]=nn[2],A[6]=xn[0],A[7]=xn[1],A[8]=xn[2],A}X.fromColumns=L;function z(A,q){return A[0]=q[0],A[1]=q[1],A[2]=q[2],A[3]=q[4],A[4]=q[5],A[5]=q[6],A[6]=q[8],A[7]=q[9],A[8]=q[10],A}X.fromMat4=z;const _=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];function h(A,q,nn){return R.$.fromEuler(_,q,nn),z(A,_)}X.fromEuler=h;function a(A,q,nn){return R.$.fromRotation(_,q,nn),z(A,_)}X.fromRotation=a;function O(A,q,nn,xn,zn,Sn,jn,j,H){const en=D();return en[0]=A,en[1]=q,en[2]=nn,en[3]=xn,en[4]=zn,en[5]=Sn,en[6]=jn,en[7]=j,en[8]=H,en}X.create=O;const c=$();function r(A,q){return S(A,c,typeof q>"u"?C.p:q)}X.isIdentity=r;function t(A){return Array.isArray(A)&&A.length===9}X.is=t;function e(A){for(let q=0;q<9;q++)if(Number.isNaN(A[q]))return!0;return!1}X.hasNaN=e;function b(A){return Z(D(),A)}X.clone=b;function S(A,q,nn){for(let xn=0;xn<9;xn++)if(Math.abs(A[xn]-q[xn])>nn)return!1;return!0}X.areEqual=S;function v(A,q,nn,xn){A[3*nn+q]=xn}X.setValue=v;function P(A,q,nn){return A[3*nn+q]}X.getValue=P;function Z(A,q){return A[0]=q[0],A[1]=q[1],A[2]=q[2],A[3]=q[3],A[4]=q[4],A[5]=q[5],A[6]=q[6],A[7]=q[7],A[8]=q[8],A}X.copy=Z;function K(A,q){if(A===q){const nn=q[1],xn=q[2],zn=q[5];A[1]=q[3],A[2]=q[6],A[3]=nn,A[5]=q[7],A[6]=xn,A[7]=zn}else A[0]=q[0],A[1]=q[3],A[2]=q[6],A[3]=q[1],A[4]=q[4],A[5]=q[7],A[6]=q[2],A[7]=q[5],A[8]=q[8];return A}X.transpose=K;function w(A,q){const nn=q[0],xn=q[1],zn=q[2],Sn=q[3],jn=q[4],j=q[5],H=q[6],en=q[7],Q=q[8],on=Q*jn-j*en,_n=-Q*Sn+j*H,un=en*Sn-jn*H;let An=nn*on+xn*_n+zn*un;return An?(An=1/An,A[0]=on*An,A[1]=(-Q*xn+zn*en)*An,A[2]=(j*xn-zn*jn)*An,A[3]=_n*An,A[4]=(Q*nn-zn*H)*An,A[5]=(-j*nn+zn*Sn)*An,A[6]=un*An,A[7]=(-en*nn+xn*H)*An,A[8]=(jn*nn-xn*Sn)*An,A):(console.warn("non-invertible matrix.",q),A)}X.invert=w;function W(A,q){return A===q?(A[3]=q[1],A[6]=q[2],A[7]=q[5]):(A[0]=q[0],A[1]=q[1],A[2]=q[2],A[3]=q[1],A[4]=q[4],A[5]=q[5],A[6]=q[2],A[7]=q[5],A[8]=q[8]),A}X.symmtricFromUpper=W;function F(A,q){return A===q?(A[1]=q[3],A[2]=q[6],A[5]=q[7]):(A[0]=q[0],A[1]=q[3],A[2]=q[6],A[3]=q[3],A[4]=q[4],A[5]=q[7],A[6]=q[6],A[7]=q[7],A[8]=q[8]),A}X.symmtricFromLower=F;function E(A){const q=A[0],nn=A[1],xn=A[2],zn=A[3],Sn=A[4],jn=A[5],j=A[6],H=A[7],en=A[8],Q=en*Sn-jn*H,on=-en*zn+jn*j,_n=H*zn-Sn*j;return q*Q+nn*on+xn*_n}X.determinant=E;function f(A){return A[0]+A[4]+A[8]}X.trace=f;function s(A,q,nn){return A[0]=q[0]-nn[0],A[1]=q[1]-nn[1],A[2]=q[2]-nn[2],A[3]=q[3]-nn[3],A[4]=q[4]-nn[4],A[5]=q[5]-nn[5],A[6]=q[6]-nn[6],A[7]=q[7]-nn[7],A[8]=q[8]-nn[8],A}X.sub=s;function i(A,q,nn){return A[0]=q[0]+nn[0],A[1]=q[1]+nn[1],A[2]=q[2]+nn[2],A[3]=q[3]+nn[3],A[4]=q[4]+nn[4],A[5]=q[5]+nn[5],A[6]=q[6]+nn[6],A[7]=q[7]+nn[7],A[8]=q[8]+nn[8],A}X.add=i;function d(A,q,nn){const xn=q[0],zn=q[1],Sn=q[2],jn=q[3],j=q[4],H=q[5],en=q[6],Q=q[7],on=q[8],_n=nn[0],un=nn[1],An=nn[2],vn=nn[3],Un=nn[4],$n=nn[5],qn=nn[6],kn=nn[7],Hn=nn[8];return A[0]=_n*xn+un*jn+An*en,A[1]=_n*zn+un*j+An*Q,A[2]=_n*Sn+un*H+An*on,A[3]=vn*xn+Un*jn+$n*en,A[4]=vn*zn+Un*j+$n*Q,A[5]=vn*Sn+Un*H+$n*on,A[6]=qn*xn+kn*jn+Hn*en,A[7]=qn*zn+kn*j+Hn*Q,A[8]=qn*Sn+kn*H+Hn*on,A}X.mul=d;function u(A,q,nn){return A[0]=q[0]-nn,A[1]=q[1]-nn,A[2]=q[2]-nn,A[3]=q[3]-nn,A[4]=q[4]-nn,A[5]=q[5]-nn,A[6]=q[6]-nn,A[7]=q[7]-nn,A[8]=q[8]-nn,A}X.subScalar=u;function l(A,q,nn){return A[0]=q[0]+nn,A[1]=q[1]+nn,A[2]=q[2]+nn,A[3]=q[3]+nn,A[4]=q[4]+nn,A[5]=q[5]+nn,A[6]=q[6]+nn,A[7]=q[7]+nn,A[8]=q[8]+nn,A}X.addScalar=l;function p(A,q,nn){return A[0]=q[0]*nn,A[1]=q[1]*nn,A[2]=q[2]*nn,A[3]=q[3]*nn,A[4]=q[4]*nn,A[5]=q[5]*nn,A[6]=q[6]*nn,A[7]=q[7]*nn,A[8]=q[8]*nn,A}X.mulScalar=p;const m=Math.PI/3,g=D();function k(A,q){const nn=q[1]*q[1]+q[2]*q[2]+q[5]*q[5];if(nn===0)A[0]=q[0],A[1]=q[4],A[2]=q[8];else{const xn=f(q)/3,zn=q[0]-xn,Sn=q[4]-xn,jn=q[8]-xn,j=zn*zn+Sn*Sn+jn*jn+2*nn,H=Math.sqrt(j/6);p(g,X.Identity,xn),s(g,q,g),p(g,g,1/H);const en=E(g)/2,Q=en<=-1?m:en>=1?0:Math.acos(en)/3;A[0]=xn+2*H*Math.cos(Q),A[2]=xn+2*H*Math.cos(Q+2*m),A[1]=3*xn-A[0]-A[2]}return A}X.symmetricEigenvalues=k;const J=[.1,0,0],ln=[.1,0,0],cn=[.1,0,0],dn=[.1,0,0],Pn=[.1,0,0],Cn=[.1,0,0];function yn(A,q,nn){x.e.set(J,q[0]-nn,q[1],q[2]),x.e.set(ln,q[1],q[4]-nn,q[5]),x.e.set(cn,q[2],q[5],q[8]-nn),x.e.cross(dn,J,ln),x.e.cross(Pn,J,cn),x.e.cross(Cn,ln,cn);const xn=x.e.dot(dn,dn),zn=x.e.dot(Pn,Pn),Sn=x.e.dot(Cn,Cn);let jn=xn,j=0;return zn>jn&&(jn=zn,j=1),Sn>jn&&(j=2),j===0?x.e.scale(A,dn,1/Math.sqrt(xn)):j===1?x.e.scale(A,Pn,1/Math.sqrt(zn)):x.e.scale(A,Cn,1/Math.sqrt(Sn)),A}X.eigenvector=yn;function fn(A,q){return z(A,q),w(A,A),K(A,A),A}X.directionTransform=fn,X.Identity=$();function On(A,q){return A[0]*q[0]+A[1]*q[1]+A[2]*q[2]+A[3]*q[3]+A[4]*q[4]+A[5]*q[5]+A[6]*q[6]+A[7]*q[7]+A[8]*q[8]}X.innerProduct=On;function En(A,q){const nn=q[0],xn=q[1],zn=q[2],Sn=q[4],jn=q[5],j=q[6],H=q[8],en=q[9],Q=q[10];return A[0]=jn*Q-j*en,A[1]=j*H-Sn*Q,A[2]=Sn*en-jn*H,A[3]=en*zn-Q*xn,A[4]=Q*nn-H*zn,A[5]=H*xn-en*nn,A[6]=xn*j-zn*jn,A[7]=zn*Sn-nn*j,A[8]=nn*jn-xn*Sn,A}X.adjointFromMat4=En})(B||(B={}))}),77752:((Xn,Tn,Y)=>{Y.d(Tn,{O:()=>C.O});var C=Y(87312)}),84009:((Xn,Tn,Y)=>{Y.d(Tn,{d:()=>x});var C=Y(6232),R=Y(87312),x;(function(I){I.DefaultOptions={vertexTest:()=>!0,edgeTest:()=>!0,pathCutoff:1,maxTimeMs:400,maxIterations:1e7,minMatchedVertices:1,maxCliques:64};function T(L,z,_={},h){const a={...I.DefaultOptions,..._},O=X(L,z,a);if(O.n===0)return[];const c=new D(a.maxCliques),r=$(O,a,c);return h&&(h.truncated=r),c.bestSize<a.minMatchedVertices?[]:c.cliques.map(t=>M(O,t))}I.find=T})(x||(x={}));class B{constructor(T){this.nbits=T,this.free=[]}acquire(){const T=this.free.pop();return T!==void 0?T:new C.q(this.nbits)}acquireCopy(T){const L=this.acquire();return L.words.set(T.words),L}release(T){this.free.push(T)}}function X(I,T,L){const z=I.vertexCount,_=T.vertexCount,h=[],a=[];for(let P=0;P<z;P++)for(let Z=0;Z<_;Z++)L.vertexTest(P,Z)&&(h.push(P),a.push(Z));const O=h.length,c=Int32Array.from(h),r=Int32Array.from(a),t=new Array(O),e=new Array(O);for(let P=0;P<O;P++)t[P]=new C.q(O),e[P]=new C.q(O);const b=L.pathCutoff>0,S=b?R.O.graphShortestPaths(I):void 0,v=b?R.O.graphShortestPaths(T):void 0;for(let P=0;P<O;P++){const Z=c[P],K=r[P];for(let w=P+1;w<O;w++){const W=c[w],F=r[w];if(Z===W||K===F)continue;const E=I.getDirectedEdgeIndex(Z,W),f=T.getDirectedEdgeIndex(K,F),s=E>=0,i=f>=0;let d=!1;s&&i&&(d=L.edgeTest(E,f));let u=!1;if(!d&&b&&!s&&!i){const l=S[Z][W],p=v[K][F];l>=0&&p>=0&&Math.abs(l-p)<=L.pathCutoff&&(u=!0)}(d||u)&&(t[P].set(w),t[w].set(P),d&&(e[P].set(w),e[w].set(P)))}}return{n:O,pairA:c,pairB:r,adj:t,cadj:e}}class D{constructor(T){this.bestSize=0,this.cliques=[],this.cap=Math.max(1,T)}offer(T){const L=T.length;if(!(L<this.bestSize)){if(L>this.bestSize){this.bestSize=L,this.cliques=[T];return}this.cliques.length<this.cap&&this.cliques.push(T)}}}function $(I,T,L){const z=I.n;if(z===0)return!1;const _=Math.max(1,T.minMatchedVertices),h=I.adj,a=I.cadj,O=new Array(z);for(let K=0;K<z;K++){const w=h[K].clone();w.andNot(a[K]),O[K]=w}const c=C.q.full(z),r=new C.q(z),t=new B(z),e=Date.now()+T.maxTimeMs,b=T.maxIterations;let S=0,v=!1;const P=()=>v?!0:b>0&&S>b||Date.now()>e?(v=!0,!0):!1,Z=(K,w,W,F,E)=>{if(P())return;if(S++,w.isEmpty()&&F.isEmpty()){const s=K.cardinality();if(s>=_){const i=new Array(s);let d=0;for(let u=K.nextSetBit(0);u>=0;u=K.nextSetBit(u+1))i[d++]=u;L.offer(i)}return}const f=t.acquireCopy(w);for(let s=f.nextSetBit(0);s>=0;s=f.nextSetBit(s+1)){w.clear(s);const i=O[s],d=a[s],u=h[s],l=t.acquireCopy(K);l.set(s);const p=t.acquireCopy(W);p.and(i);const m=t.acquireCopy(E);m.and(i);const g=t.acquireCopy(w);g.and(u);const k=t.acquireCopy(F);k.and(u);const J=t.acquireCopy(W);if(J.and(d),g.or(J),J.words.set(E.words),J.and(d),k.or(J),t.release(J),Z(l,g,p,k,m),t.release(k),t.release(g),t.release(m),t.release(p),t.release(l),F.set(s),P())break}t.release(f)};for(let K=0;K<z;K++){const w=O[K],W=a[K],F=t.acquire();F.zero(),F.set(K);const E=t.acquireCopy(c);E.andNot(r),E.and(w);const f=t.acquireCopy(c);f.andNot(r),f.and(W);const s=t.acquireCopy(w);s.and(r);const i=t.acquireCopy(W);if(i.and(r),Z(F,f,E,i,s),t.release(i),t.release(s),t.release(f),t.release(E),t.release(F),r.set(K),P())break}return v}function M(I,T){const L=T.map(z=>[I.pairA[z],I.pairB[z]]);return L.sort((z,_)=>z[0]-_[0]),L}}),84506:((Xn,Tn,Y)=>{Y.d(Tn,{Q:()=>M});var C=Y(64748),R=Y(15029),x=Y(32906),B=Y(29438),X=Y(57770),D=Y(10508),$=Y(31995);async function M(I,T,L,z,_){const{resolution:h,radiusOffset:a,smoothness:O}=_,c=1/h,{indices:r,x:t,y:e,z:b,id:S}=T,v=R.C.size(r),P=new Float32Array(v);let Z=0;for(let A=0;A<v;++A){const q=z(R.C.getAt(r,A))+a;Z<q&&(Z=q),P[A]=q}const K=Z*2+h,w=B.D.expand((0,B.D)(),L,X.e.create(K,K,K)),W=w.min,F=B.D.scale((0,B.D)(),w,c),E=B.D.size((0,X.e)(),F);X.e.ceil(E,E);const f=D.q.Space(E,[0,1,2],Float32Array),s=f.create(),i=D.q.create(f,s),d=f.create();d.fill(-1);const u=D.q.create(f,d),[l,p,m]=E,g=m,k=p,J=g*k,ln=(0,C.o)(E[0],W[0],h),cn=(0,C.o)(E[1],W[1],h),dn=(0,C.o)(E[2],W[2],h),Pn=f.create(),Cn=O,yn=Math.ceil(1e5/(Math.pow(Math.pow(Z,3),3)*c));function fn(A,q){for(let nn=A;nn<q;++nn){const xn=R.C.getAt(r,nn),zn=t[xn],Sn=e[xn],jn=b[xn],j=P[nn],en=1/(j*j),Q=j*2,on=Q*Q,_n=Math.ceil(Q*c),un=Math.floor(c*(zn-W[0])),An=Math.floor(c*(Sn-W[1])),vn=Math.floor(c*(jn-W[2])),Un=Math.max(0,un-_n),$n=Math.max(0,An-_n),qn=Math.max(0,vn-_n),kn=Math.min(l,un+_n+2),Hn=Math.min(p,An+_n+2),n=Math.min(m,vn+_n+2);for(let o=Un;o<kn;++o){const G=ln[o]-zn,V=o*J;for(let tn=$n;tn<Hn;++tn){const rn=cn[tn]-Sn,sn=G*G+rn*rn,hn=tn*g+V;for(let mn=qn;mn<n;++mn){const Mn=dn[mn]-jn,gn=sn+Mn*Mn;if(gn<=on){const pn=(0,x.RL)(-Cn*(gn*en)),Dn=mn+hn;s[Dn]+=pn,pn>Pn[Dn]&&(Pn[Dn]=pn,d[Dn]=S?S[nn]:nn)}}}}}}async function On(){for(let A=0;A<v;A+=yn)fn(A,Math.min(A+yn,v)),I.shouldUpdate&&await I.update({message:"filling density grid",current:A,max:v})}await On();const En=$.$.identity();return $.$.fromScaling(En,X.e.create(h,h,h)),$.$.setTranslation(En,w.min),{field:i,idField:u,transform:En,radiusFactor:1,resolution:h,maxRadius:Z}}}),84524:((Xn,Tn,Y)=>{Y.d(Tn,{Z:()=>T});var C=Y(57770),R=Y(3190),x=Y(23060),B=Y(29438),X=Y(95026);const D=C.e.dot,$=C.e.copy,M=C.e.scaleAndSub,I=C.e.scaleAndAdd;class T{computeExtrema(t,e){const b=D(this.dir[t],e);b<this.minDist[t]&&(this.minDist[t]=b,$(this.extrema[t*2],e)),b>this.maxDist[t]&&(this.maxDist[t]=b,$(this.extrema[t*2+1],e))}computeSphereExtrema(t,e,b){const S=this.dir[t],v=D(S,e);v-b<this.minDist[t]&&(this.minDist[t]=v-b,M(this.extrema[t*2],e,S,b)),v+b>this.maxDist[t]&&(this.maxDist[t]=v+b,I(this.extrema[t*2+1],e,S,b))}includeSphere(t){if(x.f.hasExtrema(t)&&t.extrema.length>1)for(const e of t.extrema)this.includePosition(e);else this.includePositionRadius(t.center,t.radius)}includePosition(t){for(let e=0;e<this.dirLength;++e)this.computeExtrema(e,t)}includePositionRadius(t,e){for(let b=0;b<this.dirLength;++b)this.computeSphereExtrema(b,t,e)}finishedIncludeStep(){this.dirLength<49&&this.refineExtrema();for(let t=0;t<this.extrema.length;t++)this.centroidHelper.includeStep(this.extrema[t]);this.centroidHelper.finishedIncludeStep()}refineExtrema(){const t=L("98"),e=[],b=[],S=[];for(let v=0,P=t.length;v<P;++v){e[v]=1/0,b[v]=-1/0,S[v*2]=(0,C.e)(),S[v*2+1]=(0,C.e)();const Z=t[v];for(let K=0,w=this.extrema.length;K<w;++K){const W=this.extrema[K],F=D(Z,W);F<e[v]&&(e[v]=F,$(S[v*2],W)),F>b[v]&&(b[v]=F,$(S[v*2+1],W))}}this.extrema=S}radiusSphere(t){if(x.f.hasExtrema(t)&&t.extrema.length>1)for(const e of t.extrema)this.radiusPosition(e);else this.radiusPositionRadius(t.center,t.radius)}radiusPosition(t){this.centroidHelper.radiusStep(t)}radiusPositionRadius(t,e){this.centroidHelper.radiusSphereStep(t,e)}getSphere(t){return x.f.setExtrema(this.centroidHelper.getSphere(t),this.extrema.slice())}getBox(t){return B.D.fromVec3Array(t||(0,B.D)(),this.extrema)}reset(){this.extrema.length=this.dirLength*2;for(let t=0;t<this.dirLength;++t)this.minDist[t]=1/0,this.maxDist[t]=-1/0,this.extrema[t*2]=(0,C.e)(),this.extrema[t*2+1]=(0,C.e)();this.centroidHelper.reset()}constructor(t){this.minDist=[],this.maxDist=[],this.extrema=[],this.centroidHelper=new R.p,this.dir=L(t),this.dirLength=this.dir.length,this.reset()}}const L=(0,X.E)(r=>{let t;switch(r){case"6":t=[...z];break;case"14":t=[...z,..._];break;case"26":t=[...z,..._,...h];break;case"98":t=[...z,..._,...h,...a,...O,...c];break}return t.map(e=>{const b=C.e.create(e[0],e[1],e[2]);return C.e.normalize(b,b)})}),z=[[1,0,0],[0,1,0],[0,0,1]],_=[[1,1,1],[-1,1,1],[-1,-1,1],[1,-1,1]],h=[[1,1,0],[1,-1,0],[1,0,1],[1,0,-1],[0,1,1],[0,1,-1]],a=[[0,1,2],[0,2,1],[1,0,2],[2,0,1],[1,2,0],[2,1,0],[0,1,-2],[0,2,-1],[1,0,-2],[2,0,-1],[1,-2,0],[2,-1,0]],O=[[1,1,2],[2,1,1],[1,2,1],[1,-1,2],[1,1,-2],[1,-1,-2],[2,-1,1],[2,1,-1],[2,-1,-1],[1,-2,1],[1,2,-1],[1,-2,-1]],c=[[2,2,1],[1,2,2],[2,1,2],[2,-2,1],[2,2,-1],[2,-2,-1],[1,-2,2],[1,2,-2],[1,-2,-2],[2,-1,2],[2,1,-2],[2,-1,-2]]}),87312:((Xn,Tn,Y)=>{Y.d(Tn,{O:()=>x});var C=Y(68947),R=Y(42478),x;(function(X){function D(c,r){if(c===r)return!0;if(c.vertexCount!==r.vertexCount||c.edgeCount!==r.edgeCount)return!1;const{a:t,b:e,offset:b}=c,{a:S,b:v,offset:P}=r;for(let Z=0,K=c.a.length;Z<K;Z++)if(t[Z]!==S[Z])return!1;for(let Z=0,K=c.b.length;Z<K;Z++)if(e[Z]!==v[Z])return!1;for(let Z=0,K=c.offset.length;Z<K;Z++)if(b[Z]!==P[Z])return!1;for(const Z of Object.keys(c.edgeProps)){const K=c.edgeProps[Z],w=r.edgeProps[Z];if(!w)return!1;for(let W=0,F=K.length;W<F;W++)if(K[W]!==w[W])return!1}return!0}X.areEqual=D;class ${getEdgeIndex(r,t){let e,b;r<t?(e=r,b=t):(e=t,b=r);for(let S=this.offset[e],v=this.offset[e+1];S<v;S++)if(this.b[S]===b)return S;return-1}getDirectedEdgeIndex(r,t){for(let e=this.offset[r],b=this.offset[r+1];e<b;e++)if(this.b[e]===t)return e;return-1}getVertexEdgeCount(r){return this.offset[r+1]-this.offset[r]}constructor(r,t,e,b,S,v){this.offset=r,this.a=t,this.b=e,this.edgeCount=b,this.props=v,this.vertexCount=r.length-1,this.edgeProps=S||{}}}function M(c,r,t,e,b,S){return new $(c,r,t,e,b,S)}X.create=M;class I{createGraph(r,t){return M(this.offsets,this.a,this.b,this.edgeCount,r,t)}addNextEdge(){const r=this.xs[this.current],t=this.ys[this.current],e=this.offsets[r]+this.bucketFill[r];this.a[e]=r,this.b[e]=t,this.bucketFill[r]++;const b=this.offsets[t]+this.bucketFill[t];this.a[b]=t,this.b[b]=r,this.bucketFill[t]++,this.current++,this.curA=e,this.curB=b}addAllEdges(){for(let r=0;r<this.edgeCount;r++)this.addNextEdge()}assignProperty(r,t){r[this.curA]=t,r[this.curB]=t}assignDirectedProperty(r,t,e,b){r[this.curA]=t,r[this.curB]=b,e[this.curB]=t,e[this.curA]=b}constructor(r,t,e){this.vertexCount=r,this.xs=t,this.ys=e,this.current=0,this.curA=0,this.curB=0,this.edgeCount=t.length,this.offsets=new Int32Array(this.vertexCount+1),this.bucketFill=new Int32Array(this.vertexCount);const b=new Int32Array(this.vertexCount);for(let v=0,P=this.xs.length;v<P;v++)b[this.xs[v]]++;for(let v=0,P=this.ys.length;v<P;v++)b[this.ys[v]]++;let S=0;for(let v=0;v<this.vertexCount;v++)this.offsets[v]=S,S+=b[v];this.offsets[this.vertexCount]=S,this.slotCount=S,this.a=new Int32Array(S),this.b=new Int32Array(S)}}X.EdgeBuilder=I;class T{createGraph(r,t){return M(this.offsets,this.a,this.b,this.edgeCount,r,t)}addNextEdge(){const r=this.xs[this.current],t=this.ys[this.current],e=this.offsets[r]+this.bucketFill[r];this.a[e]=r,this.b[e]=t,this.bucketFill[r]++,this.current++,this.curA=e}addAllEdges(){for(let r=0;r<this.edgeCount;r++)this.addNextEdge()}assignProperty(r,t){r[this.curA]=t}constructor(r,t,e){this.vertexCount=r,this.xs=t,this.ys=e,this.current=0,this.curA=0,this.edgeCount=t.length,this.offsets=new Int32Array(this.vertexCount+1),this.bucketFill=new Int32Array(this.vertexCount);const b=new Int32Array(this.vertexCount);for(let v=0,P=this.xs.length;v<P;v++)b[this.xs[v]]++;let S=0;for(let v=0;v<this.vertexCount;v++)this.offsets[v]=S,S+=b[v];this.offsets[this.vertexCount]=S,this.slotCount=S,this.a=new Int32Array(S),this.b=new Int32Array(S)}}X.DirectedEdgeBuilder=T;class L{addEdge(r,t){let e=r,b=t;r>t&&(e=t,b=r);const S=(0,C.m1)(e,b);return this.included.has(S)?!1:(this.included.add(S),this.xs[this.xs.length]=e,this.ys[this.ys.length]=b,!0)}getGraph(){return z(this.vertexCount,this.xs,this.ys)}getEdgeBuiler(){return new I(this.vertexCount,this.xs,this.ys)}constructor(r){this.vertexCount=r,this.xs=[],this.ys=[],this.included=new Set}}X.UniqueEdgeBuilder=L;function z(c,r,t){const e=new X.EdgeBuilder(c,r,t);return e.addAllEdges(),e.createGraph({})}X.fromVertexPairs=z;function _(c,r,t){const{b:e,offset:b,vertexCount:S,edgeProps:v}=c,P=new Int32Array(S);for(let i=0,d=r.length;i<d;i++)P[r[i]]=i+1;let Z=0;for(let i=0;i<S;i++)if(P[i]!==0)for(let d=b[i],u=b[i+1];d<u;d++)e[d]>i&&P[e[d]]!==0&&Z++;const K=new Int32Array(r.length+1),w=new Int32Array(2*Z),W=new Int32Array(2*Z),F=new Int32Array(2*Z);let E=0,f=0;for(let i=0;i<S;i++){if(P[i]===0)continue;const d=P[i]-1;for(let u=b[i],l=b[i+1];u<l;u++){const p=P[e[u]];p!==0&&(W[E]=d,F[E]=p-1,w[E]=u,E++)}K[++f]=E}const s={};for(const i of Object.keys(v))s[i]=(0,C.qI)(v[i],w);return M(K,W,F,Z,s,t)}X.induceByVertices=_;function h(c){const r=c.vertexCount;if(r===0)return{componentCount:0,componentIndex:new Int32Array(0)};if(c.edgeCount===0){const Z=new Int32Array(r);for(let K=0,w=r;K<w;K++)Z[K]=K;return{componentCount:r,componentIndex:Z}}const t=new Int32Array(r);for(let Z=0,K=r;Z<K;Z++)t[Z]=-1;let e=0;t[0]=e;const{offset:b,b:S}=c,v=[0],P=(0,R.YB)(r);for(P.remove(0);v.length>0;){const Z=v.pop(),K=t[Z];for(let w=b[Z],W=b[Z+1];w<W;w++){const F=S[w];P.has(F)&&(P.remove(F),v.push(F),t[F]=K)}v.length===0&&P.head>=0&&(v.push(P.head),t[P.head]=++e,P.remove(P.head))}return{componentCount:r,componentIndex:t}}X.connectedComponents=h;function a(c,r,t,e){if(R.X9.areIntersecting(r,t))return!0;if(e<1)return!1;const b=new Set;for(let S=0,v=r.length;S<v;++S)b.add(r[S]);return B(c,r,t,e,b)}X.areVertexSetsConnected=a;function O(c){const r=c.vertexCount,{offset:t,b:e}=c,b=new Array(r),S=new Int32Array(r);for(let v=0;v<r;v++){const P=new Int32Array(r).fill(-1);let Z=0,K=0;for(S[K++]=v,P[v]=0;Z<K;){const w=S[Z++],W=P[w];for(let F=t[w],E=t[w+1];F<E;F++){const f=e[F];P[f]<0&&(P[f]=W+1,S[K++]=f)}}b[v]=P}return b}X.graphShortestPaths=O})(x||(x={}));function B(X,D,$,M,I){const{b:T,offset:L}=X,z=[];for(let _=0,h=D.length;_<h;++_){const a=D[_];for(let O=L[a],c=L[a+1];O<c;++O){const r=T[O];if(!I.has(r)){if(R.X9.has($,r))return!0;I.add(r),z[z.length]=r}}}return M>1?B(X,z,$,M-1,I):!1}}),96985:((Xn,Tn,Y)=>{Y.d(Tn,{zF:()=>_,zs:()=>L});var C=Y(1209),R=Y(15029),x=Y(64748),B=Y(24711),X=Y(29438),D=Y(57770),$=Y(10508),M=Y(31995);function I(h,a){return h[0]=h[1]=h[2]=1,a[0]!==0?h[0]=(a[1]+a[2])/-a[0]:a[1]!==0?h[1]=(a[0]+a[2])/-a[1]:a[2]!==0&&(h[2]=(a[0]+a[1])/-a[2]),h}function T(h){let a=0;const O=2*Math.PI/h,c=new Float32Array(h),r=new Float32Array(h);for(let t=0;t<h;t++)c[t]=Math.cos(a),r[t]=Math.sin(a),a+=O;return{cosTable:c,sinTable:r}}const L={probeRadius:C.t.Numeric(1.4,{min:0,max:10,step:.1},{description:"Radius of the probe tracing the molecular surface."}),resolution:C.t.Numeric(.5,{min:.01,max:20,step:.01},{description:"Grid resolution/cell spacing."}),probePositions:C.t.Numeric(36,{min:12,max:90,step:1},{description:"Number of positions tested for probe target intersection."})},z=C.t.getDefaultValues(L);async function _(h,a,O,c,r,t){let e=-1;function b(o,G,V,tn,rn){if(e!==-1){const sn=e;if(sn!==tn&&sn!==rn&&S(sn,o,G,V))return sn;e=-1}for(let sn=0,hn=k.count;sn<hn;++sn){const mn=R.C.getAt(J,k.indices[sn]);if(mn!==tn&&mn!==rn&&S(mn,o,G,V))return e=mn,mn}return-1}function S(o,G,V,tn){const rn=Cn[o],sn=ln[o]-G,hn=cn[o]-V,mn=dn[o]-tn;return sn*sn+hn*hn+mn*mn<rn*rn}function v(o,G){for(let V=o;V<G;++V){const tn=R.C.getAt(J,V),rn=ln[tn],sn=cn[tn],hn=dn[tn],mn=Cn[tn],Mn=mn*mn,gn=p>0;g.find(rn,sn,hn,mn);const pn=Math.ceil(mn*u)+p,Dn=Math.floor(u*(rn-En)),Bn=Math.floor(u*(sn-A)),Rn=Math.floor(u*(hn-q)),Fn=Math.max(0,Dn-pn),Kn=Math.max(0,Bn-pn),Gn=Math.max(0,Rn-pn),Jn=Math.min(zn,Dn+pn+2),Nn=Math.min(Sn,Bn+pn+2),Zn=Math.min(jn,Rn+pn+2);for(let Wn=Fn;Wn<Jn;++Wn){const Ln=vn[Wn]-rn,Qn=Wn*en;for(let y=Kn;y<Nn;++y){const U=Un[y]-sn,N=Ln*Ln+U*U,an=y*j+Qn;for(let bn=Gn;bn<Zn;++bn){const In=$n[bn]-hn,wn=N+In*In;if(gn||wn<Mn){const Yn=bn+an,Vn=Math.sqrt(wn),nt=mn/Vn,tt=Ln*nt+rn,et=U*nt+sn,rt=In*nt+hn,st=b(tt,et,rt,tn,-1);if(wn<Mn){if(un[Yn]<0&&(un[Yn]*=-1),st===-1){const it=mn-Vn;it<un[Yn]&&(un[Yn]=it,An[Yn]=Pn[V])}}else if(gn&&st===-1){const it=mn-Vn;it>un[Yn]&&(un[Yn]=it)}}}}}}}async function P(){for(let o=0;o<yn;o+=qn)v(o,Math.min(o+qn,yn)),h.shouldUpdate&&await h.update({message:"projecting points",current:o,max:yn})}const Z=(0,D.e)(),K=(0,D.e)(),w=(0,D.e)(),W=(0,D.e)();function F(o,G){const V=Cn[o],tn=Cn[G],rn=Z[0]=ln[G]-ln[o],sn=Z[1]=cn[G]-cn[o],hn=Z[2]=dn[G]-dn[o],mn=rn*rn+sn*sn+hn*hn,Mn=Math.sqrt(mn),gn=(V*V+Mn*Mn-tn*tn)/(2*V*Mn),pn=V*gn;D.e.normalize(Z,Z),I(w,Z),D.e.normalize(w,w),D.e.cross(W,Z,w),D.e.normalize(W,W);const Dn=Math.sqrt(V*V-pn*pn);D.e.scale(w,w,Dn),D.e.scale(W,W,Dn),D.e.scale(Z,Z,pn),K[0]=Z[0]+ln[o],K[1]=Z[1]+cn[o],K[2]=Z[2]+dn[o],e=-1;for(let Bn=0;Bn<d;++Bn){const Rn=Q[Bn],Fn=on[Bn],Kn=K[0]+Rn*w[0]+Fn*W[0],Gn=K[1]+Rn*w[1]+Fn*W[1],Jn=K[2]+Rn*w[2]+Fn*W[2];if(b(Kn,Gn,Jn,o,G)===-1){const Nn=Math.floor(u*(Kn-En)),Zn=Math.floor(u*(Gn-A)),Wn=Math.floor(u*(Jn-q)),Ln=Math.max(0,Nn-l),Qn=Math.max(0,Zn-l),y=Math.max(0,Wn-l),U=Math.min(zn,Nn+l+2),N=Math.min(Sn,Zn+l+2),an=Math.min(jn,Wn+l+2);for(let bn=Ln;bn<U;++bn){const In=Kn-vn[bn],wn=bn*en;for(let Yn=Qn;Yn<N;++Yn){const Vn=Gn-Un[Yn],nt=In*In+Vn*Vn,tt=Yn*j+wn;for(let et=y;et<an;++et){const rt=Jn-$n[et],st=nt+rt*rt,it=et+tt,ct=un[it];if(ct>0&&st<ct*ct){un[it]=Math.sqrt(st);const ot=In*Z[0]+Vn*Z[1]+rt*Z[2];An[it]=Pn[R.C.indexOf(J,ot<0?G:o)]}}}}}}}function E(o,G){for(let V=o;V<G;++V){const tn=R.C.getAt(J,V);g.find(ln[tn],cn[tn],dn[tn],Cn[tn]);for(let rn=0,sn=k.count;rn<sn;++rn){const hn=R.C.getAt(J,k.indices[rn]);tn<hn&&F(tn,hn)}}}async function f(){for(let o=0;o<yn;o+=qn)E(o,Math.min(o+qn,yn)),h.shouldUpdate&&await h.update({message:"projecting torii",current:o,max:yn})}const{resolution:s,probeRadius:i,probePositions:d}=t,u=1/s,l=2+Math.floor(i*u),p=i<s*2?1:0,m=D.e.create(c,c,c);D.e.scale(m,m,2);const g=(0,B.E)(a,O,m),k=g.result;r===null&&(r=g.boundary.box);const{indices:J,x:ln,y:cn,z:dn,id:Pn,radius:Cn}=a,yn=R.C.size(J),fn=c+s,On=X.D.expand((0,X.D)(),r,D.e.create(fn,fn,fn)),[En,A,q]=On.min,nn=X.D.scale((0,X.D)(),On,u),xn=X.D.size((0,D.e)(),nn);D.e.ceil(xn,xn);const[zn,Sn,jn]=xn,j=jn,H=Sn,en=j*H,{cosTable:Q,sinTable:on}=T(d),_n=$.q.Space(xn,[0,1,2],Float32Array),un=_n.create(),An=_n.create();un.fill(-1001),An.fill(-1);const vn=(0,x.o)(zn,En,s),Un=(0,x.o)(Sn,A,s),$n=(0,x.o)(jn,q,s),qn=Math.ceil(1e5/(Math.pow(Math.pow(c,3),3)*u));await P(),await f();const kn=$.q.create(_n,un),Hn=$.q.create(_n,An),n=M.$.identity();return M.$.fromScaling(n,D.e.create(s,s,s)),M.$.setTranslation(n,On.min),{field:kn,idField:Hn,transform:n,resolution:s,maxRadius:c}}}),97094:((Xn,Tn,Y)=>{Y.d(Tn,{Nt:()=>t,fV:()=>r});var C=Y(72562),R=Y(42478),x=Y(35427),B=Y(78589),X=Y(93681),D=Y(14299),$=Y(30229),M=Y(25715),I=Y(81555),T=Y(53196),L=Y(24775),z=Y(23513);const _={drawCount:(0,I.Xb)("number"),instanceCount:(0,I.Xb)("number"),aRadius:(0,I.Yz)("float32",1,0),aPosition:(0,I.Yz)("float32",3,0),aGroup:(0,I.Yz)("float32",1,0),uCurrentSlice:(0,I.w5)("f"),uCurrentX:(0,I.w5)("f"),uCurrentY:(0,I.w5)("f"),uBboxMin:(0,I.w5)("v3","material"),uBboxSize:(0,I.w5)("v3","material"),uGridDim:(0,I.w5)("v3","material"),uGridTexDim:(0,I.w5)("v3","material"),uGridTexScale:(0,I.w5)("v2","material"),uAlpha:(0,I.w5)("f","material"),uResolution:(0,I.w5)("f","material"),uRadiusFactorInv:(0,I.w5)("f","material"),tMinDistanceTex:(0,I.$G)("texture","rgba","float","nearest","material"),dGridTexType:(0,I.$F)("string",["2d","3d"]),dCalcType:(0,I.$F)("string",["density","minDistance","groupId"])},h="gaussian-density";function a(d){return d.namedFramebuffers[h]||(d.namedFramebuffers[h]=d.resources.framebuffer()),d.namedFramebuffers[h]}function O(d,u,l,p,m,g){const k=`${h}-${d}`;return u.namedTextures[k]||(u.namedTextures[k]=u.resources.texture(l,p,m,g)),u.namedTextures[k]}function c(d,u,l,p,m){const g=O("tmp",m,"image-uint8","rgba","ubyte","linear"),{scale:k,bbox:J,texture:ln,gridDim:cn,gridTexDim:dn,radiusFactor:Pn,resolution:Cn,maxRadius:yn}=v(m,d,u,l,!1,p,g),{field:fn,idField:On}=i(m,ln,cn,dn);return{field:fn,idField:On,transform:S(k,J),radiusFactor:Pn,resolution:Cn,maxRadius:yn}}function r(d,u,l,p,m,g){return d.isWebGL2?e(d,u,l,p,m,g):t(d,u,l,p,!1,m,g)}function t(d,u,l,p,m,g,k){z.g$&&d.timer.mark("GaussianDensityTexture2d");const J=v(d,u,l,p,m,g,k);return z.g$&&d.timer.markEnd("GaussianDensityTexture2d"),b(J)}function e(d,u,l,p,m,g){z.g$&&d.timer.mark("GaussianDensityTexture3d");const k=P(d,u,l,p,m,g);return z.g$&&d.timer.markEnd("GaussianDensityTexture3d"),b(k)}function b({texture:d,scale:u,bbox:l,gridDim:p,gridTexDim:m,gridDataDim:g,gridTexScale:k,radiusFactor:J,resolution:ln,maxRadius:cn}){return{transform:S(u,l),texture:d,bbox:l,gridDim:p,gridTexDim:m,gridDataDim:g,gridTexScale:k,radiusFactor:J,resolution:ln,maxRadius:cn}}function S(d,u){const l=x.$I.identity();return x.$I.fromScaling(l,d),x.$I.setTranslation(l,u.min),l}function v(d,u,l,p,m,g,k){const{gl:J,resources:ln,state:cn,extensions:{colorBufferFloat:dn,textureFloat:Pn,colorBufferHalfFloat:Cn,textureHalfFloat:yn,blendMinMax:fn}}=d,{smoothness:On,resolution:En}=g,{drawCount:A,positions:q,radii:nn,groups:xn,scale:zn,expandedBox:Sn,dim:jn,maxRadius:j}=Z(u,l,p,g),[H,en,Q]=jn,{texDimX:on,texDimY:_n,texCols:un,powerOfTwoSize:An}=s(jn),vn=x.eB.create(on,_n,0),Un=x.ZY.create(on/An,_n/An),$n=j*2,qn=m?An:on,kn=m?An:_n,Hn=O("min-dist-2d",d,"image-uint8","rgba","ubyte","nearest");Hn.define(qn,kn);const n=K(d,A,q,nn,xn,Hn,Sn,jn,vn,Un,On,En,$n),{uCurrentSlice:o,uCurrentX:G,uCurrentY:V}=n.values,tn=a(d);tn.bind(),W(d),k||(k=Cn&&yn?ln.texture("image-float16","rgba","fp16","linear"):dn&&Pn?ln.texture("image-float32","rgba","float","linear"):ln.texture("image-uint8","rgba","ubyte","linear")),k.define(qn,kn);function rn(sn,hn){cn.currentRenderItemId=-1,sn.attachFramebuffer(tn,0),hn&&(cn.viewport(0,0,qn,kn),cn.scissor(0,0,qn,kn),J.clear(J.COLOR_BUFFER_BIT)),B.IQ.update(V,0);let mn=0,Mn=0,gn=0;for(let pn=0;pn<Q;++pn)mn>=un&&(mn-=un,Mn+=en,gn=0,B.IQ.update(V,Mn)),B.IQ.update(G,gn),B.IQ.update(o,pn),cn.viewport(gn,Mn,H,en),cn.scissor(gn,Mn,H,en),n.render(),++mn,gn+=H;J.flush()}return E(d,n),rn(k,!0),fn&&(F(d,n),rn(Hn,!0),f(d,n),rn(k,!1)),{texture:k,scale:zn,bbox:Sn,gridDim:jn,gridTexDim:vn,gridDataDim:jn,gridTexScale:Un,radiusFactor:$n,resolution:En,maxRadius:j}}function P(d,u,l,p,m,g){const{gl:k,resources:J,state:ln,extensions:{colorBufferFloat:cn,textureFloat:dn,colorBufferHalfFloat:Pn,textureHalfFloat:Cn}}=d,{smoothness:yn,resolution:fn}=m,{drawCount:On,positions:En,radii:A,groups:q,scale:nn,expandedBox:xn,dim:zn,maxRadius:Sn}=Z(u,l,p,m),[jn,j,H]=zn,en=O("min-dist-3d",d,"volume-uint8","rgba","ubyte","nearest");en.define(jn,j,H);const Q=x.ZY.create(1,1),on=Sn*2,_n=K(d,On,En,A,q,en,xn,zn,zn,Q,yn,fn,on),{uCurrentSlice:un}=_n.values,An=a(d);An.bind(),W(d),ln.viewport(0,0,jn,j),ln.scissor(0,0,jn,j),g||(g=Pn&&Cn?J.texture("volume-float16","rgba","fp16","linear"):cn&&dn?J.texture("volume-float32","rgba","float","linear"):J.texture("volume-uint8","rgba","ubyte","linear")),g.define(jn,j,H);function vn(Un,$n){ln.currentRenderItemId=-1;for(let qn=0;qn<H;++qn)B.IQ.update(un,qn),Un.attachFramebuffer(An,0,qn),$n&&k.clear(k.COLOR_BUFFER_BIT),_n.render();k.flush()}return E(d,_n),vn(g,!0),F(d,_n),vn(en,!0),f(d,_n),vn(g,!1),{texture:g,scale:nn,bbox:xn,gridDim:zn,gridTexDim:zn,gridDataDim:zn,gridTexScale:Q,radiusFactor:on,resolution:fn,maxRadius:Sn}}function Z(d,u,l,p){const{resolution:m,radiusOffset:g}=p,k=1/m,{indices:J,x:ln,y:cn,z:dn,id:Pn}=d,Cn=R.CD.size(J),yn=new Float32Array(Cn*3),fn=new Float32Array(Cn),On=new Float32Array(Cn);let En=0;for(let Sn=0;Sn<Cn;++Sn){const jn=R.CD.getAt(J,Sn);yn[Sn*3]=ln[jn],yn[Sn*3+1]=cn[jn],yn[Sn*3+2]=dn[jn];const j=l(jn)+g;En<j&&(En=j),fn[Sn]=j,On[Sn]=Pn?Pn[Sn]:Sn}const A=En*2+m*4,q=C.DJ.expand((0,C.DJ)(),u,x.eB.create(A,A,A)),nn=C.DJ.scale((0,C.DJ)(),q,k),xn=C.DJ.size((0,x.eB)(),nn);x.eB.ceil(xn,xn);const zn=x.eB.create(m,m,m);return{drawCount:Cn,positions:yn,radii:fn,groups:On,scale:zn,expandedBox:q,dim:xn,maxRadius:En}}function K(d,u,l,p,m,g,k,J,ln,cn,dn,Pn,Cn){if(d.namedComputeRenderables[h]){const yn=x.eB.sub((0,x.eB)(),k.max,k.min),fn=d.namedComputeRenderables[h].values;B.IQ.updateIfChanged(fn.drawCount,u),B.IQ.updateIfChanged(fn.instanceCount,1),B.IQ.update(fn.aRadius,p),B.IQ.update(fn.aPosition,l),B.IQ.update(fn.aGroup,m),B.IQ.updateIfChanged(fn.uCurrentSlice,0),B.IQ.updateIfChanged(fn.uCurrentX,0),B.IQ.updateIfChanged(fn.uCurrentY,0),B.IQ.update(fn.uBboxMin,k.min),B.IQ.update(fn.uBboxSize,yn),B.IQ.update(fn.uGridDim,J),B.IQ.update(fn.uGridTexDim,ln),B.IQ.update(fn.uGridTexScale,cn),B.IQ.updateIfChanged(fn.uAlpha,dn),B.IQ.updateIfChanged(fn.uResolution,Pn),B.IQ.updateIfChanged(fn.uRadiusFactorInv,1/Cn),B.IQ.update(fn.tMinDistanceTex,g),B.IQ.updateIfChanged(fn.dGridTexType,g.getDepth()>0?"3d":"2d"),B.IQ.updateIfChanged(fn.dCalcType,"density"),d.namedComputeRenderables[h].update()}else d.namedComputeRenderables[h]=w(d,u,l,p,m,g,k,J,ln,cn,dn,Pn,Cn);return d.namedComputeRenderables[h]}function w(d,u,l,p,m,g,k,J,ln,cn,dn,Pn,Cn){const yn=x.eB.sub((0,x.eB)(),k.max,k.min),fn={drawCount:B.IQ.create(u),instanceCount:B.IQ.create(1),aRadius:B.IQ.create(p),aPosition:B.IQ.create(l),aGroup:B.IQ.create(m),uCurrentSlice:B.IQ.create(0),uCurrentX:B.IQ.create(0),uCurrentY:B.IQ.create(0),uBboxMin:B.IQ.create(k.min),uBboxSize:B.IQ.create(yn),uGridDim:B.IQ.create(J),uGridTexDim:B.IQ.create(ln),uGridTexScale:B.IQ.create(cn),uAlpha:B.IQ.create(dn),uResolution:B.IQ.create(Pn),uRadiusFactorInv:B.IQ.create(1/Cn),tMinDistanceTex:B.IQ.create(g),dGridTexType:B.IQ.create(g.getDepth()>0?"3d":"2d"),dCalcType:B.IQ.create("density")},On={..._},En=(0,$.NG)(h,T.E,L.Z),A=(0,M.$h)(d,"points",En,On,fn);return(0,X._)(A,fn)}function W(d){const{gl:u,state:l}=d;l.disable(u.CULL_FACE),l.enable(u.BLEND),l.disable(u.DEPTH_TEST),l.enable(u.SCISSOR_TEST),l.depthMask(!1),l.clearColor(0,0,0,0)}function F(d,u){const{gl:l,state:p}=d;if(B.IQ.update(u.values.dCalcType,"minDistance"),u.update(),p.colorMask(!1,!1,!1,!0),p.blendFunc(l.ONE,l.ONE),!d.extensions.blendMinMax)throw new Error("GPU gaussian surface calculation requires EXT_blend_minmax");p.blendEquation(d.extensions.blendMinMax.MAX)}function E(d,u){const{gl:l,state:p}=d;B.IQ.update(u.values.dCalcType,"density"),u.update(),p.colorMask(!1,!1,!1,!0),p.blendFunc(l.ONE,l.ONE),p.blendEquation(l.FUNC_ADD)}function f(d,u){const{gl:l,state:p}=d;B.IQ.update(u.values.dCalcType,"groupId"),u.update(),p.colorMask(!0,!0,!0,!1),p.blendFunc(l.ONE,l.ZERO),p.blendEquation(l.FUNC_ADD)}function s(d){const u=d[0]*d[1]*d[2],l=Math.sqrt(u),p=Math.pow(2,Math.ceil(Math.log(l)/Math.log(2)));let m=0,g=d[1],k=1,J=d[2];return p<d[0]*d[2]?(J=Math.floor(p/d[0]),k=Math.ceil(d[2]/J),m=J*d[0],g*=k):m=d[0]*d[2],{texDimX:m,texDimY:g,texRows:k,texCols:J,powerOfTwoSize:g<p?p:p*2}}function i(d,u,l,p){const[m,g,k]=l,[J,ln]=p,cn=Math.floor(J/m),dn=Tensor.Space(l,[2,1,0],Float32Array),Pn=dn.create(),Cn=Tensor.create(dn,Pn),yn=dn.create(),fn=Tensor.create(dn,yn),On=new Uint8Array(J*ln*4),En=a(d);En.bind(),u.attachFramebuffer(En,0),d.readPixels(0,0,J,ln,On);let A=0,q=0,nn=0;for(let xn=0;xn<k;++xn){q>=cn&&(q=0,nn+=g);for(let zn=0;zn<g;++zn)for(let Sn=0;Sn<m;++Sn){const jn=4*(q*m+(zn+nn)*J+Sn);Pn[A]=On[jn+3]/255,yn[A]=unpackRGBToInt(On[jn],On[jn+1],On[jn+2]),A++}q++}return{field:Cn,idField:fn}}}),98222:((Xn,Tn,Y)=>{Y.d(Tn,{c:()=>L});var C=Y(34702),R=Y(57770);function x(z,_,h,a){a=z[_],z[_]=z[h],z[h]=a}function B(z,_){return z=Math.abs(z),_=Math.abs(_),z>_?(_/=z,z*Math.sqrt(1+_*_)):_>0?(z/=_,_*Math.sqrt(1+z*z)):0}const X=1192092896e-16,D=1e-37;function $(z,_,h,a,O,c,r,t){const e=X*2,b=D;let S=0,v=0,P=0,Z=0;const K=Math.max(c,30);let w=0,W=0,F=0,E=0,f=0,s=0,i=0,d=0,u=0,l=0,p=0,m=0,g=0,k=0,J=0,ln=0,cn=0,dn=4660,Pn=0,Cn=0,yn=0;const fn=new Float64Array(r<<3);for(;S<r;S++){for(P=0,p=0;P<c;P++)d=z[S*_+P],p+=d*d;if(fn[S]=p,a){for(P=0;P<r;P++)a[S*O+P]=0;a[S*O+S]=1}}for(;Z<K;Z++){for(f=0,S=0;S<r-1;S++)for(v=S+1;v<r;v++){for(w=S*_|0,W=v*_|0,J=fn[S],ln=0,cn=fn[v],P=2,ln+=z[w]*z[W],ln+=z[w+1]*z[W+1];P<c;P++)ln+=z[w+P]*z[W+P];if(!(Math.abs(ln)<=e*Math.sqrt(J*cn))){for(ln*=2,m=J-cn,g=B(ln,m),m<0?(k=(g-m)*.5,i=Math.sqrt(k/g),s=ln/(g*i*2)):(s=Math.sqrt((g+m)/(g*2)),i=ln/(g*s*2)),J=0,cn=0,P=2,u=s*z[w]+i*z[W],l=-i*z[w]+s*z[W],z[w]=u,z[W]=l,J+=u*u,cn+=l*l,u=s*z[w+1]+i*z[W+1],l=-i*z[w+1]+s*z[W+1],z[w+1]=u,z[W+1]=l,J+=u*u,cn+=l*l;P<c;P++)u=s*z[w+P]+i*z[W+P],l=-i*z[w+P]+s*z[W+P],z[w+P]=u,z[W+P]=l,J+=u*u,cn+=l*l;if(fn[S]=J,fn[v]=cn,f=1,a)for(F=S*O|0,E=v*O|0,P=2,u=s*a[F]+i*a[E],l=-i*a[F]+s*a[E],a[F]=u,a[E]=l,u=s*a[F+1]+i*a[E+1],l=-i*a[F+1]+s*a[E+1],a[F+1]=u,a[E+1]=l;P<r;P++)u=s*a[F+P]+i*a[E+P],l=-i*a[F+P]+s*a[E+P],a[F+P]=u,a[E+P]=l}}if(f===0)break}for(S=0;S<r;S++){for(P=0,p=0;P<c;P++)d=z[S*_+P],p+=d*d;fn[S]=Math.sqrt(p)}for(S=0;S<r-1;S++){for(v=S,P=S+1;P<r;P++)fn[v]<fn[P]&&(v=P);if(S!==v&&(x(fn,S,v,p),a)){for(P=0;P<c;P++)x(z,S*_+P,v*_+P,d);for(P=0;P<r;P++)x(a,S*O+P,v*O+P,d)}}for(S=0;S<r;S++)h[S]=fn[S];if(a)for(S=0;S<t;S++){for(p=S<r?fn[S]:0;p<=b;){for(Cn=1/c,P=0;P<c;P++)dn=dn*214013+2531011,Pn=(dn>>16&32767&256)!==0?Cn:-Cn,z[S*_+P]=Pn;for(Z=0;Z<2;Z++)for(v=0;v<S;v++){for(p=0,P=0;P<c;P++)p+=z[S*_+P]*z[v*_+P];for(yn=0,P=0;P<c;P++)d=z[S*_+P]-p*z[v*_+P],z[S*_+P]=d,yn+=Math.abs(d);for(yn=yn?1/yn:0,P=0;P<c;P++)z[S*_+P]*=yn}for(p=0,P=0;P<c;P++)d=z[S*_+P],p+=d*d;p=Math.sqrt(p)}for(i=1/p,P=0;P<c;P++)z[S*_+P]*=i}}function M(z,_,h,a){let O=0,c=0;const r=z.rows,t=z.cols;let e=r,b=t;e<b&&(O=1,c=e,e=b,b=c);const S=C.u.create(e,e),v=C.u.create(1,b),P=C.u.create(b,b);if(O===0)C.u.transpose(S,z);else{for(c=0;c<t*r;c++)S.data[c]=z.data[c];for(;c<b*e;c++)S.data[c]=0}if($(S.data,e,v.data,P.data,b,e,b,e),_){for(c=0;c<b;c++)_.data[c]=v.data[c];for(;c<t;c++)_.data[c]=0}O===0?(h&&C.u.transpose(h,S),a&&C.u.transpose(a,P)):(h&&C.u.transpose(h,P),a&&C.u.transpose(a,S))}var I=Y(69708),T=Y(71e3),L;(function(z){function _(r){const t=h(r),e=c(r,t);return{momentsAxes:t,boxAxes:e}}z.ofPositions=_;function h(r){if(r.length===3)return I.n.create(R.e.fromArray((0,R.e)(),r,0),R.e.create(1,0,0),R.e.create(0,1,0),R.e.create(0,0,1));const t=C.u.fromArray(r,3,r.length/3),e=t.rows,b=e/3,S=C.u.create(3,3),v=C.u.create(1,3),P=C.u.create(3,3),Z=C.u.create(3,3),K=C.u.meanRows(t),w=C.u.subRows(C.u.clone(t),K),W=C.u.transpose(C.u.create(e,3),w);C.u.multiplyABt(S,W,W),M(S,v,P,Z);const F=R.e.create(K[0],K[1],K[2]),E=R.e.create(P.data[0],P.data[3],P.data[6]),f=R.e.create(P.data[1],P.data[4],P.data[7]),s=R.e.create(P.data[2],P.data[5],P.data[8]);return R.e.scale(E,E,Math.sqrt(v.data[0]/b)),R.e.scale(f,f,Math.sqrt(v.data[1]/b)),R.e.scale(s,s,Math.sqrt(v.data[2]/b)),I.n.create(F,E,f,s)}z.calculateMomentsAxes=h;function a(r){const t=I.n.clone(r);return R.e.magnitude(t.dirC)<T.p&&R.e.cross(t.dirC,t.dirA,t.dirB),I.n.normalize(t,t)}z.calculateNormalizedAxes=a;const O=(0,R.e)();function c(r,t){if(r.length===3)return I.n.clone(t);let e=-1/0,b=-1/0,S=-1/0,v=-1/0,P=-1/0,Z=-1/0;const K=(0,R.e)(),w=(0,R.e)(),W=t.origin,F=a(t);for(let m=0,g=r.length;m<g;m+=3){R.e.projectPointOnVector(K,R.e.fromArray(K,r,m),F.dirA,W);const k=R.e.dot(F.dirA,R.e.normalize(w,R.e.sub(w,K,W))),J=R.e.distance(K,W);k>0?J>e&&(e=J):J>b&&(b=J),R.e.projectPointOnVector(K,R.e.fromArray(K,r,m),F.dirB,W);const ln=R.e.dot(F.dirB,R.e.normalize(w,R.e.sub(w,K,W))),cn=R.e.distance(K,W);ln>0?cn>S&&(S=cn):cn>v&&(v=cn),R.e.projectPointOnVector(K,R.e.fromArray(K,r,m),F.dirC,W);const dn=R.e.dot(F.dirC,R.e.normalize(w,R.e.sub(w,K,W))),Pn=R.e.distance(K,W);dn>0?Pn>P&&(P=Pn):Pn>Z&&(Z=Pn)}const E=R.e.setMagnitude((0,R.e)(),F.dirA,(e+b)/2),f=R.e.setMagnitude((0,R.e)(),F.dirB,(S+v)/2),s=R.e.setMagnitude((0,R.e)(),F.dirC,(P+Z)/2),i=R.e.isFinite(E),d=R.e.isFinite(f),u=R.e.isFinite(s),l=(0,R.e)(),p=function(m,g,k){R.e.copy(O,W),i&&R.e.scaleAndAdd(O,O,F.dirA,m),d&&R.e.scaleAndAdd(O,O,F.dirB,g),u&&R.e.scaleAndAdd(O,O,F.dirC,k),R.e.add(l,l,O)};return p(e,S,P),p(e,S,-Z),p(e,-v,-Z),p(e,-v,P),p(-b,-v,-Z),p(-b,-v,P),p(-b,S,P),p(-b,S,-Z),R.e.scale(l,l,1/8),I.n.create(l,E,f,s)}z.calculateBoxAxes=c})(L||(L={}))}),99263:((Xn,Tn,Y)=>{Y.d(Tn,{f:()=>R});var C=Y(35427);function R(){return R.empty()}(function(x){function B($,M){return{size:$,anglesInRadians:M}}x.create=B;function X(){return B((0,C.eB)(),(0,C.eB)())}x.empty=X;function D($,M,I){const T=C.eB.magnitude($),L=C.eB.magnitude(M),z=C.eB.magnitude(I),_=Math.acos(C.eB.dot(M,I)/(L*z)),h=Math.acos(C.eB.dot($,I)/(T*z)),a=Math.acos(C.eB.dot($,M)/(T*L));return T<=0||L<=0||z<=0||_>=Math.PI||h>=Math.PI||a>=Math.PI?X():B(C.eB.create(T,L,z),C.eB.create(_,h,a))}x.fromBasis=D})(R||(R={}))})}]);
;
