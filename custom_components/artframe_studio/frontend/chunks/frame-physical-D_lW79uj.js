import{Bt as z,Et as f,Gt as o,Mt as a,Ut as u,Xt as w,at as x,lt as S,ot as _,qt as n,st as A,y as p}from"./roving-CWd9567T.js";import{Et as E,_t as F,bt as R,gt as k,ht as b,vt as L,yt as d}from"./store-DA7ji2YN.js";import"./af-segmented-DOPV6NTv.js";import"./strings-CNPkuUQY.js";function m(t){return a("frames.size.value",{size:f(Number(t),{minimumFractionDigits:1})})}function O(t,e){const s=a(`frames.color.${e}`);return e===b[t]?a("frames.color.factory",{color:s}):s}var c=t=>f(t/10,{maximumFractionDigits:1});function N(t){return a("frames.physical.summary",{model:t.model,size:m(d(t).size)})}function B(t){const e=d(t);if(e.color==="other")return null;const s=L(e.gen,e.size,e.orientation);return a("frames.size.outer",{w:c(s.w),h:c(s.h)})}var l=class extends x{constructor(...e){super(...e),this.readonly=false,this.scaleRaised=false}static{this.styles=[_,S,w`:host{display: flex;flex-direction: column;gap: var(--af-info-flow);}.value{font: var(--af-type-ui);font-weight: var(--af-weight-regular);color: var(--af-text);text-wrap: pretty;}.helper{font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}`]}patch(e){A(this,"af-patch",e)}render(){const e=this.info;if(!e)return o;const s=d(e),i=R(s),h={w:c(i.windowW),h:c(i.windowH)},g=s.gen===2?a("frames.mat.gen2"):i.board?a("frames.mat.gen1",h):a("frames.mat.other",h),$=B(e),v=n`${$?n`<span class="helper">${$}</span>`:o}${this.scaleRaised?n`<span class="helper">${a("frames.scaleRaisedOne")}</span>`:o}`,y=e.mat_percent>0?n`<span class="helper">${a("frames.mat.digital",{percent:f(e.mat_percent)})}</span>`:o;return this.readonly?n`<div class="sub-group">
          <span class="sub-heading">${a("frames.size")}</span>
          <span class="value">${m(s.size)}${s.sizeAssumed?`, ${a("frames.sizeAssumedShort")}`:""}</span>
          ${v}
        </div>
        <div class="sub-group">
          <span class="sub-heading">${a("frames.frame")}</span>
          <span class="value">${O(s.gen,s.color)}</span>
        </div>
        <div class="sub-group">
          <span class="sub-heading">${a("frames.mat")}</span>
          <span class="value">${g}</span>
          ${y}
        </div>`:n`<div class="sub-group">
        <span class="sub-heading">${a("frames.size")}</span>
        <af-segmented
          label=${a("frames.size")}
          .options=${k[s.gen].map(r=>({id:r,label:m(r)}))}
          value=${s.size}
          @af-change=${r=>this.patch({size_class:r.detail})}
        ></af-segmented>
        ${v}
        <span class="helper">${a("frames.size.helper")}</span>
        ${E(s.size)?o:n`<span class="helper">${a("frames.size.unverified")}</span>`}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${a("frames.frame")}</span>
        <af-segmented
          label=${a("frames.frame")}
          .options=${F(s.gen).map(r=>({id:r,label:a(`frames.color.${r}`)}))}
          value=${s.color}
          @af-change=${r=>this.patch({frame_color:r.detail})}
        ></af-segmented>
        <!-- the factory state as its own line: in a segment "Walnuss (Werkszustand)" is cut off on a phone -->
        <span class="helper">${a("frames.frame.factory",{color:a(`frames.color.${b[s.gen]}`)})}</span>
        ${s.color==="other"?n`<span class="helper">${a("frames.frame.helper")}</span>`:o}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${a("frames.mat")}</span>
        <span class="value">${g}</span>
        ${y}
        ${i.faceEstimated&&i.board?n`<span class="helper">${a("frames.mat.faceEstimated",{face:i.face})}</span>`:o}
      </div>`}};p([u({attribute:false})],l.prototype,"info",void 0);p([u({type:Boolean,reflect:true})],l.prototype,"readonly",void 0);p([u({type:Boolean,attribute:"scale-raised"})],l.prototype,"scaleRaised",void 0);l=p([z("af-frame-physical")],l);export{N as n,m as r,O as t};
