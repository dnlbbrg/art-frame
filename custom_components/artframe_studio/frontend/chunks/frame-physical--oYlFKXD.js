import{Bt as y,Et as p,Gt as i,Mt as a,Ut as g,Xt as b,at as z,lt as w,ot as x,qt as n,st as S,y as f}from"./roving-Dz82FIKs.js";import{Ct as A,Et as E,Mt as _,St as F,Tt as $,wt as k,xt as v}from"./directive-helpers-B22kQULe.js";import"./af-segmented-C5EBxfwV.js";import"./strings-BI7bz--K.js";function l(t){return a("frames.size.value",{size:p(Number(t),{minimumFractionDigits:1})})}function L(t,e){const s=a(`frames.color.${e}`);return e===v[t]?a("frames.color.factory",{color:s}):s}var m=t=>p(t/10,{maximumFractionDigits:1});function D(t){const e=$(t);if(e.color==="other")return a("frames.physical.summaryOther",{model:t.model,size:l(e.size)});const s=k(e.gen,e.size,e.orientation);return a("frames.physical.summary",{model:t.model,size:l(e.size),w:m(s.w),h:m(s.h)})}var c=class extends z{constructor(...e){super(...e),this.readonly=false}static{this.styles=[x,w,b`:host{display: flex;flex-direction: column;gap: var(--af-info-flow);}.value{font: var(--af-type-ui);font-weight: var(--af-weight-regular);color: var(--af-text);text-wrap: pretty;}.helper{font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}`]}patch(e){S(this,"af-patch",e)}render(){const e=this.info;if(!e)return i;const s=$(e),o=E(s),u={w:m(o.windowW),h:m(o.windowH)},d=s.gen===2?a("frames.mat.gen2"):o.board?a("frames.mat.gen1",u):a("frames.mat.other",u),h=e.mat_percent>0?n`<span class="helper">${a("frames.mat.digital",{percent:p(e.mat_percent)})}</span>`:i;return this.readonly?n`<div class="sub-group">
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
        </div>`:n`<div class="sub-group">
        <span class="sub-heading">${a("frames.size")}</span>
        <af-segmented
          label=${a("frames.size")}
          .options=${F[s.gen].map(r=>({id:r,label:l(r)}))}
          value=${s.size}
          @af-change=${r=>this.patch({size_class:r.detail})}
        ></af-segmented>
        <span class="helper">${a("frames.size.helper")}</span>
        ${_(s.size)?i:n`<span class="helper">${a("frames.size.unverified")}</span>`}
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
        ${s.color==="other"?n`<span class="helper">${a("frames.frame.helper")}</span>`:i}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${a("frames.mat")}</span>
        <span class="value">${d}</span>
        ${h}
        ${o.faceEstimated&&o.board?n`<span class="helper">${a("frames.mat.faceEstimated",{face:o.face})}</span>`:i}
      </div>`}};f([g({attribute:false})],c.prototype,"info",void 0);f([g({type:Boolean,reflect:true})],c.prototype,"readonly",void 0);c=f([y("af-frame-physical")],c);export{D as n,l as r,L as t};
