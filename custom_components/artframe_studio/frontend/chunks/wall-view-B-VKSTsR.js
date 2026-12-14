import{B as E,Bt as _,Et as ue,Gt as h,Ht as f,Lt as de,Mt as i,Tt as me,Ut as y,Vt as k,X as I,Xt as T,at as L,ht as ge,kt as ve,nt as C,ot as D,qt as r,st as b,tt as U,ut as we,y as l,z as $}from"./roving-CDtp-KsG.js";import{t as be}from"./repeat-C6e9QD47.js";import{f as G,n as ye}from"./delivery-DySirKqh.js";import{$ as Z,At as A,Dt as $e,L as Y,N as ke,Q as xe,Tt as R,U as Ee,W as J,X as Pe,Z as ee,at as te,ct as Oe,f as x,gt as Ie,jt as Te,lt as z,nt as Se,p as ae,u as W,ut as B,x as Ae}from"./directive-helpers-B92KDYRy.js";import{n as ie,r as q,t as Me}from"./wall-stage-CaCKKsU6.js";import{rt as Q}from"./logic-DeYFT3ox.js";import"./af-tool-group-Cu_ExDBr.js";import"./af-confirm-Ch9VQjdX.js";import"./af-empty-CzqqFNiM.js";import"./af-filter-register-AHO6tB1l.js";import"./af-frame-D94uLWGz.js";import"./af-frame-label-DnqJBduV.js";import"./af-notice-BFB_MJ5D.js";import"./strings-CubRODzV.js";import{s as _e}from"./drag-landing-Cu6sk8p9.js";import{r as Le}from"./frame-picker-q3WFY2cq.js";import{t as De}from"./ticker-X9zXtBvB.js";import"./af-send-button-BDnTLPs8.js";import{a as se,i as Fe,n as Re,r as Ce,t as ze}from"./af-drag-ghost-CzcJwPpT.js";import{d as Be,i as Ne,l as We,n as S,o as Ue,r as H,s as X,t as qe,u as re}from"./model-CqQB8Uxz.js";import"./wall-tabs-BeX9PJGY.js";import{n as He,r as Xe}from"./chrome-Bw_0xRXA.js";var Ke=T`:host{display: block;min-width: 0;--_inline: var(--af-edge);}:host(:not([size="narrow"])){margin-bottom: calc(-1 * var(--af-dock-h, 0px));}.page{display: grid;grid-template-columns: minmax(0, 1fr);grid-template-rows: auto minmax(0, 1fr) auto;height: 100%;min-height: 0;}.page > .bar{grid-row: 1;}.page > .stage-area, .page > .body{grid-row: 2;}.page > .tray-wrap, .page > .place-empty{grid-row: 3;}.body{min-height: 0;overflow-y: auto;}:host([size="narrow"]) .page{display: flex;flex-direction: column;height: auto;min-height: var(--_fill, 0px);}.bar{position: relative;z-index: var(--af-z-wall-ui);display: flex;align-items: stretch;gap: var(--af-space-4);min-height: var(--af-toolbar-h);padding: 0 var(--_inline);background: var(--af-surface-ground);border-bottom: var(--af-border);}:host([size="narrow"]) .bar{position: sticky;top: 0;min-height: var(--af-space-12);padding: 0 var(--_inline);gap: var(--af-space-1);}:host([size="narrow"]) .places > af-help:last-child{margin-inline-end: var(--af-help-hang);}.places{flex: 1;min-width: 0;display: flex;align-items: stretch;margin-bottom: calc(-1 * var(--af-line-w));}af-wall-tabs{min-width: 0;max-width: 100%;}.places > af-wall-tabs:first-child{margin-inline-start: var(--af-tab-hang);}.tools > af-help:last-child{margin-inline-end: var(--af-help-hang);}.places > af-help{flex: none;align-self: center;}.add-place{flex: none;align-self: center;}.add-place.pinned{display: inline-flex;align-items: center;}af-wall-tabs + .add-place.pinned{height: var(--af-control-h-sm);margin-left: var(--af-space-1);padding-left: var(--af-space-1);border-left: var(--af-border);}.tools, .edit-tools{flex: none;display: flex;align-items: center;gap: var(--af-space-2);}.edit-tools{flex: 1 1 0;justify-content: flex-end;animation: tools-in var(--af-dur-base) var(--af-ease-out);}.edit-tools > *{flex: none;}.scale{display: flex;align-items: center;gap: var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.scale af-field{flex: none;}:host([size="narrow"]) .scale{padding: 0 var(--af-gutter) var(--af-space-3);}.bar.editing .places{flex: 0 1 auto;}@keyframes tools-in{from{opacity: 0;transform: translateY(calc(-1 * var(--af-space-2)));}}.save{display: inline-flex;align-items: center;gap: var(--af-space-2);min-width: 0;padding: 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);white-space: nowrap;}.save .swatch{flex: none;width: var(--af-mark);height: var(--af-mark);background: var(--af-success);transition: background-color var(--af-dur-base) var(--af-ease-std);}.save.saving .swatch{background: var(--af-sending);}.save.error{color: var(--af-danger-text);}.save.error .swatch{background: var(--af-danger);}.save af-button{--af-link-color: inherit;}.stage-area{position: relative;min-height: 0;padding: var(--af-space-6) var(--_inline);background: var(--af-surface-ground);transition: padding-bottom var(--af-dur-base) var(--af-ease-std);}.swap{position: relative;height: 100%;min-height: 0;}.swap af-wall-stage.ghost{position: absolute;inset: 0;pointer-events: none;}:host([size="narrow"]) .stage-area{padding: 0;}.swap af-wall-stage{height: 100%;isolation: isolate;}:host([size="narrow"]) .swap{touch-action: pan-y;overflow-x: clip;}:host([size="narrow"]) .swap af-wall-stage{height: auto;--stage-radius: 0;}.stage-area:has(> .photo-note){display: flex;flex-direction: column;}.stage-area:has(> .photo-note) > .swap{flex: 1 1 0;}:host([size="narrow"]) .stage-area:has(> .photo-note) > .swap{flex: none;}.photo-note{flex: none;}:host([size="narrow"]) .photo-note{padding-inline: var(--af-gutter);}.corner{position: absolute;left: calc(var(--_inline) + var(--af-space-3));bottom: calc(var(--af-space-6) + var(--af-space-3));z-index: var(--af-z-wall-ui);}:host([size="narrow"]) .corner{left: var(--af-space-3);bottom: var(--af-space-3);}.hint{display: flex;flex-wrap: wrap;column-gap: var(--af-space-1);margin: 0;font: var(--af-type-meta);color: var(--af-text-2);animation: fade-in var(--af-dur-base) var(--af-ease-std) backwards;animation-delay: var(--af-dur-fast);}.hint > span{white-space: nowrap;}.stage-area:has(> .stage-hint){padding-top: var(--af-space-12);}.stage-hint{position: absolute;top: 0;left: var(--_inline);right: var(--_inline);height: var(--af-space-12);align-content: center;justify-content: center;text-align: center;}:host([size="narrow"]) .hint{display: block;flex: none;padding: var(--af-space-3) var(--af-gutter);white-space: normal;text-align: left;}:host([size="narrow"]) .page.editing{height: var(--_fill, auto);}:host([size="narrow"]) .page.editing .stage-area{flex: 1 1 0;overflow: hidden;}@keyframes fade-in{from{opacity: 0;}}`,je=T`.tray-wrap{display: grid;grid-template-rows: 1fr;transition: grid-template-rows var(--af-dur-base) var(--af-ease-std);}.tray-wrap > .clip{min-height: 0;overflow: hidden;}.tray-wrap.folded{grid-template-rows: 0fr;}.tray-wrap af-wall-picker{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.tray-wrap.folded af-wall-picker{opacity: 0;}.place-empty{display: flex;align-items: center;gap: var(--af-space-6);height: calc(var(--af-thumb-lg) + var(--af-space-2));padding: 0 var(--_inline);background: var(--af-surface-raised);border-top: var(--af-border);}.place-empty .say{flex: 1 1 0;min-width: 0;display: flex;flex-direction: column;gap: var(--af-space-1);}.place-empty .say strong{font: var(--af-type-ui-strong);color: var(--af-text);}.place-empty .say span{font: var(--af-type-body);color: var(--af-text-2);text-wrap: pretty;}.place-empty af-button{flex: none;}:host([size="narrow"]) .place-empty{height: auto;min-height: calc(var(--af-thumb-lg) + var(--af-space-2));padding-block: var(--af-space-3);flex-wrap: wrap;gap: var(--af-space-3) var(--af-space-6);padding-inline: var(--af-gutter);}:host([size="narrow"]) .place-empty .say{flex-basis: 100%;}.row-head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-3);padding: var(--af-space-6) var(--af-gutter) var(--af-space-2);}.row-head h2{margin: 0;min-width: 0;display: inline-flex;align-items: center;gap: var(--af-space-1);white-space: nowrap;font: var(--af-type-subhead);}.row-head af-button{flex: none;}.row{display: flex;gap: var(--af-space-4);padding: var(--af-space-2) var(--af-gutter) calc(var(--af-page-end) + var(--af-safe-bottom));overflow-x: auto;scroll-snap-type: x proximity;scroll-padding: 0 var(--af-gutter);scrollbar-width: none;overscroll-behavior-x: contain;}.row::-webkit-scrollbar{display: none;}.plain-wall .row{padding-bottom: var(--af-space-8);}.plain-wall{margin-top: var(--af-space-8);}:host([size="narrow"]) .plain-wall{margin: var(--af-space-6) 0 0;}.plain-wall .row-head{padding-top: var(--af-space-4);}.card{flex: none;align-self: flex-start;width: var(--af-frame-mini);text-align: left;scroll-snap-align: start;}.card af-frame{pointer-events: none;}.card .frame-wrap{display: flex;align-items: flex-end;justify-content: center;height: calc(var(--af-frame-mini) * 33.5 / 26.7);}.card .frame-wrap > af-frame{transition: transform var(--af-dur-press) var(--af-ease-std);}.card:active .frame-wrap > af-frame{transform: scale(var(--af-press-scale));}.card af-frame-label{width: 100%;}.edit-bar{position: sticky;bottom: 0;z-index: var(--af-z-selection-bar);display: flex;align-items: center;gap: var(--af-space-2);min-height: calc(var(--af-space-16) + var(--af-safe-bottom));margin-top: auto;padding: 0 var(--af-space-3) var(--af-safe-bottom);background: var(--af-surface-raised);border-top: var(--af-border);animation: bar-in var(--af-dur-slow) var(--af-ease-out);}.edit-bar .grow{flex: 1;min-width: 0;}.edit-bar .save{padding: 0;}@keyframes bar-in{from{transform: translateY(100%);}}.empty-wrap{max-width: calc(var(--af-measure) + 2 * var(--_inline));padding: var(--af-space-12) var(--_inline);}.body:has(> .empty-wrap){display: flex;flex-direction: column;}.body > .empty-wrap{flex: 1 0 auto;display: flex;flex-direction: column;justify-content: safe center;}.body > .empty-wrap > af-empty{min-height: 0;}.empty-wrap.wide{max-width: none;}.empty-wrap.top{justify-content: flex-start;}.empty-wrap.top af-empty{justify-content: start;padding: var(--af-space-8) var(--af-gutter) 0;}.empty-wrap.top + .plain-wall, .empty-wrap.top .plain-wall{margin-top: 0;}:host([size="narrow"]) .empty-wrap.wide{padding-inline: 0;}:host([size="narrow"]) .empty-wrap.wide af-empty{padding-inline: var(--af-gutter);}:host([size="narrow"]) .empty-wrap{padding: var(--af-space-8) var(--af-gutter);}.names{display: flex;flex-direction: column;margin: 0;padding: 0;list-style: none;}.names li{display: flex;align-items: center;gap: var(--af-space-2);min-height: var(--af-space-12);border-bottom: var(--af-border);font: var(--af-type-ui);}.names li:last-child{border-bottom: 0;}.names li span{flex: 1;min-width: 0;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;}.new-place{display: flex;flex-direction: column;gap: var(--af-space-5);}.new-place .areas-group{margin-top: calc(-1 * var(--af-space-3));}.new-place .areas{display: flex;flex-wrap: wrap;gap: var(--af-space-2);}.areas-group .floor{display: block;margin: var(--af-space-3) 0 var(--af-space-2);color: var(--af-text-2);font: var(--af-type-meta);}.group-label{display: block;font: var(--af-type-ui-strong);}.group-hint{display: block;margin-bottom: var(--af-space-3);color: var(--af-text-2);font: var(--af-type-meta);}@media (prefers-reduced-motion: reduce){.edit-tools, .edit-bar{animation: fade-in var(--af-dur-fast) var(--af-ease-linear);}.tray-wrap{transition: none;}}`,Ye="wand-sideboard",ne={x:.5,y:.45};function he(m){const e=a=>({x:a.x+a.width/2,y:a.y+xe(a.width,Y)/2}),t=a=>Math.hypot(e(a).x-ne.x,e(a).y-ne.y);return[...m].sort((a,s)=>t(a)-t(s))}function oe(m,e,t){return ke(e,he(m.default_slots),t,m.width_mm??3e3,m.free_areas??[])}var N=class extends L{constructor(...e){super(...e),this.chosen="",this.busy=false,this.store=new W(this),this.size=new de(this),this.shapeById=t=>{const a=this.store.value.frame(t)?.info;return a?A(a):void 0}}static{this.styles=[D,T`:host{display: block;min-height: 100%;}.first{display: grid;grid-template-columns: minmax(0, var(--af-statement-max)) minmax(0, 1fr);grid-template-areas: "pick preview";gap: var(--af-object-gap);min-height: 100%;padding: var(--af-space-6) var(--_inline, var(--af-gutter));box-sizing: border-box;}:host([size="medium"]) .first, :host([size="narrow"]) .first{grid-template-columns: minmax(0, 1fr);grid-template-areas: "preview" "pick";align-content: start;gap: var(--af-space-8);}:host([size="narrow"]) .first{padding: 0 0 var(--af-space-8);}.pick{grid-area: pick;align-self: center;min-width: 0;}:host([size="narrow"]) .pick{padding-inline: var(--af-gutter);}h2{margin: 0 0 var(--af-space-2);font: var(--af-type-page);text-wrap: balance;}.lead{margin: 0 0 var(--af-space-6);font: var(--af-type-body);color: var(--af-text-2);text-wrap: pretty;}.group-label{display: block;margin-bottom: var(--af-space-3);font: var(--af-type-ui-strong);}.go{margin-top: var(--af-space-6);}.preview{grid-area: preview;align-self: center;display: flex;flex-direction: column;gap: var(--af-space-3);min-width: 0;}.caption{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}:host([size="narrow"]) .caption, :host([size="narrow"]) .tag{padding-inline: var(--af-gutter);}.tag{font: var(--af-type-ui-strong);color: var(--af-text-2);}`]}background(){const{backgrounds:e,frames:t}=this.store.value.state;return e.find(a=>a.id===this.chosen)??Ae(e,Ye,t.length)}async create(){const e=this.background();if(!e||this.busy||!this.store.value.state.isAdmin)return;const t=this.store.value.actions,a=this.store.value.state.frames.map(s=>s.info.device_id);this.busy=true;try{const s=await t.createPlace(i("wall.first.placeName"),e.id);await t.setPlacements(s.id,oe(e,a,this.shapeById))}catch(s){this.store.value.toast(i("wall.placeError",{reason:x(s)}),{tone:"red"})}finally{this.busy=false}}render(){const{frames:e,backgrounds:t}=this.store.value.state,a=this.background();if(!a)return h;this.setAttribute("size",this.size.value);const s=this.size.value==="narrow",n=e.length,o=this.store.value.state.isAdmin,d=he(a.default_slots),p=oe(a,e.map(c=>c.info.device_id),this.shapeById);return r`<div class="first">
      <section class="pick" aria-labelledby="first-head">
        <h2 id="first-head" data-headline>${i("wall.emptyTitle")}</h2>
        <p class="lead">${i("wall.first.lead",{n})}</p>
        <span class="group-label" id="first-photo" aria-hidden="true">${i("wall.photoLabel")}</span>
        <af-wall-backgrounds label=${i("wall.photoLabel")} ?manage=${o} .backgrounds=${t} value=${a.id} @af-change=${c=>this.chosen=c.detail}></af-wall-backgrounds>
        ${o?r`<af-button class="go" variant="primary" icon="plus" ?loading=${this.busy} @click=${()=>{this.create()}}>${i("wall.createPlace")}</af-button>`:h}
      </section>
      <section class="preview" aria-label=${i("wall.first.preview")}>
        <span class="tag">${i("wall.first.preview")}</span>
        <div>
          <af-wall-stage
            .crop=${s}
            .aspect=${4/3}
            .labels=${false}
            .progress=${false}
            .slots=${d}
            .placements=${p}
            .wallMm=${z(p,this.shapeById)}
            .interactive=${false}
            background=${a.url}
            place-name=${i("wall.first.placeName")}
          ></af-wall-stage>
        </div>
        <p class="caption">${i("wall.first.caption",{n,photo:ve(a.name)})}</p>
      </section>
    </div>`}};l([f()],N.prototype,"chosen",void 0);l([f()],N.prototype,"busy",void 0);N=l([_("af-wall-first")],N);var Qe=T`:host([layout="grid"]){display: contents;}.head{display: flex;align-items: center;gap: var(--af-space-2);padding-bottom: var(--af-space-3);}.head .for-line{flex: 1;min-width: 0;font: var(--af-type-meta);color: var(--af-text-2);}.head .for-line strong{color: var(--af-text);font: var(--af-type-ui-strong);}.grid{display: grid;grid-template-columns: repeat(3, minmax(0, 1fr));gap: var(--af-space-0);flex: 1;align-content: start;}.grid .tile{width: 100%;height: auto;aspect-ratio: 3 / 4;touch-action: pan-y;}.grid .sentinel{grid-column: 1 / -1;height: var(--af-line-w);width: auto;}.why[slot="footer"], af-notice[slot="footer"]{flex: 1 1 100%;max-width: none;text-align: start;}af-send-button[slot="footer"]{flex: 1 1 calc((100% - var(--af-space-3)) / 2);flex-direction: column;min-width: fit-content;max-width: none;}`,O="__all",K=Q.stripGap,Ve=Q.thumbLg*3/4,v=class extends L{constructor(...e){super(...e),this.frameId="",this.layout="strip",this.noWall=false,this.open=false,this.aside=false,this.orientation="portrait",this.album=O,this.query="",this.searchOpen=false,this.picked="",this.sending=false,this.sendImage=null,this.sendLoaded=false,this.edge={start:true,end:false},this.viewport={left:0,width:800},this.store=new W(this),this.tick=new De(this),this.searchTimer=0,this.uploading=false,this.sendPicked=()=>{!this.picked||this.disabledReason()||(this.frameId?this.send(this.picked,this.frameId):this.openSendDialog())},this.syncEdge=()=>{const t=this.stripEl;if(!t)return;const a={start:t.scrollLeft<=2,end:t.scrollLeft+t.clientWidth>=t.scrollWidth-2};(a.start!==this.edge.start||a.end!==this.edge.end)&&(this.edge=a),(Math.abs(t.scrollLeft-this.viewport.left)>40||t.clientWidth!==this.viewport.width)&&(this.viewport={left:t.scrollLeft,width:t.clientWidth})},this.onKeydown=t=>{t.key!=="Escape"||!this.searchOpen||(t.preventDefault(),t.stopPropagation(),this.closeSearch(true))},this.openSearch=async()=>{this.searchOpen=true,await this.updateComplete,this.field?.focus()}}static{this.styles=[D,we,T`:host{display: block;min-width: 0;--_inline: var(--af-edge);}.tray{display: grid;grid-template-columns: minmax(var(--af-tile-min), var(--af-tile-max)) minmax(var(--af-tile-max), 1fr) auto;align-items: center;gap: var(--af-space-6);height: calc(var(--af-thumb-lg) + var(--af-space-2));padding: 0 var(--_inline);background: var(--af-surface-raised);border-top: var(--af-border);}.for{display: flex;flex-direction: column;gap: var(--af-space-1);min-width: 0;}.for-line{display: flex;align-items: baseline;gap: var(--af-space-2);min-width: 0;}.for .meta{flex: none;font: var(--af-type-meta);color: var(--af-text-2);}.for .name{min-width: 0;overflow: hidden;font: var(--af-type-ui-strong);text-overflow: ellipsis;white-space: nowrap;}.for .name.none{color: var(--af-text-2);font: var(--af-type-ui);white-space: normal;text-wrap: balance;}.for .tag{flex: none;font: var(--af-type-meta);color: var(--af-danger-text);}.tools{display: flex;align-items: center;gap: var(--af-space-1);min-width: 0;margin-left: calc(var(--af-space-3) * -1);}.tools af-field{flex: 1;min-width: 0;margin-left: var(--af-space-3);}.strip-wrap{position: relative;min-width: 0;height: 100%;display: flex;align-items: center;}.strip{display: flex;gap: var(--af-space-2);width: 100%;padding: var(--af-space-1) 0;overflow-x: auto;overflow-y: hidden;scroll-snap-type: x proximity;scrollbar-width: none;-webkit-mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);}.strip.at-start{-webkit-mask-image: linear-gradient(to right, var(--af-mask) 0, var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);mask-image: linear-gradient(to right, var(--af-mask) 0, var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);}.strip.at-end{-webkit-mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) 100%);mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) 100%);}.strip.at-start.at-end{-webkit-mask-image: none;mask-image: none;}.strip::-webkit-scrollbar{display: none;}.chev{position: absolute;top: 50%;z-index: var(--af-z-local-2);transform: translateY(-50%);opacity: 0;pointer-events: none;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.chev.back{left: 0;}.chev.fwd{right: 0;}.strip-wrap:hover .chev.on, .chev.on:focus-within{opacity: 1;pointer-events: auto;}@media (hover: none){.chev{display: none;}}.tile{flex: none;height: calc(var(--af-thumb-lg) * 3 / 4);aspect-ratio: 3 / 4;scroll-snap-align: start;touch-action: pan-x;user-select: none;-webkit-user-select: none;-webkit-touch-callout: none;}:host([orientation="landscape"]) .tile{aspect-ratio: 4 / 3;}.tile.skeleton{border-radius: var(--af-radius-xs);background: var(--af-surface-sunken);cursor: default;}.grid > :is(af-empty, af-inline-error){grid-column: 1 / -1;}.note{display: flex;align-items: center;gap: var(--af-space-3);min-width: 0;font: var(--af-type-ui);color: var(--af-text-2);}.note strong{color: var(--af-text);font: var(--af-type-ui-strong);}.sentinel{flex: none;width: var(--af-line-w);}.strip > .tile:not(:last-of-type){margin-inline-end: auto;}.strip > .sentinel{margin-inline-start: calc(-1 * (var(--af-space-2) + var(--af-line-w)));}.send{display: flex;flex-direction: column;align-items: flex-end;gap: var(--af-space-2);min-width: 0;}.send af-send-button{max-width: 100%;}.why{max-width: var(--af-tooltip-max);font: var(--af-type-meta);color: var(--af-text-2);text-align: right;text-wrap: balance;}.why.alert{color: var(--af-danger-text);}`,Qe]}tileRatio(e){return this.frameId?this.orientation==="landscape"?4/3:.75:this.layout==="grid"?1:Ne(e)}connectedCallback(){super.connectedCallback(),this.addEventListener("keydown",this.onKeydown)}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),window.clearTimeout(this.searchTimer),this.dragHost&&this.drag?.state==="ending"||this.drag?.abort()}get libraryQuery(){return{view:"all",album:this.album===O?null:this.album,query:this.query}}willUpdate(){const e=this.store.value;this.layout==="grid"&&!this.open||e.state.status==="ready"&&!e.library(this.libraryQuery)&&e.loadLibrary(this.libraryQuery)}updated(){this.observer?.disconnect();const e=this.sentinel;e&&(this.observer=new IntersectionObserver(t=>{const a=this.store.value.library(this.libraryQuery);t.some(s=>s.isIntersecting)&&a&&!a.done&&!a.loading&&!a.error&&this.store.value.loadLibrary(this.libraryQuery,true)},{rootMargin:"0px 240px 400px 0px"}),this.observer.observe(e)),this.syncEdge()}images(){return this.store.value.library(this.libraryQuery)?.images??[]}blocked(){const e=this.store.value;return e.state.connected?e.budgetExhausted()?{text:i("wall.sendDisabledBudget",{time:re(this.tick.now)}),alert:true}:this.picked?null:{text:i(this.frameId?"wall.sendDisabledImage":"wall.sendDisabledFrame"),alert:false}:{text:i("wall.sendDisabledLost"),alert:true}}disabledReason(){return this.blocked()?.text??""}async upload(e){const t=Le(e);if(!this.store.value.state.isAdmin||!t.length||this.uploading)return;const a=this.store.value;this.uploading=true;let s=0,n="";for(const o of t)try{await a.actions.upload(o,{albumId:this.album===O?null:this.album}),s+=1}catch(d){n=_e(d)}this.uploading=false,s&&(a.toast(i("toast.uploaded",{n:s}),{tone:"green"}),a.invalidateLibrary(this.libraryQuery),a.loadLibrary(this.libraryQuery)),n&&a.toast(i("toast.uploadFailed",{reason:n}),{tone:"red"})}async send(e,t){const a=this.store.value;if(this.sending)return false;this.sending=true;try{return await a.actions.send({image_ids:[e],targets:[t],fit:"cover"}),this.closeSearch(),b(this,"wall-sent",{imageId:e,deviceId:t}),true}catch(s){return a.toast(i("wall.sendFailed",{reason:x(s)}),{tone:"red"}),false}finally{this.sending=false}}openSendDialog(){const e=this.images().find(t=>t.id===this.picked);e&&(this.sendImage=e,this.sendLoaded||import("./lib-send-hWWviWYi.js").then(()=>this.sendLoaded=true))}renderSendDialog(){if(!this.sendLoaded)return h;const e=()=>{this.sendImage=null};return r`<lib-send
      ?open=${!!this.sendImage}
      .images=${this.sendImage?[this.sendImage]:[]}
      .preselect=${[]}
      @lib-close=${e}
      @lib-sent=${()=>{e(),this.picked="",this.closeSearch(),this.layout==="grid"&&b(this,"wall-close")}}
      @lib-schedule=${()=>{e(),b(this,"wall-schedule")}}
    ></lib-send>`}pick(e){this.picked=this.picked===e?"":e}onTileKey(e,t){e.key==="Enter"&&this.picked===t&&(e.preventDefault(),this.sendPicked())}onWheel(e){const t=this.stripEl;!t||Math.abs(e.deltaX)>Math.abs(e.deltaY)||(e.preventDefault(),t.scrollLeft+=e.deltaY)}page(e){const t=this.stripEl;t?.scrollBy({left:e*t.clientWidth*.8,behavior:"smooth"})}onTileDown(e,t){if(e.button!==0)return;const a=this.images().find(p=>p.id===t);if(!a)return;const s=e.currentTarget,n=this.stripEl?.scrollLeft??0,o=this.layout==="grid",d=o?se(s):null;this.drag=Re({host:this.dragHost??this.renderRoot,down:e,picture:Ce(a,this.tileRatio(a)),source:()=>d??(s.isConnected?se(s):null),intent:o?void 0:(p,c)=>c<0&&Math.abs(c)>Math.abs(p)*.5?"drag":"scroll",onScroll:p=>{this.stripEl&&(this.stripEl.scrollLeft=n-p)},hit:(p,c)=>this.hitAt(p,c),onStart:()=>{s.toggleAttribute("dragging",true),b(this,"wall-drag",{imageId:t,x:e.clientX,y:e.clientY,phase:"start"})},onMove:(p,c)=>b(this,"wall-drag",{imageId:t,x:p,y:c,phase:"move"}),onDrop:(p,c)=>{b(this,"wall-drag",{imageId:t,x:p,y:c,phase:"drop"})},onCancel:()=>b(this,"wall-drag",{imageId:t,x:e.clientX,y:e.clientY,phase:"cancel"}),onEnd:()=>{s.toggleAttribute("dragging",false),this.drag=void 0}})}hitAt(e,t){const a=this.dropAt?.(e,t)??null;if(!a)return null;const s=this.store.value,n=s.state.connected?s.budgetExhausted()?i("wall.sendDisabledBudget",{time:re(this.tick.now)}):"":i("wall.sendDisabledLost");return n?{...a,accepts:false,reason:n}:a}finishDrag(){this.drag?.abort()}albumItems(){return[{id:O,label:i("wall.allImages"),checked:this.album===O},...this.store.value.state.albums.map(e=>({id:e.id,label:e.name,checked:this.album===e.id}))]}albumLabel(){return this.album===O?i("wall.allImages"):this.store.value.album(this.album)?.name??i("wall.allImages")}renderTools(){const e=r`<af-menu .items=${this.albumItems()} label=${i("wall.albums")} @af-select=${s=>this.album=s.detail.id}>
      <af-button slot="trigger" variant="quiet" size="sm" trailing-icon="chevron-down">${this.albumLabel()}</af-button>
    </af-menu>`,t=r`<af-icon-button
      class="search-toggle"
      icon=${this.searchOpen?"close":"search"}
      size="sm"
      label=${this.searchOpen?i("action.close"):i("wall.searchOpen")}
      shortcut=${this.searchOpen?"":"/"}
      @click=${()=>this.searchOpen?this.closeSearch(true):void this.openSearch()}
    ></af-icon-button>`,a=r`<af-field
          variant="search"
          placeholder=${i("wall.searchImages")}
          label=${i("wall.searchImages")}
          .value=${this.query}
          @af-input=${s=>{window.clearTimeout(this.searchTimer),this.searchTimer=window.setTimeout(()=>this.query=s.detail,220)}}
        ></af-field>`;return r`${this.searchOpen?a:e}${t}`}closeSearch(e=false){window.clearTimeout(this.searchTimer),this.query="",this.searchOpen&&(this.searchOpen=false,e&&this.updateComplete.then(()=>this.searchToggle?.shadowRoot?.querySelector("button")?.focus()))}focusSearch(){this.openSearch()}uploadInput(){return r`<input
      type="file"
      multiple
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
      hidden
      @change=${e=>{const t=e.target;this.upload([...t.files??[]]),t.value=""}}
    />`}skeletons(e){return r`${Array.from({length:e?9:10},()=>r`<div class="tile skeleton shimmer" aria-hidden="true"></div>`)}`}renderTiles(e){const t=this.store.value,a=t.library(this.libraryQuery),s=a?.images??[];if(a?.error&&s.length===0)return r`<af-inline-error
        message=${i("wall.tilesLoadFailed")}
        detail=${i("wall.tilesLoadFailedText")}
        @af-retry=${()=>{t.invalidateLibrary(this.libraryQuery),t.loadLibrary(this.libraryQuery)}}
      ></af-inline-error>`;if(!a||a.loading&&s.length===0)return this.skeletons(e);if(s.length===0){const d=e?"page":"section";if(this.query)return r`<af-empty tier=${d} headline=${i("wall.noMatch",{query:this.query})} text=${i("wall.noMatchText")}>
          <af-button
            icon="close"
            @click=${()=>this.closeSearch(true)}
            >${i("wall.clearSearch")}</af-button
          >
        </af-empty>`;const p=this.album===O?"":t.album(this.album)?.name??"",c={view:"all",album:null,query:""},w=t.library(c);if(p&&(!w||w.loading))return t.loadLibrary(c),this.skeletons(e);const g=t.state.isAdmin;if(p&&(w?.images.length??0)>0)return r`<af-empty tier=${d} headline=${i("wall.albumEmpty",{name:p})} text=${g?i("wall.albumEmptyText"):""}>
          ${g?r`<af-button variant="primary" icon="upload" ?loading=${this.uploading} loading-label=${i("wall.uploading")} @click=${()=>this.fileInput?.click()}>${i("wall.uploadImages")}</af-button>`:h}
          <af-button @click=${()=>this.album=O}>${i("wall.showAllImages")}</af-button>
          ${g?this.uploadInput():h}
        </af-empty>`;if(!g)return r`<af-empty tier=${d} headline=${i("wall.noImages")}></af-empty>`;const F=this.frameId?t.frameName(this.frameId):"";return r`<af-empty tier=${d} headline=${i("wall.noImages")} text=${F?i("wall.noImagesText",{frame:F}):i("wall.noImagesTextAny")}>
        <af-button variant="primary" icon="upload" ?loading=${this.uploading} loading-label=${i("wall.uploading")} @click=${()=>this.fileInput?.click()}>${i("wall.uploadImages")}</af-button>
        ${this.uploadInput()}
      </af-empty>`}const n=s.map(d=>this.tileRatio(d)),o=e?{start:0,end:s.length,before:0,after:0}:Be(this.viewport.left,this.viewport.width,n.map(d=>Ve*d),K,3);return r`${o.before?r`<span style=${`flex:none;width:${o.before-K}px`} aria-hidden="true"></span>`:h}${s.slice(o.start,o.end).map((d,p)=>r`<af-thumb
          class="tile"
          pressed
          style=${`aspect-ratio:${n[o.start+p]}`}
          ratio=${String(n[o.start+p])}
          .image=${d}
          ?selected=${this.picked===d.id}
          label=${d.title??i("common.untitled")}
          @click=${()=>this.pick(d.id)}
          @dblclick=${()=>{this.picked=d.id,this.sendPicked()}}
          @keydown=${c=>this.onTileKey(c,d.id)}
          @pointerdown=${c=>this.onTileDown(c,d.id)}
        ></af-thumb>`)}${o.after?r`<span style=${`flex:none;width:${o.after-K}px`} aria-hidden="true"></span>`:h}
      <span class="sentinel" aria-hidden="true"></span>`}renderSend(){const e=this.blocked(),t=e?.text??"",a=this.frameId?this.store.value.frameName(this.frameId):"",s=this.layout==="grid",n=!this.frameId&&e?.text===i("wall.sendDisabledFrame"),o=e&&!n?e.text:i(s?"wall.dragHintHold":"wall.dragHint"),d=this.store.value.state.connected?o?r`<span class="why ${e?.alert?"alert":""}" slot=${s?"footer":h} id="why" role="status">${o}</span>`:h:r`<af-notice id="why" slot=${s?"footer":h} tone="warning" text=${o}></af-notice>`,p=this.frameId?r`<af-send-button
          slot=${s?"footer":h}
          .targets=${[{id:this.frameId,name:a,orientation:this.orientation}]}
          ?narrow=${s}
          ?disabled=${!!t}
          disabled-reason=${t}
          ?busy=${this.sending}
          aria-describedby="why"
          @af-send=${this.sendPicked}
          @af-pick=${()=>this.store.value.toast(i(this.noWall?"wall.chooseFrameRow":"wall.chooseFrame"))}
        ></af-send-button>`:r`<af-button
          slot=${s?"footer":h}
          variant="primary"
          icon="send"
          aria-haspopup="dialog"
          ?disabled=${!!t}
          disabled-reason=${t}
          aria-describedby="why"
          @click=${this.sendPicked}
          >${i("action.send")}</af-button
        >`;return s?r`${d}<af-button slot="footer" variant="quiet" @click=${()=>b(this,"wall-close")}>${i("action.cancel")}</af-button>${p}`:r`<div class="send">${p}${d}</div>`}renderFor(){const e=this.store.value,t=this.frameId?e.frame(this.frameId):void 0,a=t?.status?.online===false;return r`<div class="for">
      <div class="for-line">
        ${t?r`<span class="meta">${i("wall.for")}</span>`:h}
        <span class="name ${t?"":"none"}">${t?t.info.name:i(this.noWall?"wall.chooseFrameRow":"wall.chooseFrame")}</span>
        ${a?r`<span class="tag">${i("wall.offlineTag")}</span>`:h}
      </div>
      <div class="tools">${this.renderTools()}</div>
    </div>`}render(){if(this.layout==="grid"){const t=this.frameId?this.store.value.frame(this.frameId):void 0;return r`<af-sheet
        heading=${i("wall.pickTitle")}
        detent="full"
        ?open=${this.open}
        ?aside=${this.aside}
        @af-close=${a=>{a.target===a.currentTarget&&b(this,"wall-close")}}
      >
        ${this.open?r`<div class="head">
                <div class="for-line">${t?r`${i("wall.for")} <strong>${t.info.name}</strong>`:r`<strong>${i(this.noWall?"wall.chooseFrameRow":"wall.chooseFrame")}</strong>`}</div>
                ${this.renderTools()}
              </div>
              <div class="grid" role="group" aria-label=${i("wall.imagesFor",{frame:t?.info.name??""})}>${this.renderTiles(true)}</div>
              ${this.renderSend()}`:h}
      </af-sheet>${this.renderSendDialog()}`}const e=this.edge;return r`<div class="tray">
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
    </div>${this.renderSendDialog()}`}};l([y({attribute:"frame-id"})],v.prototype,"frameId",void 0);l([y({reflect:true})],v.prototype,"layout",void 0);l([y({type:Boolean,attribute:"no-wall"})],v.prototype,"noWall",void 0);l([y({type:Boolean})],v.prototype,"open",void 0);l([y({type:Boolean})],v.prototype,"aside",void 0);l([y({reflect:true})],v.prototype,"orientation",void 0);l([f()],v.prototype,"album",void 0);l([f()],v.prototype,"query",void 0);l([f()],v.prototype,"searchOpen",void 0);l([f()],v.prototype,"picked",void 0);l([f()],v.prototype,"sending",void 0);l([f()],v.prototype,"sendImage",void 0);l([f()],v.prototype,"sendLoaded",void 0);l([f()],v.prototype,"edge",void 0);l([f()],v.prototype,"viewport",void 0);l([k(".strip")],v.prototype,"stripEl",void 0);l([k(".sentinel")],v.prototype,"sentinel",void 0);l([k("af-field")],v.prototype,"field",void 0);l([k(".search-toggle")],v.prototype,"searchToggle",void 0);l([f()],v.prototype,"uploading",void 0);l([k("input[type=file]")],v.prototype,"fileInput",void 0);l([y({attribute:false})],v.prototype,"dropAt",void 0);l([y({attribute:false})],v.prototype,"dragHost",void 0);v=l([_("af-wall-picker")],v);var Ge=2500,P=class extends L{constructor(...e){super(...e),this.places=[],this.backgrounds=[],this.index=0,this.portrait=false,this.shown=0,this.aspect=16/9,this.store=new W(this),this.idleTimer=0,this.switching=false,this.onVisibility=()=>{document.visibilityState==="visible"&&this.isConnected&&this.holdWake()},this.wakeUi=()=>{this.classList.remove("idle"),window.clearTimeout(this.idleTimer),this.idleTimer=window.setTimeout(()=>this.classList.add("idle"),Ge)},this.onDown=t=>{this.wakeUi(),t.pointerType==="touch"&&(this.swipe={x:t.clientX,y:t.clientY})},this.onUp=t=>{const a=this.swipe;if(this.swipe=void 0,!a)return;const s=t.clientX-a.x;Math.abs(s)>60&&Math.abs(s)>Math.abs(t.clientY-a.y)*1.5&&this.go(s<0?1:-1)},this.onKey=t=>{if(!(t.metaKey||t.ctrlKey||t.altKey)){if(t.key==="ArrowRight")this.go(1);else if(t.key==="ArrowLeft")this.go(-1);else if(t.key==="Escape"||t.key==="f"||t.key==="F")b(this,"wall-present-exit");else return;t.preventDefault(),t.stopPropagation(),this.wakeUi()}}}static{this.styles=[D,T`:host{position: fixed;inset: 0;z-index: var(--af-z-present);display: block;background: var(--af-surface-present);color: var(--af-text-on-present);touch-action: pan-y;}:host(.idle){cursor: none;}.surface{position: absolute;inset: 0;padding: var(--af-space-4);padding-top: max(var(--af-space-4), var(--af-safe-top, 0px));}:host([portrait]) .surface{padding: 0;}af-wall-stage{width: 100%;height: 100%;--stage-radius: var(--af-radius-md);}af-wall-stage.bare{--stage-plain: var(--af-surface-present);--stage-floor-fill: transparent;--stage-floor-line: transparent;}:host([portrait]) af-wall-stage{--stage-radius: 0px;}.chrome{position: absolute;inset: 0;pointer-events: none;transition: opacity var(--af-dur-base) var(--af-ease-std);}:host(.idle) .chrome{opacity: 0;}.chrome > *{pointer-events: auto;}:host(.idle) .chrome > *{pointer-events: none;}.chip{position: absolute;left: var(--af-space-4);bottom: max(var(--af-space-4), var(--af-safe-bottom, 0px));display: flex;align-items: baseline;gap: var(--af-space-3);padding: var(--af-space-2) var(--af-space-3);border-radius: var(--af-radius-sm);background: var(--af-surface-present);font: var(--af-type-ui-strong);}.chip .count{font: var(--af-type-meta);color: var(--af-text-on-present-2);}.side{position: absolute;top: 50%;transform: translateY(-50%);}.side.prev{left: var(--af-space-3);}.side.next{right: var(--af-space-3);}.none{position: absolute;top: max(var(--af-space-8), var(--af-safe-top, 0px));left: var(--af-space-8);max-width: var(--af-statement-max);}.none h2{margin: 0 0 var(--af-space-2);font: var(--af-type-page);text-wrap: balance;}.none p{margin: 0;font: var(--af-type-body);color: var(--af-text-on-present-2);}:host([portrait]) .none{top: max(var(--af-space-12), var(--af-safe-top, 0px));left: var(--af-space-4);right: var(--af-space-4);}.exit{position: absolute;top: max(var(--af-space-3), var(--af-safe-top, 0px));right: var(--af-space-3);}`]}connectedCallback(){super.connectedCallback(),this.setAttribute("role","dialog"),this.setAttribute("aria-modal","true"),this.setAttribute("aria-label",i("wall.present")),this.tabIndex=-1,this.observer=new ResizeObserver(()=>this.measure()),this.observer.observe(this),this.addEventListener("pointermove",this.wakeUi),this.addEventListener("pointerdown",this.onDown),this.addEventListener("pointerup",this.onUp),window.addEventListener("keydown",this.onKey,true),document.addEventListener("visibilitychange",this.onVisibility),this.shown=this.index,this.wakeUi(),this.holdWake(),I(this,[{opacity:0},{opacity:1}],{duration:$.base,easing:E.out,fill:"backwards"}),queueMicrotask(()=>this.focus({preventScroll:true}))}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),window.clearTimeout(this.idleTimer),this.removeEventListener("pointermove",this.wakeUi),this.removeEventListener("pointerdown",this.onDown),this.removeEventListener("pointerup",this.onUp),window.removeEventListener("keydown",this.onKey,true),document.removeEventListener("visibilitychange",this.onVisibility),this.wake?.release().catch(()=>{}),this.wake=void 0}measure(){const e=this.clientWidth,t=this.clientHeight;!e||!t||(this.aspect=e/t,this.portrait=t>e)}async holdWake(){try{const e=navigator.wakeLock;this.wake=await e?.request("screen")}catch{}}async go(e){const t=this.places.length;if(t<2||this.switching)return;this.switching=true;const a=(this.shown+e+t)%t,s=this.stageEl;s&&!C()?(await I(s,[{opacity:1},{opacity:0}],{duration:$.fadeOut,easing:E.in}),this.shown=a,await this.updateComplete,await I(s,[{opacity:0},{opacity:1}],{duration:$.fast,easing:E.out})):this.shown=a,this.switching=false,b(this,"wall-present-change",{index:a})}noneLines(e){const t=this.store.value,a=e.placements.map(s=>t.frame(s.device_id)).filter(s=>!!s);return a.length===0||a.some(s=>s.status?.online!==false&&s.current_url)?null:a.map(s=>s.status?.online===false?i("wall.presentNoneOffline",{frame:s.info.name,time:me(s.status.observed_at)}):i("wall.presentNoneYet",{frame:s.info.name}))}render(){const e=this.places[this.shown]??this.places[0];if(!e)return r``;const t=this.noneLines(e),a=this.backgrounds.find(n=>n.id===e.background_id),s=this.places.length>1;return r`<div class="surface">
        <af-wall-stage
          fill
          .crop=${this.portrait&&!t}
          .aspect=${this.aspect}
          .labels=${false}
          .interactive=${false}
          background=${t?"":a?.url??""}
          place-name=${e.name}
          .placements=${e.placements}
          .wallMm=${B(e,a)}
          class=${t?"bare":""}
        ></af-wall-stage>
        ${t?r`<div class="none" role="status">
              <h2 data-headline>${i("wall.presentNone")}</h2>
              ${t.map(n=>r`<p>${n}</p>`)}
            </div>`:h}
      </div>
      <div class="chrome">
        <div class="chip">
          <span>${e.name}</span>${s?r`<span class="count">${i("wall.presentCount",{n:this.shown+1,total:this.places.length})}</span>`:h}
        </div>
        ${s?r`<af-icon-button class="side prev" tone="on-image" icon="previous" label=${i("wall.prevPlace")} @click=${()=>{this.go(-1)}}></af-icon-button>
              <af-icon-button class="side next" tone="on-image" icon="next" label=${i("wall.nextPlace")} @click=${()=>{this.go(1)}}></af-icon-button>`:h}
        <af-icon-button class="exit" tone="on-image" icon="fullscreen-exit" label=${i("wall.exitPresent")} shortcut="Esc" @click=${()=>b(this,"wall-present-exit")}></af-icon-button>
      </div>`}};l([y({attribute:false})],P.prototype,"places",void 0);l([y({attribute:false})],P.prototype,"backgrounds",void 0);l([y({type:Number})],P.prototype,"index",void 0);l([y({type:Boolean,reflect:true})],P.prototype,"portrait",void 0);l([f()],P.prototype,"shown",void 0);l([f()],P.prototype,"aspect",void 0);l([k("af-wall-stage")],P.prototype,"stageEl",void 0);P=l([_("af-wall-present")],P);var M=class extends L{constructor(...e){super(...e),this.open=false,this.heading="",this.items=[]}static{this.styles=[D,T`:host{display: contents;}.list{display: flex;flex-direction: column;padding: var(--af-space-1) var(--af-space-2) var(--af-space-2);}.destructive{color: var(--af-danger-text);}.rule{height: var(--af-line-w);margin: var(--af-space-1) var(--af-space-3);background: var(--af-line);}`]}render(){const e=[];let t=false;for(const a of this.items)a.destructive&&!t&&e.length&&(e.push(r`<div class="rule"></div>`),t=true),e.push(r`<af-list-item
        density="compact"
        ?disabled=${a.disabled}
        @af-activate=${()=>b(this,"af-action",{id:a.id})}
      >
        ${a.icon?r`<af-icon slot="leading" class=${a.destructive?"destructive":""} name=${a.icon}></af-icon>`:h}
        <span class=${a.destructive?"destructive":""}>${a.label}</span>
        ${a.note?r`<span slot="meta">${a.note}</span>`:h}
      </af-list-item>`);return r`<af-sheet heading=${this.heading} ?open=${this.open} @af-close=${()=>b(this,"af-close")}>
      <div class="list">${e}</div>
    </af-sheet>`}};l([y({type:Boolean,reflect:true})],M.prototype,"open",void 0);l([y()],M.prototype,"heading",void 0);l([y({attribute:false})],M.prototype,"items",void 0);M=l([_("af-m-actions")],M);function Ze(m,e,t){if(t<=0)return 0;const a=Math.abs(e)>.45,s=Math.abs(m)>t*.33;return!a&&!s||a&&Math.abs(m)<12?0:m<0?1:-1}function Je(m,e,t){return m>0&&!e||m<0&&!t?m*.3:m}function et(m,e,t){return Math.min(t-1,Math.max(0,m+e))}var tt=class{constructor(m=50){this.limit=m,this.past=[],this.future=[]}get canUndo(){return this.past.length>0}get canRedo(){return this.future.length>0}record(m){this.past.push(m),this.past.length>this.limit&&this.past.shift(),this.future=[]}undo(m){const e=this.past.pop();if(e!==void 0)return this.future.push(m),e}redo(m){const e=this.future.pop();if(e!==void 0)return this.past.push(m),e}clear(){this.past=[],this.future=[]}},j="af-chrome-hide",at=600,le=.5,ce=20,it=800,u=class extends L{constructor(...e){super(...e),this.basePath="",this.shownPlace="",this.selectedId="",this.editing=false,this.draft=[],this.draftMm=null,this.scaleOpen=false,this.save="idle",this.saveReason="",this.canUndo=false,this.canRedo=false,this.backgroundOpen=false,this.photoFailed="",this.newPlaceOpen=false,this.renameOpen=false,this.orderOpen=false,this.deleteOpen=false,this.pickerOpen=false,this.pickerMounted=false,this.presenting=false,this.dropTarget="",this.carrying=false,this.sheetAside=false,this.nameDraft="",this.backgroundDraft="",this.busy=false,this.moreOpen=false,this.frameMenuFor="",this.dockReserve={h:0},this.editAspect=0,this.store=new W(this),this.size=new de(this),this.history=new tt(50),this.committed=[],this.saveTimer=0,this.dirty=false,this.saveChain=Promise.resolve(),this.lastCoalesce={key:"",at:0},this.skipFade=false,this.observedTray=null,this.dockLift="",this.liftedDock=null,this.toolbarSent="",this.suppressClick=false,this.fullscreenEntered=false,this.activity=new Ie(this,{activate:()=>{window.addEventListener("keydown",this.onKey),document.addEventListener("fullscreenchange",this.onFullscreen),this.syncDockLift()},deactivate:()=>{window.removeEventListener("keydown",this.onKey),document.removeEventListener("fullscreenchange",this.onFullscreen),this.editing&&this.exitEdit(),this.presenting&&this.exitPresent(),this.selectedId="",this.pickerEl?.closeSearch(),this.setDockLift("")}}),this.switching=false,this.pendingSlide=null,this.heldRow=null,this.ghost=null,this.onShortcut=t=>{this.presenting||(t.detail==="e"&&this.isAdmin&&this.place?this.editing?this.exitEdit():this.enterEdit():t.detail==="f"&&this.places.length?this.present():t.detail==="/"&&!this.editing&&this.pickerEl?.focusSearch())},this.onKey=t=>{if(!(this.presenting||!this.activity.interactive)&&!t.composedPath().some(a=>a instanceof HTMLElement&&(a.isContentEditable||["INPUT","TEXTAREA","SELECT"].includes(a.tagName)))){if(this.editing&&(t.metaKey||t.ctrlKey)&&t.key.toLowerCase()==="z"){t.preventDefault(),t.shiftKey?this.redo():this.undo();return}t.key==="Escape"&&!t.defaultPrevented&&this.selectedId&&!this.anyDialogOpen()&&(this.selectedId="")}},this.onSelect=t=>{if(this.suppressClick)return;const a=t.detail;this.selectedId=a},this.onChange=t=>{const{placements:a,commit:s,coalesce:n}=t.detail;this.draft=a,this.followScale(),s&&this.commit(n)},this.undo=()=>{const t=this.history.undo(this.snapshot(this.draft));t&&(this.restore(t),this.lastCoalesce={key:"",at:0})},this.redo=()=>{const t=this.history.redo(this.snapshot(this.draft));t&&this.restore(t)},this.retrySave=()=>{this.dirty=true,this.flush()},this.onAction=t=>{const{action:a,id:s}=t.detail;if(a==="pick"){this.selectedId=s,this.narrow?this.pickerOpen=true:this.updateComplete.then(()=>this.pickerEl?.focusSearch());return}if(a==="details"){this.navigate(`${this.basePath}/frames/${encodeURIComponent(s)}`);return}if(!this.isAdmin)return;if(a==="move"){this.enterEdit().then(()=>this.selectedId=s);return}const n=!this.editing;n&&this.beginDraft(this.shownPlace);const o=this.draft.find(c=>c.device_id===s),d=this.store.value.frame(s);if(!o||!d)return;const p=d.info.mounting;if(a==="rotate"){const c=Se(p),w=this.draft.filter(g=>g.device_id!==s).map(g=>te(g,this.shapeById(g.device_id)??Y));this.draft=this.draft.map(g=>g.device_id===s?Oe(g,A(d.info),A(d.info,c),w,this.background().areas):g),this.commit(),this.hintNoRoom([s],g=>g===s?A(d.info,c):this.shapeById(g)),this.setMounting(s,c)}else if(a==="slot"){const c=ee(this.background().slots,this.draft.filter(w=>w.device_id!==s),this.background().objects);this.draft=this.draft.map(w=>w.device_id===s?Z(w,c,this.draft,this.shapeById,this.currentMm(),this.background().areas):w),this.commit(),this.hintNoRoom([s])}else{const c=this.shownPlace;this.draft=this.draft.filter(w=>w.device_id!==s),this.selectedId="",this.commit(),this.store.value.toast(i("wall.removed",{frame:d.info.name,place:this.place?.name??""}),{action:{label:i("action.undo"),run:()=>{this.restoreRemoved(c,o)}}})}n&&this.flush()},this.shapeById=t=>{const a=this.store.value.frame(t)?.info;return a?A(a):void 0},this.onMore=t=>{const a=this.place;if(a)switch(t.detail.id){case"rename":this.nameDraft=a.name,this.renameOpen=true;break;case"background":this.backgroundOpen=true;break;case"photo-upload":this.photosEl?.pick();break;case"photo-edit":this.photosEl?.edit(a.background_id);break;case"order":this.orderOpen=true;break;case"delete":this.deleteOpen=true}},this.onFullscreen=()=>{this.presenting&&this.fullscreenEntered&&!document.fullscreenElement&&(this.fullscreenEntered=false,this.presenting=false)},this.onDrag=t=>{const a=t.detail,s=this.stageEl,n=t.currentTarget??this.pickerEl,o=n?.getAttribute("layout")==="grid";if(this.carrying=(a.phase==="move"||a.phase==="start")&&!this.editing,o&&(this.sheetAside=this.carrying||a.phase==="drop"&&!this.editing),!(!s||this.editing))if(this.carrying)this.dropTarget=this.frameUnder(a.x,a.y)?.id??"";else{const d=a.phase==="drop"?this.frameUnder(a.x,a.y)?.id??null:null;if(this.dropTarget="",!n)return;if(!d){o&&(this.sheetAside=false);return}n.send(a.imageId,d).then(p=>{!p&&o&&(this.sheetAside=false)})}},this.dropHit=(t,a)=>{if(!this.stageEl||this.editing||this.presenting)return null;const s=this.frameUnder(t,a);if(!s?.id)return null;const{id:n,shape:o}=s,d=this.store.value;return{id:n,accepts:true,shape:o,land:o,reason:d.frame(n)?.status?.online===false?i("targets.noteOffline",{name:d.frameName(n)}):void 0}},this.onSwipeDown=t=>{!this.narrow||this.editing||t.pointerType!=="touch"||this.places.length<2||(this.swipe={x:t.clientX,y:t.clientY,dx:0,v:0,lastX:t.clientX,lastT:t.timeStamp,active:false})},this.onSwipeMove=t=>{const a=this.swipe,s=this.swapEl;if(!a||!s)return;const n=t.clientX-a.x;if(!a.active){if(Math.abs(t.clientY-a.y)>10&&Math.abs(t.clientY-a.y)>Math.abs(n)){this.swipe=void 0;return}if(Math.abs(n)<8)return;a.active=true,t.currentTarget.setPointerCapture(t.pointerId)}a.v=(t.clientX-a.lastX)/Math.max(1,t.timeStamp-a.lastT),a.lastX=t.clientX,a.lastT=t.timeStamp;const o=this.places.findIndex(d=>d.id===this.shownPlace);a.dx=Je(n,o>0,o<this.places.length-1),s.style.transform=`translateX(${a.dx}px)`},this.onSwipeEnd=async t=>{const a=this.swipe,s=this.swapEl;if(this.swipe=void 0,!a||!s||!a.active)return;t.currentTarget.releasePointerCapture?.(t.pointerId),this.suppressClick=true,window.setTimeout(()=>this.suppressClick=false,0);const n=s.clientWidth||1,o=this.places.findIndex(w=>w.id===this.shownPlace),d=Ze(a.dx,a.v,n),p=this.places[et(o,d,this.places.length)],c=C();p&&d!==0&&p.id!==this.shownPlace?(this.pendingSlide={dir:d===1?1:-1,dx:a.dx},this.goToPlace(p.id),await this.showPlace(p.id)):(c||await I(s,[{transform:`translateX(${a.dx}px)`},{transform:"none"}],{duration:$.base,easing:E.out}),s.style.transform="")}}static{this.styles=[D,ze,Ke,je]}connectedCallback(){super.connectedCallback(),this.addEventListener("af-shortcut",this.onShortcut);const e=ie(this);e&&(this.mainObserver=new ResizeObserver(()=>this.fit(e)),this.mainObserver.observe(e),this.fit(e));const t=q(this,"af-dock");t&&(this.dockObserver=new ResizeObserver(()=>this.measureDock()),this.dockObserver.observe(t))}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("af-shortcut",this.onShortcut),this.mainObserver?.disconnect(),this.dockObserver?.disconnect(),this.trayObserver?.disconnect(),this.observedTray=null,this.setDockLift(""),window.clearTimeout(this.saveTimer),this.editing&&(this.flush(),b(this,j,false)),document.fullscreenElement&&this.fullscreenEntered&&document.exitFullscreen().catch(()=>{})}fit(e){const t=getComputedStyle(e),a=Number.parseFloat(t.paddingTop)||0;if(this.size.value==="narrow"){this.style.height="";const s=this.getBoundingClientRect().top-e.getBoundingClientRect().top+e.scrollTop,n=e.clientHeight-s-(Number.parseFloat(t.paddingBottom)||0);this.style.setProperty("--_fill",`${Math.max(0,Math.floor(n))}px`);const o=this.editing?this.renderRoot.querySelector(".stage-area"):null,d=o&&o.clientHeight>0?Math.round(o.clientWidth/o.clientHeight*1e3)/1e3:0;d!==this.editAspect&&(this.editAspect=d);return}this.style.removeProperty("--_fill"),this.style.height=`${Math.max(0,Math.floor(e.clientHeight-a))}px`}measureDock(){const e=q(this,"af-dock")?.shadowRoot?.querySelector(".summary");let t=0;if(e&&!this.narrow){const a=e.getBoundingClientRect();a.width>0&&(t=Math.ceil(a.height)+24+16)}t!==this.dockReserve.h&&(this.dockReserve={h:t})}syncDockLift(){const e=!this.narrow&&!this.editing&&!this.presenting&&this.activity.interactive?this.pickerEl??this.placeBar:null;this.watchTray(this.pickerEl??this.placeBar??null);const t=e?.offsetHeight??0;this.setDockLift(t>0?`${t-24+16}px`:"")}watchTray(e){e!==this.observedTray&&(this.observedTray=e,this.trayObserver??=new ResizeObserver(()=>this.syncDockLift()),this.trayObserver.disconnect(),e&&this.trayObserver.observe(e))}setDockLift(e){e!==this.dockLift&&(this.dockLift=e,e?(this.liftedDock=q(this,"af-dock"),this.liftedDock?.style.setProperty("--af-selbar-lift",e)):(this.liftedDock?.style.removeProperty("--af-selbar-lift"),this.liftedDock=null))}shouldUpdate(e){const t=this.activity.phase;return e.size>0||t!=="outgoing"&&t!=="hidden"}willUpdate(e){(e.has("pickerOpen")&&this.pickerOpen||e.has("selectedId")&&this.selectedId)&&!this.carrying&&(this.sheetAside=false);const t=X(this.store.value.state.places,this.route?.params[0]);this.shownPlace||(this.shownPlace=t),this.setAttribute("size",this.size.value),this.pickerOpen&&(this.pickerMounted=true)}updated(){const e=ie(this);e&&this.activity.renders&&this.fit(e),this.measureDock(),this.syncDockLift(),this.sendToolbar();const t=X(this.store.value.state.places,this.route?.params[0]);t!==this.shownPlace&&this.showPlace(t),this.narrow&&this.activity.renders&&this.preloadBackgrounds()}preloadBackgrounds(){const e=this.store.value,t=this.places,a=t.map(s=>e.background(s.background_id)?.url??"");Me(a,Math.max(0,t.findIndex(s=>s.id===this.shownPlace)))}async showPlace(e){if(!(this.shownPlace===e||this.switching)){this.switching=true;try{await this.switchPlace(e)}finally{this.switching=false}}}async switchPlace(e){this.editing&&await this.flush();const t=()=>{this.shownPlace=e,this.selectedId="",this.pickerEl?.closeSearch(),this.editing&&this.beginDraft(e)},a=this.swapEl,s=this.pendingSlide;if(this.pendingSlide=null,a&&this.narrow&&!this.skipFade&&!this.editing&&!C()){const c=this.places.findIndex(g=>g.id===this.shownPlace),w=this.places.findIndex(g=>g.id===e);await this.slidePlace(a,t,s?{...s,swiped:true}:{dir:w<c?-1:1,dx:0,swiped:false});return}if(!a||this.skipFade||this.narrow){this.skipFade=false,a?.style.removeProperty("transform"),t();return}const n=this.background();this.ghost={placements:this.placements,slots:n.slots,areas:n.areas,url:n.url,name:this.place?.name??"",wallMm:this.stageWallMm()},await this.updateComplete;const o=this.renderRoot.querySelector("af-wall-stage.ghost");await o?.updateComplete,t(),await this.updateComplete;const d=this.stageEl;await d?.updateComplete;const p=d?.shadowRoot?.querySelector(".bg.current img, .bg img");await Promise.race([p?.decode?.().catch(()=>{}),new Promise(c=>setTimeout(c,$.hold))]),await(o?U(o,[{opacity:1},{opacity:0}],{duration:$.nav,easing:E.out,fill:"forwards"}):null)?.finished.catch(()=>{}),this.ghost=null}async slidePlace(e,t,{dir:a,dx:s,swiped:n}){const o=this.background(),d=e.clientWidth||1,p=-a*d,c=this.stageEl;c?.style.setProperty("transform",`translateX(${s-p}px)`),this.heldRow=this.placeFrames();const w=this.crossFadeRow();this.ghost={placements:this.placements,slots:o.slots,areas:o.areas,url:o.url,name:this.place?.name??"",wallMm:this.stageWallMm()},t(),await this.updateComplete;const g=this.renderRoot.querySelector("af-wall-stage.ghost");await Promise.all([g?.updateComplete,c?.updateComplete]);const F=c?.shadowRoot?.querySelector(".bg.current img");await Promise.race([F?.decode?.().catch(()=>{}),new Promise(fe=>setTimeout(fe,$.hold))]),e.style.removeProperty("transform");const V={duration:n?$.slow:$.base,easing:E.out,fill:"backwards"};g&&(g.style.transform=`translateX(${p}px)`);const pe=[g?I(g,[{transform:`translateX(${s}px)`},{transform:`translateX(${p}px)`}],V):null,c?I(c,[{transform:`translateX(${s-p}px)`},{transform:"none"}],V):null];c?.style.removeProperty("transform"),await Promise.all([...pe,w]),this.ghost=null}async crossFadeRow(){const e=()=>this.renderRoot.querySelector("section.frames-here"),t=e();t&&(t.style.minHeight=`${t.offsetHeight}px`,t.inert=true);const a=t?U(t,[{opacity:1},{opacity:0}],{duration:$.fadeOut,easing:E.in,fill:"forwards"}):null;await a?.finished.catch(()=>{}),this.heldRow=null,await this.updateComplete;const s=e(),n=s?.querySelector(".row");n&&(n.scrollLeft=0);const o=s?U(s,[{opacity:0},{opacity:1}],{duration:$.fast,easing:E.out}):null;a?.cancel(),await o?.finished.catch(()=>{}),(s??t)?.style.removeProperty("min-height")}stageWallMm(){return this.editing?null:this.placeMm()}placeMm(){const e=this.place;return e?B(e,this.store.value.background(e.background_id)):null}currentMm(){return this.editing?this.draftMm??z(this.draft,this.shapeById):this.placeMm()}get places(){return We(this.store.value.state.places)}get place(){return this.places.find(e=>e.id===this.shownPlace)}get isAdmin(){return this.store.value.state.isAdmin}get narrow(){return this.size.value==="narrow"}get placements(){return this.editing?this.draft:this.place?.placements??[]}placeFrames(){const e=this.store.value;return[...this.placements].sort((t,a)=>t.x-a.x||t.y-a.y).map(t=>e.frame(t.device_id)).filter(t=>!!t)}background(){const e=this.place?this.store.value.background(this.place.background_id):void 0;return{url:e?.url??"",slots:e?.default_slots??[],objects:(e&&Ee[e.id])??[],areas:e?.free_areas??[]}}target(){if(this.selectedId)return this.selectedId;const e=this.place?this.placeFrames():this.store.value.state.frames;return e.length===1?e[0]?.info.device_id??"":""}targetOrientation(){const e=this.target(),t=this.store.value.frame(e);return t?G(t.info.mounting):"portrait"}navigate(e){b(this,"af-navigate",e)}anyDialogOpen(){return this.backgroundOpen||this.newPlaceOpen||this.renameOpen||this.orderOpen||this.deleteOpen||this.pickerOpen}selectFromRow(e){this.selectedId=this.selectedId===e?"":e}beginDraft(e){const t=this.places.find(n=>n.id===e),a=t?B(t,this.store.value.background(t.background_id)):null,s=t?this.store.value.background(t.background_id):void 0;this.draft=J(structuredClone(t?.placements??[]),this.shapeById,a,false,s?.free_areas??[]),this.draftMm=a??z(this.draft,this.shapeById),this.scaleOpen=false,this.committed=this.draft,this.history.clear(),this.syncHistory(),this.save="idle",this.dirty=false}syncHistory(){this.canUndo=this.history.canUndo,this.canRedo=this.history.canRedo}async enterEdit(){!this.isAdmin||!this.place||this.editing||(this.selectedId="",this.beginDraft(this.shownPlace),this.pickerEl?.finishDrag(),this.editing=true,b(this,j,true),await this.updateComplete,this.stageEl?.focusFrame())}async exitEdit(){this.editing&&(await this.flush(),this.editing=false,this.selectedId="",b(this,j,false))}commit(e){const t=Date.now(),a=!!e&&e===this.lastCoalesce.key&&t-this.lastCoalesce.at<it;this.lastCoalesce={key:e??"",at:t},a||this.history.record(this.snapshot(this.committed)),this.committed=this.draft,this.syncHistory(),this.scheduleSave()}snapshot(e){const t={};for(const a of e){const s=this.store.value.frame(a.device_id);s&&(t[a.device_id]=s.info.mounting)}return{placements:e,mountings:t}}restore(e){this.draft=e.placements,this.committed=e.placements,this.followScale();for(const[t,a]of Object.entries(e.mountings))this.store.value.frame(t)?.info.mounting!==a&&this.setMounting(t,a);this.syncHistory(),this.scheduleSave()}async setMounting(e,t){try{await this.store.value.actions.updateFrame(e,{mounting:t})}catch(a){this.store.value.toast(i("wall.saveError",{reason:x(a)}),{tone:"red"})}}scheduleSave(){this.dirty=true,this.save="saving",window.clearTimeout(this.saveTimer),this.saveTimer=window.setTimeout(()=>{this.flush()},at)}flush(){return window.clearTimeout(this.saveTimer),this.saveChain=this.saveChain.then(async()=>{if(!this.dirty||!this.place)return;this.dirty=false;const e=this.shownPlace;this.save="saving";try{await this.store.value.actions.setPlacements(e,this.draft,this.draftMm??void 0),this.dirty||(this.save="saved")}catch(t){this.dirty=true,this.save="error",this.saveReason=x(t)}}),this.saveChain}followScale(){const e=z(this.draft,this.shapeById);e&&(!this.draftMm||Math.abs(e/this.draftMm-1)>=.005)&&(this.draftMm=e)}setWallWidth(e){if(!Number.isFinite(e)||e<=0)return;const t=Math.round(Math.min(ce,Math.max(le,e))*10)*100;t!==this.draftMm&&(this.draftMm=t,this.draft=J(this.draft,this.shapeById,t,true,this.background().areas),this.commit("scale"),this.hintNoRoom(this.draft.map(a=>a.device_id)))}async restoreRemoved(e,t){if(this.editing&&this.shownPlace===e){if(this.draft.some(s=>s.device_id===t.device_id))return;this.draft=[...this.draft,t],this.commit();return}const a=this.places.find(s=>s.id===e);if(!(!a||a.placements.some(s=>s.device_id===t.device_id)))try{await this.store.value.actions.setPlacements(e,[...a.placements,t],B(a,this.store.value.background(a.background_id))??void 0)}catch(s){this.store.value.toast(i("wall.saveError",{reason:x(s)}),{tone:"red"})}}hintNoRoom(e,t=this.shapeById){const a=o=>te(o,t(o.device_id)??Y),s=e.find(o=>{const d=this.draft.find(p=>p.device_id===o);return d&&!Pe(a(d),this.background().areas,this.draft.filter(p=>p!==d).map(a))}),n=s?this.store.value.frame(s)?.info.name:void 0;n&&this.store.value.toast(i("wall.noRoom",{frame:n}))}addFrame(e){if(!this.store.value.frame(e)||this.draft.some(s=>s.device_id===e))return;const t=ee(this.background().slots,this.draft,this.background().objects),a=Z({device_id:e,x:t.x,y:t.y,width:t.width,rotation:0},t,this.draft,this.shapeById,this.currentMm(),this.background().areas);this.draft=[...this.draft,a],this.commit(),this.hintNoRoom([e]),this.selectedId=e}addItems(){const e=this.store.value,{unplaced:t,others:a}=qe(e.state.frames,e.state.places,this.shownPlace),s=[...t,...a].filter(n=>!this.draft.some(o=>o.device_id===n.info.device_id)).map(n=>({id:n.info.device_id,label:n.info.name}));return s.length?s:[{id:"",label:i("wall.addFrameNone"),disabled:true}]}goToPlace(e){this.navigate(`${this.basePath}/wall/${encodeURIComponent(e)}`)}async submitRename(){const e=this.place,t=this.nameDraft.trim();if(!(!e||!t||H(t,this.places,e.id))){if(ae(e,t)){this.renameOpen=false;return}this.busy=true;try{await this.store.value.actions.updatePlace(e.id,{name:t}),this.renameOpen=false}catch(a){this.store.value.toast(i("wall.placeError",{reason:x(a)}),{tone:"red"})}finally{this.busy=false}}}async submitNewPlace(){const e=this.nameDraft.trim();if(!e||H(e,this.places))return;const t=(this.backgroundDraft==="plain"||this.store.value.background(this.backgroundDraft)?this.backgroundDraft:"")||this.store.value.state.backgrounds[0]?.id;if(t){this.busy=true;try{const a=await this.store.value.actions.createPlace(e,t);this.newPlaceOpen=false,this.goToPlace(a.id),this.isAdmin&&(this.skipFade=true,await this.updateComplete,await this.enterEdit())}catch(a){this.store.value.toast(i("wall.placeError",{reason:x(a)}),{tone:"red"})}finally{this.busy=false}}}async chooseBackground(e){const t=this.place;if(!t||e===t.background_id){this.backgroundOpen=false;return}this.backgroundOpen=false;try{await this.store.value.actions.updatePlace(t.id,{background_id:e})}catch(a){this.store.value.toast(i("wall.placeError",{reason:x(a)}),{tone:"red"})}}async movePlace(e,t){this.busy=true;try{for(const a of Ue(this.places,e,t))await this.store.value.actions.updatePlace(a.id,{order:a.order})}catch(a){this.store.value.toast(i("wall.placeError",{reason:x(a)}),{tone:"red"})}finally{this.busy=false}}async deletePlace(){const e=this.place;if(e){this.busy=true;try{this.editing&&(this.dirty=false,await this.exitEdit());const t=this.places.find(a=>a.id!==e.id)?.id;await this.store.value.actions.deletePlace(e.id),this.deleteOpen=false,this.skipFade=true,this.navigate(t?`${this.basePath}/wall/${encodeURIComponent(t)}`:`${this.basePath}/wall`)}catch(t){this.store.value.toast(i("wall.placeError",{reason:x(t)}),{tone:"red"})}finally{this.busy=false}}}ownPhoto(){const e=this.place?this.store.value.background(this.place.background_id):void 0;return!!e&&!e.shipped}moreItems(){const e=S(this.place);return[...e?[]:[{id:"rename",label:i("wall.rename")}],{id:"background",label:i("wall.changeBackground")},...this.ownPhoto()?[{id:"photo-edit",label:i("wall.photo.menuEdit")}]:[],{id:"photo-upload",label:i("wall.photo.menuUpload")},...this.places.length>1?[{id:"order",label:i("wall.reorder")}]:[],...e?[]:[{id:"delete",label:i("wall.delete"),destructive:true}]]}toolbarSpec(){if(!this.narrow||this.presenting)return null;const e=[],t=!!this.place;return this.isAdmin&&t&&e.push({id:"edit",icon:"edit",label:i("wall.edit"),pressed:this.editing,onSelect:()=>{this.editing?this.exitEdit():this.enterEdit()}}),this.places.length&&!this.editing&&e.push({id:"present",icon:"fullscreen",label:i("wall.present"),onSelect:()=>{this.present()}}),this.isAdmin&&t&&!this.editing&&e.push({id:"more",icon:"more",label:i("wall.more"),onSelect:()=>this.moreOpen=true}),{actions:e}}sendToolbar(){const e=this.toolbarSpec(),t=Xe(e);t!==this.toolbarSent&&(this.toolbarSent=t,b(this,He,e))}moreActions(){const e={rename:"pencil",background:"camera","photo-edit":"crop","photo-upload":"upload",order:"menu",delete:"trash"};return this.moreItems().map(t=>({id:t.id,label:t.label,icon:e[t.id],destructive:t.destructive}))}frameActions(){return(this.stageEl?.frameMenu()??[]).map(e=>({id:e.id,label:e.label,icon:e.icon,destructive:e.destructive}))}async present(){this.selectedId="",this.presenting=true,await this.updateComplete;const e=this.renderRoot.querySelector("af-wall-present");try{await e?.requestFullscreen?.(),this.fullscreenEntered=!!document.fullscreenElement}catch{}}async exitPresent(){const e=this.renderRoot.querySelector("af-wall-present");e&&!C()&&await I(e,[{opacity:1},{opacity:0}],{duration:$.exit,easing:E.in}),this.presenting=false,document.fullscreenElement&&this.fullscreenEntered&&await document.exitFullscreen().catch(()=>{}),this.fullscreenEntered=false}frameUnder(e,t){const a=this.stageEl,s=a?.frameAt(e,t);if(a&&s)return{id:s,shape:a.pictureRect(s)};if(!this.narrow)return null;for(const n of this.renderRoot.querySelectorAll(".frames-here .card[data-id]")){const o=n.getBoundingClientRect();if(e>=o.left&&e<=o.right&&t>=o.top&&t<=o.bottom)return{id:n.dataset.id??"",shape:Fe(n.querySelector("af-frame"))}}return null}renderSave(){if(this.save==="idle")return h;const e=this.save==="saving"?i("wall.saving"):this.save==="error"?i("wall.saveFailed"):i("wall.saved");return r`<span class="save ${this.save}" role="status" title=${this.save==="error"?i("wall.saveError",{reason:this.saveReason}):h} aria-live="polite">
      <span class="swatch" aria-hidden="true"></span>${e}
      ${this.save==="error"?r`<af-button variant="link" size="sm" @click=${this.retrySave}>${i("wall.saveRetry")}</af-button>`:h}
    </span>`}renderAdd(){if(S(this.place))return h;const e=this.size.value!=="wide";return r`<af-menu .items=${this.addItems()} label=${i("wall.addFrame")} @af-select=${t=>t.detail.id&&this.addFrame(t.detail.id)}>
      ${e?r`<af-icon-button class="add-trigger" slot="trigger" icon="plus" label=${i("wall.addFrame")}></af-icon-button>`:r`<af-button class="add-trigger" slot="trigger" variant="quiet" icon="plus">${i("wall.addFrame")}</af-button>`}
    </af-menu>`}renderHint(e){const t=i("wall.hint");return r`<p class="hint ${e}" role="note" title=${t}>${t.split(/(?<=\.)\s+/).map(a=>r`<span>${a}</span>`)}</p>`}renderScale(){const e=this.currentMm();if(!this.isAdmin||!this.place||!e)return h;const t=Math.round(e/100)/10;if(this.store.value.background(this.place.background_id)?.width_mm&&!this.scaleOpen){const a=i("wall.scaleAbout",{m:ue(t,{minimumFractionDigits:1,maximumFractionDigits:1})});return r`<div class="scale"><af-button variant="quiet" size="sm" title=${i("wall.scale")} @click=${()=>this.scaleOpen=true}>${a}</af-button></div>`}return r`<div class="scale">
      <span class="scale-label">${i("wall.scale")}</span>
      <af-field
        variant="value"
        chars="4"
        type="decimal"
        stepper
        unit="m"
        aria-name=${i("wall.scale")}
        .min=${le}
        .max=${ce}
        .step=${.1}
        .value=${String(t)}
        @af-input=${a=>this.setWallWidth(Number(a.detail))}
      ></af-field>
    </div>`}renderEditTools(){const e=this.size.value!=="wide";return r`<div class="edit-tools">
      ${this.renderScale()}
      <af-tool-group label=${i("wall.edit")}>
        ${this.renderAdd()}
        ${e?r`<af-icon-button icon="camera" label=${i("wall.background")} @click=${()=>this.backgroundOpen=true}></af-icon-button>`:r`<af-button variant="quiet" @click=${()=>this.backgroundOpen=true}>${i("wall.background")}</af-button>`}
      </af-tool-group>
      <af-tool-group label=${i("wall.history")}>
        <af-icon-button icon="undo" label=${i("wall.undo")} shortcut="⌘Z" ?disabled=${!this.canUndo} @click=${this.undo}></af-icon-button>
        <af-icon-button class="redo" icon="redo" label=${i("wall.redo")} shortcut="⇧⌘Z" ?disabled=${!this.canRedo} @click=${this.redo}></af-icon-button>
      </af-tool-group>
      ${this.renderSave()}
      <af-help topic="help.wall.edit" about=${i("wall.edit")}></af-help>
      <af-button @click=${()=>{this.exitEdit()}}>${i("wall.done")}</af-button>
    </div>`}renderTools(){const e=!!this.place;return!this.places.length&&!(this.isAdmin&&e)?r`<div class="tools"></div>`:r`<div class="tools"><af-tool-group label=${i("wall.tools")}>
      ${this.isAdmin&&e?r`<af-icon-button toggle icon="edit" ?pressed=${this.editing} label=${i("wall.edit")} shortcut="E" @click=${()=>{this.editing?this.exitEdit():this.enterEdit()}}></af-icon-button>`:h}
      ${this.places.length?r`<af-icon-button icon="fullscreen" label=${i("wall.present")} shortcut="F" @click=${()=>{this.present()}}></af-icon-button>`:h}
      ${this.isAdmin&&e?r`<af-menu .items=${this.moreItems()} label=${i("wall.more")} @af-select=${this.onMore}>
            <af-icon-button slot="trigger" icon="more" label=${i("wall.more")}></af-icon-button>
          </af-menu>`:h}
    </af-tool-group></div>`}renderBar(){const e=this.store.value,t=o=>({id:o.id,label:o.name,count:o.placements.filter(d=>e.frame(d.device_id)).length}),a=this.places.map(t),s=X(e.state.places,this.route?.params[0]),n=this.isAdmin&&(!this.editing||this.narrow);return r`<div class="bar ${this.editing&&!this.narrow?"editing":""}">
      <div class="places">
        ${a.length?r`<af-wall-tabs label=${i("wall.places")} .tabs=${a} value=${s} @af-change=${o=>this.goToPlace(o.detail)}>
              ${n&&!this.narrow?this.renderAddPlace():h}
            </af-wall-tabs>${n&&this.narrow?this.renderAddPlace():h}`:this.isAdmin?this.renderAddPlace():h}
        ${this.editing?h:r`<af-help topic="help.wall.places" about=${i("wall.places")}></af-help>`}
      </div>
      ${this.narrow?h:this.editing?this.renderEditTools():this.renderTools()}
    </div>`}renderAddPlace(){return this.narrow?r`<span class="add-place pinned"><af-icon-button icon="plus" label=${i("wall.newPlace")} @click=${()=>{this.openNewPlace()}}></af-icon-button></span>`:r`<af-button class="add-place" variant="quiet" size="sm" icon="plus" @click=${()=>{this.openNewPlace()}}>${i("wall.addPlace")}</af-button>`}renderAreaChoices(){const e=ge(this.store.value.state.home,this.places);if(!e.length)return h;const t=e.length>1||!!e[0]?.floor,a=this.nameDraft.trim().toLocaleLowerCase();return r`<div class="areas-group" role="group" aria-labelledby="areas-label">
      <span class="group-hint" id="areas-label">${i("wall.areasLabel")}</span>
      ${e.map(s=>r`${t?r`<span class="floor">${s.floor?.name??i("wall.areasOther")}</span>`:h}
          <div class="areas">
            ${s.areas.map(n=>{const o=n.name.trim().toLocaleLowerCase()===a;return r`<af-button size="sm" icon=${o?"check":"plus-small"} toggle ?pressed=${o} @click=${()=>this.nameDraft=n.name}>${n.name}</af-button>`})}
          </div>`)}
    </div>`}async openNewPlace(){this.editing&&await this.exitEdit(),this.nameDraft="",this.backgroundDraft=this.store.value.state.backgrounds[0]?.id??"",this.newPlaceOpen=true}pickFromRow(e){this.selectedId||(this.selectedId=e[0]?.info.device_id??""),this.pickerOpen=true}renderRow(e,t){return r`<section class="frames-here ${t?"plain-wall":""}" aria-labelledby="row-head" ?inert=${!t&&!!this.heldRow}>
      <div class="row-head">
        <h2 id="row-head">${i(t?"wall.framesAll":"wall.framesHere")} <af-help topic="help.wall.send"></af-help></h2>
        <af-button size="sm" icon="library" @click=${()=>this.pickFromRow(e)}>${i("wall.pickTitle")}</af-button>
      </div>
      <div class="row">
        ${be(e,a=>a.info.device_id,a=>r`<af-thumb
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
    </section>`}renderCardFrame(e){const t=this.store.value,a=t.activeDelivery(e.info.device_id),s=e.status?.online,n=e.status?s===false?"offline":e.current_url?"idle":"empty":"loading";return r`<af-frame
      shadow
      ?selected=${this.selectedId===e.info.device_id}
      orientation=${G(e.info.mounting)}
      .scale=${Te(R(e.info),Q.frameMini,$e(t.state.frames))}
      gen=${R(e.info).gen}
      size=${R(e.info).size}
      color=${R(e.info).color}
      src=${e.current_url??""}
      avg-color=${e.avg_color??""}
      alt=${e.current_title??""}
      .mat=${e.info.mat_percent}
      state=${n}
      hairline=${a?"var(--af-text-2)":""}
      .arrival=${ye(t.lastDelivery(e.info.device_id),e.confirm_stats,Date.now())}
    ></af-frame>`}renderEmpty(){return this.store.value.state.frames.length===0?r`<div class="empty-wrap wide"><af-empty headline=${i("term.noFrames")} text=${i("wall.noFramesText")}>
        <!-- the buttons go straight into af-empty's actions row: on a phone af-empty stacks them full width like every page empty -->
        ${this.isAdmin?r`<af-button variant="primary" trailing-icon="external" href="/config/integrations/integration/artframe_studio">${i("wall.checkIntegration")}</af-button>`:h}
        ${this.isAdmin?r`<af-help slot="help" text topic="help.setup.noFrames">${i("wall.setupHelp")}</af-help>`:r`<af-help slot="help" text topic="help.wall"></af-help>`}
      </af-empty></div>`:r`<af-wall-first></af-wall-first>`}renderStage(e){const t=this.place,a=this.background(),s=this.narrow;return r`${a.url&&a.url===this.photoFailed?this.renderPhotoMissing():h}<div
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
        .removable=${!S(t)}
        selected=${this.selectedId}
        drop-target=${this.dropTarget}
        .carrying=${this.carrying}
        background=${a.url}
        place-name=${t?.name??""}
        @wall-photo-failed=${n=>this.photoFailed=n.detail}
        @wall-select=${this.onSelect}
        @wall-change=${this.onChange}
        @wall-action=${this.onAction}
        @wall-menu=${n=>this.frameMenuFor=n.detail}
      ></af-wall-stage>
      ${this.ghost?r`<af-wall-stage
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
      ${!a.url&&this.isAdmin&&!this.editing?r`<div class="corner"><af-button variant="secondary" size="sm" icon="camera" @click=${()=>this.backgroundOpen=true}>${i("wall.chooseBackground")}</af-button></div>`:h}
    </div>`}renderPhotoMissing(){return r`<af-notice class="photo-note" tone="danger" text=${i("wall.photoMissing")}>
      ${this.isAdmin?r`<af-button variant="secondary" size="sm" icon="camera" @click=${()=>this.backgroundOpen=true}>${i("wall.choosePhoto")}</af-button>`:h}
    </af-notice>`}renderPlaceEmpty(){return r`<div class="place-empty">
      <p class="say"><strong>${i("wall.placeEmpty")}</strong><span>${i("wall.placeEmptyText")}</span></p>
      ${this.isAdmin&&!S(this.place)?r`<af-button variant="primary" icon="plus" @click=${async()=>{await this.enterEdit(),await this.updateComplete,this.addTrigger?.click()}}>${i("wall.placeEmptyAction")}</af-button>`:h}
    </div>`}get showsPlaceEmpty(){return!!this.place&&!this.editing&&this.placeFrames().length===0}renderTray(){return this.showsPlaceEmpty?this.renderPlaceEmpty():r`<div class="tray-wrap ${this.editing?"folded":""}" ?inert=${this.editing}>
      <div class="clip">
        <af-wall-picker
          class="tray"
          frame-id=${this.target()}
          orientation=${this.targetOrientation()}
          ?no-wall=${!this.place}
          .dropAt=${this.dropHit}
          @wall-drag=${this.onDrag}
          @wall-schedule=${()=>this.navigate(`${this.basePath}/schedules`)}
        ></af-wall-picker>
      </div>
    </div>`}renderEditBar(){return r`<p class="hint" role="note">${i("wall.hintTouch")}</p>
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
        <af-button @click=${()=>{this.exitEdit()}}>${i("wall.done")}</af-button>
      </div>`}renderSheets(){const e=this.place,t=this.store.value,a=this.narrow,s=this.selectedId?t.frame(this.selectedId):void 0,n=!!s&&!this.editing&&!this.presenting,o=this.nameDraft.trim()!==""&&H(this.nameDraft,this.places,this.renameOpen?e?.id:""),d=r`<af-field
      label=${i("wall.name")}
      placeholder=${i("wall.namePlaceholder")}
      .value=${this.nameDraft}
      ?error=${o}
      helper=${o?i("wall.nameTaken"):""}
      @af-input=${c=>this.nameDraft=c.detail}
      @keydown=${c=>{c.key==="Enter"&&(this.renameOpen?this.submitRename():this.submitNewPlace())}}
    ></af-field>`,p=this.nameDraft.trim()!==""&&!o;return r`
      <af-sheet heading=${s?.info.name??""} ?open=${n} ?aside=${this.sheetAside} @af-close=${()=>this.selectedId=""}>
        ${s?r`<af-wall-frame-detail
              device-id=${s.info.device_id}
              base-path=${this.basePath}
              ?narrow=${a}
              ?can-pick=${a}
              ?can-remove=${!S(e)&&this.placements.some(c=>c.device_id===s.info.device_id)}
              @wall-action=${this.onAction}
              @wall-pick=${()=>this.pickerOpen=true}
            ></af-wall-frame-detail>`:h}
      </af-sheet>

      ${a&&(this.pickerOpen||this.pickerMounted)?r`<af-wall-picker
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
            @wall-schedule=${()=>this.navigate(`${this.basePath}/schedules`)}
            @wall-sent=${()=>{this.pickerOpen=false,this.selectedId=""}}
          ></af-wall-picker>`:h}

      ${a?r`<af-m-actions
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
              @af-action=${c=>{const w=this.frameMenuFor;this.frameMenuFor="",this.onAction(new CustomEvent("wall-action",{detail:{action:c.detail.id,id:w}}))}}
            ></af-m-actions>`:h}

      <af-sheet heading=${i("wall.backgroundTitle")} ?open=${this.backgroundOpen} .dockable=${false} @af-close=${()=>this.backgroundOpen=false}>
        <af-help slot="header-actions" topic="help.wall.background" about=${i("wall.backgroundTitle")}></af-help>
        <af-wall-backgrounds
          label=${i("wall.backgroundTitle")}
          ?manage=${this.isAdmin}
          .backgrounds=${t.state.backgrounds}
          plain
          value=${e?.background_id??""}
          @af-change=${c=>{this.chooseBackground(c.detail)}}
        ></af-wall-backgrounds>
      </af-sheet>

      <af-dialog heading=${i("wall.renameTitle")} ?open=${this.renameOpen} @af-close=${()=>this.renameOpen=false}>
        ${this.renameOpen?d:h}
        <af-button slot="footer" variant="quiet" @click=${()=>this.renameOpen=false}>${i("action.cancel")}</af-button>
        <af-button slot="footer" variant="primary" ?disabled=${!p||!!e&&ae(e,this.nameDraft)} ?loading=${this.busy} @click=${()=>{this.submitRename()}}>${i("action.save")}</af-button>
      </af-dialog>

      <af-dialog heading=${i("wall.newPlace")} ?open=${this.newPlaceOpen} @af-close=${()=>this.newPlaceOpen=false}>
        ${this.newPlaceOpen?r`<div class="new-place">
              ${d} ${this.renderAreaChoices()}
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
        <af-button slot="footer" variant="primary" ?disabled=${!p} ?loading=${this.busy} @click=${()=>{this.submitNewPlace()}}>${i("wall.create")}</af-button>
      </af-dialog>

      <af-dialog heading=${i("wall.reorderTitle")} ?open=${this.orderOpen} @af-close=${()=>this.orderOpen=false}>
        <ul class="names">
          ${this.places.map((c,w)=>r`<li>
              <span>${c.name}</span>
              <af-icon-button icon="next" style="rotate:-90deg" label=${i("wall.moveUp",{name:c.name})} ?disabled=${w===0||this.busy} @click=${()=>{this.movePlace(c.id,-1)}}></af-icon-button>
              <af-icon-button icon="next" style="rotate:90deg" label=${i("wall.moveDown",{name:c.name})} ?disabled=${w===this.places.length-1||this.busy} @click=${()=>{this.movePlace(c.id,1)}}></af-icon-button>
            </li>`)}
        </ul>
        <af-button slot="footer" @click=${()=>this.orderOpen=false}>${i("wall.done")}</af-button>
      </af-dialog>

      ${this.isAdmin?r`<af-wall-photos class="place-photos" @wall-photo-ready=${c=>{this.chooseBackground(c.detail)}}></af-wall-photos>`:h}

      <af-confirm
        ?open=${this.deleteOpen}
        heading=${i("wall.deleteTitle",{name:e?.name??""})}
        text=${i("wall.deleteText")}
        confirm-label=${i("wall.delete")}
        ?busy=${this.busy}
        @af-cancel=${()=>this.deleteOpen=false}
        @af-confirm=${()=>{this.deletePlace()}}
      ></af-confirm>
    `}renderBody(){const e=this.store.value,t=this.place,a=t?[]:e.state.frames,s=this.placeFrames();if(!t){const o=a.length>0&&!this.isAdmin;return r`<div class="page">
        <div class="body">${o?r`<div class="empty-wrap wide top">${this.renderEmptyPlain(a)}</div>`:this.renderEmpty()}</div>
        ${o&&!this.narrow?this.renderTray():h}
      </div>`}if(this.narrow){const o=this.heldRow??s;return r`<div class="page ${this.editing?"editing":""}">
        ${this.renderBar()}
        <div class="stage-area">${this.renderStage(s)}</div>
        ${this.editing?this.renderEditBar():o.length?this.renderRow(o,false):this.showsPlaceEmpty?this.renderPlaceEmpty():h}
      </div>`}const n=`padding-bottom:max(var(--af-space-6), ${this.dockReserve.h>0?`${this.dockReserve.h}px`:"calc(var(--af-space-12) + 40px)"})`;return r`<div class="page">
      ${this.renderBar()}
      <div class="stage-area" style=${n}>
        ${this.editing?this.renderHint("stage-hint"):h}
        ${this.renderStage(s)}
      </div>
      ${this.renderTray()}
    </div>`}renderEmptyPlain(e){return r`<af-empty headline=${i("wall.emptyTitle")} text=${i("wall.emptyNonAdmin")}>
        <af-button @click=${()=>this.navigate(`${this.basePath}/frames`)}>${i("wall.toFrames")}</af-button>
      </af-empty>${this.renderRow(e,true)}`}render(){const e=this.presenting?r`<af-wall-present
          .places=${this.places}
          .backgrounds=${this.store.value.state.backgrounds}
          .index=${Math.max(0,this.places.findIndex(t=>t.id===this.shownPlace))}
          @wall-present-exit=${()=>{this.exitPresent()}}
          @wall-present-change=${t=>{const a=this.places[t.detail.index];a&&(this.skipFade=true,this.goToPlace(a.id))}}
        ></af-wall-present>`:h;return r`<h1 class="sr-only">${i("wall.title")}</h1>${this.renderBody()}${this.renderSheets()}${e}`}};l([y({attribute:false})],u.prototype,"route",void 0);l([y()],u.prototype,"basePath",void 0);l([f()],u.prototype,"shownPlace",void 0);l([f()],u.prototype,"selectedId",void 0);l([f()],u.prototype,"editing",void 0);l([f()],u.prototype,"draft",void 0);l([f()],u.prototype,"draftMm",void 0);l([f()],u.prototype,"scaleOpen",void 0);l([f()],u.prototype,"save",void 0);l([f()],u.prototype,"canUndo",void 0);l([f()],u.prototype,"canRedo",void 0);l([f()],u.prototype,"backgroundOpen",void 0);l([f()],u.prototype,"photoFailed",void 0);l([f()],u.prototype,"newPlaceOpen",void 0);l([f()],u.prototype,"renameOpen",void 0);l([f()],u.prototype,"orderOpen",void 0);l([f()],u.prototype,"deleteOpen",void 0);l([f()],u.prototype,"pickerOpen",void 0);l([f()],u.prototype,"presenting",void 0);l([f()],u.prototype,"dropTarget",void 0);l([f()],u.prototype,"carrying",void 0);l([f()],u.prototype,"sheetAside",void 0);l([f()],u.prototype,"nameDraft",void 0);l([f()],u.prototype,"backgroundDraft",void 0);l([f()],u.prototype,"busy",void 0);l([f()],u.prototype,"moreOpen",void 0);l([f()],u.prototype,"frameMenuFor",void 0);l([f()],u.prototype,"dockReserve",void 0);l([f()],u.prototype,"editAspect",void 0);l([k("af-wall-stage")],u.prototype,"stageEl",void 0);l([k("af-wall-picker.tray")],u.prototype,"pickerEl",void 0);l([k(".place-empty")],u.prototype,"placeBar",void 0);l([k(".swap")],u.prototype,"swapEl",void 0);l([k(".add-trigger")],u.prototype,"addTrigger",void 0);l([k("af-wall-photos.place-photos")],u.prototype,"photosEl",void 0);l([f()],u.prototype,"heldRow",void 0);l([f()],u.prototype,"ghost",void 0);u=l([_("af-view-wall")],u);export{u as AfViewWall};
