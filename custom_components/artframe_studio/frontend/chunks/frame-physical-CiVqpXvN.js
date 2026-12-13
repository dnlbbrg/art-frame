import{Bt as y,Gt as i,Mt as a,Tt as c,Ut as g,Xt as b,at as z,ct as w,it as x,ot as S,qt as o,v as f}from"./roving-BS_IYZzm.js";import{Ct as A,Et as _,Mt as E,St as F,Tt as $,wt as k,xt as v}from"./directive-helpers-BIP-LJwf.js";import"./af-segmented-CbJov5vR.js";import"./strings-Cm4Zvu5V.js";function l(t){return a("frames.size.value",{size:c(Number(t),{minimumFractionDigits:1})})}function L(t,e){const s=a(`frames.color.${e}`);return e===v[t]?a("frames.color.factory",{color:s}):s}var m=t=>c(t/10,{maximumFractionDigits:1});function B(t){const e=$(t);if(e.color==="other")return a("frames.physical.summaryOther",{model:t.model,size:l(e.size)});const s=k(e.gen,e.size,e.orientation);return a("frames.physical.summary",{model:t.model,size:l(e.size),w:m(s.w),h:m(s.h)})}var p=class extends x{constructor(...e){super(...e),this.readonly=false}static{this.styles=[z,w,b`:host{display: flex;flex-direction: column;gap: var(--af-info-flow);}.value{font: var(--af-type-ui);font-weight: var(--af-weight-regular);color: var(--af-text);text-wrap: pretty;}.helper{font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}`]}patch(e){S(this,"af-patch",e)}render(){const e=this.info;if(!e)return i;const s=$(e),n=_(s),u={w:m(n.windowW),h:m(n.windowH)},d=s.gen===2?a("frames.mat.gen2"):n.board?a("frames.mat.gen1",u):a("frames.mat.other",u),h=e.mat_percent>0?o`<span class="helper">${a("frames.mat.digital",{percent:c(e.mat_percent)})}</span>`:i;return this.readonly?o`<div class="sub-group">
          <span class="sub-heading">${a("frames.size")}</span>
          <span class="value">${l(s.size)}${s.sizeAssumed?`, ${a("frames.sizeAssumedShort")}`:""}</span>
        </div>
        <div class="sub-group">
          <span class="sub-heading">${a("frames.frame")}</span>
          <span class="value">${L(s.gen,s.color)}</span>
        </div>
        <div class="sub-group">
          <span class="sub-heading">${a("frames.mat")}</span>
          <span class="value">${d}</span>
          ${h}
        </div>`:o`<div class="sub-group">
        <span class="sub-heading">${a("frames.size")}</span>
        <af-segmented
          label=${a("frames.size")}
          .options=${F[s.gen].map(r=>({id:r,label:l(r)}))}
          value=${s.size}
          @af-change=${r=>this.patch({size_class:r.detail})}
        ></af-segmented>
        <span class="helper">${a("frames.size.helper")}</span>
        ${E(s.size)?i:o`<span class="helper">${a("frames.size.unverified")}</span>`}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${a("frames.frame")}</span>
        <af-segmented
          label=${a("frames.frame")}
          .options=${A(s.gen).map(r=>({id:r,label:a(`frames.color.${r}`)}))}
          value=${s.color}
          @af-change=${r=>this.patch({frame_color:r.detail})}
        ></af-segmented>
        <!-- the factory state as its own line: in a segment "Walnuss (Werkszustand)" is cut off on a phone -->
        <span class="helper">${a("frames.frame.factory",{color:a(`frames.color.${v[s.gen]}`)})}</span>
        ${s.color==="other"?o`<span class="helper">${a("frames.frame.helper")}</span>`:i}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${a("frames.mat")}</span>
        <span class="value">${d}</span>
        ${h}
        ${n.faceEstimated&&n.board?o`<span class="helper">${a("frames.mat.faceEstimated",{face:n.face})}</span>`:i}
      </div>
      <span class="helper">${a("frames.physical.note")}</span>`}};f([g({attribute:false})],p.prototype,"info",void 0);f([g({type:Boolean,reflect:true})],p.prototype,"readonly",void 0);p=f([y("af-frame-physical")],p);export{B as n,l as r,L as t};
