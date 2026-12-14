import{B as D,Bt as A,Gt as f,Ht as u,J as q,Lt as L,Mt as a,Ut as y,Vt as R,X as j,Xt as w,at as z,ot as M,qt as r,st as $,y as l,z as I}from"./roving-CDtp-KsG.js";import{t as P}from"./repeat-C6e9QD47.js";import{Dt as k,Tt as _,jt as S,u as B}from"./directive-helpers-B92KDYRy.js";import{f as O,n as H}from"./delivery-DySirKqh.js";import{t as U}from"./ticker-X9zXtBvB.js";import{rt as F}from"./logic-DeYFT3ox.js";import"./af-disclosure-DAwezUIA.js";import"./af-empty-CzqqFNiM.js";import"./af-filter-register-AHO6tB1l.js";import"./af-frame-D94uLWGz.js";import"./af-page-header-DI98HNxX.js";import"./activity-row-BdF5RFc-.js";import{A as V,C as X,D as E,O as N,S as G,T as J,i as K}from"./logic-BLB5z4q-.js";import{r as W,t as Y}from"./ui-Dwz45kQf.js";import"./strings-C1PXdiZp.js";var m=class extends z{constructor(...t){super(...t),this.options=[],this.value="",this.label=""}static{this.styles=[M,w`:host{display: block;min-width: 0;}af-menu{display: block;}.box{display: flex;align-items: center;gap: var(--af-space-2);width: 100%;height: var(--af-field-h);padding: 0;background: transparent;border: 0;border-bottom: var(--af-border-strong);border-radius: 0;color: var(--af-text);font: var(--af-type-body);text-align: left;cursor: pointer;transition: var(--af-state-transition);}@media (hover: hover){.box:hover{border-bottom-color: var(--af-text-2);}}.box:focus-visible{outline: none;border-bottom-color: var(--af-focus);box-shadow: 0 var(--af-line-w) 0 var(--af-focus);}.name{flex: none;color: var(--af-text-2);font: var(--af-type-meta);}.value{flex: 1;min-width: 0;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;}af-icon{flex: none;color: var(--af-text-2);}`]}get current(){return this.options.find(t=>t.id===this.value)}items(){return this.options.filter(t=>t.count!==0||t.id===this.value).map(t=>({id:t.id,label:t.label,shortcut:t.count===void 0?void 0:String(t.count),checked:t.id===this.value}))}render(){const t=this.current?.label??"";return r`<af-menu .items=${this.items()} label=${this.label} @af-select=${e=>$(this,"af-change",e.detail.id)}>
      <button slot="trigger" class="box" type="button" title=${t} aria-label=${`${this.label}: ${t}`}>
        <span class="name">${this.label}</span>
        <span class="value">${t}</span>
        <af-icon name="chevron-down"></af-icon>
      </button>
    </af-menu>`}};l([y({attribute:false})],m.prototype,"options",void 0);l([y()],m.prototype,"value",void 0);l([y()],m.prototype,"label",void 0);m=l([A("af-filter-select")],m);var Z=w`.auto{margin-top: var(--af-space-12);}.auto p{margin: 0 0 var(--af-space-5);font: var(--af-type-meta);color: var(--af-text-2);}.examples{display: grid;grid-template-columns: minmax(0, 1fr);gap: var(--af-space-5);}.example-head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-3);margin-bottom: var(--af-space-2);}.example h3{margin: 0;font: var(--af-type-sub);}.code{background: var(--af-surface-sunken);border-radius: var(--af-radius-sm);}pre{margin: 0;padding: var(--af-space-4);overflow-x: auto;font: var(--af-type-code);color: var(--af-text);tab-size: 2;}.copy{display: flex;align-items: center;gap: var(--af-space-1);font: var(--af-type-meta);color: var(--af-success-text);}.copy .done{opacity: 0;transform: translateX(var(--af-shift-menu));transition: opacity var(--af-dur-fast) var(--af-ease-out), transform var(--af-dur-fast) var(--af-ease-out);pointer-events: none;}.copy .done.on{opacity: 1;transform: none;}`,Q=1500,tt=6048e5,c=class extends z{constructor(...t){super(...t),this.basePath="",this.result="all",this.frame="all",this.search="",this.filtersOpen=false,this.copied="",this.store=new B(this),this.size=new L(this),this.tick=new U(this),this.seen=new Set,this.first=true,this.routeFrame="",this.onShortcut=e=>{e.detail==="/"&&this.searchField?.focus()}}static{this.styles=[M,Z,w`:host{display: block;}.page{display: flex;flex-direction: column;min-height: var(--_fill, 0px);}.wrap{flex: 1;}.wrap.empty{display: flex;flex-direction: column;}.wrap.empty > af-empty{flex: 1;}.toolbar{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-3) var(--af-space-4);margin-bottom: var(--af-space-6);}.toolbar af-field.search{flex: 1 1 calc(var(--af-toolbar-field-w) * 0.75);min-width: calc(var(--af-toolbar-field-w) * 0.75);max-width: calc(var(--af-toolbar-field-w) * 1.5);}.toolbar af-button.reset{--af-link-color: var(--af-text-2);}.toolbar af-filter-select{flex: 0 1 auto;max-width: min(100%, calc(var(--af-toolbar-field-w) * 1.5));}af-field.search{display: block;}.tools{display: flex;align-items: flex-end;gap: var(--af-space-2);margin-bottom: var(--af-space-5);border-bottom: var(--af-border-strong);}.tools af-field.search{flex: 1 1 auto;width: auto;min-width: 0;margin-bottom: calc(-1 * var(--af-line-w));}.filter-btn{position: relative;flex: none;margin-inline-end: calc((var(--af-icon-size) - var(--af-control-h)) / 2);}.badge{position: absolute;top: 0;right: 0;display: inline-grid;place-items: center;min-width: var(--af-icon-sm);height: var(--af-icon-sm);padding: 0 var(--af-space-1);pointer-events: none;background: var(--af-text);color: var(--af-surface-ground);border-radius: var(--af-radius-xs);font: var(--af-type-meta);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;}.sheet-registers{display: flex;flex-direction: column;gap: var(--af-space-6);}.sheet-group h3{margin: 0 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}h2.day{margin: var(--af-space-8) 0 var(--af-space-2);font: var(--af-type-section);}h2.day:first-of-type{margin-top: 0;}.group{display: block;}.showing{display: flex;flex-wrap: wrap;justify-content: center;align-items: flex-start;gap: var(--af-space-8) var(--af-space-6);margin: 0;padding: 0;list-style: none;}:host([narrow]) .showing{display: grid;grid-template-columns: repeat(2, minmax(0, 1fr));gap: var(--af-space-6) var(--af-space-4);}.showing li{display: flex;flex-direction: column;align-items: center;width: calc(var(--af-frame-mini) + var(--af-space-8));min-width: 0;text-align: center;}:host([narrow]) .showing li{width: auto;}.showing .stage{display: flex;align-items: flex-end;justify-content: center;min-height: var(--af-frame-mini);margin-bottom: var(--af-space-3);}.showing .name{font: var(--af-type-ui-strong);overflow-wrap: anywhere;}.showing .title{font: var(--af-type-meta);color: var(--af-text-2);overflow-wrap: anywhere;}`]}connectedCallback(){super.connectedCallback(),this.watchFill(),this.addEventListener("af-shortcut",this.onShortcut)}disconnectedCallback(){super.disconnectedCallback(),this.fillObserver?.disconnect(),this.fillObserver=void 0,this.removeEventListener("af-shortcut",this.onShortcut)}watchFill(){const t=this.fillObserver?null:W(this);t&&(this.fillObserver=new ResizeObserver(()=>{const e=this.parentElement?getComputedStyle(this.parentElement):null,s=e?(parseFloat(e.paddingTop)||0)+(parseFloat(e.paddingBottom)||0):0;this.style.setProperty("--_fill",`${Math.max(0,t.clientHeight-s)}px`)}),this.fillObserver.observe(t))}willUpdate(t){const e=this.route?.params[0]??"";t.has("route")&&e!==this.routeFrame&&(this.routeFrame=e,this.frame=e&&this.store.value.frame(e)?e:"all")}updated(){const t=[...this.renderRoot.querySelectorAll("af-activity-row")],e=t.filter(s=>!this.seen.has(s.dataset.id??""));for(const s of t)this.seen.add(s.dataset.id??"");if(this.first&&t.length)this.first=false;else if(!this.first)for(const s of e)j(s,[{opacity:0,transform:`translateY(${-q.under}px)`},{opacity:1,transform:"none"}],{duration:I.slow,easing:D.out,fill:"backwards"})}async copy(t,e){if(!await Y(e)){this.store.value.toast(a("activity.copyFailed"),{tone:"red"});return}this.copied=t,window.setTimeout(()=>this.copied=this.copied===t?"":this.copied,Q)}resultOptions(t){return G.map(e=>({id:e,label:e==="all"?a("activity.filter.all"):e==="active"?a("activity.filter.active"):a(`phase.${e}.label`),count:t[e]}))}frameOptions(){const t=this.store.value;return[{id:"all",label:a("activity.filter.all")},...t.house().flat.map(e=>({id:e.info.device_id,label:t.frameName(e.info.device_id)}))]}registers(t){const e=(s,o)=>r`<div class="sheet-group"><h3 aria-hidden="true">${s}</h3>${o}</div>`;return r`${e(a("activity.filter.result"),r`<af-filter-register variant="list" hide-legend label=${a("activity.filter.result")} .options=${this.resultOptions(t)} value=${this.result} @af-change=${s=>this.result=s.detail}></af-filter-register>`)}
      ${this.store.value.house().flat.length>1?e(a("activity.filter.frame"),r`<af-filter-register variant="list" hide-legend label=${a("activity.filter.frame")} .options=${this.frameOptions()} value=${this.frame} @af-change=${s=>this.frame=s.detail}></af-filter-register>`):f}`}toolbar(t,e){const s=this.result!=="all"||this.frame!=="all"||this.search.trim()!=="";return r`<div class="toolbar">
      ${t}
      <af-filter-select label=${a("activity.filter.result")} .options=${this.resultOptions(e)} .value=${this.result} @af-change=${o=>this.result=o.detail}></af-filter-select>
      ${this.store.value.house().flat.length>1?r`<af-filter-select class="frame" label=${a("activity.filter.frame")} .options=${this.frameOptions()} .value=${this.frame} @af-change=${o=>this.frame=o.detail}></af-filter-select>`:f}
      ${s?r`<af-button class="reset" variant="link" @click=${()=>this.resetFromToolbar()}>${a("activity.reset")}</af-button>`:f}
    </div>`}resetFromToolbar(){this.reset(),this.updateComplete.then(()=>this.renderRoot.querySelector("af-field.search")?.focus())}reset(){this.result="all",this.frame="all",this.search=""}noMatch(t,e,s){const o=this.store.value,i=r`<af-button variant="secondary" @click=${()=>this.reset()}>${a("activity.reset")}</af-button>`,n=t.filter(p=>Date.parse(p.created_at)>=s-tt),g=n.every(p=>["shown","replaced"].includes(V(p)));if(this.result==="failed"&&e.failed===0&&!this.search.trim()&&n.length>0&&g)return r`<af-empty headline=${a("activity.noMatch.failed.title")} text=${a("activity.noMatch.failed.text",{count:n.length})}>${i}</af-empty>`;const h=this.frame==="all"?void 0:o.frame(this.frame),d=h&&n.length===0?a("activity.noMatch.text",{frame:o.frameName(this.frame)}):"";return r`<af-empty headline=${a("activity.noMatch.title")} text=${d}>
      ${h?.current_url?this.lastImage(h):f}${i}
    </af-empty>`}lastImage(t){const{frames:e}=this.store.value.state,s=_(t.info);return r`<af-frame
      slot="object"
      shadow
      orientation=${O(t.info.mounting)}
      .scale=${S(s,F.frameMini,k(e))}
      gen=${s.gen}
      size=${s.size}
      color=${s.color}
      src=${t.current_url??""}
      avg-color=${t.avg_color??""}
      alt=${t.current_title??""}
      .mat=${t.info.mat_percent}
      state="idle"
      .arrival=${H(this.store.value.lastDelivery(t.info.device_id),t.confirm_stats,this.tick.now)}
    ></af-frame>`}firstSend(){const{frames:t,isAdmin:e}=this.store.value.state,s=t.length,o=k(t);return r`<af-empty stack headline=${a("activity.empty.title")} text=${a("activity.empty.text")}>
      <ul slot="object" class="showing" aria-label=${a(s===1?"activity.now.one":"activity.now.many",{n:s})}>
        ${t.map(i=>{const n=_(i.info);return r`<li>
            <div class="stage">
              <af-frame
                shadow
                orientation=${O(i.info.mounting)}
                .scale=${S(n,F.frameMini,o)}
                gen=${n.gen}
                size=${n.size}
                color=${n.color}
                src=${i.current_url??""}
                avg-color=${i.avg_color??""}
                alt=${i.current_title??""}
                .mat=${i.info.mat_percent}
                state=${i.status?i.status.online===false?"offline":i.current_url?"idle":"empty":"loading"}
              ></af-frame>
            </div>
            <span class="name">${i.info.name}</span>
            ${i.current_title?r`<span class="title">${i.current_title}</span>`:f}
          </li>`})}
      </ul>
      ${e?r`<af-button variant="primary" icon="send" @click=${()=>$(this,"af-navigate",`${this.basePath}/frames`)}>${a("activity.empty.send")}</af-button>`:f}
      <span slot="after">${a("activity.now.sub")}</span>
    </af-empty>`}examples(){const t=this.store.value.state,e=t.frames.find(i=>i.info.device_id===this.frame)??t.frames[0],s=t.deliveries.find(i=>i.device_id===e?.info.device_id)?.image_id??t.deliveries[0]?.image_id,o=K(e,t.albums[0],s);return r`<af-disclosure class="auto" heading=${a("activity.auto.title")}>
      <p>${a("activity.auto.text")} <af-help topic="help.automation.show"></af-help></p>
      <div class="examples">
        ${o.map(i=>r`<div class="example">
            <div class="example-head">
              <h3>${a(`activity.auto.${i.id}`)} <af-help topic=${i.id==="temporary"?"help.automation.temporary":i.id==="random"?"help.automation.random":"help.automation.events"} about=${a(`activity.auto.${i.id}`)}></af-help></h3>
              <div class="copy">
                <span class="done ${this.copied===i.id?"on":""}" aria-live="polite">${this.copied===i.id?a("activity.copied"):""}</span>
                <af-icon-button size="sm" icon=${this.copied===i.id?"check":"copy"} label=${a("action.copy")} @click=${()=>{this.copy(i.id,i.yaml)}}></af-icon-button>
              </div>
            </div>
            <div class="code"><pre><code>${i.yaml}</code></pre></div>
          </div>`)}
      </div>
    </af-disclosure>`}render(){const t=this.store.value.state.deliveries,e=this.tick.now,s=this.size.value==="narrow";this.toggleAttribute("narrow",s);const o={result:this.result,frame:this.frame,query:this.search},i=E(t,{...o,result:"all",query:""}),n=E(t,o),g=N(n,e),h=X(t,e),d=(this.result!=="all"?1:0)+(this.frame!=="all"?1:0),p=J(i),x=r`<af-field class="search" variant="search" label=${a("activity.search")} placeholder=${a("activity.search")} .value=${this.search} @af-input=${b=>this.search=b.detail}></af-field>`,T=s?r`<div class="tools">
            ${x}
            <span class="filter-btn">
              <af-icon-button icon="sliders" label=${d?a("activity.filterActive",{n:d}):a("activity.filter")} @click=${()=>this.filtersOpen=true}></af-icon-button>
              ${d?r`<span class="badge" aria-hidden="true">${d}</span>`:f}
            </span>
          </div>
          <af-sheet ?open=${this.filtersOpen} heading=${a("activity.filter")} @af-close=${()=>this.filtersOpen=false}>
            <div class="sheet-registers">${this.registers(p)}</div>
            <af-button slot="footer" variant="quiet" @click=${()=>this.reset()}>${a("activity.reset")}</af-button>
            <af-button slot="footer" variant="primary" @click=${()=>this.filtersOpen=false}>${a("activity.show",{n:n.length})}</af-button>
          </af-sheet>`:f;return r`<div class="page">
      <af-page-header heading=${a("nav.activity")} fact=${h.text} ?problem=${h.problem}><af-help slot="help" topic="help.activity" about=${a("nav.activity")}></af-help></af-page-header>
      <div class="wrap ${t.length===0?"empty":""}">
        ${t.length===0&&this.store.value.state.frames.length>0?this.firstSend():t.length===0?r`<af-empty headline=${a("activity.empty.title")} text=${a("activity.empty.text")}>
              <af-button variant="primary" @click=${()=>$(this,"af-navigate",`${this.basePath}/frames`)}>${a("activity.empty.action")}</af-button>
              <af-help slot="help" text topic="help.send"></af-help>
            </af-empty>`:r`${T}
              ${s?f:this.toolbar(x,p)}
              ${g.length===0?this.noMatch(i,p,e):g.map(b=>r`<h2 class="day">${b.label}</h2>
                      <div class="group">
                        ${P(b.items,v=>v.id,v=>r`<af-activity-row data-id=${v.id} expandable show-frame ?open=${v.id===this.route?.query.delivery} .delivery=${v}></af-activity-row>`)}
                      </div>`)}`}
        ${this.examples()}
      </div>
    </div>`}};l([y({attribute:false})],c.prototype,"route",void 0);l([y()],c.prototype,"basePath",void 0);l([u()],c.prototype,"result",void 0);l([u()],c.prototype,"frame",void 0);l([u()],c.prototype,"search",void 0);l([u()],c.prototype,"filtersOpen",void 0);l([u()],c.prototype,"copied",void 0);l([R("af-field.search")],c.prototype,"searchField",void 0);c=l([A("af-view-activity")],c);export{c as AfViewActivity};
