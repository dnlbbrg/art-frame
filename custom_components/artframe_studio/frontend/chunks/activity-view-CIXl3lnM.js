import{i as E,A as M,S as A,a as C,T as P,a8 as j,p as D,E as q,q as R,af as T,t as i,c as m,f as r,Y as b,I as w,V as x,X as _,Z as I,o as k,U as L,b as U,n as F,r as u,m as B,j as H}from"./main-BxClvDqA.js";import{S}from"./logic-U_qYk2E1.js";import"./af-disclosure-DDARVQ8J.js";import"./af-filter-register-F2zn-WxP.js";import"./af-page-header-CwyRjCUw.js";import"./activity-row-DzM3AEtl.js";import{R as N,j as V,k as X,m as O,q as Y,t as Z,u as K}from"./logic-DvY8Htub.js";import"./strings-B4pMR7ab.js";const W=E`.auto{margin-top: var(--af-space-12);}.auto p{margin: 0 0 var(--af-space-5);font: var(--af-type-meta);color: var(--af-text-2);}.examples{display: grid;grid-template-columns: minmax(0, 1fr);gap: var(--af-space-5);}.example-head{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-3);margin-bottom: var(--af-space-2);}.example h3{margin: 0;font: var(--af-type-sub);}.code{background: var(--af-surface-sunken);border-radius: var(--af-radius-sm);}pre{margin: 0;padding: var(--af-space-4);overflow-x: auto;font: var(--af-type-code);color: var(--af-text);tab-size: 2;}.copy{display: flex;align-items: center;gap: var(--af-space-1);font: var(--af-type-meta);color: var(--af-success-text);}.copy .done{opacity: 0;transform: translateX(var(--af-shift-menu));transition: opacity var(--af-dur-fast) var(--af-ease-out), transform var(--af-dur-fast) var(--af-ease-out);pointer-events: none;}.copy .done.on{opacity: 1;transform: none;}`;var G=Object.defineProperty,J=Object.getOwnPropertyDescriptor,p=(e,a,s,n)=>{for(var t=n>1?void 0:n?J(a,s):a,l=e.length-1,c;l>=0;l--)(c=e[l])&&(t=(n?c(a,s,t):c(t))||t);return n&&t&&G(a,s,t),t};const Q=1500,tt=168*3600*1e3;let f=class extends M{constructor(){super(...arguments),this.basePath="",this.result="all",this.frame="all",this.search="",this.filtersOpen=false,this.copied="",this.store=new A(this),this.size=new C(this),this.tick=new P(this),this.seen=new Set,this.first=true,this.routeFrame="",this.onShortcut=e=>{e.detail==="/"&&this.searchField?.focus()}}connectedCallback(){super.connectedCallback(),this.watchFill(),this.addEventListener("af-shortcut",this.onShortcut)}disconnectedCallback(){super.disconnectedCallback(),this.fillObserver?.disconnect(),this.fillObserver=void 0,this.removeEventListener("af-shortcut",this.onShortcut)}watchFill(){const e=this.fillObserver?null:j(this);e&&(this.fillObserver=new ResizeObserver(()=>{const a=this.parentElement?getComputedStyle(this.parentElement):null,s=a?(parseFloat(a.paddingTop)||0)+(parseFloat(a.paddingBottom)||0):0;this.style.setProperty("--_fill",`${Math.max(0,e.clientHeight-s)}px`)}),this.fillObserver.observe(e))}willUpdate(e){const a=this.route?.params[0]??"";e.has("route")&&a!==this.routeFrame&&(this.routeFrame=a,this.frame=a&&this.store.value.frame(a)?a:"all")}updated(){const e=[...this.renderRoot.querySelectorAll("af-activity-row")],a=e.filter(s=>!this.seen.has(s.dataset.id??""));for(const s of e)this.seen.add(s.dataset.id??"");if(this.first&&e.length)this.first=false;else if(!this.first)for(const s of a)D(s,[{opacity:0,transform:"translateY(-8px)"},{opacity:1,transform:"none"}],{duration:R.slow,easing:q.out,fill:"backwards"})}async copy(e,a){if(!await T(a)){this.store.value.toast(i("activity.copyFailed"),{tone:"red"});return}this.copied=e,window.setTimeout(()=>this.copied=this.copied===e?"":this.copied,Q)}registers(e){const a=this.store.value,s=a.house().flat,n=N.map(o=>({id:o,label:o==="all"?i("activity.filter.all"):i(`phase.${o}.label`),count:e[o]})),t=[{id:"all",label:i("activity.filter.all")},...s.map(o=>({id:o.info.device_id,label:a.frameName(o.info.device_id)}))],l=this.size.value==="narrow",c=(o,h)=>l?r`<div class="sheet-group"><h3 aria-hidden="true">${o}</h3>${h}</div>`:r`<div class="field"><span aria-hidden="true">${o}</span>${h}</div>`;return r`${c(i("activity.filter.result"),r`<af-filter-register variant=${l?"list":"inline"} hide-legend label=${i("activity.filter.result")} .options=${n} value=${this.result} @af-change=${o=>this.result=o.detail}></af-filter-register>`)}
      ${s.length>1?c(i("activity.filter.frame"),r`<af-filter-register variant=${l?"list":"inline"} hide-legend label=${i("activity.filter.frame")} .options=${t} value=${this.frame} @af-change=${o=>this.frame=o.detail}></af-filter-register>`):m}`}reset(){this.result="all",this.frame="all",this.search=""}noMatch(e,a,s){const n=this.store.value,t=r`<af-button variant="secondary" @click=${()=>this.reset()}>${i("activity.reset")}</af-button>`,l=e.filter(d=>Date.parse(d.created_at)>=s-tt),c=l.every(d=>["shown","replaced"].includes(V(d)));if(this.result==="failed"&&a.failed===0&&!this.search.trim()&&l.length>0&&c)return r`<af-empty headline=${i("activity.noMatch.failed.title")} text=${i("activity.noMatch.failed.text",{count:l.length})}>${t}</af-empty>`;const o=this.frame==="all"?void 0:n.frame(this.frame),h=o&&l.length===0?i("activity.noMatch.text",{frame:n.frameName(this.frame)}):"";return r`<af-empty headline=${i("activity.noMatch.title")} text=${h}>
      ${o?.current_url?this.lastImage(o):m}${t}
    </af-empty>`}lastImage(e){const{frames:a}=this.store.value.state,s=b(e.info);return r`<af-frame
      slot="object"
      shadow
      orientation=${w(e.info.mounting)}
      .scale=${x(s,S.frameMini,_(a))}
      gen=${s.gen}
      size=${s.size}
      color=${s.color}
      src=${e.current_url??""}
      avg-color=${e.avg_color??""}
      alt=${e.current_title??""}
      .mat=${e.info.mat_percent}
      state="idle"
      .arrival=${I(this.store.value.lastDelivery(e.info.device_id),e.confirm_stats,this.tick.now)}
    ></af-frame>`}firstSend(){const{frames:e,isAdmin:a}=this.store.value.state,s=e.length,n=_(e);return r`<af-empty stack headline=${i("activity.empty.title")} text=${i("activity.empty.text")}>
      <ul slot="object" class="showing" aria-label=${i(s===1?"activity.now.one":"activity.now.many",{n:s})}>
        ${e.map(t=>{const l=b(t.info);return r`<li>
            <div class="stage">
              <af-frame
                shadow
                orientation=${w(t.info.mounting)}
                .scale=${x(l,S.frameMini,n)}
                gen=${l.gen}
                size=${l.size}
                color=${l.color}
                src=${t.current_url??""}
                avg-color=${t.avg_color??""}
                alt=${t.current_title??""}
                .mat=${t.info.mat_percent}
                state=${t.status?t.status.online===false?"offline":t.current_url?"idle":"empty":"loading"}
              ></af-frame>
            </div>
            <span class="name">${t.info.name}</span>
            ${t.current_title?r`<span class="title">${t.current_title}</span>`:m}
          </li>`})}
      </ul>
      ${a?r`<af-button variant="primary" icon="send" @click=${()=>k(this,"af-navigate",`${this.basePath}/frames`)}>${i("activity.empty.send")}</af-button>`:m}
      <span slot="after">${i("activity.now.sub")}</span>
    </af-empty>`}examples(){const e=this.store.value.state,a=e.frames.find(t=>t.info.device_id===this.frame)??e.frames[0],s=e.deliveries.find(t=>t.device_id===a?.info.device_id)?.image_id??e.deliveries[0]?.image_id,n=X(a,e.albums[0],s);return r`<af-disclosure class="auto" heading=${i("activity.auto.title")}>
      <p>${i("activity.auto.text")} <af-help topic="help.automation.show"></af-help></p>
      <div class="examples">
        ${n.map(t=>r`<div class="example">
            <div class="example-head">
              <h3>${i(`activity.auto.${t.id}`)} <af-help topic=${t.id==="temporary"?"help.automation.temporary":t.id==="random"?"help.automation.random":"help.automation.events"} about=${i(`activity.auto.${t.id}`)}></af-help></h3>
              <div class="copy">
                <span class="done ${this.copied===t.id?"on":""}" aria-live="polite">${this.copied===t.id?i("activity.copied"):""}</span>
                <af-icon-button size="sm" icon=${this.copied===t.id?"check":"copy"} label=${i("action.copy")} @click=${()=>void this.copy(t.id,t.yaml)}></af-icon-button>
              </div>
            </div>
            <div class="code"><pre><code>${t.yaml}</code></pre></div>
          </div>`)}
      </div>
    </af-disclosure>`}render(){const a=this.store.value.state.deliveries,s=this.tick.now,n=this.size.value==="narrow";this.toggleAttribute("narrow",n);const t={result:this.result,frame:this.frame,query:this.search},l=O(a,{...t,result:"all",query:""}),c=O(a,t),o=Y(c,s),h=Z(a,s),d=(this.result!=="all"?1:0)+(this.frame!=="all"?1:0),g=K(l),$=r`<af-field class="search" variant="search" label=${i("activity.search")} placeholder=${i("activity.search")} .value=${this.search} @af-input=${y=>this.search=y.detail}></af-field>`,z=n?r`<div class="tools">
            ${$}
            <span class="filter-btn">
              <af-icon-button icon="sliders" label=${d?i("activity.filterActive",{n:d}):i("activity.filter")} @click=${()=>this.filtersOpen=true}></af-icon-button>
              ${d?r`<span class="badge" aria-hidden="true">${d}</span>`:m}
            </span>
          </div>
          <af-sheet ?open=${this.filtersOpen} heading=${i("activity.filter")} @af-close=${()=>this.filtersOpen=false}>
            <div class="sheet-registers">${this.registers(g)}</div>
            <af-button slot="footer" variant="quiet" @click=${()=>this.reset()}>${i("activity.reset")}</af-button>
            <af-button slot="footer" variant="primary" @click=${()=>this.filtersOpen=false}>${i("activity.show",{n:c.length})}</af-button>
          </af-sheet>`:m;return r`<div class="page">
      <af-page-header heading=${i("nav.activity")} fact=${h.text} ?problem=${h.problem}><af-help topic="help.activity" about=${i("nav.activity")}></af-help></af-page-header>
      <div class="wrap ${a.length===0?"empty":""}">
        ${a.length===0&&this.store.value.state.frames.length>0?this.firstSend():a.length===0?r`<af-empty headline=${i("activity.empty.title")} text=${i("activity.empty.text")}>
              <af-button variant="primary" @click=${()=>k(this,"af-navigate",`${this.basePath}/frames`)}>${i("activity.empty.action")}</af-button>
              <af-help text topic="help.send"></af-help>
            </af-empty>`:r`${z}
              ${n?m:r`<div class="filters">
                    <div class="registers">${this.registers(g)}</div>
                    ${$}
                  </div>`}
              ${o.length===0?this.noMatch(l,g,s):o.map(y=>r`<h2 class="day">${y.label}</h2>
                      <div class="group">
                        ${L(y.items,v=>v.id,v=>r`<af-activity-row data-id=${v.id} expandable show-frame ?open=${v.id===this.route?.query.delivery} .delivery=${v}></af-activity-row>`)}
                      </div>`)}`}
        ${this.examples()}
      </div>
    </div>`}};f.styles=[U,W,E`:host{display: block;}.page{display: flex;flex-direction: column;min-height: var(--_fill, 0px);}.wrap{container-type: inline-size;flex: 1;}.wrap.empty{display: flex;flex-direction: column;}.wrap.empty > af-empty{flex: 1;}.filters{display: flex;flex-wrap: wrap;align-items: last baseline;gap: var(--af-space-3) var(--af-space-8);margin-bottom: var(--af-space-6);border-bottom: var(--af-border);}.registers{display: flex;flex: 1;flex-wrap: wrap;align-items: stretch;gap: var(--af-space-3) 0;min-width: 0;}.field{display: flex;flex-direction: column;min-width: 0;max-width: 100%;}.field + .field{margin-left: var(--af-space-6);padding-left: var(--af-space-6);border-left: var(--af-border);}.field > span{font: var(--af-type-meta);color: var(--af-text-2);}@container (width < 1000px){.registers{flex-direction: column;align-items: flex-start;flex-basis: 100%;}.field + .field{margin-left: 0;padding-left: 0;border-left: 0;}.search{flex-basis: 100%;}}.search{width: var(--af-toolbar-field-w);max-width: 100%;}af-field.search{display: block;}.filters af-field.search{margin-bottom: calc(-1 * var(--af-line-w));}.tools{display: flex;align-items: flex-end;gap: var(--af-space-2);margin-bottom: var(--af-space-5);border-bottom: var(--af-border-strong);}.tools af-field.search{flex: 1 1 auto;width: auto;min-width: 0;margin-bottom: calc(-1 * var(--af-line-w));}.filter-btn{position: relative;flex: none;}.badge{position: absolute;top: 0;right: 0;display: inline-grid;place-items: center;min-width: var(--af-icon-sm);height: var(--af-icon-sm);padding: 0 var(--af-space-1);pointer-events: none;background: var(--af-text);color: var(--af-surface-ground);border-radius: var(--af-radius-xs);font: var(--af-type-meta);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;}.sheet-registers{display: flex;flex-direction: column;gap: var(--af-space-6);}.sheet-group h3{margin: 0 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}h2.day{margin: var(--af-space-8) 0 var(--af-space-2);font: var(--af-type-section);}h2.day:first-of-type{margin-top: 0;}.group{display: block;}.showing{display: flex;flex-wrap: wrap;justify-content: center;align-items: flex-end;gap: var(--af-space-8) var(--af-space-6);margin: 0;padding: 0;list-style: none;}:host([narrow]) .showing{display: grid;grid-template-columns: repeat(2, minmax(0, 1fr));gap: var(--af-space-6) var(--af-space-4);}.showing li{display: flex;flex-direction: column;align-items: center;width: calc(var(--af-frame-mini) + var(--af-space-8));min-width: 0;text-align: center;}:host([narrow]) .showing li{width: auto;}.showing .stage{display: flex;align-items: flex-end;justify-content: center;min-height: var(--af-frame-mini);margin-bottom: var(--af-space-3);}.showing .name{font: var(--af-type-ui-strong);overflow-wrap: anywhere;}.showing .title{font: var(--af-type-meta);color: var(--af-text-2);overflow-wrap: anywhere;}`];p([F({attribute:false})],f.prototype,"route",2);p([F()],f.prototype,"basePath",2);p([u()],f.prototype,"result",2);p([u()],f.prototype,"frame",2);p([u()],f.prototype,"search",2);p([u()],f.prototype,"filtersOpen",2);p([u()],f.prototype,"copied",2);p([B("af-field.search")],f.prototype,"searchField",2);f=p([H("af-view-activity")],f);export{f as AfViewActivity};
