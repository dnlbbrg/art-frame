import{B as se,Bt as R,Dt as Ae,Et as T,Gt as c,Ht as g,I as Te,J as Ee,Kt as Y,L as Fe,Lt as Q,Mt as a,R as L,St as W,Tt as F,Ut as f,X as ie,Xt as I,_t as Re,at as N,dt as Ie,gt as Ne,mt as Pe,nt as qe,ot as P,q as De,qt as r,rt as Ce,st as b,y as d,z as re}from"./roving-CWd9567T.js";import{i as we,ut as Me}from"./store-DA7ji2YN.js";import{i as Oe,r as ze}from"./directive-helpers-MnxG8ayN.js";import"./af-empty-OCat0Uj_.js";import"./logic-DgWsqoBh.js";import"./af-notice-BJM3mE3w.js";import"./af-page-header-DiLE7in5.js";import"./af-skeleton-BeJ3kOlB.js";import{n as We,r as Be}from"./chrome-Bw_0xRXA.js";import{a as Le,i as O,n as je,o as Ue,r as He,s as K,t as Ye,u as Xe}from"./describe-xGwj4iE3.js";import"./af-rolling-number-DDddvk4s.js";import"./af-segmented-DOPV6NTv.js";import{n as Qe,t as Ve}from"./forecast-CONp9nCH.js";import"./budget-meter-BVFn4W2L.js";import{S as Ke,a as ne,c as Ge,f as Je,g as z,h as Ze,m as et,p as ye,r as H,t as ae,u as tt,x as j,y as at}from"./strings-CYxAeiMw.js";import{D as st,E as V,O as oe,S as it,T as rt,b as G,g as nt,w as ot,x as le,y as J}from"./shows-logic-DauBdP0C.js";import{C as lt,S as dt,_ as de,a as ct,b as Z,c as $e,d as ce,f as $,h as xe,l as pt,m as ke,o as ee,p as ht,r as ft,s as ut,t as _e,u as pe,v as he,x as mt,y as vt}from"./sleep-logic-4FZCsMIG.js";import"./af-disclosure-CKd7SlLQ.js";import"./af-progress-line-BS5oUA0E.js";import{n as gt,t as bt}from"./lib-crop-vQk2_5E6.js";var wt=Te(class extends Fe{constructor(m){if(super(m),m.type!==L.PROPERTY&&m.type!==L.ATTRIBUTE&&m.type!==L.BOOLEAN_ATTRIBUTE)throw Error("The `live` directive is not allowed on child or event bindings");if(!Oe(m))throw Error("`live` bindings can only contain a single expression")}render(m){return m}update(m,[e]){if(e===Y||e===c)return e;const t=m.element,s=m.name;if(m.type===L.PROPERTY){if(e===t[s])return Y}else if(m.type===L.BOOLEAN_ATTRIBUTE){if(!!e===t.hasAttribute(s))return Y}else if(m.type===L.ATTRIBUTE&&t.getAttribute(s)===e+"")return Y;return ze(m),e}}),yt=[P,Ie,I`:host{display: block;}section{margin-top: var(--af-section-gap);}.sub-head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-4);margin-bottom: var(--af-space-2);}h2{margin: 0;font: var(--af-type-section);}af-empty{min-height: 0;padding-block: var(--af-space-4);justify-content: start;}af-empty af-button[variant="link"]{width: auto;align-self: flex-start;}af-schedule-suggestion{margin-top: 0;}.sug-actions{display: flex;flex-wrap: wrap;gap: var(--af-space-3);margin-top: var(--af-space-6);}.sug-actions af-button[block]{flex: 1 1 100%;}.sug-album{display: flex;max-width: var(--af-statement-max);margin-bottom: 0;flex-wrap: wrap;align-items: center;gap: var(--af-space-2);margin-top: var(--af-space-6);font: var(--af-type-ui);}p.sug-album{font: var(--af-type-body);}.sug-album + .sug-actions{margin-top: var(--af-space-3);}.sug-note{max-width: var(--af-statement-max);margin: var(--af-space-3) 0 0;font: var(--af-type-meta);color: var(--af-text-2);}.list{container-type: inline-size;border-top: var(--af-border);}.row{position: relative;display: grid;grid-template-columns: minmax(0, 1fr) auto auto auto;align-items: center;column-gap: var(--af-space-4);min-height: var(--af-space-16);padding-right: var(--af-space-2);border-bottom: var(--af-border);}.row.off .cover{opacity: var(--af-dim-stale);}.row.off .main b{color: var(--af-text-2);}.cover{flex: none;width: var(--af-thumb-sm);aspect-ratio: 1;border-radius: var(--af-radius-xs);background: var(--af-pressed);outline: var(--af-line-w) solid var(--af-line-on-text);outline-offset: calc(-1 * var(--af-line-w));}.cover.bare{display: grid;place-items: center;background: none;outline: none;color: var(--af-text-3);}.main{transition: opacity var(--af-dur-base) var(--af-ease-std);}.main b{font: var(--af-type-ui-strong);}.main .lines{display: flex;flex-direction: column;text-wrap: pretty;}.notes{grid-column: 1 / -1;display: flex;flex-direction: column;gap: var(--af-space-0);margin-top: calc(-1 * var(--af-space-2));padding: 0 var(--af-space-4) var(--af-space-3) calc(var(--af-space-4) + var(--af-thumb-sm) + var(--af-space-3));}.note-action{padding-bottom: var(--af-space-3);}.note{font: var(--af-type-meta);color: var(--af-text-2);}.run{font: var(--af-type-ui);font-variant-numeric: tabular-nums;text-align: right;white-space: nowrap;min-width: var(--af-thumb-md);}.run.paused{color: var(--af-text-2);}.run.spent, .run-inline.spent{color: var(--af-danger-text);}.run-inline{display: none;}@container (width <= 640px){.row{grid-template-columns: minmax(0, 1fr) auto auto;column-gap: var(--af-space-3);}.row > .run{display: none;}.notes{padding-inline: var(--af-row-inset);}.run-inline{display: block;}.row > .main{grid-column: 1 / -1;grid-row: 1;}.row > .main b{display: block;padding-inline-end: calc(var(--af-control-h) + var(--af-target-min) + var(--af-space-4));}.row > af-switch, .row > af-menu{grid-row: 1;align-self: start;font: var(--af-type-ui-strong);margin-top: calc(var(--af-row-pad-y) + (1lh - var(--af-control-h)) / 2);position: relative;}@media (pointer: coarse){.row > af-switch, .row > af-menu{margin-top: calc(var(--af-row-pad-y) + (1lh - var(--af-target-min)) / 2);}}.row > af-switch{grid-column: 2;}.row > af-menu{grid-column: 3;}}.skel-row{display: grid;grid-template-columns: var(--af-thumb-sm) 1fr var(--af-thumb-md);gap: var(--af-space-4);align-items: center;padding: var(--af-space-3) var(--af-space-2);border-bottom: var(--af-border);--af-skeleton-h: var(--af-skeleton-line);}.skel-row af-skeleton:first-child{--af-skeleton-h: var(--af-skeleton-thumb-h);}.skel-card{border: var(--af-border);border-radius: var(--af-radius-md);background: var(--af-surface-raised);padding: var(--af-space-4);display: grid;gap: var(--af-space-4);--af-skeleton-h: var(--af-control-h-sm);}`],X=class extends N{constructor(...e){super(...e),this.days=[],this.label=""}static{this.styles=[P,I`:host{display: block;min-width: 0;}.days{display: flex;gap: var(--af-space-4);border-bottom: var(--af-border);}button{padding: 0;border: 0;background: none;cursor: pointer;-webkit-tap-highlight-color: transparent;}button span{display: block;padding: var(--af-space-2) var(--af-space-1);font: var(--af-type-ui);color: var(--af-text-2);transition: var(--af-state-transition);}button[aria-pressed="true"] span{font: var(--af-type-ui-strong);color: var(--af-text);box-shadow: var(--af-rule-under);}button:focus-visible{outline: var(--af-rule-w) solid var(--af-focus);outline-offset: var(--af-focus-offset);border-radius: var(--af-radius-xs);}`]}toggle(e){const t=this.days.includes(e)?this.days.filter(s=>s!==e):[...this.days,e].sort((s,i)=>s-i);b(this,"af-change",t)}render(){const e=W(),t=(s,i)=>new Intl.DateTimeFormat(e,{weekday:i}).format(new Date(2024,0,1+s)).replace(".","");return r`<div class="days" role="group" aria-label=${this.label}>
      ${[0,1,2,3,4,5,6].map(s=>r`<button type="button" class="day" aria-pressed=${String(this.days.includes(s))} aria-label=${t(s,"long")} @click=${()=>this.toggle(s)}>
            <span>${t(s,"short").slice(0,2)}</span>
          </button>`)}
    </div>`}};d([f({attribute:false})],X.prototype,"days",void 0);d([f()],X.prototype,"label",void 0);X=d([R("af-weekdays")],X);var $t=[P,I`.form{display: flex;flex-direction: column;gap: var(--af-space-6);padding: var(--af-sheet-inset) 0 var(--af-space-4);}fieldset{margin: 0;padding: 0;border: 0;min-width: 0;}legend, .label{padding: 0;margin-bottom: var(--af-space-2);font: var(--af-type-ui-strong);}.sentence{margin: 0 0 var(--af-space-3);font: var(--af-type-body);color: var(--af-text-2);max-width: var(--af-measure);}.helper{margin-top: var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.helper.warn{color: var(--af-warning-text);}.helper.err{color: var(--af-danger-text);}.group{display: flex;align-items: baseline;gap: var(--af-space-2);padding: var(--af-space-3) var(--af-space-3) var(--af-space-1);border-bottom: var(--af-border);background: var(--af-surface-sunken);font: var(--af-type-meta);font-weight: var(--af-weight-strong);color: var(--af-text);}.group span{font-weight: var(--af-weight-medium);color: var(--af-text-3);font-variant-numeric: tabular-nums;}.group.room{justify-content: space-between;}.picks{border: var(--af-border);border-radius: var(--af-radius-md);overflow: hidden;}.picks af-list-item{border-bottom: var(--af-border);}.picks af-list-item:last-child{border-bottom: 0;}.cover{flex: none;width: var(--af-thumb-xs);aspect-ratio: 3 / 4;border-radius: var(--af-radius-xs);background: var(--af-pressed);outline: var(--af-line-w) solid var(--af-line-on-text);outline-offset: calc(-1 * var(--af-line-w));}.albumbtn{border: var(--af-border-strong);border-radius: var(--af-radius-md);background: var(--af-surface-raised);}.albumbtn.small .cover{width: var(--af-icon-lg);}af-menu{display: block;}.row2{display: flex;flex-wrap: wrap;gap: var(--af-space-3);align-items: center;}.row2 af-segmented{flex: 0 1 var(--af-tile-min);}.interval{flex: none;}.win{display: flex;flex-direction: column;gap: var(--af-space-3);padding: var(--af-space-3);margin-bottom: var(--af-space-3);border: var(--af-border);border-radius: var(--af-radius-md);animation: win-in var(--af-dur-base) var(--af-ease-out);}@keyframes win-in{from{opacity: 0;transform: scale(var(--af-press-scale));}}.win-head{display: flex;align-items: center;gap: var(--af-space-1);}.days{flex: 1;min-width: 0;}.times{display: grid;grid-template-columns: 1fr 1fr;gap: var(--af-space-3);}.bat-f + .bat-f{margin-top: var(--af-space-3);}.bat-f h4{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-3);margin: 0 0 var(--af-space-1);font: var(--af-type-ui-strong);}.bat-f h4 span{font: var(--af-type-meta);font-weight: var(--af-weight-medium);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.wi{margin: 0;padding: 0;list-style: none;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.wi li{display: flex;justify-content: space-between;gap: var(--af-space-3);padding: var(--af-space-1) 0;border-bottom: var(--af-border);}.wi li:last-child{border-bottom: 0;}.wi li.picked{color: var(--af-text);font-weight: var(--af-weight-strong);}.wi .now{margin-left: var(--af-space-2);font-weight: var(--af-weight-medium);color: var(--af-text-3);}.budget{padding: var(--af-space-1) 0 var(--af-space-3);display: flex;flex-direction: column;gap: var(--af-space-2);}.bhead{margin: 0 calc(-1 * var(--af-space-4));}.bhead span{font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.budget.tight .bhead span{color: var(--af-warning-text);}.budget .bhead span.over{color: var(--af-danger-text);font-weight: var(--af-weight-strong);}.budget p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;transition: opacity var(--af-dur-base) var(--af-ease-std);}.budget p b{color: var(--af-text);font-weight: var(--af-weight-strong);}.bfig{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-3);font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.bfig .total{display: flex;align-items: baseline;gap: var(--af-space-2);font: var(--af-type-title);}.bfig .total > span{font: var(--af-type-meta);}.budget.tight .bfig af-rolling-number{--af-roll-color: var(--af-warning-text);}.budget.over .bfig af-rolling-number{--af-roll-color: var(--af-danger-text);}.mine i{display: inline-block;width: var(--af-mark);height: var(--af-mark);margin-right: var(--af-space-2);background: var(--af-sending);}.budget.tight p{color: var(--af-warning-text);}.budget.over p{color: var(--af-danger-text);}.budget.stale p{opacity: var(--af-dim-stale);}.budget p.explain, .budget.tight p.explain, .budget.over p.explain{color: var(--af-text-2);}.fix{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-text-action-gap);}.fix > .fix-help{display: inline-flex;align-items: center;min-height: var(--af-target-min);}.actions{display: flex;align-items: center;justify-content: flex-end;gap: var(--af-space-2);}.actions .err{flex: 1;margin: 0;font: var(--af-type-meta);color: var(--af-danger-text);}.footer{width: 100%;}@media (width < 600px){.actions{flex-wrap: wrap;gap: var(--af-space-3);}.actions .err{flex: 1 1 100%;}.actions af-button{flex: 1 1 calc((100% - var(--af-space-3)) / 2);min-width: fit-content;}}@media (prefers-reduced-motion: reduce){.win{animation: none;}}`],xt=30,w=class extends N{constructor(...e){super(...e),this.open=false,this.rotation=null,this.frames=[],this.places=[],this.home=Pe,this.albums=[],this.rotations=[],this.target=null,this.size=new Q(this),this.budgetOpen=false,this.draft=ne(""),this.unit="h",this.preview=null,this.previewing=false,this.saving=false,this.creatingAlbum=false,this.error="",this.debounce=0,this.previewSeq=0}static{this.styles=$t}willUpdate(e){if(e.has("open")&&this.open){const t=this.rotation;this.draft=t?structuredClone({...t,id:void 0}):this.prefilled(),this.unit=this.draft.interval_minutes%60===0?"h":"min",this.error="",this.preview=null,this.saving=false,this.budgetOpen=false,this.queuePreview(true)}}prefilled(){return ne(this.albums[0]?.id??"",this.target??this.firstTarget())}firstTarget(){const e=this.places[0];if(e)return{type:"place",id:e.id};const t=this.frames[0];return t?{type:"frame",id:t.info.device_id}:void 0}disconnectedCallback(){super.disconnectedCallback(),window.clearTimeout(this.debounce)}patch(e){const t="album_id"in e&&!("album_ids"in e)&&this.draft.source==="albums"?{album_ids:e.album_id?[e.album_id]:[]}:{};this.draft={...this.draft,...e,...t},this.error="",this.queuePreview()}queuePreview(e=false){window.clearTimeout(this.debounce),this.previewing=true;const t=async()=>{const s=++this.previewSeq;try{const i=await this.deps.preview({...this.draft,...this.rotation?{id:this.rotation.id}:{}});s===this.previewSeq&&(this.preview=i)}catch{s===this.previewSeq&&(this.preview=null)}finally{s===this.previewSeq&&(this.previewing=false)}};this.debounce=window.setTimeout(()=>{t()},e?0:300)}frameCount(){return Math.max(1,j(this.draft,this.places,this.rotations).length)}floor(){return Je(this.frameCount())}album(e){return this.albums.find(t=>t.id===e)}budgetInput(){return{usage:this.usage,rotations:this.rotations,places:this.places,draft:this.draft,editing:this.rotation,preview:this.preview?.projected??null}}budget(){return Ve(this.budgetInput(),new Date)}renderTargets(){const e=this.draft,t=(s,i,n,o)=>r`<af-list-item density="compact" radio ?selected=${e.target_type===s&&e.target_id===i} @af-activate=${()=>this.patch({target_type:s,target_id:i})}>
      ${n}${o?r`<span slot="meta">${o}</span>`:c}
    </af-list-item>`;return r`<fieldset>
      <legend>${a("sched.ed.target")}</legend>
      <div class="picks" role="radiogroup" aria-label=${a("sched.ed.target")}>
        ${this.places.length?r`<div class="group">${a("sched.ed.places")} <span>${this.places.length}</span></div>`:c}
        ${this.places.map(s=>t("place",s.id,s.name,[...new Set(s.placements.map(i=>this.frames.find(n=>n.info.device_id===i.device_id)?.info.name??i.device_id))].join(", ")))}
        ${this.renderFrameTargets(t)}
      </div>
      ${this.renderShared()}
    </fieldset>`}renderShared(){const e=at(this.draft,this.rotations,this.places,this.rotation?.id??null);if(!e.length)return c;const t=[...new Set(e.flatMap(n=>n.deviceIds))],s=O(t.map(n=>this.frames.find(o=>o.info.device_id===n)?.info.name??n)),i=O(e.map(n=>a("sched.ed.sharedName",{name:n.rotation.name||this.album(n.rotation.album_id)?.name||a("sched.row.noAlbum")})));return r`<div class="helper shared">${a("sched.ed.shared",{n:t.length,frames:s,names:i})}</div>`}renderFrameTargets(e){if(!this.frames.length)return c;const t=W(),s=Re(this.frames,this.home,t),i=(n,o)=>e("frame",n.info.device_id,Ne(n,this.frames,this.home,t,o),"");return s.hasRooms?r`${s.sections.map(n=>n.kind==="noroom"?r`<div class="group room">${a("sched.ed.noRoom")}</div>${n.frames.map(o=>i(o))}`:n.rooms.map(o=>r`<div class="group room">${o.area.name}${s.floorHeadings&&n.floor?r`<span>${n.floor.name}</span>`:c}</div>${o.frames.map(l=>i(l,"room"))}`))}`:r`<div class="group">${a("sched.ed.frames")} <span>${this.frames.length}</span></div>${s.flat.map(n=>i(n))}`}renderAlbumPicker(e,t,s=false){const i=this.album(e);return r`<af-menu
      label=${a("sched.ed.album")}
      .items=${this.albums.map(n=>({id:n.id,label:`${n.name} (${n.image_ids.length})`,checked:n.id===e}))}
      @af-select=${n=>t(n.detail.id)}
    >
      <af-list-item slot="trigger" class="albumbtn ${s?"small":""}" density=${s?"compact":"default"}>
        ${this.renderCover(i)}
        ${i?i.name:a("sched.ed.albumNone")}
        ${i&&!s?r`<span slot="meta">${a("count.images",{n:i.image_ids.length})}</span>`:c}
        <af-icon slot="trailing" name="chevron-down"></af-icon>
      </af-list-item>
    </af-menu>`}renderNoAlbum(){const e=this.deps.libraryTotal?.()??0;return r`<p class="sentence">${a("sched.ed.albumNone.text")}</p>
      ${e>0&&this.deps.albumFromAll?r`<af-button icon="plus" ?loading=${this.creatingAlbum} @click=${()=>{this.createAlbumFromAll()}}>${a("sched.ed.albumFromAll",{n:T(e)})}</af-button>`:c}`}async createAlbumFromAll(){if(!(this.creatingAlbum||!this.deps.albumFromAll)){this.creatingAlbum=true;try{const e=await this.deps.albumFromAll();this.patch({album_id:e.id})}catch{this.error=a("sched.ed.albumFromAllFailed")}finally{this.creatingAlbum=false}}}renderCover(e){const t=e?this.deps.cover(e):void 0;return t?r`<af-image class="cover" slot="leading" thumb=${t.thumb_url} avg-color=${t.avg_color} eager></af-image>`:r`<span class="cover" slot="leading"></span>`}renderInterval(){const e=this.draft,t=this.floor(),s=this.unit==="h"?e.interval_minutes/60:e.interval_minutes,i=e.interval_minutes<t,n=a("sched.ed.intervalMin",{min:t,n:this.frameCount()});return r`<fieldset>
      <legend>${a("sched.ed.interval")}</legend>
      <div class="row2">
        <af-field
          class="interval"
          variant="value"
          chars="4"
          type="decimal"
          stepper
          .min=${this.unit==="h"?1:5}
          .step=${this.unit==="h"?1:5}
          aria-name=${a("sched.ed.interval")}
          ?error=${i}
          .value=${Number.isFinite(s)?String(s):""}
          @af-input=${o=>{const l=Number(o.detail),h=o.detail!==""&&Number.isFinite(l),p=h?Math.round(l*(this.unit==="h"?60:1)):0;h&&this.unit==="h"&&!Number.isInteger(l)&&(this.unit="min"),this.patch({interval_minutes:p})}}
        ></af-field>
        <af-segmented
          class="unit"
          label=${a("sched.ed.unit")}
          .options=${[{id:"min",label:a("sched.unit.min")},{id:"h",label:a("sched.unit.h")}]}
          .value=${this.unit}
          @af-change=${o=>this.setUnit(o.detail==="min"?"min":"h")}
        ></af-segmented>
      </div>
      <div class="helper ${i?"err":""}">${n} <af-help topic="help.schedules.minInterval"></af-help></div>
      ${this.renderOver()}
    </fieldset>`}setUnit(e){this.unit=e;const t=this.draft.interval_minutes;e==="h"&&t%60!==0&&this.patch({interval_minutes:Math.max(1,Math.round(t/60))*60})}renderOver(){const e=this.budget();if(!e.blocked)return c;const t=this.frameCount(),s=Qe(this.budgetInput(),new Date,this.floor()),i={every:je(this.draft.interval_minutes),frames:a("count.frames",{n:t}),needed:T(e.mine),free:T(Math.max(0,e.share-e.fills.used-e.fills.others))};return r`<af-inline-error headline=${a("sched.ed.over.title")} message=${s===null?a("sched.ed.over.none",i):a("sched.ed.over.text",{...i,fit:He(s)})} retry-label=""></af-inline-error>
      <div class="fix">${s===null?c:r`<af-button size="sm" @click=${()=>this.applyInterval(s)}>${this.fixText(s).apply}</af-button>`}<span class="fix-help"><af-help text topic="help.schedules.overBudget"></af-help></span></div>`}renderWindow(e,t,s){const i=o=>{const l=this.draft.windows.map((h,p)=>p===t?{...h,...o}:h);this.patch({windows:l})},n=Number.isNaN(z(e.start))||Number.isNaN(z(e.end))?"sched.ed.noTime":e.start===e.end?"sched.ed.sameTimes":"";return r`<div class="win" role="group" aria-label=${a("sched.ed.windowN",{n:t+1})}>
      <div class="win-head">
        <af-weekdays
          class="days"
          aria-describedby=${e.days.length===0?`days-err-${t}`:c}
          label=${a("sched.ed.windowN",{n:t+1})}
          .days=${e.days}
          @af-change=${o=>i({days:o.detail})}
        ></af-weekdays>
        <af-icon-button icon="close" size="sm" label=${a("sched.ed.removeWindow")} @click=${()=>this.patch({windows:this.draft.windows.filter((o,l)=>l!==t)})}></af-icon-button>
      </div>
      <div class="times">
        <af-field label=${a("sched.ed.from")} type="time" .value=${e.start} @af-input=${o=>i({start:o.detail})}></af-field>
        <af-field label=${a("sched.ed.to")} type="time" .value=${e.end} @af-input=${o=>i({end:o.detail})}></af-field>
      </div>
      ${this.renderAlbumPicker(e.album_id||this.draft.album_id,o=>i({album_id:o}),true)}
      ${e.days.length===0?r`<div class="helper err" id="days-err-${t}">${a("sched.ed.noDays")}</div>`:c}
      ${n?r`<div class="helper err">${a(n)}</div>`:c}
      ${s?r`<div class="helper err">${a("sched.ed.overlap")}</div>`:c}
    </div>`}renderWindows(){const e=this.draft;if(e.windows.length===0)return c;const t=et(e.windows);return r`<fieldset>
      <legend>${a("sched.ed.windows")}</legend>
      ${e.windows.map((s,i)=>this.renderWindow(s,i,t.has(i)))}
      <af-button variant="quiet" size="sm" icon="plus" @click=${()=>this.addWindow()}>${a("sched.ed.addWindow")}</af-button>
    </fieldset>`}addWindow(){const e={days:[...H],start:"07:00",end:"22:00",album_id:this.draft.album_id};this.patch({windows:[...this.draft.windows,e]}),this.updateComplete.then(()=>{const t=this.renderRoot.querySelectorAll(".win");t[t.length-1]?.scrollIntoView({block:"nearest",behavior:qe()?"auto":"smooth"})})}renderBattery(){const e=j(this.draft,this.places,this.rotations),t=this.frames.filter(l=>e.includes(l.info.device_id)&&l.info.capabilities.battery!=="unsupported"),s=t.filter(l=>l.status?.battery!=null&&l.status.battery<xt),i=s.length?r`<div class="helper warn">${s.map(l=>a("sched.ed.battery",{frame:l.info.name,percent:l.status.battery,min:30})).join(" ")} <af-help topic="help.battery.dwell"></af-help></div>`:c,n=this.preview?.battery??{},o=t.filter(l=>(n[l.info.device_id]??[]).length>0).map(l=>{const{rows:h,bounds:p}=Ye(n[l.info.device_id],this.draft.interval_minutes),u=l.status?.battery;return r`<div class="bat-f">
          <h4>${l.info.name}${typeof u=="number"?r`<span>${Ae(u)}</span>`:c}</h4>
          <ul class="wi">
            ${h.map(v=>r`<li class=${v.picked?"picked":""}><span>${v.label}${v.now?r`<span class="now">${a("sched.ed.batteryNow")}</span>`:c}</span><span>${v.range}</span></li>`)}
          </ul>
          ${p?r`<div class="helper">${a("sched.ed.batteryBounds")}</div>`:c}
        </div>`});return o.length?r`<fieldset class="battery">
      <legend>${a("sched.ed.batteryTitle")} <af-help topic="help.battery.dwell" about=${a("sched.ed.batteryTitle")}></af-help></legend>
      ${o}
      <div class="helper">${a("sched.ed.batteryNote")}</div>
      ${i}
    </fieldset>`:i}renderBudget(){const e=this.budget(),t=this.usage.share,s=e.level==="over",i=e.blocked?c:r`<span class="mine"><i></i>${e.level==="tight"?`${a("sched.budget.tight")} `:""}${a("sched.budget.this")}: <b>${a("sched.budget.calls",{n:T(e.mine)})}</b>.</span>`,n=s?e.runOut?a("sched.budget.ofShareRunOut",{share:T(t),time:F(e.runOut)}):a("sched.budget.ofShareOver",{share:T(t)}):a("sched.budget.ofShare",{share:T(t)}),o=this.size.value==="narrow",l=!o||this.budgetOpen||e.blocked,h=r`<af-budget-meter
      compact
      .used=${e.fills.used}
      .others=${e.fills.others}
      .mine=${e.fills.mine}
      .share=${t}
      .projected=${null}
      level=${e.level}
      ?stale=${this.previewing}
    ></af-budget-meter>`,p=r`<div class="bfig">
      <span class="total"><af-rolling-number .value=${Math.min(e.forecast,t)}></af-rolling-number><span>${n}</span></span>
    </div>`,u=s?e.runOut?a("sched.budget.runOut",{time:F(e.runOut)}):a("sched.budget.overLine"):e.level==="tight"?a("sched.budget.tightLine",{n:T(e.forecast),share:T(t)}):a("sched.budget.calls",{n:T(e.mine)});return r`<div class="budget ${e.level} ${this.previewing?"stale":""}" aria-live="polite">
      ${o?r`<af-list-item class="bhead" density="compact" expandable .expanded=${l} ?disabled=${e.blocked} @af-expand=${v=>this.budgetOpen=v.detail.expanded}>
            ${h}<span slot="trailing" class=${s&&!l?"over":""}>${u}</span>
          </af-list-item>`:r`${p}${h}`}
      ${l?r`${o?p:c}${e.blocked?c:r`<p>${i}</p>`}<p class="explain">${a("sched.budget.explain")}</p>`:c}
    </div>`}fixText(e){const t=tt(e);return t.unit==="day"?{apply:a("sched.budget.applyDaily")}:t.unit==="hours"?{apply:a("sched.budget.applyHours",{h:t.value})}:{apply:a("sched.budget.apply",{min:e})}}applyInterval(e){this.unit=e%60===0?"h":"min",this.patch({interval_minutes:e})}async save(){if(!(this.blocked()||this.saving)){this.saving=true,this.error="";try{const{name:e,...t}=this.draft,s=t.target_type==="frame"?this.rotation?t.replaces_place:true:false,i=await this.deps.save({...t,replaces_place:s,...e?.trim()?{name:e.trim()}:{},...this.rotation?{id:this.rotation.id}:{}});b(this,"af-saved",{id:i.id,created:!this.rotation})}catch(e){this.error=e instanceof Error&&e.message?a("sched.ed.saveFailedWhy",{reason:e.message}):a("sched.ed.saveFailed"),this.saving=false}}}blocked(){const e=Ke(this.draft,this.floor());return e?a(`sched.ed.block.${e}`):this.budget().blocked?a("sched.ed.block.budget"):""}render(){const e=this.draft,t=this.blocked(),s=e.windows.length>0,i=this.rotation?this.rotation.name||this.album(this.rotation.album_id)?.name||a("sched.ed.edit"):a("sched.ed.new");return r`<af-sheet ?open=${this.open} detent="full" heading=${i} @af-close=${()=>b(this,"af-close")}>
      <af-help slot="header-actions" topic="help.schedules.new" about=${a("sched.ed.new")}></af-help>
      <div class="form">
        <af-field
          label=${a("sched.ed.name")}
          placeholder=${this.album(e.album_id)?.name??""}
          .value=${e.name??""}
          @af-input=${n=>this.draft={...this.draft,name:n.detail}}
        ></af-field>
        ${this.renderTargets()}
        <div>
          <div class="label">${a("sched.ed.album")}</div>
          ${this.albums.length===0?this.renderNoAlbum():this.renderAlbumPicker(e.album_id,n=>this.patch({album_id:n,windows:e.windows.map(o=>o.album_id===e.album_id?{...o,album_id:n}:o)}))}
        </div>
        <fieldset>
          <legend>${a("sched.ed.kind")} <af-help topic="help.schedules.windows" about=${a("sched.ed.kind")}></af-help></legend>
          <af-segmented
            label=${a("sched.ed.kind")}
            .options=${[{id:"interval",label:a("sched.ed.kindInterval")},{id:"windows",label:a("sched.ed.kindWindows")}]}
            .value=${s?"windows":"interval"}
            @af-change=${n=>n.detail==="windows"?s?void 0:this.addWindow():this.patch({windows:[]})}
          ></af-segmented>
        </fieldset>
        ${this.renderInterval()}
        <fieldset>
          <legend>${a("sched.ed.order")} <af-help topic="help.schedules.order" about=${a("sched.ed.order")}></af-help></legend>
          <af-segmented
            label=${a("sched.ed.order")}
            .options=${[{id:"shuffle",label:a("sched.ed.shuffle")},{id:"sequential",label:a("sched.ed.sequential")}]}
            .value=${e.order}
            @af-change=${n=>this.patch({order:n.detail==="sequential"?"sequential":"shuffle"})}
          ></af-segmented>
          <div class="helper">${a(e.order==="shuffle"?"sched.ed.shuffleHelper":"sched.ed.sequentialHelper")}</div>
        </fieldset>
        ${this.renderWindows()} ${this.renderBattery()}
      </div>
      <div slot="footer" class="footer">
        ${this.renderBudget()}
        <div class="actions">
          ${this.error?r`<p class="err" role="alert">${this.error} <af-help topic="help.schedules.saveFails"></af-help></p>`:c}
          <af-button @click=${()=>b(this,"af-close")}>${a("action.cancel")}</af-button>
          <af-button variant="primary" ?loading=${this.saving} loading-label=${a("action.saving")} disabled-reason=${t} ?disabled=${t!==""} @click=${()=>{this.save()}}>${a("action.save")}</af-button>
        </div>
      </div>
    </af-sheet>`}};d([f({type:Boolean})],w.prototype,"open",void 0);d([f({attribute:false})],w.prototype,"rotation",void 0);d([f({attribute:false})],w.prototype,"frames",void 0);d([f({attribute:false})],w.prototype,"places",void 0);d([f({attribute:false})],w.prototype,"home",void 0);d([f({attribute:false})],w.prototype,"albums",void 0);d([f({attribute:false})],w.prototype,"rotations",void 0);d([f({attribute:false})],w.prototype,"usage",void 0);d([f({attribute:false})],w.prototype,"deps",void 0);d([f({attribute:false})],w.prototype,"target",void 0);d([g()],w.prototype,"budgetOpen",void 0);d([g()],w.prototype,"draft",void 0);d([g()],w.prototype,"unit",void 0);d([g()],w.prototype,"preview",void 0);d([g()],w.prototype,"previewing",void 0);d([g()],w.prototype,"saving",void 0);d([g()],w.prototype,"creatingAlbum",void 0);d([g()],w.prototype,"error",void 0);w=d([R("af-schedule-editor")],w);var kt=[P,I`:host{display: block;}.head{display: flex;flex-wrap: wrap;align-items: baseline;gap: var(--af-space-1) var(--af-space-4);margin-bottom: var(--af-space-4);}h2{margin: 0;font: var(--af-type-section);}.date{font: var(--af-type-meta);color: var(--af-text-2);}.legend{display: flex;flex-wrap: wrap;gap: var(--af-space-1) var(--af-space-4);margin: 0 0 0 auto;padding: 0;list-style: none;font: var(--af-type-meta);color: var(--af-text-2);}.legend li{display: flex;align-items: center;gap: var(--af-space-2);}.key{display: block;flex: none;width: var(--af-space-6);}.key.rest{height: var(--af-tl-rest);border-radius: var(--af-radius-xs);background: var(--af-text);}.key.run{height: var(--af-tl-run);background: var(--af-line-strong);}.key.change{width: var(--af-rule-w);height: var(--af-tl-tick);background: var(--af-text);}.empty{margin: 0;max-width: var(--af-measure);font: var(--af-type-body);color: var(--af-text-2);}.grid{display: grid;grid-template-columns: var(--af-tl-name) minmax(0, 1fr);column-gap: var(--af-space-4);border-bottom: var(--af-border);}.grid.fig{grid-template-columns: var(--af-tl-name) minmax(0, 1fr) var(--af-tl-fig);}.row{display: contents;}.name{align-self: center;min-width: 0;font: var(--af-type-ui-strong);overflow-wrap: anywhere;}.axis{position: relative;height: var(--af-space-6);font: var(--af-type-meta);color: var(--af-text-2);}.axis span{position: absolute;top: 0;white-space: nowrap;transform: translateX(-50%);}.axis span[data-h="0"]{transform: none;}.axis span[data-h="24"]{transform: translateX(-100%);}.axis span[hidden]{display: none;}.axis .now{color: var(--af-text);font: var(--af-type-ui-strong);}.figure{align-self: center;text-align: right;font: var(--af-type-ui);color: var(--af-text);}.figure.axis-head{align-self: end;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: balance;}.figure b{font: var(--af-type-ui-strong);font-variant-numeric: tabular-nums;}.figure.quiet{color: var(--af-text-2);}.track{position: relative;height: var(--af-tl-row);border-top: var(--af-border);}.track .rest, .track .run, .track .tick, .track .nowline{position: absolute;}.track .rest{top: 50%;height: var(--af-tl-rest);margin-top: calc(var(--af-tl-rest) / -2);border-radius: var(--af-radius-xs);background: var(--af-text);}.track .run{top: 50%;height: var(--af-tl-run);margin-top: calc(var(--af-tl-run) / -2);background: var(--af-line-strong);}.track .tick{top: 50%;width: var(--af-rule-w);height: var(--af-tl-tick);margin: calc(var(--af-tl-tick) / -2) 0 0 calc(var(--af-rule-w) / -2);background: var(--af-text);}.rest-name{position: absolute;top: 50%;margin-top: calc(-1 * var(--af-tl-rest) / 2 - var(--af-space-6));font: var(--af-type-meta);color: var(--af-text-2);white-space: nowrap;overflow: hidden;}.rest-name.after-now{padding-left: var(--af-space-1);}.rest-name[hidden]{display: none;}.track .nowline{top: 0;bottom: 0;width: var(--af-line-w);margin-left: calc(var(--af-line-w) / -2);background: var(--af-text);}.notes{margin-top: var(--af-space-4);}.summary{margin: var(--af-space-4) 0 var(--af-space-2);max-width: var(--af-measure);font: var(--af-type-ui);}.battery{display: grid;grid-template-columns: var(--af-tl-name) minmax(0, 1fr);column-gap: var(--af-space-4);margin: 0;font: var(--af-type-meta);row-gap: var(--af-space-2);}.battery dt{margin: 0;color: var(--af-text);}.battery dd{margin: 0;max-width: var(--af-measure);color: var(--af-text-2);}.notes p{margin: 0 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);}:host([narrow]) .grid, :host([narrow]) .grid.fig{display: block;}:host([narrow]) .row{display: grid;grid-template-columns: minmax(0, 1fr) auto;column-gap: var(--af-space-3);padding-top: var(--af-space-2);}:host([narrow]) .row .track{grid-column: 1 / -1;}:host([narrow]) .axis-row{display: grid;grid-template-columns: 1fr;}:host([narrow]) .axis-row .figure{text-align: right;}:host([narrow]) .battery{display: block;}:host([narrow]) .battery dd{margin-bottom: var(--af-space-3);}`],_t=[0,6,12,18,24],E=m=>`${m/ae*100}%`,q=class extends N{constructor(...e){super(...e),this.rows=[],this.mode="plans",this.now=new Date,this.summary="",this.battery=[],this.holdSince="",this.announced=false,this.size=new Q(this)}static{this.styles=kt}connectedCallback(){super.connectedCallback(),this.observer=new ResizeObserver(()=>this.fit()),this.observer.observe(this)}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect()}updated(e){this.toggleAttribute("narrow",this.size.value==="narrow"),this.fit()}fit(){const e=this.renderRoot;for(const u of e.querySelectorAll(".rest-name")){const v=(u.parentElement?.clientWidth??0)*Number(u.dataset.frac),A=u.dataset.long??"",_=u.dataset.short??"";u.hidden=false,u.textContent=A,!(u.scrollWidth<=v)&&(u.textContent=_,(!_||u.scrollWidth>v)&&(u.hidden=true))}const t=e.querySelector(".axis"),s=t?.querySelector(".now");if(!t||!s)return;const i=[...t.querySelectorAll("span[data-h]")];i.forEach(u=>u.hidden=false),s.style.removeProperty("transform");const n=Number.parseFloat(getComputedStyle(this).fontSize)/2,o=(u,v)=>u.left<v.right+n&&u.right+n>v.left,l=s.getBoundingClientRect(),h=i.filter(u=>o(l,u.getBoundingClientRect())).sort((u,v)=>Math.abs(u.getBoundingClientRect().left-l.left)-Math.abs(v.getBoundingClientRect().left-l.left))[0];h&&(h.hidden=true);const p=i.filter(u=>!u.hidden&&o(s.getBoundingClientRect(),u.getBoundingClientRect()));for(const u of p){const v=u.getBoundingClientRect(),A=s.getBoundingClientRect(),_=v.left+v.width/2<A.left+A.width/2?v.right+n-A.left:v.left-n-A.right;s.style.transform=`translateX(-50%) ${Ce(_,0)}`}}renderFigure(e){switch(e.kind){case"count":return r`<div class="figure"><b>${e.n}</b> ${a("sched.sleep.figOf",{n:e.of})}</div>`;case"never":return r`<div class="figure quiet">${a("sched.sleep.figNever")}</div>`;case"none":return r`<div class="figure quiet">${a("sched.sleep.figNoSched")}</div>`;default:return r`<div class="figure"><b>${e.n}</b></div>`}}renderTrack(e,t){return r`<div class="track" data-device=${e.deviceId}>
      ${e.runs.map(s=>r`<i class="run" style="left:${E(s.start)};width:${E(s.end-s.start)}"></i>`)}
      ${e.rests.map(s=>r`<i class="rest" style="left:${E(s.start)};width:${E(s.end-s.start)}"></i>`)}
      ${e.ticks.map(s=>r`<i class="tick" style="left:${E(s)}"></i>`)}
      ${e.names.map(s=>{const i=s.start<t&&t<s.end?t:s.start;return r`<span class="rest-name ${i===s.start?"":"after-now"}" style="left:${E(i)};width:${E(s.end-i)}" data-frac=${(s.end-i)/ae} data-long=${s.label} data-short=${s.short??""}></span>`})}
      <i class="nowline" style="left:${E(t)}"></i>
    </div>`}head(){return this.mode==="away"?a("sched.sleep.figHeadAway"):this.mode==="hold"?a("sched.sleep.figHeadHold",{time:this.holdSince}):a("sched.sleep.figHead")}render(){const e=this.mode!=="empty",t=ye(this.now),s=new Intl.DateTimeFormat(W(),{weekday:"long",day:"numeric",month:"long"}).format(this.now),i=this.size.value==="narrow",n={rest:this.rows.some(o=>o.rests.length>0),run:this.rows.some(o=>o.runs.length>0),change:this.rows.some(o=>o.ticks.length>0)};return!n.rest&&!n.run&&!n.change?this.announced?c:r`<div class="head"><h2>${a("sched.sleep.todayHead")}</h2><span class="date">${s}</span></div>
        <p class="empty">${a("sched.sleep.dayEmpty")}</p>`:r`<div class="head">
        <h2>${a("sched.sleep.todayHead")}</h2>
        <span class="date">${s}</span>
        <ul class="legend">
          ${n.rest?r`<li><i class="key rest"></i>${a("sched.sleep.legendSleep")}</li>`:c}
          ${n.run?r`<li><i class="key run"></i>${a("sched.sleep.legendRun")}</li>`:c}
          ${n.change?r`<li><i class="key change"></i>${a("sched.sleep.legendChange")}</li>`:c}
        </ul>
      </div>
      <div class="grid ${e?"fig":""}" role="group" aria-label=${a("sched.sleep.dayLine")}>
        <div class="row axis-row">
          ${i?e?r`<div class="figure axis-head">${this.head()}</div>`:c:r`<span></span>`}
          <div class="axis" aria-hidden="true">
            ${_t.map(o=>r`<span data-h=${o} style="left:${E(o*60)}">${o}:00</span>`)}
            <span class="now" style="left:${E(t)}">${a("sched.sleep.now",{time:F(this.now)})}</span>
          </div>
          ${e&&!i?r`<div class="figure axis-head">${this.head()}</div>`:c}
        </div>
        ${this.rows.map(o=>r`<div class="row">
            <div class="name">${o.name}</div>
            ${i?c:this.renderTrack(o,t)} ${e?this.renderFigure(o.figure):c} ${i?this.renderTrack(o,t):c}
          </div>`)}
      </div>
      <div class="notes">
        ${this.summary?r`<p class="summary">${this.summary}</p>`:c}
        ${this.battery.length?r`<dl class="battery">${this.battery.map(o=>r`<dt>${o.name}</dt><dd>${o.text}</dd>`)}</dl>`:c}
        ${e?r`<af-disclosure variant="inline" heading=${a("sched.sleep.notesTitle")}>
              <p>${a("sched.sleep.note1")}</p>
              <p>${a("sched.sleep.note2")}</p>
              <p>${a("sched.sleep.note3")} <af-help text topic="help.sleep.savings"></af-help></p>
            </af-disclosure>`:c}
      </div>`}};d([f({attribute:false})],q.prototype,"rows",void 0);d([f()],q.prototype,"mode",void 0);d([f({attribute:false})],q.prototype,"now",void 0);d([f()],q.prototype,"summary",void 0);d([f({attribute:false})],q.prototype,"battery",void 0);d([f()],q.prototype,"holdSince",void 0);d([f({type:Boolean})],q.prototype,"announced",void 0);q=d([R("af-sleep-day-line")],q);var St=[P,I`.form{display: flex;flex-direction: column;gap: var(--af-space-5);}.label{margin-bottom: var(--af-space-2);font: var(--af-type-ui-strong);}.win{display: flex;flex-direction: column;gap: var(--af-space-3);}.win-head{display: flex;align-items: center;justify-content: space-between;font: var(--af-type-ui-strong);}.quick{display: flex;flex-wrap: wrap;gap: var(--af-space-1);}.times{display: grid;grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);gap: var(--af-space-3);}.help{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);}.help.err{color: var(--af-accent-text);}.scope{display: block;}.result{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-2);padding-top: var(--af-space-4);border-top: var(--af-border);}.result .sentence{margin: 0;font: var(--af-type-ui-strong);}.result p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);}.warn{display: flex;align-items: flex-start;gap: var(--af-space-2);font: var(--af-type-ui);color: var(--af-text);}.warn af-icon{flex: none;color: var(--af-accent-text);}.delete{align-self: flex-start;}.error{margin: 0;font: var(--af-type-meta);color: var(--af-accent-text);}`],At=[0,1,2,3,4],Tt=[5,6],fe=300,te=(m,e,t)=>({days:m,start:e,end:t,rawStart:e,rawEnd:t}),Et=(m,e)=>m==="home"?"home":`${m}:${e}`;function Ft(m){return{name:m.name??"",windows:m.windows.map(e=>te([...e.days],e.start,e.end)),target:Et(m.target_type,m.target_id),enabled:m.enabled}}var ue=m=>m.filter(e=>e.dead_rotation_ids.length===0).reduce((e,t)=>e+Math.max(0,t.planned_7d_without_sleep-t.planned_7d),0),y=class extends N{constructor(...e){super(...e),this.open=false,this.plan=null,this.seed=null,this.frames=[],this.places=[],this.rotations=[],this.plans=[],this.draft={name:"",windows:[],target:"home",enabled:true},this.share=null,this.previewFrames=null,this.error="",this.opened=false,this.timer=0,this.pending=false,this.previewTimer=0}static{this.styles=St}willUpdate(e){e.has("open")&&this.open&&!this.opened&&(this.draft=Ft(this.plan??this.seed??{name:null,windows:[te([...H],"22:00","07:00")],target_type:"home",target_id:null,enabled:true}),this.share=null,this.previewFrames=null,this.error="",this.queuePreview()),e.has("open")&&(this.opened=this.open)}valid(e=this.draft){return e.windows.length>0&&e.windows.every(t=>t.days.length>0&&$(t.rawStart)!==null&&$(t.rawEnd)!==null)}toPlan(e=this.draft,t=e.enabled){const[s,i]=e.target.split(":");return{...this.plan?{id:this.plan.id}:{},name:e.name.trim()||null,origin_rotation_id:this.plan?.origin_rotation_id??null,target_type:s??"home",target_id:s==="home"?null:i??null,windows:e.windows.map(n=>({days:[...n.days].sort((o,l)=>o-l),start:$(n.rawStart)??n.start,end:$(n.rawEnd)??n.end})),enabled:t}}asPlan(e=this.draft){return{id:this.plan?.id??"draft",...this.toPlan(e)}}patch(e){this.draft={...this.draft,...e},this.queuePreview(),this.plan&&this.queueSave()}setWindow(e,t){this.patch({windows:this.draft.windows.map((s,i)=>i===e?{...s,...t}:s)})}queueSave(){this.pending=true,window.clearTimeout(this.timer),this.timer=window.setTimeout(()=>{this.flush()},fe)}async flush(){if(window.clearTimeout(this.timer),!(!this.pending||!this.plan||!this.valid())){this.pending=false;try{await this.deps.save(this.toPlan()),this.error=""}catch{this.error=a("sched.sleep.saveFailed")}}}queuePreview(){window.clearTimeout(this.previewTimer),this.previewTimer=window.setTimeout(()=>{this.runPreview()},fe)}async runPreview(){if(!(!this.open||!this.valid()))try{const[e,t]=await Promise.all([this.deps.preview(this.toPlan(this.draft,true)),this.deps.preview(this.toPlan(this.draft,false))]);this.previewFrames=e.frames,this.share=Math.max(0,ue(e.frames)-ue(t.frames))}catch{this.share=null}}async done(){if(this.plan){await this.flush(),b(this,"af-close");return}if(this.valid())try{const e=await this.deps.save(this.toPlan());b(this,"af-saved",{id:e.id}),b(this,"af-close")}catch{this.error=a("sched.sleep.saveFailed")}}async deletePlan(){if(!this.plan)return;const e=this.plan.id;try{await this.deps.remove(e),b(this,"af-deleted",{id:e}),b(this,"af-close")}catch{this.error=a("sched.sleep.deleteFailed")}}setDays(e,t){this.setWindow(e,{days:t})}setWhole(e,t){this.setWindow(e,t?{start:"00:00",end:"00:00",rawStart:"00:00",rawEnd:"00:00"}:{start:"22:00",end:"07:00",rawStart:"22:00",rawEnd:"07:00"})}normalise(e){const t=this.draft.windows[e];this.setWindow(e,{rawStart:$(t.rawStart)??t.rawStart,rawEnd:$(t.rawEnd)??t.rawEnd})}renderWindow(e,t){const s=e.start===e.end&&$(e.rawStart)===$(e.rawEnd)&&$(e.rawStart)!==null,i=$(e.rawStart)===null,n=$(e.rawEnd)===null,o=!s&&!i&&!n&&($(e.rawStart)??"")>($(e.rawEnd)??"");return r`<div class="win" role="group" aria-label=${a("sched.sleep.windowN",{n:t+1})}>
      ${this.draft.windows.length>1?r`<div class="win-head">${a("sched.sleep.windowN",{n:t+1})}
            <af-button variant="quiet" size="sm" @click=${()=>this.patch({windows:this.draft.windows.filter((l,h)=>h!==t)})}>${a("sched.sleep.removeWindow")}</af-button>
          </div>`:c}
      <div>
        <div class="label">${a("sched.sleep.edDays")}</div>
        <af-weekdays label=${a("sched.sleep.edDays")} .days=${e.days} @af-change=${l=>this.setDays(t,l.detail)}></af-weekdays>
      </div>
      <div class="quick">
        <af-button variant="quiet" size="sm" @click=${()=>this.setDays(t,[...H])}>${a("sched.sleep.edEvery")}</af-button>
        <af-button variant="quiet" size="sm" @click=${()=>this.setDays(t,At)}>${a("sched.sleep.edWork")}</af-button>
        <af-button variant="quiet" size="sm" @click=${()=>this.setDays(t,Tt)}>${a("sched.sleep.edWeekend")}</af-button>
      </div>
      <div class="times" @focusout=${()=>this.normalise(t)}>
        <af-field label=${a("sched.sleep.edFrom")} placeholder="22:00" ?disabled=${s} ?error=${i} .value=${e.rawStart} @af-input=${l=>this.setWindow(t,{rawStart:l.detail})}></af-field>
        <af-field label=${a("sched.sleep.edTo")} placeholder="7:00" ?disabled=${s} ?error=${n} .value=${e.rawEnd} @af-input=${l=>this.setWindow(t,{rawEnd:l.detail})}></af-field>
      </div>
      <af-switch .checked=${s} @af-change=${l=>this.setWhole(t,l.detail)}>${a("sched.sleep.edAllDay")}</af-switch>
      <p class="help ${i||n?"err":""}">${i||n?a("sched.sleep.invalidTime"):o?a("sched.sleep.edCross"):a("sched.sleep.edTimeHelp")}${o&&!(i||n)?r` <af-help topic="help.sleep.midnight"></af-help>`:c}</p>
    </div>`}renderScope(){const e=[{id:"home",label:a("sched.sleep.scopeHome")},...this.places.map(t=>({id:`place:${t.id}`,label:vt({target_type:"place",target_id:t.id},this.names,this.places)})),...this.frames.map(t=>({id:`frame:${t.info.device_id}`,label:t.info.name}))].map(t=>({...t,checked:t.id===this.draft.target}));return r`<div>
      <div class="label">${a("sched.sleep.edScope")}</div>
      <af-menu label=${a("sched.sleep.edScope")} .items=${e} @af-select=${t=>this.patch({target:t.detail.id})}>
        <af-list-item slot="trigger" class="scope">
          ${e.find(t=>t.checked)?.label??""}
          <af-icon slot="trailing" name="chevron-down"></af-icon>
        </af-list-item>
      </af-menu>
    </div>`}renderResult(){if(!this.valid())return c;const e=this.asPlan(),t=this.plan?this.plans.map(p=>p.id===e.id?e:p):[...this.plans,e],s=this.frames.map(p=>p.info.device_id),i={plans:t,holds:[],frames:this.previewFrames??[]},n=$e(i,this.rotations,this.places),o=n?.planId===e.id?n:null,l=o?this.rotations.find(p=>p.id===o.rotationId):void 0,h=e.windows.flatMap((p,u)=>{const v=ee(e,u,t,this.rotations,this.places,s);return v?[{i:u,gap:v}]:[]});return r`<div class="result">
      <p class="sentence">${xe(e,this.names)}</p>
      ${o?r`<div class="warn" role="alert"><af-icon name="alert" size="16"></af-icon><span>${a("sched.sleep.edNever",{name:l?.name||this.names.rotation(o.rotationId)})}</span></div>
            <p>${a("sched.sleep.edNeverHelp")}</p>
            ${o.fix?r`<af-button variant="quiet" size="sm" @click=${()=>this.setWindow(o.fix.windowIndex,{end:o.fix.end,rawEnd:o.fix.end})}>${a("sched.sleep.edNeverFix",{time:o.fix.end.replace(/^0/,"")})}</af-button>`:c}`:this.share===null?c:r`<p>${this.share===0?a("sched.sleep.edMarginalNone"):a("sched.sleep.edMarginal",{n:this.share})}</p>`}
      ${h.map(({i:p,gap:u})=>r`<p>${a("sched.sleep.gapMany",{from:this.clock(u.from),to:this.clock(u.to),frames:this.joined(u.deviceIds)})} ${a("sched.sleep.gapCost",{n:u.cost})}</p>
          <af-button variant="quiet" size="sm" @click=${()=>this.setWindow(p,{start:this.clock24(u.from),rawStart:this.clock24(u.from)})}>${a("sched.sleep.gapFix",{time:this.clock(u.from)})}</af-button>`)}
    </div>`}clock24(e){return`${String(Math.floor(e/60)).padStart(2,"0")}:${String(e%60).padStart(2,"0")}`}clock(e){return this.clock24(e).replace(/^0/,"")}joined(e){return new Intl.ListFormat(W(),{style:"long",type:"conjunction"}).format(e.map(t=>this.names.frame(t)))}render(){const e=this.draft,t=this.plan?a("sched.sleep.editTitle"):a("sched.sleep.newTitle");return r`<af-sheet ?open=${this.open} heading=${t} @af-close=${()=>{this.flush().then(()=>b(this,"af-close"))}}>
      <af-help slot="header-actions" topic="help.sleep.new" about=${a("sched.sleep.newTitle")}></af-help>
      <div class="form">
        <af-field label=${a("sched.sleep.edName")} helper=${a("sched.sleep.edNameHint")} placeholder=${ke(this.asPlan(),this.names,this.places)} .value=${e.name} @af-input=${s=>this.patch({name:s.detail})}></af-field>
        ${e.windows.map((s,i)=>this.renderWindow(s,i))}
        <af-button variant="quiet" size="sm" icon="plus" @click=${()=>this.patch({windows:[...e.windows,te([...H],"12:00","14:00")]})}>${a("sched.sleep.addWindow")}</af-button>
        ${this.renderScope()} ${this.renderResult()}
        ${this.plan?r`<af-button class="delete" variant="quiet" icon="trash" @click=${()=>{this.deletePlan()}}>${a("sched.sleep.del")}</af-button>`:c}
        ${this.error?r`<p class="error" role="alert">${this.error}</p>`:c}
      </div>
      <div slot="footer">
        ${this.plan?c:r`<af-button @click=${()=>b(this,"af-close")}>${a("action.cancel")}</af-button>`}
        <af-button variant=${this.plan?"secondary":"primary"} ?disabled=${!this.valid()} @click=${()=>{this.done()}}>${a("sched.sleep.done")}</af-button>
      </div>
    </af-sheet>`}};d([f({type:Boolean})],y.prototype,"open",void 0);d([f({attribute:false})],y.prototype,"plan",void 0);d([f({attribute:false})],y.prototype,"seed",void 0);d([f({attribute:false})],y.prototype,"frames",void 0);d([f({attribute:false})],y.prototype,"places",void 0);d([f({attribute:false})],y.prototype,"rotations",void 0);d([f({attribute:false})],y.prototype,"plans",void 0);d([f({attribute:false})],y.prototype,"names",void 0);d([f({attribute:false})],y.prototype,"deps",void 0);d([g()],y.prototype,"draft",void 0);d([g()],y.prototype,"share",void 0);d([g()],y.prototype,"previewFrames",void 0);d([g()],y.prototype,"error",void 0);y=d([R("af-sleep-editor")],y);var Rt=m=>`${m.getFullYear()}-${String(m.getMonth()+1).padStart(2,"0")}-${String(m.getDate()).padStart(2,"0")}`,It=864e5,x=class extends N{constructor(...e){super(...e),this.open=false,this.frames=[],this.places=[],this.rotations=[],this.now=new Date,this.back="",this.busy=false,this.error="",this.opened=false}static{this.styles=[P,I`.form{display: flex;flex-direction: column;gap: var(--af-space-4);}.help{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);}.result{margin: 0;padding-top: var(--af-space-4);border-top: var(--af-border);font: var(--af-type-ui-strong);}.skips-head{margin: 0;font: var(--af-type-ui-strong);}.skips{margin: 0;padding: 0;list-style: none;}.skips li{display: flex;justify-content: space-between;gap: var(--af-space-2);padding: var(--af-space-3) 0;border-bottom: var(--af-border);font: var(--af-type-ui);}.skips .n{color: var(--af-text-2);}.error{margin: 0;font: var(--af-type-meta);color: var(--af-accent-text);}`]}willUpdate(e){e.has("open")&&this.open&&!this.opened&&(this.back=Rt(new Date(this.now.getTime()+7*It)),this.error=""),e.has("open")&&(this.opened=this.open)}until(){const[e,t,s]=this.back.split("-").map(Number);return e&&t&&s?new Date(e,t-1,s):null}skipped(e){return this.frames.reduce((t,s)=>t+de(s.info.device_id,this.rotations,this.places,this.now,e),0)}async turnOn(){const e=this.until();if(e){this.busy=true,this.error="";try{await this.save(e.toISOString()),b(this,"af-close")}catch{this.error=a("sched.sleep.awayFailed")}finally{this.busy=false}}}render(){const e=this.until(),t=new Date(this.now.getFullYear(),this.now.getMonth(),this.now.getDate()+1),s=new Date(this.now.getFullYear()+1,this.now.getMonth(),this.now.getDate()),i=e?new Intl.DateTimeFormat(W(),{weekday:"long",day:"numeric",month:"long",...e.getFullYear()!==this.now.getFullYear()?{year:"numeric"}:{}}).format(e):"",n=e?new Intl.DateTimeFormat(W(),{day:"numeric",month:"long"}).format(e):"",o=e!==null&&e>=t&&e<=s;return r`<af-sheet ?open=${this.open} heading=${a("sched.sleep.away")} @af-close=${()=>b(this,"af-close")}>
      <af-help slot="header-actions" topic="help.sleep.away" about=${a("sched.sleep.away")}></af-help>
      <div class="form">
        <af-field label=${a("sched.sleep.awayBack")} type="date" helper=${i} .value=${this.back} ?error=${!o} @af-input=${l=>this.back=l.detail}></af-field>
        <p class="help">${a("sched.sleep.awayHelp")}</p>
        ${o?r`<p class="result">${a("sched.sleep.totalAway",{date:n,n:this.skipped(e)})}</p>`:c}
        ${o?r`<h3 class="skips-head">${a("sched.sleep.awayPerFrame")}</h3>
              <ul class="skips">
                ${this.frames.map(l=>r`<li><span>${this.names.frame(l.info.device_id)}</span><span class="n">${a("sched.sleep.awayFrameN",{n:de(l.info.device_id,this.rotations,this.places,this.now,e)})}</span></li>`)}
              </ul>`:c}
        ${this.error?r`<p class="error" role="alert">${this.error}</p>`:c}
      </div>
      <div slot="footer">
        <af-button variant="quiet" @click=${()=>b(this,"af-close")}>${a("action.cancel")}</af-button>
        <af-button variant="primary" ?disabled=${!o} ?loading=${this.busy} @click=${()=>{this.turnOn()}}>${a("sched.sleep.awayOn")}</af-button>
      </div>
    </af-sheet>`}};d([f({type:Boolean})],x.prototype,"open",void 0);d([f({attribute:false})],x.prototype,"names",void 0);d([f({attribute:false})],x.prototype,"frames",void 0);d([f({attribute:false})],x.prototype,"places",void 0);d([f({attribute:false})],x.prototype,"rotations",void 0);d([f({attribute:false})],x.prototype,"now",void 0);d([f({attribute:false})],x.prototype,"save",void 0);d([g()],x.prototype,"back",void 0);d([g()],x.prototype,"busy",void 0);d([g()],x.prototype,"error",void 0);x=d([R("af-sleep-away")],x);var me=`triggers:
  - trigger: state
    entity_id: zone.home
    to: "0"
    for: "00:30:00"
    id: leer
  - trigger: state
    entity_id: zone.home
    from: "0"
    not_to: ["unknown", "unavailable"]
    id: da
actions:
  - action: "{{ 'switch.turn_on' if trigger.id == 'leer' else 'switch.turn_off' }}"
    target:
      entity_id: {home}`,D=class extends N{constructor(...e){super(...e),this.open=false,this.frames=[],this.plans=[],this.ids=null,this.idsFailed=false,this.asked=0}static{this.styles=[P,I`.form{display: flex;flex-direction: column;gap: var(--af-space-5);}h3{margin: 0 0 var(--af-space-2);font: var(--af-type-ui-strong);}p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);}ul{margin: 0;padding: 0;list-style: none;}li{display: flex;align-items: flex-start;justify-content: space-between;gap: var(--af-space-2);padding: var(--af-space-2) 0;border-bottom: var(--af-border);}code{font: var(--af-type-code);color: var(--af-text);overflow-wrap: normal;}.id{min-width: 0;}.example{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-2);}pre{margin: 0;padding: var(--af-space-3) 0;border-top: var(--af-border);border-bottom: var(--af-border);font: var(--af-type-code);white-space: pre-wrap;overflow-wrap: anywhere;}`]}willUpdate(e){!e.has("open")||!this.open||(this.ids=null,this.idsFailed=false,this.fetchIds(++this.asked))}async fetchIds(e){try{const t=await this.load();e===this.asked&&(this.ids=t)}catch{e===this.asked&&(this.idsFailed=true)}}rows(e){const t=this.frames[0]?.info.device_id,s=t?e.frames[t]:void 0;return[e.home?{id:e.home,meta:a("sched.sleep.autoHome")}:null,...this.plans.map(i=>e.plans[i.id]?{id:e.plans[i.id],meta:a("sched.sleep.autoPlan",{name:i.name??i.id})}:null),s?.sleep?{id:s.sleep,meta:a("sched.sleep.autoFrame")}:null,s?.asleep?{id:s.asleep,meta:a("sched.sleep.autoSensor")}:null].filter(i=>i!==null)}renderRows(e){return r`<ul>
      ${e.map(t=>r`<li>
          <div class="id">
            <code>${t.id.split(".")[0]}.<wbr />${t.id.split(".")[1]}</code>
            <p>${t.meta}</p>
          </div>
          <af-icon-button icon="copy" size="sm" label=${a("sched.sleep.copyId",{id:t.id})} @click=${()=>this.copy(t.id)}></af-icon-button>
        </li>`)}
    </ul>`}render(){const e=this.ids?this.rows(this.ids):[],t=this.ids?.home??null,s=[{id:"artframe_studio.sleep",meta:a("sched.sleep.autoSleep")},{id:"artframe_studio.wake",meta:a("sched.sleep.autoWake")}];return r`<af-sheet ?open=${this.open} heading=${a("sched.sleep.autoTitle")} @af-close=${()=>b(this,"af-close")}>
      <af-help slot="header-actions" topic="help.automation.sleep" about=${a("sched.sleep.autoTitle")}></af-help>
      <div class="form">
        <p>${a("sched.sleep.autoIntro")}</p>
        <section>
          <h3>${a("sched.sleep.entities")}</h3>
          ${e.length?this.renderRows(e):this.ids||this.idsFailed?r`<p>${a("sched.sleep.idsMissing")}</p>`:r`<af-progress-line text=${a("sched.sleep.idsLoading")}></af-progress-line>`}
        </section>
        <section>
          <h3>${a("sched.sleep.services")}</h3>
          ${this.renderRows(s)}
        </section>
        ${t?r`<section class="example">
              <h3>${a("sched.sleep.autoExample")}</h3>
              <af-button @click=${()=>this.copy(me.replace("{home}",t))}>${a("sched.sleep.copyExample")}</af-button>
              <af-disclosure variant="inline" heading=${a("sched.sleep.yamlShow")}><pre>${me.replace("{home}",t)}</pre></af-disclosure>
            </section>`:c}
      </div>
    </af-sheet>`}};d([f({type:Boolean})],D.prototype,"open",void 0);d([f({attribute:false})],D.prototype,"frames",void 0);d([f({attribute:false})],D.prototype,"plans",void 0);d([f({attribute:false})],D.prototype,"copy",void 0);d([f({attribute:false})],D.prototype,"load",void 0);d([g()],D.prototype,"ids",void 0);d([g()],D.prototype,"idsFailed",void 0);D=d([R("af-sleep-automation")],D);var k=class extends N{constructor(...e){super(...e),this.name="",this.sentence="",this.status="",this.active=false,this.enabled=true,this.admin=false,this.narrow=false,this.gap=null,this.warning=null,this.suppress=false}static{this.styles=[P,I`:host{display: block;border-bottom: var(--af-border);}.row{display: grid;grid-template-columns: minmax(0, 1fr) auto auto;align-items: center;column-gap: var(--af-space-4);min-height: var(--af-space-16);padding-right: var(--af-space-2);}.main b{font: var(--af-type-ui-strong);}.main .sentence{text-wrap: pretty;}.status{font: var(--af-type-ui);font-variant-numeric: tabular-nums;color: var(--af-text-2);text-align: right;white-space: nowrap;}.status.active{color: var(--af-text);}.off .main{opacity: var(--af-dim-stale);}.extra{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-1);padding: 0 var(--af-space-4) var(--af-space-3);font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);}.extra p{margin: 0;text-wrap: pretty;}.warn{display: flex;align-items: flex-start;gap: var(--af-space-2);font: var(--af-type-ui);color: var(--af-text);}.warn af-icon{flex: none;margin-top: var(--af-space-0);color: var(--af-accent-text);}.inline-status{display: none;}:host([narrow]) .row{grid-template-columns: minmax(0, 1fr) auto;}:host([narrow]) .row > .status{display: none;}:host([narrow]) .inline-status{display: block;}`]}render(){return r`<div class="row ${this.enabled?"":"off"}" role="listitem">
        <af-list-item class="main" ?static=${!this.admin} @af-activate=${()=>b(this,"af-edit")}>
          <b>${this.name}</b>
          <span slot="meta" class="sentence">${this.sentence}</span>
          ${this.narrow?r`<span slot="meta" class="inline-status">${this.status}</span>`:c}
        </af-list-item>
        <span class="status ${this.active?"active":""}">${this.status}</span>
        ${this.admin?r`<af-switch .checked=${this.enabled} @af-change=${e=>b(this,"af-toggle",e.detail)}><span class="sr-only">${a("sched.sleep.planEnable",{name:this.name})}</span></af-switch>`:r`<span></span>`}
      </div>
      ${this.suppress?c:this.renderExtras()}`}renderExtras(){return!this.gap&&!this.warning?c:r`<div class="extra">
      ${this.gap?r`<p>${this.gap.text}</p>
            ${this.admin?r`<af-button variant="quiet" size="sm" @click=${()=>b(this,"af-gap-fix")}>${this.gap.fix}</af-button>`:c}`:c}
      ${this.warning?r`<div class="warn" role="alert"><af-icon name="alert" size="16"></af-icon><span>${this.warning.text}</span></div>
            ${this.warning.fix&&this.admin?r`<af-button variant="quiet" size="sm" @click=${()=>b(this,"af-warning-fix")}>${this.warning.fix}</af-button>`:c}`:c}
    </div>`}};d([f()],k.prototype,"name",void 0);d([f()],k.prototype,"sentence",void 0);d([f()],k.prototype,"status",void 0);d([f({type:Boolean})],k.prototype,"active",void 0);d([f({type:Boolean})],k.prototype,"enabled",void 0);d([f({type:Boolean})],k.prototype,"admin",void 0);d([f({type:Boolean,reflect:true})],k.prototype,"narrow",void 0);d([f({attribute:false})],k.prototype,"gap",void 0);d([f({attribute:false})],k.prototype,"warning",void 0);d([f({type:Boolean})],k.prototype,"suppress",void 0);k=d([R("af-sleep-plan-row")],k);var Nt=m=>({id:"",name:m,origin_rotation_id:null,target_type:"home",target_id:null,windows:[{days:[...H],start:"22:00",end:"07:00"}],enabled:true}),U=class extends N{constructor(...e){super(...e),this.now=new Date,this.suggested=false,this.announced=false,this.store=new we(this),this.size=new Q(this),this.sheet=null}static{this.styles=[P,I`:host{display: block;}section{margin-top: var(--af-section-gap);}.banner{display: grid;grid-template-columns: minmax(0, 1fr) auto;align-items: center;gap: var(--af-space-2) var(--af-space-4);margin-bottom: var(--af-section-gap);padding: var(--af-space-4) 0;border-top: var(--af-border);border-bottom: var(--af-border);}.banner .title{display: flex;align-items: center;gap: var(--af-space-2);margin: 0;font: var(--af-type-subhead);}.banner .meta{margin: var(--af-space-1) 0 0;font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);}:host([narrow]) .banner{grid-template-columns: minmax(0, 1fr);}:host([narrow]) .banner af-button{justify-self: start;}.head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-4);margin-bottom: var(--af-space-2);}h2{margin: 0;font: var(--af-type-section);}.list{border-top: var(--af-border);}.row{display: grid;grid-template-columns: minmax(0, 1fr) auto;align-items: center;column-gap: var(--af-space-4);min-height: var(--af-space-16);padding-right: var(--af-space-2);border-bottom: var(--af-border);}.row.plain af-list-item{min-width: 0;}.strip{max-width: var(--af-measure);margin: var(--af-space-4) 0;}af-empty{padding-block: var(--af-space-2) 0;justify-content: start;}.suggest{margin: var(--af-space-3) 0 0;font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);text-wrap: pretty;}`]}get names(){const e=this.store.value;return{frame:t=>e.frameName(t),place:t=>e.place(t)?.name??"",rotation:t=>{const s=e.state.rotations.find(i=>i.id===t);return s?.name||e.album(s?.album_id??"")?.name||""}}}get deps(){const e=this.store.value.actions;return{save:async t=>(await e.upsertSleepPlan(t)).plan,remove:t=>e.deleteSleepPlan(t),preview:t=>e.previewSleepPlan(t)}}updated(){this.toggleAttribute("narrow",this.size.value==="narrow")}toast(e,t){this.store.value.toast(a(e),t?{tone:t}:void 0)}async wake(){try{await this.store.value.actions.wake()}catch{this.toast("sched.sleep.wakeFailed","red")}}async endAway(){try{await this.store.value.actions.setAway(null)}catch{this.toast("sched.sleep.endAwayFailed","red")}}async toggle(e,t){try{await this.store.value.actions.setSleepPlanEnabled(e.id,t)}catch{this.toast("sched.sleep.toggleFailed","red"),this.requestUpdate()}}async rewrite(e,t,s){const i=e.windows.map((n,o)=>o===t?{...n,...s}:n);try{await this.store.value.actions.upsertSleepPlan({...e,windows:i})}catch{this.toast("sched.sleep.saveFailed","red")}}async copy(e){try{await navigator.clipboard.writeText(e),this.toast("sched.sleep.copied")}catch{this.toast("sched.sleep.copyFailed","red")}}statusOf(e){if(!e.enabled)return{text:a("sched.sleep.off"),active:false};const t=this.store.value.state.sleep,s=ht(e,t,this.now);if(s)return{text:a("sched.sleep.planUntil",{time:F(s)}),active:true};const i=e.windows.flatMap(n=>Array.from({length:8},(o,l)=>{const h=new Date(this.now.getFullYear(),this.now.getMonth(),this.now.getDate()+l),p=(h.getDay()+6)%7,u=mt({...n,days:[p]},p).find(v=>v.start>0||n.start==="00:00");return n.days.includes(p)&&u?new Date(h.getFullYear(),h.getMonth(),h.getDate(),0,u.start):null})).filter(n=>n!==null&&n>this.now).sort((n,o)=>n.getTime()-o.getTime())[0];return{text:i?a("sched.sleep.planFrom",{time:K(i,this.now)}):a("sched.sleep.off"),active:false}}renderBanner(e){const t=this.store.value.state.sleep;if(e==="hold"){const n=ce(t,this.now);return r`<div class="banner" role="status">
        <div>
          <p class="title"><af-icon name="moon" size="16"></af-icon>${a("sched.sleep.holdTitle")}</p>
          <p class="meta">${a("sched.sleep.holdMeta",{time:F(n.created_at)})} <af-help topic="help.sleep.hold" about=${a("sched.sleep.holdTitle")}></af-help></p>
        </div>
        <af-button variant="primary" @click=${()=>{this.wake()}}>${a("sched.sleep.wake")}</af-button>
      </div>`}const s=new Date(_e(t,this.now).until??this.now),i=ut(s);return r`<div class="banner" role="status">
      <div>
        <p class="title"><af-icon name="moon" size="16"></af-icon>${a("sched.sleep.awayTitle",{date:i})}</p>
        <p class="meta">${a("sched.sleep.awayRowMeta")} <af-help topic="help.sleep.away" about=${a("sched.sleep.away")}></af-help></p>
      </div>
      <af-button variant="primary" @click=${()=>{this.endAway()}}>${a("sched.sleep.endNow")}</af-button>
    </div>`}renderPlan(e,t){const s=this.store.value,i=this.names,n=s.state.sleep,o=s.state.frames.map(S=>S.info.device_id),l=e.windows.findIndex((S,Se)=>ee(e,Se,n.plans,s.state.rotations,s.state.places,o)),h=l>=0?ee(e,l,n.plans,s.state.rotations,s.state.places,o):null,p=this.statusOf(e),u=S=>F(new Date(2e3,0,1,Math.floor(S/60),S%60)),v=t?.planId===e.id?t:null,A=v?s.state.rotations.find(S=>S.id===v.rotationId):void 0,_=this.sheet?.kind==="edit"&&this.sheet.id===e.id;return r`<af-sleep-plan-row
      data-id=${e.id}
      ?admin=${s.state.isAdmin}
      ?narrow=${this.size.value==="narrow"}
      ?enabled=${e.enabled}
      ?active=${p.active}
      ?suppress=${_}
      name=${ke(e,i,s.state.places)}
      sentence=${xe(e,i)}
      status=${p.text}
      .gap=${h?{text:`${a("sched.sleep.gapMany",{from:u(h.from),to:u(h.to),frames:new Intl.ListFormat(W(),{style:"long",type:"conjunction"}).format(h.deviceIds.map(S=>i.frame(S)))})} ${a("sched.sleep.gapCost",{n:h.cost})}`,fix:a("sched.sleep.gapFix",{time:u(h.from)})}:null}
      .warning=${v?{text:a("sched.sleep.edNever",{name:A?.name||i.rotation(v.rotationId)}),fix:v.fix?a("sched.sleep.edNeverFix",{time:u(Number(v.fix.end.slice(0,2))*60+Number(v.fix.end.slice(3)))}):null}:null}
      @af-edit=${()=>this.sheet={kind:"edit",id:e.id}}
      @af-toggle=${S=>{this.toggle(e,S.detail)}}
      @af-gap-fix=${()=>h&&void this.rewrite(e,l,{start:`${String(Math.floor(h.from/60)).padStart(2,"0")}:${String(h.from%60).padStart(2,"0")}`})}
      @af-warning-fix=${()=>v?.fix&&void this.rewrite(e,v.fix.windowIndex,{end:v.fix.end})}
    ></af-sleep-plan-row>`}renderEmpty(){const e=this.store.value,t=e.state.isAdmin,s=this.size.value==="narrow",i=dt(e.state.frames,e.state.rotations,e.state.places);return r`<section>
      <div class="head"><h2>${a("sched.sleep.sleepTitle")}</h2></div>
      <af-empty tier="section" headline=${a("sched.sleep.emptyTitle")}>
        ${t?r`<af-button ?block=${s} @click=${()=>this.sheet={kind:"new",seed:Nt(a("sched.sleep.nightName"))}}>${a("sched.sleep.emptyNight")}</af-button>
            <af-button variant="quiet" ?block=${s} @click=${()=>this.sheet={kind:"new",seed:null}}>${a("sched.sleep.emptyOther")}</af-button>
            <af-button variant="quiet" ?block=${s} @click=${()=>this.sheet={kind:"away"}}>${a("sched.sleep.away")}</af-button>`:c}
        <af-help slot="help" text topic="help.sleep" about=${a("sched.sleep.sleepTitle")}></af-help>
      </af-empty>
      ${i?r`<p class="suggest">${a("sched.sleep.emptySuggest",{skipped:i.skipped,planned:i.planned})}</p>`:c}
    </section>`}renderSheets(){const e=this.store.value,t=e.state,s=this.sheet,i=s?.kind==="edit"?t.sleep.plans.find(n=>n.id===s.id)??null:null;return r`<af-sleep-editor
        ?open=${t.isAdmin&&(s?.kind==="edit"||s?.kind==="new")}
        .plan=${i}
        .seed=${s?.kind==="new"?s.seed:null}
        .frames=${t.frames}
        .places=${t.places}
        .rotations=${t.rotations}
        .plans=${t.sleep.plans}
        .names=${this.names}
        .deps=${this.deps}
        @af-close=${()=>this.sheet=null}
      ></af-sleep-editor>
      <af-sleep-away
        ?open=${s?.kind==="away"}
        .names=${this.names}
        .frames=${t.frames}
        .places=${t.places}
        .rotations=${t.rotations}
        .now=${this.now}
        .save=${async n=>{await e.actions.setAway(n)}}
        @af-close=${()=>this.sheet=null}
      ></af-sleep-away>
      <af-sleep-automation ?open=${s?.kind==="auto"} .frames=${t.frames} .plans=${t.sleep.plans} .copy=${n=>{this.copy(n)}} .load=${()=>this.store.value.actions.sleepEntityIds()} @af-close=${()=>this.sheet=null}></af-sleep-automation>`}render(){const e=this.store.value.state,t=e.sleep,s=Z(t,this.now),i=ct({frames:e.frames,rotations:e.rotations,places:e.places,sleep:t,names:this.names,now:this.now}),n=$e(t,e.rotations,e.places),o=e.isAdmin;return r`${s==="hold"||s==="away"?this.renderBanner(s):c}
      ${s==="empty"&&this.suggested?c:r`<af-sleep-day-line
        .rows=${i}
        mode=${s}
        .now=${this.now}
        ?announced=${this.announced}
        summary=${s==="empty"?"":lt(s,i,t,this.now)}
        .battery=${s==="plans"?ft(i,t,e.frames,this.now):[]}
        holdSince=${s==="hold"?F(ce(t,this.now).created_at):""}
      ></af-sleep-day-line>`}
      <slot name="schedules"></slot>
      ${s==="empty"?this.suggested?c:this.renderEmpty():r`<section>
            <div class="head">
              <h2>${a("sched.sleep.sleepTitle")} <af-help topic="help.sleep" about=${a("sched.sleep.sleepTitle")}></af-help></h2>
              ${o?r`<af-button size="sm" @click=${()=>this.sheet={kind:"new",seed:null}}>${a("sched.sleep.addSleep")}</af-button>`:c}
            </div>
            <div class="list" role="list" aria-label=${a("sched.sleep.sleepTitle")}>
              ${t.plans.map(l=>this.renderPlan(l,n))}
              ${s!=="away"&&o?r`<div class="row" role="listitem">
                    <af-list-item static><b>${a("sched.sleep.away")}</b><span slot="meta">${a("sched.sleep.awayRowMeta")} <af-help topic="help.sleep.away" about=${a("sched.sleep.away")}></af-help></span></af-list-item>
                    <af-button @click=${()=>this.sheet={kind:"away"}}>${a("sched.sleep.awayRowBtn")}</af-button>
                  </div>`:c}
              <div class="row plain" role="listitem">
                <af-list-item @af-activate=${()=>this.sheet={kind:"auto"}}>
                  <b>${a("sched.sleep.autoTitle")}</b><span slot="meta">${a("sched.sleep.autoMeta")}</span><af-icon slot="trailing" name="chevron-right"></af-icon>
                </af-list-item>
              </div>
            </div>
          </section>`}
      ${this.renderSheets()}`}};d([f({attribute:false})],U.prototype,"now",void 0);d([f({type:Boolean})],U.prototype,"suggested",void 0);d([f({type:Boolean})],U.prototype,"announced",void 0);d([g()],U.prototype,"sheet",void 0);U=d([R("af-sleep-section")],U);var M=m=>F(new Date(2e3,0,1,Math.floor(m/60),m%60)),Pt=900;function qt(m){const e=z(G),t=z(J);return m<=e?{a:m/e,b:0}:m>=t?{a:1+(m-t)/(ae-t),b:1}:{a:1,b:(m-e)/(t-e)}}var ve=m=>{const e=qt(m);return`--a:${e.a};--b:${e.b}`},B=class extends N{constructor(...e){super(...e),this.lanes=[],this.names={},this.recipes={},this.now=new Date,this.narrow=false,this.tight=false}static{this.styles=[P,gt,I`:host{--_tail: calc(var(--af-thumb-md) * var(--_wmax, 1) / 2 + var(--af-space-2));display: block;container-type: inline-size;}h3{margin: 0;font: var(--af-type-subhead);}.head p{margin: var(--af-space-1) 0 0;font: var(--af-type-meta);color: var(--af-text-2);}.lanes{display: grid;grid-template-columns: auto var(--af-tl-name) minmax(0, 1fr);column-gap: var(--af-space-4);margin-top: var(--af-space-4);}.lane{display: grid;grid-column: 1 / -1;grid-template-columns: subgrid;align-items: start;padding-block: var(--af-space-4);border-top: var(--af-border);}.lane > .now, .lane > .who{padding-top: var(--af-space-3);}.who{display: flex;flex-direction: column;gap: var(--af-space-0);min-width: 0;}b{font: var(--af-type-ui-strong);overflow-wrap: anywhere;}.who span, .nowt{font: var(--af-type-meta);color: var(--af-text-2);}.track{position: relative;display: grid;padding-top: var(--af-space-3);}.line{position: absolute;top: 0;height: 0;border-top: var(--af-line-w) solid var(--af-line-strong);}.line.quiet{border-top-style: dotted;opacity: var(--af-dim-stale);}.line.q1{left: 0;width: var(--_tail);}.line.day{left: var(--_tail);right: var(--_tail);}.line.q2{right: 0;width: var(--_tail);}.stem{position: absolute;top: 0;bottom: calc(1lh + var(--af-space-1));font: var(--af-type-caption);width: var(--af-line-w);background: var(--af-text);}.track .stem{left: calc(var(--_tail) * var(--a) + (100% - 2 * var(--_tail)) * var(--b));}.slot{grid-area: 1 / 1;justify-self: start;display: flex;flex-direction: column;align-items: center;gap: var(--af-space-1);margin-inline-start: calc(var(--_tail) * var(--a) + (100% - 2 * var(--_tail)) * var(--b));transform: translateX(-50%);font: var(--af-type-caption);color: var(--af-text-2);transition: opacity var(--af-dur-base) var(--af-ease-std);}.slot.past .th{opacity: var(--af-dim-stale);}.th{width: calc(var(--af-thumb-md) * var(--_wf));aspect-ratio: var(--_a);overflow: hidden;border-radius: var(--af-radius-xs);box-shadow: inset 0 0 0 var(--af-line-w) var(--af-image-hairline);}.th af-image{width: 100%;height: 100%;}.now{padding-inline-start: var(--af-space-1);}.now .th{box-shadow: 0 0 0 var(--af-space-0) var(--af-surface-ground), 0 0 0 var(--af-space-1) var(--af-text);}.lanes.strips{display: block;}.strips .lane{display: block;}.strips .head-row{display: grid;grid-template-columns: calc(var(--af-thumb-md) * var(--_wmax) + var(--af-space-1)) minmax(0, 1fr);align-items: center;column-gap: var(--af-space-3);}.strips .now, .strips .who{padding-top: 0;}.strip{--_cell: min((100cqw - var(--af-space-8)) / 5, var(--af-thumb-lg));position: relative;display: grid;grid-template-columns: repeat(5, var(--_cell));width: fit-content;align-items: start;gap: var(--af-space-2);margin-top: var(--af-space-3);}.cell{display: flex;flex-direction: column;gap: var(--af-space-1);align-items: center;font: var(--af-type-caption);color: var(--af-text-2);}.cell .th{width: 100%;}.cell.past .th{opacity: var(--af-dim-stale);}.strip .stem{top: calc(var(--af-space-1) * -1);bottom: auto;height: calc(var(--_cell) / var(--_a) + var(--af-space-2));left: calc(var(--p) * 1%);}.quiet-note{display: flex;align-items: center;gap: var(--af-space-3);margin: 0;padding-top: var(--af-space-4);border-top: var(--af-border);font: var(--af-type-meta);color: var(--af-text-2);}.quiet-note i{flex: none;width: var(--af-space-6);border-top: var(--af-line-w) dotted var(--af-line-strong);}`]}connectedCallback(){super.connectedCallback(),this.observer=new ResizeObserver(()=>{const e=this.clientWidth;this.tight=e>0&&e<Pt}),this.observer.observe(this)}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect()}willUpdate(){this.style.setProperty("--_wmax",String(Math.max(1,...this.lanes.map(e=>oe(e.aspect).w))))}slotImage(e,t){const s=st(t.image,e,this.recipes[t.image.id]??null);return bt(t.image,s.aspect,{focal:s.focal,zoom:s.zoom,fit:s.fit,label:t.image.title??""})}nowTile(e){return r`<div class="now">${e.now?r`<div class="th"><af-image src=${e.now.url} avg-color=${e.now.avgColor} alt=${e.now.title??""}></af-image></div>`:c}</div>`}who(e,t,s){return r`<div class="who">
      <b>${t}</b>${e.now?.title?r`<span>${a("sched.sug.shows",{title:e.now.title})}</span>`:c}<span class="nowt">${a("sched.sug.now",{time:M(s)})}</span>
    </div>`}track(e,t){return r`<div class="track" role="img" aria-label=${a("sched.sug.laneLabel",{frame:this.names[e.deviceId]??"",times:e.slots.map(s=>M(s.at)).join(", ")})}>
      <span class="line quiet q1"></span>
      <span class="line day"></span>
      <span class="line quiet q2"></span>
      ${e.slots.map(s=>r`<div class="slot ${s.at<t?"past":""}" style=${ve(s.at)}><div class="th">${this.slotImage(e,s)}</div><span>${M(s.at)}</span></div>`)}
      <i class="stem" style=${ve(t)}></i>
    </div>`}strip(e,t){const s=e.slots[0].at,i=e.slots[e.slots.length-1].at,n=Math.min(e.slots.length-2,Math.max(0,e.slots.filter(h=>h.at<=t).length-1)),o=Math.min(1,Math.max(0,(t-e.slots[n].at)/180)),l=t<=s?0:t>=i?100:(n+.5+o)/e.slots.length*100;return r`<div class="strip">
      ${e.slots.map(h=>r`<div class="cell ${h.at<t?"past":""}"><div class="th">${this.slotImage(e,h)}</div><span>${M(h.at)}</span></div>`)}
      <i class="stem" style=${`--p:${l}`}></i>
    </div>`}render(){const e=ye(this.now),t=this.narrow||this.tight,s=this.lanes.map(i=>oe(i.aspect));return r`<div class="head">
        <h3>${a("sched.sug.title")}</h3>
        <p>${a("sched.sug.sub",{every:180/60,from:M(z(J)),to:M(z(G))})}</p>
      </div>
      <div class="lanes ${t?"strips":""}">
        ${this.lanes.map((i,n)=>{const o=this.names[i.deviceId]??"",l=`--_a:${i.aspect};--_wf:${s[n].w}`;return r`<div class="lane" role="group" aria-label=${o} style=${l}>
            ${t?r`<div class="head-row">${this.nowTile(i)}${this.who(i,o,e)}</div>
                  ${this.strip(i,e)}`:r`${this.nowTile(i)}${this.who(i,o,e)}${this.track(i,e)}`}
          </div>`})}
      </div>
      <p class="quiet-note"><i></i>${a("sched.sug.quietAll",{from:M(z(J)),to:M(z(G))})}</p>`}};d([f({attribute:false})],B.prototype,"lanes",void 0);d([f({attribute:false})],B.prototype,"names",void 0);d([f({attribute:false})],B.prototype,"recipes",void 0);d([f({attribute:false})],B.prototype,"now",void 0);d([f({type:Boolean,reflect:true})],B.prototype,"narrow",void 0);d([g()],B.prototype,"tight",void 0);B=d([R("af-schedule-suggestion")],B);var ge=200,be=40,C=class extends N{constructor(...e){super(...e),this.basePath="",this.store=new we(this),this.size=new Q(this),this.selected="",this.tick=Date.now(),this.timer=0,this.activity=new Me(this,{activate:()=>{this.tick=Date.now(),this.timer=window.setInterval(()=>this.tick=Date.now(),3e4)},deactivate:()=>window.clearInterval(this.timer)}),this.known=null,this.fresh=new Set,this.lastRotation=null,this.requested=new Set,this.toolbarSig="",this.adopting=false,this.previewRecipes={},this.recipeAsked=new Set,this.sugAlbum=""}static{this.styles=yt}connectedCallback(){super.connectedCallback()}disconnectedCallback(){super.disconnectedCallback()}get editorId(){return this.route?.params[0]??null}go(e){b(this,"af-navigate",`${this.basePath}${e}`)}album(e){return this.store.value.album(e)}coverOf(e){if(!e)return;const t=this.store.value;return(e.cover_image_id?t.image(e.cover_image_id):void 0)??t.library({album:e.id})?.images[0]}cover(e){const t=this.coverOf(e);return t?r`<af-image class="cover" slot="leading" thumb=${t.thumb_url} avg-color=${t.avg_color} edge-light eager></af-image>`:r`<span class="cover bare" slot="leading"><af-icon name="album"></af-icon></span>`}ensureLibraryTotal(){const e=this.store.value;this.editorId&&e.state.isAdmin&&e.state.status==="ready"&&e.state.albums.length===0&&!e.library({})&&e.loadLibrary({},false,1).catch(()=>{})}ensureCovers(){const e=this.store.value;for(const t of e.state.albums)this.requested.has(t.id)||this.coverOf(t)||t.image_ids.length===0||(this.requested.add(t.id),e.loadLibrary({album:t.id},false,1).catch(()=>{}))}willUpdate(){const e=new Set(this.store.value.state.rotations.map(i=>i.id));if(this.known===null)this.store.value.state.status==="ready"&&(this.known=e);else{for(const i of e)this.known.has(i)||this.fresh.add(i);this.known=e}const t=this.editorId,s=t&&t!=="new"?this.store.value.state.rotations.find(i=>i.id===t):void 0;s&&(this.lastRotation=s)}syncToolbar(){const e=this.store.value.state,t=this.size.value==="narrow"&&e.isAdmin&&e.status==="ready"?{actions:[{id:"new",icon:"plus",label:a("sched.new"),onSelect:()=>this.go("/schedules/new")}]}:null,s=Be(t);s!==this.toolbarSig&&(this.toolbarSig=s,b(this,We,t))}get previewQuery(){const e=this.store.value,t=V(e.state.albums,this.sugAlbum);if(!t)return{};const s=e.library({album:t.id});return s?.done&&s.images.length===0?{}:{album:t.id}}get suggesting(){const e=this.store.value.state;return e.status==="ready"&&e.rotations.length===0&&Z(e.sleep,new Date(this.tick))==="empty"&&e.frames.some(t=>t.status?.online!==false)}ensurePreviewImages(){if(!this.suggesting)return;const e=this.store.value,t=e.library(this.previewQuery);t&&(t.loading||t.done||t.error||t.images.length>=be)||e.loadLibrary(this.previewQuery,!!t,be).catch(()=>{})}ensurePreviewRecipes(){if(!this.suggesting)return;const e=this.store.value,t=e.library(this.previewQuery),s=t?le(e.state.frames,t.images):null;for(const i of new Set(s?.lanes.flatMap(n=>n.slots.map(o=>o.image.id))??[]))this.recipeAsked.has(i)||(this.recipeAsked.add(i),e.actions.getEdit(i).then(n=>this.previewRecipes={...this.previewRecipes,[i]:n.recipe}).catch(()=>{}))}updated(e){if(this.ensurePreviewImages(),this.ensurePreviewRecipes(),this.syncToolbar(),this.ensureLibraryTotal(),this.ensureCovers(),this.fresh.size){const t=[...this.fresh];this.fresh.clear(),t.forEach((s,i)=>{const n=this.renderRoot.querySelector(`[data-id="${s}"]`);n&&ie(n,[{opacity:0,transform:`scale(${De.press})`},{opacity:1,transform:"none"}],{duration:re.base,easing:se.out,delay:Math.min(i,8)*30,fill:"backwards"})})}}async toggle(e,t){try{await this.store.value.actions.setRotationEnabled(e.id,t)}catch{this.store.value.toast(a("sched.toast.toggleFailed"),{tone:"red"}),this.requestUpdate()}}async duplicate(e){const{id:t,...s}=e;try{await this.store.value.actions.upsertRotation(s),this.store.value.toast(a("sched.toast.duplicated"))}catch{this.store.value.toast(a("sched.toast.saveFailed"),{tone:"red"})}}async deleteRotation(e){const t=this.store.value,s=this.renderRoot.querySelector(`[data-id="${e.id}"]`);s&&await ie(s,[{opacity:1,transform:"none"},{opacity:0,transform:`translateX(-${Ee.sibling}px)`}],{duration:Math.round(re.base*.75),easing:se.in});try{await t.actions.deleteRotation(e.id)}catch{s?.getAnimations().forEach(o=>o.cancel()),t.toast(a("sched.toast.deleteFailed"),{tone:"red"});return}this.selected===e.id&&(this.selected="");const{id:i,...n}=e;t.toast(a("sched.toast.deleted"),{action:{label:a("action.undo"),run:()=>{t.actions.upsertRotation(n).catch(()=>t.toast(a("sched.toast.saveFailed"),{tone:"red"}))}}})}async resume(e,t){try{await this.store.value.actions.frameCommand(e,t)}catch{this.store.value.toast(a("sched.toast.resumeFailed"),{tone:"red"})}}async resumeAll(){try{await Promise.all(this.store.value.state.rotations.filter(e=>!e.enabled).map(e=>this.store.value.actions.setRotationEnabled(e.id,true)))}catch{this.store.value.toast(a("sched.toast.toggleFailed"),{tone:"red"})}}onMenu(e,t){t==="edit"?this.go(`/schedules/${e.id}`):t==="duplicate"?this.duplicate(e):t==="delete"&&this.deleteRotation(e)}onSaved(e){this.selected=e.detail.id,this.store.value.toast(a(e.detail.created?"sched.toast.created":"sched.toast.saved"),{tone:"green"}),this.go("/schedules")}names(e){const t=this.store.value;if(e.target_type==="frame")return[t.frameName(e.target_id)];const s=t.place(e.target_id);return s?[s.name]:[]}frameNames(e){const t=this.store.value;return j(e,t.state.places,t.state.rotations).map(s=>t.frameName(s))}notice(e,t,s,i="help.schedules.paused"){return this.size.value!=="narrow"?r`<af-notice tone=${e} text=${t} help=${i}>${s?s(false):c}</af-notice>`:r`<af-notice tone=${e} text=${t} help=${i}></af-notice>${s?r`<div class="note-action">${s(true)}</div>`:c}`}notes(e){const t=this.store.value,s=t.state.isAdmin,i=[],n=this.album(e.album_id);e.source==="albums"&&e.mode!=="static"&&(n?n.image_ids.length===0&&i.push(this.notice("warning",a("sched.row.albumEmpty",{album:n.name}),l=>r`<af-button ?block=${l} size=${l?"md":"sm"} @click=${()=>this.go(`/library/album/${encodeURIComponent(n.id)}`)}>${a("sched.row.fillAlbum")}</af-button>`)):i.push(this.notice("danger",a("sched.row.noAlbum.text"),s?l=>r`<af-button ?block=${l} size=${l?"md":"sm"} @click=${()=>this.go(`/schedules/${e.id}`)}>${a("sched.row.chooseAlbum")}</af-button>`:null)));const o=j(e,t.state.places,t.state.rotations);for(const l of o){const h=t.frame(l)?.status;h?.online===false&&i.push(this.notice("danger",a("sched.row.offline",{n:1,frames:t.frameName(l),time:F(h.observed_at)}),null,"help.frame.offline"))}for(const l of o){const h=t.frame(l)?.schedule_paused,p=t.frame(l)?.temporary,u=h?.until??p?.until;u&&e.enabled&&i.push(this.notice("warning",a("sched.row.paused",{time:F(u)}),s?v=>r`<af-button ?block=${v} size=${v?"md":"sm"} icon="play" @click=${()=>{this.resume(l,h?"resume_schedule":"restore")}}>${a("sched.row.resumeNow")}</af-button>`:null,"help.schedules.shifts"))}return i}renderRow(e){const t=this.store.value,s=t.state.isAdmin,i=this.album(e.album_id),{text:n,cls:o}=this.when(e),l=Le(e,this.names(e)),h=this.notes(e);return r`<div class="row ${e.enabled?"":"off"}" data-id=${e.id} role="listitem">
      <af-list-item class="main" ?selected=${this.selected===e.id} @af-activate=${()=>s?this.go(`/schedules/${e.id}`):this.selected=e.id}>
        ${this.cover(i)}
        <b>${e.name||i?.name||a("sched.row.noAlbum")}</b>
        <span slot="meta" class="lines">
          <span class="sum">${e.source==="albums"&&e.mode!=="static"?Ue(e,i?.name??""):nt(e,t.state.albums,false)}</span>
          <span class="targets">${l}</span>
          <span class="run-inline ${o}">${n}</span>
          ${this.neverNote(e)}
        </span>
      </af-list-item>
      <div class="run ${o}">${n}</div>
      ${s?r`<af-switch .checked=${wt(e.enabled)} @af-change=${p=>{this.toggle(e,p.detail)}}><span class="sr-only">${a("sched.row.enable",{name:e.name||i?.name||""})}</span></af-switch>
            <af-menu
              label=${a("action.more")}
              .items=${[{id:"edit",label:a("sched.menu.edit"),icon:"edit"},{id:"duplicate",label:a("sched.menu.duplicate"),icon:"copy"},{id:"delete",label:a("sched.menu.delete"),icon:"trash",destructive:true}]}
              @af-select=${p=>this.onMenu(e,p.detail.id)}
            >
              <af-icon-button slot="trigger" icon="more" label=${a("action.more")}></af-icon-button>
            </af-menu>`:r`<span></span><span></span>`}
      ${h.length?r`<div class="notes">${h}</div>`:c}
    </div>`}when(e){const t=this.store.value,s=new Date(this.tick);if(!e.enabled)return{text:a("sched.row.off"),cls:"paused"};const i=t.state.sleep,n=j(e,t.state.places,t.state.rotations);if(i.frames.some(p=>p.dead_rotation_ids.includes(e.id)))return{text:a("sched.sleep.never"),cls:"paused"};if(t.budgetExhausted())return{text:a("sched.row.spent"),cls:"spent"};const o=Z(i,s),l=_e(i,s);if(o==="away"&&l&&n.some(p=>he(l,p,t.state.places)))return{text:a("sched.sleep.planFrom",{time:new Intl.DateTimeFormat(W(),{day:"numeric",month:"long"}).format(new Date(l.until??s))}),cls:"paused"};if(i.holds.some(p=>p.source!=="away"&&(p.until===null||Date.parse(p.until)>s.getTime())&&n.some(u=>he(p,u,t.state.places))))return{text:a("sched.sleep.afterWake"),cls:"paused"};const h=n.map(p=>pt(e,p,s,i.plans,t.state.places)).filter(p=>p!==null).sort((p,u)=>p.at.getTime()-u.at.getTime())[0];return h?{text:K(h.at,s),cls:""}:{text:a("sched.row.off"),cls:"paused"}}renderList(){const{rotations:e,isAdmin:t}=this.store.value.state;if(e.length===0)return this.suggesting?this.renderSuggestion():this.renderPlainEmpty();const s=r`<div class="list" role="list" aria-label=${a("sched.title")}>${e.map(i=>this.renderRow(i))}</div>`;return r`${this.renderStatement()}${s}`}renderPlainEmpty(){const{isAdmin:e}=this.store.value.state;return r`<div class="none">
      <div class="sub-head"><h2>${a("sched.sleep.schedules")}</h2></div>
      <af-empty tier="section" headline=${a("sched.empty.title")} text=${a(e?"sched.empty.text":"sched.empty.nonAdmin.text")}>
        ${e?r`<af-button ?block=${this.size.value==="narrow"} @click=${()=>this.go("/schedules/new")}>${a("sched.empty.action")}</af-button>`:c}
        <af-help slot="help" text topic="help.schedules"></af-help>
      </af-empty>
    </div>`}async albumFromAll(){const e=this.store.value;e.invalidateLibrary({});let t=await e.loadLibrary({},false,ge);for(;!t.done&&!t.error&&!t.loading;)t=await e.loadLibrary({},true,ge);if(!t.done)throw new Error(t.error??"library incomplete");return e.actions.createAlbum(a("sched.ed.albumAllName"),t.images.map(s=>s.id))}renderSugAlbum(){const{albums:e}=this.store.value.state,t=V(e,this.sugAlbum),s=e.filter(i=>i.image_ids.length>0);return s.length===0?r`<p class="sug-album">${a("sched.sug.allImages",{album:a("sched.ed.albumAllName")})}</p>`:s.length===1&&t?r`<p class="sug-album">${a("sched.sug.fromAlbum",{album:t.name})}</p>`:r`<div class="sug-album">
      <span>${a("sched.sug.imagesFrom")}</span>
      <af-menu
        label=${a("sched.ed.album")}
        .items=${[...s.map(i=>({id:i.id,label:`${i.name} (${i.image_ids.length})`,checked:i.id===t?.id})),{id:"all",label:a("sched.ed.albumAllName"),checked:!t}]}
        @af-select=${i=>this.sugAlbum=i.detail.id}
      >
        <af-button slot="trigger" variant="quiet" trailing-icon="chevron-down">${t?.name??a("sched.ed.albumAllName")}</af-button>
      </af-menu>
    </div>`}renderSuggestion(){const e=this.store.value,{isAdmin:t,frames:s,albums:i}=e.state,n=this.size.value==="narrow",o=r`<af-empty headline=${a("sched.sug.head")} text=${a("sched.sug.text")}><af-help slot="help" text topic="help.schedules.suggestion"></af-help></af-empty>`,l=e.library(this.previewQuery);if(l?.done&&l.images.length===0)return r`<div class="none"><af-empty headline=${a("sched.sug.noImages.title")} text=${a("sched.sug.noImages.text")}>
        ${t?r`<af-button ?block=${n} @click=${()=>this.go("/library")}>${a("sched.sug.noImages.action")}</af-button>`:c}
        <af-help slot="help" text topic="help.schedules"></af-help>
      </af-empty></div>`;const h=l?le(s,l.images):null;if(!h)return r`<div class="none">${o}</div>`;const p=e.budgetExhausted(),u=it(h,p),v=O(h.offline.map(_=>e.frameName(_))),A=Object.fromEntries(h.lanes.map(_=>[_.deviceId,e.frameName(_.deviceId)]));return r`<div class="none">${o}</div>
      <af-schedule-suggestion .lanes=${h.lanes} .names=${A} .recipes=${this.previewRecipes} .now=${new Date(this.tick)} ?narrow=${n}></af-schedule-suggestion>
      ${t?r`${this.renderSugAlbum()}
            <div class="sug-actions">
              <af-button
                ?block=${n}
                variant="primary"
                icon="plus"
                ?loading=${this.adopting}
                ?disabled=${!u}
                disabled-reason=${p?a("sched.sug.budget"):""}
                @click=${()=>{this.adopt(h)}}
                >${a("sched.sug.adopt")}</af-button
              >
              <af-button ?block=${n} @click=${()=>this.go("/schedules/new")}>${a("sched.sug.manual")}</af-button>
            </div>
            <p class="sug-note">${p?a("sched.sug.budget"):a("sched.sug.after")}</p>`:r`<p class="sug-note">${a("sched.empty.nonAdmin.text")}</p>`}
      ${h.offline.length?r`<p class="sug-note">${a(h.offline.length===1?"sched.sug.offline.one":"sched.sug.offline.many",{names:v})}</p>`:c}`}async adopt(e){if(this.adopting)return;this.adopting=true;const t=this.store.value;try{const s=V(t.state.albums,this.sugAlbum)??await this.albumFromAll();await this.adoptParts(s.id,e.lanes.map(i=>i.deviceId),true)}catch{t.toast(a("sched.toast.saveFailed"),{tone:"red"})}finally{this.adopting=false}}async adoptParts(e,t,s){const i=this.store.value,n=[];for(const p of t)try{await i.actions.upsertRotation(rt(e,p))}catch{n.push(p)}const o=t.length>0&&n.length===t.length;let l=s&&o;if(s&&!o)try{await i.actions.upsertSleepPlan(ot())}catch{l=true}if(n.length===0&&!l){i.toast(a("sched.toast.created"),{tone:"green"});return}const h=o?a("sched.toast.adoptFailed"):[n.length?a("sched.toast.adoptFrames",{frames:O(n.map(p=>i.frameName(p)))}):"",l?a("sched.toast.adoptNight"):""].filter(Boolean).join(" ");i.toast(h,{tone:"red",action:{label:a("action.retry"),run:()=>{this.adoptParts(e,n,l)}}})}renderStatement(){const e=this.store.value,{rotations:t,isAdmin:s}=e.state,i=new Date(this.tick);if(e.budgetExhausted())return c;if(t.every(o=>!o.enabled))return r`<af-empty tier="section" headline=${a("sched.allPaused.text")}>
        ${s?r`<af-button variant="primary" icon="play" ?block=${this.size.value==="narrow"} @click=${()=>{this.resumeAll()}}>${a("sched.allPaused.action")}</af-button>`:c}
        <af-help slot="help" text topic="help.schedules.paused"></af-help>
      </af-empty>`;const n=this.noMoreToday(i);return n?r`<af-empty tier="section" headline=${n}></af-empty>`:c}noMoreToday(e){const t=this.store.value,s=pe(t.state.rotations,t.state.places,t.state.sleep,e);if(!s||Ge(s.at,e)<1)return"";const i=O(s.groups.flatMap(n=>n.deviceIds).map(n=>t.frameName(n)));return a("sched.agenda.none",{when:Xe(s.at,e),frames:i})}renderSkeleton(){return r`<div class="skel-card">${[0,1,2].map(()=>r`<af-skeleton></af-skeleton>`)}</div>
      <div class="list">${[0,1,2].map(()=>r`<div class="skel-row"><af-skeleton></af-skeleton><af-skeleton></af-skeleton><af-skeleton></af-skeleton></div>`)}</div>`}fact(){const e=this.store.value,t=new Date(this.tick),s=pe(e.state.rotations,e.state.places,e.state.sleep,t);if(!s)return"";const i=s.groups.map(n=>a("sched.sleep.nextWho",{frames:O(n.deviceIds.map(o=>e.frameName(o))),album:this.album(n.albumId)?.name??""})).join(", ");return a("sched.sleep.next",{time:K(s.at,t),who:i})}renderEditor(){const e=this.store.value,t=this.editorId,s=!!t&&e.state.isAdmin&&(t==="new"||e.state.rotations.some(l=>l.id===t)),i=t&&t!=="new"?e.state.rotations.find(l=>l.id===t)??this.lastRotation:t==="new"?null:this.lastRotation,n={preview:l=>e.actions.previewRotationUsage(l),save:l=>e.actions.upsertRotation(l),cover:l=>this.coverOf(l),libraryTotal:()=>e.library({})?.total??null,albumFromAll:()=>this.albumFromAll()},o=t==="new"?this.route?.query.frame:void 0;return r`<af-schedule-editor
      ?open=${s}
      .rotation=${s&&t==="new"?null:i}
      .target=${o&&e.frame(o)?{type:"frame",id:o}:null}
      .frames=${e.state.frames}
      .places=${e.state.places}
      .home=${e.state.home}
      .albums=${e.state.albums}
      .rotations=${e.state.rotations}
      .usage=${e.state.usage}
      .deps=${n}
      @af-close=${()=>this.go("/schedules")}
      @af-saved=${l=>this.onSaved(l)}
    ></af-schedule-editor>`}neverNote(e){const t=this.store.value,s=t.state.sleep.frames.filter(p=>p.dead_rotation_ids.includes(e.id)).map(p=>t.frameName(p.device_id)),i=s.length&&e.enabled?r`<span class="note">${a("sched.sleep.rotNever",{frames:O(s)})} <af-help topic="help.repair.rotationNeverRuns"></af-help></span>`:c,n=e.target_type==="place"?Ze(t.state.rotations):new Set,o=new Set(j(e,t.state.places,t.state.rotations)),l=t.state.places.find(p=>p.id===e.target_id)?.placements.map(p=>p.device_id).filter(p=>n.has(p)&&!o.has(p))??[],h=l.length?r`<span class="note">${a("shows.skips",{frames:O(l.map(p=>t.frameName(p)))})}</span>`:c;return r`${i}${h}`}render(){const e=this.store.value.state,t=this.size.value==="narrow";this.toggleAttribute("admin",e.isAdmin);const s=e.status!=="ready",i=s||this.noMoreToday(new Date(this.tick))?"":this.fact(),n=s?this.renderSkeleton():r`<af-sleep-section .now=${new Date(this.tick)} ?suggested=${this.suggesting} ?announced=${!!this.noMoreToday(new Date(this.tick))}>
          <section slot="schedules">
            ${e.rotations.length>0?r`<div class="sub-head">
                  <h2>${a("sched.sleep.schedules")}</h2>
                  ${e.isAdmin&&!t?r`<af-button size="sm" icon="plus" @click=${()=>this.go("/schedules/new")}>${a("sched.new")}</af-button>`:c}
                </div>`:c}
            ${this.renderList()}
          </section>
        </af-sleep-section>`;return r`<af-page-header heading=${a("sched.title")} fact=${t?"":i}><af-help slot="help" topic="help.schedules" about=${a("sched.title")}></af-help></af-page-header>${n} ${e.isAdmin&&!s?this.renderEditor():c}`}};d([f({attribute:false})],C.prototype,"route",void 0);d([f()],C.prototype,"basePath",void 0);d([g()],C.prototype,"selected",void 0);d([g()],C.prototype,"tick",void 0);d([g()],C.prototype,"adopting",void 0);d([g()],C.prototype,"previewRecipes",void 0);d([g()],C.prototype,"sugAlbum",void 0);C=d([R("af-view-schedules")],C);export{C as AfViewSchedules};
