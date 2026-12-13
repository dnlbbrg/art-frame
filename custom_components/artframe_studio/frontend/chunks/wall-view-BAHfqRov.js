import{i as S,b as C,r as p,A as L,S as q,a as pe,s as D,d as ve,t as i,e as x,c as h,f as o,w as B,l as we,g as be,O as ye,h as $e,D as V,j as R,k as ke,n as b,m as k,T as xe,u as Pe,o as w,p as I,E,q as $,v as N,x as Ee,y as W,z as Oe,B as J,C as _e,F as ee,G as te,H,W as Te,I as ae,J as se,K as Ie,L as ie,P as Se,M as Ae,N as Me,Q as De,R as Fe,U as Ce,V as Le,X as Re,Y as z,Z as ze,_ as Be}from"./main-CL3v-DH4.js";import{l as re,s as j,p as Ne}from"./wall-stage-CJy4xmmt.js";import{S as fe}from"./logic-DYrzdz6H.js";import"./af-tool-group-CZcmk64O.js";import"./af-confirm-CuNK2g8y.js";import"./af-filter-register-jRRZk4Sb.js";import"./af-frame-label-BRctDTKx.js";import"./strings-Dy3Imtlh.js";import"./sleep-logic-CptCaLlg.js";import"./strings-BzXE4hjY.js";import{u as We}from"./frame-picker-DQLg1jPU.js";import"./af-send-button-CyzBqcGV.js";import{r as ne,p as qe,a as Ue,d as He}from"./af-drag-ghost-BeYbcrCs.js";import{u as oe,v as je,r as X,s as Xe,a as Ke,n as K,b as Ye,i as M}from"./model-y_8EX5ec.js";import{b as Qe}from"./drag-session-BLwRBu_7.js";import"./wall-tabs-B3tlulAK.js";const Ve=S`:host{display: block;min-width: 0;--_inline: var(--af-edge);}:host(:not([size="narrow"])){margin-bottom: calc(-1 * var(--af-dock-h, 0px));}.page{display: grid;grid-template-columns: minmax(0, 1fr);grid-template-rows: auto minmax(0, 1fr) auto;height: 100%;min-height: 0;}.page > .bar{grid-row: 1;}.page > .stage-area, .page > .body{grid-row: 2;}.page > .tray-wrap, .page > .place-empty{grid-row: 3;}.body{min-height: 0;overflow-y: auto;}:host([size="narrow"]) .page{display: flex;flex-direction: column;height: auto;min-height: var(--_fill, 0px);}.bar{position: relative;z-index: var(--af-z-wall-ui);display: flex;align-items: stretch;gap: var(--af-space-4);min-height: var(--af-toolbar-h);padding: 0 var(--_inline);background: var(--af-surface-ground);border-bottom: var(--af-border);}:host([size="narrow"]) .bar{position: sticky;top: 0;min-height: var(--af-space-12);padding: 0 var(--_inline);gap: var(--af-space-1);}:host([size="narrow"]) .places > af-help:last-child{margin-inline-end: var(--af-help-hang);}.places{flex: 1;min-width: 0;display: flex;align-items: stretch;margin-bottom: calc(-1 * var(--af-line-w));}af-wall-tabs{min-width: 0;max-width: 100%;}.places > af-wall-tabs:first-child{margin-inline-start: var(--af-tab-hang);}.tools > af-help:last-child{margin-inline-end: var(--af-help-hang);}.places > af-help{flex: none;align-self: center;}.add-place{flex: none;align-self: center;}.add-place.pinned{display: inline-flex;align-items: center;}af-wall-tabs + .add-place.pinned{height: var(--af-control-h-sm);margin-left: var(--af-space-1);padding-left: var(--af-space-1);border-left: var(--af-border);}.tools, .edit-tools{flex: none;display: flex;align-items: center;gap: var(--af-space-2);}.edit-tools{flex: 1 1 0;justify-content: flex-end;animation: tools-in var(--af-dur-base) var(--af-ease-out);}.edit-tools > *{flex: none;}.scale{display: flex;align-items: center;gap: var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.scale af-field{flex: none;}:host([size="narrow"]) .scale{padding: 0 var(--af-gutter) var(--af-space-3);}.bar.editing .places{flex: 0 1 auto;}@keyframes tools-in{from{opacity: 0;transform: translateY(calc(-1 * var(--af-space-2)));}}.save{display: inline-flex;align-items: center;gap: var(--af-space-2);min-width: 0;padding: 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);white-space: nowrap;}.save .swatch{flex: none;width: var(--af-mark);height: var(--af-mark);background: var(--af-success);transition: background-color var(--af-dur-base) var(--af-ease-std);}.save.saving .swatch{background: var(--af-sending);}.save.error{color: var(--af-danger-text);}.save.error .swatch{background: var(--af-danger);}.save af-button{--af-link-color: inherit;}.stage-area{position: relative;min-height: 0;padding: var(--af-space-6) var(--_inline);background: var(--af-surface-ground);transition: padding-bottom var(--af-dur-base) var(--af-ease-std);}.swap{position: relative;height: 100%;min-height: 0;}.swap af-wall-stage.ghost{position: absolute;inset: 0;pointer-events: none;}:host([size="narrow"]) .stage-area{padding: 0;}.swap af-wall-stage{height: 100%;isolation: isolate;}:host([size="narrow"]) .swap{touch-action: pan-y;overflow-x: clip;}:host([size="narrow"]) .swap af-wall-stage{height: auto;--stage-radius: 0;}.stage-area:has(> .photo-note){display: flex;flex-direction: column;}.stage-area:has(> .photo-note) > .swap{flex: 1 1 0;}:host([size="narrow"]) .stage-area:has(> .photo-note) > .swap{flex: none;}.photo-note{flex: none;}:host([size="narrow"]) .photo-note{padding-inline: var(--af-gutter);}.corner{position: absolute;left: calc(var(--_inline) + var(--af-space-3));bottom: calc(var(--af-space-6) + var(--af-space-3));z-index: var(--af-z-wall-ui);}:host([size="narrow"]) .corner{left: var(--af-space-3);bottom: var(--af-space-3);}.hint{display: flex;flex-wrap: wrap;column-gap: var(--af-space-1);margin: 0;font: var(--af-type-meta);color: var(--af-text-2);animation: fade-in var(--af-dur-base) var(--af-ease-std) backwards;animation-delay: var(--af-dur-fast);}.hint > span{white-space: nowrap;}.stage-area:has(> .stage-hint){padding-top: var(--af-space-12);}.stage-hint{position: absolute;top: 0;left: var(--_inline);right: var(--_inline);height: var(--af-space-12);align-content: center;justify-content: center;text-align: center;}:host([size="narrow"]) .hint{display: block;flex: none;padding: var(--af-space-3) var(--af-gutter);white-space: normal;text-align: left;}:host([size="narrow"]) .page.editing{height: var(--_fill, auto);}:host([size="narrow"]) .page.editing .stage-area{flex: 1 1 0;overflow: hidden;}@keyframes fade-in{from{opacity: 0;}}`,Ge=S`.tray-wrap{display: grid;grid-template-rows: 1fr;transition: grid-template-rows var(--af-dur-base) var(--af-ease-std);}.tray-wrap > .clip{min-height: 0;overflow: hidden;}.tray-wrap.folded{grid-template-rows: 0fr;}.tray-wrap af-wall-picker{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.tray-wrap.folded af-wall-picker{opacity: 0;}.place-empty{display: flex;align-items: center;gap: var(--af-space-6);height: calc(var(--af-thumb-lg) + var(--af-space-2));padding: 0 var(--_inline);background: var(--af-surface-raised);border-top: var(--af-border);}.place-empty .say{flex: 1 1 0;min-width: 0;display: flex;flex-direction: column;gap: var(--af-space-1);}.place-empty .say strong{font: var(--af-type-ui-strong);color: var(--af-text);}.place-empty .say span{font: var(--af-type-body);color: var(--af-text-2);text-wrap: pretty;}.place-empty af-button{flex: none;}:host([size="narrow"]) .place-empty{height: auto;min-height: calc(var(--af-thumb-lg) + var(--af-space-2));padding-block: var(--af-space-3);flex-wrap: wrap;gap: var(--af-space-3) var(--af-space-6);padding-inline: var(--af-gutter);}:host([size="narrow"]) .place-empty .say{flex-basis: 100%;}.row-head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-3);padding: var(--af-space-6) var(--af-gutter) var(--af-space-2);}.row-head h2{margin: 0;font: var(--af-type-subhead);}.row{display: flex;gap: var(--af-space-4);padding: var(--af-space-2) var(--af-gutter) calc(var(--af-page-end) + var(--af-safe-bottom));overflow-x: auto;scroll-snap-type: x proximity;scroll-padding: 0 var(--af-gutter);scrollbar-width: none;overscroll-behavior-x: contain;}.row::-webkit-scrollbar{display: none;}.plain-wall .row{padding-bottom: var(--af-space-8);}.plain-wall{margin-top: var(--af-space-8);}:host([size="narrow"]) .plain-wall{margin: var(--af-space-6) 0 0;}.plain-wall .row-head{padding-top: var(--af-space-4);}.card{flex: none;align-self: flex-start;width: var(--af-frame-mini);text-align: left;scroll-snap-align: start;}.card af-frame{pointer-events: none;}.card .frame-wrap{display: flex;align-items: flex-end;justify-content: center;height: calc(var(--af-frame-mini) * 33.5 / 26.7);}.card .frame-wrap > af-frame{transition: transform var(--af-dur-press) var(--af-ease-std);}.card:active .frame-wrap > af-frame{transform: scale(var(--af-press-scale));}.card af-frame-label{width: 100%;}.edit-bar{position: sticky;bottom: 0;z-index: var(--af-z-selection-bar);display: flex;align-items: center;gap: var(--af-space-2);min-height: calc(var(--af-space-16) + var(--af-safe-bottom));margin-top: auto;padding: 0 var(--af-space-3) var(--af-safe-bottom);background: var(--af-surface-raised);border-top: var(--af-border);animation: bar-in var(--af-dur-slow) var(--af-ease-out);}.edit-bar .grow{flex: 1;min-width: 0;}.edit-bar .save{padding: 0;}@keyframes bar-in{from{transform: translateY(100%);}}.empty-wrap{max-width: calc(var(--af-measure) + 2 * var(--_inline));padding: var(--af-space-12) var(--_inline);}.body:has(> .empty-wrap){display: flex;flex-direction: column;}.body > .empty-wrap{flex: 1 0 auto;display: flex;flex-direction: column;justify-content: safe center;}.body > .empty-wrap > af-empty{min-height: 0;}.empty-wrap.wide{max-width: none;}.empty-wrap.top{justify-content: flex-start;}.empty-wrap.top af-empty{justify-content: start;padding: var(--af-space-8) var(--af-gutter) 0;}.empty-wrap.top + .plain-wall, .empty-wrap.top .plain-wall{margin-top: 0;}:host([size="narrow"]) .empty-wrap.wide{padding-inline: 0;}:host([size="narrow"]) .empty-wrap.wide af-empty{padding-inline: var(--af-gutter);}:host([size="narrow"]) .empty-wrap{padding: var(--af-space-8) var(--af-gutter);}.names{display: flex;flex-direction: column;margin: 0;padding: 0;list-style: none;}.names li{display: flex;align-items: center;gap: var(--af-space-2);min-height: var(--af-space-12);border-bottom: var(--af-border);font: var(--af-type-ui);}.names li:last-child{border-bottom: 0;}.names li span{flex: 1;min-width: 0;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;}.new-place{display: flex;flex-direction: column;gap: var(--af-space-5);}.new-place .areas-group{margin-top: calc(-1 * var(--af-space-3));}.new-place .areas{display: flex;flex-wrap: wrap;gap: var(--af-space-2);}.areas-group .floor{display: block;margin: var(--af-space-3) 0 var(--af-space-2);color: var(--af-text-2);font: var(--af-type-meta);}.group-label{display: block;font: var(--af-type-ui-strong);}.group-hint{display: block;margin-bottom: var(--af-space-3);color: var(--af-text-2);font: var(--af-type-meta);}@media (prefers-reduced-motion: reduce){.edit-tools, .edit-bar{animation: fade-in var(--af-dur-fast) var(--af-ease-linear);}.tray-wrap{transition: none;}}`;var Ze=Object.defineProperty,Je=Object.getOwnPropertyDescriptor,G=(e,t,a,s)=>{for(var r=s>1?void 0:s?Je(t,a):t,n=e.length-1,l;n>=0;n--)(l=e[n])&&(r=(s?l(t,a,r):l(r))||r);return s&&r&&Ze(t,a,r),r};const et="wand-sideboard",le={x:.5,y:.45};function ue(e){const t=s=>({x:s.x+s.width/2,y:s.y+$e(s.width,V)/2}),a=s=>Math.hypot(t(s).x-le.x,t(s).y-le.y);return[...e].sort((s,r)=>a(s)-a(r))}function ce(e,t,a){return be(t,ue(e.default_slots),a,e.width_mm??ye,e.free_areas??[])}let F=class extends L{constructor(){super(...arguments),this.chosen="",this.busy=false,this.store=new q(this),this.size=new pe(this),this.shapeById=e=>{const t=this.store.value.frame(e)?.info;return t?D(t):void 0}}background(){const{backgrounds:e,frames:t}=this.store.value.state;return e.find(a=>a.id===this.chosen)??ve(e,et,t.length)}async create(){const e=this.background();if(!e||this.busy||!this.store.value.state.isAdmin)return;const t=this.store.value.actions,a=this.store.value.state.frames.map(s=>s.info.device_id);this.busy=true;try{const s=await t.createPlace(i("wall.first.placeName"),e.id);await t.setPlacements(s.id,ce(e,a,this.shapeById))}catch(s){this.store.value.toast(i("wall.placeError",{reason:x(s)}),{tone:"red"})}finally{this.busy=false}}render(){const{frames:e,backgrounds:t}=this.store.value.state,a=this.background();if(!a)return h;this.setAttribute("size",this.size.value);const s=this.size.value==="narrow",r=e.length,n=this.store.value.state.isAdmin,l=ue(a.default_slots),d=ce(a,e.map(c=>c.info.device_id),this.shapeById);return o`<div class="first">
      <section class="pick" aria-labelledby="first-head">
        <h2 id="first-head" data-headline>${i("wall.emptyTitle")}</h2>
        <p class="lead">${i("wall.first.lead",{n:r})}</p>
        <span class="group-label" id="first-photo" aria-hidden="true">${i("wall.photoLabel")}</span>
        <af-wall-backgrounds label=${i("wall.photoLabel")} ?manage=${n} .backgrounds=${t} value=${a.id} @af-change=${c=>this.chosen=c.detail}></af-wall-backgrounds>
        ${n?o`<af-button class="go" variant="primary" icon="plus" ?loading=${this.busy} @click=${()=>void this.create()}>${i("wall.createPlace")}</af-button>`:h}
      </section>
      <section class="preview" aria-label=${i("wall.first.preview")}>
        <span class="tag">${i("wall.first.preview")}</span>
        <div>
          <af-wall-stage
            .crop=${s}
            .aspect=${4/3}
            .labels=${false}
            .progress=${false}
            .slots=${l}
            .placements=${d}
            .wallMm=${B(d,this.shapeById)}
            .interactive=${false}
            background=${a.url}
            place-name=${i("wall.first.placeName")}
          ></af-wall-stage>
        </div>
        <p class="caption">${i("wall.first.caption",{n:r,photo:we(a.name)})}</p>
      </section>
    </div>`}};F.styles=[C,S`:host{display: block;min-height: 100%;}.first{display: grid;grid-template-columns: minmax(0, var(--af-statement-max)) minmax(0, 1fr);grid-template-areas: "pick preview";gap: var(--af-object-gap);min-height: 100%;padding: var(--af-space-6) var(--_inline, var(--af-gutter));box-sizing: border-box;}:host([size="medium"]) .first, :host([size="narrow"]) .first{grid-template-columns: minmax(0, 1fr);grid-template-areas: "preview" "pick";align-content: start;gap: var(--af-space-8);}:host([size="narrow"]) .first{padding: 0 0 var(--af-space-8);}.pick{grid-area: pick;align-self: center;min-width: 0;}:host([size="narrow"]) .pick{padding-inline: var(--af-gutter);}h2{margin: 0 0 var(--af-space-2);font: var(--af-type-page);text-wrap: balance;}.lead{margin: 0 0 var(--af-space-6);font: var(--af-type-body);color: var(--af-text-2);text-wrap: pretty;}.group-label{display: block;margin-bottom: var(--af-space-3);font: var(--af-type-ui-strong);}.go{margin-top: var(--af-space-6);}.preview{grid-area: preview;align-self: center;display: flex;flex-direction: column;gap: var(--af-space-3);min-width: 0;}.caption{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}:host([size="narrow"]) .caption, :host([size="narrow"]) .tag{padding-inline: var(--af-gutter);}.tag{font: var(--af-type-ui-strong);color: var(--af-text-2);}`];G([p()],F.prototype,"chosen",2);G([p()],F.prototype,"busy",2);F=G([R("af-wall-first")],F);const tt=S`:host([layout="grid"]){display: contents;}.head{display: flex;align-items: center;gap: var(--af-space-2);padding-bottom: var(--af-space-3);}.head .for-line{flex: 1;min-width: 0;font: var(--af-type-meta);color: var(--af-text-2);}.head .for-line strong{color: var(--af-text);font: var(--af-type-ui-strong);}.grid{display: grid;grid-template-columns: repeat(3, minmax(0, 1fr));gap: var(--af-space-0);flex: 1;align-content: start;}.grid .tile{width: 100%;height: auto;aspect-ratio: 3 / 4;touch-action: pan-y;}.grid .sentinel{grid-column: 1 / -1;height: var(--af-line-w);width: auto;}.why[slot="footer"], af-notice[slot="footer"]{flex: 1 1 100%;max-width: none;text-align: start;}af-send-button[slot="footer"]{flex: 1 1 calc((100% - var(--af-space-3)) / 2);flex-direction: column;min-width: fit-content;max-width: none;}`;var at=Object.defineProperty,st=Object.getOwnPropertyDescriptor,v=(e,t,a,s)=>{for(var r=s>1?void 0:s?st(t,a):t,n=e.length-1,l;n>=0;n--)(l=e[n])&&(r=(s?l(t,a,r):l(r))||r);return s&&r&&at(t,a,r),r};const _="__all",Y=fe.stripGap,it={portrait:54,landscape:96};let g=class extends L{constructor(){super(...arguments),this.frameId="",this.layout="strip",this.noWall=false,this.open=false,this.aside=false,this.orientation="portrait",this.album=_,this.query="",this.searchOpen=false,this.picked="",this.sending=false,this.edge={start:true,end:false},this.viewport={left:0,width:800},this.store=new q(this),this.tick=new xe(this),this.searchTimer=0,this.uploading=false,this.sendPicked=()=>{this.picked&&this.frameId&&!this.disabledReason()&&this.send(this.picked,this.frameId)},this.syncEdge=()=>{const e=this.stripEl;if(!e)return;const t={start:e.scrollLeft<=2,end:e.scrollLeft+e.clientWidth>=e.scrollWidth-2};(t.start!==this.edge.start||t.end!==this.edge.end)&&(this.edge=t),(Math.abs(e.scrollLeft-this.viewport.left)>40||e.clientWidth!==this.viewport.width)&&(this.viewport={left:e.scrollLeft,width:e.clientWidth})},this.onKeydown=e=>{e.key!=="Escape"||!this.searchOpen||(e.preventDefault(),e.stopPropagation(),this.closeSearch(true))},this.openSearch=async()=>{this.searchOpen=true,await this.updateComplete,this.field?.focus()}}connectedCallback(){super.connectedCallback(),this.addEventListener("keydown",this.onKeydown)}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),window.clearTimeout(this.searchTimer),this.dragHost&&this.drag?.state==="ending"||this.drag?.abort()}get libraryQuery(){return{view:"all",album:this.album===_?null:this.album,query:this.query}}willUpdate(){const e=this.store.value;this.layout==="grid"&&!this.open||e.state.status==="ready"&&!e.library(this.libraryQuery)&&e.loadLibrary(this.libraryQuery)}updated(){this.observer?.disconnect();const e=this.sentinel;e&&(this.observer=new IntersectionObserver(t=>{const a=this.store.value.library(this.libraryQuery);t.some(s=>s.isIntersecting)&&a&&!a.done&&!a.loading&&!a.error&&this.store.value.loadLibrary(this.libraryQuery,true)},{rootMargin:"0px 240px 400px 0px"}),this.observer.observe(e)),this.syncEdge()}images(){return this.store.value.library(this.libraryQuery)?.images??[]}blocked(){const e=this.store.value;return e.state.connected?e.budgetExhausted()?{text:i("wall.sendDisabledBudget",{time:oe(this.tick.now)}),alert:true}:this.frameId?this.picked?null:{text:i("wall.sendDisabledImage"),alert:false}:{text:i("wall.sendDisabledFrame"),alert:false}:{text:i("wall.sendDisabledLost"),alert:true}}disabledReason(){return this.blocked()?.text??""}async upload(e){const t=We(e);if(!this.store.value.state.isAdmin||!t.length||this.uploading)return;const a=this.store.value;this.uploading=true;let s=0,r="";for(const n of t)try{await a.actions.upload(n,{albumId:this.album===_?null:this.album}),s+=1}catch(l){r=Pe(l)}this.uploading=false,s&&(a.toast(i("toast.uploaded",{n:s}),{tone:"green"}),a.invalidateLibrary(this.libraryQuery),a.loadLibrary(this.libraryQuery)),r&&a.toast(i("toast.uploadFailed",{reason:r}),{tone:"red"})}async send(e,t){const a=this.store.value;if(this.sending)return false;this.sending=true;try{return await a.actions.send({image_ids:[e],targets:[t],fit:"cover"}),this.closeSearch(),w(this,"wall-sent",{imageId:e,deviceId:t}),true}catch(s){return a.toast(i("wall.sendFailed",{reason:x(s)}),{tone:"red"}),false}finally{this.sending=false}}pick(e){this.picked=this.picked===e?"":e}onTileKey(e,t){e.key==="Enter"&&this.picked===t&&(e.preventDefault(),this.sendPicked())}onWheel(e){const t=this.stripEl;!t||Math.abs(e.deltaX)>Math.abs(e.deltaY)||(e.preventDefault(),t.scrollLeft+=e.deltaY)}page(e){const t=this.stripEl;t?.scrollBy({left:e*t.clientWidth*.8,behavior:"smooth"})}onTileDown(e,t){if(e.button!==0)return;const a=this.images().find(d=>d.id===t);if(!a)return;const s=e.currentTarget,r=this.stripEl?.scrollLeft??0,n=this.layout==="grid",l=n?ne(s):null;this.drag=Qe({host:this.dragHost??this.renderRoot,down:e,picture:qe(a,this.orientation==="landscape"?4/3:3/4),source:()=>l??(s.isConnected?ne(s):null),intent:n?void 0:(d,c)=>c<0&&Math.abs(c)>Math.abs(d)*.5?"drag":"scroll",onScroll:d=>{this.stripEl&&(this.stripEl.scrollLeft=r-d)},hit:(d,c)=>this.hitAt(d,c),onStart:()=>{s.toggleAttribute("dragging",true),w(this,"wall-drag",{imageId:t,x:e.clientX,y:e.clientY,phase:"start"})},onMove:(d,c)=>w(this,"wall-drag",{imageId:t,x:d,y:c,phase:"move"}),onDrop:(d,c)=>{w(this,"wall-drag",{imageId:t,x:d,y:c,phase:"drop"})},onCancel:()=>w(this,"wall-drag",{imageId:t,x:e.clientX,y:e.clientY,phase:"cancel"}),onEnd:()=>{s.toggleAttribute("dragging",false),this.drag=void 0}})}hitAt(e,t){const a=this.dropAt?.(e,t)??null;if(!a)return null;const s=this.store.value,r=s.state.connected?s.budgetExhausted()?i("wall.sendDisabledBudget",{time:oe(this.tick.now)}):"":i("wall.sendDisabledLost");return r?{...a,accepts:false,reason:r}:a}finishDrag(){this.drag?.abort()}albumItems(){return[{id:_,label:i("wall.allImages"),checked:this.album===_},...this.store.value.state.albums.map(e=>({id:e.id,label:e.name,checked:this.album===e.id}))]}albumLabel(){return this.album===_?i("wall.allImages"):this.store.value.album(this.album)?.name??i("wall.allImages")}renderTools(){const e=o`<af-menu .items=${this.albumItems()} label=${i("wall.albums")} @af-select=${s=>this.album=s.detail.id}>
      <af-button slot="trigger" variant="quiet" size="sm" trailing-icon="chevron-down">${this.albumLabel()}</af-button>
    </af-menu>`,t=o`<af-icon-button
      class="search-toggle"
      icon=${this.searchOpen?"close":"search"}
      size="sm"
      label=${this.searchOpen?i("action.close"):i("wall.searchOpen")}
      shortcut=${this.searchOpen?"":"/"}
      @click=${()=>this.searchOpen?this.closeSearch(true):void this.openSearch()}
    ></af-icon-button>`,a=o`<af-field
          variant="search"
          placeholder=${i("wall.searchImages")}
          label=${i("wall.searchImages")}
          .value=${this.query}
          @af-input=${s=>{window.clearTimeout(this.searchTimer),this.searchTimer=window.setTimeout(()=>this.query=s.detail,220)}}
        ></af-field>`;return o`${this.searchOpen?a:e}${t}`}closeSearch(e=false){window.clearTimeout(this.searchTimer),this.query="",this.searchOpen&&(this.searchOpen=false,e&&this.updateComplete.then(()=>this.searchToggle?.shadowRoot?.querySelector("button")?.focus()))}focusSearch(){this.openSearch()}uploadInput(){return o`<input
      type="file"
      multiple
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
      hidden
      @change=${e=>{const t=e.target;this.upload([...t.files??[]]),t.value=""}}
    />`}skeletons(e){return o`${Array.from({length:e?9:10},()=>o`<div class="tile skeleton shimmer" aria-hidden="true"></div>`)}`}renderTiles(e){const t=this.store.value,a=t.library(this.libraryQuery),s=a?.images??[];if(a?.error&&s.length===0)return o`<af-inline-error
        message=${i("wall.tilesLoadFailed")}
        detail=${i("wall.tilesLoadFailedText")}
        @af-retry=${()=>{t.invalidateLibrary(this.libraryQuery),t.loadLibrary(this.libraryQuery)}}
      ></af-inline-error>`;if(!a||a.loading&&s.length===0)return this.skeletons(e);if(s.length===0){const l=e?"page":"section";if(this.query)return o`<af-empty tier=${l} headline=${i("wall.noMatch",{query:this.query})} text=${i("wall.noMatchText")}>
          <af-button
            icon="close"
            @click=${()=>this.closeSearch(true)}
            >${i("wall.clearSearch")}</af-button
          >
        </af-empty>`;const d=this.album===_?"":t.album(this.album)?.name??"",c={view:"all",album:null,query:""},m=t.library(c);if(d&&(!m||m.loading))return t.loadLibrary(c),this.skeletons(e);const y=t.state.isAdmin;if(d&&(m?.images.length??0)>0)return o`<af-empty tier=${l} headline=${i("wall.albumEmpty",{name:d})} text=${y?i("wall.albumEmptyText"):""}>
          ${y?o`<af-button variant="primary" icon="upload" ?loading=${this.uploading} loading-label=${i("wall.uploading")} @click=${()=>this.fileInput?.click()}>${i("wall.uploadImages")}</af-button>`:h}
          <af-button @click=${()=>this.album=_}>${i("wall.showAllImages")}</af-button>
          ${y?this.uploadInput():h}
        </af-empty>`;if(!y)return o`<af-empty tier=${l} headline=${i("wall.noImages")}></af-empty>`;const O=this.frameId?t.frameName(this.frameId):"";return o`<af-empty tier=${l} headline=${i("wall.noImages")} text=${O?i("wall.noImagesText",{frame:O}):i("wall.noImagesTextAny")}>
        <af-button variant="primary" icon="upload" ?loading=${this.uploading} loading-label=${i("wall.uploading")} @click=${()=>this.fileInput?.click()}>${i("wall.uploadImages")}</af-button>
        ${this.uploadInput()}
      </af-empty>`}const r=it[this.orientation],n=e?{start:0,end:s.length,before:0,after:0}:je(this.viewport.left,this.viewport.width,r,Y,s.length,3);return o`${n.before?o`<span style=${`flex:none;width:${n.before-Y}px`} aria-hidden="true"></span>`:h}${s.slice(n.start,n.end).map(l=>o`<af-thumb
          class="tile"
          pressed
          ratio=${this.orientation==="landscape"?"4/3":"3/4"}
          .image=${l}
          ?selected=${this.picked===l.id}
          label=${l.title??i("common.untitled")}
          @click=${()=>this.pick(l.id)}
          @dblclick=${()=>{this.picked=l.id,this.sendPicked()}}
          @keydown=${d=>this.onTileKey(d,l.id)}
          @pointerdown=${d=>this.onTileDown(d,l.id)}
        ></af-thumb>`)}${n.after?o`<span style=${`flex:none;width:${n.after-Y}px`} aria-hidden="true"></span>`:h}
      <span class="sentinel" aria-hidden="true"></span>`}renderSend(){const e=this.blocked(),t=e?.text??"",a=this.frameId?this.store.value.frameName(this.frameId):"",s=this.layout==="grid",r=!this.frameId&&e?.text===i("wall.sendDisabledFrame"),n=e&&!r?e.text:i(s?"wall.dragHintHold":"wall.dragHint"),d=!this.store.value.state.connected?o`<af-notice id="why" slot=${s?"footer":h} tone="warning" text=${n}></af-notice>`:n?o`<span class="why ${e?.alert?"alert":""}" slot=${s?"footer":h} id="why" role="status">${n}</span>`:h,c=this.frameId?o`<af-send-button
          slot=${s?"footer":h}
          .targets=${[{id:this.frameId,name:a,orientation:this.orientation}]}
          ?narrow=${s}
          ?disabled=${!!t}
          disabled-reason=${t}
          ?busy=${this.sending}
          aria-describedby="why"
          @af-send=${this.sendPicked}
          @af-pick=${()=>this.store.value.toast(i(this.noWall?"wall.chooseFrameRow":"wall.chooseFrame"))}
        ></af-send-button>`:o`<af-button slot=${s?"footer":h} variant="primary" icon="send" disabled disabled-reason=${t} aria-describedby="why">${i("action.send")}</af-button>`;return s?o`${d}<af-button slot="footer" variant="quiet" @click=${()=>w(this,"wall-close")}>${i("action.cancel")}</af-button>${c}`:o`<div class="send">${c}${d}</div>`}renderFor(){const e=this.store.value,t=this.frameId?e.frame(this.frameId):void 0,a=t?.status?.online===false;return o`<div class="for">
      <div class="for-line">
        ${t?o`<span class="meta">${i("wall.for")}</span>`:h}
        <span class="name ${t?"":"none"}">${t?t.info.name:i(this.noWall?"wall.chooseFrameRow":"wall.chooseFrame")}</span>
        ${a?o`<span class="tag">${i("wall.offlineTag")}</span>`:h}
      </div>
      <div class="tools">${this.renderTools()}</div>
    </div>`}render(){if(this.layout==="grid"){const t=this.frameId?this.store.value.frame(this.frameId):void 0;return o`<af-sheet
        heading=${i("wall.pickTitle")}
        detent="full"
        ?open=${this.open}
        ?aside=${this.aside}
        @af-close=${a=>{a.target===a.currentTarget&&w(this,"wall-close")}}
      >
        ${this.open?o`<div class="head">
                <div class="for-line">${t?o`${i("wall.for")} <strong>${t.info.name}</strong>`:o`<strong>${i(this.noWall?"wall.chooseFrameRow":"wall.chooseFrame")}</strong>`}</div>
                ${this.renderTools()}
              </div>
              <div class="grid" role="group" aria-label=${i("wall.imagesFor",{frame:t?.info.name??""})}>${this.renderTiles(true)}</div>
              ${this.renderSend()}`:h}
      </af-sheet>`}const e=this.edge;return o`<div class="tray">
      ${this.renderFor()}
      <div class="strip-wrap">
        <af-icon-button class="chev back ${e.start?"":"on"}" icon="previous" size="sm" tone="on-image" label=${i("wall.scrollBack")} @click=${()=>this.page(-1)}></af-icon-button>
        <div
          class="strip ${e.start?"at-start":""} ${e.end?"at-end":""}"
          role="group"
          aria-label=${i("wall.imagesFor",{frame:this.frameId?this.store.value.frameName(this.frameId):""})}
          @scroll=${this.syncEdge}
          @wheel=${{handleEvent:t=>this.onWheel(t),passive:false}}
        >
          ${this.renderTiles(false)}
        </div>
        <af-icon-button class="chev fwd ${e.end?"":"on"}" icon="next" size="sm" tone="on-image" label=${i("wall.scrollForward")} @click=${()=>this.page(1)}></af-icon-button>
      </div>
      ${this.renderSend()}
    </div>`}};g.styles=[C,ke,S`:host{display: block;min-width: 0;--_inline: var(--af-edge);}.tray{display: grid;grid-template-columns: minmax(var(--af-tile-min), var(--af-tile-max)) minmax(var(--af-tile-max), 1fr) auto;align-items: center;gap: var(--af-space-6);height: calc(var(--af-thumb-lg) + var(--af-space-2));padding: 0 var(--_inline);background: var(--af-surface-raised);border-top: var(--af-border);}.for{display: flex;flex-direction: column;gap: var(--af-space-1);min-width: 0;}.for-line{display: flex;align-items: baseline;gap: var(--af-space-2);min-width: 0;}.for .meta{flex: none;font: var(--af-type-meta);color: var(--af-text-2);}.for .name{min-width: 0;overflow: hidden;font: var(--af-type-ui-strong);text-overflow: ellipsis;white-space: nowrap;}.for .name.none{color: var(--af-text-2);font: var(--af-type-ui);white-space: normal;text-wrap: balance;}.for .tag{flex: none;font: var(--af-type-meta);color: var(--af-danger-text);}.tools{display: flex;align-items: center;gap: var(--af-space-1);min-width: 0;margin-left: calc(var(--af-space-3) * -1);}.tools af-field{flex: 1;min-width: 0;margin-left: var(--af-space-3);}.strip-wrap{position: relative;min-width: 0;height: 100%;display: flex;align-items: center;}.strip{display: flex;gap: var(--af-space-2);width: 100%;padding: var(--af-space-1) 0;overflow-x: auto;overflow-y: hidden;scroll-snap-type: x proximity;scrollbar-width: none;-webkit-mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);}.strip.at-start{-webkit-mask-image: linear-gradient(to right, var(--af-mask) 0, var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);mask-image: linear-gradient(to right, var(--af-mask) 0, var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);}.strip.at-end{-webkit-mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) 100%);mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) 100%);}.strip.at-start.at-end{-webkit-mask-image: none;mask-image: none;}.strip::-webkit-scrollbar{display: none;}.chev{position: absolute;top: 50%;z-index: var(--af-z-local-2);transform: translateY(-50%);opacity: 0;pointer-events: none;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.chev.back{left: 0;}.chev.fwd{right: 0;}.strip-wrap:hover .chev.on, .chev.on:focus-within{opacity: 1;pointer-events: auto;}@media (hover: none){.chev{display: none;}}.tile{flex: none;height: calc(var(--af-thumb-lg) * 3 / 4);aspect-ratio: 3 / 4;scroll-snap-align: start;touch-action: pan-x;user-select: none;-webkit-user-select: none;-webkit-touch-callout: none;}:host([orientation="landscape"]) .tile{aspect-ratio: 4 / 3;}.tile.skeleton{border-radius: var(--af-radius-xs);background: var(--af-surface-sunken);cursor: default;}.grid > :is(af-empty, af-inline-error){grid-column: 1 / -1;}.note{display: flex;align-items: center;gap: var(--af-space-3);min-width: 0;font: var(--af-type-ui);color: var(--af-text-2);}.note strong{color: var(--af-text);font: var(--af-type-ui-strong);}.sentinel{flex: none;width: var(--af-line-w);}.strip > .tile:not(:last-of-type){margin-inline-end: auto;}.strip > .sentinel{margin-inline-start: calc(-1 * (var(--af-space-2) + var(--af-line-w)));}.send{display: flex;flex-direction: column;align-items: flex-end;gap: var(--af-space-2);min-width: 0;}.send af-send-button{max-width: 100%;}.why{max-width: var(--af-tooltip-max);font: var(--af-type-meta);color: var(--af-text-2);text-align: right;text-wrap: balance;}.why.alert{color: var(--af-danger-text);}`,tt];v([b({attribute:"frame-id"})],g.prototype,"frameId",2);v([b({reflect:true})],g.prototype,"layout",2);v([b({type:Boolean,attribute:"no-wall"})],g.prototype,"noWall",2);v([b({type:Boolean})],g.prototype,"open",2);v([b({type:Boolean})],g.prototype,"aside",2);v([b({reflect:true})],g.prototype,"orientation",2);v([p()],g.prototype,"album",2);v([p()],g.prototype,"query",2);v([p()],g.prototype,"searchOpen",2);v([p()],g.prototype,"picked",2);v([p()],g.prototype,"sending",2);v([p()],g.prototype,"edge",2);v([p()],g.prototype,"viewport",2);v([k(".strip")],g.prototype,"stripEl",2);v([k(".sentinel")],g.prototype,"sentinel",2);v([k("af-field")],g.prototype,"field",2);v([k(".search-toggle")],g.prototype,"searchToggle",2);v([p()],g.prototype,"uploading",2);v([k("input[type=file]")],g.prototype,"fileInput",2);v([b({attribute:false})],g.prototype,"dropAt",2);v([b({attribute:false})],g.prototype,"dragHost",2);g=v([R("af-wall-picker")],g);var rt=Object.defineProperty,nt=Object.getOwnPropertyDescriptor,T=(e,t,a,s)=>{for(var r=s>1?void 0:s?nt(t,a):t,n=e.length-1,l;n>=0;n--)(l=e[n])&&(r=(s?l(t,a,r):l(r))||r);return s&&r&&rt(t,a,r),r};const ot=2500;let P=class extends L{constructor(){super(...arguments),this.places=[],this.backgrounds=[],this.index=0,this.portrait=false,this.shown=0,this.aspect=16/9,this.store=new q(this),this.idleTimer=0,this.switching=false,this.onVisibility=()=>{document.visibilityState==="visible"&&this.isConnected&&this.holdWake()},this.wakeUi=()=>{this.classList.remove("idle"),window.clearTimeout(this.idleTimer),this.idleTimer=window.setTimeout(()=>this.classList.add("idle"),ot)},this.onDown=e=>{this.wakeUi(),e.pointerType==="touch"&&(this.swipe={x:e.clientX,y:e.clientY})},this.onUp=e=>{const t=this.swipe;if(this.swipe=void 0,!t)return;const a=e.clientX-t.x;Math.abs(a)>60&&Math.abs(a)>Math.abs(e.clientY-t.y)*1.5&&this.go(a<0?1:-1)},this.onKey=e=>{if(!(e.metaKey||e.ctrlKey||e.altKey)){if(e.key==="ArrowRight")this.go(1);else if(e.key==="ArrowLeft")this.go(-1);else if(e.key==="Escape"||e.key==="f"||e.key==="F")w(this,"wall-present-exit");else return;e.preventDefault(),e.stopPropagation(),this.wakeUi()}}}connectedCallback(){super.connectedCallback(),this.setAttribute("role","dialog"),this.setAttribute("aria-modal","true"),this.setAttribute("aria-label",i("wall.present")),this.tabIndex=-1,this.observer=new ResizeObserver(()=>this.measure()),this.observer.observe(this),this.addEventListener("pointermove",this.wakeUi),this.addEventListener("pointerdown",this.onDown),this.addEventListener("pointerup",this.onUp),window.addEventListener("keydown",this.onKey,true),document.addEventListener("visibilitychange",this.onVisibility),this.shown=this.index,this.wakeUi(),this.holdWake(),I(this,[{opacity:0},{opacity:1}],{duration:$.base,easing:E.out,fill:"backwards"}),queueMicrotask(()=>this.focus({preventScroll:true}))}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),window.clearTimeout(this.idleTimer),this.removeEventListener("pointermove",this.wakeUi),this.removeEventListener("pointerdown",this.onDown),this.removeEventListener("pointerup",this.onUp),window.removeEventListener("keydown",this.onKey,true),document.removeEventListener("visibilitychange",this.onVisibility),this.wake?.release().catch(()=>{}),this.wake=void 0}measure(){const e=this.clientWidth,t=this.clientHeight;!e||!t||(this.aspect=e/t,this.portrait=t>e)}async holdWake(){try{const e=navigator.wakeLock;this.wake=await e?.request("screen")}catch{}}async go(e){const t=this.places.length;if(t<2||this.switching)return;this.switching=true;const a=(this.shown+e+t)%t,s=this.stageEl;s&&!N()?(await I(s,[{opacity:1},{opacity:0}],{duration:$.fadeOut,easing:E.in}),this.shown=a,await this.updateComplete,await I(s,[{opacity:0},{opacity:1}],{duration:$.fast,easing:E.out})):this.shown=a,this.switching=false,w(this,"wall-present-change",{index:a})}noneLines(e){const t=this.store.value,a=e.placements.map(s=>t.frame(s.device_id)).filter(s=>!!s);return a.length===0||a.some(s=>s.status?.online!==false&&s.current_url)?null:a.map(s=>s.status?.online===false?i("wall.presentNoneOffline",{frame:s.info.name,time:Ee(s.status.observed_at)}):i("wall.presentNoneYet",{frame:s.info.name}))}render(){const e=this.places[this.shown]??this.places[0];if(!e)return o``;const t=this.noneLines(e),a=this.backgrounds.find(r=>r.id===e.background_id),s=this.places.length>1;return o`<div class="surface">
        <af-wall-stage
          fill
          .crop=${this.portrait&&!t}
          .aspect=${this.aspect}
          .labels=${false}
          .interactive=${false}
          background=${t?"":a?.url??""}
          place-name=${e.name}
          .placements=${e.placements}
          .wallMm=${W(e,a)}
          class=${t?"bare":""}
        ></af-wall-stage>
        ${t?o`<div class="none" role="status">
              <h2 data-headline>${i("wall.presentNone")}</h2>
              ${t.map(r=>o`<p>${r}</p>`)}
            </div>`:h}
      </div>
      <div class="chrome">
        <div class="chip">
          <span>${e.name}</span>${s?o`<span class="count">${i("wall.presentCount",{n:this.shown+1,total:this.places.length})}</span>`:h}
        </div>
        ${s?o`<af-icon-button class="side prev" tone="on-image" icon="previous" label=${i("wall.prevPlace")} @click=${()=>void this.go(-1)}></af-icon-button>
              <af-icon-button class="side next" tone="on-image" icon="next" label=${i("wall.nextPlace")} @click=${()=>void this.go(1)}></af-icon-button>`:h}
        <af-icon-button class="exit" tone="on-image" icon="fullscreen-exit" label=${i("wall.exitPresent")} shortcut="Esc" @click=${()=>w(this,"wall-present-exit")}></af-icon-button>
      </div>`}};P.styles=[C,S`:host{position: fixed;inset: 0;z-index: var(--af-z-present);display: block;background: var(--af-surface-present);color: var(--af-text-on-present);touch-action: pan-y;}:host(.idle){cursor: none;}.surface{position: absolute;inset: 0;padding: var(--af-space-4);padding-top: max(var(--af-space-4), var(--af-safe-top, 0px));}:host([portrait]) .surface{padding: 0;}af-wall-stage{width: 100%;height: 100%;--stage-radius: var(--af-radius-md);}af-wall-stage.bare{--stage-plain: var(--af-surface-present);--stage-floor-fill: transparent;--stage-floor-line: transparent;}:host([portrait]) af-wall-stage{--stage-radius: 0px;}.chrome{position: absolute;inset: 0;pointer-events: none;transition: opacity var(--af-dur-base) var(--af-ease-std);}:host(.idle) .chrome{opacity: 0;}.chrome > *{pointer-events: auto;}:host(.idle) .chrome > *{pointer-events: none;}.chip{position: absolute;left: var(--af-space-4);bottom: max(var(--af-space-4), var(--af-safe-bottom, 0px));display: flex;align-items: baseline;gap: var(--af-space-3);padding: var(--af-space-2) var(--af-space-3);border-radius: var(--af-radius-sm);background: var(--af-surface-present);font: var(--af-type-ui-strong);}.chip .count{font: var(--af-type-meta);color: var(--af-text-on-present-2);}.side{position: absolute;top: 50%;transform: translateY(-50%);}.side.prev{left: var(--af-space-3);}.side.next{right: var(--af-space-3);}.none{position: absolute;top: max(var(--af-space-8), var(--af-safe-top, 0px));left: var(--af-space-8);max-width: var(--af-statement-max);}.none h2{margin: 0 0 var(--af-space-2);font: var(--af-type-page);text-wrap: balance;}.none p{margin: 0;font: var(--af-type-body);color: var(--af-text-on-present-2);}:host([portrait]) .none{top: max(var(--af-space-12), var(--af-safe-top, 0px));left: var(--af-space-4);right: var(--af-space-4);}.exit{position: absolute;top: max(var(--af-space-3), var(--af-safe-top, 0px));right: var(--af-space-3);}`];T([b({attribute:false})],P.prototype,"places",2);T([b({attribute:false})],P.prototype,"backgrounds",2);T([b({type:Number})],P.prototype,"index",2);T([b({type:Boolean,reflect:true})],P.prototype,"portrait",2);T([p()],P.prototype,"shown",2);T([p()],P.prototype,"aspect",2);T([k("af-wall-stage")],P.prototype,"stageEl",2);P=T([R("af-wall-present")],P);var lt=Object.defineProperty,ct=Object.getOwnPropertyDescriptor,U=(e,t,a,s)=>{for(var r=s>1?void 0:s?ct(t,a):t,n=e.length-1,l;n>=0;n--)(l=e[n])&&(r=(s?l(t,a,r):l(r))||r);return s&&r&&lt(t,a,r),r};let A=class extends L{constructor(){super(...arguments),this.open=false,this.heading="",this.items=[]}render(){const e=[];let t=false;for(const a of this.items)a.destructive&&!t&&e.length&&(e.push(o`<div class="rule"></div>`),t=true),e.push(o`<af-list-item
        density="compact"
        ?disabled=${a.disabled}
        @af-activate=${()=>w(this,"af-action",{id:a.id})}
      >
        ${a.icon?o`<af-icon slot="leading" class=${a.destructive?"destructive":""} name=${a.icon}></af-icon>`:h}
        <span class=${a.destructive?"destructive":""}>${a.label}</span>
        ${a.note?o`<span slot="meta">${a.note}</span>`:h}
      </af-list-item>`);return o`<af-sheet heading=${this.heading} ?open=${this.open} @af-close=${()=>w(this,"af-close")}>
      <div class="list">${e}</div>
    </af-sheet>`}};A.styles=[C,S`:host{display: contents;}.list{display: flex;flex-direction: column;padding: var(--af-space-1) var(--af-space-2) var(--af-space-2);}.destructive{color: var(--af-danger-text);}.rule{height: var(--af-line-w);margin: var(--af-space-1) var(--af-space-3);background: var(--af-line);}`];U([b({type:Boolean,reflect:true})],A.prototype,"open",2);U([b()],A.prototype,"heading",2);U([b({attribute:false})],A.prototype,"items",2);A=U([R("af-m-actions")],A);function dt(e,t,a){if(a<=0)return 0;const s=Math.abs(t)>.45,r=Math.abs(e)>a*.33;return!s&&!r||s&&Math.abs(e)<12?0:e<0?1:-1}function ht(e,t,a){return e>0&&!t||e<0&&!a?e*.3:e}function pt(e,t,a){return Math.min(a-1,Math.max(0,e+t))}class ft{constructor(t=50){this.limit=t,this.past=[],this.future=[]}get canUndo(){return this.past.length>0}get canRedo(){return this.future.length>0}record(t){this.past.push(t),this.past.length>this.limit&&this.past.shift(),this.future=[]}undo(t){const a=this.past.pop();if(a!==void 0)return this.future.push(t),a}redo(t){const a=this.future.pop();if(a!==void 0)return this.past.push(t),a}clear(){this.past=[],this.future=[]}}var ut=Object.defineProperty,mt=Object.getOwnPropertyDescriptor,u=(e,t,a,s)=>{for(var r=s>1?void 0:s?mt(t,a):t,n=e.length-1,l;n>=0;n--)(l=e[n])&&(r=(s?l(t,a,r):l(r))||r);return s&&r&&ut(t,a,r),r};const Q="af-chrome-hide",gt=600,de=.5,he=20,vt=800;let f=class extends L{constructor(){super(...arguments),this.basePath="",this.shownPlace="",this.selectedId="",this.editing=false,this.draft=[],this.draftMm=null,this.scaleOpen=false,this.save="idle",this.canUndo=false,this.canRedo=false,this.backgroundOpen=false,this.photoFailed="",this.newPlaceOpen=false,this.renameOpen=false,this.orderOpen=false,this.deleteOpen=false,this.pickerOpen=false,this.pickerMounted=false,this.presenting=false,this.dropTarget="",this.carrying=false,this.sheetAside=false,this.nameDraft="",this.backgroundDraft="",this.busy=false,this.moreOpen=false,this.frameMenuFor="",this.dockReserve={h:0},this.editAspect=0,this.store=new q(this),this.size=new pe(this),this.history=new ft(50),this.committed=[],this.saveTimer=0,this.dirty=false,this.saveChain=Promise.resolve(),this.lastCoalesce={key:"",at:0},this.skipFade=false,this.observedTray=null,this.dockLift="",this.liftedDock=null,this.toolbarSent="",this.suppressClick=false,this.fullscreenEntered=false,this.activity=new Oe(this,{activate:()=>{window.addEventListener("keydown",this.onKey),document.addEventListener("fullscreenchange",this.onFullscreen),this.syncDockLift()},deactivate:()=>{window.removeEventListener("keydown",this.onKey),document.removeEventListener("fullscreenchange",this.onFullscreen),this.editing&&this.exitEdit(),this.presenting&&this.exitPresent(),this.selectedId="",this.pickerEl?.closeSearch(),this.setDockLift("")}}),this.switching=false,this.pendingSlide=null,this.heldRow=null,this.ghost=null,this.onShortcut=e=>{this.presenting||(e.detail==="e"&&this.isAdmin&&this.place?this.editing?this.exitEdit():this.enterEdit():e.detail==="f"&&this.places.length?this.present():e.detail==="/"&&!this.editing&&this.pickerEl?.focusSearch())},this.onKey=e=>{if(!(this.presenting||!this.activity.interactive||e.composedPath().some(a=>a instanceof HTMLElement&&(a.isContentEditable||["INPUT","TEXTAREA","SELECT"].includes(a.tagName))))){if(this.editing&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="z"){e.preventDefault(),e.shiftKey?this.redo():this.undo();return}e.key==="Escape"&&!e.defaultPrevented&&this.selectedId&&!this.anyDialogOpen()&&(this.selectedId="")}},this.onSelect=e=>{if(this.suppressClick)return;const t=e.detail;this.selectedId=t},this.onChange=e=>{const{placements:t,commit:a,coalesce:s}=e.detail;this.draft=t,this.followScale(),a&&this.commit(s)},this.undo=()=>{const e=this.history.undo(this.snapshot(this.draft));e&&(this.restore(e),this.lastCoalesce={key:"",at:0})},this.redo=()=>{const e=this.history.redo(this.snapshot(this.draft));e&&this.restore(e)},this.retrySave=()=>{this.dirty=true,this.flush()},this.onAction=e=>{const{action:t,id:a}=e.detail;if(t==="pick"){this.selectedId=a,this.narrow?this.pickerOpen=true:this.updateComplete.then(()=>this.pickerEl?.focusSearch());return}if(t==="details"){this.navigate(`${this.basePath}/frames/${encodeURIComponent(a)}`);return}if(!this.isAdmin)return;if(t==="move"){this.enterEdit().then(()=>this.selectedId=a);return}const s=!this.editing;s&&this.beginDraft(this.shownPlace);const r=this.draft.find(d=>d.device_id===a),n=this.store.value.frame(a);if(!r||!n)return;const l=n.info.mounting;if(t==="rotate"){const d=Be(l),c=this.draft.filter(m=>m.device_id!==a).map(m=>J(m,this.shapeById(m.device_id)??V));this.draft=this.draft.map(m=>m.device_id===a?_e(m,D(n.info),D(n.info,d),c,this.background().areas):m),this.commit(),this.hintNoRoom([a],m=>m===a?D(n.info,d):this.shapeById(m)),this.setMounting(a,d)}else if(t==="slot"){const d=ee(this.background().slots,this.draft.filter(c=>c.device_id!==a),this.background().objects);this.draft=this.draft.map(c=>c.device_id===a?te(c,d,this.draft,this.shapeById,this.currentMm(),this.background().areas):c),this.commit(),this.hintNoRoom([a])}else{const d=this.shownPlace;this.draft=this.draft.filter(c=>c.device_id!==a),this.selectedId="",this.commit(),this.store.value.toast(i("wall.removed",{frame:n.info.name,place:this.place?.name??""}),{action:{label:i("action.undo"),run:()=>void this.restoreRemoved(d,r)}})}s&&this.flush()},this.shapeById=e=>{const t=this.store.value.frame(e)?.info;return t?D(t):void 0},this.onMore=e=>{const t=this.place;if(t)switch(e.detail.id){case"rename":this.nameDraft=t.name,this.renameOpen=true;break;case"background":this.backgroundOpen=true;break;case"photo-upload":this.photosEl?.pick();break;case"photo-edit":this.photosEl?.edit(t.background_id);break;case"order":this.orderOpen=true;break;case"delete":this.deleteOpen=true;break}},this.onFullscreen=()=>{this.presenting&&this.fullscreenEntered&&!document.fullscreenElement&&(this.fullscreenEntered=false,this.presenting=false)},this.onDrag=e=>{const t=e.detail,a=this.stageEl,s=e.currentTarget??this.pickerEl,r=s?.getAttribute("layout")==="grid";if(this.carrying=(t.phase==="move"||t.phase==="start")&&!this.editing,r&&(this.sheetAside=this.carrying||t.phase==="drop"&&!this.editing),!(!a||this.editing))if(this.carrying)this.dropTarget=this.frameUnder(t.x,t.y)?.id??"";else{const n=t.phase==="drop"?this.frameUnder(t.x,t.y)?.id??null:null;if(this.dropTarget="",!s)return;if(!n){r&&(this.sheetAside=false);return}s.send(t.imageId,n).then(l=>{!l&&r&&(this.sheetAside=false)})}},this.dropHit=(e,t)=>{if(!this.stageEl||this.editing||this.presenting)return null;const a=this.frameUnder(e,t);if(!a?.id)return null;const{id:s,shape:r}=a,n=this.store.value,l=n.frame(s)?.status?.online===false;return{id:s,accepts:true,shape:r,land:r,reason:l?i("targets.noteOffline",{name:n.frameName(s)}):void 0}},this.onSwipeDown=e=>{!this.narrow||this.editing||e.pointerType!=="touch"||this.places.length<2||(this.swipe={x:e.clientX,y:e.clientY,dx:0,v:0,lastX:e.clientX,lastT:e.timeStamp,active:false})},this.onSwipeMove=e=>{const t=this.swipe,a=this.swapEl;if(!t||!a)return;const s=e.clientX-t.x;if(!t.active){if(Math.abs(e.clientY-t.y)>10&&Math.abs(e.clientY-t.y)>Math.abs(s)){this.swipe=void 0;return}if(Math.abs(s)<8)return;t.active=true,e.currentTarget.setPointerCapture(e.pointerId)}t.v=(e.clientX-t.lastX)/Math.max(1,e.timeStamp-t.lastT),t.lastX=e.clientX,t.lastT=e.timeStamp;const r=this.places.findIndex(n=>n.id===this.shownPlace);t.dx=ht(s,r>0,r<this.places.length-1),a.style.transform=`translateX(${t.dx}px)`},this.onSwipeEnd=async e=>{const t=this.swipe,a=this.swapEl;if(this.swipe=void 0,!t||!a||!t.active)return;e.currentTarget.releasePointerCapture?.(e.pointerId),this.suppressClick=true,window.setTimeout(()=>this.suppressClick=false,0);const s=a.clientWidth||1,r=this.places.findIndex(c=>c.id===this.shownPlace),n=dt(t.dx,t.v,s),l=this.places[pt(r,n,this.places.length)],d=N();l&&n!==0&&l.id!==this.shownPlace?(this.pendingSlide={dir:n===1?1:-1,dx:t.dx},this.goToPlace(l.id),await this.showPlace(l.id)):(d||await I(a,[{transform:`translateX(${t.dx}px)`},{transform:"none"}],{duration:$.base,easing:E.out}),a.style.transform="")}}connectedCallback(){super.connectedCallback(),this.addEventListener("af-shortcut",this.onShortcut);const e=re(this);e&&(this.mainObserver=new ResizeObserver(()=>this.fit(e)),this.mainObserver.observe(e),this.fit(e));const t=j(this,"af-dock");t&&(this.dockObserver=new ResizeObserver(()=>this.measureDock()),this.dockObserver.observe(t))}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("af-shortcut",this.onShortcut),this.mainObserver?.disconnect(),this.dockObserver?.disconnect(),this.trayObserver?.disconnect(),this.observedTray=null,this.setDockLift(""),window.clearTimeout(this.saveTimer),this.editing&&(this.flush(),w(this,Q,false)),document.fullscreenElement&&this.fullscreenEntered&&document.exitFullscreen().catch(()=>{})}fit(e){const t=getComputedStyle(e),a=Number.parseFloat(t.paddingTop)||0;if(this.size.value==="narrow"){this.style.height="";const s=this.getBoundingClientRect().top-e.getBoundingClientRect().top+e.scrollTop,r=e.clientHeight-s-(Number.parseFloat(t.paddingBottom)||0);this.style.setProperty("--_fill",`${Math.max(0,Math.floor(r))}px`);const n=this.editing?this.renderRoot.querySelector(".stage-area"):null,l=n&&n.clientHeight>0?Math.round(n.clientWidth/n.clientHeight*1e3)/1e3:0;l!==this.editAspect&&(this.editAspect=l);return}this.style.removeProperty("--_fill"),this.style.height=`${Math.max(0,Math.floor(e.clientHeight-a))}px`}measureDock(){const t=j(this,"af-dock")?.shadowRoot?.querySelector(".summary");let a=0;if(t&&!this.narrow){const s=t.getBoundingClientRect();s.width>0&&(a=Math.ceil(s.height)+24+16)}a!==this.dockReserve.h&&(this.dockReserve={h:a})}syncDockLift(){const e=!this.narrow&&!this.editing&&!this.presenting&&this.activity.interactive?this.pickerEl??this.placeBar:null;this.watchTray(this.pickerEl??this.placeBar??null);const t=e?.offsetHeight??0;this.setDockLift(t>0?`${t-24+16}px`:"")}watchTray(e){e!==this.observedTray&&(this.observedTray=e,this.trayObserver??=new ResizeObserver(()=>this.syncDockLift()),this.trayObserver.disconnect(),e&&this.trayObserver.observe(e))}setDockLift(e){e!==this.dockLift&&(this.dockLift=e,e?(this.liftedDock=j(this,"af-dock"),this.liftedDock?.style.setProperty("--af-selbar-lift",e)):(this.liftedDock?.style.removeProperty("--af-selbar-lift"),this.liftedDock=null))}shouldUpdate(e){const t=this.activity.phase;return e.size>0||t!=="outgoing"&&t!=="hidden"}willUpdate(e){(e.has("pickerOpen")&&this.pickerOpen||e.has("selectedId")&&!!this.selectedId)&&!this.carrying&&(this.sheetAside=false);const a=X(this.store.value.state.places,this.route?.params[0]);this.shownPlace||(this.shownPlace=a),this.setAttribute("size",this.size.value),this.pickerOpen&&(this.pickerMounted=true)}updated(){const e=re(this);e&&this.activity.renders&&this.fit(e),this.measureDock(),this.syncDockLift(),this.sendToolbar();const t=X(this.store.value.state.places,this.route?.params[0]);t!==this.shownPlace&&this.showPlace(t),this.narrow&&this.activity.renders&&this.preloadBackgrounds()}preloadBackgrounds(){const e=this.store.value,t=this.places,a=t.map(s=>e.background(s.background_id)?.url??"");Ne(a,Math.max(0,t.findIndex(s=>s.id===this.shownPlace)))}async showPlace(e){if(!(this.shownPlace===e||this.switching)){this.switching=true;try{await this.switchPlace(e)}finally{this.switching=false}}}async switchPlace(e){this.editing&&await this.flush();const t=()=>{this.shownPlace=e,this.selectedId="",this.pickerEl?.closeSearch(),this.editing&&this.beginDraft(e)},a=this.swapEl,s=this.pendingSlide;if(this.pendingSlide=null,a&&this.narrow&&!this.skipFade&&!this.editing&&!N()){const m=this.places.findIndex(O=>O.id===this.shownPlace),y=this.places.findIndex(O=>O.id===e);await this.slidePlace(a,t,s?{...s,swiped:true}:{dir:y<m?-1:1,dx:0,swiped:false});return}if(!a||this.skipFade||this.narrow){this.skipFade=false,a?.style.removeProperty("transform"),t();return}const r=this.background();this.ghost={placements:this.placements,slots:r.slots,areas:r.areas,url:r.url,name:this.place?.name??"",wallMm:this.stageWallMm()},await this.updateComplete;const n=this.renderRoot.querySelector("af-wall-stage.ghost");await n?.updateComplete,t(),await this.updateComplete;const l=this.stageEl;await l?.updateComplete;const d=l?.shadowRoot?.querySelector(".bg.current img, .bg img");await Promise.race([d?.decode?.().catch(()=>{}),new Promise(m=>setTimeout(m,$.hold))]),await(n?H(n,[{opacity:1},{opacity:0}],{duration:$.nav,easing:E.out,fill:"forwards"}):null)?.finished.catch(()=>{}),this.ghost=null}async slidePlace(e,t,{dir:a,dx:s,swiped:r}){const n=this.background(),l=e.clientWidth||1,d=-a*l,c=this.stageEl;c?.style.setProperty("transform",`translateX(${s-d}px)`),this.heldRow=this.placeFrames();const m=this.crossFadeRow();this.ghost={placements:this.placements,slots:n.slots,areas:n.areas,url:n.url,name:this.place?.name??"",wallMm:this.stageWallMm()},t(),await this.updateComplete;const y=this.renderRoot.querySelector("af-wall-stage.ghost");await Promise.all([y?.updateComplete,c?.updateComplete]);const O=c?.shadowRoot?.querySelector(".bg.current img");await Promise.race([O?.decode?.().catch(()=>{}),new Promise(ge=>setTimeout(ge,$.hold))]),e.style.removeProperty("transform");const Z={duration:r?$.slow:$.base,easing:E.out,fill:"backwards"};y&&(y.style.transform=`translateX(${d}px)`);const me=[y?I(y,[{transform:`translateX(${s}px)`},{transform:`translateX(${d}px)`}],Z):null,c?I(c,[{transform:`translateX(${s-d}px)`},{transform:"none"}],Z):null];c?.style.removeProperty("transform"),await Promise.all([...me,m]),this.ghost=null}async crossFadeRow(){const e=()=>this.renderRoot.querySelector("section.frames-here"),t=e();t&&(t.style.minHeight=`${t.offsetHeight}px`,t.inert=true);const a=t?H(t,[{opacity:1},{opacity:0}],{duration:$.fadeOut,easing:E.in,fill:"forwards"}):null;await a?.finished.catch(()=>{}),this.heldRow=null,await this.updateComplete;const s=e(),r=s?.querySelector(".row");r&&(r.scrollLeft=0);const n=s?H(s,[{opacity:0},{opacity:1}],{duration:$.fast,easing:E.out}):null;a?.cancel(),await n?.finished.catch(()=>{}),(s??t)?.style.removeProperty("min-height")}stageWallMm(){return this.editing?null:this.placeMm()}placeMm(){const e=this.place;return e?W(e,this.store.value.background(e.background_id)):null}currentMm(){return this.editing?this.draftMm??B(this.draft,this.shapeById):this.placeMm()}get places(){return Xe(this.store.value.state.places)}get place(){return this.places.find(e=>e.id===this.shownPlace)}get isAdmin(){return this.store.value.state.isAdmin}get narrow(){return this.size.value==="narrow"}get placements(){return this.editing?this.draft:this.place?.placements??[]}placeFrames(){const e=this.store.value;return[...this.placements].sort((t,a)=>t.x-a.x||t.y-a.y).map(t=>e.frame(t.device_id)).filter(t=>!!t)}background(){const e=this.place?this.store.value.background(this.place.background_id):void 0;return{url:e?.url??"",slots:e?.default_slots??[],objects:(e&&Te[e.id])??[],areas:e?.free_areas??[]}}target(){if(this.selectedId)return this.selectedId;const e=this.place?this.placeFrames():this.store.value.state.frames;return e.length===1?e[0]?.info.device_id??"":""}targetOrientation(){const e=this.target(),t=this.store.value.frame(e);return t?ae(t.info.mounting):"portrait"}navigate(e){w(this,"af-navigate",e)}anyDialogOpen(){return this.backgroundOpen||this.newPlaceOpen||this.renameOpen||this.orderOpen||this.deleteOpen||this.pickerOpen}selectFromRow(e){this.selectedId=this.selectedId===e?"":e}beginDraft(e){const t=this.places.find(r=>r.id===e),a=t?W(t,this.store.value.background(t.background_id)):null,s=t?this.store.value.background(t.background_id):void 0;this.draft=se(structuredClone(t?.placements??[]),this.shapeById,a,false,s?.free_areas??[]),this.draftMm=a??B(this.draft,this.shapeById),this.scaleOpen=false,this.committed=this.draft,this.history.clear(),this.syncHistory(),this.save="idle",this.dirty=false}syncHistory(){this.canUndo=this.history.canUndo,this.canRedo=this.history.canRedo}async enterEdit(){!this.isAdmin||!this.place||this.editing||(this.selectedId="",this.beginDraft(this.shownPlace),this.pickerEl?.finishDrag(),this.editing=true,w(this,Q,true),await this.updateComplete,this.stageEl?.focusFrame())}async exitEdit(){this.editing&&(await this.flush(),this.editing=false,this.selectedId="",w(this,Q,false))}commit(e){const t=Date.now(),a=!!e&&e===this.lastCoalesce.key&&t-this.lastCoalesce.at<vt;this.lastCoalesce={key:e??"",at:t},a||this.history.record(this.snapshot(this.committed)),this.committed=this.draft,this.syncHistory(),this.scheduleSave()}snapshot(e){const t={};for(const a of e){const s=this.store.value.frame(a.device_id);s&&(t[a.device_id]=s.info.mounting)}return{placements:e,mountings:t}}restore(e){this.draft=e.placements,this.committed=e.placements,this.followScale();for(const[t,a]of Object.entries(e.mountings))this.store.value.frame(t)?.info.mounting!==a&&this.setMounting(t,a);this.syncHistory(),this.scheduleSave()}async setMounting(e,t){try{await this.store.value.actions.updateFrame(e,{mounting:t})}catch(a){this.store.value.toast(i("wall.saveError",{reason:x(a)}),{tone:"red"})}}scheduleSave(){this.dirty=true,this.save="saving",window.clearTimeout(this.saveTimer),this.saveTimer=window.setTimeout(()=>void this.flush(),gt)}flush(){return window.clearTimeout(this.saveTimer),this.saveChain=this.saveChain.then(async()=>{if(!this.dirty||!this.place)return;this.dirty=false;const e=this.shownPlace;this.save="saving";try{await this.store.value.actions.setPlacements(e,this.draft,this.draftMm??void 0),this.dirty||(this.save="saved")}catch(t){this.dirty=true,this.save="error",this.store.value.toast(i("wall.saveError",{reason:x(t)}),{tone:"red"})}}),this.saveChain}followScale(){const e=B(this.draft,this.shapeById);e&&(!this.draftMm||Math.abs(e/this.draftMm-1)>=.005)&&(this.draftMm=e)}setWallWidth(e){if(!Number.isFinite(e)||e<=0)return;const t=Math.round(Math.min(he,Math.max(de,e))*10)*100;t!==this.draftMm&&(this.draftMm=t,this.draft=se(this.draft,this.shapeById,t,true,this.background().areas),this.commit("scale"),this.hintNoRoom(this.draft.map(a=>a.device_id)))}async restoreRemoved(e,t){if(this.editing&&this.shownPlace===e){if(this.draft.some(s=>s.device_id===t.device_id))return;this.draft=[...this.draft,t],this.commit();return}const a=this.places.find(s=>s.id===e);if(!(!a||a.placements.some(s=>s.device_id===t.device_id)))try{await this.store.value.actions.setPlacements(e,[...a.placements,t],W(a,this.store.value.background(a.background_id))??void 0)}catch(s){this.store.value.toast(i("wall.saveError",{reason:x(s)}),{tone:"red"})}}hintNoRoom(e,t=this.shapeById){const a=n=>J(n,t(n.device_id)??V),s=e.find(n=>{const l=this.draft.find(d=>d.device_id===n);return l&&!Ie(a(l),this.background().areas,this.draft.filter(d=>d!==l).map(a))}),r=s?this.store.value.frame(s)?.info.name:void 0;r&&this.store.value.toast(i("wall.noRoom",{frame:r}))}addFrame(e){if(!this.store.value.frame(e)||this.draft.some(r=>r.device_id===e))return;const a=ee(this.background().slots,this.draft,this.background().objects),s=te({device_id:e,x:a.x,y:a.y,width:a.width,rotation:0},a,this.draft,this.shapeById,this.currentMm(),this.background().areas);this.draft=[...this.draft,s],this.commit(),this.hintNoRoom([e]),this.selectedId=e}addItems(){const e=this.store.value,{unplaced:t,others:a}=Ke(e.state.frames,e.state.places,this.shownPlace),s=[...t,...a].filter(r=>!this.draft.some(n=>n.device_id===r.info.device_id)).map(r=>({id:r.info.device_id,label:r.info.name}));return s.length?s:[{id:"",label:i("wall.addFrameNone"),disabled:true}]}goToPlace(e){this.navigate(`${this.basePath}/wall/${encodeURIComponent(e)}`)}async submitRename(){const e=this.place,t=this.nameDraft.trim();if(!(!e||!t||K(t,this.places,e.id))){if(ie(e,t)){this.renameOpen=false;return}this.busy=true;try{await this.store.value.actions.updatePlace(e.id,{name:t}),this.renameOpen=false}catch(a){this.store.value.toast(i("wall.placeError",{reason:x(a)}),{tone:"red"})}finally{this.busy=false}}}async submitNewPlace(){const e=this.nameDraft.trim();if(!e||K(e,this.places))return;const a=(this.backgroundDraft===Se||this.store.value.background(this.backgroundDraft)?this.backgroundDraft:"")||this.store.value.state.backgrounds[0]?.id;if(a){this.busy=true;try{const s=await this.store.value.actions.createPlace(e,a);this.newPlaceOpen=false,this.goToPlace(s.id),this.isAdmin&&(this.skipFade=true,await this.updateComplete,await this.enterEdit())}catch(s){this.store.value.toast(i("wall.placeError",{reason:x(s)}),{tone:"red"})}finally{this.busy=false}}}async chooseBackground(e){const t=this.place;if(!t||e===t.background_id){this.backgroundOpen=false;return}this.backgroundOpen=false;try{await this.store.value.actions.updatePlace(t.id,{background_id:e})}catch(a){this.store.value.toast(i("wall.placeError",{reason:x(a)}),{tone:"red"})}}async movePlace(e,t){this.busy=true;try{for(const a of Ye(this.places,e,t))await this.store.value.actions.updatePlace(a.id,{order:a.order})}catch(a){this.store.value.toast(i("wall.placeError",{reason:x(a)}),{tone:"red"})}finally{this.busy=false}}async deletePlace(){const e=this.place;if(e){this.busy=true;try{this.editing&&(this.dirty=false,await this.exitEdit());const t=this.places.find(a=>a.id!==e.id)?.id;await this.store.value.actions.deletePlace(e.id),this.deleteOpen=false,this.skipFade=true,this.navigate(t?`${this.basePath}/wall/${encodeURIComponent(t)}`:`${this.basePath}/wall`)}catch(t){this.store.value.toast(i("wall.placeError",{reason:x(t)}),{tone:"red"})}finally{this.busy=false}}}ownPhoto(){const e=this.place?this.store.value.background(this.place.background_id):void 0;return!!e&&!e.shipped}moreItems(){const e=M(this.place);return[...e?[]:[{id:"rename",label:i("wall.rename")}],{id:"background",label:i("wall.changeBackground")},...this.ownPhoto()?[{id:"photo-edit",label:i("wall.photo.menuEdit")}]:[],{id:"photo-upload",label:i("wall.photo.menuUpload")},...this.places.length>1?[{id:"order",label:i("wall.reorder")}]:[],...e?[]:[{id:"delete",label:i("wall.delete"),destructive:true}]]}toolbarSpec(){if(!this.narrow||this.presenting)return null;const e=[],t=!!this.place;return this.isAdmin&&t&&e.push({id:"edit",icon:"edit",label:i("wall.edit"),pressed:this.editing,onSelect:()=>void(this.editing?this.exitEdit():this.enterEdit())}),this.places.length&&!this.editing&&e.push({id:"present",icon:"fullscreen",label:i("wall.present"),onSelect:()=>void this.present()}),this.isAdmin&&t&&!this.editing&&e.push({id:"more",icon:"more",label:i("wall.more"),onSelect:()=>this.moreOpen=true}),{actions:e}}sendToolbar(){const e=this.toolbarSpec(),t=Ae(e);t!==this.toolbarSent&&(this.toolbarSent=t,w(this,Me,e))}moreActions(){const e={rename:"pencil",background:"camera","photo-edit":"crop","photo-upload":"upload",order:"menu",delete:"trash"};return this.moreItems().map(t=>({id:t.id,label:t.label,icon:e[t.id],destructive:t.destructive}))}frameActions(){return(this.stageEl?.frameMenu()??[]).map(t=>({id:t.id,label:t.label,icon:t.icon,destructive:t.destructive}))}async present(){this.selectedId="",this.presenting=true,await this.updateComplete;const e=this.renderRoot.querySelector("af-wall-present");try{await e?.requestFullscreen?.(),this.fullscreenEntered=!!document.fullscreenElement}catch{}}async exitPresent(){const e=this.renderRoot.querySelector("af-wall-present");e&&!N()&&await I(e,[{opacity:1},{opacity:0}],{duration:$.exit,easing:E.in}),this.presenting=false,document.fullscreenElement&&this.fullscreenEntered&&await document.exitFullscreen().catch(()=>{}),this.fullscreenEntered=false}frameUnder(e,t){const a=this.stageEl,s=a?.frameAt(e,t);if(a&&s)return{id:s,shape:a.pictureRect(s)};if(!this.narrow)return null;for(const r of this.renderRoot.querySelectorAll(".frames-here .card[data-id]")){const n=r.getBoundingClientRect();if(e>=n.left&&e<=n.right&&t>=n.top&&t<=n.bottom)return{id:r.dataset.id??"",shape:Ue(r.querySelector("af-frame"))}}return null}renderSave(){if(this.save==="idle")return h;const e=this.save==="saving"?i("wall.saving"):this.save==="error"?i("wall.saveFailed"):i("wall.saved");return o`<span class="save ${this.save}" role="status" aria-live="polite">
      <span class="swatch" aria-hidden="true"></span>${e}
      ${this.save==="error"?o`<af-button variant="link" size="sm" @click=${this.retrySave}>${i("wall.saveRetry")}</af-button>`:h}
    </span>`}renderAdd(){if(M(this.place))return h;const e=this.size.value!=="wide";return o`<af-menu .items=${this.addItems()} label=${i("wall.addFrame")} @af-select=${t=>t.detail.id&&this.addFrame(t.detail.id)}>
      ${e?o`<af-icon-button class="add-trigger" slot="trigger" icon="plus" label=${i("wall.addFrame")}></af-icon-button>`:o`<af-button class="add-trigger" slot="trigger" variant="quiet" icon="plus">${i("wall.addFrame")}</af-button>`}
    </af-menu>`}renderHint(e){const t=i("wall.hint");return o`<p class="hint ${e}" role="note" title=${t}>${t.split(/(?<=\.)\s+/).map(a=>o`<span>${a}</span>`)}</p>`}renderScale(){const e=this.currentMm();if(!this.isAdmin||!this.place||!e)return h;const t=Math.round(e/100)/10;if(!!this.store.value.background(this.place.background_id)?.width_mm&&!this.scaleOpen){const s=i("wall.scaleAbout",{m:De(t,{minimumFractionDigits:1,maximumFractionDigits:1})});return o`<div class="scale"><af-button variant="quiet" size="sm" title=${i("wall.scale")} @click=${()=>this.scaleOpen=true}>${s}</af-button><af-help topic="help.wall.scale" about=${i("wall.scale")}></af-help></div>`}return o`<div class="scale">
      <span class="scale-label">${i("wall.scale")}</span>
      <af-field
        variant="value"
        chars="4"
        type="decimal"
        stepper
        unit="m"
        aria-name=${i("wall.scale")}
        .min=${de}
        .max=${he}
        .step=${.1}
        .value=${String(t)}
        @af-input=${s=>this.setWallWidth(Number(s.detail))}
      ></af-field>
      <af-help topic="help.wall.scale" about=${i("wall.scale")}></af-help>
    </div>`}renderEditTools(){const e=this.size.value!=="wide";return o`<div class="edit-tools">
      ${this.renderScale()}
      <af-tool-group label=${i("wall.edit")}>
        ${this.renderAdd()}
        ${e?o`<af-icon-button icon="camera" label=${i("wall.background")} @click=${()=>this.backgroundOpen=true}></af-icon-button>`:o`<af-button variant="quiet" @click=${()=>this.backgroundOpen=true}>${i("wall.background")}</af-button>`}
      </af-tool-group>
      <af-tool-group label=${i("wall.history")}>
        <af-icon-button icon="undo" label=${i("wall.undo")} shortcut="⌘Z" ?disabled=${!this.canUndo} @click=${this.undo}></af-icon-button>
        <af-icon-button class="redo" icon="redo" label=${i("wall.redo")} shortcut="⇧⌘Z" ?disabled=${!this.canRedo} @click=${this.redo}></af-icon-button>
      </af-tool-group>
      ${this.renderSave()}
      <af-help topic="help.wall.edit" about=${i("wall.edit")}></af-help>
      <af-button @click=${()=>void this.exitEdit()}>${i("wall.done")}</af-button>
    </div>`}renderTools(){const e=!!this.place;return!this.places.length&&!(this.isAdmin&&e)?o`<div class="tools"></div>`:o`<div class="tools"><af-tool-group label=${i("wall.tools")}>
      ${this.isAdmin&&e?o`<af-icon-button toggle icon="edit" ?pressed=${this.editing} label=${i("wall.edit")} shortcut="E" @click=${()=>void(this.editing?this.exitEdit():this.enterEdit())}></af-icon-button>`:h}
      ${this.places.length?o`<af-icon-button icon="fullscreen" label=${i("wall.present")} shortcut="F" @click=${()=>void this.present()}></af-icon-button>`:h}
      ${this.isAdmin&&e?o`<af-menu .items=${this.moreItems()} label=${i("wall.more")} @af-select=${this.onMore}>
            <af-icon-button slot="trigger" icon="more" label=${i("wall.more")}></af-icon-button>
          </af-menu>`:h}
    </af-tool-group>${this.places.length?o`<af-help topic="help.wall.present" about=${i("wall.present")}></af-help>`:h}</div>`}renderBar(){const e=this.store.value,t=n=>({id:n.id,label:n.name,count:n.placements.filter(l=>e.frame(l.device_id)).length}),a=this.places.map(t),s=X(e.state.places,this.route?.params[0]),r=this.isAdmin&&(!this.editing||this.narrow);return o`<div class="bar ${this.editing&&!this.narrow?"editing":""}">
      <div class="places">
        ${a.length?o`<af-wall-tabs label=${i("wall.places")} .tabs=${a} value=${s} @af-change=${n=>this.goToPlace(n.detail)}>
              ${r&&!this.narrow?this.renderAddPlace():h}
            </af-wall-tabs>${r&&this.narrow?this.renderAddPlace():h}`:this.isAdmin?this.renderAddPlace():h}
        <af-help topic="help.wall.places" about=${i("wall.places")}></af-help>
      </div>
      ${this.narrow?h:this.editing?this.renderEditTools():this.renderTools()}
    </div>`}renderAddPlace(){return this.narrow?o`<span class="add-place pinned"><af-icon-button icon="plus" label=${i("wall.newPlace")} @click=${()=>void this.openNewPlace()}></af-icon-button></span>`:o`<af-button class="add-place" variant="quiet" size="sm" icon="plus" @click=${()=>void this.openNewPlace()}>${i("wall.addPlace")}</af-button>`}renderAreaChoices(){const e=Fe(this.store.value.state.home,this.places);if(!e.length)return h;const t=e.length>1||!!e[0]?.floor,a=this.nameDraft.trim().toLocaleLowerCase();return o`<div class="areas-group" role="group" aria-labelledby="areas-label">
      <span class="group-hint" id="areas-label">${i("wall.areasLabel")}</span>
      ${e.map(s=>o`${t?o`<span class="floor">${s.floor?.name??i("wall.areasOther")}</span>`:h}
          <div class="areas">
            ${s.areas.map(r=>{const n=r.name.trim().toLocaleLowerCase()===a;return o`<af-button size="sm" icon=${n?"check":"plus-small"} toggle ?pressed=${n} @click=${()=>this.nameDraft=r.name}>${r.name}</af-button>`})}
          </div>`)}
    </div>`}async openNewPlace(){this.editing&&await this.exitEdit(),this.nameDraft="",this.backgroundDraft=this.store.value.state.backgrounds[0]?.id??"",this.newPlaceOpen=true}pickFromRow(e){this.selectedId||(this.selectedId=e[0]?.info.device_id??""),this.pickerOpen=true}renderRow(e,t){return o`<section class="frames-here ${t?"plain-wall":""}" aria-labelledby="row-head" ?inert=${!t&&!!this.heldRow}>
      <div class="row-head">
        <h2 id="row-head">${i(t?"wall.framesAll":"wall.framesHere")} <af-help topic="help.wall.send"></af-help></h2>
        <af-button size="sm" icon="library" @click=${()=>this.pickFromRow(e)}>${i("wall.pickTitle")}</af-button>
      </div>
      <div class="row">
        ${Ce(e,a=>a.info.device_id,a=>o`<af-thumb
            class="card"
            data-id=${a.info.device_id}
            data-drop=${this.dropTarget===a.info.device_id?"over":h}
            bare
            pressed
            ?selected=${this.selectedId===a.info.device_id}
            @click=${()=>this.selectFromRow(a.info.device_id)}
          >
            <span class="frame-wrap" slot="media">${this.renderCardFrame(a)}</span>
            <af-frame-label slot="caption" device-id=${a.info.device_id}></af-frame-label>
          </af-thumb>`)}
      </div>
    </section>`}renderCardFrame(e){const t=this.store.value,a=t.activeDelivery(e.info.device_id),s=e.status?.online,r=e.status?s===false?"offline":e.current_url?"idle":"empty":"loading";return o`<af-frame
      shadow
      ?selected=${this.selectedId===e.info.device_id}
      orientation=${ae(e.info.mounting)}
      .scale=${Le(z(e.info),fe.frameMini,Re(t.state.frames))}
      gen=${z(e.info).gen}
      size=${z(e.info).size}
      color=${z(e.info).color}
      src=${e.current_url??""}
      avg-color=${e.avg_color??""}
      alt=${e.current_title??""}
      .mat=${e.info.mat_percent}
      state=${r}
      hairline=${a?"var(--af-text-2)":""}
      .arrival=${ze(t.lastDelivery(e.info.device_id),e.confirm_stats,Date.now())}
    ></af-frame>`}renderEmpty(){return this.store.value.state.frames.length===0?o`<div class="empty-wrap wide"><af-empty headline=${i("term.noFrames")} text=${i("wall.noFramesText")}>
        <!-- the buttons go straight into af-empty's actions row: on a phone af-empty stacks them full width like every page empty -->
        ${this.isAdmin?o`<af-button variant="primary" trailing-icon="external" href="/config/integrations/integration/artframe_studio">${i("wall.checkIntegration")}</af-button>`:h}
        ${this.isAdmin?o`<af-help slot="help" text topic="help.setup.noFrames">${i("wall.setupHelp")}</af-help>`:o`<af-help slot="help" text topic="help.wall"></af-help>`}
      </af-empty></div>`:o`<af-wall-first></af-wall-first>`}renderStage(e){const t=this.place,a=this.background(),s=this.narrow;return o`${a.url&&a.url===this.photoFailed?this.renderPhotoMissing():h}<div
      class="swap"
      @pointerdown=${this.onSwipeDown}
      @pointermove=${this.onSwipeMove}
      @pointerup=${this.onSwipeEnd}
      @pointercancel=${this.onSwipeEnd}
    >
      <af-wall-stage
        ?fill=${!s}
        ?touch=${s}
        .crop=${s&&!this.editing}
        .zoom=${s&&this.editing}
        .aspect=${s&&this.editing&&this.editAspect?this.editAspect:4/3}
        .labels=${!this.presenting}
        .editing=${this.editing}
        .slots=${a.slots}
        .areas=${a.areas}
        .placements=${this.placements}
        .wallMm=${this.stageWallMm()}
        .interactive=${true}
        .removable=${!M(t)}
        selected=${this.selectedId}
        drop-target=${this.dropTarget}
        .carrying=${this.carrying}
        background=${a.url}
        place-name=${t?.name??""}
        @wall-photo-failed=${r=>this.photoFailed=r.detail}
        @wall-select=${this.onSelect}
        @wall-change=${this.onChange}
        @wall-action=${this.onAction}
        @wall-menu=${r=>this.frameMenuFor=r.detail}
      ></af-wall-stage>
      ${this.ghost?o`<af-wall-stage
            class="ghost"
            aria-hidden="true"
            inert
            ?fill=${!s}
            .crop=${s}
            .aspect=${4/3}
            .labels=${false}
            .slots=${this.ghost.slots}
            .areas=${this.ghost.areas}
            .placements=${this.ghost.placements}
            .wallMm=${this.ghost.wallMm}
            .interactive=${false}
            background=${this.ghost.url}
            place-name=${this.ghost.name}
          ></af-wall-stage>`:h}
      ${!a.url&&this.isAdmin&&!this.editing?o`<div class="corner"><af-button variant="secondary" size="sm" icon="camera" @click=${()=>this.backgroundOpen=true}>${i("wall.chooseBackground")}</af-button></div>`:h}
    </div>`}renderPhotoMissing(){return o`<af-notice class="photo-note" tone="danger" text=${i("wall.photoMissing")}>
      ${this.isAdmin?o`<af-button variant="secondary" size="sm" icon="camera" @click=${()=>this.backgroundOpen=true}>${i("wall.choosePhoto")}</af-button>`:h}
    </af-notice>`}renderPlaceEmpty(){return o`<div class="place-empty">
      <p class="say"><strong>${i("wall.placeEmpty")}</strong><span>${i("wall.placeEmptyText")}</span></p>
      ${this.isAdmin&&!M(this.place)?o`<af-button variant="primary" icon="plus" @click=${async()=>{await this.enterEdit(),await this.updateComplete,this.addTrigger?.click()}}>${i("wall.placeEmptyAction")}</af-button>`:h}
    </div>`}get showsPlaceEmpty(){return!!this.place&&!this.editing&&this.placeFrames().length===0}renderTray(){return this.showsPlaceEmpty?this.renderPlaceEmpty():o`<div class="tray-wrap ${this.editing?"folded":""}" ?inert=${this.editing}>
      <div class="clip">
        <af-wall-picker
          class="tray"
          frame-id=${this.target()}
          orientation=${this.targetOrientation()}
          ?no-wall=${!this.place}
          .dropAt=${this.dropHit}
          @wall-drag=${this.onDrag}
        ></af-wall-picker>
      </div>
    </div>`}renderEditBar(){return o`<p class="hint" role="note">${i("wall.hintTouch")}</p>
      ${this.renderScale()}
      <div class="edit-bar" role="toolbar" aria-label=${i("wall.edit")}>
        <af-tool-group label=${i("wall.edit")}>
          ${this.renderAdd()}
          <af-icon-button icon="camera" label=${i("wall.background")} @click=${()=>this.backgroundOpen=true}></af-icon-button>
        </af-tool-group>
        <af-tool-group label=${i("wall.history")}>
          <af-icon-button icon="undo" label=${i("wall.undo")} ?disabled=${!this.canUndo} @click=${this.undo}></af-icon-button>
          <af-icon-button icon="redo" label=${i("wall.redo")} ?disabled=${!this.canRedo} @click=${this.redo}></af-icon-button>
        </af-tool-group>
        <span class="grow">${this.renderSave()}</span>
        <af-help topic="help.wall.edit" about=${i("wall.edit")}></af-help>
        <af-button @click=${()=>void this.exitEdit()}>${i("wall.done")}</af-button>
      </div>`}renderSheets(){const e=this.place,t=this.store.value,a=this.narrow,s=this.selectedId?t.frame(this.selectedId):void 0,r=!!s&&!this.editing&&!this.presenting,n=this.nameDraft.trim()!==""&&K(this.nameDraft,this.places,this.renameOpen?e?.id:""),l=o`<af-field
      label=${i("wall.name")}
      placeholder=${i("wall.namePlaceholder")}
      .value=${this.nameDraft}
      ?error=${n}
      helper=${n?i("wall.nameTaken"):""}
      @af-input=${c=>this.nameDraft=c.detail}
      @keydown=${c=>{c.key==="Enter"&&(this.renameOpen?this.submitRename():this.submitNewPlace())}}
    ></af-field>`,d=this.nameDraft.trim()!==""&&!n;return o`
      <af-sheet heading=${s?.info.name??""} ?open=${r} ?aside=${this.sheetAside} @af-close=${()=>this.selectedId=""}>
        ${s?o`<af-wall-frame-detail
              device-id=${s.info.device_id}
              base-path=${this.basePath}
              ?narrow=${a}
              ?can-pick=${a}
              ?can-remove=${!M(e)&&this.placements.some(c=>c.device_id===s.info.device_id)}
              @wall-action=${this.onAction}
              @wall-pick=${()=>this.pickerOpen=true}
            ></af-wall-frame-detail>`:h}
      </af-sheet>

      ${a&&(this.pickerOpen||this.pickerMounted)?o`<af-wall-picker
            layout="grid"
            ?open=${this.pickerOpen}
            ?aside=${this.sheetAside}
            ?no-wall=${!this.place}
            frame-id=${this.target()}
            orientation=${this.targetOrientation()}
            .dropAt=${this.dropHit}
            .dragHost=${this.renderRoot}
            @wall-drag=${this.onDrag}
            @wall-close=${()=>this.pickerOpen=false}
            @wall-sent=${()=>{this.pickerOpen=false,this.selectedId=""}}
          ></af-wall-picker>`:h}

      ${a?o`<af-m-actions
              heading=${e?.name??i("wall.title")}
              ?open=${this.moreOpen}
              .items=${this.moreActions()}
              @af-close=${()=>this.moreOpen=false}
              @af-action=${c=>{this.moreOpen=false,this.onMore(c)}}
            ></af-m-actions>
            <af-m-actions
              heading=${this.frameMenuFor?i("wall.frameOptions",{frame:t.frameName(this.frameMenuFor)}):""}
              ?open=${!!this.frameMenuFor}
              .items=${this.frameMenuFor?this.frameActions():[]}
              @af-close=${()=>this.frameMenuFor=""}
              @af-action=${c=>{const m=this.frameMenuFor;this.frameMenuFor="",this.onAction(new CustomEvent("wall-action",{detail:{action:c.detail.id,id:m}}))}}
            ></af-m-actions>`:h}

      <af-sheet heading=${i("wall.backgroundTitle")} ?open=${this.backgroundOpen} .dockable=${false} @af-close=${()=>this.backgroundOpen=false}>
        <af-help slot="header-actions" topic="help.wall.background" about=${i("wall.backgroundTitle")}></af-help>
        <af-wall-backgrounds
          label=${i("wall.backgroundTitle")}
          ?manage=${this.isAdmin}
          .backgrounds=${t.state.backgrounds}
          plain
          value=${e?.background_id??""}
          @af-change=${c=>void this.chooseBackground(c.detail)}
        ></af-wall-backgrounds>
      </af-sheet>

      <af-dialog heading=${i("wall.renameTitle")} ?open=${this.renameOpen} @af-close=${()=>this.renameOpen=false}>
        ${this.renameOpen?l:h}
        <af-button slot="footer" variant="quiet" @click=${()=>this.renameOpen=false}>${i("action.cancel")}</af-button>
        <af-button slot="footer" variant="primary" ?disabled=${!d||!!e&&ie(e,this.nameDraft)} ?loading=${this.busy} @click=${()=>void this.submitRename()}>${i("action.save")}</af-button>
      </af-dialog>

      <af-dialog heading=${i("wall.newPlace")} ?open=${this.newPlaceOpen} @af-close=${()=>this.newPlaceOpen=false}>
        ${this.newPlaceOpen?o`<div class="new-place">
              ${l} ${this.renderAreaChoices()}
              <div role="group" aria-labelledby="photo-label" aria-describedby="photo-hint">
                <span class="group-label" id="photo-label">${i("wall.photoLabel")}</span>
                <span class="group-hint" id="photo-hint">${i("wall.photoHint")}</span>
                <af-wall-backgrounds
                  label=${i("wall.photoLabel")}
                  ?manage=${this.isAdmin}
                  .backgrounds=${t.state.backgrounds}
                  plain
                  value=${this.backgroundDraft}
                  @af-change=${c=>this.backgroundDraft=c.detail}
                ></af-wall-backgrounds>
              </div>
            </div>`:h}
        <af-button slot="footer" variant="quiet" @click=${()=>this.newPlaceOpen=false}>${i("action.cancel")}</af-button>
        <af-button slot="footer" variant="primary" ?disabled=${!d} ?loading=${this.busy} @click=${()=>void this.submitNewPlace()}>${i("wall.create")}</af-button>
      </af-dialog>

      <af-dialog heading=${i("wall.reorderTitle")} ?open=${this.orderOpen} @af-close=${()=>this.orderOpen=false}>
        <ul class="names">
          ${this.places.map((c,m)=>o`<li>
              <span>${c.name}</span>
              <af-icon-button icon="next" style="rotate:-90deg" label=${i("wall.moveUp",{name:c.name})} ?disabled=${m===0||this.busy} @click=${()=>void this.movePlace(c.id,-1)}></af-icon-button>
              <af-icon-button icon="next" style="rotate:90deg" label=${i("wall.moveDown",{name:c.name})} ?disabled=${m===this.places.length-1||this.busy} @click=${()=>void this.movePlace(c.id,1)}></af-icon-button>
            </li>`)}
        </ul>
        <af-button slot="footer" @click=${()=>this.orderOpen=false}>${i("wall.done")}</af-button>
      </af-dialog>

      ${this.isAdmin?o`<af-wall-photos class="place-photos" @wall-photo-ready=${c=>void this.chooseBackground(c.detail)}></af-wall-photos>`:h}

      <af-confirm
        ?open=${this.deleteOpen}
        heading=${i("wall.deleteTitle",{name:e?.name??""})}
        text=${i("wall.deleteText")}
        confirm-label=${i("wall.delete")}
        ?busy=${this.busy}
        @af-cancel=${()=>this.deleteOpen=false}
        @af-confirm=${()=>void this.deletePlace()}
      ></af-confirm>
    `}renderBody(){const e=this.store.value,t=this.place,a=t?[]:e.state.frames,s=this.placeFrames();if(!t){const n=a.length>0&&!this.isAdmin;return o`<div class="page">
        <div class="body">${n?o`<div class="empty-wrap wide top">${this.renderEmptyPlain(a)}</div>`:this.renderEmpty()}</div>
        ${n&&!this.narrow?this.renderTray():h}
      </div>`}if(this.narrow){const n=this.heldRow??s;return o`<div class="page ${this.editing?"editing":""}">
        ${this.renderBar()}
        <div class="stage-area">${this.renderStage(s)}</div>
        ${this.editing?this.renderEditBar():n.length?this.renderRow(n,false):this.showsPlaceEmpty?this.renderPlaceEmpty():h}
      </div>`}const r=`padding-bottom:max(var(--af-space-6), ${this.dockReserve.h>0?`${this.dockReserve.h}px`:"calc(var(--af-space-12) + 40px)"})`;return o`<div class="page">
      ${this.renderBar()}
      <div class="stage-area" style=${r}>
        ${this.editing?this.renderHint("stage-hint"):h}
        ${this.renderStage(s)}
      </div>
      ${this.renderTray()}
    </div>`}renderEmptyPlain(e){return o`<af-empty headline=${i("wall.emptyTitle")} text=${i("wall.emptyNonAdmin")}>
        <af-button @click=${()=>this.navigate(`${this.basePath}/frames`)}>${i("wall.toFrames")}</af-button>
      </af-empty>${this.renderRow(e,true)}`}render(){const e=this.presenting?o`<af-wall-present
          .places=${this.places}
          .backgrounds=${this.store.value.state.backgrounds}
          .index=${Math.max(0,this.places.findIndex(t=>t.id===this.shownPlace))}
          @wall-present-exit=${()=>void this.exitPresent()}
          @wall-present-change=${t=>{const a=this.places[t.detail.index];a&&(this.skipFade=true,this.goToPlace(a.id))}}
        ></af-wall-present>`:h;return o`<h1 class="sr-only">${i("wall.title")}</h1>${this.renderBody()}${this.renderSheets()}${e}`}};f.styles=[C,He,Ve,Ge];u([b({attribute:false})],f.prototype,"route",2);u([b()],f.prototype,"basePath",2);u([p()],f.prototype,"shownPlace",2);u([p()],f.prototype,"selectedId",2);u([p()],f.prototype,"editing",2);u([p()],f.prototype,"draft",2);u([p()],f.prototype,"draftMm",2);u([p()],f.prototype,"scaleOpen",2);u([p()],f.prototype,"save",2);u([p()],f.prototype,"canUndo",2);u([p()],f.prototype,"canRedo",2);u([p()],f.prototype,"backgroundOpen",2);u([p()],f.prototype,"photoFailed",2);u([p()],f.prototype,"newPlaceOpen",2);u([p()],f.prototype,"renameOpen",2);u([p()],f.prototype,"orderOpen",2);u([p()],f.prototype,"deleteOpen",2);u([p()],f.prototype,"pickerOpen",2);u([p()],f.prototype,"presenting",2);u([p()],f.prototype,"dropTarget",2);u([p()],f.prototype,"carrying",2);u([p()],f.prototype,"sheetAside",2);u([p()],f.prototype,"nameDraft",2);u([p()],f.prototype,"backgroundDraft",2);u([p()],f.prototype,"busy",2);u([p()],f.prototype,"moreOpen",2);u([p()],f.prototype,"frameMenuFor",2);u([p()],f.prototype,"dockReserve",2);u([p()],f.prototype,"editAspect",2);u([k("af-wall-stage")],f.prototype,"stageEl",2);u([k("af-wall-picker.tray")],f.prototype,"pickerEl",2);u([k(".place-empty")],f.prototype,"placeBar",2);u([k(".swap")],f.prototype,"swapEl",2);u([k(".add-trigger")],f.prototype,"addTrigger",2);u([k("af-wall-photos.place-photos")],f.prototype,"photosEl",2);u([p()],f.prototype,"heldRow",2);u([p()],f.prototype,"ghost",2);f=u([R("af-view-wall")],f);export{f as AfViewWall};
