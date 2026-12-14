import{B as ut,Bt as H,Dt as Ut,Et as Ht,Gt as x,Ht as S,J as vt,Lt as Kt,Mt as n,St as nt,Tt as lt,Ut as u,Vt as j,X as mt,Xt as K,_ as Xt,at as X,dt as Yt,gt,kt as R,nt as Gt,ot as Y,qt as h,rt as jt,st as B,y as d,z as J}from"./roving-BS002zbu.js";import{$ as F,B as Jt,F as N,H as dt,I as Vt,J as Ft,K as wt,M as yt,N as bt,P as Qt,Q as Zt,R as te,U as ee,V as Ot,Y as V,Z as ae,bt as ie,et as xt,i as at,j as $t,o as ct,st as kt,tt as Q,wt as _t,xt as se,yt as q,z as Z}from"./store-CDwxKNV_.js";import{a as oe,i as re}from"./drag-landing-D4_Etv73.js";import"./af-notice-C1HgdyQ7.js";import{f as ne,l as le,m as de,n as Wt,x as ce}from"./delivery-DNRHFVWh.js";import{t as ht}from"./af-delivery-progress-O2wIm5kR.js";import"./af-ticket-OYFwuTcw.js";import{n as O}from"./af-frame-wMUa8qek.js";import{a as Mt}from"./logic-DZdrC-CG.js";import"./af-confirm-CcsqM8eA.js";import"./af-segmented-DkUTX0A_.js";import{F as qt,N as pt}from"./logic-Hf-AC5Pk.js";import{i as he}from"./af-drag-ghost-Bf20S8N5.js";import{s as pe}from"./sleep-logic-CN0tkRuO.js";import{h as fe}from"./shows-logic-hluNwfPZ.js";import"./af-resize-handle-Cm47ThgZ.js";import"./strings-CK4ozECD.js";import{a as ue,c as ve}from"./model-jXAiM9oM.js";function ia(i){return i.closest("section.layer")}function sa(i,t){let e=i.getRootNode();for(let a=0;a<8&&e;a+=1){const s=e.querySelector?.(t);if(s)return s;const o=e.host;if(!o)return null;e=o.getRootNode()}return null}var U=class extends X{constructor(...t){super(...t),this.deviceId="",this.store=new at(this),this.tick=new ht(this)}static{this.styles=[Y,Yt,K`:host{display: block;min-width: 0;}.name{overflow: hidden;font: var(--af-type-ui-strong);text-overflow: ellipsis;white-space: nowrap;}.state{display: flex;align-items: center;gap: var(--af-space-2);min-width: 0;font: var(--af-type-meta);color: var(--state-color, var(--af-text-2));}.state span.text{overflow: hidden;text-overflow: ellipsis;white-space: nowrap;}.state af-icon{--af-icon-px: var(--af-icon-xs);flex: none;}`]}render(){const t=this.entry?void 0:this.store.value,e=this.entry??t?.frame(this.deviceId);if(!e)return x;const a=this.entry?this.delivery:t?.activeDelivery(e.info.device_id),s=this.entry?this.externalAt:t?.state.externalChange[e.info.device_id],o=pt({entry:e,delivery:a,externalAt:s,nowMs:this.tick.now});return h`<div class="name" title=${e.info.name}>${e.info.name}</div>
      <div class="state" style="--state-color:${o.color};--swatch:${o.swatch}">
        ${o.icon?h`<af-icon name=${o.icon}></af-icon>`:h`<span class="swatch"></span>`}
        <span class="text" title=${o.text}>${o.text}</span>
      </div>`}};d([u({attribute:"device-id"})],U.prototype,"deviceId",void 0);d([u({attribute:false})],U.prototype,"entry",void 0);d([u({attribute:false})],U.prototype,"delivery",void 0);d([u({type:Number,attribute:false})],U.prototype,"externalAt",void 0);U=d([H("af-frame-label")],U);var me="wand-sideboard",ge="image/*";function st(i){return i.x1===0&&i.x2===1&&i.y1===i.y2}function zt(i,t){const e=i.measure??null,a=i.crop??(t?dt(t.w,t.h):{x:0,y:0,w:1,h:1}),s=e&&!st(e)?{x1:e.x1,y1:e.y1,x2:e.x2,y2:e.y2}:{x1:.3,y1:.6,x2:.7,y2:.6},o=e?Ft(e)??3e3:Qt;return{name:R(i.name),crop:a,mode:e&&!st(e)?"line":"width",widthM:o/1e3,line:s,lineCm:e&&!st(e)?Math.round(e.mm/10):Math.round(o*Math.hypot(s.x2-s.x1,(s.y2-s.y1)/N)/10),free:i.free_areas?.[0]??null}}function It(i){return i.mode==="width"?{x1:0,y1:.5,x2:1,y2:.5,mm:Math.round(i.widthM*1e3)}:{...i.line,mm:Math.round(i.lineCm*10)}}function St(i){return new Intl.ListFormat(nt(),{type:"conjunction"}).format(i)}var A=class extends X{constructor(...t){super(...t),this.editingId="",this.fresh=false,this.step="crop",this.draft=null,this.natural=null,this.deletingId="",this.busy=false,this.uploading=false,this.replacing=false,this.store=new at(this),this.onMove=e=>{const a=this.drag,s=this.draft;if(!a||!s)return;const o=this.at(e),r=o.x-a.x0,l=o.y-a.y0;a.kind==="crop"&&a.box?this.draft={...s,crop:V(a.box,r,l)}:a.kind==="crop-size"&&a.box?this.draft={...s,crop:Q(a.box,o.x,o.y,this.cropRatio())}:a.kind==="free"&&a.box?this.draft={...s,free:V(a.box,r,l)}:a.kind==="free-size"&&a.box?this.draft={...s,free:Q(a.box,o.x,o.y)}:a.kind==="start"?this.draft={...s,line:{...s.line,x1:o.x,y1:o.y}}:a.kind==="end"&&(this.draft={...s,line:{...s.line,x2:o.x,y2:o.y}})},this.onUp=()=>{this.drag=void 0}}static{this.styles=[Y,K`:host{display: contents;}.editor{display: flex;flex-direction: column;gap: var(--af-space-4);padding: 0 var(--af-space-6);}.help{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}.result{margin: 0;font: var(--af-type-ui);}.result.bad{color: var(--af-danger-text);}.board{position: relative;align-self: center;width: min(100%, calc(var(--af-measure) * 0.6 * var(--_ar)));aspect-ratio: var(--_ar);overflow: hidden;border-radius: var(--af-radius-xs);background: var(--af-surface-sunken);touch-action: none;user-select: none;-webkit-user-select: none;}.board img{position: absolute;inset: 0;width: 100%;height: 100%;pointer-events: none;-webkit-user-drag: none;}.board img.cropped{inset: auto;}.box{position: absolute;outline: var(--af-rule-w) solid var(--af-wall-selected);box-shadow: 0 0 0 calc(var(--af-rule-w) + var(--af-line-w)) var(--af-wall-selected-edge), 0 0 0 calc(var(--af-measure) * 4) var(--af-scrim);cursor: move;touch-action: none;}.point{position: absolute;width: 0;height: 0;}svg.line{position: absolute;inset: 0;width: 100%;height: 100%;overflow: visible;pointer-events: none;}svg.line line{vector-effect: non-scaling-stroke;}svg.line .edge{stroke: var(--af-wall-selected-edge);stroke-width: calc(var(--af-rule-w) * 2 + var(--af-line-w) * 2);}svg.line .ink{stroke: var(--af-wall-selected);stroke-width: var(--af-rule-w);}.row{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-3);}.photo-actions{padding-top: var(--af-space-2);border-top: var(--af-border);}`]}entry(t){return this.store.value.state.backgrounds.find(e=>e.id===t&&!e.shipped)}get isUploading(){return this.uploading}pick(){this.replacing=false,this.fileInput?.click()}uploadFailed(t){const e=re(t);e.code!=="aborted"&&this.store.value.toast(n("wall.photo.uploadError",{reason:oe(e)}),{tone:"red"})}async add(t){if(!(!t||!this.store.value.state.isAdmin||this.uploading)){if(Mt(t)){this.store.value.toast(n("wall.photo.type"),{tone:"red"});return}this.uploading=true,B(this,"wall-photo-busy",true);try{const e=await this.store.value.actions.uploadBackground(t,ue(this.store.value.state.backgrounds,n("wall.photo.defaultName")));this.edit(e.id,true)}catch(e){this.uploadFailed(e)}finally{this.uploading=false,B(this,"wall-photo-busy",false)}}}edit(t,e=false){const a=this.entry(t);a&&(this.editingId=t,this.fresh=e,this.natural=null,this.step=e||!a.measure?"crop":"scale",this.draft=zt(a,null))}askDelete(t){this.entry(t)&&(this.deletingId=t)}close(){const t=this.editingId,e=this.fresh;this.editingId="",this.draft=null,e&&this.entry(t)&&B(this,"wall-photo-ready",t)}onFile(t){const e=t.target,a=e.files?.[0];e.value="",this.replacing?this.replace(a):this.add(a)}async replace(t){const e=this.entry(this.editingId);if(!(!t||!e)){if(Mt(t)){this.store.value.toast(n("wall.photo.type"),{tone:"red"});return}this.uploading=true;try{const a=await this.store.value.actions.uploadBackground(t,R(e.name),{replace:e.id}),s=this.draft?.name??R(a.name);this.natural=null,this.draft={...zt(a,null),name:s},this.step="crop"}catch(a){this.uploadFailed(a)}finally{this.uploading=false}}}onOriginal(t){const e=t.target;if(!e.naturalWidth||this.natural)return;this.natural={w:e.naturalWidth,h:e.naturalHeight};const a=this.entry(this.editingId);a&&!a.crop&&this.draft&&(this.draft={...this.draft,crop:dt(this.natural.w,this.natural.h)})}widthMm(){return this.draft?Ft(It(this.draft)):null}async save(){const t=this.entry(this.editingId),e=this.draft;if(!t||!e||this.busy||this.widthMm()===null)return;const a=e.name.trim();if(!a)return;const s=(r,l)=>!!r&&!!l&&["x","y","w","h"].every(v=>Math.abs(r[v]-l[v])<1e-4),o={...a!==R(t.name)?{name:a}:{},...s(e.crop,t.crop??(this.natural?dt(this.natural.w,this.natural.h):e.crop))?{}:{crop:e.crop},measure:It(e),free_area:e.free};this.busy=true;try{await this.store.value.actions.updateBackground(t.id,o),this.store.value.toast(n("wall.photo.saved")),this.close()}catch(r){this.store.value.toast(n("wall.photo.error",{reason:ct(r)}),{tone:"red"})}finally{this.busy=false}}placesOn(t){return this.store.value.state.places.filter(e=>e.background_id===t).map(e=>e.name)}fallbackName(){const t=this.store.value.state.backgrounds.find(e=>e.id===me);return t?R(t.name):""}async deletePhoto(){const t=this.entry(this.deletingId);if(!t||this.busy)return;const e=this.placesOn(t.id);this.busy=true;try{const a=await this.store.value.actions.deleteBackground(t.id),s=R(t.name),o=St(e),r=this.fallbackName();this.store.value.toast(a.length===0?n("wall.photo.deleted",{name:s}):n(a.length===1?"wall.photo.deletedOne":"wall.photo.deletedMany",{name:s,places:o,fallback:r})),this.editingId===t.id&&(this.editingId="",this.draft=null),this.deletingId="",B(this,"wall-photo-deleted",{id:t.id,moved:a})}catch(a){this.store.value.toast(n("wall.photo.error",{reason:ct(a)}),{tone:"red"})}finally{this.busy=false}}at(t){const e=this.boardEl?.getBoundingClientRect();return!e||!e.width?{x:0,y:0}:{x:Math.min(1,Math.max(0,(t.clientX-e.left)/e.width)),y:Math.min(1,Math.max(0,(t.clientY-e.top)/e.height))}}start(t,e){if(!this.draft)return;e.preventDefault(),e.stopPropagation(),e.currentTarget.setPointerCapture?.(e.pointerId);const a=this.at(e);this.drag={kind:t,x0:a.x,y0:a.y,box:t.startsWith("crop")?this.draft.crop:this.draft.free??void 0,line:this.draft.line}}cropRatio(){return this.natural?this.natural.w/this.natural.h/N:1}nudge(t,e){const a=this.draft;if(!a)return;const s=e.detail.big?.1:.01,o=e.detail.dx*s,r=e.detail.dy*s,l=v=>Math.min(1,Math.max(0,v));t==="crop-size"?this.draft={...a,crop:Q(a.crop,a.crop.x+a.crop.w+o,a.crop.y+a.crop.h+r,this.cropRatio())}:t==="free-size"&&a.free?this.draft={...a,free:Q(a.free,a.free.x+a.free.w+o,a.free.y+a.free.h+r)}:t==="start"?this.draft={...a,line:{...a.line,x1:l(a.line.x1+o),y1:l(a.line.y1+r)}}:t==="end"&&(this.draft={...a,line:{...a.line,x2:l(a.line.x2+o),y2:l(a.line.y2+r)}})}boxKey(t,e){const a={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],s=this.draft;if(!a||!s)return;e.preventDefault();const o=e.shiftKey?.1:.01;t==="crop"?this.draft={...s,crop:V(s.crop,a[0]*o,a[1]*o)}:s.free&&(this.draft={...s,free:V(s.free,a[0]*o,a[1]*o)})}pct(t){return`${(t*100).toFixed(3)}%`}boxStyle(t){return{left:this.pct(t.x),top:this.pct(t.y),width:this.pct(t.w),height:this.pct(t.h)}}renderBox(t,e){const a=t==="crop"?"crop-size":"free-size";return h`<div
      class="box ${t}"
      style=${O(this.boxStyle(e))}
      tabindex="0"
      role="group"
      aria-label=${n(t==="crop"?"wall.photo.cropBox":"wall.photo.freeBox")}
      @pointerdown=${s=>this.start(t,s)}
      @keydown=${s=>this.boxKey(t,s)}
    >
      <af-resize-handle
        corner="se"
        label=${n(t==="crop"?"wall.photo.cropHandle":"wall.photo.freeHandle")}
        @pointerdown=${s=>this.start(a,s)}
        @af-nudge=${s=>this.nudge(a,s)}
      ></af-resize-handle>
    </div>`}renderPoint(t,e,a){return h`<span class="point" style=${O({left:this.pct(e),top:this.pct(a)})}>
      <af-resize-handle
        corner="se"
        label=${n(t==="start"?"wall.photo.lineStart":"wall.photo.lineEnd")}
        @pointerdown=${s=>this.start(t,s)}
        @af-nudge=${s=>this.nudge(t,s)}
      ></af-resize-handle>
    </span>`}renderBoard(t,e){const a=t.original_url??t.url,s=this.step==="crop",o=s?this.natural?this.natural.w/this.natural.h:N:N,r=e.line;return h`<div class="board" style=${O({"--_ar":String(o)})} @pointermove=${this.onMove} @pointerup=${this.onUp} @pointercancel=${this.onUp}>
      <img
        class=${s?"":"cropped"}
        src=${a}
        alt=""
        draggable="false"
        style=${s?"":O(Jt(e.crop))}
        @load=${l=>this.onOriginal(l)}
      />
      ${s&&this.natural?this.renderBox("crop",e.crop):x}
      ${this.step==="scale"&&e.mode==="line"?h`<svg class="line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <line class="edge" x1=${r.x1*100} y1=${r.y1*100} x2=${r.x2*100} y2=${r.y2*100}></line>
                <line class="ink" x1=${r.x1*100} y1=${r.y1*100} x2=${r.x2*100} y2=${r.y2*100}></line>
              </svg>
              ${this.renderPoint("start",r.x1,r.y1)}${this.renderPoint("end",r.x2,r.y2)}`:x}
      ${this.step==="free"&&e.free?this.renderBox("free",e.free):x}
    </div>`}renderScale(t){const e=[{id:"width",label:n("wall.photo.modeWidth")},{id:"line",label:n("wall.photo.modeLine")}],a=this.widthMm();return h`<p class="help">${n("wall.photo.scaleHelp")}</p>
      <af-segmented
        label=${n("wall.photo.scaleMode")}
        .options=${e}
        value=${t.mode}
        @af-change=${s=>this.draft={...t,mode:s.detail}}
      ></af-segmented>
      ${t.mode==="width"?h`<af-field
              class="width"
              variant="value"
              label=${n("wall.photo.widthLabel")}
              helper=${n("wall.photo.widthHelp")}
              type="decimal"
              chars="4"
              stepper
              unit="m"
              .min=${500/1e3}
              .max=${Vt/1e3}
              .step=${.1}
              .value=${String(t.widthM)}
              @af-input=${s=>this.draft={...t,widthM:Number(s.detail)}}
            ></af-field>`:h`<p class="help">${n("wall.photo.lineHelp")}</p>
              <af-field
                class="length"
                variant="value"
                label=${n("wall.photo.lineLabel")}
                type="decimal"
                chars="4"
                stepper
                unit="cm"
                .min=${1}
                .max=${2e3}
                .step=${1}
                .value=${String(t.lineCm)}
                @af-input=${s=>this.draft={...t,lineCm:Number(s.detail)}}
              ></af-field>`}
      <p class="result ${a===null?"bad":""}" role="status">
        ${a===null?n("wall.photo.resultBad"):n("wall.photo.result",{m:Ht(a/1e3,{minimumFractionDigits:1,maximumFractionDigits:1})})}
      </p>`}renderFree(t){return h`<p class="help">${n("wall.photo.freeHelp")}</p>
      <div class="row">
        ${t.free?h`<af-button class="free-all" variant="quiet" size="sm" @click=${()=>this.draft={...t,free:null}}
                >${n("wall.photo.freeAll")}</af-button
              >`:h`<af-button class="free-mark" size="sm" icon="crop" @click=${()=>this.draft={...t,free:{x:.1,y:.05,w:.8,h:.6}}}
                >${n("wall.photo.freeMark")}</af-button
              >`}
      </div>`}renderEditor(){const t=this.entry(this.editingId),e=this.draft;if(!t||!e)return x;const a=[{id:"crop",label:n("wall.photo.stepCrop")},{id:"scale",label:n("wall.photo.stepScale")},{id:"free",label:n("wall.photo.stepFree")}],s=["crop","scale","free"],o=this.step==="free",r=!!e.name.trim()&&this.widthMm()!==null;return h`<div class="editor">
        <af-field
          class="name"
          label=${n("wall.photo.name")}
          .value=${e.name}
          maxlength="80"
          ?error=${!e.name.trim()}
          @af-input=${l=>this.draft={...e,name:l.detail}}
        ></af-field>
        <af-segmented
          class="steps"
          label=${n("wall.photo.steps")}
          .options=${a}
          value=${this.step}
          @af-change=${l=>this.step=l.detail}
        ></af-segmented>
        ${this.step==="crop"?h`<p class="help">${n("wall.photo.cropHelp")}</p>`:x} ${this.renderBoard(t,e)}
        ${this.step==="scale"?this.renderScale(e):this.step==="free"?this.renderFree(e):x}
        <div class="row photo-actions">
          <af-button
            class="replace"
            variant="quiet"
            size="sm"
            icon="camera"
            ?loading=${this.uploading}
            loading-label=${n("wall.uploading")}
            @click=${()=>{this.replacing=true,this.fileInput?.click()}}
            >${n("wall.photo.replace")}</af-button
          >
          <af-button class="delete" variant="destructive-quiet" size="sm" icon="trash" @click=${()=>this.askDelete(t.id)}
            >${n("wall.photo.delete")}</af-button
          >
        </div>
      </div>
      ${o?x:h`<af-button slot="footer" class="next" @click=${()=>this.step=s[s.indexOf(this.step)+1]??"free"}
              >${n("wall.photo.next")}</af-button
            >`}
      <af-button slot="footer" class="save" variant="primary" ?disabled=${!r} ?loading=${this.busy} @click=${()=>{this.save()}}
        >${n("wall.photo.save")}</af-button
      >`}renderDelete(){const t=this.deletingId?this.entry(this.deletingId):void 0,e=t?this.placesOn(t.id):[],a=t?e.length===0?n("wall.photo.deleteUnused"):n(e.length===1?"wall.photo.deleteUsedOne":"wall.photo.deleteUsedMany",{places:St(e),fallback:this.fallbackName()}):"";return h`<af-confirm
      ?open=${!!t}
      heading=${t?n("wall.photo.deleteTitle",{name:R(t.name)}):""}
      text=${a}
      confirm-label=${n("wall.photo.deleteConfirm")}
      ?busy=${this.busy}
      @af-cancel=${()=>this.deletingId=""}
      @af-confirm=${()=>{this.deletePhoto()}}
    ></af-confirm>`}render(){return h`<input type="file" hidden accept=${ge} @change=${t=>this.onFile(t)} />
      <af-dialog size="lg" heading=${n("wall.photo.editTitle")} ?open=${!!this.editingId} @af-close=${()=>this.close()}>${this.renderEditor()}</af-dialog>
      ${this.renderDelete()}`}};d([j("input[type=file]")],A.prototype,"fileInput",void 0);d([j(".board")],A.prototype,"boardEl",void 0);d([S()],A.prototype,"editingId",void 0);d([S()],A.prototype,"fresh",void 0);d([S()],A.prototype,"step",void 0);d([S()],A.prototype,"draft",void 0);d([S()],A.prototype,"natural",void 0);d([S()],A.prototype,"deletingId",void 0);d([S()],A.prototype,"busy",void 0);d([S()],A.prototype,"uploading",void 0);A=d([H("af-wall-photos")],A);var D=class extends X{constructor(...t){super(...t),this.backgrounds=[],this.plain=false,this.hasExtra=false,this.value="",this.label="",this.manage=false,this.dropping=false,this.uploading=false,this.onDrag=e=>{!this.manage||!e.dataTransfer?.types.includes("Files")||(e.preventDefault(),e.dataTransfer.dropEffect="copy",this.dropping=true)},this.onDrop=e=>{this.manage&&(e.preventDefault(),this.dropping=false,this.photos?.add(e.dataTransfer?.files?.[0]))}}static{this.styles=[Y,K`:host{display: block;}.grid{display: grid;grid-template-columns: repeat(2, minmax(0, 1fr));gap: var(--af-space-4) var(--af-space-3);margin: 0;padding: 0;list-style: none;}:host([compact]) .grid{grid-template-columns: repeat(2, minmax(0, 1fr));}li{position: relative;min-width: 0;}af-thumb img{object-fit: cover;-webkit-user-drag: none;}.name{font: var(--af-type-ui);}af-thumb[selected] .name{font: var(--af-type-ui-strong);}.extra[hidden]{display: none;}.own-menu{position: absolute;top: var(--af-space-2);right: var(--af-space-2);z-index: var(--af-z-raised);}.add-face{position: absolute;inset: 0;display: grid;place-content: center;justify-items: center;gap: var(--af-space-1);padding: var(--af-space-2);background: var(--af-surface-raised);box-shadow: inset 0 0 0 var(--af-line-w) var(--af-line-strong);color: var(--af-text);font: var(--af-type-ui);text-align: center;}:host([dropping]) .add-face{outline: var(--af-border-drop);outline-offset: calc(-1 * var(--af-rule-w));}.plain{background: linear-gradient(to bottom, transparent 0 86%, var(--af-line-on-text) 86% 100%), linear-gradient(to bottom, transparent 0 86%, var(--af-line-strong) 86% calc(86% + var(--af-line-w)), transparent calc(86% + var(--af-line-w))), var(--af-surface-sunken);}`]}ownItems(){return[{id:"edit",label:n("wall.photo.edit"),icon:"pencil"},{id:"delete",label:n("wall.photo.delete"),icon:"trash",destructive:true}]}render(){return h`<ul
        class="grid"
        role="radiogroup"
        aria-label=${this.label}
        @dragover=${this.onDrag}
        @dragleave=${t=>{t.currentTarget.contains(t.relatedTarget)||(this.dropping=false)}}
        @drop=${this.onDrop}
      >
        ${this.backgrounds.map(t=>h`<li role="none">
              <af-thumb radio selectable ratio="3/2" ?selected=${t.id===this.value} label=${R(t.name)} @click=${()=>B(this,"af-change",t.id)}>
                <img slot="media" src=${t.url} alt="" loading="lazy" draggable="false" />
                <span slot="caption" class="name">${R(t.name)}</span>
              </af-thumb>
              ${this.manage&&!t.shipped?h`<af-menu
                      class="own-menu"
                      placement="bottom-end"
                      .items=${this.ownItems()}
                      label=${n("wall.photo.options",{name:R(t.name)})}
                      @af-select=${e=>e.detail.id==="edit"?this.photos?.edit(t.id):this.photos?.askDelete(t.id)}
                    >
                      <af-icon-button slot="trigger" icon="more" size="sm" tone="on-image" label=${n("wall.photo.options",{name:R(t.name)})}></af-icon-button>
                    </af-menu>`:x}
            </li>`)}
        ${this.plain?h`<li role="none">
                <af-thumb radio selectable ratio="3/2" ?selected=${this.value===kt} label=${n("wall.plain")} @click=${()=>B(this,"af-change",kt)}>
                  <div slot="media" class="plain"></div>
                  <span slot="caption" class="name">${n("wall.plain")}</span>
                </af-thumb>
              </li>`:x}
        ${this.manage?h`<li role="none">
                <af-thumb class="add" ratio="3/2" label=${n("wall.photo.upload")} ?disabled=${this.uploading} @click=${()=>this.photos?.pick()}>
                  <span slot="media" class="add-face"
                    >${this.uploading?h`<af-spinner></af-spinner>`:h`<af-icon name="upload"></af-icon>`}${this.dropping?n("wall.photo.drop"):this.uploading?n("wall.uploading"):n("wall.photo.uploadHint")}</span
                  >
                  <span slot="caption" class="name">${n("wall.photo.uploadTile")}</span>
                </af-thumb>
              </li>`:x}
        <li class="extra" ?hidden=${!this.hasExtra}>
          <slot name="extra" @slotchange=${t=>this.hasExtra=t.target.assignedElements().length>0}></slot>
        </li>
      </ul>
      ${this.manage?h`<af-wall-photos
              @wall-photo-busy=${t=>this.uploading=t.detail}
              @wall-photo-ready=${t=>B(this,"af-change",t.detail)}
            ></af-wall-photos>`:x}`}};d([u({attribute:false})],D.prototype,"backgrounds",void 0);d([u({type:Boolean})],D.prototype,"plain",void 0);d([S()],D.prototype,"hasExtra",void 0);d([u()],D.prototype,"value",void 0);d([u()],D.prototype,"label",void 0);d([u({type:Boolean})],D.prototype,"manage",void 0);d([u({type:Boolean,reflect:true})],D.prototype,"dropping",void 0);d([S()],D.prototype,"uploading",void 0);d([j("af-wall-photos")],D.prototype,"photos",void 0);D=d([H("af-wall-backgrounds")],D);function we(i){return i.hold==="open"?n("sched.sleep.tlHoldOpen"):i.hold==="date"&&i.away?n("sched.sleep.awayTitle",{date:pe(i.on)}):i.hold==="time"&&i.until?n("wall.restsUntil",{time:i.until}):i.hold?n("sched.sleep.holdTitle"):i.until?n("wall.restsUntil",{time:i.until}):n("wall.restsAllDay")}var L=class extends X{constructor(...t){super(...t),this.deviceId="",this.basePath="",this.narrow=false,this.canPick=false,this.canRemove=false,this.store=new at(this),this.tick=new ht(this),this.size=new Kt(this)}static{this.styles=[Y,K`:host{display: block;}.detail{display: flex;flex-direction: column;gap: var(--af-space-4);}.board{display: grid;place-items: center;padding: var(--af-space-6) var(--af-space-4);background: var(--af-surface-sunken);border-radius: var(--af-radius-md);}:host([narrow]) .board{padding: var(--af-space-4);}af-frame{--af-frame-w: calc(var(--af-thumb-lg) * 2 * var(--_r, 1));}:host([narrow]) af-frame{--af-frame-w: calc(var(--af-thumb-lg) * 2 * var(--_r, 1) * 0.65);}.state{min-width: 0;}.rows{display: flex;flex-direction: column;margin: 0;}.row{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-2) 0;border-top: var(--af-border);font: var(--af-type-ui);}.row dt{flex: none;color: var(--af-text-2);font: var(--af-type-meta);}.row dd{margin: 0;min-width: 0;overflow: hidden;text-align: right;text-overflow: ellipsis;white-space: nowrap;}.battery{display: inline-flex;align-items: center;gap: var(--af-space-1);}.battery.low{color: var(--af-danger-text);}.actions{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-2);}.actions .grow{flex: 1;}.rest{display: inline-flex;align-items: center;gap: var(--af-space-1);font: var(--af-type-ui);}.nav{display: inline-flex;gap: var(--af-space-1);}`]}async command(t){try{await this.store.value.actions.frameCommand(this.deviceId,t)}catch(e){this.store.value.toast(n("wall.commandFailed",{reason:ct(e)}),{tone:"red"})}}render(){const t=this.store.value,e=t.frame(this.deviceId);if(!e)return x;const a=e.info,s=this.tick.now,o=t.activeDelivery(a.device_id),r=pt({entry:e,delivery:o,externalAt:t.state.externalChange[a.device_id],nowMs:s}),l=e.status?.online,v=e.status?l===false?"offline":e.current_url?"idle":"empty":"loading",p=ne(a.mounting),c=e.status?.battery,m=fe(a.device_id,this.store.value.state),f=a.capabilities.battery!=="unsupported"&&c!==null&&c!==void 0,k=a.capabilities.next_previous==="supported",_=r.kind==="stale",g=ie(q(a)).w/se(this.store.value.state.frames),z=ve(a.device_id,this.store.value.state.places,this.store.value.state.sleep.plans,this.tick.now,this.store.value.state.sleep.holds);return h`<div class="detail">
      <div class="board">
        <af-frame
          style=${`--_r:${g}`}
          shadow
          orientation=${p}
          gen=${q(a).gen}
          size=${q(a).size}
          color=${q(a).color}
          src=${e.current_url??""}
          avg-color=${e.avg_color??""}
          alt=${e.current_title??""}
          .mat=${a.mat_percent}
          state=${v}
          .arrival=${Wt(t.lastDelivery(a.device_id),e.confirm_stats,s)}
        ></af-frame>
      </div>
      <af-frame-label class="state" device-id=${a.device_id}></af-frame-label>
      ${o?h`<af-ticket narrow static no-status .delivery=${o}></af-ticket>`:x}
      ${l===false&&e.status?h`<af-notice tone="danger" text=${n("wall.offlineNote",{frame:a.name,time:lt(qt(e.status))})}></af-notice>`:x}
      <dl class="rows">
        ${e.current_url?h`<div class="row"><dt>${n("wall.showingNow")}</dt><dd class=${e.current_title?"picture-title":""}>${e.current_title??n("common.untitled")}</dd></div>`:x}
        ${z?h`<div class="row"><dt><span class="rest"><af-icon name="moon" size="16"></af-icon>${we(z)}</span></dt><dd></dd></div>`:e.next_change?h`<div class="row"><dt>${n("frame.next",{time:lt(e.next_change.at),title:""}).trim()}</dt><dd class="picture-title">${e.next_change.title??""}</dd></div>`:x}
        ${m?h`<div class="row"><dt>${n("shows.title")}</dt><dd>${m}</dd></div>`:x}
        ${f?h`<div class="row"><dt>${n("wall.battery")}</dt><dd><span class="battery ${c<15?"low":""}"><af-icon name=${Xt(c)} size="16"></af-icon>${Ut(c)}</span></dd></div>`:x}
      </dl>
      <div class="actions">
        ${this.canPick?h`<af-button class="grow" variant="primary" icon="library" @click=${()=>B(this,"wall-pick",{deviceId:a.device_id})}>${n("frame.pickImage")}</af-button>`:x}
        ${e.temporary?h`<af-button icon="restore" @click=${()=>{this.command("restore")}}>${n("wall.restore")}</af-button>`:x}
        ${_?h`<af-button @click=${()=>{this.command("recheck")}}>${n("wall.recheck")}</af-button>`:x}
        ${k?h`<span class="nav">
              <af-icon-button icon="previous" label=${n("wall.prevImage")} @click=${()=>{this.command("previous")}}></af-icon-button>
              <af-icon-button icon="next" label=${n("wall.nextImage")} @click=${()=>{this.command("next")}}></af-icon-button>
            </span>`:x}
        <af-button
          variant="quiet"
          href=${`${this.basePath}/frames/${encodeURIComponent(a.device_id)}`}
          @click=${y=>{y.preventDefault(),B(this,"af-navigate",`${this.basePath}/frames/${encodeURIComponent(a.device_id)}`)}}
          >${n("wall.openFrame")}</af-button
        >
      </div>
      ${this.canRemove&&t.state.isAdmin?h`<div class="remove">
            <af-button variant="destructive-quiet" size="sm" icon="trash" @click=${()=>B(this,"wall-action",{action:"remove",id:a.device_id})}>${n("wall.removeFromPlace")}</af-button>
          </div>`:x}
    </div>`}};d([u({attribute:"device-id"})],L.prototype,"deviceId",void 0);d([u({attribute:"base-path"})],L.prototype,"basePath",void 0);d([u({type:Boolean,reflect:true})],L.prototype,"narrow",void 0);d([u({type:Boolean,attribute:"can-pick"})],L.prototype,"canPick",void 0);d([u({type:Boolean,attribute:"can-remove"})],L.prototype,"canRemove",void 0);L=d([H("af-wall-frame-detail")],L);function ye(i,t){if(!t)return i;const e=`${t} `;return i.startsWith(e)&&i.length>e.length?i.slice(e.length):i}var E=class extends X{constructor(...t){super(...t),this.name="",this.area=null,this.floor=null,this.floors=0,this.kind="",this.text="",this.tone="ink",this.mixed=false,this.narrow=false}static{this.styles=[Y,K`:host{--wl-bg: var(--af-wall-label-ink);--wl-text: var(--af-wall-label-ink-text);--wl-text-2: var(--af-wall-label-ink-text-2);--wl-danger: var(--af-wall-label-ink-danger);--wl-quiet: var(--af-wall-label-ink-quiet);--wl-edge: var(--af-wall-label-edge-ink);position: absolute;z-index: var(--af-z-wall-ui);width: max-content;max-width: var(--af-wall-label-max);padding: var(--af-space-1) var(--af-space-3) var(--af-space-1);background: var(--wl-bg);border-radius: var(--af-radius-xs);box-shadow: var(--af-wall-label-shadow);color: var(--wl-text);pointer-events: none;white-space: nowrap;opacity: 0;transform: translate(var(--dx, 0), var(--dy, 0));transition: opacity var(--af-dur-exit) var(--af-ease-in), transform 0s var(--af-ease-linear) var(--af-dur-exit);}:host([tone="paper"]){--wl-bg: var(--af-wall-label-paper);--wl-text: var(--af-wall-label-paper-text);--wl-text-2: var(--af-wall-label-paper-text-2);--wl-danger: var(--af-wall-label-paper-danger);--wl-quiet: var(--af-wall-label-paper-quiet);--wl-edge: var(--af-wall-label-edge-paper);}:host([mixed]){box-shadow: var(--wl-edge);}:host(.on){opacity: 1;transform: none;transition: opacity var(--af-dur-base) var(--af-ease-out), transform var(--af-dur-base) var(--af-ease-out);}@media (prefers-reduced-motion: reduce){:host, :host(.on){transform: none;transition: opacity var(--af-dur-reduced) var(--af-ease-linear);}}.l1{display: flex;flex-wrap: wrap;justify-content: space-between;column-gap: var(--af-space-4);min-width: 0;}.name{min-width: 0;overflow: hidden;font: var(--af-type-ui-strong);text-overflow: ellipsis;}.state{display: flex;align-items: center;gap: var(--af-space-2);font: var(--af-type-meta);font-weight: var(--af-weight-medium);}.sq{flex: none;width: var(--af-mark);height: var(--af-mark);background: var(--sq);border: var(--af-line-w) solid var(--sq);}.room{overflow: hidden;color: var(--wl-text-2);font: var(--af-type-meta);text-overflow: ellipsis;}.state.sending{--sq: var(--wl-text);}.state.waiting{--sq: var(--wl-quiet);color: var(--wl-text-2);}.state.waiting .sq{background: none;}.state.offline{--sq: var(--wl-danger);color: var(--wl-danger);}.state af-icon{flex: none;--af-icon-px: var(--af-icon-sm);}.state.failed{--sq: var(--wl-danger);color: var(--wl-danger);}:host([narrow]){padding: var(--af-space-1) var(--af-space-2);}:host([narrow]) .l1{display: block;}:host([narrow]) .name{font: var(--af-type-meta);font-weight: var(--af-weight-strong);}`]}connectedCallback(){super.connectedCallback(),this.setAttribute("aria-hidden","true")}render(){const t=this.area?this.floor&&this.floors>1?`${this.area}, ${this.floor}`:this.area:"",e=ye(this.name,this.area);return h`<div class="l1">
        <span class="name">${e}</span>
        ${this.kind&&this.text?h`<span class="state ${this.kind}">${this.kind==="offline"?h`<af-icon name="offline"></af-icon>`:h`<i class="sq"></i>`}${this.text}</span>`:x}
      </div>
      ${t?h`<div class="room">${t}</div>`:x}`}};d([u()],E.prototype,"name",void 0);d([u()],E.prototype,"area",void 0);d([u()],E.prototype,"floor",void 0);d([u({type:Number})],E.prototype,"floors",void 0);d([u()],E.prototype,"kind",void 0);d([u()],E.prototype,"text",void 0);d([u({reflect:true})],E.prototype,"tone",void 0);d([u({type:Boolean,reflect:true})],E.prototype,"mixed",void 0);d([u({type:Boolean,reflect:true})],E.prototype,"narrow",void 0);E=d([H("af-wall-label")],E);var be=8,Bt=(i,t)=>Math.max(0,Math.min(i.x+i.w,t.x+t.w)-Math.max(i.x,t.x))*Math.max(0,Math.min(i.y+i.h,t.y+t.h)-Math.max(i.y,t.y)),xe=i=>i.w*i.h,Pt=(i,t)=>({x:i.x-t,y:i.y-t,w:i.w+2*t,h:i.h+2*t});function $e(i,t,e,a,s){const{w:o,h:r}=t,{gap:l,inset:v}=s,p={x:e.x+v,y:e.y+v,w:e.w-2*v,h:e.h-2*v},c=[...a,i],m=i.x+i.w,f=i.y+i.h,k=[{side:"below",x:i.x,y:f+l},{side:"below",x:m-o,y:f+l},{side:"above",x:i.x,y:i.y-l-r},{side:"above",x:m-o,y:i.y-l-r},{side:"right",x:m+l,y:i.y},{side:"right",x:m+l,y:f-r},{side:"left",x:i.x-l-o,y:i.y},{side:"left",x:i.x-l-o,y:f-r}],_=b=>({x:b.x,y:b.y,w:o,h:r}),g=b=>xe(_(b))-Bt(_(b),p),z=b=>c.reduce((I,$)=>I+Bt(_(b),$),0),y=b=>g(b)===0&&z(b)===0,M=k.find(y);if(M)return M;const C=b=>Math.max(b,0);for(const b of["below","above","right","left"]){const I=b==="below"||b==="above",$=I?p.x:p.y,it=I?p.x+p.w-o:p.y+p.h-r;for(let W=$;W<=it;W+=be){const ft=I?{side:b,x:W,y:b==="below"?f+l:i.y-l-r}:{side:b,y:W,x:b==="right"?m+l:i.x-l-o};if(C(I?Math.min(W+o,m)-Math.max(W,i.x):Math.min(W+r,f)-Math.max(W,i.y))>=Math.min(I?o:r,I?i.w:i.h)/2&&y(ft))return ft}}const P=k.reduce((b,I)=>g(I)*10+z(I)*4<g(b)*10+z(b)*4?I:b),T=(b,I,$)=>Math.min(Math.max(b,I),Math.max(I,$));return{...P,x:T(P.x,p.x,p.x+p.w-o),y:T(P.y,p.y,p.y+p.h-r)}}function ke(i,t){return i==="below"?{dx:0,dy:t}:i==="above"?{dx:0,dy:-t}:i==="right"?{dx:t,dy:0}:{dx:-t,dy:0}}var _e=.179,Me=.15;function ze(i,t,e){const a=Math.max(0,Math.floor((t.x-4)/e.w*i.w)),s=Math.min(i.w,Math.ceil((t.x+t.w+4)/e.w*i.w)),o=Math.max(0,Math.floor((t.y-4)/e.h*i.h)),r=Math.min(i.h,Math.ceil((t.y+t.h+4)/e.h*i.h)),l=[];for(let p=o;p<r;p++)for(let c=a;c<s;c++)l.push(i.lum[p*i.w+c]??0);if(!l.length)return{tone:"ink",mixed:false};const v=l.reduce((p,c)=>p+c,0)/l.length>.179?"ink":"paper";return{tone:v,mixed:l.filter(p=>p>_e!=(v==="ink")).length/l.length>=Me}}var tt=48,et=32,ot=i=>{const t=i/255;return t<=.04045?t/12.92:((t+.055)/1.055)**2.4},Lt=(i,t,e)=>.2126*ot(i)+.7152*ot(t)+.0722*ot(e);function Ie(i){try{const t=document.createElement("canvas");t.width=tt,t.height=et;const e=t.getContext("2d",{willReadFrequently:true});if(!e)return null;e.drawImage(i,0,0,tt,et);const a=e.getImageData(0,0,tt,et).data,s=[];for(let o=0;o<a.length;o+=4)s.push(Lt(a[o]??0,a[o+1]??0,a[o+2]??0));return{w:tt,h:et,lum:s}}catch{return null}}var Se=K`:host{display: block;min-width: 0;min-height: 0;}.fit{position: relative;container-type: size;display: grid;place-items: center;width: 100%;user-select: none;-webkit-user-select: none;touch-action: pan-y;}:host([fill]) .fit{height: 100%;}:host(:not([fill])) .fit{aspect-ratio: var(--aspect);}.viewport{position: relative;aspect-ratio: var(--aspect);border-radius: var(--stage-radius, var(--af-radius-md));background: var(--stage-plain, var(--af-surface-sunken));}:host([fill]) .viewport{width: min(100cqw, 100cqh * var(--aspect));}:host(:not([fill])) .viewport{width: 100%;}.viewport:not(.edit){overflow: hidden;}.photo{position: absolute;}.bg{position: absolute;inset: 0;overflow: hidden;border-radius: inherit;background: var(--stage-plain, var(--af-surface-sunken));}.viewport .bg{border-radius: var(--stage-radius, var(--af-radius-md));}.bg img{position: absolute;inset: 0;width: 100%;height: 100%;object-fit: cover;opacity: 0;transition: opacity var(--af-dur-image) var(--af-ease-std);pointer-events: none;-webkit-user-drag: none;}.bg img.loaded{opacity: 1;}.bg.prev{z-index: var(--af-z-base);}.viewport.missing, .viewport.missing .bg{background: var(--af-surface-ground);}.viewport.missing .plain{background: linear-gradient(to bottom, transparent 0 86%, var(--af-line-strong) 86% calc(86% + var(--af-line-w)), transparent calc(86% + var(--af-line-w))), var(--af-surface-ground);}.plain{position: absolute;inset: 0;background: linear-gradient(to bottom, transparent 0 86%, var(--stage-floor-fill, var(--af-line-on-text)) 86% 100%), linear-gradient(to bottom, transparent 0 86%, var(--stage-floor-line, var(--af-line-strong)) 86% calc(86% + var(--af-line-w)), transparent calc(86% + var(--af-line-w))), var(--stage-plain, var(--af-surface-sunken));}.layer{position: absolute;inset: 0;}.slot{position: absolute;z-index: var(--af-z-raised);}.slot.fresh{animation: slot-in var(--af-dur-image) var(--af-ease-out) backwards;}af-menu.context{display: contents;}.slot.selected, .slot.dragging{z-index: var(--af-z-local-3);}.slot.selected::after{content: "";position: absolute;inset: calc(-1 * var(--af-space-2));outline: var(--af-rule-w) solid var(--af-wall-selected);box-shadow: 0 0 0 calc(var(--af-rule-w) + var(--af-line-w)) var(--af-wall-selected-edge), inset 0 0 0 var(--af-line-w) var(--af-wall-selected-edge);pointer-events: none;}.mark{position: absolute;top: calc(var(--af-wall-mark-size) / -2);right: calc(var(--af-wall-mark-size) / -2);z-index: var(--af-z-local-2);box-sizing: content-box;width: var(--af-wall-mark-size);height: var(--af-wall-mark-size);border: var(--af-rule-w) solid var(--af-wall-mark-ring);background: var(--af-wall-mark);box-shadow: var(--af-wall-label-shadow);pointer-events: none;animation: mark-in var(--af-dur-base) var(--af-ease-out);}@keyframes mark-in{from{opacity: 0;transform: scale(var(--af-pop-scale));}}@keyframes slot-in{from{opacity: 0;transform: translateY(var(--af-space-2)) scale(var(--af-press-scale));}}.hit{position: relative;display: block;width: 100%;}:host([editing]) .hit{cursor: grab;touch-action: none;}:host([editing]) .slot.dragging .hit{cursor: grabbing;}:host(:not([editing])) .hit[disabled]{opacity: 1;cursor: inherit;}.hit::before{content: "";position: absolute;inset: min(0px, calc((100% - var(--af-target-min)) / 2));}.lift{position: relative;transition: transform var(--af-dur-fast) var(--af-ease-std);}.lift::after{content: "";position: absolute;inset: 0;box-shadow: var(--af-shadow-frame-lift);opacity: 0;transition: opacity var(--af-dur-fast) var(--af-ease-std);pointer-events: none;}.slot.dragging .lift{transform: scale(var(--af-lift-scale));}.slot.dragging .lift::after{opacity: 1;}.slot.drop .lift::before{content: "";position: absolute;inset: calc(-1 * var(--af-space-1));z-index: var(--af-z-local-2);outline: var(--af-rule-w) solid var(--af-picture-select, var(--af-text));outline-offset: 0;pointer-events: none;animation: fade-in var(--af-dur-fast) var(--af-ease-out);}af-frame{--af-frame-w: 100%;pointer-events: none;}.photo.on-photo af-frame{--af-frame-other-line: var(--af-frame-black);--af-in-flight: var(--af-frame-black);}.handles, .chips{animation: fade-in var(--af-dur-base) var(--af-ease-std);}@keyframes fade-in{from{opacity: 0;}}.chips{position: absolute;z-index: var(--af-z-local-5);right: calc(var(--af-mark-lg) / -2);bottom: calc(100% + var(--af-mark-lg) / 2 + var(--af-space-2));display: flex;gap: var(--af-line-w);overflow: hidden;border-radius: var(--af-radius-sm);background: var(--af-on-image-line);box-shadow: var(--af-shadow-float);--af-control-radius: 0;--af-focus-offset: calc(-1 * var(--af-space-0));--af-focus-ring: none;}.chips.below{bottom: auto;top: calc(100% + var(--af-mark-lg) / 2 + var(--af-space-2));}.viewport.zoom{overflow: hidden;}.guides{position: absolute;inset: 0;z-index: var(--af-z-local-6);pointer-events: none;}.guide{position: absolute;background: var(--af-accent);animation: fade-in var(--af-dur-fast) var(--af-ease-out);}.guide.x{width: var(--af-line-w);}.guide.y{height: var(--af-line-w);}.guide.dashed.x{background: repeating-linear-gradient(to bottom, var(--af-accent) 0 var(--af-space-1), transparent var(--af-space-1) var(--af-space-2));}.guide.dashed.y{background: repeating-linear-gradient(to right, var(--af-accent) 0 var(--af-space-1), transparent var(--af-space-1) var(--af-space-2));}.guide.gap::before, .guide.gap::after{content: "";position: absolute;background: var(--af-accent);}.guide.gap.y::before, .guide.gap.y::after{left: 0;top: calc(-1 * var(--af-space-1));width: var(--af-line-w);height: var(--af-space-2);}.guide.gap.y::after{left: auto;right: 0;}.guide.gap.x::before, .guide.gap.x::after{top: 0;left: calc(-1 * var(--af-space-1));height: var(--af-line-w);width: var(--af-space-2);}.guide.gap.x::after{top: auto;bottom: 0;}.probes{position: absolute;visibility: hidden;pointer-events: none;}.probe{display: block;}.probe.gap{width: var(--af-wall-label-gap);}.probe.inset{width: var(--af-space-2);}:host([touch]) .probe.inset{width: var(--af-space-1);}.probe.tight{width: var(--af-space-1);}af-wall-label{left: 0;top: 0;}.labels-off af-wall-label, .labels-off .mark{display: none;}.layer:has(.slot.selected af-menu [slot="trigger"][aria-expanded="true"]) af-wall-label.selected{opacity: 0;}@media (prefers-reduced-motion: reduce){.slot.fresh{animation: fade-in var(--af-dur-base) var(--af-ease-linear) backwards;}}`,Be={kind:"",text:""};function Ct(i,t,e,a){return i.status?.online===false?{kind:"offline",text:n("frame.offlineSince",{time:lt(qt(i.status))})}:t?{kind:t.phase==="queued"?"waiting":"sending",text:de(t)}:e?.phase==="failed"&&!a.includes(e.id)?{kind:"failed",text:n("wall.label.failed")}:Be}var G=new Set,rt=new Map;function Tt(i){return G.has(i)}function Pe(i){i&&G.add(i)}function At(i){if(!i||G.has(i))return Promise.resolve();const t=rt.get(i);if(t)return t;if(typeof Image!="function")return Promise.resolve();const e=new Image;e.decoding="async",e.src=i;const a=(e.decode?e.decode():Promise.reject(new Error("no decode"))).then(()=>{G.add(i)}).catch(()=>{}).finally(()=>rt.delete(i));return rt.set(i,a),a}function ca(i,t){const e=[i[t],i[t+1],i[t-1]].filter(o=>!!o);for(const o of e)At(o);const a=i.filter(o=>o&&!e.includes(o)&&!G.has(o));if(a.length===0)return;const s=()=>{for(const o of a)At(o)};typeof requestIdleCallback=="function"?requestIdleCallback(s,{timeout:2e3}):setTimeout(s,200)}var Rt=(i,t,e)=>e==="x"?[Math.min(i.y,t.y),Math.max(i.y+i.h,t.y+t.h)]:[Math.min(i.x,t.x),Math.max(i.x+i.w,t.x+t.w)];function Nt(i,t){const e=r=>i==="x"?r.x:r.y,a=r=>i==="x"?r.w:r.h,s=[],o=(r,l)=>{for(const v of[e(r),e(r)+a(r)/2,e(r)+a(r)])s.push({pos:v,guide:p=>({kind:"line",axis:i,pos:v,from:Rt(p,r,i)[0],to:Rt(p,r,i)[1],dashed:l})})};for(const r of t.others)o(r,false);for(const r of t.slots)o(r,true);return i==="x"&&s.push({pos:.5,only:"mid",guide:()=>({kind:"line",axis:"x",pos:.5,from:0,to:1})}),s}function Ce(i,t,e){const a=c=>i==="x"?c.x:c.y,s=c=>i==="x"?c.w:c.h,o=c=>i==="x"?[c.y,c.y+c.h]:[c.x,c.x+c.w],r=(c,m)=>{const[f,k]=o(c),[_,g]=o(m);return Math.min(k,g)-Math.max(f,_)>0},l=[...t.others].sort((c,m)=>a(c)-a(m)),v=[];for(let c=0;c<l.length;c++)for(let m=c+1;m<l.length;m++){const f=l[c],k=l[m],_=a(k)-(a(f)+s(f));_>.004&&r(f,k)&&v.push(_)}const p=[];for(const c of t.others){if(!r(c,e))continue;const m=(o(e)[0]+o(e)[1])/2;for(const f of v){const k=a(c)+s(c)+f;p.push({pos:k,only:"start",guide:g=>({kind:"gap",axis:i,from:a(c)+s(c),to:i==="x"?g.x:g.y,at:m})});const _=a(c)-f;p.push({pos:_,only:"end",guide:g=>({kind:"gap",axis:i,from:i==="x"?g.x+g.w:g.y+g.h,to:a(c),at:m})})}}return p}function Dt(i,t,e){const a=i==="x"?t.x:t.y,s=i==="x"?t.w:t.h,o=[{pos:a,kind:"start"},{pos:a+s/2,kind:"mid"},{pos:a+s,kind:"end"}];let r=null;for(const l of[...Nt(i,e),...Ce(i,e,t)])for(const v of o){if(l.only==="start"&&v.kind!=="start"||l.only==="end"&&v.kind!=="end"||l.only==="mid"&&v.kind!=="mid"||l.guide(t).kind==="gap"&&v.kind==="mid")continue;const p=l.pos-v.pos;Math.abs(p)>e.threshold[i]||(!r||Math.abs(p)<Math.abs(r.delta)-1e-9)&&(r={delta:p,target:l})}return r}function Te(i,t){const e=Dt("x",i,t),a=e?{...i,x:i.x+e.delta}:i,s=Dt("y",a,t),o=s?{...a,y:a.y+s.delta}:a,r=[];return e&&r.push(e.target.guide(o)),s&&r.push(s.target.guide(o)),{rect:o,guides:r}}function Ae(i,t,e,a){const s=Math.sign(t.x-i.x)||1,o=Math.sign(t.y-i.y)||1;let r=Math.abs(t.x-i.x);const l=[],v=[];for(const c of["x","y"]){const m=c==="x"?t.x:t.y;for(const f of Nt(c,a)){const k=f.pos-m;if(Math.abs(k)>a.threshold[c])continue;const _=c==="x"?Math.abs(f.pos-i.x):Math.abs(f.pos-i.y)/e;v.push({delta:Math.abs(k),width:_,target:f,axis:c})}}v.sort((c,m)=>c.delta-m.delta);const p=v[0];if(p){r=p.width;const c={x:Math.min(i.x,i.x+s*r),y:Math.min(i.y,i.y+o*r*e),w:r,h:r*e};l.push(p.target.guide(c))}return{width:r,guides:l}}function Re(i,t){return t>1.5?Ot(i,t,{minWidth:1}):{x:0,y:0,w:1,h:1}}var De=class{constructor(i,t,e){this.host=i,this.box=t,this.swap=e,this.aspect=0,i.addController(this)}hostConnected(){this.observer=new ResizeObserver(()=>this.measure())}hostUpdate(){this.editing!==void 0&&this.editing!==this.host.editing&&this.host.fill&&this.swap(),this.editing=this.host.editing}hostUpdated(){const i=this.box()??void 0;i!==this.observed&&(this.observer?.disconnect(),i&&this.observer?.observe(i),this.observed=i)}hostDisconnected(){this.observer?.disconnect(),this.observed=void 0}get wide(){const i=this.host;return i.fill&&!i.editing&&!i.crop&&!i.zoom&&this.aspect>1.5}measure(){const i=this.box()?.getBoundingClientRect(),t=i&&i.height>0?i.width/i.height:0;Math.abs(t-this.aspect)<=1e-4||(this.aspect=t,this.host.requestUpdate())}},Et=6,Ee=.005,Fe=.03,w=class extends X{constructor(...t){super(...t),this.background="",this.placements=[],this.wallMm=null,this.slots=[],this.areas=[],this.editing=false,this.selected="",this.labels=true,this.progress=true,this.crop=false,this.aspect=N,this.fill=false,this.touch=false,this.interactive=true,this.removable=true,this.dropTarget="",this.carrying=false,this.placeName="",this.stageRadius="",this.zoom=false,this.guides=[],this.dragging="",this.photoPx={w:0,h:0},this.labelPlaces={},this.hovered="",this.focused="",this.previousBackground="",this.loaded={},this.failed={},this.viewPx=0,this.zoomWin=null,this.store=new at(this),this.tick=new ht(this),this.box=new De(this,()=>this.renderRoot?.querySelector(".fit"),()=>this.photoBefore=this.photoEl?.getBoundingClientRect()),this.pointers=new Map,this.labelSig="",this.bgTimer=0,this.hoverTimer=0,this.grids=new Map,this.fresh=new Set,this.lastIds=null,this.shapeById=e=>{const a=this.entry(e)?.info;return a?_t(a):void 0},this.onMove=e=>{if(this.pointers.has(e.pointerId)&&this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY}),this.pinch){const m=[...this.pointers.values()];if(m.length>=2){const[f,k]=m,_=(Math.hypot(f.x-k.x,f.y-k.y)||1)/this.pinch.dist0,g=this.pinch.origin,z=this.shape(g.device_id),y=F(g,z),M=Math.min(Math.max(yt,g.width),Math.max(Math.min(bt,g.width),g.width*_)),C=F({...g,width:M},z),P=Z({...g,width:M,x:y.x+y.w/2-C.w/2,y:y.y+y.h/2-C.h/2},z);this.dragging=g.device_id,this.change(xt(this.scaled,P,this.shapeById),false)}return}const a=this.drag;if(!a||e.pointerId!==a.pointer)return;const s=e.clientX-a.startX,o=e.clientY-a.startY;if(!a.moved&&Math.hypot(s,o)<3)return;a.moved||(a.moved=true,this.dragging=a.id);const r=this.shape(a.id),l=this.contextFor(a.id),v=!e.altKey;let p,c=[];if(a.kind==="move"){const m=Z({...a.origin,x:a.origin.x+s/a.photo.width,y:a.origin.y+o/a.photo.height},r);if(v){const f=Te(F(m,r),l);p=Z({...m,x:f.rect.x,y:f.rect.y},r),c=f.guides}else p=m}else{const m=wt(1,r),f=F(a.origin,r),k=a.corner,_=k.endsWith("e")?1:-1,g=k.startsWith("s")?1:-1,z={x:_>0?f.x:f.x+f.w,y:g>0?f.y:f.y+f.h},y=Math.max(0,_*(f.x+(_>0?f.w:0)+s/a.photo.width-z.x)),M=Math.max(0,g*(f.y+(g>0?f.h:0)+o/a.photo.height-z.y))/m,[C,P]=[Math.min(bt,a.origin.width),Math.max(yt,a.origin.width)];let T=Math.min(P,Math.max(C,(y+M)/2));if(v){const I=Ae(z,{x:z.x+_*T,y:z.y+g*T*m},m,l);T=Math.min(P,Math.max(C,I.width)),c=I.guides}const b=T*m;p=Z({...a.origin,width:T,x:_>0?z.x:z.x-T,y:g>0?z.y:z.y-b},r)}this.guides=c,a.last=a.kind==="move"?this.replace(a.id,p):xt(this.scaled,p,this.shapeById),this.change(a.last,false)},this.onUp=e=>{if(this.pointers.delete(e.pointerId),this.pinch){this.pointers.size<2&&(this.change(this.scaled,true),this.pinch=void 0,this.dragging="");return}const a=this.drag;!a||e.pointerId!==a.pointer||(this.drag=void 0,this.guides=[],this.dragging="",a.moved&&this.change(a.last,true))},this.contextId=""}static{this.styles=[Y,Se]}connectedCallback(){super.connectedCallback(),this.resizeObserver=new ResizeObserver(()=>{this.measurePhoto();const t=this.viewportEl?.offsetWidth??0;t!==this.viewPx&&(this.viewPx=t)})}disconnectedCallback(){super.disconnectedCallback(),this.resizeObserver?.disconnect(),window.clearTimeout(this.bgTimer),window.clearTimeout(this.hoverTimer)}willUpdate(t){if(t.has("carrying")&&(window.clearTimeout(this.hoverTimer),this.hovered=""),t.has("background")&&t.get("background")!==void 0&&t.get("background")!==this.background&&!Tt(this.background)&&(this.previousBackground=t.get("background")??"",window.clearTimeout(this.bgTimer),this.bgTimer=window.setTimeout(()=>this.previousBackground="",420)),this.zoom&&(t.has("zoom")||t.has("aspect")||t.has("selected")||t.has("viewPx")||t.has("editing")||!this.zoomWin)){const e=this.scaled.find(s=>s.device_id===this.selected),a=ee(e?F(e,this.shape(e.device_id)):null,this.aspect,this.viewPx);JSON.stringify(a)!==JSON.stringify(this.zoomWin)&&(this.photoBefore=this.photoEl?.getBoundingClientRect(),this.zoomWin=a)}else!this.zoom&&this.zoomWin&&(this.photoBefore=this.photoEl?.getBoundingClientRect(),this.zoomWin=null);this.style.setProperty("--aspect",String(this.windowAspect())),this.stageRadius?this.style.setProperty("--stage-radius",this.stageRadius):this.style.removeProperty("--stage-radius")}firstUpdated(){this.photoEl&&this.resizeObserver?.observe(this.photoEl),this.viewportEl&&this.resizeObserver?.observe(this.viewportEl)}updated(){this.photoPx.w||this.measurePhoto(),this.layoutLabels(),this.flipPhoto()}flipPhoto(){const t=this.photoBefore;this.photoBefore=void 0;const e=this.photoEl;if(!t||!e||Gt()||!t.width)return;const a=e.getBoundingClientRect();if(!a.width)return;const s=t.width/a.width,o=t.height/a.height,r=t.left-a.left,l=t.top-a.top;Math.abs(r)<1&&Math.abs(l)<1&&Math.abs(s-1)<.01||mt(e,[{transformOrigin:"0 0",transform:`${jt(r,l)} scale(${s}, ${o})`},{transformOrigin:"0 0",transform:"none"}],{duration:J.slow,easing:ut.out})}windowAspect(){return this.box.wide?this.box.aspect:this.crop||this.zoom?this.aspect:N}measurePhoto(){const t=this.photoEl;if(!t)return;const e=t.offsetWidth,a=t.offsetHeight;(e!==this.photoPx.w||a!==this.photoPx.h)&&(this.photoPx={w:e,h:a})}frameAt(t,e){for(const a of this.renderRoot.querySelectorAll(".slot")){const s=a.getBoundingClientRect();if(t>=s.left-6&&t<=s.right+6&&e>=s.top-6&&e<=s.bottom)return a.dataset.id??null}return null}pictureRect(t){return he(this.renderRoot.querySelector(`.slot[data-id="${CSS.escape(t)}"]`))}frameCentre(t){const e=this.renderRoot.querySelector(`.slot[data-id="${CSS.escape(t)}"]`);if(!e)return null;const a=e.getBoundingClientRect();return{x:a.left+a.width/2,y:a.top+a.height/2}}focusFrame(t){const e=t?`.slot[data-id="${CSS.escape(t)}"] .hit`:".slot .hit";this.renderRoot.querySelector(e)?.focus({preventScroll:true})}markFresh(t){const e=this.lastIds,a=new Set(t);return e&&t.length===e.size+1&&[...e].every(s=>a.has(s))?this.fresh=new Set(t.filter(s=>!e.has(s))):e&&(t.length!==e.size||t.some(s=>!e.has(s)))&&(this.fresh=new Set),this.lastIds=a,x}entry(t){return this.store.value.frame(t)}shape(t){const e=this.entry(t)?.info;return e?_t(e):$t}get scaled(){return te(this.placements,this.shapeById,this.wallMm,false,this.areas)}contextFor(t){const e=this.scaled.filter(o=>o.device_id!==t&&this.entry(o.device_id)).map(o=>F(o,this.shape(o.device_id))),a=this.slots.map(o=>({x:o.x,y:o.y,w:o.width,h:wt(o.width,$t)})),s=this.photoPx;return{others:e,slots:a,threshold:{x:Et/Math.max(1,s.w),y:Et/Math.max(1,s.h)}}}replace(t,e){return this.scaled.map(a=>a.device_id===t?e:a)}change(t,e,a){B(this,"wall-change",{placements:t,commit:e,coalesce:a})}onSlotDown(t,e){if(!this.interactive||!this.editing||t.button!==0&&t.pointerType==="mouse"||t.target.closest(".chips, .handle"))return;const a=e.device_id;if(this.zoom&&this.selected!==a){B(this,"wall-select",a);return}if(this.selected!==a&&B(this,"wall-select",a),this.pointers.set(t.pointerId,{x:t.clientX,y:t.clientY}),t.currentTarget.setPointerCapture(t.pointerId),this.pointers.size===2&&this.selected===a){const[o,r]=[...this.pointers.values()];this.pinch={id:a,origin:e,dist0:Math.hypot(o.x-r.x,o.y-r.y)||1},this.drag=void 0;return}const s=this.photoEl?.getBoundingClientRect();s&&(this.drag={id:a,kind:"move",pointer:t.pointerId,startX:t.clientX,startY:t.clientY,origin:e,photo:s,moved:false,last:this.scaled})}onHandleDown(t,e,a){if(t.button!==0&&t.pointerType==="mouse")return;t.stopPropagation(),t.preventDefault();const s=this.photoEl?.getBoundingClientRect();s&&(t.currentTarget.setPointerCapture(t.pointerId),this.drag={id:e.device_id,kind:"resize",corner:a,pointer:t.pointerId,startX:t.clientX,startY:t.clientY,origin:e,photo:s,moved:false,last:this.scaled},this.dragging=e.device_id)}onKey(t){if(this.interactive&&!this.touch&&(t.key==="ContextMenu"||t.key==="F10"&&t.shiftKey)){const r=t.composedPath().find(l=>l instanceof HTMLElement&&l.classList.contains("slot"));if(r?.dataset.id){t.preventDefault();const l=r.getBoundingClientRect();this.openContext(r.dataset.id,l.left+l.width/2,l.top+l.height/2)}return}if(!this.editing||!this.selected||t.metaKey||t.ctrlKey)return;const e=this.scaled.find(r=>r.device_id===this.selected);if(!e)return;const a=t.shiftKey?Fe:Ee,s=this.shape(e.device_id),o=(r,l)=>{t.preventDefault(),this.change(this.replace(e.device_id,ae(e,s,r,l)),true,`key:${e.device_id}`)};switch(t.key){case"ArrowLeft":return o(-a,0);case"ArrowRight":return o(a,0);case"ArrowUp":return o(0,-a);case"ArrowDown":return o(0,a);case"r":case"R":return t.preventDefault(),this.act("rotate",e.device_id);case"Delete":case"Backspace":return this.removable?(t.preventDefault(),this.act("remove",e.device_id)):void 0}}act(t,e){B(this,"wall-action",{action:t,id:e})}menuItems(){return[{id:"rotate",label:n("wall.rotate"),icon:"rotate",shortcut:"R"},...this.slots.length?[{id:"slot",label:n("wall.defaultSlot"),icon:"wall"}]:[],...this.removable?[{id:"remove",label:n("wall.removeFromPlace"),icon:"trash",destructive:true}]:[]]}contextItems(){const t=this.store.value.state.isAdmin;return[{id:"pick",label:n("frame.pickImage"),icon:"library"},{id:"details",label:n("wall.ctxDetails"),icon:"info"},...t?[{id:"move",label:n("wall.ctxMove"),icon:"edit"},{id:"rotate",label:n("wall.rotate"),icon:"rotate",shortcut:"R"},...this.slots.length?[{id:"slot",label:n("wall.defaultSlot"),icon:"wall"}]:[],...this.removable?[{id:"remove",label:n("wall.removeFromPlace"),icon:"trash",shortcut:n("wall.keyDelete"),destructive:true}]:[]]:[]]}openContext(t,e,a){const s=this.renderRoot.querySelector(`.slot[data-id="${CSS.escape(t)}"]`);this.contextId=t,this.updateComplete.then(()=>{const o=s?.querySelector(".hit")??void 0;this.renderRoot.querySelector("af-menu.context")?.openAt(e,a,o)})}shownIds(){if(!this.labels||this.dragging||this.carrying)return[];const t=new Set(this.placements.map(e=>e.device_id));return[...new Set([this.selected,this.focused,this.hovered])].filter(e=>e&&t.has(e)&&this.entry(e))}onSlotEnter(t,e){t.pointerType==="touch"||this.carrying||(window.clearTimeout(this.hoverTimer),this.hovered!==e&&(this.hoverTimer=window.setTimeout(()=>this.hovered=e,J.dwell)))}onSlotLeave(t){t.pointerType!=="touch"&&(window.clearTimeout(this.hoverTimer),this.hoverTimer=window.setTimeout(()=>this.hovered="",J.hold))}onFocusIn(t,e){let a;try{a=t.target.matches(":focus-visible")}catch{a=false}a&&(this.focused=e)}probe(t){return this.renderRoot.querySelector(`.probe.${t}`)?.offsetWidth??0}visibleBox(t){const e=this.viewWindow(t),{w:a,h:s}=this.photoPx;return{x:e.x*a,y:e.y*s,w:e.w*a,h:e.h*s}}toneAt(t){const e=this.grids.get(this.background);if(e)return ze(e,t,this.photoPx);if(this.background)return{tone:"ink",mixed:false};const a=getComputedStyle(this).getPropertyValue("--af-surface-wall").trim(),s=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(a);return{tone:(s?Lt(parseInt(s[1],16),parseInt(s[2],16),parseInt(s[3],16)):1)>.179?"ink":"paper",mixed:false}}layoutLabels(){const t=this.shownIds();if(!t.length||!this.photoPx.w)return;const e=this.scaled.filter(y=>this.entry(y.device_id)),{w:a,h:s}=this.photoPx,o=y=>{const M=F(y,this.shape(y.device_id));return{x:M.x*a,y:M.y*s,w:M.w*a,h:M.h*s}},r=new Map(e.map(y=>[y.device_id,o(y)])),l=this.probe("gap"),v=this.probe("inset"),p=this.probe("tight"),c=this.photoEl?.getBoundingClientRect(),m=c?[...this.renderRoot.querySelectorAll(".mark")].map(y=>{const M=y.getBoundingClientRect();return{x:M.left-c.left,y:M.top-c.top,w:M.width,h:M.height}}):[],f=this.visibleBox(e),k={...this.labelPlaces},_=[],g=[a,s,f,l,v];for(const y of t){const M=this.renderRoot.querySelector(`af-wall-label[data-id="${CSS.escape(y)}"]`),C=r.get(y);if(!M||!C)continue;const P={w:M.offsetWidth,h:M.offsetHeight};if(!P.w){const $=M;$.hasUpdated||$.updateComplete?.then(()=>this.requestUpdate());continue}const T=[...r].filter(([$])=>$!==y).map(([,$])=>Pt($,v)),b=$e(C,P,f,[...T,...m,..._.map($=>Pt($,p))],{gap:l,inset:v}),I={x:b.x,y:b.y,w:P.w,h:P.h};_.push(I),k[y]={...b,...this.toneAt(I)},g.push(y,b,k[y].tone,k[y].mixed)}const z=JSON.stringify(g);z!==this.labelSig&&(this.labelSig=z,this.labelPlaces=k)}renderBackground(){const t=(a,s)=>h`<div class="bg ${s}">
        <img
          class=${this.loaded[a]||Tt(a)?"loaded":""}
          src=${a}
          alt=""
          draggable="false"
          @error=${()=>{this.failed={...this.failed,[a]:true},B(this,"wall-photo-failed",a)}}
          @load=${o=>{Pe(a),this.grids.has(a)||this.grids.set(a,Ie(o.target)),this.labelSig="",this.loaded={...this.loaded,[a]:true}}}
        />
      </div>`,e=(a,s)=>this.failed[a]?h`<div class="bg"><div class="plain"></div></div>`:t(a,s);return h`${this.previousBackground?e(this.previousBackground,"prev"):x}
    ${this.background?e(this.background,"current"):h`<div class="bg"><div class="plain"></div></div>`}`}renderGuide(t){const e=s=>`${(s*100).toFixed(3)}%`;if(t.kind==="line"){const s=t.axis==="x"?{left:e(t.pos),top:e(t.from),height:e(t.to-t.from)}:{top:e(t.pos),left:e(t.from),width:e(t.to-t.from)};return h`<div class="guide ${t.axis} ${t.dashed?"dashed":""}" style=${O(s)}></div>`}const a=t.axis==="x"?{left:e(t.from),width:e(t.to-t.from),top:e(t.at)}:{top:e(t.from),height:e(t.to-t.from),left:e(t.at)};return h`<div class="guide gap ${t.axis==="x"?"y":"x"}" style=${O(a)}></div>`}renderSlot(t,e){const a=this.store.value,s=this.entry(t.device_id);if(!s)return x;const o=s.info,r=this.tick.now,l=a.activeDelivery(o.device_id),v=a.state.externalChange[o.device_id],p=pt({entry:s,delivery:l,externalAt:v,nowMs:r}),c=this.progress?le(l,s.confirm_stats,r):null,m=s.status?.online,f=s.status?m===false?"offline":s.current_url?"idle":"empty":"loading",k=Zt(o.mounting),_=F(t,this.shape(o.device_id)),g=this.selected===o.device_id,z=this.editing&&g,y=gt(s,a.state.frames,a.state.home,nt()),M=this.roomOf(o.area_id),C=M?this.roomText(M):"",P=M?s.current_title?n("wall.frameAria",{name:y,room:C,title:s.current_title,state:p.text}):n("wall.frameAriaNoTitle",{name:y,room:C,state:p.text}):s.current_title?n("wall.frameAriaNoRoom",{name:y,title:s.current_title,state:p.text}):n("wall.frameAriaNoRoomNoTitle",{name:y,state:p.text}),T=Ct(s,l,a.lastDelivery(o.device_id),a.state.dismissed).kind,b={left:`${(t.x*100).toFixed(3)}%`,top:`${(t.y*100).toFixed(3)}%`,width:`${(t.width*100).toFixed(3)}%`},I=_.y<.1;return h`<div
      class="slot ${this.fresh.has(o.device_id)?"fresh":""} ${g?"selected":""} ${this.dragging===o.device_id?"dragging":""} ${this.dropTarget===o.device_id?"drop":""}"
      data-id=${o.device_id}
      style=${O(b)}
      @pointerdown=${$=>this.onSlotDown($,t)}
      @pointerenter=${$=>this.onSlotEnter($,o.device_id)}
      @pointerleave=${$=>this.onSlotLeave($)}
      @contextmenu=${$=>this.onContext($,o.device_id)}
    >
      <af-thumb
        class="hit"
        bare
        ?pressed=${this.interactive}
        ?selected=${g}
        ?disabled=${!this.interactive}
        label=${P}
        @focusin=${$=>this.onFocusIn($,o.device_id)}
        @focusout=${()=>this.focused===o.device_id&&(this.focused="")}
        @click=${$=>{$.stopPropagation(),this.interactive&&(this.editing?g||B(this,"wall-select",o.device_id):B(this,"wall-select",g?"":o.device_id))}}
      >
        <div class="lift" slot="media">
          <af-frame
            shadow
            orientation=${k}
            gen=${q(o).gen}
            size=${q(o).size}
            color=${q(o).color}
            src=${s.current_url??""}
            avg-color=${s.avg_color??""}
            alt=${s.current_title??""}
            .mat=${o.mat_percent}
            state=${f}
            hairline=${c?.color??""}
            hairline-fill=${c?.fill??1}
            .arrival=${this.progress?Wt(a.lastDelivery(o.device_id),s.confirm_stats,r):null}
            .sweep=${v===void 0||r-v>6e3}
          ></af-frame>
        </div>
      </af-thumb>
      ${T==="failed"?h`<span class="mark failed" aria-hidden="true"></span>`:x}
      ${z?h`<div class="handles">
              ${["nw","ne","sw","se"].map($=>h`<af-resize-handle
                  corner=${$}
                  pointer-only
                  label=${n("wall.resizeHandle",{frame:o.name})}
                  @pointerdown=${it=>this.onHandleDown(it,t,$)}
                ></af-resize-handle>`)}
            </div>
            <div class="chips ${I?"below":""}" role="group" aria-label=${n("wall.frameOptions",{frame:o.name})}>
              <af-icon-button size="sm" tone="on-image" icon="rotate" label=${n("wall.rotateFrame",{frame:o.name})} @click=${()=>this.act("rotate",o.device_id)}></af-icon-button>
              ${this.touch?h`<af-icon-button size="sm" tone="on-image" icon="more" label=${n("wall.frameOptions",{frame:o.name})} @click=${()=>B(this,"wall-menu",o.device_id)}></af-icon-button>`:h`<af-menu
                    anchor=".slot"
                    placement="bottom-end"
                    distance="14"
                    .items=${this.menuItems()}
                    label=${n("wall.frameOptions",{frame:o.name})}
                    @af-select=${$=>this.act($.detail.id,o.device_id)}
                  >
                    <af-icon-button slot="trigger" size="sm" tone="on-image" icon="more" label=${n("wall.frameOptions",{frame:o.name})}></af-icon-button>
                  </af-menu>`}
            </div>`:x}
    </div>`}frameMenu(){return this.menuItems()}onContext(t,e){if(this.interactive){if(this.touch){if(!this.store.value.state.isAdmin)return;t.preventDefault(),B(this,"wall-menu",e);return}t.preventDefault(),this.editing&&this.selected!==e&&B(this,"wall-select",e),this.openContext(e,t.clientX,t.clientY)}}roomOf(t){if(!t)return null;for(const e of this.store.value.house().sections){const a=e.rooms.find(s=>s.area.area_id===t);if(a)return{area:a.area.name,floor:e.floor?.name??null}}return null}roomText(t){return t.floor&&this.store.value.state.home.floors.length>1?`${t.area}, ${t.floor}`:t.area}renderLabel(t){const e=this.store.value,a=this.entry(t.device_id);if(!a)return x;const s=this.labelPlaces[t.device_id],o=this.roomOf(a.info.area_id),r=Ct(a,e.activeDelivery(t.device_id),e.lastDelivery(t.device_id),e.state.dismissed),l=s?ke(s.side,vt.menu):{dx:0,dy:0},v=this.shownIds().includes(t.device_id);return h`<af-wall-label
      class="${v?"on":""} ${t.device_id===this.selected?"selected":""}"
      data-id=${t.device_id}
      name=${gt(a,e.state.frames,e.state.home,nt())}
      .area=${o?.area??null}
      .floor=${o?.floor??null}
      .floors=${e.state.home.floors.length}
      .kind=${r.kind}
      text=${r.text}
      tone=${s?.tone??"ink"}
      ?mixed=${s?.mixed??false}
      ?narrow=${this.touch}
      style=${O({left:s?`${s.x.toFixed(1)}px`:"0",top:s?`${s.y.toFixed(1)}px`:"0","--dx":`${l.dx}px`,"--dy":`${l.dy}px`})}
    ></af-wall-label>`}async dropIn(){await this.updateComplete;const t=[...this.renderRoot.querySelectorAll(".slot .lift")];await Promise.all(t.map((e,a)=>mt(e,[{opacity:0,transform:`translateY(${-vt.push}px)`},{opacity:1,transform:"none"}],{duration:J.image,easing:ut.out,delay:a*90,fill:"backwards"})))}viewWindow(t){if(this.zoom&&this.zoomWin)return this.zoomWin;const e=this.box.wide;if(!e&&!this.crop)return{x:0,y:0,w:1,h:1};const a=t.map(s=>F(s,this.shape(s.device_id)));return e?Re(a,this.box.aspect):Ot(a,this.aspect)}render(){const t=this.store.value,e=this.scaled.filter(r=>t.frame(r.device_id)),a=this.viewWindow(e),s={left:`${(-a.x/a.w*100).toFixed(4)}%`,top:`${(-a.y/a.h*100).toFixed(4)}%`,width:`${(100/a.w).toFixed(4)}%`,height:`${(100/a.h).toFixed(4)}%`},o=!!this.background&&!!this.failed[this.background];return h`<div
      class="fit"
      @click=${r=>{this.interactive&&!r.target.closest?.(".slot")&&B(this,"wall-select","")}}
    >
      <div
        class="viewport ${this.editing?"edit":""} ${this.zoom?"zoom":""} ${this.labels?"":"labels-off"} ${o?"missing":""}"
        role="group"
        aria-label=${n("wall.stage",{place:this.placeName})}
        @keydown=${this.onKey}
        @pointermove=${this.onMove}
        @pointerup=${this.onUp}
        @pointercancel=${this.onUp}
      >
        <div class="probes" aria-hidden="true"><i class="probe gap"></i><i class="probe inset"></i><i class="probe tight"></i></div>
        <div class="photo ${this.background?"on-photo":""}" style=${O(s)}>
          ${this.renderBackground()}
          <div class="layer">
            ${this.markFresh(e.map(r=>r.device_id))}${ce(e,r=>r.device_id,(r,l)=>this.renderSlot(r,l))}
            ${this.labels?e.map(r=>this.renderLabel(r)):x}
            <div class="guides" aria-hidden="true">${this.guides.map(r=>this.renderGuide(r))}</div>
          </div>
        </div>
      </div>
      <af-menu
        class="context"
        .items=${this.contextItems()}
        label=${n("wall.frameOptions",{frame:this.store.value.frame(this.contextId)?.info.name??""})}
        @af-select=${r=>this.act(r.detail.id,this.contextId)}
      ></af-menu>
    </div>`}};d([u()],w.prototype,"background",void 0);d([u({attribute:false})],w.prototype,"placements",void 0);d([u({attribute:false})],w.prototype,"wallMm",void 0);d([u({attribute:false})],w.prototype,"slots",void 0);d([u({attribute:false})],w.prototype,"areas",void 0);d([u({type:Boolean,reflect:true})],w.prototype,"editing",void 0);d([u()],w.prototype,"selected",void 0);d([u({type:Boolean})],w.prototype,"labels",void 0);d([u({type:Boolean})],w.prototype,"progress",void 0);d([u({type:Boolean})],w.prototype,"crop",void 0);d([u({type:Number})],w.prototype,"aspect",void 0);d([u({type:Boolean,reflect:true})],w.prototype,"fill",void 0);d([u({type:Boolean,reflect:true})],w.prototype,"touch",void 0);d([u({type:Boolean})],w.prototype,"interactive",void 0);d([u({type:Boolean})],w.prototype,"removable",void 0);d([u({attribute:"drop-target"})],w.prototype,"dropTarget",void 0);d([u({type:Boolean})],w.prototype,"carrying",void 0);d([u({attribute:"place-name"})],w.prototype,"placeName",void 0);d([u({attribute:"stage-radius"})],w.prototype,"stageRadius",void 0);d([u({type:Boolean})],w.prototype,"zoom",void 0);d([S()],w.prototype,"guides",void 0);d([S()],w.prototype,"dragging",void 0);d([S()],w.prototype,"photoPx",void 0);d([S()],w.prototype,"labelPlaces",void 0);d([S()],w.prototype,"hovered",void 0);d([S()],w.prototype,"focused",void 0);d([S()],w.prototype,"previousBackground",void 0);d([S()],w.prototype,"loaded",void 0);d([S()],w.prototype,"failed",void 0);d([S()],w.prototype,"viewPx",void 0);d([S()],w.prototype,"zoomWin",void 0);d([j(".photo")],w.prototype,"photoEl",void 0);d([j(".viewport")],w.prototype,"viewportEl",void 0);d([S()],w.prototype,"contextId",void 0);w=d([H("af-wall-stage")],w);export{ia as n,sa as r,ca as t};
