import{B as z,Ht as A,J as M,Jt as r,Kt as m,Nt as a,Rt as C,Ut as u,Vt as T,Wt as F,X as D,Zt as O,at as R,ot as j,st as $,y as p,z as I}from"./roving-BO1GVkgY.js";import{t as L}from"./repeat-CPYamTuw.js";import{Dt as b,Tt as w,jt as x,u as P}from"./directive-helpers-CbOPR315.js";import{f as _,n as q}from"./delivery-Dx8hWt2n.js";import{t as B}from"./ticker-BZXLzct5.js";import{tt as k}from"./logic-Bv5LsyLD.js";import"./af-disclosure-kx3xq63w.js";import"./af-empty-CKPy0Kv9.js";import"./af-filter-register-Db34fcfr.js";import"./af-frame-mSPKg7lw.js";import"./af-page-header-wY930d55.js";import"./activity-row-C0pCKFkK.js";import{A as H,C as U,D as S,O as N,S as V,T as J,i as K}from"./logic-Bu6_d7SM.js";import{r as W,t as X}from"./ui-CXVfEWiR.js";import"./strings-BTWxzkPo.js";var Z=O`.auto{margin-top: var(--af-space-12);}.auto p{margin: 0 0 var(--af-space-5);font: var(--af-type-meta);color: var(--af-text-2);}.examples{display: grid;grid-template-columns: minmax(0, 1fr);gap: var(--af-space-5);}.example-head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-3);margin-bottom: var(--af-space-2);}.example h3{margin: 0;font: var(--af-type-sub);}.code{background: var(--af-surface-sunken);border-radius: var(--af-radius-sm);}pre{margin: 0;padding: var(--af-space-4);overflow-x: auto;font: var(--af-type-code);color: var(--af-text);tab-size: 2;}.copy{display: flex;align-items: center;gap: var(--af-space-1);font: var(--af-type-meta);color: var(--af-success-text);}.copy .done{opacity: 0;transform: translateX(var(--af-shift-menu));transition: opacity var(--af-dur-fast) var(--af-ease-out), transform var(--af-dur-fast) var(--af-ease-out);pointer-events: none;}.copy .done.on{opacity: 1;transform: none;}`,Y=1500,G=6048e5,c=class extends R{constructor(...t){super(...t),this.basePath="",this.result="all",this.frame="all",this.search="",this.filtersOpen=false,this.copied="",this.store=new P(this),this.size=new C(this),this.tick=new B(this),this.seen=new Set,this.first=true,this.routeFrame="",this.onShortcut=i=>{i.detail==="/"&&this.searchField?.focus()}}static{this.styles=[j,Z,O`:host{display: block;}.page{display: flex;flex-direction: column;min-height: var(--_fill, 0px);}.wrap{flex: 1;}.wrap.empty{display: flex;flex-direction: column;}.wrap.empty > af-empty{flex: 1;}.filters{display: flex;flex-wrap: wrap;align-items: flex-end;gap: var(--af-space-3) var(--af-space-8);margin-bottom: var(--af-space-6);border-bottom: var(--af-border);}.field{display: flex;flex-direction: column;min-width: 0;max-width: 100%;}.field > span{font: var(--af-type-meta);color: var(--af-text-2);}.search{flex: 1 1 calc(var(--af-toolbar-field-w) * 0.75);min-width: calc(var(--af-toolbar-field-w) * 0.75);}af-field.search{display: block;}.filters af-field.search{margin-bottom: calc(-1 * var(--af-line-w));}.tools{display: flex;align-items: flex-end;gap: var(--af-space-2);margin-bottom: var(--af-space-5);border-bottom: var(--af-border-strong);}.tools af-field.search{flex: 1 1 auto;width: auto;min-width: 0;margin-bottom: calc(-1 * var(--af-line-w));}.filter-btn{position: relative;flex: none;margin-inline-end: calc((var(--af-icon-size) - var(--af-control-h)) / 2);}.badge{position: absolute;top: 0;right: 0;display: inline-grid;place-items: center;min-width: var(--af-icon-sm);height: var(--af-icon-sm);padding: 0 var(--af-space-1);pointer-events: none;background: var(--af-text);color: var(--af-surface-ground);border-radius: var(--af-radius-xs);font: var(--af-type-meta);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;}.sheet-registers{display: flex;flex-direction: column;gap: var(--af-space-6);}.sheet-group h3{margin: 0 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}h2.day{margin: var(--af-space-8) 0 var(--af-space-2);font: var(--af-type-section);}h2.day:first-of-type{margin-top: 0;}.group{display: block;}.showing{display: flex;flex-wrap: wrap;justify-content: center;align-items: flex-start;gap: var(--af-space-8) var(--af-space-6);margin: 0;padding: 0;list-style: none;}:host([narrow]) .showing{display: grid;grid-template-columns: repeat(2, minmax(0, 1fr));gap: var(--af-space-6) var(--af-space-4);}.showing li{display: flex;flex-direction: column;align-items: center;width: calc(var(--af-frame-mini) + var(--af-space-8));min-width: 0;text-align: center;}:host([narrow]) .showing li{width: auto;}.showing .stage{display: flex;align-items: flex-end;justify-content: center;min-height: var(--af-frame-mini);margin-bottom: var(--af-space-3);}.showing .name{font: var(--af-type-ui-strong);overflow-wrap: anywhere;}.showing .title{font: var(--af-type-meta);color: var(--af-text-2);overflow-wrap: anywhere;}`]}connectedCallback(){super.connectedCallback(),this.watchFill(),this.addEventListener("af-shortcut",this.onShortcut)}disconnectedCallback(){super.disconnectedCallback(),this.fillObserver?.disconnect(),this.fillObserver=void 0,this.removeEventListener("af-shortcut",this.onShortcut)}watchFill(){const t=this.fillObserver?null:W(this);t&&(this.fillObserver=new ResizeObserver(()=>{const i=this.parentElement?getComputedStyle(this.parentElement):null,s=i?(parseFloat(i.paddingTop)||0)+(parseFloat(i.paddingBottom)||0):0;this.style.setProperty("--_fill",`${Math.max(0,t.clientHeight-s)}px`)}),this.fillObserver.observe(t))}willUpdate(t){const i=this.route?.params[0]??"";t.has("route")&&i!==this.routeFrame&&(this.routeFrame=i,this.frame=i&&this.store.value.frame(i)?i:"all")}updated(){const t=[...this.renderRoot.querySelectorAll("af-activity-row")],i=t.filter(s=>!this.seen.has(s.dataset.id??""));for(const s of t)this.seen.add(s.dataset.id??"");if(this.first&&t.length)this.first=false;else if(!this.first)for(const s of i)D(s,[{opacity:0,transform:`translateY(${-M.under}px)`},{opacity:1,transform:"none"}],{duration:I.slow,easing:z.out,fill:"backwards"})}async copy(t,i){if(!await X(i)){this.store.value.toast(a("activity.copyFailed"),{tone:"red"});return}this.copied=t,window.setTimeout(()=>this.copied=this.copied===t?"":this.copied,Y)}registers(t){const i=this.store.value,s=i.house().flat,n=V.map(o=>({id:o,label:o==="all"?a("activity.filter.all"):a(`phase.${o}.label`),count:t[o]})),e=[{id:"all",label:a("activity.filter.all")},...s.map(o=>({id:o.info.device_id,label:i.frameName(o.info.device_id)}))],l=this.size.value==="narrow",d=(o,f)=>l?r`<div class="sheet-group"><h3 aria-hidden="true">${o}</h3>${f}</div>`:r`<div class="field"><span aria-hidden="true">${o}</span>${f}</div>`;return r`${d(a("activity.filter.result"),r`<af-filter-register variant=${l?"list":"inline"} hide-legend label=${a("activity.filter.result")} .options=${n} value=${this.result} @af-change=${o=>this.result=o.detail}></af-filter-register>`)}
      ${s.length>1?d(a("activity.filter.frame"),r`<af-filter-register variant=${l?"list":"inline"} hide-legend label=${a("activity.filter.frame")} .options=${e} value=${this.frame} @af-change=${o=>this.frame=o.detail}></af-filter-register>`):m}`}reset(){this.result="all",this.frame="all",this.search=""}noMatch(t,i,s){const n=this.store.value,e=r`<af-button variant="secondary" @click=${()=>this.reset()}>${a("activity.reset")}</af-button>`,l=t.filter(h=>Date.parse(h.created_at)>=s-G),d=l.every(h=>["shown","replaced"].includes(H(h)));if(this.result==="failed"&&i.failed===0&&!this.search.trim()&&l.length>0&&d)return r`<af-empty headline=${a("activity.noMatch.failed.title")} text=${a("activity.noMatch.failed.text",{count:l.length})}>${e}</af-empty>`;const o=this.frame==="all"?void 0:n.frame(this.frame),f=o&&l.length===0?a("activity.noMatch.text",{frame:n.frameName(this.frame)}):"";return r`<af-empty headline=${a("activity.noMatch.title")} text=${f}>
      ${o?.current_url?this.lastImage(o):m}${e}
    </af-empty>`}lastImage(t){const{frames:i}=this.store.value.state,s=w(t.info);return r`<af-frame
      slot="object"
      shadow
      orientation=${_(t.info.mounting)}
      .scale=${x(s,k.frameMini,b(i))}
      gen=${s.gen}
      size=${s.size}
      color=${s.color}
      src=${t.current_url??""}
      avg-color=${t.avg_color??""}
      alt=${t.current_title??""}
      .mat=${t.info.mat_percent}
      state="idle"
      .arrival=${q(this.store.value.lastDelivery(t.info.device_id),t.confirm_stats,this.tick.now)}
    ></af-frame>`}firstSend(){const{frames:t,isAdmin:i}=this.store.value.state,s=t.length,n=b(t);return r`<af-empty stack headline=${a("activity.empty.title")} text=${a("activity.empty.text")}>
      <ul slot="object" class="showing" aria-label=${a(s===1?"activity.now.one":"activity.now.many",{n:s})}>
        ${t.map(e=>{const l=w(e.info);return r`<li>
            <div class="stage">
              <af-frame
                shadow
                orientation=${_(e.info.mounting)}
                .scale=${x(l,k.frameMini,n)}
                gen=${l.gen}
                size=${l.size}
                color=${l.color}
                src=${e.current_url??""}
                avg-color=${e.avg_color??""}
                alt=${e.current_title??""}
                .mat=${e.info.mat_percent}
                state=${e.status?e.status.online===false?"offline":e.current_url?"idle":"empty":"loading"}
              ></af-frame>
            </div>
            <span class="name">${e.info.name}</span>
            ${e.current_title?r`<span class="title">${e.current_title}</span>`:m}
          </li>`})}
      </ul>
      ${i?r`<af-button variant="primary" icon="send" @click=${()=>$(this,"af-navigate",`${this.basePath}/frames`)}>${a("activity.empty.send")}</af-button>`:m}
      <span slot="after">${a("activity.now.sub")}</span>
    </af-empty>`}examples(){const t=this.store.value.state,i=t.frames.find(e=>e.info.device_id===this.frame)??t.frames[0],s=t.deliveries.find(e=>e.device_id===i?.info.device_id)?.image_id??t.deliveries[0]?.image_id,n=K(i,t.albums[0],s);return r`<af-disclosure class="auto" heading=${a("activity.auto.title")}>
      <p>${a("activity.auto.text")} <af-help topic="help.automation.show"></af-help></p>
      <div class="examples">
        ${n.map(e=>r`<div class="example">
            <div class="example-head">
              <h3>${a(`activity.auto.${e.id}`)} <af-help topic=${e.id==="temporary"?"help.automation.temporary":e.id==="random"?"help.automation.random":"help.automation.events"} about=${a(`activity.auto.${e.id}`)}></af-help></h3>
              <div class="copy">
                <span class="done ${this.copied===e.id?"on":""}" aria-live="polite">${this.copied===e.id?a("activity.copied"):""}</span>
                <af-icon-button size="sm" icon=${this.copied===e.id?"check":"copy"} label=${a("action.copy")} @click=${()=>{this.copy(e.id,e.yaml)}}></af-icon-button>
              </div>
            </div>
            <div class="code"><pre><code>${e.yaml}</code></pre></div>
          </div>`)}
      </div>
    </af-disclosure>`}render(){const t=this.store.value.state.deliveries,i=this.tick.now,s=this.size.value==="narrow";this.toggleAttribute("narrow",s);const n={result:this.result,frame:this.frame,query:this.search},e=S(t,{...n,result:"all",query:""}),l=S(t,n),d=N(l,i),o=U(t,i),f=(this.result!=="all"?1:0)+(this.frame!=="all"?1:0),h=J(e),g=r`<af-field class="search" variant="search" label=${a("activity.search")} placeholder=${a("activity.search")} .value=${this.search} @af-input=${y=>this.search=y.detail}></af-field>`,E=s?r`<div class="tools">
            ${g}
            <span class="filter-btn">
              <af-icon-button icon="sliders" label=${f?a("activity.filterActive",{n:f}):a("activity.filter")} @click=${()=>this.filtersOpen=true}></af-icon-button>
              ${f?r`<span class="badge" aria-hidden="true">${f}</span>`:m}
            </span>
          </div>
          <af-sheet ?open=${this.filtersOpen} heading=${a("activity.filter")} @af-close=${()=>this.filtersOpen=false}>
            <div class="sheet-registers">${this.registers(h)}</div>
            <af-button slot="footer" variant="quiet" @click=${()=>this.reset()}>${a("activity.reset")}</af-button>
            <af-button slot="footer" variant="primary" @click=${()=>this.filtersOpen=false}>${a("activity.show",{n:l.length})}</af-button>
          </af-sheet>`:m;return r`<div class="page">
      <af-page-header heading=${a("nav.activity")} fact=${o.text} ?problem=${o.problem}><af-help slot="help" topic="help.activity" about=${a("nav.activity")}></af-help></af-page-header>
      <div class="wrap ${t.length===0?"empty":""}">
        ${t.length===0&&this.store.value.state.frames.length>0?this.firstSend():t.length===0?r`<af-empty headline=${a("activity.empty.title")} text=${a("activity.empty.text")}>
              <af-button variant="primary" @click=${()=>$(this,"af-navigate",`${this.basePath}/frames`)}>${a("activity.empty.action")}</af-button>
              <af-help slot="help" text topic="help.send"></af-help>
            </af-empty>`:r`${E}
              ${s?m:r`<div class="filters">${this.registers(h)}${g}</div>`}
              ${d.length===0?this.noMatch(e,h,i):d.map(y=>r`<h2 class="day">${y.label}</h2>
                      <div class="group">
                        ${L(y.items,v=>v.id,v=>r`<af-activity-row data-id=${v.id} expandable show-frame ?open=${v.id===this.route?.query.delivery} .delivery=${v}></af-activity-row>`)}
                      </div>`)}`}
        ${this.examples()}
      </div>
    </div>`}};p([F({attribute:false})],c.prototype,"route",void 0);p([F()],c.prototype,"basePath",void 0);p([u()],c.prototype,"result",void 0);p([u()],c.prototype,"frame",void 0);p([u()],c.prototype,"search",void 0);p([u()],c.prototype,"filtersOpen",void 0);p([u()],c.prototype,"copied",void 0);p([A("af-field.search")],c.prototype,"searchField",void 0);c=p([T("af-view-activity")],c);export{c as AfViewActivity};
