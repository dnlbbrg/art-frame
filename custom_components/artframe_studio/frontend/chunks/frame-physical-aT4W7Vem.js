import{t as s,Q as u,b as v,a2 as b,i as y,n as h,A as z,o as w,c as p,Y as g,aa as _,f as i,aX as x,bF as O,bC as A,bG as $,bH as S,j as E}from"./main-BxClvDqA.js";import"./af-segmented-CyJ1Ej1h.js";import"./strings-B4pMR7ab.js";var F=Object.defineProperty,C=Object.getOwnPropertyDescriptor,d=(e,a,r,o)=>{for(var n=o>1?void 0:o?C(a,r):a,l=e.length-1,t;l>=0;l--)(t=e[l])&&(n=(o?t(a,r,n):t(n))||n);return o&&n&&F(a,r,n),n};function c(e){return s("frames.size.value",{size:u(Number(e),{minimumFractionDigits:1})})}function L(e,a){const r=s(`frames.color.${a}`);return a===$[e]?s("frames.color.factory",{color:r}):r}const f=e=>u(e/10,{maximumFractionDigits:1});function W(e){const a=g(e);if(a.color==="other")return s("frames.physical.summaryOther",{model:e.model,size:c(a.size)});const r=S(a.gen,a.size,a.orientation);return s("frames.physical.summary",{model:e.model,size:c(a.size),w:f(r.w),h:f(r.h)})}let m=class extends z{constructor(){super(...arguments),this.readonly=false}patch(e){w(this,"af-patch",e)}render(){const e=this.info;if(!e)return p;const a=g(e),r=_(a),o={w:f(r.windowW),h:f(r.windowH)},n=a.gen===2?s("frames.mat.gen2"):r.board?s("frames.mat.gen1",o):s("frames.mat.other",o),l=e.mat_percent>0?i`<span class="helper">${s("frames.mat.digital",{percent:u(e.mat_percent)})}</span>`:p;return this.readonly?i`<div class="sub-group">
          <span class="sub-heading">${s("frames.size")}</span>
          <span class="value">${c(a.size)}${a.sizeAssumed?`, ${s("frames.sizeAssumedShort")}`:""}</span>
        </div>
        <div class="sub-group">
          <span class="sub-heading">${s("frames.frame")}</span>
          <span class="value">${L(a.gen,a.color)}</span>
        </div>
        <div class="sub-group">
          <span class="sub-heading">${s("frames.mat")}</span>
          <span class="value">${n}</span>
          ${l}
        </div>`:i`<div class="sub-group">
        <span class="sub-heading">${s("frames.size")}</span>
        <af-segmented
          label=${s("frames.size")}
          .options=${x[a.gen].map(t=>({id:t,label:c(t)}))}
          value=${a.size}
          @af-change=${t=>this.patch({size_class:t.detail})}
        ></af-segmented>
        <span class="helper">${s("frames.size.helper")}</span>
        ${O(a.size)?p:i`<span class="helper">${s("frames.size.unverified")}</span>`}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${s("frames.frame")}</span>
        <af-segmented
          label=${s("frames.frame")}
          .options=${A(a.gen).map(t=>({id:t,label:s(`frames.color.${t}`)}))}
          value=${a.color}
          @af-change=${t=>this.patch({frame_color:t.detail})}
        ></af-segmented>
        <!-- the factory state as its own line: in a segment "Walnuss (Werkszustand)" is cut off on a phone -->
        <span class="helper">${s("frames.frame.factory",{color:s(`frames.color.${$[a.gen]}`)})}</span>
        ${a.color==="other"?i`<span class="helper">${s("frames.frame.helper")}</span>`:p}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${s("frames.mat")}</span>
        <span class="value">${n}</span>
        ${l}
        ${r.faceEstimated&&r.board?i`<span class="helper">${s("frames.mat.faceEstimated",{face:r.face})}</span>`:p}
      </div>
      <span class="helper">${s("frames.physical.note")}</span>`}};m.styles=[v,b,y`:host{display: flex;flex-direction: column;gap: var(--af-info-flow);}.value{font: var(--af-type-ui);font-weight: var(--af-weight-regular);color: var(--af-text);text-wrap: pretty;}.helper{font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}`];d([h({attribute:false})],m.prototype,"info",2);d([h({type:Boolean,reflect:true})],m.prototype,"readonly",2);m=d([E("af-frame-physical")],m);export{L as c,W as p,c as s};
