import{a1 as Q,b as P,i as U,n as b,r as u,m as R,A as D,S as B,a as j,q as V,o as $,ac as Y,t as a,e as W,f as s,c as f,U as Z,Y as J,aa as X,X as ee,u as te,j as K}from"./main-CL3v-DH4.js";import"./logic-DYrzdz6H.js";import"./af-filter-register-jRRZk4Sb.js";import"./af-segmented-BHZTq3c-.js";import"./af-send-button-CyzBqcGV.js";import"./sleep-logic-CptCaLlg.js";import"./strings-DEeOxG4D.js";var ae=Object.defineProperty,ie=Object.getOwnPropertyDescriptor,l=(e,t,r,i)=>{for(var o=i>1?void 0:i?ie(t,r):t,p=e.length-1,h;p>=0;p--)(h=e[p])&&(o=(i?h(t,r,o):h(o))||o);return i&&o&&ae(t,r,o),o};Q({"picker.sub.portrait":["F\xFCr {frame}, h\xE4ngt im Hochformat","For {frame}, hangs in portrait"],"picker.sub.landscape":["F\xFCr {frame}, h\xE4ngt im Querformat","For {frame}, hangs in landscape"],"picker.help.cover.portrait":["F\xFCllt den Rahmen im Hochformat, die R\xE4nder werden beschnitten.","Fills the frame in portrait, the edges are cropped."],"picker.help.cover.landscape":["F\xFCllt den Rahmen im Querformat, die R\xE4nder werden beschnitten.","Fills the frame in landscape, the edges are cropped."],"picker.help.contain.portrait":["Zeigt das ganze Bild im Hochformat, freie Fl\xE4chen bleiben einfarbig.","Shows the whole picture in portrait, free space stays plain."],"picker.help.contain.landscape":["Zeigt das ganze Bild im Querformat, freie Fl\xE4chen bleiben einfarbig.","Shows the whole picture in landscape, free space stays plain."],"picker.caption.shown":["Wird gerade angezeigt","Showing now"],"picker.caption.onFrame":["Auf dem Rahmen","On the frame"],"picker.summary.cover":["{title}, f\xFCllend.","{title}, filling the frame."],"picker.summary.contain":["{title}, eingepasst.","{title}, fitted."],"picker.usually":["Meist {min} bis {max} s.","Usually {min} to {max} s."],"picker.preview":["Vorschau auf {frame}","Preview on {frame}"],"picker.uploading":["L\xE4dt hoch \u2026","Uploading \u2026"],"picker.drop":["Oder Bilder hierher ziehen.","Or drag pictures here."],"picker.dropNow":["Loslassen zum Hochladen","Release to upload"]});function H(e){return e.filter(t=>t.type.startsWith("image/")||/\.(heic|heif)$/i.test(t.name))}async function se(e,t,r){const i=[];let o="";for(const p of H(t))try{i.push(await e.actions.upload(p,{albumId:r}))}catch(h){o=te(h)}return i.length&&e.toast(a("toast.uploaded",{n:i.length}),{tone:"green"}),o&&e.toast(a("toast.uploadFailed",{reason:o}),{tone:"red"}),i}function re(e){return e.info.orientation??(e.info.mounting%180===90?"landscape":"portrait")}const T=12;function oe(e,t,r){return e===t?"shown":r.has(e)?"onFrame":""}let d=class extends D{constructor(){super(...arguments),this.deviceId="",this.open=false,this.temporary=false,this.album="all",this.search="",this.selected="",this.fit="cover",this.temp=false,this.sending=false,this.tiles=0,this.store=new B(this),this.size=new j(this),this.searchTimer=0,this.tilesTimer=0,this.idle=0,this.lastKey="",this.onUploaded=e=>{e.detail.length===1&&(this.selected=e.detail[0]?.id??""),window.clearTimeout(this.searchTimer),this.search="",this.store.value.invalidateLibrary(this.query),this.lastKey="",this.requestUpdate()},this.clearSearch=()=>{window.clearTimeout(this.searchTimer),this.search=""}}get query(){return{view:"all",album:this.album==="all"?null:this.album,query:this.search}}connectedCallback(){super.connectedCallback();const e=()=>{this.idle=0,!(this.open||!this.isConnected||!this.deviceId)&&this.store.value.loadLibrary(this.query).then(()=>{this.tiles<T&&(this.tiles=T)}).catch(()=>{})};this.idle=typeof requestIdleCallback=="function"?requestIdleCallback(e,{timeout:1500}):window.setTimeout(e,600)}willUpdate(e){e.has("open")&&this.open&&(this.temp=this.temporary,this.selected="",this.fit="cover",this.tiles<T&&(this.tiles=T),window.clearTimeout(this.tilesTimer),this.tilesTimer=window.setTimeout(()=>this.tiles=Number.POSITIVE_INFINITY,V.slow+160))}updated(){if(!this.open)return;const e=JSON.stringify(this.query);e!==this.lastKey&&(this.lastKey=e,this.store.value.loadLibrary(this.query)),this.observer?.disconnect();const t=this.sentinel;t&&typeof IntersectionObserver=="function"&&(this.observer=new IntersectionObserver(r=>{const i=this.store.value.library(this.query);r.some(o=>o.isIntersecting)&&i&&!i.done&&!i.loading&&this.store.value.loadLibrary(this.query,true)}),this.observer.observe(t))}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),window.clearTimeout(this.searchTimer),window.clearTimeout(this.tilesTimer),this.idle&&typeof cancelIdleCallback=="function"?cancelIdleCallback(this.idle):window.clearTimeout(this.idle),this.idle=0}async send(){const e=this.store.value;if(!(!this.selected||this.sending)){this.sending=true;try{await e.actions.send({image_ids:[this.selected],targets:[this.deviceId],fit:this.fit,temporary_seconds:this.temp?3600:null}),$(this,"af-close")}catch(t){const r=t instanceof Y&&t.code==="budget_exhausted"?a("term.budgetExhausted"):W(t);e.toast(a("frames.sendFailed",{reason:r}),{tone:"red"})}finally{this.sending=false}}}renderEmpty(e){if(this.search)return s`<af-empty headline=${a("frames.picker.empty.title",{query:this.search})} text=${a("frames.picker.empty.text")}>
        <af-button icon="close" @click=${this.clearSearch}>${a("frames.picker.empty.action")}</af-button>
      </af-empty>`;const t=this.store.value.state.albums.find(o=>o.id===this.album),[r,i]=t?[a("picker.empty.album.title",{album:t.name}),a("picker.empty.album.text")]:[a("picker.empty.library.title"),a("picker.empty.library.text",{frame:e})];return s`<af-picker-upload
      album-id=${t?.id??""}
      headline=${r}
      text=${i}
      @af-uploaded=${this.onUploaded}
    ></af-picker-upload>`}renderGrid(e,t){const i=this.store.value.library(this.query),o=!i||i.loading&&i.images.length===0;return s`<af-skeleton-gate class="gate" ?loading=${o}>
      <div slot="skeleton" class="grid" style="--_ratio:${t}">${Array.from({length:12},()=>s`<af-skeleton class="skeleton"></af-skeleton>`)}</div>
      ${o||!i?f:this.renderLoaded(e,t,i)}
    </af-skeleton-gate>`}renderLoaded(e,t,r){const i=this.store.value;if(r.error&&r.images.length===0)return s`<af-inline-error
        message=${a("frames.picker.failed")}
        detail=${r.error}
        @af-retry=${()=>{i.invalidateLibrary(this.query),this.lastKey="",this.requestUpdate()}}
      ></af-inline-error>`;if(r.images.length===0)return this.renderEmpty(this.store.value.frameName(e.info.device_id));const o=i.budgetExhausted(),p=i.state.deliveries.filter(n=>n.device_id===e.info.device_id),h=p.find(n=>n.phase==="shown")?.image_id??null,g=new Set(p.filter(n=>n.phase==="shown"||n.phase==="replaced").map(n=>n.image_id)),w=i.state.albums;return s`<div class="grid" role="radiogroup" aria-label=${a("frames.picker.title")} style="--_ratio:${t}">
        ${Z(r.images.slice(0,this.tiles),n=>n.id,n=>{const v=oe(n.id,h,g),y=v==="shown"?a("picker.caption.shown"):v==="onFrame"?a("picker.caption.onFrame"):w.find(k=>n.albums.includes(k.id))?.name??"";return s`<af-thumb
              class="tile"
              radio
              .image=${n}
              ratio=${t}
              ?selected=${this.selected===n.id}
              data-id=${n.id}
              @click=${()=>this.selected=n.id}
              @dblclick=${()=>{this.selected=n.id,o||this.send()}}
            >
              <span slot="caption" class="cap">
                <span class="picture-title">${n.title??a("common.untitled")}</span>
                ${y?s`<span class="state">${y}</span>`:f}
              </span>
            </af-thumb>`})}
      </div>
      ${this.tiles===Number.POSITIVE_INFINITY?s`<div class="sentinel"></div>`:f}`}render(){const e=this.store.value,t=e.frame(this.deviceId);if(!t)return f;const r=e.frameName(t.info.device_id),i=re(t),o=i==="landscape"?"4 / 3":"3 / 4",p=this.size.value,h=p==="narrow",g=e.budgetExhausted(),w=e.library({view:"all",album:null,query:""})?.total,n=[{id:"all",label:a("frames.picker.all"),...w!=null?{count:w}:{}},...e.state.albums.map(c=>({id:c.id,label:c.name,count:c.image_ids.length}))],v=e.library(this.query)?.images.find(c=>c.id===this.selected)??e.image(this.selected),y=c=>s`<af-filter-register
      variant=${c}
      label=${a("frames.picker.albums")}
      .options=${n}
      value=${this.album}
      @af-change=${G=>{this.album=G.detail,this.selected=""}}
    ></af-filter-register>`,k=s`<af-field
      variant="search"
      label=${a("frames.picker.search")}
      placeholder=${a("frames.picker.search")}
      .value=${this.search}
      @af-input=${c=>{window.clearTimeout(this.searchTimer),this.searchTimer=window.setTimeout(()=>this.search=c.detail,250)}}
    ></af-field>`,x=J(t.info),q=s`<af-frame
      orientation=${i}
      gen=${x.gen}
      size=${x.size}
      color=${x.color}
      style=${`--_w:${X(x).w};--_l:${ee(e.state.frames)}`}
      fit=${this.fit}
      src=${v?.image_url??""}
      avg-color=${v?.avg_color??""}
      .focal=${v?.focal??[.5,.5]}
      mat-color=${this.fit==="contain"?t.info.contain_background:""}
      alt=${a("picker.preview",{frame:r})}
      .sweep=${false}
      shadow
    ></af-frame>`,E=s`<af-segmented
      label=${a("frames.picker.fit")}
      .options=${[{id:"cover",label:a("term.fit.cover")},{id:"contain",label:a("term.fit.contain")}]}
      value=${this.fit}
      @af-change=${c=>this.fit=c.detail}
    ></af-segmented>`,O=s`<p class="help">${a(`picker.help.${this.fit}.${i}`)}</p>`,S=s`<af-switch label=${a("term.temporary")} ?checked=${this.temp} @af-change=${c=>this.temp=c.detail}></af-switch>`,I=t.confirm_stats,z=g?s`<p class="summary reason">${a("term.budgetExhausted")}</p>`:v?s`<p class="summary">
            ${a(`picker.summary.${this.fit}`,{title:v.title??a("common.untitled")})}
            ${I?a("picker.usually",{min:Math.round(I.median_s),max:Math.round(I.p90_s)}):f}
          </p>`:s`<p class="summary">${a("frames.picker.pickFirst")}</p>`,M=s`<af-button @click=${()=>$(this,"af-close")}>${a("action.cancel")}</af-button>`,L=(c=false)=>s`<af-send-button
      class="send"
      single
      ?narrow=${c}
      .targets=${[{id:t.info.device_id,name:r,orientation:i}]}
      ?busy=${this.sending}
      ?disabled=${!this.selected||g}
      disabled-reason=${g?a("term.budgetExhausted"):a("frames.picker.pickFirst")}
      @af-send=${()=>void this.send()}
    ></af-send-button>`,C=a(`picker.sub.${i}`,{frame:r}),A=c=>{c.stopPropagation(),$(this,"af-close")};if(h)return s`<af-sheet ?open=${this.open} focus-title detent="full" heading=${a("frames.picker.title")} sub=${C} @af-close=${A}>
        <div class="nbody">${y("inline")}${k}${this.renderGrid(t,o)}</div>
        <div class="nfoot" slot="footer">
          ${this.selected?s`<div class="dock">${q}<div class="opts">${E}${O}${S}</div></div>`:f}
          ${g||!this.selected?z:f}
          <div class="actions">
            <af-button block @click=${()=>$(this,"af-close")}>${a("action.cancel")}</af-button>
            ${L(true)}
          </div>
        </div>
      </af-sheet>`;const F=p==="medium",_=e.library(this.query),N=!!_&&!_.loading&&!_.error&&_.images.length===0;return s`<af-dialog size="xl" ?open=${this.open} focus-title heading=${a("frames.picker.title")} sub=${C} @af-close=${A}>
      <div class="layout ${F?"medium":""} ${N?"bare":""}">
        ${F?f:s`<nav class="rail">${y("list")}</nav>`}
        <div class="main">
          <div class="tools">${F?y("inline"):f}${k}</div>
          ${this.renderGrid(t,o)}
        </div>
        ${N?f:s`<div class="side">${q}${E}${O}${S}</div>`}
      </div>
      <div class="foot" slot="footer">${z}${M}${L()}</div>
    </af-dialog>`}};d.styles=[P,U`:host{display: contents;}.layout{display: grid;grid-template-columns: var(--af-rail) minmax(0, 1fr) var(--af-picker-side-w);height: 100%;min-height: 0;border-top: var(--af-border);}.layout.medium{grid-template-columns: minmax(0, 1fr) var(--af-picker-side-w-medium);}.layout.bare{grid-template-columns: var(--af-rail) minmax(0, 1fr);}.layout.bare.medium{grid-template-columns: minmax(0, 1fr);}.layout.bare .main{display: flex;flex-direction: column;}.layout.bare .main > .gate > *{flex: 1 1 auto;min-height: 0;}.rail{min-height: 0;overflow: auto;padding: var(--af-space-4) var(--af-space-3) var(--af-space-4) var(--af-sheet-inset);border-right: var(--af-border);}.main{min-height: 0;overflow: auto;overscroll-behavior: contain;padding: var(--af-space-4) var(--af-sheet-inset) var(--af-space-6);}.side{display: flex;flex-direction: column;align-items: center;gap: var(--af-space-4);min-height: 0;overflow: auto;padding: var(--af-space-8) var(--af-space-6) var(--af-space-6);background: var(--af-surface-sunken);border-left: var(--af-border);text-align: center;}.side af-frame{--af-frame-w: calc(var(--af-frame-scale-home) * var(--_w) / var(--_l));max-width: 100%;}.help{margin: 0;max-width: var(--af-measure-help);color: var(--af-text-2);font: var(--af-type-meta);text-wrap: pretty;}.tools{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-3) var(--af-space-6);margin-bottom: var(--af-space-4);}.tools af-filter-register{flex: 1 1 var(--af-toolbar-field-w);min-width: 0;}.tools af-field{flex: 0 1 var(--af-toolbar-field-w);min-width: var(--af-tile-min);}.grid{display: grid;grid-template-columns: repeat(auto-fill, minmax(var(--af-tile-min), 1fr));gap: var(--af-space-5) var(--af-space-4);align-items: start;}.tile{min-width: 0;}.cap{display: grid;gap: var(--af-space-0);min-width: 0;}.cap .picture-title{overflow-wrap: anywhere;font: var(--af-type-ui);color: var(--af-text);}.cap .state{color: var(--af-text-2);font: var(--af-type-meta);}.skeleton{--af-skeleton-ratio: 3 / 4;--af-skeleton-h: auto;}.sentinel{height: var(--af-line-w);}.gate{display: contents;}.foot{display: flex;flex: 1;flex-wrap: wrap;align-items: center;justify-content: flex-end;gap: var(--af-space-3);min-width: 0;}.summary{flex: 1 1 var(--af-toolbar-field-w);margin: 0;min-width: 0;color: var(--af-text-2);font: var(--af-type-meta);text-wrap: pretty;}.summary.reason{color: var(--af-danger-text);}.nbody{display: grid;gap: var(--af-space-3);}.nbody .grid{grid-template-columns: repeat(2, minmax(0, 1fr));gap: var(--af-space-4) var(--af-space-3);}.dock{display: grid;grid-template-columns: var(--af-thumb-lg) minmax(0, 1fr);align-items: start;gap: var(--af-space-2) var(--af-space-4);width: 100%;}.dock af-frame{--af-frame-w: calc(var(--af-frame-scale-dock) * var(--_w) / var(--_l));}.dock .opts{display: grid;gap: var(--af-space-2);min-width: 0;}.dock .help{max-width: none;}.nfoot{display: grid;gap: var(--af-space-3);width: 100%;}.nfoot .actions{display: grid;grid-template-columns: repeat(2, minmax(0, 1fr));gap: var(--af-space-3);}.nfoot .summary.reason{flex: none;}`];l([b({attribute:"device-id"})],d.prototype,"deviceId",2);l([b({type:Boolean,reflect:true})],d.prototype,"open",2);l([b({type:Boolean})],d.prototype,"temporary",2);l([u()],d.prototype,"album",2);l([u()],d.prototype,"search",2);l([u()],d.prototype,"selected",2);l([u()],d.prototype,"fit",2);l([u()],d.prototype,"temp",2);l([u()],d.prototype,"sending",2);l([u()],d.prototype,"tiles",2);l([R(".sentinel")],d.prototype,"sentinel",2);d=l([K("af-frame-picker")],d);let m=class extends D{constructor(){super(...arguments),this.headline="",this.text="",this.albumId="",this.uploading=false,this.over=false,this.store=new B(this),this.size=new j(this),this.onOver=e=>{this.files(e)&&(e.preventDefault(),e.dataTransfer&&(e.dataTransfer.dropEffect="copy"),this.over=true)},this.onLeave=e=>{e.currentTarget.contains(e.relatedTarget)||(this.over=false)},this.onDrop=e=>{this.files(e)&&(e.preventDefault(),e.stopPropagation(),this.over=false,this.upload([...e.dataTransfer?.files??[]]),this.dispatchEvent(new Event("drop",{bubbles:true,composed:true})))}}async upload(e){if(!this.store.value.state.isAdmin||!H(e).length||this.uploading)return;this.uploading=true;const t=await se(this.store.value,e,this.albumId||null);this.uploading=false,t.length&&$(this,"af-uploaded",t)}files(e){return[...e.dataTransfer?.types??[]].includes("Files")}render(){return this.store.value.state.isAdmin?s`<div class="drop ${this.over?"over":""}" @dragenter=${this.onOver} @dragover=${this.onOver} @dragleave=${this.onLeave} @drop=${this.onDrop}>
      <af-empty headline=${this.headline} text=${this.text}>
        <af-button variant="primary" icon="upload" ?loading=${this.uploading} loading-label=${a("picker.uploading")} @click=${()=>this.input?.click()}
          >${a("picker.empty.library.action")}</af-button
        >
      </af-empty>
      ${this.size.value==="narrow"?f:s`<p class="hint" aria-hidden="true">${this.over?a("picker.dropNow"):a("picker.drop")}</p>`}
      <input
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        hidden
        @change=${e=>{const t=e.target;this.upload([...t.files??[]]),t.value=""}}
      />
    </div>`:s`<af-empty headline=${this.headline}></af-empty>`}};m.styles=[P,U`:host{display: flex;flex-direction: column;}.drop{margin-block: auto;margin-inline: calc(-1 * var(--af-space-4));padding: 0 var(--af-space-4) var(--af-space-4);}.drop.over{outline: var(--af-border-drop);outline-offset: calc(-1 * var(--af-rule-w));}af-empty{padding-bottom: 0;}.hint{margin: var(--af-space-3) 0 0;color: var(--af-text-2);font: var(--af-type-meta);}`];l([b()],m.prototype,"headline",2);l([b()],m.prototype,"text",2);l([b({attribute:"album-id"})],m.prototype,"albumId",2);l([u()],m.prototype,"uploading",2);l([u()],m.prototype,"over",2);l([R("input[type=file]")],m.prototype,"input",2);m=l([K("af-picker-upload")],m);export{se as a,re as o,H as u};
