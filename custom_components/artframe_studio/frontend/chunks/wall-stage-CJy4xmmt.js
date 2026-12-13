import{b as Y,i as G,m as J,r as P,A as Q,S as ft,bi as Z,bj as tt,ak as Xt,t as n,ao as Yt,o as z,l as R,bk as lt,bl as Ft,e as dt,bm as L,bn as W,f as h,c as $,bo as Gt,bp as Jt,bq as Qt,Q as Vt,O as vt,a5 as ct,j as V,n as v,P as mt,T as qt,a as Zt,I as te,aa as ee,Y as j,X as ae,Z as Wt,x as ht,a6 as ie,a0 as se,aJ as oe,br as Nt,s as gt,B as q,bs as wt,bt as yt,bu as et,bv as bt,h as xt,bw as re,v as ne,p as $t,E as kt,q as at,ai as le,D as _t,J as de,bx as ce,aV as he,aG as Mt,U as pe,by as fe,aq as ue}from"./main-CL3v-DH4.js";import{f as Lt,E as ve}from"./strings-DEeOxG4D.js";import"./af-frame-label-BRctDTKx.js";import"./strings-Dy3Imtlh.js";import{i as me}from"./sleep-logic-CptCaLlg.js";import"./strings-BzXE4hjY.js";import{o as ge,c as we}from"./model-y_8EX5ec.js";import{z as ye}from"./shows-logic-SlsTZJ2W.js";import{c as Pt}from"./logic-DYrzdz6H.js";import"./af-confirm-CuNK2g8y.js";import"./af-resize-handle-D6sP8kHj.js";import"./af-segmented-BHZTq3c-.js";import{a as be}from"./af-drag-ghost-BeYbcrCs.js";function ha(t){return t.closest("section.layer")}function pa(t,e){let a=t.getRootNode();for(let i=0;i<8&&a;i+=1){const s=a.querySelector?.(e);if(s)return s;const o=a.host;if(!o)return null;a=o.getRootNode()}return null}var xe=Object.defineProperty,$e=Object.getOwnPropertyDescriptor,A=(t,e,a,i)=>{for(var s=i>1?void 0:i?$e(e,a):e,o=t.length-1,r;o>=0;o--)(r=t[o])&&(s=(i?r(e,a,s):r(s))||s);return i&&s&&xe(e,a,s),s};const ke="wand-sideboard",_e="image/*";function ot(t){return t.x1===0&&t.x2===1&&t.y1===t.y2}function zt(t,e){const a=t.measure??null,i=t.crop??(e?lt(e.w,e.h):{x:0,y:0,w:1,h:1}),s=a&&!ot(a)?{x1:a.x1,y1:a.y1,x2:a.x2,y2:a.y2}:{x1:.3,y1:.6,x2:.7,y2:.6},o=a?Ft(a)??vt:vt;return{name:R(t.name),crop:i,mode:a&&!ot(a)?"line":"width",widthM:o/1e3,line:s,lineCm:a&&!ot(a)?Math.round(a.mm/10):Math.round(o*Math.hypot(s.x2-s.x1,(s.y2-s.y1)/L)/10),free:t.free_areas?.[0]??null}}function It(t){return t.mode==="width"?{x1:0,y1:.5,x2:1,y2:.5,mm:Math.round(t.widthM*1e3)}:{...t.line,mm:Math.round(t.lineCm*10)}}function St(t){return new Intl.ListFormat(ct(),{type:"conjunction"}).format(t)}let B=class extends Q{constructor(){super(...arguments),this.editingId="",this.fresh=false,this.step="crop",this.draft=null,this.natural=null,this.deletingId="",this.busy=false,this.uploading=false,this.replacing=false,this.store=new ft(this),this.onMove=t=>{const e=this.drag,a=this.draft;if(!e||!a)return;const i=this.at(t),s=i.x-e.x0,o=i.y-e.y0;e.kind==="crop"&&e.box?this.draft={...a,crop:Z(e.box,s,o)}:e.kind==="crop-size"&&e.box?this.draft={...a,crop:tt(e.box,i.x,i.y,this.cropRatio())}:e.kind==="free"&&e.box?this.draft={...a,free:Z(e.box,s,o)}:e.kind==="free-size"&&e.box?this.draft={...a,free:tt(e.box,i.x,i.y)}:e.kind==="start"?this.draft={...a,line:{...a.line,x1:i.x,y1:i.y}}:e.kind==="end"&&(this.draft={...a,line:{...a.line,x2:i.x,y2:i.y}})},this.onUp=()=>{this.drag=void 0}}entry(t){return this.store.value.state.backgrounds.find(e=>e.id===t&&!e.shipped)}get isUploading(){return this.uploading}pick(){this.replacing=false,this.fileInput?.click()}uploadFailed(t){const e=Xt(t);e.code!=="aborted"&&this.store.value.toast(n("wall.photo.uploadError",{reason:Yt(e)}),{tone:"red"})}async add(t){if(!(!t||!this.store.value.state.isAdmin||this.uploading)){if(Pt(t)){this.store.value.toast(n("wall.photo.type"),{tone:"red"});return}this.uploading=true,z(this,"wall-photo-busy",true);try{const e=await this.store.value.actions.uploadBackground(t,ge(this.store.value.state.backgrounds,n("wall.photo.defaultName")));this.edit(e.id,true)}catch(e){this.uploadFailed(e)}finally{this.uploading=false,z(this,"wall-photo-busy",false)}}}edit(t,e=false){const a=this.entry(t);a&&(this.editingId=t,this.fresh=e,this.natural=null,this.step=e||!a.measure?"crop":"scale",this.draft=zt(a,null))}askDelete(t){this.entry(t)&&(this.deletingId=t)}close(){const t=this.editingId,e=this.fresh;this.editingId="",this.draft=null,e&&this.entry(t)&&z(this,"wall-photo-ready",t)}onFile(t){const e=t.target,a=e.files?.[0];e.value="",this.replacing?this.replace(a):this.add(a)}async replace(t){const e=this.entry(this.editingId);if(!(!t||!e)){if(Pt(t)){this.store.value.toast(n("wall.photo.type"),{tone:"red"});return}this.uploading=true;try{const a=await this.store.value.actions.uploadBackground(t,R(e.name),{replace:e.id}),i=this.draft?.name??R(a.name);this.natural=null,this.draft={...zt(a,null),name:i},this.step="crop"}catch(a){this.uploadFailed(a)}finally{this.uploading=false}}}onOriginal(t){const e=t.target;if(!e.naturalWidth||this.natural)return;this.natural={w:e.naturalWidth,h:e.naturalHeight};const a=this.entry(this.editingId);a&&!a.crop&&this.draft&&(this.draft={...this.draft,crop:lt(this.natural.w,this.natural.h)})}widthMm(){return this.draft?Ft(It(this.draft)):null}async save(){const t=this.entry(this.editingId),e=this.draft;if(!t||!e||this.busy||this.widthMm()===null)return;const a=e.name.trim();if(!a)return;const i=(o,r)=>!!o&&!!r&&["x","y","w","h"].every(d=>Math.abs(o[d]-r[d])<1e-4),s={...a!==R(t.name)?{name:a}:{},...i(e.crop,t.crop??(this.natural?lt(this.natural.w,this.natural.h):e.crop))?{}:{crop:e.crop},measure:It(e),free_area:e.free};this.busy=true;try{await this.store.value.actions.updateBackground(t.id,s),this.store.value.toast(n("wall.photo.saved")),this.close()}catch(o){this.store.value.toast(n("wall.photo.error",{reason:dt(o)}),{tone:"red"})}finally{this.busy=false}}placesOn(t){return this.store.value.state.places.filter(e=>e.background_id===t).map(e=>e.name)}fallbackName(){const t=this.store.value.state.backgrounds.find(e=>e.id===ke);return t?R(t.name):""}async deletePhoto(){const t=this.entry(this.deletingId);if(!t||this.busy)return;const e=this.placesOn(t.id);this.busy=true;try{const a=await this.store.value.actions.deleteBackground(t.id),i=R(t.name),s=St(e),o=this.fallbackName();this.store.value.toast(a.length===0?n("wall.photo.deleted",{name:i}):n(a.length===1?"wall.photo.deletedOne":"wall.photo.deletedMany",{name:i,places:s,fallback:o})),this.editingId===t.id&&(this.editingId="",this.draft=null),this.deletingId="",z(this,"wall-photo-deleted",{id:t.id,moved:a})}catch(a){this.store.value.toast(n("wall.photo.error",{reason:dt(a)}),{tone:"red"})}finally{this.busy=false}}at(t){const e=this.boardEl?.getBoundingClientRect();return!e||!e.width?{x:0,y:0}:{x:Math.min(1,Math.max(0,(t.clientX-e.left)/e.width)),y:Math.min(1,Math.max(0,(t.clientY-e.top)/e.height))}}start(t,e){if(!this.draft)return;e.preventDefault(),e.stopPropagation(),e.currentTarget.setPointerCapture?.(e.pointerId);const a=this.at(e);this.drag={kind:t,x0:a.x,y0:a.y,box:t.startsWith("crop")?this.draft.crop:this.draft.free??void 0,line:this.draft.line}}cropRatio(){return this.natural?this.natural.w/this.natural.h/L:1}nudge(t,e){const a=this.draft;if(!a)return;const i=e.detail.big?.1:.01,s=e.detail.dx*i,o=e.detail.dy*i,r=d=>Math.min(1,Math.max(0,d));t==="crop-size"?this.draft={...a,crop:tt(a.crop,a.crop.x+a.crop.w+s,a.crop.y+a.crop.h+o,this.cropRatio())}:t==="free-size"&&a.free?this.draft={...a,free:tt(a.free,a.free.x+a.free.w+s,a.free.y+a.free.h+o)}:t==="start"?this.draft={...a,line:{...a.line,x1:r(a.line.x1+s),y1:r(a.line.y1+o)}}:t==="end"&&(this.draft={...a,line:{...a.line,x2:r(a.line.x2+s),y2:r(a.line.y2+o)}})}boxKey(t,e){const a={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],i=this.draft;if(!a||!i)return;e.preventDefault();const s=e.shiftKey?.1:.01;t==="crop"?this.draft={...i,crop:Z(i.crop,a[0]*s,a[1]*s)}:i.free&&(this.draft={...i,free:Z(i.free,a[0]*s,a[1]*s)})}pct(t){return`${(t*100).toFixed(3)}%`}boxStyle(t){return{left:this.pct(t.x),top:this.pct(t.y),width:this.pct(t.w),height:this.pct(t.h)}}renderBox(t,e){const a=t==="crop"?"crop-size":"free-size";return h`<div
      class="box ${t}"
      style=${W(this.boxStyle(e))}
      tabindex="0"
      role="group"
      aria-label=${n(t==="crop"?"wall.photo.cropBox":"wall.photo.freeBox")}
      @pointerdown=${i=>this.start(t,i)}
      @keydown=${i=>this.boxKey(t,i)}
    >
      <af-resize-handle
        corner="se"
        label=${n(t==="crop"?"wall.photo.cropHandle":"wall.photo.freeHandle")}
        @pointerdown=${i=>this.start(a,i)}
        @af-nudge=${i=>this.nudge(a,i)}
      ></af-resize-handle>
    </div>`}renderPoint(t,e,a){return h`<span class="point" style=${W({left:this.pct(e),top:this.pct(a)})}>
      <af-resize-handle
        corner="se"
        label=${n(t==="start"?"wall.photo.lineStart":"wall.photo.lineEnd")}
        @pointerdown=${i=>this.start(t,i)}
        @af-nudge=${i=>this.nudge(t,i)}
      ></af-resize-handle>
    </span>`}renderBoard(t,e){const a=t.original_url??t.url,i=this.step==="crop",s=i?this.natural?this.natural.w/this.natural.h:L:L,o=e.line;return h`<div class="board" style=${W({"--_ar":String(s)})} @pointermove=${this.onMove} @pointerup=${this.onUp} @pointercancel=${this.onUp}>
      <img
        class=${i?"":"cropped"}
        src=${a}
        alt=""
        draggable="false"
        style=${i?"":W(Gt(e.crop))}
        @load=${r=>this.onOriginal(r)}
      />
      ${i&&this.natural?this.renderBox("crop",e.crop):$}
      ${this.step==="scale"&&e.mode==="line"?h`<svg class="line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <line class="edge" x1=${o.x1*100} y1=${o.y1*100} x2=${o.x2*100} y2=${o.y2*100}></line>
                <line class="ink" x1=${o.x1*100} y1=${o.y1*100} x2=${o.x2*100} y2=${o.y2*100}></line>
              </svg>
              ${this.renderPoint("start",o.x1,o.y1)}${this.renderPoint("end",o.x2,o.y2)}`:$}
      ${this.step==="free"&&e.free?this.renderBox("free",e.free):$}
    </div>`}renderScale(t){const e=[{id:"width",label:n("wall.photo.modeWidth")},{id:"line",label:n("wall.photo.modeLine")}],a=this.widthMm();return h`<p class="help">${n("wall.photo.scaleHelp")}</p>
      <af-segmented
        label=${n("wall.photo.scaleMode")}
        .options=${e}
        value=${t.mode}
        @af-change=${i=>this.draft={...t,mode:i.detail}}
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
              .min=${Jt/1e3}
              .max=${Qt/1e3}
              .step=${.1}
              .value=${String(t.widthM)}
              @af-input=${i=>this.draft={...t,widthM:Number(i.detail)}}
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
                @af-input=${i=>this.draft={...t,lineCm:Number(i.detail)}}
              ></af-field>`}
      <p class="result ${a===null?"bad":""}" role="status">
        ${a===null?n("wall.photo.resultBad"):n("wall.photo.result",{m:Vt(a/1e3,{minimumFractionDigits:1,maximumFractionDigits:1})})}
      </p>`}renderFree(t){return h`<p class="help">${n("wall.photo.freeHelp")}</p>
      <div class="row">
        ${t.free?h`<af-button class="free-all" variant="quiet" size="sm" @click=${()=>this.draft={...t,free:null}}
                >${n("wall.photo.freeAll")}</af-button
              >`:h`<af-button class="free-mark" size="sm" icon="crop" @click=${()=>this.draft={...t,free:{x:.1,y:.05,w:.8,h:.6}}}
                >${n("wall.photo.freeMark")}</af-button
              >`}
      </div>`}renderEditor(){const t=this.entry(this.editingId),e=this.draft;if(!t||!e)return $;const a=[{id:"crop",label:n("wall.photo.stepCrop")},{id:"scale",label:n("wall.photo.stepScale")},{id:"free",label:n("wall.photo.stepFree")}],i=["crop","scale","free"],s=this.step==="free",o=!!e.name.trim()&&this.widthMm()!==null;return h`<div class="editor">
        <af-field
          class="name"
          label=${n("wall.photo.name")}
          .value=${e.name}
          maxlength="80"
          ?error=${!e.name.trim()}
          @af-input=${r=>this.draft={...e,name:r.detail}}
        ></af-field>
        <af-segmented
          class="steps"
          label=${n("wall.photo.steps")}
          .options=${a}
          value=${this.step}
          @af-change=${r=>this.step=r.detail}
        ></af-segmented>
        ${this.step==="crop"?h`<p class="help">${n("wall.photo.cropHelp")}</p>`:$} ${this.renderBoard(t,e)}
        ${this.step==="scale"?this.renderScale(e):this.step==="free"?this.renderFree(e):$}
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
      ${s?$:h`<af-button slot="footer" class="next" @click=${()=>this.step=i[i.indexOf(this.step)+1]??"free"}
              >${n("wall.photo.next")}</af-button
            >`}
      <af-button slot="footer" class="save" variant="primary" ?disabled=${!o} ?loading=${this.busy} @click=${()=>void this.save()}
        >${n("wall.photo.save")}</af-button
      >`}renderDelete(){const t=this.deletingId?this.entry(this.deletingId):void 0,e=t?this.placesOn(t.id):[],a=t?e.length===0?n("wall.photo.deleteUnused"):n(e.length===1?"wall.photo.deleteUsedOne":"wall.photo.deleteUsedMany",{places:St(e),fallback:this.fallbackName()}):"";return h`<af-confirm
      ?open=${!!t}
      heading=${t?n("wall.photo.deleteTitle",{name:R(t.name)}):""}
      text=${a}
      confirm-label=${n("wall.photo.deleteConfirm")}
      ?busy=${this.busy}
      @af-cancel=${()=>this.deletingId=""}
      @af-confirm=${()=>void this.deletePhoto()}
    ></af-confirm>`}render(){return h`<input type="file" hidden accept=${_e} @change=${t=>this.onFile(t)} />
      <af-dialog size="lg" heading=${n("wall.photo.editTitle")} ?open=${!!this.editingId} @af-close=${()=>this.close()}>${this.renderEditor()}</af-dialog>
      ${this.renderDelete()}`}};B.styles=[Y,G`:host{display: contents;}.editor{display: flex;flex-direction: column;gap: var(--af-space-4);padding: 0 var(--af-space-6);}.help{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}.result{margin: 0;font: var(--af-type-ui);}.result.bad{color: var(--af-danger-text);}.board{position: relative;align-self: center;width: min(100%, calc(var(--af-measure) * 0.6 * var(--_ar)));aspect-ratio: var(--_ar);overflow: hidden;border-radius: var(--af-radius-xs);background: var(--af-surface-sunken);touch-action: none;user-select: none;-webkit-user-select: none;}.board img{position: absolute;inset: 0;width: 100%;height: 100%;pointer-events: none;-webkit-user-drag: none;}.board img.cropped{inset: auto;}.box{position: absolute;outline: var(--af-rule-w) solid var(--af-wall-selected);box-shadow: 0 0 0 calc(var(--af-rule-w) + var(--af-line-w)) var(--af-wall-selected-edge), 0 0 0 calc(var(--af-measure) * 4) var(--af-scrim);cursor: move;touch-action: none;}.point{position: absolute;width: 0;height: 0;}svg.line{position: absolute;inset: 0;width: 100%;height: 100%;overflow: visible;pointer-events: none;}svg.line line{vector-effect: non-scaling-stroke;}svg.line .edge{stroke: var(--af-wall-selected-edge);stroke-width: calc(var(--af-rule-w) * 2 + var(--af-line-w) * 2);}svg.line .ink{stroke: var(--af-wall-selected);stroke-width: var(--af-rule-w);}.row{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-3);}.photo-actions{padding-top: var(--af-space-2);border-top: var(--af-border);}`];A([J("input[type=file]")],B.prototype,"fileInput",2);A([J(".board")],B.prototype,"boardEl",2);A([P()],B.prototype,"editingId",2);A([P()],B.prototype,"fresh",2);A([P()],B.prototype,"step",2);A([P()],B.prototype,"draft",2);A([P()],B.prototype,"natural",2);A([P()],B.prototype,"deletingId",2);A([P()],B.prototype,"busy",2);A([P()],B.prototype,"uploading",2);B=A([V("af-wall-photos")],B);var Me=Object.defineProperty,Pe=Object.getOwnPropertyDescriptor,E=(t,e,a,i)=>{for(var s=i>1?void 0:i?Pe(e,a):e,o=t.length-1,r;o>=0;o--)(r=t[o])&&(s=(i?r(e,a,s):r(s))||s);return i&&s&&Me(e,a,s),s};let O=class extends Q{constructor(){super(...arguments),this.backgrounds=[],this.plain=false,this.hasExtra=false,this.value="",this.label="",this.manage=false,this.dropping=false,this.uploading=false,this.onDrag=t=>{!this.manage||!t.dataTransfer?.types.includes("Files")||(t.preventDefault(),t.dataTransfer.dropEffect="copy",this.dropping=true)},this.onDrop=t=>{this.manage&&(t.preventDefault(),this.dropping=false,this.photos?.add(t.dataTransfer?.files?.[0]))}}ownItems(){return[{id:"edit",label:n("wall.photo.edit"),icon:"pencil"},{id:"delete",label:n("wall.photo.delete"),icon:"trash",destructive:true}]}render(){return h`<ul
        class="grid"
        role="radiogroup"
        aria-label=${this.label}
        @dragover=${this.onDrag}
        @dragleave=${t=>{t.currentTarget.contains(t.relatedTarget)||(this.dropping=false)}}
        @drop=${this.onDrop}
      >
        ${this.backgrounds.map(t=>h`<li role="none">
              <af-thumb radio selectable ratio="3/2" ?selected=${t.id===this.value} label=${R(t.name)} @click=${()=>z(this,"af-change",t.id)}>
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
                    </af-menu>`:$}
            </li>`)}
        ${this.plain?h`<li role="none">
                <af-thumb radio selectable ratio="3/2" ?selected=${this.value===mt} label=${n("wall.plain")} @click=${()=>z(this,"af-change",mt)}>
                  <div slot="media" class="plain"></div>
                  <span slot="caption" class="name">${n("wall.plain")}</span>
                </af-thumb>
              </li>`:$}
        ${this.manage?h`<li role="none">
                <af-thumb class="add" ratio="3/2" label=${n("wall.photo.upload")} ?disabled=${this.uploading} @click=${()=>this.photos?.pick()}>
                  <span slot="media" class="add-face"
                    >${this.uploading?h`<af-spinner></af-spinner>`:h`<af-icon name="upload"></af-icon>`}${this.dropping?n("wall.photo.drop"):this.uploading?n("wall.uploading"):n("wall.photo.uploadHint")}</span
                  >
                  <span slot="caption" class="name">${n("wall.photo.uploadTile")}</span>
                </af-thumb>
              </li>`:$}
        <li class="extra" ?hidden=${!this.hasExtra}>
          <slot name="extra" @slotchange=${t=>this.hasExtra=t.target.assignedElements().length>0}></slot>
        </li>
      </ul>
      ${this.manage?h`<af-wall-photos
              @wall-photo-busy=${t=>this.uploading=t.detail}
              @wall-photo-ready=${t=>z(this,"af-change",t.detail)}
            ></af-wall-photos>`:$}`}};O.styles=[Y,G`:host{display: block;}.grid{display: grid;grid-template-columns: repeat(2, minmax(0, 1fr));gap: var(--af-space-4) var(--af-space-3);margin: 0;padding: 0;list-style: none;}:host([compact]) .grid{grid-template-columns: repeat(2, minmax(0, 1fr));}li{position: relative;min-width: 0;}af-thumb img{object-fit: cover;-webkit-user-drag: none;}.name{font: var(--af-type-ui);}af-thumb[selected] .name{font: var(--af-type-ui-strong);}.extra[hidden]{display: none;}.own-menu{position: absolute;top: var(--af-space-2);right: var(--af-space-2);z-index: var(--af-z-raised);}.add-face{position: absolute;inset: 0;display: grid;place-content: center;justify-items: center;gap: var(--af-space-1);padding: var(--af-space-2);background: var(--af-surface-sunken);color: var(--af-text-2);font: var(--af-type-meta);text-align: center;}:host([dropping]) .add-face{outline: var(--af-border-drop);outline-offset: calc(-1 * var(--af-rule-w));}.plain{background: linear-gradient(to bottom, transparent 0 86%, var(--af-line-on-text) 86% 100%), linear-gradient(to bottom, transparent 0 86%, var(--af-line-strong) 86% calc(86% + var(--af-line-w)), transparent calc(86% + var(--af-line-w))), var(--af-surface-sunken);}`];E([v({attribute:false})],O.prototype,"backgrounds",2);E([v({type:Boolean})],O.prototype,"plain",2);E([P()],O.prototype,"hasExtra",2);E([v()],O.prototype,"value",2);E([v()],O.prototype,"label",2);E([v({type:Boolean})],O.prototype,"manage",2);E([v({type:Boolean,reflect:true})],O.prototype,"dropping",2);E([P()],O.prototype,"uploading",2);E([J("af-wall-photos")],O.prototype,"photos",2);O=E([V("af-wall-backgrounds")],O);var ze=Object.defineProperty,Ie=Object.getOwnPropertyDescriptor,K=(t,e,a,i)=>{for(var s=i>1?void 0:i?Ie(e,a):e,o=t.length-1,r;o>=0;o--)(r=t[o])&&(s=(i?r(e,a,s):r(s))||s);return i&&s&&ze(e,a,s),s};function Se(t){return t.hold==="open"?n("sched.sleep.tlHoldOpen"):t.hold==="date"&&t.away?n("sched.sleep.awayTitle",{date:me(t.on)}):t.hold==="time"&&t.until?n("wall.restsUntil",{time:t.until}):t.hold?n("sched.sleep.holdTitle"):t.until?n("wall.restsUntil",{time:t.until}):n("wall.restsAllDay")}let U=class extends Q{constructor(){super(...arguments),this.deviceId="",this.basePath="",this.narrow=false,this.canPick=false,this.canRemove=false,this.store=new ft(this),this.tick=new qt(this),this.size=new Zt(this)}async command(t){try{await this.store.value.actions.frameCommand(this.deviceId,t)}catch(e){this.store.value.toast(n("wall.commandFailed",{reason:dt(e)}),{tone:"red"})}}render(){const t=this.store.value,e=t.frame(this.deviceId);if(!e)return $;const a=e.info,i=this.tick.now,s=t.activeDelivery(a.device_id),o=Lt({entry:e,delivery:s,externalAt:t.state.externalChange[a.device_id],nowMs:i}),r=e.status?.online,d=e.status?r===false?"offline":e.current_url?"idle":"empty":"loading",y=te(a.mounting),c=e.status?.battery,l=ye(a.device_id,this.store.value.state),f=a.capabilities.battery!=="unsupported"&&c!==null&&c!==void 0,p=a.capabilities.next_previous==="supported",b=o.kind==="stale",m=ee(j(a)).w/ae(this.store.value.state.frames),_=we(a.device_id,this.store.value.state.places,this.store.value.state.sleep.plans,this.tick.now,this.store.value.state.sleep.holds);return h`<div class="detail">
      <div class="board">
        <af-frame
          style=${`--_r:${m}`}
          shadow
          orientation=${y}
          gen=${j(a).gen}
          size=${j(a).size}
          color=${j(a).color}
          src=${e.current_url??""}
          avg-color=${e.avg_color??""}
          alt=${e.current_title??""}
          .mat=${a.mat_percent}
          state=${d}
          .arrival=${Wt(t.lastDelivery(a.device_id),e.confirm_stats,i)}
        ></af-frame>
      </div>
      <af-frame-label class="state" device-id=${a.device_id}></af-frame-label>
      ${s?h`<af-ticket narrow static .delivery=${s}></af-ticket>`:$}
      ${r===false&&e.status?h`<af-notice tone="danger" text=${n("wall.offlineNote",{frame:a.name,time:ht(e.status.observed_at)})}></af-notice>`:$}
      <dl class="rows">
        ${e.current_url?h`<div class="row"><dt>${n("wall.showingNow")}</dt><dd class=${e.current_title?"picture-title":""}>${e.current_title??n("common.untitled")}</dd></div>`:$}
        ${_?h`<div class="row"><dt><span class="rest"><af-icon name="moon" size="16"></af-icon>${Se(_)}</span></dt><dd></dd></div>`:e.next_change?h`<div class="row"><dt>${n("frame.next",{time:ht(e.next_change.at),title:""}).trim()}</dt><dd class="picture-title">${e.next_change.title??""}</dd></div>`:$}
        ${l?h`<div class="row"><dt>${n("shows.title")}</dt><dd>${l}</dd></div>`:$}
        ${f?h`<div class="row"><dt>${n("wall.battery")}</dt><dd><span class="battery ${c<15?"low":""}"><af-icon name=${ie(c)} size="16"></af-icon>${se(c)}</span></dd></div>`:$}
      </dl>
      <div class="actions">
        ${this.canPick?h`<af-button class="grow" variant="primary" icon="library" @click=${()=>z(this,"wall-pick",{deviceId:a.device_id})}>${n("frame.pickImage")}</af-button>`:$}
        ${e.temporary?h`<af-button icon="restore" @click=${()=>void this.command("restore")}>${n("wall.restore")}</af-button>`:$}
        ${b?h`<af-button @click=${()=>void this.command("recheck")}>${n("wall.recheck")}</af-button>`:$}
        ${p?h`<span class="nav">
              <af-icon-button icon="previous" label=${n("wall.prevImage")} @click=${()=>void this.command("previous")}></af-icon-button>
              <af-icon-button icon="next" label=${n("wall.nextImage")} @click=${()=>void this.command("next")}></af-icon-button>
            </span>`:$}
        <af-button
          variant="quiet"
          href=${`${this.basePath}/frames/${encodeURIComponent(a.device_id)}`}
          @click=${x=>{x.preventDefault(),z(this,"af-navigate",`${this.basePath}/frames/${encodeURIComponent(a.device_id)}`)}}
          >${n("wall.openFrame")}</af-button
        >
      </div>
      ${this.canRemove&&t.state.isAdmin?h`<div class="remove">
            <af-button variant="destructive-quiet" size="sm" icon="trash" @click=${()=>z(this,"wall-action",{action:"remove",id:a.device_id})}>${n("wall.removeFromPlace")}</af-button>
          </div>`:$}
    </div>`}};U.styles=[Y,G`:host{display: block;}.detail{display: flex;flex-direction: column;gap: var(--af-space-4);}.board{display: grid;place-items: center;padding: var(--af-space-6) var(--af-space-4);background: var(--af-surface-sunken);border-radius: var(--af-radius-md);}:host([narrow]) .board{padding: var(--af-space-4);}af-frame{--af-frame-w: calc(var(--af-thumb-lg) * 2 * var(--_r, 1));}:host([narrow]) af-frame{--af-frame-w: calc(var(--af-thumb-lg) * 2 * var(--_r, 1) * 0.65);}.state{min-width: 0;}.rows{display: flex;flex-direction: column;margin: 0;}.row{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-2) 0;border-top: var(--af-border);font: var(--af-type-ui);}.row dt{flex: none;color: var(--af-text-2);font: var(--af-type-meta);}.row dd{margin: 0;min-width: 0;overflow: hidden;text-align: right;text-overflow: ellipsis;white-space: nowrap;}.battery{display: inline-flex;align-items: center;gap: var(--af-space-1);}.battery.low{color: var(--af-danger-text);}.actions{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-2);}.actions .grow{flex: 1;}.rest{display: inline-flex;align-items: center;gap: var(--af-space-1);font: var(--af-type-ui);}.nav{display: inline-flex;gap: var(--af-space-1);}`];K([v({attribute:"device-id"})],U.prototype,"deviceId",2);K([v({attribute:"base-path"})],U.prototype,"basePath",2);K([v({type:Boolean,reflect:true})],U.prototype,"narrow",2);K([v({type:Boolean,attribute:"can-pick"})],U.prototype,"canPick",2);K([v({type:Boolean,attribute:"can-remove"})],U.prototype,"canRemove",2);U=K([V("af-wall-frame-detail")],U);var Be=Object.defineProperty,Ce=Object.getOwnPropertyDescriptor,F=(t,e,a,i)=>{for(var s=i>1?void 0:i?Ce(e,a):e,o=t.length-1,r;o>=0;o--)(r=t[o])&&(s=(i?r(e,a,s):r(s))||s);return i&&s&&Be(e,a,s),s};function Oe(t,e){if(!e)return t;const a=`${e} `;return t.startsWith(a)&&t.length>a.length?t.slice(a.length):t}let D=class extends Q{constructor(){super(...arguments),this.name="",this.area=null,this.floor=null,this.floors=0,this.kind="",this.text="",this.tone="ink",this.mixed=false,this.narrow=false}connectedCallback(){super.connectedCallback(),this.setAttribute("aria-hidden","true")}render(){const t=this.area?this.floor&&this.floors>1?`${this.area}, ${this.floor}`:this.area:"",e=Oe(this.name,this.area);return h`<div class="l1">
        <span class="name">${e}</span>
        ${this.kind&&this.text?h`<span class="state ${this.kind}"><i class="sq"></i>${this.text}</span>`:$}
      </div>
      ${t?h`<div class="room">${t}</div>`:$}`}};D.styles=[Y,G`:host{--wl-bg: var(--af-wall-label-ink);--wl-text: var(--af-wall-label-ink-text);--wl-text-2: var(--af-wall-label-ink-text-2);--wl-danger: var(--af-wall-label-ink-danger);--wl-quiet: var(--af-wall-label-ink-quiet);--wl-edge: var(--af-wall-label-edge-ink);position: absolute;z-index: var(--af-z-wall-ui);width: max-content;max-width: var(--af-wall-label-max);padding: var(--af-space-1) var(--af-space-3) var(--af-space-1);background: var(--wl-bg);border-radius: var(--af-radius-xs);box-shadow: var(--af-wall-label-shadow);color: var(--wl-text);pointer-events: none;white-space: nowrap;opacity: 0;transform: translate(var(--dx, 0), var(--dy, 0));transition: opacity var(--af-dur-exit) var(--af-ease-in), transform 0s var(--af-ease-linear) var(--af-dur-exit);}:host([tone="paper"]){--wl-bg: var(--af-wall-label-paper);--wl-text: var(--af-wall-label-paper-text);--wl-text-2: var(--af-wall-label-paper-text-2);--wl-danger: var(--af-wall-label-paper-danger);--wl-quiet: var(--af-wall-label-paper-quiet);--wl-edge: var(--af-wall-label-edge-paper);}:host([mixed]){box-shadow: var(--wl-edge);}:host(.on){opacity: 1;transform: none;transition: opacity var(--af-dur-base) var(--af-ease-out), transform var(--af-dur-base) var(--af-ease-out);}@media (prefers-reduced-motion: reduce){:host, :host(.on){transform: none;transition: opacity var(--af-dur-reduced) var(--af-ease-linear);}}.l1{display: flex;flex-wrap: wrap;justify-content: space-between;column-gap: var(--af-space-4);min-width: 0;}.name{min-width: 0;overflow: hidden;font: var(--af-type-ui-strong);text-overflow: ellipsis;}.state{display: flex;align-items: center;gap: var(--af-space-2);font: var(--af-type-meta);font-weight: var(--af-weight-medium);}.sq{flex: none;width: var(--af-mark);height: var(--af-mark);background: var(--sq);border: var(--af-line-w) solid var(--sq);}.room{overflow: hidden;color: var(--wl-text-2);font: var(--af-type-meta);text-overflow: ellipsis;}.state.sending{--sq: var(--wl-text);}.state.waiting{--sq: var(--wl-quiet);color: var(--wl-text-2);}.state.waiting .sq{background: none;}.state.offline{--sq: var(--wl-danger);color: var(--wl-danger);}.state.offline .sq{background: none;}.state.failed{--sq: var(--wl-danger);color: var(--wl-danger);}:host([narrow]){padding: var(--af-space-1) var(--af-space-2);}:host([narrow]) .l1{display: block;}:host([narrow]) .name{font: var(--af-type-meta);font-weight: var(--af-weight-strong);}`];F([v()],D.prototype,"name",2);F([v()],D.prototype,"area",2);F([v()],D.prototype,"floor",2);F([v({type:Number})],D.prototype,"floors",2);F([v()],D.prototype,"kind",2);F([v()],D.prototype,"text",2);F([v({reflect:true})],D.prototype,"tone",2);F([v({type:Boolean,reflect:true})],D.prototype,"mixed",2);F([v({type:Boolean,reflect:true})],D.prototype,"narrow",2);D=F([V("af-wall-label")],D);const De=8,Bt=(t,e)=>Math.max(0,Math.min(t.x+t.w,e.x+e.w)-Math.max(t.x,e.x))*Math.max(0,Math.min(t.y+t.h,e.y+e.h)-Math.max(t.y,e.y)),Te=t=>t.w*t.h,Ct=(t,e)=>({x:t.x-e,y:t.y-e,w:t.w+2*e,h:t.h+2*e});function Re(t,e,a,i,s){const{w:o,h:r}=e,{gap:d,inset:y}=s,c={x:a.x+y,y:a.y+y,w:a.w-2*y,h:a.h-2*y},l=[...i,t],f=t.x+t.w,p=t.y+t.h,b=[{side:"below",x:t.x,y:p+d},{side:"below",x:f-o,y:p+d},{side:"above",x:t.x,y:t.y-d-r},{side:"above",x:f-o,y:t.y-d-r},{side:"right",x:f+d,y:t.y},{side:"right",x:f+d,y:p-r},{side:"left",x:t.x-d-o,y:t.y},{side:"left",x:t.x-d-o,y:p-r}],m=k=>({x:k.x,y:k.y,w:o,h:r}),_=k=>Te(m(k))-Bt(m(k),c),x=k=>l.reduce((u,H)=>u+Bt(m(k),H),0),M=k=>_(k)===0&&x(k)===0,S=b.find(M);if(S)return S;const I=k=>Math.max(k,0);for(const k of["below","above","right","left"]){const u=k==="below"||k==="above",H=u?c.x:c.y,jt=u?c.x+c.w-o:c.y+c.h-r;for(let N=H;N<=jt;N+=De){const ut=u?{side:k,x:N,y:k==="below"?p+d:t.y-d-r}:{side:k,y:N,x:k==="right"?f+d:t.x-d-o},Kt=u?Math.min(N+o,f)-Math.max(N,t.x):Math.min(N+r,p)-Math.max(N,t.y);if(I(Kt)>=Math.min(u?o:r,u?t.w:t.h)/2&&M(ut))return ut}}const T=b.reduce((k,u)=>_(u)*10+x(u)*4<_(k)*10+x(k)*4?u:k),C=(k,u,H)=>Math.min(Math.max(k,u),Math.max(u,H));return{...T,x:C(T.x,c.x,c.x+c.w-o),y:C(T.y,c.y,c.y+c.h-r)}}function Ae(t,e){return t==="below"?{dx:0,dy:e}:t==="above"?{dx:0,dy:-e}:t==="right"?{dx:e,dy:0}:{dx:-e,dy:0}}const pt=.179,Ee=.15;function Fe(t,e,a){const i=Math.max(0,Math.floor((e.x-4)/a.w*t.w)),s=Math.min(t.w,Math.ceil((e.x+e.w+4)/a.w*t.w)),o=Math.max(0,Math.floor((e.y-4)/a.h*t.h)),r=Math.min(t.h,Math.ceil((e.y+e.h+4)/a.h*t.h)),d=[];for(let f=o;f<r;f++)for(let p=i;p<s;p++)d.push(t.lum[f*t.w+p]??0);if(!d.length)return{tone:"ink",mixed:false};const c=d.reduce((f,p)=>f+p,0)/d.length>pt?"ink":"paper",l=d.filter(f=>f>pt!=(c==="ink")).length;return{tone:c,mixed:l/d.length>=Ee}}const it=48,st=32,rt=t=>{const e=t/255;return e<=.04045?e/12.92:((e+.055)/1.055)**2.4},Ut=(t,e,a)=>.2126*rt(t)+.7152*rt(e)+.0722*rt(a);function qe(t){try{const e=document.createElement("canvas");e.width=it,e.height=st;const a=e.getContext("2d",{willReadFrequently:true});if(!a)return null;a.drawImage(t,0,0,it,st);const i=a.getImageData(0,0,it,st).data,s=[];for(let o=0;o<i.length;o+=4)s.push(Ut(i[o]??0,i[o+1]??0,i[o+2]??0));return{w:it,h:st,lum:s}}catch{return null}}const We=G`:host{display: block;min-width: 0;min-height: 0;}.fit{position: relative;container-type: size;display: grid;place-items: center;width: 100%;user-select: none;-webkit-user-select: none;touch-action: pan-y;}:host([fill]) .fit{height: 100%;}:host(:not([fill])) .fit{aspect-ratio: var(--aspect);}.viewport{position: relative;aspect-ratio: var(--aspect);border-radius: var(--stage-radius, var(--af-radius-md));background: var(--stage-plain, var(--af-surface-sunken));}:host([fill]) .viewport{width: min(100cqw, 100cqh * var(--aspect));}:host(:not([fill])) .viewport{width: 100%;}.viewport:not(.edit){overflow: hidden;}.photo{position: absolute;}.bg{position: absolute;inset: 0;overflow: hidden;border-radius: inherit;background: var(--stage-plain, var(--af-surface-sunken));}.viewport .bg{border-radius: var(--stage-radius, var(--af-radius-md));}.bg img{position: absolute;inset: 0;width: 100%;height: 100%;object-fit: cover;opacity: 0;transition: opacity var(--af-dur-image) var(--af-ease-std);pointer-events: none;-webkit-user-drag: none;}.bg img.loaded{opacity: 1;}.bg.prev{z-index: var(--af-z-base);}.viewport.missing, .viewport.missing .bg{background: var(--af-surface-ground);}.viewport.missing .plain{background: linear-gradient(to bottom, transparent 0 86%, var(--af-line-strong) 86% calc(86% + var(--af-line-w)), transparent calc(86% + var(--af-line-w))), var(--af-surface-ground);}.plain{position: absolute;inset: 0;background: linear-gradient(to bottom, transparent 0 86%, var(--stage-floor-fill, var(--af-line-on-text)) 86% 100%), linear-gradient(to bottom, transparent 0 86%, var(--stage-floor-line, var(--af-line-strong)) 86% calc(86% + var(--af-line-w)), transparent calc(86% + var(--af-line-w))), var(--stage-plain, var(--af-surface-sunken));}.layer{position: absolute;inset: 0;}.slot{position: absolute;z-index: var(--af-z-raised);}.slot.fresh{animation: slot-in var(--af-dur-image) var(--af-ease-out) backwards;}af-menu.context{display: contents;}.slot.selected, .slot.dragging{z-index: var(--af-z-local-3);}.slot.selected::after{content: "";position: absolute;inset: calc(-1 * var(--af-space-2));outline: var(--af-rule-w) solid var(--af-wall-selected);box-shadow: 0 0 0 calc(var(--af-rule-w) + var(--af-line-w)) var(--af-wall-selected-edge), inset 0 0 0 var(--af-line-w) var(--af-wall-selected-edge);pointer-events: none;}.mark{position: absolute;top: calc(var(--af-wall-mark-size) / -2);right: calc(var(--af-wall-mark-size) / -2);z-index: var(--af-z-local-2);box-sizing: content-box;width: var(--af-wall-mark-size);height: var(--af-wall-mark-size);border: var(--af-rule-w) solid var(--af-wall-mark-ring);background: var(--af-wall-mark);box-shadow: var(--af-wall-label-shadow);pointer-events: none;animation: mark-in var(--af-dur-base) var(--af-ease-out);}.mark.offline{background: none;border-color: var(--af-wall-mark);outline: var(--af-rule-w) solid var(--af-wall-mark-ring);outline-offset: calc(-1 * var(--af-rule-w));}@keyframes mark-in{from{opacity: 0;transform: scale(var(--af-pop-scale));}}@keyframes slot-in{from{opacity: 0;transform: translateY(var(--af-space-2)) scale(var(--af-press-scale));}}.hit{position: relative;display: block;width: 100%;}:host([editing]) .hit{cursor: grab;touch-action: none;}:host([editing]) .slot.dragging .hit{cursor: grabbing;}:host(:not([editing])) .hit[disabled]{opacity: 1;cursor: inherit;}.hit::before{content: "";position: absolute;inset: min(0px, calc((100% - var(--af-target-min)) / 2));}.lift{position: relative;transition: transform var(--af-dur-fast) var(--af-ease-std);}.lift::after{content: "";position: absolute;inset: 0;box-shadow: var(--af-shadow-frame-lift);opacity: 0;transition: opacity var(--af-dur-fast) var(--af-ease-std);pointer-events: none;}.slot.dragging .lift{transform: scale(var(--af-lift-scale));}.slot.dragging .lift::after{opacity: 1;}.slot.drop .lift::before{content: "";position: absolute;inset: calc(-1 * var(--af-space-1));z-index: var(--af-z-local-2);outline: var(--af-rule-w) solid var(--af-picture-select, var(--af-text));outline-offset: 0;pointer-events: none;animation: fade-in var(--af-dur-fast) var(--af-ease-out);}af-frame{--af-frame-w: 100%;pointer-events: none;}.photo.on-photo af-frame{--af-frame-other-line: var(--af-frame-black);--af-in-flight: var(--af-frame-black);}.handles, .chips{animation: fade-in var(--af-dur-base) var(--af-ease-std);}@keyframes fade-in{from{opacity: 0;}}.chips{position: absolute;z-index: var(--af-z-local-5);right: calc(var(--af-mark-lg) / -2);bottom: calc(100% + var(--af-mark-lg) / 2 + var(--af-space-2));display: flex;gap: var(--af-line-w);overflow: hidden;border-radius: var(--af-radius-sm);background: var(--af-on-image-line);box-shadow: var(--af-shadow-float);--af-control-radius: 0;--af-focus-offset: calc(-1 * var(--af-space-0));--af-focus-ring: none;}.chips.below{bottom: auto;top: calc(100% + var(--af-mark-lg) / 2 + var(--af-space-2));}.viewport.zoom{overflow: hidden;}.guides{position: absolute;inset: 0;z-index: var(--af-z-local-6);pointer-events: none;}.guide{position: absolute;background: var(--af-accent);animation: fade-in var(--af-dur-fast) var(--af-ease-out);}.guide.x{width: var(--af-line-w);}.guide.y{height: var(--af-line-w);}.guide.dashed.x{background: repeating-linear-gradient(to bottom, var(--af-accent) 0 var(--af-space-1), transparent var(--af-space-1) var(--af-space-2));}.guide.dashed.y{background: repeating-linear-gradient(to right, var(--af-accent) 0 var(--af-space-1), transparent var(--af-space-1) var(--af-space-2));}.guide.gap::before, .guide.gap::after{content: "";position: absolute;background: var(--af-accent);}.guide.gap.y::before, .guide.gap.y::after{left: 0;top: calc(-1 * var(--af-space-1));width: var(--af-line-w);height: var(--af-space-2);}.guide.gap.y::after{left: auto;right: 0;}.guide.gap.x::before, .guide.gap.x::after{top: 0;left: calc(-1 * var(--af-space-1));height: var(--af-line-w);width: var(--af-space-2);}.guide.gap.x::after{top: auto;bottom: 0;}.probes{position: absolute;visibility: hidden;pointer-events: none;}.probe{display: block;}.probe.gap{width: var(--af-wall-label-gap);}.probe.inset{width: var(--af-space-2);}:host([touch]) .probe.inset{width: var(--af-space-1);}.probe.tight{width: var(--af-space-1);}af-wall-label{left: 0;top: 0;}.labels-off af-wall-label, .labels-off .mark{display: none;}.layer:has(.slot.selected af-menu [slot="trigger"][aria-expanded="true"]) af-wall-label.selected{opacity: 0;}@media (prefers-reduced-motion: reduce){.slot.fresh{animation: fade-in var(--af-dur-base) var(--af-ease-linear) backwards;}}`,Ne={kind:"",text:""};function Ot(t,e,a,i){return t.status?.online===false?{kind:"offline",text:n("frame.offlineSince",{time:ht(t.status.observed_at)})}:e?{kind:e.phase==="queued"?"waiting":"sending",text:oe(e)}:a?.phase==="failed"&&!i.includes(a.id)?{kind:"failed",text:n("wall.label.failed")}:Ne}const X=new Set,nt=new Map;function Dt(t){return X.has(t)}function Le(t){t&&X.add(t)}function Tt(t){if(!t||X.has(t))return Promise.resolve();const e=nt.get(t);if(e)return e;if(typeof Image!="function")return Promise.resolve();const a=new Image;a.decoding="async",a.src=t;const i=(a.decode?a.decode():Promise.reject(new Error("no decode"))).then(()=>void X.add(t)).catch(()=>{}).finally(()=>nt.delete(t));return nt.set(t,i),i}function fa(t,e){const a=[t[e],t[e+1],t[e-1]].filter(o=>!!o);for(const o of a)Tt(o);const i=t.filter(o=>o&&!a.includes(o)&&!X.has(o));if(i.length===0)return;const s=()=>{for(const o of i)Tt(o)};typeof requestIdleCallback=="function"?requestIdleCallback(s,{timeout:2e3}):setTimeout(s,200)}const Rt=(t,e,a)=>a==="x"?[Math.min(t.y,e.y),Math.max(t.y+t.h,e.y+e.h)]:[Math.min(t.x,e.x),Math.max(t.x+t.w,e.x+e.w)];function Ht(t,e){const a=r=>t==="x"?r.x:r.y,i=r=>t==="x"?r.w:r.h,s=[],o=(r,d)=>{for(const y of[a(r),a(r)+i(r)/2,a(r)+i(r)])s.push({pos:y,guide:c=>({kind:"line",axis:t,pos:y,from:Rt(c,r,t)[0],to:Rt(c,r,t)[1],dashed:d})})};for(const r of e.others)o(r,false);for(const r of e.slots)o(r,true);return t==="x"&&s.push({pos:.5,only:"mid",guide:()=>({kind:"line",axis:"x",pos:.5,from:0,to:1})}),s}function Ue(t,e,a){const i=l=>t==="x"?l.x:l.y,s=l=>t==="x"?l.w:l.h,o=l=>t==="x"?[l.y,l.y+l.h]:[l.x,l.x+l.w],r=(l,f)=>{const[p,b]=o(l),[m,_]=o(f);return Math.min(b,_)-Math.max(p,m)>0},d=[...e.others].sort((l,f)=>i(l)-i(f)),y=[];for(let l=0;l<d.length;l++)for(let f=l+1;f<d.length;f++){const p=d[l],b=d[f],m=i(b)-(i(p)+s(p));m>.004&&r(p,b)&&y.push(m)}const c=[];for(const l of e.others){if(!r(l,a))continue;const f=(o(a)[0]+o(a)[1])/2;for(const p of y){const b=i(l)+s(l)+p;c.push({pos:b,only:"start",guide:_=>({kind:"gap",axis:t,from:i(l)+s(l),to:t==="x"?_.x:_.y,at:f})});const m=i(l)-p;c.push({pos:m,only:"end",guide:_=>({kind:"gap",axis:t,from:t==="x"?_.x+_.w:_.y+_.h,to:i(l),at:f})})}}return c}function At(t,e,a){const i=t==="x"?e.x:e.y,s=t==="x"?e.w:e.h,o=[{pos:i,kind:"start"},{pos:i+s/2,kind:"mid"},{pos:i+s,kind:"end"}];let r=null;for(const d of[...Ht(t,a),...Ue(t,a,e)])for(const y of o){if(d.only==="start"&&y.kind!=="start"||d.only==="end"&&y.kind!=="end"||d.only==="mid"&&y.kind!=="mid"||d.guide(e).kind==="gap"&&y.kind==="mid")continue;const c=d.pos-y.pos;Math.abs(c)>a.threshold[t]||(!r||Math.abs(c)<Math.abs(r.delta)-1e-9)&&(r={delta:c,target:d})}return r}function He(t,e){const a=At("x",t,e),i=a?{...t,x:t.x+a.delta}:t,s=At("y",i,e),o=s?{...i,y:i.y+s.delta}:i,r=[];return a&&r.push(a.target.guide(o)),s&&r.push(s.target.guide(o)),{rect:o,guides:r}}function je(t,e,a,i){const s=Math.sign(e.x-t.x)||1,o=Math.sign(e.y-t.y)||1;let r=Math.abs(e.x-t.x);const d=[],y=[];for(const l of["x","y"]){const f=l==="x"?e.x:e.y;for(const p of Ht(l,i)){const b=p.pos-f;if(Math.abs(b)>i.threshold[l])continue;const m=l==="x"?Math.abs(p.pos-t.x):Math.abs(p.pos-t.y)/a;y.push({delta:Math.abs(b),width:m,target:p,axis:l})}}y.sort((l,f)=>l.delta-f.delta);const c=y[0];if(c){r=c.width;const l={x:Math.min(t.x,t.x+s*r),y:Math.min(t.y,t.y+o*r*a),w:r,h:r*a};d.push(c.target.guide(l))}return{width:r,guides:d}}function Ke(t,e){return e>L?Nt(t,e,{minWidth:1}):{x:0,y:0,w:1,h:1}}class Xe{constructor(e,a,i){this.host=e,this.box=a,this.swap=i,this.aspect=0,e.addController(this)}hostConnected(){this.observer=new ResizeObserver(()=>this.measure())}hostUpdate(){this.editing!==void 0&&this.editing!==this.host.editing&&this.host.fill&&this.swap(),this.editing=this.host.editing}hostUpdated(){const e=this.box()??void 0;e!==this.observed&&(this.observer?.disconnect(),e&&this.observer?.observe(e),this.observed=e)}hostDisconnected(){this.observer?.disconnect(),this.observed=void 0}get wide(){const e=this.host;return e.fill&&!e.editing&&!e.crop&&!e.zoom&&this.aspect>L}measure(){const e=this.box()?.getBoundingClientRect(),a=e&&e.height>0?e.width/e.height:0;Math.abs(a-this.aspect)<=1e-4||(this.aspect=a,this.host.requestUpdate())}}var Ye=Object.defineProperty,Ge=Object.getOwnPropertyDescriptor,w=(t,e,a,i)=>{for(var s=i>1?void 0:i?Ge(e,a):e,o=t.length-1,r;o>=0;o--)(r=t[o])&&(s=(i?r(e,a,s):r(s))||s);return i&&s&&Ye(e,a,s),s};const Et=6,Je=.005,Qe=.03;let g=class extends Q{constructor(){super(...arguments),this.background="",this.placements=[],this.wallMm=null,this.slots=[],this.areas=[],this.editing=false,this.selected="",this.labels=true,this.progress=true,this.crop=false,this.aspect=L,this.fill=false,this.touch=false,this.interactive=true,this.removable=true,this.dropTarget="",this.carrying=false,this.placeName="",this.stageRadius="",this.zoom=false,this.guides=[],this.dragging="",this.photoPx={w:0,h:0},this.labelPlaces={},this.hovered="",this.focused="",this.previousBackground="",this.loaded={},this.failed={},this.viewPx=0,this.zoomWin=null,this.store=new ft(this),this.tick=new qt(this),this.box=new Xe(this,()=>this.renderRoot?.querySelector(".fit"),()=>this.photoBefore=this.photoEl?.getBoundingClientRect()),this.pointers=new Map,this.labelSig="",this.bgTimer=0,this.hoverTimer=0,this.grids=new Map,this.fresh=new Set,this.lastIds=null,this.shapeById=t=>{const e=this.entry(t)?.info;return e?gt(e):void 0},this.onMove=t=>{if(this.pointers.has(t.pointerId)&&this.pointers.set(t.pointerId,{x:t.clientX,y:t.clientY}),this.pinch){const c=[...this.pointers.values()];if(c.length>=2){const[l,f]=c,p=(Math.hypot(l.x-f.x,l.y-f.y)||1)/this.pinch.dist0,b=this.pinch.origin,m=this.shape(b.device_id),_=q(b,m),x=Math.min(Math.max(wt,b.width),Math.max(Math.min(yt,b.width),b.width*p)),M=q({...b,width:x},m),S=et({...b,width:x,x:_.x+_.w/2-M.w/2,y:_.y+_.h/2-M.h/2},m);this.dragging=b.device_id,this.change(bt(this.scaled,S,this.shapeById),false)}return}const e=this.drag;if(!e||t.pointerId!==e.pointer)return;const a=t.clientX-e.startX,i=t.clientY-e.startY;if(!e.moved&&Math.hypot(a,i)<3)return;e.moved||(e.moved=true,this.dragging=e.id);const s=this.shape(e.id),o=this.contextFor(e.id),r=!t.altKey;let d,y=[];if(e.kind==="move"){const c=et({...e.origin,x:e.origin.x+a/e.photo.width,y:e.origin.y+i/e.photo.height},s);if(r){const l=He(q(c,s),o);d=et({...c,x:l.rect.x,y:l.rect.y},s),y=l.guides}else d=c}else{const c=xt(1,s),l=q(e.origin,s),f=e.corner,p=f.endsWith("e")?1:-1,b=f.startsWith("s")?1:-1,m={x:p>0?l.x:l.x+l.w,y:b>0?l.y:l.y+l.h},_=Math.max(0,p*(l.x+(p>0?l.w:0)+a/e.photo.width-m.x)),x=Math.max(0,b*(l.y+(b>0?l.h:0)+i/e.photo.height-m.y))/c,[M,S]=[Math.min(yt,e.origin.width),Math.max(wt,e.origin.width)];let I=Math.min(S,Math.max(M,(_+x)/2));if(r){const C=je(m,{x:m.x+p*I,y:m.y+b*I*c},c,o);I=Math.min(S,Math.max(M,C.width)),y=C.guides}const T=I*c;d=et({...e.origin,width:I,x:p>0?m.x:m.x-I,y:b>0?m.y:m.y-T},s)}this.guides=y,e.last=e.kind==="move"?this.replace(e.id,d):bt(this.scaled,d,this.shapeById),this.change(e.last,false)},this.onUp=t=>{if(this.pointers.delete(t.pointerId),this.pinch){this.pointers.size<2&&(this.change(this.scaled,true),this.pinch=void 0,this.dragging="");return}const e=this.drag;!e||t.pointerId!==e.pointer||(this.drag=void 0,this.guides=[],this.dragging="",e.moved&&this.change(e.last,true))},this.contextId=""}connectedCallback(){super.connectedCallback(),this.resizeObserver=new ResizeObserver(()=>{this.measurePhoto();const t=this.viewportEl?.offsetWidth??0;t!==this.viewPx&&(this.viewPx=t)})}disconnectedCallback(){super.disconnectedCallback(),this.resizeObserver?.disconnect(),window.clearTimeout(this.bgTimer),window.clearTimeout(this.hoverTimer)}willUpdate(t){if(t.has("carrying")&&(window.clearTimeout(this.hoverTimer),this.hovered=""),t.has("background")&&t.get("background")!==void 0&&t.get("background")!==this.background&&!Dt(this.background)&&(this.previousBackground=t.get("background")??"",window.clearTimeout(this.bgTimer),this.bgTimer=window.setTimeout(()=>this.previousBackground="",420)),this.zoom&&(t.has("zoom")||t.has("aspect")||t.has("selected")||t.has("viewPx")||t.has("editing")||!this.zoomWin)){const e=this.scaled.find(i=>i.device_id===this.selected),a=re(e?q(e,this.shape(e.device_id)):null,this.aspect,this.viewPx);JSON.stringify(a)!==JSON.stringify(this.zoomWin)&&(this.photoBefore=this.photoEl?.getBoundingClientRect(),this.zoomWin=a)}else!this.zoom&&this.zoomWin&&(this.photoBefore=this.photoEl?.getBoundingClientRect(),this.zoomWin=null);this.style.setProperty("--aspect",String(this.windowAspect())),this.stageRadius?this.style.setProperty("--stage-radius",this.stageRadius):this.style.removeProperty("--stage-radius")}firstUpdated(){this.photoEl&&this.resizeObserver?.observe(this.photoEl),this.viewportEl&&this.resizeObserver?.observe(this.viewportEl)}updated(){this.photoPx.w||this.measurePhoto(),this.layoutLabels(),this.flipPhoto()}flipPhoto(){const t=this.photoBefore;this.photoBefore=void 0;const e=this.photoEl;if(!t||!e||ne()||!t.width)return;const a=e.getBoundingClientRect();if(!a.width)return;const i=t.width/a.width,s=t.height/a.height,o=t.left-a.left,r=t.top-a.top;Math.abs(o)<1&&Math.abs(r)<1&&Math.abs(i-1)<.01||$t(e,[{transformOrigin:"0 0",transform:`${le(o,r)} scale(${i}, ${s})`},{transformOrigin:"0 0",transform:"none"}],{duration:at.slow,easing:kt.out})}windowAspect(){return this.box.wide?this.box.aspect:this.crop||this.zoom?this.aspect:L}measurePhoto(){const t=this.photoEl;if(!t)return;const e=t.offsetWidth,a=t.offsetHeight;(e!==this.photoPx.w||a!==this.photoPx.h)&&(this.photoPx={w:e,h:a})}frameAt(t,e){for(const a of this.renderRoot.querySelectorAll(".slot")){const i=a.getBoundingClientRect();if(t>=i.left-6&&t<=i.right+6&&e>=i.top-6&&e<=i.bottom)return a.dataset.id??null}return null}pictureRect(t){return be(this.renderRoot.querySelector(`.slot[data-id="${CSS.escape(t)}"]`))}frameCentre(t){const e=this.renderRoot.querySelector(`.slot[data-id="${CSS.escape(t)}"]`);if(!e)return null;const a=e.getBoundingClientRect();return{x:a.left+a.width/2,y:a.top+a.height/2}}focusFrame(t){const e=t?`.slot[data-id="${CSS.escape(t)}"] .hit`:".slot .hit";this.renderRoot.querySelector(e)?.focus({preventScroll:true})}markFresh(t){const e=this.lastIds,a=new Set(t);return e&&t.length===e.size+1&&[...e].every(i=>a.has(i))?this.fresh=new Set(t.filter(i=>!e.has(i))):e&&(t.length!==e.size||t.some(i=>!e.has(i)))&&(this.fresh=new Set),this.lastIds=a,$}entry(t){return this.store.value.frame(t)}shape(t){const e=this.entry(t)?.info;return e?gt(e):_t}get scaled(){return de(this.placements,this.shapeById,this.wallMm,false,this.areas)}contextFor(t){const e=this.scaled.filter(s=>s.device_id!==t&&this.entry(s.device_id)).map(s=>q(s,this.shape(s.device_id))),a=this.slots.map(s=>({x:s.x,y:s.y,w:s.width,h:xt(s.width,_t)})),i=this.photoPx;return{others:e,slots:a,threshold:{x:Et/Math.max(1,i.w),y:Et/Math.max(1,i.h)}}}replace(t,e){return this.scaled.map(a=>a.device_id===t?e:a)}change(t,e,a){z(this,"wall-change",{placements:t,commit:e,coalesce:a})}onSlotDown(t,e){if(!this.interactive||!this.editing||t.button!==0&&t.pointerType==="mouse"||t.target.closest(".chips, .handle"))return;const a=e.device_id;if(this.zoom&&this.selected!==a){z(this,"wall-select",a);return}if(this.selected!==a&&z(this,"wall-select",a),this.pointers.set(t.pointerId,{x:t.clientX,y:t.clientY}),t.currentTarget.setPointerCapture(t.pointerId),this.pointers.size===2&&this.selected===a){const[o,r]=[...this.pointers.values()];this.pinch={id:a,origin:e,dist0:Math.hypot(o.x-r.x,o.y-r.y)||1},this.drag=void 0;return}const s=this.photoEl?.getBoundingClientRect();s&&(this.drag={id:a,kind:"move",pointer:t.pointerId,startX:t.clientX,startY:t.clientY,origin:e,photo:s,moved:false,last:this.scaled})}onHandleDown(t,e,a){if(t.button!==0&&t.pointerType==="mouse")return;t.stopPropagation(),t.preventDefault();const i=this.photoEl?.getBoundingClientRect();i&&(t.currentTarget.setPointerCapture(t.pointerId),this.drag={id:e.device_id,kind:"resize",corner:a,pointer:t.pointerId,startX:t.clientX,startY:t.clientY,origin:e,photo:i,moved:false,last:this.scaled},this.dragging=e.device_id)}onKey(t){if(this.interactive&&!this.touch&&(t.key==="ContextMenu"||t.key==="F10"&&t.shiftKey)){const o=t.composedPath().find(r=>r instanceof HTMLElement&&r.classList.contains("slot"));if(o?.dataset.id){t.preventDefault();const r=o.getBoundingClientRect();this.openContext(o.dataset.id,r.left+r.width/2,r.top+r.height/2)}return}if(!this.editing||!this.selected||t.metaKey||t.ctrlKey)return;const e=this.scaled.find(o=>o.device_id===this.selected);if(!e)return;const a=t.shiftKey?Qe:Je,i=this.shape(e.device_id),s=(o,r)=>{t.preventDefault(),this.change(this.replace(e.device_id,fe(e,i,o,r)),true,`key:${e.device_id}`)};switch(t.key){case"ArrowLeft":return s(-a,0);case"ArrowRight":return s(a,0);case"ArrowUp":return s(0,-a);case"ArrowDown":return s(0,a);case"r":case"R":return t.preventDefault(),this.act("rotate",e.device_id);case"Delete":case"Backspace":return this.removable?(t.preventDefault(),this.act("remove",e.device_id)):void 0}}act(t,e){z(this,"wall-action",{action:t,id:e})}menuItems(){return[{id:"rotate",label:n("wall.rotate"),icon:"rotate",shortcut:"R"},...this.slots.length?[{id:"slot",label:n("wall.defaultSlot"),icon:"wall"}]:[],...this.removable?[{id:"remove",label:n("wall.removeFromPlace"),icon:"trash",destructive:true}]:[]]}contextItems(){const t=this.store.value.state.isAdmin;return[{id:"pick",label:n("frame.pickImage"),icon:"library"},{id:"details",label:n("wall.ctxDetails"),icon:"info"},...t?[{id:"move",label:n("wall.ctxMove"),icon:"edit"},{id:"rotate",label:n("wall.rotate"),icon:"rotate",shortcut:"R"},...this.slots.length?[{id:"slot",label:n("wall.defaultSlot"),icon:"wall"}]:[],...this.removable?[{id:"remove",label:n("wall.removeFromPlace"),icon:"trash",shortcut:n("wall.keyDelete"),destructive:true}]:[]]:[]]}openContext(t,e,a){const i=this.renderRoot.querySelector(`.slot[data-id="${CSS.escape(t)}"]`);this.contextId=t,this.updateComplete.then(()=>{const s=i?.querySelector(".hit")??void 0;this.renderRoot.querySelector("af-menu.context")?.openAt(e,a,s)})}shownIds(){if(!this.labels||this.dragging||this.carrying)return[];const t=new Set(this.placements.map(e=>e.device_id));return[...new Set([this.selected,this.focused,this.hovered])].filter(e=>e&&t.has(e)&&this.entry(e))}onSlotEnter(t,e){t.pointerType==="touch"||this.carrying||(window.clearTimeout(this.hoverTimer),this.hovered!==e&&(this.hoverTimer=window.setTimeout(()=>this.hovered=e,at.dwell)))}onSlotLeave(t){t.pointerType!=="touch"&&(window.clearTimeout(this.hoverTimer),this.hoverTimer=window.setTimeout(()=>this.hovered="",at.hold))}onFocusIn(t,e){let a=false;try{a=t.target.matches(":focus-visible")}catch{a=false}a&&(this.focused=e)}probe(t){return this.renderRoot.querySelector(`.probe.${t}`)?.offsetWidth??0}visibleBox(t){const e=this.viewWindow(t),{w:a,h:i}=this.photoPx;return{x:e.x*a,y:e.y*i,w:e.w*a,h:e.h*i}}toneAt(t){const e=this.grids.get(this.background);if(e)return Fe(e,t,this.photoPx);if(this.background)return{tone:"ink",mixed:false};const a=getComputedStyle(this).getPropertyValue("--af-surface-wall").trim(),i=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(a);return{tone:(i?Ut(parseInt(i[1],16),parseInt(i[2],16),parseInt(i[3],16)):1)>pt?"ink":"paper",mixed:false}}layoutLabels(){const t=this.shownIds();if(!t.length||!this.photoPx.w)return;const e=this.scaled.filter(x=>this.entry(x.device_id)),{w:a,h:i}=this.photoPx,s=x=>{const M=q(x,this.shape(x.device_id));return{x:M.x*a,y:M.y*i,w:M.w*a,h:M.h*i}},o=new Map(e.map(x=>[x.device_id,s(x)])),r=this.probe("gap"),d=this.probe("inset"),y=this.probe("tight"),c=this.photoEl?.getBoundingClientRect(),l=c?[...this.renderRoot.querySelectorAll(".mark")].map(x=>{const M=x.getBoundingClientRect();return{x:M.left-c.left,y:M.top-c.top,w:M.width,h:M.height}}):[],f=this.visibleBox(e),p={...this.labelPlaces},b=[],m=[a,i,f,r,d];for(const x of t){const M=this.renderRoot.querySelector(`af-wall-label[data-id="${CSS.escape(x)}"]`),S=o.get(x);if(!M||!S)continue;const I={w:M.offsetWidth,h:M.offsetHeight};if(!I.w){const u=M;u.hasUpdated||u.updateComplete?.then(()=>this.requestUpdate());continue}const T=[...o].filter(([u])=>u!==x).map(([,u])=>Ct(u,d)),C=Re(S,I,f,[...T,...l,...b.map(u=>Ct(u,y))],{gap:r,inset:d}),k={x:C.x,y:C.y,w:I.w,h:I.h};b.push(k),p[x]={...C,...this.toneAt(k)},m.push(x,C,p[x].tone,p[x].mixed)}const _=JSON.stringify(m);_!==this.labelSig&&(this.labelSig=_,this.labelPlaces=p)}renderBackground(){const t=(a,i)=>h`<div class="bg ${i}">
        <img
          class=${this.loaded[a]||Dt(a)?"loaded":""}
          src=${a}
          alt=""
          draggable="false"
          @error=${()=>{this.failed={...this.failed,[a]:true},z(this,"wall-photo-failed",a)}}
          @load=${s=>{Le(a),this.grids.has(a)||this.grids.set(a,qe(s.target)),this.labelSig="",this.loaded={...this.loaded,[a]:true}}}
        />
      </div>`,e=(a,i)=>this.failed[a]?h`<div class="bg"><div class="plain"></div></div>`:t(a,i);return h`${this.previousBackground?e(this.previousBackground,"prev"):$}
    ${this.background?e(this.background,"current"):h`<div class="bg"><div class="plain"></div></div>`}`}renderGuide(t){const e=i=>`${(i*100).toFixed(3)}%`;if(t.kind==="line"){const i=t.axis==="x"?{left:e(t.pos),top:e(t.from),height:e(t.to-t.from)}:{top:e(t.pos),left:e(t.from),width:e(t.to-t.from)};return h`<div class="guide ${t.axis} ${t.dashed?"dashed":""}" style=${W(i)}></div>`}const a=t.axis==="x"?{left:e(t.from),width:e(t.to-t.from),top:e(t.at)}:{top:e(t.from),height:e(t.to-t.from),left:e(t.at)};return h`<div class="guide gap ${t.axis==="x"?"y":"x"}" style=${W(a)}></div>`}renderSlot(t,e){const a=this.store.value,i=this.entry(t.device_id);if(!i)return $;const s=i.info,o=this.tick.now,r=a.activeDelivery(s.device_id),d=a.state.externalChange[s.device_id],y=Lt({entry:i,delivery:r,externalAt:d,nowMs:o}),c=this.progress?ce(r,i.confirm_stats,o):null,l=i.status?.online,f=i.status?l===false?"offline":i.current_url?"idle":"empty":"loading",p=he(s.mounting),b=q(t,this.shape(s.device_id)),m=this.selected===s.device_id,_=this.editing&&m,x=Mt(i,a.state.frames,a.state.home,ct()),M=this.roomOf(s.area_id),S=M?this.roomText(M):"",I=M?i.current_title?n("wall.frameAria",{name:x,room:S,title:i.current_title,state:y.text}):n("wall.frameAriaNoTitle",{name:x,room:S,state:y.text}):i.current_title?n("wall.frameAriaNoRoom",{name:x,title:i.current_title,state:y.text}):n("wall.frameAriaNoRoomNoTitle",{name:x,state:y.text}),T=Ot(i,r,a.lastDelivery(s.device_id),a.state.dismissed).kind,C={left:`${(t.x*100).toFixed(3)}%`,top:`${(t.y*100).toFixed(3)}%`,width:`${(t.width*100).toFixed(3)}%`},k=b.y<.1;return h`<div
      class="slot ${this.fresh.has(s.device_id)?"fresh":""} ${m?"selected":""} ${this.dragging===s.device_id?"dragging":""} ${this.dropTarget===s.device_id?"drop":""}"
      data-id=${s.device_id}
      style=${W(C)}
      @pointerdown=${u=>this.onSlotDown(u,t)}
      @pointerenter=${u=>this.onSlotEnter(u,s.device_id)}
      @pointerleave=${u=>this.onSlotLeave(u)}
      @contextmenu=${u=>this.onContext(u,s.device_id)}
    >
      <af-thumb
        class="hit"
        bare
        ?pressed=${this.interactive}
        ?selected=${m}
        ?disabled=${!this.interactive}
        label=${I}
        @focusin=${u=>this.onFocusIn(u,s.device_id)}
        @focusout=${()=>this.focused===s.device_id&&(this.focused="")}
        @click=${u=>{u.stopPropagation(),this.interactive&&(this.editing?m||z(this,"wall-select",s.device_id):z(this,"wall-select",m?"":s.device_id))}}
      >
        <div class="lift" slot="media">
          <af-frame
            shadow
            no-chip
            orientation=${p}
            gen=${j(s).gen}
            size=${j(s).size}
            color=${j(s).color}
            src=${i.current_url??""}
            avg-color=${i.avg_color??""}
            alt=${i.current_title??""}
            .mat=${s.mat_percent}
            state=${f}
            hairline=${c?.color??""}
            hairline-fill=${c?.fill??1}
            .arrival=${this.progress?Wt(a.lastDelivery(s.device_id),i.confirm_stats,o):null}
            .sweep=${d===void 0||o-d>ve}
          ></af-frame>
        </div>
      </af-thumb>
      ${T==="offline"||T==="failed"?h`<span class="mark ${T}" aria-hidden="true"></span>`:$}
      ${_?h`<div class="handles">
              ${["nw","ne","sw","se"].map(u=>h`<af-resize-handle
                  corner=${u}
                  pointer-only
                  label=${n("wall.resizeHandle",{frame:s.name})}
                  @pointerdown=${H=>this.onHandleDown(H,t,u)}
                ></af-resize-handle>`)}
            </div>
            <div class="chips ${k?"below":""}" role="group" aria-label=${n("wall.frameOptions",{frame:s.name})}>
              <af-icon-button size="sm" tone="on-image" icon="rotate" label=${n("wall.rotateFrame",{frame:s.name})} @click=${()=>this.act("rotate",s.device_id)}></af-icon-button>
              ${this.touch?h`<af-icon-button size="sm" tone="on-image" icon="more" label=${n("wall.frameOptions",{frame:s.name})} @click=${()=>z(this,"wall-menu",s.device_id)}></af-icon-button>`:h`<af-menu
                    anchor=".slot"
                    placement="bottom-end"
                    distance="14"
                    .items=${this.menuItems()}
                    label=${n("wall.frameOptions",{frame:s.name})}
                    @af-select=${u=>this.act(u.detail.id,s.device_id)}
                  >
                    <af-icon-button slot="trigger" size="sm" tone="on-image" icon="more" label=${n("wall.frameOptions",{frame:s.name})}></af-icon-button>
                  </af-menu>`}
            </div>`:$}
    </div>`}frameMenu(){return this.menuItems()}onContext(t,e){if(this.interactive){if(this.touch){if(!this.store.value.state.isAdmin)return;t.preventDefault(),z(this,"wall-menu",e);return}t.preventDefault(),this.editing&&this.selected!==e&&z(this,"wall-select",e),this.openContext(e,t.clientX,t.clientY)}}roomOf(t){if(!t)return null;for(const e of this.store.value.house().sections){const a=e.rooms.find(i=>i.area.area_id===t);if(a)return{area:a.area.name,floor:e.floor?.name??null}}return null}roomText(t){return t.floor&&this.store.value.state.home.floors.length>1?`${t.area}, ${t.floor}`:t.area}renderLabel(t){const e=this.store.value,a=this.entry(t.device_id);if(!a)return $;const i=this.labelPlaces[t.device_id],s=this.roomOf(a.info.area_id),o=Ot(a,e.activeDelivery(t.device_id),e.lastDelivery(t.device_id),e.state.dismissed),r=i?Ae(i.side,ue.menu):{dx:0,dy:0},d=this.shownIds().includes(t.device_id);return h`<af-wall-label
      class="${d?"on":""} ${t.device_id===this.selected?"selected":""}"
      data-id=${t.device_id}
      name=${Mt(a,e.state.frames,e.state.home,ct())}
      .area=${s?.area??null}
      .floor=${s?.floor??null}
      .floors=${e.state.home.floors.length}
      .kind=${o.kind}
      text=${o.text}
      tone=${i?.tone??"ink"}
      ?mixed=${i?.mixed??false}
      ?narrow=${this.touch}
      style=${W({left:i?`${i.x.toFixed(1)}px`:"0",top:i?`${i.y.toFixed(1)}px`:"0","--dx":`${r.dx}px`,"--dy":`${r.dy}px`})}
    ></af-wall-label>`}async dropIn(){await this.updateComplete;const t=[...this.renderRoot.querySelectorAll(".slot .lift")];await Promise.all(t.map((e,a)=>$t(e,[{opacity:0,transform:"translateY(-24px)"},{opacity:1,transform:"none"}],{duration:at.image,easing:kt.out,delay:a*90,fill:"backwards"})))}viewWindow(t){if(this.zoom&&this.zoomWin)return this.zoomWin;const e=this.box.wide;if(!e&&!this.crop)return{x:0,y:0,w:1,h:1};const a=t.map(i=>q(i,this.shape(i.device_id)));return e?Ke(a,this.box.aspect):Nt(a,this.aspect)}render(){const t=this.store.value,e=this.scaled.filter(o=>t.frame(o.device_id)),a=this.viewWindow(e),i={left:`${(-a.x/a.w*100).toFixed(4)}%`,top:`${(-a.y/a.h*100).toFixed(4)}%`,width:`${(100/a.w).toFixed(4)}%`,height:`${(100/a.h).toFixed(4)}%`},s=!!this.background&&!!this.failed[this.background];return h`<div
      class="fit"
      @click=${o=>{this.interactive&&!o.target.closest?.(".slot")&&z(this,"wall-select","")}}
    >
      <div
        class="viewport ${this.editing?"edit":""} ${this.zoom?"zoom":""} ${this.labels?"":"labels-off"} ${s?"missing":""}"
        role="group"
        aria-label=${n("wall.stage",{place:this.placeName})}
        @keydown=${this.onKey}
        @pointermove=${this.onMove}
        @pointerup=${this.onUp}
        @pointercancel=${this.onUp}
      >
        <div class="probes" aria-hidden="true"><i class="probe gap"></i><i class="probe inset"></i><i class="probe tight"></i></div>
        <div class="photo ${this.background?"on-photo":""}" style=${W(i)}>
          ${this.renderBackground()}
          <div class="layer">
            ${this.markFresh(e.map(o=>o.device_id))}${pe(e,o=>o.device_id,(o,r)=>this.renderSlot(o,r))}
            ${this.labels?e.map(o=>this.renderLabel(o)):$}
            <div class="guides" aria-hidden="true">${this.guides.map(o=>this.renderGuide(o))}</div>
          </div>
        </div>
      </div>
      <af-menu
        class="context"
        .items=${this.contextItems()}
        label=${n("wall.frameOptions",{frame:this.store.value.frame(this.contextId)?.info.name??""})}
        @af-select=${o=>this.act(o.detail.id,this.contextId)}
      ></af-menu>
    </div>`}};g.styles=[Y,We];w([v()],g.prototype,"background",2);w([v({attribute:false})],g.prototype,"placements",2);w([v({attribute:false})],g.prototype,"wallMm",2);w([v({attribute:false})],g.prototype,"slots",2);w([v({attribute:false})],g.prototype,"areas",2);w([v({type:Boolean,reflect:true})],g.prototype,"editing",2);w([v()],g.prototype,"selected",2);w([v({type:Boolean})],g.prototype,"labels",2);w([v({type:Boolean})],g.prototype,"progress",2);w([v({type:Boolean})],g.prototype,"crop",2);w([v({type:Number})],g.prototype,"aspect",2);w([v({type:Boolean,reflect:true})],g.prototype,"fill",2);w([v({type:Boolean,reflect:true})],g.prototype,"touch",2);w([v({type:Boolean})],g.prototype,"interactive",2);w([v({type:Boolean})],g.prototype,"removable",2);w([v({attribute:"drop-target"})],g.prototype,"dropTarget",2);w([v({type:Boolean})],g.prototype,"carrying",2);w([v({attribute:"place-name"})],g.prototype,"placeName",2);w([v({attribute:"stage-radius"})],g.prototype,"stageRadius",2);w([v({type:Boolean})],g.prototype,"zoom",2);w([P()],g.prototype,"guides",2);w([P()],g.prototype,"dragging",2);w([P()],g.prototype,"photoPx",2);w([P()],g.prototype,"labelPlaces",2);w([P()],g.prototype,"hovered",2);w([P()],g.prototype,"focused",2);w([P()],g.prototype,"previousBackground",2);w([P()],g.prototype,"loaded",2);w([P()],g.prototype,"failed",2);w([P()],g.prototype,"viewPx",2);w([P()],g.prototype,"zoomWin",2);w([J(".photo")],g.prototype,"photoEl",2);w([J(".viewport")],g.prototype,"viewportEl",2);w([P()],g.prototype,"contextId",2);g=w([V("af-wall-stage")],g);export{ha as l,fa as p,pa as s};
