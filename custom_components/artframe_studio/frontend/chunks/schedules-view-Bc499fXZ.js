import{ay as De,az as Ie,aA as Q,aB as Re,aC as G,c,aD as Ne,b as q,al as qe,i as C,n as f,r as v,A as M,aE as Ce,a as K,t as s,f as n,aF as Me,Q as P,v as ze,a0 as We,x as E,o as b,aG as je,a5 as O,j as z,ai as Be,S as Se,z as Le,M as Ue,N as He,p as oe,E as le,q as de,a9 as Ye,aq as Qe}from"./main-CL3v-DH4.js";import"./logic-DYrzdz6H.js";import{a as ce,t as V,m as Ve,s as Xe,p as B,W as U,o as Ge,v as Ke,i as Je,D as ne,c as Ae,O as Ze,d as et,e as tt}from"./strings-Dy3Imtlh.js";import"./af-page-header-JxHM0i0R.js";import{j,e as at,i as st,b as it,t as ee,s as rt,u as nt,w as ot}from"./describe-DX5ChT_8.js";import"./af-rolling-number-nJvjAGC4.js";import"./af-segmented-BHZTq3c-.js";import"./budget-meter-BASLXG8W.js";import{e as lt,f as dt}from"./forecast-BpDDo9Mo.js";import{t as pe,k as ct,S as he,Q as te,l as ae,r as Z,u as fe,g as pt,v as ht,w as ft,x as ut,y as mt}from"./shows-logic-SlsTZJ2W.js";import{a as x,s as vt,n as Te,g as se,c as Pe,p as Fe,d as ue,e as gt,f as bt,o as me,h as Ee,i as wt,j as yt,k as ie,l as $t,m as xt,q as kt,r as ve,t as _t,u as ge}from"./sleep-logic-CptCaLlg.js";import"./af-disclosure-BPv3JZ2a.js";import{c as St,a as At}from"./lib-crop-DIkoTpD7.js";const Tt=De(class extends Ie{constructor(e){if(super(e),e.type!==Q.PROPERTY&&e.type!==Q.ATTRIBUTE&&e.type!==Q.BOOLEAN_ATTRIBUTE)throw Error("The `live` directive is not allowed on child or event bindings");if(!Re(e))throw Error("`live` bindings can only contain a single expression")}render(e){return e}update(e,[t]){if(t===G||t===c)return t;const a=e.element,i=e.name;if(e.type===Q.PROPERTY){if(t===a[i])return G}else if(e.type===Q.BOOLEAN_ATTRIBUTE){if(!!t===a.hasAttribute(i))return G}else if(e.type===Q.ATTRIBUTE&&a.getAttribute(i)===t+"")return G;return Ne(e),t}}),Pt=[q,qe,C`:host{display: block;}section{margin-top: var(--af-section-gap);}.sub-head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-4);margin-bottom: var(--af-space-2);}h2{margin: 0;font: var(--af-type-section);}af-empty{min-height: 0;padding-block: var(--af-space-4);justify-content: start;}af-empty af-button[variant="link"]{width: auto;align-self: flex-start;}af-schedule-suggestion{margin-top: 0;}.sug-actions{display: flex;flex-wrap: wrap;gap: var(--af-space-3);margin-top: var(--af-space-6);}.sug-actions af-button[block]{flex: 1 1 100%;}.sug-album{display: flex;max-width: var(--af-statement-max);margin-bottom: 0;flex-wrap: wrap;align-items: center;gap: var(--af-space-2);margin-top: var(--af-space-6);font: var(--af-type-ui);}p.sug-album{font: var(--af-type-body);}.sug-album + .sug-actions{margin-top: var(--af-space-3);}.sug-note{max-width: var(--af-statement-max);margin: var(--af-space-3) 0 0;font: var(--af-type-meta);color: var(--af-text-2);}.list{container-type: inline-size;border-top: var(--af-border);}.row{position: relative;display: grid;grid-template-columns: minmax(0, 1fr) auto auto auto;align-items: center;column-gap: var(--af-space-4);min-height: var(--af-space-16);padding-right: var(--af-space-2);border-bottom: var(--af-border);}.row.off .main{opacity: var(--af-dim-stale);}.cover{flex: none;width: var(--af-thumb-sm);aspect-ratio: 1;border-radius: var(--af-radius-xs);background: var(--af-pressed);outline: var(--af-line-w) solid var(--af-line-on-text);outline-offset: calc(-1 * var(--af-line-w));}.cover.bare{display: grid;place-items: center;background: none;outline: none;color: var(--af-text-3);}.main{transition: opacity var(--af-dur-base) var(--af-ease-std);}.main b{font: var(--af-type-ui-strong);}.main .lines{display: flex;flex-direction: column;text-wrap: pretty;}.notes{grid-column: 1 / -1;display: flex;flex-direction: column;gap: var(--af-space-0);margin-top: calc(-1 * var(--af-space-2));padding: 0 var(--af-space-4) var(--af-space-3) calc(var(--af-space-4) + var(--af-thumb-sm) + var(--af-space-3));}.note-action{padding-bottom: var(--af-space-3);}.note{font: var(--af-type-meta);color: var(--af-text-2);}.run{font: var(--af-type-ui);font-variant-numeric: tabular-nums;text-align: right;white-space: nowrap;min-width: var(--af-thumb-md);}.run.paused{color: var(--af-text-2);}.run.spent, .run-inline.spent{color: var(--af-danger-text);}.run-inline{display: none;}@container (width <= 640px){.row{grid-template-columns: minmax(0, 1fr) auto auto;column-gap: var(--af-space-3);}.row > .run{display: none;}.notes{padding-left: var(--af-space-4);}.run-inline{display: inline;}}.skel-row{display: grid;grid-template-columns: var(--af-thumb-sm) 1fr var(--af-thumb-md);gap: var(--af-space-4);align-items: center;padding: var(--af-space-3) var(--af-space-2);border-bottom: var(--af-border);--af-skeleton-h: var(--af-skeleton-line);}.skel-row af-skeleton:first-child{--af-skeleton-h: var(--af-skeleton-thumb-h);}.skel-card{border: var(--af-border);border-radius: var(--af-radius-md);background: var(--af-surface-raised);padding: var(--af-space-4);display: grid;gap: var(--af-space-4);--af-skeleton-h: var(--af-control-h-sm);}`],Ft=[q,C`.form{display: flex;flex-direction: column;gap: var(--af-space-6);padding: var(--af-space-1) 0 var(--af-space-4);}fieldset{margin: 0;padding: 0;border: 0;min-width: 0;}legend, .label{padding: 0;margin-bottom: var(--af-space-2);font: var(--af-type-ui-strong);}.sentence{margin: 0 0 var(--af-space-3);font: var(--af-type-body);color: var(--af-text-2);max-width: var(--af-measure);}.helper{margin-top: var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.helper.warn{color: var(--af-warning-text);}.helper.err{color: var(--af-danger-text);}.group{display: flex;align-items: baseline;gap: var(--af-space-2);padding: var(--af-space-3) var(--af-space-3) var(--af-space-1);border-bottom: var(--af-border);background: var(--af-surface-sunken);font: var(--af-type-meta);font-weight: var(--af-weight-strong);color: var(--af-text);}.group span{font-weight: var(--af-weight-medium);color: var(--af-text-3);font-variant-numeric: tabular-nums;}.group.room{justify-content: space-between;}.picks{border: var(--af-border);border-radius: var(--af-radius-md);overflow: hidden;}.picks af-list-item{border-bottom: var(--af-border);}.picks af-list-item:last-child{border-bottom: 0;}.cover{flex: none;width: var(--af-thumb-xs);aspect-ratio: 3 / 4;border-radius: var(--af-radius-xs);background: var(--af-pressed);outline: var(--af-line-w) solid var(--af-line-on-text);outline-offset: calc(-1 * var(--af-line-w));}.albumbtn{border: var(--af-border-strong);border-radius: var(--af-radius-md);background: var(--af-surface-raised);}.albumbtn.small .cover{width: var(--af-icon-lg);}af-menu{display: block;}.row2{display: flex;flex-wrap: wrap;gap: var(--af-space-3);align-items: center;}.row2 af-segmented{flex: 0 1 var(--af-tile-min);}.interval{flex: none;}.win{display: flex;flex-direction: column;gap: var(--af-space-3);padding: var(--af-space-3);margin-bottom: var(--af-space-3);border: var(--af-border);border-radius: var(--af-radius-md);animation: win-in var(--af-dur-base) var(--af-ease-out);}@keyframes win-in{from{opacity: 0;transform: scale(var(--af-press-scale));}}.win-head{display: flex;align-items: center;gap: var(--af-space-1);}.days{flex: 1;min-width: 0;}.times{display: grid;grid-template-columns: 1fr 1fr;gap: var(--af-space-3);}.bat-f + .bat-f{margin-top: var(--af-space-3);}.bat-f h4{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-3);margin: 0 0 var(--af-space-1);font: var(--af-type-ui-strong);}.bat-f h4 span{font: var(--af-type-meta);font-weight: var(--af-weight-medium);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.wi{margin: 0;padding: 0;list-style: none;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.wi li{display: flex;justify-content: space-between;gap: var(--af-space-3);padding: var(--af-space-1) 0;border-bottom: var(--af-border);}.wi li:last-child{border-bottom: 0;}.wi li.picked{color: var(--af-text);font-weight: var(--af-weight-strong);}.wi .now{margin-left: var(--af-space-2);font-weight: var(--af-weight-medium);color: var(--af-text-3);}.budget{padding: var(--af-space-1) 0 var(--af-space-3);display: flex;flex-direction: column;gap: var(--af-space-2);}.bhead{margin: 0 calc(-1 * var(--af-space-4));}.bhead span{font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.budget.tight .bhead span{color: var(--af-warning-text);}.budget .bhead span.over{color: var(--af-danger-text);font-weight: var(--af-weight-strong);}.budget p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;transition: opacity var(--af-dur-base) var(--af-ease-std);}.budget p b{color: var(--af-text);font-weight: var(--af-weight-strong);}.bfig{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-3);font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.bfig .total{display: flex;align-items: baseline;gap: var(--af-space-2);font: var(--af-type-title);}.bfig .total > span{font: var(--af-type-meta);}.budget.tight .bfig af-rolling-number{--af-roll-color: var(--af-warning-text);}.budget.over .bfig af-rolling-number{--af-roll-color: var(--af-danger-text);}.mine i{display: inline-block;width: var(--af-mark);height: var(--af-mark);margin-right: var(--af-space-2);background: var(--af-sending);}.budget.tight p{color: var(--af-warning-text);}.budget.over p{color: var(--af-danger-text);}.budget.stale p{opacity: var(--af-dim-stale);}.budget p.explain, .budget.tight p.explain, .budget.over p.explain{color: var(--af-text-2);}.fix{display: flex;align-items: center;gap: var(--af-space-3);flex-wrap: wrap;}.actions{display: flex;align-items: center;justify-content: flex-end;gap: var(--af-space-2);}.actions .err{flex: 1;margin: 0;font: var(--af-type-meta);color: var(--af-danger-text);}.footer{width: 100%;}@media (width < 600px){.actions{flex-wrap: wrap;gap: var(--af-space-3);}.actions .err{flex: 1 1 100%;}.actions af-button{flex: 1 1 calc((100% - var(--af-space-3)) / 2);min-width: fit-content;}}@media (prefers-reduced-motion: reduce){.win{animation: none;}}`];var Et=Object.defineProperty,Ot=Object.getOwnPropertyDescriptor,w=(e,t,a,i)=>{for(var r=i>1?void 0:i?Ot(t,a):t,o=e.length-1,l;o>=0;o--)(l=e[o])&&(r=(i?l(t,a,r):l(r))||r);return i&&r&&Et(t,a,r),r};const Dt=30;let g=class extends M{constructor(){super(...arguments),this.open=false,this.rotation=null,this.frames=[],this.places=[],this.home=Ce,this.albums=[],this.rotations=[],this.target=null,this.size=new K(this),this.budgetOpen=false,this.draft=ce(""),this.unit="h",this.preview=null,this.previewing=false,this.saving=false,this.creatingAlbum=false,this.error="",this.debounce=0,this.previewSeq=0}willUpdate(e){if(e.has("open")&&this.open){const t=this.rotation;this.draft=t?structuredClone({...t,id:void 0}):this.prefilled(),this.unit=this.draft.interval_minutes%60===0?"h":"min",this.error="",this.preview=null,this.saving=false,this.budgetOpen=false,this.queuePreview(true)}}prefilled(){return ce(this.albums[0]?.id??"",this.target??this.firstTarget())}firstTarget(){const e=this.places[0];if(e)return{type:"place",id:e.id};const t=this.frames[0];return t?{type:"frame",id:t.info.device_id}:void 0}disconnectedCallback(){super.disconnectedCallback(),window.clearTimeout(this.debounce)}patch(e){const t="album_id"in e&&!("album_ids"in e)&&this.draft.source==="albums"?{album_ids:e.album_id?[e.album_id]:[]}:{};this.draft={...this.draft,...e,...t},this.error="",this.queuePreview()}queuePreview(e=false){window.clearTimeout(this.debounce),this.previewing=true;const t=async()=>{const a=++this.previewSeq;try{const i=await this.deps.preview({...this.draft,...this.rotation?{id:this.rotation.id}:{}});a===this.previewSeq&&(this.preview=i)}catch{a===this.previewSeq&&(this.preview=null)}finally{a===this.previewSeq&&(this.previewing=false)}};this.debounce=window.setTimeout(()=>void t(),e?0:300)}frameCount(){return Math.max(1,V(this.draft,this.places,this.rotations).length)}floor(){return Ve(this.frameCount())}album(e){return this.albums.find(t=>t.id===e)}budgetInput(){return{usage:this.usage,rotations:this.rotations,places:this.places,draft:this.draft,editing:this.rotation,preview:this.preview?.projected??null}}budget(){return lt(this.budgetInput(),new Date)}renderTargets(){const e=this.draft,t=(a,i,r,o)=>n`<af-list-item density="compact" radio ?selected=${e.target_type===a&&e.target_id===i} @af-activate=${()=>this.patch({target_type:a,target_id:i})}>
      ${r}${o?n`<span slot="meta">${o}</span>`:c}
    </af-list-item>`;return n`<fieldset>
      <legend>${s("sched.ed.target")}</legend>
      <div class="picks" role="radiogroup" aria-label=${s("sched.ed.target")}>
        ${this.places.length?n`<div class="group">${s("sched.ed.places")} <span>${this.places.length}</span></div>`:c}
        ${this.places.map(a=>t("place",a.id,a.name,[...new Set(a.placements.map(i=>this.frames.find(r=>r.info.device_id===i.device_id)?.info.name??i.device_id))].join(", ")))}
        ${this.renderFrameTargets(t)}
      </div>
      ${this.renderShared()}
    </fieldset>`}renderShared(){const e=Xe(this.draft,this.rotations,this.places,this.rotation?.id??null);if(!e.length)return c;const t=[...new Set(e.flatMap(r=>r.deviceIds))],a=j(t.map(r=>this.frames.find(o=>o.info.device_id===r)?.info.name??r)),i=j(e.map(r=>s("sched.ed.sharedName",{name:r.rotation.name||this.album(r.rotation.album_id)?.name||s("sched.row.noAlbum")})));return n`<div class="helper shared">${s("sched.ed.shared",{n:t.length,frames:a,names:i})}</div>`}renderFrameTargets(e){if(!this.frames.length)return c;const t=O(),a=Me(this.frames,this.home,t),i=(r,o)=>e("frame",r.info.device_id,je(r,this.frames,this.home,t,o),"");return a.hasRooms?n`${a.sections.map(r=>r.kind==="noroom"?n`<div class="group room">${s("sched.ed.noRoom")}</div>${r.frames.map(o=>i(o))}`:r.rooms.map(o=>n`<div class="group room">${o.area.name}${a.floorHeadings&&r.floor?n`<span>${r.floor.name}</span>`:c}</div>${o.frames.map(l=>i(l,"room"))}`))}`:n`<div class="group">${s("sched.ed.frames")} <span>${this.frames.length}</span></div>${a.flat.map(r=>i(r))}`}renderAlbumPicker(e,t,a=false){const i=this.album(e);return n`<af-menu
      label=${s("sched.ed.album")}
      .items=${this.albums.map(r=>({id:r.id,label:`${r.name} (${r.image_ids.length})`,checked:r.id===e}))}
      @af-select=${r=>t(r.detail.id)}
    >
      <af-list-item slot="trigger" class="albumbtn ${a?"small":""}" density=${a?"compact":"default"}>
        ${this.renderCover(i)}
        ${i?i.name:s("sched.ed.albumNone")}
        ${i&&!a?n`<span slot="meta">${s("count.images",{n:i.image_ids.length})}</span>`:c}
        <af-icon slot="trailing" name="chevron-down"></af-icon>
      </af-list-item>
    </af-menu>`}renderNoAlbum(){const e=this.deps.libraryTotal?.()??0;return n`<p class="sentence">${s("sched.ed.albumNone.text")}</p>
      ${e>0&&this.deps.albumFromAll?n`<af-button icon="plus" ?loading=${this.creatingAlbum} @click=${()=>void this.createAlbumFromAll()}>${s("sched.ed.albumFromAll",{n:P(e)})}</af-button>`:c}`}async createAlbumFromAll(){if(!(this.creatingAlbum||!this.deps.albumFromAll)){this.creatingAlbum=true;try{const e=await this.deps.albumFromAll();this.patch({album_id:e.id})}catch{this.error=s("sched.ed.albumFromAllFailed")}finally{this.creatingAlbum=false}}}renderCover(e){const t=e?this.deps.cover(e):void 0;return t?n`<af-image class="cover" slot="leading" thumb=${t.thumb_url} avg-color=${t.avg_color} eager></af-image>`:n`<span class="cover" slot="leading"></span>`}renderInterval(){const e=this.draft,t=this.floor(),a=this.unit==="h"?e.interval_minutes/60:e.interval_minutes,i=e.interval_minutes<t,r=s("sched.ed.intervalMin",{min:t,n:this.frameCount()});return n`<fieldset>
      <legend>${s("sched.ed.interval")}</legend>
      <div class="row2">
        <af-field
          class="interval"
          variant="value"
          chars="4"
          type="decimal"
          stepper
          .min=${this.unit==="h"?1:5}
          .step=${this.unit==="h"?1:5}
          aria-name=${s("sched.ed.interval")}
          ?error=${i}
          .value=${Number.isFinite(a)?String(a):""}
          @af-input=${o=>{const l=Number(o.detail),p=o.detail!==""&&Number.isFinite(l),d=p?Math.round(l*(this.unit==="h"?60:1)):0;p&&this.unit==="h"&&!Number.isInteger(l)&&(this.unit="min"),this.patch({interval_minutes:d})}}
        ></af-field>
        <af-segmented
          class="unit"
          label=${s("sched.ed.unit")}
          .options=${[{id:"min",label:s("sched.unit.min")},{id:"h",label:s("sched.unit.h")}]}
          .value=${this.unit}
          @af-change=${o=>this.setUnit(o.detail==="min"?"min":"h")}
        ></af-segmented>
      </div>
      <div class="helper ${i?"err":""}">${r} <af-help topic="help.schedules.minInterval"></af-help></div>
      ${this.renderOver()}
    </fieldset>`}setUnit(e){this.unit=e;const t=this.draft.interval_minutes;e==="h"&&t%60!==0&&this.patch({interval_minutes:Math.max(1,Math.round(t/60))*60})}renderOver(){const e=this.budget();if(!e.blocked)return c;const t=this.frameCount(),a=dt(this.budgetInput(),new Date,this.floor()),i={every:at(this.draft.interval_minutes),frames:s("count.frames",{n:t}),needed:P(e.mine),free:P(Math.max(0,e.share-e.fills.used-e.fills.others))};return n`<af-inline-error headline=${s("sched.ed.over.title")} message=${a===null?s("sched.ed.over.none",i):s("sched.ed.over.text",{...i,fit:st(a)})} retry-label=""></af-inline-error>
      <div class="fix">${a===null?c:n`<af-button size="sm" @click=${()=>this.applyInterval(a)}>${this.fixText(a).apply}</af-button>`}<af-help text topic="help.schedules.overBudget"></af-help></div>`}renderWindow(e,t,a){const i=d=>{const h=this.draft.windows.map((u,y)=>y===t?{...u,...d}:u);this.patch({windows:h})},r=new Intl.DateTimeFormat(O(),{weekday:"short"}),o=new Intl.DateTimeFormat(O(),{weekday:"long"}),l=d=>r.format(new Date(2024,0,1+d)).replace(".","").slice(0,2),p=Number.isNaN(B(e.start))||Number.isNaN(B(e.end))?"sched.ed.noTime":e.start===e.end?"sched.ed.sameTimes":"";return n`<div class="win" role="group" aria-label=${s("sched.ed.windowN",{n:t+1})}>
      <div class="win-head">
        <af-segmented
          class="days"
          multiple
          aria-describedby=${e.days.length===0?`days-err-${t}`:c}
          label=${s("sched.ed.windowN",{n:t+1})}
          .options=${U.map(d=>({id:String(d),label:l(d),ariaLabel:o.format(new Date(2024,0,1+d))}))}
          .values=${e.days.map(String)}
          @af-change=${d=>i({days:d.detail.map(Number).sort()})}
        ></af-segmented>
        <af-icon-button icon="close" size="sm" label=${s("sched.ed.removeWindow")} @click=${()=>this.patch({windows:this.draft.windows.filter((d,h)=>h!==t)})}></af-icon-button>
      </div>
      <div class="times">
        <af-field label=${s("sched.ed.from")} type="time" .value=${e.start} @af-input=${d=>i({start:d.detail})}></af-field>
        <af-field label=${s("sched.ed.to")} type="time" .value=${e.end} @af-input=${d=>i({end:d.detail})}></af-field>
      </div>
      ${this.renderAlbumPicker(e.album_id||this.draft.album_id,d=>i({album_id:d}),true)}
      ${e.days.length===0?n`<div class="helper err" id="days-err-${t}">${s("sched.ed.noDays")}</div>`:c}
      ${p?n`<div class="helper err">${s(p)}</div>`:c}
      ${a?n`<div class="helper err">${s("sched.ed.overlap")}</div>`:c}
    </div>`}renderWindows(){const e=this.draft;if(e.windows.length===0)return c;const t=Ge(e.windows);return n`<fieldset>
      <legend>${s("sched.ed.windows")}</legend>
      ${e.windows.map((a,i)=>this.renderWindow(a,i,t.has(i)))}
      <af-button variant="quiet" size="sm" icon="plus" @click=${()=>this.addWindow()}>${s("sched.ed.addWindow")}</af-button>
    </fieldset>`}addWindow(){const e={days:[...U],start:"07:00",end:"22:00",album_id:this.draft.album_id};this.patch({windows:[...this.draft.windows,e]}),this.updateComplete.then(()=>{const t=this.renderRoot.querySelectorAll(".win");t[t.length-1]?.scrollIntoView({block:"nearest",behavior:ze()?"auto":"smooth"})})}renderBattery(){const e=V(this.draft,this.places,this.rotations),t=this.frames.filter(l=>e.includes(l.info.device_id)&&l.info.capabilities.battery!=="unsupported"),a=t.filter(l=>l.status?.battery!=null&&l.status.battery<Dt),i=a.length?n`<div class="helper warn">${a.map(l=>s("sched.ed.battery",{frame:l.info.name,percent:l.status.battery,min:30})).join(" ")} <af-help topic="help.battery.dwell"></af-help></div>`:c,r=this.preview?.battery??{},o=t.filter(l=>(r[l.info.device_id]??[]).length>0).map(l=>{const{rows:p,bounds:d}=it(r[l.info.device_id],this.draft.interval_minutes),h=l.status?.battery;return n`<div class="bat-f">
          <h4>${l.info.name}${typeof h=="number"?n`<span>${We(h)}</span>`:c}</h4>
          <ul class="wi">
            ${p.map(u=>n`<li class=${u.picked?"picked":""}><span>${u.label}${u.now?n`<span class="now">${s("sched.ed.batteryNow")}</span>`:c}</span><span>${u.range}</span></li>`)}
          </ul>
          ${d?n`<div class="helper">${s("sched.ed.batteryBounds")}</div>`:c}
        </div>`});return o.length?n`<fieldset class="battery">
      <legend>${s("sched.ed.batteryTitle")} <af-help topic="help.battery.dwell" about=${s("sched.ed.batteryTitle")}></af-help></legend>
      ${o}
      <div class="helper">${s("sched.ed.batteryNote")}</div>
      ${i}
    </fieldset>`:i}renderBudget(){const e=this.budget(),t=this.usage.share,a=e.level==="over",i=e.blocked?c:n`<span class="mine"><i></i>${e.level==="tight"?`${s("sched.budget.tight")} `:""}${s("sched.budget.this")}: <b>${s("sched.budget.calls",{n:P(e.mine)})}</b>.</span>`,r=a?e.runOut?s("sched.budget.ofShareRunOut",{share:P(t),time:E(e.runOut)}):s("sched.budget.ofShareOver",{share:P(t)}):s("sched.budget.ofShare",{share:P(t)}),o=this.size.value==="narrow",l=!o||this.budgetOpen||e.blocked,p=n`<af-budget-meter
      compact
      .used=${e.fills.used}
      .others=${e.fills.others}
      .mine=${e.fills.mine}
      .share=${t}
      .projected=${null}
      level=${e.level}
      ?stale=${this.previewing}
    ></af-budget-meter>`,d=n`<div class="bfig">
      <span class="total"><af-rolling-number .value=${Math.min(e.forecast,t)}></af-rolling-number><span>${r}</span></span>
    </div>`,h=a?e.runOut?s("sched.budget.runOut",{time:E(e.runOut)}):s("sched.budget.overLine"):e.level==="tight"?s("sched.budget.tightLine",{n:P(e.forecast),share:P(t)}):s("sched.budget.calls",{n:P(e.mine)});return n`<div class="budget ${e.level} ${this.previewing?"stale":""}" aria-live="polite">
      ${o?n`<af-list-item class="bhead" density="compact" expandable .expanded=${l} ?disabled=${e.blocked} @af-expand=${u=>this.budgetOpen=u.detail.expanded}>
            ${p}<span slot="trailing" class=${a&&!l?"over":""}>${h}</span>
          </af-list-item>`:n`${d}${p}`}
      ${l?n`${o?d:c}${e.blocked?c:n`<p>${i}</p>`}<p class="explain">${s("sched.budget.explain")}</p>`:c}
    </div>`}fixText(e){const t=Je(e);return t.unit==="day"?{apply:s("sched.budget.applyDaily")}:t.unit==="hours"?{apply:s("sched.budget.applyHours",{h:t.value})}:{apply:s("sched.budget.apply",{min:e})}}applyInterval(e){this.unit=e%60===0?"h":"min",this.patch({interval_minutes:e})}async save(){if(!(this.blocked()||this.saving)){this.saving=true,this.error="";try{const{name:t,...a}=this.draft,i=a.target_type==="frame"?this.rotation?a.replaces_place:true:false,r=await this.deps.save({...a,replaces_place:i,...t?.trim()?{name:t.trim()}:{},...this.rotation?{id:this.rotation.id}:{}});b(this,"af-saved",{id:r.id,created:!this.rotation})}catch(t){this.error=t instanceof Error&&t.message?s("sched.ed.saveFailedWhy",{reason:t.message}):s("sched.ed.saveFailed"),this.saving=false}}}blocked(){const e=Ke(this.draft,this.floor());return e?s(`sched.ed.block.${e}`):this.budget().blocked?s("sched.ed.block.budget"):""}render(){const e=this.draft,t=this.blocked(),a=e.windows.length>0,i=this.rotation?this.rotation.name||this.album(this.rotation.album_id)?.name||s("sched.ed.edit"):s("sched.ed.new");return n`<af-sheet ?open=${this.open} detent="full" heading=${i} @af-close=${()=>b(this,"af-close")}>
      <af-help slot="header-actions" topic="help.schedules.new" about=${s("sched.ed.new")}></af-help>
      <div class="form">
        <af-field
          label=${s("sched.ed.name")}
          placeholder=${this.album(e.album_id)?.name??""}
          .value=${e.name??""}
          @af-input=${r=>this.draft={...this.draft,name:r.detail}}
        ></af-field>
        ${this.renderTargets()}
        <div>
          <div class="label">${s("sched.ed.album")}</div>
          ${this.albums.length===0?this.renderNoAlbum():this.renderAlbumPicker(e.album_id,r=>this.patch({album_id:r,windows:e.windows.map(o=>o.album_id===e.album_id?{...o,album_id:r}:o)}))}
        </div>
        <fieldset>
          <legend>${s("sched.ed.kind")} <af-help topic="help.schedules.windows" about=${s("sched.ed.kind")}></af-help></legend>
          <af-segmented
            label=${s("sched.ed.kind")}
            .options=${[{id:"interval",label:s("sched.ed.kindInterval")},{id:"windows",label:s("sched.ed.kindWindows")}]}
            .value=${a?"windows":"interval"}
            @af-change=${r=>r.detail==="windows"?a?void 0:this.addWindow():this.patch({windows:[]})}
          ></af-segmented>
        </fieldset>
        ${this.renderInterval()}
        <fieldset>
          <legend>${s("sched.ed.order")} <af-help topic="help.schedules.order" about=${s("sched.ed.order")}></af-help></legend>
          <af-segmented
            label=${s("sched.ed.order")}
            .options=${[{id:"shuffle",label:s("sched.ed.shuffle")},{id:"sequential",label:s("sched.ed.sequential")}]}
            .value=${e.order}
            @af-change=${r=>this.patch({order:r.detail==="sequential"?"sequential":"shuffle"})}
          ></af-segmented>
          <div class="helper">${s(e.order==="shuffle"?"sched.ed.shuffleHelper":"sched.ed.sequentialHelper")}</div>
        </fieldset>
        ${this.renderWindows()} ${this.renderBattery()}
      </div>
      <div slot="footer" class="footer">
        ${this.renderBudget()}
        <div class="actions">
          ${this.error?n`<p class="err" role="alert">${this.error} <af-help topic="help.schedules.saveFails"></af-help></p>`:c}
          <af-button @click=${()=>b(this,"af-close")}>${s("action.cancel")}</af-button>
          <af-button variant="primary" ?loading=${this.saving} loading-label=${s("action.saving")} disabled-reason=${t} ?disabled=${t!==""} @click=${()=>void this.save()}>${s("action.save")}</af-button>
        </div>
      </div>
    </af-sheet>`}};g.styles=Ft;w([f({type:Boolean})],g.prototype,"open",2);w([f({attribute:false})],g.prototype,"rotation",2);w([f({attribute:false})],g.prototype,"frames",2);w([f({attribute:false})],g.prototype,"places",2);w([f({attribute:false})],g.prototype,"home",2);w([f({attribute:false})],g.prototype,"albums",2);w([f({attribute:false})],g.prototype,"rotations",2);w([f({attribute:false})],g.prototype,"usage",2);w([f({attribute:false})],g.prototype,"deps",2);w([f({attribute:false})],g.prototype,"target",2);w([v()],g.prototype,"budgetOpen",2);w([v()],g.prototype,"draft",2);w([v()],g.prototype,"unit",2);w([v()],g.prototype,"preview",2);w([v()],g.prototype,"previewing",2);w([v()],g.prototype,"saving",2);w([v()],g.prototype,"creatingAlbum",2);w([v()],g.prototype,"error",2);g=w([z("af-schedule-editor")],g);const It=[q,C`:host{display: block;}.head{display: flex;flex-wrap: wrap;align-items: baseline;gap: var(--af-space-1) var(--af-space-4);margin-bottom: var(--af-space-4);}h2{margin: 0;font: var(--af-type-section);}.date{font: var(--af-type-meta);color: var(--af-text-2);}.legend{display: flex;flex-wrap: wrap;gap: var(--af-space-1) var(--af-space-4);margin: 0 0 0 auto;padding: 0;list-style: none;font: var(--af-type-meta);color: var(--af-text-2);}.legend li{display: flex;align-items: center;gap: var(--af-space-2);}.key{display: block;flex: none;width: var(--af-space-6);}.key.rest{height: var(--af-tl-rest);border-radius: var(--af-radius-xs);background: var(--af-text);}.key.run{height: var(--af-tl-run);background: var(--af-line-strong);}.key.change{width: var(--af-rule-w);height: var(--af-tl-tick);background: var(--af-text);}.empty{margin: 0;max-width: var(--af-measure);font: var(--af-type-body);color: var(--af-text-2);}.grid{display: grid;grid-template-columns: var(--af-tl-name) minmax(0, 1fr);column-gap: var(--af-space-4);border-bottom: var(--af-border);}.grid.fig{grid-template-columns: var(--af-tl-name) minmax(0, 1fr) var(--af-tl-fig);}.row{display: contents;}.name{align-self: center;min-width: 0;font: var(--af-type-ui-strong);overflow-wrap: anywhere;}.axis{position: relative;height: var(--af-space-6);font: var(--af-type-meta);color: var(--af-text-2);}.axis span{position: absolute;top: 0;white-space: nowrap;transform: translateX(-50%);}.axis span[data-h="0"]{transform: none;}.axis span[data-h="24"]{transform: translateX(-100%);}.axis span[hidden]{display: none;}.axis .now{color: var(--af-text);font: var(--af-type-ui-strong);}.figure{align-self: center;text-align: right;font: var(--af-type-ui);color: var(--af-text);}.figure.axis-head{align-self: end;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: balance;}.figure b{font: var(--af-type-ui-strong);font-variant-numeric: tabular-nums;}.figure.quiet{color: var(--af-text-2);}.track{position: relative;height: var(--af-tl-row);border-top: var(--af-border);}.track .rest, .track .run, .track .tick, .track .nowline{position: absolute;}.track .rest{top: 50%;height: var(--af-tl-rest);margin-top: calc(var(--af-tl-rest) / -2);border-radius: var(--af-radius-xs);background: var(--af-text);}.track .run{top: 50%;height: var(--af-tl-run);margin-top: calc(var(--af-tl-run) / -2);background: var(--af-line-strong);}.track .tick{top: 50%;width: var(--af-rule-w);height: var(--af-tl-tick);margin: calc(var(--af-tl-tick) / -2) 0 0 calc(var(--af-rule-w) / -2);background: var(--af-text);}.rest-name{position: absolute;top: 50%;margin-top: calc(-1 * var(--af-tl-rest) / 2 - var(--af-space-6));font: var(--af-type-meta);color: var(--af-text-2);white-space: nowrap;overflow: hidden;}.rest-name.after-now{padding-left: var(--af-space-1);}.rest-name[hidden]{display: none;}.track .nowline{top: 0;bottom: 0;width: var(--af-line-w);margin-left: calc(var(--af-line-w) / -2);background: var(--af-text);}.notes{margin-top: var(--af-space-4);}.summary{margin: var(--af-space-4) 0 var(--af-space-2);max-width: var(--af-measure);font: var(--af-type-ui);}.battery{display: grid;grid-template-columns: var(--af-tl-name) minmax(0, 1fr);column-gap: var(--af-space-4);margin: 0;font: var(--af-type-meta);row-gap: var(--af-space-2);}.battery dt{margin: 0;color: var(--af-text);}.battery dd{margin: 0;max-width: var(--af-measure);color: var(--af-text-2);}.notes p{margin: 0 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);}:host([narrow]) .grid, :host([narrow]) .grid.fig{display: block;}:host([narrow]) .row{display: grid;grid-template-columns: minmax(0, 1fr) auto;column-gap: var(--af-space-3);padding-top: var(--af-space-2);}:host([narrow]) .row .track{grid-column: 1 / -1;}:host([narrow]) .axis-row{display: grid;grid-template-columns: 1fr;}:host([narrow]) .axis-row .figure{text-align: right;}:host([narrow]) .battery{display: block;}:host([narrow]) .battery dd{margin-bottom: var(--af-space-3);}`];var Rt=Object.defineProperty,Nt=Object.getOwnPropertyDescriptor,H=(e,t,a,i)=>{for(var r=i>1?void 0:i?Nt(t,a):t,o=e.length-1,l;o>=0;o--)(l=e[o])&&(r=(i?l(t,a,r):l(r))||r);return i&&r&&Rt(t,a,r),r};const qt=[0,6,12,18,24],F=e=>`${e/ne*100}%`;let R=class extends M{constructor(){super(...arguments),this.rows=[],this.mode="plans",this.now=new Date,this.summary="",this.battery=[],this.holdSince="",this.size=new K(this)}connectedCallback(){super.connectedCallback(),this.observer=new ResizeObserver(()=>this.fit()),this.observer.observe(this)}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect()}updated(e){this.toggleAttribute("narrow",this.size.value==="narrow"),this.fit()}fit(){const e=this.renderRoot;for(const h of e.querySelectorAll(".rest-name")){const u=(h.parentElement?.clientWidth??0)*Number(h.dataset.frac),y=h.dataset.long??"",S=h.dataset.short??"";h.hidden=false,h.textContent=y,!(h.scrollWidth<=u)&&(h.textContent=S,(!S||h.scrollWidth>u)&&(h.hidden=true))}const t=e.querySelector(".axis"),a=t?.querySelector(".now");if(!t||!a)return;const i=[...t.querySelectorAll("span[data-h]")];i.forEach(h=>h.hidden=false),a.style.removeProperty("transform");const r=Number.parseFloat(getComputedStyle(this).fontSize)/2,o=(h,u)=>h.left<u.right+r&&h.right+r>u.left,l=a.getBoundingClientRect(),p=i.filter(h=>o(l,h.getBoundingClientRect())).sort((h,u)=>Math.abs(h.getBoundingClientRect().left-l.left)-Math.abs(u.getBoundingClientRect().left-l.left))[0];p&&(p.hidden=true);const d=i.filter(h=>!h.hidden&&o(a.getBoundingClientRect(),h.getBoundingClientRect()));for(const h of d){const u=h.getBoundingClientRect(),y=a.getBoundingClientRect(),S=u.left+u.width/2<y.left+y.width/2?u.right+r-y.left:u.left-r-y.right;a.style.transform=`translateX(-50%) ${Be(S,0)}`}}renderFigure(e){switch(e.kind){case"count":return n`<div class="figure"><b>${e.n}</b> ${s("sched.sleep.figOf",{n:e.of})}</div>`;case"never":return n`<div class="figure quiet">${s("sched.sleep.figNever")}</div>`;case"none":return n`<div class="figure quiet">${s("sched.sleep.figNoSched")}</div>`;default:return n`<div class="figure"><b>${e.n}</b></div>`}}renderTrack(e,t){return n`<div class="track" data-device=${e.deviceId}>
      ${e.runs.map(a=>n`<i class="run" style="left:${F(a.start)};width:${F(a.end-a.start)}"></i>`)}
      ${e.rests.map(a=>n`<i class="rest" style="left:${F(a.start)};width:${F(a.end-a.start)}"></i>`)}
      ${e.ticks.map(a=>n`<i class="tick" style="left:${F(a)}"></i>`)}
      ${e.names.map(a=>{const i=a.start<t&&t<a.end?t:a.start;return n`<span class="rest-name ${i===a.start?"":"after-now"}" style="left:${F(i)};width:${F(a.end-i)}" data-frac=${(a.end-i)/ne} data-long=${a.label} data-short=${a.short??""}></span>`})}
      <i class="nowline" style="left:${F(t)}"></i>
    </div>`}head(){return this.mode==="away"?s("sched.sleep.figHeadAway"):this.mode==="hold"?s("sched.sleep.figHeadHold",{time:this.holdSince}):s("sched.sleep.figHead")}render(){const e=this.mode!=="empty",t=Ae(this.now),a=new Intl.DateTimeFormat(O(),{weekday:"long",day:"numeric",month:"long"}).format(this.now),i=this.size.value==="narrow",r={rest:this.rows.some(o=>o.rests.length>0),run:this.rows.some(o=>o.runs.length>0),change:this.rows.some(o=>o.ticks.length>0)};return!r.rest&&!r.run&&!r.change?n`<div class="head"><h2>${s("sched.sleep.todayHead")}</h2><span class="date">${a}</span></div>
        <p class="empty">${s("sched.sleep.dayEmpty")}</p>`:n`<div class="head">
        <h2>${s("sched.sleep.todayHead")}</h2>
        <span class="date">${a}</span>
        <ul class="legend">
          ${r.rest?n`<li><i class="key rest"></i>${s("sched.sleep.legendSleep")}</li>`:c}
          ${r.run?n`<li><i class="key run"></i>${s("sched.sleep.legendRun")}</li>`:c}
          ${r.change?n`<li><i class="key change"></i>${s("sched.sleep.legendChange")}</li>`:c}
        </ul>
      </div>
      <div class="grid ${e?"fig":""}" role="group" aria-label=${s("sched.sleep.dayLine")}>
        <div class="row axis-row">
          ${i?e?n`<div class="figure axis-head">${this.head()}</div>`:c:n`<span></span>`}
          <div class="axis" aria-hidden="true">
            ${qt.map(o=>n`<span data-h=${o} style="left:${F(o*60)}">${o}:00</span>`)}
            <span class="now" style="left:${F(t)}">${s("sched.sleep.now",{time:E(this.now)})}</span>
          </div>
          ${e&&!i?n`<div class="figure axis-head">${this.head()}</div>`:c}
        </div>
        ${this.rows.map(o=>n`<div class="row">
            <div class="name">${o.name}</div>
            ${i?c:this.renderTrack(o,t)} ${e?this.renderFigure(o.figure):c} ${i?this.renderTrack(o,t):c}
          </div>`)}
      </div>
      <div class="notes">
        ${this.summary?n`<p class="summary">${this.summary}</p>`:c}
        ${this.battery.length?n`<dl class="battery">${this.battery.map(o=>n`<dt>${o.name}</dt><dd>${o.text}</dd>`)}</dl>`:c}
        ${e?n`<af-disclosure variant="inline" heading=${s("sched.sleep.notesTitle")}>
              <p>${s("sched.sleep.note1")}</p>
              <p>${s("sched.sleep.note2")}</p>
              <p>${s("sched.sleep.note3")} <af-help text topic="help.sleep.savings"></af-help></p>
            </af-disclosure>`:c}
      </div>`}};R.styles=It;H([f({attribute:false})],R.prototype,"rows",2);H([f()],R.prototype,"mode",2);H([f({attribute:false})],R.prototype,"now",2);H([f()],R.prototype,"summary",2);H([f({attribute:false})],R.prototype,"battery",2);H([f()],R.prototype,"holdSince",2);R=H([z("af-sleep-day-line")],R);const Ct=[q,C`.form{display: flex;flex-direction: column;gap: var(--af-space-5);}.label{margin-bottom: var(--af-space-2);font: var(--af-type-ui-strong);}.win{display: flex;flex-direction: column;gap: var(--af-space-3);}.win-head{display: flex;align-items: center;justify-content: space-between;font: var(--af-type-ui-strong);}.days{display: flex;gap: var(--af-space-4);border-bottom: var(--af-border);}.day span{display: block;padding: var(--af-space-2) var(--af-space-1);font: var(--af-type-ui);color: var(--af-text-2);}.day[selected] span{font: var(--af-type-ui-strong);color: var(--af-text);box-shadow: var(--af-rule-under);}.quick{display: flex;flex-wrap: wrap;gap: var(--af-space-1);}.times{display: grid;grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);gap: var(--af-space-3);}.help{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);}.help.err{color: var(--af-accent-text);}.scope{display: block;}.result{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-2);padding-top: var(--af-space-4);border-top: var(--af-border);}.result .sentence{margin: 0;font: var(--af-type-ui-strong);}.result p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);}.warn{display: flex;align-items: flex-start;gap: var(--af-space-2);font: var(--af-type-ui);color: var(--af-text);}.warn af-icon{flex: none;color: var(--af-accent-text);}.delete{align-self: flex-start;}.error{margin: 0;font: var(--af-type-meta);color: var(--af-accent-text);}`];var Mt=Object.defineProperty,zt=Object.getOwnPropertyDescriptor,m=(e,t,a,i)=>{for(var r=i>1?void 0:i?zt(t,a):t,o=e.length-1,l;o>=0;o--)(l=e[o])&&(r=(i?l(t,a,r):l(r))||r);return i&&r&&Mt(t,a,r),r};const Wt=[0,1,2,3,4],jt=[5,6],be=300,re=(e,t,a)=>({days:e,start:t,end:a,rawStart:t,rawEnd:a}),Bt=(e,t)=>e==="home"?"home":`${e}:${t}`,we=(e,t)=>new Intl.DateTimeFormat(O(),{weekday:t}).format(new Date(2024,0,1+e)).replace(".","");function Lt(e){return{name:e.name??"",windows:e.windows.map(t=>re([...t.days],t.start,t.end)),target:Bt(e.target_type,e.target_id),enabled:e.enabled}}const ye=e=>e.filter(t=>t.dead_rotation_ids.length===0).reduce((t,a)=>t+Math.max(0,a.planned_7d_without_sleep-a.planned_7d),0);let $=class extends M{constructor(){super(...arguments),this.open=false,this.plan=null,this.seed=null,this.frames=[],this.places=[],this.rotations=[],this.plans=[],this.draft={name:"",windows:[],target:"home",enabled:true},this.share=null,this.previewFrames=null,this.error="",this.opened=false,this.timer=0,this.pending=false,this.previewTimer=0}willUpdate(e){e.has("open")&&this.open&&!this.opened&&(this.draft=Lt(this.plan??this.seed??{name:null,windows:[re([...U],"22:00","07:00")],target_type:"home",target_id:null,enabled:true}),this.share=null,this.previewFrames=null,this.error="",this.queuePreview()),e.has("open")&&(this.opened=this.open)}valid(e=this.draft){return e.windows.length>0&&e.windows.every(t=>t.days.length>0&&x(t.rawStart)!==null&&x(t.rawEnd)!==null)}toPlan(e=this.draft,t=e.enabled){const[a,i]=e.target.split(":");return{...this.plan?{id:this.plan.id}:{},name:e.name.trim()||null,origin_rotation_id:this.plan?.origin_rotation_id??null,target_type:a??"home",target_id:a==="home"?null:i??null,windows:e.windows.map(r=>({days:[...r.days].sort((o,l)=>o-l),start:x(r.rawStart)??r.start,end:x(r.rawEnd)??r.end})),enabled:t}}asPlan(e=this.draft){return{id:this.plan?.id??"draft",...this.toPlan(e)}}patch(e){this.draft={...this.draft,...e},this.queuePreview(),this.plan&&this.queueSave()}setWindow(e,t){this.patch({windows:this.draft.windows.map((a,i)=>i===e?{...a,...t}:a)})}queueSave(){this.pending=true,window.clearTimeout(this.timer),this.timer=window.setTimeout(()=>void this.flush(),be)}async flush(){if(window.clearTimeout(this.timer),!(!this.pending||!this.plan||!this.valid())){this.pending=false;try{await this.deps.save(this.toPlan()),this.error=""}catch{this.error=s("sched.sleep.saveFailed")}}}queuePreview(){window.clearTimeout(this.previewTimer),this.previewTimer=window.setTimeout(()=>void this.runPreview(),be)}async runPreview(){if(!(!this.open||!this.valid()))try{const[e,t]=await Promise.all([this.deps.preview(this.toPlan(this.draft,true)),this.deps.preview(this.toPlan(this.draft,false))]);this.previewFrames=e.frames,this.share=Math.max(0,ye(e.frames)-ye(t.frames))}catch{this.share=null}}async done(){if(this.plan){await this.flush(),b(this,"af-close");return}if(this.valid())try{const e=await this.deps.save(this.toPlan());b(this,"af-saved",{id:e.id}),b(this,"af-close")}catch{this.error=s("sched.sleep.saveFailed")}}async deletePlan(){if(!this.plan)return;const e=this.plan.id;try{await this.deps.remove(e),b(this,"af-deleted",{id:e}),b(this,"af-close")}catch{this.error=s("sched.sleep.deleteFailed")}}setDays(e,t){this.setWindow(e,{days:t})}toggleDay(e,t){const a=this.draft.windows[e].days;this.setDays(e,a.includes(t)?a.filter(i=>i!==t):[...a,t].sort((i,r)=>i-r))}setWhole(e,t){this.setWindow(e,t?{start:"00:00",end:"00:00",rawStart:"00:00",rawEnd:"00:00"}:{start:"22:00",end:"07:00",rawStart:"22:00",rawEnd:"07:00"})}normalise(e){const t=this.draft.windows[e];this.setWindow(e,{rawStart:x(t.rawStart)??t.rawStart,rawEnd:x(t.rawEnd)??t.rawEnd})}renderWindow(e,t){const a=e.start===e.end&&x(e.rawStart)===x(e.rawEnd)&&x(e.rawStart)!==null,i=x(e.rawStart)===null,r=x(e.rawEnd)===null,o=!a&&!i&&!r&&(x(e.rawStart)??"")>(x(e.rawEnd)??"");return n`<div class="win" role="group" aria-label=${s("sched.sleep.windowN",{n:t+1})}>
      ${this.draft.windows.length>1?n`<div class="win-head">${s("sched.sleep.windowN",{n:t+1})}
            <af-button variant="quiet" size="sm" @click=${()=>this.patch({windows:this.draft.windows.filter((l,p)=>p!==t)})}>${s("sched.sleep.removeWindow")}</af-button>
          </div>`:c}
      <div>
        <div class="label">${s("sched.sleep.edDays")}</div>
        <div class="days" role="group" aria-label=${s("sched.sleep.edDays")}>
          ${U.map(l=>n`<af-thumb class="day" bare pressed ?selected=${e.days.includes(l)} label=${we(l,"long")} @click=${()=>this.toggleDay(t,l)}><span slot="media">${we(l,"short").slice(0,2)}</span></af-thumb>`)}
        </div>
      </div>
      <div class="quick">
        <af-button variant="quiet" size="sm" @click=${()=>this.setDays(t,[...U])}>${s("sched.sleep.edEvery")}</af-button>
        <af-button variant="quiet" size="sm" @click=${()=>this.setDays(t,Wt)}>${s("sched.sleep.edWork")}</af-button>
        <af-button variant="quiet" size="sm" @click=${()=>this.setDays(t,jt)}>${s("sched.sleep.edWeekend")}</af-button>
      </div>
      <div class="times" @focusout=${()=>this.normalise(t)}>
        <af-field label=${s("sched.sleep.edFrom")} placeholder="22:00" ?disabled=${a} ?error=${i} .value=${e.rawStart} @af-input=${l=>this.setWindow(t,{rawStart:l.detail})}></af-field>
        <af-field label=${s("sched.sleep.edTo")} placeholder="7:00" ?disabled=${a} ?error=${r} .value=${e.rawEnd} @af-input=${l=>this.setWindow(t,{rawEnd:l.detail})}></af-field>
      </div>
      <af-switch .checked=${a} @af-change=${l=>this.setWhole(t,l.detail)}>${s("sched.sleep.edAllDay")}</af-switch>
      <p class="help ${i||r?"err":""}">${i||r?s("sched.sleep.invalidTime"):o?s("sched.sleep.edCross"):s("sched.sleep.edTimeHelp")}${o&&!(i||r)?n` <af-help topic="help.sleep.midnight"></af-help>`:c}</p>
    </div>`}renderScope(){const e=[{id:"home",label:s("sched.sleep.scopeHome")},...this.places.map(t=>({id:`place:${t.id}`,label:vt({target_type:"place",target_id:t.id},this.names,this.places)})),...this.frames.map(t=>({id:`frame:${t.info.device_id}`,label:t.info.name}))].map(t=>({...t,checked:t.id===this.draft.target}));return n`<div>
      <div class="label">${s("sched.sleep.edScope")}</div>
      <af-menu label=${s("sched.sleep.edScope")} .items=${e} @af-select=${t=>this.patch({target:t.detail.id})}>
        <af-list-item slot="trigger" class="scope">
          ${e.find(t=>t.checked)?.label??""}
          <af-icon slot="trailing" name="chevron-down"></af-icon>
        </af-list-item>
      </af-menu>
    </div>`}renderResult(){if(!this.valid())return c;const e=this.asPlan(),t=this.plan?this.plans.map(d=>d.id===e.id?e:d):[...this.plans,e],a=this.frames.map(d=>d.info.device_id),i={plans:t,frames:this.previewFrames??[]},r=Te(i,this.rotations,this.places),o=r?.planId===e.id?r:null,l=o?this.rotations.find(d=>d.id===o.rotationId):void 0,p=e.windows.flatMap((d,h)=>{const u=se(e,h,t,this.rotations,this.places,a);return u?[{i:h,gap:u}]:[]});return n`<div class="result">
      <p class="sentence">${Pe(e,this.names)}</p>
      ${o?n`<div class="warn" role="alert"><af-icon name="alert" size="16"></af-icon><span>${s("sched.sleep.edNever",{name:l?.name||this.names.rotation(o.rotationId)})}</span></div>
            <p>${s("sched.sleep.edNeverHelp")}</p>
            ${o.fix?n`<af-button variant="quiet" size="sm" @click=${()=>this.setWindow(o.fix.windowIndex,{end:o.fix.end,rawEnd:o.fix.end})}>${s("sched.sleep.edNeverFix",{time:o.fix.end.replace(/^0/,"")})}</af-button>`:c}`:this.share===null?c:n`<p>${this.share===0?s("sched.sleep.edMarginalNone"):s("sched.sleep.edMarginal",{n:this.share})}</p>`}
      ${p.map(({i:d,gap:h})=>n`<p>${s("sched.sleep.gapMany",{from:this.clock(h.from),to:this.clock(h.to),frames:this.joined(h.deviceIds)})} ${s("sched.sleep.gapCost",{n:h.cost})}</p>
          <af-button variant="quiet" size="sm" @click=${()=>this.setWindow(d,{start:this.clock24(h.from),rawStart:this.clock24(h.from)})}>${s("sched.sleep.gapFix",{time:this.clock(h.from)})}</af-button>`)}
    </div>`}clock24(e){return`${String(Math.floor(e/60)).padStart(2,"0")}:${String(e%60).padStart(2,"0")}`}clock(e){return this.clock24(e).replace(/^0/,"")}joined(e){return new Intl.ListFormat(O(),{style:"long",type:"conjunction"}).format(e.map(t=>this.names.frame(t)))}render(){const e=this.draft,t=this.plan?s("sched.sleep.editTitle"):s("sched.sleep.newTitle");return n`<af-sheet ?open=${this.open} heading=${t} @af-close=${()=>void this.flush().then(()=>b(this,"af-close"))}>
      <af-help slot="header-actions" topic="help.sleep.new" about=${s("sched.sleep.newTitle")}></af-help>
      <div class="form">
        <af-field label=${s("sched.sleep.edName")} helper=${s("sched.sleep.edNameHint")} placeholder=${Fe(this.asPlan(),this.names,this.places)} .value=${e.name} @af-input=${a=>this.patch({name:a.detail})}></af-field>
        ${e.windows.map((a,i)=>this.renderWindow(a,i))}
        <af-button variant="quiet" size="sm" icon="plus" @click=${()=>this.patch({windows:[...e.windows,re([...U],"12:00","14:00")]})}>${s("sched.sleep.addWindow")}</af-button>
        ${this.renderScope()} ${this.renderResult()}
        ${this.plan?n`<af-button class="delete" variant="quiet" icon="trash" @click=${()=>void this.deletePlan()}>${s("sched.sleep.del")}</af-button>`:c}
        ${this.error?n`<p class="error" role="alert">${this.error}</p>`:c}
      </div>
      <div slot="footer">
        ${this.plan?c:n`<af-button @click=${()=>b(this,"af-close")}>${s("action.cancel")}</af-button>`}
        <af-button variant=${this.plan?"secondary":"primary"} ?disabled=${!this.valid()} @click=${()=>void this.done()}>${s("sched.sleep.done")}</af-button>
      </div>
    </af-sheet>`}};$.styles=Ct;m([f({type:Boolean})],$.prototype,"open",2);m([f({attribute:false})],$.prototype,"plan",2);m([f({attribute:false})],$.prototype,"seed",2);m([f({attribute:false})],$.prototype,"frames",2);m([f({attribute:false})],$.prototype,"places",2);m([f({attribute:false})],$.prototype,"rotations",2);m([f({attribute:false})],$.prototype,"plans",2);m([f({attribute:false})],$.prototype,"names",2);m([f({attribute:false})],$.prototype,"deps",2);m([v()],$.prototype,"draft",2);m([v()],$.prototype,"share",2);m([v()],$.prototype,"previewFrames",2);m([v()],$.prototype,"error",2);$=m([z("af-sleep-editor")],$);const Ut=e=>`${e.getFullYear()}-${String(e.getMonth()+1).padStart(2,"0")}-${String(e.getDate()).padStart(2,"0")}`,Ht=864e5;let k=class extends M{constructor(){super(...arguments),this.open=false,this.frames=[],this.places=[],this.rotations=[],this.now=new Date,this.back="",this.busy=false,this.error="",this.opened=false}willUpdate(e){e.has("open")&&this.open&&!this.opened&&(this.back=Ut(new Date(this.now.getTime()+7*Ht)),this.error=""),e.has("open")&&(this.opened=this.open)}until(){const[e,t,a]=this.back.split("-").map(Number);return e&&t&&a?new Date(e,t-1,a):null}skipped(e){return this.frames.reduce((t,a)=>t+ue(a.info.device_id,this.rotations,this.places,this.now,e),0)}async turnOn(){const e=this.until();if(e){this.busy=true,this.error="";try{await this.save(e.toISOString()),b(this,"af-close")}catch{this.error=s("sched.sleep.awayFailed")}finally{this.busy=false}}}render(){const e=this.until(),t=new Date(this.now.getFullYear(),this.now.getMonth(),this.now.getDate()+1),a=new Date(this.now.getFullYear()+1,this.now.getMonth(),this.now.getDate()),i=e?new Intl.DateTimeFormat(O(),{weekday:"long",day:"numeric",month:"long",...e.getFullYear()!==this.now.getFullYear()?{year:"numeric"}:{}}).format(e):"",r=e?new Intl.DateTimeFormat(O(),{day:"numeric",month:"long"}).format(e):"",o=e!==null&&e>=t&&e<=a;return n`<af-sheet ?open=${this.open} heading=${s("sched.sleep.away")} @af-close=${()=>b(this,"af-close")}>
      <af-help slot="header-actions" topic="help.sleep.away" about=${s("sched.sleep.away")}></af-help>
      <div class="form">
        <af-field label=${s("sched.sleep.awayBack")} type="date" helper=${i} .value=${this.back} ?error=${!o} @af-input=${l=>this.back=l.detail}></af-field>
        <p class="help">${s("sched.sleep.awayHelp")}</p>
        ${o?n`<p class="result">${s("sched.sleep.totalAway",{date:r,n:this.skipped(e)})}</p>`:c}
        ${o?n`<h3 class="skips-head">${s("sched.sleep.awayPerFrame")}</h3>
              <ul class="skips">
                ${this.frames.map(l=>n`<li><span>${this.names.frame(l.info.device_id)}</span><span class="n">${s("sched.sleep.awayFrameN",{n:ue(l.info.device_id,this.rotations,this.places,this.now,e)})}</span></li>`)}
              </ul>`:c}
        ${this.error?n`<p class="error" role="alert">${this.error}</p>`:c}
      </div>
      <div slot="footer">
        <af-button variant="quiet" @click=${()=>b(this,"af-close")}>${s("action.cancel")}</af-button>
        <af-button variant="primary" ?disabled=${!o} ?loading=${this.busy} @click=${()=>void this.turnOn()}>${s("sched.sleep.awayOn")}</af-button>
      </div>
    </af-sheet>`}};k.styles=[q,C`.form{display: flex;flex-direction: column;gap: var(--af-space-4);}.help{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);}.result{margin: 0;padding-top: var(--af-space-4);border-top: var(--af-border);font: var(--af-type-ui-strong);}.skips-head{margin: 0;font: var(--af-type-ui-strong);}.skips{margin: 0;padding: 0;list-style: none;}.skips li{display: flex;justify-content: space-between;gap: var(--af-space-2);padding: var(--af-space-3) 0;border-bottom: var(--af-border);font: var(--af-type-ui);}.skips .n{color: var(--af-text-2);}.error{margin: 0;font: var(--af-type-meta);color: var(--af-accent-text);}`];m([f({type:Boolean})],k.prototype,"open",2);m([f({attribute:false})],k.prototype,"names",2);m([f({attribute:false})],k.prototype,"frames",2);m([f({attribute:false})],k.prototype,"places",2);m([f({attribute:false})],k.prototype,"rotations",2);m([f({attribute:false})],k.prototype,"now",2);m([f({attribute:false})],k.prototype,"save",2);m([v()],k.prototype,"back",2);m([v()],k.prototype,"busy",2);m([v()],k.prototype,"error",2);k=m([z("af-sleep-away")],k);const $e=`triggers:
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
      entity_id: {home}`;let D=class extends M{constructor(){super(...arguments),this.open=false,this.frames=[],this.plans=[],this.ids=null,this.idsFailed=false,this.asked=0}willUpdate(e){!e.has("open")||!this.open||(this.ids=null,this.idsFailed=false,this.fetchIds(++this.asked))}async fetchIds(e){try{const t=await this.load();e===this.asked&&(this.ids=t)}catch{e===this.asked&&(this.idsFailed=true)}}rows(e){const t=this.frames[0]?.info.device_id,a=t?e.frames[t]:void 0;return[e.home?{id:e.home,meta:s("sched.sleep.autoHome")}:null,...this.plans.map(r=>e.plans[r.id]?{id:e.plans[r.id],meta:s("sched.sleep.autoPlan",{name:r.name??r.id})}:null),a?.sleep?{id:a.sleep,meta:s("sched.sleep.autoFrame")}:null,a?.asleep?{id:a.asleep,meta:s("sched.sleep.autoSensor")}:null].filter(r=>r!==null)}renderRows(e){return n`<ul>
      ${e.map(t=>n`<li>
          <div class="id">
            <code>${t.id.split(".")[0]}.<wbr />${t.id.split(".")[1]}</code>
            <p>${t.meta}</p>
          </div>
          <af-icon-button icon="copy" size="sm" label=${s("sched.sleep.copyId",{id:t.id})} @click=${()=>this.copy(t.id)}></af-icon-button>
        </li>`)}
    </ul>`}render(){const e=this.ids?this.rows(this.ids):[],t=this.ids?.home??null,a=[{id:"artframe_studio.sleep",meta:s("sched.sleep.autoSleep")},{id:"artframe_studio.wake",meta:s("sched.sleep.autoWake")}];return n`<af-sheet ?open=${this.open} heading=${s("sched.sleep.autoTitle")} @af-close=${()=>b(this,"af-close")}>
      <af-help slot="header-actions" topic="help.automation.sleep" about=${s("sched.sleep.autoTitle")}></af-help>
      <div class="form">
        <p>${s("sched.sleep.autoIntro")}</p>
        <section>
          <h3>${s("sched.sleep.entities")}</h3>
          ${e.length?this.renderRows(e):this.ids||this.idsFailed?n`<p>${s("sched.sleep.idsMissing")}</p>`:n`<af-progress-line text=${s("sched.sleep.idsLoading")}></af-progress-line>`}
        </section>
        <section>
          <h3>${s("sched.sleep.services")}</h3>
          ${this.renderRows(a)}
        </section>
        ${t?n`<section class="example">
              <h3>${s("sched.sleep.autoExample")}</h3>
              <af-button @click=${()=>this.copy($e.replace("{home}",t))}>${s("sched.sleep.copyExample")}</af-button>
              <af-disclosure variant="inline" heading=${s("sched.sleep.yamlShow")}><pre>${$e.replace("{home}",t)}</pre></af-disclosure>
            </section>`:c}
      </div>
    </af-sheet>`}};D.styles=[q,C`.form{display: flex;flex-direction: column;gap: var(--af-space-5);}h3{margin: 0 0 var(--af-space-2);font: var(--af-type-ui-strong);}p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);}ul{margin: 0;padding: 0;list-style: none;}li{display: flex;align-items: flex-start;justify-content: space-between;gap: var(--af-space-2);padding: var(--af-space-2) 0;border-bottom: var(--af-border);}code{font: var(--af-type-code);color: var(--af-text);overflow-wrap: normal;}.id{min-width: 0;}.example{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-2);}pre{margin: 0;padding: var(--af-space-3) 0;border-top: var(--af-border);border-bottom: var(--af-border);font: var(--af-type-code);white-space: pre-wrap;overflow-wrap: anywhere;}`];m([f({type:Boolean})],D.prototype,"open",2);m([f({attribute:false})],D.prototype,"frames",2);m([f({attribute:false})],D.prototype,"plans",2);m([f({attribute:false})],D.prototype,"copy",2);m([f({attribute:false})],D.prototype,"load",2);m([v()],D.prototype,"ids",2);m([v()],D.prototype,"idsFailed",2);D=m([z("af-sleep-automation")],D);var Yt=Object.defineProperty,Qt=Object.getOwnPropertyDescriptor,T=(e,t,a,i)=>{for(var r=i>1?void 0:i?Qt(t,a):t,o=e.length-1,l;o>=0;o--)(l=e[o])&&(r=(i?l(t,a,r):l(r))||r);return i&&r&&Yt(t,a,r),r};let _=class extends M{constructor(){super(...arguments),this.name="",this.sentence="",this.status="",this.active=false,this.enabled=true,this.admin=false,this.narrow=false,this.gap=null,this.warning=null,this.suppress=false}render(){return n`<div class="row ${this.enabled?"":"off"}" role="listitem">
        <af-list-item class="main" ?static=${!this.admin} @af-activate=${()=>b(this,"af-edit")}>
          <b>${this.name}</b>
          <span slot="meta" class="sentence">${this.sentence}</span>
          ${this.narrow?n`<span slot="meta" class="inline-status">${this.status}</span>`:c}
        </af-list-item>
        <span class="status ${this.active?"active":""}">${this.status}</span>
        ${this.admin?n`<af-switch .checked=${this.enabled} @af-change=${e=>b(this,"af-toggle",e.detail)}><span class="sr-only">${s("sched.sleep.planEnable",{name:this.name})}</span></af-switch>`:n`<span></span>`}
      </div>
      ${this.suppress?c:this.renderExtras()}`}renderExtras(){return!this.gap&&!this.warning?c:n`<div class="extra">
      ${this.gap?n`<p>${this.gap.text}</p>
            ${this.admin?n`<af-button variant="quiet" size="sm" @click=${()=>b(this,"af-gap-fix")}>${this.gap.fix}</af-button>`:c}`:c}
      ${this.warning?n`<div class="warn" role="alert"><af-icon name="alert" size="16"></af-icon><span>${this.warning.text}</span></div>
            ${this.warning.fix&&this.admin?n`<af-button variant="quiet" size="sm" @click=${()=>b(this,"af-warning-fix")}>${this.warning.fix}</af-button>`:c}`:c}
    </div>`}};_.styles=[q,C`:host{display: block;border-bottom: var(--af-border);}.row{display: grid;grid-template-columns: minmax(0, 1fr) auto auto;align-items: center;column-gap: var(--af-space-4);min-height: var(--af-space-16);padding-right: var(--af-space-2);}.main b{font: var(--af-type-ui-strong);}.main .sentence{text-wrap: pretty;}.status{font: var(--af-type-ui);font-variant-numeric: tabular-nums;color: var(--af-text-2);text-align: right;white-space: nowrap;}.status.active{color: var(--af-text);}.off .main{opacity: var(--af-dim-stale);}.extra{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-1);padding: 0 var(--af-space-4) var(--af-space-3);font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);}.extra p{margin: 0;text-wrap: pretty;}.warn{display: flex;align-items: flex-start;gap: var(--af-space-2);font: var(--af-type-ui);color: var(--af-text);}.warn af-icon{flex: none;margin-top: var(--af-space-0);color: var(--af-accent-text);}.inline-status{display: none;}:host([narrow]) .row{grid-template-columns: minmax(0, 1fr) auto;}:host([narrow]) .row > .status{display: none;}:host([narrow]) .inline-status{display: block;}`];T([f()],_.prototype,"name",2);T([f()],_.prototype,"sentence",2);T([f()],_.prototype,"status",2);T([f({type:Boolean})],_.prototype,"active",2);T([f({type:Boolean})],_.prototype,"enabled",2);T([f({type:Boolean})],_.prototype,"admin",2);T([f({type:Boolean,reflect:true})],_.prototype,"narrow",2);T([f({attribute:false})],_.prototype,"gap",2);T([f({attribute:false})],_.prototype,"warning",2);T([f({type:Boolean})],_.prototype,"suppress",2);_=T([z("af-sleep-plan-row")],_);var Vt=Object.defineProperty,Xt=Object.getOwnPropertyDescriptor,J=(e,t,a,i)=>{for(var r=i>1?void 0:i?Xt(t,a):t,o=e.length-1,l;o>=0;o--)(l=e[o])&&(r=(i?l(t,a,r):l(r))||r);return i&&r&&Vt(t,a,r),r};const Gt=e=>({id:"",name:e,origin_rotation_id:null,target_type:"home",target_id:null,windows:[{days:[...U],start:"22:00",end:"07:00"}],enabled:true});let X=class extends M{constructor(){super(...arguments),this.now=new Date,this.suggested=false,this.store=new Se(this),this.size=new K(this),this.sheet=null}get names(){const e=this.store.value;return{frame:t=>e.frameName(t),place:t=>e.place(t)?.name??"",rotation:t=>{const a=e.state.rotations.find(i=>i.id===t);return a?.name||e.album(a?.album_id??"")?.name||""}}}get deps(){const e=this.store.value.actions;return{save:async t=>(await e.upsertSleepPlan(t)).plan,remove:t=>e.deleteSleepPlan(t),preview:t=>e.previewSleepPlan(t)}}updated(){this.toggleAttribute("narrow",this.size.value==="narrow")}toast(e,t){this.store.value.toast(s(e),t?{tone:t}:void 0)}async wake(){try{await this.store.value.actions.wake()}catch{this.toast("sched.sleep.wakeFailed","red")}}async endAway(){try{await this.store.value.actions.setAway(null)}catch{this.toast("sched.sleep.endAwayFailed","red")}}async toggle(e,t){try{await this.store.value.actions.setSleepPlanEnabled(e.id,t)}catch{this.toast("sched.sleep.toggleFailed","red"),this.requestUpdate()}}async rewrite(e,t,a){const i=e.windows.map((r,o)=>o===t?{...r,...a}:r);try{await this.store.value.actions.upsertSleepPlan({...e,windows:i})}catch{this.toast("sched.sleep.saveFailed","red")}}async copy(e){try{await navigator.clipboard.writeText(e),this.toast("sched.sleep.copied")}catch{this.toast("sched.sleep.copyFailed","red")}}statusOf(e){if(!e.enabled)return{text:s("sched.sleep.off"),active:false};const t=this.store.value.state.sleep,a=gt(e,t,this.now);if(a)return{text:s("sched.sleep.planUntil",{time:E(a)}),active:true};const r=e.windows.flatMap(o=>Array.from({length:8},(l,p)=>{const d=new Date(this.now.getFullYear(),this.now.getMonth(),this.now.getDate()+p),h=(d.getDay()+6)%7,u=bt({...o,days:[h]},h).find(y=>y.start>0||o.start==="00:00");return o.days.includes(h)&&u?new Date(d.getFullYear(),d.getMonth(),d.getDate(),0,u.start):null})).filter(o=>o!==null&&o>this.now).sort((o,l)=>o.getTime()-l.getTime())[0];return{text:r?s("sched.sleep.planFrom",{time:ee(r,this.now)}):s("sched.sleep.off"),active:false}}renderBanner(e){const t=this.store.value.state.sleep;if(e==="hold"){const r=me(t,this.now);return n`<div class="banner" role="status">
        <div>
          <p class="title"><af-icon name="moon" size="16"></af-icon>${s("sched.sleep.holdTitle")}</p>
          <p class="meta">${s("sched.sleep.holdMeta",{time:E(r.created_at)})} <af-help topic="help.sleep.hold" about=${s("sched.sleep.holdTitle")}></af-help></p>
        </div>
        <af-button variant="primary" @click=${()=>void this.wake()}>${s("sched.sleep.wake")}</af-button>
      </div>`}const a=new Date(Ee(t,this.now).until??this.now),i=wt(a);return n`<div class="banner" role="status">
      <div>
        <p class="title"><af-icon name="moon" size="16"></af-icon>${s("sched.sleep.awayTitle",{date:i})}</p>
        <p class="meta">${s("sched.sleep.awayRowMeta")} <af-help topic="help.sleep.away" about=${s("sched.sleep.away")}></af-help></p>
      </div>
      <af-button variant="primary" @click=${()=>void this.endAway()}>${s("sched.sleep.endNow")}</af-button>
    </div>`}renderPlan(e,t){const a=this.store.value,i=this.names,r=a.state.sleep,o=a.state.frames.map(A=>A.info.device_id),l=e.windows.findIndex((A,Oe)=>se(e,Oe,r.plans,a.state.rotations,a.state.places,o)),p=l>=0?se(e,l,r.plans,a.state.rotations,a.state.places,o):null,d=this.statusOf(e),h=A=>E(new Date(2e3,0,1,Math.floor(A/60),A%60)),u=t?.planId===e.id?t:null,y=u?a.state.rotations.find(A=>A.id===u.rotationId):void 0,S=this.sheet?.kind==="edit"&&this.sheet.id===e.id;return n`<af-sleep-plan-row
      data-id=${e.id}
      ?admin=${a.state.isAdmin}
      ?narrow=${this.size.value==="narrow"}
      ?enabled=${e.enabled}
      ?active=${d.active}
      ?suppress=${S}
      name=${Fe(e,i,a.state.places)}
      sentence=${Pe(e,i)}
      status=${d.text}
      .gap=${p?{text:`${s("sched.sleep.gapMany",{from:h(p.from),to:h(p.to),frames:new Intl.ListFormat(O(),{style:"long",type:"conjunction"}).format(p.deviceIds.map(A=>i.frame(A)))})} ${s("sched.sleep.gapCost",{n:p.cost})}`,fix:s("sched.sleep.gapFix",{time:h(p.from)})}:null}
      .warning=${u?{text:s("sched.sleep.edNever",{name:y?.name||i.rotation(u.rotationId)}),fix:u.fix?s("sched.sleep.edNeverFix",{time:h(Number(u.fix.end.slice(0,2))*60+Number(u.fix.end.slice(3)))}):null}:null}
      @af-edit=${()=>this.sheet={kind:"edit",id:e.id}}
      @af-toggle=${A=>void this.toggle(e,A.detail)}
      @af-gap-fix=${()=>p&&void this.rewrite(e,l,{start:`${String(Math.floor(p.from/60)).padStart(2,"0")}:${String(p.from%60).padStart(2,"0")}`})}
      @af-warning-fix=${()=>u?.fix&&void this.rewrite(e,u.fix.windowIndex,{end:u.fix.end})}
    ></af-sleep-plan-row>`}renderEmpty(){const e=this.store.value,t=e.state.isAdmin,a=this.size.value==="narrow",i=yt(e.state.frames,e.state.rotations,e.state.places);return n`<section>
      <div class="head"><h2>${s("sched.sleep.sleepTitle")}</h2></div>
      <af-empty tier="section" headline=${s("sched.sleep.emptyTitle")}>
        ${t?n`<af-button ?block=${a} @click=${()=>this.sheet={kind:"new",seed:Gt(s("sched.sleep.nightName"))}}>${s("sched.sleep.emptyNight")}</af-button>`:c}
        <af-help slot="help" text topic="help.sleep" about=${s("sched.sleep.sleepTitle")}></af-help>
      </af-empty>
      ${i?n`<p class="suggest">${s("sched.sleep.emptySuggest",{skipped:i.skipped,planned:i.planned})}</p>`:c}
      ${t?n`<div class="more">
            <af-button variant="link" @click=${()=>this.sheet={kind:"new",seed:null}}>${s("sched.sleep.emptyOther")}</af-button>
            <af-button variant="link" @click=${()=>this.sheet={kind:"away"}}>${s("sched.sleep.away")}</af-button>
          </div>`:c}
    </section>`}renderSheets(){const e=this.store.value,t=e.state,a=this.sheet,i=a?.kind==="edit"?t.sleep.plans.find(r=>r.id===a.id)??null:null;return n`<af-sleep-editor
        ?open=${t.isAdmin&&(a?.kind==="edit"||a?.kind==="new")}
        .plan=${i}
        .seed=${a?.kind==="new"?a.seed:null}
        .frames=${t.frames}
        .places=${t.places}
        .rotations=${t.rotations}
        .plans=${t.sleep.plans}
        .names=${this.names}
        .deps=${this.deps}
        @af-close=${()=>this.sheet=null}
      ></af-sleep-editor>
      <af-sleep-away
        ?open=${a?.kind==="away"}
        .names=${this.names}
        .frames=${t.frames}
        .places=${t.places}
        .rotations=${t.rotations}
        .now=${this.now}
        .save=${async r=>void await e.actions.setAway(r)}
        @af-close=${()=>this.sheet=null}
      ></af-sleep-away>
      <af-sleep-automation ?open=${a?.kind==="auto"} .frames=${t.frames} .plans=${t.sleep.plans} .copy=${r=>void this.copy(r)} .load=${()=>this.store.value.actions.sleepEntityIds()} @af-close=${()=>this.sheet=null}></af-sleep-automation>`}render(){const t=this.store.value.state,a=t.sleep,i=ie(a,this.now),r=$t({frames:t.frames,rotations:t.rotations,places:t.places,sleep:a,names:this.names,now:this.now}),o=Te(a,t.rotations,t.places),l=t.isAdmin;return n`${i==="hold"||i==="away"?this.renderBanner(i):c}
      ${i==="empty"&&this.suggested?c:n`<af-sleep-day-line
        .rows=${r}
        mode=${i}
        .now=${this.now}
        summary=${i==="empty"?"":xt(i,r,a,this.now)}
        .battery=${i==="plans"?kt(r,a,t.frames,this.now):[]}
        holdSince=${i==="hold"?E(me(a,this.now).created_at):""}
      ></af-sleep-day-line>`}
      <slot name="schedules"></slot>
      ${i==="empty"?this.suggested?c:this.renderEmpty():n`<section>
            <div class="head">
              <h2>${s("sched.sleep.sleepTitle")} <af-help topic="help.sleep" about=${s("sched.sleep.sleepTitle")}></af-help></h2>
              ${l?n`<af-button size="sm" @click=${()=>this.sheet={kind:"new",seed:null}}>${s("sched.sleep.addSleep")}</af-button>`:c}
            </div>
            <div class="list" role="list" aria-label=${s("sched.sleep.sleepTitle")}>
              ${a.plans.map(p=>this.renderPlan(p,o))}
              ${i!=="away"&&l?n`<div class="row" role="listitem">
                    <af-list-item static><b>${s("sched.sleep.away")}</b><span slot="meta">${s("sched.sleep.awayRowMeta")} <af-help topic="help.sleep.away" about=${s("sched.sleep.away")}></af-help></span></af-list-item>
                    <af-button @click=${()=>this.sheet={kind:"away"}}>${s("sched.sleep.awayRowBtn")}</af-button>
                  </div>`:c}
              <div class="row plain" role="listitem">
                <af-list-item @af-activate=${()=>this.sheet={kind:"auto"}}>
                  <b>${s("sched.sleep.autoTitle")}</b><span slot="meta">${s("sched.sleep.autoMeta")}</span><af-icon slot="trailing" name="chevron-right"></af-icon>
                </af-list-item>
              </div>
            </div>
          </section>`}
      ${this.renderSheets()}`}};X.styles=[q,C`:host{display: block;}section{margin-top: var(--af-section-gap);}.banner{display: grid;grid-template-columns: minmax(0, 1fr) auto;align-items: center;gap: var(--af-space-2) var(--af-space-4);margin-bottom: var(--af-section-gap);padding: var(--af-space-4) 0;border-top: var(--af-border);border-bottom: var(--af-border);}.banner .title{display: flex;align-items: center;gap: var(--af-space-2);margin: 0;font: var(--af-type-subhead);}.banner .meta{margin: var(--af-space-1) 0 0;font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);}:host([narrow]) .banner{grid-template-columns: minmax(0, 1fr);}:host([narrow]) .banner af-button{justify-self: start;}.head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-4);margin-bottom: var(--af-space-2);}h2{margin: 0;font: var(--af-type-section);}.list{border-top: var(--af-border);}.row{display: grid;grid-template-columns: minmax(0, 1fr) auto;align-items: center;column-gap: var(--af-space-4);min-height: var(--af-space-16);padding-right: var(--af-space-2);border-bottom: var(--af-border);}.row.plain af-list-item{min-width: 0;}.strip{max-width: var(--af-measure);margin: var(--af-space-4) 0;}af-empty{padding-block: var(--af-space-2) 0;justify-content: start;}.suggest{margin: var(--af-space-3) 0 0;font: var(--af-type-meta);color: var(--af-text-2);max-width: var(--af-measure);text-wrap: pretty;}.more{display: flex;flex-wrap: wrap;gap: var(--af-space-2) var(--af-space-6);margin-top: var(--af-space-3);}`];J([f({attribute:false})],X.prototype,"now",2);J([f({type:Boolean})],X.prototype,"suggested",2);J([v()],X.prototype,"sheet",2);X=J([z("af-sleep-section")],X);var Kt=Object.defineProperty,Jt=Object.getOwnPropertyDescriptor,Y=(e,t,a,i)=>{for(var r=i>1?void 0:i?Jt(t,a):t,o=e.length-1,l;o>=0;o--)(l=e[o])&&(r=(i?l(t,a,r):l(r))||r);return i&&r&&Kt(t,a,r),r};const W=e=>E(new Date(2e3,0,1,Math.floor(e/60),e%60)),Zt=900;function ea(e){const t=B(te),a=B(ae);return e<=t?{a:e/t,b:0}:e>=a?{a:1+(e-a)/(ne-a),b:1}:{a:1,b:(e-t)/(a-t)}}const xe=e=>{const t=ea(e);return`--a:${t.a};--b:${t.b}`};let N=class extends M{constructor(){super(...arguments),this.lanes=[],this.names={},this.recipes={},this.now=new Date,this.narrow=false,this.tight=false}connectedCallback(){super.connectedCallback(),this.observer=new ResizeObserver(()=>{const e=this.clientWidth;this.tight=e>0&&e<Zt}),this.observer.observe(this)}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect()}willUpdate(){this.style.setProperty("--_wmax",String(Math.max(1,...this.lanes.map(e=>pe(e.aspect).w))))}slotImage(e,t){const a=ct(t.image,e,this.recipes[t.image.id]??null);return At(t.image,a.aspect,{focal:a.focal,zoom:a.zoom,fit:a.fit,label:t.image.title??""})}nowTile(e){return n`<div class="now">${e.now?n`<div class="th"><af-image src=${e.now.url} avg-color=${e.now.avgColor} alt=${e.now.title??""}></af-image></div>`:c}</div>`}who(e,t,a){return n`<div class="who">
      <b>${t}</b>${e.now?.title?n`<span>${s("sched.sug.shows",{title:e.now.title})}</span>`:c}<span class="nowt">${s("sched.sug.now",{time:W(a)})}</span>
    </div>`}track(e,t){return n`<div class="track" role="img" aria-label=${s("sched.sug.laneLabel",{frame:this.names[e.deviceId]??"",times:e.slots.map(a=>W(a.at)).join(", ")})}>
      <span class="line quiet q1"></span>
      <span class="line day"></span>
      <span class="line quiet q2"></span>
      ${e.slots.map(a=>n`<div class="slot ${a.at<t?"past":""}" style=${xe(a.at)}><div class="th">${this.slotImage(e,a)}</div><span>${W(a.at)}</span></div>`)}
      <i class="stem" style=${xe(t)}></i>
    </div>`}strip(e,t){const a=e.slots[0].at,i=e.slots[e.slots.length-1].at,r=Math.min(e.slots.length-2,Math.max(0,e.slots.filter(p=>p.at<=t).length-1)),o=Math.min(1,Math.max(0,(t-e.slots[r].at)/he)),l=t<=a?0:t>=i?100:(r+.5+o)/e.slots.length*100;return n`<div class="strip">
      ${e.slots.map(p=>n`<div class="cell ${p.at<t?"past":""}"><div class="th">${this.slotImage(e,p)}</div><span>${W(p.at)}</span></div>`)}
      <i class="stem" style=${`--p:${l}`}></i>
    </div>`}render(){const e=Ae(this.now),t=this.narrow||this.tight,a=this.lanes.map(i=>pe(i.aspect));return n`<div class="head">
        <h3>${s("sched.sug.title")}</h3>
        <p>${s("sched.sug.sub",{every:he/60,from:W(B(ae)),to:W(B(te))})}</p>
      </div>
      <div class="lanes ${t?"strips":""}">
        ${this.lanes.map((i,r)=>{const o=this.names[i.deviceId]??"",l=`--_a:${i.aspect};--_wf:${a[r].w}`;return n`<div class="lane" role="group" aria-label=${o} style=${l}>
            ${t?n`<div class="head-row">${this.nowTile(i)}${this.who(i,o,e)}</div>
                  ${this.strip(i,e)}`:n`${this.nowTile(i)}${this.who(i,o,e)}${this.track(i,e)}`}
          </div>`})}
      </div>
      <p class="quiet-note"><i></i>${s("sched.sug.quietAll",{from:W(B(ae)),to:W(B(te))})}</p>`}};N.styles=[q,St,C`:host{--_tail: calc(var(--af-thumb-md) * var(--_wmax, 1) / 2 + var(--af-space-2));display: block;container-type: inline-size;}h3{margin: 0;font: var(--af-type-subhead);}.head p{margin: var(--af-space-1) 0 0;font: var(--af-type-meta);color: var(--af-text-2);}.lanes{display: grid;grid-template-columns: auto var(--af-tl-name) minmax(0, 1fr);column-gap: var(--af-space-4);margin-top: var(--af-space-4);}.lane{display: grid;grid-column: 1 / -1;grid-template-columns: subgrid;align-items: start;padding-block: var(--af-space-4);border-top: var(--af-border);}.lane > .now, .lane > .who{padding-top: var(--af-space-3);}.who{display: flex;flex-direction: column;gap: var(--af-space-0);min-width: 0;}b{font: var(--af-type-ui-strong);overflow-wrap: anywhere;}.who span, .nowt{font: var(--af-type-meta);color: var(--af-text-2);}.track{position: relative;display: grid;padding-top: var(--af-space-3);}.line{position: absolute;top: 0;height: 0;border-top: var(--af-line-w) solid var(--af-line-strong);}.line.quiet{border-top-style: dotted;opacity: var(--af-dim-stale);}.line.q1{left: 0;width: var(--_tail);}.line.day{left: var(--_tail);right: var(--_tail);}.line.q2{right: 0;width: var(--_tail);}.stem{position: absolute;top: 0;bottom: 0;width: var(--af-line-w);background: var(--af-text);}.track .stem{left: calc(var(--_tail) * var(--a) + (100% - 2 * var(--_tail)) * var(--b));}.slot{grid-area: 1 / 1;justify-self: start;display: flex;flex-direction: column;align-items: center;gap: var(--af-space-1);margin-inline-start: calc(var(--_tail) * var(--a) + (100% - 2 * var(--_tail)) * var(--b));transform: translateX(-50%);font: var(--af-type-caption);color: var(--af-text-2);transition: opacity var(--af-dur-base) var(--af-ease-std);}.slot.past{opacity: var(--af-dim-stale);}.th{width: calc(var(--af-thumb-md) * var(--_wf));aspect-ratio: var(--_a);overflow: hidden;border-radius: var(--af-radius-xs);box-shadow: inset 0 0 0 var(--af-line-w) var(--af-image-hairline);}.th af-image{width: 100%;height: 100%;}.now{padding-inline-start: var(--af-space-1);}.now .th{box-shadow: 0 0 0 var(--af-space-0) var(--af-surface-ground), 0 0 0 var(--af-space-1) var(--af-text);}.lanes.strips{display: block;}.strips .lane{display: block;}.strips .head-row{display: grid;grid-template-columns: calc(var(--af-thumb-md) * var(--_wmax) + var(--af-space-1)) minmax(0, 1fr);align-items: center;column-gap: var(--af-space-3);}.strips .now, .strips .who{padding-top: 0;}.strip{--_cell: min((100cqw - var(--af-space-8)) / 5, var(--af-thumb-lg));position: relative;display: grid;grid-template-columns: repeat(5, var(--_cell));width: fit-content;align-items: start;gap: var(--af-space-2);margin-top: var(--af-space-3);}.cell{display: flex;flex-direction: column;gap: var(--af-space-1);align-items: center;font: var(--af-type-caption);color: var(--af-text-2);}.cell .th{width: 100%;}.cell.past{opacity: var(--af-dim-stale);}.strip .stem{top: calc(var(--af-space-1) * -1);bottom: auto;height: calc(var(--_cell) / var(--_a) + var(--af-space-2));left: calc(var(--p) * 1%);}.quiet-note{display: flex;align-items: center;gap: var(--af-space-3);margin: 0;padding-top: var(--af-space-4);border-top: var(--af-border);font: var(--af-type-meta);color: var(--af-text-2);}.quiet-note i{flex: none;width: var(--af-space-6);border-top: var(--af-line-w) dotted var(--af-line-strong);}`];Y([f({attribute:false})],N.prototype,"lanes",2);Y([f({attribute:false})],N.prototype,"names",2);Y([f({attribute:false})],N.prototype,"recipes",2);Y([f({attribute:false})],N.prototype,"now",2);Y([f({type:Boolean,reflect:true})],N.prototype,"narrow",2);Y([v()],N.prototype,"tight",2);N=Y([z("af-schedule-suggestion")],N);var ta=Object.defineProperty,aa=Object.getOwnPropertyDescriptor,L=(e,t,a,i)=>{for(var r=i>1?void 0:i?aa(t,a):t,o=e.length-1,l;o>=0;o--)(l=e[o])&&(r=(i?l(t,a,r):l(r))||r);return i&&r&&ta(t,a,r),r};const ke=200,_e=40;let I=class extends M{constructor(){super(...arguments),this.basePath="",this.store=new Se(this),this.size=new K(this),this.selected="",this.tick=Date.now(),this.timer=0,this.activity=new Le(this,{activate:()=>{this.tick=Date.now(),this.timer=window.setInterval(()=>this.tick=Date.now(),3e4)},deactivate:()=>window.clearInterval(this.timer)}),this.known=null,this.fresh=new Set,this.lastRotation=null,this.requested=new Set,this.toolbarSig="",this.adopting=false,this.previewRecipes={},this.recipeAsked=new Set,this.sugAlbum=""}connectedCallback(){super.connectedCallback()}disconnectedCallback(){super.disconnectedCallback()}get editorId(){return this.route?.params[0]??null}go(e){b(this,"af-navigate",`${this.basePath}${e}`)}album(e){return this.store.value.album(e)}coverOf(e){if(!e)return;const t=this.store.value;return(e.cover_image_id?t.image(e.cover_image_id):void 0)??t.library({album:e.id})?.images[0]}cover(e){const t=this.coverOf(e);return t?n`<af-image class="cover" slot="leading" thumb=${t.thumb_url} avg-color=${t.avg_color} edge-light eager></af-image>`:n`<span class="cover bare" slot="leading"><af-icon name="album"></af-icon></span>`}ensureLibraryTotal(){const e=this.store.value;this.editorId&&e.state.isAdmin&&e.state.status==="ready"&&e.state.albums.length===0&&!e.library({})&&e.loadLibrary({},false,1).catch(()=>{})}ensureCovers(){const e=this.store.value;for(const t of e.state.albums)this.requested.has(t.id)||this.coverOf(t)||t.image_ids.length===0||(this.requested.add(t.id),e.loadLibrary({album:t.id},false,1).catch(()=>{}))}willUpdate(){const e=new Set(this.store.value.state.rotations.map(i=>i.id));if(this.known===null)this.store.value.state.status==="ready"&&(this.known=e);else{for(const i of e)this.known.has(i)||this.fresh.add(i);this.known=e}const t=this.editorId,a=t&&t!=="new"?this.store.value.state.rotations.find(i=>i.id===t):void 0;a&&(this.lastRotation=a)}syncToolbar(){const e=this.store.value.state,t=this.size.value==="narrow"&&e.isAdmin&&e.status==="ready"?{actions:[{id:"new",icon:"plus",label:s("sched.new"),onSelect:()=>this.go("/schedules/new")}]}:null,a=Ue(t);a!==this.toolbarSig&&(this.toolbarSig=a,b(this,He,t))}get previewQuery(){const e=this.store.value,t=Z(e.state.albums,this.sugAlbum);if(!t)return{};const a=e.library({album:t.id});return a?.done&&a.images.length===0?{}:{album:t.id}}get suggesting(){const e=this.store.value.state;return e.status==="ready"&&e.rotations.length===0&&ie(e.sleep,new Date(this.tick))==="empty"&&e.frames.some(t=>t.status?.online!==false)}ensurePreviewImages(){if(!this.suggesting)return;const e=this.store.value,t=e.library(this.previewQuery);t&&(t.loading||t.done||t.error||t.images.length>=_e)||e.loadLibrary(this.previewQuery,!!t,_e).catch(()=>{})}ensurePreviewRecipes(){if(!this.suggesting)return;const e=this.store.value,t=e.library(this.previewQuery),a=t?fe(e.state.frames,t.images):null;for(const i of new Set(a?.lanes.flatMap(r=>r.slots.map(o=>o.image.id))??[]))this.recipeAsked.has(i)||(this.recipeAsked.add(i),e.actions.getEdit(i).then(r=>this.previewRecipes={...this.previewRecipes,[i]:r.recipe}).catch(()=>{}))}updated(e){if(this.ensurePreviewImages(),this.ensurePreviewRecipes(),this.syncToolbar(),this.ensureLibraryTotal(),this.ensureCovers(),this.fresh.size){const t=[...this.fresh];this.fresh.clear(),t.forEach((a,i)=>{const r=this.renderRoot.querySelector(`[data-id="${a}"]`);r&&oe(r,[{opacity:0,transform:`scale(${Ye.press})`},{opacity:1,transform:"none"}],{duration:de.base,easing:le.out,delay:Math.min(i,8)*30,fill:"backwards"})})}}async toggle(e,t){try{await this.store.value.actions.setRotationEnabled(e.id,t)}catch{this.store.value.toast(s("sched.toast.toggleFailed"),{tone:"red"}),this.requestUpdate()}}async duplicate(e){const{id:t,...a}=e;try{await this.store.value.actions.upsertRotation(a),this.store.value.toast(s("sched.toast.duplicated"))}catch{this.store.value.toast(s("sched.toast.saveFailed"),{tone:"red"})}}async deleteRotation(e){const t=this.store.value,a=this.renderRoot.querySelector(`[data-id="${e.id}"]`);a&&await oe(a,[{opacity:1,transform:"none"},{opacity:0,transform:`translateX(-${Qe.sibling}px)`}],{duration:Math.round(de.base*.75),easing:le.in});try{await t.actions.deleteRotation(e.id)}catch{a?.getAnimations().forEach(o=>o.cancel()),t.toast(s("sched.toast.deleteFailed"),{tone:"red"});return}this.selected===e.id&&(this.selected="");const{id:i,...r}=e;t.toast(s("sched.toast.deleted"),{action:{label:s("action.undo"),run:()=>{t.actions.upsertRotation(r).catch(()=>t.toast(s("sched.toast.saveFailed"),{tone:"red"}))}}})}async resume(e,t){try{await this.store.value.actions.frameCommand(e,t)}catch{this.store.value.toast(s("sched.toast.resumeFailed"),{tone:"red"})}}async resumeAll(){try{await Promise.all(this.store.value.state.rotations.filter(e=>!e.enabled).map(e=>this.store.value.actions.setRotationEnabled(e.id,true)))}catch{this.store.value.toast(s("sched.toast.toggleFailed"),{tone:"red"})}}onMenu(e,t){t==="edit"?this.go(`/schedules/${e.id}`):t==="duplicate"?this.duplicate(e):t==="delete"&&this.deleteRotation(e)}onSaved(e){this.selected=e.detail.id,this.store.value.toast(s(e.detail.created?"sched.toast.created":"sched.toast.saved"),{tone:"green"}),this.go("/schedules")}names(e){const t=this.store.value;if(e.target_type==="frame")return[t.frameName(e.target_id)];const a=t.place(e.target_id);return a?[a.name]:[]}frameNames(e){const t=this.store.value;return V(e,t.state.places,t.state.rotations).map(a=>t.frameName(a))}notice(e,t,a,i="help.schedules.paused"){const r=n`<af-help topic=${i}></af-help>`;return this.size.value!=="narrow"?n`<af-notice tone=${e} text=${t}>${a?a(false):c}${r}</af-notice>`:n`<af-notice tone=${e} text=${t}>${r}</af-notice>${a?n`<div class="note-action">${a(true)}</div>`:c}`}notes(e){const t=this.store.value,a=t.state.isAdmin,i=[],r=this.album(e.album_id);e.source==="albums"&&e.mode!=="static"&&(r?r.image_ids.length===0&&i.push(this.notice("warning",s("sched.row.albumEmpty",{album:r.name}),p=>n`<af-button ?block=${p} size=${p?"md":"sm"} @click=${()=>this.go(`/library/album/${encodeURIComponent(r.id)}`)}>${s("sched.row.fillAlbum")}</af-button>`)):i.push(this.notice("danger",s("sched.row.noAlbum.text"),a?p=>n`<af-button ?block=${p} size=${p?"md":"sm"} @click=${()=>this.go(`/schedules/${e.id}`)}>${s("sched.row.chooseAlbum")}</af-button>`:null)));const l=V(e,t.state.places,t.state.rotations);for(const p of l){const d=t.frame(p)?.status;d?.online===false&&i.push(this.notice("danger",s("sched.row.offline",{n:1,frames:t.frameName(p),time:E(d.observed_at)}),null,"help.frame.offline"))}for(const p of l){const d=t.frame(p)?.schedule_paused,h=t.frame(p)?.temporary,u=d?.until??h?.until;u&&e.enabled&&i.push(this.notice("warning",s("sched.row.paused",{time:E(u)}),a?y=>n`<af-button ?block=${y} size=${y?"md":"sm"} icon="play" @click=${()=>void this.resume(p,d?"resume_schedule":"restore")}>${s("sched.row.resumeNow")}</af-button>`:null,"help.schedules.shifts"))}return i}renderRow(e){const t=this.store.value,a=t.state.isAdmin,i=this.album(e.album_id),{text:r,cls:o}=this.when(e),l=this.names(e).join(", "),p=this.notes(e);return n`<div class="row ${e.enabled?"":"off"}" data-id=${e.id} role="listitem">
      <af-list-item class="main" ?selected=${this.selected===e.id} @af-activate=${()=>a?this.go(`/schedules/${e.id}`):this.selected=e.id}>
        ${this.cover(i)}
        <b>${e.name||i?.name||s("sched.row.noAlbum")}</b>
        <span slot="meta" class="lines">
          <span class="sum">${e.source==="albums"&&e.mode!=="static"?rt(e,i?.name??""):pt(e,t.state.albums,false)}</span>
          <span class="targets">${l}<span class="run-inline ${o}">: ${r}</span></span>
          ${this.neverNote(e)}
        </span>
      </af-list-item>
      <div class="run ${o}">${r}</div>
      ${a?n`<af-switch .checked=${Tt(e.enabled)} @af-change=${d=>void this.toggle(e,d.detail)}><span class="sr-only">${s("sched.row.enable",{name:e.name||i?.name||""})}</span></af-switch>
            <af-menu
              label=${s("action.more")}
              .items=${[{id:"edit",label:s("sched.menu.edit"),icon:"edit"},{id:"duplicate",label:s("sched.menu.duplicate"),icon:"copy"},{id:"delete",label:s("sched.menu.delete"),icon:"trash",destructive:true}]}
              @af-select=${d=>this.onMenu(e,d.detail.id)}
            >
              <af-icon-button slot="trigger" icon="more" label=${s("action.more")}></af-icon-button>
            </af-menu>`:n`<span></span><span></span>`}
      ${p.length?n`<div class="notes">${p}</div>`:c}
    </div>`}when(e){const t=this.store.value,a=new Date(this.tick);if(!e.enabled)return{text:s("sched.row.off"),cls:"paused"};const i=t.state.sleep,r=V(e,t.state.places,t.state.rotations);if(i.frames.some(d=>d.dead_rotation_ids.includes(e.id)))return{text:s("sched.sleep.never"),cls:"paused"};if(t.budgetExhausted())return{text:s("sched.row.spent"),cls:"spent"};const o=ie(i,a),l=Ee(i,a);if(o==="away"&&l&&r.some(d=>ve(l,d,t.state.places)))return{text:s("sched.sleep.planFrom",{time:new Intl.DateTimeFormat(O(),{day:"numeric",month:"long"}).format(new Date(l.until??a))}),cls:"paused"};if(i.holds.some(d=>d.source!=="away"&&(d.until===null||Date.parse(d.until)>a.getTime())&&r.some(h=>ve(d,h,t.state.places))))return{text:s("sched.sleep.afterWake"),cls:"paused"};const p=r.map(d=>_t(e,d,a,i.plans,t.state.places)).filter(d=>d!==null).sort((d,h)=>d.at.getTime()-h.at.getTime())[0];return p?{text:ee(p.at,a),cls:""}:{text:s("sched.row.off"),cls:"paused"}}renderList(){const{rotations:e,isAdmin:t}=this.store.value.state;if(e.length===0)return this.suggesting?this.renderSuggestion():this.renderPlainEmpty();const a=n`<div class="list" role="list" aria-label=${s("sched.title")}>${e.map(i=>this.renderRow(i))}</div>`;return n`${this.renderStatement()}${a}`}renderPlainEmpty(){const{isAdmin:e}=this.store.value.state;return n`<div class="none">
      <div class="sub-head"><h2>${s("sched.sleep.schedules")}</h2></div>
      <af-empty tier="section" headline=${s("sched.empty.title")} text=${s(e?"sched.empty.text":"sched.empty.nonAdmin.text")}>
        ${e?n`<af-button ?block=${this.size.value==="narrow"} @click=${()=>this.go("/schedules/new")}>${s("sched.empty.action")}</af-button>`:c}
        <af-help slot="help" text topic="help.schedules"></af-help>
      </af-empty>
    </div>`}async albumFromAll(){const e=this.store.value;e.invalidateLibrary({});let t=await e.loadLibrary({},false,ke);for(;!t.done&&!t.error&&!t.loading;)t=await e.loadLibrary({},true,ke);if(!t.done)throw new Error(t.error??"library incomplete");return e.actions.createAlbum(s("sched.ed.albumAllName"),t.images.map(a=>a.id))}renderSugAlbum(){const{albums:e}=this.store.value.state,t=Z(e,this.sugAlbum),a=e.filter(i=>i.image_ids.length>0);return a.length===0?n`<p class="sug-album">${s("sched.sug.allImages",{album:s("sched.ed.albumAllName")})}</p>`:a.length===1&&t?n`<p class="sug-album">${s("sched.sug.fromAlbum",{album:t.name})}</p>`:n`<div class="sug-album">
      <span>${s("sched.sug.imagesFrom")}</span>
      <af-menu
        label=${s("sched.ed.album")}
        .items=${[...a.map(i=>({id:i.id,label:`${i.name} (${i.image_ids.length})`,checked:i.id===t?.id})),{id:ht,label:s("sched.ed.albumAllName"),checked:!t}]}
        @af-select=${i=>this.sugAlbum=i.detail.id}
      >
        <af-button slot="trigger" variant="quiet" trailing-icon="chevron-down">${t?.name??s("sched.ed.albumAllName")}</af-button>
      </af-menu>
    </div>`}renderSuggestion(){const e=this.store.value,{isAdmin:t,frames:a,albums:i}=e.state,r=this.size.value==="narrow",o=n`<af-empty headline=${s("sched.sug.head")} text=${s("sched.sug.text")}><af-help slot="help" text topic="help.schedules.suggestion"></af-help></af-empty>`,l=e.library(this.previewQuery);if(l?.done&&l.images.length===0)return n`<div class="none"><af-empty headline=${s("sched.sug.noImages.title")} text=${s("sched.sug.noImages.text")}>
        ${t?n`<af-button ?block=${r} @click=${()=>this.go("/library")}>${s("sched.sug.noImages.action")}</af-button>`:c}
        <af-help slot="help" text topic="help.schedules"></af-help>
      </af-empty></div>`;const p=l?fe(a,l.images):null;if(!p)return n`<div class="none">${o}</div>`;const d=e.budgetExhausted(),h=ft(p,d),u=j(p.offline.map(S=>e.frameName(S))),y=Object.fromEntries(p.lanes.map(S=>[S.deviceId,e.frameName(S.deviceId)]));return n`<div class="none">${o}</div>
      <af-schedule-suggestion .lanes=${p.lanes} .names=${y} .recipes=${this.previewRecipes} .now=${new Date(this.tick)} ?narrow=${r}></af-schedule-suggestion>
      ${t?n`${this.renderSugAlbum()}
            <div class="sug-actions">
              <af-button
                ?block=${r}
                variant="primary"
                icon="plus"
                ?loading=${this.adopting}
                ?disabled=${!h}
                disabled-reason=${d?s("sched.sug.budget"):""}
                @click=${()=>void this.adopt(p)}
                >${s("sched.sug.adopt")}</af-button
              >
              <af-button ?block=${r} @click=${()=>this.go("/schedules/new")}>${s("sched.sug.manual")}</af-button>
            </div>
            <p class="sug-note">${d?s("sched.sug.budget"):s("sched.sug.after")}</p>`:n`<p class="sug-note">${s("sched.empty.nonAdmin.text")}</p>`}
      ${p.offline.length?n`<p class="sug-note">${s(p.offline.length===1?"sched.sug.offline.one":"sched.sug.offline.many",{names:u})}</p>`:c}`}async adopt(e){if(this.adopting)return;this.adopting=true;const t=this.store.value;try{const a=Z(t.state.albums,this.sugAlbum)??await this.albumFromAll();await this.adoptParts(a.id,e.lanes.map(i=>i.deviceId),true)}catch{t.toast(s("sched.toast.saveFailed"),{tone:"red"})}finally{this.adopting=false}}async adoptParts(e,t,a){const i=this.store.value,r=[];for(const d of t)try{await i.actions.upsertRotation(ut(e,d))}catch{r.push(d)}const o=t.length>0&&r.length===t.length;let l=a&&o;if(a&&!o)try{await i.actions.upsertSleepPlan(mt())}catch{l=true}if(r.length===0&&!l){i.toast(s("sched.toast.created"),{tone:"green"});return}const p=o?s("sched.toast.adoptFailed"):[r.length?s("sched.toast.adoptFrames",{frames:j(r.map(d=>i.frameName(d)))}):"",l?s("sched.toast.adoptNight"):""].filter(Boolean).join(" ");i.toast(p,{tone:"red",action:{label:s("action.retry"),run:()=>void this.adoptParts(e,r,l)}})}renderStatement(){const e=this.store.value,{rotations:t,isAdmin:a}=e.state,i=new Date(this.tick);if(e.budgetExhausted())return n`<af-empty tier="section" headline=${s("sched.exhausted.text",{left:nt(i)})}>
        ${a?n`<af-button variant="link" trailing-icon="external" href=${Ze}>${s("sched.exhausted.action")}</af-button>`:c}
        <af-help slot="help" text topic="help.repair.budgetExhausted" about=${s("term.budgetExhausted")}></af-help>
      </af-empty>`;if(t.every(o=>!o.enabled))return n`<af-empty tier="section" headline=${s("sched.allPaused.text")}>
        ${a?n`<af-button variant="primary" icon="play" ?block=${this.size.value==="narrow"} @click=${()=>void this.resumeAll()}>${s("sched.allPaused.action")}</af-button>`:c}
        <af-help slot="help" text topic="help.schedules.paused"></af-help>
      </af-empty>`;const r=this.noMoreToday(i);return r?n`<af-empty tier="section" headline=${r}></af-empty>`:c}noMoreToday(e){const t=this.store.value,a=ge(t.state.rotations,t.state.places,t.state.sleep,e);if(!a||et(a.at,e)<1)return"";const i=j(a.groups.flatMap(r=>r.deviceIds).map(r=>t.frameName(r)));return s("sched.agenda.none",{when:ot(a.at,e),frames:i})}renderSkeleton(){return n`<div class="skel-card">${[0,1,2].map(()=>n`<af-skeleton></af-skeleton>`)}</div>
      <div class="list">${[0,1,2].map(()=>n`<div class="skel-row"><af-skeleton></af-skeleton><af-skeleton></af-skeleton><af-skeleton></af-skeleton></div>`)}</div>`}fact(){const e=this.store.value,t=new Date(this.tick),a=ge(e.state.rotations,e.state.places,e.state.sleep,t);if(!a)return"";const i=a.groups.map(r=>s("sched.sleep.nextWho",{frames:j(r.deviceIds.map(o=>e.frameName(o))),album:this.album(r.albumId)?.name??""})).join(", ");return s("sched.sleep.next",{time:ee(a.at,t),who:i})}renderEditor(){const e=this.store.value,t=this.editorId,a=!!t&&e.state.isAdmin&&(t==="new"||e.state.rotations.some(l=>l.id===t)),i=t&&t!=="new"?e.state.rotations.find(l=>l.id===t)??this.lastRotation:t==="new"?null:this.lastRotation,r={preview:l=>e.actions.previewRotationUsage(l),save:l=>e.actions.upsertRotation(l),cover:l=>this.coverOf(l),libraryTotal:()=>e.library({})?.total??null,albumFromAll:()=>this.albumFromAll()},o=t==="new"?this.route?.query.frame:void 0;return n`<af-schedule-editor
      ?open=${a}
      .rotation=${a&&t==="new"?null:i}
      .target=${o&&e.frame(o)?{type:"frame",id:o}:null}
      .frames=${e.state.frames}
      .places=${e.state.places}
      .home=${e.state.home}
      .albums=${e.state.albums}
      .rotations=${e.state.rotations}
      .usage=${e.state.usage}
      .deps=${r}
      @af-close=${()=>this.go("/schedules")}
      @af-saved=${l=>this.onSaved(l)}
    ></af-schedule-editor>`}neverNote(e){const t=this.store.value,a=t.state.sleep.frames.filter(d=>d.dead_rotation_ids.includes(e.id)).map(d=>t.frameName(d.device_id)),i=a.length&&e.enabled?n`<span class="note">${s("sched.sleep.rotNever",{frames:j(a)})} <af-help topic="help.repair.rotationNeverRuns"></af-help></span>`:c,r=e.target_type==="place"?tt(t.state.rotations):new Set,o=new Set(V(e,t.state.places,t.state.rotations)),l=t.state.places.find(d=>d.id===e.target_id)?.placements.map(d=>d.device_id).filter(d=>r.has(d)&&!o.has(d))??[],p=l.length?n`<span class="note">${s("shows.skips",{frames:j(l.map(d=>t.frameName(d)))})}</span>`:c;return n`${i}${p}`}render(){const t=this.store.value.state,a=this.size.value==="narrow";this.toggleAttribute("admin",t.isAdmin);const i=t.status!=="ready",r=i||this.noMoreToday(new Date(this.tick))?"":this.fact(),o=i?this.renderSkeleton():n`<af-sleep-section .now=${new Date(this.tick)} ?suggested=${this.suggesting}>
          <section slot="schedules">
            ${t.rotations.length>0?n`<div class="sub-head">
                  <h2>${s("sched.sleep.schedules")}</h2>
                  ${t.isAdmin&&!a?n`<af-button size="sm" icon="plus" @click=${()=>this.go("/schedules/new")}>${s("sched.new")}</af-button>`:c}
                </div>`:c}
            ${this.renderList()}
          </section>
        </af-sleep-section>`;return n`<af-page-header heading=${s("sched.title")} fact=${a?"":r}><af-help topic="help.schedules" about=${s("sched.title")}></af-help></af-page-header>${o} ${t.isAdmin&&!i?this.renderEditor():c}`}};I.styles=Pt;L([f({attribute:false})],I.prototype,"route",2);L([f()],I.prototype,"basePath",2);L([v()],I.prototype,"selected",2);L([v()],I.prototype,"tick",2);L([v()],I.prototype,"adopting",2);L([v()],I.prototype,"previewRecipes",2);L([v()],I.prototype,"sugAlbum",2);I=L([z("af-view-schedules")],I);export{I as AfViewSchedules};
